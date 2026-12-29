-- Pasa las firmas dibujadas al formato de la firma electrónica: a cada una le da
-- su código, la apunta en `firmas_electronicas` sin PIN (`con_pin` en false) y en
-- la respuesta cambia la dirección de la imagen por { firma: 'registrada', … }.
--
-- Va por tandas (`p_cuantas`) y sólo toca lo que siga siendo texto, así que se
-- puede correr las veces que haga falta:
--
--     select public.migrar_firmas_anteriores(6000);   -- hasta que devuelva 0
--
-- No borra ninguna imagen: su dirección queda en `imagen_anterior`, y con ella se
-- deshace todo:
--
--     update evaluation_responses r
--        set answers_json = jsonb_set(r.answers_json, array[f.question_id::text], to_jsonb(f.imagen_anterior))
--       from firmas_electronicas f
--      where f.response_id = r.id and f.imagen_anterior is not null;

alter table public.firmas_electronicas add column if not exists con_pin boolean not null default true;
alter table public.firmas_electronicas add column if not exists response_id bigint;
alter table public.firmas_electronicas add column if not exists question_id bigint;
alter table public.firmas_electronicas add column if not exists imagen_anterior text;

create or replace function public.migrar_firmas_anteriores(p_cuantas int) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare
    v_n int;
begin
    create temp table if not exists tanda_de_firmas (
        response_id bigint, question_id bigint, evaluation_id bigint, employee_id text,
        en timestamptz, imagen text, codigo text) on commit drop;
    truncate tanda_de_firmas;
    insert into tanda_de_firmas
    select r.id, p.id, r.evaluation_id, r.employee_id, r.submitted_at, r.answers_json->>(p.id::text),
           upper(encode(gen_random_bytes(5), 'hex'))
      from evaluation_questions p
      join evaluation_responses r on r.evaluation_id = p.evaluation_id
     where p.question_type = 'signature'
       and jsonb_typeof(r.answers_json->(p.id::text)) = 'string'
       and r.answers_json->>(p.id::text) <> ''
     order by r.id
     limit p_cuantas;
    update tanda_de_firmas set codigo = substr(codigo, 1, 5) || '-' || substr(codigo, 6);

    insert into firmas_electronicas (codigo, employee_id, evaluation_id, firmado_en, con_pin, response_id, question_id, imagen_anterior)
    select codigo, employee_id, evaluation_id, en, false, response_id, question_id, imagen from tanda_de_firmas;

    update evaluation_responses r
       set answers_json = r.answers_json || n.firmas
      from (select t.response_id, jsonb_object_agg(t.question_id::text, jsonb_build_object(
                       'firma', 'registrada', 'codigo', t.codigo, 'en', t.en, 'por', t.employee_id,
                       'nombre', (select e.name from employees e where e.employee_id = t.employee_id limit 1))) as firmas
              from tanda_de_firmas t group by t.response_id) n
     where n.response_id = r.id;

    select count(*) into v_n from tanda_de_firmas;
    return v_n;
end $$;
revoke all on function public.migrar_firmas_anteriores(int) from public, anon, authenticated;
