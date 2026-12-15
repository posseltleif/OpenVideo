import { icon } from './icons.js';
import {
  secondsToTime,
  esc,
  formatViews,
  toast,
  copyText,
  thumbFallback,
} from './util.js';
import { state, saveSettings, emit } from './state.js';
import { getActionForKey } from './shortcuts.js';

const QUALITY_LABELS = {
  2160: '2160p 4K',
  1440: '1440p QHD',
  1080: '1080p HD',
  720: '720p',
  480: '480p',
  360: '360p',
  240: '240p',
  144: '144p',
};

export class Player {
  constructor({ onEnded, onPrev, onNext, onExpand, onPopoutClosed, onState } = {}) {
    this.cb = { onEnded, onPrev, onNext, onExpand, onPopoutClosed, onState };
    this.videoId = null;
    this.meta = null;
    this.hls = null;
    this.mode = 'normal';
    this.mini = false;
    this.popoutOpen = false;
    this.duration = 0;
    this.levels = [];
    this.currentQuality = 'auto';
    this.sponsorSegments = [];
    this.skipped = new Set();
    this.hideTimer = null;
    this.progressTimer = null;
    this.lastHistorySave = 0;
    this.autoplayNext = true;
    this.resumePosition = 0;
    this.el = this._build();
    this.bind();
  }

  _build() {
    const el = document.createElement('div');
    el.className = 'player-shell';
    el.id = 'player-shell';
    el.innerHTML = `
      <video class="player-video" playsinline preload="auto"></video>
      <div class="player-loading"><div class="spinner"></div><span>Stream wird geladen…</span></div>
      <div class="player-error hidden"><span></span><button class="btn small" data-act="retry">Erneut versuchen</button></div>
      <div class="player-start"><button class="start-play" title="Abspielen">${icon('play')}</button></div>
      <div class="player-top">
        <div class="player-top-title"></div>
        <div class="player-top-actions">
          <button class="pv-btn" data-act="expand" title="Zum Video">${icon('chevronRight')}</button>
          <button class="pv-btn" data-act="mini" title="Miniplayer (i)">${icon('miniplayer')}</button>
          <button class="pv-btn" data-act="popout" title="Pop-out-Fenster">${icon('popout')}</button>
          <button class="pv-btn" data-act="close-mini" title="Miniplayer schließen">${icon('close')}</button>
        </div>
      </div>
      <div class="player-center-note"></div>
      <div class="player-controls">
        <div class="pc-progress" tabindex="0" role="slider" aria-label="Wiedergabeposition">
          <div class="pc-buffer"></div>
          <div class="pc-played"><span class="pc-thumb"></span></div>
          <div class="pc-hover"></div>
          <div class="pc-chapters"></div>
          <div class="pc-tip"><img class="pc-tip-img" alt=""><span class="pc-tip-time">0:00</span></div>
        </div>
        <div class="pc-row">
          <div class="pc-left">
            <button class="pv-btn" data-act="prev" title="Vorheriges (P)">${icon('prev')}</button>
            <button class="pv-btn pc-play" data-act="play" title="Wiedergabe/Pause (k)">${icon('play')}</button>
            <button class="pv-btn" data-act="next" title="Nächstes (N)">${icon('next')}</button>
            <div class="pc-volume">
              <button class="pv-btn" data-act="mute" title="Stummschalten (m)">${icon('volume')}</button>
              <input class="vol-slider" type="range" min="0" max="1" step="0.01" aria-label="Lautstärke">
            </div>
            <div class="pc-time"><span class="t-now">0:00</span><span class="t-sep">/</span><span class="t-dur">0:00</span></div>
          </div>
          <div class="pc-right">
            <button class="pv-btn quality-btn" data-act="quality" title="Qualität">Auto</button>
            <button class="pv-btn" data-act="captions" title="Untertitel (c)">${icon('comment')}</button>
            <button class="pv-btn" data-act="sleep" title="Sleep-Timer">${icon('clock')}</button>
            <button class="pv-btn" data-act="speed" title="Geschwindigkeit">1×</button>
            <button class="pv-btn" data-act="mini" title="Miniplayer (i)">${icon('miniplayer')}</button>
            <button class="pv-btn" data-act="theater" title="Kinomodus (t)">${icon('theater')}</button>
            <button class="pv-btn" data-act="popout" title="Pop-out-Fenster">${icon('popout')}</button>
            <button class="pv-btn" data-act="fullscreen" title="Vollbild (f)">${icon('fullscreen')}</button>
          </div>
        </div>
      </div>
      <div class="player-menu hidden"></div>
      <div class="player-sponsor"></div>
    `;
    document.getElementById('mini-root').appendChild(el);
    return el;
  }

  bind() {
    const el = this.el;
    this.video = el.querySelector('video');
    this.progress = el.querySelector('.pc-progress');
    this.menu = el.querySelector('.player-menu');
    this.applyButtonPrefs();
    window.addEventListener('openvideo:settings', () => this.applyButtonPrefs());

    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      e.stopPropagation();
      this.handleAction(act);
    });
    this.video.addEventListener('click', () => this.toggle());
    this.video.addEventListener('dblclick', () => this.toggleFullscreen());
    el.addEventListener('mousemove', () => this.wake());
    el.addEventListener('mouseleave', () => this.scheduleHide(900));
    this.video.addEventListener('play', () => {
      el.classList.add('playing');
      this.updatePlayButton();
      this.scheduleHide(2200);
    });
    this.video.addEventListener('pause', () => {
      el.classList.remove('playing');
      this.updatePlayButton();
      this.wake(true);
    });
    this.video.addEventListener('volumechange', () => {
      this.updateVolume();
      this.persistPlayback();
    });
    this.video.addEventListener('durationchange', () => {
      if (Number.isFinite(this.video.duration)) this.duration = this.video.duration;
      this.updateTime();
      this.renderChapters();
    });
    this.video.addEventListener('timeupdate', () => this.onTimeUpdate());
    this.video.addEventListener('progress', () => this.updateBuffer());
    this.video.addEventListener('waiting', () => el.classList.add('waiting'));
    this.video.addEventListener('playing', () => el.classList.remove('waiting'));
    this.video.addEventListener('ended', () => {
      if (this.sleepMode === 'end') {
        this.sleepMode = '0';
        this.video.pause();
        toast('Sleep-Timer: Wiedergabe pausiert', 'info');
        return;
      }
      this.cb.onEnded?.(this.meta);
    });
    this.video.addEventListener('error', () => {
      if (!this.meta) return;
      const code = this.video.error?.code;
      if (code) this.showError('Video konnte nicht wiedergegeben werden (Code ' + code + ').');
    });

    this.bindProgress();
    this.bindVolume();

    document.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('fullscreenchange', () => this.updateFullscreenIcon());
    window.addEventListener('beforeunload', () => this.persistPlayback());
  }

  bindProgress() {
    const p = this.progress;
    const seekAt = (clientX) => {
      const rect = p.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const d = this.duration || this.video.duration || 0;
      if (d) this.video.currentTime = ratio * d;
    };
    let dragging = false;
    p.addEventListener('pointerdown', (e) => {
      dragging = true;
      p.setPointerCapture(e.pointerId);
      seekAt(e.clientX);
    });
    p.addEventListener('pointermove', (e) => {
      const rect = p.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      p.querySelector('.pc-hover').style.width = `${ratio * 100}%`;
      const tip = p.querySelector('.pc-tip');
      const d = this.duration || this.video.duration || 0;
      const t = ratio * d;
      tip.querySelector('.pc-tip-time').textContent = secondsToTime(t);
      const img = tip.querySelector('.pc-tip-img');
      const frame = this.pickPreviewFrame(t);
      if (frame) { img.src = frame.url; img.style.display = 'block'; }
      else { img.removeAttribute('src'); img.style.display = 'none'; }
      tip.style.left = `${Math.min(92, ratio * 100)}%`;
      if (dragging) seekAt(e.clientX);
    });
    p.addEventListener('pointerup', () => (dragging = false));
    p.addEventListener('pointercancel', () => (dragging = false));
    p.addEventListener('pointerleave', () => {
      p.querySelector('.pc-hover').style.width = '0';
    });
  }

  bindVolume() {
    const slider = this.el.querySelector('.vol-slider');
    const vid = this.video;
    const s = state.settings.player;
    vid.volume = Math.max(0, Math.min(1, Number(s.volume ?? 1)));
    vid.muted = Boolean(s.muted);
    slider.value = vid.muted ? 0 : vid.volume;
    slider.addEventListener('input', () => {
      const v = Number(slider.value);
      vid.volume = v;
      vid.muted = v === 0;
      this.updateVolume();
      this.persistPlayback();
    });
    this.updateVolume();
  }

  async play({ videoId, title, channel, avatar, info, stream, startTime = 0, autoplay = true, sponsor = [], chapters = [], subtitles = [] }) {
    this.cleanupStream();
    this.videoId = videoId;
    this.meta = { videoId, title, channel, avatar, duration: info?.duration || 0 };
    this.duration = info?.duration || 0;
    this.sponsorSegments = sponsor || [];
    this.chapters = chapters || [];
    this.skipped = new Set();
    this.levels = stream?.heights || [];
    this.el.querySelector('.player-top-title').textContent = title || '';
    this.el.querySelector('.player-error').classList.add('hidden');
    this.el.querySelector('.player-loading').classList.remove('hidden');
    this.el.classList.add('has-video');
    this.el.classList.remove('show-start');
    this.renderChapters();

    if (!stream || (!stream.masterUrl && !stream.src)) {
      this.showError('Kein Stream gefunden.');
      return;
    }

    const hlsConfig = {
      enableWorker: true,
      lowLatencyMode: false,
      progressive: true,
      backBufferLength: 60,
      maxBufferLength: 30,
      startPosition: Math.max(0, Number(startTime) || 0),
    };

    if (stream.kind === 'hls' && stream.masterUrl && window.Hls?.isSupported()) {
      this.hls = new window.Hls(hlsConfig);
      this.hls.on(window.Hls.Events.MANIFEST_PARSED, (_e, data) => {
        this.el.querySelector('.player-loading').classList.add('hidden');
        this.availableLevels = data.levels;
        this.applyQualitySetting();
        if (autoplay) this.video.play().catch(() => this.showStartButton());
        else this.showStartButton();
      });
      this.hls.on(window.Hls.Events.LEVEL_SWITCHED, (_e, data) => {
        const level = this.hls.levels[data.level];
        if (level && this.currentQuality === 'auto') {
          this.updateQualityLabel(`${level.height}p`);
        }
      });
      this.hls.on(window.Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === 'networkError') {
          this.hls.startLoad();
          return;
        }
        this.showError('Streamfehler: ' + (data.details || 'unbekannt'));
      });
      this.hls.loadSource(stream.masterUrl);
      this.hls.attachMedia(this.video);
    } else if (stream.src) {
      this.video.src = stream.src;
      this.video.load();
      this.el.querySelector('.player-loading').classList.add('hidden');
      if (autoplay) this.video.play().catch(() => this.showStartButton());
      else this.showStartButton();
    }

    this.video.playbackRate = Number(state.settings.player.speed) || 1;
    this.el.querySelector('[data-act="speed"]').textContent =
      (Number(state.settings.player.speed) || 1).toString().replace('.', ',') + '×';
    this.updateQualityLabel('Auto');

    if (startTime > 3) {
      const seek = () => {
        try {
          this.video.currentTime = startTime;
          if (autoplay) this.video.play().catch(() => {});
        } catch {
          /* ignore */
        }
        this.video.removeEventListener('loadedmetadata', seek);
      };
      if (this.video.readyState >= 1) seek();
      else this.video.addEventListener('loadedmetadata', seek);
    }
    this.wake(true);
    this.renderChapters();
    this.cb.onState?.({ videoId, playing: autoplay });
  }

  applyQualitySetting() {
    const pref = state.settings.player.maxHeight;
    if (!this.hls) return;
    if (this.currentQuality !== 'auto' && this.availableLevels) {
      const idx = this.availableLevels.findIndex(
        (l) => l.height === Number(String(this.currentQuality).replace(/p.*/, ''))
      );
      this.hls.currentLevel = idx;
    } else if (pref) {
      const heights = this.availableLevels.map((l) => l.height);
      const idx = heights.lastIndexOf(pref);
      this.hls.autoLevelCapping = idx >= 0 ? idx : heights.length - 1;
      this.hls.currentLevel = -1;
    }
  }

  setQuality(value) {
    if (!this.hls) {
      toast('Qualitätswahl ist bei diesem Stream nicht verfügbar.');
      return;
    }
    this.currentQuality = value;
    if (value === 'auto') {
      this.hls.currentLevel = -1;
      this.applyQualitySetting();
      this.updateQualityLabel('Auto');
    } else {
      const height = Number(String(value).replace(/\D/g, ''));
      const idx = this.hls.levels.findIndex((l) => l.height === height);
      if (idx >= 0) this.hls.currentLevel = idx;
      this.updateQualityLabel(`${height}p`);
    }
  }

  updateQualityLabel(text) {
    const btn = this.el.querySelector('.quality-btn');
    if (btn) btn.textContent = text || 'Auto';
  }

  showQualityMenu() {
    if (!this.hls) return;
    const levels = [...new Set(this.hls.levels.map((l) => l.height))].sort((a, b) => b - a);
    const items = [
      { label: 'Auto', value: 'auto', hint: 'Beste Verbindung', active: this.currentQuality === 'auto' },
      ...levels.map((h) => ({
        label: QUALITY_LABELS[h] || `${h}p`,
        value: String(h),
        active: this.currentQuality === String(h),
      })),
    ];
    this.openMenu(items, (v) => this.setQuality(v));
  }

  showSpeedMenu() {
    const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    const current = Number(this.video.playbackRate);
    this.openMenu(
      speeds.map((s) => ({
        label: s === 1 ? 'Normal' : `${String(s).replace('.', ',')}×`,
        value: String(s),
        active: Math.abs(s - current) < 0.01,
      })),
      async (v) => {
        this.video.playbackRate = Number(v);
        this.el.querySelector('[data-act="speed"]').textContent =
          (v === '1' ? '1' : String(v).replace('.', ',')) + '×';
        await saveSettings({ player: { speed: Number(v) } }, { quiet: true });
      }
    );
  }

  showSleepMenu() {
    const opts = [
      { label: 'Aus', value: '0' },
      { label: '10 Minuten', value: '10' },
      { label: '20 Minuten', value: '20' },
      { label: '30 Minuten', value: '30' },
      { label: '45 Minuten', value: '45' },
      { label: '60 Minuten', value: '60' },
      { label: 'Ende des Videos', value: 'end' },
    ];
    this.openMenu(opts.map(o => ({...o, active: String(this.sleepMode||'0')===o.value})), (v) => {
      this.setSleepTimer(v);
    });
  }

  setSleepTimer(v) {
    if (this.sleepTimer) { clearTimeout(this.sleepTimer); this.sleepTimer = null; }
    this.sleepMode = v;
    if (!v || v === '0') { toast('Sleep-Timer aus', 'info'); return; }
    if (v === 'end') { toast('Sleep-Timer: am Videoende pausieren', 'success'); return; }
    const ms = Number(v) * 60 * 1000;
    this.sleepTimer = setTimeout(() => {
      this.pause();
      this.sleepTimer = null;
      this.sleepMode = '0';
      toast('Sleep-Timer: Wiedergabe pausiert', 'info');
    }, ms);
    toast(`Sleep-Timer: ${v} Minuten`, 'success');
  }

  toggleCaptions() {
    const tracks = Array.from(this.video.textTracks || []);
    if (!tracks.length) { toast('Keine Untertitel für dieses Video verfügbar', 'info'); return; }
    const on = tracks.some(t => t.mode === 'showing');
    for (const t of tracks) t.mode = on ? 'hidden' : (t.language === (state.settings.player?.captionLang || 'de') || (!on && t === tracks[0]) ? 'showing' : 'hidden');
    // if none showing after preference, show first
    if (!on && !tracks.some(t => t.mode === 'showing')) tracks[0].mode = 'showing';
    const showing = tracks.some(t => t.mode === 'showing');
    this.el.querySelector('[data-act="captions"]')?.classList.toggle('active', showing);
    toast(showing ? 'Untertitel aktiviert' : 'Untertitel deaktiviert', 'info');
  }


  applyButtonPrefs() {
    const t = state?.settings?.theme || {};
    this.el.querySelectorAll('[data-opt]').forEach(btn => {
      btn.style.display = t[btn.dataset.opt] === false ? 'none' : '';
    });
  }

  loadCaptions(subs) {
    // remove old tracks
    Array.from(this.video.querySelectorAll('track')).forEach(t => t.remove());
    const list = (subs || []).filter(s => (s.ext === 'vtt' || s.ext === 'srv1' || s.ext === 'srv2' || s.ext === 'srv3'));
    const pref = state.settings.player?.captionLang || 'de';
    let added = 0;
    for (const sub of list) {
      if (sub.ext !== 'vtt') continue; // browser needs VTT
      const tr = document.createElement('track');
      tr.kind = 'subtitles';
      tr.label = sub.auto ? `${sub.lang} (auto)` : sub.lang;
      tr.srclang = (sub.lang || 'de').slice(0,2);
      tr.src = sub.url;
      if (added === 0 || sub.lang === pref) tr.default = true;
      this.video.appendChild(tr);
      added++;
      if (added >= 6) break;
    }
    const want = Boolean(state.settings.player?.captions);
    setTimeout(() => {
      const tracks = Array.from(this.video.textTracks || []);
      for (const t of tracks) t.mode = 'hidden';
      if (want && tracks.length) {
        const t = tracks.find(x => x.language === pref.slice(0,2)) || tracks[0];
        if (t) t.mode = 'showing';
      }
      this.el.querySelector('[data-act="captions"]')?.classList.toggle('active', tracks.some(t => t.mode === 'showing'));
    }, 200);
  }
  openMenu(items, onPick) {
    const menu = this.menu;
    menu.innerHTML = items
      .map(
        (it) =>
          `<button class="player-menu-item ${it.active ? 'active' : ''}" data-value="${esc(
            String(it.value)
          )}"><span>${esc(it.label)}</span><small>${esc(it.hint || '')}</small>${
            it.active ? icon('check') : ''
          }</button>`
      )
      .join('');
    menu.classList.remove('hidden');
    this.menuOpen = true;
    this.wake(true);
    menu.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const v = btn.dataset.value;
        menu.classList.add('hidden');
        this.menuOpen = false;
        onPick?.(v);
      });
    });
    const close = (e) => {
      if (e.target.closest('.player-menu') || e.target.closest('[data-act="quality"]') || e.target.closest('[data-act="speed"]')) return;
      menu.classList.add('hidden');
      this.menuOpen = false;
      document.removeEventListener('click', close);
    };
    setTimeout(() => document.addEventListener('click', close), 0);
  }

  handleAction(act) {
    switch (act) {
      case 'play':
        this.toggle();
        break;
      case 'prev':
        this.cb.onPrev?.();
        break;
      case 'next':
        this.cb.onNext?.();
        break;
      case 'mute':
        this.video.muted = !this.video.muted;
        if (!this.video.muted && this.video.volume === 0) this.video.volume = 1;
        this.persistPlayback();
        break;
      case 'quality':
        this.showQualityMenu();
        break;
      case 'speed':
        this.showSpeedMenu();
        break;
      case 'sleep':
        this.showSleepMenu();
        break;
      case 'captions':
        this.toggleCaptions();
        break;
      case 'theater':
        this.setMode(this.mode === 'theater' ? 'normal' : 'theater');
        break;
      case 'mini':
        this.enterMini();
        break;
      case 'expand':
        this.cb.onExpand?.(this.videoId);
        break;
      case 'close-mini':
        this.stop();
        this.exitMini();
        break;
      case 'popout':
        this.openPopout();
        break;
      case 'fullscreen':
        this.toggleFullscreen();
        break;
      case 'retry':
        this.cb.onRetry?.(this.videoId);
        break;
    }
  }

  pause() { try { this.video.pause(); } catch {} }

  toggle() {
    if (!this.video.src && !this.hls) return;
    if (this.video.paused) this.video.play().catch(() => {});
    else this.video.pause();
  }

  seekBy(delta) {
    if (!this.video.duration) return;
    this.video.currentTime = Math.max(
      0,
      Math.min(this.video.duration - 0.2, this.video.currentTime + delta)
    );
    this.wake();
  }

  setMode(mode) {
    this.mode = mode;
    this.el.classList.toggle('theater', mode === 'theater');
    document.body.classList.toggle('theater', mode === 'theater');
    this.el.querySelector('[data-act="theater"]')?.classList.toggle('active', mode === 'theater');
    if (mode === 'theater' && this.mini) this.exitMini();
    emit('player:mode', mode);
  }

  enterMini() {
    if (!this.meta) return;
    this.mini = true;
    this.mode = 'mini';
    document.body.classList.add('mini-active');
    this.el.classList.add('mini');
    const root = document.getElementById('mini-root');
    if (root && this.el.parentElement !== root) root.appendChild(this.el);
    this.updateModeButtons();
    this.wake();
    emit('player:mode', 'mini');
  }

  exitMini() {
    if (!this.mini) return;
    this.mini = false;
    this.mode = 'normal';
    document.body.classList.remove('mini-active');
    this.el.classList.remove('mini');
    const mount = document.querySelector('.player-mount');
    if (mount && this.el.parentElement !== mount) mount.appendChild(this.el);
    this.updateModeButtons();
    emit('player:mode', 'normal');
  }

  mountTo(container) {
    if (!container) return;
    if (this.el.parentElement !== container) container.appendChild(this.el);
    if (this.mini) {
      this.mini = false;
      this.mode = 'normal';
      document.body.classList.remove('mini-active');
      this.el.classList.remove('mini');
      this.updateModeButtons();
    }
  }

  updateModeButtons() {
    this.el.querySelectorAll('[data-act="mini"]').forEach((b) => b.classList.toggle('active', this.mini));
    this.el.querySelector('[data-act="expand"]').style.display = this.mini ? '' : 'none';
    this.el.querySelector('[data-act="close-mini"]').style.display = this.mini ? '' : 'none';
    this.el.classList.toggle('mini-mode', this.mini);
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await this.el.requestFullscreen();
      }
    } catch (err) {
      toast('Vollbild konnte nicht aktiviert werden.');
    }
  }

  updateFullscreenIcon() {
    const btn = this.el.querySelector('[data-act="fullscreen"]');
    if (!btn) return;
    btn.innerHTML = document.fullscreenElement ? icon('exitFullscreen') : icon('fullscreen');
  }

  openPopout() {
    if (!this.meta || !this.streamInfo) return;
    const time = this.video.currentTime || 0;
    const wasPlaying = !this.video.paused;
    this.popoutOpen = true;
    window.chroma.popout.open({
      videoId: this.videoId,
      time,
      master: this.streamInfo.kind === 'hls' ? this.streamInfo.masterUrl : '',
      src: this.streamInfo.kind === 'progressive' ? this.streamInfo.src : '',
      kind: this.streamInfo.kind,
      title: this.meta.title,
      channel: this.meta.channel,
      avatar: this.meta.avatar,
      duration: this.duration,
      muted: this.video.muted,
      volume: this.video.volume,
      speed: this.video.playbackRate,
    });
    this.popoutWasPlaying = wasPlaying;
    this.video.pause();
    this.el.classList.add('popout-active');
  }

  onPopoutClosed(payload) {
    this.popoutOpen = false;
    this.el.classList.remove('popout-active');
    if (!payload) return;
    if (payload.videoId && payload.videoId !== this.videoId) return;
    const t = Number(payload.time) || 0;
    if (t > 0 && t < (this.duration || Infinity)) {
      this.video.currentTime = t;
    }
    if (payload.playing && this.popoutWasPlaying) {
      this.video.play().catch(() => {});
    }
    this.popoutWasPlaying = false;
  }

  setStreamInfo(stream) {
    this.streamInfo = stream;
  }

  onTimeUpdate() {
    const t = this.video.currentTime;
    const d = this.duration || this.video.duration || 0;
    this.el.querySelector('.t-now').textContent = secondsToTime(t);
    this.el.querySelector('.t-dur').textContent = secondsToTime(d);
    if (d) {
      this.el.querySelector('.pc-played').style.width = `${Math.min(100, (t / d) * 100)}%`;
    }
    this.maybeSkipSponsor(t);
    const now = Date.now();
    if (now - this.lastHistorySave > 15000 && this.videoId) {
      this.lastHistorySave = now;
      window.chroma.history.update(this.videoId, t);
    }
    this.cb.onState?.({ videoId: this.videoId, time: t, playing: !this.video.paused });
  }

  maybeSkipSponsor(t) {
    if (!this.sponsorSegments?.length) return;
    for (let i = 0; i < this.sponsorSegments.length; i++) {
      const s = this.sponsorSegments[i];
      const [start, end] = s.segment || [];
      if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
      if (t >= start && t < end - 0.15 && !this.skipped.has(i)) {
        this.skipped.add(i);
        this.video.currentTime = end;
        this.showNote(`SponsorBlock: ${labelForCategory(s.category)} übersprungen`);
        break;
      }
    }
  }

  updateBuffer() {
    const b = this.video.buffered;
    const d = this.duration || this.video.duration || 0;
    if (!b.length || !d) return;
    const end = b.end(b.length - 1);
    this.el.querySelector('.pc-buffer').style.width = `${Math.min(100, (end / d) * 100)}%`;
  }

  updateTime() {
    const t = this.video.currentTime;
    const d = this.duration || this.video.duration || 0;
    this.el.querySelector('.t-now').textContent = secondsToTime(t);
    this.el.querySelector('.t-dur').textContent = secondsToTime(d);
    if (d) this.el.querySelector('.pc-played').style.width = `${Math.min(100, (t / d) * 100)}%`;
  }

  updatePlayButton() {
    const btn = this.el.querySelector('.pc-play');
    if (!btn) return;
    btn.innerHTML = this.video.paused ? icon('play') : icon('pause');
    this.el.querySelector('.player-start').classList.toggle('hidden', !this.video.paused || !this.meta);
  }

  showStartButton() {
    this.el.classList.add('show-start');
    this.updatePlayButton();
  }

  updateVolume() {
    const btn = this.el.querySelector('[data-act="mute"]');
    if (!btn) return;
    const muted = this.video.muted || this.video.volume === 0;
    btn.innerHTML = muted ? icon('mute') : icon('volume');
    const slider = this.el.querySelector('.vol-slider');
    if (slider) slider.value = muted ? 0 : this.video.volume;
  }

  persistPlayback() {
    if (!this.videoId) return;
    saveSettings(
      {
        player: {
          volume: this.video.volume,
          muted: this.video.muted,
          speed: this.video.playbackRate,
        },
      },
      { quiet: true }
    );
  }

  pickPreviewFrame(time) {
    const frames = this.previewFrames || [];
    if (!frames.length) return null;
    // no real storyboard map available; distribute available thumbnails over duration
    const d = this.duration || this.video?.duration || 0;
    if (!d) return frames[frames.length - 1];
    const idx = Math.max(0, Math.min(frames.length - 1, Math.floor((time / d) * frames.length)));
    return frames[idx];
  }

  renderChapters() {
    const box = this.el.querySelector('.pc-chapters');
    if (!box) return;
    box.innerHTML = '';
    if (!Array.isArray(this.chapters) || !this.chapters.length || !this.duration) return;
    for (const ch of this.chapters) {
      const left = (ch.start_time / this.duration) * 100;
      const width = ((ch.end_time - ch.start_time) / this.duration) * 100;
      const el = document.createElement('span');
      el.className = 'pc-chapter';
      el.style.left = `${left}%`;
      el.style.width = `${width}%`;
      el.title = ch.title;
      box.appendChild(el);
    }
  }

  showError(message) {
    const box = this.el.querySelector('.player-error');
    box.querySelector('span').textContent = message;
    box.classList.remove('hidden');
    this.el.querySelector('.player-loading').classList.add('hidden');
  }

  showNote(text) {
    const note = this.el.querySelector('.player-center-note');
    note.textContent = text;
    note.classList.add('show');
    clearTimeout(this._noteTimer);
    this._noteTimer = setTimeout(() => note.classList.remove('show'), 2600);
  }

  wake(force = false) {
    this.el.classList.add('show-controls');
    clearTimeout(this.hideTimer);
    if (!this.video.paused && !this.menuOpen && !force) this.scheduleHide(2600);
    else if (!this.video.paused && !this.menuOpen) this.scheduleHide(3200);
  }

  scheduleHide(ms) {
    clearTimeout(this.hideTimer);
    if (this.video.paused) return;
    this.hideTimer = setTimeout(() => {
      if (!this.menuOpen) this.el.classList.remove('show-controls');
    }, ms);
  }

  onKey(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;
    if (!this.meta || !this.el.isConnected) return;
    if (document.querySelector('.modal-overlay')) return;
    if (e.key === 'Escape' && document.fullscreenElement) {
      document.exitFullscreen();
      return;
    }
    const action = getActionForKey(e, state.settings.keys);
    if (!action) return;
    switch (action) {
      case 'playPause':
        e.preventDefault();
        this.toggle();
        break;
      case 'seekBack10':
        this.seekBy(-10);
        break;
      case 'seekForward10':
        this.seekBy(10);
        break;
      case 'seekBack5':
        this.seekBy(-5);
        break;
      case 'seekForward5':
        this.seekBy(5);
        break;
      case 'volumeUp':
        e.preventDefault();
        this.video.volume = Math.min(1, this.video.volume + 0.05);
        this.video.muted = false;
        this.persistPlayback();
        this.showNote(`Lautstärke ${Math.round(this.video.volume * 100)}%`);
        break;
      case 'volumeDown':
        e.preventDefault();
        this.video.volume = Math.max(0, this.video.volume - 0.05);
        this.persistPlayback();
        this.showNote(`Lautstärke ${Math.round(this.video.volume * 100)}%`);
        break;
      case 'mute':
        this.video.muted = !this.video.muted;
        this.persistPlayback();
        break;
      case 'fullscreen':
        this.toggleFullscreen();
        break;
      case 'theater':
        this.setMode(this.mode === 'theater' ? 'normal' : 'theater');
        break;
      case 'miniplayer':
        this.mini ? this.cb.onExpand?.(this.videoId) : this.enterMini();
        break;
      case 'next':
        this.cb.onNext?.();
        break;
      case 'previous':
        this.cb.onPrev?.();
        break;
      case 'captions':
        if (this.video.textTracks?.length) {
          const t = this.video.textTracks[0];
          t.mode = t.mode === 'showing' ? 'hidden' : 'showing';
        }
        break;
    }
  }

  cleanupStream() {
    if (this.hls) {
      try {
        this.hls.destroy();
      } catch {
        /* ignore */
      }
      this.hls = null;
    }
    this.video.removeAttribute('src');
    this.video.load();
    this.el.classList.remove('has-video', 'show-start', 'waiting');
    this.availableLevels = [];
    this.src = null;
  }

  stop() {
    this.persistPlayback();
    this.cleanupStream();
    this.videoId = null;
    this.meta = null;
    this.el.classList.remove('has-video');
    this.el.querySelector('.player-top-title').textContent = '';
    this.el.querySelector('.player-loading').classList.add('hidden');
    this.updateModeButtons();
  }

  destroy() {
    this.stop();
    this.el.remove();
  }
}

function labelForCategory(cat) {
  const map = {
    sponsor: 'Sponsor',
    selfpromo: 'Eigenwerbung',
    interaction: 'Interaktions-Erinnerung',
    intro: 'Intro',
    outro: 'Outro',
    preview: 'Vorschau',
    music_offtopic: 'Nicht-Musik-Teil',
  };
  return map[cat] || cat || 'Segment';
}

export function qualityLabel(h) {
  return QUALITY_LABELS[h] || `${h}p`;
}
