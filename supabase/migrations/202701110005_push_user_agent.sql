-- Which browser a phone subscription came from, so a dead one can be recognised in the logs.
-- Additive and idempotent: safe to run twice. Until it is applied, phones can still be connected;
-- the browser is then not stored. Browsers never read this table.
alter table public.push_subscriptions add column if not exists user_agent text not null default '';
alter table public.push_subscriptions drop constraint if exists push_subscriptions_user_agent_check;
alter table public.push_subscriptions add constraint push_subscriptions_user_agent_check check (char_length(user_agent) <= 300);
