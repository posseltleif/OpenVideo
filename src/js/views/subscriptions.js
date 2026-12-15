import { icon } from '../icons.js';
import { state, refreshAccount } from '../state.js';
import { esc, h, toast } from '../util.js';
import { cardGrid, skeletonCards, emptyState, loadingBlock } from '../components.js';

export async function render(view, params, query, ctx) {
  let cancelled = false;
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  page.appendChild(
    h(`<div class="page-head">
      <div>
        <h1>${icon('subs')} Abonnements</h1>
        <div class="sub" id="subs-sub">Neueste Videos deiner abonnierten Kanäle</div>
      </div>
    </div>`)
  );
  const body = h('<div></div>');
  page.appendChild(body);

  if (!state.account.checked) {
    body.appendChild(loadingBlock('Konto wird geprüft…'));
    await refreshAccount(false);
    if (cancelled) return () => {};
  }

  if (!state.account.loggedIn) {
    body.innerHTML = '';
    body.appendChild(
      emptyState({
        iconName: 'subs',
        title: 'Melde dich an, um deine Abos zu sehen',
        text: 'Mit einem YouTube-Konto siehst du hier die neuesten Videos deiner abonnierten Kanäle – werbefrei und in deiner Farbe.',
        action: {
          label: 'Jetzt anmelden',
          onClick: () => document.dispatchEvent(new CustomEvent('chroma:login')),
        },
      })
    );
    return () => {
      cancelled = true;
    };
  }

  body.innerHTML = '';
  body.appendChild(loadingBlock('Abonnements werden geladen…'));
  body.appendChild(skeletonCards(8));

  let continuation = null;
  let items = [];
  let loadingMore = false;

  const moreWrap = h('<div class="load-more-wrap" style="display:none"></div>');
  const moreBtn = h(`<button class="btn outline">${icon('chevronDown')} Mehr laden</button>`);
  moreWrap.appendChild(moreBtn);

  function paint() {
    body.innerHTML = '';
    if (!items.length) {
      body.appendChild(
        emptyState({
          iconName: 'subs',
          title: 'Keine Abos gefunden',
          text: 'Abonniere Kanäle auf YouTube, um hier ihre neuen Videos zu sehen.',
          action: { label: 'Kanäle entdecken', onClick: () => (location.hash = '#/search?q=technik') },
        })
      );
      return;
    }
    body.appendChild(cardGrid(items));
    if (continuation) {
      body.appendChild(moreWrap);
      moreWrap.style.display = '';
    }
  }

  async function loadMore() {
    if (loadingMore || !continuation) return;
    loadingMore = true;
    moreBtn.disabled = true;
    moreBtn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border-width:2px"></div> Laden…';
    try {
      const res = await window.chroma.api.subscriptions({ continuation });
      if (cancelled) return;
      items = items.concat(res.items || []);
      continuation = res.continuation || null;
      paint();
    } catch (err) {
      toast(err.message || 'Laden fehlgeschlagen', 'error');
    } finally {
      loadingMore = false;
      moreBtn.disabled = false;
      moreBtn.innerHTML = `${icon('chevronDown')} Mehr laden`;
    }
  }
  moreBtn.addEventListener('click', loadMore);

  try {
    const res = await window.chroma.api.subscriptions({});
    if (cancelled) return;
    items = res.items || [];
    continuation = res.continuation || null;
    page.querySelector('#subs-sub').textContent = items.length
      ? `${items.length}+ neue Videos von deinen Abos`
      : 'Neueste Videos deiner abonnierten Kanäle';
    paint();
  } catch (err) {
    if (cancelled) return;
    body.innerHTML = '';
    body.appendChild(
      emptyState({
        iconName: 'alert',
        title: 'Abos konnten nicht geladen werden',
        text: err.message || 'Unbekannter Fehler',
        action: { label: 'Erneut versuchen', onClick: () => render(view, params, query, ctx) },
      })
    );
  }

  return () => {
    cancelled = true;
  };
}
