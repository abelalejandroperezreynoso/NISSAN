-- Cierre de la base: las tablas sólo se leen y se escriben con una sesión.
--
-- La clave `anon` va dentro del JavaScript, así que con ella cualquiera leía y
-- cambiaba casi todo. La aplicación manda ahora el token de la sesión (el que da
-- `acceso_iniciar`) en el encabezado `x-sesion`, y una política **restrictiva**
-- en cada tabla lo exige. Restrictiva es que se suma a las que ya había: no
-- cambia qué se puede hacer, sólo quién.
--
-- Nace APAGADO (`acceso_ajustes.exigir_sesion`): se enciende desde «Acceso y
-- PINs» cuando los teléfonos ya mandan el encabezado, y se apaga igual. Para
-- probarlo sin encenderlo, el encabezado `x-sesion-estricta` lo exige sólo en esa
-- petición: aprieta y nunca afloja.
--
-- Lo que NO hace: separar lo que ve un empleado de lo que ve otro, ni cerrar las
-- imágenes, que se abren por su dirección pública.
--
-- Se puede correr las veces que haga falta.

alter table public.acceso_ajustes add column if not exists exigir_sesion boolean not null default false;
-- Cuándo mandó por última vez el encabezado: dice qué sesiones están listas.
alter table public.sesiones add column if not exists lista_en timestamptz;

create or replace function public.encabezado_de(p text) returns text
language sql stable set search_path = public as $$
    select nullif(current_setting('request.headers', true), '')::json ->> p
$$;

-- De quién es la sesión que viene en la petición, o null.
create or replace function public.sesion_de_la_peticion() returns text
language sql stable security definer set search_path = public, extensions as $$
    select employee_id from sesiones
     where token_hash = encode(digest(coalesce(encabezado_de('x-sesion'), ''), 'sha256'), 'hex')
       and expira_en > now()
$$;

create or replace function public.sesion_ok() returns boolean
language sql stable security definer set search_path = public, extensions as $$
    select (encabezado_de('x-sesion-estricta') is null
            and not coalesce((select exigir_sesion from acceso_ajustes where id = 1), false))
        or sesion_de_la_peticion() is not null
$$;

revoke execute on function public.sesion_de_la_peticion() from public, anon, authenticated;
grant execute on function public.sesion_ok(), public.encabezado_de(text) to anon, authenticated;

-- ---------------------------------------------------------- las tablas

do $$
declare
    t record;
begin
    for t in
        select c.relname, c.relrowsecurity as rls
          from pg_class c
         where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
           and c.relname not in ('credenciales', 'sesiones', 'credenciales_registro',
                                 'administradores_acceso', 'acceso_ajustes', 'asistente_clave')
    loop
        -- Las que no tenían RLS se quedan como estaban, abiertas, y encima va el
        -- cierre.
        if not t.rls then
            execute format('drop policy if exists abierta_a_la_app on public.%I', t.relname);
            execute format('create policy abierta_a_la_app on public.%I for all to anon, authenticated using (true) with check (true)', t.relname);
            execute format('alter table public.%I enable row level security', t.relname);
        end if;

        execute format('drop policy if exists con_sesion on public.%I', t.relname);
        if t.relname = 'system_config' then
            -- Se lee antes de entrar (el ahorro de datos y el cierre de sesiones).
            execute 'drop policy if exists con_sesion_alta on public.system_config';
            execute 'drop policy if exists con_sesion_cambio on public.system_config';
            execute 'drop policy if exists con_sesion_baja on public.system_config';
            execute 'create policy con_sesion_alta on public.system_config as restrictive for insert to anon, authenticated with check ((select public.sesion_ok()))';
            execute 'create policy con_sesion_cambio on public.system_config as restrictive for update to anon, authenticated using ((select public.sesion_ok()))';
            execute 'create policy con_sesion_baja on public.system_config as restrictive for delete to anon, authenticated using ((select public.sesion_ok()))';
        else
            -- El `(select …)` hace que se pregunte una vez por consulta y no por fila.
            execute format('create policy con_sesion on public.%I as restrictive for all to anon, authenticated using ((select public.sesion_ok())) with check ((select public.sesion_ok()))', t.relname);
        end if;
    end loop;
end $$;

-- Los archivos: subir, reemplazar, borrar y listar. Ver una imagen por su
-- dirección pública no pasa por aquí.
drop policy if exists con_sesion on storage.objects;
create policy con_sesion on storage.objects as restrictive for all to anon, authenticated
    using ((select public.sesion_ok())) with check ((select public.sesion_ok()));

-- ---------------------------------------------------------- las funciones que se saltaban las políticas

-- Ya no las llama nadie y contestaban con datos de la plantilla.
do $$
declare f text;
begin
    foreach f in array array['obtener_conteo_pendientes(text[])', 'obtener_estadisticas_empleados(text)', 'obtener_ids_pendientes_equipo(text[])'] loop
        if to_regprocedure('public.' || f) is not null then
            execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
        end if;
    end loop;
end $$;

create or replace function public.guardar_clave_asistente(p_clave text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_huella text;
begin
    if not sesion_ok() then raise exception 'sin_sesion'; end if;
    if p_clave is null or p_clave !~ '^sk-ant-' or length(p_clave) < 20 then
        raise exception 'clave_invalida';
    end if;
    v_huella := left(encode(digest(p_clave, 'sha256'), 'hex'), 12);
    insert into public.asistente_clave (id, clave, huella, guardada_en)
    values (1, p_clave, v_huella, now())
    on conflict (id) do update
        set clave = excluded.clave, huella = excluded.huella, guardada_en = excluded.guardada_en;
    return v_huella;
end $$;

create or replace function public.obtener_clave_asistente() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_clave text;
begin
    if not sesion_ok() then raise exception 'sin_sesion'; end if;
    select clave into v_clave from public.asistente_clave where id = 1;
    if not found then raise exception 'sin_clave'; end if;
    return v_clave;
end $$;

create or replace function public.borrar_clave_asistente() returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
    if not sesion_ok() then raise exception 'sin_sesion'; end if;
    delete from public.asistente_clave where id = 1;
    return found;
end $$;

-- ---------------------------------------------------------- lo que llama la aplicación

-- ¿Sigue valiendo este token? Lo pregunta al abrirse. Apunta además si la petición
-- ya trae el encabezado. A un administrador le dice, en `todos_con_pin`, que ya
-- no falta nadie por tener PIN y qué queda abierto; a los demás, nada.
create or replace function public.acceso_sesion(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
    v_quien text := acceso_quien(p_token);
    v_aviso jsonb;
begin
    if v_quien is not null and encabezado_de('x-sesion') = p_token then
        update sesiones set lista_en = now() where token_hash = encode(digest(p_token, 'sha256'), 'hex');
    end if;
    if v_quien is not null and acceso_es_admin(v_quien) then
        select jsonb_build_object('personas', count(*),
                   'temporales', count(*) filter (where c.pin_temporal),
                   'numero_abierto', (select acceso_por_numero from acceso_ajustes where id = 1),
                   'base_abierta', (select not exigir_sesion from acceso_ajustes where id = 1))
          into v_aviso
          from employees e left join credenciales c on c.employee_id = e.employee_id
         where coalesce(e.is_active, true)
        having count(*) > 0 and count(*) = count(c.pin_hash);
    end if;
    return jsonb_build_object('ok', true, 'vigente', v_quien is not null, 'todos_con_pin', v_aviso);
end $$;

-- Cómo va el cierre y, con `p_exigir`, encenderlo o apagarlo. Sólo un
-- administrador, y no se enciende si su propia petición quedaría fuera.
create or replace function public.acceso_cierre(p_token text, p_exigir boolean default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_quien text := acceso_quien(p_token);
begin
    if v_quien is null then return jsonb_build_object('ok', false, 'motivo', 'sesion'); end if;
    if not acceso_es_admin(v_quien) then return jsonb_build_object('ok', false, 'motivo', 'sin_permiso'); end if;
    if p_exigir and sesion_de_la_peticion() is null then return jsonb_build_object('ok', false, 'motivo', 'sesion'); end if;
    if p_exigir is not null then
        update acceso_ajustes set exigir_sesion = p_exigir where id = 1;
        insert into credenciales_registro (employee_id, accion, por)
        values (v_quien, case when p_exigir then 'cerró la base' else 'abrió la base' end, v_quien);
    end if;
    return jsonb_build_object('ok', true,
        'exigir', coalesce((select exigir_sesion from acceso_ajustes where id = 1), false),
        'listas', (select count(distinct employee_id) from sesiones where expira_en > now() and lista_en is not null),
        'sesiones', (select count(distinct employee_id) from sesiones where expira_en > now()));
end $$;

revoke execute on function public.acceso_sesion(text), public.acceso_cierre(text, boolean) from public;
grant execute on function public.acceso_sesion(text), public.acceso_cierre(text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
