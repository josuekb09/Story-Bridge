# Story Bridge

<p align="center"><img src="public/assets/logo/story-bridge-lockup-horizontal.svg" alt="Story Bridge wordmark and bridge icon" width="340"></p>

<p align="center"><strong>Share your culture. Learn from every other.</strong><br>
A social network where people share stories from their cultures in their own language, with context, credit and control.</p>

<p align="center"><a href="https://story-bridge.onrender.com">Open the live app</a> · <a href="https://github.com/josuekb09/Story-Bridge">View the source</a></p>

## Demo video

[![Watch the Story Bridge demo](docs/demo/story-bridge-demo-poster.jpg)](https://youtu.be/ZeZZXDgeU68?si=-k7mlvZJntilQ18X)

A polished 4:18 walkthrough of the live public site. [Watch on YouTube](https://youtu.be/ZeZZXDgeU68?si=-k7mlvZJntilQ18X).

## The problem

African cultural knowledge lives in families and communities and is often passed on in languages that receive little support online. Stories can be written about people rather than by them, separated from their sources, or shown without the context of the people they belong to. Museum records can describe an object's collection history while leaving its community context unknown.

## What it does

| | |
|---|---|
| **Tell** | Write, record or photograph a story in your own language. 35 are suggested, 30 of them African. The original is never changed. |
| **Ask an elder** | Pick a few questions, record a parent or grandparent answering, and keep their voice. |
| **Kept Words** | Choose the words no translation may replace and explain them yourself. Code checks that each one survived, and tells the reader when one did not. |
| **Read** | Open any story in your language. Machine text is always labelled. Speakers can check a translation and correct it. |
| **The Bridge** | A story may find a twin from another language or country, with a quote from each that code checked against the text. |
| **Answer** | Like or react with your name, comment and reply (at once, or after the author accepts, as the author chooses), visit the storyteller's page and links, ask to contact them (they accept first), answer with your own story, or share it as an image. |
| **Stay in control** | Public, members-only or private. Withdraw or delete at any time. A first post waits for review, and readers can report. |

Word suggestions, the Bridge and search by meaning need Nebius (`AI_PROVIDER=nebius` and a key). A model may suggest a word to keep; it is told never to explain it. `/try` compares a plain translation with one that keeps the words, and still shows placeholder passages.

Some parts also need database migrations that the owner applies; until then they stay hidden. See [docs/LAUNCH.md](docs/LAUNCH.md).

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/01-home-hero.jpg" alt="Story Bridge home page hero over a Table Mountain photograph" width="400"><br><sub>Home</sub></td>
    <td><img src="docs/screenshots/13-zulu-nosihle.jpg" alt="Nosihle Mavundla's story about the pride and heritage of the Zulu nation" width="400"><br><sub>A member's story</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/21-nosihle-read-in-french.jpg" alt="French machine translation on Nosihle's Zulu story" width="400"><br><sub>The same story read in French, labelled as machine translation</sub></td>
    <td><img src="docs/screenshots/28-zulu-culture.jpg" alt="Zulu culture page with a credited beadwork photograph" width="400"><br><sub>A culture page</sub></td>
  </tr>
</table>

Captured on 11 November 2026, before the newest features. [All screenshots](docs/gallery.md).

## How it works

```mermaid
flowchart LR
  Browser["React + Vite PWA"] --> API["Express API"]
  API --> Supabase["Supabase Auth, Postgres, Storage"]
  API -. "author-requested draft, optional" .-> OpenAI["OpenAI API"]
  Browser -. "on-demand reader translation" .-> Google["Google Translate (browser first, server fallback)"]
```

The browser displays public stories and sends account requests to Express. The server checks sessions and access before using Supabase. In legacy mode, OpenAI is used only when an author asks for a translation draft and the server has a configured key. Reader translation is requested on demand, leaves the original unchanged and carries a machine-translation label.

The server's AI calls go through `server/ai/`. `AI_PROVIDER=nebius` sends them to Nebius Token Factory; the default, `legacy`, keeps the providers in the diagram. If Nebius fails or has no key, the legacy provider answers. The public page [/ai](https://story-bridge.onrender.com/ai) shows which provider is in use.

A reader's request names a story (`POST /api/read-translate { storyId, field, target }`); the server refuses free text and checks that this reader may see the story. Nebius translations are saved in `story_translations` and made again when the story changes. A daily token budget limits what can be spent.

## Run locally

### IRIS 5 signed stories experiment

The separate `iris-signed-stories` branch adds an experimental local ASL author page: choose or record video, consent to Sign-Speak processing, correct timed English passages, and approve the text. Drafts stay private even after approval. Run `node scripts/iris5-dev.mjs` and open `http://127.0.0.1:5175/iris5`; this isolated server uses local files and never connects to the production database. [Try it step by step](docs/iris5/ESSAYER.md). See the [plan](docs/iris5/PLAN.md), [change log](docs/iris5/JOURNAL.md), and [initial API results](docs/iris5/essais-api.md).

The author can share a story by its link as **video only** (no English needed: the signed video is the story) or **video and my approved text**. The reader shows the signed video first, then "Text checked by the storyteller" with how many passages were changed from the IRIS 5 proposal. Reader translations are off by default, on the server too.

Trial site for judges: `node scripts/iris5-demo.mjs` serves the built page and the IRIS 5 API on `PORT`, with `SIGN_SPEAK_API_KEY` from the environment. No account, a stored avatar example that needs no key, limits (`IRIS5_VISITOR_DAILY`, `IRIS5_DAILY`, `IRIS5_TOTAL`), deletion after 24 hours, `noindex` and `/healthz`. It never loads the database, accounts or social routes. Render settings: [EN-LIGNE.md](docs/iris5/EN-LIGNE.md); the example: [exemple-long.md](docs/iris5/exemple-long.md).

The standalone Node 24 trial reads the server-only `SIGN_SPEAK_API_KEY` from the ignored `.env`: `node scripts/iris5-api-trial.mjs --run`. It creates one synthetic avatar, then recognizes that video, with bounded polling and no database connection. It uses the supplied API credits; it makes no purchase. Each new run starts a new experiment. Do not infer human ASL accuracy from the avatar round trip.

### Existing application

Requires Node.js 24.x and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:5173`. For account mode, put local settings in an ignored `.env` file. Never commit secret values. Local file mode is available for development; it is not the production account store.

## Environment variables

Names only; configure values locally or in the deployment host's private settings.

```text
STORY_BACKEND
STORY_AUTH_MODE
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY
SUPABASE_BUCKET
AI_PROVIDER               (optional, nebius or legacy, default legacy)
NEBIUS_API_KEY            (server only)
NEBIUS_BASE_URL           (optional, default https://api.tokenfactory.nebius.com/v1/)
NEBIUS_DAILY_TOKEN_BUDGET (optional, default 1500000 tokens a day)
STORY_EMAIL_CODE_SIGN_IN
STORY_GOOGLE_SIGN_IN
OPENAI_API_KEY
OPENAI_TRANSLATION_MODEL
OPENAI_TRANSLATION_FALLBACK_MODEL
STORY_BRIDGE_OBJECT_ADMIN_ID
STORY_BRIDGE_ADMIN_IDS    (optional, comma-separated extra admin user ids)
RESEND_API_KEY
NOTIFY_FROM
ADMIN_NOTIFY_EMAIL
USER_NOTIFY_FROM          (optional, sender of emails to members, default NOTIFY_FROM)
VAPID_PUBLIC_KEY          (phone notifications; create both with node scripts/create-vapid-keys.mjs)
VAPID_PRIVATE_KEY         (server only)
VAPID_SUBJECT             (optional, mailto: or https: contact for the push services)
HOST
PORT
STORY_TRUST_PROXY
STORY_HTTPS
STORY_SNAPSHOT_DIR        (optional, default .snapshot)
STORY_SNAPSHOT_FETCH      (optional, 1 = save the live feed during a non-Render build)
STORY_SNAPSHOT_SOURCE     (optional, default https://story-bridge.onrender.com)
STORY_WRITE_RATE_LIMIT
STORY_WRITE_RATE_WINDOW_MS
```

## Reliability

- Every Supabase call has a short timeout (3 s for reads) and a circuit breaker, so an unreachable database fails fast instead of hanging.
- The server keeps the last good public feed in memory and in `.snapshot/` (refreshed at runtime and saved during the Render build). If the database is down, Discover, story pages, the sitemap and public photos are served from that copy with a "Showing saved stories" banner. Drafts, private and members-only posts are never saved there.
- `GET /api/health` returns `{ app, db, storage, savedFeed, version }` (HTTP 503 when the database is down) and never includes secrets.
- `.github/workflows/keepalive.yml` pings `/api/health` every 10 minutes in daytime (SAST) and once at night so the free Render service is warm and the free Supabase project is not paused.
- `node scripts/outage-drill.mjs` reproduces an outage locally (unreachable Supabase URL) and measures Discover on a phone.
- Every response carries an `X-Request-Id`; unexpected errors show it as a reference and log it. Browser errors are reported to the server without personal data.

## Checks

- `npm test`: unit and API tests (no network, synthetic data), including access, rate limits, migration RLS audit and link-preview meta. All migrations run in a real Postgres in memory (PGlite), in order and twice.
- `node scripts/ci-browser.mjs`: production build with a synthetic saved feed, public routes on desktop and phone plus the new-visitor flow. Runs in GitHub Actions (`ci`) on every push and pull request.
- `node scripts/live-smoke.mjs` and `node scripts/new-visitor.mjs`: read-only checks of the live site; run nightly by `nightly-live`, which opens an issue on failure.
- `node scripts/nebius-go-live.mjs`: asks Nebius six questions with the real key, before the site is switched ([steps, in French](docs/nebius/go-live.md)). It spends a little credit, and asks first.
- `node scripts/lighthouse-run.mjs <origin> <dir>`: mobile Lighthouse, median of 3 runs. Results and the launch log are in [docs/LAUNCH.md](docs/LAUNCH.md).

## Moderation & privacy

- Authors choose whether a story is public, members-only or private. A first public post waits for moderator review.
- Signed-in readers can report a post. Moderators can hide or dismiss reports; a report does not reveal the reporter to the author.
- Story owners can withdraw or permanently delete posts. Account deletion removes the profile, posts and associated files.
- The server checks account sessions. Supabase row-level security protects account data; private media is served through authenticated API routes.
- Uploaded images are re-encoded and stripped of embedded metadata; audio is checked by its first bytes. Stories can show sources, photo credit and licence.
- Requests are rate limited per address and per account; new accounts can create 3 posts a day until one is approved, and post text may contain at most 3 links.
- Visit counts are cookie-free daily totals by source and page; no address, account or device id is stored, and Do Not Track is respected.

## Known limits

- The Nebius features were tested with a fake server only. No speaker has rated any translation, the similarity threshold for bridges is a guess, and the model bench has not been run.
- Phone notifications, emails to members and WhatsApp previews were tested with fakes only. [TESTING.md](TESTING.md) is the checklist for a real phone.
- Video posts and sharing with selected people or groups are not available yet.
- AI translation drafts require OpenAI configuration and available API credit.
- Reader-side translations are machine output and can be wrong; the live French and Tshiluba examples have not been checked by a speaker.
- Interface text in 18 languages is machine-drafted and still needs review by speakers. Microphone capture still needs testing on real devices.

## Licence

The code is under the [MIT licence](LICENSE). Stories, recordings and photos are not: each one keeps the licence chosen by its author or shown with its credit.

## Credits

Designed by Josué Kabuya. Built with OpenAI Codex.
