-- La firma electrónica: se firma con el PIN y no se guarda ningún dibujo.
--
-- `acceso_firmar` comprueba el PIN y apunta la firma con la hora de la base. La
-- tabla no se lee ni se escribe desde la aplicación: es el registro contra el que
-- se puede cotejar el código que sale en cada hoja.
--
-- Vuelve además el límite de intentos del PIN: con cinco fallos seguidos, ese
-- número espera quince minutos. Se puede correr las veces que haga falta.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.firmas_electronicas (
    codigo        text primary key,
    employee_id   text not null,
    evaluation_id bigint,
    firmado_en    timestamptz not null default now(),
    -- De quién era la sesión del teléfono: otra persona si era prestado.
    sesion_de     text
);
create index if not exists firmas_electronicas_empleado on public.firmas_electronicas (employee_id);
alter table public.firmas_electronicas enable row level security;
revoke all on public.firmas_electronicas from anon, authenticated;

-- Con la ficha se va su historial, como en el resto de la aplicación.
create or replace function public.firmas_de_eliminado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    delete from firmas_electronicas where employee_id = old.employee_id;
    return old;
end $$;
drop trigger if exists firmas_de_eliminado on public.employees;
create trigger firmas_de_eliminado after delete on public.employees
    for each row execute function public.firmas_de_eliminado();

-- Cinco fallos seguidos: quince minutos de espera.
create or replace function public.acceso_fallo(p_emp text, p_motivo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_n int;
    v_hasta timestamptz;
begin
    update credenciales
       set intentos = case when coalesce(intentos, 0) + 1 >= 5 then 0 else coalesce(intentos, 0) + 1 end,
           bloqueado_hasta = case when coalesce(intentos, 0) + 1 >= 5 then now() + interval '15 minutes' end
     where employee_id = p_emp
    returning intentos, bloqueado_hasta into v_n, v_hasta;
    if not found then return jsonb_build_object('ok', false, 'motivo', p_motivo); end if;
    if v_hasta is not null then return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'hasta', v_hasta); end if;
    return jsonb_build_object('ok', false, 'motivo', p_motivo, 'restantes', 5 - v_n);
end $$;

-- `for update`: sin él, muchos intentos lanzados a la vez leerían todos el mismo
-- contador y se saltarían el límite.
create or replace function public.acceso_verificar_pin(p_numero text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
    v_num  text := trim(coalesce(p_numero, ''));
    v_act  boolean;
    v_cred credenciales%rowtype;
begin
    select coalesce(is_active, true) into v_act from employees where employee_id = v_num limit 1;
    if not found or not v_act then return jsonb_build_object('ok', false, 'motivo', 'incorrecto'); end if;
    select * into v_cred from credenciales where employee_id = v_num for update;
    if v_cred.bloqueado_hasta is not null and v_cred.bloqueado_hasta > now() then
        return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'hasta', v_cred.bloqueado_hasta);
    end if;
    if v_cred.pin_hash is null then
        if coalesce((select acceso_por_numero from acceso_ajustes where id = 1), true) and trim(coalesce(p_pin, '')) = v_num then
            return jsonb_build_object('ok', true, 'por_numero', true);
        end if;
        return acceso_fallo(v_num, 'incorrecto');
    end if;
    if crypt(coalesce(p_pin, ''), v_cred.pin_hash) <> v_cred.pin_hash then
        return acceso_fallo(v_num, 'incorrecto');
    end if;
    update credenciales set intentos = 0, bloqueos = 0, bloqueado_hasta = null where employee_id = v_num;
    return jsonb_build_object('ok', true);
end $$;

create or replace function public.acceso_iniciar(p_numero text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
    v_num  text := trim(coalesce(p_numero, ''));
    v_act  boolean;
    v_cred credenciales%rowtype;
    v_abierto boolean;
begin
    select coalesce(is_active, true) into v_act from employees where employee_id = v_num limit 1;
    if not found or not v_act then return jsonb_build_object('ok', false, 'motivo', 'incorrecto'); end if;

    select * into v_cred from credenciales where employee_id = v_num for update;
    if v_cred.bloqueado_hasta is not null and v_cred.bloqueado_hasta > now() then
        return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'hasta', v_cred.bloqueado_hasta);
    end if;
    if v_cred.pin_hash is null then
        -- La primera vez se le enseña quién es ese número para que confirme que es
        -- él; sólo mientras la entrada por número esté abierta.
        v_abierto := coalesce((select acceso_por_numero from acceso_ajustes where id = 1), true);
        return jsonb_build_object('ok', false, 'motivo', 'sin_pin', 'acceso_por_numero', v_abierto,
            'persona', case when v_abierto then (
                select jsonb_build_object('nombre', e.name, 'puesto', e.puesto, 'departamento', e.department)
                  from employees e where e.employee_id = v_num limit 1) end);
    end if;
    if trim(coalesce(p_pin, '')) = '' then return jsonb_build_object('ok', false, 'motivo', 'falta_pin'); end if;
    if crypt(coalesce(p_pin, ''), v_cred.pin_hash) <> v_cred.pin_hash then
        return acceso_fallo(v_num, 'incorrecto');
    end if;

    update credenciales set intentos = 0, bloqueos = 0, bloqueado_hasta = null, ultimo_acceso = now()
     where employee_id = v_num;
    return acceso_emitir(v_num);
end $$;

-- Firmar. Con el PIN vacío sólo dice en qué estado está esa persona, sin contar
-- como intento: `sin_pin` lleva a crearlo ahí mismo.
create or replace function public.acceso_firmar(p_numero text, p_pin text, p_evaluacion bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
    v_num  text := trim(coalesce(p_numero, ''));
    v_cred credenciales%rowtype;
    v_r    jsonb;
    v_cod  text;
    v_en   timestamptz := now();
begin
    if not sesion_ok() then return jsonb_build_object('ok', false, 'motivo', 'sesion'); end if;
    select * into v_cred from credenciales where employee_id = v_num;
    if v_cred.pin_hash is null then
        return jsonb_build_object('ok', false, 'motivo',
            case when coalesce((select acceso_por_numero from acceso_ajustes where id = 1), true) then 'sin_pin' else 'cerrado' end);
    end if;
    -- Un PIN temporal lo conoce también quien lo restableció: no firma.
    if v_cred.pin_temporal then return jsonb_build_object('ok', false, 'motivo', 'temporal'); end if;
    if trim(coalesce(p_pin, '')) = '' then
        if v_cred.bloqueado_hasta > now() then
            return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'hasta', v_cred.bloqueado_hasta);
        end if;
        return jsonb_build_object('ok', false, 'motivo', 'falta_pin');
    end if;
    v_r := acceso_verificar_pin(v_num, p_pin);
    if not (v_r->>'ok')::boolean then return v_r; end if;

    v_cod := upper(encode(gen_random_bytes(5), 'hex'));
    v_cod := substr(v_cod, 1, 5) || '-' || substr(v_cod, 6);
    insert into firmas_electronicas (codigo, employee_id, evaluation_id, firmado_en, sesion_de)
    values (v_cod, v_num, p_evaluacion, v_en, sesion_de_la_peticion());
    return jsonb_build_object('ok', true, 'codigo', v_cod, 'en', v_en);
end $$;

revoke all on function public.acceso_fallo(text, text) from public, anon, authenticated;
revoke all on function public.firmas_de_eliminado() from public, anon, authenticated;
grant execute on function public.acceso_firmar(text, text, bigint) to anon, authenticated;
