import { icon } from '../icons.js';
import { esc, h, formatBytes, toast } from '../util.js';
import { emptyState, showMenu } from '../components.js';
import { state } from '../state.js';

function statusLabel(status) {
  const map = {
    starting: 'Startet',
    downloading: 'Lädt',
    done: 'Fertig',
    error: 'Fehler',
    cancelled: 'Abgebrochen',
    interrupted: 'Unterbrochen',
  };
  return map[status] || status || '';
}

export async function render(view, params, query, ctx) {
  let cancelled = false;
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  const head = h(`<div class="page-head">
    <div>
      <h1>${icon('download')} Downloads</h1>
      <div class="sub" id="dl-sub">Heruntergeladene Videos und Audiodateien</div>
    </div>
    <div class="page-actions">
      <button class="btn outline" id="dl-folder">${icon('folder')} Ordner öffnen</button>
    </div>
  </div>`);
  const listBox = h('<div class="dl-list"></div>');
  page.append(head, listBox);

  head.querySelector('#dl-folder').addEventListener('click', async () => {
    try {
      await window.chroma.downloads.openFolder();
    } catch {
      toast('Ordner konnte nicht geöffnet werden', 'error');
    }
  });

  let items = [];
  let throttleTimer = null;
  const doneSeen = new Set();

  function itemEl(item) {
    const el = h(`<div class="dl-item" data-id="${esc(item.id)}">
      <div class="dl-thumb">${
        item.thumbnail
          ? `<img src="${esc(item.thumbnail)}" alt="" loading="lazy">`
          : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-faint)">${icon('film')}</div>`
      }</div>
      <div class="dl-main">
        <div class="dl-title">${esc(item.title || item.videoId || 'Download')}</div>
        <div class="dl-meta">
          <span class="dl-status ${esc(item.status)}">${esc(statusLabel(item.status))}</span>
          ${item.quality === 'audio' ? '<span>Audio</span>' : item.quality ? `<span>${esc(item.quality)}p</span>` : ''}
          ${item.audioFormat ? `<span>${esc(item.audioFormat.toUpperCase())}</span>` : ''}
          ${item.size ? `<span>${formatBytes(item.size)}</span>` : ''}
          ${item.channel ? `<span>${esc(item.channel)}</span>` : ''}
          ${item.status === 'downloading' && item.speed ? `<span>${esc(item.speed)}</span>` : ''}
          ${item.status === 'downloading' && item.eta ? `<span>noch ${esc(item.eta)}</span>` : ''}
          ${item.error ? `<span style="color:#ff6b6b">${esc(item.error)}</span>` : ''}
        </div>
        ${
          item.status === 'downloading' || item.status === 'starting'
            ? `<div class="dl-bar"><span style="width:${Math.max(0, Math.min(100, Number(item.progress) || 0)).toFixed(1)}%"></span></div>
               <div class="dl-meta"><span>${Number(item.progress || 0).toFixed(1)}%</span>
               ${item.downloadedBytes ? `<span>${formatBytes(item.downloadedBytes)}</span>` : ''}</div>`
            : ''
        }
        <div class="dl-actions"></div>
      </div>
    </div>`);
    const actions = el.querySelector('.dl-actions');
    const addBtn = (label, iconName, cls, onClick) => {
      const b = h(`<button class="btn small ${cls || ''}">${icon(iconName)} ${esc(label)}</button>`);
      b.addEventListener('click', onClick);
      actions.appendChild(b);
    };

    if (item.status === 'downloading' || item.status === 'starting') {
      addBtn('Abbrechen', 'close', 'outline', async () => {
        await window.chroma.downloads.cancel(item.id);
        toast('Download abgebrochen', 'info');
      });
    }
    if (item.status === 'done') {
      addBtn('Abspielen', 'play', 'primary', () => window.chroma.app.openPath(item.path));
      addBtn('Im Ordner', 'folder', 'outline', () => window.chroma.app.showItem(item.path));
    }
    if (item.status === 'error' || item.status === 'cancelled' || item.status === 'interrupted') {
      addBtn('Erneut', 'repeat', 'outline', async () => {
        await window.chroma.downloads.start({
          videoId: item.videoId,
          title: item.title,
          thumbnail: item.thumbnail,
          channel: item.channel,
          quality: item.quality,
          audioFormat: item.audioFormat || state.settings.download.audioFormat,
        });
        toast('Download neu gestartet', 'success');
      });
    }
    const menuBtn = h(`<button class="btn small ghost icon-only" title="Mehr">${icon('more')}</button>`);
    menuBtn.addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      showMenu(
        [
          { label: 'Im Ordner anzeigen', icon: 'folder', onClick: () => window.chroma.app.showItem(item.path) },
          ...(item.path ? [{ label: 'Datei öffnen', icon: 'external', onClick: () => window.chroma.app.openPath(item.path) }] : []),
          { sep: true },
          { label: 'Eintrag entfernen', icon: 'trash', onClick: async () => {
            await window.chroma.downloads.remove(item.id, false);
            toast('Eintrag entfernt', 'info');
          } },
          { label: 'Eintrag & Datei löschen', icon: 'trash', onClick: async () => {
            await window.chroma.downloads.remove(item.id, true);
            toast('Datei gelöscht', 'info');
          } },
        ],
        rect.left - 140,
        rect.bottom + 4
      );
    });
    actions.appendChild(menuBtn);

    return el;
  }

  function paint() {
    listBox.innerHTML = '';
    if (!items.length) {
      listBox.appendChild(
        emptyState({
          iconName: 'download',
          title: 'Noch keine Downloads',
          text: 'Öffne ein Video und wähle „Herunterladen“, um es offline zu speichern.',
          action: { label: 'Videos entdecken', onClick: () => (location.hash = '#/') },
        })
      );
    } else {
      for (const item of items) listBox.appendChild(itemEl(item));
    }
    const active = items.filter((i) => i.status === 'downloading' || i.status === 'starting').length;
    const done = items.filter((i) => i.status === 'done').length;
    head.querySelector('#dl-sub').textContent = items.length
      ? `${items.length} Einträge · ${active} aktiv · ${done} abgeschlossen`
      : 'Heruntergeladene Videos und Audiodateien';
  }

  async function reload() {
    try {
      items = await window.chroma.downloads.list();
    } catch {
      items = [];
    }
    if (cancelled) return;
    for (const item of items) {
      if (item.status === 'done' && !doneSeen.has(item.id)) {
        doneSeen.add(item.id);
      }
    }
    paint();
  }

  const off = window.chroma.downloads.onUpdate((update) => {
    if (cancelled) return;
    const idx = items.findIndex((i) => i.id === update.id);
    if (idx >= 0) items[idx] = { ...items[idx], ...update };
    else items.unshift(update);
    if (update.status === 'done' && !doneSeen.has(update.id)) {
      doneSeen.add(update.id);
      toast(`Download fertig: ${update.title || ''}`, 'success');
    }
    clearTimeout(throttleTimer);
    throttleTimer = setTimeout(() => {
      if (!cancelled) paint();
    }, 140);
  });

  await reload();

  return () => {
    cancelled = true;
    clearTimeout(throttleTimer);
    off?.();
  };
}
