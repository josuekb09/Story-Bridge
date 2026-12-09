# Story Bridge public launch

Branch: `public-launch` → merged to `main` section by section. Started 9 December 2026.
Each section lists what "done" means; a ticked box carries the commit that did it.

## Owner actions

Things only the owner can do (dashboards, money, keys). Everything else is done in code.

_(filled in as sections complete; see the final list at the end of this file)_

## Owner: apply these migrations

Open Supabase → SQL editor → New query, paste the file, Run. Each file is idempotent (safe to run twice).
The app keeps working before they are applied.

_(none yet)_

## Summary

| Section | Status | Commit | Live check | Numbers (before → after) |
|---|---|---|---|---|
| 0. Ground rules | in progress | | | |
| 1. Never go down | planned | | | |
| 2. Fast everywhere | planned | | | |
| 3. Safe for the public | planned | | | |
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
- [ ] Rewrite `AGENTS.md` (short, current), add `CLAUDE.md`, write this plan; `npm test` runs only `test/`.
- Note: the local `perf` branch had uncommitted work. It was committed to `perf` as `ed03085` (nothing lost)
  and reviewed in section 2. Four untracked files that collided with `main` were moved to `_tmp/preserved-perf-untracked/`.

### 1. Never go down again
- [ ] Every Supabase call has a timeout (3 s reads, longer for uploads) and a circuit breaker; no request hangs 7–11 s.
- [ ] Last good public feed kept in memory, on disk and in a build-time snapshot; `/api/stories`, story detail,
      sitemap and public image variants are served from it with a "Showing saved stories" banner when the DB is down.
- [ ] `GET /api/health` → `{ app, db, storage, version }`, fast, no secrets.
- [ ] `.github/workflows/keepalive.yml` pings `/api/health` every 10 min in the daytime and daily at night.
- [ ] Owner actions: restore paused Supabase, Render Starter / Supabase Pro costs, UptimeRobot.
- Done when: with an unreachable DB, Discover shows saved posts in < 2 s, no request takes > 3.5 s,
  `/api/health` says `db: "down"`; live `/api/health` is `ok`.

### 2. Fast everywhere
- [ ] Lighthouse before/after on `/`, `/discover`, a story, `/cultures` (table above).
- [ ] Review `perf` (`ed03085`): bring over self-hosted fonts and any still-valid changes.
- [ ] Responsive images (`srcset`/`sizes`, width/height, lazy below the fold, one `fetchpriority=high`).
- [ ] Hero: one small first image on mobile, the rest after idle.
- [ ] JS < 170 KB gzip on `/discover` first load; only the active locale loads.
- [ ] API: 12 per page, batched media lookup (no N+1), compression, ETag/Cache-Control, feed index migration.
- [ ] Service worker: shell + fonts precached, stale-while-revalidate for the public feed only, never auth responses.
- [ ] Fonts self-hosted, `font-display: swap`, subset.
- Done when: mobile Performance ≥ 90 on `/` and `/discover`, LCP < 2.5 s, CLS < 0.1, TBT < 200 ms.

### 3. Safe for the public
- [ ] Rate limits per IP and per account on OTP, posts, uploads, reports, read-translate, admin; friendly 429s.
- [ ] Uploads: magic bytes, size limits, EXIF/GPS stripped, re-encoded, SVG/executables rejected (audio too).
- [ ] RLS/access audit as automated tests: signed-out and other-user can never read drafts, private,
      members-only, emails or admin data.
- [ ] Admin endpoints only for configured admin ids; tests.
- [ ] `npm audit` highs fixed; CSP strict; HSTS, nosniff, Referrer-Policy, Permissions-Policy (microphone=self).
- [ ] New accounts: first post in review (kept), daily post limit, link-count limit.
- [ ] Account deletion removes posts, media, profile, auth user; Privacy page lists what is stored.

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
