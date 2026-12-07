-- ============================================================
-- KULTURA — Fase 8.5 En0c: la demo no lee bibliotecas «Cualquiera con cuenta»
--
-- La cuenta demo es compartida: la abre cualquiera desde la landing, sin
-- registrarse. Con `library_visibility = 'public'` («Cualquiera con cuenta»)
-- una biblioteca la podía leer cualquier sesión, la demo incluida, así que en
-- la práctica la veía cualquiera sin cuenta propia (A4 de la auditoría de la
-- entrada, decisión Q8 = a).
--
-- Qué cambia: `can_read_library(p_owner)` deja de dar `true` por 'public'
-- cuando quien mira es la demo (`public.is_demo_session()`, que lee
-- `app_metadata.demo` del JWT; ese dato solo lo puede poner el service role).
-- Esa función es lo único que decide quién lee una biblioteca ajena:
--   - la política `user_media_select_visible` de `user_media`
--     (`user_id = auth.uid() or can_read_library(user_id)`);
--   - la app, que la llama por rpc (perfil, colección pública, nota
--     compartida), y con ella todo lo que sale de `user_media` (actividad,
--     círculo, estadísticas del perfil).
-- Ninguna otra función SECURITY DEFINER llamable por la API lee `user_media`
-- ni `library_visibility` (comprobado en kultura-test).
--
-- Qué NO cambia: la demo sigue leyendo su propia biblioteca y la de sus amigos
-- aceptados (con 'friends' o 'public': para un amigo, abrir más la biblioteca
-- no puede hacer que la vea menos); 'private' sigue siendo solo del dueño; las
-- cuentas normales leen igual que antes (con 'public', el `in` no añade nada).
-- Las listas públicas (que ve cualquiera, también sin cuenta) y los grupos
-- públicos no dependen de `library_visibility` y no se tocan aquí.
--
-- Solo endurece (CLAUDE.md: un solo PR): misma firma, mismo dueño, mismos
-- permisos (`authenticated` y `service_role`, nunca `anon`); sigue en
-- `supabase/security-allowlist.json`. No cambia `src/types/supabase.ts`.
-- Volver a aplicarla no cambia nada más.
--
-- Producción: se aplica a mano, después de fusionar, de la copia
-- (`backup.yml`) y del «sí» explícito de Víctor.
--
-- Deshacer: volver a crear la función como en
-- `20261101120001_identity_privacy.sql`.
--
-- Comprobación, sobre una biblioteca 'public' ajena:
--   select public.can_read_library('<id del dueño>');
--   -- con la sesión de la demo: false; con la de una cuenta normal: true
-- ============================================================

create or replace function public.can_read_library(p_owner uuid)
returns boolean language sql security definer stable
set search_path = public, pg_temp
as $$
  select p_owner = auth.uid()
      or exists (
        select 1 from public.users u
         where u.id = p_owner
           and (
             (u.library_visibility = 'public' and not public.is_demo_session())
             or (u.library_visibility in ('public', 'friends') and exists (
               select 1 from public.friendships f
                where f.status = 'accepted'
                  and ((f.requester_id = auth.uid() and f.receiver_id = p_owner)
                    or (f.receiver_id = auth.uid() and f.requester_id = p_owner))
             ))
           )
      );
$$;
revoke all on function public.can_read_library(uuid) from public, anon;
grant execute on function public.can_read_library(uuid) to authenticated, service_role;
