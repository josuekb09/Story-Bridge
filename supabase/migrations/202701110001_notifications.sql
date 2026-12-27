-- Notifications: the bell, web push and email.
-- Builds on public.notifications from 202611090007_social_layer.sql. Additive and idempotent: safe to
-- run twice. Until it is applied the bell is hidden and nothing is sent; the rest of the app works.
-- Browsers never read these tables. The server does, and it never answers with actor_id.

-- detail: what happened, for example which reaction. event_key: the same event is stored once.
-- pushed_at and emailed_at: set before a message is sent, so a restart never sends it twice.
alter table public.notifications add column if not exists detail text not null default '';
alter table public.notifications add column if not exists event_key text;
alter table public.notifications add column if not exists pushed_at timestamptz;
alter table public.notifications add column if not exists emailed_at timestamptz;

-- New kinds of event are added by the app, so the list of types is no longer fixed here.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type ~ '^[a-z_]{1,40}$');

-- When a person deletes their account, what they did disappears from other people's lists too.
alter table public.notifications drop constraint if exists notifications_actor_id_fkey;
alter table public.notifications add constraint notifications_actor_id_fkey foreign key (actor_id) references auth.users(id) on delete cascade;

create unique index if not exists notifications_event_idx on public.notifications (user_id, event_key);
create index if not exists notifications_waiting_idx on public.notifications (created_at) where read_at is null;
create index if not exists notifications_actor_idx on public.notifications (actor_id);

-- Email is off until the person turns it on. The two days are the last day (in South Africa) a
-- message was sent: claiming the day is what limits a person to one push and one email a day.
create table if not exists public.notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email boolean not null default false,
  email_asked_at timestamptz,
  lang text not null default 'en' check (char_length(lang) between 2 and 12),
  last_push_on date not null default '1970-01-01',
  last_email_on date not null default '1970-01-01',
  created_at timestamptz not null default now()
);
create index if not exists notification_settings_email_day_idx on public.notification_settings (last_email_on);

-- One row per phone or browser that asked for push messages.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 10 and 1000),
  p256dh text not null check (char_length(p256dh) between 10 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  lang text not null default 'en' check (char_length(lang) between 2 and 12),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.notification_settings enable row level security;
alter table public.push_subscriptions enable row level security;
revoke all on public.notification_settings from PUBLIC, anon, authenticated;
revoke all on public.push_subscriptions from PUBLIC, anon, authenticated;
grant all on public.notification_settings to service_role;
grant all on public.push_subscriptions to service_role;
