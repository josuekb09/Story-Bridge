import { KINDS, labelOf, SECTIONS } from '../data/story-kinds.js';
import { say } from '../lib/say.js';
import '../styles/components/write.css';
import { useEffect, useState } from 'react';
import CommentChoice from '../components/CommentChoice.jsx';
import { api } from '../lib/api.js';
import AudioPlayer from '../components/AudioPlayer.jsx';
import PostImage from '../components/PostImage.jsx';
import { translationOriginLabel, useUiLanguage } from '../lib/i18n.js';
import { AUDIENCE_CHOICES, audienceLabelKey } from '../audience.js';
import { validateTranslationEntry } from '../share-validation.js';
import AppIcon from '../components/AppIcon.jsx';
import KeepWords from '../components/KeepWords.jsx';

export default function ReviewPage({ review, setReview, saving, saveReviewEdits, checkedBy, setCheckedBy, reviewAudience, setReviewAudience, saveReview, keepsEnabled = false, objectContext, transitionTo, navigate }) {
  const { t } = useUiLanguage();
  const translationError = validateTranslationEntry({ originalText: review.text, originalLanguage: review.originalLanguage, translation: review.translation, translationLanguage: review.translationLanguage });
  // Asked every time a story is about to be shared. No model takes part in this.
  const [openToAnyone, setOpenToAnyone] = useState('');
  const [questionError, setQuestionError] = useState(false);
  // Who may comment, for a story that everyone can read. '' while the site has no comments of this kind.
  const [comments, setComments] = useState('');
  useEffect(() => { let open = true; if (keepsEnabled) api(`/api/stories/${encodeURIComponent(review.id)}/comments`).then(answer => { if (open && answer.ready) setComments(answer.mode); }, error => { if (open && error.data?.code !== 'not_ready' && error.status !== 404) setComments('open'); }); return () => { open = false; }; }, [keepsEnabled, review.id]);
  const asksComments = !!comments && reviewAudience === 'public' && openToAnyone !== 'not_sure';
  const audience = openToAnyone === 'not_sure' ? 'private' : reviewAudience;
  function approve() {
    if (reviewAudience !== 'private' && !openToAnyone) { setQuestionError(true); document.getElementById('open-to-anyone-yes')?.focus(); return; }
    saveReview(true, reviewAudience === 'private' ? '' : openToAnyone, asksComments ? comments : '');
  }
  return <main aria-busy={saving}>
    <button className="back" onClick={() => navigate('mine')}><AppIcon name="back"/>{t('nav.myStories')}</button><h1>{say('Review your story')}</h1><section className="panel post-review-record"><h2>{review.title || say('Untitled post')}</h2><p className="trust-label">{say(review.trustLabel || 'Told by a community member')}</p><p>{[labelOf(KINDS, review.kind), labelOf(SECTIONS, review.section), review.licence].filter(Boolean).map(value => say(value)).join(' · ')}</p>{review.moderationStatus === 'pending_review' && <p className="notice" role="status">{say('Pending review by an administrator. This post remains private until approved.')}</p>}{review.images?.map(image => <figure key={image.id}><PostImage image={image} story={review} className="story-detail-post-image"/><figcaption>{image.altText} · {image.credit}</figcaption></figure>)}{review.sources?.length > 0 && <><h3>{say('Sources')}</h3><ul>{review.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul></>}</section>
    <section className="panel"><h2>{say('Original story')}</h2><p>{say('The original recording and text stay the main version.')}</p><AudioPlayer story={review} privateAudio/>{review.audio && <p className="recording-saved" role="status" aria-live="polite">{say('Saved with your story.')}</p>}<label>{say('Original text')}<textarea aria-label={say('Original text')} rows="6" maxLength="12000" value={review.text} onChange={event => setReview(previous => ({ ...previous, text:event.target.value }))}/></label><button className="secondary" disabled={saving || !!translationError} onClick={() => saveReviewEdits()}>{saving ? say('Saving…') : say('Save original edit')}</button></section>
    {keepsEnabled && review.text?.trim() && (review.keepsUnavailable ? <p className="notice" role="status">{t('nebius.keep.unavailable')}</p> : <section className="panel">
      <KeepWords text={review.text} originalLanguage={review.originalLanguage} keeps={review.keeps} onChange={keeps => setReview(previous => ({ ...previous, keeps }))} disabled={saving}/>
      <button className="secondary" disabled={saving || !!translationError} onClick={() => saveReviewEdits()}>{saving ? say('Saving…') : t('nebius.keep.save')}</button>
    </section>)}
    <section className="panel"><h2>{say('Translation')}</h2>
      <label>{say('Translation language')}<input aria-label={say('Translation language')} maxLength="80" value={review.translationLanguage || ''} onChange={event => setReview(previous => ({ ...previous, translationLanguage:event.target.value }))}/></label>
      <label>{say('Translation entered by you')}<textarea aria-label={say('Translation entered by you')} rows="5" maxLength="12000" value={review.translation || ''} onChange={event => setReview(previous => ({ ...previous, translation:event.target.value, translationOrigin:'storyteller' }))}/></label>
      {translationError && <p className="field-error" role="alert">{say(translationError)}</p>}
      {review.translation && <><p>{translationOriginLabel(review.translationOrigin)} · {review.translationLanguage}</p><p className="muted">{say('A checked label is self-declared by the author.')}</p><label>{say('Speaker name')}<input value={checkedBy} onChange={event => setCheckedBy(event.target.value)}/></label><button className="secondary" disabled={saving || !!translationError} onClick={() => saveReviewEdits({ checkTranslation:true, checkedBy })}>{saving ? say('Saving…') : say('Mark as checked')}</button>{review.translationChecked && <div className="notice">{say('Checked by {name} (self-reported)', { name: review.checkedBy })}</div>}{!review.translationChecked && <div className="notice">{say('Not yet checked by a speaker of this language')}</div>}</>}
      <button className="secondary" disabled={saving || !!translationError} onClick={() => saveReviewEdits()}>{saving ? say('Saving…') : say('Save translation edit')}</button>
    </section>
    <p className="muted">{say('Illustrated video is not part of this version.')}</p><p className="consent-copy">{say('Your profile name and photo appear on a public post by default. Choosing Community member hides them on this post. You can withdraw this story at any time; only explicit approval publishes it.')}</p><fieldset className="audience-choice"><legend>{t('audience.heading')}</legend>{AUDIENCE_CHOICES.map(choice => <label className="check audience-option" key={choice}><input type="radio" name="audience" value={choice} checked={reviewAudience === choice} onChange={() => setReviewAudience(choice)}/><span><b>{t(audienceLabelKey(choice))}</b><small>{t(`audience.${choice}Description`)}</small></span></label>)}{review.status === 'withdrawn' && openToAnyone !== 'not_sure' && <p className="muted" role="status">{reviewAudience === 'private' ? say('This approval will keep the story private to you.') : reviewAudience === 'public' ? say('This story will become public again.') : say('This story will be shared with signed-in members again.')}</p>}</fieldset>
    {reviewAudience !== 'private' && <fieldset className="open-question" aria-describedby={questionError ? 'open-question-error' : undefined}><legend>{t('nebius.open.question')}</legend>
      {[['yes', 'nebius.open.yes'], ['not_sure', 'nebius.open.notSure']].map(([value, key]) => <label className="check" key={value}><input type="radio" id={`open-to-anyone-${value}`} name="open-to-anyone" value={value} checked={openToAnyone === value} onChange={() => { setOpenToAnyone(value); setQuestionError(false); }}/><span>{t(key)}</span></label>)}
      {openToAnyone === 'not_sure' && <p className="notice" role="status">{t('nebius.open.stays')} <a href="/guidelines" target="_blank" rel="noreferrer">{t('nebius.open.guidelines')}</a></p>}
      {questionError && <p className="field-error" id="open-question-error" role="alert">{t('nebius.open.required')}</p>}
    </fieldset>}
    {asksComments && <CommentChoice name="review-comments" legend={t('messages.modeQuestion')} value={comments} disabled={saving} onChange={setComments}/>}
    <div className="actions"><button className="primary" disabled={saving || !!translationError} onClick={approve}>{saving ? audience === 'private' ? say('Saving…') : say('Publishing…') : review.status === 'withdrawn' && audience !== 'private' ? say('Publish again') : audience !== 'private' ? say('Approve and share') : say('Approve for only me')}</button><button className="secondary" disabled={saving || !!translationError} onClick={() => saveReview(false, openToAnyone)}>{saving ? say('Saving draft…') : say('Save as draft')}</button></div>
    {objectContext && <button className="text-button" onClick={() => transitionTo(`object:${objectContext.id}`)}>{say('Return to object record')}</button>}
  </main>;
}
