import { icon } from '../icons.js';
import { state, refreshAccount } from '../state.js';
import { esc, h, secondsToTime, toast, modal } from '../util.js';
import { emptyState, loadingBlock, skeletonCards } from '../components.js';

export async function render(view, params, query, ctx) {
  let cancelled = false;
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  const head = h(`<div class="page-head">
    <div>
      <h1>${icon('history')} Verlauf</h1>
      <div class="sub" id="h-sub">Verlauf wird geladen…</div>
    </div>
    <div class="page-actions" id="h-actions"></div>
  </div>`);
  const tabs = h('<div class="channel-tabs" id="h-tabs" style="display:none"></div>');
  const body = h('<div></div>');
  page.append(head, tabs, body);

  const actions = head.querySelector('#h-actions');
  const sub = head.querySelector('#h-sub');

  let mode = state.account.loggedIn ? 'account' : 'local';
  let localItems = [];
  let accountItems = [];
  let accountContinuation = null;
  let accountLoading = false;
  let accountError = null;
  let loadingMore = false;

  const localById = () => new Map(localItems.map((x) => [x.id, x]));

  function buildTabs() {
    if (!state.account.loggedIn) {
      tabs.style.display = 'none';
      return;
    }
    tabs.style.display = '';
    tabs.innerHTML = '';
    for (const [key, label] of [
      ['account', 'YouTube-Konto'],
      ['local', 'Dieses Gerät'],
    ]) {
      const btn = h(
        `<button class="channel-tab ${mode === key ? 'active' : ''}" type="button">${label}</button>`
      );
      btn.addEventListener('click', () => {
        if (mode === key) return;
        mode = key;
        buildTabs();
        paint();
      });
      tabs.appendChild(btn);
    }
  }

  function paintActions() {
    actions.innerHTML = '';
    if (mode === 'account') {
      const refresh = h(`<button class="btn outline">${icon('repeat')} Aktualisieren</button>`);
      refresh.addEventListener('click', () => loadAccount(true));
      actions.appendChild(refresh);
      return;
    }
    const clear = h(
      `<button class="btn outline" id="h-clear" ${localItems.length ? '' : 'disabled'}>${icon(
        'trash'
      )} Verlauf löschen</button>`
    );
    clear.addEventListener('click', clearLocal);
    actions.appendChild(clear);
  }

  function progressOf(item) {
    const local = localById().get(item.id);
    const duration = item.duration || local?.duration || 0;
    const position = local?.position || 0;
    if (!duration || position < 3) return null;
    return { duration, position, pct: Math.min(100, (position / duration) * 100) };
  }

  function row(item, { local = false } = {}) {
    const prog = progressOf(item);
    const localMeta = localById().get(item.id);
    const watchedAt = local ? item.watchedAt : localMeta?.watchedAt;
    const durationText =
      item.durationText || (item.duration ? secondsToTime(item.duration) : '');
    const metaParts = local
      ? [item.channel || '', watchedAt ? relTimeFromTs(watchedAt) : '']
      : [item.channel || '', item.views || '', item.published || ''];
    const meta = metaParts.filter(Boolean).join(' · ');

    const el = h(`<div class="history-item">
      <div class="thumb">
        ${item.thumbnail ? `<img src="${esc(item.thumbnail)}" alt="" loading="lazy">` : ''}
        ${durationText ? `<span class="duration">${esc(durationText)}</span>` : ''}
        ${prog && prog.pct > 2 ? `<div class="h-progress"><span style="width:${prog.pct}%"></span></div>` : ''}
      </div>
      <div class="h-body">
        <div class="h-title">${esc(item.title || 'Ohne Titel')}</div>
        <div class="h-meta">${esc(meta)}</div>
        ${prog && prog.pct > 2 ? `<div class="h-meta" style="color:var(--accent)">${Math.round(prog.pct)}% angesehen</div>` : ''}
      </div>
      <div class="h-actions">
        <button class="q-btn" data-act="open" title="Abspielen">${icon('play')}</button>
        ${local ? `<button class="q-btn danger" data-act="remove" title="Aus Verlauf entfernen">${icon('trash')}</button>` : ''}
      </div>
    </div>`);

    el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'remove' && local) {
        e.stopPropagation();
        localItems = await window.chroma.history.remove(item.id);
        paint();
        toast('Aus dem Verlauf entfernt', 'info');
        return;
      }
      const position = localById().get(item.id)?.position || 0;
      location.hash = `#/watch?v=${encodeURIComponent(item.id)}${
        position > 3 ? `&t=${Math.floor(position)}` : ''
      }`;
    });
    return el;
  }

  function moreButton() {
    const wrap = h('<div class="load-more-wrap"></div>');
    const btn = h(
      `<button class="btn outline" ${loadingMore ? 'disabled' : ''}>${
        loadingMore
          ? '<div class="spinner" style="width:18px;height:18px;border-width:2px"></div> Laden…'
          : `${icon('chevronDown')} Mehr laden`
      }</button>`
    );
    btn.addEventListener('click', loadMore);
    wrap.appendChild(btn);
    return wrap;
  }

  function paint() {
    buildTabs();
    paintActions();
    body.innerHTML = '';

    if (mode === 'account') {
      sub.textContent = accountLoading
        ? 'Dein YouTube-Verlauf wird geladen…'
        : state.account.account?.name
          ? `Verlauf von ${state.account.account.name}`
          : 'Dein YouTube-Verlauf vom Konto';

      if (accountLoading) {
        body.appendChild(loadingBlock('YouTube-Verlauf wird geladen…'));
        body.appendChild(skeletonCards(6));
        return;
      }
      if (accountError) {
        body.appendChild(
          emptyState({
            iconName: 'alert',
            title: 'Verlauf konnte nicht geladen werden',
            text: accountError,
            action: { label: 'Erneut versuchen', onClick: () => loadAccount(true) },
          })
        );
        return;
      }
      if (!accountItems.length) {
        body.appendChild(
          emptyState({
            iconName: 'history',
            title: 'Noch kein Verlauf',
            text: 'Videos, die du auf YouTube ansiehst, erscheinen hier – auch die von anderen Geräten.',
            action: { label: 'Videos entdecken', onClick: () => (location.hash = '#/') },
          })
        );
        return;
      }

      const list = h('<div class="history-list"></div>');
      for (const item of accountItems) list.appendChild(row(item));
      body.appendChild(list);
      if (accountContinuation) body.appendChild(moreButton());
      return;
    }

    sub.textContent = localItems.length
      ? `${localItems.length} Videos · lokal auf diesem Gerät gespeichert`
      : 'Zuletzt auf diesem Gerät angesehene Videos';

    if (!localItems.length) {
      body.appendChild(
        emptyState({
          iconName: 'history',
          title: 'Noch kein Verlauf',
          text: 'Videos, die du ansiehst, erscheinen hier automatisch – inklusive Wiedergabeposition.',
          action: { label: 'Videos entdecken', onClick: () => (location.hash = '#/') },
        })
      );
      return;
    }

    const list = h('<div class="history-list"></div>');
    for (const item of localItems) list.appendChild(row(item, { local: true }));
    body.appendChild(list);
  }

  async function loadMore() {
    if (loadingMore || !accountContinuation) return;
    loadingMore = true;
    paint();
    try {
      const res = await window.chroma.api.youtubeHistory({ continuation: accountContinuation });
      if (cancelled) return;
      accountItems = accountItems.concat(res.items || []);
      accountContinuation = res.continuation || null;
    } catch (err) {
      if (!cancelled) toast(err.message || 'Laden fehlgeschlagen', 'error');
    } finally {
      if (cancelled) return;
      loadingMore = false;
      paint();
    }
  }

  async function loadAccount(refresh = false) {
    if (accountLoading) return;
    accountLoading = true;
    accountError = null;
    paint();
    try {
      const res = await window.chroma.api.youtubeHistory({});
      if (cancelled) return;
      accountItems = res.items || [];
      accountContinuation = res.continuation || null;
      if (!res.loggedIn) {
        state.account = { ...state.account, checked: true, loggedIn: false, account: null };
        mode = 'local';
      }
    } catch (err) {
      if (cancelled) return;
      accountError = err.message || 'Unbekannter Fehler';
    } finally {
      if (cancelled) return;
      accountLoading = false;
      paint();
    }
  }

  function clearLocal() {
    if (!localItems.length) return;
    modal({
      title: 'Verlauf löschen?',
      body: '<p>Alle lokal gespeicherten Verlaufseinträge und Wiedergabepositionen werden entfernt. Das kann nicht rückgängig gemacht werden. Der YouTube-Verlauf deines Kontos bleibt unberührt.</p>',
      actions: [
        { label: 'Abbrechen', kind: 'secondary' },
        {
          label: 'Verlauf löschen',
          kind: 'danger',
          onClick: async () => {
            localItems = await window.chroma.history.clear();
            paint();
            toast('Lokaler Verlauf gelöscht', 'info');
          },
        },
      ],
    });
  }

  if (!state.account.checked) {
    body.appendChild(loadingBlock('Konto wird geprüft…'));
    await refreshAccount(false);
    if (cancelled) return () => {};
    mode = state.account.loggedIn ? 'account' : 'local';
  }

  try {
    localItems = await window.chroma.history.get();
  } catch {
    localItems = [];
  }
  if (cancelled) return () => {};
  paint();

  if (mode === 'account' && state.account.loggedIn) loadAccount(false);

  return () => {
    cancelled = true;
  };
}

function relTimeFromTs(ts) {
  const then = new Date(ts);
  const now = new Date();
  const sameDay = then.toDateString() === now.toDateString();
  const time = then.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Heute, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (then.toDateString() === yesterday.toDateString()) return `Gestern, ${time}`;
  return then.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
