-- A quién está desarrollando como líder cada supervisor que no tiene ninguno
-- --------------------------------------------------------------------------
-- Una fila por supervisor: la persona elegida, su fecha compromiso y cuántas veces
-- se ha vuelto a comprometer con la misma persona. La usa `32-lideres.js`.
--
-- Se puede correr las veces que haga falta.

create table if not exists public.lideres_desarrollo (
    supervisor_id  text primary key,
    empleado_id    text not null,
    fecha          date not null,
    veces          integer not null default 1,
    creado_en      timestamptz not null default now()
);
create index if not exists lideres_desarrollo_empleado on public.lideres_desarrollo (empleado_id);

alter table public.lideres_desarrollo enable row level security;
drop policy if exists lideres_desarrollo_lectura on public.lideres_desarrollo;
create policy lideres_desarrollo_lectura on public.lideres_desarrollo for select to anon, authenticated using (true);
drop policy if exists lideres_desarrollo_alta on public.lideres_desarrollo;
create policy lideres_desarrollo_alta on public.lideres_desarrollo for insert to anon, authenticated with check (true);
drop policy if exists lideres_desarrollo_cambio on public.lideres_desarrollo;
create policy lideres_desarrollo_cambio on public.lideres_desarrollo for update to anon, authenticated using (true) with check (true);
drop policy if exists lideres_desarrollo_baja on public.lideres_desarrollo;
create policy lideres_desarrollo_baja on public.lideres_desarrollo for delete to anon, authenticated using (true);
-- El cierre de la base, como en las demás tablas (`sql/cierre-de-la-base.sql`).
drop policy if exists con_sesion on public.lideres_desarrollo;
create policy con_sesion on public.lideres_desarrollo as restrictive for all to anon, authenticated
    using ((select public.sesion_ok())) with check ((select public.sesion_ok()));

notify pgrst, 'reload schema';
