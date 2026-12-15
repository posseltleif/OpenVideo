import { icon } from '../icons.js';
import { state, saveSettings, refreshAccount, LAYOUT_PRESETS, normalizeLayout } from '../state.js';
import { LANGUAGES, getLanguage, t } from '../i18n.js';
import { esc, h, toast, modal, initials } from '../util.js';
import {
  SHORTCUT_ACTIONS,
  DEFAULT_KEYS,
  eventBinding,
  formatBinding,
  normalizeBinding,
} from '../shortcuts.js';

const ACCENTS = [
  { value: '#ff0033', label: 'Chroma Rot' },
  { value: '#ff4d00', label: 'Orange' },
  { value: '#ff8f00', label: 'Amber' },
  { value: '#ffd400', label: 'Gelb' },
  { value: '#00c853', label: 'Grün' },
  { value: '#00bfa5', label: 'Türkis' },
  { value: '#00b0ff', label: 'Himmelblau' },
  { value: '#2979ff', label: 'Blau' },
  { value: '#7c4dff', label: 'Violett' },
  { value: '#e91e63', label: 'Pink' },
];

const BROWSERS = [
  { id: 'brave', label: 'Brave' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'chromium', label: 'Chromium' },
  { id: 'firefox', label: 'Firefox' },
  { id: 'edge', label: 'Edge' },
  { id: 'vivaldi', label: 'Vivaldi' },
  { id: 'opera', label: 'Opera' },
];

export async function render(view, params, query, ctx) {
  let cancelled = false;
  view.innerHTML = '';
  const page = h('<div class="page"></div>');
  view.appendChild(page);

  page.appendChild(
    h(`<div class="page-head">
      <div>
        <h1>${icon('gear')} Einstellungen</h1>
        <div class="sub">Passe OpenVideo an deinen Geschmack an</div>
      </div>
      <div class="page-actions"><span class="chip">OpenVideo ${esc(state.appInfo.version || '')}</span></div>
    </div>`)
  );

  const nav = h(`<nav class="settings-nav">
    <a href="#settings-theme" class="active">Darstellung</a>
    <a href="#settings-player">Wiedergabe</a>
    <a href="#settings-download">Downloads</a>
    <a href="#settings-account">Konto</a>
    <a href="#settings-info">Über die App</a>
    <a href="#settings-keys">Tastenkürzel</a>
  </nav>`);
  const body = h('<div class="settings-body"></div>');
  const wrap = h('<div class="settings"></div>');
  wrap.append(nav, body);
  page.appendChild(wrap);

  nav.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = a.getAttribute('href').replace('#', '');
      const el = document.getElementById(target);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      nav.querySelectorAll('a').forEach((x) => x.classList.remove('active'));
      a.classList.add('active');
    });
  });

  /* ------------------------------ helpers ------------------------------ */

  function toggleRow({ label, desc, checked, onChange }) {
    const row = h(`<div class="setting-row">
      <div class="sr-text"><div class="sr-label">${esc(label)}</div>${desc ? `<div class="sr-desc">${esc(desc)}</div>` : ''}</div>
      <div class="sr-control">
        <label class="toggle"><input type="checkbox" ${checked ? 'checked' : ''}><span class="knob"></span></label>
      </div>
    </div>`);
    row.querySelector('input').addEventListener('change', (e) => onChange(e.target.checked));
    return row;
  }

  function selectRow({ label, desc, value, options, onChange }) {
    const row = h(`<div class="setting-row">
      <div class="sr-text"><div class="sr-label">${esc(label)}</div>${desc ? `<div class="sr-desc">${esc(desc)}</div>` : ''}</div>
      <div class="sr-control"><select class="select">${options
        .map((o) => `<option value="${o.value}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`)
        .join('')}</select></div>
    </div>`);
    row.querySelector('select').addEventListener('change', (e) => onChange(e.target.value));
    return row;
  }

  function card({ id, title, iconName, sub, children }) {
    const el = h(`<section class="settings-card" id="${id}">
      <div class="sc-head">
        <h2>${icon(iconName)} ${esc(title)}</h2>
        ${sub ? `<p class="sc-sub">${esc(sub)}</p>` : ''}
      </div>
      <div class="sc-body"></div>
    </section>`);
    const box = el.querySelector('.sc-body');
    for (const child of children) if (child) box.appendChild(child);
    return el;
  }

  /* ------------------------------ theme ------------------------------ */

  const theme = state.settings.theme;
  const swatches = h(`<div class="swatches"></div>`);
  function paintSwatches() {
    swatches.innerHTML = '';
    for (const a of ACCENTS) {
      const active = String(theme.accent).toLowerCase() === a.value.toLowerCase();
      const sw = h(`<button class="swatch ${active ? 'active' : ''}" title="${esc(a.label)}" style="background:${a.value}">${
        active ? `<span class="check">${icon('check')}</span>` : ''
      }</button>`);
      sw.addEventListener('click', async () => {
        theme.accent = a.value;
        await saveSettings({ theme: { accent: a.value } }, { quiet: true });
        paintSwatches();
        toast(`Akzentfarbe: ${a.label}`, 'success', 1400);
      });
      swatches.appendChild(sw);
    }
    const custom = h(`<input type="color" class="color-input" value="${esc(theme.accent)}" title="Eigene Farbe">`);
    custom.addEventListener('input', async (e) => {
      theme.accent = e.target.value;
      await saveSettings({ theme: { accent: e.target.value } }, { quiet: true });
      paintSwatches();
    });
    swatches.appendChild(custom);
  }
  paintSwatches();

  const bgRow = h(`<div class="setting-row">
    <div class="sr-text"><div class="sr-label">Hintergrund</div><div class="sr-desc">Dunkel, hell oder pures Schwarz (AMOLED)</div></div>
    <div class="sr-control"><div class="segmented">
      <button class="seg-btn ${theme.bg === 'dark' ? 'active' : ''}" data-bg="dark">Dunkel</button>
      <button class="seg-btn ${theme.bg === 'light' ? 'active' : ''}" data-bg="light">Hell</button>
      <button class="seg-btn ${theme.bg === 'amoled' ? 'active' : ''}" data-bg="amoled">AMOLED</button>
    </div></div>
  </div>`);
  bgRow.querySelectorAll('[data-bg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      theme.bg = btn.dataset.bg;
      bgRow.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      await saveSettings({ theme: { bg: btn.dataset.bg } }, { quiet: true });
    });
  });

  const radiusValue = h(`<span class="range-value">${theme.radius}px</span>`);
  const radiusRow = h(`<div class="setting-row">
    <div class="sr-text"><div class="sr-label">Eckenradius</div><div class="sr-desc">Rundung von Karten, Player und Dialogen</div></div>
    <div class="sr-control"><div class="range-row"><input type="range" class="styled" min="0" max="24" step="1" value="${theme.radius}">${radiusValue.outerHTML}</div></div>
  </div>`);
  const radiusRange = radiusRow.querySelector('input');
  const radiusLabel = radiusRow.querySelector('.range-value');
  radiusRange.addEventListener('input', async () => {
    radiusLabel.textContent = `${radiusRange.value}px`;
    theme.radius = Number(radiusRange.value);
    await saveSettings({ theme: { radius: theme.radius } }, { quiet: true });
  });

  const densityRow = h(`<div class="setting-row">
    <div class="sr-text"><div class="sr-label">Dichte</div><div class="sr-desc">Abstand der Videokacheln</div></div>
    <div class="sr-control"><div class="segmented">
      <button class="seg-btn ${theme.density !== 'compact' ? 'active' : ''}" data-density="comfortable">Komfortabel</button>
      <button class="seg-btn ${theme.density === 'compact' ? 'active' : ''}" data-density="compact">Kompakt</button>
    </div></div>
  </div>`);
  densityRow.querySelectorAll('[data-density]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      theme.density = btn.dataset.density;
      densityRow.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      await saveSettings({ theme: { density: theme.density } }, { quiet: true });
    });
  });

  const layoutRow = selectRow({
    label: 'YouTube-Theme',
    desc: 'Presets orientieren sich an den verschiedenen Versionen der YouTube-Website/-App und ändern Farben, Struktur, Kacheln und Navigation.',
    value: normalizeLayout(theme.layout),
    options: Object.entries(LAYOUT_PRESETS).map(([value, preset]) => ({ value, label: preset.label })),
    onChange: async (v) => {
      const preset = LAYOUT_PRESETS[v];
      if (!preset) return;
      const patch = {
        layout: v,
        bg: preset.bg,
        accent: preset.accent,
        radius: preset.radius,
        density: preset.density,
      };
      Object.assign(theme, patch);
      await saveSettings({ theme: patch }, { quiet: true });
      paintSwatches();
      syncThemeControls();
      toast(`Theme: ${preset.label}`, 'success', 1600);
    },
  });

  function syncThemeControls() {
    bgRow.querySelectorAll('[data-bg]').forEach((b) => b.classList.toggle('active', b.dataset.bg === theme.bg));
    densityRow.querySelectorAll('[data-density]').forEach((b) => b.classList.toggle('active', b.dataset.density === theme.density));
    if (radiusRange) {
      radiusRange.value = theme.radius;
      if (radiusLabel) radiusLabel.textContent = `${theme.radius}px`;
    }
    const colorInput = swatches.querySelector('.color-input');
    if (colorInput) colorInput.value = theme.accent;
  }

  const themeCard = card({
    id: 'settings-theme',
    title: 'Darstellung',
    iconName: 'palette',
    sub: 'YouTube-Presets, Akzentfarbe, Hintergrund und Player-Buttons',
    children: [
      selectRow({
        label: t('language'),
        desc: t('languageDesc'),
        value: getLanguage(),
        options: LANGUAGES,
        onChange: async (v) => {
          await saveSettings({ language: v }, { quiet: true });
          window.dispatchEvent(new CustomEvent('chroma:rerender'));
        },
      }),
      h('<div class="setting-row stack"><div class="sr-text"><div class="sr-label">Akzentfarbe</div><div class="sr-desc">Wird für Buttons, Fortschritt und Highlights verwendet</div></div></div>'),
      swatches,
      bgRow,
      radiusRow,
      densityRow,
      layoutRow,
      toggleRow({
        label: 'Hover-Vorschau / Thumbnail-Animation',
        desc: 'Videokarten beim Überfahren animieren und Thumbnail-Vorschau rotieren.',
        checked: theme.hoverPreview !== false && theme.cardMotion !== false,
        onChange: async (v) => {
          await saveSettings({ theme: { hoverPreview: v, cardMotion: v } }, { quiet: true });
        },
      }),
      toggleRow({ label: 'Seitenleiste kompakt', desc: 'Navigation als Icon-Leiste anzeigen.', checked: Boolean(theme.compactSidebar), onChange: async (v) => { await saveSettings({ theme: { compactSidebar: v } }, { quiet: true }); } }),
      h('<div style="margin:10px 0 4px;padding:10px 12px;border:1px solid var(--border);background:var(--bg-soft);border-radius:10px"><div style="font-size:15px;font-weight:800;letter-spacing:.2px">Buttons anpassen</div><div class="sr-desc" style="margin-top:4px">Blende einzelne Player-Aktionen ein oder aus.</div></div>'),
      toggleRow({ label: 'Untertitel-Button', desc: '', checked: theme.showCaptionsBtn !== false, onChange: async (v) => { await saveSettings({ theme: { showCaptionsBtn: v } }, { quiet: true }); } }),
      toggleRow({ label: 'Sleep-Timer-Button', desc: '', checked: theme.showSleepBtn !== false, onChange: async (v) => { await saveSettings({ theme: { showSleepBtn: v } }, { quiet: true }); } }),
      toggleRow({ label: 'Miniplayer-Button', desc: '', checked: theme.showMiniBtn !== false, onChange: async (v) => { await saveSettings({ theme: { showMiniBtn: v } }, { quiet: true }); } }),
      toggleRow({ label: 'Kino-Button', desc: '', checked: theme.showTheaterBtn !== false, onChange: async (v) => { await saveSettings({ theme: { showTheaterBtn: v } }, { quiet: true }); } }),
      toggleRow({ label: 'Pop-out-Button', desc: '', checked: theme.showPopoutBtn !== false, onChange: async (v) => { await saveSettings({ theme: { showPopoutBtn: v } }, { quiet: true }); } }),
    ],
  });

  /* ------------------------------ player ------------------------------ */

  const player = state.settings.player;
  const keyChips = h('<div style="display:flex;flex-wrap:wrap;gap:6px"></div>');
  function paintKeyChips() {
    keyChips.innerHTML = SHORTCUT_ACTIONS.map((action) => {
      const value = state.settings.keys?.[action.id] || action.default;
      return `<span class="chip" title="${esc(action.label)}">${esc(formatBinding(value))}</span>`;
    }).join('');
  }
  paintKeyChips();

  const playerCard = card({
    id: 'settings-player',
    title: 'Wiedergabe',
    iconName: 'filmPlay',
    sub: 'Streamqualität, Autoplay und Kinomodus',
    children: [
      selectRow({
        label: 'Maximale Videoqualität',
        desc: 'Höhere Auflösungen benötigen mehr Bandbreite und Leistung',
        value: player.maxHeight,
        options: [
          { value: 0, label: 'Beste verfügbare' },
          { value: 2160, label: '2160p (4K)' },
          { value: 1440, label: '1440p (QHD)' },
          { value: 1080, label: '1080p (Full HD)' },
          { value: 720, label: '720p (HD)' },
          { value: 480, label: '480p' },
          { value: 360, label: '360p' },
        ],
        onChange: (v) => saveSettings({ player: { maxHeight: Number(v) } }, { quiet: true }),
      }),
      toggleRow({
        label: 'Autoplay',
        desc: 'Nach dem Ende automatisch das nächste Video starten',
        checked: Boolean(player.autoplay),
        onChange: (v) => saveSettings({ player: { autoplay: v } }, { quiet: true }),
      }),
      toggleRow({
        label: 'SponsorBlock',
        desc: 'Sponsoring-Segmente automatisch überspringen (Community-Daten)',
        checked: player.sponsorblock !== false,
        onChange: (v) => saveSettings({ player: { sponsorblock: v } }, { quiet: true }),
      }),
      toggleRow({
        label: 'Untertitel standardmäßig aktivieren',
        desc: 'Versucht beim Abspielen automatisch Untertitel einzublenden (wenn VTT verfügbar).',
        checked: Boolean(player.captions),
        onChange: (v) => saveSettings({ player: { captions: v } }, { quiet: true }),
      }),
      selectRow({
        label: 'Standard-Wiedergabemodus',
        desc: 'Normal oder Kino, wenn ein Video geöffnet wird',
        value: player.defaultMode || 'normal',
        options: [
          { value: 'normal', label: 'Normal' },
          { value: 'theater', label: 'Kinomodus' },
        ],
        onChange: (v) => saveSettings({ player: { defaultMode: v } }, { quiet: true }),
      }),
      h(`<div class="setting-row stack">
        <div class="sr-text"><div class="sr-label">Tastenkürzel</div><div class="sr-desc">Aktuelle Belegung (änderbar unter „Tastenkürzel“):</div></div>
      </div>`),
      keyChips,
    ],
  });

  /* ----------------------------- downloads ----------------------------- */

  const dl = state.settings.download;
  const dirValue = h(`<span style="font-family:ui-monospace,monospace;font-size:11.5px;color:var(--text-dim);word-break:break-all">${esc(dl.dir || 'Standardordner')}</span>`);
  const dirRow = h(`<div class="setting-row stack">
    <div class="sr-text"><div class="sr-label">Download-Ordner</div><div class="sr-desc">Videos werden hier gespeichert</div></div>
    <div class="sr-control"></div>
  </div>`);
  dirRow.querySelector('.sr-control').appendChild(dirValue);
  const pickBtn = h(`<button class="btn small outline">${icon('folder')} Ordner wählen</button>`);
  pickBtn.addEventListener('click', async () => {
    const dir = await window.chroma.app.pickFolder();
    if (!dir) return;
    await saveSettings({ download: { dir } }, { quiet: true });
    dl.dir = dir;
    dirValue.textContent = dir;
    toast('Download-Ordner geändert', 'success');
  });
  const openBtn = h(`<button class="btn small ghost">${icon('external')} Öffnen</button>`);
  openBtn.addEventListener('click', () => window.chroma.downloads.openFolder());
  dirRow.querySelector('.sr-control').append(pickBtn, openBtn);

  const downloadCard = card({
    id: 'settings-download',
    title: 'Downloads',
    iconName: 'download',
    sub: 'Offline speichern mit yt-dlp und ffmpeg',
    children: [
      dirRow,
      selectRow({
        label: 'Standardqualität',
        desc: 'Wird beim Herunterladen vorausgewählt',
        value: dl.quality,
        options: [
          { value: '2160', label: '2160p (4K)' },
          { value: '1440', label: '1440p' },
          { value: '1080', label: '1080p' },
          { value: '720', label: '720p' },
          { value: '480', label: '480p' },
          { value: '360', label: '360p' },
          { value: 'audio', label: 'Nur Audio' },
        ],
        onChange: (v) => saveSettings({ download: { quality: v } }, { quiet: true }),
      }),
      selectRow({
        label: 'Audioformat',
        desc: 'Format beim Herunterladen von reiner Audio-Datei',
        value: dl.audioFormat,
        options: [
          { value: 'm4a', label: 'M4A (AAC)' },
          { value: 'mp3', label: 'MP3' },
          { value: 'opus', label: 'Opus' },
          { value: 'flac', label: 'FLAC' },
        ],
        onChange: (v) => saveSettings({ download: { audioFormat: v } }, { quiet: true }),
      }),
      h(`<div class="note-box">${icon('info')} Downloads erfolgen über yt-dlp. Bitte lade nur Inhalte herunter, für die du die nötigen Rechte besitzt.</div>`),
    ],
  });

  /* ------------------------------ account ------------------------------ */

  const accountBody = h('<div style="padding:4px 0"></div>');
  const accountCard = card({
    id: 'settings-account',
    title: 'Konto',
    iconName: 'users',
    sub: 'YouTube-Konto für Abos, Likes und personalisierte Inhalte',
    children: [accountBody],
  });

  function paintAccount() {
    accountBody.innerHTML = '';
    const acc = state.account.account || state.settings.account || {};
    const loggedIn = state.account.loggedIn;
    const box = h(`<div class="account-box">
      <span class="avatar">${
        acc.avatar ? `<img src="${esc(acc.avatar)}" alt="">` : esc(initials(acc.name || acc.email || '?'))
      }</span>
      <div>
        <div class="ab-name">${loggedIn ? esc(acc.name || 'Angemeldet') : 'Nicht angemeldet'}</div>
        <div class="ab-mail">${loggedIn ? esc(acc.email || acc.handle || 'YouTube-Konto') : 'Melde dich an, um alle Funktionen zu nutzen'}</div>
      </div>
      <div class="spacer"></div>
    </div>`);

    const actions = h('<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"></div>');
    if (loggedIn) {
      const refreshBtn = h(`<button class="btn small outline">${icon('history')} Konto aktualisieren</button>`);
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.disabled = true;
        await refreshAccount(true);
        paintAccount();
        toast('Kontostatus aktualisiert', 'success');
      });
      const logoutBtn = h(`<button class="btn small danger">${icon('logout')} Abmelden</button>`);
      logoutBtn.addEventListener('click', () => {
        modal({
          title: 'Abmelden?',
          body: '<p>Die lokal gespeicherten YouTube-Cookies werden gelöscht. Du kannst dich jederzeit wieder anmelden.</p>',
          actions: [
            { label: 'Abbrechen' },
            {
              label: 'Abmelden',
              kind: 'danger',
              onClick: async () => {
                await window.chroma.account.logout();
                await refreshAccount(true);
                paintAccount();
                toast('Abgemeldet', 'info');
              },
            },
          ],
        });
      });
      actions.append(refreshBtn, logoutBtn);
    } else {
      const loginBtn = h(`<button class="btn small accent">${icon('external')} Im Browser anmelden</button>`);
      loginBtn.addEventListener('click', () => document.dispatchEvent(new CustomEvent('chroma:login')));
      actions.appendChild(loginBtn);
    }
    accountBody.appendChild(box);
    accountBody.appendChild(actions);

    if (!loggedIn) {
      accountBody.append(
        h(`<div class="sr-desc" style="color:var(--text-dim);font-size:12px;margin-top:10px;line-height:1.6">
          „Im Browser anmelden“ öffnet ein separates Fenster von Firefox, Brave oder Chrome. Google erlaubt keine Anmeldung in eingebetteten Fenstern; nach der Anmeldung im Browser wird die Sitzung automatisch übernommen.
        </div>`)
      );
    }

    const importTitle = h(`<div class="sr-label" style="margin:20px 0 2px">Cookies aus Browser importieren</div>`);
    const importDesc = h(`<div class="sr-desc" style="color:var(--text-dim);font-size:12px;margin-bottom:10px">Liest die YouTube-Cookies aus deinem angemeldeten Browserprofil. Der Browser sollte dabei geschlossen sein.</div>`);
    const grid = h('<div class="browser-list"></div>');
    for (const b of BROWSERS) {
      const btn = h(`<button class="browser-btn">${icon('link')} ${esc(b.label)}</button>`);
      btn.addEventListener('click', async () => {
        grid.querySelectorAll('button').forEach((x) => (x.disabled = true));
        btn.innerHTML = '<div class="spinner" style="width:14px;height:14px;border-width:2px"></div> Importiere…';
        try {
          const res = await window.chroma.account.importFromBrowser(b.id);
          if (res?.loggedIn) {
            await refreshAccount(true);
            paintAccount();
            toast(`Erfolgreich als ${res.account?.name || 'YouTube-Konto'} angemeldet`, 'success', 4000);
          } else if (res?.ok === false) {
            toast(res.error || 'Import fehlgeschlagen', 'error', 5000);
            grid.querySelectorAll('button').forEach((x) => (x.disabled = false));
            btn.innerHTML = `${icon('link')} ${esc(b.label)}`;
          } else {
            toast(
              'Cookies importiert, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut importieren.',
              'error',
              6500
            );
            grid.querySelectorAll('button').forEach((x) => (x.disabled = false));
            btn.innerHTML = `${icon('link')} ${esc(b.label)}`;
          }
        } catch (err) {
          toast(err.message || 'Import fehlgeschlagen', 'error', 5000);
          grid.querySelectorAll('button').forEach((x) => (x.disabled = false));
          btn.innerHTML = `${icon('link')} ${esc(b.label)}`;
        }
      });
      grid.appendChild(btn);
    }
    accountBody.append(importTitle, importDesc, grid);

    const fileTitle = h(`<div class="sr-label" style="margin:20px 0 2px">Cookies aus Datei oder Zwischenablage</div>`);
    const fileDesc = h(`<div class="sr-desc" style="color:var(--text-dim);font-size:12px;margin-bottom:10px">
      Falls Google die Anmeldung im eingebetteten Fenster blockiert: Melde dich in deinem normalen Browser bei YouTube an und exportiere die Cookies für <b>youtube.com</b> als Netscape-<code>cookies.txt</code> (z.&nbsp;B. mit der Erweiterung „Get cookies.txt LOCALLY“). Du kannst die Datei auswählen oder den Inhalt direkt einfügen.
    </div>`);
    const fileBtn = h(`<button class="btn small outline">${icon('file')} cookies.txt auswählen</button>`);
    fileBtn.addEventListener('click', async () => {
      const before = fileBtn.innerHTML;
      fileBtn.disabled = true;
      fileBtn.innerHTML = '<div class="spinner" style="width:14px;height:14px;border-width:2px"></div> Importiere…';
      try {
        const res = await window.chroma.account.importFile();
        if (res?.cancelled) return;
        if (res?.ok && res.loggedIn) {
          await refreshAccount(true);
          paintAccount();
          toast(`Angemeldet als ${res.account?.name || 'YouTube-Konto'}`, 'success', 4000);
        } else if (res?.ok) {
          toast(
            'Cookies geladen, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut exportieren.',
            'error',
            6500
          );
        } else {
          toast(res?.error || 'Import fehlgeschlagen', 'error', 5000);
        }
      } catch (err) {
        toast(err.message || 'Import fehlgeschlagen', 'error', 5000);
      } finally {
        fileBtn.disabled = false;
        fileBtn.innerHTML = before;
      }
    });

    const pasteBtn = h(`<button class="btn small outline">${icon('link')} Cookies einfügen</button>`);
    pasteBtn.addEventListener('click', () => {
      const m = modal({
        title: 'Cookies einfügen',
        width: '600px',
        body: `<p style="margin:0 0 10px;color:var(--text-dim);font-size:12.5px;line-height:1.6">
          Füge den Inhalt einer <b>cookies.txt</b> ein – oder die komplette Cookie-Zeile aus den Entwicklertools
          (<code>youtube.com</code> → Anwendung → Cookies, z.&nbsp;B. <code>SID=…; SAPISID=…</code>).
        </p>
        <textarea class="cookie-paste" spellcheck="false" placeholder="# Netscape HTTP Cookie File&#10;.youtube.com	TRUE	/	TRUE	0	SID	…"></textarea>`,
        actions: [
          { label: 'Abbrechen' },
          {
            label: 'Importieren',
            kind: 'accent',
            keepOpen: true,
            onClick: async ({ modal: overlay, close }) => {
              const area = overlay.querySelector('.cookie-paste');
              const text = area?.value?.trim();
              if (!text) {
                toast('Bitte zuerst die Cookies einfügen', 'error');
                return false;
              }
              const btn = overlay.querySelector('.modal-actions .accent');
              btn.disabled = true;
              btn.textContent = 'Importiere…';
              try {
                const res = await window.chroma.account.importText(text);
                if (res?.ok && res.loggedIn) {
                  await refreshAccount(true);
                  paintAccount();
                  toast(`Angemeldet als ${res.account?.name || 'YouTube-Konto'}`, 'success', 4000);
                  close();
                  return;
                }
                toast(
                  res?.error ||
                    'Cookies erkannt, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut exportieren.',
                  'error',
                  6500
                );
              } catch (err) {
                toast(err.message || 'Import fehlgeschlagen', 'error', 5000);
              } finally {
                btn.disabled = false;
                btn.textContent = 'Importieren';
              }
              return false;
            },
          },
        ],
      });
      setTimeout(() => m.body.querySelector('.cookie-paste')?.focus(), 120);
    });

    const fileRow = h('<div style="display:flex;gap:8px;flex-wrap:wrap"></div>');
    fileRow.append(fileBtn, pasteBtn);
    accountBody.append(fileTitle, fileDesc, fileRow);

    const note = h(`<div class="note-box" style="margin-top:14px">${icon('info')}
      <span>OpenVideo nutzt deine YouTube-Cookies ausschließlich lokal für InnerTube-Anfragen und yt-dlp. Es werden keine Daten an Dritte gesendet. Alternativ kannst du dich über den Anmelde-Dialog anmelden.</span>
    </div>`);
    accountBody.appendChild(note);
  }
  paintAccount();

  /* ------------------------------- info ------------------------------- */

  const info = state.appInfo;
  const infoCard = card({
    id: 'settings-info',
    title: 'Über die App',
    iconName: 'info',
    sub: 'Version, Speicherorte und Laufzeitumgebung',
    children: [
      (() => {
        const dl = h(`<dl class="info-grid">
          <dt>Version</dt><dd>${esc(info.version || '1.0.0')}</dd>
          <dt>Plattform</dt><dd>${esc(info.platform || 'linux')} · Electron</dd>
          <dt>Benutzerdaten</dt><dd>${esc(info.dataDir || '')}</dd>
          <dt>Download-Ordner</dt><dd>${esc(info.downloadsDir || '')}</dd>
          <dt>Cookie-Datei</dt><dd>${esc(info.cookieFile || 'nicht importiert')}</dd>
          <dt>Cookies aktiv</dt><dd>${info.hasCookies ? 'Ja' : 'Nein'}</dd>
          <dt>ffmpeg</dt><dd>${info.ffmpeg ? 'eingebunden (ffmpeg-static)' : 'nicht gefunden'}</dd>
          <dt>Werbung</dt><dd>Keine – Wiedergabe über lokalen HLS-Proxy</dd>
        </dl>`);
        return dl;
      })(),
      h(`<div style="margin-top:14px;color:var(--text-faint);font-size:11.5px">OpenVideo ist ein inoffizieller YouTube-Client. YouTube ist eine Marke von Google LLC.</div>`),
    ],
  });

  /* ---------------------------- shortcuts ---------------------------- */

  const keysGrid = h('<div style="display:flex;flex-direction:column;gap:2px"></div>');
  const keyButtons = new Map();
  let capturing = null;

  function currentBinding(action) {
    return state.settings.keys?.[action.id] || action.default;
  }

  function stopCapture() {
    document.removeEventListener('keydown', onCaptureKey, true);
    if (capturing) {
      capturing.button.classList.remove('capturing');
      if (capturing.button.textContent === 'Taste drücken…') {
        capturing.button.textContent = formatBinding(currentBinding(capturing.action));
      }
    }
    capturing = null;
  }

  function onCaptureKey(e) {
    if (!capturing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      stopCapture();
      return;
    }
    const binding = eventBinding(e);
    if (!binding) return;
    const keys = { ...(state.settings.keys || {}) };
    const conflict = SHORTCUT_ACTIONS.find(
      (a) => a.id !== capturing.action.id && normalizeBinding(keys[a.id] || a.default) === binding
    );
    if (conflict) {
      toast(`${conflict.label} nutzt ${formatBinding(binding)} bereits`, 'error', 3200);
      return;
    }
    keys[capturing.action.id] = binding;
    state.settings.keys = keys;
    saveSettings({ keys: { [capturing.action.id]: binding } }, { quiet: true });
    capturing.button.textContent = formatBinding(binding);
    paintKeyChips();
    toast(`${capturing.action.label}: ${formatBinding(binding)}`, 'success', 1600);
    stopCapture();
  }

  for (const action of SHORTCUT_ACTIONS) {
    const btn = h(`<button class="chip key-capture" title="Klicken, dann neue Taste drücken (Esc bricht ab)">${esc(formatBinding(currentBinding(action)))}</button>`);
    btn.addEventListener('click', () => {
      if (capturing) stopCapture();
      capturing = { action, button: btn };
      btn.classList.add('capturing');
      btn.textContent = 'Taste drücken…';
      document.addEventListener('keydown', onCaptureKey, true);
    });
    keyButtons.set(action.id, btn);
    keysGrid.appendChild(
      h(`<div class="setting-row" style="padding:8px 0">
        <div class="sr-text"><div class="sr-label">${esc(action.label)}</div></div>
        <div class="sr-control"></div>
      </div>`)
    );
    keysGrid.lastElementChild.querySelector('.sr-control').appendChild(btn);
  }

  const resetKeysBtn = h(`<button class="btn small outline" style="margin-top:12px">${icon('history')} Standardbelegung wiederherstellen</button>`);
  resetKeysBtn.addEventListener('click', async () => {
    stopCapture();
    await saveSettings({ keys: { ...DEFAULT_KEYS } }, { quiet: true });
    for (const action of SHORTCUT_ACTIONS) keyButtons.get(action.id).textContent = formatBinding(action.default);
    paintKeyChips();
    toast('Standardbelegung wiederhergestellt', 'success', 1600);
  });

  const keysCard = card({
    id: 'settings-keys',
    title: 'Tastenkürzel',
    iconName: 'keyboard',
    sub: 'Auf eine Taste klicken und die neue Taste drücken. Esc bricht ab.',
    children: [keysGrid, resetKeysBtn],
  });

  body.append(themeCard, playerCard, downloadCard, accountCard, infoCard, keysCard);

  // Scroll-Spy erst aufbauen, wenn die Sections wirklich im DOM liegen.
  const navLinks = Array.from(nav.querySelectorAll('a'));
  const settingsSections = navLinks
    .map((link) => ({ link, el: document.getElementById(link.getAttribute('href').slice(1)) }))
    .filter((entry) => entry.el);
  let settingsScrollRaf = 0;

  function syncSettingsNav() {
    if (!settingsSections.length) return;
    const viewRect = view.getBoundingClientRect();
    const atBottom = view.scrollTop + view.clientHeight >= view.scrollHeight - 8;
    let active = settingsSections[0];
    if (atBottom) {
      active = settingsSections[settingsSections.length - 1];
    } else {
      for (const entry of settingsSections) {
        if (entry.el.getBoundingClientRect().top - viewRect.top <= 90) active = entry;
      }
    }
    for (const entry of settingsSections) entry.link.classList.toggle('active', entry === active);
  }

  function onSettingsScroll() {
    if (settingsScrollRaf) return;
    settingsScrollRaf = requestAnimationFrame(() => {
      settingsScrollRaf = 0;
      syncSettingsNav();
    });
  }

  view.addEventListener('scroll', onSettingsScroll, { passive: true });
  syncSettingsNav();

  // live refresh if account changes externally
  const onAccount = () => paintAccount();
  window.addEventListener('chroma:account-updated', onAccount);

  return () => {
    cancelled = true;
    stopCapture();
    view.removeEventListener('scroll', onSettingsScroll);
    if (settingsScrollRaf) cancelAnimationFrame(settingsScrollRaf);
    window.removeEventListener('chroma:account-updated', onAccount);
  };
}
