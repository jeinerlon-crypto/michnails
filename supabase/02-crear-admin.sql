-- =====================================================================
-- Mich Nails · Dar permiso de administradora
-- 1. Primero crea el usuario en Supabase > Authentication > Users >
--    Add user > Create new user (correo + contraseña, "Auto Confirm").
-- 2. Cambia el correo de abajo por ese mismo correo y corre esto.
-- =====================================================================

insert into public.admins (user_id)
select id from auth.users where email = 'CORREO-DE-MICH@ejemplo.com';

-- Debe mostrar 1 fila. Si sale vacío, el correo no coincide.
select u.email from public.admins a join auth.users u on u.id = a.user_id;
