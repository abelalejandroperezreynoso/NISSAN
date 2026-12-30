-- El estándar de 5S cuelga del área, no de quien lo hizo
-- ------------------------------------------------------
-- La gente cambia de área seguido: el estándar se queda en su área y lo sigue quien
-- esté en ella. De cada responsable se guarda el área que tenía al ponerlo, que es lo
-- que dice después que ya se cambió.
--
-- Se puede correr las veces que haga falta.

alter table public.estandares_5s add column if not exists area_id uuid references public.areas (id) on delete set null;
alter table public.estandares_5s_personas add column if not exists area_id uuid;
create index if not exists estandares_5s_area on public.estandares_5s (area_id);

notify pgrst, 'reload schema';
