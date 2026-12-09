-- Cookie-free, first-party visit counts: one row per day, event, source and page group.
-- No IP address, user id, cookie or device identifier is stored. Idempotent; additive only.

create table if not exists public.analytics_daily (
  day date not null,
  event text not null check (event in ('visit', 'view', 'signup')),
  source text not null check (char_length(source) between 1 and 32),
  path text not null check (char_length(path) between 1 and 40),
  count integer not null default 0 check (count >= 0),
  primary key (day, event, source, path)
);

alter table public.analytics_daily enable row level security;
revoke all on public.analytics_daily from PUBLIC, anon, authenticated;
grant all on public.analytics_daily to service_role;

-- Adds a batch of counts in one call: [{ "day": "2026-12-10", "event": "visit", "source": "tiktok", "path": "/", "count": 3 }].
create or replace function public.story_bridge_track_analytics(p_rows jsonb)
returns void
language sql
security invoker
set search_path = public
as $$
  insert into public.analytics_daily (day, event, source, path, count)
  select (r->>'day')::date, r->>'event', left(r->>'source', 32), left(r->>'path', 40), greatest(0, (r->>'count')::int)
  from jsonb_array_elements(p_rows) as r
  on conflict (day, event, source, path)
  do update set count = public.analytics_daily.count + excluded.count;
$$;

revoke all on function public.story_bridge_track_analytics(jsonb) from PUBLIC, anon, authenticated;
grant execute on function public.story_bridge_track_analytics(jsonb) to service_role;
