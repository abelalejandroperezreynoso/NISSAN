-- Las respuestas de varias encuestas en un solo paquete compacto, para la
-- tarjeta del administrador, su gráfica y la presentación. Antes se bajaban las
-- 41 000 filas en 42 páginas, cerca de 1 MB cada vez que se abría el panel.
--
-- **Aquí no se calcula ningún porcentaje**: la base sólo elige y empaqueta, y
-- las cifras las sigue sacando la aplicación con sus reglas de siempre. Dos
-- copias de esas reglas, una en SQL y otra en JavaScript, acabarían discrepando.
--
--   p_desde    { "<id de encuesta>": "<desde cuándo, ISO>" }
--   p_ultimas  true: sólo la última respuesta de cada persona, sin su fecha.
--              Es lo que basta para la cifra del periodo que corre.
--   p_hasta    con p_ultimas, el instante que se mira.
--
-- Devuelve { "<id de encuesta>": { e, f, s, r, g, v } }, de la más nueva a la
-- más vieja (con p_ultimas, por persona, que se comprime mejor):
--   e  quién contestó                f  cuándo, en milisegundos
--   s, r, g, v  sólo de las que lo llevan, por su posición: el estado si no es
--   «Revisado», a quién relevaba, sus notas y quién y cuándo la revisó.
-- De las notas se quita el texto (el enunciado y lo escrito en cada elemento),
-- que es lo que más pesa y no entra en ninguna cuenta.
--
-- Corre con los permisos de quien llama: no enseña nada que no se pudiera leer.
create or replace function public.respuestas_resumidas(
    p_desde jsonb, p_ultimas boolean default false, p_hasta timestamptz default now())
returns jsonb
language sql
stable
set search_path = public
as $$
    with pedidas as (
        select key::bigint as id, value::timestamptz as desde from jsonb_each_text(p_desde)
    ),
    todas as (
        select r.id, r.evaluation_id, r.employee_id, r.submitted_at, r.review_status, r.grades_json,
               r.reviewed_by, r.reviewed_at, nullif(r.relevo_de, '') as relevo_de
        from pedidas p
        join evaluation_responses r on r.evaluation_id = p.id and r.submitted_at >= p.desde
        where not p_ultimas or r.submitted_at < p_hasta + interval '1 millisecond'
    ),
    elegidas as (
        select t.*, row_number() over (
            partition by evaluation_id, coalesce(relevo_de, employee_id)
            order by submitted_at desc, id desc) as turno
        from todas t
    ),
    puestas as (
        select t.*, (row_number() over (
            partition by evaluation_id
            order by case when p_ultimas then employee_id end, submitted_at desc, id desc) - 1) as i
        from elegidas t
        where not p_ultimas or turno = 1
    )
    select coalesce(jsonb_object_agg(evaluation_id, paquete), '{}'::jsonb)
    from (
        select evaluation_id, jsonb_strip_nulls(jsonb_build_object(
            'e', jsonb_agg(employee_id order by i),
            'f', case when not p_ultimas then
                    jsonb_agg(floor(extract(epoch from submitted_at) * 1000)::bigint order by i) end,
            's', jsonb_object_agg(i, coalesce(review_status, '')) filter (where review_status is distinct from 'Revisado'),
            'r', jsonb_object_agg(i, relevo_de) filter (where relevo_de is not null),
            'v', jsonb_object_agg(i, jsonb_build_array(reviewed_by, reviewed_at)) filter (where reviewed_by is not null),
            'g', jsonb_object_agg(i, (
                    select jsonb_object_agg(n.key, case
                        when jsonb_typeof(n.value) <> 'object' then n.value
                        when jsonb_typeof(n.value->'items') = 'array' then
                            (n.value - 'question' - 'items') || jsonb_build_object('items', (
                                select coalesce(jsonb_agg(jsonb_build_object('status', x->'status') order by k), '[]'::jsonb)
                                from jsonb_array_elements(n.value->'items') with ordinality as it(x, k)))
                        else n.value - 'question' end)
                    from jsonb_each(grades_json) n
                )) filter (where jsonb_typeof(grades_json) = 'object' and grades_json <> '{}'::jsonb)
        )) as paquete
        from puestas
        group by evaluation_id
    ) x;
$$;

grant execute on function public.respuestas_resumidas(jsonb, boolean, timestamptz) to anon, authenticated;

-- La tabla sólo tenía índice por su id: cada consulta de una persona o de una
-- encuesta —todas las del panel— la recorría entera.
create index if not exists evaluation_responses_por_persona on public.evaluation_responses (employee_id, evaluation_id);
create index if not exists evaluation_responses_por_encuesta on public.evaluation_responses (evaluation_id, submitted_at desc);
