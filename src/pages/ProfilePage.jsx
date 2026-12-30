import { say } from '../lib/say.js';
import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, findLanguage } from '../lib/languages.js';
import ProfileLinks, { ContactWarning } from '../components/ProfileLinks.jsx';
import { ContactSetting } from '../components/ContactChoice.jsx';
import BlockedPeople from '../components/BlockedPeople.jsx';
import { OfferToCheck } from '../components/CheckTranslation.jsx';
import { useChecker } from '../lib/use-checker.js';
import { useUiLanguage } from '../lib/i18n.js';
import { NotificationSettings } from '../components/NotificationSettings.jsx';
import AppIcon from '../components/AppIcon.jsx';
import { StoryLinks } from '../components/StoryLinks.jsx';
import { StorySkeletons } from '../components/StoryList.jsx';
import { SavedStories } from './SavedPage.jsx';
import '../styles/components/profile.css';

function profileLanguageName(value) {
  const raw = String(value || '').trim();
  const normalized = raw.toLowerCase();
  const match = LANGUAGES.find(language => [language.code, language.name, language.nativeName].some(label => label.toLowerCase() === normalized));
  return findLanguage(match?.code || raw)?.nativeName || raw;
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || '?').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
}

// Profile: a readable card first (like a social profile), an edit form on demand.
export default function ProfilePage({ navigate, profileState, profileError, loadProfile, identity, epoch, profileName, setProfileName, profileCountry, setProfileCountry, profileLanguages, setProfileLanguages, profileAvatar, profileNotice, saveProfile, signOut, deleteAccount = async()=>false, changeAvatar, avatarBusy = false, publicCount = 0, email = '', notifications = {}, accountOpen = false, onAccountToggle, social, loaded = [], mine = [] }) {
  const { t } = useUiLanguage(), [editing, setEditing] = useState(false), [tab, setTab] = useState('stories');
  const checker = useChecker(accountOpen && !editing);
  const [deleteOpen,setDeleteOpen]=useState(false);
  const [deleteText,setDeleteText]=useState('');
  const [deleting,setDeleting]=useState(false);
  const [deleteError,setDeleteError]=useState('');
  const fileInput = useRef(null);
  const saving = profileState === 'saving';
  const languages = String(profileLanguages || '').split(',').map(item => item.trim()).filter(Boolean);

  // New accounts without a name open straight into the form unless Settings was requested.
  useEffect(() => { if (profileState === 'ready' && !profileName && !editing && !accountOpen) setEditing(true); }, [profileState, accountOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(event) {
    const saved = await saveProfile(event);
    if (saved) setEditing(false);
  }
  async function confirmDelete(event){event.preventDefault();if(deleteText!=='DELETE'||deleting)return;setDeleting(true);setDeleteError('');try{const removed=await deleteAccount();if(removed){setDeleteOpen(false);setDeleteText('');}else setDeleteError(say('Your account could not be deleted. Try again.'));}catch{setDeleteError(say('Your account could not be deleted. Try again.'));}finally{setDeleting(false);}}

  return <main>
    {profileState === 'loading' && <StorySkeletons count={1}/>}
    {profileState === 'error' && <section className="panel" role="alert"><p>{profileError}</p><button className="secondary" onClick={() => loadProfile(identity, epoch, true)}>{say('Try again')}</button></section>}

    {['ready', 'saving'].includes(profileState) && <section aria-labelledby="profile-name">
        <div className="profile-head"><div className="profile-avatar-wrap">
          {profileAvatar ? <img className="profile-avatar-lg" src={profileAvatar} alt="" width="128" height="128"/> : <span className="profile-avatar-lg profile-initials" aria-hidden="true">{initials(profileName)}</span>}
          <button type="button" className="avatar-edit" disabled={avatarBusy} onClick={() => fileInput.current?.click()} aria-label={t('visit.changePhoto')}><AppIcon name="camera"/></button>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => { changeAvatar?.(event.target.files?.[0]); event.target.value = ''; }}/>
        </div>
          <div><h1 id="profile-name" className="profile-name" dir="auto">{editing ? t('visit.editProfile') : profileName || t('visit.yourName')}</h1>
            {!editing && <><p className="profile-meta">{profileCountry || t('visit.addCountry')}</p>
            {languages.length > 0 && <ul className="profile-langs" aria-label={t('live.languages')}>{languages.map(language => <li key={language}>{profileLanguageName(language)}</li>)}</ul>}</>}
          </div>
        </div>

        {!editing && <>
          {profileNotice && <p className="success" role="status">{profileNotice}</p>}
          {profileError && <p className="field-error" role="alert">{profileError}</p>}
          <div className="profile-actions">
            <button className="primary" onClick={() => setEditing(true)}>{t('visit.editProfile')}</button>
            <button className="secondary" onClick={() => navigate('mine')}>{t('visit.manage')}</button>
          </div>
          <div className="chips profile-tabs" role="group" aria-label={t('nav.profile')}>
            <button type="button" aria-pressed={tab === 'stories'} onClick={() => setTab('stories')}>{t('visit.stories')} <span>{publicCount}</span></button>
            <button type="button" aria-pressed={tab === 'saved'} onClick={() => setTab('saved')}>{t('ui.saved')}</button>
          </div>
          {tab === 'saved' ? <><p className="muted">{t('ui.savedDevice')}</p><SavedStories social={social} loaded={loaded} onDiscover={() => navigate('discover')}/></>
            : mine.length ? <StoryLinks stories={mine} onOpen={social.open}/>
              : <section className="empty"><AppIcon name="write"/><p>{t('visit.noStories')}</p><button type="button" className="primary" onClick={() => navigate('share')}>{t('ui.write')}</button></section>}
          <p className="muted profile-privacy">{t('visit.profileNote')}</p>
          <ProfileLinks/>
          <details id="account-settings" className="profile-account" open={accountOpen} onToggle={event => onAccountToggle?.(event.currentTarget.open)}><summary>{say('Account')}</summary>{email && <p><strong>{say('Email address:')}</strong> <span>{email}</span></p>}<NotificationSettings notifications={notifications} userId={identity}/><ContactSetting userId={identity}/>{checker.available && <section className="check-settings" aria-labelledby="check-settings"><h2 id="check-settings">{t('check.settings')}</h2><p className="muted">{t('check.settingsHelp')} <a href="/checkers">{t('check.pageTitle')}</a></p><OfferToCheck checker={checker} onEditProfile={() => setEditing(true)}/></section>}{accountOpen && <BlockedPeople/>}<div className="actions"><button type="button" className="secondary" onClick={() => signOut()}>{say('Sign out')}</button><button type="button" className="secondary" onClick={() => signOut(true)}>{say('Sign out of all devices')}</button></div></details>
        </>}

        {editing && <form className="form profile-form" aria-busy={saving} onSubmit={submit}>
          <label>{say('Display name')}<input maxLength="80" required disabled={saving} value={profileName} onChange={event => setProfileName(event.target.value)} autoComplete="name"/></label>
          <label>{say('Country')}<input maxLength="100" disabled={saving} value={profileCountry} onChange={event => setProfileCountry(event.target.value)} placeholder={say('e.g. DR Congo')} autoComplete="country-name"/></label>
          <label>{say('Languages you speak')}<input maxLength="500" disabled={saving} value={profileLanguages} onChange={event => setProfileLanguages(event.target.value)} placeholder={say('e.g. Tshiluba, French, English')}/><small className="muted">{say('Separate languages with commas.')}</small></label>
          <ContactWarning values={[profileName, profileCountry, profileLanguages]}/>
          {profileError && <p className="field-error" role="alert">{profileError}</p>}
          {profileNotice && !saving && <p className="success" role="status">{profileNotice}</p>}
          <div className="profile-actions">
            <button className="primary" disabled={saving}>{saving ? say('Saving…') : say('Save profile')}</button>
            {profileName && <button type="button" className="secondary" disabled={saving} onClick={() => { setEditing(false); loadProfile(identity, epoch, true); }}>{say('Cancel')}</button>}
          </div>
        </form>}
    </section>}
    {['ready','saving'].includes(profileState)&&<section className="danger-zone" aria-labelledby="delete-account-title">
      <h2 id="delete-account-title">{say('Delete my account')}</h2>
      <p>{say('This removes your profile, all your posts and files. It cannot be undone.')}</p>
      {!deleteOpen&&<button type="button" className="danger" onClick={()=>{setDeleteOpen(true);setDeleteText('');setDeleteError('');}}>{say('Delete my account')}</button>}
      {deleteOpen&&<form className="delete-account-confirm" role="alertdialog" aria-labelledby="delete-account-confirm-title" onSubmit={confirmDelete}>
        <h3 id="delete-account-confirm-title">{say('Confirm account deletion')}</h3><p>{say('This removes your profile, all your posts and files. It cannot be undone.')}</p>
        <label>{say('Type DELETE to confirm')}<input autoComplete="off" value={deleteText} disabled={deleting} onChange={event=>setDeleteText(event.target.value)}/></label>
        {deleteError&&<p className="field-error" role="alert">{deleteError}</p>}
        <div className="actions"><button type="button" className="secondary" disabled={deleting} onClick={()=>{setDeleteOpen(false);setDeleteText('');}}>{say('Cancel')}</button><button type="submit" className="danger" disabled={deleteText!=='DELETE'||deleting}>{deleting?say('Deleting…'):say('Delete account permanently')}</button></div>
      </form>}
    </section>}
  </main>;
}
