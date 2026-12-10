-- ============================================================
-- KULTURA — Fase 8.5 Av0h: permisos sobrantes de `notifications`
--
-- Hallazgo A23 de la auditoría de Avisos. Hoy:
--   - `anon` tiene SELECT, INSERT y DELETE sobre la tabla. La RLS los deja
--     en nada (ninguna política le deja ver, crear ni borrar un aviso), pero
--     sobran: sin sesión no se toca ningún aviso.
--   - `authenticated` tiene INSERT. Tampoco hay política que lo permita: los
--     avisos solo los crea el servidor con el service role
--     (recomendaciones, invitaciones a lista o grupo, «se unió con tu
--     invitación»).
--
-- Se quitan esos permisos. `authenticated` conserva lo que usa el código con
-- la sesión de la persona, siempre sobre sus propios avisos (RLS):
--   - SELECT: la lista de Avisos, el número de la campana, las invitaciones
--     a grupo pendientes;
--   - UPDATE (`read_at`): marcar como leído;
--   - DELETE: al rechazar una invitación a un grupo se borra su aviso.
-- El service role no cambia.
--
-- Solo endurece y el código ya no dependía de lo que se quita (CLAUDE.md:
-- un solo PR). Sin cambio de esquema: `src/types/supabase.ts` no cambia.
--
-- Deshacer:
--   grant select, insert, delete on public.notifications to anon;
--   grant insert on public.notifications to authenticated;
-- ============================================================

revoke all on table public.notifications from anon;
revoke insert on table public.notifications from authenticated;
