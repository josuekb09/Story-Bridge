-- Tables for the Nebius features: kept words, saved translations and bridges between stories.
-- Additive and idempotent: safe to run twice. The app keeps working before this file is applied;
-- until then kept words cannot be saved, and translations and bridges are not remembered.
-- Browsers never read these tables. Only the server does, after checking who may read the story.
-- Every row is removed with its story.

-- Words the author asked to keep in every translation, with the author's own explanation.
create table if not exists public.story_keeps (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  term text not null check (char_length(term) between 1 and 80),
  kind text not null default 'other' check (kind in ('name', 'place', 'food', 'object', 'ritual', 'title', 'greeting', 'other')),
  note text not null default '' check (char_length(note) <= 280),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (story_id, term)
);

-- Machine translations, so the same text is not sent and paid for twice.
-- field says which text was translated: the story, or the author's own translation of it.
-- source_hash changes when the source text, title, language or kept words change.
create table if not exists public.story_translations (
  story_id uuid not null references public.stories(id) on delete cascade,
  field text not null default 'text' check (field in ('text', 'translation')),
  target text not null check (char_length(target) between 2 and 12),
  source_hash text not null,
  model text not null,
  translation text not null,
  notes jsonb not null default '[]'::jsonb,
  kept jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (story_id, field, target)
);

-- One vector per story, for matching by meaning. gist is an English summary used only when the
-- original language is matched badly; it is never shown to readers.
create table if not exists public.story_embeddings (
  story_id uuid primary key references public.stories(id) on delete cascade,
  model text not null,
  source_hash text not null,
  vector real[] not null,
  gist text not null default '',
  created_at timestamptz not null default now()
);

-- One bridge per story. to_id is null when nothing fitted, so the search is not repeated on
-- every visit. hidden is set by an administrator and survives a rebuild.
create table if not exists public.story_bridges (
  from_id uuid primary key references public.stories(id) on delete cascade,
  to_id uuid references public.stories(id) on delete cascade,
  theme text not null default '',
  reason text not null default '',
  quote_from text not null default '',
  quote_to text not null default '',
  score real not null default 0,
  model text not null default '',
  source_hash text not null default '',
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists story_bridges_to_id_idx on public.story_bridges (to_id);

alter table public.story_keeps enable row level security;
alter table public.story_translations enable row level security;
alter table public.story_embeddings enable row level security;
alter table public.story_bridges enable row level security;

revoke all on public.story_keeps from PUBLIC, anon, authenticated;
revoke all on public.story_translations from PUBLIC, anon, authenticated;
revoke all on public.story_embeddings from PUBLIC, anon, authenticated;
revoke all on public.story_bridges from PUBLIC, anon, authenticated;

grant all on public.story_keeps to service_role;
grant all on public.story_translations to service_role;
grant all on public.story_embeddings to service_role;
grant all on public.story_bridges to service_role;
