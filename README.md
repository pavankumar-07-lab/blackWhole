# Blackwhole

Free, ad-free, account-free, server-free high-resolution Progressive Web App music player.

> **Privacy Statement:** Blackwhole collects nothing. No analytics, no telemetry. All playlists, likes, history, lyrics cache, and settings live locally on your device in IndexedDB and Cache Storage.

## Features
- **Personalized Music Discovery:** First-run onboarding learns your language and artist preferences to deliver personalized radio stations, recommendations, and enhanced search with native script support (Hindi/हिन्दी, Telugu/తెలుగు, Tamil/தமிழ், and 20+ languages). Toggle via Settings → Music Preferences. (Feature flag: `featurePrefsOnboarding`, default ON)
- **Multi-Provider Playback:** Streams from Jamendo, Audius, Internet Archive, RadioBrowser, plus local files and self-hosted Subsonic/Navidrome servers.
- **High-Resolution DSP:** Parametric EQ, loudness normalization, crossfade, gapless playback via Web Audio API.
- **Offline-First PWA:** Install to home screen, works offline, respects system dark mode.

## Design Choices (Ambiguities Resolved)
- **Router mode:** Uses `HashRouter` so deep links and `/together/<code>` work reliably on any static host (including GitHub Pages subpaths) without server rewrite rules.
- **Song recognition:** Implemented behind `featureFlags.songRecognition` as a local Web Worker spectral-peak signature capture because external AcoustID/music-matching requires a server/API key.
- **Audio tagger polyfill:** Bundles `buffer` for `music-metadata-browser` and lazy-loads the parser only when local files are imported.
- **Personalized preferences:** Stores language/artist preferences locally in IndexedDB (never uploaded). Feature can be disabled via `featureFlags.featurePrefsOnboarding = false`. See `INTEGRATION_SUMMARY.md` for implementation details.

## Setup & Run

```bash
npm install
npm run generate:icons
npm run dev
```

### Production Build, Lint, Tests

```bash
npm run build
npm run lint
npm test
npm run test:e2e
```

### Deploy to GitHub Pages

1. Push to `main`.
2. Enable **Settings → Pages → GitHub Actions** in your repository.
3. Optional: add repository secret `VITE_JAMENDO_CLIENT_ID`.
4. The workflow in `.github/workflows/deploy.yml` builds and publishes `./dist`.

## Environment Variables (`.env`)

- `VITE_JAMENDO_CLIENT_ID` (optional): Free client ID from https://developer.jamendo.com/ to enable the Jamendo Creative Commons provider.
- `VITE_YOUTUBE_API_KEY` (optional): YouTube Data API v3 key for local development (users can also enter their own key in **Settings → Sources → YouTube**).
- `VITE_BASE_PATH` (optional, default `./`): Set to `/<repo-name>/` for GitHub Pages subpath hosting.

## YouTube (Official Embed) Setup & Policies

Blackwhole supports an optional **YouTube (Official Embed)** provider behind `featureYouTube` (inactive until you enter a key):

1. Open [Google Cloud Console](https://console.cloud.google.com/), create/select a project, and enable **YouTube Data API v3**.
2. Create an API key under **Credentials**. **Recommended:** restrict the key by **HTTP referrer** to your Blackwhole origin (e.g. `https://yourusername.github.io/*` or `http://localhost:5173/*`) and restrict API scope to **YouTube Data API v3**.
3. Paste the key in **Settings → Sources → YouTube (Official Embed)** (stored only locally in IndexedDB) or set `VITE_YOUTUBE_API_KEY` in `.env`.
4. **Quota guidance:** Google's free daily quota is **10,000 units/day** (`search.list` costs 100 units, `videos.list` costs 1 unit — roughly ~100 uncached searches/day). Blackwhole caches results in IndexedDB for 6 hours and debounces search input by 500 ms.
5. **Terms & Visible Player Policy:** Governed by the [YouTube API Services Terms of Service](https://developers.google.com/youtube/terms) and [IFrame Player API Reference](https://developers.google.com/youtube/iframe_api_reference). The embedded video player remains visible at **>= 200×200 px** without obscured controls, stream extraction, Web Audio routing, or media downloading.
6. **YouTube Limitations:** No EQ/DSP/crossfade/visualizer ("The audio is controlled by YouTube"), no offline downloads, ads may appear per YouTube's player, some videos disable embedding (errors `101`/`150`, auto-skipped), and mobile background/lock-screen playback is restricted by mobile browsers for embedded video.

## Known Browser Limitations
1. **Bit-perfect / exclusive output:** Browsers mix Web Audio through the OS mixer and cannot guarantee bit-perfect WASAPI/CoreAudio/ALSA output. Connect a USB DAC and set your OS audio output sample rate to match the source file for best fidelity.
2. **iOS background Web Audio DSP:** iOS Safari suspends or throttles Web Audio processing when the screen locks; standard background playback and lock-screen controls continue via Media Session.
3. **CORS on self-hosted servers:** Navidrome, Gonic, and Airsonic instances must return `Access-Control-Allow-Origin` headers for browser playback and Web Audio DSP.
4. **DLNA / UPnP casting:** Raw local-network DLNA/UPnP discovery is not possible from browser sandboxes; Cast uses the standard Remote Playback / Presentation APIs where supported.
