'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog,
  session,
  Menu,
  nativeTheme,
} = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const { JsonStore } = require('./backend/store');
const innertube = require('./backend/innertube');
const ytdlp = require('./backend/ytdlp');
const proxy = require('./backend/proxy');

const IS_DEV = !app.isPackaged;
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DEFAULT_SETTINGS = {
  language: 'de',
  theme: { accent: '#ff0033', bg: 'dark', radius: 12, density: 'comfortable', hoverPreview: true, layout: 'youtube', compactSidebar: false, cardMotion: true, showCaptionsBtn: true, showSleepBtn: true, showMiniBtn: true, showPopoutBtn: true, showTheaterBtn: true },
  feed: { hideAI: false },
  keys: {
    playPause: 'k', seekBack10: 'j', seekForward10: 'l',
    seekBack5: 'arrowleft', seekForward5: 'arrowright',
    volumeUp: 'arrowup', volumeDown: 'arrowdown', mute: 'm',
    fullscreen: 'f', theater: 't', miniplayer: 'i',
    next: 'n', previous: 'p', captions: 'c', search: '/',
  },
  services: { twitchChannel: '', joynUrl: 'https://www.joyn.de/', jellyfinUrl: '' },
  localMedia: { folder: '', items: [] },
  player: {
    maxHeight: 1080,
    autoplay: true,
    volume: 1,
    muted: false,
    speed: 1,
    sponsorblock: true,
    defaultMode: 'normal',
    quality: 'auto',
    captions: false,
    captionLang: 'de',
  },
  sponsorblock: { disabledChannels: [] },
  download: { dir: '', quality: '1080', audioFormat: 'm4a' },
  account: { browser: 'brave', name: '', email: '', avatar: '', handle: '' },
  window: { width: 1440, height: 900, maximized: false },
  sidebar: 'expanded',
};

const NATIVE_TEXT = {
  de: {
    invalidCookies: 'Keine gültigen YouTube-Cookies gefunden. Erwartet wird eine Netscape-cookies.txt, ein JSON-Export oder die Cookie-Zeile (z. B. „SID=…; SAPISID=…“).',
    noBrowser: 'Kein unterstützter Browser gefunden. Bitte Firefox, Brave, Chrome oder Chromium installieren – oder die Cookies als cookies.txt importieren.',
    noStream: 'Kein abspielbarer Stream gefunden',
    chooseDownloadFolder: 'Download-Ordner wählen',
    chooseMediaFolder: 'Medienordner wählen',
    chooseM3u: 'M3U-Playlist wählen',
    chooseCookies: 'Cookies-Datei auswählen',
  },
  en: {
    invalidCookies: 'No valid YouTube cookies found. Expected a Netscape cookies.txt, a JSON export, or the cookie line (e.g. “SID=…; SAPISID=…”).',
    noBrowser: 'No supported browser found. Please install Firefox, Brave, Chrome or Chromium – or import the cookies as cookies.txt.',
    noStream: 'No playable stream found',
    chooseDownloadFolder: 'Choose download folder',
    chooseMediaFolder: 'Choose media folder',
    chooseM3u: 'Choose M3U playlist',
    chooseCookies: 'Choose cookies file',
  },
};

function nativeT(key) {
  const lang = stores.settings?.get()?.language === 'en' ? 'en' : 'de';
  return NATIVE_TEXT[lang]?.[key] || NATIVE_TEXT.de[key] || key;
}

const DEFAULT_QUEUE = { items: [], index: 0, repeat: 'off', shuffle: false };

let mainWindow = null;
let popoutWindow = null;
let proxyCtl = null;
let stores = {};
let downloadCounter = 0;
const activeDownloads = new Map();
const videoDataCache = new Map();

const statsCache = new Map();

function userDataFile(name) {
  return path.join(app.getPath('userData'), name);
}

function initStores() {
  stores.settings = new JsonStore(app.getPath('userData'), 'settings.json', DEFAULT_SETTINGS);
  stores.queue = new JsonStore(app.getPath('userData'), 'queue.json', DEFAULT_QUEUE);
  stores.history = new JsonStore(app.getPath('userData'), 'history.json', []);
  stores.downloads = new JsonStore(app.getPath('userData'), 'downloads.json', []);

  // mark interrupted downloads
  const downloads = stores.downloads.get();
  let changed = false;
  for (const d of downloads) {
    if (d.status === 'downloading' || d.status === 'starting') {
      d.status = 'interrupted';
      changed = true;
    }
  }
  if (changed) stores.downloads.save();

  if (!stores.settings.get().download.dir) {
    const dir = path.join(app.getPath('videos'), 'OpenVideo');
    stores.settings.patch({ download: { ...stores.settings.get().download, dir } });
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      /* ignore */
    }
  }

  const cookieFile = userDataFile('cookies.txt');
  innertube.loadCookies(fs.existsSync(cookieFile) ? cookieFile : null);
}

function settings() {
  return stores.settings.get();
}

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

/* ------------------------------------------------------------------ */
/* Windows                                                             */
/* ------------------------------------------------------------------ */

function windowState() {
  const w = stores.settings.get().window || {};
  const bounds = { width: 1440, height: 900, ...w };
  const displays = require('electron').screen.getAllDisplays();
  const visible = displays.some(
    (d) =>
      bounds.x === undefined ||
      (bounds.x < d.bounds.x + d.bounds.width && bounds.x + bounds.width > d.bounds.x &&
        bounds.y < d.bounds.y + d.bounds.height && bounds.y + bounds.height > d.bounds.y)
  );
  if (!visible) {
    delete bounds.x;
    delete bounds.y;
  }
  return bounds;
}

function createMainWindow() {
  const state = windowState();
  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 920,
    minHeight: 560,
    show: false,
    frame: false,
    backgroundColor: '#0f0f0f',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  if (state.maximized) mainWindow.maximize();
  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.on('maximize', () => send('win:state', { maximized: true }));
  mainWindow.on('unmaximize', () => send('win:state', { maximized: false }));

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const maximized = mainWindow.isMaximized();
    const b = maximized ? stores.settings.get().window : mainWindow.getBounds();
    stores.settings.patch({
      window: {
        width: b.width,
        height: b.height,
        x: b.x,
        y: b.y,
        maximized,
      },
    });
  };
  mainWindow.on('resize', debounce(saveBounds, 500));
  mainWindow.on('move', debounce(saveBounds, 500));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

function debounce(fn, ms) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/* ------------------------------------------------------------------ */
/* Login window                                                        */
/* ------------------------------------------------------------------ */

function netscapeFromCookies(cookieList) {
  const lines = ['# Netscape HTTP Cookie File', '# exported by OpenVideo', ''];
  for (const c of cookieList) {
    const domain = c.domain || '';
    if (!/youtube\.com|google\.com|youtu\.be/.test(domain)) continue;
    const prefix = c.httpOnly ? '#HttpOnly_' : '';
    const expiry = c.expirationDate ? Math.floor(c.expirationDate) : 0;
    lines.push(
      [prefix + domain, c.hostOnly ? 'FALSE' : 'TRUE', c.path || '/', c.secure ? 'TRUE' : 'FALSE', expiry, c.name, c.value].join('\t')
    );
  }
  return lines.join('\n') + '\n';
}

async function harvestLoginCookies(loginSession) {
  const all = await loginSession.cookies.get({});
  const text = netscapeFromCookies(all);
  const file = userDataFile('cookies.txt');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  innertube.loadCookies(file);
  const status = await innertube.accountStatus({ force: true });
  return status;
}

const AUTH_COOKIE = /(?:^|\t)(?:SID|HSID|SSID|APISID|SAPISID|__Secure-[13]PSID|__Secure-[13]PAPISID)\t/m;

// Accepts Netscape cookies.txt, a JSON cookie export or a raw "Cookie:" header.
function normalizeCookieText(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  if (
    /^# Netscape HTTP Cookie File|^#HttpOnly_/m.test(raw) ||
    /^#?HttpOnly_?\.?youtube\.com\t|^\.?youtube\.com\t|\t\.youtube\.com\t/im.test(raw)
  ) {
    const body = raw.startsWith('# Netscape') ? raw : '# Netscape HTTP Cookie File\n' + raw;
    return AUTH_COOKIE.test(body) ? body.replace(/\r\n/g, '\n') + '\n' : null;
  }

  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr) && arr.length) {
      const lines = ['# Netscape HTTP Cookie File', ''];
      for (const c of arr) {
        if (!c || !c.name || !/youtube\.com|google\.com/.test(c.domain || '')) continue;
        lines.push(
          [
            (c.httpOnly ? '#HttpOnly_' : '') + (c.domain || '.youtube.com'),
            c.hostOnly ? 'FALSE' : 'TRUE',
            c.path || '/',
            c.secure ? 'TRUE' : 'FALSE',
            c.expirationDate ? Math.floor(c.expirationDate) : 0,
            c.name,
            c.value ?? '',
          ].join('\t')
        );
      }
      const text = lines.join('\n') + '\n';
      return AUTH_COOKIE.test(text) ? text : null;
    }
  } catch {
    // not JSON – try raw header below
  }

  const pairs = raw
    .replace(/^cookie:\s*/i, '')
    .split(/;\s*/)
    .map((part) => {
      const i = part.indexOf('=');
      return i > 0 ? [part.slice(0, i).trim(), part.slice(i + 1).trim()] : null;
    })
    .filter((p) => p && /^[A-Za-z0-9_.-]+$/.test(p[0]));
  if (!pairs.length || !pairs.some(([name]) => /SID|SAPISID|APISID/.test(name))) return null;

  const lines = ['# Netscape HTTP Cookie File', ''];
  for (const [name, value] of pairs) {
    lines.push(['.youtube.com', 'TRUE', '/', 'TRUE', 0, name, value].join('\t'));
  }
  return lines.join('\n') + '\n';
}

async function applyCookieText(input) {
  const text = normalizeCookieText(input);
  if (!text) {
    return {
      ok: false,
      error:
        nativeT('invalidCookies'),
    };
  }
  const outFile = userDataFile('cookies.txt');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, text);
  innertube.loadCookies(outFile);
  const status = await innertube.accountStatus({ force: true });
  if (status.loggedIn && status.account) {
    stores.settings.patch({
      account: {
        ...settings().account,
        browser: 'datei',
        name: status.account.name || '',
        email: status.account.email || '',
        avatar: status.account.avatar || '',
        handle: status.account.handle || '',
      },
    });
  }
  return { ok: true, ...status };
}

/* ------------------------------------------------------------------ */
/* Login via real browser window                                       */
/* ------------------------------------------------------------------ */

// Google's OAuth policy (developers.google.com/identity/protocols/oauth2/policies#browsers)
// forbids sign-in inside embedded user agents such as Electron's BrowserWindow.
// Desktop apps must use the system browser instead. OpenVideo therefore starts a
// separate window of an installed browser with a dedicated profile and imports the
// resulting YouTube session afterwards.

const LOGIN_BROWSERS = [
  {
    id: 'brave',
    label: 'Brave',
    bins: ['brave-browser', 'brave-browser-stable', 'brave'],
    args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  {
    id: 'chrome',
    label: 'Google Chrome',
    bins: ['google-chrome-stable', 'google-chrome'],
    args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  {
    id: 'chromium',
    label: 'Chromium',
    bins: ['chromium', 'chromium-browser'],
    args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  {
    id: 'vivaldi',
    label: 'Vivaldi',
    bins: ['vivaldi-stable', 'vivaldi'],
    args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  {
    id: 'edge',
    label: 'Microsoft Edge',
    bins: ['microsoft-edge-stable', 'microsoft-edge'],
    args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  {
    id: 'firefox',
    label: 'Firefox',
    bins: ['firefox', 'firefox-esr'],
    args: (dir, url) => ['--profile', dir, '--no-remote', '--new-instance', url],
  },
];

let browserLogin = null;

function whichBinary(names) {
  const dirs = [
    ...(process.env.PATH || '').split(path.delimiter),
    '/usr/local/bin',
    '/usr/bin',
    '/snap/bin',
    '/var/lib/flatpak/exports/bin',
  ];
  for (const name of names) {
    for (const dir of dirs) {
      if (!dir) continue;
      const full = path.join(dir, name);
      try {
        const st = fs.statSync(full);
        if (st.isFile() && st.mode & 0o111) return full;
      } catch {
        // keep looking
      }
    }
  }
  return null;
}

function prepareLoginProfile(browser, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (browser.id !== 'firefox') return;
  const userJs = path.join(dir, 'user.js');
  if (fs.existsSync(userJs)) return;
  fs.writeFileSync(
    userJs,
    [
      'user_pref("browser.shell.checkDefaultBrowser", false);',
      'user_pref("browser.startup.homepage_override.mstone", "ignore");',
      'user_pref("browser.aboutwelcome.enabled", false);',
      'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
      'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
      'user_pref("signon.rememberSignons", false);',
      '',
    ].join('\n')
  );
}

function importBrowserLoginCookies(browser, profile) {
  return new Promise((resolve, reject) => {
    const tmpFile = userDataFile('cookies-login.tmp.txt');
    const prevFile = innertube.getCookieFile();
    ytdlp
      .exportCookies({ browser: browser.id, profile, outFile: tmpFile })
      .then(async () => {
        innertube.loadCookies(tmpFile);
        const status = await innertube.accountStatus({ force: true });
        if (status.loggedIn && status.account) {
          const outFile = userDataFile('cookies.txt');
          fs.mkdirSync(path.dirname(outFile), { recursive: true });
          fs.copyFileSync(tmpFile, outFile);
          innertube.loadCookies(outFile);
          stores.settings.patch({
            account: {
              ...settings().account,
              browser: browser.id,
              name: status.account.name || '',
              email: status.account.email || '',
              avatar: status.account.avatar || '',
              handle: status.account.handle || '',
            },
          });
          fs.rmSync(tmpFile, { force: true });
          resolve({ loggedIn: true, ...status });
          return;
        }
        fs.rmSync(tmpFile, { force: true });
        innertube.loadCookies(prevFile && fs.existsSync(prevFile) ? prevFile : null);
        resolve({ loggedIn: false, reason: 'session-invalid' });
      })
      .catch((err) => {
        fs.rmSync(tmpFile, { force: true });
        innertube.loadCookies(prevFile && fs.existsSync(prevFile) ? prevFile : null);
        if (/keine youtube-cookies|could not find .*cookies database|no cookies/i.test(err.message || '')) {
          resolve({ loggedIn: false, reason: 'not-authenticated' });
          return;
        }
        reject(err);
      });
  });
}

function openBrowserLogin() {
  if (browserLogin) {
    return { opened: true, already: true, browser: browserLogin.browser.label };
  }
  let picked = null;
  for (const browser of LOGIN_BROWSERS) {
    const bin = whichBinary(browser.bins);
    if (bin) {
      picked = { browser, bin };
      break;
    }
  }
  if (!picked) {
    return {
      opened: false,
      error:
        nativeT('noBrowser'),
    };
  }
  const profile =
    picked.bin.startsWith('/snap/')
      ? path.join(os.homedir(), 'OpenVideoLogin', picked.browser.id)
      : path.join(app.getPath('userData'), 'login-profile', picked.browser.id);
  try {
    prepareLoginProfile(picked.browser, profile);
  } catch (err) {
    return { opened: false, error: `Profilordner konnte nicht angelegt werden: ${err.message}` };
  }
  const url =
    'https://accounts.google.com/ServiceLogin?hl=de&continue=https%3A%2F%2Fwww.youtube.com%2F';
  let child;
  try {
    child = spawn(picked.bin, picked.browser.args(profile, url), {
      stdio: 'ignore',
      detached: false,
    });
  } catch (err) {
    return { opened: false, error: err.message };
  }
  const info = { browser: picked.browser, bin: picked.bin, profile, child };
  browserLogin = info;
  send('account:loginBrowser', { status: 'opened', browser: picked.browser.label });
  child.on('error', (err) => {
    if (browserLogin === info) browserLogin = null;
    send('account:loginBrowser', {
      status: 'error',
      browser: picked.browser.label,
      error: err.message,
    });
  });
  child.on('exit', async () => {
    if (browserLogin !== info) return;
    send('account:loginBrowser', { status: 'importing', browser: picked.browser.label });
    // Give the browser a moment to flush its cookie database.
    await new Promise((r) => setTimeout(r, 900));
    try {
      const res = await importBrowserLoginCookies(picked.browser, profile);
      if (res.loggedIn) {
        send('account:loginBrowser', {
          status: 'done',
          browser: picked.browser.label,
          account: res.account,
        });
      } else {
        send('account:loginBrowser', {
          status: 'not-logged-in',
          browser: picked.browser.label,
          reason: res.reason,
        });
      }
    } catch (err) {
      send('account:loginBrowser', {
        status: 'error',
        browser: picked.browser.label,
        error: err.message,
      });
    } finally {
      if (browserLogin === info) browserLogin = null;
    }
  });
  return { opened: true, browser: picked.browser.label };
}

async function openLoginWindow() {
  if (popoutWindow) {
    popoutWindow.focus();
  }
  const partition = 'persist:openvideo-login';
  const loginSession = session.fromPartition(partition);
  loginSession.setUserAgent(UA);
  const win = new BrowserWindow({
    width: 520,
    height: 720,
    parent: mainWindow || undefined,
    modal: false,
    show: false,
    autoHideMenuBar: true,
    title: 'Bei YouTube anmelden',
    backgroundColor: '#202124',
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setUserAgent(UA);
  win.once('ready-to-show', () => win.show());
  win.loadURL('https://accounts.google.com/ServiceLogin?hl=de&continue=https%3A%2F%2Fwww.youtube.com%2F');
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/google\.com|youtube\.com/.test(url)) {
      win.loadURL(url);
    } else if (/^https?:/.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  let finished = false;
  let timer;
  const check = async () => {
    if (finished || win.isDestroyed()) return;
    try {
      if (/accounts\.google\.com/.test(win.webContents.getURL())) {
        const blocked = await win.webContents
          .executeJavaScript(
            `/unter Umständen nicht sicher|may not be secure|Verwenden Sie einen anderen Browser|Use a different browser/i.test(document.body?.innerText || '')`,
            true
          )
          .catch(() => false);
        if (blocked) {
          finished = true;
          clearInterval(timer);
          if (!win.isDestroyed()) win.close();
          send('account:loginBlocked', {});
          return;
        }
      }
      const status = await harvestLoginCookies(loginSession);
      if (status.loggedIn) {
        finished = true;
        const account = status.account || {};
        stores.settings.patch({
          account: {
            ...settings().account,
            name: account.name || '',
            email: account.email || '',
            avatar: account.avatar || '',
            handle: account.handle || '',
          },
        });
        send('account:changed', { loggedIn: true, account: status.account });
        setTimeout(() => {
          if (!win.isDestroyed()) win.close();
        }, 1200);
      }
    } catch (err) {
      // ignore, retry
    }
  };
  timer = setInterval(check, 3500);
  win.on('closed', () => clearInterval(timer));
  win.webContents.on('did-navigate', () => setTimeout(check, 1500));
  win.webContents.on('did-navigate-in-page', () => setTimeout(check, 1500));
  setTimeout(check, 4000);

  return { opened: true };
}

function openPopout(params = {}) {
  if (popoutWindow && !popoutWindow.isDestroyed()) {
    popoutWindow.focus();
    return { existing: true };
  }
  const query = new URLSearchParams({
    videoId: params.videoId || '',
    time: String(params.time || 0),
    master: params.master || '',
    src: params.src || '',
    kind: params.kind || 'hls',
    title: params.title || '',
    channel: params.channel || '',
    avatar: params.avatar || '',
    duration: String(params.duration || 0),
    muted: params.muted ? '1' : '0',
    volume: String(params.volume ?? 1),
    speed: String(params.speed ?? 1),
    pin: params.alwaysOnTop === false ? '0' : '1',
  });
  const win = new BrowserWindow({
    width: 640,
    height: 400,
    minWidth: 320,
    minHeight: 200,
    frame: false,
    show: false,
    alwaysOnTop: params.alwaysOnTop !== false,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  popoutWindow = win;
  win.loadURL(`file://${path.join(__dirname, 'src', 'popout.html')}?${query.toString()}`);
  win.once('ready-to-show', () => win.show());
  win.showInactive();
  win.setAlwaysOnTop(params.alwaysOnTop !== false, 'floating');
  win.on('closed', () => {
    const last = lastPopoutState;
    popoutWindow = null;
    send('popout:closed', {
      time: last?.time || params.time || 0,
      playing: last?.playing ?? true,
      videoId: params.videoId,
    });
    lastPopoutState = null;
  });
  return { opened: true };
}

let lastPopoutState = null;

/* ------------------------------------------------------------------ */
/* Downloads                                                           */
/* ------------------------------------------------------------------ */

function downloadList() {
  return stores.downloads.get();
}

function upsertDownload(item) {
  const list = stores.downloads.get();
  const idx = list.findIndex((d) => d.id === item.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...item };
  else list.unshift(item);
  stores.downloads.set(list.slice(0, 200));
}

function startDownload(payload) {
  const s = settings();
  const dir = payload.dir || s.download.dir;
  const quality = payload.quality || s.download.quality;
  const audioFormat = payload.audioFormat || s.download.audioFormat;
  const id = `dl_${Date.now()}_${downloadCounter++}`;
  const initial = {
    id,
    videoId: payload.videoId,
    title: payload.title || payload.videoId,
    thumbnail: payload.thumbnail || '',
    channel: payload.channel || '',
    quality,
    audioFormat: quality === 'audio' ? audioFormat : '',
    status: 'starting',
    progress: 0,
    speed: '',
    eta: '',
    path: '',
    size: 0,
    error: '',
    startedAt: Date.now(),
    dir,
  };
  upsertDownload(initial);
  send('download:update', initial);

  const handle = ytdlp.startDownload(
    {
      id,
      videoId: payload.videoId,
      quality,
      audioFormat,
      dir,
      cookieFile: innertube.getCookieFile(),
      title: payload.title,
      thumbnail: payload.thumbnail,
    },
    {
      onProgress: (p) => {
        const item = { ...initial, ...p, status: 'downloading' };
        activeDownloads.set(id, { ...item, cancel: handle.cancel });
        upsertDownload(item);
        send('download:update', item);
      },
      onDone: (d) => {
        activeDownloads.delete(id);
        const item = { ...initial, ...d };
        upsertDownload(item);
        send('download:update', item);
      },
      onError: (e) => {
        activeDownloads.delete(id);
        const item = { ...initial, status: 'error', error: e.error, progress: 0 };
        upsertDownload(item);
        send('download:update', item);
      },
    }
  );
  activeDownloads.set(id, { ...initial, cancel: handle.cancel });
  handle.promise?.catch(() => {
    /* errors are reported through onError */
  });
  return { id };
}

/* ------------------------------------------------------------------ */
/* Video data                                                          */
/* ------------------------------------------------------------------ */

async function fetchStats(videoId) {
  const s = settings();
  const now = Date.now();
  const cached = statsCache.get(videoId);
  if (cached && now - cached.at < 10 * 60_000) return cached.data;

  const jobs = {
    dislike: fetch(`https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    sponsor:
      s.player.sponsorblock === false
        ? Promise.resolve([])
        : fetch(
            `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(
              JSON.stringify(['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'music_offtopic'])
            )}`,
            { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }
          )
            .then((r) => (r.ok ? r.json() : []))
            .catch(() => []),
  };
  const [dislike, sponsor] = await Promise.all([jobs.dislike, jobs.sponsor]);
  const data = { dislike, sponsor: Array.isArray(sponsor) ? sponsor : [] };
  statsCache.set(videoId, { at: now, data });
  return data;
}

async function getVideoInfo(videoId) {
  const s = settings();
  const cacheKey = videoId;
  const cached = videoDataCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.data;

  // Fast path: info + stats in parallel. Avoid extra videoNext fetch (watch view already loads it).
  const [info, stats] = await Promise.all([
    ytdlp.info(videoId, { cookieFile: innertube.getCookieFile() }),
    fetchStats(videoId),
  ]);
  const dislike = stats.dislike || null;
  const data = {
    ...info,
    channelAvatar: info.channelAvatar || '',
    stream: undefined,
    dislikes: dislike
      ? {
          count: Number(dislike.dislikes) || 0,
          likes: Number(dislike.likes) || 0,
          views: Number(dislike.viewCount) || 0,
          rating: Number(dislike.rating) || 0,
          deleted: Boolean(dislike.deleted),
        }
      : null,
    sponsorSegments: stats.sponsor || [],
  };
  delete data.stream;
  videoDataCache.set(cacheKey, { at: Date.now(), data });
  return data;
}

async function getStream(videoId) {
  const s = settings();
  const info = await ytdlp.info(videoId, { cookieFile: innertube.getCookieFile() });
  const maxHeight = Number(s.player.maxHeight) || 0;

  let variants = info.stream.variants;
  if (maxHeight > 0) variants = variants.filter((v) => v.height <= maxHeight);
  if (!variants.length) variants = info.stream.variants;

  if (info.stream.kind === 'hls' && variants.length) {
    const sid = proxyCtl.createSession({
      variants,
      audio: info.stream.audio,
      duration: info.duration,
    });
    return {
      kind: 'hls',
      masterUrl: `${proxyCtl.origin}/hls/${sid}/master.m3u8`,
      heights: variants.map((v) => v.height),
      isLive: info.isLive,
      duration: info.duration,
    };
  }
  const progressive = (info.stream.progressive || []).filter(
    (p) => !maxHeight || p.height <= maxHeight
  );
  const chosen = progressive[0] || info.stream.progressive?.[0];
  if (chosen) {
    return {
      kind: 'progressive',
      src: chosen.url,
      heights: [chosen.height],
      isLive: info.isLive,
      duration: info.duration,
    };
  }
  throw new Error(nativeT('noStream'));
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('settings:get', () => settings());
  ipcMain.handle('settings:set', (e, patch) => {
    const next = stores.settings.patch(patch || {});
    return next;
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    dataDir: app.getPath('userData'),
    videosDir: app.getPath('videos'),
    downloadsDir: settings().download.dir,
    defaultDownloadsDir: path.join(app.getPath('videos'), 'OpenVideo'),
    cookieFile: innertube.getCookieFile(),
    hasCookies: innertube.hasCookies(),
    ffmpeg: Boolean(ytdlp.ffmpegPath),
  }));

  ipcMain.handle('win:minimize', () => mainWindow?.minimize());
  ipcMain.handle('win:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('win:close', () => mainWindow?.close());
  ipcMain.handle('win:isMaximized', () => Boolean(mainWindow?.isMaximized()));

  ipcMain.handle('shell:openExternal', (e, url) => {
    if (/^https?:/.test(url)) return shell.openExternal(url);
    return null;
  });
  ipcMain.handle('shell:showItem', (e, file) => {
    if (file && fs.existsSync(file)) shell.showItemInFolder(file);
  });
  ipcMain.handle('shell:openPath', (e, file) => {
    if (file) return shell.openPath(file);
    return null;
  });
  ipcMain.handle('dialog:pickFolder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      title: nativeT('chooseDownloadFolder'),
    });
    return res.canceled ? null : res.filePaths[0];
  });

  ipcMain.handle('media:pickFolder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: nativeT('chooseMediaFolder'),
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const folder = res.filePaths[0];
    const exts = new Set(['.mp4','.mkv','.webm','.mov','.mp3','.m4a','.flac','.wav','.ogg','.m3u','.m3u8']);
    const items = [];
    const walkDir = (dir, depth=0) => {
      if (depth > 2) return;
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const ent of entries) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walkDir(full, depth+1);
        else if (exts.has(path.extname(ent.name).toLowerCase())) {
          items.push({ name: ent.name, title: ent.name.replace(/\.[^.]+$/, ''), path: full });
          if (items.length >= 500) return;
        }
      }
    };
    walkDir(folder);
    return { folder, items };
  });

  ipcMain.handle('media:pickM3U', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      title: nativeT('chooseM3u'),
      filters: [{ name: 'Playlist', extensions: ['m3u','m3u8','txt'] }, { name: 'Alle Dateien', extensions: ['*'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    const content = fs.readFileSync(file, 'utf8');
    return { file, content };
  });

  ipcMain.handle('home:get', (e, opts) => innertube.home(opts || {}));
  ipcMain.handle('search:query', (e, opts) => innertube.search(opts || {}));
  ipcMain.handle('search:suggest', (e, q) => innertube.suggest(q));
  ipcMain.handle('channel:get', (e, opts) => innertube.channel(opts || {}));
  ipcMain.handle('video:next', (e, videoId) => innertube.videoNext(videoId));
  ipcMain.handle('video:info', (e, videoId) => getVideoInfo(videoId));
  ipcMain.handle('video:stream', (e, videoId) => getStream(videoId));
  ipcMain.handle('comments:get', (e, opts) => innertube.comments(opts || {}));
  ipcMain.handle('subscriptions:get', (e, opts) => innertube.subscriptions(opts || {}));
  ipcMain.handle('youtube-history:get', (e, opts) => innertube.history(opts || {}));
  ipcMain.handle('playlists:get', () => innertube.playlists());
  ipcMain.handle('playlist:get', (e, opts) => innertube.playlist(opts || {}));
  ipcMain.handle('like', (e, opts) => innertube.like(opts || {}));
  ipcMain.handle('subscribe', (e, opts) => innertube.subscribe(opts || {}));

  ipcMain.handle('account:status', async (e, opts) => {
    const st = await innertube.accountStatus(opts || {});
    if (st.loggedIn && st.account) {
      stores.settings.patch({
        account: {
          ...settings().account,
          name: st.account.name || settings().account.name,
          email: st.account.email || settings().account.email,
          avatar: st.account.avatar || settings().account.avatar,
          handle: st.account.handle || settings().account.handle,
        },
      });
    }
    return st;
  });
  ipcMain.handle('account:import', async (e, { browser }) => {
    const outFile = userDataFile('cookies.txt');
    try {
      const res = await ytdlp.exportCookies({ browser, outFile });
      innertube.loadCookies(outFile);
      const status = await innertube.accountStatus({ force: true });
      if (status.loggedIn && status.account) {
        stores.settings.patch({
          account: {
            ...settings().account,
            browser,
            name: status.account.name || '',
            email: status.account.email || '',
            avatar: status.account.avatar || '',
            handle: status.account.handle || '',
          },
        });
      } else {
        stores.settings.patch({ account: { ...settings().account, browser } });
      }
      return { ...res, loggedIn: status.loggedIn, account: status.account };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('account:importFile', async () => {
    try {
      const pick = await dialog.showOpenDialog(mainWindow, {
        title: nativeT('chooseCookies'),
        properties: ['openFile'],
        filters: [
          { name: 'Cookies (txt / json)', extensions: ['txt', 'json'] },
          { name: 'Alle Dateien', extensions: ['*'] },
        ],
      });
      if (pick.canceled || !pick.filePaths[0]) return { ok: false, cancelled: true };
      const text = fs.readFileSync(pick.filePaths[0], 'utf8');
      return await applyCookieText(text);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('account:importText', async (e, text) => {
    try {
      return await applyCookieText(text);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('account:loginWindow', () => openLoginWindow());
  ipcMain.handle('account:loginBrowser', () => {
    try {
      return openBrowserLogin();
    } catch (err) {
      return { opened: false, error: err.message };
    }
  });
  ipcMain.handle('account:logout', async () => {
    const file = userDataFile('cookies.txt');
    try {
      fs.unlinkSync(file);
    } catch {
      /* ignore */
    }
    try {
      await session.fromPartition('persist:openvideo-login').clearStorageData();
    } catch {
      /* ignore */
    }
    innertube.loadCookies(null);
    stores.settings.patch({ account: { ...settings().account, name: '', email: '', avatar: '', handle: '' } });
    return { loggedIn: false };
  });

  ipcMain.handle('queue:get', () => stores.queue.get());
  ipcMain.handle('queue:set', (e, value) => stores.queue.set(value));

  ipcMain.handle('history:get', () => stores.history.get());
  ipcMain.handle('history:add', (e, item) => {
    if (!item?.id) return stores.history.get();
    const list = stores.history.get().filter((x) => x.id !== item.id);
    list.unshift({ ...item, watchedAt: Date.now() });
    stores.history.set(list.slice(0, 300));
    return stores.history.get();
  });
  ipcMain.handle('history:update', (e, { id, position }) => {
    const list = stores.history.get();
    const it = list.find((x) => x.id === id);
    if (it) {
      it.position = position;
      it.watchedAt = Date.now();
      stores.history.save();
    }
    return true;
  });
  ipcMain.handle('history:remove', (e, id) => {
    stores.history.set(stores.history.get().filter((x) => x.id !== id));
    return stores.history.get();
  });
  ipcMain.handle('history:clear', () => {
    stores.history.set([]);
    return [];
  });

  ipcMain.handle('downloads:list', () => downloadList());
  ipcMain.handle('downloads:start', (e, payload) => startDownload(payload || {}));
  ipcMain.handle('downloads:cancel', (e, id) => {
    const active = activeDownloads.get(id);
    if (active?.cancel) active.cancel();
    const list = stores.downloads.get();
    const item = list.find((d) => d.id === id);
    if (item) {
      item.status = 'cancelled';
      stores.downloads.save();
      send('download:update', item);
    }
    return true;
  });
  ipcMain.handle('downloads:remove', (e, { id, deleteFile }) => {
    const list = stores.downloads.get();
    const item = list.find((d) => d.id === id);
    if (item && deleteFile && item.path) {
      try {
        fs.unlinkSync(item.path);
      } catch {
        /* ignore */
      }
    }
    stores.downloads.set(list.filter((d) => d.id !== id));
    return stores.downloads.get();
  });
  ipcMain.handle('downloads:openFolder', () => {
    const dir = settings().download.dir;
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });

  ipcMain.handle('popout:open', (e, params) => openPopout(params || {}));
  ipcMain.handle('popout:close', () => popoutWindow?.close());
  ipcMain.handle('popout:pin', (e, pin) => {
    if (popoutWindow && !popoutWindow.isDestroyed()) {
      popoutWindow.setAlwaysOnTop(Boolean(pin), 'floating');
    }
    return Boolean(pin);
  });
  ipcMain.handle('popout:minimize', () => popoutWindow?.minimize());
  ipcMain.on('popout:time', (e, payload) => {
    lastPopoutState = payload;
    send('popout:sync', payload);
  });

  ipcMain.handle('theme:windowColor', (e, color) => {
    if (mainWindow && typeof color === 'string') mainWindow.setBackgroundColor(color);
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* App lifecycle                                                       */
/* ------------------------------------------------------------------ */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    nativeTheme.themeSource = 'dark';
    initStores();
    proxyCtl = await proxy.start();
    registerIpc();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    for (const st of Object.values(stores)) st?.flush?.();
    for (const d of activeDownloads.values()) d.cancel?.();
    proxyCtl?.server?.close();
  });
}
