-- La revisión anual del estándar de 5S
-- ------------------------------------
-- Un estándar se hace una vez por zona y se actualiza cuando algo cambia. Al año sin
-- tocarse se le pide a quien lo hizo confirmar que sigue igual: aquí queda el día.
--
-- Se puede correr las veces que haga falta.

alter table public.estandares_5s add column if not exists revisado_en date;

notify pgrst, 'reload schema';
