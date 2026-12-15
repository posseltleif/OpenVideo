import { icon } from './icons.js';
import { secondsToTime } from './util.js';
import { DEFAULT_KEYS, getActionForKey } from './shortcuts.js';
import { setLanguage, initI18nDom, applyStaticTranslations } from './i18n.js';

let keys = { ...DEFAULT_KEYS };
initI18nDom();
window.chroma?.settings
  ?.get()
  .then((saved) => {
    if (saved?.keys) keys = { ...DEFAULT_KEYS, ...saved.keys };
    setLanguage(saved?.language || 'de');
    applyStaticTranslations();
  })
  .catch(() => {});

const q = new URLSearchParams(location.search);
const videoId = q.get('videoId') || '';
const master = q.get('master') || '';
const src = q.get('src') || '';
const startTime = Number(q.get('time')) || 0;
const title = q.get('title') || '';
const channel = q.get('channel') || '';
let pinned = q.get('pin') !== '0';

const root = document.getElementById('root');
const video = document.getElementById('video');
const loading = document.getElementById('loading');
const titleEl = document.getElementById('title');
const bar = document.getElementById('bar');
const played = document.getElementById('played');
const timeEl = document.getElementById('time');
const playBtn = document.getElementById('play');
const muteBtn = document.getElementById('mute');
const pinBtn = document.getElementById('pin');
const fsBtn = document.getElementById('fs');

document.title = title ? `${title} – OpenVideo` : 'OpenVideo';
titleEl.textContent = title;
titleEl.title = `${title}${channel ? ' · ' + channel : ''}`;

playBtn.innerHTML = icon('play');
muteBtn.innerHTML = icon('volume');
pinBtn.innerHTML = icon('pin');
fsBtn.innerHTML = icon('fullscreen');
document.getElementById('back').innerHTML = icon('chevronRight');
document.getElementById('min').innerHTML = icon('minimize');
document.getElementById('close').innerHTML = icon('close');

pinBtn.classList.toggle('active', pinned);
pinBtn.title = pinned ? 'Immer im Vordergrund: An' : 'Immer im Vordergrund: Aus';

/* -------------------------------- stream -------------------------------- */

let hls = null;

if (master && window.Hls?.isSupported()) {
  hls = new window.Hls({
    enableWorker: true,
    startPosition: startTime,
    maxBufferLength: 30,
    backBufferLength: 60,
  });
  hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
    loading.classList.add('hidden');
    video.play().catch(() => {});
  });
  hls.on(window.Hls.Events.ERROR, (_e, data) => {
    if (data.fatal) {
      if (data.type === 'networkError') hls.startLoad();
      else {
        loading.querySelector('span').textContent = 'Streamfehler – bitte in der App erneut öffnen.';
      }
    }
  });
  hls.loadSource(master);
  hls.attachMedia(video);
} else if (src) {
  video.src = src;
  video.load();
  loading.classList.add('hidden');
  const seek = () => {
    if (startTime > 0) {
      video.currentTime = startTime;
      video.removeEventListener('loadedmetadata', seek);
    }
  };
  video.addEventListener('loadedmetadata', seek);
  video.play().catch(() => {});
}

/* ------------------------------- controls ------------------------------- */

video.volume = Math.max(0, Math.min(1, Number(q.get('volume') ?? 1)));
video.muted = q.get('muted') === '1';
video.playbackRate = Number(q.get('speed')) || 1;
const updateVolumeIcon = () => {
  muteBtn.innerHTML = video.muted || video.volume === 0 ? icon('mute') : icon('volume');
};
updateVolumeIcon();

const sendState = (playing = !video.paused) => {
  try {
    window.chroma.popout.sendTime({
      videoId,
      time: video.currentTime || 0,
      playing,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
    });
  } catch {
    /* ignore */
  }
};

function paintTime() {
  const d = Number.isFinite(video.duration) ? video.duration : 0;
  timeEl.textContent = `${secondsToTime(video.currentTime || 0)} / ${secondsToTime(d)}`;
  if (d) played.style.width = `${Math.min(100, (video.currentTime / d) * 100)}%`;
  playBtn.innerHTML = video.paused ? icon('play') : icon('pause');
}

video.addEventListener('timeupdate', paintTime);
video.addEventListener('durationchange', paintTime);
video.addEventListener('play', () => {
  paintTime();
  sendState(true);
});
video.addEventListener('pause', () => {
  paintTime();
  sendState(false);
});
video.addEventListener('volumechange', updateVolumeIcon);
video.addEventListener('seeked', () => sendState(!video.paused));
video.addEventListener('click', () => togglePlay());
video.addEventListener('dblclick', toggleFullscreen);

setInterval(() => {
  if (!video.paused) sendState(true);
}, 1000);

function togglePlay() {
  if (video.paused) video.play().catch(() => {});
  else video.pause();
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else root.requestFullscreen?.().catch?.(() => {});
}

playBtn.addEventListener('click', togglePlay);
muteBtn.addEventListener('click', () => {
  video.muted = !video.muted;
  if (!video.muted && video.volume === 0) video.volume = 1;
  updateVolumeIcon();
});
fsBtn.addEventListener('click', toggleFullscreen);
pinBtn.addEventListener('click', async () => {
  pinned = !pinned;
  await window.chroma.popout.pin(pinned);
  pinBtn.classList.toggle('active', pinned);
  pinBtn.title = pinned ? 'Immer im Vordergrund: An' : 'Immer im Vordergrund: Aus';
});

document.getElementById('min').addEventListener('click', () => window.chroma.popout.minimize());
document.getElementById('close').addEventListener('click', () => {
  sendState(!video.paused);
  window.chroma.popout.close();
});
document.getElementById('back').addEventListener('click', () => {
  sendState(!video.paused);
  window.chroma.popout.close();
});

bar.addEventListener('click', (e) => {
  const rect = bar.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  if (Number.isFinite(video.duration)) {
    video.currentTime = ratio * video.duration;
    sendState(!video.paused);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.fullscreenElement) {
    document.exitFullscreen();
    return;
  }
  const action = getActionForKey(e, keys);
  if (!action) return;
  switch (action) {
    case 'playPause':
      e.preventDefault();
      togglePlay();
      break;
    case 'mute':
      video.muted = !video.muted;
      updateVolumeIcon();
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'seekBack5':
      video.currentTime = Math.max(0, video.currentTime - 5);
      break;
    case 'seekForward5':
      video.currentTime = Math.min(video.duration || 0, video.currentTime + 5);
      break;
    case 'volumeUp':
      e.preventDefault();
      video.volume = Math.min(1, video.volume + 0.05);
      video.muted = false;
      break;
    case 'volumeDown':
      e.preventDefault();
      video.volume = Math.min(1, video.volume - 0.05);
      break;
  }
});

/* controls auto-hide */
let hideTimer = null;
const wake = () => {
  root.classList.add('show-controls');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!video.paused) root.classList.remove('show-controls');
  }, 2400);
};
root.addEventListener('mousemove', wake);
root.addEventListener('mouseleave', () => {
  if (!video.paused) root.classList.remove('show-controls');
});
wake();

window.addEventListener('beforeunload', () => sendState(!video.paused));
window.addEventListener('focus', () => {
  document.documentElement.dataset.bg = 'amoled';
});
