import AppIcon from '../components/AppIcon.jsx';
// Terms (/terms), Privacy (/privacy) and Community guidelines (/guidelines).
// Owner: Claude (see docs/COLLAB.md). Plain-language texts that describe what the app really does.
// They are not legal advice; have them reviewed before a public launch beyond the hackathon.
import '../styles/components/legal.css';

const UPDATED = '27 December 2026';
const REPO_ISSUES = 'https://github.com/josuekb09/Story-Bridge/issues';

function Contact() {
  return <p>Questions or requests: use the <b>Report</b> button on any post, or open an issue on our <a href={REPO_ISSUES} target="_blank" rel="noreferrer">public project page</a>. Do not post personal details in a public issue; say that you want to be contacted and we will reply.</p>;
}

function Guidelines() {
  return <>
    <p className="legal-lede">Story Bridge is a place to learn from each other's cultures. These rules keep it respectful, accurate and safe. They apply to posts, translations, images, audio, profiles and messages.</p>
    <h2>Share what is yours to share</h2>
    <ul>
      <li>Post your own words, recordings and photos, or material you have permission to share. Credit the person, the source and the licence.</li>
      <li>Some knowledge is sacred, restricted or belongs to a family or community. If a community asks that something not be published, we will take it down.</li>
      <li>Do not post photos or recordings of identifiable people without their consent, and never of children without a parent's or guardian's consent.</li>
    </ul>
    <h2>Be accurate about what you know</h2>
    <ul>
      <li>Say whether you are telling something from lived experience, from family, or from research. Choose the trust label that fits.</li>
      <li>Add sources for facts, dates and history. If you are not sure, say so.</li>
      <li>Machine translations must stay labelled as machine translations until a speaker checks them.</li>
    </ul>
    <h2>Respect people and cultures</h2>
    <ul>
      <li>No hate, harassment or mockery of any people, language, faith or culture.</li>
      <li>No content that encourages violence or puts anyone at risk.</li>
      <li>No private information about others: addresses, phone numbers, identity documents, health details.</li>
      <li>No spam, advertising or misleading links.</li>
    </ul>
    <h2>How moderation works</h2>
    <ul>
      <li>Every new member's first post is reviewed before it becomes public.</li>
      <li>The author of a story decides who can comment: comments appear at once, after the author accepts each one, or not at all. The author can delete any comment on their story and block a person.</li>
      <li>Anyone signed in can report a post or a comment. Reports are seen only by the moderator. A comment reported by three people whose accounts are not new is hidden until the moderator looks at it.</li>
      <li>Do not put a phone number or an email address in your profile or in a comment.</li>
      <li>A moderator can hide a post that breaks these rules. The author keeps a private copy and is told why. Serious or repeated abuse can lead to the account being closed.</li>
      <li>If you think a decision was wrong, ask for a review using the contact below.</li>
    </ul>
    <Contact/>
  </>;
}

function Terms() {
  return <>
    <p className="legal-lede">By using Story Bridge you agree to these terms and to the <a href="/guidelines">community guidelines</a>. Story Bridge is a hackathon project and a proof of concept: it is offered as is, without guarantees of availability or backup.</p>
    <h2>Who can use it</h2>
    <p>You must be 18 or older, or have permission from a parent or guardian to create an account.</p>
    <h2>Your content stays yours</h2>
    <ul>
      <li>You keep ownership of what you post. You choose a licence for each post (for example "All rights reserved" or a Creative Commons licence).</li>
      <li>By making a post public you allow Story Bridge to store it, show it and let people read it, under the licence you chose.</li>
      <li>Nothing becomes public until you review and approve it. You can withdraw or delete a post at any time; this stops access through Story Bridge but cannot recall copies others already made.</li>
    </ul>
    <h2>Your responsibilities</h2>
    <ul>
      <li>Only post what you have the right to share, and follow the community guidelines.</li>
      <li>Keep your sign-in method (Google account or email) secure.</li>
    </ul>
    <h2>Our responsibilities and limits</h2>
    <ul>
      <li>We may hide or remove content that breaks the guidelines or the law, and close accounts used for abuse.</li>
      <li>Translations marked as machine or AI drafts may contain mistakes. Cultural information is shared by members and sources; check the sources before relying on it.</li>
      <li>We may change these terms; the date below shows the latest version.</li>
    </ul>
    <Contact/>
  </>;
}

function Privacy() {
  return <>
    <p className="legal-lede">This notice explains, in plain language, what Story Bridge collects, why, who helps us run it, and what you can do. We do not sell data, show ads or use tracking cookies.</p>
    <h2>What we collect</h2>
    <ul>
      <li><b>Account:</b> your email address (or Google sign-in identity), used to sign you in and, only if you turn it on, to email you when people respond to your stories. It is never shown on public pages.</li>
      <li><b>Profile:</b> display name, country, languages, an optional photo and optional links (Instagram, TikTok, Facebook, LinkedIn, a website) that you choose to add.</li>
      <li><b>Posts:</b> text, translations, images, audio, sources and the choices you make (licence, audience, whether your name is shown), plus a version history of changes.</li>
      <li><b>Reactions:</b> which stories you marked "Like", "Thank you", "I learned something" or "This is my culture too", with your account and the time, and whether your name may be shown with it.</li>
      <li><b>Translations you check:</b> your version, whether your name may be shown with it, and whether it may be used to measure machine translation. You are asked both each time.</li>
      <li><b>Comments:</b> the comments and replies you write under stories, and, for authors, which people you blocked and who may comment on each story.</li>
      <li><b>Messages to one person:</b> the requests and conversations between you and another member, when you read them, and your choice "People may ask to contact me" (off until you say yes).</li>
      <li><b>Notifications:</b> what happened to your stories, whether you read it, your choice about email, and, if you press "Notify me on this phone", the address your browser gives us to reach that phone and the type of browser. Notifications are deleted after 90 days.</li>
      <li><b>Moderation:</b> reports you send, and moderation decisions about your posts.</li>
      <li><b>Technical:</b> basic server logs (time, page requested, errors) kept for security and debugging. Your network address is used in memory to apply request limits; Story Bridge does not store it.</li>
    </ul>
    <h2>Who can see what</h2>
    <ul>
      <li>Drafts and private posts: only you (and the moderator, for a first post under review or a reported post).</li>
      <li>Public posts: anyone. By default a post shows your profile name and photo (or your initials if you have no photo). For a sensitive story you can choose "Community member" instead, and your name and photo stay hidden on that post.</li>
      <li><b>Changed on 27 December 2026.</b> Reactions: everyone who can open a story sees how many of each it has, and the names of the people who reacted. We tell you this once, before your name is shown for the first time. Before this change we promised that nobody would see who reacted. We keep that promise: reactions made before the change stay anonymous for ever, and are only counted. You can undo a reaction at any time. If your profile has no name, you appear as "Community member".</li>
      <li>Notifications and emails name you only when you comment or reply, react with your name shown (never for a reaction made before 27 December 2026), answer with a story that shows your name, or check a translation and agree to show your name.</li>
      <li><b>Changed on 27 December 2026.</b> Comments under a public story: your name (or "Community member" if your profile has none) and your words, for everyone who can open the story. They appear at once, unless the author chose to accept each one first: then only you and the author see it until it is accepted. Messages that were waiting or refused before this change stay as they are and are not published. The moderator sees a comment that was reported. You can edit yours for 15 minutes and delete it, with the replies under it, at any time. Blocked people are not told.</li>
      <li>Messages between two people: only the two of you can read them in Story Bridge. If one of you reports the conversation, a moderator can read it until the report is closed. The moderator's page shows no other conversation. Messages are encrypted on their way to our server, but they are <b>not end-to-end encrypted</b>: they are stored in our database, so do not send passwords or anything that could put you at risk. A notification or an email says who wrote, never what they wrote. If you decline a request or block a person, they are not told.</li>
      <li>Links on your profile: signed-in people see them on your page and on your stories. They are never shown on a story you tell as "Community member". Your page lists your public stories that show your name, and no others.</li>
      <li>Your photo, audio and image files are stored privately and delivered only according to these rules.</li>
      <li>So the site keeps working during an outage, our server keeps a saved copy of the public feed and its public photos. When a post is deleted or made private, or an account is deleted, its saved copy is removed the next time the feed refreshes (usually within a minute).</li>
    </ul>
    <h2>Services that process data for us</h2>
    <ul>
      <li><b>Supabase</b>: database, file storage and sign-in.</li>
      <li><b>Render</b>: hosts the website and server.</li>
      <li><b>Your browser's push service</b> (Google, Apple, Mozilla or Microsoft): only if you turn on phone notifications; it delivers them. They are encrypted, so the service cannot read them.</li>
      <li><b>Resend</b>: only if you turn on emails; it receives your address and the message, and delivers it. At most one a day, and every email has a link to stop.</li>
      <li><b>Google</b>: only if you choose "Continue with Google". Fonts are served by Story Bridge itself, not by Google.</li>
      <li><b>Nebius Token Factory, for words to keep</b>: only when an author presses "Find words to keep"; the story text is sent to suggest words. The words an author keeps and their explanations are stored with the story, and are sent with it when it is translated.</li>
      <li><b>Nebius Token Factory, for links between stories</b>: when Nebius is in use, the text of a post that everyone can read is sent, after it is published or when it is opened, to find a story from elsewhere that shares something with it, and to make search by meaning possible. Members-only and private posts are not sent for this. When you press "Search by meaning", your search words are sent and are not saved.</li>
      <li><b>OpenAI</b>: only when an author presses "Draft with AI"; the story text is sent to draft a translation and is not saved by Story Bridge unless the author approves it.</li>
      <li><b>Nebius Token Factory</b>: when the <a href="/ai">AI page</a> shows Nebius as the provider, the text of a post you choose to read in another language, or a story you ask AI to draft a translation for, is sent to Nebius first. The services listed here for those tasks are then used only if Nebius does not answer.</li>
      <li><b>Reading in your language:</b> when you choose a language under "Read in", your browser sends the post text to Google Translate; if that fails, our server sends it to Google Translate or MyMemory instead. No account details are sent with it. The result is machine output and is labelled as such. A translation made by Nebius is saved with the story, so the same text is not sent again; it is replaced when the story changes and removed when the story is deleted.</li>
    </ul>
    <h2>On your device</h2>
    <p>We use your browser's storage to keep you signed in, remember your interface language, keep unsaved text of a post you are writing, keep the list of stories you save (it stays on this device and we never receive it), and remember which site first brought you here (for example "tiktok"). No cookies, advertising or third-party analytics.</p>
    <h2>Visit counts</h2>
    <p>To know whether people find Story Bridge, we count visits, page views and sign-ups per day, grouped by the site or campaign that sent the visitor (such as TikTok or Instagram) and by page (such as "stories"). Only these totals are stored: no network address, account, device identifier or cookie is attached to them. If your browser sends "Do Not Track" or "Global Privacy Control", nothing is counted.</p>
    <h2>Your rights</h2>
    <ul>
      <li>See and correct what you posted, and edit your profile, at any time. Ask us for a copy of your data.</li>
      <li>Delete a post, or delete your account from your profile, which removes your profile, posts, files, reactions, comments (with the replies under them), conversations (for the other person too), profile links, checked translations, notifications and connected phones. Deleting a post also removes the reactions and comments under it and the notifications about it. It does not remove the conversations that started from it: they stay for both people, without the title of the post, and a reported conversation stays with the moderator. A conversation is removed when one of the two people deletes their account.</li>
      <li>Object to how your information is used, or ask us a question, using the contact below.</li>
      <li>If you are in South Africa, the Protection of Personal Information Act (POPIA) applies, and you may complain to the Information Regulator. People elsewhere have the rights given by their own law.</li>
    </ul>
    <h2>Security and retention</h2>
    <p>Data is protected by database rules that keep browsers out of the tables entirely (only our server can read them, and it checks who you are on every request), private file storage, encrypted connections and request limits. No system is perfectly secure; if we learn of a breach affecting you, we will tell you. We keep your data while your account exists and delete it when you delete your account.</p>
    <Contact/>
  </>;
}

const PAGES = {
  terms: { title: 'Terms of use', Body: Terms },
  privacy: { title: 'Privacy notice', Body: Privacy },
  guidelines: { title: 'Community guidelines', Body: Guidelines },
};

export default function LegalPage({ type, onBack }) {
  const page = PAGES[type] || PAGES.terms;
  const { Body } = page;
  return <main className="legal-page">
    <button type="button" className="back" onClick={onBack}><AppIcon name="back"/>Story Bridge</button>
    <h1>{page.title}</h1>
    <p className="legal-updated">Last updated {UPDATED}</p>
    <nav className="legal-tabs" aria-label="Policies">
      {Object.entries(PAGES).map(([key, value]) => <a key={key} href={`/${key}`} aria-current={key === type ? 'page' : undefined}>{value.title}</a>)}
    </nav>
    <Body/>
  </main>;
}
