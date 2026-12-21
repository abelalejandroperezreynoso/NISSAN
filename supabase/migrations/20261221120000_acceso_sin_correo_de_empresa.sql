-- Entrar sin correo: «No tengo correo de la empresa».
--
-- El correo era obligatorio al crear el PIN. Ahora se pide el de la empresa y
-- quien no lo tiene puede seguir: la pantalla manda el correo vacío, y aquí
-- queda apuntado en `sin_correo_empresa` para no volver a pedírselo cada vez
-- que entre. Un correo escrito después lo desmarca. Que sea de la empresa lo
-- revisa la pantalla; la base sólo comprueba el formato, que los teléfonos con
-- la versión anterior todavía mandan correos personales.
--
-- Se puede correr las veces que haga falta. `create or replace` conserva los
-- permisos de cada función.

alter table credenciales add column if not exists sin_correo_empresa boolean not null default false;

CREATE OR REPLACE FUNCTION public.acceso_activar(p_numero text, p_nombre text, p_pin text, p_correo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
    v_num    text := trim(coalesce(p_numero, ''));
    v_correo text := lower(trim(coalesce(p_correo, '')));
    v_emp    record;
    v_cred   credenciales%rowtype;
    v_debil  text;
begin
    select name, coalesce(is_active, true) as activo into v_emp from employees where employee_id = v_num limit 1;
    if not found or not v_emp.activo then return jsonb_build_object('ok', false, 'motivo', 'incorrecto'); end if;

    select * into v_cred from credenciales where employee_id = v_num;
    if v_cred.bloqueado_hasta is not null and v_cred.bloqueado_hasta > now() then
        return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'hasta', v_cred.bloqueado_hasta);
    end if;
    if v_cred.pin_hash is not null then return jsonb_build_object('ok', false, 'motivo', 'ya_tiene_pin'); end if;
    if not coalesce((select acceso_por_numero from acceso_ajustes where id = 1), true) then
        return jsonb_build_object('ok', false, 'motivo', 'cerrado');
    end if;

    -- El nombre ya no se pide: el número era la contraseña de antes y el
    -- nombre, el usuario a la vista. Si llega —un teléfono con la versión
    -- anterior— se sigue comprobando.
    if acceso_nombre_normal(p_nombre) <> '' and acceso_nombre_normal(p_nombre) <> acceso_nombre_normal(v_emp.name) then
        return acceso_fallo(v_num, 'nombre');
    end if;

    v_debil := acceso_pin_debil(p_pin, v_num);
    if v_debil is not null then return jsonb_build_object('ok', false, 'motivo', 'pin_debil', 'mensaje', v_debil); end if;
    if v_correo <> '' and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'motivo', 'correo'); end if;

    insert into credenciales (employee_id) values (v_num) on conflict do nothing;
    update credenciales
       set pin_hash = crypt(p_pin, gen_salt('bf', 8)), pin_temporal = false, correo = nullif(v_correo, ''),
           sin_correo_empresa = v_correo = '',
           intentos = 0, bloqueos = 0, bloqueado_hasta = null, ultimo_acceso = now(), actualizado_en = now()
     where employee_id = v_num;
    insert into credenciales_registro (employee_id, accion, por) values (v_num, 'activó', v_num);
    return acceso_emitir(v_num);
end $function$;

CREATE OR REPLACE FUNCTION public.acceso_cambiar_pin(p_token text, p_pin text, p_correo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
    v_emp    text := acceso_quien(p_token);
    v_correo text := lower(trim(coalesce(p_correo, '')));
    v_actual text;
    v_debil  text;
begin
    if v_emp is null then return jsonb_build_object('ok', false, 'motivo', 'sesion'); end if;
    v_debil := acceso_pin_debil(p_pin, v_emp);
    if v_debil is not null then return jsonb_build_object('ok', false, 'motivo', 'pin_debil', 'mensaje', v_debil); end if;

    select correo into v_actual from credenciales where employee_id = v_emp;
    if v_correo <> '' and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        return jsonb_build_object('ok', false, 'motivo', 'correo');
    end if;

    insert into credenciales (employee_id) values (v_emp) on conflict do nothing;
    update credenciales
       set pin_hash = crypt(p_pin, gen_salt('bf', 8)), pin_temporal = false,
           correo = case when v_correo <> '' then v_correo else correo end,
           sin_correo_empresa = v_correo = '' and v_actual is null,
           intentos = 0, bloqueado_hasta = null, actualizado_en = now()
     where employee_id = v_emp;
    insert into credenciales_registro (employee_id, accion, por) values (v_emp, 'cambió', v_emp);
    return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.acceso_emitir(p_emp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
    v_token text := encode(gen_random_bytes(32), 'hex');
    v_cred  credenciales%rowtype;
    v_ficha jsonb;
begin
    delete from sesiones where expira_en < now();
    insert into sesiones (token_hash, employee_id, expira_en)
    values (encode(digest(v_token, 'sha256'), 'hex'), p_emp, now() + interval '30 days');
    select * into v_cred from credenciales where employee_id = p_emp;
    select jsonb_build_object(
        'name', e.name, 'id', e.employee_id, 'dept', e.department,
        'area', coalesce(a.nombre, 'Sin Área'), 'puesto', e.puesto,
        'supId', e.supervisor_id, 'sup', 'Sin Supervisor')
      into v_ficha
      from employees e left join areas a on a.id = e.area_id
     where e.employee_id = p_emp limit 1;
    return jsonb_build_object('ok', true, 'token', v_token, 'ficha', v_ficha,
        'temporal', coalesce(v_cred.pin_temporal, false),
        'sin_correo', v_cred.correo is null and not coalesce(v_cred.sin_correo_empresa, false));
end $function$;

CREATE OR REPLACE FUNCTION public.acceso_resumen(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_quien text := acceso_quien(p_token);
begin
    if v_quien is null then return jsonb_build_object('ok', false, 'motivo', 'sesion'); end if;
    if not acceso_es_admin(v_quien) then return jsonb_build_object('ok', false, 'motivo', 'sin_permiso'); end if;
    return jsonb_build_object(
        'ok', true,
        'acceso_por_numero', coalesce((select acceso_por_numero from acceso_ajustes where id = 1), true),
        'personas', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', e.employee_id,
                'pin', c.pin_hash is not null,
                'temporal', coalesce(c.pin_temporal, false),
                'correo', c.correo,
                'sin_correo_empresa', coalesce(c.sin_correo_empresa, false),
                'bloqueado', c.bloqueado_hasta is not null and c.bloqueado_hasta > now(),
                'ultimo', c.ultimo_acceso))
            from employees e left join credenciales c on c.employee_id = e.employee_id
            where coalesce(e.is_active, true)), '[]'::jsonb));
end $function$;

notify pgrst, 'reload schema';
