-- "Like", and reactions that show who reacted. Additive and idempotent: safe to run twice.
-- Until it is applied, reactions work as before: three kinds, and nobody is named.
-- Browsers never read these tables. The server does, and it never answers with user_id.

-- People who reacted before this change were promised that nobody would see their name. Their rows
-- get false and stay so: only a new reaction, made after its writer was told, is saved with true.
alter table public.reactions add column if not exists named boolean not null default false;
alter table public.reactions drop constraint if exists reactions_kind_check;
alter table public.reactions add constraint reactions_kind_check check (kind in ('like', 'thanks', 'learned', 'my_culture'));
create index if not exists reactions_story_named_idx on public.reactions (post_id, created_at desc) where named;

-- What a member was told or asked once. names_seen_at: "your name is shown when you react".
create table if not exists public.member_choices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  names_seen_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.member_choices enable row level security;
revoke all on public.member_choices from PUBLIC, anon, authenticated;
grant all on public.member_choices to service_role;
