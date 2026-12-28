-- El encargado de seguimiento de cada departamento: la persona que puede ver el
-- resumen de todos sus integrantes, sea o no su jefe. Uno por departamento; una
-- persona puede llevar varios, y no tiene que ser de ese departamento.
--
-- Lo define el administrador desde el asistente. `departamento` es el texto tal
-- cual va en `employees.department`, que es como lo compara la aplicación.
-- Sin la tabla nadie tiene el botón y el asistente dice qué script falta.
create table if not exists public.encargados_seguimiento (
    departamento    text primary key,
    employee_id     text not null,
    actualizado_en  timestamptz not null default now()
);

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
