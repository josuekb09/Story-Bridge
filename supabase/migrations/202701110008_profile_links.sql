-- Links that members add to their profile. Additive and idempotent: safe to run twice. Until it is
-- applied the profile has no links; nothing else changes.
-- Browsers never read this table. The server checks each address and shows it to signed-in people only.
create table if not exists public.profile_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object'),
  created_at timestamptz not null default now()
);
alter table public.profile_links enable row level security;
revoke all on public.profile_links from PUBLIC, anon, authenticated;
grant all on public.profile_links to service_role;
