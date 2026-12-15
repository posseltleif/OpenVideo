import { icon } from '../icons.js';
import { state, queueAdd, saveSettings } from '../state.js';
import {
  esc,
  h,
  formatCompact,
  formatNumber,
  secondsToTime,
  formatDate,
  relTime,
  toast,
  copyText,
  avatarEl,
} from '../util.js';
import { emptyState, recCard, openChannel, openVideo, showMenu } from '../components.js';

export async function render(view, params, query, ctx) {
  const player = ctx.player;
  const videoId = query.get('v') || '';
  const tParam = Math.max(0, Number(query.get('t')) || 0);
  let cancelled = false;

  view.innerHTML = '';
  const page = h('<div class="page watch"></div>');
  const grid = h(`<div class="watch-grid">
    <div class="watch-main">
      <div class="player-mount">
        <div class="player-loading-inline"><div class="spinner"></div><span>Video wird geladen…</span></div>
      </div>
      <div class="watch-meta"></div>
    </div>
    <aside class="watch-side"></aside>
  </div>`);
  page.appendChild(grid);
  view.appendChild(page);

  if (!videoId) {
    grid.remove();
    page.appendChild(
      emptyState({
        iconName: 'film',
        title: 'Kein Video ausgewählt',
        text: 'Wähle ein Video auf der Startseite oder über die Suche aus.',
        action: { label: 'Zur Startseite', onClick: () => (location.hash = '#/') },
      })
    );
    return () => {};
  }

  const mount = grid.querySelector('.player-mount');
  const metaHost = grid.querySelector('.watch-meta');
  const side = grid.querySelector('.watch-side');
  const inlineLoader = mount.querySelector('.player-loading-inline');

  const sameVideo =
    player.meta?.videoId === videoId && player.streamInfo && !player.popoutOpen;

  if (sameVideo) {
    player.mountTo(mount);
    inlineLoader?.remove();
  } else {
    player.stop();
    player.mountTo(mount);
  }

  const showMountError = (message) => {
    mount.innerHTML = `<div class="empty" style="position:absolute;inset:0;padding:24px;justify-content:center">
      <div class="empty-ic">${icon('alert')}</div>
      <h3>Wiedergabe fehlgeschlagen</h3>
      <p>${esc(message)}</p>
      <button class="btn accent" id="watch-retry">Erneut versuchen</button>
    </div>`;
    mount.querySelector('#watch-retry')?.addEventListener('click', () =>
      render(view, params, query, ctx)
    );
  };

  metaHost.innerHTML = `<div style="padding:16px 2px 8px">
    <div class="skeleton sk-line" style="height:24px;width:75%;margin-bottom:12px"></div>
    <div class="skeleton sk-line" style="height:14px;width:40%"></div>
  </div>`;
  side.innerHTML = `<div class="section-title" style="margin-top:6px">Als Nächstes</div>`;

  let history = [];
  try {
    history = await window.chroma.history.get();
  } catch {
    history = [];
  }
  const histItem = history.find((x) => x.id === videoId);
  const startTime = tParam || (histItem?.position > 3 ? histItem.position : 0);

  // Start stream ASAP (don't block on info/stats). yt-dlp info is deduped/cached in backend.
  const infoPromise = window.chroma.api.videoInfo(videoId);
  const streamPromise = window.chroma.api.videoStream(videoId);
  const nextPromise = window.chroma.api.videoNext(videoId);

  const streamRes = await Promise.allSettled([streamPromise]).then(r => r[0]);
  if (cancelled) return () => {};

  const infoRes = await Promise.allSettled([infoPromise]).then(r => r[0]);
  const info =
    infoRes.status === 'fulfilled'
      ? infoRes.value
      : {
          id: videoId,
          title: '',
          channel: '',
          channelId: '',
          description: '',
          duration: 0,
          viewCount: 0,
          likeCount: 0,
          commentCount: 0,
          channelFollowerCount: 0,
          uploadDate: '',
          chapters: [],
          categories: [],
          tags: [],
          dislikes: null,
          sponsorSegments: [],
        };
  const stream = streamRes.status === 'fulfilled' ? streamRes.value : null;
  const nextRes = await Promise.allSettled([nextPromise]).then(r => r[0]);
  if (cancelled) return () => {};
  const next = nextRes.status === 'fulfilled' ? nextRes.value : { recommendations: [] };

  const title = info.title || next.title || 'Video';
  const channelName = info.channel || '';

  state.watch = {
    videoId,
    title,
    channel: channelName,
    recommendations: next.recommendations || [],
    info,
  };
  document.title = `${title} – OpenVideo`;

  /* ------------------------------ playback ------------------------------ */

  if (!sameVideo) {
    if (!stream) {
      const msg =
        (streamRes.status === 'rejected' && streamRes.reason?.message) ||
        'Es konnte kein abspielbarer Stream gefunden werden.';
      showMountError(msg);
    } else {
      player.setStreamInfo(stream);
      player.play({
        videoId,
        title,
        channel: channelName,
        avatar: info.channelAvatar || '',
        info,
        stream,
        startTime: startTime < (info.duration || stream.duration || 0) - 5 ? startTime : 0,
        autoplay: true,
        sponsor: (new Set(state.settings?.sponsorblock?.disabledChannels || [])).has(info.channelId || '') ? [] : (info.sponsorSegments || []),
        chapters: info.chapters || [],
        subtitles: info.subtitles || [],
      });
      inlineLoader?.remove();
      try {
        player.setMode(state.settings.player.defaultMode === 'theater' ? 'theater' : 'normal');
      } catch {
        /* ignore */
      }
      window.chroma.history.add({
        id: videoId,
        title,
        channel: channelName,
        thumbnail: info.thumbnail || '',
        duration: info.duration || 0,
        position: startTime,
      });
    }
  } else if (tParam > 0) {
    try {
      player.video.currentTime = tParam;
    } catch {
      /* ignore */
    }
  }

  /* -------------------------------- meta -------------------------------- */

  const viewsText = info.viewCount ? `${formatCompact(info.viewCount)} Aufrufe` : next.viewsText || '';
  const published = info.uploadDate ? relTime(info.uploadDate) : '';
  const likeBase = Number(info.likeCount) || 0;
  const dislikeBase = Number(info.dislikes?.count) || 0;
  const hasDislikes = Boolean(info.dislikes && !info.dislikes.deleted);
  let reaction = 'none';

  function likeCountText() {
    return formatCompact(likeBase + (reaction === 'like' ? 1 : 0));
  }
  function dislikeCountText() {
    return hasDislikes ? formatCompact(dislikeBase + (reaction === 'dislike' ? 1 : 0)) : 'Dislike';
  }

  const channelSubs = info.channelFollowerCount
    ? `${formatCompact(info.channelFollowerCount)} Abonnenten`
    : '';
  // Fill avatar from recommendation/channel card if missing
  if (!info.channelAvatar) {
    const rec = (next.recommendations || []).find(r => r.channelId && info.channelId && r.channelId === info.channelId && r.avatar);
    if (rec?.avatar) info.channelAvatar = rec.avatar;
  }

  metaHost.innerHTML = `
    <h1 class="watch-title">${esc(title)}</h1>
    <div class="watch-subrow">
      <div class="watch-channel">
        <span class="avatar" id="wc-avatar">${esc((channelName || '?').slice(0, 2).toUpperCase())}</span>
        <div class="wc-text">
          <a class="wc-name" id="wc-name">${esc(channelName || 'Unbekannter Kanal')}</a>
          <div class="wc-subs">${esc(channelSubs)}</div>
        </div>
      </div>
      <div class="watch-actions">
        <button class="btn ${state.account.loggedIn ? '' : 'accent'}" id="watch-subscribe">Abonnieren</button>
        <div class="like-group">
          <button class="action-btn" id="watch-like">${icon('like')}<span>${likeCountText()}</span></button>
          <span class="sep"></span>
          <button class="action-btn" id="watch-dislike">${icon('dislike')}<span>${dislikeCountText()}</span></button>
        </div>
        <button class="action-btn" id="watch-share">${icon('share')}<span>Teilen</span></button>
        <button class="action-btn" id="watch-download">${icon('download')}<span>Herunterladen</span></button>
        <button class="action-btn" id="watch-save">${icon('save')}<span>Merken</span></button>
        <button class="action-btn" id="watch-more" title="Mehr">${icon('more')}</button>
      </div>
    </div>
    <div class="watch-description" id="watch-desc">
      <div class="wd-stats">
        ${viewsText ? `<span>${esc(viewsText)}</span>` : ''}
        ${published ? `<span>${esc(published)}</span>` : ''}
        ${info.likeCount ? `<span>${formatCompact(info.likeCount)} Likes</span>` : ''}
        ${hasDislikes ? `<span>${formatCompact(dislikeBase)} Dislikes</span>` : ''}
        ${info.ageLimit ? `<span class="tag">FSK ${info.ageLimit}</span>` : ''}
        <span class="tag">Werbefrei</span>
      </div>
      <div class="wd-text" id="wd-text">${esc(info.description || 'Keine Beschreibung vorhanden.')}</div>
      <div class="wd-more">Mehr anzeigen</div>
    </div>
  `;

  metaHost.querySelector('#watch-desc').addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const box = metaHost.querySelector('#watch-desc');
    box.classList.toggle('open');
    box.querySelector('.wd-more').textContent = box.classList.contains('open')
      ? 'Weniger anzeigen'
      : 'Mehr anzeigen';
  });

  metaHost.querySelector('#wc-name').addEventListener('click', () => {
    if (info.channelId) openChannel(info.channelId);
    else location.hash = `#/search?q=${encodeURIComponent(channelName)}`;
  });

  let subscribed = false;
  const subBtn = metaHost.querySelector('#watch-subscribe');
  subBtn.addEventListener('click', async () => {
    if (!state.account.loggedIn) {
      toast('Bitte melde dich an, um zu abonnieren.', 'error');
      document.dispatchEvent(new CustomEvent('chroma:login'));
      return;
    }
    if (!info.channelId) return;
    try {
      await window.chroma.api.subscribe({ channelId: info.channelId, subscribe: !subscribed });
      subscribed = !subscribed;
      subBtn.classList.toggle('accent', !subscribed);
      subBtn.textContent = subscribed ? 'Abonniert' : 'Abonnieren';
      subBtn.classList.remove('subscribed-pulse');
      void subBtn.offsetWidth;
      subBtn.classList.add('subscribed-pulse');
      toast(subscribed ? 'Kanal abonniert' : 'Abo entfernt', 'success');
    } catch (err) {
      toast(err.message || 'Aktion fehlgeschlagen', 'error');
    }
  });

  const likeBtn = metaHost.querySelector('#watch-like');
  const dislikeBtn = metaHost.querySelector('#watch-dislike');

  function paintReactions() {
    likeBtn.querySelector('span').textContent = likeCountText();
    dislikeBtn.querySelector('span').textContent = dislikeCountText();
    likeBtn.classList.toggle('active', reaction === 'like');
    dislikeBtn.classList.toggle('active', reaction === 'dislike');
  }

  function pop(btn) {
    btn.classList.remove('pop');
    // restart animation
    void btn.offsetWidth;
    btn.classList.add('pop');
  }

  async function react(action) {
    if (!state.account.loggedIn) {
      toast('Bitte melde dich an, um Videos zu bewerten.', 'error');
      document.dispatchEvent(new CustomEvent('chroma:login'));
      return;
    }
    const nextReaction = reaction === action ? 'none' : action;
    const btn = action === 'like' ? likeBtn : dislikeBtn;
    pop(btn);
    try {
      await window.chroma.api.like({
        videoId,
        action: nextReaction === 'none' ? 'remove' : nextReaction,
      });
      reaction = nextReaction;
      paintReactions();
      if (reaction !== 'none') pop(reaction === 'like' ? likeBtn : dislikeBtn);
      toast(
        reaction === 'like' ? 'Video geliked' : reaction === 'dislike' ? 'Dislike gespeichert' : 'Bewertung entfernt',
        'success'
      );
    } catch (err) {
      toast(err.message || 'Bewertung fehlgeschlagen', 'error');
    }
  }

  likeBtn.addEventListener('click', () => react('like'));
  dislikeBtn.addEventListener('click', () => react('dislike'));

  metaHost.querySelector('#watch-share').addEventListener('click', async () => {
    const ok = await copyText(`https://www.youtube.com/watch?v=${videoId}`);
    toast(ok ? 'Link kopiert' : 'Kopieren fehlgeschlagen', ok ? 'success' : 'error');
  });

  metaHost.querySelector('#watch-download').addEventListener('click', () =>
    ctx.openDownload({
      videoId,
      title,
      channel: channelName,
      thumbnail: info.thumbnail || '',
    })
  );

  metaHost.querySelector('#watch-save').addEventListener('click', () => {
    queueAdd({
      id: videoId,
      title,
      channel: channelName,
      thumbnail: info.thumbnail || '',
      duration: info.duration || 0,
      durationText: info.duration ? secondsToTime(info.duration) : '',
      avatar: '',
      views: viewsText,
      published,
    });
    toast('Zur Warteschlange hinzugefügt', 'success');
  });

  metaHost.querySelector('#watch-more').addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sbDisabled = new Set(state.settings?.sponsorblock?.disabledChannels || []);
    const channelSbOff = info.channelId && sbDisabled.has(info.channelId);
    showMenu(
      [
        { label: 'Link kopieren', icon: 'link', onClick: async () => {
          const ok = await copyText(`https://www.youtube.com/watch?v=${videoId}`);
          toast(ok ? 'Link kopiert' : 'Kopieren fehlgeschlagen', ok ? 'success' : 'error');
        } },
        { label: 'Im Browser öffnen', icon: 'external', onClick: () => window.chroma.app.openExternal(`https://www.youtube.com/watch?v=${videoId}`) },
        ...(info.channelId
          ? [
              { label: 'Kanal öffnen', icon: 'users', onClick: () => openChannel(info.channelId) },
              { label: channelSbOff ? 'SponsorBlock für Kanal aktivieren' : 'SponsorBlock für Kanal deaktivieren', icon: 'shield', onClick: async () => {
                  const list = new Set(state.settings?.sponsorblock?.disabledChannels || []);
                  if (list.has(info.channelId)) list.delete(info.channelId); else list.add(info.channelId);
                  await saveSettings({ sponsorblock: { disabledChannels: [...list] } });
                  toast(list.has(info.channelId) ? 'SponsorBlock für diesen Kanal deaktiviert' : 'SponsorBlock für diesen Kanal aktiviert', 'success');
                } },
            ]
          : []),
        { sep: true },
        { label: 'Zur Warteschlange', icon: 'queue', onClick: () => {
          queueAdd({ id: videoId, title, channel: channelName, thumbnail: info.thumbnail, duration: info.duration });
          toast('Zur Warteschlange hinzugefügt', 'success');
        } },
        { label: 'Herunterladen', icon: 'download', onClick: () =>
          ctx.openDownload({ videoId, title, channel: channelName, thumbnail: info.thumbnail || '' }) },
      ],
      rect.left,
      rect.bottom + 6
    );
  });

  buildStats();
  buildTranscript();
  buildComments();

  /* ------------------------------ stats ------------------------------ */

  function buildStats() {
    const likes = likeBase;
    const dislikes = hasDislikes ? dislikeBase : 0;
    const total = likes + dislikes;
    const likePct = total ? Math.round((likes / total) * 100) : 0;
    const rating = Number(info.dislikes?.rating) || 0;

    const panel = h(`<section class="stats-panel">
      <h3>${icon('chart')} Video-Statistiken</h3>
      <div class="stat-grid">
        <div class="stat">
          <span class="stat-label">${icon('eye')} Aufrufe</span>
          <span class="stat-value">${info.viewCount ? formatNumber(info.viewCount) : (next.viewsText ? esc(next.viewsText) : '–')}</span>
          <span class="stat-sub">${viewsText || 'laut YouTube'}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('like')} Likes</span>
          <span class="stat-value">${info.likeCount ? formatNumber(likes) : '–'}</span>
          <span class="stat-sub">${total ? `${likePct}% Zustimmung` : 'keine Angabe'}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('dislike')} Dislikes</span>
          <span class="stat-value">${hasDislikes ? formatNumber(dislikes) : '–'}</span>
          <span class="stat-sub">${hasDislikes ? 'via Return YouTube Dislike' : 'nicht verfügbar'}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('comment')} Kommentare</span>
          <span class="stat-value">${info.commentCount ? formatNumber(info.commentCount) : next.commentCount ? esc(next.commentCount) : '–'}</span>
          <span class="stat-sub">${rating ? `Bewertung ${rating.toFixed(1)} / 5` : 'geschätzt'}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('users')} Kanal-Abos</span>
          <span class="stat-value">${info.channelFollowerCount ? formatCompact(info.channelFollowerCount) : '–'}</span>
          <span class="stat-sub">${esc(channelName || '')}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('calendar')} Veröffentlicht</span>
          <span class="stat-value">${info.uploadDate ? esc(formatDate(info.uploadDate)) : '–'}</span>
          <span class="stat-sub">${esc(published || '')}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('clock')} Dauer</span>
          <span class="stat-value">${info.duration ? secondsToTime(info.duration) : '–'}</span>
          <span class="stat-sub">${info.availableHeights?.length ? `bis ${Math.max(...info.availableHeights)}p` : stream?.heights?.length ? `bis ${Math.max(...stream.heights)}p` : ''}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${icon('film')} Format</span>
          <span class="stat-value">${info.isLive ? 'LIVE' : (stream?.kind === 'hls' ? 'HLS' : 'MP4')}</span>
          <span class="stat-sub">${info.categories?.[0] ? esc(info.categories[0]) : 'Video'}</span>
        </div>
      </div>
      ${hasDislikes || info.likeCount
        ? `<div class="ratio-wrap">
            <div class="ratio-bar">
              <span class="likes" style="width:${likePct}%"></span>
              <span class="dislikes" style="width:${100 - likePct}%"></span>
            </div>
            <div class="ratio-legend"><span><b>${likePct}%</b> Likes</span><span><b>${100 - likePct}%</b> Dislikes</span></div>
          </div>`
        : ''}
      ${info.chapters?.length
        ? `<div class="chapters-list">${info.chapters
            .map(
              (ch, i) =>
                `<button class="chapter-chip" data-start="${Number(ch.start_time) || 0}"><span>${secondsToTime(
                  ch.start_time
                )}</span>${esc(ch.title || 'Kapitel ' + (i + 1))}</button>`
            )
            .join('')}</div>`
        : ''}
      ${info.tags?.length
        ? `<div class="chapters-list" style="margin-top:10px">${info.tags
            .map((t) => `<span class="tag" style="background:var(--bg-card);color:var(--text-dim)">#${esc(t)}</span>`)
            .join('')}</div>`
        : ''}
    </section>`);

    panel.querySelectorAll('.chapter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const start = Number(btn.dataset.start) || 0;
        try {
          player.video.currentTime = start;
          player.video.play().catch(() => {});
        } catch {
          /* ignore */
        }
      });
    });
    metaHost.appendChild(panel);
  }

  /* ----------------------------- comments ----------------------------- */

  function buildComments() {
    const initialCount = info.commentCount
      ? formatNumber(info.commentCount)
      : next.commentCount
        ? esc(next.commentCount)
        : '';
    const block = h(`<section class="comments-block">
      <div class="comments-head">
        <h3>${icon('comment')} Kommentare <span class="count">${initialCount}</span></h3>
        <button class="btn small outline" id="comments-load">Kommentare laden</button>
      </div>
      <div class="comments-list"></div>
      <div class="load-more-wrap" style="display:none"><button class="btn outline" id="comments-more">Mehr Kommentare</button></div>
    </section>`);
    metaHost.appendChild(block);

    const list = block.querySelector('.comments-list');
    const loadBtn = block.querySelector('#comments-load');
    const moreWrap = block.querySelector('.load-more-wrap');
    const moreBtn = block.querySelector('#comments-more');
    let token = next.commentsToken || null;
    let loading = false;
    let loaded = false;

    function renderComment(c) {
      const el = h(`<div class="comment">
        <span class="avatar">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" loading="lazy">` : esc((c.author || '?').slice(0, 2).toUpperCase())}</span>
        <div class="c-body">
          <div class="c-head">
            <a class="c-author">${esc(c.author || 'Unbekannt')}</a>
            ${c.isCreator ? '<span class="c-creator">CREATOR</span>' : ''}
            <span class="c-time">${esc(c.published || '')}</span>
          </div>
          <div class="c-text">${esc(c.text || '')}</div>
          <div class="c-actions">
            <span class="like-mini">${icon('like')} ${c.likes ? formatCompact(c.likes) : ''}</span>
            ${c.replies ? `<span>${formatNumber(c.replies)} Antworten</span>` : ''}
          </div>
        </div>
      </div>`);
      el.querySelector('.c-author').addEventListener('click', () => {
        if (c.channelId) openChannel(c.channelId);
      });
      return el;
    }

    async function load(more = false) {
      if (loading) return;
      if (!more && loaded) return;
      loading = true;
      loadBtn.disabled = true;
      if (!more) {
        loadBtn.innerHTML = '<div class="spinner" style="width:16px;height:16px;border-width:2px"></div> Laden…';
      } else {
        moreBtn.disabled = true;
        moreBtn.innerHTML = '<div class="spinner" style="width:16px;height:16px;border-width:2px"></div> Laden…';
      }
      try {
        const res = await window.chroma.api.comments(
          more ? { continuation: token } : { continuation: token, videoId }
        );
        if (cancelled) return;
        if (!more) list.innerHTML = '';
        for (const c of res.comments || []) list.appendChild(renderComment(c));
        token = res.continuation || null;
        loaded = true;
        loadBtn.style.display = 'none';
        moreWrap.style.display = token ? '' : 'none';
        if (!list.children.length) {
          list.innerHTML = '<div style="color:var(--text-dim);font-size:13px;padding:8px 0">Keine Kommentare vorhanden.</div>';
        }
      } catch (err) {
        toast(err.message || 'Kommentare konnten nicht geladen werden', 'error');
        loadBtn.disabled = false;
        loadBtn.textContent = 'Kommentare laden';
      } finally {
        loading = false;
        loadBtn.disabled = false;
        moreBtn.disabled = false;
        moreBtn.innerHTML = 'Mehr Kommentare';
      }
    }

    loadBtn.addEventListener('click', () => load(false));
    moreBtn.addEventListener('click', () => load(true));

    if (token && state.account.loggedIn) {
      setTimeout(() => {
        if (!cancelled) load(false);
      }, 900);
    }
  }

  function buildTranscript() {
    const subs = (info.subtitles || []).filter(s => s.ext === 'vtt');
    const box = h(`<section class="comments-block" style="margin-top:14px">
      <div class="comments-head">
        <h3>${icon('comment')} Transkript</h3>
        <button class="btn small outline" id="transcript-load"${subs.length ? '' : ' disabled'}>${subs.length ? 'Transkript laden' : 'Nicht verfügbar'}</button>
      </div>
      <div class="comments-list" id="transcript-body" style="max-height:280px;overflow:auto;white-space:pre-wrap;font-size:13px;color:var(--text-dim)">${subs.length ? '' : '<div class="muted">Für dieses Video wurden keine VTT-Untertitel gefunden.</div>'}</div>
    </section>`);
    metaHost.appendChild(box);
    const btn = box.querySelector('#transcript-load');
    const body = box.querySelector('#transcript-body');
    btn?.addEventListener('click', async () => {
      if (!subs.length) return;
      btn.disabled = true; btn.textContent = 'Lädt…';
      try {
        const sub = subs.find(x => (x.lang||'').startsWith(state.settings.player?.captionLang || 'de')) || subs[0];
        const res = await fetch(sub.url);
        const text = await res.text();
        const lines = text.split(/\r?\n/).map(l=>l.trim()).filter(l => l && !/^WEBVTT/.test(l) && !/^\d+$/.test(l) && !/-->/.test(l) && !/^NOTE/.test(l) && !/^Kind:/.test(l) && !/^Language:/.test(l));
        const cleaned = [];
        for (const l of lines) { if (cleaned[cleaned.length-1] !== l) cleaned.push(l.replace(/<[^>]+>/g,'')); }
        body.textContent = cleaned.join(' ') || 'Kein lesbarer Transkripttext gefunden.';
        btn.textContent = 'Transkript geladen';
      } catch (err) {
        body.textContent = 'Transkript konnte nicht geladen werden: ' + (err.message || err);
        btn.disabled = false; btn.textContent = 'Erneut versuchen';
      }
    });
  }

  /* -------------------------- recommendations -------------------------- */

  const recWrap = h(`<div>
    <div class="section-title" style="margin-top:4px">
      Als Nächstes
      <span class="spacer"></span>
      <label class="toggle" title="Autoplay">
        <input type="checkbox" id="watch-autoplay" ${state.settings.player.autoplay ? 'checked' : ''}>
        <span class="knob"></span>
      </label>
    </div>
    <div class="rec-list"></div>
  </div>`);
  const recList = recWrap.querySelector('.rec-list');
  const recs = (next.recommendations || []).filter((r) => r.id !== videoId && r.type !== 'channel');
  if (!recs.length) {
    recList.innerHTML = '<div style="color:var(--text-dim);font-size:13px;padding:8px">Keine Empfehlungen verfügbar.</div>';
  }
  for (const rec of recs) {
    if (state.settings?.feed?.hideAI && rec?.isAI) continue;
    recList.appendChild(
      recCard(rec, {
        onPlay: () => openVideo(rec.id, rec),
      })
    );
  }
  recWrap.querySelector('#watch-autoplay').addEventListener('change', async (e) => {
    await saveSettings({ player: { autoplay: e.target.checked } }, { quiet: true });
    toast(e.target.checked ? 'Autoplay aktiviert' : 'Autoplay deaktiviert', 'info', 1600);
  });
  side.appendChild(recWrap);

  return () => {
    cancelled = true;
  };
}
