import { useEffect, useRef, useState } from 'react';
import { Logo } from '../Brand.jsx';
import AppIcon from './AppIcon.jsx';
import { UI_LANGUAGES } from '../lib/languages.js';
import { useUiLanguage } from '../lib/i18n.js';
import { openHere } from '../lib/story-text.js';

// Every main page once. `at` says where a link shows: the sidebar of a large screen, or the menu
// behind the photo on a small one, which has the bar at the bottom for the first five.
const LINKS = [
  { key: 'landing', label: 'ui.home', path: '/', icon: 'home' },
  { key: 'discover', label: 'nav.discover', path: '/discover', icon: 'discover' },
  { key: 'search', label: 'nav.search', path: '/search', icon: 'search' },
  { key: 'cultures', label: 'nav.cultures', path: '/cultures', icon: 'cultures', menu: true },
  { key: 'objects', label: 'nav.collections', path: '/objects', icon: 'collections', menu: true },
  { key: 'notifications', label: 'notify.open', path: '/notifications', icon: 'bell', member: true },
  { key: 'messages', label: 'dm.title', path: '/messages', icon: 'mail', member: true },
  { key: 'saved', label: 'ui.saved', path: '/saved', icon: 'bookmark', menu: true },
  { key: 'profile', label: 'nav.profile', path: '/profile', icon: 'profile', member: true },
  { key: 'share', label: 'ui.write', path: '/share', icon: 'write', featured: true },
];
const TABS = ['landing', 'discover', 'share', 'notifications', 'profile'].map(key => LINKS.find(link => link.key === key));
// A page that belongs to one of the links lights that link.
const HOME_OF = { listen: 'discover', mine: 'profile', workspace: 'profile', review: 'share', ask: 'share', 'group-record': 'objects' };
const activeOf = page => HOME_OF[page] || (page.startsWith('object:') ? 'objects' : page);

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] || ''}${parts[1]?.[0] || ''}`.toUpperCase() || '?';
}

function LanguagePicker({ lang, setLanguage, label }) {
  return <label translate="no" className="app-language-picker notranslate">
    <span className="visually-hidden">{label}</span>
    <select translate="no" className="notranslate" value={lang} onChange={event => setLanguage(event.target.value)} aria-label={label}>
      {UI_LANGUAGES.map(language => <option key={language.code} value={language.code}>{language.nativeName}{language.uiStatus === 'machine' ? ' (beta)' : ''}</option>)}
    </select>
  </label>;
}

// A browser that translates the page leaves these words alone: the site has its own languages.
const KEEP = { translate: 'no', className: 'notranslate' };
// How many notifications are new. The number is for the eyes; the words are for a screen reader.
function Unread({ count }) {
  const { t } = useUiLanguage();
  return count > 0 ? <><span translate="no" className="app-bell-count notranslate" aria-hidden="true">{count > 99 ? '99+' : count}</span><span translate="no" className="visually-hidden notranslate">{t('notify.unread').replace('{count}', String(count))}</span></> : null;
}

export function AppHeader({ page, signedIn, accountEnabled, adminEnabled = false, profileName, profileAvatar, onNavigate, onSignIn, onSignOut, onSettings, notifications }) {
  const { lang, setLanguage, t } = useUiLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null), button = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const outside = event => { if (!menuRef.current?.contains(event.target)) setMenuOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setMenuOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [menuOpen]);

  const active = activeOf(page), members = signedIn || !accountEnabled;
  const link = item => ({ href: item.path, 'aria-current': active === item.key ? 'page' : undefined, onClick: openHere(() => onNavigate(item.key)) });
  const entry = (icon, label, run, className = '') => <button translate="no" className={`notranslate ${className}`.trim()} type="button" onClick={() => { setMenuOpen(false); run(); }}><AppIcon name={icon}/>{t(label)}</button>;
  const face = profileAvatar ? <img src={profileAvatar} alt="" width="44" height="44"/> : <span aria-hidden="true">{signedIn ? initials(profileName) : <AppIcon name="profile"/>}</span>;

  return <header className="app-header" aria-label="Story Bridge">
    <a translate="no" className="app-header-brand notranslate" href="/" aria-label={`Story Bridge: ${t('ui.home')}`} onClick={openHere(() => onNavigate('landing'))}><Logo/></a>
    <nav translate="no" className="app-header-primary notranslate" aria-label={t('nav.primaryNavigation')}>
      {LINKS.filter(item => !item.member || signedIn).map(item => <a key={item.key} {...link(item)} translate="no" className={['notranslate', active === item.key && 'is-active', item.key === 'notifications' && 'app-header-bell', item.featured && 'is-featured'].filter(Boolean).join(' ')}><AppIcon name={item.icon}/><span {...KEEP}>{t(item.label)}</span>{item.key === 'notifications' && <Unread count={notifications?.unread}/>}</a>)}
    </nav>
    <div className="app-header-tools">
      <a translate="no" className="app-header-icon-link app-mobile-only notranslate" href="/search" aria-label={t('nav.search')} title={t('nav.search')} aria-current={page === 'search' ? 'page' : undefined} onClick={openHere(() => onNavigate('search'))}><AppIcon name="search"/></a>
      {signedIn && accountEnabled && <a translate="no" className="app-header-icon-link app-mobile-only notranslate" href="/messages" aria-label={t('dm.title')} title={t('dm.title')} aria-current={page === 'messages' ? 'page' : undefined} onClick={openHere(() => onNavigate('messages'))}><AppIcon name="mail"/></a>}
      <LanguagePicker lang={lang} setLanguage={setLanguage} label={t('nav.language')}/>
      <div className="app-avatar-menu" ref={menuRef}>
        <button translate="no" ref={button} className="app-avatar-button notranslate" type="button" aria-label={signedIn ? t('nav.openProfileMenu') : t('nav.openAccountMenu')} aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>{face}<span className="app-avatar-name" aria-hidden="true">{signedIn ? profileName || t('nav.profile') : accountEnabled ? t('nav.signIn') : t('nav.menu')}</span></button>
        {menuOpen && <div className="app-avatar-dropdown">
          {!signedIn && accountEnabled && entry('profile', 'nav.signIn', onSignIn)}
          {signedIn && entry('profile', 'nav.profile', () => onNavigate('profile'))}
          {members && entry('write', 'nav.myStories', () => onNavigate('mine'))}
          {LINKS.filter(item => item.menu).map(item => <a key={item.key} translate="no" className="app-mobile-only notranslate" {...link(item)} onClick={openHere(() => { setMenuOpen(false); onNavigate(item.key); })}><AppIcon name={item.icon}/>{t(item.label)}</a>)}
          {signedIn && entry('home', 'nav.workspace', () => onNavigate('workspace'))}
          {signedIn && adminEnabled && entry('admin', 'nav.admin', () => onNavigate('admin'))}
          {signedIn && entry('settings', 'nav.profileSettings', onSettings)}
          {signedIn && entry('signOut', 'nav.signOut', onSignOut)}
          <div className="app-avatar-mobile-language"><LanguagePicker lang={lang} setLanguage={setLanguage} label={t('nav.language')}/></div>
        </div>}
      </div>
    </div>
  </header>;
}

export function AppMobileNav({ page, onNavigate, unread = 0 }) {
  const { t } = useUiLanguage(), active = activeOf(page);
  return <nav translate="no" className="app-mobile-nav notranslate" aria-label={t('nav.mainNavigation')}>
    {TABS.map(tab => <button key={tab.key} type="button" translate="no" className={['notranslate', active === tab.key && 'is-active', tab.key === 'notifications' && 'app-header-bell', tab.featured && 'is-featured'].filter(Boolean).join(' ')} aria-current={active === tab.key ? 'page' : undefined} onClick={() => onNavigate(tab.key)}><AppIcon name={tab.icon}/><span {...KEEP}>{t(tab.label)}</span>{tab.key === 'notifications' && <Unread count={unread}/>}</button>)}
  </nav>;
}
