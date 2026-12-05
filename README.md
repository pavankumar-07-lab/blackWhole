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
- `VITE_BASE_PATH` (optional, default `./`): Set to `/<repo-name>/` for GitHub Pages subpath hosting.

## Known Browser Limitations
1. **Bit-perfect / exclusive output:** Browsers mix Web Audio through the OS mixer and cannot guarantee bit-perfect WASAPI/CoreAudio/ALSA output. Connect a USB DAC and set your OS audio output sample rate to match the source file for best fidelity.
2. **iOS background Web Audio DSP:** iOS Safari suspends or throttles Web Audio processing when the screen locks; standard background playback and lock-screen controls continue via Media Session.
3. **CORS on self-hosted servers:** Navidrome, Gonic, and Airsonic instances must return `Access-Control-Allow-Origin` headers for browser playback and Web Audio DSP.
4. **DLNA / UPnP casting:** Raw local-network DLNA/UPnP discovery is not possible from browser sandboxes; Cast uses the standard Remote Playback / Presentation APIs where supported.
