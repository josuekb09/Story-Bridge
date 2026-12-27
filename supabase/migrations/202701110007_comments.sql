-- Comments under a story that appear at once, with one level of replies. Uses public.comments, which
-- held the messages. Additive and idempotent: safe to run twice. Until it is applied, every new
-- message waits for the author, as before.

-- No existing row changes. A message that waits or was refused keeps that state: its writer was told
-- that only the author would see it. The default stays 'waiting', so a forgotten state shows nothing.
-- reported: hidden after several reports, until an administrator looks.
alter table public.comments drop constraint if exists comments_state_check;
alter table public.comments add constraint comments_state_check check (state in ('waiting', 'accepted', 'refused', 'hidden', 'reported'));
-- Set when an administrator decided that a reported comment stays: reports no longer hide it.
alter table public.comments add column if not exists reviewed_at timestamptz;

-- The author of a story in this table accepts each comment first. Stories in public.messages_off
-- still take no comments at all.
create table if not exists public.comment_approval (
  story_id uuid primary key references public.stories(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.comment_approval enable row level security;
revoke all on public.comment_approval from PUBLIC, anon, authenticated;
grant all on public.comment_approval to service_role;
