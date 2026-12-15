'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

let ffmpegPath = null;
try {
  ffmpegPath = require('ffmpeg-static');
} catch {
  ffmpegPath = null;
}

const ROOT = path.join(__dirname, '..');
const PACKAGED = __dirname.includes('app.asar');
const RUN_CWD = PACKAGED
  ? path.join(process.resourcesPath || ROOT, 'app.asar.unpacked')
  : ROOT;
if (ffmpegPath && ffmpegPath.includes('app.asar')) {
  ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
}
const RESOURCES = process.resourcesPath || ROOT;
const VENDOR_PY = fs.existsSync(path.join(RESOURCES, 'vendor', 'py', 'yt_dlp'))
  ? path.join(RESOURCES, 'vendor', 'py')
  : path.join(ROOT, 'vendor', 'py');
const COOKIE_SCRIPT = PACKAGED
  ? path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'cookie_export.py')
  : path.join(__dirname, 'cookie_export.py');
const PYTHON = process.env.CHROMATUBE_PYTHON || 'python3';

const infoCache = new Map();
const infoInflight = new Map();
const INFO_TTL = 25 * 60 * 1000;

function pythonEnv() {
  const env = { ...process.env, PYTHONPATH: VENDOR_PY, PYTHONIOENCODING: 'utf-8' };
  if (ffmpegPath) {
    env.PATH = path.dirname(ffmpegPath) + ':' + (env.PATH || '');
  }
  return env;
}

function ytArgs(cookieFile, extra = []) {
  const args = ['--no-warnings', '--no-playlist', '--ignore-config'];
  if (cookieFile && fs.existsSync(cookieFile)) args.push('--cookies', cookieFile);
  return [...args, ...extra];
}

function spawnPython(args, { onStdout, onStderr } = {}) {
  const child = spawn(PYTHON, ['-m', 'yt_dlp', ...args], {
    env: pythonEnv(),
    cwd: RUN_CWD,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    stdout += d;
    if (onStdout) onStdout(d);
  });
  child.stderr.on('data', (d) => {
    stderr += d;
    if (onStderr) onStderr(d);
  });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
  return { child, done };
}

function videoUrl(videoId) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

/**
 * Full metadata + format list via yt-dlp.
 */
async function info(videoId, { cookieFile, refresh = false, timeout = 60000 } = {}) {
  const key = videoId;
  const cached = infoCache.get(key);
  if (!refresh && cached && Date.now() - cached.at < INFO_TTL) return cached.data;
  if (!refresh && infoInflight.has(key)) return infoInflight.get(key);

  const work = (async () => {
    const run = async (useCookies) => {
      const args = ytArgs(useCookies ? cookieFile : null, [
        '-J',
        '--skip-download',
        '--no-check-formats',
        // The cookieless clients (visionos/android_vr) provide the full format
        // list. Authenticated clients currently yield no video formats at all.
        ...(useCookies ? [] : ['--extractor-args', 'youtube:player_client=visionos,android_vr']),
        videoUrl(videoId),
      ]);
      const { child, done } = spawnPython(args);
      const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
      try {
        const res = await done;
        clearTimeout(timer);
        if (res.code !== 0) {
          const err = new Error(cleanError(res.stderr) || `yt-dlp Fehler (${res.code})`);
          err.stderr = res.stderr;
          throw err;
        }
        const lines = res.stdout.split('\n').filter((l) => l.trim().startsWith('{'));
        const json = JSON.parse(lines[lines.length - 1] || res.stdout);
        if (json.error) throw new Error(json.error);
        return json;
      } finally {
        clearTimeout(timer);
      }
    };

    let raw;
    let publicError = null;
    try {
      raw = await run(false);
    } catch (err) {
      publicError = err;
      if (!cookieFile || !needsSignIn(err.message)) throw err;
      raw = await run(true);
    }

    const data = normalizeInfo(raw);
    // A cookie retry can technically succeed but only return storyboards. In
    // that case the original, more meaningful error is better.
    if (publicError && !data.stream.variants.length && !data.stream.progressive.length) {
      throw publicError;
    }
    infoCache.set(key, { at: Date.now(), data });
    return data;
  })();

  infoInflight.set(key, work);
  try {
    return await work;
  } finally {
    if (infoInflight.get(key) === work) infoInflight.delete(key);
  }
}

function cleanError(stderr) {
  const lines = String(stderr || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('ERROR:'));
  const line = lines[lines.length - 1] || '';
  return line.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, '').slice(0, 300);
}

// yt-dlp skips its cookie-less player clients as soon as a cookie file is used.
// Some of the remaining authenticated clients currently return no playable
// formats at all (only storyboards, see yt-dlp issue with PO tokens). We
// therefore extract without cookies first and only retry with them when a
// video really needs a signed-in session (age gate, private, members-only…).
function needsSignIn(text) {
  return /sign in|login required|confirm your age|age-restricted|age restricted|private video|members-only|members only|requires authentication|not a bot/i.test(
    String(text || '')
  );
}

function normalizeInfo(j) {
  const formats = Array.isArray(j.formats) ? j.formats : [];
  const hlsVideo = formats.filter(
    (f) =>
      String(f.protocol || '').startsWith('m3u8') &&
      f.vcodec &&
      f.vcodec !== 'none' &&
      Number(f.height) > 0
  );
  // YouTube's HLS audio renditions (itag 233/234) carry no codec/height metadata
  const hlsAudio = formats.filter(
    (f) =>
      String(f.protocol || '').startsWith('m3u8') &&
      (f.resolution === 'audio only' || (!Number(f.height) && (!f.vcodec || f.vcodec === 'none'))) &&
      !/storyboard/i.test(f.format_note || '')
  );
  const progressive = formats
    .filter(
      (f) =>
        (!f.protocol || String(f.protocol).startsWith('http')) &&
        f.vcodec &&
        f.vcodec !== 'none' &&
        f.acodec &&
        f.acodec !== 'none' &&
        Number(f.height) > 0
    )
    .sort((a, b) => (b.height || 0) - (a.height || 0));

  // one variant per height, prefer h264
  const perHeight = new Map();
  for (const f of hlsVideo) {
    const h = Number(f.height);
    const prev = perHeight.get(h);
    const score = (x) =>
      (/avc1/i.test(x.vcodec || '') ? 30 : /vp9|vp09/i.test(x.vcodec || '') ? 20 : 10) +
      (Number(x.fps) > 50 ? 2 : 0);
    if (!prev || score(f) > score(prev)) perHeight.set(h, f);
  }
  const variants = [...perHeight.values()]
    .map((f) => ({
      itag: String(f.format_id),
      url: f.url,
      height: Number(f.height),
      width: Number(f.width) || 0,
      fps: Number(f.fps) || 30,
      tbr: Number(f.tbr) || 0,
      vcodec: f.vcodec || '',
      acodec: f.acodec || '',
    }))
    .sort((a, b) => a.height - b.height);

  const audioCandidates = hlsAudio
    .map((f) => ({ ...f, abr: Number(f.abr) || Number(f.tbr) || 0 }))
    .sort((a, b) => Number(b.format_id) - Number(a.format_id));
  const audioFmt = audioCandidates[0];

  const audio = audioFmt
    ? {
        itag: String(audioFmt.format_id),
        url: audioFmt.url,
        abr: audioFmt.abr,
        acodec: audioFmt.acodec || '',
      }
    : null;

  const heights = [...new Set(variants.map((v) => v.height))].sort((a, b) => a - b);

  const subtitles = [];
  const addSubs = (obj, auto=false) => {
    for (const [lang, arr] of Object.entries(obj || {})) {
      for (const t of (arr || [])) {
        if (!t?.url) continue;
        const ext = String(t.ext || '').toLowerCase();
        if (!['vtt','srv1','srv2','srv3','ttml','json3'].includes(ext)) continue;
        subtitles.push({ lang, name: t.name || lang, ext, url: t.url, auto });
      }
    }
  };
  addSubs(j.subtitles, false);
  addSubs(j.automatic_captions, true);
  const seen = new Set();
  const cleanSubs = subtitles.filter(s => { const k=s.lang+'|'+s.auto+'|'+s.ext; if(seen.has(k)) return false; seen.add(k); return true; }).slice(0,60);

  // lightweight preview frames for timeline hover (not full storyboard parsing)
  const previewFrames = (j.thumbnails || [])
    .filter(t => t?.url && (t.preference || 0) <= 0 || t?.url)
    .map(t => ({ url: t.url, width: t.width || 0, height: t.height || 0 }))
    .filter(t => /^https?:/.test(t.url))
    .slice(-20);

  return {
    id: j.id,
    title: j.title || 'Unbenannt',
    description: j.description || '',
    channel: j.channel || j.uploader || '',
    channelId: j.channel_id || j.uploader_id || '',
    channelFollowerCount: Number(j.channel_follower_count) || 0,
    viewCount: Number(j.view_count) || 0,
    likeCount: Number(j.like_count) || 0,
    commentCount: Number(j.comment_count) || 0,
    uploadDate: j.upload_date || '',
    releaseTimestamp: j.release_timestamp || 0,
    duration: Number(j.duration) || 0,
    thumbnail: j.thumbnail || (j.thumbnails?.[j.thumbnails.length - 1]?.url ?? ''),
    thumbnails: j.thumbnails || [],
    isLive: Boolean(j.is_live),
    wasLive: Boolean(j.was_live),
    chapters: j.chapters || [],
    categories: j.categories || [],
    tags: (j.tags || []).slice(0, 12),
    ageLimit: Number(j.age_limit) || 0,
    availableHeights: heights,
    maxHeight: heights.length ? heights[heights.length - 1] : 0,
    subtitles: cleanSubs,
    previewFrames,
    stream: {
      kind: variants.length ? 'hls' : progressive.length ? 'progressive' : 'none',
      variants,
      audio,
      progressive: progressive.map((f) => ({
        itag: String(f.format_id),
        url: f.url,
        height: Number(f.height),
        ext: f.ext,
        filesize: f.filesize || f.filesize_approx || 0,
      })),
    },
    extractor: j.extractor_key || 'Youtube',
  };
}

/* ------------------------------------------------------------------ */
/* Downloads                                                           */
/* ------------------------------------------------------------------ */

const formatSelector = (quality) => {
  const map = {
    best: 'bestvideo*+bestaudio/best',
    '2160': 'bestvideo[height<=2160]+bestaudio/best[height<=2160]',
    '1440': 'bestvideo[height<=1440]+bestaudio/best[height<=1440]',
    '1080': 'bestvideo[height<=1080]+bestaudio/best[height<=1080]',
    '720': 'bestvideo[height<=720]+bestaudio/best[height<=720]',
    '480': 'bestvideo[height<=480]+bestaudio/best[height<=480]',
    '360': 'bestvideo[height<=360]+bestaudio/best[height<=360]/best[height<=360]',
    worst: 'worst',
  };
  return map[quality] || map.best;
};

/**
 * Starts a yt-dlp download. Returns { id, promise, cancel }.
 */
function startDownload(
  { id: requestedId, videoId, quality = '1080', audioFormat = 'm4a', dir, cookieFile, title, thumbnail },
  { onProgress, onDone, onError } = {}
) {
  fs.mkdirSync(dir, { recursive: true });
  const id = requestedId || crypto.randomBytes(6).toString('hex');
  const isAudio = quality === 'audio';
  const outTemplate = path.join(dir, '%(title).100s [%(id)s].%(ext)s');
  const pathFile = path.join(os.tmpdir(), `chromatube-${id}.path`);
  let activeChild = null;
  let cancelled = false;

  const buildArgs = (useCookies) => {
    const args = ytArgs(useCookies ? cookieFile : null, [
      '--newline',
      '--progress',
      '--no-part',
      '--print-to-file',
      'after_move:filepath',
      pathFile,
      '--progress-template',
      'download:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes_estimate)s',
      '-o',
      outTemplate,
    ]);
    if (ffmpegPath) args.push('--ffmpeg-location', ffmpegPath);

    if (isAudio) {
      args.push('-f', 'bestaudio/best', '-x', '--audio-format', audioFormat);
      if (audioFormat === 'mp3' || audioFormat === 'm4a') args.push('--embed-metadata');
    } else {
      args.push('-f', formatSelector(quality), '--merge-output-format', 'mp4');
    }
    args.push(videoUrl(videoId));
    return args;
  };

  const runAttempt = (useCookies) => {
    const { child, done } = spawnPython(buildArgs(useCookies), {
      onStdout: (chunk) => {
        for (const line of chunk.split('\n')) {
          if (!line.startsWith('download:')) continue;
          const [pct, speed, eta, downloaded, total] = line.slice(9).split('|');
          const percent = parseFloat(String(pct).replace('%', '').trim());
          if (Number.isNaN(percent)) continue;
          onProgress?.({
            id,
            videoId,
            progress: Math.max(0, Math.min(100, percent)),
            speed: String(speed || '').trim(),
            eta: String(eta || '').trim(),
            downloadedBytes: Number(downloaded) || 0,
            totalBytes: Number(total) || 0,
            status: 'downloading',
          });
        }
      },
    });
    activeChild = child;
    return done;
  };

  const promise = (async () => {
    let res = await runAttempt(false);
    // Public videos work better without cookies (see needsSignIn above).
    // Only paywalled/age-gated videos get a second attempt with the session.
    if (!cancelled && res.code !== 0 && cookieFile && needsSignIn(res.stderr)) {
      try {
        fs.rmSync(pathFile, { force: true });
      } catch {
        /* ignore */
      }
      res = await runAttempt(true);
    }

    let filePath = '';
    try {
      filePath = fs.readFileSync(pathFile, 'utf8').trim().split('\n').filter(Boolean).pop() || '';
      fs.unlinkSync(pathFile);
    } catch {
      /* ignore */
    }
    if (res.code !== 0 && !filePath) {
      const err = new Error(cleanError(res.stderr) || `Download fehlgeschlagen (${res.code})`);
      onError?.({ id, videoId, error: err.message });
      throw err;
    }
    let size = 0;
    try {
      size = fs.statSync(filePath).size;
    } catch {
      /* ignore */
    }
    const doneInfo = {
      id,
      videoId,
      title: title || path.basename(filePath),
      thumbnail,
      path: filePath,
      size,
      quality,
      audioFormat: isAudio ? audioFormat : '',
      status: 'done',
      progress: 100,
      finishedAt: Date.now(),
    };
    onDone?.(doneInfo);
    return doneInfo;
  })();

  return {
    id,
    promise,
    cancel: () => {
      cancelled = true;
      try {
        activeChild?.kill('SIGTERM');
        setTimeout(() => activeChild?.kill('SIGKILL'), 2500);
      } catch {
        /* ignore */
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Cookies                                                             */
/* ------------------------------------------------------------------ */

function exportCookies({ browser, profile = '', outFile, timeout = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const args = [COOKIE_SCRIPT, browser];
    if (profile) args.push(profile);
    args.push(outFile);
    const child = spawn(PYTHON, args, {
      env: pythonEnv(),
      cwd: RUN_CWD,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const line = stdout
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('{'))
        .pop();
      if (!line) {
        reject(new Error(stderr.trim().slice(-300) || 'Cookie-Export fehlgeschlagen'));
        return;
      }
      try {
        const json = JSON.parse(line);
        if (!json.ok) {
          reject(new Error(json.error || 'Cookie-Export fehlgeschlagen'));
          return;
        }
        resolve(json);
      } catch (err) {
        reject(err);
      }
    });
  });
}

function clearInfoCache(videoId) {
  if (videoId) infoCache.delete(videoId);
  else infoCache.clear();
}

module.exports = {
  info,
  startDownload,
  exportCookies,
  clearInfoCache,
  ffmpegPath,
  _normalizeInfo: normalizeInfo,
};
