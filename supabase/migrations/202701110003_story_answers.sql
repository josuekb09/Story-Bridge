-- "Answer with your own story": which story a new story answers. Additive and idempotent: safe to run
-- twice. Until it is applied, a story is saved without the link; nothing else changes.
-- Browsers never read this table. The server shows a link only when both stories are public.
create table if not exists public.story_answers (
  story_id uuid primary key references public.stories(id) on delete cascade,
  answers_id uuid not null references public.stories(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint story_answers_not_self_check check (story_id <> answers_id)
);
create index if not exists story_answers_answers_idx on public.story_answers (answers_id, created_at desc);

alter table public.story_answers enable row level security;
revoke all on public.story_answers from PUBLIC, anon, authenticated;
grant all on public.story_answers to service_role;
