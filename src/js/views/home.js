import { icon } from '../icons.js';
import { state } from '../state.js';
import { esc, h } from '../util.js';
import { cardGrid, skeletonCards, emptyState, loadingBlock } from '../components.js';

const cache = new Map();

const CATEGORIES = [
  { key: 'all', label: 'Alle' },
  { key: 'music', label: 'Musik', icon: 'music' },
  { key: 'gaming', label: 'Gaming', icon: 'gamepad' },
  { key: 'tech', label: 'Technik', icon: 'camera' },
  { key: 'comedy', label: 'Comedy', icon: 'sparkle' },
  { key: 'science', label: 'Wissenschaft', icon: 'science' },
  { key: 'sport', label: 'Sport', icon: 'trophy' },
  { key: 'news', label: 'Nachrichten', icon: 'news' },
  { key: 'film', label: 'Film & Animation', icon: 'film' },
];

export async function render(view, params, query, ctx) {
  let cancelled = false;
  let activeCategory = 'all';
  let data = null;
  let feedContinuation = null;
  let reloading = false;
  let loadingMore = false;

  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  const banner = document.createElement('div');
  banner.className = 'signin-banner';
  banner.innerHTML = `
    <div class="sb-ic">${icon('sparkle')}</div>
    <div class="sb-text">
      <h3>Willkommen bei OpenVideo</h3>
      <p>Melde dich mit deinem YouTube-Konto an, um Abos, Verlauf und Empfehlungen zu sehen – ohne Werbung.</p>
    </div>
    <button class="btn accent" id="home-login">Anmelden</button>
  `;
  banner.querySelector('#home-login').addEventListener('click', () =>
    document.dispatchEvent(new CustomEvent('chroma:login'))
  );

  const chipsBox = h('<div class="chips"></div>');
  const buildChips = () => {
    chipsBox.innerHTML = '';
    for (const c of CATEGORIES) {
      const btn = h(
        `<button class="chip ${c.key === activeCategory ? 'active' : ''}" type="button">${
          c.icon ? icon(c.icon) : ''
        }${esc(c.label)}</button>`
      );
      btn.addEventListener('click', () => {
        if (activeCategory === c.key) return;
        activeCategory = c.key;
        data = null;
        feedContinuation = null;
        buildChips();
        load(false);
      });
      chipsBox.appendChild(btn);
    }
  };
  buildChips();

  const content = h('<div class="home-content"></div>');
  page.append(banner, chipsBox, content);

  const setBanner = () => {
    banner.style.display = state.account.loggedIn ? 'none' : '';
  };
  setBanner();

  const accountKey = () =>
    state.account.loggedIn
      ? `in:${state.account.account?.handle || state.account.account?.name || 'me'}`
      : 'out';
  const cacheKey = () => `${accountKey()}:${activeCategory}`;

  function sectionShell(title, { refresh = false, more = false } = {}) {
    const section = h('<section></section>');
    const head = h(`<div class="section-title">
      ${esc(title)}
      <span class="spacer"></span>
      ${refresh ? '<button class="btn small outline" data-act="refresh">Aktualisieren</button>' : ''}
      ${more ? '<button class="btn small outline" data-act="more">Mehr laden</button>' : ''}
    </div>`);
    head.querySelector('[data-act="refresh"]')?.addEventListener('click', () => load(true));
    head.querySelector('[data-act="more"]')?.addEventListener('click', loadMore);
    section.appendChild(head);
    return section;
  }

  function renderContent() {
    content.innerHTML = '';
    if (!data) return;

    if (activeCategory === 'all' && data.feed) {
      const items = data.feed.items || [];
      if (!items.length) {
        content.appendChild(
          emptyState({
            iconName: 'sparkle',
            title: 'Keine Empfehlungen',
            text: 'Es konnten keine Videos geladen werden. Prüfe deine Internetverbindung.',
            action: { label: 'Erneut versuchen', onClick: () => load(true) },
          })
        );
        return;
      }
      const section = sectionShell(data.feed.title || 'Für dich empfohlen', {
        refresh: true,
        more: Boolean(feedContinuation),
      });
      section.appendChild(cardGrid(items));
      if (feedContinuation) section.appendChild(moreWrap());
      content.appendChild(section);
      return;
    }

    let shelves = data.shelves || [];
    if (activeCategory !== 'all') shelves = shelves.filter((s) => s.key === activeCategory);

    for (const shelf of shelves) {
      const section = sectionShell(shelf.title);
      section.appendChild(cardGrid(shelf.items));
      content.appendChild(section);
    }
    if (!shelves.length) {
      content.appendChild(
        emptyState({
          iconName: 'search',
          title: 'Keine Videos in dieser Kategorie',
          text: 'Versuche eine andere Kategorie oder öffne die Suche.',
          action: {
            label: 'Suche öffnen',
            onClick: () =>
              (location.hash = `#/search?q=${encodeURIComponent(
                CATEGORIES.find((c) => c.key === activeCategory)?.label || ''
              )}`),
          },
        })
      );
    }
  }

  const moreBox = h('<div class="load-more-wrap" style="display:none"></div>');
  const moreBtn = h(`<button class="btn outline">${icon('chevronDown')} Mehr laden</button>`);
  moreBtn.addEventListener('click', loadMore);
  moreBox.appendChild(moreBtn);
  const sentinel = h('<div class="scroll-sentinel" aria-hidden="true" style="height:1px"></div>');
  let io = null;

  function setupInfiniteScroll() {
    if (io) io.disconnect();
    io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadMore();
    }, { root: view, rootMargin: '900px 0px' });
    io.observe(sentinel);
  }

  function moreWrap() {
    moreBox.style.display = '';
    moreBtn.disabled = loadingMore;
    moreBtn.innerHTML = loadingMore
      ? '<div class="spinner" style="width:18px;height:18px;border-width:2px"></div> Laden…'
      : `${icon('chevronDown')} Mehr laden`;
    // sentinel triggers auto-load
    if (!sentinel.isConnected) {
      moreBox.appendChild(sentinel);
      setupInfiniteScroll();
    }
    return moreBox;
  }

  async function loadMore() {
    if (loadingMore || !feedContinuation) return;
    loadingMore = true;
    renderContent();
    try {
      const res = await window.chroma.api.home({ continuation: feedContinuation });
      if (cancelled) return;
      data.feed.items = (data.feed.items || []).concat(res.items || []);
      feedContinuation = res.continuation || null;
      cache.set(cacheKey(), { at: Date.now(), data });
    } catch {
      // keep the existing feed, the button becomes usable again
    } finally {
      if (cancelled) return;
      loadingMore = false;
      renderContent();
    }
  }

  async function load(refresh = false) {
    if (reloading) return;
    reloading = true;
    const key = cacheKey();
    if (refresh) cache.delete(key);
    const hit = cache.get(key);
    if (!refresh && hit && Date.now() - hit.at < 5 * 60_000) {
      data = hit.data;
      feedContinuation = data.feed?.continuation || null;
      reloading = false;
      renderContent();
      return;
    }
    content.innerHTML = '';
    content.appendChild(loadingBlock(refresh ? 'Neue Empfehlungen werden geladen…' : 'Empfehlungen werden geladen…'));
    content.appendChild(skeletonCards(12));
    try {
      const res = await window.chroma.api.home({ refresh, category: activeCategory });
      if (cancelled) return;
      data = res;
      feedContinuation = res.feed?.continuation || null;
      if (res.loggedIn !== undefined) {
        state.account.loggedIn = Boolean(res.loggedIn);
        state.account.checked = true;
        if (res.account) state.account.account = res.account;
      }
      setBanner();
      cache.set(cacheKey(), { at: Date.now(), data });
      renderContent();
    } catch (err) {
      if (cancelled) return;
      content.innerHTML = '';
      content.appendChild(
        emptyState({
          iconName: 'alert',
          title: 'Laden fehlgeschlagen',
          text: err.message || 'Unbekannter Fehler',
          action: { label: 'Erneut versuchen', onClick: () => load(true) },
        })
      );
    } finally {
      reloading = false;
    }
  }

  function onAccount() {
    setBanner();
    // The personalized feed depends on the account, so drop stale caches.
    cache.clear();
    data = null;
    feedContinuation = null;
    load(true);
  }
  function onRerender() {
    data = null;
    feedContinuation = null;
    renderContent();
    load(false);
  }
  window.addEventListener('chroma:account-updated', onAccount);
  window.addEventListener('chroma:rerender', onRerender);

  load(false);

  return () => {
    cancelled = true;
    if (io) io.disconnect();
    window.removeEventListener('chroma:account-updated', onAccount);
    window.removeEventListener('chroma:rerender', onRerender);
  };
}
