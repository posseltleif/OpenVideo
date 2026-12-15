# OpenVideo

A desktop YouTube client for Linux built with Electron. It plays videos through a local HLS proxy, supports normal YouTube sign-in, and includes queue, downloads, subscriptions, history, and theme settings.

The interface is available in German and English. Open **Settings → Appearance → Language** to switch; the choice is saved and applied immediately. German is the default.

## Screenshots

![Home](screenshots/home.png)

| Watch | Channel |
| --- | --- |
| ![Watch](screenshots/watch.png) | ![Channel](screenshots/channel.png) |

| Settings |
| --- |
| ![Settings](screenshots/settings.png) |

## Features

- Home feed, search, channel pages, subscriptions, history, watch page
- Playback through a local HLS proxy with quality and speed controls
- Normal mode, theater mode, fullscreen, miniplayer, and a separate pop-out player window
- Queue with repeat/shuffle
- Account sign-in through a real browser window or cookie import
- Personal feed, subscriptions, likes, and comments when signed in
- Downloads with yt-dlp and ffmpeg (video or audio formats)
- SponsorBlock skip support
- German and English interface with a language switcher in Settings
- Theme/layout presets, custom accent color, and editable keyboard shortcuts
- Local media shortcuts (Twitch, Joyn, local folder, Jellyfin URL)

## Requirements

For running a release build:

- Linux (x86_64)
- X11 or Wayland (XWayland is fine)
- An internet connection

For running from source or building packages:

- Node.js 20 or newer
- npm
- Python 3 (`python3` on PATH) for yt-dlp
- Git (only if you clone the repository)

The repository already includes the vendored yt-dlp Python package and uses `ffmpeg-static` from npm. A system ffmpeg is not required for the normal app flow.

## Install

### Option 1: AppImage (no system install)

1. Download `OpenVideo-1.0.0.AppImage` from the project's Releases page.
2. Make it executable:

```bash
chmod +x OpenVideo-1.0.0.AppImage
```

3. Run it:

```bash
./OpenVideo-1.0.0.AppImage
```

If the file does not start on your system, check whether AppImage/FUSE support is installed for your distribution.

### Option 2: Debian/Ubuntu package

1. Download `openvideo_1.0.0_amd64.deb` from Releases.
2. Install it:

```bash
sudo dpkg -i openvideo_1.0.0_amd64.deb
sudo apt-get -f install
```

3. Start it from your application menu, or run:

```bash
openvideo
```

## Run from source

```bash
git clone https://github.com/posseltleif/OpenVideo.git
cd OpenVideo
npm install
npm start
```

Notes:

- `npm install` runs `scripts/copy-vendor.js` and copies `hls.min.js` into `src/vendor/`.
- If Electron fails to start because of the sandbox on your system, you can try:

```bash
./node_modules/electron/dist/electron --no-sandbox .
```

Only use `--no-sandbox` if you trust the environment.

## Build packages

```bash
npm run pack   # unpacked directory: dist/linux-unpacked/
npm run dist   # AppImage + deb: dist/
```

Build output:

- `dist/OpenVideo-1.0.0.AppImage`
- `dist/openvideo_1.0.0_amd64.deb`

There is also a Flatpak target (`npm run dist:flatpak`), but it requires `flatpak-builder` and a configured Flatpak runtime.

## Sign in to YouTube

Google blocks sign-in inside embedded Electron windows. OpenVideo uses a separate real browser window instead.

Available options in the app:

1. **Browser login (recommended):** Open *Konto* and choose *Im Browser anmelden*. OpenVideo opens Firefox, Brave, Chrome, Chromium, Vivaldi, or Edge with a separate profile. Sign in to YouTube, then close that browser window. OpenVideo imports the session.
2. **Import cookies from a browser:** Choose a browser in settings. The browser should be closed before import.
3. **Import `cookies.txt`:** Export YouTube cookies as a Netscape `cookies.txt` file and load it in *Konto*.

Cookies are stored locally and used only for InnerTube requests and yt-dlp.

## Data locations

- Settings, queue, history, downloads metadata: `~/.config/OpenVideo/`
- Default download directory: `~/Videos/OpenVideo/`
- Imported cookies: `~/.config/OpenVideo/cookies.txt`
- Login browser profile: `~/.config/OpenVideo/login-profile/`

The Electron app ID is still `de.chromatube.app` for compatibility, so some systems may also keep related Electron data under an older ChromaTube path.

## Project layout

```text
main.js                 Electron main process, IPC, windows, login, downloads
preload.js              Renderer bridge (window.chroma)
backend/innertube.js    InnerTube requests and parsing
backend/ytdlp.js        yt-dlp/ffmpeg integration
backend/proxy.js        Local HLS proxy
src/index.html          App shell
src/js/                 Frontend logic
src/css/                Styles
src/popout.html         Pop-out player window
scripts/copy-vendor.js  Copies hls.js into src/vendor
```

## Known limitations

- Account-specific behavior depends on a working YouTube login/cookie session.
- Some downloads may fail on the first attempt and work after retrying.
- AI-video hiding only applies where YouTube marks a video or the title/description contains detectable AI labels.
- Flatpak packaging is configured but not verified in every environment.

## Legal

OpenVideo is an unofficial client and is not affiliated with Google or YouTube. YouTube is a trademark of Google LLC. Only download content you have the rights to download.
