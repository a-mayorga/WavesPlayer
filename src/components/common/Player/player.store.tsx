import { create } from "zustand";

export type Track = {
  title: string;
  artist: string;
  cover: string;
  previewUrl: string;
};

type PlayerState = {
  currentTrack: Track | null;
  isPlaying: boolean;

  currentTime: number;
  duration: number;
  progress: number;

  isFullscreenOpen: boolean;

  setTrack: (track: Track) => void;
  play: () => void;
  pause: () => void;
  setTime: (time: number, duration: number) => void;

  openFullscreen: () => void;
  closeFullscreen: () => void;
};

export const usePlayerStore = create<PlayerState>((set) => ({
  currentTrack: null,
  isPlaying: false,

  currentTime: 0,
  duration: 30,
  progress: 0,

  isFullscreenOpen: false,

  setTrack: (track) =>
    set({
      currentTrack: track,
      isPlaying: true,
      currentTime: 0,
      progress: 0,
    }),

  play: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),

  setTime: (currentTime, duration) =>
    set({
      currentTime,
      duration,
      progress: duration
        ? (currentTime / duration) * 100
        : 0,
    }),

  openFullscreen: () => set({ isFullscreenOpen: true }),
  closeFullscreen: () => set({ isFullscreenOpen: false }),
}));
