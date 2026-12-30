// Terms (/terms), Privacy (/privacy) and Community guidelines (/guidelines).
// Owner: Claude (see docs/COLLAB.md). Plain-language texts that describe what the app really does.
// They are not legal advice; have them reviewed before a public launch beyond the hackathon.
// Each sentence is the key of its French and Swahili version in src/locales/words (see say.js):
// changing one here shows it in English there until the new sentence is translated.
import AppIcon from '../components/AppIcon.jsx';
import Rich from '../components/Rich.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { say } from '../lib/say.js';
import '../styles/components/legal.css';

const UPDATED = '2026-12-27';
const CONTACT = 'Questions or requests: use the **Report** button on any post, or open an issue on our [public project page](https://github.com/josuekb09/Story-Bridge/issues). Do not post personal details in a public issue; say that you want to be contacted and we will reply.';

const GUIDELINES = [
  ['lede', "Story Bridge is a place to learn from each other's cultures. These rules keep it respectful, accurate and safe. They apply to posts, translations, images, audio, profiles and messages."],
  ['h2', 'Share what is yours to share'],
  ['ul',
    'Post your own words, recordings and photos, or material you have permission to share. Credit the person, the source and the licence.',
    'Some knowledge is sacred, restricted or belongs to a family or community. If a community asks that something not be published, we will take it down.',
    "Do not post photos or recordings of identifiable people without their consent, and never of children without a parent's or guardian's consent.",
  ],
  ['h2', 'Be accurate about what you know'],
  ['ul',
    'Say whether you are telling something from lived experience, from family, or from research. Choose the trust label that fits.',
    'Add sources for facts, dates and history. If you are not sure, say so.',
    'Machine translations must stay labelled as machine translations until a speaker checks them.',
  ],
  ['h2', 'Respect people and cultures'],
  ['ul',
    'No hate, harassment or mockery of any people, language, faith or culture.',
    'No content that encourages violence or puts anyone at risk.',
    'No private information about others: addresses, phone numbers, identity documents, health details.',
    'No spam, advertising or misleading links.',
  ],
  ['h2', 'How moderation works'],
  ['ul',
    "Every new member's first post is reviewed before it becomes public.",
    'The author of a story decides who can comment: comments appear at once, after the author accepts each one, or not at all. The author can delete any comment on their story and block a person.',
    'Anyone signed in can report a post or a comment. Reports are seen only by the moderator. A comment reported by three people whose accounts are not new is hidden until the moderator looks at it.',
    'Do not put a phone number or an email address in your profile or in a comment.',
    'A moderator can hide a post that breaks these rules. The author keeps a private copy and is told why. Serious or repeated abuse can lead to the account being closed.',
    'If you think a decision was wrong, ask for a review using the contact below.',
  ],
];

const TERMS = [
  ['lede', 'By using Story Bridge you agree to these terms and to the [community guidelines](/guidelines). Story Bridge is a hackathon project and a proof of concept: it is offered as is, without guarantees of availability or backup.'],
  ['h2', 'Who can use it'],
  ['p', 'You must be 18 or older, or have permission from a parent or guardian to create an account.'],
  ['h2', 'Your content stays yours'],
  ['ul',
    'You keep ownership of what you post. You choose a licence for each post (for example "All rights reserved" or a Creative Commons licence).',
    'By making a post public you allow Story Bridge to store it, show it and let people read it, under the licence you chose.',
    'Nothing becomes public until you review and approve it. You can withdraw or delete a post at any time; this stops access through Story Bridge but cannot recall copies others already made.',
  ],
  ['h2', 'Your responsibilities'],
  ['ul',
    'Only post what you have the right to share, and follow the community guidelines.',
    'Keep your sign-in method (Google account or email) secure.',
  ],
  ['h2', 'Our responsibilities and limits'],
  ['ul',
    'We may hide or remove content that breaks the guidelines or the law, and close accounts used for abuse.',
    'Translations marked as machine or AI drafts may contain mistakes. Cultural information is shared by members and sources; check the sources before relying on it.',
    'We may change these terms; the date at the top shows the latest version.',
  ],
];

const PRIVACY = [
  ['lede', 'This notice explains, in plain language, what Story Bridge collects, why, who helps us run it, and what you can do. We do not sell data, show ads or use tracking cookies.'],
  ['h2', 'What we collect'],
  ['ul',
    '**Account:** your email address (or Google sign-in identity), used to sign you in and, only if you turn it on, to email you when people respond to your stories. It is never shown on public pages.',
    '**Profile:** display name, country, languages, an optional photo and optional links (Instagram, TikTok, Facebook, LinkedIn, a website) that you choose to add.',
    '**Posts:** text, translations, images, audio, sources and the choices you make (licence, audience, whether your name is shown), plus a version history of changes.',
    '**Reactions:** which stories you marked "Like", "Thank you", "I learned something" or "This is my culture too", with your account and the time, and whether your name may be shown with it.',
    '**Translations you check:** your version, whether your name may be shown with it, and whether it may be used to measure machine translation. You are asked both each time.',
    '**Comments:** the comments and replies you write under stories, and, for authors, which people you blocked and who may comment on each story.',
    '**Messages to one person:** the requests and conversations between you and another member, when you read them, and your choice "People may ask to contact me" (off until you say yes).',
    '**Notifications:** what happened to your stories, whether you read it, your choice about email, and, if you press "Notify me on this phone", the address your browser gives us to reach that phone and the type of browser. Notifications are deleted after 90 days.',
    '**Moderation:** reports you send, and moderation decisions about your posts.',
    '**Technical:** basic server logs (time, page requested, errors) kept for security and debugging. Your network address is used in memory to apply request limits; Story Bridge does not store it.',
  ],
  ['h2', 'Who can see what'],
  ['ul',
    'Drafts and private posts: only you (and the moderator, for a first post under review or a reported post).',
    'Public posts: anyone. By default a post shows your profile name and photo (or your initials if you have no photo). For a sensitive story you can choose "Community member" instead, and your name and photo stay hidden on that post.',
    '**Changed on 27 December 2026.** Reactions: everyone who can open a story sees how many of each it has, and the names of the people who reacted. We tell you this once, before your name is shown for the first time. Before this change we promised that nobody would see who reacted. We keep that promise: reactions made before the change stay anonymous for ever, and are only counted. You can undo a reaction at any time. If your profile has no name, you appear as "Community member".',
    'Notifications and emails name you only when you comment or reply, react with your name shown (never for a reaction made before 27 December 2026), answer with a story that shows your name, or check a translation and agree to show your name.',
    '**Changed on 27 December 2026.** Comments under a public story: your name (or "Community member" if your profile has none) and your words, for everyone who can open the story. They appear at once, unless the author chose to accept each one first: then only you and the author see it until it is accepted. Messages that were waiting or refused before this change stay as they are and are not published. The moderator sees a comment that was reported. You can edit yours for 15 minutes and delete it, with the replies under it, at any time. Blocked people are not told.',
    "Messages between two people: only the two of you can read them in Story Bridge. If one of you reports the conversation, a moderator can read it until the report is closed. The moderator's page shows no other conversation. Messages are encrypted on their way to our server, but they are **not end-to-end encrypted**: they are stored in our database, so do not send passwords or anything that could put you at risk. A notification or an email says who wrote, never what they wrote. If you decline a request or block a person, they are not told.",
    'Links on your profile: signed-in people see them on your page and on your stories. They are never shown on a story you tell as "Community member". Your page lists your public stories that show your name, and no others.',
    'Your photo, audio and image files are stored privately and delivered only according to these rules.',
    'So the site keeps working during an outage, our server keeps a saved copy of the public feed and its public photos. When a post is deleted or made private, or an account is deleted, its saved copy is removed the next time the feed refreshes (usually within a minute).',
  ],
  ['h2', 'Services that process data for us'],
  ['ul',
    '**Supabase**: database, file storage and sign-in.',
    '**Render**: hosts the website and server.',
    "**Your browser's push service** (Google, Apple, Mozilla or Microsoft): only if you turn on phone notifications; it delivers them. They are encrypted, so the service cannot read them.",
    '**Resend**: only if you turn on emails; it receives your address and the message, and delivers it. At most one a day, and every email has a link to stop.',
    '**Google**: only if you choose "Continue with Google". Fonts are served by Story Bridge itself, not by Google.',
    '**Nebius Token Factory, for words to keep**: only when an author presses "Find words to keep"; the story text is sent to suggest words. The words an author keeps and their explanations are stored with the story, and are sent with it when it is translated.',
    '**Nebius Token Factory, for links between stories**: when Nebius is in use, the text of a post that everyone can read is sent, after it is published or when it is opened, to find a story from elsewhere that shares something with it, and to make search by meaning possible. Members-only and private posts are not sent for this. When you press "Search by meaning", your search words are sent and are not saved.',
    '**OpenAI**: only when an author presses "Draft with AI"; the story text is sent to draft a translation and is not saved by Story Bridge unless the author approves it.',
    '**Nebius Token Factory**: when the [AI page](/ai) shows Nebius as the provider, the text of a post you choose to read in another language, or a story you ask AI to draft a translation for, is sent to Nebius first. The services listed here for those tasks are then used only if Nebius does not answer.',
    '**Reading in your language:** when you choose a language under "Read in", your browser sends the post text to Google Translate; if that fails, our server sends it to Google Translate or MyMemory instead. No account details are sent with it. The result is machine output and is labelled as such. A translation made by Nebius is saved with the story, so the same text is not sent again; it is replaced when the story changes and removed when the story is deleted.',
  ],
  ['h2', 'On your device'],
  ['p', "We use your browser's storage to keep you signed in, remember your interface language, keep unsaved text of a post you are writing, keep the list of stories you save (it stays on this device and we never receive it), and remember which site first brought you here (for example \"tiktok\"). No cookies, advertising or third-party analytics."],
  ['h2', 'Visit counts'],
  ['p', 'To know whether people find Story Bridge, we count visits, page views and sign-ups per day, grouped by the site or campaign that sent the visitor (such as TikTok or Instagram) and by page (such as "stories"). Only these totals are stored: no network address, account, device identifier or cookie is attached to them. If your browser sends "Do Not Track" or "Global Privacy Control", nothing is counted.'],
  ['h2', 'Your rights'],
  ['ul',
    'See and correct what you posted, and edit your profile, at any time. Ask us for a copy of your data.',
    'Delete a post, or delete your account from your profile, which removes your profile, posts, files, reactions, comments (with the replies under them), conversations (for the other person too), profile links, checked translations, notifications and connected phones. Deleting a post also removes the reactions and comments under it and the notifications about it. It does not remove the conversations that started from it: they stay for both people, without the title of the post, and a reported conversation stays with the moderator. A conversation is removed when one of the two people deletes their account.',
    'Object to how your information is used, or ask us a question, using the contact below.',
    'If you are in South Africa, the Protection of Personal Information Act (POPIA) applies, and you may complain to the Information Regulator. People elsewhere have the rights given by their own law.',
  ],
  ['h2', 'Security and retention'],
  ['p', 'Data is protected by database rules that keep browsers out of the tables entirely (only our server can read them, and it checks who you are on every request), private file storage, encrypted connections and request limits. No system is perfectly secure; if we learn of a breach affecting you, we will tell you. We keep your data while your account exists and delete it when you delete your account.'],
];

const PAGES = {
  terms: { title: 'Terms of use', body: TERMS },
  privacy: { title: 'Privacy notice', body: PRIVACY },
  guidelines: { title: 'Community guidelines', body: GUIDELINES },
};

function Block({ kind, content }) {
  if (kind === 'h2') return <h2>{say(content[0])}</h2>;
  if (kind === 'ul') return <ul>{content.map(item => <li key={item}><Rich text={item}/></li>)}</ul>;
  return <p className={kind === 'lede' ? 'legal-lede' : undefined}><Rich text={content[0]}/></p>;
}

export default function LegalPage({ type, onBack }) {
  const { lang } = useUiLanguage(), page = PAGES[type] || PAGES.terms;
  const translated = say(page.title) !== page.title;
  return <main className="legal-page">
    <button type="button" className="back" onClick={onBack}><AppIcon name="back"/>Story Bridge</button>
    <h1>{say(page.title)}</h1>
    <p className="legal-updated">{say('Last updated {date}', { date: new Intl.DateTimeFormat(translated ? lang : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(UPDATED)) })}</p>
    {translated && <p className="notice">{say('This is a translation. If it differs from the English text, the English text applies.')}</p>}
    <nav className="legal-tabs" aria-label={say('Policies')}>
      {Object.entries(PAGES).map(([key, value]) => <a key={key} href={`/${key}`} aria-current={key === type ? 'page' : undefined}>{say(value.title)}</a>)}
    </nav>
    {page.body.map(([kind, ...content]) => <Block key={content[0]} kind={kind} content={content}/>)}
    <p><Rich text={CONTACT}/></p>
  </main>;
}
