-- =====================================================================
-- Mich Nails · Mejoras (diciembre 2026)
-- Córrelo UNA vez, DESPUÉS de 01-esquema.sql:
--   Supabase > SQL Editor > New query > pega todo > Run.
-- Agrega:
--   · 15 minutos de margen entre citas para arreglar el lugar
--   · bloqueo de días u horas (festivos, vacaciones, imprevistos)
--   · regla de cancelación (por defecto, mínimo 24 horas antes)
--   · precios "desde" para servicios de precio variable
--   · una tabla de ajustes que Mich puede cambiar desde el panel
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Ajustes generales (una sola fila)
-- ---------------------------------------------------------------------
create table if not exists public.ajustes (
  id             smallint primary key default 1 check (id = 1),
  margen_min     integer not null default 15 check (margen_min between 0 and 120),     -- minutos entre citas
  horas_cancelar integer not null default 24 check (horas_cancelar between 0 and 168), -- aviso mínimo para cancelar
  dias_max       integer not null default 60 check (dias_max between 1 and 180),       -- hasta cuántos días adelante se reserva
  max_citas      integer not null default 3  check (max_citas between 1 and 20)        -- citas próximas por celular
);
insert into public.ajustes (id) values (1) on conflict (id) do nothing;

alter table public.ajustes enable row level security;
drop policy if exists "todos ven los ajustes" on public.ajustes;
drop policy if exists "admin cambia los ajustes" on public.ajustes;
create policy "todos ven los ajustes" on public.ajustes
  for select using (true);
create policy "admin cambia los ajustes" on public.ajustes
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- ---------------------------------------------------------------------
-- 2. Servicios con precio "desde"
-- ---------------------------------------------------------------------
alter table public.servicios add column if not exists desde boolean not null default false;
update public.servicios set desde = true
 where nombre in ('Uñas acrílicas', 'Decoración (nail art)');

-- ---------------------------------------------------------------------
-- 3. Citas: margen de limpieza dentro del intervalo que ocupa
-- ---------------------------------------------------------------------
alter table public.citas drop constraint if exists sin_choques;
alter table public.citas drop column if exists rango;
-- Las citas que ya existían quedan con margen 0; las nuevas toman el de ajustes.
alter table public.citas add column if not exists margen integer not null default 0
  check (margen between 0 and 120);
alter table public.citas add column if not exists desde boolean not null default false;
alter table public.citas add column rango tsrange generated always as
  (tsrange(fecha + hora, fecha + hora + (dur + margen) * interval '1 minute')) stored;
-- Regla de oro: dos citas activas (con su margen) nunca se cruzan.
alter table public.citas add constraint sin_choques
  exclude using gist (rango with &&) where (estado <> 'Cancelada');

-- ---------------------------------------------------------------------
-- 4. Bloqueos: días completos u horas en que Mich no atiende
--    Solo la administradora los ve (el motivo es privado).
-- ---------------------------------------------------------------------
create table if not exists public.bloqueos (
  id     bigint generated always as identity primary key,
  fecha  date not null,
  inicio time,            -- vacío = todo el día
  fin    time,
  motivo text not null default '' check (char_length(motivo) <= 80),
  check ((inicio is null and fin is null) or (inicio is not null and fin is not null and fin > inicio))
);
create index if not exists bloqueos_fecha_idx on public.bloqueos (fecha);

alter table public.bloqueos enable row level security;
drop policy if exists "admin gestiona bloqueos" on public.bloqueos;
create policy "admin gestiona bloqueos" on public.bloqueos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- ---------------------------------------------------------------------
-- 5. Funciones actualizadas
-- ---------------------------------------------------------------------

-- Tramos ocupados de un día, SIN datos personales ni motivos.
--   tipo 'cita'    → dur ya incluye el margen de limpieza
--   tipo 'bloqueo' → tramo en que Mich no atiende
drop function if exists public.horas_ocupadas(date);
create function public.horas_ocupadas(p_fecha date)
returns table (hora time, dur integer, tipo text)
language sql stable security definer set search_path = ''
as $$
  select c.hora, c.dur + c.margen, 'cita'
  from public.citas c
  where c.fecha = p_fecha and c.estado <> 'Cancelada'
  union all
  select coalesce(b.inicio, time '00:00'),
         case when b.inicio is null then 1440
              else (extract(epoch from (b.fin - b.inicio)) / 60)::integer end,
         'bloqueo'
  from public.bloqueos b
  where b.fecha = p_fecha
  order by 1;
$$;

-- Días bloqueados completos en un rango (para mostrarlos como "Cerrado").
create or replace function public.dias_bloqueados(p_desde date, p_hasta date)
returns setof date
language sql stable security definer set search_path = ''
as $$
  select distinct b.fecha
  from public.bloqueos b
  where b.inicio is null
    and b.fecha between p_desde and least(p_hasta, p_desde + 180)
  order by 1;
$$;

drop function if exists public.reservar(text, text, date, time, bigint[]);
create function public.reservar(
  p_nombre text, p_tel text, p_fecha date, p_hora time, p_servicios bigint[]
)
returns table (codigo text, fecha date, hora time, dur integer, servicios text, total integer, desde boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_aj      public.ajustes;
  v_ahora   timestamp := (now() at time zone 'America/Bogota');
  v_tel     text := regexp_replace(coalesce(p_tel, ''), '\D', '', 'g');
  v_nombre  text := trim(coalesce(p_nombre, ''));
  v_ids     bigint[];
  v_dur     integer;
  v_total   integer;
  v_nombres text;
  v_desde   boolean;
  v_n       integer;
  v_codigo  text;
  v_ini     integer := extract(epoch from p_hora)::integer / 60;
begin
  select * into v_aj from public.ajustes a where a.id = 1;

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
         string_agg(s.nombre, ', ' order by s.orden, s.id), count(*), coalesce(bool_or(s.desde), false)
    into v_dur, v_total, v_nombres, v_n, v_desde
  from public.servicios s
  where s.id = any (v_ids) and s.activo;

  if v_n <> cardinality(v_ids) then
    raise exception 'Algún servicio ya no está disponible. Recarga la página.';
  end if;
  if p_fecha is null or p_hora is null then raise exception 'Elige día y hora.'; end if;
  if p_fecha < v_ahora::date or p_fecha > v_ahora::date + v_aj.dias_max then
    raise exception 'Elige una fecha dentro de los próximos % días.', v_aj.dias_max;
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
  if exists (
    select 1 from public.bloqueos b
    where b.fecha = p_fecha
      and (b.inicio is null
           or (v_ini < extract(epoch from b.fin)::integer / 60
               and v_ini + v_dur > extract(epoch from b.inicio)::integer / 60))
  ) then
    raise exception 'Ese horario no está disponible. Elige otro.';
  end if;
  -- Freno anti-spam: máximo de citas próximas por celular.
  if (select count(*) from public.citas c
      where c.tel = v_tel and c.estado in ('Pendiente', 'Confirmada')
        and c.fecha + c.hora > v_ahora) >= v_aj.max_citas then
    raise exception 'Ya tienes % citas próximas. Escríbele a Mich para agendar más.', v_aj.max_citas;
  end if;

  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.citas (codigo, nombre, tel, fecha, hora, dur, margen, servicios, total, desde)
      values (v_codigo, v_nombre, v_tel, p_fecha, p_hora, v_dur, v_aj.margen_min, v_nombres, v_total, v_desde);
      exit;
    exception
      when unique_violation    then null;  -- código repetido: prueba con otro
      when exclusion_violation then raise exception 'Esa hora se acaba de ocupar. Elige otra.';
    end;
  end loop;

  return query select v_codigo, p_fecha, p_hora, v_dur, v_nombres, v_total, v_desde;
end;
$$;

drop function if exists public.ver_citas(text[]);
create function public.ver_citas(p_codigos text[])
returns table (codigo text, nombre text, fecha date, hora time, dur integer,
               servicios text, total integer, desde boolean, estado text)
language sql stable security definer set search_path = ''
as $$
  select c.codigo, c.nombre, c.fecha, c.hora, c.dur, c.servicios, c.total, c.desde, c.estado
  from public.citas c
  where c.codigo = any (
    select upper(trim(x)) from unnest(p_codigos[1:20]) as x
  )
  order by c.fecha, c.hora;
$$;

-- Cancela una cita propia respetando el aviso mínimo de ajustes.horas_cancelar.
create or replace function public.cancelar_cita(p_codigo text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_c     public.citas;
  v_h     integer;
  v_ahora timestamp := (now() at time zone 'America/Bogota');
begin
  select * into v_c from public.citas c where c.codigo = upper(trim(p_codigo));
  if not found or v_c.estado not in ('Pendiente', 'Confirmada') or v_c.fecha + v_c.hora <= v_ahora then
    return false;
  end if;
  select a.horas_cancelar into v_h from public.ajustes a where a.id = 1;
  if v_c.fecha + v_c.hora - v_ahora < make_interval(hours => v_h) then
    raise exception 'Faltan menos de % horas para tu cita. Para cancelarla, escríbele a Mich por WhatsApp.', v_h;
  end if;
  update public.citas c set estado = 'Cancelada' where c.id = v_c.id;
  return true;
end;
$$;

revoke execute on function public.horas_ocupadas(date)                       from public;
revoke execute on function public.dias_bloqueados(date, date)                from public;
revoke execute on function public.reservar(text, text, date, time, bigint[]) from public;
revoke execute on function public.ver_citas(text[])                          from public;
revoke execute on function public.cancelar_cita(text)                        from public;
grant  execute on function public.horas_ocupadas(date)                       to anon, authenticated;
grant  execute on function public.dias_bloqueados(date, date)                to anon, authenticated;
grant  execute on function public.reservar(text, text, date, time, bigint[]) to anon, authenticated;
grant  execute on function public.ver_citas(text[])                          to anon, authenticated;
grant  execute on function public.cancelar_cita(text)                        to anon, authenticated;
