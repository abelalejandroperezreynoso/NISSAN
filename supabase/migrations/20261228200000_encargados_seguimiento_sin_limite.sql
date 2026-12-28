-- Sin límite de encargados de seguimiento por departamento: la llave pasa a ser
-- el departamento y la persona. Lo ya guardado se queda como está.
alter table public.encargados_seguimiento drop constraint if exists encargados_seguimiento_pkey;
alter table public.encargados_seguimiento add constraint encargados_seguimiento_pkey primary key (departamento, employee_id);
