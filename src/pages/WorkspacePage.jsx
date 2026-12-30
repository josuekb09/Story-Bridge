import '../styles/components/profile.css';
import AppIcon from '../components/AppIcon.jsx';
import { LoadFailed, StorySkeletons } from '../components/StoryList.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { say } from '../lib/say.js';

// What a member has not finished or has kept from others. The name, the photo and the public stories are
// on the profile, and are not repeated here.
export default function WorkspacePage({ navigate, listState, retryList, counts, setCollectionFilter, draftStories, startReview }) {
  const { t } = useUiLanguage();
  const open = filter => { setCollectionFilter(filter); navigate('mine'); };
  return <main className="workspace"><h1>{t('nav.workspace')}</h1><p className="intro">{say('Your unfinished stories, and the ones other people cannot see. Drafts stay private until you approve them.')}</p>
    {listState.mine === 'loading' && <StorySkeletons count={1}/>}
    {listState.mine === 'error' && <LoadFailed onRetry={() => retryList('mine')}/>}
    {listState.mine === 'ready' && <>
      <section><h2>{say('Drafts to continue')}</h2>
        {draftStories.length === 0
          ? <div className="empty"><AppIcon name="write"/><p>{say('No drafts to continue yet.')}</p><button type="button" className="primary" onClick={() => navigate('share')}>{t('ui.write')}</button></div>
          : <div className="cards">{draftStories.slice(0, 3).map(story => <article className="mine-card" key={story.id}><b dir="auto">{story.title || story.originalLanguage || say('Story draft')}</b><span dir="auto">{story.text?.slice(0, 120) || say('No written text yet.')}</span><button type="button" className="secondary" onClick={() => startReview(story)}>{say('Continue draft')}</button></article>)}</div>}
      </section>
      <section className="workspace-summary"><h2>{say('Only you can see these')}</h2><div className="summary-grid">{[['draft', say('Drafts'), counts.drafts], ['private', say('Private'), counts.private], ['withdrawn', say('Withdrawn'), counts.withdrawn]].map(([filter, label, count]) => <button type="button" key={filter} onClick={() => open(filter)}>{label} <b>{count}</b></button>)}</div></section>
    </>}
  </main>;
}
