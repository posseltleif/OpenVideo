'use strict';

const fs = require('fs');
const crypto = require('crypto');
const { searchFilters, trendingParams } = require('./filters');

const API = 'https://www.youtube.com/youtubei/v1/';
const ORIGIN = 'https://www.youtube.com';
const CLIENT_VERSION = '2.20261105.00.00';
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CONSENT_COOKIE = 'SOCS=CAI';

let cookieFile = null;
let cookies = [];
let visitorData = null;
let authState = { checked: false, loggedIn: false, account: null, checkedAt: 0 };

/* ------------------------------------------------------------------ */
/* Cookies / auth                                                      */
/* ------------------------------------------------------------------ */

function parseCookieFile(file) {
  const result = [];
  try {
    const raw = fs.readFileSync(file, 'utf8');
    for (let line of raw.split('\n')) {
      line = line.replace(/\r$/, '');
      if (!line) continue;
      if (line.startsWith('#HttpOnly_')) line = line.slice('#HttpOnly_'.length);
      else if (line.startsWith('#')) continue;
      const parts = line.split('\t');
      if (parts.length < 7) continue;
      result.push({
        domain: parts[0],
        path: parts[2],
        secure: parts[3] === 'TRUE',
        expires: Number(parts[4]) || 0,
        name: parts[5],
        value: parts[6],
      });
    }
  } catch (err) {
    // no cookie file
  }
  return result;
}

function loadCookies(file) {
  cookieFile = file;
  cookies = file ? parseCookieFile(file) : [];
  authState = { checked: false, loggedIn: false, account: null, checkedAt: 0 };
  return cookies.length;
}

function cookieHeader(host = 'www.youtube.com') {
  const list = cookies
    .filter((c) => {
      const d = c.domain.replace(/^\./, '');
      return host === d || host.endsWith('.' + d);
    })
    .map((c) => `${c.name}=${c.value}`);
  if (!cookies.some((c) => c.name === 'SOCS')) list.push(CONSENT_COOKIE);
  return list.join('; ');
}

function sapisidHash() {
  const s =
    cookies.find((c) => c.name === 'SAPISID' && c.domain.includes('youtube')) ||
    cookies.find((c) => c.name === 'SAPISID' && c.domain.includes('google'));
  if (!s) return null;
  const ts = Math.floor(Date.now() / 1000);
  const hash = crypto
    .createHash('sha1')
    .update(`${ts} ${s.value} ${ORIGIN}`)
    .digest('hex');
  return `SAPISIDHASH ${ts}_${hash}`;
}

function hasCookies() {
  return cookies.length > 0;
}

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */

function baseContext(hl = 'de', gl = 'DE') {
  return {
    client: {
      clientName: 'WEB',
      clientVersion: CLIENT_VERSION,
      hl,
      gl,
      userAgent: UA,
      originalUrl: 'https://www.youtube.com/',
      platform: 'DESKTOP',
    },
  };
}

async function api(endpoint, body = {}, { auth = true, timeout = 20000 } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': UA,
    Origin: ORIGIN,
    'X-Origin': ORIGIN,
    'X-Youtube-Client-Name': '1',
    'X-Youtube-Client-Version': CLIENT_VERSION,
    Cookie: cookieHeader(),
  };
  if (visitorData) headers['X-Goog-Visitor-Id'] = visitorData;
  if (auth) {
    const authHeader = sapisidHash();
    if (authHeader) {
      headers.Authorization = authHeader;
      headers['X-Goog-AuthUser'] = '0';
    }
  }
  const res = await fetch(API + endpoint + '?prettyPrint=false', {
    method: 'POST',
    headers,
    body: JSON.stringify({ context: baseContext(), ...body }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`YouTube API ${endpoint}: HTTP ${res.status} ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  const json = await res.json();
  const vd = json?.responseContext?.visitorData;
  if (vd) visitorData = vd;
  return json;
}

async function suggest(query, timeout = 4000) {
  if (!query) return [];
  const url =
    'https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=de&q=' +
    encodeURIComponent(query);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(timeout),
    });
    const data = await res.json();
    return Array.isArray(data?.[1]) ? data[1].slice(0, 10) : [];
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Parsing helpers                                                     */
/* ------------------------------------------------------------------ */

function walk(obj, fn) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const v of obj) walk(v, fn);
    return;
  }
  fn(obj);
  for (const v of Object.values(obj)) walk(v, fn);
}

function findAll(obj, key) {
  const out = [];
  walk(obj, (o) => {
    if (Object.prototype.hasOwnProperty.call(o, key)) out.push(o[key]);
  });
  return out;
}

function first(obj, key) {
  const all = findAll(obj, key);
  return all.length ? all[0] : null;
}

function textOf(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (typeof node.content === 'string') return node.content;
  if (Array.isArray(node.runs)) return node.runs.map((r) => r.text || '').join('');
  return '';
}

function firstText(obj, keys) {
  for (const k of keys) {
    const v = first(obj, k);
    if (v) {
      const t = textOf(v);
      if (t) return t;
    }
  }
  return '';
}

function bestThumb(thumbs) {
  if (!Array.isArray(thumbs) || !thumbs.length) return '';
  const sorted = [...thumbs].sort((a, b) => (b.width || 0) - (a.width || 0));
  return sorted[0]?.url || '';
}

function thumbFrom(obj) {
  if (!obj) return '';
  const thumbs = first(obj, 'thumbnails');
  if (Array.isArray(thumbs) && thumbs.length) return bestThumb(thumbs);
  const sources = first(obj, 'sources');
  if (Array.isArray(sources)) {
    const http = sources.filter((s) => s.url);
    return bestThumb(http);
  }
  return '';
}

function parseDuration(text) {
  if (!text) return 0;
  const m = String(text).match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (!m) return 0;
  if (m[3]) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return Number(m[1]) * 60 + Number(m[2]);
}

function cleanDuration(text) {
  if (!text) return '';
  const t = String(text).trim();
  if (/^\d+:\d{2}(:\d{2})?$/.test(t)) return t;
  if (/^(LIVE|LIVE JETZT|LIVE NOW|PREMIERE)$/i.test(t)) return t.toUpperCase();
  return '';
}

function hasAIDisclosure(node) {
  let found = false;
  walk(node, (o) => {
    if (found) return;
    const b = o.adDisclosureBannerViewModel;
    if (b) {
      const label = textOf(b?.interaction?.accessibility?.label) || textOf(b?.text) || '';
      if (/KI|AI|synthetic|synthetisch|generiert|generated|altered|verändert/i.test(label)) found = true;
    }
    // Some renderers expose an explicit AI badge/label.
    const badge = o.metadataBadgeRenderer;
    if (badge) {
      const t = textOf(badge.label) || badge.style || '';
      if (/\b(KI|AI)\b/i.test(t) || /generiert|generated|synthetic|altered|synthetisch/i.test(t)) found = true;
    }
    // Expandable metadata summary can mark AI-generated summaries/content.
    const em = o.expandableMetadataRenderer;
    if (em) {
      const title = textOf(em?.header?.expandedTitle) || '';
      const collapsed = textOf(em?.header?.collapsedTitle) || '';
      if (/KI[- ]?generiert|AI[- ]?generated|synthetic|synthetisch|altered|verändert/i.test(title + ' ' + collapsed)) found = true;
    }
    // Generic badges/labels
    for (const k of ['badge','badges','label','content']) {
      const v = o[k];
      if (typeof v === 'string' && /KI[- ]?generiert|AI[- ]?generated/i.test(v)) found = true;
    }
  });
  return found;
}

function parseVideoRenderer(v) {
  if (!v || !v.videoId) return null;
  const ownerRuns = v.ownerText?.runs || v.longBylineText?.runs || [];
  const owner = ownerRuns[0] || {};
  const channelId =
    owner.navigationEndpoint?.browseEndpoint?.browseId ||
    v.channelId ||
    v.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
    '';
  const viewText =
    textOf(v.viewCountText) ||
    textOf(v.shortViewCountText) ||
    '';
  const badges = (v.badges || [])
    .map((b) => textOf(b.metadataBadgeRenderer?.label))
    .filter(Boolean);
  let duration = cleanDuration(textOf(v.lengthText));
  let isLive = /LIVE/i.test(badges.join(' '));
  for (const ov of v.thumbnailOverlays || []) {
    const st = ov.thumbnailOverlayTimeStatusRenderer;
    if (st) {
      const t = textOf(st.text);
      if (/LIVE/i.test(t)) isLive = true;
      if (cleanDuration(t)) duration = cleanDuration(t);
    }
  }
  const avatar = thumbFrom(v.channelThumbnailSupportedRenderers);
  const title = textOf(v.title) || 'Ohne Titel';
  const description = textOf(v.detailedMetadataSnippets?.[0]?.snippetText) || '';
  const isAI = hasAIDisclosure(v)
    || badges.some((b) => /KI|AI|synthetic|synthetisch|generiert|generated|altered|verändert/i.test(b))
    || /\bKI[- ]?generiert\b|\bAI[- ]?generated\b|\bsynthetic\b|\baltered or synthetic\b/i.test(title + ' ' + description);
  return {
    type: 'video',
    id: v.videoId,
    title,
    thumbnail: thumbFrom(v.thumbnail),
    channel: textOf(v.ownerText) || owner.text || v.author || 'Unbekannt',
    channelId,
    avatar,
    views: viewText,
    published: textOf(v.publishedTimeText),
    duration,
    durationText: duration || (isLive ? 'LIVE' : ''),
    isLive,
    isAI,
    description,
  };
}

function parseLockup(l) {
  if (!l || !l.contentId) return null;
  const type =
    l.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO'
      ? 'video'
      : l.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST'
        ? 'playlist'
        : 'video';
  const md = l.metadata?.lockupMetadataViewModel;
  const title = md?.title?.content || 'Ohne Titel';
  const rows = [];
  for (const row of md?.metadata?.contentMetadataViewModel?.metadataRows || []) {
    const parts = (row.metadataParts || []).map((p) => textOf(p.text)).filter(Boolean);
    if (parts.length) rows.push(parts);
  }
  const channel = rows[0]?.[0] || '';
  const views = rows[1]?.find((x) => /Aufruf|view/i.test(x)) || rows[1]?.[0] || '';
  const published = rows[1]?.[1] || '';
  let duration = '';
  let isLive = false;
  const overlays = l.contentImage?.thumbnailViewModel?.overlays || [];
  for (const ov of overlays) {
    const badges = ov.thumbnailBottomOverlayViewModel?.badges || [];
    for (const b of badges) {
      const t = b.thumbnailBadgeViewModel?.text;
      if (/LIVE/i.test(t || '')) isLive = true;
      if (cleanDuration(t)) duration = t;
    }
  }
  const avatar = thumbFrom(md?.image);
  return {
    type,
    id: l.contentId,
    title,
    thumbnail: thumbFrom(l.contentImage),
    channel,
    channelId: '',
    avatar,
    views,
    published,
    duration: parseDuration(duration),
    durationText: duration || (isLive ? 'LIVE' : ''),
    isLive,
    isAI: hasAIDisclosure(l),
  };
}

function parseChannelRenderer(c) {
  if (!c || !c.channelId) return null;
  return {
    type: 'channel',
    id: c.channelId,
    title: textOf(c.title),
    avatar: thumbFrom(c.thumbnail),
    subscribers: textOf(c.videoCountText) || '',
    videos: textOf(c.videoCountText) || '',
    description: textOf(c.descriptionSnippet),
    channel: textOf(c.title),
  };
}

function parsePlaylistRenderer(p) {
  if (!p || !p.playlistId) return null;
  return {
    type: 'playlist',
    id: p.playlistId,
    title: textOf(p.title),
    thumbnail: thumbFrom(p.thumbnails),
    channel: textOf(p.shortBylineText),
    videoCount: textOf(p.videoCountText),
    duration: 0,
  };
}

function parseGridVideoRenderer(v) {
  if (!v || !v.videoId) return null;
  return {
    type: 'video',
    id: v.videoId,
    title: textOf(v.title),
    thumbnail: thumbFrom(v.thumbnail),
    channel: textOf(v.shortBylineText),
    channelId: v.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '',
    avatar: '',
    views: textOf(v.viewCountText),
    published: textOf(v.publishedTimeText),
    duration: parseDuration(textOf(v.lengthText)),
    durationText: cleanDuration(textOf(v.lengthText)),
    isLive: /LIVE/i.test(textOf(v.lengthText)),
    isAI: hasAIDisclosure(v),
  };
}

function dedupe(items) {
  const seen = new Set();
  return items.filter((i) => {
    if (!i || !i.id) return false;
    if (seen.has(i.id)) return false;
    seen.add(i.id);
    return true;
  });
}

function collectItems(root) {
  const items = [];
  // In-feed ads are nested inside adSlotRenderer and contain a lockupViewModel
  // as well. Collect their IDs first so the ad never shows up as a video card.
  const adIds = new Set();
  walk(root, (o) => {
    if (!o.adSlotRenderer) return;
    for (const l of findAll(o.adSlotRenderer, 'lockupViewModel')) {
      if (l?.contentId) adIds.add(l.contentId);
    }
  });
  for (const v of findAll(root, 'videoRenderer')) items.push(parseVideoRenderer(v));
  for (const v of findAll(root, 'gridVideoRenderer')) items.push(parseGridVideoRenderer(v));
  for (const l of findAll(root, 'lockupViewModel')) {
    if (adIds.has(l?.contentId)) continue;
    const parsed = parseLockup(l);
    if (parsed && parsed.type === 'video') items.push(parsed);
  }
  for (const p of findAll(root, 'playlistRenderer')) {
    const parsed = parsePlaylistRenderer(p);
    if (parsed) items.push(parsed);
  }
  return dedupe(items.filter(Boolean));
}

function collectChannels(root) {
  return dedupe(
    findAll(root, 'channelRenderer')
      .map(parseChannelRenderer)
      .filter(Boolean)
  );
}

/** finds the "load more" token of a listing response */
function findContinuation(root) {
  const tokens = [];
  walk(root, (o) => {
    const c = o.continuationItemRenderer?.continuationEndpoint?.continuationCommand;
    if (c && c.token) tokens.push(c.token);
  });
  return tokens.length ? tokens[tokens.length - 1] : null;
}

function isLoggedInResponse(root) {
  const s = JSON.stringify(root);
  return /"logged_in","value":"1"/.test(s) || /"loggedIn":true/.test(s);
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

function parseAccountMenu(root) {
  const header =
    first(root, 'activeAccountHeaderRenderer') ||
    first(root, 'accountItemRenderer') ||
    null;
  const name =
    textOf(header?.accountName) ||
    textOf(first(root, 'accountName')) ||
    '';
  const email = textOf(header?.email) || '';
  const handle = textOf(header?.channelHandle) || '';
  const avatar = thumbFrom(header?.accountPhoto) || thumbFrom(header);
  return { name, email, handle, avatar };
}

async function accountStatus({ force = false } = {}) {
  const now = Date.now();
  if (!force && authState.checked && now - authState.checkedAt < 60_000) return authState;
  if (!hasCookies() || !sapisidHash()) {
    authState = { checked: true, loggedIn: false, account: null, checkedAt: now };
    return authState;
  }
  try {
    const menu = await api('account/account_menu', {}, { timeout: 15000 });
    const account = parseAccountMenu(menu);
    const loggedIn = Boolean(account.name || account.email) || isLoggedInResponse(menu);
    authState = { checked: true, loggedIn, account: account.name ? account : null, checkedAt: now };
  } catch (err) {
    authState = { checked: true, loggedIn: false, account: null, checkedAt: now, error: err.message };
  }
  return authState;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

const homeCache = new Map();

const HOME_SHELVES = [
  { key: 'trending', title: 'Beliebt diese Woche', query: '', params: trendingParams() },
  { key: 'new', title: 'Neu hochgeladen', query: '', params: searchFilters({ sortBy: 2, uploadDate: 2, type: 1 }) },
  { key: 'gaming', title: 'Gaming', query: 'gaming', params: trendingParams() },
  { key: 'music', title: 'Musik', query: 'musik', params: trendingParams() },
  { key: 'tech', title: 'Technik', query: 'technik', params: trendingParams() },
  { key: 'comedy', title: 'Comedy', query: 'comedy', params: trendingParams() },
  { key: 'science', title: 'Wissenschaft', query: 'wissenschaft', params: trendingParams() },
  { key: 'sport', title: 'Sport', query: 'sport', params: trendingParams() },
  { key: 'news', title: 'Nachrichten', query: 'nachrichten', params: trendingParams() },
  { key: 'film', title: 'Film & Animation', query: 'animation', params: trendingParams() },
];

async function home({ refresh = false, category = 'all', continuation = null } = {}) {
  // "Mehr laden" of the personalized feed
  if (continuation) {
    const json = await api('browse', { continuation });
    return {
      loggedIn: true,
      items: collectItems(json),
      continuation: findContinuation(json),
    };
  }

  const auth = await accountStatus();

  if (auth.loggedIn) {
    // Category chips are plain searches; the default view is the user's
    // real YouTube home feed ("FEwhat_to_watch") so recommendations follow
    // the account's watch history instead of generic trending searches.
    if (category && category !== 'all') {
      const shelf = HOME_SHELVES.find((s) => s.key === category);
      if (!shelf) return { loggedIn: true, account: auth.account, shelves: [] };
      const json = await api('search', { query: shelf.query, params: shelf.params });
      return {
        loggedIn: true,
        account: auth.account,
        shelves: [{ key: shelf.key, title: shelf.title, items: collectItems(json).slice(0, 40) }],
      };
    }

    const cacheKey = `feed:${auth.account?.handle || auth.account?.name || 'me'}`;
    const cached = homeCache.get(cacheKey);
    if (!refresh && cached && Date.now() - cached.at < 5 * 60_000) return cached.data;

    const json = await api('browse', { browseId: 'FEwhat_to_watch' });
    let items = collectItems(json);
    let continuation = findContinuation(json);
    // Prefetch one more page so the start view fills large screens.
    if (continuation && items.length < 48) {
      try {
        const more = await api('browse', { continuation });
        items = items.concat(collectItems(more));
        continuation = findContinuation(more) || continuation;
      } catch {}
    }
    // On manual refresh, rotate items so the view visibly changes.
    if (refresh && items.length > 12) {
      const offset = Math.floor(items.length / 3);
      items = items.slice(offset).concat(items.slice(0, offset));
    }
    const data = {
      loggedIn: true,
      account: auth.account,
      feed: {
        title: 'Für dich empfohlen',
        items: items.slice(0, 120),
        continuation,
      },
      shelves: [],
    };
    homeCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  const cacheKey = `guest:${category || 'all'}`;
  const cached = homeCache.get(cacheKey);
  if (!refresh && cached && Date.now() - cached.at < 5 * 60_000) return cached.data;

  const wanted =
    category && category !== 'all'
      ? HOME_SHELVES.filter((s) => s.key === category)
      : HOME_SHELVES;
  const shelves = await Promise.all(
    wanted.map(async (shelf) => {
      try {
        const json = await api('search', { query: shelf.query, params: shelf.params });
        return {
          key: shelf.key,
          title: shelf.title,
          items: collectItems(json).slice(0, 40),
        };
      } catch {
        return { key: shelf.key, title: shelf.title, items: [] };
      }
    })
  );
  let finalShelves = shelves.filter((s) => s.items.length);
  if (refresh && finalShelves.length > 1) {
    finalShelves = finalShelves.map((s) => ({ ...s, items: [...s.items].slice(6).concat(s.items.slice(0,6)) }));
  }
  const data = {
    loggedIn: false,
    account: null,
    shelves: finalShelves,
  };
  homeCache.set(cacheKey, { at: Date.now(), data });
  return data;
}

async function search({ query = '', params = '', continuation = null } = {}) {
  if (continuation) {
    const json = await api('search', { continuation });
    return {
      items: collectItems(json),
      channels: collectChannels(json),
      continuation: findContinuation(json),
    };
  }
  const json = await api('search', { query, ...(params ? { params } : {}) });
  return {
    query,
    params,
    items: collectItems(json).slice(0, 80),
    channels: collectChannels(json).slice(0, 10),
    continuation: findContinuation(json),
    estimated: Number(json.estimatedResults) || 0,
  };
}

async function channel({ id, params = '', continuation = null, tab = 'videos' } = {}) {
  if (continuation) {
    const json = await api('browse', { continuation });
    return { items: collectItems(json), continuation: findContinuation(json) };
  }
  const base = await api('browse', { browseId: id });
  const md = base.metadata?.channelMetadataRenderer || {};
  const headerRoot = first(base, 'pageHeaderViewModel') || {};
  const headerTexts = [];
  walk(headerRoot?.metadata || {}, (o) => {
    const t = textOf(o.text);
    if (t && headerTexts.length < 10) headerTexts.push(t);
  });
  const subs =
    headerTexts.find((t) => /Abonnent|subscriber/i.test(t)) ||
    headerTexts.find((t) => /Mio\.|Tsd\./.test(t)) ||
    '';
  const tabs = [];
  walk(base, (o) => {
    if (o.tabRenderer) {
      const title = textOf(o.tabRenderer.title);
      const p = o.tabRenderer.endpoint?.browseEndpoint?.params;
      if (title) tabs.push({ title, params: p || '', selected: Boolean(o.tabRenderer.selected) });
    }
  });
  const videosTab = tabs.find((t) => /^videos$/i.test(t.title));
  const tabParams = params || videosTab?.params || '';
  let listing = null;
  if (tabParams) {
    listing = await api('browse', { browseId: id, params: tabParams });
  } else {
    listing = base;
  }
  const info = {
    id,
    title: md.title || textOf(first(headerRoot, 'pageTitle')) || 'Kanal',
    description: md.description || '',
    avatar: thumbFrom(md.avatar) || thumbFrom(headerRoot?.image),
    banner: thumbFrom(first(base, 'imageBannerViewModel')) || thumbFrom(first(base, 'banner')),
    subscribers: subs,
    tabs,
    items: collectItems(listing).slice(0, 60),
    continuation: findContinuation(listing),
  };
  return info;
}

async function videoNext(videoId) {
  const json = await api('next', { videoId });
  const items = collectItems(json);
  // watch page metadata if available
  const primary = first(json, 'videoPrimaryInfoRenderer');
  const secondary = first(json, 'videoSecondaryInfoRenderer');
  const commentsToken = findCommentsToken(json);
  return {
    recommendations: items.filter((i) => i.id !== videoId).slice(0, 24),
    commentsToken,
    title: textOf(primary?.title),
    description: textOf(secondary?.attributedDescription?.content) || textOf(secondary?.description),
    viewsText: textOf(first(json, 'viewCount')),
    likeText: firstText(json, 'likeCountLiked') || '',
    commentCount: textOf(first(json, 'commentsEntryPointHeaderRenderer')?.commentCount) || '',
  };
}

function findCommentsToken(root) {
  let token = null;
  walk(root, (o) => {
    if (o.itemSectionRenderer?.sectionIdentifier === 'comment-item-section') {
      walk(o.itemSectionRenderer, (x) => {
        const t = x.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
        if (t) token = t;
      });
    }
  });
  return token;
}

function parseCommentPayload(p) {
  if (!p?.properties) return null;
  const props = p.properties;
  const author = p.author || {};
  return {
    id: props.commentId || '',
    author: author.displayName || '',
    channelId: author.channelId || '',
    avatar: author.avatarThumbnailUrl || '',
    text: props.content?.content || '',
    published: props.publishedTime || '',
    likes: Number(String(p.toolbar?.likeCountNotliked || '0').replace(/\D/g, '')) || 0,
    replies: Number(String(p.toolbar?.replyCount || '0').replace(/\D/g, '')) || 0,
    isCreator: Boolean(author.isCreator),
    isVerified: Boolean(author.isVerified),
  };
}

async function comments({ continuation, videoId } = {}) {
  let token = continuation;
  if (!token && videoId) {
    const json = await api('next', { videoId });
    token = findCommentsToken(json);
  }
  if (!token) return { comments: [], continuation: null };
  const json = await api('next', { continuation: token });
  const comments = findAll(json, 'commentEntityPayload')
    .map(parseCommentPayload)
    .filter(Boolean);
  let nextToken = null;
  for (const ep of json.onResponseReceivedEndpoints || []) {
    const items =
      ep.reloadContinuationItemsCommand?.continuationItems ||
      ep.appendContinuationItemsAction?.continuationItems;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const t = item.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
      if (t) nextToken = t;
    }
  }
  return { comments, continuation: nextToken };
}

async function subscriptions({ continuation = null } = {}) {
  const auth = await accountStatus();
  if (!auth.loggedIn) return { loggedIn: false, items: [], continuation: null };
  const json = await api('browse', continuation ? { continuation } : { browseId: 'FEsubscriptions' });
  return {
    loggedIn: true,
    items: collectItems(json),
    continuation: findContinuation(json),
  };
}

async function history({ continuation = null } = {}) {
  const auth = await accountStatus();
  if (!auth.loggedIn) return { loggedIn: false, items: [], continuation: null };
  const json = await api('browse', continuation ? { continuation } : { browseId: 'FEhistory' });
  return {
    loggedIn: true,
    items: collectItems(json),
    continuation: findContinuation(json),
  };
}

async function playlists() {
  const auth = await accountStatus();
  if (!auth.loggedIn) return { loggedIn: false, items: [] };
  const json = await api('browse', { browseId: 'FEplaylist_aggregation' });
  const items = [];
  // lockup playlists
  for (const l of findAll(json, 'lockupViewModel')) {
    const id = l.contentId;
    const md = l.metadata?.lockupMetadataViewModel;
    const title = md?.title?.content || '';
    if (!id || !title) continue;
    const thumb = thumbFrom(l.contentImage);
    const rows = [];
    for (const row of md?.metadata?.contentMetadataViewModel?.metadataRows || []) {
      const parts = (row.metadataParts || []).map((p) => textOf(p.text)).filter(Boolean);
      if (parts.length) rows.push(parts.join(' · '));
    }
    items.push({ type:'playlist', id, title, thumbnail: thumb, channel: rows[0] || '', videoCount: rows.find(x=>/Video|Titel|videos/i.test(x)) || '' });
  }
  for (const p of findAll(json, 'playlistRenderer')) {
    const it = parsePlaylistRenderer(p);
    if (it) items.push(it);
  }
  return { loggedIn: true, account: auth.account, items: dedupe(items) };
}

async function playlist({ playlistId, continuation = null } = {}) {
  if (continuation) {
    const json = await api('browse', { continuation });
    return { items: collectItems(json), continuation: findContinuation(json) };
  }
  const json = await api('browse', { browseId: playlistId.startsWith('VL') ? playlistId : `VL${playlistId}` });
  const header = first(json, 'playlistHeaderRenderer') || {};
  const title = textOf(header.title) || textOf(first(json, 'pageHeaderViewModel')?.title?.dynamicTextViewModel?.text) || 'Playlist';
  return {
    id: playlistId,
    title,
    items: collectItems(json),
    continuation: findContinuation(json),
  };
}

async function like({ videoId, action }) {
  const auth = await accountStatus();
  if (!auth.loggedIn) throw new Error('Anmeldung erforderlich');
  const endpoint =
    action === 'like' ? 'like/like' : action === 'dislike' ? 'like/dislike' : 'like/removelike';
  await api(endpoint, { target: { videoId } });
  return { ok: true };
}

async function subscribe({ channelId, subscribe = true }) {
  const auth = await accountStatus();
  if (!auth.loggedIn) throw new Error('Anmeldung erforderlich');
  await api(subscribe ? 'subscription/subscribe' : 'subscription/unsubscribe', {
    channelIds: [channelId],
  });
  return { ok: true };
}

function resetAuthCache() {
  authState = { checked: false, loggedIn: false, account: null, checkedAt: 0 };
}

module.exports = {
  loadCookies,
  hasCookies,
  accountStatus,
  resetAuthCache,
  home,
  search,
  suggest,
  channel,
  videoNext,
  comments,
  subscriptions,
  history,
  like,
  subscribe,
  playlists,
  playlist,
  searchFilters,
  trendingParams,
  // exposed for tests
  _parse: { collectItems, findContinuation, parseLockup, parseVideoRenderer },
  getCookieFile: () => cookieFile,
};
