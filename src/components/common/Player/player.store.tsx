import { create } from "zustand";

export type Track = {
  title: string;
  artist: string;
  cover: string;
  previewUrl: string;
};

export type SeekRequest = {
  id: number;
  time: number;
};

type PlayerState = {
  currentTrack: Track | null;
  isPlaying: boolean;

  currentTime: number;
  duration: number;
  progress: number;
  seekRequest: SeekRequest | null;

  isFullscreenOpen: boolean;

  setTrack: (track: Track) => void;
  play: () => void;
  pause: () => void;
  setTime: (time: number, duration: number) => void;
  seekTo: (time: number) => void;
  clearSeekRequest: (id: number) => void;

  openFullscreen: () => void;
  closeFullscreen: () => void;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  isPlaying: false,

  currentTime: 0,
  duration: 0,
  progress: 0,
  seekRequest: null,

  isFullscreenOpen: false,

  setTrack: (track) =>
    set({
      currentTrack: track,
      isPlaying: true,
      currentTime: 0,
      duration: 0,
      progress: 0,
      seekRequest: null,
    }),

  play: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),

  setTime: (currentTime, duration) => {
    const safeDuration =
      Number.isFinite(duration) && duration > 0 ? duration : 0;
    const safeTime = Number.isFinite(currentTime)
      ? clamp(currentTime, 0, safeDuration || currentTime)
      : 0;

    set({
      currentTime: safeTime,
      duration: safeDuration,
      progress: safeDuration ? (safeTime / safeDuration) * 100 : 0,
    });
  },

  seekTo: (time) => {
    const { currentTrack, duration, isPlaying, seekRequest } = get();
    if (!currentTrack || !Number.isFinite(time)) return;

    const target = duration > 0 ? clamp(time, 0, duration) : Math.max(0, time);
    const reachedEnd = duration > 0 && target >= duration;

    set({
      currentTime: target,
      progress: duration > 0 ? (target / duration) * 100 : 0,
      // Seeking to the exact end is a deliberate stop. Scrubbing back or
      // pressing play afterwards recovers cleanly instead of leaving the
      // store claiming playback while the audio element has ended.
      isPlaying: reachedEnd ? false : isPlaying,
      seekRequest: {
        id: (seekRequest?.id ?? 0) + 1,
        time: target,
      },
    });
  },

  clearSeekRequest: (id) => {
    if (get().seekRequest?.id === id) {
      set({ seekRequest: null });
    }
  },

  openFullscreen: () => set({ isFullscreenOpen: true }),
  closeFullscreen: () => set({ isFullscreenOpen: false }),
}));
