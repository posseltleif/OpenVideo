'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function on(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('chroma', {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch) => ipcRenderer.invoke('settings:set', patch),
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
    showItem: (file) => ipcRenderer.invoke('shell:showItem', file),
    openPath: (file) => ipcRenderer.invoke('shell:openPath', file),
    pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
    pickMediaFolder: () => ipcRenderer.invoke('media:pickFolder'),
    pickM3U: () => ipcRenderer.invoke('media:pickM3U'),
    windowColor: (color) => ipcRenderer.invoke('theme:windowColor', color),
  },
  win: {
    minimize: () => ipcRenderer.invoke('win:minimize'),
    maximize: () => ipcRenderer.invoke('win:maximize'),
    close: () => ipcRenderer.invoke('win:close'),
    isMaximized: () => ipcRenderer.invoke('win:isMaximized'),
    onState: (cb) => on('win:state', cb),
  },
  api: {
    home: (opts) => ipcRenderer.invoke('home:get', opts),
    search: (opts) => ipcRenderer.invoke('search:query', opts),
    suggest: (q) => ipcRenderer.invoke('search:suggest', q),
    channel: (opts) => ipcRenderer.invoke('channel:get', opts),
    videoInfo: (videoId) => ipcRenderer.invoke('video:info', videoId),
    videoStream: (videoId) => ipcRenderer.invoke('video:stream', videoId),
    videoNext: (videoId) => ipcRenderer.invoke('video:next', videoId),
    comments: (opts) => ipcRenderer.invoke('comments:get', opts),
    subscriptions: (opts) => ipcRenderer.invoke('subscriptions:get', opts),
    youtubeHistory: (opts) => ipcRenderer.invoke('youtube-history:get', opts),
    playlists: () => ipcRenderer.invoke('playlists:get'),
    playlist: (opts) => ipcRenderer.invoke('playlist:get', opts),
    like: (opts) => ipcRenderer.invoke('like', opts),
    subscribe: (opts) => ipcRenderer.invoke('subscribe', opts),
  },
  account: {
    status: (opts) => ipcRenderer.invoke('account:status', opts),
    importFromBrowser: (browser) => ipcRenderer.invoke('account:import', { browser }),
    importFile: () => ipcRenderer.invoke('account:importFile'),
    importText: (text) => ipcRenderer.invoke('account:importText', text),
    openLoginWindow: () => ipcRenderer.invoke('account:loginWindow'),
    openBrowserLogin: () => ipcRenderer.invoke('account:loginBrowser'),
    logout: () => ipcRenderer.invoke('account:logout'),
    onChanged: (cb) => on('account:changed', cb),
    onLoginBlocked: (cb) => on('account:loginBlocked', cb),
    onLoginBrowser: (cb) => on('account:loginBrowser', cb),
  },
  queue: {
    get: () => ipcRenderer.invoke('queue:get'),
    set: (value) => ipcRenderer.invoke('queue:set', value),
  },
  history: {
    get: () => ipcRenderer.invoke('history:get'),
    add: (item) => ipcRenderer.invoke('history:add', item),
    update: (id, position) => ipcRenderer.invoke('history:update', { id, position }),
    remove: (id) => ipcRenderer.invoke('history:remove', id),
    clear: () => ipcRenderer.invoke('history:clear'),
  },
  downloads: {
    list: () => ipcRenderer.invoke('downloads:list'),
    start: (payload) => ipcRenderer.invoke('downloads:start', payload),
    cancel: (id) => ipcRenderer.invoke('downloads:cancel', id),
    remove: (id, deleteFile) => ipcRenderer.invoke('downloads:remove', { id, deleteFile }),
    openFolder: () => ipcRenderer.invoke('downloads:openFolder'),
    onUpdate: (cb) => on('download:update', cb),
  },
  popout: {
    open: (params) => ipcRenderer.invoke('popout:open', params),
    close: () => ipcRenderer.invoke('popout:close'),
    pin: (pin) => ipcRenderer.invoke('popout:pin', pin),
    minimize: () => ipcRenderer.invoke('popout:minimize'),
    sendTime: (payload) => ipcRenderer.send('popout:time', payload),
    onSync: (cb) => on('popout:sync', cb),
    onClosed: (cb) => on('popout:closed', cb),
  },
});
