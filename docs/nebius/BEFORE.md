# What Story Bridge did before the hackathon

The state is frozen at the annotated git tag `before-nebius`, on commit `64aaabb` (10 December 2026).
The submission period opened on 18 December 2026. This list was made by reading the code at that tag; each line names the file that does it.

See everything built since: `git log before-nebius..HEAD`, or https://github.com/josuekb09/Story-Bridge/compare/before-nebius...main

## What people could do

| Feature | Where in the code |
|---|---|
| Sign in with Google or an emailed code, complete a profile with a photo, delete the account | `server/auth.js`, `server/account-routes.js`, `src/pages/SignInPage.jsx`, `WelcomePage.jsx`, `ProfilePage.jsx` |
| Write a story in any language, record or upload audio, add up to 6 photos with alt text and credit | `src/pages/SharePage.jsx`, `src/RecordingCapture.jsx`, `server/post-content.js` |
| Use the browser's own speech recognition to suggest a transcript, where the browser offers it | `src/RecordingCapture.jsx` |
| Choose who can read a story: public, signed-in members, or only the author | `src/audience.js` |
| Post under a name or as "Community member" | `src/pages/SharePage.jsx`, `server/account-routes.js` |
| Review before publishing, edit, withdraw or delete a story | `src/pages/ReviewPage.jsx`, `MyStoriesPage.jsx` |
| See a version record with SHA-256 fingerprints | `server/story-record.js` |
| Read the public feed and story pages without an account | `src/pages/FeedPage.jsx`, `StoryDetailPage.jsx` |
| Search stories and cultures by word, in the browser | `src/pages/SearchPage.jsx` |
| Browse culture pages and museum object records | `src/pages/CulturesPage.jsx`, `ObjectsPage.jsx`, `src/data/showcase.js` |
| Report a post; an administrator approves first posts and handles reports | `src/components/ReportPostAction.jsx`, `src/pages/AdminPostsPage.jsx` |
| Use the interface in 20 languages. English and French were written by a person, 18 were drafted by machine | `src/locales/`, `src/lib/languages.js` |

## The AI it used, and who provided it

None of it was Nebius. There was no Nebius code, key or setting.

| Feature | Provider at that tag | Where |
|---|---|---|
| "Read in": a reader translates a post into one of 35 languages | The browser called Google Translate's public endpoint. If that failed, the server tried two public Google endpoints and then MyMemory | `src/components/ReadInMyLanguage.jsx`, `server/read-translate.js` |
| "Draft with AI": an author asks for a first translation to edit and approve | OpenAI, only if the server had a key | `server/translation-draft.js` |

- `POST /api/read-translate` accepted any text from anyone, up to 5,000 characters, with a limit of 80 requests per address in 10 minutes.
- Reader translations were not saved. The server kept a small copy in memory until it restarted.
- A translation could change any word, including names and cultural terms, and nothing checked for that.

## What did not exist

- Kept words, the authors' explanations of them, or any check that a word survives translation.
- Links between stories in different languages or countries, or search by meaning.
- A way to try the translation without opening a story (`/try`), or a page saying which AI is used (`/ai`).
- A question to the author about knowledge meant only for certain people. The guidelines page mentioned sacred and restricted knowledge, but publishing did not ask.
- A test of translation quality on real passages.
- A licence file.

## What it ran on

React 19 and Vite in the browser, Express 5 on Node 24, Supabase for accounts, data and files, and Render for hosting. The public feed kept working from a saved copy when the database was down. CI ran the build, the unit tests and browser checks.
