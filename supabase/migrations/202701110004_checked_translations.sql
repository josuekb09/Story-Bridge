-- Speakers who correct translations. Additive and idempotent: safe to run twice. Until it is applied
-- readers get the machine translation as before, and nobody is offered to check one.
-- Browsers never read these tables: the server decides who sees what.

-- A row means: this member offers to check translations into the languages of their profile.
create table if not exists public.checkers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- An administrator trusts this person for one language: their versions appear at once.
create table if not exists public.checker_trust (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  language text not null check (char_length(language) between 2 and 12),
  created_at timestamptz not null default now(),
  constraint checker_trust_person_key unique (user_id, language)
);

-- One version for each person, story and language. source_hash is the text that was translated: when
-- the story changes, the version is no longer shown as checked.
-- show_name and for_bench are what the person agreed to for this version.
create table if not exists public.checked_translations (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  target text not null check (char_length(target) between 2 and 12),
  source_hash text not null,
  translation text not null check (char_length(translation) between 1 and 12000),
  state text not null default 'waiting' check (state in ('waiting', 'accepted', 'refused')),
  show_name boolean not null default false,
  for_bench boolean not null default false,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint checked_translations_person_key unique (story_id, target, user_id)
);
create index if not exists checked_translations_state_idx on public.checked_translations (state, created_at);
create index if not exists checked_translations_user_idx on public.checked_translations (user_id, created_at desc);

alter table public.checkers enable row level security;
alter table public.checker_trust enable row level security;
alter table public.checked_translations enable row level security;
revoke all on public.checkers from PUBLIC, anon, authenticated;
revoke all on public.checker_trust from PUBLIC, anon, authenticated;
revoke all on public.checked_translations from PUBLIC, anon, authenticated;
grant all on public.checkers to service_role;
grant all on public.checker_trust to service_role;
grant all on public.checked_translations to service_role;
