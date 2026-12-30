-- El ranking de líderes de trabajo de cada supervisor (punto 14 de la auditoría)
-- --------------------------------------------------------------------------
-- Una fila por supervisor: su gente en orden, quién está designado y las cifras del
-- día en que lo firmó; su firma y la de su jefe inmediato. Actualizarlo la reescribe.
--
-- Se puede correr las veces que haga falta.

create table if not exists public.lideres_grupo (
    supervisor_id  text primary key,
    lista          jsonb not null,
    firma          jsonb not null,
    firma_jefe     jsonb,
    actualizado_en timestamptz not null default now()
);

alter table public.lideres_grupo enable row level security;
drop policy if exists lideres_grupo_lectura on public.lideres_grupo;
create policy lideres_grupo_lectura on public.lideres_grupo for select to anon, authenticated using (true);
drop policy if exists lideres_grupo_alta on public.lideres_grupo;
create policy lideres_grupo_alta on public.lideres_grupo for insert to anon, authenticated with check (true);
drop policy if exists lideres_grupo_cambio on public.lideres_grupo;
create policy lideres_grupo_cambio on public.lideres_grupo for update to anon, authenticated using (true) with check (true);
drop policy if exists lideres_grupo_baja on public.lideres_grupo;
create policy lideres_grupo_baja on public.lideres_grupo for delete to anon, authenticated using (true);
-- El cierre de la base, como en las demás tablas (`sql/cierre-de-la-base.sql`).
drop policy if exists con_sesion on public.lideres_grupo;
create policy con_sesion on public.lideres_grupo as restrictive for all to anon, authenticated
    using ((select public.sesion_ok())) with check ((select public.sesion_ok()));

notify pgrst, 'reload schema';
