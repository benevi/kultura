-- ============================================================
-- Fase 8.5 · 3D-1 · Mapas de profundidad de la ficha (solo expande)
--
-- QUÉ HACE (nada la usa todavía; el código que la lea, 3D-3a, tolera que no
-- exista y entonces la ficha sale en 2D):
--   1. Tabla media_depth: una fila por IMAGEN (no por obra) con su máscara de
--      primer plano y su mapa de profundidad. La clave es la imagen
--      (`source_key` = proveedor/ruta sin tamaño): si la ficha cambia de imagen,
--      deja de encontrar mapas y nunca pinta unos desalineados.
--      La escribe SOLO la tarea de GitHub Actions (3D-2) con el service role.
--   2. Lectura pública SOLO de las filas listas (anon y authenticated): son
--      mapas en gris derivados de imágenes públicas del catálogo, sin datos de
--      usuarios. Anónimos incluidos, para que la ficha cacheada siga sirviendo.
--   3. Función media_depth_queue: qué obras con sala necesitan mapas (las que
--      están en alguna biblioteca, por número de personas). Devuelve obras y un
--      recuento, nunca usuarios. Solo la ejecuta el service role.
--   4. Bucket público «sala-depth» (lectura con la URL; sin políticas de
--      escritura: solo el service role), con tope de 200 KB por archivo.
--
-- Decisiones de Víctor (09-12-2026): mapas de TMDB y RAWG; caducan a los 180
-- días (TMDB §1.C, caché de 6 meses como mucho); la cola sale de las
-- bibliotecas, sin escribir desde la ficha.
-- ============================================================

create table if not exists public.media_depth (
  source_key   text primary key,                  -- proveedor/ruta de la imagen, sin tamaño
  provider     text not null check (provider in ('tmdb', 'rawg')),
  media_id     text not null,                     -- media.id (sin FK: la obra puede salir de media)
  status       text not null check (status in ('ready', 'rejected', 'failed')),
  mask_path    text,                              -- ruta en el bucket «sala-depth»
  depth_path   text,
  width        integer,                           -- tamaño de la imagen procesada
  height       integer,
  fg_ratio     real,                              -- parte de la imagen que es figura (0-1)
  focus_x      real,
  focus_y      real,
  bytes        integer not null default 0,        -- máscara + profundidad, para el tope de almacenamiento
  model        text not null,                     -- modelos y versiones con que se calculó
  reason       text,                              -- por qué se rechazó o falló (sin datos de usuarios)
  attempts     smallint not null default 0,
  computed_at  timestamptz not null default now(),
  check (status <> 'ready' or (mask_path is not null and depth_path is not null))
);

create index if not exists media_depth_media_idx on public.media_depth (media_id);
create index if not exists media_depth_provider_idx on public.media_depth (provider);
create index if not exists media_depth_computed_idx on public.media_depth (computed_at);

alter table public.media_depth enable row level security;

drop policy if exists "media_depth: lectura de listas" on public.media_depth;
create policy "media_depth: lectura de listas"
  on public.media_depth for select
  to anon, authenticated
  using (status = 'ready');

-- Desde 20261230000001 no se concede solo a anon. Escribe solo el service role.
grant select on public.media_depth to anon;
revoke insert, update, delete, truncate, references, trigger on public.media_depth from anon, authenticated;

-- Cola de la tarea: obras con sala (película, serie, juego y anime) que están
-- en alguna biblioteca, las más guardadas primero.
create or replace function public.media_depth_queue(p_limit integer default 40)
returns table (media_id text, type text, external_id text, backdrop text, poster text, owners bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select m.id, m.type, m.external_id, m.backdrop, m.poster, count(distinct um.user_id) as owners
  from public.media m
  join public.user_media um on um.media_id = m.id
  where m.type in ('movie', 'tv', 'game', 'anime')
  group by m.id
  order by owners desc, max(um.updated_at) desc, m.id
  limit least(greatest(coalesce(p_limit, 40), 1), 500)
$$;

revoke execute on function public.media_depth_queue(integer) from public, anon, authenticated;
grant execute on function public.media_depth_queue(integer) to service_role;

-- Bucket público de solo lectura; sin políticas de INSERT/UPDATE en storage.objects.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sala-depth', 'sala-depth', true, 204800, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 204800,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];
