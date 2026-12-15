import { icon } from '../icons.js';
import { h, esc, toast } from '../util.js';
import { state, saveQueue, refreshAccount } from '../state.js';
import { emptyState, cardGrid, loadingBlock } from '../components.js';

function getLocalPlaylists() {
  try { return JSON.parse(localStorage.getItem('openvideo.playlists') || '[]'); } catch { return []; }
}
function saveLocalPlaylists(list) { localStorage.setItem('openvideo.playlists', JSON.stringify(list)); }

export async function render(view) {
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  page.appendChild(h(`<div class="page-head"><div><h1>${icon('queue')} Playlists</h1><div class="sub" id="pl-sub">Lokale Playlists und (wenn angemeldet) deine YouTube-Playlists</div></div>
    <div class="page-actions"><button class="btn" id="pl-create">${icon('plus')} Lokale Playlist</button></div></div>`));
  const body = h('<div></div>');
  page.appendChild(body);
  view.appendChild(page);

  async function renderList() {
    body.innerHTML = '';
    body.appendChild(loadingBlock('Playlists werden geladen…'));
    let yt = { loggedIn: false, items: [] };
    try {
      if (!state.account.checked) await refreshAccount(false).catch(()=>{});
      if (state.account.loggedIn) yt = await window.chroma.api.playlists();
    } catch {}
    body.innerHTML = '';

    const sys = h(`<section style="margin-bottom:18px"><div class="section-title">Schnellzugriff</div></section>`);
    const cards = h('<div class="card-grid"></div>');
    const watchLater = state.queue.items || [];
    const card = document.createElement('div');
    card.className = 'video-card';
    card.innerHTML = `<div class="thumb"><div style="height:100%;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);color:var(--text-dim);font-size:28px">${icon('queue')}</div></div>
      <div class="card-body"><div class="card-text"><h3 class="card-title">Warteschlange</h3><div class="card-meta"><span>${watchLater.length} Videos</span></div></div></div>`;
    card.addEventListener('click', () => { location.hash = '#/queue'; });
    cards.appendChild(card);
    sys.appendChild(cards);
    body.appendChild(sys);

    const ytSec = h(`<section style="margin-bottom:18px"><div class="section-title">YouTube-Playlists<span class="spacer"></span></div></section>`);
    if (!state.account.loggedIn) {
      ytSec.appendChild(emptyState({ iconName:'user', title:'Nicht angemeldet', text:'Melde dich an, um deine YouTube-Playlists zu synchronisieren.', action:{ label:'Anmelden', onClick: () => document.dispatchEvent(new CustomEvent('chroma:login')) } }));
    } else if (!yt.items?.length) {
      ytSec.appendChild(emptyState({ iconName:'queue', title:'Keine YouTube-Playlists gefunden', text:'Es wurden keine Playlists vom Konto geladen.' }));
    } else {
      const grid = h('<div class="card-grid"></div>');
      for (const pl of yt.items) {
        const el = document.createElement('div');
        el.className = 'video-card';
        el.innerHTML = `<div class="thumb">${pl.thumbnail ? `<img src="${esc(pl.thumbnail)}" alt="" loading="lazy">` : `<div style="height:100%;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);color:var(--text-dim)">${icon('queue')}</div>`}
          ${pl.videoCount ? `<span class="duration">${esc(pl.videoCount)}</span>` : ''}</div>
          <div class="card-body"><div class="card-text"><h3 class="card-title">${esc(pl.title || 'Playlist')}</h3><div class="card-meta"><span>${esc(pl.channel || 'YouTube')}</span></div></div></div>`;
        el.addEventListener('click', async () => {
          try {
            const res = await window.chroma.api.playlist({ playlistId: pl.id });
            const first = (res.items || []).find(x => x.type !== 'channel' && x.type !== 'playlist' && x.id);
            if (!first) { toast('Playlist ist leer oder konnte nicht geladen werden', 'error'); return; }
            const q = state.queue.items || (state.queue.items = []);
            for (const it of (res.items || [])) { if (it?.id && !q.some(x=>x.id===it.id) && it.type !== 'channel') q.push({ ...it }); }
            state.queue.index = q.findIndex(x => x.id === first.id);
            saveQueue();
            location.hash = `#/watch?v=${encodeURIComponent(first.id)}`;
          } catch (err) { toast(err.message || 'Playlist konnte nicht geöffnet werden', 'error'); }
        });
        grid.appendChild(el);
      }
      ytSec.appendChild(grid);
    }
    body.appendChild(ytSec);

    const lists = getLocalPlaylists();
    const sec = h(`<section><div class="section-title">Meine lokalen Playlists<span class="spacer"></span></div></section>`);
    if (!lists.length) {
      sec.appendChild(emptyState({ iconName:'queue', title:'Noch keine lokalen Playlists', text:'Erstelle eine lokale Playlist, um Videos zu sammeln.', action:{ label:'Playlist erstellen', onClick: create } }));
    } else {
      const grid = h('<div class="card-grid"></div>');
      for (const pl of lists) {
        const el = document.createElement('div');
        el.className = 'video-card';
        const thumb = pl.items?.[0]?.thumbnail || '';
        el.innerHTML = `<div class="thumb">${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy">` : `<div style="height:100%;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);color:var(--text-dim)">${icon('queue')}</div>`}
          <span class="duration">${(pl.items||[]).length} Videos</span></div>
          <div class="card-body"><div class="card-text"><h3 class="card-title">${esc(pl.name)}</h3><div class="card-meta"><span>Lokale Playlist</span></div></div></div>
          <button class="card-menu-btn" title="Löschen">${icon('trash')}</button>`;
        el.addEventListener('click', (e) => {
          if (e.target.closest('.card-menu-btn')) return;
          if (!pl.items?.length) { toast('Playlist ist leer', 'info'); return; }
          try {
            const q = state.queue.items || (state.queue.items = []);
            for (const it of pl.items) { if (!q.some(x=>x.id===it.id)) q.push({ ...it }); }
            state.queue.index = q.findIndex(x => x.id === pl.items[0].id);
            saveQueue();
          } catch {}
          location.hash = `#/watch?v=${encodeURIComponent(pl.items[0].id)}`;
        });
        el.querySelector('.card-menu-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          const next = getLocalPlaylists().filter(x => x.id !== pl.id);
          saveLocalPlaylists(next);
          toast('Playlist gelöscht', 'success');
          renderList();
        });
        grid.appendChild(el);
      }
      sec.appendChild(grid);
    }
    body.appendChild(sec);
  }

  function create() {
    const name = prompt('Name der Playlist:');
    if (!name) return;
    const lists = getLocalPlaylists();
    lists.unshift({ id: String(Date.now()), name: name.trim(), items: [] });
    saveLocalPlaylists(lists);
    toast('Playlist erstellt', 'success');
    renderList();
  }

  page.querySelector('#pl-create').addEventListener('click', create);
  renderList();
  return () => {};
}
