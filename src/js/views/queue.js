import { icon } from '../icons.js';
import {
  state,
  on,
  queueRemove,
  queueMove,
  queueClear,
  saveQueue,
} from '../state.js';
import { esc, h, secondsToTime, toast } from '../util.js';
import { emptyState, openVideo } from '../components.js';

export async function render(view, params, query, ctx) {
  let cancelled = false;
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  const head = h(`<div class="page-head">
    <div>
      <h1>${icon('queue')} Warteschlange</h1>
      <div class="sub" id="q-sub"></div>
    </div>
    <div class="page-actions">
      <button class="btn outline" id="q-add-current">${icon('save')} Aktuelles Video</button>
      <button class="btn danger" id="q-clear">${icon('trash')} Leeren</button>
    </div>
  </div>`);
  const toolbar = h(`<div class="queue-toolbar">
    <button class="btn primary" id="q-play">${icon('play')} Wiedergabe starten</button>
    <button class="btn outline" id="q-repeat">${icon('repeat')} Wiederholen: Aus</button>
    <button class="btn outline" id="q-shuffle">${icon('shuffle')} Zufall: Aus</button>
  </div>`);
  const body = h('<div></div>');
  page.append(head, toolbar, body);

  head.querySelector('#q-clear').addEventListener('click', () => {
    if (!state.queue.items.length) return;
    queueClear();
    toast('Warteschlange geleert', 'info');
  });

  head.querySelector('#q-add-current').addEventListener('click', () => {
    const p = ctx.player;
    if (!p?.meta) {
      toast('Es wird gerade nichts abgespielt', 'error');
      return;
    }
    const exists = state.queue.items.some((i) => i.id === p.meta.videoId);
    if (exists) {
      toast('Video ist bereits in der Warteschlange', 'info');
      return;
    }
    state.queue.items.push({
      id: p.meta.videoId,
      title: p.meta.title,
      channel: p.meta.channel,
      thumbnail: state.watch?.info?.thumbnail || '',
      duration: p.meta.duration,
      durationText: p.meta.duration ? secondsToTime(p.meta.duration) : '',
    });
    saveQueue();
    toast('Aktuelles Video hinzugefügt', 'success');
  });

  toolbar.querySelector('#q-play').addEventListener('click', () => {
    const items = state.queue.items;
    if (!items.length) {
      toast('Die Warteschlange ist leer', 'info');
      return;
    }
    const idx = state.queue.index >= 0 && state.queue.index < items.length ? state.queue.index : 0;
    state.queue.index = idx;
    saveQueue();
    openVideo(items[idx].id, items[idx]);
  });

  function paintToolbar() {
    const rep = state.queue.repeat || 'off';
    const repBtn = toolbar.querySelector('#q-repeat');
    repBtn.innerHTML = `${icon(rep === 'one' ? 'repeatOne' : 'repeat')} Wiederholen: ${
      rep === 'all' ? 'Alle' : rep === 'one' ? 'Ein Video' : 'Aus'
    }`;
    repBtn.classList.toggle('accent', rep !== 'off');
    const shuf = toolbar.querySelector('#q-shuffle');
    shuf.innerHTML = `${icon('shuffle')} Zufall: ${state.queue.shuffle ? 'An' : 'Aus'}`;
    shuf.classList.toggle('accent', state.queue.shuffle);
    const playBtn = toolbar.querySelector('#q-play');
    playBtn.disabled = !state.queue.items.length;
    head.querySelector('#q-clear').disabled = !state.queue.items.length;
    head.querySelector('#q-sub').textContent = state.queue.items.length
      ? `${state.queue.items.length} Videos${state.queue.shuffle ? ' · Zufallswiedergabe' : ''}${rep !== 'off' ? ' · Wiederholung' : ''}`
      : 'Füge Videos über das Menü einer Videokarte hinzu.';
  }

  toolbar.querySelector('#q-repeat').addEventListener('click', () => {
    const order = ['off', 'all', 'one'];
    const cur = state.queue.repeat || 'off';
    state.queue.repeat = order[(order.indexOf(cur) + 1) % order.length];
    saveQueue();
  });
  toolbar.querySelector('#q-shuffle').addEventListener('click', () => {
    state.queue.shuffle = !state.queue.shuffle;
    saveQueue();
  });

  function paint() {
    body.innerHTML = '';
    paintToolbar();
    const items = state.queue.items;
    if (!items.length) {
      body.appendChild(
        emptyState({
          iconName: 'queue',
          title: 'Deine Warteschlange ist leer',
          text: 'Öffne das Menü einer Videokarte und wähle „Zur Warteschlange“, um Videos hier zu sammeln.',
          action: { label: 'Videos entdecken', onClick: () => (location.hash = '#/') },
        })
      );
      return;
    }

    const p = ctx.player;
    const nowItem = p?.meta
      ? items.find((i) => i.id === p.meta.videoId) || {
          id: p.meta.videoId,
          title: p.meta.title,
          channel: p.meta.channel,
          thumbnail: state.watch?.info?.thumbnail || '',
          duration: p.meta.duration,
        }
      : null;
    if (nowItem) {
      const now = h(`<div class="queue-now">
        <div class="thumb">${
          nowItem.thumbnail ? `<img src="${esc(nowItem.thumbnail)}" alt="">` : ''
        }</div>
        <div style="flex:1;min-width:0">
          <div class="qn-label">${icon('play')} Wird gerade abgespielt</div>
          <div class="qn-title">${esc(nowItem.title)}</div>
          <div class="qn-meta">${esc(nowItem.channel || '')}</div>
        </div>
        <button class="btn small outline" id="q-now-open">Öffnen</button>
      </div>`);
      now.querySelector('#q-now-open').addEventListener('click', () => openVideo(nowItem.id));
      body.appendChild(now);
    }

    const currentIndex = state.queue.index;
    const list = h('<div class="queue-list"></div>');
    items.forEach((item, index) => {
      const isCurrent = p?.meta?.videoId === item.id;
      const el = h(`<div class="queue-item ${isCurrent ? 'current' : ''}">
        <div class="q-index">${isCurrent ? icon('play') : index + 1}</div>
        <div class="thumb">${
          item.thumbnail ? `<img src="${esc(item.thumbnail)}" alt="" loading="lazy">` : ''
        }</div>
        <div class="q-body">
          <div class="q-title">${esc(item.title || 'Ohne Titel')}</div>
          <div class="q-meta">${esc(item.channel || '')}${
            item.durationText || item.duration ? ` · ${esc(item.durationText || secondsToTime(item.duration))}` : ''
          }</div>
        </div>
        <div class="q-actions">
          <button class="q-btn" data-act="up" title="Nach oben">${icon('chevronUp')}</button>
          <button class="q-btn" data-act="down" title="Nach unten">${icon('chevronDown')}</button>
          <button class="q-btn danger" data-act="remove" title="Entfernen">${icon('close')}</button>
        </div>
      </div>`);
      el.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'up') {
          e.stopPropagation();
          queueMove(index, index - 1);
          return;
        }
        if (act === 'down') {
          e.stopPropagation();
          queueMove(index, index + 1);
          return;
        }
        if (act === 'remove') {
          e.stopPropagation();
          queueRemove(item.id);
          return;
        }
        state.queue.index = index;
        saveQueue();
        openVideo(item.id, item);
      });
      list.appendChild(el);
    });
    body.appendChild(list);

    const hint = h(`<div style="color:var(--text-faint);font-size:12px;margin-top:16px;display:flex;align-items:center;gap:6px">
      ${icon('info')} Tipp: Mit dem Menü einer Videokarte kannst du Videos direkt nach oben sortieren.
    </div>`);
    body.appendChild(hint);
  }

  const off = on('queue', () => {
    if (!cancelled) paint();
  });

  paint();

  return () => {
    cancelled = true;
    off();
  };
}
