# Story Bridge: overnight work plan

The owner is asleep and cannot answer. Work alone through every phase, in order, and make the decisions yourself. The goal: by morning, everything that does not need the Nebius key is built, tested and ready to go live, and connecting the key takes minutes.

Read this file again at the start of every phase and after any context compaction.

## How to work

**Decide alone.** When something is unclear, choose the simplest option that is safe, easy to undo and consistent with the app. Write the decision and the reason in the log. Never wait for an answer.

**If you are blocked,** try two different approaches. Then write down the problem, leave the code working, and go to the next phase. One blocked phase must not stop the others.

**Log.** Keep `docs/nebius/night-log.md` in French, short: phase, status, branch, pull request, decisions, problems, test counts. Commit and push it after every phase. If you are interrupted, the log is how you continue.

**Branches.** Start from an up-to-date `main`. One branch per phase, each starting from the previous one: `night/1-notifications`, `night/2-messages`, and so on. One pull request to `main` per phase. Small commits with my git identity.

**After every phase:** `npm run build`, `npm test`, `npm run check:dist-secrets`, `node scripts/nebius-browser.mjs`. Fix every failure before the next phase. Never delete or weaken a test to make it pass.

**Quality over quantity.** A finished phase is worth more than three half-built ones. If time or usage runs short, stop at the end of a phase.

### Never

- Never merge, force-push, or push to `main`.
- Never change Supabase, Render, Resend or any other online service.
- Never send a real email, push or message. Tests use fakes only.
- Never print, log or commit a key or an `.env` value.
- Never use `git add .`, `git add -A`, `git clean` or `git stash`. My untracked files stay exactly where they are. If one blocks a branch change, write it in the log and work in a separate `git worktree` instead.
- Never invent stories, people, cultural facts, translations, reviews or test results. Use marked placeholders.
- Never add a paid service.
- Do not change how sign-in works.

### Always

- Migrations are additive and idempotent, one file per phase, RLS on, server access only. The app must work before they are applied. If you can, run all migrations in order, twice, in a local test database such as PGlite with small stand-ins for the Supabase schemas.
- Every new write route has access checks and rate limits.
- Members-only, private and pending stories never appear in a notification, a shared image, a match or an email.
- Phone first: 360 px wide, keyboard, screen reader, right-to-left.
- English and French text. Other languages use the existing fallback.
- A failure in an extra feature never stops someone from reading or publishing a story.
- Deleting an account or a story deletes everything attached to it. Keep the privacy page true.

## Phase 0: start

1. Confirm that pull request 8 is merged, then run all checks and record the starting numbers.
2. Commit this file as `docs/nebius/night-plan.md` and create the log.

## Phase 1: notifications

Authors learn that people responded, even when the site is closed. Three channels: a bell in the app, web push on the phone, and email. No SMS.

**Events:** a reaction to my story; my first post was approved; a bridge links my story to another public story (only when first created). Make it easy to add events, because phases 2, 3 and 4 add some.

**Data:** start from the `notifications` table in `202611090007_social_layer.sql`. Add what is missing: push subscriptions, choices, last contact time, and new types in the type check.

**Grouping and privacy:** group by story, for example "3 people learned something from your story". Count different people, never the author. Undoing a reaction corrects an unread notification. Never reveal who reacted, in any channel or API answer. The privacy page promises this.

**Bell:** `/assets/icons/bell.svg` in the header on desktop and phone, unread count, list, "mark all as read", link to the story. Load on opening the site and when the tab becomes visible. No constant polling.

**Push:** the `web-push` package, with handlers added to `public/sw.js` without breaking its caching. Ask for permission only after the person presses "Notify me on this phone". On iPhone, explain that Story Bridge must first be added to the Home Screen. Remove expired subscriptions, and this device's subscription on sign-out. Add a script that creates the VAPID keys and writes them to `.env` without printing them.

**Email:** reuse the Resend code in `server/admin-notify.js`. Use `USER_NOTIFY_FROM`, falling back to `NOTIFY_FROM`. Email is off for everyone until they turn it on, because the privacy page says the address is used only to sign in. Ask once after sign-in, in a dismissible way. Every email has a signed one-click unsubscribe link that works signed out, and List-Unsubscribe headers. At most 40 user emails a day for the whole app. Confirmed addresses only.

**Timing:** the first event may go out after 10 minutes, to group reactions. Then at most one push and one email per person per day, none between 21:00 and 07:00 Africa/Johannesburg. If it was already read in the app, send nothing. Keep the state in the database, because the server sleeps. A restart never sends twice.

**Settings:** one switch for phone and one for email in the profile.

## Phase 2: short messages under a story

A reader can leave a few words, such as "this touched me". There is no moderator online, so **the author decides**: a message is visible only to its writer and the author until the author accepts it.

- Start from the existing `comments` table. Add an acceptance state.
- 1 to 300 characters, no links, signed-in people only, public stories only. A small daily limit for each account.
- The author can accept, refuse or remove. The writer can delete. Anyone signed in can report. An administrator can hide.
- The author can turn messages off for a story, and block a person from writing under their stories.
- Show the writer's name as on their posts. Say this clearly before they send.
- No replies, no threads and no private messages.
- Notify the author of a new message, and the writer when it is accepted.

## Phase 3: a story worth sharing, and its twin

1. **Story image.** "Share as image" makes a PNG in the browser: title, one line chosen from the story, a kept word with the author's explanation if there is one, the author's name if they show it, the language and the address. Portrait for status and stories, square for posts. Use the app's own fonts and colours. Text in every script must stay readable and never overflow.
2. **Share it** with the phone's share sheet, with download and copy-link as fallback. Add a WhatsApp link with the address.
3. **Twin.** When a bridge exists, show it as "Your story has a twin" with both quotes side by side, and offer a two-story image. Only the two public quotes and names that are already shown. Never invent a match when there is none.
4. **Answer with your own story.** A button opens Share and links the new story to the one it answers. Show the link on both stories once the new one is public. Notify the first author.
5. **Link previews.** Check that every public story, with or without a photo, gives WhatsApp a PNG or JPEG preview. SVG previews do not work there.
6. "All rights reserved" stays respected: do not put the author's photos in the image unless the person sharing is the author.

## Phase 4: language checkers

Machine translation in African languages is often wrong. Let speakers fix it.

- A member says which languages they speak, using the languages already in the profile, and may offer to check translations.
- On a public story, they can correct the translation shown, or write one, and send it.
- An administrator accepts it, and can mark a person as trusted for one language so their work appears at once.
- Readers then see the human version first, labelled "Checked by a speaker", with the person's name only if they agreed. The original always stays above it.
- The kept-word check also runs on human versions. Show the result to the checker; do not block them.
- If the story changes, the label is removed until someone checks it again.
- Add a page listing stories that still need a checker, by language.
- It must work with the current providers and with Nebius.
- Notify the checker when their version is accepted, and the author when a checked translation is added.
- Let an administrator export accepted versions for the bench, only for people who agreed.

## Phase 5: ask an elder

A simple guide for recording a parent or grandparent. No speech recognition and no AI.

- A page with 5 themes and about 6 open questions each, in English and French, for example childhood, food, a journey, a celebration, a proverb. Questions must be general and must not assume anything about a culture. Mark them for my review.
- The person picks questions, asks them aloud and records with the existing recorder. Questions stay visible while recording.
- Before recording: a clear consent step, naming who is speaking and who may hear it. Private by default.
- The recording is the original. The family writes a short text, then can use Words to Keep.
- Make the questions printable and shareable by link.

## Phase 6: repair and polish

1. Repair `npm run test:browser`, which partly fails. Fix outdated tests with care, and fix the app when the test is right. If a test checks something that no longer exists, explain its removal in the log.
2. Fix the visible `{language}` text in the "Open in Google Translate" link.
3. Go through the whole site as a new visitor on a 360 px phone and on a desktop: home, discover, a story, reactions, sign-in, first post, search, profile. Fix confusing text, missing waiting states, layout jumps, photos stuck on "Loading photo", and dead ends.
4. Make the first visit clearer: what this is, one strong story, and how to add yours. Keep the existing visual style.
5. Check accessibility and phone performance. Record before and after in the log.
6. Move old working notes from the repo root into `docs/archive/` with `git mv`, only tracked files that nothing uses. The README must be quick to understand for a judge.

## Phase 7: ready for the key

1. Extend `scripts/nebius-smoke.mjs` or add `scripts/nebius-go-live.mjs`. One command, using the app's real code and invented English test text, checks: the key, the models, a translation with kept words, word suggestions, embeddings, and a bridge with exact quotes. Print pass or fail, time and tokens. Ask before spending, or accept `--yes`. Never print the key.
2. Add a small calibration tool that shows the similarity scores between current public stories, so the threshold in `server/bridge.js` can be chosen by a person. Do not run it without a key.
3. Write `docs/nebius/go-live.md` in French: every step from "the key has arrived" to "the site uses Nebius", with exact variable names, what to see at each step, and how to go back to `legacy`.

## Phase 8: Nebius only, prepared but not active

On its own branch, last in the chain. Remove Google, MyMemory and OpenAI from the browser and server, with their variables, CSP entry and tests that only covered them. Keep the link that opens Google Translate in a new tab. If Nebius fails, show the saved or human-checked translation if there is one, otherwise the existing message. Update `/ai`, privacy, Share text, README, `.env.example` and AGENTS.md. Add a test that fails if one of these services is called again.

Title the pull request **"DO NOT MERGE until the Nebius key works on Render"**.

The browser's own speech recognition in `src/RecordingCapture.jsx` stays, but list it in the log as an open question for the organisers.

## Phase 9: submission material

This phase changes documents only. Put it on a branch that starts from phase 7, not from phase 8.

1. Update `docs/nebius/nebius-submission.md` to match the code. Mark every claim as proven, or as waiting for the key or for real stories.
2. Update the video script. It must stay under 2 min 45 s and show two things only: Words to Keep and the Bridge.
3. Draft the answers to the Nebius feedback questions from what really happened while building. Mark what needs the key.
4. List every place where a real story, permission or speaker is needed.

## Phase 10: final review

Read the full diff from `main` as a strict reviewer. Look for leaked secrets, access mistakes, private stories that escape, ways to spam people or spend credit, migrations that could fail, and claims that are not true. Fix what you find on the right branch, bring the later branches up to date without force-pushing, and run all checks again on the last one.

## Morning report

Print it, and save it at the top of the log. In French, short, in this order:

1. A table: phase, finished or not, pull request.
2. Which pull requests to merge, in order. Say whether one later pull request already contains the others.
3. Migrations to apply, in order.
4. Variables to add on Render: names only.
5. Decisions you made that I may want to change.
6. What does not work, or was not tested. Be honest.
7. What still needs the Nebius key, and what still needs real people.
