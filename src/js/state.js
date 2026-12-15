import { rgba, luminance } from './util.js';
import { DEFAULT_KEYS } from './shortcuts.js';
import { setLanguage } from './i18n.js';

const listeners = new Map();

export function on(event, cb) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(cb);
  return () => listeners.get(event)?.delete(cb);
}

export function emit(event, payload) {
  for (const cb of listeners.get(event) || []) {
    try {
      cb(payload);
    } catch (err) {
      console.error('listener error', event, err);
    }
  }
}

export const LAYOUT_PRESETS = {
  youtube: { label: 'YouTube Dark (aktuell)', bg: 'dark', accent: '#ff0033', radius: 12, density: 'comfortable' },
  youtubeLight: { label: 'YouTube Hell (aktuell)', bg: 'light', accent: '#ff0033', radius: 12, density: 'comfortable' },
  classic: { label: 'YouTube Klassisch (2012)', bg: 'light', accent: '#cc0000', radius: 2, density: 'compact' },
  music: { label: 'YouTube Music', bg: 'amoled', accent: '#ff2d55', radius: 20, density: 'compact' },
  tv: { label: 'YouTube TV (Groß)', bg: 'dark', accent: '#ff0000', radius: 8, density: 'comfortable' },
};

const LEGACY_LAYOUTS = {
  default: 'youtube',
  web: 'youtubeLight',
  oldschool: 'classic',
  tv: 'tv',
};

export function normalizeLayout(layout) {
  return LEGACY_LAYOUTS[layout] || (LAYOUT_PRESETS[layout] ? layout : 'youtube');
}

export const defaults = {
  language: 'de',
  theme: { accent: '#ff0033', bg: 'dark', radius: 12, density: 'comfortable', hoverPreview: true, layout: 'youtube', compactSidebar: false, cardMotion: true, showCaptionsBtn: true, showSleepBtn: true, showMiniBtn: true, showPopoutBtn: true, showTheaterBtn: true },
  feed: { hideAI: false },
  services: { twitchChannel: '', joynUrl: 'https://www.joyn.de/', jellyfinUrl: '' },
  localMedia: { folder: '', items: [] },
  sponsorblock: { disabledChannels: [] },
  keys: { ...DEFAULT_KEYS },
  player: {
    maxHeight: 1080,
    autoplay: true,
    volume: 1,
    muted: false,
    speed: 1,
    sponsorblock: true,
    defaultMode: 'normal',
  },
  download: { dir: '', quality: '1080', audioFormat: 'm4a' },
  account: { browser: 'brave', name: '', email: '', avatar: '', handle: '' },
  sidebar: 'expanded',
};

export const state = {
  settings: structuredClone(defaults),
  appInfo: {},
  account: { loggedIn: false, account: null, checked: false },
  queue: { items: [], index: -1, repeat: 'off', shuffle: false },
  watch: null,
};

export function isAIVideo(item) {
  if (!item) return false;
  if (item.isAI === true) return true;
  const text = `${item.title || ''} ${item.description || ''}`;
  return /KI[- ]?generiert|AI[- ]?generated|synthetic|altered or synthetic/i.test(text);
}

export function hideAIVideos() {
  return Boolean(state.settings?.feed?.hideAI);
}

export function mergeDeep(base, patch) {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = mergeDeep(base?.[k] || {}, v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function initState() {
  const [settings, info, queue] = await Promise.all([
    window.chroma.settings.get(),
    window.chroma.app.info(),
    window.chroma.queue.get(),
  ]);
  state.settings = mergeDeep(defaults, settings || {});
  setLanguage(state.settings.language || 'de');
  state.appInfo = info || {};
  state.queue = { items: [], index: -1, repeat: 'off', shuffle: false, ...(queue || {}) };
  applyTheme();

  window.chroma.account.onChanged((payload) => {
    state.account = { checked: true, ...payload };
    if (payload?.account) {
      state.settings.account = { ...state.settings.account, ...payload.account };
    }
    emit('account');
  });
  return state.settings;
}

export async function saveSettings(patch, { quiet = false } = {}) {
  state.settings = mergeDeep(state.settings, patch);
  if (patch && Object.prototype.hasOwnProperty.call(patch, 'language')) {
    setLanguage(patch.language || 'de');
  }
  applyTheme();
  await window.chroma.settings.set(patch);
  window.dispatchEvent(new CustomEvent('openvideo:settings', { detail: state.settings }));
  if (!quiet) emit('settings', state.settings);
  return state.settings;
}

export function applyTheme() {
  const theme = state.settings.theme || {};
  const accent = theme.accent || '#ff0033';
  const bg = theme.bg || 'dark';
  const radius = Number(theme.radius ?? 12);
  const root = document.documentElement;
  root.dataset.bg = bg;
  root.dataset.density = theme.density || 'comfortable';
  root.dataset.layout = normalizeLayout(theme.layout);
  root.dataset.sidebarCompact = theme.compactSidebar ? '1' : '0';
  root.dataset.cardMotion = theme.cardMotion === false ? '0' : '1';
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-2', accent);
  root.style.setProperty('--accent-soft', rgba(accent, bg === 'light' ? 0.12 : 0.18));
  root.style.setProperty('--accent-soft-2', rgba(accent, bg === 'light' ? 0.06 : 0.1));
  root.style.setProperty('--accent-strong', rgba(accent, 0.85));
  root.style.setProperty('--on-accent', luminance(accent) > 0.62 ? '#101010' : '#ffffff');
  root.style.setProperty('--radius', `${radius}px`);
  root.style.setProperty('--radius-sm', `${Math.max(4, Math.round(radius * 0.6))}px`);

  const colors =
    bg === 'light'
      ? {
          '--bg': '#ffffff',
          '--bg-soft': '#f9f9f9',
          '--bg-elev': '#ffffff',
          '--bg-card': '#f2f2f2',
          '--bg-hover': 'rgba(0,0,0,.06)',
          '--bg-active': 'rgba(0,0,0,.1)',
          '--bg-chip': '#f2f2f2',
          '--text': '#0f0f0f',
          '--text-dim': '#606060',
          '--text-faint': '#909090',
          '--border': 'rgba(0,0,0,.1)',
          '--border-soft': 'rgba(0,0,0,.06)',
          '--shadow': '0 8px 30px rgba(0,0,0,.15)',
          '--player-bg': '#000000',
          '--topbar': '#ffffff',
        }
      : bg === 'amoled'
        ? {
            '--bg': '#000000',
            '--bg-soft': '#050505',
            '--bg-elev': '#0b0b0b',
            '--bg-card': '#0d0d0d',
            '--bg-hover': 'rgba(255,255,255,.08)',
            '--bg-active': 'rgba(255,255,255,.14)',
            '--bg-chip': '#161616',
            '--text': '#f5f5f5',
            '--text-dim': '#aaaaaa',
            '--text-faint': '#777777',
            '--border': 'rgba(255,255,255,.08)',
            '--border-soft': 'rgba(255,255,255,.05)',
            '--shadow': '0 8px 30px rgba(0,0,0,.8)',
            '--player-bg': '#000000',
            '--topbar': '#000000',
          }
        : {
            '--bg': '#0f0f0f',
            '--bg-soft': '#141414',
            '--bg-elev': '#1c1c1c',
            '--bg-card': '#181818',
            '--bg-hover': 'rgba(255,255,255,.09)',
            '--bg-active': 'rgba(255,255,255,.15)',
            '--bg-chip': '#272727',
            '--text': '#f1f1f1',
            '--text-dim': '#aaaaaa',
            '--text-faint': '#7c7c7c',
            '--border': 'rgba(255,255,255,.12)',
            '--border-soft': 'rgba(255,255,255,.07)',
            '--shadow': '0 8px 30px rgba(0,0,0,.55)',
            '--player-bg': '#000000',
            '--topbar': '#0f0f0f',
          };
  for (const [k, v] of Object.entries(colors)) root.style.setProperty(k, v);
  window.chroma?.app?.windowColor(bg === 'light' ? '#ffffff' : bg === 'amoled' ? '#000000' : '#0f0f0f');
}

export function setSidebar(mode) {
  state.settings.sidebar = mode;
  document.documentElement.dataset.sidebar = mode;
  window.chroma.settings.set({ sidebar: mode });
}

/* ------------------------------- queue ------------------------------- */

let queueSaveTimer = null;

export function saveQueue() {
  emit('queue', state.queue);
  clearTimeout(queueSaveTimer);
  queueSaveTimer = setTimeout(() => window.chroma.queue.set(state.queue), 150);
}

export function queueAdd(item, { next = false } = {}) {
  if (!item?.id) return;
  const exists = state.queue.items.findIndex((x) => x.id === item.id);
  if (exists >= 0) {
    if (!next) return;
    state.queue.items.splice(exists, 1);
  }
  if (next) {
    const at = Math.max(0, state.queue.index + 1);
    state.queue.items.splice(at, 0, item);
  } else {
    state.queue.items.push(item);
  }
  saveQueue();
}

export function queueRemove(id) {
  const idx = state.queue.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  state.queue.items.splice(idx, 1);
  if (idx < state.queue.index) state.queue.index--;
  if (idx === state.queue.index) state.queue.index = Math.min(state.queue.index, state.queue.items.length - 1);
  saveQueue();
}

export function queueMove(from, to) {
  if (from === to) return;
  const items = state.queue.items;
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) return;
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
  if (state.queue.index === from) state.queue.index = to;
  else if (from < state.queue.index && to >= state.queue.index) state.queue.index--;
  else if (from > state.queue.index && to <= state.queue.index) state.queue.index++;
  saveQueue();
}

export function queueClear() {
  state.queue.items = [];
  state.queue.index = -1;
  saveQueue();
}

export function queueNext() {
  const { items, index, repeat, shuffle } = state.queue;
  if (!items.length) return null;
  if (shuffle) {
    const nextIndex = Math.floor(Math.random() * items.length);
    state.queue.index = nextIndex;
    saveQueue();
    return items[nextIndex];
  }
  let nextIndex = index + 1;
  if (nextIndex >= items.length) {
    if (repeat === 'all') nextIndex = 0;
    else return null;
  }
  state.queue.index = nextIndex;
  saveQueue();
  return items[nextIndex];
}

export function queuePrev() {
  const { items, index } = state.queue;
  if (!items.length) return null;
  const prev = Math.max(0, index - 1);
  state.queue.index = prev;
  saveQueue();
  return items[prev];
}

/* ------------------------------ account ------------------------------ */

export async function refreshAccount(force = false) {
  try {
    const res = await window.chroma.account.status({ force });
    state.account = { checked: true, ...res };
    if (res.account) {
      state.settings.account = { ...state.settings.account, ...res.account };
    }
    emit('account');
    return res;
  } catch (err) {
    state.account = { checked: true, loggedIn: false, error: err.message };
    emit('account');
    return state.account;
  }
}
