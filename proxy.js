'use strict';

const http = require('http');
const { Readable } = require('stream');
const crypto = require('crypto');

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const sessions = new Map();
const playlistCache = new Map();

function b64url(value) {
  return Buffer.from(value).toString('base64url');
}
function unb64url(value) {
  return Buffer.from(value, 'base64url').toString();
}

function isAllowed(url) {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      (u.hostname.endsWith('.googlevideo.com') ||
        u.hostname === 'googlevideo.com' ||
        u.hostname.endsWith('.youtube.com') ||
        u.hostname.endsWith('.ytimg.com'))
    );
  } catch {
    return false;
  }
}

function rewritePlaylist(text, sessionId) {
  const proxySeg = (u) => `http://127.0.0.1:${PORT}/hls/${sessionId}/seg?u=${b64url(u)}`;
  return text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (m, uri) => {
          if (/^https?:\/\//.test(uri)) return `URI="${proxySeg(uri)}"`;
          return m;
        });
      }
      if (/^https?:\/\//.test(trimmed)) return proxySeg(trimmed);
      if (/^[^\s#]+\.(ts|m4s|mp4|aac|webm)(\?|$)/.test(trimmed)) return proxySeg(trimmed);
      return line;
    })
    .join('\n');
}

async function fetchPlaylist(url, sessionId) {
  const key = sessionId + '|' + url;
  const cached = playlistCache.get(key);
  if (cached && Date.now() - cached.at < 20_000) return cached.text;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Referer: 'https://www.youtube.com/' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error('Playlist HTTP ' + res.status);
  const text = await res.text();
  const rewritten = rewritePlaylist(text, sessionId);
  playlistCache.set(key, { at: Date.now(), text: rewritten });
  return rewritten;
}

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.statusCode = status;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

async function proxySegment(req, res, target) {
  if (!isAllowed(target)) {
    send(res, 403, 'forbidden');
    return;
  }
  const headers = {
    'User-Agent': UA,
    Referer: 'https://www.youtube.com/',
    Origin: 'https://www.youtube.com',
  };
  if (req.headers.range) headers.Range = req.headers.range;
  const controller = new AbortController();
  req.on('close', () => controller.abort());
  try {
    const upstream = await fetch(target, { headers, signal: controller.signal });
    res.statusCode = upstream.status;
    const passthrough = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'content-encoding',
    ];
    for (const [k, v] of upstream.headers) {
      if (passthrough.includes(k.toLowerCase())) res.setHeader(k, v);
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }
    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch (err) {
    if (!res.headersSent) send(res, 502, 'upstream error');
    else res.destroy();
  }
}

let PORT = 0;

function createSession(stream) {
  const id = crypto.randomBytes(8).toString('hex');
  sessions.set(id, { ...stream, createdAt: Date.now() });
  // keep at most 30 sessions
  if (sessions.size > 30) {
    const oldest = [...sessions.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)[0];
    if (oldest) sessions.delete(oldest[0]);
  }
  return id;
}

function masterPlaylist(session) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS'];
  const audio = session.audio;
  if (audio) {
    lines.push(
      '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Deutsch",DEFAULT=YES,AUTOSELECT=YES,CHANNELS="2",URI="a.m3u8"'
    );
  }
  for (const v of session.variants) {
    const codecs = [v.vcodec, audio?.acodec]
      .filter(Boolean)
      .map((c) => String(c).replace(/"/g, ''))
      .join(',');
    const attrs = [
      `BANDWIDTH=${Math.max(200_000, Math.round((v.tbr || v.height * 900) * 1000))}`,
      `RESOLUTION=${v.width || Math.round((v.height * 16) / 9)}x${v.height}`,
      v.fps ? `FRAME-RATE=${Number(v.fps).toFixed(3)}` : '',
      codecs ? `CODECS="${codecs}"` : '',
      audio ? 'AUDIO="aud"' : '',
    ].filter(Boolean);
    lines.push(`#EXT-X-STREAM-INF:${attrs.join(',')}`);
    lines.push(`v/${v.itag}.m3u8`);
  }
  return lines.join('\n') + '\n';
}

function start() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Headers', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
          res.end();
          return;
        }
        const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
        const parts = url.pathname.split('/').filter(Boolean);
        if (url.pathname === '/health') {
          send(res, 200, 'ok');
          return;
        }
        if (parts[0] !== 'hls' || !parts[1]) {
          send(res, 404, 'not found');
          return;
        }
        const session = sessions.get(parts[1]);
        if (!session) {
          send(res, 404, 'session expired');
          return;
        }
        if (parts[2] === 'master.m3u8') {
          send(res, 200, masterPlaylist(session), 'application/vnd.apple.mpegurl');
          return;
        }
        if (parts[2] === 'a.m3u8' && session.audio) {
          const text = await fetchPlaylist(session.audio.url, parts[1]);
          send(res, 200, text, 'application/vnd.apple.mpegurl');
          return;
        }
        if (parts[2] === 'v' && parts[3]) {
          const itag = parts[3].replace(/\.m3u8$/, '');
          const variant = session.variants.find((v) => String(v.itag) === itag);
          if (!variant) {
            send(res, 404, 'variant not found');
            return;
          }
          const text = await fetchPlaylist(variant.url, parts[1]);
          send(res, 200, text, 'application/vnd.apple.mpegurl');
          return;
        }
        if (parts[2] === 'seg') {
          const target = unb64url(url.searchParams.get('u') || '');
          await proxySegment(req, res, target);
          return;
        }
        send(res, 404, 'not found');
      } catch (err) {
        if (!res.headersSent) send(res, 500, 'proxy error: ' + err.message);
        else res.destroy();
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      PORT = server.address().port;
      resolve({
        server,
        port: PORT,
        origin: `http://127.0.0.1:${PORT}`,
        createSession,
      });
    });
  });
}

module.exports = { start, createSession, isAllowed };
