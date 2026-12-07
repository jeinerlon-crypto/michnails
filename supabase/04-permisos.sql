-- =====================================================================
-- Mich Nails · Permisos para la API de Supabase
-- Córrelo UNA vez, DESPUÉS de 01-esquema.sql y 03-mejoras.sql.
--
-- Por qué: desde 2026, en los proyectos nuevos de Supabase las tablas
-- no quedan visibles para la página hasta darles permiso (GRANT).
-- Las reglas RLS siguen decidiendo QUÉ filas ve cada quien: estos
-- permisos solo abren la puerta, no saltan la seguridad.
-- =====================================================================

grant usage on schema public to anon, authenticated;

-- Lo que cualquier visitante necesita leer (catálogo, horario y reglas).
grant select on public.servicios, public.horario, public.ajustes to anon, authenticated;

-- Lo que solo la administradora puede cambiar (RLS exige estar en "admins").
grant insert, update, delete on public.servicios to authenticated;
grant insert, update, delete on public.horario   to authenticated;
grant update                 on public.ajustes   to authenticated;
grant select, insert, update, delete on public.bloqueos to authenticated;
grant select, update, delete on public.citas     to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- La función que revisa si el usuario es administradora.
grant execute on function public.es_admin() to anon, authenticated;

-- A propósito NO se da ningún permiso a visitantes (anon) sobre
-- citas, bloqueos ni admins: las clientas solo usan las funciones
-- reservar, ver_citas, cancelar_cita, horas_ocupadas y dias_bloqueados.
