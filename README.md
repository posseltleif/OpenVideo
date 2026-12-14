# OpenVideo

Eine werbefreie YouTube-Desktop-App für Linux – mit normalem YouTube-Konto, Wiedergabe über einen lokalen HLS-Proxy, Warteschlange, Statistiken (Likes/Dislikes/Aufrufe), Downloads, Miniplayer, Pop-out-Fenster und einem ausführlichen Farb-Customizer.

![Startseite](screenshots/home.png)

##Download!!
Dateien Entpacken -> "dist" öffnen, OpenVideoXYZ.deb installieren

## Funktionen

- **YouTube-ähnliches Layout** mit Seitenleiste, Suche inkl. Vorschlägen, Kategorien und deutschen Texten
- **Werbefreie Wiedergabe** über einen lokalen HLS-Proxy (hls.js) – bis 4K, mit Qualitäts- und Geschwindigkeitswahl
- **Wiedergabemodi**: Normal, Kinomodus, Vollbild, Miniplayer und separates Pop-out-Fenster mit Zeitsynchronisation
- **Warteschlange** mit Wiederholen (aus/alle/ein Video), Zufallswiedergabe und Umsortieren
- **Verlauf** aus dem YouTube-Konto (auch von anderen Geräten) plus lokale Wiedergabeposition („Weiterschauen“)
- **Persönlicher Feed**: Startseite und „Als Nächstes“ folgen dem Algorithmus deines angemeldeten Kontos
- **Video-Statistiken**: Aufrufe, Likes, Dislikes (Return YouTube Dislike), Kommentare, Like-/Dislike-Verhältnis, Kapitel, Tags
- **Downloads** über yt-dlp + ffmpeg (Video bis 4K oder nur Audio als M4A/MP3/Opus/FLAC) mit Fortschritt, Abbrechen und Ordnerintegration
- **Konto**: Anmeldung über ein separates Fenster deines echten Browsers (Firefox/Brave/Chrome/Chromium/Vivaldi/Edge) mit automatischer Sitzungsübernahme oder per Cookie-Import
- **Abos, Likes und Kommentare** mit dem angemeldeten Konto
- **SponsorBlock** zum automatischen Überspringen von Sponsoring-Segmenten
- **Farb-Customizer**: 10 Akzentfarben + freie Farbwahl, Dunkel/Hell/AMOLED, Eckenradius, Dichte, Hover-Vorschau
- **Tastenkürzel** für Wiedergabe, Lautstärke, Vollbild, Kinomodus und Miniplayer

| Wiedergabe | Kanal |
| --- | --- |
| ![Watch](screenshots/watch.png) | ![Kanal](screenshots/channel.png) |

| Einstellungen & Farben |
| --- |
| ![Einstellungen](screenshots/settings.png) |

## Voraussetzungen

- Linux mit X11 oder Wayland (XWayland)
- Node.js 20+ zum Starten aus dem Quellcode
- `python3` (für yt-dlp) – die App bringt yt-dlp und ffmpeg mit
- Internetverbindung

## Starten (Entwicklung)

```bash
export PATH=/home/leif/.local/node20/bin:$PATH   # falls Node lokal installiert ist
npm install
npm start
```

Falls Electron unter Linux ohne Sandbox gestartet werden muss:

```bash
./node_modules/electron/dist/electron --no-sandbox .
```

## Pakete bauen

```bash
npm run pack   # entpackte App: dist/linux-unpacked/
npm run dist   # AppImage + .deb:   dist/
```

Fertige Artefakte:

- `dist/OpenVideo-1.0.0.AppImage`
- `dist/openvideo_1.0.0_amd64.deb`

Flatpak (benötigt `flatpak-builder` und eine eingerichtete Flatpak-Runtime):

```bash
npm run dist:flatpak
```

Das Flatpak-Ziel ist noch nicht auf dieser Maschine verifiziert, da `flatpak-builder` dort nicht installiert ist.

Installation des Debian-Pakets:

```bash
sudo dpkg -i dist/openvideo_1.0.0_amd64.deb
```

## Anmeldung

Es gibt drei Wege:

1. **Im Browser anmelden** (empfohlen): *Konto → Im Browser anmelden*. OpenVideo öffnet ein separates Fenster deines echten Browsers (Firefox, Brave, Chrome, Chromium, Vivaldi oder Edge) mit einem eigenen Profil. Melde dich dort bei YouTube an und schließe das Fenster danach – die Sitzung wird automatisch übernommen.
2. **Cookies aus dem Browser importieren**: In den Einstellungen unter *Konto* den Browser auswählen, in dem du bei YouTube angemeldet bist. Der Browser sollte dabei geschlossen sein.
3. **cookies.txt importieren**: YouTube-Cookies als Netscape-`cookies.txt` exportieren (z. B. mit „Get cookies.txt LOCALLY“) und unter *Konto → cookies.txt auswählen* laden. Der Inhalt lässt sich dort auch direkt einfügen.

Warum kein eingebettetes Anmeldefenster? Google verbietet die Anmeldung in eingebetteten Browsern („Dieser Browser oder diese App ist unter Umständen nicht sicher“) und verlangt für Desktop-Apps den Systembrowser – siehe [OAuth 2.0 für Desktop-Apps](https://developers.google.com/identity/protocols/oauth2/native-app). OpenVideo startet deshalb einen echten Browser und übernimmt anschließend die YouTube-Sitzung.

Die Cookies werden ausschließlich lokal gespeichert und nur für InnerTube-Anfragen und yt-dlp verwendet.

## Daten & Speicherorte

- Einstellungen, Verlauf, Warteschlange, Downloads: `~/.config/OpenVideo/`
- Standard-Downloadordner: `~/Videos/OpenVideo` (in den Einstellungen änderbar)

## Architektur

```
main.js                 Electron-Hauptprozess, Fenster, IPC, Downloads, Login
preload.js              sichere Bridge (window.chroma)
backend/innertube.js    InnerTube-API, Auth, Parser
backend/ytdlp.js        Metadaten, HLS-Streams, Downloads, Cookie-Export
backend/proxy.js        lokaler HLS-Proxy (CORS, Playlist-Rewrite, Segmente)
src/index.html          App-Shell
src/js/app.js           Router, Shell, Topbar, globale Events
src/js/player.js        globaler Player (HLS, Controls, Modi, Pop-out)
src/js/views/*.js       Start, Suche, Watch, Kanal, Abos, Verlauf, Queue, Downloads, Einstellungen
src/popout.html         separates Player-Fenster
```

## Bekannte Einschränkungen

- Google blockiert die Anmeldung in eingebetteten Fenstern; OpenVideo nutzt deshalb ein separates Fenster deines echten Browsers oder den Cookie-Import.
- Downloads schlagen gelegentlich beim ersten Versuch mit HTTP 403 fehl; ein erneuter Versuch funktioniert in der Regel.
- Flatpak ist vorbereitet, aber noch nicht gebaut (`flatpak-builder` erforderlich).
- Playlists werden derzeit nicht als eigene Ansicht unterstützt.

## Rechtliches

OpenVideo ist ein inoffizieller Client und steht in keiner Verbindung zu Google oder YouTube. „YouTube“ ist eine Marke von Google LLC. Bitte lade nur Inhalte herunter, für die du die nötigen Rechte besitzt.
