// Leichte Übersetzungsschicht für OpenVideo.
// Deutsch ist die Standardsprache; alle sichtbaren App-Texte laufen über t().
// Bei Sprachwechsel wird das DOM neu übersetzt und die aktuelle Ansicht neu gerendert.

export const LANGUAGES = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
];

const STRINGS = {
  de: {
    home: 'Start', subscriptions: 'Abos', you: 'Du', history: 'Verlauf', playlists: 'Playlists',
    media: 'Medien', queue: 'Warteschlange', downloads: 'Downloads', discover: 'Entdecken',
    music: 'Musik', gaming: 'Gaming', news: 'Nachrichten', films: 'Filme', settings: 'Einstellungen',
    about: 'Über', noAds: 'Keine Werbung', localPlayback: 'Lokale Wiedergabe',
    menu: 'Menü', moreServices: 'Weitere Dienste', services: 'Dienste', manageServices: 'Dienste verwalten',
    mediaServices: 'Medien & Dienste', localJellyfin: 'Lokal / Jellyfin', search: 'Suchen',
    clear: 'Löschen', voiceSearch: 'Sprachsuche', cast: 'Auf Gerät wiedergeben', account: 'Konto',
    minimize: 'Minimieren', maximize: 'Maximieren', restore: 'Wiederherstellen', close: 'Schließen',
    hideAITooltip: 'KI-Videos ausblenden', hideAIOn: 'KI-Videos werden ausgeblendet (klicken zum Anzeigen)',
    aiHiddenToast: 'KI-Videos werden ausgeblendet', aiShownToast: 'KI-Videos werden angezeigt',
    language: 'Sprache', languageDesc: 'Sprache der Benutzeroberfläche. Deutsch oder Englisch.',

    settingsTitle: 'Einstellungen', settingsSub: 'Passe OpenVideo an deinen Geschmack an',
    appearance: 'Darstellung', playback: 'Wiedergabe', info: 'Über die App', shortcuts: 'Tastenkürzel',
    theme: 'YouTube-Theme', themeDesc: 'Presets orientieren sich an den verschiedenen Versionen der YouTube-Website/-App und ändern Farben, Struktur, Kacheln und Navigation.',
    accent: 'Akzentfarbe', background: 'Hintergrund', dark: 'Dunkel', light: 'Hell', amoled: 'AMOLED',
    radius: 'Eckenradius', density: 'Dichte', comfortable: 'Komfortabel', compact: 'Kompakt',
    hoverPreview: 'Hover-Vorschau / Thumbnail-Animation', compactSidebar: 'Seitenleiste kompakt',
    buttons: 'Buttons anpassen', captionsBtn: 'Untertitel-Button', sleepBtn: 'Sleep-Timer-Button',
    miniBtn: 'Miniplayer-Button', theaterBtn: 'Kino-Button', popoutBtn: 'Pop-out-Button',
    maxQuality: 'Maximale Videoqualität', bestAvailable: 'Beste verfügbare', autoplay: 'Autoplay',
    sponsorblock: 'SponsorBlock', captionsDefault: 'Untertitel standardmäßig aktivieren',
    defaultMode: 'Standard-Wiedergabemodus', normal: 'Normal', theater: 'Kinomodus',
    downloadFolder: 'Download-Ordner', chooseFolder: 'Ordner wählen', defaultFolder: 'Standardordner',
    defaultQuality: 'Standardqualität', audioOnly: 'Nur Audio', audioFormat: 'Audioformat',
    signedIn: 'Angemeldet', signedOut: 'Nicht angemeldet', signInBrowser: 'Im Browser anmelden',
    importCookies: 'Cookies importieren', importFromBrowser: 'Cookies aus Browser importieren',
    importFromFile: 'Cookies aus Datei oder Zwischenablage', pasteCookies: 'Cookies einfügen',
    logout: 'Abmelden', refreshAccount: 'Konto aktualisieren',
    resetKeys: 'Standardbelegung wiederherstellen', keyCaptureTooltip: 'Klicken, dann neue Taste drücken (Esc bricht ab)',
    pressKey: 'Taste drücken…', keyCaptureHint: 'Auf eine Taste klicken und die neue Taste drücken. Esc bricht ab.',

    welcome: 'Willkommen bei OpenVideo', welcomeText: 'Melde dich mit deinem YouTube-Konto an, um Abos, Verlauf und Empfehlungen zu sehen – ohne Werbung.', signIn: 'Anmelden',
    all: 'Alle', tech: 'Technik', comedy: 'Comedy', science: 'Wissenschaft', sport: 'Sport', filmAnimation: 'Film & Animation',
    noRecommendations: 'Keine Empfehlungen', loadError: 'Laden fehlgeschlagen', retry: 'Erneut versuchen',
    refresh: 'Aktualisieren', loadMore: 'Mehr laden', loading: 'Laden…', recommended: 'Für dich empfohlen',
    searchResults: 'Ergebnisse für', popularVideos: 'Beliebte Videos', filter: 'Filter', relevance: 'Relevanz',
    views: 'Aufrufe', rating: 'Bewertung', newest: 'Neueste', anyDate: 'Beliebiges Datum', today: 'Heute',
    thisWeek: 'Diese Woche', thisMonth: 'Dieser Monat', thisYear: 'Dieses Jahr', anyDuration: 'Beliebige Dauer',
    short: 'Kurz (< 4 Min.)', medium: 'Mittel (4–20 Min.)', long: 'Lang (> 20 Min.)', allTypes: 'Alle Typen',
    videos: 'Videos', channels: 'Kanäle', noVideosFilter: 'Keine Videos (KI-Filter aktiv).',

    next: 'Als Nächstes', watchError: 'Wiedergabe fehlgeschlagen', noVideo: 'Kein Video ausgewählt',
    noVideoText: 'Wähle ein Video auf der Startseite oder über die Suche aus.', toHome: 'Zur Startseite',
    channel: 'Kanal', noChannel: 'Kein Kanal ausgewählt', subscribe: 'Abonnieren', subscribed: 'Abonniert',
    comments: 'Kommentare', description: 'Beschreibung', stats: 'Statistiken', transcript: 'Transkript',
    copyLink: 'Link kopieren', save: 'Speichern', addedToQueue: 'Zur Warteschlange', download: 'Herunterladen',

    emptyQueue: 'Deine Warteschlange ist leer', emptyQueueText: 'Öffne das Menü einer Videokarte und wähle „Zur Warteschlange“, um Videos hier zu sammeln.',
    discoverVideos: 'Videos entdecken', clearQueue: 'Leeren', currentVideo: 'Aktuelles Video', startPlayback: 'Wiedergabe starten',
    repeat: 'Wiederholen', off: 'Aus', allWord: 'Alle', oneVideo: 'Ein Video', shuffle: 'Zufall', on: 'An',
    nothingPlaying: 'Es wird gerade nichts abgespielt', alreadyInQueue: 'Video ist bereits in der Warteschlange',
    queueCleared: 'Warteschlange geleert', queueEmpty: 'Die Warteschlange ist leer',

    downloadTitle: 'Heruntergeladenene Videos und Audiodateien', openFolder: 'Ordner öffnen', cancel: 'Abbrechen',
    play: 'Abspielen', inFolder: 'Im Ordner', again: 'Erneut', more: 'Mehr', showInFolder: 'Im Ordner anzeigen',
    openFile: 'Datei öffnen', removeEntry: 'Eintrag entfernen', removeEntryFile: 'Eintrag & Datei löschen',
    starting: 'Startet', downloading: 'Lädt', done: 'Fertig', error: 'Fehler', cancelled: 'Abgebrochen', interrupted: 'Unterbrochen',
    eta: 'noch', downloadVideo: 'Video herunterladen', defaultFolderShort: 'Standardordner', downloadStarted: 'Download gestartet – Fortschritt unter Downloads',

    subsTitle: 'Abonnements', subsSub: 'Neueste Videos deiner abonnierten Kanäle', signInSubs: 'Melde dich an, um deine Abos zu sehen',
    noSubs: 'Keine Abos gefunden', subscriberChannels: 'Abonniere Kanäle auf YouTube, um hier ihre neuen Videos zu sehen.',
    accountTab: 'YouTube-Konto', deviceTab: 'Dieses Gerät',

    player: 'Player', loadingStream: 'Stream wird geladen…', retryPlayback: 'Erneut versuchen',
    toVideo: 'Zum Video', closeMini: 'Miniplayer schließen', playPause: 'Wiedergabe/Pause', previous: 'Vorheriges',
    mute: 'Stummschalten', volume: 'Lautstärke', quality: 'Qualität', captions: 'Untertitel', sleepTimer: 'Sleep-Timer',
    speed: 'Geschwindigkeit', fullscreen: 'Vollbild', position: 'Wiedergabeposition', pauseAtEnd: 'Ende des Videos',
    sleepOff: 'Sleep-Timer aus', sleepEnd: 'Sleep-Timer: am Videoende pausieren', sleepPaused: 'Sleep-Timer: Wiedergabe pausiert',
    noSubtitles: 'Keine Untertitel für dieses Video verfügbar', captionsOn: 'Untertitel aktiviert', captionsOff: 'Untertitel deaktiviert',
    noStream: 'Kein Stream gefunden.', streamError: 'Streamfehler:', videoError: 'Video konnte nicht wiedergegeben werden (Code ',
    sponsor: 'Sponsor', selfpromo: 'Eigenwerbung', interaction: 'Interaktions-Erinnerung', intro: 'Intro', outro: 'Outro', preview: 'Vorschau',
    musicOfftopic: 'Nicht-Musik-Teil', segment: 'Segment', bestConnection: 'Beste Verbindung',
    pin: 'Immer im Vordergrund', backToApp: 'Zurück in die App', popoutError: 'Streamfehler – bitte in der App erneut öffnen.',

    online: 'Wieder online', offline: 'Keine Internetverbindung', noNext: 'Kein weiteres Video verfügbar',
    videoAdded: 'Aktuelles Video hinzugefügt', voiceUnavailable: 'Sprachsuche ist in dieser Version nicht verfügbar.',
    accountUpdated: 'Konto aktualisiert', signedOut: 'Abgemeldet', signInBrowserShort: 'Im Browser anmelden',
    loginWindowOpen: 'Anmeldefenster konnte nicht geöffnet werden', loginAlready: 'Das Anmeldefenster ist bereits geöffnet. Melde dich dort an und schließe es danach.',
    loginImported: 'Anmeldung wird übernommen…', loginAs: 'Angemeldet als', noLogin: 'Keine Anmeldung übernommen. Bitte im geöffneten Browserfenster bei YouTube anmelden und es erst danach schließen.',
    loginFailed: 'Die Anmeldung konnte nicht übernommen werden. Alternativ cookies.txt importieren.',
    googleBlocks: 'Google blockiert die Anmeldung', later: 'Später', chooseCookies: 'cookies.txt wählen',
    toSettings: 'Zu den Einstellungen', importFailed: 'Import fehlgeschlagen',

    untitled: 'Ohne Titel', noTitle: 'Kein Titel', none: 'Keine', unknownError: 'Unbekannter Fehler',
    playlistsLocal: 'Lokale Playlists und (wenn angemeldet) deine YouTube-Playlists',
    quickAccess: 'Schnellzugriff', ytPlaylists: 'YouTube-Playlists', myLocalPlaylists: 'Meine lokalen Playlists',
    noLocalPlaylists: 'Noch keine lokalen Playlists', createPlaylist: 'Playlist erstellen',
    localPlaylist: 'Lokale Playlist', playlistEmpty: 'Playlist ist leer',
    playlistLoadFailed: 'Playlist ist leer oder konnte nicht geladen werden', playlistOpenFailed: 'Playlist konnte nicht geöffnet werden',
    notSignedIn: 'Nicht angemeldet', signInForPlaylists: 'Melde dich an, um deine YouTube-Playlists zu synchronisieren.',
    noYTPlaylists: 'Keine YouTube-Playlists gefunden', noYTPlaylistsText: 'Es wurden keine Playlists vom Konto geladen.',
    name: 'Name', create: 'Erstellen', cancelLower: 'abbrechen',

    channelLoading: 'Kanal wird geladen…', accountChecking: 'Konto wird geprüft…', subsLoading: 'Abos werden geladen…',
    moreVideos: 'Mehr Videos', openInBrowser: 'Im Browser öffnen',
    aboutChannel: 'Über', sortBy: 'Sortieren nach', popular: 'Beliebt', oldest: 'Älteste',
    noVideosHere: 'Keine Videos hier', noVideosHereText: 'Für diesen Kanal konnten keine Videos geladen werden.',

    historyTitle: 'Verlauf', historyLoading: 'Verlauf wird geladen…', clearHistory: 'Verlauf löschen',
    localHistory: 'Lokaler Verlauf', noHistory: 'Kein Verlauf', noHistoryText: 'Noch keine Videos abgespielt.',
    continueWatching: 'Weiterschauen', removeHistory: 'Eintrag entfernen',

    loadingShort: 'Lädt…', live: 'LIVE', sponsorSkip: 'Sponsor übersprungen',

    playPauseLabel: 'Wiedergabe / Pause',
    seekBack10Label: '10 Sekunden zurück', seekForward10Label: '10 Sekunden vor',
    seekBack5Label: '5 Sekunden zurück', seekForward5Label: '5 Sekunden vor',
    volumeUpLabel: 'Lautstärke erhöhen', volumeDownLabel: 'Lautstärke verringern',
    nextVideoLabel: 'Nächstes Video', previousVideoLabel: 'Vorheriges Video',
    captionsToggleLabel: 'Untertitel umschalten', searchFocusLabel: 'Suche fokussieren',

    startPage: 'Startseite',
    homeTitle: 'OpenVideo – Startseite',
    aboutOpenVideo: 'Über OpenVideo',
    loadingLong: 'Wird geladen…',
    somethingWrong: 'Etwas ist schiefgelaufen',
    unknownChannel: 'Unbekannter Kanal',
    noDescription: 'Keine Beschreibung vorhanden.',
    noData: 'keine Angabe',
    notAvailable: 'nicht verfügbar',
    estimated: 'geschätzt',
    noViews: 'Keine Aufrufe',
    addedToQueueLong: 'Zur Warteschlange hinzugefügt',
    playNext: 'Als Nächstes abspielen',
    playingNext: 'Wird als Nächstes abgespielt',
    addToLocalPlaylist: 'Zu lokaler Playlist hinzufügen',
    openChannel: 'Kanal öffnen',
    copyChannelLink: 'Kanal-Link kopieren',
    channelLinkCopied: 'Kanal-Link kopiert',
    sponsorEnableChannel: 'SponsorBlock für Kanal aktivieren',
    sponsorDisableChannel: 'SponsorBlock für Kanal deaktivieren',
    sponsorDisabledChannel: 'SponsorBlock für diesen Kanal deaktiviert',
    sponsorEnabledChannel: 'SponsorBlock für diesen Kanal aktiviert',
    playlistsUnsupported: 'Playlists werden in dieser Version noch nicht unterstützt.',
    qualityUnavailable: 'Qualitätswahl ist bei diesem Stream nicht verfügbar.',
    fullscreenFailed: 'Vollbild konnte nicht aktiviert werden.',
    popoutWindow: 'Pop-out-Fenster',
    nextShort: 'Nächstes',
    previousShort: 'Vorheriges',
    spaceKey: 'Leertaste',
    ctrlKey: 'Strg',
    superKey: 'Super',
    layoutYouTubeDark: 'YouTube Dark (aktuell)',
    layoutYouTubeLight: 'YouTube Hell (aktuell)',
    layoutClassic: 'YouTube Klassisch (2012)',
    layoutMusic: 'YouTube Music',
    layoutTV: 'YouTube TV (Groß)',

    accentDesc: 'Wird für Buttons, Fortschritt und Highlights verwendet',
    bgDesc: 'Dunkel, hell oder pures Schwarz (AMOLED)',
    radiusDesc: 'Rundung von Karten, Player und Dialogen',
    densityDesc: 'Abstand der Videokacheln',
    themeCardSub: 'YouTube-Presets, Akzentfarbe, Hintergrund und Player-Buttons',
    hoverPreviewDesc: 'Videokarten beim Überfahren animieren und Thumbnail-Vorschau rotieren.',
    compactSidebarDesc: 'Navigation als Icon-Leiste anzeigen.',
    customizeButtons: 'Buttons anpassen',
    customizeButtonsDesc: 'Blende einzelne Player-Aktionen ein oder aus.',
    playerCardSub: 'Streamqualität, Autoplay und Kinomodus',
    maxQualityDesc: 'Höhere Auflösungen benötigen mehr Bandbreite und Leistung',
    autoplayDesc: 'Nach dem Ende automatisch das nächste Video starten',
    sponsorDesc: 'Sponsoring-Segmente automatisch überspringen (Community-Daten)',
    captionsDefaultDesc: 'Versucht beim Abspielen automatisch Untertitel einzublenden (wenn VTT verfügbar).',
    defaultModeDesc: 'Normal oder Kino, wenn ein Video geöffnet wird',
    keysDesc: 'Aktuelle Belegung (änderbar unter „Tastenkürzel“):',
    folderChanged: 'Download-Ordner geändert',
    offlineSave: 'Offline speichern mit yt-dlp und ffmpeg',
    preselectedDownload: 'Wird beim Herunterladen vorausgewählt',
    accountCardSub: 'YouTube-Konto für Abos, Likes und personalisierte Inhalte',
    signInHint: 'Melde dich an, um alle Funktionen zu nutzen',
    logoutConfirm: 'Die lokal gespeicherten YouTube-Cookies werden gelöscht. Du kannst dich jederzeit wieder anmelden.',
    cookiesImportedNotSignedIn: 'Cookies importiert, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut importieren.',
    cookiesLoadedNotSignedIn: 'Cookies geladen, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut exportieren.',
    pasteCookiesFirst: 'Bitte zuerst die Cookies einfügen',
    cookiesRecognizedNotSignedIn: 'Cookies erkannt, aber die Sitzung ist nicht angemeldet. Bitte im Browser neu anmelden und erneut exportieren.',
    infoCardSub: 'Version, Speicherorte und Laufzeitumgebung',
    notImported: 'nicht importiert',
    notFound: 'nicht gefunden',

    noHomeVideos: 'Es konnten keine Videos geladen werden. Prüfe deine Internetverbindung.',
    noCategoryVideos: 'Keine Videos in dieser Kategorie',
    noCategoryText: 'Versuche eine andere Kategorie oder öffne die Suche.',
    openSearch: 'Suche öffnen',
    newRecommendations: 'Neue Empfehlungen werden geladen…',
    recommendationsLoading: 'Empfehlungen werden geladen…',
    noChannelsFound: 'Keine Kanäle gefunden',
    noResults: 'Keine Ergebnisse',
    noSearchResults: 'Es konnten keine Videos geladen werden.',
    resetFilters: 'Filter zurücksetzen',
    searchRunning: 'Suche läuft…',
    searchFailed: 'Suche fehlgeschlagen',
    removeFromHistory: 'Aus Verlauf entfernen',
    removedFromHistory: 'Aus dem Verlauf entfernt',
    ytHistoryLoading: 'Dein YouTube-Verlauf wird geladen…',
    ytHistoryFromAccount: 'Dein YouTube-Verlauf vom Konto',
    ytHistoryLoadingShort: 'YouTube-Verlauf wird geladen…',
    historyLoadFailed: 'Verlauf konnte nicht geladen werden',
    noHistoryYet: 'Noch kein Verlauf',
    noHistoryText2: 'Videos, die du auf YouTube ansiehst, erscheinen hier – auch die von anderen Geräten.',
    localHistoryRecent: 'Zuletzt auf diesem Gerät angesehene Videos',
    noHistoryText3: 'Videos, die du ansiehst, erscheinen hier automatisch – inklusive Wiedergabeposition.',
    clearHistoryConfirm: 'Verlauf löschen?',
    clearHistoryText: 'Alle lokal gespeicherten Verlaufseinträge und Wiedergabepositionen werden entfernt. Das kann nicht rückgängig gemacht werden. Der YouTube-Verlauf deines Kontos bleibt unberührt.',
    localHistoryCleared: 'Lokal Verlauf gelöscht',
    subsText: 'Mit einem YouTube-Konto siehst du hier die neuesten Videos deiner abonnierten Kanäle – werbefrei und in deiner Farbe.',
    discoverChannels: 'Kanäle entdecken',
    subsLoadFailed: 'Abos konnten nicht geladen werden',
    queueHint: 'Füge Videos über das Menü einer Videokarte hinzu.',
    playlistsLoading: 'Playlists werden geladen…',
    createLocalPlaylist: 'Erstelle eine lokale Playlist, um Videos zu sammeln.',
    playlistDeleted: 'Playlist gelöscht',
    folderOpenFailed: 'Ordner konnte nicht geöffnet werden',
    fileDeleted: 'Datei gelöscht',
    noDownloads: 'Noch keine Downloads',
    downloadsHint: 'Öffne ein Video und wähle „Herunterladen“, um es offline zu speichern.',
    downloadedFiles: 'Heruntergeladene Videos und Audiodateien',

    noPlayableStream: 'Es konnte kein abspielbarer Stream gefunden werden.',
    subscribeSignIn: 'Bitte melde dich an, um zu abonnieren.',
    channelSubscribed: 'Kanal abonniert',
    rateSignIn: 'Bitte melde dich an, um Videos zu bewerten.',
    noChannelSelectedText: 'Öffne einen Kanal über ein Video oder die Suche.',
    subscribeChannelsSignIn: 'Bitte melde dich an, um Kanäle zu abonnieren.',
    noVideosTab: 'Keine Videos',
    noVideosTabText: 'In diesem Tab wurden keine Videos gefunden.',
    videosLoading: 'Videos werden geladen…',
    channelLoadFailed: 'Kanal konnte nicht geladen werden',
    commentsLoadFailed: 'Kommentare konnten nicht geladen werden',
    loadComments: 'Kommentare laden',
    transcriptLoaded: 'Transkript geladen',
    transcriptLoadFailed: 'Transkript konnte nicht geladen werden: ',

    noFolderSelected: 'Kein Ordner ausgewählt',
    noMediaLoaded: 'Keine Medien geladen',
    selectFolderOrM3u: 'Wähle einen Ordner oder lade eine M3U-Datei.',
    enterChannelName: 'Bitte Kanalname eingeben',
    enterUrl: 'Bitte URL eingeben',
    downloadStartFailed: 'Download konnte nicht gestartet werden',

    invalidCookiesDialog: 'Keine gültigen YouTube-Cookies gefunden. Erwartet wird eine Netscape-cookies.txt, ein JSON-Export oder die Cookie-Zeile (z. B. „SID=…; SAPISID=…“).',
    noBrowserDialog: 'Kein unterstützter Browser gefunden. Bitte Firefox, Brave, Chrome oder Chromium installieren – oder die Cookies als cookies.txt importieren.',
    noStreamDialog: 'Kein abspielbarer Stream gefunden',
    chooseDownloadFolderDialog: 'Download-Ordner wählen',
    chooseMediaFolderDialog: 'Medienordner wählen',
    chooseM3uDialog: 'M3U-Playlist wählen',
    chooseCookiesDialog: 'Cookies-Datei auswählen',
  },
  en: {
    home: 'Home', subscriptions: 'Subscriptions', you: 'You', history: 'History', playlists: 'Playlists',
    media: 'Media', queue: 'Queue', downloads: 'Downloads', discover: 'Explore',
    music: 'Music', gaming: 'Gaming', news: 'News', films: 'Movies', settings: 'Settings',
    about: 'About', noAds: 'No ads', localPlayback: 'Local playback',
    menu: 'Menu', moreServices: 'More services', services: 'Services', manageServices: 'Manage services',
    mediaServices: 'Media & services', localJellyfin: 'Local / Jellyfin', search: 'Search',
    clear: 'Clear', voiceSearch: 'Voice search', cast: 'Cast to device', account: 'Account',
    minimize: 'Minimize', maximize: 'Maximize', restore: 'Restore', close: 'Close',
    hideAITooltip: 'Hide AI videos', hideAIOn: 'AI videos are hidden (click to show)',
    aiHiddenToast: 'AI videos are hidden', aiShownToast: 'AI videos are shown',
    language: 'Language', languageDesc: 'Interface language. German or English.',

    settingsTitle: 'Settings', settingsSub: 'Adjust OpenVideo to your taste',
    appearance: 'Appearance', playback: 'Playback', info: 'About the app', shortcuts: 'Keyboard shortcuts',
    theme: 'YouTube theme', themeDesc: 'Presets follow different versions of the YouTube website/app and change colors, structure, tiles and navigation.',
    accent: 'Accent color', background: 'Background', dark: 'Dark', light: 'Light', amoled: 'AMOLED',
    radius: 'Corner radius', density: 'Density', comfortable: 'Comfortable', compact: 'Compact',
    hoverPreview: 'Hover preview / thumbnail animation', compactSidebar: 'Compact sidebar',
    buttons: 'Customize buttons', captionsBtn: 'Captions button', sleepBtn: 'Sleep timer button',
    miniBtn: 'Miniplayer button', theaterBtn: 'Theater button', popoutBtn: 'Pop-out button',
    maxQuality: 'Maximum video quality', bestAvailable: 'Best available', autoplay: 'Autoplay',
    sponsorblock: 'SponsorBlock', captionsDefault: 'Enable captions by default',
    defaultMode: 'Default playback mode', normal: 'Normal', theater: 'Theater mode',
    downloadFolder: 'Download folder', chooseFolder: 'Choose folder', defaultFolder: 'Default folder',
    defaultQuality: 'Default quality', audioOnly: 'Audio only', audioFormat: 'Audio format',
    signedIn: 'Signed in', signedOut: 'Not signed in', signInBrowser: 'Sign in via browser',
    importCookies: 'Import cookies', importFromBrowser: 'Import cookies from browser',
    importFromFile: 'Cookies from file or clipboard', pasteCookies: 'Paste cookies',
    logout: 'Sign out', refreshAccount: 'Refresh account',
    resetKeys: 'Restore default bindings', keyCaptureTooltip: 'Click, then press the new key (Esc cancels)',
    pressKey: 'Press a key…', keyCaptureHint: 'Click a key and press the new key. Esc cancels.',

    welcome: 'Welcome to OpenVideo', welcomeText: 'Sign in with your YouTube account to see subscriptions, history and recommendations – without ads.', signIn: 'Sign in',
    all: 'All', tech: 'Technology', comedy: 'Comedy', science: 'Science', sport: 'Sports', filmAnimation: 'Film & animation',
    noRecommendations: 'No recommendations', loadError: 'Loading failed', retry: 'Try again',
    refresh: 'Refresh', loadMore: 'Load more', loading: 'Loading…', recommended: 'Recommended for you',
    searchResults: 'Results for', popularVideos: 'Popular videos', filter: 'Filters', relevance: 'Relevance',
    views: 'Views', rating: 'Rating', newest: 'Newest', anyDate: 'Any date', today: 'Today',
    thisWeek: 'This week', thisMonth: 'This month', thisYear: 'This year', anyDuration: 'Any duration',
    short: 'Short (< 4 min)', medium: 'Medium (4–20 min)', long: 'Long (> 20 min)', allTypes: 'All types',
    videos: 'Videos', channels: 'Channels', noVideosFilter: 'No videos (AI filter active).',

    next: 'Up next', watchError: 'Playback failed', noVideo: 'No video selected',
    noVideoText: 'Choose a video on the home page or via search.', toHome: 'Go to home',
    channel: 'Channel', noChannel: 'No channel selected', subscribe: 'Subscribe', subscribed: 'Subscribed',
    comments: 'Comments', description: 'Description', stats: 'Statistics', transcript: 'Transcript',
    copyLink: 'Copy link', save: 'Save', addedToQueue: 'Add to queue', download: 'Download',

    emptyQueue: 'Your queue is empty', emptyQueueText: 'Open a video card menu and choose “Add to queue” to collect videos here.',
    discoverVideos: 'Discover videos', clearQueue: 'Clear', currentVideo: 'Current video', startPlayback: 'Start playback',
    repeat: 'Repeat', off: 'Off', allWord: 'All', oneVideo: 'One video', shuffle: 'Shuffle', on: 'On',
    nothingPlaying: 'Nothing is playing right now', alreadyInQueue: 'Video is already in the queue',
    queueCleared: 'Queue cleared', queueEmpty: 'The queue is empty',

    downloadTitle: 'Downloaded videos and audio files', openFolder: 'Open folder', cancel: 'Cancel',
    play: 'Play', inFolder: 'In folder', again: 'Again', more: 'More', showInFolder: 'Show in folder',
    openFile: 'Open file', removeEntry: 'Remove entry', removeEntryFile: 'Delete entry & file',
    starting: 'Starting', downloading: 'Downloading', done: 'Done', error: 'Error', cancelled: 'Cancelled', interrupted: 'Interrupted',
    eta: 'left', downloadVideo: 'Download video', defaultFolderShort: 'Default folder', downloadStarted: 'Download started – progress in Downloads',

    subsTitle: 'Subscriptions', subsSub: 'Latest videos from channels you follow', signInSubs: 'Sign in to see your subscriptions',
    noSubs: 'No subscriptions found', subscriberChannels: 'Subscribe to channels on YouTube to see their new videos here.',
    accountTab: 'YouTube account', deviceTab: 'This device',

    player: 'Player', loadingStream: 'Loading stream…', retryPlayback: 'Try again',
    toVideo: 'Go to video', closeMini: 'Close miniplayer', playPause: 'Play/Pause', previous: 'Previous',
    mute: 'Mute', volume: 'Volume', quality: 'Quality', captions: 'Captions', sleepTimer: 'Sleep timer',
    speed: 'Speed', fullscreen: 'Fullscreen', position: 'Playback position', pauseAtEnd: 'End of video',
    sleepOff: 'Sleep timer off', sleepEnd: 'Sleep timer: pause at end of video', sleepPaused: 'Sleep timer: playback paused',
    noSubtitles: 'No subtitles available for this video', captionsOn: 'Captions enabled', captionsOff: 'Captions disabled',
    noStream: 'No stream found.', streamError: 'Stream error:', videoError: 'Video could not be played (code ',
    sponsor: 'Sponsor', selfpromo: 'Self-promotion', interaction: 'Interaction reminder', intro: 'Intro', outro: 'Outro', preview: 'Preview',
    musicOfftopic: 'Non-music section', segment: 'Segment', bestConnection: 'Best connection',
    pin: 'Always on top', backToApp: 'Back to app', popoutError: 'Stream error – please reopen it in the app.',

    online: 'Back online', offline: 'No internet connection', noNext: 'No further video available',
    videoAdded: 'Current video added', voiceUnavailable: 'Voice search is not available in this version.',
    accountUpdated: 'Account updated', signedOut: 'Signed out', signInBrowserShort: 'Sign in via browser',
    loginWindowOpen: 'Could not open the login window', loginAlready: 'The login window is already open. Sign in there and close it afterwards.',
    loginImported: 'Importing login…', loginAs: 'Signed in as', noLogin: 'No login imported. Please sign in to YouTube in the opened browser window and close it afterwards.',
    loginFailed: 'The login could not be imported. Alternatively import cookies.txt.',
    googleBlocks: 'Google blocks sign-in', later: 'Later', chooseCookies: 'Choose cookies.txt',
    toSettings: 'Go to settings', importFailed: 'Import failed',

    untitled: 'Untitled', noTitle: 'No title', none: 'None', unknownError: 'Unknown error',
    playlistsLocal: 'Local playlists and, when signed in, your YouTube playlists',
    quickAccess: 'Quick access', ytPlaylists: 'YouTube playlists', myLocalPlaylists: 'My local playlists',
    noLocalPlaylists: 'No local playlists yet', createPlaylist: 'Create playlist',
    localPlaylist: 'Local playlist', playlistEmpty: 'Playlist is empty',
    playlistLoadFailed: 'Playlist is empty or could not be loaded', playlistOpenFailed: 'Playlist could not be opened',
    notSignedIn: 'Not signed in', signInForPlaylists: 'Sign in to sync your YouTube playlists.',
    noYTPlaylists: 'No YouTube playlists found', noYTPlaylistsText: 'No playlists were loaded from the account.',
    name: 'Name', create: 'Create', cancelLower: 'cancel',

    channelLoading: 'Loading channel…', accountChecking: 'Checking account…', subsLoading: 'Loading subscriptions…',
    moreVideos: 'More videos', openInBrowser: 'Open in browser',
    aboutChannel: 'About', sortBy: 'Sort by', popular: 'Popular', oldest: 'Oldest',
    noVideosHere: 'No videos here', noVideosHereText: 'No videos could be loaded for this channel.',

    historyTitle: 'History', historyLoading: 'Loading history…', clearHistory: 'Clear history',
    localHistory: 'Local history', noHistory: 'No history', noHistoryText: 'No videos played yet.',
    continueWatching: 'Continue watching', removeHistory: 'Remove entry',

    loadingShort: 'Loading…', live: 'LIVE', sponsorSkip: 'Skipped sponsor',

    playPauseLabel: 'Play/Pause',
    seekBack10Label: '10 seconds back', seekForward10Label: '10 seconds ahead',
    seekBack5Label: '5 seconds back', seekForward5Label: '5 seconds ahead',
    volumeUpLabel: 'Volume up', volumeDownLabel: 'Volume down',
    nextVideoLabel: 'Next video', previousVideoLabel: 'Previous video',
    captionsToggleLabel: 'Toggle captions', searchFocusLabel: 'Focus search',

    startPage: 'Home page',
    homeTitle: 'OpenVideo – Home',
    aboutOpenVideo: 'About OpenVideo',
    loadingLong: 'Loading…',
    somethingWrong: 'Something went wrong',
    unknownChannel: 'Unknown channel',
    noDescription: 'No description available.',
    noData: 'not specified',
    notAvailable: 'not available',
    estimated: 'estimated',
    noViews: 'No views',
    addedToQueueLong: 'Added to queue',
    playNext: 'Play next',
    playingNext: 'Playing next',
    addToLocalPlaylist: 'Add to local playlist',
    openChannel: 'Open channel',
    copyChannelLink: 'Copy channel link',
    channelLinkCopied: 'Channel link copied',
    sponsorEnableChannel: 'Enable SponsorBlock for channel',
    sponsorDisableChannel: 'Disable SponsorBlock for channel',
    sponsorDisabledChannel: 'SponsorBlock disabled for this channel',
    sponsorEnabledChannel: 'SponsorBlock enabled for this channel',
    playlistsUnsupported: 'Playlists are not supported in this version yet.',
    qualityUnavailable: 'Quality selection is not available for this stream.',
    fullscreenFailed: 'Fullscreen could not be activated.',
    popoutWindow: 'Pop-out window',
    nextShort: 'Next',
    previousShort: 'Previous',
    spaceKey: 'Space',
    ctrlKey: 'Ctrl',
    superKey: 'Super',
    layoutYouTubeDark: 'YouTube Dark (current)',
    layoutYouTubeLight: 'YouTube Light (current)',
    layoutClassic: 'YouTube Classic (2012)',
    layoutMusic: 'YouTube Music',
    layoutTV: 'YouTube TV (Large)',

    accentDesc: 'Used for buttons, progress and highlights',
    bgDesc: 'Dark, light or pure black (AMOLED)',
    radiusDesc: 'Rounding of cards, player and dialogs',
    densityDesc: 'Spacing between video cards',
    themeCardSub: 'YouTube presets, accent color, background and player buttons',
    hoverPreviewDesc: 'Animate video cards on hover and rotate the thumbnail preview.',
    compactSidebarDesc: 'Show navigation as an icon bar.',
    customizeButtons: 'Customize buttons',
    customizeButtonsDesc: 'Show or hide individual player actions.',
    playerCardSub: 'Stream quality, autoplay and theater mode',
    maxQualityDesc: 'Higher resolutions need more bandwidth and performance',
    autoplayDesc: 'Start the next video automatically after playback ends',
    sponsorDesc: 'Skip sponsored segments automatically (community data)',
    captionsDefaultDesc: 'Try to enable captions automatically during playback (when VTT is available).',
    defaultModeDesc: 'Normal or theater mode when a video opens',
    keysDesc: 'Current bindings (editable under “Keyboard shortcuts”):',
    folderChanged: 'Download folder changed',
    offlineSave: 'Save offline with yt-dlp and ffmpeg',
    preselectedDownload: 'Preselected when downloading',
    accountCardSub: 'YouTube account for subscriptions, likes and personalized content',
    signInHint: 'Sign in to use all features',
    logoutConfirm: 'The locally saved YouTube cookies will be deleted. You can sign in again at any time.',
    cookiesImportedNotSignedIn: 'Cookies imported, but the session is not signed in. Please sign in again in the browser and import again.',
    cookiesLoadedNotSignedIn: 'Cookies loaded, but the session is not signed in. Please sign in again in the browser and export again.',
    pasteCookiesFirst: 'Please paste the cookies first',
    cookiesRecognizedNotSignedIn: 'Cookies recognized, but the session is not signed in. Please sign in again in the browser and export again.',
    infoCardSub: 'Version, storage locations and runtime environment',
    notImported: 'not imported',
    notFound: 'not found',

    noHomeVideos: 'No videos could be loaded. Check your internet connection.',
    noCategoryVideos: 'No videos in this category',
    noCategoryText: 'Try another category or open search.',
    openSearch: 'Open search',
    newRecommendations: 'Loading new recommendations…',
    recommendationsLoading: 'Loading recommendations…',
    noChannelsFound: 'No channels found',
    noResults: 'No results',
    noSearchResults: 'No videos could be loaded.',
    resetFilters: 'Reset filters',
    searchRunning: 'Searching…',
    searchFailed: 'Search failed',
    removeFromHistory: 'Remove from history',
    removedFromHistory: 'Removed from history',
    ytHistoryLoading: 'Loading your YouTube history…',
    ytHistoryFromAccount: 'Your YouTube history from the account',
    ytHistoryLoadingShort: 'Loading YouTube history…',
    historyLoadFailed: 'History could not be loaded',
    noHistoryYet: 'No history yet',
    noHistoryText2: 'Videos you watch on YouTube appear here – including from other devices.',
    localHistoryRecent: 'Recently watched on this device',
    noHistoryText3: 'Videos you watch appear here automatically – including playback position.',
    clearHistoryConfirm: 'Clear history?',
    clearHistoryText: 'All locally saved history entries and playback positions will be removed. This cannot be undone. The YouTube history of your account stays untouched.',
    localHistoryCleared: 'Local history cleared',
    subsText: 'With a YouTube account you see the latest videos from channels you follow here – ad-free and in your color.',
    discoverChannels: 'Discover channels',
    subsLoadFailed: 'Subscriptions could not be loaded',
    queueHint: 'Add videos from a video card menu.',
    playlistsLoading: 'Loading playlists…',
    createLocalPlaylist: 'Create a local playlist to collect videos.',
    playlistDeleted: 'Playlist deleted',
    folderOpenFailed: 'Folder could not be opened',
    fileDeleted: 'File deleted',
    noDownloads: 'No downloads yet',
    downloadsHint: 'Open a video and choose “Download” to save it offline.',
    downloadedFiles: 'Downloaded videos and audio files',

    noPlayableStream: 'No playable stream could be found.',
    subscribeSignIn: 'Please sign in to subscribe.',
    channelSubscribed: 'Channel subscribed',
    rateSignIn: 'Please sign in to rate videos.',
    noChannelSelectedText: 'Open a channel from a video or via search.',
    subscribeChannelsSignIn: 'Please sign in to subscribe to channels.',
    noVideosTab: 'No videos',
    noVideosTabText: 'No videos were found in this tab.',
    videosLoading: 'Loading videos…',
    channelLoadFailed: 'Channel could not be loaded',
    commentsLoadFailed: 'Comments could not be loaded',
    loadComments: 'Load comments',
    transcriptLoaded: 'Transcript loaded',
    transcriptLoadFailed: 'Transcript could not be loaded: ',

    noFolderSelected: 'No folder selected',
    noMediaLoaded: 'No media loaded',
    selectFolderOrM3u: 'Choose a folder or load an M3U file.',
    enterChannelName: 'Please enter a channel name',
    enterUrl: 'Please enter a URL',
    downloadStartFailed: 'Download could not be started',

    invalidCookiesDialog: 'No valid YouTube cookies found. Expected a Netscape cookies.txt, a JSON export, or the cookie line (e.g. “SID=…; SAPISID=…”).',
    noBrowserDialog: 'No supported browser found. Please install Firefox, Brave, Chrome or Chromium – or import the cookies as cookies.txt.',
    noStreamDialog: 'No playable stream found',
    chooseDownloadFolderDialog: 'Choose download folder',
    chooseMediaFolderDialog: 'Choose media folder',
    chooseM3uDialog: 'Choose M3U playlist',
    chooseCookiesDialog: 'Choose cookies file',
  },
};

export function t(key, lang = currentLang) {
  return STRINGS[lang]?.[key] ?? STRINGS.de[key] ?? key;
}

let currentLang = 'de';
let listeners = new Set();

export function getLanguage() {
  return currentLang;
}

export function setLanguage(lang, { persist = false } = {}) {
  const next = lang === 'en' ? 'en' : 'de';
  if (next === currentLang && !persist) return currentLang;
  currentLang = next;
  document.documentElement.lang = next;
  for (const cb of listeners) {
    try { cb(next); } catch (err) { console.error('language listener', err); }
  }
  return currentLang;
}

export function onLanguageChanged(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function translateDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t(key) !== key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key && t(key) !== key) el.title = t(key);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key && t(key) !== key) el.placeholder = t(key);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria;
    if (key && t(key) !== key) el.setAttribute('aria-label', t(key));
  });
}

export function applyStaticTranslations() {
  translateDom(document);
  translateTextNodes(document);
}

/* ------------------------------------------------------------------ */
/* DOM text translation                                                */
/* ------------------------------------------------------------------ */

const valueCache = new Map();
const regexCache = new Map();

function valueMap(lang) {
  if (!valueCache.has(lang)) {
    const map = new Map();
    const de = STRINGS.de;
    const target = STRINGS[lang] || STRINGS.de;
    for (const [key, deValue] of Object.entries(de)) {
      const value = target[key];
      if (value && value !== deValue) map.set(deValue, value);
    }
    valueCache.set(lang, map);
  }
  return valueCache.get(lang);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function valueRegex(lang) {
  if (!regexCache.has(lang)) {
    // Longest phrases first, so "Zur Startseite" wins over "Startseite".
    const alternatives = [...valueMap(lang).keys()]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp);
    regexCache.set(
      lang,
      alternatives.length
        ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'gu')
        : null
    );
  }
  return regexCache.get(lang);
}

export function translateString(value, lang) {
  if (!value || lang === 'de') return value;
  const map = valueMap(lang);
  const regex = valueRegex(lang);
  if (!regex) return value;
  return value.replace(regex, (match) => map.get(match) ?? match);
}

const originalText = new WeakMap();
const originalAttrs = new WeakMap();

function translateNode(node, rootLang = currentLang) {
  if (!node) return;
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.nodeValue || '';
    if (!raw.trim()) return;
    if (rootLang === 'de') {
      if (originalText.has(node)) {
        node.nodeValue = originalText.get(node);
        originalText.delete(node);
      }
      return;
    }
    const previous = originalText.get(node);
    if (previous !== undefined && translateString(previous, rootLang) === raw) return;
    originalText.set(node, raw);
    const translated = translateString(raw, rootLang);
    if (translated !== raw) node.nodeValue = translated;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const attrs = ['title', 'placeholder', 'aria-label'];
  for (const attr of attrs) {
    const current = node.getAttribute(attr);
    if (!current) continue;
    const storeKey = `${attr}:${rootLang}`;
    if (rootLang === 'de') {
      const attrsMap = originalAttrs.get(node);
      if (attrsMap?.has(storeKey)) {
        node.setAttribute(attr, attrsMap.get(storeKey));
        attrsMap.delete(storeKey);
      }
      continue;
    }
    let attrsMap = originalAttrs.get(node);
    if (!attrsMap) {
      attrsMap = new Map();
      originalAttrs.set(node, attrsMap);
    }
    const original = attrsMap.has(storeKey) ? attrsMap.get(storeKey) : current;
    if (translateString(original, rootLang) === current) continue;
    attrsMap.set(storeKey, current);
    const translated = translateString(current, rootLang);
    if (translated !== current) node.setAttribute(attr, translated);
  }
}

export function translateTextNodes(root = document) {
  if (!root) return;
  const lang = currentLang;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.currentNode;
  while (node) {
    translateNode(node, lang);
    node = walker.nextNode();
  }
  if (root.nodeType === Node.ELEMENT_NODE) translateNode(root, lang);
}

let observer = null;

export function initI18nDom() {
  if (observer) return;
  observer = new MutationObserver((mutations) => {
    if (currentLang === 'de') return;
    const touched = new Set();
    for (const m of mutations) {
      if (m.type === 'childList') {
        for (const node of m.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.ELEMENT_NODE) touched.add(node);
        }
      } else if (m.type === 'characterData') {
        touched.add(m.target);
      } else if (m.type === 'attributes') {
        touched.add(m.target);
      }
    }
    for (const node of touched) translateTextNodes(node);
  });
  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'placeholder', 'aria-label'],
  });
  translateTextNodes(document.body || document.documentElement);
}
