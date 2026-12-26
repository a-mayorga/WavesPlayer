<div align="center">

# 🎧 Waves Player

**A gesture-driven music player for the web — native-app feel, built with React and TypeScript.**

Search Deezer's catalog, queue 30-second previews, and swipe between a mini-player
and a fullscreen experience with a flowing waveform and cover-derived ambient color.

[![CI](https://github.com/a-mayorga/WavesPlayer/actions/workflows/ci.yaml/badge.svg)](https://github.com/a-mayorga/WavesPlayer/actions/workflows/ci.yaml)

**[▶ Live demo](https://waves-player-v1.vercel.app)** · Best experienced on a phone — try dragging the player up.

</div>

<p align="center">
  <img src="docs/screenshots/mobile-home.jpg" width="250" alt="Home tab with Deezer chart top tracks, collapsed mini-player attached to the bottom tab bar" />
  <img src="docs/screenshots/mobile-fullscreen.jpg" width="250" alt="Fullscreen player with cover-derived red ambient glow, flowing waveform progress and centered transport controls" />
  <img src="docs/screenshots/mobile-search.jpg" width="250" alt="Search with All, Tracks, Artists and Albums filters and list/grid view toggle" />
</p>

<p align="center">
  <img src="docs/screenshots/desktop.jpg" width="760" alt="Desktop layout with sidebar, search results and bottom player bar" />
</p>

> **About this project:** Waves Player is an independent portfolio project — no accounts, no
> business intent, no production users. It exists to demonstrate how I build frontend
> products: gesture-driven UX, complex client state, browser APIs, and tested code.
> Playback uses Deezer's official 30-second previews and metadata.

---

## ✨ Highlights

**Playback**
- Queue built from any track list, with autoplay, "Up next" panel (jump / remove / add-to-queue), and automatic skipping of broken previews
- Shuffle that keeps the current track playing and restores the original order when switched off; repeat off / all / one that composes correctly with shuffle and never loops on a broken preview
- Session restore: reopening the app brings back the last track, queue, and position — paused, never autoplaying. With nothing saved, the collapsed player hides entirely
- Media Session API for lock-screen and notification controls

**Discovery**
- Search across tracks, artists, and albums, with artist top-tracks and album tracklist drill-downs
- Home chart, list/grid views with a persisted preference, and local favorites that play as their own queue (no account or backend)

**Mobile experience**
- One unified player surface: drag the mini-player up into fullscreen and back down, with a shared-element album cover that morphs continuously between thumbnail and artwork
- Horizontal swipe for previous/next in fullscreen, axis-locked against the collapse drag, with elastic resistance at queue ends
- Flowing waveform progress bar decoded from the real preview audio — it visibly moves while playing and settles on pause — with drag scrubbing and full keyboard slider support
- Dynamic cover color: the fullscreen ambient glow is sampled from the album artwork and crossfades between tracks, in light and dark themes
- Bottom tab bar (Home / Search / Favorites) attached to the collapsed player as one continuous surface

**Quality**
- **244 automated tests** (Vitest + React Testing Library) covering the queue state machine, gestures, persistence, and audio engine
- CI on every push and pull request: lint, tests, and production build
- Accessible labels, Escape-to-collapse, `prefers-reduced-motion` support, and 44px+ touch targets throughout

---

## 🧠 Technical decisions worth talking about

**Gesture physics without a library.** The expand/collapse and swipe interactions run on
Pointer Events with pointer capture and a custom `requestAnimationFrame` spring. Snap
decisions use drag distance and release velocity (with stale-velocity decay), and the
animation writes transforms directly to the DOM instead of re-rendering React every frame —
that's what keeps the shared-element cover at 60fps on a phone after a flick-and-release.

**A real waveform, not a decoration.** Preview MP3s are fetched and decoded with Web Audio;
peaks are extracted, cached per track (signed preview URLs rotate, so the cache keys on the
Deezer track ID), and rendered as a smooth crest modulated by two traveling sine waves
while playing. A deterministic seeded waveform covers the loading and failure cases, so the
scrubber never breaks.

**Queue as a state machine.** Shuffle, repeat, autoplay, error-skipping, session restore,
and add/remove/jump all interact. The player store keeps the original and effective
(shuffled) orders separate, treats repeat-one vs. broken-preview skipping as an explicit
precedence rule, and validates everything read back from `localStorage` — corrupt or stale
data degrades to a clean state instead of crashing. Signed preview URLs older than an hour
refresh in the background, preserving position and pause state.

**Cover color with contrast guarantees.** Saturated pixels vote by hue, so a vivid accent
wins over a muted background (a black-and-red cover glows red, not gray). Lightness and
saturation are clamped per theme so text and controls keep their contrast on any artwork,
grayscale covers fall back to the app gradient, and palettes are cached per album.

**A proxy that isn't an open proxy.** The browser never calls Deezer directly. A Vercel
serverless function maps an allowlist of parameters (search, chart, artist, album, track
lookup) to Deezer paths and rejects everything else with a 400. The same mapping powers the
Vite dev proxy, so local development behaves exactly like production.

---

## 🛠️ Stack

| Area | Choices |
| --- | --- |
| UI | React 19, TypeScript, Vite 7, Tailwind CSS 4, shadcn/ui, Lucide icons |
| State & data | Zustand (player/favorites stores), TanStack React Query (search caching) |
| Audio & browser APIs | HTML5 Audio, Web Audio (waveform peaks), Media Session, Pointer Events, Canvas (cover color) |
| Backend | Vercel serverless Deezer proxy with an allowlisted parameter mapping |
| Testing & CI | Vitest, React Testing Library, GitHub Actions (lint + 244 tests + build) |
| Deployment | Vercel |

---

## 💻 Running locally

```bash
bun install
bun run dev      # Vite dev server; /api/deezer is proxied to Deezer with the production allowlist
bun run test     # 244 tests
bun run lint
bun run build
```

No API keys or environment variables are needed — Deezer's public catalog endpoints power
search, charts, and previews.

---

## 🎯 Scope and limitations

Deliberately out of scope for this MVP: user accounts, playlists, recommendations, and
full-track streaming (previews are 30 seconds, per Deezer's API). Favorites, session, and
preferences live in `localStorage` on the device. The interesting problem here was never
"another CRUD app" — it was making a web player feel like a native one, with the state
management and test coverage to back it up.

---

## 👤 Author

**Alberto Torres** — Senior Frontend Engineer (Angular / React / TypeScript)

[GitHub](https://github.com/a-mayorga) · [LinkedIn](https://linkedin.com/in/alberto-torres-m)

## 📄 License

MIT
