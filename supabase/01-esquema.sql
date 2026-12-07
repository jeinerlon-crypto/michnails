-- =====================================================================
-- Mich Nails · Base de datos en Supabase
-- Pégalo completo en Supabase > SQL Editor > New query > Run.
-- Se puede correr una sola vez en un proyecto nuevo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------

create table public.servicios (
  id          bigint generated always as identity primary key,
  grupo       text    not null default 'Extras' check (grupo in ('Manos','Pies','Extras')),
  nombre      text    not null check (char_length(nombre) between 2 and 60),
  descripcion text    not null default '' check (char_length(descripcion) <= 120),
  precio      integer not null check (precio >= 0),
  minutos     integer not null check (minutos between 5 and 480),
  activo      boolean not null default true,
  orden       integer not null default 0
);

-- Bloques de atención por día de la semana (0 = domingo ... 6 = sábado).
-- Un día sin bloques está cerrado.
create table public.horario (
  id     bigint generated always as identity primary key,
  dia    smallint not null check (dia between 0 and 6),
  inicio time     not null,
  fin    time     not null,
  check (fin > inicio)
);

create table public.citas (
  id        uuid primary key default gen_random_uuid(),
  codigo    text    not null unique,
  nombre    text    not null check (char_length(nombre) between 2 and 60),
  tel       text    not null check (tel ~ '^[0-9]{10}$'),
  fecha     date    not null,
  hora      time    not null,
  dur       integer not null check (dur between 5 and 480),
  servicios text    not null,
  total     integer not null check (total >= 0),
  estado    text    not null default 'Pendiente'
            check (estado in ('Pendiente','Confirmada','Completada','Cancelada')),
  creada    timestamptz not null default now(),
  -- Intervalo que ocupa la cita (inicio a fin).
  rango     tsrange generated always as
            (tsrange(fecha + hora, fecha + hora + dur * interval '1 minute')) stored,
  -- Regla de oro: dos citas activas nunca se cruzan.
  constraint sin_choques exclude using gist (rango with &&) where (estado <> 'Cancelada')
);
create index citas_fecha_idx on public.citas (fecha);

-- Usuarios que pueden entrar al panel de administración.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---------------------------------------------------------------------
-- 2. Seguridad (Row Level Security)
--    La clave "anon" de la página es pública: TODO lo que no esté
--    permitido aquí queda bloqueado para quien la use.
-- ---------------------------------------------------------------------

create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

alter table public.servicios enable row level security;
alter table public.horario   enable row level security;
alter table public.citas     enable row level security;
alter table public.admins    enable row level security;  -- sin políticas: nadie la lee por la API

-- Servicios: todos ven los activos; solo admin crea, edita o borra.
create policy "todos ven servicios activos" on public.servicios
  for select using (activo or public.es_admin());
create policy "admin gestiona servicios" on public.servicios
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Horario: público; solo admin lo cambia.
create policy "todos ven el horario" on public.horario
  for select using (true);
create policy "admin gestiona horario" on public.horario
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Citas: SOLO admin las ve y las cambia. Las clientas reservan, consultan
-- y cancelan únicamente a través de las funciones de abajo.
create policy "admin ve citas" on public.citas
  for select to authenticated using (public.es_admin());
create policy "admin cambia citas" on public.citas
  for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "admin borra citas" on public.citas
  for delete to authenticated using (public.es_admin());

-- Doble seguro: nadie inserta citas directo en la tabla.
revoke insert on public.citas from anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Funciones que usa la página
-- ---------------------------------------------------------------------

-- Horas ocupadas de un día, SIN nombres ni celulares.
create or replace function public.horas_ocupadas(p_fecha date)
returns table (hora time, dur integer)
language sql stable security definer set search_path = ''
as $$
  select c.hora, c.dur
  from public.citas c
  where c.fecha = p_fecha and c.estado <> 'Cancelada'
  order by c.hora;
$$;

-- Reserva una cita. Calcula precio y duración con los datos de la base
-- (no confía en lo que mande la página) y devuelve un código de 8 letras
-- con el que la clienta puede consultar o cancelar.
create or replace function public.reservar(
  p_nombre text, p_tel text, p_fecha date, p_hora time, p_servicios bigint[]
)
returns table (codigo text, fecha date, hora time, dur integer, servicios text, total integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ahora   timestamp := (now() at time zone 'America/Bogota');
  v_tel     text := regexp_replace(coalesce(p_tel, ''), '\D', '', 'g');
  v_nombre  text := trim(coalesce(p_nombre, ''));
  v_ids     bigint[];
  v_dur     integer;
  v_total   integer;
  v_nombres text;
  v_n       integer;
  v_codigo  text;
  v_ini     integer := extract(epoch from p_hora)::integer / 60;
begin
  if length(v_tel) = 12 and left(v_tel, 2) = '57' then v_tel := substr(v_tel, 3); end if;
  if char_length(v_nombre) < 2 or char_length(v_nombre) > 60 then
    raise exception 'Escribe tu nombre.';
  end if;
  if v_tel !~ '^[0-9]{10}$' then
    raise exception 'Escribe un celular de 10 dígitos.';
  end if;

  v_ids := array(select distinct unnest(coalesce(p_servicios, '{}')));
  if cardinality(v_ids) = 0 then raise exception 'Elige al menos un servicio.'; end if;

  select coalesce(sum(s.minutos), 0), coalesce(sum(s.precio), 0),
         string_agg(s.nombre, ', ' order by s.orden, s.id), count(*)
    into v_dur, v_total, v_nombres, v_n
  from public.servicios s
  where s.id = any (v_ids) and s.activo;

  if v_n <> cardinality(v_ids) then
    raise exception 'Algún servicio ya no está disponible. Recarga la página.';
  end if;
  if p_fecha is null or p_hora is null then raise exception 'Elige día y hora.'; end if;
  if p_fecha < v_ahora::date or p_fecha > v_ahora::date + 60 then
    raise exception 'Elige una fecha dentro de los próximos 60 días.';
  end if;
  if p_fecha + p_hora < v_ahora + interval '30 minutes' then
    raise exception 'Esa hora ya pasó. Elige otra.';
  end if;
  if not exists (
    select 1 from public.horario h
    where h.dia = extract(dow from p_fecha)
      and v_ini >= extract(epoch from h.inicio)::integer / 60
      and v_ini + v_dur <= extract(epoch from h.fin)::integer / 60
  ) then
    raise exception 'Esa hora está fuera del horario de atención.';
  end if;
  -- Freno anti-spam: máximo 3 citas próximas por celular.
  if (select count(*) from public.citas c
      where c.tel = v_tel and c.estado in ('Pendiente', 'Confirmada')
        and c.fecha + c.hora > v_ahora) >= 3 then
    raise exception 'Ya tienes 3 citas próximas. Escríbele a Mich para agendar más.';
  end if;

  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.citas (codigo, nombre, tel, fecha, hora, dur, servicios, total)
      values (v_codigo, v_nombre, v_tel, p_fecha, p_hora, v_dur, v_nombres, v_total);
      exit;
    exception
      when unique_violation    then null;  -- código repetido: prueba con otro
      when exclusion_violation then raise exception 'Esa hora se acaba de ocupar. Elige otra.';
    end;
  end loop;

  return query select v_codigo, p_fecha, p_hora, v_dur, v_nombres, v_total;
end;
$$;

-- Consulta citas por sus códigos (los que guarda el celular de la clienta).
create or replace function public.ver_citas(p_codigos text[])
returns table (codigo text, nombre text, fecha date, hora time, dur integer,
               servicios text, total integer, estado text)
language sql stable security definer set search_path = ''
as $$
  select c.codigo, c.nombre, c.fecha, c.hora, c.dur, c.servicios, c.total, c.estado
  from public.citas c
  where c.codigo = any (
    select upper(trim(x)) from unnest(p_codigos[1:20]) as x
  )
  order by c.fecha, c.hora;
$$;

-- Cancela una cita propia (solo si aún no pasó y no está completada).
create or replace function public.cancelar_cita(p_codigo text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.citas c
     set estado = 'Cancelada'
   where c.codigo = upper(trim(p_codigo))
     and c.estado in ('Pendiente', 'Confirmada')
     and c.fecha >= (now() at time zone 'America/Bogota')::date;
  return found;
end;
$$;

revoke execute on function public.reservar(text, text, date, time, bigint[]) from public;
revoke execute on function public.horas_ocupadas(date)                       from public;
revoke execute on function public.ver_citas(text[])                          from public;
revoke execute on function public.cancelar_cita(text)                        from public;
grant  execute on function public.reservar(text, text, date, time, bigint[]) to anon, authenticated;
grant  execute on function public.horas_ocupadas(date)                       to anon, authenticated;
grant  execute on function public.ver_citas(text[])                          to anon, authenticated;
grant  execute on function public.cancelar_cita(text)                        to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Datos iniciales (de ejemplo: cámbialos por los reales)
-- ---------------------------------------------------------------------

insert into public.servicios (grupo, nombre, descripcion, precio, minutos, orden) values
  ('Manos',  'Manicure clásico',        'Limado, cutícula e hidratación',     25000,  45, 1),
  ('Manos',  'Manicure semipermanente', 'Esmalte en gel de larga duración',   45000,  60, 2),
  ('Manos',  'Uñas acrílicas',          'Extensión y diseño a tu gusto',      80000, 120, 3),
  ('Pies',   'Pedicure clásico',        'Cuidado completo de pies',           35000,  60, 4),
  ('Pies',   'Pedicure spa',            'Exfoliación, masaje e hidratación',  55000,  75, 5),
  ('Extras', 'Decoración (nail art)',   'Detalles, piedras y diseños',        15000,  20, 6);

-- Lunes (1) a sábado (6): 9:00–13:00 y 14:00–18:00. Domingo cerrado.
insert into public.horario (dia, inicio, fin)
select d, b.inicio, b.fin
from generate_series(1, 6) as d,
     (values (time '09:00', time '13:00'), (time '14:00', time '18:00')) as b (inicio, fin);
