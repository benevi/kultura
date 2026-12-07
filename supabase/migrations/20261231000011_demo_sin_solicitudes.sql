-- ============================================================
-- KULTURA — Fase 8.5: nadie manda solicitudes de amistad a la demo
--
-- La cuenta demo es compartida: la abre cualquiera desde la landing, sin
-- registrarse. Una solicitud de amistad a la demo enseñaba el nombre de quien
-- la mandaba a cualquiera que abriera la demo (pendiente de En0c, decisión de
-- Víctor: endurecer).
--
-- Qué cambia:
--   1. Trigger `friendships_no_request_to_demo` (BEFORE INSERT): rechaza
--      cualquier amistad nueva, pendiente o aceptada, entre una cuenta demo
--      (`auth.users.raw_app_meta_data ->> 'demo' = 'true'`, que solo pone el
--      service role) y una que no lo es. Cubre la solicitud normal y también
--      el enlace de invitación copiado desde la demo (src/lib/analytics/
--      invite.ts la crea aceptada con el service role). Error 42501, el mismo
--      que la RLS: la app ya lo traduce a «no se puede» sin decir el motivo
--      (`isRlsDenied`). Vale para cualquier camino, también el service role.
--      Las amistades de demo a demo (scripts/seed-demo.ts) siguen igual.
--   2. Política RESTRICTIVE `friendships_demo_only_accepted` (SELECT): la
--      sesión demo solo ve amistades aceptadas. Así deja de ver las
--      solicitudes pendientes que ya le hubieran mandado antes de esta
--      migración (no se borran: siguen siendo de quien las mandó, que las ve
--      y las puede cancelar).
--
-- Qué NO cambia: las amistades que ya existen (las aceptadas de la demo con
-- sus amigos de ejemplo, de demo a demo) y lo que ve o hace cualquier cuenta normal. La demo ya no
-- podía mandar, aceptar ni borrar nada (demo_no_*, 20261008000001).
--
-- Solo endurece (CLAUDE.md: un solo PR). La función del trigger es SECURITY
-- DEFINER para leer `auth.users`, pero no es llamable por la API (devuelve
-- `trigger` y se le quita EXECUTE), así que no va en security-allowlist.json.
-- No cambia `src/types/supabase.ts`.
--
-- Producción: se aplica a mano, después de fusionar, de la copia
-- (`backup.yml`) y del «sí» explícito de Víctor.
--
-- Deshacer:
--   drop trigger friendships_no_request_to_demo on public.friendships;
--   drop function public.friendships_no_request_to_demo();
--   drop policy friendships_demo_only_accepted on public.friendships;
-- ============================================================

create or replace function public.friendships_no_request_to_demo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
       select count(*) from auth.users u
        where u.id in (new.requester_id, new.receiver_id)
          and coalesce((u.raw_app_meta_data ->> 'demo')::boolean, false)
     ) = 1
  then
    raise exception 'friend request not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
alter function public.friendships_no_request_to_demo() owner to postgres;
revoke all on function public.friendships_no_request_to_demo() from public, anon, authenticated;

drop trigger if exists friendships_no_request_to_demo on public.friendships;
create trigger friendships_no_request_to_demo
  before insert on public.friendships
  for each row execute function public.friendships_no_request_to_demo();

drop policy if exists friendships_demo_only_accepted on public.friendships;
create policy friendships_demo_only_accepted on public.friendships
  as restrictive for select to authenticated
  using (not public.is_demo_session() or status = 'accepted');
