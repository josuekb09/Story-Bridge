# Story Bridge: agent guide

Live: https://story-bridge.onrender.com · Repo: `josuekb09/Story-Bridge` · Launch plan and status: `docs/LAUNCH.md`.
History of earlier phases lives in `docs/` (`PHASES_C_to_K.md`, `PHASE_L_SOCIAL.md`, `COLLAB.md`) and `PLAN.md`; old reports are in `docs/archive/`.

## Stack

React 19 + Vite 7 SPA (`src/`), Express 5 on Node 24 (`server/`), Supabase (Auth: Google + email code;
Postgres with RLS; private bucket `story-bridge-audio`), Render free web service auto-deploying `main`,
Resend for admin email, optional OpenAI translation drafts, Google public endpoint for "Read in".

## Commands

```sh
npm ci                     # install (set npm_config_cache=_npm-cache)
npm run dev                # local API (file backend) + Vite on 127.0.0.1
npm run build              # production bundle in dist/
npm test                   # node unit/API tests in test/ (file + fake Supabase stores, no network)
npm run test:browser       # Playwright suite, about a minute (sets its own temporary folders and browser path)
npm run test:social        # every page at ten widths, then the social flows
npm run test:buttons       # presses every button of every page
node scripts/nebius-browser.mjs   # browser checks of the newer features, against a fake Nebius
npm run check:dist-secrets # fails if a server secret leaked into dist/
node scripts/lighthouse-run.mjs <origin> <outDir>   # mobile Lighthouse summary
node scripts/live-smoke.mjs <origin>                # read-only live smoke test
```

After every change: `npm run build && npm test && npm run check:dist-secrets` (+ `npm run test:browser` when UI changed).

## Paths

- `server/index.js` app, headers, static/SPA serving; `server/account-routes.js` all account-mode API routes;
  `server/supabase-store.js` Supabase adapter; `server/file-account-store.js` local adapter with the same interface.
- `server/resilience.js` Supabase timeouts + circuit breaker; `server/public-snapshot.js` last-good public feed cache.
- `src/state/StoryBridgeController.jsx` app state and routing; `src/pages/*` screens; `src/locales/*.json` UI text.
- Long texts (pages, explanations, errors) are written in English where they are used, through `say('…')` or `<Rich text="…"/>`, and translated in `src/locales/words/fr.json` and `sw.json`, where the English sentence is the key. Never call `say()` outside a function. `node scripts/find-english.mjs missing` lists what is left; `test/words.test.js` refuses a sentence without its two translations.
- `src/styles/tokens.css` every colour, size, corner, shadow and font size; `test/design-system.test.js` refuses them elsewhere.
  Icons come from `src/components/AppIcon.jsx` (never an emoji); the logo from `scripts/make-icons.mjs`. Yellow alone fails contrast
  on white: the focus ring keeps its dark inner line.
- `supabase/migrations/` timestamped, idempotent SQL. The **owner** applies them in the Supabase SQL editor.
- Temporary files: `_tmp/`; npm cache: `_npm-cache/`. Keep project files in this root.

## Modes and env (names only, never print values)

`STORY_BACKEND` (`file`|`supabase`), `STORY_AUTH_MODE` (`legacy`|`account`), `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_BUCKET`, `STORY_GOOGLE_SIGN_IN`,
`STORY_EMAIL_CODE_SIGN_IN`, `STORY_BRIDGE_OBJECT_ADMIN_ID`, `STORY_BRIDGE_ADMIN_IDS`, `STORY_HTTPS`,
`STORY_TRUST_PROXY`, `RESEND_API_KEY`, `NOTIFY_FROM`, `ADMIN_NOTIFY_EMAIL`, `OPENAI_API_KEY`,
`OPENAI_TRANSLATION_MODEL`, `OPENAI_TRANSLATION_FALLBACK_MODEL`. The file backend is refused in production.

`AI_PROVIDER` (`nebius`|`legacy`), `NEBIUS_API_KEY` and `NEBIUS_BASE_URL` choose the AI provider.
`NEBIUS_DAILY_TOKEN_BUDGET` is the most tokens a day (UTC, counted in memory).

## Rules

- `/api/read-translate` takes a story id, never text. Any new route that costs credit must also refuse free text
  from visitors, or need an account and a limit.
- Every model call made by the server goes through `server/ai/index.js`. Nebius models are named only in
  `server/ai/providers.js`. Never import `server/` from `src/`.
- Current plan (Nebius hackathon): `docs/nebius/nebius-plan.md`.
- Reactions (`server/reactions.js`) show a name only when the row has `named = true`. Rows from before
  `202701110006_named_reactions.sql` were promised anonymity: never set them to true, never name them, only count them.
- Comments (`server/messages.js`): a row that is `waiting` or `refused` is never published by a change of setting.
- Conversations (`server/conversations.js`): only the two people, and an administrator while a report is open. Never say why
  somebody cannot be written to, never tell a declined or blocked person, never put the words in a notification, and never
  claim end-to-end encryption. Deleting a story keeps its conversations and their reports (`story_id` becomes null);
  deleting an account deletes them.
- The author of a story told as "Community member" is never named under it: not in comments, reactions, links or notifications.
- Never print, log or commit secrets or `.env` values. Logs carry codes, never story text, emails or ids.
- Never treat a browser-provided filename, MIME type or owner token as trusted data.
- Never run destructive SQL. New migrations are additive and idempotent; code must keep working before they
  are applied (feature-detect or fall back). List them in `docs/LAUNCH.md` → "Owner: apply these migrations".
- Never restore files from Git over newer work. Never delete user content, media or accounts.
- Machine translations stay labelled as machine output. Never invent cultural facts.
- Measure before and after any performance change; write the numbers in `docs/LAUNCH.md`.
- Update `README.md` and `docs/LAUNCH.md` as behaviour changes. Document limits honestly.
- Work on a branch, keep CI green, then merge to `main` (Render deploys it) and check the live site.

## Pitfalls

- `npm test` runs only `test/*.test.js`; old worktrees under `_tmp/` contain stale copies of the tests.
- The `/api` catch-all in `server/index.js` returns 503 for unknown API routes: mount new routes before it.
- Render free sleeps after 15 min; Supabase free pauses after ~7 days idle. See `docs/LAUNCH.md` section 1.
- Windows dev machine: prefer forward slashes; the SPA fallback uses a RegExp route for Express 5.
- Public media URLs are immutable (content hash in the key); protected media must stay `private, no-store`.
