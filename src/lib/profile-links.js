// The links a member may add to their profile, checked the same way in the browser and on the server.
export const LINK_KINDS = ['instagram', 'tiktok', 'facebook', 'linkedin', 'website'];
export const LINK_NAMES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', linkedin: 'LinkedIn' };
export const LINK_EXAMPLES = { instagram: 'https://www.instagram.com/name', tiktok: 'https://www.tiktok.com/@name', facebook: 'https://www.facebook.com/name', linkedin: 'https://www.linkedin.com/in/name', website: 'https://example.org' };
export const MAX_LINK = 200;

// A page of a person or a group on that site, and nothing else: no search, sign-in or redirect page.
const SITES = {
  instagram: { host: /^(www\.)?instagram\.com$/, path: /^\/[\w.]{1,30}$/, not: /^\/(accounts|explore|p|reel|reels|stories|direct|about|legal)$/i },
  tiktok: { host: /^(www\.)?tiktok\.com$/, path: /^\/@[\w.]{1,30}$/ },
  facebook: { host: /^(www\.|m\.|web\.)?facebook\.com$/, path: /^\/([\w.-]{2,80}|(groups|people|pages)\/[\p{L}\w.%-]{1,120}(\/\d{1,30})?|profile\.php)$/u, not: /^\/(l\.php|login|login\.php|sharer|sharer\.php|dialog|share|share\.php|watch|messages|help|policies|marketplace|reg)$/i },
  linkedin: { host: /^([a-z]{2}\.|www\.)?linkedin\.com$/, path: /^\/(in|company|school)\/[\p{L}\w.%-]{1,120}$/u },
};
// These addresses are a phone number, an email address or a way to write to someone.
const CONTACT_HOSTS = /(^|\.)(wa\.me|whatsapp\.com|t\.me|telegram\.me|telegram\.org|signal\.me|viber\.com|m\.me)$/;

// A phone number or an email address in what somebody types about themselves.
export function hasContactDetails(value) {
  const text = String(value || '').normalize('NFKC');
  if (/[^\s@]+@[^\s@]+\.[^\s@]{2,}/.test(text)) return true;
  return (text.match(/\+?\d[\d\s().-]{7,}\d/g) || []).some(found => { const digits = found.replace(/\D/g, '').length; return digits >= 9 && digits <= 15; });
}

// { url } when the address can be shown, '' for an empty field, or { problem }: 'https', 'site' or 'contact'.
export function checkLink(kind, value) {
  let text = String(value ?? '').trim();
  if (!text) return { url: '' };
  if (!LINK_KINDS.includes(kind) || text.length > MAX_LINK || /[\s<>"'\\\p{Cc}]/u.test(text)) return { problem: 'site' };
  if (/^(mailto|tel|sms|whatsapp):/i.test(text) || /^[^/]*@[^/]*\.[^/]*$/.test(text) && !/^https?:/i.test(text)) return { problem: 'contact' };
  if (!/^[a-z][a-z\d+.-]*:/i.test(text)) text = `https://${text}`;
  let url;
  try { url = new URL(text); } catch { return { problem: 'site' }; }
  if (url.protocol !== 'https:') return { problem: 'https' };
  const host = url.hostname.toLowerCase();
  if (url.username || url.password || url.port) return { problem: 'site' };
  const path = url.pathname.replace(/\/+$/, '');
  if (kind === 'website') {
    // A public name with a real ending: not an address by number, and not a machine inside a network.
    if (!/^([a-z\d-]+\.)+([a-z]{2,}|xn--[a-z\d-]+)$/.test(host) || /\.(local|localhost|internal|test|invalid|example|onion|home|lan)$/.test(host)) return { problem: 'site' };
    if (CONTACT_HOSTS.test(host) || /@[^/]+\.\w/.test(url.pathname + url.search)) return { problem: 'contact' };
    return { url: `https://${host}${url.pathname === '/' ? '' : url.pathname}${url.search}` };
  }
  const site = SITES[kind];
  if (!site.host.test(host)) return { problem: 'site' };
  let readable; try { readable = decodeURIComponent(path); } catch { return { problem: 'site' }; }
  if (!site.path.test(path) || site.not?.test(path) || /[/\\<>"'\s]{2,}/.test(readable)) return { problem: 'site' };
  // Everything after "?" only follows people around, except the number of a Facebook profile.
  const number = kind === 'facebook' && path === '/profile.php' ? url.searchParams.get('id') : null;
  if (path === '/profile.php' && !/^\d{5,20}$/.test(number || '')) return { problem: 'site' };
  return { url: `https://${host}${path}${number ? `?id=${number}` : ''}` };
}

// All fields at once: { links } with the filled ones only, or { problems: { field: problem } }.
export function checkLinks(values) {
  const links = {}, problems = {};
  for (const kind of LINK_KINDS) {
    const { url, problem } = checkLink(kind, values?.[kind]);
    if (problem) problems[kind] = problem; else if (url) links[kind] = url;
  }
  return Object.keys(problems).length ? { problems } : { links };
}
