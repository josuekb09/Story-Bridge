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

### Voices & Languages

People can write, record audio or add photos to stories about their cultures in one of 36 suggested languages, including 31 African languages. The original stays intact. Authors may add their own translation or request an AI draft when a provider is configured. Reader translations and machine-drafted interface text are labelled.

### Kept Words & the Bridge

An author can choose words that must stay as they are in every translation, and explain them in their own words. A model may suggest words and ask about them; it is told never to explain them. The server checks in code that each word survived, and tells the reader when one did not. A public story may also show one story from another language or country, with a quote from each that the server checked against the text.

Suggestions, the Bridge and search by meaning need Nebius (`AI_PROVIDER=nebius` and a key). The page `/try` compares a plain translation with one that keeps the words; it still shows placeholder passages.

### Truth, Authorship & Ownership

Posts can include people, region, tags, sources, photo credits, a licence and a trust label such as a community story or research note. A story record tracks versions. Authors choose an audience and can withdraw or delete their work.

### Discovery & Audience

Discover has language and audio filters. Search brings public stories and culture entries together; culture pages show related stories and country languages. Museum object records remain distinct from community stories and identify what is known, uncertain and sourced.

### Reactions

Under a public story, signed-in readers can say "Thank you", "I learned something" or "This is my culture too", and undo it. Everyone who may open the story sees the counts. Nobody sees who reacted, not even the author.

### Consent & Community Safety

Stories can be public, members-only or private. A new member's first post waits for review. Readers can report a post; moderators can hide it. Terms, Privacy and Community Guidelines explain the rules, and account deletion is available.

## Screenshots

These captures show the public site on 11 November 2026 at 1440×900 with device scale 2, and at 390×844 with device scale 2 for mobile. The feed had eight public posts in two languages; all eight are shown below. Each image links to its full-size JPEG. No account, email, token or private content is shown. The reader translation examples on Nosihle's story were checked live in French and Tshiluba; both are labelled as machine translation, not checked by a speaker.

### Home & languages

<table>
  <tr>
    <td><a href="docs/screenshots/01-home-hero.jpg"><img src="docs/screenshots/01-home-hero.jpg" alt="Story Bridge home page hero over a Table Mountain photograph" width="520"></a><br><sub>Home hero.</sub></td>
    <td><a href="docs/screenshots/02-how-it-works.jpg"><img src="docs/screenshots/02-how-it-works.jpg" alt="How Story Bridge works: tell a story, document it and share it" width="520"></a><br><sub>Tell, document and share.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/03-home-cultures.jpg"><img src="docs/screenshots/03-home-cultures.jpg" alt="Home culture cards from across Africa" width="520"></a><br><sub>Culture cards.</sub></td>
    <td><a href="docs/screenshots/04-home-counters.jpg"><img src="docs/screenshots/04-home-counters.jpg" alt="Live totals: eight stories and two languages" width="520"></a><br><sub>Live totals: 8 stories · 2 languages.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/05-home-languages.jpg"><img src="docs/screenshots/05-home-languages.jpg" alt="Write in yours. Read in any. language section" width="520"></a><br><sub>Write in yours. Read in any.</sub></td>
    <td><a href="docs/screenshots/25-cultures-directory-01.jpg"><img src="docs/screenshots/25-cultures-directory-01.jpg" alt="Culture directory, first of three panels" width="520"></a><br><sub>Culture directory, panel 1 of 3.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/25-cultures-directory-02.jpg"><img src="docs/screenshots/25-cultures-directory-02.jpg" alt="Culture directory, second of three panels" width="520"></a><br><sub>Culture directory, panel 2 of 3.</sub></td>
    <td><a href="docs/screenshots/25-cultures-directory-03.jpg"><img src="docs/screenshots/25-cultures-directory-03.jpg" alt="Culture directory, final panel and footer" width="520"></a><br><sub>Culture directory, panel 3 of 3.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/28-zulu-culture.jpg"><img src="docs/screenshots/28-zulu-culture.jpg" alt="Zulu culture page with a credited beadwork photograph" width="520"></a><br><sub>Zulu culture page.</sub></td>
    <td><a href="docs/screenshots/29-zulu-culture-stories.jpg"><img src="docs/screenshots/29-zulu-culture-stories.jpg" alt="Zulu culture page with Nosihle's public story" width="520"></a><br><sub>Zulu culture and member story.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/30-ndebele-culture.jpg"><img src="docs/screenshots/30-ndebele-culture.jpg" alt="Ndebele culture page with a credited mural photograph" width="520"></a><br><sub>Ndebele culture page.</sub></td>
    <td><a href="docs/screenshots/31-ndebele-culture-stories.jpg"><img src="docs/screenshots/31-ndebele-culture-stories.jpg" alt="Ndebele culture page and related public story" width="520"></a><br><sub>Ndebele culture and member story.</sub></td>
  </tr>
</table>

### Stories from real members

The six Discover images are consecutive panels of the public feed. The eight story pages below show the member posts available when these captures were made.

<table>
  <tr>
    <td><a href="docs/screenshots/06-discover-full-feed-01.jpg"><img src="docs/screenshots/06-discover-full-feed-01.jpg" alt="Discover feed, panel 1 of 6" width="520"></a><br><sub>Discover, panel 1 of 6.</sub></td>
    <td><a href="docs/screenshots/06-discover-full-feed-02.jpg"><img src="docs/screenshots/06-discover-full-feed-02.jpg" alt="Discover feed, panel 2 of 6" width="520"></a><br><sub>Discover, panel 2 of 6.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/06-discover-full-feed-03.jpg"><img src="docs/screenshots/06-discover-full-feed-03.jpg" alt="Discover feed, panel 3 of 6" width="520"></a><br><sub>Discover, panel 3 of 6.</sub></td>
    <td><a href="docs/screenshots/06-discover-full-feed-04.jpg"><img src="docs/screenshots/06-discover-full-feed-04.jpg" alt="Discover feed, panel 4 of 6" width="520"></a><br><sub>Discover, panel 4 of 6.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/06-discover-full-feed-05.jpg"><img src="docs/screenshots/06-discover-full-feed-05.jpg" alt="Discover feed, panel 5 of 6" width="520"></a><br><sub>Discover, panel 5 of 6.</sub></td>
    <td><a href="docs/screenshots/06-discover-full-feed-06.jpg"><img src="docs/screenshots/06-discover-full-feed-06.jpg" alt="Discover feed, panel 6 of 6" width="520"></a><br><sub>Discover, panel 6 of 6.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/12-ndebele-erwin.jpg"><img src="docs/screenshots/12-ndebele-erwin.jpg" alt="Erwin Mashobane's story about the Mashobane clan" width="520"></a><br><sub>Erwin Mashobane · Mashobane clan.</sub></td>
    <td><a href="docs/screenshots/13-zulu-nosihle.jpg"><img src="docs/screenshots/13-zulu-nosihle.jpg" alt="Nosihle Mavundla's story about the pride and heritage of the Zulu nation" width="520"></a><br><sub>Nosihle Mavundla · Zulu heritage.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/14-lesotho-scarlet.jpg"><img src="docs/screenshots/14-lesotho-scarlet.jpg" alt="Scarlet's Sesotho story Kobo ya Sesotho" width="520"></a><br><sub>Scarlet · <em>Kobo ya Sesotho</em>.</sub></td>
    <td><a href="docs/screenshots/15-congo-jenovic.jpg"><img src="docs/screenshots/15-congo-jenovic.jpg" alt="Jenovic Kb's French story Dompteur de Taureau" width="520"></a><br><sub>Jenovic Kb · <em>Dompteur de Taureau</em>.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/16-congo-nathan.jpg"><img src="docs/screenshots/16-congo-nathan.jpg" alt="Nathan Kabange's story Sanga, maîtres du Katanga" width="520"></a><br><sub>Nathan Kabange · Sanga and Katanga.</sub></td>
    <td><a href="docs/screenshots/17-zimbabwe-samantha.jpg"><img src="docs/screenshots/17-zimbabwe-samantha.jpg" alt="Samantha Mulungisi's story about being Zimbabwean" width="520"></a><br><sub>Samantha Mulungisi · Zimbabwe.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/18-congo-lwamba.jpg"><img src="docs/screenshots/18-congo-lwamba.jpg" alt="Lwamba Moket Dan's story about a monument of Katanga identity" width="520"></a><br><sub>Lwamba Moket Dan · Katanga monument.</sub></td>
    <td><a href="docs/screenshots/19-ndebele-josue.jpg"><img src="docs/screenshots/19-ndebele-josue.jpg" alt="Josue Kabuya's research note about painted Southern Ndebele walls" width="520"></a><br><sub>Josue Kabuya · Ndebele painted walls.</sub></td>
  </tr>
</table>

### Documentation & objects

<table>
  <tr>
    <td><a href="docs/screenshots/20-nosihle-read-in-control.jpg"><img src="docs/screenshots/20-nosihle-read-in-control.jpg" alt="Read in control on Nosihle's Zulu story with French selected" width="520"></a><br><sub>Nosihle's story · “Read in” set to Français.</sub></td>
    <td><a href="docs/screenshots/21-nosihle-read-in-french.jpg"><img src="docs/screenshots/21-nosihle-read-in-french.jpg" alt="French machine translation on Nosihle's Zulu story" width="520"></a><br><sub>French · machine translation, not checked by a speaker.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/22-nosihle-read-in-tshiluba.jpg"><img src="docs/screenshots/22-nosihle-read-in-tshiluba.jpg" alt="Tshiluba machine translation on Nosihle's Zulu story" width="520"></a><br><sub>Tshiluba · machine translation, not checked by a speaker.</sub></td>
    <td><a href="docs/screenshots/23-ndebele-documentation-sources.jpg"><img src="docs/screenshots/23-ndebele-documentation-sources.jpg" alt="Ndebele story documentation with people, place, tags and source links" width="520"></a><br><sub>Documentation and sources.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/24-ndebele-author-translation.jpg"><img src="docs/screenshots/24-ndebele-author-translation.jpg" alt="Author-written French translation and its review status" width="520"></a><br><sub>Author-written translation with review status.</sub></td>
    <td><a href="docs/screenshots/32-berlin-object-record.jpg"><img src="docs/screenshots/32-berlin-object-record.jpg" alt="Berlin Luluwa figure museum record with image credit and provenance" width="520"></a><br><sub>Berlin statue · separate museum record.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><a href="docs/screenshots/33-search-zulu.jpg"><img src="docs/screenshots/33-search-zulu.jpg" alt="Search results joining the Zulu culture entry and Nosihle's public story" width="520"></a><br><sub>Search connects a culture entry to a public story.</sub></td>
  </tr>
</table>

### Safety & rights

<table>
  <tr>
    <td><a href="docs/screenshots/34-signed-out-share-sign-in.jpg"><img src="docs/screenshots/34-signed-out-share-sign-in.jpg" alt="Signed-out Share page with sign-in options and an empty email field" width="520"></a><br><sub>Share asks signed-out visitors to sign in.</sub></td>
    <td><a href="docs/screenshots/35-community-guidelines.jpg"><img src="docs/screenshots/35-community-guidelines.jpg" alt="Story Bridge Community Guidelines" width="520"></a><br><sub>Community Guidelines.</sub></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/36-terms.jpg"><img src="docs/screenshots/36-terms.jpg" alt="Story Bridge Terms of Service" width="520"></a><br><sub>Terms.</sub></td>
    <td><a href="docs/screenshots/37-privacy.jpg"><img src="docs/screenshots/37-privacy.jpg" alt="Story Bridge Privacy notice" width="520"></a><br><sub>Privacy notice.</sub></td>
  </tr>
</table>

### Mobile

<table>
  <tr>
    <td><a href="docs/screenshots/38-mobile-home.jpg"><img src="docs/screenshots/38-mobile-home.jpg" alt="Story Bridge home on a 390 by 844 phone viewport" width="260"></a><br><sub>Home · 390×844.</sub></td>
    <td><a href="docs/screenshots/39-mobile-post.jpg"><img src="docs/screenshots/39-mobile-post.jpg" alt="Nosihle's public Zulu story on a phone viewport" width="260"></a><br><sub>Public story · 390×844.</sub></td>
    <td><a href="docs/screenshots/40-mobile-share.jpg"><img src="docs/screenshots/40-mobile-share.jpg" alt="Signed-out Share screen on a phone, with no email entered" width="260"></a><br><sub>Share · 390×844.</sub></td>
  </tr>
</table>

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

- Video posts and sharing with selected people or groups are not available yet.
- AI translation drafts require OpenAI configuration and available API credit.
- Reader-side translations are machine output and can be wrong; the live French and Tshiluba examples have not been checked by a speaker.
- Interface text in 18 languages is machine-drafted and still needs review by speakers. Microphone capture still needs testing on real devices.

## Licence

The code is under the [MIT licence](LICENSE). Stories, recordings and photos are not: each one keeps the licence chosen by its author or shown with its credit.

## Credits

Designed by Josué Kabuya. Built with OpenAI Codex.
