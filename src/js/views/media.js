import { icon } from '../icons.js';
import { h, esc, toast } from '../util.js';
import { state, saveSettings } from '../state.js';
import { emptyState } from '../components.js';

function parseM3U(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];
  let title = '';
  for (const line of lines) {
    if (line.startsWith('#EXTINF')) {
      const m = line.match(/,(.*)$/);
      title = m ? m[1].trim() : '';
    } else if (!line.startsWith('#')) {
      items.push({ title: title || line.split('/').pop() || 'Stream', url: line });
      title = '';
    }
  }
  return items;
}

export async function render(view) {
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  page.appendChild(h(`<div class="page-head"><div><h1>${icon('film')} Medien & Dienste</h1><div class="sub">Optionale Quellen: Twitch, Joyn, lokale Medien/Jellyfin (URL/Datei)</div></div></div>`));
  const body = h('<div class="settings-body" style="max-width:980px"></div>');
  page.appendChild(body);
  view.appendChild(page);

  const services = state.settings.services || { twitchChannel:'', joynUrl:'https://www.joyn.de/', jellyfinUrl:'' };
  const local = state.settings.localMedia || { folder:'', items:[] };

  const twitchCard = h(`<section class="settings-card"><div class="sc-head"><h2>${icon('play')} Twitch</h2><p class="sc-sub">Öffnet einen Twitch-Kanal im Browser (optional). Für native Einbettung wäre ein separates Login/Embed nötig.</p></div><div class="sc-body"></div></section>`);
  const twBody = twitchCard.querySelector('.sc-body');
  const twRow = h(`<div class="setting-row"><div class="sr-text"><div class="sr-label">Twitch-Kanal</div><div class="sr-desc">z. B. "papaplatte"</div></div><div class="sr-control"><input class="input" id="tw-channel" placeholder="Kanalname" value="${esc(services.twitchChannel||'')}" style="min-width:220px"><button class="btn small" id="tw-open">Öffnen</button></div></div>`);
  twBody.appendChild(twRow);

  const joynCard = h(`<section class="settings-card"><div class="sc-head"><h2>${icon('film')} Joyn</h2><p class="sc-sub">Joyn-Link im Browser öffnen (externer Dienst).</p></div><div class="sc-body"></div></section>`);
  const joynBody = joynCard.querySelector('.sc-body');
  const joynRow = h(`<div class="setting-row"><div class="sr-text"><div class="sr-label">Joyn URL</div></div><div class="sr-control"><input class="input" id="joyn-url" value="${esc(services.joynUrl||'https://www.joyn.de/')}" style="min-width:320px"><button class="btn small" id="joyn-open">Öffnen</button></div></div>`);
  joynBody.appendChild(joynRow);

  const jfCard = h(`<section class="settings-card"><div class="sc-head"><h2>${icon('folder')} Lokal / Jellyfin</h2><p class="sc-sub">Lokalen Ordner wählen (Dateien werden im Systemplayer geöffnet) oder eine Jellyfin-/Medien-URL speichern/öffnen. M3U-Playlists können geladen werden.</p></div><div class="sc-body"></div></section>`);
  const jfBody = jfCard.querySelector('.sc-body');
  const jfRow = h(`<div class="setting-row stack"><div class="sr-text"><div class="sr-label">Jellyfin / Stream-URL</div><div class="sr-desc">Beispiel: https://dein-server:8096 oder direkter Stream-Link</div></div><div class="sr-control"><input class="input" id="jf-url" value="${esc(services.jellyfinUrl||'')}" placeholder="https://..." style="min-width:320px"><button class="btn small" id="jf-save">Speichern</button><button class="btn small outline" id="jf-open">Öffnen</button></div></div>`);
  const localRow = h(`<div class="setting-row"><div class="sr-text"><div class="sr-label">Lokaler Medienordner</div><div class="sr-desc" id="local-dir">${esc(local.folder || 'Kein Ordner ausgewählt')}</div></div><div class="sr-control"><button class="btn small" id="local-pick">${icon('folder')} Ordner wählen</button></div></div>`);
  const m3uRow = h(`<div class="setting-row"><div class="sr-text"><div class="sr-label">M3U Playlist laden</div><div class="sr-desc">Lädt Stream-Einträge aus einer lokalen .m3u-Datei.</div></div><div class="sr-control"><button class="btn small outline" id="m3u-load">M3U öffnen</button></div></div>`);
  jfBody.append(jfRow, localRow, m3uRow);

  const listCard = h(`<section class="settings-card"><div class="sc-head"><h2>${icon('queue')} Medienliste</h2><p class="sc-sub">Lokale Dateien / geladene Streams</p></div><div class="sc-body" id="media-list"></div></section>`);
  body.append(twitchCard, joynCard, jfCard, listCard);
  const list = listCard.querySelector('#media-list');

  function renderList() {
    const items = (state.settings.localMedia?.items || []);
    list.innerHTML = '';
    if (!items.length) { list.appendChild(emptyState({ iconName:'film', title:'Keine Medien geladen', text:'Wähle einen Ordner oder lade eine M3U-Datei.' })); return; }
    const wrap = h('<div style="display:flex;flex-direction:column;gap:8px"></div>');
    for (const item of items.slice(0,200)) {
      const row = h(`<div class="setting-row"><div class="sr-text"><div class="sr-label">${esc(item.title || item.name || 'Medium')}</div><div class="sr-desc" style="word-break:break-all">${esc(item.path || item.url || '')}</div></div><div class="sr-control"><button class="btn small">Öffnen</button></div></div>`);
      row.querySelector('button').addEventListener('click', async () => {
        if (item.path) await window.chroma.app.openPath(item.path);
        else if (item.url) await window.chroma.app.openExternal(item.url);
      });
      wrap.appendChild(row);
    }
    list.appendChild(wrap);
  }

  twRow.querySelector('#tw-open').addEventListener('click', async () => {
    const channel = twRow.querySelector('#tw-channel').value.trim().replace(/^@/,'');
    await saveSettings({ services: { twitchChannel: channel } }, { quiet: true });
    if (!channel) return toast('Bitte Kanalname eingeben', 'error');
    window.chroma.app.openExternal(`https://www.twitch.tv/${encodeURIComponent(channel)}`);
  });
  joynRow.querySelector('#joyn-open').addEventListener('click', async () => {
    const url = joynRow.querySelector('#joyn-url').value.trim() || 'https://www.joyn.de/';
    await saveSettings({ services: { joynUrl: url } }, { quiet: true });
    window.chroma.app.openExternal(url);
  });
  jfRow.querySelector('#jf-save').addEventListener('click', async () => {
    const url = jfRow.querySelector('#jf-url').value.trim();
    await saveSettings({ services: { jellyfinUrl: url } }, { quiet: true });
    toast('Gespeichert', 'success');
  });
  jfRow.querySelector('#jf-open').addEventListener('click', async () => {
    const url = jfRow.querySelector('#jf-url').value.trim();
    if (!url) return toast('Bitte URL eingeben', 'error');
    await saveSettings({ services: { jellyfinUrl: url } }, { quiet: true });
    window.chroma.app.openExternal(url);
  });
  localRow.querySelector('#local-pick').addEventListener('click', async () => {
    const res = await window.chroma.app.pickMediaFolder();
    if (!res) return;
    await saveSettings({ localMedia: { folder: res.folder, items: res.items || [] } }, { quiet: true });
    localRow.querySelector('#local-dir').textContent = res.folder;
    renderList();
    toast(`${(res.items||[]).length} Medien gefunden`, 'success');
  });
  m3uRow.querySelector('#m3u-load').addEventListener('click', async () => {
    const res = await window.chroma.app.pickM3U();
    if (!res?.content) return;
    const items = parseM3U(res.content).map(x => ({ title: x.title, url: x.url }));
    await saveSettings({ localMedia: { items } }, { quiet: true });
    renderList();
    toast(`${items.length} Einträge geladen`, 'success');
  });

  renderList();
  return () => {};
}
