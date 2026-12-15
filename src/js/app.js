import { icon } from './icons.js';
import {
  initState,
  state,
  saveSettings,
  refreshAccount,
  on,
  saveQueue,
  applyTheme,
} from './state.js';
import { esc, h, initials, modal, toast } from './util.js';
import { closeMenu } from './components.js';
import { Player } from './player.js';
import { getActionForKey } from './shortcuts.js';
import {
  initI18nDom,
  applyStaticTranslations,
  translateTextNodes,
  onLanguageChanged,
  t,
} from './i18n.js';

import * as HomeView from './views/home.js';
import * as SearchView from './views/search.js';
import * as WatchView from './views/watch.js';
import * as ChannelView from './views/channel.js';
import * as HistoryView from './views/history.js';
import * as SubscriptionsView from './views/subscriptions.js';
import * as PlaylistsView from './views/playlists.js';
import * as QueueView from './views/queue.js';
import * as DownloadsView from './views/downloads.js';
import * as SettingsView from './views/settings.js';
import * as MediaView from './views/media.js';

const VIEWS = {
  home: HomeView,
  search: SearchView,
  watch: WatchView,
  channel: ChannelView,
  history: HistoryView,
  subscriptions: SubscriptionsView,
  playlists: PlaylistsView,
  queue: QueueView,
  downloads: DownloadsView,
  settings: SettingsView,
  media: MediaView,
};

const viewEl = document.getElementById('view');
let player = null;
let currentCleanup = null;
let routeToken = 0;
let currentRoute = null;
let downloadBadgeTimer = null;

/* ------------------------------------------------------------------ */
/* Icons / static shell                                               */
/* ------------------------------------------------------------------ */

function initIcons() {
  const map = {
    '#menu-btn': 'menu',
    '#search-leading': 'search',
    '#search-submit': 'search',
    '#search-clear': 'close',
    '#mic-btn': 'mic',
    '#cast-btn': 'cast',
    '#quick-downloads': 'download',
    '#quick-queue': 'queue',
    '#settings-btn': 'gear',
    '#win-min': 'minimize',
    '#win-max': 'maximize',
    '#win-close': 'close',
  };
  for (const [sel, name] of Object.entries(map)) {
    const el = document.querySelector(sel);
    if (el) el.innerHTML = icon(name);
  }
  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon);
  });
  const scrim = document.createElement('div');
  scrim.className = 'sidebar-scrim';
  scrim.id = 'sidebar-scrim';
  document.querySelector('.shell').appendChild(scrim);
  scrim.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
}

/* ------------------------------------------------------------------ */
/* Window controls                                                     */
/* ------------------------------------------------------------------ */

function bindWindowControls() {
  document.getElementById('win-min').addEventListener('click', () => window.chroma.win.minimize());
  const maxBtn = document.getElementById('win-max');
  maxBtn.addEventListener('click', async () => {
    await window.chroma.win.maximize();
    syncMaxIcon();
  });
  document.getElementById('win-close').addEventListener('click', () => window.chroma.win.close());
  const syncMaxIcon = async () => {
    const max = await window.chroma.win.isMaximized();
    maxBtn.innerHTML = icon(max ? 'restore' : 'maximize');
    maxBtn.title = max ? t('restore') : t('maximize');
  };
  syncMaxIcon();
  window.chroma.win.onState(({ maximized }) => {
    maxBtn.innerHTML = icon(maximized ? 'restore' : 'maximize');
    maxBtn.title = maximized ? t('restore') : t('maximize');
  });
  document.getElementById('topbar').addEventListener('dblclick', (e) => {
    if (e.target.closest('button, input, a, .search, .win-controls')) return;
    window.chroma.win.maximize();
  });
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                            */
/* ------------------------------------------------------------------ */

function bindSidebar() {
  const menuBtn = document.getElementById('menu-btn');
  menuBtn.addEventListener('click', () => {
    if (window.innerWidth <= 1080) {
      document.body.classList.toggle('sidebar-open');
      return;
    }
    const next = document.documentElement.dataset.sidebar === 'mini' ? 'expanded' : 'mini';
    document.documentElement.dataset.sidebar = next;
    state.settings.sidebar = next;
    window.chroma.settings.set({ sidebar: next });
  });
  document.querySelectorAll('.nav a').forEach((a) => {
    a.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
  });
  document.documentElement.dataset.sidebar = state.settings.sidebar || 'expanded';
}

function bindServicesMenu() {
  const wrap = document.getElementById('services-menu');
  const btn = document.getElementById('services-btn');
  const menu = document.getElementById('services-dropdown');
  if (!wrap || !btn || !menu) return;

  const close = () => {
    menu.classList.add('hidden');
    btn.classList.remove('active');
    btn.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    menu.classList.remove('hidden');
    btn.classList.add('active');
    btn.setAttribute('aria-expanded', 'true');
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.classList.contains('hidden')) open();
    else close();
  });

  menu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-service]');
    if (!item) return;
    const service = item.dataset.service;
    const services = state.settings.services || {};
    close();
    if (service === 'twitch') {
      const channel = String(services.twitchChannel || '').trim().replace(/^@/, '');
      if (channel) window.chroma.app.openExternal(`https://www.twitch.tv/${encodeURIComponent(channel)}`);
      else location.hash = '#/media';
      return;
    }
    if (service === 'joyn') {
      window.chroma.app.openExternal(services.joynUrl || 'https://www.joyn.de/');
      return;
    }
    location.hash = '#/media';
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */


function setupAIFilter() {
  const wrap = document.getElementById('ai-filter-toggle');
  const check = document.getElementById('ai-filter-check');
  if (!wrap || !check) return;
  const sync = () => {
    check.checked = Boolean(state.settings?.feed?.hideAI);
    wrap.title = check.checked ? t('hideAIOn') : t('hideAITooltip');
    wrap.classList.toggle('active', check.checked);
  };
  sync();
  on('settings', sync);
  onLanguageChanged(sync);
  check.addEventListener('change', async () => {
    await saveSettings({ feed: { hideAI: check.checked } });
    toast(check.checked ? t('aiHiddenToast') : t('aiShownToast'), 'info');
    document.dispatchEvent(new CustomEvent('chroma:rerender'));
  });
}
function bindSearch() {
  const form = document.getElementById('search-form');
  const input = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');
  const clearIcon = document.getElementById('search-clear');
  const suggestionBox = document.getElementById('suggestions');
  let suggestions = [];
  let activeIndex = -1;
  let suggestTimer = null;
  let lastQuery = '';

  const hide = () => {
    suggestionBox.classList.add('hidden');
    suggestionBox.innerHTML = '';
    suggestions = [];
    activeIndex = -1;
  };

  const pick = (value) => {
    input.value = value;
    hide();
    input.blur();
    location.hash = `#/search?q=${encodeURIComponent(value)}`;
  };

  const renderSuggestions = () => {
    if (!suggestions.length) {
      hide();
      return;
    }
    suggestionBox.innerHTML = '';
    suggestions.forEach((s, i) => {
      const el = h(`<div class="suggestion ${i === activeIndex ? 'active' : ''}">${icon('search')}<span>${esc(s)}</span></div>`);
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        pick(s);
      });
      suggestionBox.appendChild(el);
    });
    suggestionBox.classList.remove('hidden');
  };

  const requestSuggestions = (q) => {
    clearTimeout(suggestTimer);
    if (!q.trim()) {
      hide();
      return;
    }
    suggestTimer = setTimeout(async () => {
      if (q !== input.value) return;
      try {
        suggestions = await window.chroma.api.suggest(q);
      } catch {
        suggestions = [];
      }
      if (q !== input.value) return;
      activeIndex = -1;
      renderSuggestions();
    }, 180);
  };

  input.addEventListener('input', () => {
    const q = input.value;
    clearBtn.classList.toggle('hidden', !q);
    requestSuggestions(q);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = Math.min(suggestions.length - 1, activeIndex + 1);
      renderSuggestions();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = Math.max(-1, activeIndex - 1);
      renderSuggestions();
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        pick(suggestions[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      hide();
      input.blur();
    }
  });

  input.addEventListener('focus', () => {
    if (suggestions.length) renderSuggestions();
  });

  document.addEventListener('mousedown', (e) => {
    if (!form.contains(e.target)) hide();
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.add('hidden');
    hide();
    input.focus();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    hide();
    input.blur();
    location.hash = `#/search?q=${encodeURIComponent(q)}`;
  });

  document.getElementById('mic-btn').addEventListener('click', () => {
    toast('Sprachsuche ist in dieser Version nicht verfügbar.', 'info');
  });

  return {
    setQuery(q) {
      input.value = q || '';
      clearBtn.classList.toggle('hidden', !q);
    },
    focus() {
      input.focus();
      input.select();
    },
    hide,
  };
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

let searchCtl = null;

function paintAccountButton() {
  const btn = document.getElementById('account-btn');
  if (!btn) return;
  const acc = state.account.account || state.settings.account || {};
  if (acc.avatar) {
    btn.innerHTML = `<img src="${esc(acc.avatar)}" alt="">`;
  } else {
    btn.innerHTML = esc(initials(acc.name || acc.email || '?'));
  }
  btn.title = state.account.loggedIn ? acc.name || 'Konto' : 'Anmelden';
}

async function openAccountModal() {
  let status = state.account;
  if (!status.checked) status = await refreshAccount(false);
  paintAccountButton();
  const acc = status.account || state.settings.account || {};
  let body;
  let actions;
  if (status.loggedIn) {
    body = `<div class="account-box" style="margin-bottom:8px">
      <span class="avatar" style="width:56px;height:56px">${
        acc.avatar ? `<img src="${esc(acc.avatar)}" alt="">` : esc(initials(acc.name || '?'))
      }</span>
      <div>
        <div class="ab-name">${esc(acc.name || 'YouTube-Konto')}</div>
        <div class="ab-mail">${esc(acc.email || acc.handle || '')}</div>
      </div>
    </div>
    <p>Du bist angemeldet. Abos, Likes und personalisierte Empfehlungen stehen zur Verfügung.</p>`;
    actions = [
      {
        label: 'Einstellungen',
        kind: 'secondary',
        onClick: () => (location.hash = '#/settings'),
      },
      { label: 'Konto aktualisieren', kind: 'secondary', onClick: async () => { await refreshAccount(true); paintAccountButton(); toast('Konto aktualisiert', 'success'); } },
      {
        label: 'Abmelden',
        kind: 'danger',
        onClick: async () => {
          await window.chroma.account.logout();
          await refreshAccount(true);
          paintAccountButton();
          toast('Abgemeldet', 'info');
        },
      },
    ];
  } else {
    body = `<p>Melde dich mit deinem YouTube-Konto an, um Abos, Verlauf, Likes und personalisierte Empfehlungen zu nutzen. Die Wiedergabe funktioniert auch ohne Anmeldung.</p>
      <div class="note-box" style="margin-top:8px">${icon('info')} Google erlaubt die Anmeldung nicht in eingebetteten Fenstern. OpenVideo öffnet deshalb ein separates Fenster deines echten Browsers (Firefox, Brave oder Chrome). Melde dich dort an und schließe das Fenster danach – die Sitzung wird automatisch übernommen.</div>`;
    actions = [
      {
        label: 'Im Browser anmelden',
        kind: 'accent',
        onClick: async () => {
          await openLogin();
        },
      },
      {
        label: 'Cookies importieren',
        kind: 'secondary',
        onClick: () => (location.hash = '#/settings'),
      },
    ];
  }
  modal({ title: 'Konto', body, actions, width: '480px' });
}

async function openLogin() {
  try {
    const res = await window.chroma.account.openBrowserLogin();
    if (!res?.opened) {
      toast(res?.error || 'Anmeldefenster konnte nicht geöffnet werden', 'error', 7000);
      return;
    }
    if (res.already) {
      toast(
        'Das Anmeldefenster ist bereits geöffnet. Melde dich dort an und schließe es danach.',
        'info',
        5000
      );
      return;
    }
    toast(
      `${res.browser} wurde als separates Anmeldefenster geöffnet. Melde dich dort bei YouTube an und schließe das Fenster danach – die Sitzung wird automatisch übernommen.`,
      'info',
      9000
    );
  } catch (err) {
    toast(err.message || 'Anmeldefenster konnte nicht geöffnet werden', 'error');
  }
}

function bindAccountEvents() {
  document.getElementById('account-btn').addEventListener('click', openAccountModal);
  document.addEventListener('chroma:login', openLogin);
  on('account', () => {
    paintAccountButton();
    window.dispatchEvent(new CustomEvent('chroma:account-updated'));
  });
  window.chroma.account.onChanged((payload) => {
    state.account = { checked: true, ...payload };
    if (payload?.account) {
      state.settings.account = { ...state.settings.account, ...payload.account };
    }
    paintAccountButton();
    window.dispatchEvent(new CustomEvent('chroma:account-updated'));
    if (payload?.loggedIn) {
      toast(`Angemeldet als ${payload.account?.name || 'YouTube-Konto'}`, 'success');
    }
  });
  window.chroma.account.onLoginBrowser(async (payload) => {
    if (!payload) return;
    if (payload.status === 'importing') {
      toast('Anmeldung wird übernommen…', 'info', 4000);
      return;
    }
    if (payload.status === 'done') {
      await refreshAccount(true);
      paintAccountButton();
      window.dispatchEvent(new CustomEvent('chroma:account-updated'));
      toast(`Angemeldet als ${payload.account?.name || 'YouTube-Konto'}`, 'success', 4000);
      return;
    }
    if (payload.status === 'not-logged-in') {
      toast(
        'Keine Anmeldung übernommen. Bitte im geöffneten Browserfenster bei YouTube anmelden und es erst danach schließen.',
        'info',
        8000
      );
      return;
    }
    if (payload.status === 'error') {
      toast(
        payload.error ||
          'Die Anmeldung konnte nicht übernommen werden. Alternativ cookies.txt importieren.',
        'error',
        8000
      );
    }
  });
  window.chroma.account.onLoginBlocked(() => {
    modal({
      title: 'Google blockiert die Anmeldung',
      width: '580px',
      body: `<p>Google erlaubt die Anmeldung in eingebetteten Fenstern wie OpenVideo häufig nicht. Dein Konto lässt sich trotzdem verbinden:</p>
        <ol style="margin:10px 0 0 18px;line-height:1.75">
          <li>Melde dich in deinem normalen Browser bei <b>youtube.com</b> an.</li>
          <li>Exportiere die YouTube-Cookies als <b>cookies.txt</b> (z.&nbsp;B. mit der Erweiterung „Get cookies.txt LOCALLY“).</li>
          <li>Wähle die Datei hier aus – oder füge sie unter <b>Einstellungen → Konto</b> ein.</li>
        </ol>`,
      actions: [
        { label: 'Später' },
        {
          label: 'cookies.txt wählen',
          kind: 'accent',
          onClick: async () => {
            try {
              const res = await window.chroma.account.importFile();
              if (res?.cancelled) return false;
              if (res?.ok && res.loggedIn) {
                await refreshAccount(true);
                paintAccountButton();
                toast(`Angemeldet als ${res.account?.name || 'YouTube-Konto'}`, 'success', 4000);
                return undefined;
              }
              toast(
                res?.error ||
                  'Cookies geladen, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut exportieren.',
                'error',
                6500
              );
              return false;
            } catch (err) {
              toast(err.message || 'Import fehlgeschlagen', 'error', 5000);
              return false;
            }
          },
        },
        {
          label: 'Zu den Einstellungen',
          kind: 'secondary',
          onClick: () => {
            location.hash = '#/settings';
          },
        },
      ],
    });
  });
}

/* ------------------------------------------------------------------ */
/* Downloads                                                           */
/* ------------------------------------------------------------------ */

function openDownloadModal(item) {
  if (!item?.videoId) return;
  const s = state.settings.download;
  const qualities = [
    { value: '2160', label: '2160p (4K)' },
    { value: '1440', label: '1440p (QHD)' },
    { value: '1080', label: '1080p (Full HD)' },
    { value: '720', label: '720p (HD)' },
    { value: '480', label: '480p' },
    { value: '360', label: '360p' },
    { value: 'audio', label: 'Nur Audio' },
  ];
  const body = `<p><b>${esc(item.title || item.videoId)}</b></p>
    <label class="field">Qualität
      <select class="select" id="dl-quality">${qualities
        .map((q) => `<option value="${q.value}" ${q.value === String(s.quality) ? 'selected' : ''}>${q.label}</option>`)
        .join('')}</select>
    </label>
    <label class="field hidden" id="dl-audio-field">Audioformat
      <select class="select" id="dl-audio">
        <option value="m4a" ${s.audioFormat === 'm4a' ? 'selected' : ''}>M4A (AAC)</option>
        <option value="mp3" ${s.audioFormat === 'mp3' ? 'selected' : ''}>MP3</option>
        <option value="opus" ${s.audioFormat === 'opus' ? 'selected' : ''}>Opus</option>
        <option value="flac" ${s.audioFormat === 'flac' ? 'selected' : ''}>FLAC</option>
      </select>
    </label>
    <div class="note-box">${icon('info')} Gespeichert in: <span style="word-break:break-all">${esc(s.dir || 'Standardordner')}</span></div>`;
  const m = modal({
    title: 'Video herunterladen',
    body,
    actions: [
      { label: 'Abbrechen', kind: 'secondary' },
      {
        label: 'Herunterladen',
        kind: 'accent',
        keepOpen: true,
        onClick: async ({ close }) => {
          const quality = m.body.querySelector('#dl-quality').value;
          const audioFormat = m.body.querySelector('#dl-audio').value;
          close();
          try {
            await window.chroma.downloads.start({
              videoId: item.videoId,
              title: item.title,
              thumbnail: item.thumbnail,
              channel: item.channel,
              quality,
              audioFormat,
            });
            toast('Download gestartet – Fortschritt unter Downloads', 'success');
            updateDownloadBadge();
          } catch (err) {
            toast(err.message || 'Download konnte nicht gestartet werden', 'error');
          }
        },
      },
    ],
    width: '460px',
  });
  const qSel = m.body.querySelector('#dl-quality');
  const audioField = m.body.querySelector('#dl-audio-field');
  const syncAudio = () => audioField.classList.toggle('hidden', qSel.value !== 'audio');
  qSel.addEventListener('change', syncAudio);
  syncAudio();
}

async function updateDownloadBadge() {
  const btn = document.getElementById('quick-downloads');
  try {
    const list = await window.chroma.downloads.list();
    const active = list.filter((d) => d.status === 'downloading' || d.status === 'starting').length;
    let badge = btn.querySelector('.badge-dot');
    if (active) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'badge-dot';
        btn.appendChild(badge);
      }
      badge.textContent = String(active);
    } else if (badge) {
      badge.remove();
    }
  } catch {
    /* ignore */
  }
}

function bindDownloadEvents() {
  document.getElementById('quick-downloads').addEventListener('click', () => (location.hash = '#/downloads'));
  document.getElementById('quick-queue').addEventListener('click', () => (location.hash = '#/queue'));
  document.getElementById('settings-btn').addEventListener('click', () => (location.hash = '#/settings'));
  document.addEventListener('chroma:download', (e) => openDownloadModal(e.detail));
  window.chroma.downloads.onUpdate(() => {
    clearTimeout(downloadBadgeTimer);
    downloadBadgeTimer = setTimeout(updateDownloadBadge, 250);
  });
  updateDownloadBadge();
}

/* ------------------------------------------------------------------ */
/* Playback helpers                                                    */
/* ------------------------------------------------------------------ */

function gotoWatch(item, extra = '') {
  if (!item?.id) return;
  location.hash = `#/watch?v=${encodeURIComponent(item.id)}${extra}`;
}

function goNext(auto = false) {
  const curId = player?.meta?.videoId;
  const q = state.queue;
  let target = null;

  if (q.items.length) {
    // repeat one
    if (auto && q.repeat === 'one') {
      try {
        player.video.currentTime = 0;
        player.video.play().catch(() => {});
      } catch {
        /* ignore */
      }
      return;
    }
    let idx = q.index;
    if (idx < 0 || q.items[idx]?.id !== curId) {
      idx = q.items.findIndex((i) => i.id === curId);
    }
    if (idx >= 0) {
      let next = idx + 1;
      if (next >= q.items.length) {
        if (q.repeat === 'all') next = 0;
        else next = -1;
      }
      if (next >= 0) {
        if (q.shuffle) next = Math.floor(Math.random() * q.items.length);
        q.index = next;
        saveQueue();
        target = q.items[next];
      }
    } else {
      q.index = 0;
      saveQueue();
      target = q.items[0];
    }
  }

  if (!target && state.watch?.recommendations?.length) {
    const rec = state.watch.recommendations.find((r) => r.id !== curId && r.type !== 'channel');
    if (rec) target = rec;
  }

  if (!target) {
    toast('Kein weiteres Video verfügbar', 'info');
    return;
  }
  gotoWatch(target);
}

function goPrev() {
  const curId = player?.meta?.videoId;
  const q = state.queue;
  if (q.items.length) {
    let idx = q.index;
    if (idx < 0 || q.items[idx]?.id !== curId) idx = q.items.findIndex((i) => i.id === curId);
    if (idx > 0) {
      q.index = idx - 1;
      saveQueue();
      gotoWatch(q.items[idx - 1]);
      return;
    }
  }
  try {
    player.video.currentTime = 0;
    player.video.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

function parseRoute() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const name = segments[0] || 'home';
  const query = new URLSearchParams(queryPart || '');
  return { name: VIEWS[name] ? name : 'home', query, path: pathPart };
}

function updateNav(route) {
  const map = {
    home: 'home',
    subscriptions: 'subscriptions',
    history: 'history',
    queue: 'queue',
    downloads: 'downloads',
    settings: 'settings',
  };
  const active = map[route.name];
  document.querySelectorAll('.nav-item').forEach((a) => {
    a.classList.toggle('active', Boolean(active) && a.dataset.nav === active);
  });
}

function syncSearchField(route) {
  if (!searchCtl) return;
  if (route.name === 'search') {
    searchCtl.setQuery(route.query.get('q') || '');
  }
  searchCtl.hide();
}

async function router() {
  const token = ++routeToken;
  const route = parseRoute();
  currentRoute = route;

  closeMenu();
  if (searchCtl) searchCtl.hide();
  updateNav(route);
  syncSearchField(route);

  if (route.name !== 'watch' && player?.meta && !player.popoutOpen) {
    if (!player.mini) player.enterMini();
  }

  if (currentCleanup) {
    try {
      currentCleanup();
    } catch {
      /* ignore */
    }
    currentCleanup = null;
  }

  viewEl.innerHTML = '';
  viewEl.scrollTop = 0;
  document.body.classList.remove('sidebar-open');

  // sync queue index with watched video
  if (route.name === 'watch') {
    const vid = route.query.get('v');
    const idx = state.queue.items.findIndex((i) => i.id === vid);
    if (idx >= 0) {
      state.queue.index = idx;
      saveQueue();
    }
    if (player?.meta && player.meta.videoId !== vid) {
      // watch view will load the new video
    }
  }

  const ctx = { player, openDownload: openDownloadModal, route };
  try {
    const cleanup = await VIEWS[route.name].render(viewEl, {}, route.query, ctx);
    if (token === routeToken && typeof cleanup === 'function') currentCleanup = cleanup;
  } catch (err) {
    console.error('route error', err);
    if (token !== routeToken) return;
    viewEl.innerHTML = '';
    const box = h(`<div class="empty">
      <div class="empty-ic">${icon('alert')}</div>
      <h3>${t('somethingWrong')}</h3>
      <p>${esc(err.message || String(err))}</p>
    </div>`);
    viewEl.appendChild(box);
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  await initState();
  initI18nDom();
  applyStaticTranslations();
  onLanguageChanged(() => {
    applyStaticTranslations();
    translateTextNodes(document);
    if (currentRoute) router();
  });
  initIcons();
  bindWindowControls();
  bindSidebar();
  bindServicesMenu();
  searchCtl = bindSearch();
  setupAIFilter();
  bindAccountEvents();
  bindDownloadEvents();
  paintAccountButton();

  applyTheme();

  player = new Player({
    onEnded: () => {
      if (state.settings.player.autoplay) goNext(true);
    },
    onPrev: goPrev,
    onNext: () => goNext(false),
    onExpand: (videoId) => {
      const t = Math.floor(player.video.currentTime || 0);
      location.hash = `#/watch?v=${encodeURIComponent(videoId)}${t > 2 ? `&t=${t}` : ''}`;
    },
    onRetry: () => {
      const id = player.meta?.videoId || currentRoute?.query.get('v');
      if (!id) return;
      player.stop();
      location.hash = `#/watch?v=${encodeURIComponent(id)}&r=${Date.now()}`;
    },
  });

  window.chroma.popout.onClosed((payload) => {
    if (!player) return;
    player.onPopoutClosed(payload);
    if (currentRoute?.name !== 'watch' && player.meta && !player.mini) player.enterMini();
  });

  window.addEventListener('hashchange', router);
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;
    if (!typing && getActionForKey(e, state.settings.keys) === 'search') {
      e.preventDefault();
      searchCtl.focus();
    }
  });

  window.addEventListener('online', () => toast(t('online'), 'success', 1500));
  window.addEventListener('offline', () => toast(t('offline'), 'error', 3000));

  await router();

  refreshAccount(false).catch(() => {});
  updateDownloadBadge();
}

boot().catch((err) => {
  console.error('boot failed', err);
  document.body.innerHTML = `<div style="padding:40px;font-family:sans-serif;color:#eee;background:#111;height:100vh">
    <h1>OpenVideo konnte nicht gestartet werden</h1>
    <pre style="white-space:pre-wrap;color:#f88">${esc(err.stack || err.message || err)}</pre>
  </div>`;
});
