import { icon } from '../icons.js';
import { esc, h, toast, copyText } from '../util.js';
import { cardGrid, channelGrid, skeletonCards, emptyState, loadingBlock, openVideo } from '../components.js';
import { searchFilters } from '../filters.js';

const SORT_OPTIONS = [
  { value: '', label: 'Relevanz' },
  { value: '3', label: 'Aufrufe' },
  { value: '1', label: 'Bewertung' },
  { value: '2', label: 'Neueste' },
];
const DATE_OPTIONS = [
  { value: '', label: 'Beliebiges Datum' },
  { value: '2', label: 'Heute' },
  { value: '3', label: 'Diese Woche' },
  { value: '4', label: 'Dieser Monat' },
  { value: '5', label: 'Dieses Jahr' },
];
const DURATION_OPTIONS = [
  { value: '', label: 'Beliebige Dauer' },
  { value: '1', label: 'Kurz (< 4 Min.)' },
  { value: '3', label: 'Mittel (4–20 Min.)' },
  { value: '2', label: 'Lang (> 20 Min.)' },
];
const TYPE_OPTIONS = [
  { value: '', label: 'Alle Typen' },
  { value: '1', label: 'Videos' },
  { value: '2', label: 'Kanäle' },
  { value: '3', label: 'Playlists' },
];

function selectEl(options, value) {
  return `<select class="select">${options
    .map((o) => `<option value="${o.value}" ${String(value) === o.value ? 'selected' : ''}>${esc(o.label)}</option>`)
    .join('')}</select>`;
}

export async function render(view, params, query, ctx) {
  let cancelled = false;
  const q = query.get('q') || '';
  let sortBy = query.get('sort') || '';
  let date = query.get('date') || '';
  let duration = query.get('dur') || '';
  let type = query.get('type') || '';

  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  const head = h(`<div class="search-result-head">
    <h1>${q ? `Ergebnisse für „${esc(q)}“` : 'Beliebte Videos'}</h1>
    <div class="sub">Filter anpassen, um genauere Ergebnisse zu erhalten.</div>
  </div>`);
  const filtersBar = h(`<div class="search-bar-inline">
    <span style="color:var(--text-dim);font-size:12.5px;display:flex;align-items:center;gap:6px">${icon('search')} Filter</span>
    ${selectEl(SORT_OPTIONS, sortBy).replace('class="select"', 'class="select" data-filter="sort"')}
    ${selectEl(DATE_OPTIONS, date).replace('class="select"', 'class="select" data-filter="date"')}
    ${selectEl(DURATION_OPTIONS, duration).replace('class="select"', 'class="select" data-filter="dur"')}
    ${selectEl(TYPE_OPTIONS, type).replace('class="select"', 'class="select" data-filter="type"')}
  </div>`);
  const resultBox = h('<div class="search-results"></div>');
  page.append(head, filtersBar, resultBox);

  const paramsFor = () => {
    const p = {};
    if (sortBy) p.sortBy = Number(sortBy);
    if (date) p.uploadDate = Number(date);
    if (duration) p.duration = Number(duration);
    if (type) p.type = Number(type);
    if (!Object.keys(p).length && !q) {
      return searchFilters({ sortBy: 3, uploadDate: 3, type: 1 });
    }
    return Object.keys(p).length ? searchFilters(p) : '';
  };

  let continuation = null;
  let loading = false;
  let firstLoad = true;
  let allItems = [];
  let channels = [];

  const loadMoreWrap = h('<div class="load-more-wrap"></div>');
  const loadMoreBtn = h(`<button class="btn outline">${icon('chevronDown')} Mehr laden</button>`);
  loadMoreBtn.addEventListener('click', () => loadResults(true));
  loadMoreWrap.appendChild(loadMoreBtn);
  loadMoreWrap.style.display = 'none';
  const sentinel = h('<div class="scroll-sentinel" aria-hidden="true" style="height:1px"></div>');
  let io = null;
  function setupInfiniteScroll() {
    if (io) io.disconnect();
    io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadResults(true);
    }, { root: view, rootMargin: '900px 0px' });
    io.observe(sentinel);
  }

  function syncUrl() {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (sortBy) sp.set('sort', sortBy);
    if (date) sp.set('date', date);
    if (duration) sp.set('dur', duration);
    if (type) sp.set('type', type);
    try {
      history.replaceState(null, '', `#/search${sp.toString() ? '?' + sp.toString() : ''}`);
    } catch {
      /* ignore */
    }
  }

  filtersBar.querySelectorAll('select[data-filter]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const key = sel.dataset.filter;
      if (key === 'sort') sortBy = sel.value;
      if (key === 'date') date = sel.value;
      if (key === 'dur') duration = sel.value;
      if (key === 'type') type = sel.value;
      syncUrl();
      loadResults(false);
    });
  });

  function renderResults() {
    resultBox.innerHTML = '';
    if (type === '2') {
      if (!channels.length) {
        resultBox.appendChild(
          emptyState({ iconName: 'users', title: 'Keine Kanäle gefunden', text: 'Versuche einen anderen Suchbegriff.' })
        );
        return;
      }
      resultBox.appendChild(channelGrid(channels));
      if (continuation) {
        resultBox.appendChild(loadMoreWrap);
        loadMoreWrap.style.display = '';
      }
      return;
    }
    if (channels.length && !type) {
      const chSection = h('<section><div class="section-title">Kanäle<span class="spacer"></span></div></section>');
      chSection.appendChild(channelGrid(channels.slice(0, 6)));
      resultBox.appendChild(chSection);
    }
    if (!allItems.length) {
      resultBox.appendChild(
        emptyState({
          iconName: 'search',
          title: 'Keine Ergebnisse',
          text: q ? `Für „${q}“ wurden keine Videos gefunden.` : 'Es konnten keine Videos geladen werden.',
          action: q
            ? { label: 'Filter zurücksetzen', onClick: () => { sortBy = date = duration = type = ''; syncUrl(); location.reload(); } }
            : undefined,
        })
      );
      return;
    }
    resultBox.appendChild(cardGrid(allItems));
    resultBox.appendChild(loadMoreWrap);
    if (continuation) {
      loadMoreWrap.style.display = '';
      if (!sentinel.isConnected) { loadMoreWrap.appendChild(sentinel); setupInfiniteScroll(); }
    } else {
      loadMoreWrap.style.display = 'none';
    }
  }

  async function loadResults(more) {
    if (loading) return;
    loading = true;
    if (!more) {
      allItems = [];
      channels = [];
      continuation = null;
      resultBox.innerHTML = '';
      resultBox.appendChild(loadingBlock('Suche läuft…'));
      resultBox.appendChild(skeletonCards(8));
    } else {
      loadMoreBtn.disabled = true;
      loadMoreBtn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border-width:2px"></div> Wird geladen…';
    }
    try {
      const res = await window.chroma.api.search(
        more ? { continuation } : { query: q, params: paramsFor() }
      );
      if (cancelled) return;
      if (more) {
        allItems = allItems.concat(res.items || []);
        channels = channels.concat(res.channels || []);
      } else {
        allItems = res.items || [];
        channels = res.channels || [];
        if (firstLoad) {
          head.querySelector('.sub').textContent =
            `${allItems.length.toLocaleString('de-DE')} Ergebnisse` +
            (res.estimated ? ` von ca. ${Number(res.estimated).toLocaleString('de-DE')}` : '');
          firstLoad = false;
        }
      }
      continuation = res.continuation || null;
      renderResults();
    } catch (err) {
      if (cancelled) return;
      resultBox.innerHTML = '';
      resultBox.appendChild(
        emptyState({
          iconName: 'alert',
          title: 'Suche fehlgeschlagen',
          text: err.message || 'Unbekannter Fehler',
          action: { label: 'Erneut versuchen', onClick: () => loadResults(false) },
        })
      );
    } finally {
      loading = false;
      loadMoreBtn.disabled = false;
      loadMoreBtn.innerHTML = `${icon('chevronDown')} Mehr laden`;
    }
  }

  loadResults(false);

  const onRerender = () => { if (!cancelled) { try{ renderResults(); }catch{} } };
  window.addEventListener('chroma:rerender', onRerender);
  return () => {
    cancelled = true;
    if (io) io.disconnect();
    window.removeEventListener('chroma:rerender', onRerender);
  };
}
