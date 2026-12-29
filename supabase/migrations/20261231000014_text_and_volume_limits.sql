-- ============================================================
-- KULTURA — Topes de listas y mensajes también en la base
--
-- La API ya pone estos topes; la base los repite, más holgados, para que el
-- uso normal no los note:
--   - nombre de una lista: 100 caracteres (la API, 80);
--   - listas por persona: 1.000;
--   - mensajes por persona: 30 por minuto (la API, 10), con la fecha del
--     servidor.
--
-- Solo cuentan las escrituras con la sesión de la persona (`auth.uid()`); el
-- service role no cambia. Las funciones van en `private`: la API no las publica.
--
-- Solo añade y el código no cambia (CLAUDE.md: un solo PR). Sin cambio de
-- tipos: `src/types/supabase.ts` no cambia.
--
-- Deshacer:
--   drop trigger messages_volume_limit on public.messages;
--   drop trigger lists_volume_limit on public.lists;
--   drop function private.messages_volume_limit();
--   drop function private.lists_volume_limit();
--   drop index public.messages_sender_created_idx;
--   alter table public.lists drop constraint lists_name_length;
-- ============================================================

-- `not valid`: no revisa las filas que ya hay, solo las que se escriban.
alter table public.lists
  add constraint lists_name_length check (char_length(name) <= 100) not valid;

create index if not exists messages_sender_created_idx
  on public.messages (sender_id, created_at desc);

create or replace function private.messages_volume_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  new.created_at := clock_timestamp();
  -- Uno a uno por persona: sin esto, varios envíos a la vez no se verían entre sí.
  perform pg_advisory_xact_lock(hashtextextended('messages:' || auth.uid()::text, 0));
  if (
    select count(*) from public.messages m
     where m.sender_id = auth.uid()
       and m.created_at > clock_timestamp() - interval '1 minute'
  ) >= 30 then
    raise exception 'messages: volume limit' using errcode = 'P0001';
  end if;
  return new;
end
$$;

create or replace function private.lists_volume_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('lists:' || auth.uid()::text, 0));
  if (select count(*) from public.lists l where l.owner_id = auth.uid()) >= 1000 then
    raise exception 'lists: volume limit' using errcode = 'P0001';
  end if;
  return new;
end
$$;

revoke all on function private.messages_volume_limit() from public, anon, authenticated;
revoke all on function private.lists_volume_limit() from public, anon, authenticated;

create or replace trigger messages_volume_limit
  before insert on public.messages
  for each row execute function private.messages_volume_limit();

create or replace trigger lists_volume_limit
  before insert on public.lists
  for each row execute function private.lists_volume_limit();
