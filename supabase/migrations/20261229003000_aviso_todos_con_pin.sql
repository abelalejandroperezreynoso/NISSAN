-- El aviso al administrador de que ya todos tienen PIN. La función vive en
-- `sql/cierre-de-la-base.sql`.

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

