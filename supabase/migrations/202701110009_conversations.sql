-- Messages between a reader and a storyteller. Additive and idempotent: safe to run twice. Needs
-- 202701110006_named_reactions.sql. Until it is applied, the button and the pages are hidden.
-- Browsers never read these tables. The server lets only the two people read a conversation, and an
-- administrator only while a report about it is open.

-- "People may ask to contact me". Off for everyone until they say yes. asked_at: the question is asked once.
alter table public.member_choices add column if not exists contact_open boolean not null default false;
alter table public.member_choices add column if not exists contact_asked_at timestamptz;

-- asker_id wrote first, about a story of owner_id. asked: only that first message exists, and nothing
-- more can be sent. declined: the asker is not told. closed: by an administrator.
-- story_id becomes null when the story is deleted: the conversation and its reports stay, so nobody can
-- erase a reported conversation by deleting a story. Deleting an account does delete its conversations.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  story_id uuid references public.stories(id) on delete set null,
  asker_id uuid not null references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'accepted', 'declined', 'closed')),
  last_at timestamptz not null default now(),
  last_by uuid,
  asker_read_at timestamptz,
  owner_read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint conversations_pair_key unique (asker_id, owner_id),
  constraint conversations_two_people check (asker_id <> owner_id)
);
create index if not exists conversations_owner_idx on public.conversations (owner_id, last_at desc);
create index if not exists conversations_story_idx on public.conversations (story_id);

create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists conversation_messages_idx on public.conversation_messages (conversation_id, created_at desc);
create index if not exists conversation_messages_sender_idx on public.conversation_messages (sender_id);

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('post', 'comment', 'profile', 'conversation'));

-- Its reports and the news about it go with a conversation.
create or replace function public.remove_conversation_traces() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.reports where target_type = 'conversation' and target_id = old.id::text;
  delete from public.notifications where type in ('contact_asked', 'contact_accepted', 'contact_message') and detail = old.id::text;
  return old;
end $$;
drop trigger if exists conversations_remove_traces on public.conversations;
create trigger conversations_remove_traces after delete on public.conversations for each row execute function public.remove_conversation_traces();
revoke all on function public.remove_conversation_traces() from PUBLIC, anon, authenticated;

alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
revoke all on public.conversations from PUBLIC, anon, authenticated;
revoke all on public.conversation_messages from PUBLIC, anon, authenticated;
grant all on public.conversations to service_role;
grant all on public.conversation_messages to service_role;
