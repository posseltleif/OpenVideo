// Zentrale Tastenbelegung für App, Player und Pop-out.

export const SHORTCUT_ACTIONS = [
  { id: 'playPause', label: 'Wiedergabe / Pause', default: 'k' },
  { id: 'seekBack10', label: '10 Sekunden zurück', default: 'j' },
  { id: 'seekForward10', label: '10 Sekunden vor', default: 'l' },
  { id: 'seekBack5', label: '5 Sekunden zurück', default: 'arrowleft' },
  { id: 'seekForward5', label: '5 Sekunden vor', default: 'arrowright' },
  { id: 'volumeUp', label: 'Lautstärke erhöhen', default: 'arrowup' },
  { id: 'volumeDown', label: 'Lautstärke verringern', default: 'arrowdown' },
  { id: 'mute', label: 'Stummschalten', default: 'm' },
  { id: 'fullscreen', label: 'Vollbild', default: 'f' },
  { id: 'theater', label: 'Kinomodus', default: 't' },
  { id: 'miniplayer', label: 'Miniplayer', default: 'i' },
  { id: 'next', label: 'Nächstes Video', default: 'n' },
  { id: 'previous', label: 'Vorheriges Video', default: 'p' },
  { id: 'captions', label: 'Untertitel umschalten', default: 'c' },
  { id: 'search', label: 'Suche fokussieren', default: '/' },
];

export const DEFAULT_KEYS = Object.freeze(
  Object.fromEntries(SHORTCUT_ACTIONS.map((action) => [action.id, action.default]))
);

const DISPLAY = {
  space: 'Leertaste',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  escape: 'Esc',
  enter: 'Enter',
  ctrl: 'Strg',
  meta: 'Super',
  alt: 'Alt',
  shift: 'Shift',
  '/': '/',
};

export function normalizeBinding(value) {
  return String(value || '')
    .split('+')
    .map((part) => {
      const p = part.trim().toLowerCase();
      if (p === ' ' || p === 'spacebar') return 'space';
      return p;
    })
    .filter(Boolean)
    .join('+');
}

export function formatBinding(value) {
  return normalizeBinding(value)
    .split('+')
    .map((part) => DISPLAY[part] || part.toUpperCase())
    .join('+');
}

export function eventBinding(e) {
  if (!e) return null;
  const key = e.key === ' ' || e.key === 'Spacebar' ? 'space' : e.key.toLowerCase();
  if (['control', 'meta', 'alt', 'shift'].includes(key)) return null;
  const parts = [];
  if (e.ctrlKey) parts.push('ctrl');
  if (e.metaKey) parts.push('meta');
  if (e.altKey) parts.push('alt');
  parts.push(key);
  return parts.join('+');
}

export function getActionForKey(e, keys = DEFAULT_KEYS) {
  const binding = eventBinding(e);
  if (!binding) return null;
  for (const [action, value] of Object.entries(keys || {})) {
    if (normalizeBinding(value) === binding) return action;
  }
  // Kompatible Standards, auch wenn die Belegung geändert wurde.
  if (binding === 'space') return 'playPause';
  if ((e.ctrlKey || e.metaKey) && binding === 'ctrl+k') return 'search';
  return null;
}
