# Story Bridge public launch

Branch: `public-launch` → merged to `main` section by section. Started 9 December 2026.
Each section lists what "done" means; a ticked box carries the commit that did it.

## Owner actions

Things only the owner can do (dashboards, money, keys). Everything else is done in code.

### A. If the site shows "Showing saved stories" for more than a few minutes: restore Supabase (free)
1. Open https://supabase.com/dashboard and sign in.
2. Open the Story Bridge project. If it says **Paused**, click **Restore project** and wait 2–5 minutes.
3. Open https://story-bridge.onrender.com/api/health. It should say `"db":"ok"`.

### B. Get an email when the site is down: UptimeRobot (free)
1. Create a free account at https://uptimerobot.com.
2. **+ New monitor** → type **HTTP(s)** → URL `https://story-bridge.onrender.com/api/health` → interval **5 minutes**.
3. Under **Alert contacts**, tick your email. Save. The monitor turns red when the server is down **or** the database is down (the endpoint answers HTTP 503 then).

### C. Optional upgrades (cost money; recommended once visitors arrive from TikTok/Instagram)
| Upgrade | Cost | What it fixes |
|---|---|---|
| Render **Starter** instance (Render → story-bridge → Settings → Instance type → Starter) | about **US$7/month** | No more 30–60 s "waking up" wait for the first visitor; the keep-alive workflow is then only a safety net. |
| Supabase **Pro** (Supabase → Organization → Billing → Change plan → Pro) | about **US$25/month** | The database is never paused for inactivity; daily backups; more storage and bandwidth. |
Without them, the free setup still works: the keep-alive workflow (below) keeps the site warm in African daytime, and saved stories are shown if the database pauses.

### D. Keep the keep-alive workflow running (free)
GitHub turns off scheduled workflows after 60 days without commits. If that happens: GitHub → josuekb09/Story-Bridge → **Actions** → **keep-alive** → **Enable workflow**.

### E. Limit sign-in code emails (free, 2 minutes)
Story Bridge's own server limits posts, uploads, reports, translations and admin actions. Sign-in codes are sent by
Supabase directly, so their limits live in Supabase:
1. Supabase → Story Bridge project → **Authentication** → **Rate Limits**.
2. Check **Rate limit for sign-ups and sign-ins** and **Rate limit for token verifications** (both are per IP address, per 5 minutes):
   **30** is plenty for real people. (With Supabase's built-in email sender, the email limit is fixed and very low; it can only be
   raised after adding your own SMTP sender under Authentication → Emails → SMTP Settings.)
3. Under **Authentication → Attack Protection**, turn on **CAPTCHA protection** later if bots start requesting codes (needs a free hCaptcha or Turnstile key).

### F. More admins (optional)
Render → story-bridge → **Environment** → add `STORY_BRIDGE_ADMIN_IDS` = comma-separated Supabase user ids
(Supabase → Authentication → Users → copy the user's UID). The existing `STORY_BRIDGE_OBJECT_ADMIN_ID` keeps working.

### G. Exact PageSpeed numbers (optional, free)
The keyless PageSpeed Insights quota is shared and often exhausted. To let the scripts use Google's servers:
Google Cloud console → APIs & Services → **Enable** "PageSpeed Insights API" → **Credentials** → **Create API key**,
then give it to the developer (do not commit it). Local Lighthouse runs are used meanwhile.

## Owner: apply these migrations

Open Supabase → SQL editor → New query, paste the file, Run. Each file is idempotent (safe to run twice).
The app keeps working before they are applied.

1. `supabase/migrations/202612090001_feed_indexes.sql`: three indexes for the public feed, "My stories" and the review queue.
   Before: the feed query scans the stories table. Nothing else changes.

## Summary

| Section | Status | Commit | Live check | Numbers (before → after) |
|---|---|---|---|---|
| 0. Ground rules | done | `f35cc74` | | |
| 1. Never go down | done | `a5aa5e6` | health ok, smoke 24/24 | `/api/stories` 2.5 s → 0.3 s; outage: posts in 0.9–1.5 s |
| 2. Fast everywhere | part A live, more to do | `f23b600` | Lighthouse ×3 median | `/` Perf 40 → 59, LCP 5.1 → 3.3 s; `/discover` 36 → 55, LCP 5.6 → 3.4 s |
| 3. Safe for the public | done | `80aef15` | headers live, smoke 24/24 | 130 unit tests (was 116); npm audit 0 |
| 4. First visit | planned | | | |
| 5. Search and sharing | planned | | | |
| 6. Quality net | planned | | | |
| 7. Final pass | planned | | | |

## Baseline (9 Dec 2026, live, Lighthouse 13.6 mobile, slow 4G + 4× CPU, warm server)

| Route | Perf | A11y | LCP | TBT | CLS | JS | CSS | Images | Fonts | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | 40 | 93 | 5.1 s | 3136 ms | 0.078 | 167 KB | 19 KB | 2685 KB | 273 KB | 3182 KB |
| `/discover` | 36 | 96 | 5.6 s | 3440 ms | 0.125 | 162 KB | 14 KB | 1878 KB | 206 KB | 2287 KB |
| `/stories/:id` | 65 | 96 | 4.8 s | 348 ms | 0.078 | 166 KB | 15 KB | 208 KB | 206 KB | 623 KB |
| `/cultures` | 70 | 96 | 4.3 s | 351 ms | 0.078 | 166 KB | 14 KB | 1813 KB | 113 KB | 2133 KB |

Raw reports: `docs/quality/launch/before/`. Live API on the same day: `/api/stories` 200 in 2.5 s (35 KB),
`/sitemap.xml` 1.1 s, `/api/health` did not exist (503 from the API catch-all).

## Plan

### 0. Ground rules
- [x] Rewrite `AGENTS.md` (short, current), add `CLAUDE.md`, write this plan; `npm test` runs only `test/`.
- Note: the local `perf` branch had uncommitted work. It was committed to `perf` as `ed03085` (nothing lost)
  and reviewed in section 2. Four untracked files that collided with `main` were moved to `_tmp/preserved-perf-untracked/`.

### 1. Never go down again
- [x] Every Supabase call has a timeout (3 s reads, longer for uploads) and a circuit breaker; no request hangs 7–11 s.
- [x] Last good public feed kept in memory, on disk and in a build-time snapshot; `/api/stories`, story detail,
      sitemap and public image variants are served from it with a "Showing saved stories" banner when the DB is down.
- [x] `GET /api/health` → `{ app, db, storage, version }`, fast, no secrets.
- [x] `.github/workflows/keepalive.yml` pings `/api/health` every 10 min in the daytime and daily at night.
- [x] Owner actions: restore paused Supabase, Render Starter / Supabase Pro costs, UptimeRobot.
- Done when: with an unreachable DB, Discover shows saved posts in < 2 s, no request takes > 3.5 s,
  `/api/health` says `db: "down"`; live `/api/health` is `ok`.

### 2. Fast everywhere
- [x] Lighthouse before/after on `/`, `/discover`, a story, `/cultures` (tables above and in the log). `f23b600`
- [x] Review `perf` (`ed03085`): self-hosted fonts brought over; its reader tweaks were superseded by `main`. `a5aa5e6`
- [x] Responsive images (`srcset`/`sizes`, width/height, lazy below the fold, one `fetchpriority=high`). `f23b600`
- [x] Hero: one small first image on mobile (preloaded 640 px), the rest only when shown. `f23b600`
- [x] JS < 170 KB gzip on first load (live: 160–165 KB). `f23b600`
- [x] API: 12 per page, batched media lookup (no N+1), compression, ETag/Cache-Control, feed index migration. `a5aa5e6`, `f23b600`
- [x] Service worker: shell + fonts precached; network-first (1.5 s) then saved copy for the signed-out feed only; never auth responses. `f23b600`
- [x] Fonts self-hosted, `font-display: swap`, latin subsets preloaded. `a5aa5e6`
- Done when: mobile Performance ≥ 90 on `/` and `/discover`, LCP < 2.5 s, CLS < 0.1, TBT < 200 ms.

### 3. Safe for the public
- [x] Rate limits per IP and per account on OTP (Supabase, owner action E), posts, uploads, reports, read-translate, admin; friendly 429s.
- [x] Uploads: magic bytes, size limits, EXIF/GPS stripped, re-encoded, SVG/executables rejected (audio too).
- [x] RLS/access audit as automated tests: signed-out and other-user can never read drafts, private,
      members-only, emails or admin data.
- [x] Admin endpoints only for configured admin ids; tests.
- [x] `npm audit` highs fixed; CSP strict; HSTS, nosniff, Referrer-Policy, Permissions-Policy (microphone=self).
- [x] New accounts: first post in review (kept), daily post limit, link-count limit.
- [x] Account deletion removes posts, media, profile, auth user; Privacy page lists what is stored. `80aef15`

### 4. First visit
- [ ] Browser language → interface language (visible switcher) and default "Read in" language.
- [ ] One-screen pitch + one button; dismissible 3-step explainer remembered.
- [ ] Share flow: inline sign-in, autosave, upload progress, slow-connection safe.
- [ ] Empty/error/loading states everywhere; no raw error strings.
- [ ] Share button with Web Share API + link preview.
- [ ] Accessibility: keyboard, focus, AA contrast, alt text, `lang`/`dir` on translated text.
- Done when: a Playwright phone script goes landing → post → Read in French → sign-in in < 6 taps, 0 console
  errors, screenshots in `docs/screenshots/launch/`.

### 5. Search engines and sharing
- [ ] Server-rendered per-story and per-culture meta (title, description, og:image, og:locale).
- [ ] robots.txt, full sitemap (from cache when DB is down), canonical, JSON-LD, branded 404 status.
- [ ] Cookie-free first-party analytics: page views and sign-ups per day by `utm_source`/referrer.
- [ ] `/about` and `/start` pages.

### 6. Quality net
- [ ] CI on push/PR (build, unit, browser, dist secrets); deploy only when green.
- [ ] Nightly live smoke test opening an issue on failure.
- [ ] Error reporting with request ids, no personal data.
- [ ] Known items: server translation fallback 502, "Read in" reviewed labels, machine UI languages marked beta.

### 7. Final pass
- [ ] Live audit desktop + mobile, every route, 0 console errors, no overflow at 360 px.
- [ ] README and this file updated; owner actions in plain language.

## Log

Per-section notes, measurements and live checks are appended below as work lands.

### Section 0 (commit `f35cc74`)
- `AGENTS.md` rewritten (67 lines), `CLAUDE.md` added, this plan written, `npm test` scoped to `test/`.
- Legacy browser suite (`npm run test:browser`): run on unchanged `main` it gives **9 PASS, 8 FAIL, 12 NOT TESTED**.
  The failures predate this work (stale selectors, mobile clearance assertion, a CSP assertion written before
  `translate.googleapis.com` was allowed). The same run on `public-launch` gives the identical result. CI uses a
  new focused suite instead (section 6).

### Section 1: never go down again
What changed:
- `server/resilience.js`: header timeout per Supabase request (3 s reads, 6 s writes and downloads, 30 s uploads; a slow
  listener streaming audio is never cut off) and a circuit breaker (after a timeout or network error, calls fail instantly
  for 10 s). PostgREST automatic retries are disabled (`db.retry: false`): they had turned one failure into 10 s.
  JWKS discovery timeout is 3 s; if keys cannot be fetched, public reads continue signed-out, private reads still answer 503.
- `server/public-snapshot.js`: the signed-out public feed is built once (30 s cache, shared by concurrent requests,
  one batched query for photos instead of one per post), saved in memory and in `.snapshot/feed.json`, and refreshed straight
  away after any change that can hide a post. The Render build runs `scripts/build-snapshot.mjs`, which copies the live public
  feed, author photos and 640 px photos into `.snapshot/` so even a freshly started server has stories.
- When the database cannot answer within 2.5 s (or the circuit is open): `/api/stories`, `/api/stories/:id` (public only),
  `/sitemap.xml`, `/api/objects` (fails closed to "Community only" without a saved copy), public photos and author photos are served
  from the copy with `X-Story-Bridge-Saved` and `Cache-Control: no-store`; the app shows "Showing saved stories. Live updates are paused for now."
- `GET /api/health` → `{ app, db, storage, savedFeed, version }`, 200 or 503, cached 10 s, no secrets.
- `.github/workflows/keepalive.yml`: every 10 min 05:00–21:59 SAST plus 02:17 SAST daily.
- `/api/stories` pages are now 12 posts.
- Self-hosted fonts from `perf` were brought forward here because Google Fonts CSS (3.5 s) blocked first paint during the drill.

Tests: `test/resilience.test.js` (hanging upstream fails in ~3 s then instantly; probe closes the circuit; list/detail/sitemap/photo
fallback; private posts never served from the copy; members-only posts never saved; health 503; 2.5 s deadline; objects fail closed).
116/116 unit tests pass.

Outage drill (`node scripts/outage-drill.mjs`, production build, Supabase URL that does not resolve, 390×844 Chromium, two runs):
Discover showed all 8 saved posts **0.86 s and 1.46 s** after navigation; slowest request **0.43 s**; banner visible;
`/api/health` → 503 `{"app":"ok","db":"down","storage":"down",…}` in 12–26 ms; `/api/stories` 200 from the copy in 3–5 ms; **0 console errors**.
Screenshot: `docs/quality/launch/outage-drill-discover-mobile.png`.

Free-tier limits (honest): Render free sleeps after 15 min idle (first visitor then waits 30–60 s; keep-alive prevents this only in
the scheduled hours) and gives 750 instance hours per month (≈500 h used by the schedule). Supabase free pauses a project after about
7 days without activity; one health read per 10 min counts as activity. GitHub may delay scheduled runs by several minutes.
The saved copy cannot accept new posts, sign-ins or reports; those need the database.

Live check (deployed `a5aa5e6`, 9 Dec 2026 ~21:00 UTC): `/api/health` → `{"app":"ok","db":"ok","storage":"ok","savedFeed":{"posts":8,…},"version":"a5aa5e630174"}`;
`/api/stories` 200 in **0.30–0.32 s** (was 2.46 s), `/sitemap.xml` 0.31 s (was 1.11 s). `node scripts/live-smoke.mjs` (desktop 1440×900 + phone 390×844,
12 routes each): all 200, **0 console errors, no horizontal overflow**. The first Render build could not copy a snapshot because the previous
live version had no `/api/public-snapshot`; later builds do.

### Section 2: fast everywhere (part A, commit `f23b600`)
What changed: gzip/brotli compression for text; hashed JS/CSS and fonts cached for a year, photos for 7 days, HTML `no-cache`;
`/` preloads the first hero photo (640/1280 px WebP); hero slides render only when shown; culture thumbnails 160 px and object
photos 480/960 px WebP variants (`scripts/make-image-variants.mjs`); first feed image `fetchpriority=high`, the rest lazy;
author photos resized to 128 px; service worker v3 (fonts precached, saved feed copy offline); feed index migration.

Live, after (9 Dec 2026, Lighthouse 13.6 mobile, median of 3 runs, same settings as the baseline):

| Route | Perf (runs) | LCP | TBT | CLS | FCP | JS | Images | Fonts | Total |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 40 → **59** (54, 59, 61) | 5.1 → **3.3 s** | 3136 → **1581 ms** | 0.078 | 1.35 s | 165 KB | 2685 → **370 KB** | 256 KB | 3182 → **846 KB** |
| `/discover` | 36 → **55** (55, 55, 58) | 5.6 → **3.4 s** | 3440 → **2292 ms** | 0.125 | 1.43 s | 160 KB | 1878 → **724 KB** | 197 KB | 2287 → **1122 KB** |
| `/stories/:id` | 65 → 61 (61, 61, 61) | 4.8 → **3.4 s** | 348 → 1429 ms | 0.078 | 1.18 s | 163 KB | 70 KB | 197 KB | 623 → **473 KB** |
| `/cultures` | 70 → 68 (65, 68, 70) | 4.3 → **3.2 s** | 351 → 996 ms | 0.078 | 1.17 s | 164 KB | 1703 KB | 113 KB | 2133 → 2021 KB |

Honest reading: bytes and LCP dropped a lot; the score target (≥ 90) is **not met yet**. TBT is measured on this machine
(Lighthouse benchmark index 550–860; a typical laptop is 1000–2000), so it varies 2× between runs and is higher than Google's
servers would report: the story page's TBT rose although its JavaScript did not change. CLS is 0 locally but 0.078 live.
Remaining work is listed under section 2 and will be continued after section 3.

### Section 3: safe for the public
What changed:
- `server/rate-limit.js`: in-memory limits per client address and per account, friendly 429 with `Retry-After` and a code.
  Post create 12/h per account (30/h per address); edits 60/h; photo uploads 10/h; reports 20/day; "Read in" translations
  60/h per address; admin actions 300/10 min; account changes 30/10 min; saved-feed reads 600/10 min. On Render the client
  address comes from Cloudflare's `CF-Connecting-IP` (Render's proxy address would otherwise put everyone in one bucket);
  the older global write limit and the "Read in" limit use it too. Sign-in codes are limited in Supabase (owner action E).
- Daily post limit: 3 a day until an account has an approved public post, then 15. Post text may contain at most 3 links
  (more on create or edit is refused with a pointer to Sources).
- Audio uploads are checked by their first bytes (WebM, Ogg, MP4/M4A, WAV, MP3, AAC, FLAC) and stored with the detected type;
  images were already allow-listed (JPEG/PNG/WebP by bytes) and re-encoded to WebP, which drops EXIF/GPS. New test: SVG and HTML refused.
- Admins: `STORY_BRIDGE_ADMIN_IDS` (comma-separated) in addition to `STORY_BRIDGE_OBJECT_ADMIN_ID`; every `/api/admin` route checks it.
- Headers: `Permissions-Policy: microphone=(self), camera=(), geolocation=(), payment=(), usb=()`, `Cross-Origin-Opener-Policy: same-origin`,
  HSTS on Render. CSP unchanged (already `script-src 'self'`). `npm audit`: 0 vulnerabilities.
- Deleting an account already removed posts, photos, audio, avatar, profile and the sign-in user (reports, comments and
  reactions cascade in the database). Now the saved public copy also deletes photos and author photos that are no longer in the
  public feed, and the public feed drops the posts at once. Privacy page corrected: fonts are self-hosted; "Read in" sends post
  text from the browser to Google Translate, with our server (Google, then MyMemory) as fallback; the saved copy and how long it lasts; addresses used only in memory.

Tests: `test/abuse-limits.test.js` (client address, per-IP and per-account windows, 429 + Retry-After, daily limit for new vs established
accounts, link limit on create and edit, report limit, admin list), `test/migration-audit.test.js` (every table has RLS and revokes anon and
authenticated, no browser grants or policies, private bucket, no destructive SQL, idempotent DDL), saved-copy pruning, account deletion
drops the post from the public feed, security headers. Existing tests already cover other-user and signed-out access to drafts, private,
withdrawn and members-only posts, audio and admin queues.

Live check (deployed `80aef15`): `/api/health` ok; headers `permissions-policy: microphone=(self), camera=(), …`, `strict-transport-security`,
`cross-origin-opener-policy: same-origin` present; live smoke (12 routes × desktop + phone) all 200, 0 console errors, no overflow.
Found while checking: the server fallback for "Read in" answers 502 on Render (both providers refuse Render's shared address; both
work from a home connection). Readers are not affected while the browser-side call works. Tracked in section 6.

### Section 4: first visit
What changed:
- Interface language already followed the browser (`navigator.languages`) and "Read in" already defaulted to it; kept. Machine-translated
  interface languages are now marked **(beta)** in both language pickers (they were marked with a dot).
- Landing hero was already a one-screen pitch with one primary button ("Explore stories"); kept.
- Discover shows a dismissible three-step explainer ("Open a story", "Use Read in", "Share something"), remembered on the device and
  rendered from the first paint, so it never shifts the page. Strings in all 20 interface languages.
- Sign-in screen translated (it was English only, even for a French phone); on phones the headline is smaller so the form is on the first screen.
- Share flow: text fields autosave on the device per account (never photos or audio), are restored with a "Start over" option, and are
  cleared after saving, on sign-out and on account deletion. Posts with photos or audio show an upload progress bar. A dropped connection
  says so in plain words instead of "Failed to fetch".
- Fallback error messages are plain language for every status (no more "Request failed (500)").
- `scripts/new-visitor.mjs`: French phone (390×844, `fr-FR`), read-only: home → Explore → "Read in" French on a non-French post →
  Share → sign-in. Checks interface language, explainer, machine-translation label, French sign-in, overflow, console errors, taps < 6.
