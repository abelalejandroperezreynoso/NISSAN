-- Los encargados de seguimiento de cada departamento: quienes pueden ver el
-- resumen de todos sus integrantes, sean o no sus jefes. Sin límite: los que haga
-- falta por departamento, y una persona puede llevar varios sin ser de ellos.
--
-- Lo define el administrador desde el asistente. `departamento` es el texto tal
-- cual va en `employees.department`, que es como lo compara la aplicación.
-- Sin la tabla nadie tiene el botón y el asistente dice qué script falta.
create table if not exists public.encargados_seguimiento (
    departamento    text not null,
    employee_id     text not null,
    actualizado_en  timestamptz not null default now()
);

-- La llave empezó siendo sólo el departamento, uno por cada uno.
alter table public.encargados_seguimiento drop constraint if exists encargados_seguimiento_pkey;
alter table public.encargados_seguimiento add constraint encargados_seguimiento_pkey primary key (departamento, employee_id);

create index if not exists encargados_seguimiento_persona on public.encargados_seguimiento (employee_id);

alter table public.encargados_seguimiento enable row level security;

drop policy if exists "encargados_seguimiento_lectura" on public.encargados_seguimiento;
create policy "encargados_seguimiento_lectura" on public.encargados_seguimiento
    for select to anon, authenticated using (true);
drop policy if exists "encargados_seguimiento_alta" on public.encargados_seguimiento;
create policy "encargados_seguimiento_alta" on public.encargados_seguimiento
    for insert to anon, authenticated with check (true);
drop policy if exists "encargados_seguimiento_cambio" on public.encargados_seguimiento;
create policy "encargados_seguimiento_cambio" on public.encargados_seguimiento
    for update to anon, authenticated using (true) with check (true);
drop policy if exists "encargados_seguimiento_baja" on public.encargados_seguimiento;
create policy "encargados_seguimiento_baja" on public.encargados_seguimiento
    for delete to anon, authenticated using (true);
