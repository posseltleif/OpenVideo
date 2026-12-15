import { icon } from './icons.js';
import {
  esc,
  h,
  formatCompact,
  formatNumber,
  secondsToTime,
  thumbFallback,
  initials,
  copyText,
  toast,
} from './util.js';
import { state, queueAdd, isAIVideo, hideAIVideos } from './state.js';

export function avatar(url, name, cls = 'avatar') {
  if (url) {
    return `<img class="${cls}" src="${esc(url)}" alt="${esc(name)}" loading="lazy" onerror="this.style.display='none'">`;
  }
  return `<span class="${cls}">${esc(initials(name))}</span>`;
}

export function imgTag(url, alt = '', cls = '') {
  if (!url) return '';
  return `<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" onerror="this.src='${thumbFallback().replace(/'/g, '%27')}'">`;
}

export function thumbUrl(item) {
  if (!item) return '';
  return item.thumbnail || (item.thumbnails?.[item.thumbnails.length - 1]?.url ?? '') || '';
}

export function videoCard(item, { dense = false } = {}) {
  const card = document.createElement('div');
  card.className = 'video-card';
  const thumb = thumbUrl(item);
  const isChannel = item.type === 'channel';
  const isPlaylist = item.type === 'playlist';
  const meta2 = [item.views, item.published].filter(Boolean).join(' · ');
  const avatarSrc = isChannel ? thumb : item.avatar;
  const avatarHtml = avatarSrc
    ? `<span class="card-avatar"><img src="${esc(avatarSrc)}" alt="" loading="lazy"></span>`
    : `<span class="card-avatar" style="background:var(--accent-soft);color:var(--accent)">${esc(
        initials(isChannel ? item.title : item.channel || item.title)
      )}</span>`;
  const canPreview = !isChannel && !isPlaylist && item?.id && state.settings?.theme?.hoverPreview !== false;
  card.innerHTML = `
    <div class="thumb">
      ${thumb ? `<img class="thumb-img" src="${esc(thumb)}" alt="" loading="lazy" onerror="this.src='${thumbFallback().replace(/'/g, '%27')}'">` : ''}
      ${canPreview ? `<img class="thumb-preview" alt="" loading="lazy">` : ''}
      ${canPreview ? `<div class="thumb-preview-bar"><span></span></div>` : ''}
      ${item.durationText ? `<span class="duration ${item.isLive ? 'live' : ''}">${esc(item.durationText)}</span>` : item.isLive ? '<span class="duration live">LIVE</span>' : ''}
    </div>
    <div class="card-body">
      ${avatarHtml}
      <div class="card-text">
        <h3 class="card-title">${esc(item.title || 'Ohne Titel')}</h3>
        <div class="card-meta">
          ${isChannel ? `<span class="card-channel">${esc(item.subscribers || item.videos || '')}</span>` : `<span class="card-channel">${esc(item.channel || '')}</span><span class="dot">·</span>`}
          ${isPlaylist ? `<span>${esc(item.videoCount || '')}</span>` : isChannel ? `<span>${esc(item.description || '')}</span>` : `<span>${esc(meta2 || '')}</span>`}
        </div>
      </div>
    </div>
    <button class="card-menu-btn" title="Mehr">${icon('more')}</button>
  `;

  card.addEventListener('click', (e) => {
    if (e.target.closest('.card-menu-btn')) return;
    if (isChannel) return openChannel(item.id);
    if (isPlaylist) {
      toast('Playlists werden in dieser Version noch nicht unterstützt.', 'info');
      return;
    }
    openVideo(item.id, item);
  });

  card.querySelector('.card-menu-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    openCardMenu(item, e.currentTarget);
  });

  if (canPreview) attachThumbPreview(card, item);

  return card;
}

export function recCard(item, { onPlay } = {}) {
  const card = document.createElement('div');
  card.className = 'rec-card';
  const thumb = thumbUrl(item);
  const meta = [item.channel, item.views, item.published].filter(Boolean).join(' · ');
  card.innerHTML = `
    <div class="thumb">
      ${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" onerror="this.src='${thumbFallback().replace(/'/g, '%27')}'">` : ''}
      ${item.durationText ? `<span class="duration">${esc(item.durationText)}</span>` : ''}
    </div>
    <div class="rc-body">
      <div class="rc-title">${esc(item.title || 'Ohne Titel')}</div>
      <div class="rc-meta">${esc(meta)}</div>
    </div>
    <button class="q-btn rc-menu" title="Mehr">${icon('more')}</button>
  `;
  card.addEventListener('click', (e) => {
    if (e.target.closest('.rc-menu')) return;
    if (onPlay) onPlay(item);
    else openVideo(item.id, item);
  });
  card.querySelector('.rc-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    openCardMenu(item, e.currentTarget);
  });
  return card;
}

export function channelCard(item) {
  const card = document.createElement('a');
  card.className = 'channel-card';
  card.href = `#/channel?id=${encodeURIComponent(item.id)}`;
  const thumb = item.avatar || item.thumbnail || '';
  card.innerHTML = `
    <span class="avatar">${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy">` : esc(initials(item.title))}</span>
    <span class="cc-name">${esc(item.title || item.channel || 'Kanal')}</span>
    <span class="cc-meta">${esc(item.subscribers || item.videos || item.description || '')}</span>
    <span class="btn small">Kanal ansehen</span>
  `;
  return card;
}

const _thumbPreviewCache = new Map();

function addToLocalPlaylist(item) {
  const key = 'openvideo.playlists';
  let lists = [];
  try { lists = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  if (!lists.length) {
    const name = prompt('Name der neuen Playlist:');
    if (!name) return;
    lists = [{ id: String(Date.now()), name: name.trim(), items: [] }];
  }
  let target = lists[0];
  if (lists.length > 1) {
    const names = lists.map((p, i) => `${i + 1}. ${p.name}`).join('\n');
    const pick = prompt(`Zu welcher Playlist hinzufügen?\n${names}\n\nNummer eingeben (leer = erste):`, '1');
    const idx = Math.max(0, Math.min(lists.length - 1, (Number(pick) || 1) - 1));
    target = lists[idx];
  }
  target.items = target.items || [];
  if (!target.items.some(v => v.id === item.id)) {
    target.items.push({ id: item.id, title: item.title, channel: item.channel, thumbnail: thumbUrl(item), duration: item.duration || 0 });
  }
  localStorage.setItem(key, JSON.stringify(lists));
  toast(`Zur Playlist "${target.name}" hinzugefügt`, 'success');
}

async function getPreviewFrames(videoId) {
  if (_thumbPreviewCache.has(videoId)) return _thumbPreviewCache.get(videoId);
  const p = (async () => {
    try {
      const info = await window.chroma.api.videoInfo(videoId);
      const frames = (info?.previewFrames || []).filter(f => f?.url);
      return frames.length ? frames : [{ url: info?.thumbnail, width: 0, height: 0 }].filter(f=>f.url);
    } catch {
      return [];
    }
  })();
  _thumbPreviewCache.set(videoId, p);
  return p;
}

function attachThumbPreview(card, item) {
  const thumb = card.querySelector('.thumb');
  const img = card.querySelector('.thumb-preview');
  const bar = card.querySelector('.thumb-preview-bar span');
  if (!thumb || !img) return;
  let frames = null;
  let timer = null;
  let idx = 0;
  let loaded = false;

  const stop = () => {
    clearInterval(timer); timer = null;
    img.classList.remove('show');
    img.removeAttribute('src');
    if (bar) bar.style.width = '0%';
  };

  const start = async () => {
    if (state.settings?.theme?.hoverPreview === false || state.settings?.theme?.cardMotion === false) return;
    if (!frames) frames = await getPreviewFrames(item.id);
    if (!frames || !frames.length) return;
    idx = 0;
    img.src = frames[0].url;
    img.classList.add('show');
    if (bar) bar.style.width = `${((idx + 1) / frames.length) * 100}%`;
    clearInterval(timer);
    timer = setInterval(() => {
      if (!frames.length) return;
      idx = (idx + 1) % frames.length;
      img.src = frames[idx].url;
      if (bar) bar.style.width = `${((idx + 1) / frames.length) * 100}%`;
    }, 900);
  };

  thumb.addEventListener('mouseenter', () => { start().catch(()=>{}); });
  thumb.addEventListener('mouseleave', stop);
  thumb.addEventListener('focusin', () => { start().catch(()=>{}); });
  thumb.addEventListener('focusout', stop);
}

export function cardGrid(items, opts = {}) {
  const grid = document.createElement('div');
  grid.className = `card-grid ${opts.dense ? 'dense' : ''}`;
  for (const item of items) {
    if (hideAIVideos() && item?.type !== 'channel' && item?.type !== 'playlist' && isAIVideo(item)) continue;
    if (item.type === 'channel') grid.appendChild(videoCard(item, opts));
    else grid.appendChild(videoCard(item, opts));
  }
  if (!grid.children.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.style.padding = '18px 4px';
    empty.textContent = 'Keine Videos (KI-Filter aktiv).';
    grid.appendChild(empty);
  }
  return grid;
}

export function channelGrid(channels) {
  const grid = document.createElement('div');
  grid.className = 'search-channels';
  for (const c of channels) grid.appendChild(channelCard(c));
  return grid;
}

export function skeletonCards(count = 8, { dense = false } = {}) {
  const grid = document.createElement('div');
  grid.className = `card-grid ${dense ? 'dense' : ''}`;
  for (let i = 0; i < count; i++) {
    grid.appendChild(
      h(`<div class="sk-card">
        <div class="sk-thumb skeleton"></div>
        <div class="sk-line skeleton"></div>
        <div class="sk-line short skeleton"></div>
      </div>`)
    );
  }
  return grid;
}

export function loadingBlock(text = 'Wird geladen…') {
  return h(
    `<div class="empty" style="padding:60px 20px"><div class="spinner"></div><p>${esc(text)}</p></div>`
  );
}

export function emptyState({ iconName = 'info', title = 'Nichts hier', text = '', action } = {}) {
  const el = h(`<div class="empty">
    <div class="empty-ic">${icon(iconName)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
  </div>`);
  if (action) {
    const btn = h(`<button class="btn accent">${esc(action.label)}</button>`);
    btn.addEventListener('click', action.onClick);
    el.appendChild(btn);
  }
  return el;
}

export function chips(items, activeKey, onPick) {
  const box = document.createElement('div');
  box.className = 'chips';
  for (const item of items) {
    const btn = h(
      `<button class="chip ${item.key === activeKey ? 'active' : ''}" type="button">${
        item.icon ? icon(item.icon) : ''
      }${esc(item.label)}</button>`
    );
    btn.addEventListener('click', () => onPick(item.key, item));
    box.appendChild(btn);
  }
  return box;
}

export function openVideo(videoId, item = {}) {
  if (!videoId) return;
  const params = new URLSearchParams({ v: videoId });
  if (item.title) params.set('t', '0');
  location.hash = `#/watch?${params.toString()}`;
}

export function openChannel(channelId) {
  if (!channelId) return;
  location.hash = `#/channel?id=${encodeURIComponent(channelId)}`;
}

/* ------------------------------------------------------------------ */
/* Context menu                                                        */
/* ------------------------------------------------------------------ */

let activeMenu = null;

export function closeMenu() {
  if (activeMenu) {
    activeMenu.remove();
    activeMenu = null;
  }
}

export function showMenu(items, x, y) {
  closeMenu();
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  for (const item of items) {
    if (item.sep) {
      menu.appendChild(h('<div class="ctx-sep"></div>'));
      continue;
    }
    const btn = h(`<button class="ctx-item">${item.icon ? icon(item.icon) : ''}<span>${esc(item.label)}</span></button>`);
    btn.addEventListener('click', async () => {
      closeMenu();
      await item.onClick?.();
    });
    menu.appendChild(btn);
  }
  document.body.appendChild(menu);
  activeMenu = menu;
  const rect = menu.getBoundingClientRect();
  const left = Math.min(x, window.innerWidth - rect.width - 10);
  const top = Math.min(y, window.innerHeight - rect.height - 10);
  menu.style.left = `${Math.max(8, left)}px`;
  menu.style.top = `${Math.max(8, top)}px`;

  const close = (e) => {
    if (menu.contains(e.target)) return;
    closeMenu();
    document.removeEventListener('mousedown', close);
  };
  setTimeout(() => document.addEventListener('mousedown', close), 0);
  document.addEventListener('keydown', function escClose(e) {
    if (e.key === 'Escape') {
      closeMenu();
      document.removeEventListener('keydown', escClose);
    }
  });
  return menu;
}

export function openCardMenu(item, anchor) {
  const rect = anchor?.getBoundingClientRect?.() || { left: window.innerWidth - 250, bottom: 200 };
  const isVideo = item.type === 'video' || (!item.type && item.id);
  const items = [];
  if (isVideo) {
    items.push({
      label: 'Jetzt abspielen',
      icon: 'play',
      onClick: () => openVideo(item.id, item),
    });
    items.push({
      label: 'Zur Warteschlange',
      icon: 'queue',
      onClick: () => {
        queueAdd(
          {
            id: item.id,
            title: item.title,
            channel: item.channel,
            thumbnail: thumbUrl(item),
            duration: item.duration,
            durationText: item.durationText,
            avatar: item.avatar,
            views: item.views,
            published: item.published,
          }
        );
        toast('Zur Warteschlange hinzugefügt', 'success');
      },
    });
    items.push({
      label: 'Als Nächstes abspielen',
      icon: 'next',
      onClick: () => {
        queueAdd(
          {
            id: item.id,
            title: item.title,
            channel: item.channel,
            thumbnail: thumbUrl(item),
            duration: item.duration,
            durationText: item.durationText,
            avatar: item.avatar,
          },
          { next: true }
        );
        toast('Wird als Nächstes abgespielt', 'success');
      },
    });
    items.push({
      label: 'Herunterladen',
      icon: 'download',
      onClick: () =>
        document.dispatchEvent(
          new CustomEvent('chroma:download', {
            detail: {
              videoId: item.id,
              title: item.title,
              channel: item.channel,
              thumbnail: thumbUrl(item),
            },
          })
        ),
    });
    items.push({
      label: 'Zu lokaler Playlist hinzufügen',
      icon: 'queue',
      onClick: () => addToLocalPlaylist(item),
    });
    if (item.channelId || item.channel) {
      items.push({ sep: true });
      items.push({
        label: 'Kanal öffnen',
        icon: 'users',
        onClick: () => {
          if (item.channelId) openChannel(item.channelId);
          else {
            location.hash = `#/search?q=${encodeURIComponent(item.channel)}`;
          }
        },
      });
      if (item.channelId) {
        const sbDisabled = new Set(state.settings?.sponsorblock?.disabledChannels || []);
        const off = sbDisabled.has(item.channelId);
        items.push({
          label: off ? 'SponsorBlock für Kanal aktivieren' : 'SponsorBlock für Kanal deaktivieren',
          icon: 'shield',
          onClick: async () => {
            const list = new Set(state.settings?.sponsorblock?.disabledChannels || []);
            if (list.has(item.channelId)) list.delete(item.channelId); else list.add(item.channelId);
            await saveSettings({ sponsorblock: { disabledChannels: [...list] } });
            toast(list.has(item.channelId) ? 'SponsorBlock für diesen Kanal deaktiviert' : 'SponsorBlock für diesen Kanal aktiviert', 'success');
          },
        });
      }
    }
    items.push({
      label: 'Link kopieren',
      icon: 'link',
      onClick: async () => {
        const ok = await copyText(`https://www.youtube.com/watch?v=${item.id}`);
        toast(ok ? 'Link kopiert' : 'Kopieren fehlgeschlagen', ok ? 'success' : 'error');
      },
    });
    items.push({
      label: 'Im Browser öffnen',
      icon: 'external',
      onClick: () => window.chroma.app.openExternal(`https://www.youtube.com/watch?v=${item.id}`),
    });
  } else if (item.type === 'channel') {
    const sbDisabled = new Set(state.settings?.sponsorblock?.disabledChannels || []);
    const off = sbDisabled.has(item.id);
    items.push({ label: 'Kanal öffnen', icon: 'users', onClick: () => openChannel(item.id) });
    items.push({ label: 'Kanal-Link kopieren', icon: 'copy', onClick: async () => { const ok = await copyText(`https://www.youtube.com/channel/${item.id}`); toast(ok ? 'Kanal-Link kopiert' : 'Fehler', ok ? 'success' : 'error'); } });
    items.push({ label: off ? 'SponsorBlock für Kanal aktivieren' : 'SponsorBlock für Kanal deaktivieren', icon: 'shield', onClick: async () => {
      const list = new Set(state.settings?.sponsorblock?.disabledChannels || []);
      if (list.has(item.id)) list.delete(item.id); else list.add(item.id);
      await saveSettings({ sponsorblock: { disabledChannels: [...list] } });
      toast(list.has(item.id) ? 'SponsorBlock für diesen Kanal deaktiviert' : 'SponsorBlock für diesen Kanal aktiviert', 'success');
    } });
  }
  if (!items.length) return;
  showMenu(items, rect.right || rect.left, rect.bottom + 4);
}
