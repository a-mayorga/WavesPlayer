# 🎧 Waves Player

**Waves Player** is a responsive music player built as a frontend-focused MVP.  
The project is inspired by native music applications like YouTube Music and Spotify, with an emphasis on clean UI, smooth playback, and mobile-first interactions.

This repository showcases how I approach frontend architecture, state management, and real-world browser APIs in a small but well-scoped product.

**Live demo:** https://waves-player-v1.vercel.app  
**Repository:** https://github.com/a-mayorga/WavesPlayer

---

## 🧩 Overview

Waves Player allows users to search and play music previews while displaying track, artist, and album information.

The project is intentionally designed as an MVP. Rather than implementing authentication, playlists, or recommendations, the focus is on delivering a solid player experience with clean code and realistic UX decisions.

---

## ✨ Features

- Audio preview playback  
- Track, artist, and album metadata  
- Custom audio engine (play, pause, seek)  
- Responsive layout with mobile-first design  
- Animated progress bar synced with playback  
- Album artwork rendering  
- MediaSession API integration for lock screen and notification controls  
- Fast client-side rendering  

---

## 🧠 UX and Product Decisions

The player behaves differently on mobile and desktop on purpose.

On mobile, the UI prioritizes simplicity and touch interaction, similar to native music apps. On desktop, the layout provides more space for metadata and controls.

Rather than forcing a single layout to handle all cases, the UI adapts based on screen size while sharing the same underlying audio and state logic.

---

## 🛠️ Tech Stack

### Frontend
- React  
- TypeScript  
- Vite  

### UI and Styling
- TailwindCSS  
- shadcn/ui  
- Lucide React (icons)  

### State and Data
- Zustand for global player state  
- TanStack React Query for data fetching and caching  

### Audio and Browser APIs
- HTML5 Audio API  
- MediaSession API (system media controls and metadata)  

### External API
- Deezer API (track previews and metadata)  

### Testing and CI
- Vitest and React Testing Library  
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

This project is meant to be a foundation that can evolve over time.

Possible next steps include:

- Fullscreen mobile player with swipe gestures
- Shared element transitions between mini and fullscreen player
- Playlists and favorites
- User authentication
- Improved scrubbing and waveform visualization
- Offline support and caching improvements
- Accessibility improvements
- End-to-end tests

These features were intentionally excluded from the MVP to keep the scope focused.

---

## 📄 License

MIT License

---

## 👤 Author

Alberto Mayorga  
Frontend Software Engineer  
React, Angular, TypeScript, UI/UX

GitHub: https://github.com/a-mayorga  
LinkedIn: https://linkedin.com/in/alberto-torres-m

---

## 🗒 Final Notes

Waves Player is a portfolio project created to demonstrate frontend engineering skills, UI decisions, and familiarity with modern tooling and browser APIs.

It is not intended to be a production-ready streaming service, but a clear and honest representation of how I approach frontend development.