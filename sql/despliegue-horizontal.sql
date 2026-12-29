-- Despliegue horizontal: qué hizo cada supervisor con un incidente
-- ------------------------------------------------------------------
-- Una encuesta de incidente sólo pedía la firma de enterado, y eso cubre los
-- niveles 1 y 2 del punto 3 de la auditoría de las 5 Reglas (difundir). Los
-- niveles 3 a 5 piden que el supervisor revise si aplica en su área, ponga una
-- contramedida y la siga; con la encuesta no había dónde apuntarlo.
--
-- Una fila por incidente y supervisor. `cerrada_en` es cuando la contramedida
-- quedó puesta, con su foto.
--
-- Y `evaluations.incidente_de`: si el incidente fue de mantenimiento o de otro
-- departamento, que es lo que separa los niveles 1 y 4 de los 2 y 5. Nulo es
-- «sin marcar».
--
-- Se puede correr las veces que haga falta.

alter table public.evaluations add column if not exists incidente_de text;
alter table public.evaluations drop constraint if exists evaluations_incidente_de_check;
alter table public.evaluations add constraint evaluations_incidente_de_check
    check (incidente_de is null or incidente_de in ('mantenimiento', 'otro'));

create table if not exists public.despliegue_horizontal (
    evaluation_id     text not null,
    employee_id       text not null,
    aplica            boolean not null,
    motivo            text,
    equipo            text,
    contramedida      text,
    fecha_compromiso  date,
    cerrada_en        timestamptz,
    foto              text,
    actualizado_en    timestamptz not null default now(),
    primary key (evaluation_id, employee_id)
);

create index if not exists despliegue_horizontal_persona on public.despliegue_horizontal (employee_id);

alter table public.despliegue_horizontal enable row level security;

drop policy if exists "despliegue_horizontal_lectura" on public.despliegue_horizontal;
create policy "despliegue_horizontal_lectura" on public.despliegue_horizontal
    for select to anon, authenticated using (true);
drop policy if exists "despliegue_horizontal_alta" on public.despliegue_horizontal;
create policy "despliegue_horizontal_alta" on public.despliegue_horizontal
    for insert to anon, authenticated with check (true);
drop policy if exists "despliegue_horizontal_cambio" on public.despliegue_horizontal;
create policy "despliegue_horizontal_cambio" on public.despliegue_horizontal
    for update to anon, authenticated using (true) with check (true);
drop policy if exists "despliegue_horizontal_baja" on public.despliegue_horizontal;
create policy "despliegue_horizontal_baja" on public.despliegue_horizontal
    for delete to anon, authenticated using (true);

-- El cierre de la base, como en las demás tablas (`sql/cierre-de-la-base.sql`).
drop policy if exists con_sesion on public.despliegue_horizontal;
create policy con_sesion on public.despliegue_horizontal as restrictive for all to anon, authenticated
    using ((select public.sesion_ok())) with check ((select public.sesion_ok()));
