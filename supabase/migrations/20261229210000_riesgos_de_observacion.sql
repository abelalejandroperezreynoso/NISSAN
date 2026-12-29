-- Los hallazgos de la observación pasan a la evaluación de riesgos
-- ----------------------------------------------------------------
-- Cada punto marcado «Requiere mejorar» en una observación llenada en la aplicación
-- (`answers_json.__observacion`) crea su riesgo, con la fuente ② «Observación del
-- trabajo», para que el supervisor lo evalúe y le ponga contramedida.
--
-- Va en un disparador para que la observación y sus riesgos se guarden juntos: o
-- entran los dos o ninguno.
--
-- Se puede correr las veces que haga falta.

alter table public.riesgos add column if not exists observacion_id bigint;
alter table public.riesgos add column if not exists observacion_punto text;
create unique index if not exists riesgos_de_observacion on public.riesgos (observacion_id, observacion_punto);

create or replace function public.riesgos_de_la_observacion() returns trigger
language plpgsql set search_path = public as $$
declare
    h jsonb := new.answers_json -> '__observacion';
begin
    with puntos as (
        select 'Lejana ' || n as punto, v from jsonb_array_elements(h -> 'lejana') with ordinality as x(v, n)
        union all
        select 'Cercana ' || n, v from jsonb_array_elements(h -> 'cercana') with ordinality as x(v, n)
    ), hallazgos as (
        select punto, trim(v ->> 't') as texto, count(*) over () as cuantos
        from puntos where v ->> 'r' = 'm' and trim(coalesce(v ->> 't', '')) <> ''
    )
    insert into public.riesgos (supervisor_id, detectado_por, fecha, fuente, equipo, peligro, contramedida, observacion_id, observacion_punto)
    select new.employee_id, new.employee_id, (h ->> 'fecha')::date, 2, h ->> 'actividad', texto,
           -- Con un solo hallazgo la propuesta es la suya; con varios no se sabe de cuál.
           case when cuantos = 1 then coalesce(nullif(trim(h ->> 'kaizenFinal'), ''), nullif(trim(h ->> 'kaizen'), '')) end,
           new.id, punto
    from hallazgos
    on conflict (observacion_id, observacion_punto) do nothing;
    return new;
end $$;

drop trigger if exists riesgos_de_la_observacion on public.evaluation_responses;
create trigger riesgos_de_la_observacion after insert on public.evaluation_responses
    for each row when (new.answers_json ? '__observacion')
    execute function public.riesgos_de_la_observacion();
