-- Short messages under a story, decided by the author. Uses public.comments from
-- 202611090007_social_layer.sql (empty until now). Additive and idempotent: safe to run twice.
-- Until it is applied the messages are hidden; the rest of the app works.
-- Browsers never read these tables: the server decides who sees what.

-- waiting: seen by its writer and the author only. accepted: seen by everyone who can open the story.
-- refused: the author refused or removed it. hidden: a moderator hid it.
alter table public.comments add column if not exists state text not null default 'waiting';
alter table public.comments drop constraint if exists comments_state_check;
alter table public.comments add constraint comments_state_check check (state in ('waiting', 'accepted', 'refused', 'hidden'));
create index if not exists comments_story_state_idx on public.comments (post_id, state, created_at desc);
create index if not exists comments_writer_idx on public.comments (user_id, created_at desc);

-- A story in this table takes no new messages and shows none.
create table if not exists public.messages_off (
  story_id uuid primary key references public.stories(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- blocked_id cannot write under the stories of author_id.
create table if not exists public.message_blocks (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint message_blocks_pair_key unique (author_id, blocked_id)
);
create index if not exists message_blocks_blocked_idx on public.message_blocks (blocked_id);

-- A report points to a message by its id only, so it is removed here when the message is deleted.
create or replace function public.remove_comment_reports() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.reports where target_type = 'comment' and target_id = old.id::text;
  return old;
end $$;
drop trigger if exists comments_remove_reports on public.comments;
create trigger comments_remove_reports after delete on public.comments for each row execute function public.remove_comment_reports();
revoke all on function public.remove_comment_reports() from PUBLIC, anon, authenticated;

alter table public.messages_off enable row level security;
alter table public.message_blocks enable row level security;
revoke all on public.messages_off from PUBLIC, anon, authenticated;
revoke all on public.message_blocks from PUBLIC, anon, authenticated;
grant all on public.messages_off to service_role;
grant all on public.message_blocks to service_role;
