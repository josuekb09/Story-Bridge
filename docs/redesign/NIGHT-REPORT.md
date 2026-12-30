# Night report: social redesign (29-30 December 2026)

Branch `night/9-social-redesign`, from the live `main` (`67dddfc`). Nothing was merged, deployed or changed on Render, Supabase or
Resend. No migration, no key, no paid service. All people and stories in the tests and pictures are synthetic.
Pictures: [`before/`](before) and [`after/`](after), every page at 360, 390, 768, 1024 and 1440 px.

## What needs you

1. **Render: "Read in".** The live site answers `active: "legacy"` on `/api/ai/status`. Google's free address answers 429 ("too many
   requests") and our own server fallback answers 502. The real repair is `NEBIUS_API_KEY` and `AI_PROVIDER=nebius` on Render
   (the subject of PR 16). This branch cannot repair that; it only makes the message honest, with a retry and a link to Google Translate.
2. **Look at the draft PR** on your phone and on a computer, then decide whether to merge. Merging deploys.
3. **Translations.** The new words in the 18 beta languages are machine drafts. A speaker should read them.
4. The questions at the end.

## Phase 0: safety

`E:\story-bridge` (its unfinished merge), `E:\story-bridge-iris5`, `iris-signed-stories` and PR 16 were not touched. Work was done in
`E:\story-bridge-redesign`.

| Check | Before | After |
| --- | --- | --- |
| `npm test` | 331 tests: 329 pass, 1 fail (a missing folder), 1 skipped | 344 tests: 343 pass, 0 fail, 1 skipped |
| `npm run test:browser` | 57 pass | 57 pass |
| `nebius-browser` | 338 checks | 338 checks |
| `live-smoke`, three screens (local) | 48 page loads OK | 48 page loads OK |
| `new-visitor` (local) | OK | OK |
| `check:dist-secrets` | OK | OK |
| `test:social`, layout (new) | - | 400 page and width combinations, 0 problems |
| `test:social`, flows (new) | - | 46 checks pass |
| `test:buttons` (new) | - | 235 buttons and menus, 53 links, 0 problems |

## Phase 1: the ten bugs

| # | Bug | What was done |
| --- | --- | --- |
| 1 | "Read in" fails | Cause above. Honest message, retry, link. **Still broken on the live site until the key is set.** |
| 2 | Sign-in screen stays after Back | Sign-in is now a step in the history: Back, Discover and every link leave it. |
| 3 | "Sign in to react" shown for a comment | The words follow what was pressed: react, comment or answer. |
| 4 | Stretched object photos | Natural proportions, measured at every width. |
| 5 | "See more" in the wrong place | It is directly under the text it opens, before "Read in". |
| 6 | Very tall Discover cards | Three lines of text and one bar: Like, React, Comment, Share, Save. |
| 7 | SHA-256 record shown to everyone | Behind a small "Proof of authorship". |
| 8 | Collections without an empty state | A message with "clear the filters" and "Discover". |
| 9 | "Skip to content" was the 9th Tab stop | It is the first, and it moves the focus. |
| 10 | Home about 15 screens tall | Home is the feed, six cards at a time. |

**Found on the way and repaired:** a story opened from a shared link added a duplicate step to the history, so the first press on Back did
nothing; a quick click on "React" could close the menu that the mouse had just opened; signed-in pages scrolled 7 px sideways at 1024 px.

Page heights in px, before → after (test site with four stories):

| Page | 360 | 390 | 768 | 1024 | 1440 |
| --- | --- | --- | --- | --- | --- |
| home | 9689 → 3267 | 9559 → 3106 | 8617 → 3332 | 8029 → 3218 | 9267 → 3207 |
| discover | 5332 → 3362 | 5320 → 3212 | 5283 → 3405 | 4482 → 3291 | 4459 → 3291 |
| story | 4001 → 3003 | 3847 → 2825 | 3230 → 2613 | 3377 → 2529 | 3434 → 2529 |
| collections | 4938 → 5190 | 4886 → 5337 | 2886 → 3163 | 2714 → 3017 | 2729 → 2744 |

Collections became a little taller: the photos are no longer squeezed.

## Phase 2: identity

One logo from your SVG, and every icon drawn from it by `scripts/make-icons.mjs`: favicon, PWA icons, 1200x630 share picture. All colours,
sizes, corners, shadows and font sizes are in `src/styles/tokens.css`; a test refuses them elsewhere and checks the contrast of each pair.
Inter and Inter Tight are served from our site. Icons are lucide; no emoji stands in for an icon.

Two differences from the request: the yellow focus ring has a dark inner line, because yellow on white fails the 3:1 contrast rule; and
there is one more colour, a dark red for errors and deleting, because Heart red is for likes only.

## Phase 3: the network

Feed, reactions with a menu (mouse, long press, keyboard), instant likes that are undone on error, comments in a sheet (phone) or side
panel (computer), profile with Stories and Saved, bottom tabs, side menu with Search, unread badge, skeletons, empty and error states.
After signing in to comment, you return to the story, at its comments.

- **Saved stories stay on the device.** There is no table for them, and the rule was to avoid one. The Saved page and the privacy page say so.
- **No bio**: the database has no such field, so the profile shows name, photo, country and languages.
- `/api/reactions` also returns the number of public comments, so that cards can show it.

## Phase 4: every page, every button

`npm run test:buttons` opens each page afresh, presses each control once and requires a visible effect, a request or a new page, without an
error. "Checked" means exactly that; it does not judge whether the result is the best one. Destructive actions stop at their
confirmation. Real emails, Google sign-in and phone notifications were not tried.

| Page | Address | Buttons and menus pressed | Links | Result |
| --- | --- | --- | --- | --- |
| home | `/` | Language · Open account menu · Join · Share something from your culture… · More · Read in · Language to read in · Like · React · Comment · Share · Save · See more · Like1 · Like2 · React1 · Comment2 | 25 | checked |
| home-signed-in | `/` | Language · Open profile menu · Share something from your culture… · More · Read in · Language to read in · Like · React · Comment · Share · Save · See more · Like1 · Like2 · React1 · Comment2 | 27 | checked |
| home-fr | `/` | S'inscrire · Partagez quelque chose de votre culture… · Plus · Lire en · Langue de lecture · J'aime · Réagir · Commenter · Partager · Enregistrer · Voir plus · J'aime1 · J'aime2 · Réagir1 · Commenter2 | 25 | checked |
| home-ar | `/` | انضم · شارك بشيء من ثقافتك… · المزيد · اقرأ بـ · Language to read in · أعجبني · تفاعل · علّق · مشاركة · حفظ · شاهد المزيد · أعجبني1 · أعجبني2 · تفاعل1 · علّق2 | 25 | checked |
| discover | `/discover` | Search · Region · With audio · More · Read in · Language to read in · Like · React · Comment · Share · Save · See more · Like1 · Like2 · React1 · Comment2 | 27 | checked |
| discover-signed-in | `/discover` | Search · Region · With audio · More · Read in · Language to read in · Like · React · Comment · Share · Save · See more · Like1 · Like2 · React1 · Comment2 | 30 | checked |
| story | `/stories/:id` | Back · More · Read in · Language to read in · Like2 · React1 · Comment2 · Share · Save · 3 reactions. See who reacted · Sign in to comment · Share as image · Answer with your own story · Proof of authorship | 20 | checked |
| story-signed-in | `/stories/:id` | Back · More · Read in · Language to read in · Like2 · React1 · Comment2 · Share · Save · 3 reactions. See who reacted · Reply: Test Reader · Edit: Test Reader · Delete my comment: Test Reader · Report this comment · Send · Share as image · Answer with your own story · Proof of authorship | 24 | checked |
| storyteller | `/storyteller/:id` | Back | 20 | checked |
| cultures | `/cultures` | North Africa · West Africa · Central Africa · East Africa · Southern Africa · Share a story about it | 29 | checked |
| culture | `/cultures/za-ndebele-murals` | Cultures · Share a story about Ndebele | 32 | checked |
| collections | `/objects` | MuseumAll museumsEthnologisches Museum, BerlinMusé · TypeAll typesMale figureFemale figureSquatting mal · Sources | 24 | checked |
| object | `/objects/luluwa-mask` | Collections · Lire en français · Speak about this object | 16 | checked |
| search | `/search` | Ndebele · Kasai · Ethiopia · Ghana · Morocco · Zanzibar | 15 | checked |
| sign-in | `/profile` | Back · Continue with Google · Email me a code | 15 | checked |
| welcome | `/` | I accept the Terms and Privacy notice. | 18 | checked |
| write | `/share` | Continue to your story | 18 | checked |
| my-stories | `/mine` | Drafts (0) · Public (2) · Private (0) · Withdrawn (0) · Show my name and photo on this post · Open · Review · Withdraw · Delete | 18 | checked |
| workspace | `/workspace` | Create a story · View all my stories · Drafts 0 · Public 2 · Private 0 · Withdrawn 0 · View drafts | 18 | checked |
| profile | `/profile` | Change profile photo · Edit profile · Manage my stories · Saved · Save links · Account · Delete my account | 20 | checked |
| notifications | `/notifications` | Mark all as read | 20 | checked |
| messages | `/messages` | none | 19 | checked |
| conversation | `/messages/:id` | All messages · Accept · Decline · Block this person · Report this conversation | 19 | checked |
| admin | `/admin` | Send me a test email · Reports · Translations | 18 | checked |
| ask | `/ask` | Where did you live when you were a child, and what · What did an ordinary day look like for you then? · What did you like to do when you had free time? · Who was important to you, and what were they like? · What did you hope your life would be like? · What would surprise a child of today about that ti · Which food or drink takes you back to another time · Who prepared the food you liked most, and how? · What did you hear, smell and see while food was be · Whom did you eat with, and what did you talk about · What have you learned to prepare, and who showed y · What has changed in the way you eat? · Tell me about a journey, long or short, that you s · Think of a journey you remember. How did you trave · When you left a place, what did you take with you, · Think of arriving somewhere new. What did you noti · Did somebody help you on a journey? What did they  · What did a journey teach you that you only underst · Which happy day would you like to tell me about? · How did people get ready for a celebration? · Think of a celebration. What could you hear that d · What was your part when people celebrated? · Did something unexpected ever happen during a cele · Which celebration should others know about or reme · Is there a saying, a proverb or a phrase that you  · Think of a saying you like. Who used to say it, an · Choose a saying. How would you explain it to someb · Is there a saying that helped you, or one you disa · Is there a word that is hard to say in another lan · What words would you like to leave to those who co · Print all the questions · Share these questions · Sign in to record | 15 | checked |
| checkers | `/checkers` | Sign in to help · Language you can checkEnglishFrançais (French)Port | 17 | checked |
| try | `/try` | Passage PLACEHOLDER 1PLACEHOLDER 2PLACEHOLDER 3 | 15 | checked |
| ai | `/ai` | none | 15 | checked |
| about | `/about` | Explore stories · Share yours | 16 | checked |
| start | `/start` | Explore stories · Share yours | 15 | checked |
| privacy | `/privacy` | Story Bridge | 16 | checked |
| terms | `/terms` | Story Bridge | 16 | checked |
| guidelines | `/guidelines` | Story Bridge | 16 | checked |
| not-found | `/nothing-here` | none | 15 | checked |
| saved | `/saved` | Discover | 15 | checked |
| comments | `/` | Close · Reply: Test Reader · Edit: Test Reader · Delete my comment: Test Reader · Report this comment · Send | 27 | checked |

**English left over.** New texts are in all 20 languages when they belong to the frame, cards and navigation, and in English and French
otherwise (the existing rule of the project). These older pages still have English sentences in the code, in every language: Welcome, Write, Review, My
stories, My workspace, parts of Profile, object records, Admin, How we use AI, About and the legal pages. Not translated tonight: consent
and legal wording should not be changed by an unreviewed translation.

## Phase 5: responsive and accessible

36 pages at 320, 360, 390, 414, 640 (1280 at 200% zoom), 768, 1024, 1280, 1440 and 1920 px, plus home in ten languages: no sideways scroll, no
cut text, targets of 44 px or more, a name on each control, alt texts, one `h1`, one main region. Keyboard, focus, live announcements and
reduced motion are covered by the flows. **Not done:** no test with a real screen reader, a real phone, or Deaf or blind people. Automatic checks do
not replace them.

## Phase 6: security

| Finding | State |
| --- | --- |
| A title containing `$'` or `$&` copied parts of the page into the shared HTML of that story | Fixed, with a test |
| Saving a profile had no limit of its own | Fixed: 30 an hour per account, 120 per address, with a test |
| The app asked for a private list while signed out (a useless 401) | Fixed |
| Sign-in on every address that changes something | OK. New test calls each of them signed out and expects 401 |
| Ownership of stories, comments, conversations | OK, read route by route; existing tests cover it |
| Raw HTML | OK: `dangerouslySetInnerHTML` and `innerHTML` are not used; links must be `https` |
| Headers: CSP, `frame-ancestors 'none'`, no-referrer, nosniff, HSTS on Render | OK, no change |
| Uploads: photos re-encoded, size limits, audio recognised by its bytes | OK, no change |
| Limits on comments, likes, messages, reports | OK, no change |
| Sign-up limits | Handled by Supabase, not by this code: not checked |
| Logs | OK: codes only, no email or story text |
| Addresses | The words of a search are in `/search?q=`. The text to translate goes to Google in the address, as the privacy page says |
| `npm audit --omit=dev` | 0 vulnerabilities |

There is no contact form; writing to an author has its own limits. No RLS rule was changed.

## Phase 7: speed

Production build, slow 4G, CPU four times slower, median of 3 runs:

| Page | LCP before → after | CLS before → after | Fonts KB | CSS KB |
| --- | --- | --- | --- | --- |
| home | 3768 → 3812 ms | 0 → 0 | 257 → 96 | 21 → 8 |
| discover | 3812 → 3460 ms | 0.006 → 0 | 199 → 96 | 16 → 8 |
| story | 4740 → 4300 ms | 0 → 0 | 199 → 96 | 24 → 20 |
| cultures | 4776 → 4808 ms | 0 → 0 | 115 → 96 | 16 → 11 |

Main script 395,418 → 390,629 bytes; main CSS 67,328 → 31,741 bytes. **The goal of a clearly smaller main script was not reached:** more than half
of it is React. LCP is still above the 2.5 s target. Home and Cultures are not faster; home now shows a real story photo instead of a fixed heading.

## Tests changed because they checked the old look

- `visual-polish`: the hero preload and fade tests went away with the hero. `audience`, `post-image-presentation`: styles that moved.
- `reactions`, `comments`: the answer has the extra comment counts.
- `run-browser-tests`: new names in the menu ("Write" for "Share"), Home is the feed after sign-in, the five new tabs, new wording for a failed load.
  The check that the brand is above "Publish again" applies on phones only, since the menu is at the side on a computer.
- `scripts/capture-product-screens.mjs` was replaced by `page-shots.mjs`.

Two unit tests failed once each when the computer was short of memory, and passed alone and in the last full run: "an answer is linked on
both stories" (file store) and "npm start entry serves the built app".

## Questions for you

1. Should saved stories follow a member to every device? That needs one table (a migration).
2. Do you want a bio on profiles? That also needs a column, and moderation.
3. The first-visit explainer became two lines on home and the page `/start`. Is that enough?
4. "My workspace" repeats My stories and Profile. Keep it?
5. Who can review the English pages listed above in French, and the 18 beta languages?
