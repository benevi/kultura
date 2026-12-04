-- ============================================================
-- KULTURA — Fase 8.5 Av0b2: avisos de cuentas ya borradas (un solo uso)
--
-- Av0b (#386) hace que, desde ahora, borrar una cuenta borre también los
-- avisos que dejó en bandejas ajenas. Los de cuentas borradas antes siguen
-- ahí con su nombre y, en las recomendaciones, su mensaje. Esta migración
-- los borra una vez, con los mismos criterios que `deleteAccountNow`:
--   - `recommendation`, `list_invite` y `group_invite` cuyo
--     `payload->>'fromUserId'` ya no existe en `auth.users`;
--   - `invite_accepted` cuyo `payload->>'userId'` ya no existe.
-- Se compara como texto: un valor que no sea un uuid no rompe la migración
-- (y tampoco es de ninguna cuenta existente). Los avisos sin esa clave no se
-- tocan.
--
-- Solo datos: no cambia el esquema, ni permisos, ni `src/types/supabase.ts`.
-- Volver a aplicarla no hace nada. Sin `CASCADE`: `notifications` no tiene
-- claves ajenas que apunten a ella.
--
-- Producción: se aplica a mano, después de fusionar, de la copia
-- (`backup.yml`) y del «sí» explícito de Víctor. No se puede deshacer salvo
-- desde esa copia.
-- ============================================================

delete from public.notifications n
where n.type in ('recommendation', 'list_invite', 'group_invite')
  and n.payload ? 'fromUserId'
  and not exists (
    select 1 from auth.users u where u.id::text = n.payload->>'fromUserId'
  );

delete from public.notifications n
where n.type = 'invite_accepted'
  and n.payload ? 'userId'
  and not exists (
    select 1 from auth.users u where u.id::text = n.payload->>'userId'
  );
