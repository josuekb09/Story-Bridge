// In-memory rate limits, per client IP and per signed-in account.
// One Render instance serves the site, so memory is enough; limits reset on restart.

// On Render the site sits behind Cloudflare, which sets CF-Connecting-IP to the real client
// address and overwrites any value a client sends. Elsewhere Express's req.ip is used
// (which honours STORY_TRUST_PROXY).
export function clientIp(req, env = process.env) {
  const cloudflare = env.RENDER === 'true' ? req.get?.('cf-connecting-ip') : '';
  if (cloudflare && /^[0-9a-f:.]{3,45}$/i.test(cloudflare)) return cloudflare;
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

const minutes = value => Math.max(1, Math.ceil(value / 60_000));

// rules: { ip?: [limit, windowMs], account?: [limit, windowMs] }. Account rules apply only
// after a session middleware has set req.account.
export function createRateLimit(name, rules, { message = 'Too many requests. Please wait a little and try again.', clock = () => Date.now(), env = process.env } = {}) {
  const windows = new Map();
  const hit = (key, [limit, windowMs], now) => {
    let window = windows.get(key);
    if (!window || window.until <= now) { window = { count: 0, until: now + windowMs }; windows.set(key, window); }
    if (window.count >= limit) return window.until - now;
    window.count++;
    return 0;
  };
  const middleware = (req, res, next) => {
    const now = clock();
    if (windows.size > 20_000) for (const [key, window] of windows) if (window.until <= now) windows.delete(key);
    const waits = [];
    if (rules.ip) waits.push(hit(`ip:${clientIp(req, env)}`, rules.ip, now));
    if (rules.account && req.account?.id) waits.push(hit(`account:${req.account.id}`, rules.account, now));
    const wait = Math.max(0, ...waits);
    if (!wait) return next();
    res.set('Retry-After', String(Math.ceil(wait / 1000)));
    return res.status(429).json({ error: `${message} You can try again in about ${minutes(wait)} minute${minutes(wait) === 1 ? '' : 's'}.`, code: `rate_limited_${name}` });
  };
  middleware.reset = () => windows.clear();
  return middleware;
}

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

// The limits used by the account API. Generous for people, tight for scripts.
export function createAccountRateLimits(options = {}) {
  return {
    postCreate: createRateLimit('post_create', { ip: [30, HOUR], account: [12, HOUR] }, { ...options, message: 'You have shared a lot of posts in a short time.' }),
    postEdit: createRateLimit('post_edit', { ip: [120, HOUR], account: [60, HOUR] }, { ...options, message: 'Too many changes in a short time.' }),
    upload: createRateLimit('upload', { ip: [30, HOUR], account: [10, HOUR] }, { ...options, message: 'Too many photo uploads in a short time.' }),
    report: createRateLimit('report', { ip: [30, DAY], account: [20, DAY] }, { ...options, message: 'You have sent many reports today. Thank you; moderators will review them.' }),
    translate: createRateLimit('translate', { ip: [60, HOUR], account: [30, HOUR] }, { ...options, message: 'Too many translation requests.' }),
    suggest: createRateLimit('suggest', { ip: [30, HOUR], account: [15, HOUR] }, { ...options, message: 'You have asked for many suggestions in a short time.' }),
    react: createRateLimit('react', { ip: [300, HOUR], account: [120, HOUR] }, { ...options, message: 'Too many reactions in a short time.' }),
    reactionsRead: createRateLimit('reactions_read', { ip: [600, 10 * MINUTE] }, options),
    message: createRateLimit('message', { ip: [120, HOUR], account: [80, DAY] }, options),
    messageAct: createRateLimit('message_act', { ip: [600, HOUR], account: [200, HOUR] }, options),
    write: createRateLimit('direct_message', { ip: [600, HOUR], account: [200, HOUR] }, options),
    messagesRead: createRateLimit('messages_read', { ip: [600, 10 * MINUTE] }, options),
    check: createRateLimit('check', { ip: [120, HOUR], account: [40, DAY] }, options),
    preview: createRateLimit('preview', { ip: [120, 10 * MINUTE] }, options),
    notify: createRateLimit('notify', { ip: [600, HOUR], account: [120, HOUR] }, options),
    notifyRead: createRateLimit('notify_read', { ip: [600, 10 * MINUTE], account: [120, 10 * MINUTE] }, options),
    link: createRateLimit('link', { ip: [60, HOUR] }, options),
    admin: createRateLimit('admin', { ip: [300, 10 * MINUTE], account: [300, 10 * MINUTE] }, options),
    account: createRateLimit('account', { ip: [60, 10 * MINUTE], account: [30, 10 * MINUTE] }, options),
    // Apart from "account", which every page load uses once: a busy reader must still be able to save.
    profile: createRateLimit('profile', { ip: [120, HOUR], account: [30, HOUR] }, { ...options, message: 'Too many profile changes in a short time.' }),
    publicRead: createRateLimit('public_read', { ip: [600, 10 * MINUTE] }, options),
  };
}

// Daily post limit: accounts still waiting for their first post to be approved can create
// fewer posts per day than established accounts.
export const DAILY_POST_LIMIT = { newAccount: 3, established: 15 };
export const MAX_LINKS_IN_TEXT = 3;
export const countLinks = text => (String(text || '').match(/\b(?:https?:\/\/|www\.)\S+/gi) || []).length;
