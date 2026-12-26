# 🎧 Waves Player

**Waves Player** is a responsive music player built as a frontend-focused portfolio project. It is inspired by native music applications like YouTube Music and Spotify, with an emphasis on clean UI, smooth playback, and mobile-first interactions.

This repository showcases how I approach frontend architecture, state management, gesture-driven UX, and real-world browser APIs in a small but well-scoped product.

**Live demo:** https://waves-player-v1.vercel.app
**Repository:** https://github.com/a-mayorga/WavesPlayer

---

## 🧩 Overview

Waves Player lets users search Deezer's catalog and play track previews while displaying track, artist, and album information. Deezer remains the metadata and preview provider: it keeps the demo stable and appropriately scoped for a portfolio project, rather than depending on unofficial streaming clients.

The project is intentionally designed as an MVP. Rather than implementing authentication, playlists, or recommendations, the focus is on delivering a solid player experience with clean code and realistic UX decisions.

---

## ✨ Features

- Mobile bottom tab bar (Home / Search / Favorites) attached to the screen edge as an extension of the collapsed player, separated by a 1px divider: Home shows Deezer chart top tracks plus a favorites shortcut, and Search keeps the All / Tracks / Artists / Albums filters with artist top-tracks and album tracklist drill-downs
- Deezer search with metadata, artwork, and audio previews
- List or grid search-result views with a persisted preference; tapping any track list (search, artist top, or album) queues it for playback
- Custom HTML5 audio engine with play/pause, progress synchronization, and seeking
- Wave-ribbon progress scrubber (smooth crest decoded from the real preview audio that visibly flows while playing and settles on pause, seeded fallback, circular thumb, straight remainder line) with pointer drag, tap-to-seek, and keyboard slider controls in the fullscreen and desktop players
- Playback queue built from search results, with next/previous controls, autoplay when a preview ends, and an "Up next" queue panel
- Session restore: the last track, queue, and playback position persist in `localStorage` and reopen paused where you left off (never autoplay; stale preview URLs refresh in the background). With nothing saved or playing, the collapsed player hides entirely and the mobile tab bar sits alone at the bottom
- Add-to-queue from search results without interrupting playback; unplayable previews are skipped automatically
- Local favorites with heart toggles in search results (list and grid), the fullscreen and desktop players, and the queue panel; favorites persist in `localStorage` (no account or backend), play as their own queue, and stale signed preview URLs are refreshed from Deezer when the favorites view opens
- Queue shuffle toggle in the fullscreen and desktop players and the "Up next" header: the current track keeps playing, the remaining queue is randomized, and turning shuffle off restores the original order at the current track; starting a new queue resets shuffle
- Repeat toggle beside shuffle in the fullscreen and desktop players and the "Up next" header, cycling off → repeat all → repeat one: repeat-all wraps playback from the queue end back to its start (in shuffled order when shuffle is on, without reshuffling), repeat-one restarts the current track when it ends while a manual next still advances and wraps, and a broken preview still skips instead of looping. Repeat is a persisted preference: it survives new queues and reopening the app
- Media Session API integration for lock screen and notification controls, including next/previous
- Responsive layout with a mobile-first design
- Swipeable mobile player: drag the bottom mini-player up into fullscreen, or drag back down to collapse it
- Horizontal swipe in the fullscreen player for previous/next track (axis-locked against the collapse drag, incoming cover slides in, elastic resistance at queue ends)
- Shared-element album cover that morphs continuously between thumbnail and large artwork in both directions
- Dynamic cover color: the fullscreen player's ambient glow and a subtle desktop-bar tint are sampled (the collapsed mobile mini-player keeps its static surface) from the current album artwork on a canvas (Deezer's cover CDN allows CORS reads), crossfading over ~600ms on track change — deep and saturated in the dark theme, a soft pastel wash in the light theme, with lightness/saturation clamped so text and controls keep their contrast on any cover. Grayscale artwork or a failed extraction falls back to the app's violet/blue gradient, palettes are cached per album, reduced-motion swaps instantly, and the waveform keeps the app gradient
- Gesture snap based on drag distance and release velocity, plus tap-to-open
- Single-tap play/pause that stays responsive during expand/collapse transitions
- Accessible control labels, keyboard collapse with Escape, and reduced-motion support
- Animated progress indicators synced with playback
- Automated tests and CI for lint, tests, and the production build

---

## 🧠 UX and Product Decisions

The player behaves differently on mobile and desktop on purpose.

On mobile, the mini-player and fullscreen player are one unified, gesture-driven surface. A single cover element interpolates between its compact and expanded states, while metadata and controls follow the same expansion progress. The animation is optimized for compositor-friendly transform/opacity updates so the cover does not stutter after a flick-and-release swipe.

On desktop, the layout provides more space for metadata and controls. Both layouts share the same underlying audio and state logic.

---

## 🛠️ Tech Stack

### Frontend
- React
- TypeScript
- Vite

### UI and Styling
- Tailwind CSS
- shadcn/ui
- Lucide React (icons)

### State and Data
- Zustand for global player state
- TanStack React Query for data fetching and caching

### Audio and Browser APIs
- HTML5 Audio API
- Media Session API (system media controls and metadata)
- Pointer Events for drag gestures

### External API
- Deezer API (track previews and metadata)

### Testing and CI
- Vitest and React Testing Library, covering the player store and queue logic, audio engine, mobile gestures/transitions, and utilities
- GitHub Actions for lint, tests, and production build

### Deployment
- Vercel

---

## 💻 Development

```bash
bun install
bun run dev
bun run lint
bun run test
bun run build
```

---

## 🗺 Roadmap

Possible next steps include:

- Playlists
- User authentication
- Offline support and caching improvements
- Further accessibility improvements
- End-to-end tests

These features are intentionally outside the current MVP scope.

---

## 📄 License

MIT License

---

## 👤 Author

Alberto Torres
Frontend Software Engineer
React, Angular, TypeScript, UI/UX

GitHub: https://github.com/a-mayorga
LinkedIn: https://linkedin.com/in/alberto-torres-m

---

## 🗒 Final Notes

Waves Player is a portfolio project created to demonstrate frontend engineering skills, UI decisions, and familiarity with modern tooling and browser APIs.

It is not intended to be a production-ready streaming service, but a clear and honest representation of how I approach frontend development.
