export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function debounce(fn, ms = 200) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

const nf = new Intl.NumberFormat('de-DE');

export function formatNumber(n) {
  if (!Number.isFinite(Number(n))) return '';
  return nf.format(Number(n));
}

export function formatCompact(n) {
  const num = Number(n) || 0;
  if (num >= 1e9) return (num / 1e9).toFixed(num >= 1e10 ? 0 : 1).replace('.', ',') + ' Mrd.';
  if (num >= 1e6) return (num / 1e6).toFixed(num >= 1e7 ? 0 : 1).replace('.', ',') + ' Mio.';
  if (num >= 1e3) return (num / 1e3).toFixed(num >= 1e4 ? 0 : 1).replace('.', ',') + ' Tsd.';
  return formatNumber(num);
}

export function formatViews(n) {
  if (!Number(n)) return 'Keine Aufrufe';
  return `${formatCompact(n)} Aufrufe`;
}

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (!b) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1).replace('.', ',')} ${units[i]}`;
}

export function secondsToTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatDate(uploadDate) {
  if (!uploadDate || uploadDate.length !== 8) return '';
  const y = uploadDate.slice(0, 4);
  const m = uploadDate.slice(4, 6);
  const d = uploadDate.slice(6, 8);
  return `${d}.${m}.${y}`;
}

export function relTime(uploadDate) {
  if (!uploadDate || uploadDate.length !== 8) return '';
  const then = new Date(
    Number(uploadDate.slice(0, 4)),
    Number(uploadDate.slice(4, 6)) - 1,
    Number(uploadDate.slice(6, 8))
  ).getTime();
  const diff = Date.now() - then;
  const days = Math.floor(diff / 86400000);
  if (days < 1) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 7) return `vor ${days} Tagen`;
  if (days < 31) return `vor ${Math.floor(days / 7)} Wochen`;
  if (days < 365) return `vor ${Math.floor(days / 30)} Monaten`;
  const years = Math.floor(days / 365);
  return `vor ${years} ${years === 1 ? 'Jahr' : 'Jahren'}`;
}

export function initials(name) {
  return String(name || '?')
    .replace(/^@/, '')
    .trim()
    .slice(0, 2)
    .toUpperCase();
}

export function toast(message, kind = 'info', ms = 3200) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = h(`<div class="toast toast-${kind}"><span>${esc(message)}</span></div>`);
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, ms);
}

export function modal({ title = '', body = '', actions = [], width = '520px', onClose } = {}) {
  const root = document.getElementById('modal-root');
  const overlay = h(`
    <div class="modal-overlay">
      <div class="modal" style="max-width:${width}">
        <div class="modal-head">
          <h2>${esc(title)}</h2>
          <button class="icon-btn modal-close" title="Schließen"></button>
        </div>
        <div class="modal-body">${body}</div>
        <div class="modal-actions"></div>
      </div>
    </div>`);
  const close = () => {
    overlay.classList.remove('show');
    setTimeout(() => overlay.remove(), 160);
    onClose?.();
  };
  overlay.querySelector('.modal-close').innerHTML = '';
  overlay.querySelector('.modal-close').append(
    Object.assign(document.createElement('span'), { textContent: '✕' })
  );
  overlay.querySelector('.modal-close').addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) close();
  });
  const actionsBox = overlay.querySelector('.modal-actions');
  for (const action of actions) {
    const btn = h(
      `<button class="btn ${action.kind || 'secondary'}">${esc(action.label)}</button>`
    );
    btn.addEventListener('click', async () => {
      if (action.onClick) {
        const result = await action.onClick({ close, modal: overlay });
        if (result !== false && action.keepOpen !== true) close();
      } else {
        close();
      }
    });
    actionsBox.appendChild(btn);
  }
  if (!actions.length) actionsBox.remove();
  root.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('show'));
  overlay._close = close;
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      close();
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);
  return { overlay, close, body: overlay.querySelector('.modal-body') };
}

export function luminance(hex) {
  const clean = String(hex || '').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full || '000000', 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function rgba(hex, alpha) {
  const clean = String(hex || '#000').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full || '000000', 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function thumbFallback() {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#272727"/><path d="M160 75l30 15-30 15z" fill="#555"/></svg>`
  );
}

export function avatarEl(url, name, cls = 'avatar') {
  if (url) {
    return `<img class="${cls}" src="${esc(url)}" alt="${esc(name)}" loading="lazy">`;
  }
  return `<span class="${cls} avatar-initials">${esc(initials(name))}</span>`;
}

export function copyText(text) {
  return navigator.clipboard
    .writeText(text)
    .then(() => true)
    .catch(() => false);
}

export function linkToHash() {
  const hash = location.hash || '#/';
  const raw = hash.replace(/^#/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  const query = new URLSearchParams(queryPart || '');
  return { segments, query };
}
