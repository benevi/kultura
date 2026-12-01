-- ============================================================
-- KULTURA — Fase 8.5 C0b: volver a escribirse tras salir de una conversación
--
-- Hallazgo C1 de la auditoría de Chat. `create_conversation_with_members`
-- encontraba la conversación de la pareja (`user_low`, `user_high`) y la
-- devolvía tal cual, sin volver a meter a quien había salido («Salir del
-- chat», F-11):
--   - quien salió pulsaba «Nueva conversación» → `/chat/<id>` → 404 (ya no
--     es miembro);
--   - quien se quedó veía «Ya no está en el chat» y no podía escribir
--     (`can_send_message` exige que el otro siga dentro).
-- Solo se arreglaba si salía también el segundo (entonces se borra).
--
-- Ahora, si la conversación ya existe y los dos seguís siendo amigos sin
-- bloqueo, se vuelve a meter a quien falte (quien llama o el otro), con el
-- historial de siempre (decisión Q2 de Víctor, 01-12-2026): es lo mismo que
-- pasaría si los dos hubieran salido y se abriera una nueva.
-- Sin amistad o con bloqueo:
--   - si quien llama sigue dentro, se le devuelve la conversación como hasta
--     ahora (puede leerla; escribir lo decide la política de `messages`);
--   - si quien llama había salido, `not_friends` (P0005), el mismo error que
--     al abrir una nueva (no revela el bloqueo).
--
-- Solo cambia el cuerpo de la función (misma firma, mismos permisos): el
-- código desplegado la llama igual y `src/types/supabase.ts` no cambia.
--
-- Deshacer: volver a aplicar la función de 20261231000001_integrity_and_indexes.sql.
-- ============================================================

create or replace function public.create_conversation_with_members(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller        uuid;
  v_conversation  uuid;
  v_low           uuid;
  v_high          uuid;
  v_can_talk      boolean;
begin
  v_caller := auth.uid();

  if v_caller is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if target_user_id is null then
    raise exception 'missing_target_user_id' using errcode = 'P0002';
  end if;

  if v_caller = target_user_id then
    raise exception 'cannot_message_yourself' using errcode = 'P0003';
  end if;

  if not exists (select 1 from users where id = target_user_id) then
    raise exception 'target_user_not_found' using errcode = 'P0004';
  end if;

  v_low  := least(v_caller, target_user_id);
  v_high := greatest(v_caller, target_user_id);

  -- Amigos aceptados y sin bloqueo en ningún sentido.
  v_can_talk := exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = v_caller and receiver_id = target_user_id)
        or (requester_id = target_user_id and receiver_id = v_caller))
  ) and not exists (
    select 1 from blocks
    where (blocker_id = v_caller and blocked_id = target_user_id)
       or (blocker_id = target_user_id and blocked_id = v_caller)
  );

  -- La conversación de la pareja, si ya existe.
  select id into v_conversation
    from conversations
   where user_low = v_low and user_high = v_high;

  if v_conversation is null then
    -- Anteriores a la pareja ordenada (sin rellenar): solo si los dos siguen dentro.
    select cm1.conversation_id into v_conversation
      from conversation_members cm1
      join conversation_members cm2
        on cm1.conversation_id = cm2.conversation_id
       and cm2.user_id = target_user_id
     where cm1.user_id = v_caller
     limit 1;
  end if;

  if v_conversation is not null then
    if v_can_talk then
      -- C0b: quien salió (cualquiera de los dos) vuelve a entrar.
      insert into conversation_members (conversation_id, user_id)
      values (v_conversation, v_caller), (v_conversation, target_user_id)
      on conflict (conversation_id, user_id) do nothing;
      return v_conversation;
    end if;

    -- Sin amistad o con bloqueo: quien sigue dentro la puede leer; quien
    -- salió no vuelve a entrar.
    if exists (
      select 1 from conversation_members
       where conversation_id = v_conversation and user_id = v_caller
    ) then
      return v_conversation;
    end if;
    raise exception 'not_friends' using errcode = 'P0005';
  end if;

  -- Solo amigos aceptados y sin bloqueo abren una conversación nueva. El
  -- bloqueo da el mismo error que "no sois amigos" para no revelarlo.
  if not v_can_talk then
    raise exception 'not_friends' using errcode = 'P0005';
  end if;

  -- Dos peticiones a la vez: la segunda choca con conversations_pair_key y
  -- devuelve la de la primera.
  insert into conversations (user_low, user_high)
  values (v_low, v_high)
  on conflict (user_low, user_high) do nothing
  returning id into v_conversation;

  if v_conversation is null then
    select id into v_conversation
      from conversations
     where user_low = v_low and user_high = v_high;
    return v_conversation;
  end if;

  insert into conversation_members (conversation_id, user_id)
  values
    (v_conversation, v_caller),
    (v_conversation, target_user_id);

  return v_conversation;
end;
$$;

revoke all on function public.create_conversation_with_members(uuid) from public, anon;
grant execute on function public.create_conversation_with_members(uuid) to authenticated, service_role;
