import { icon } from '../icons.js';
import { state } from '../state.js';
import { esc, h, formatDate, toast } from '../util.js';
import { cardGrid, skeletonCards, emptyState, loadingBlock, openVideo } from '../components.js';

export async function render(view, params, query, ctx) {
  let cancelled = false;
  const channelId = query.get('id') || '';
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  if (!channelId) {
    page.appendChild(
      emptyState({ iconName: 'users', title: 'Kein Kanal ausgewählt', text: 'Öffne einen Kanal über ein Video oder die Suche.' })
    );
    return () => {};
  }

  page.appendChild(loadingBlock('Kanal wird geladen…'));

  let data = null;
  let activeTab = 'Videos';
  let tabParams = '';
  let items = [];
  let continuation = null;
  let loadingMore = false;
  let subscribed = false;

  const loadMoreWrap = h('<div class="load-more-wrap"></div>');
  const loadMoreBtn = h(`<button class="btn outline">${icon('chevronDown')} Mehr laden</button>`);
  loadMoreBtn.addEventListener('click', loadMore);
  loadMoreWrap.appendChild(loadMoreBtn);

  function headerEl() {
    const bannerStyle = data.banner
      ? `background-image:linear-gradient(0deg, var(--bg), rgba(0,0,0,.15)), url('${data.banner}')`
      : '';
    const head = h(`<div>
      <div class="channel-banner" style="${bannerStyle}"></div>
      <div class="channel-head">
        <span class="avatar">${
          data.avatar ? `<img src="${esc(data.avatar)}" alt="">` : esc((data.title || '?').slice(0, 2).toUpperCase())
        }</span>
        <div class="ch-text">
          <h1>${esc(data.title)}</h1>
          <div class="ch-meta">
            ${data.subscribers ? `<span>${esc(data.subscribers)}</span>` : ''}
            <span>${esc(data.items.length ? `${data.items.length}+ Videos` : '')}</span>
          </div>
          ${data.description ? `<div class="ch-desc">${esc(data.description)}</div>` : ''}
        </div>
        <div class="channel-actions">
          <button class="btn ${subscribed ? '' : 'accent'}" id="ch-subscribe">${subscribed ? icon('check') + ' Abonniert' : 'Abonnieren'}</button>
          <button class="btn outline icon-only" id="ch-browser" title="Im Browser öffnen">${icon('external')}</button>
        </div>
      </div>
      <div class="channel-tabs"></div>
    </div>`);
    const tabsBox = head.querySelector('.channel-tabs');
    for (const tab of data.tabs || []) {
      const isVideoTab = /^(videos|shorts|live|streams)$/i.test(tab.title);
      const btn = h(
        `<button class="channel-tab ${tab.title === activeTab ? 'active' : ''}">${esc(
          tab.title === 'Videos' ? 'Videos' : tab.title
        )}</button>`
      );
      btn.addEventListener('click', () => {
        if (tab.title === activeTab) return;
        activeTab = tab.title;
        tabParams = tab.params || '';
        reloadTab();
      });
      tabsBox.appendChild(btn);
      if (tab.selected && !activeTab) activeTab = tab.title;
    }
    if (!tabsBox.children.length) {
      tabsBox.appendChild(h('<button class="channel-tab active">Videos</button>'));
    }
    head.querySelector('#ch-browser').addEventListener('click', () =>
      window.chroma.app.openExternal(`https://www.youtube.com/channel/${channelId}`)
    );
    head.querySelector('#ch-subscribe').addEventListener('click', async () => {
      if (!state.account.loggedIn) {
        toast('Bitte melde dich an, um Kanäle zu abonnieren.', 'error');
        document.dispatchEvent(new CustomEvent('chroma:login'));
        return;
      }
      try {
        await window.chroma.api.subscribe({ channelId, subscribe: !subscribed });
        subscribed = !subscribed;
        const btn = head.querySelector('#ch-subscribe');
        btn.className = `btn ${subscribed ? '' : 'accent'}`;
        btn.innerHTML = subscribed ? icon('check') + ' Abonniert' : 'Abonnieren';
        toast(subscribed ? 'Kanal abonniert' : 'Abo entfernt', 'success');
      } catch (err) {
        toast(err.message || 'Aktion fehlgeschlagen', 'error');
      }
    });
    return head;
  }

  function gridSection() {
    const sec = document.createElement('div');
    if (!items.length) {
      sec.appendChild(
        emptyState({
          iconName: 'film',
          title: 'Keine Videos',
          text: 'In diesem Tab wurden keine Videos gefunden.',
        })
      );
      return sec;
    }
    sec.appendChild(cardGrid(items));
    if (continuation) {
      sec.appendChild(loadMoreWrap);
      loadMoreWrap.style.display = '';
    }
    return sec;
  }

  async function loadMore() {
    if (loadingMore || !continuation) return;
    loadingMore = true;
    loadMoreBtn.disabled = true;
    loadMoreBtn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border-width:2px"></div> Laden…';
    try {
      const res = await window.chroma.api.channel({ continuation });
      if (cancelled) return;
      items = items.concat(res.items || []);
      continuation = res.continuation || null;
      refreshGridOnly();
    } catch (err) {
      toast(err.message || 'Laden fehlgeschlagen', 'error');
    } finally {
      loadingMore = false;
      loadMoreBtn.disabled = false;
      loadMoreBtn.innerHTML = `${icon('chevronDown')} Mehr laden`;
    }
  }

  let gridHost = null;

  function refreshGridOnly() {
    if (!gridHost) return;
    const next = gridSection();
    gridHost.replaceWith(next);
    gridHost = next;
  }

  async function reloadTab() {
    page.innerHTML = '';
    page.appendChild(loadingBlock('Videos werden geladen…'));
    try {
      const res = await window.chroma.api.channel({ id: channelId, params: tabParams });
      if (cancelled) return;
      data = { ...data, ...res };
      items = res.items || [];
      continuation = res.continuation || null;
      paint();
    } catch (err) {
      page.innerHTML = '';
      page.appendChild(
        emptyState({
          iconName: 'alert',
          title: 'Kanal konnte nicht geladen werden',
          text: err.message,
          action: { label: 'Erneut versuchen', onClick: () => reloadTab() },
        })
      );
    }
  }

  function paint() {
    page.innerHTML = '';
    page.appendChild(headerEl());
    gridHost = gridSection();
    page.appendChild(gridHost);
  }

  try {
    const res = await window.chroma.api.channel({ id: channelId });
    if (cancelled) return;
    data = res;
    const videosTab = (res.tabs || []).find((t) => /^videos$/i.test(t.title));
    activeTab = videosTab?.title || 'Videos';
    tabParams = videosTab?.params || '';
    items = res.items || [];
    continuation = res.continuation || null;
    paint();
  } catch (err) {
    if (cancelled) return;
    page.innerHTML = '';
    page.appendChild(
      emptyState({
        iconName: 'alert',
        title: 'Kanal konnte nicht geladen werden',
        text: err.message || 'Unbekannter Fehler',
        action: { label: 'Erneut versuchen', onClick: () => render(view, params, query, ctx) },
      })
    );
  }

  return () => {
    cancelled = true;
  };
}
