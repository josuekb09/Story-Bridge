-- Story Bridge public launch: indexes for the queries the server runs today.
-- Safe to run more than once. Adds indexes only; changes no data and no policies.
-- The app works without them; they keep the feed fast as the number of posts grows.

-- Public feed: status='shared' and visibility='public', newest first (server/supabase-store.js listPublic).
create index if not exists stories_shared_public_created_idx
  on public.stories (created_at desc, id desc)
  where status = 'shared' and visibility = 'public';

-- "My stories", per-account post count and daily post limit: owner_user_id, newest first.
create index if not exists stories_owner_created_idx
  on public.stories (owner_user_id, created_at desc);

-- Admin first-post review queue.
create index if not exists stories_pending_review_idx
  on public.stories (created_at)
  where moderation_status = 'pending_review';

-- Photos for a page of posts in one query (listPostMediaForPosts) uses post_media(post_id, created_at),
-- which 202611080005_learning_posts.sql already creates as post_media_post_idx.
