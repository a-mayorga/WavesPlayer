import { create } from "zustand";

import type { PlayerSession } from "./playerSession";

export type Track = {
  /** Deezer track id, when the track came from Deezer search. */
  id?: number;
  title: string;
  artist: string;
  album?: string;
  cover: string;
  previewUrl: string;
  /** Full track duration in seconds, when known (favorites). */
  duration?: number;
};

/**
 * One slot in the playback queue. The same Deezer track can appear
 * several times in a queue (search results, add-to-queue), so identity
 * lives on the entry, not on the track.
 */
export type QueueEntry = {
  entryId: string;
  track: Track;
};

export type SeekRequest = {
  id: number;
  time: number;
};

/** Pressing previous after this many seconds restarts the track. */
export const PREVIOUS_RESTART_THRESHOLD_SECONDS = 3;

let entryCounter = 0;
const createEntry = (track: Track): QueueEntry => ({
  entryId: `queue-entry-${++entryCounter}`,
  track,
});

const isPlayable = (track: Track) => track.previewUrl.trim().length > 0;

type PlayerState = {
  currentTrack: Track | null;
  queue: QueueEntry[];
  /** Index into `queue`, or -1 when nothing is queued. */
  queueIndex: number;
  /** Entry id of the current track; changes even for duplicate tracks. */
  currentEntryId: string | null;
  isPlaying: boolean;

  currentTime: number;
  duration: number;
  progress: number;
  seekRequest: SeekRequest | null;

  isFullscreenOpen: boolean;

  setTrack: (track: Track) => void;
  /** Restore a persisted session paused at its saved position. */
  restoreSession: (session: PlayerSession) => void;
  /** Swap in freshly fetched preview URLs, keyed by Deezer track id. */
  updateQueuePreviewUrls: (previews: Map<number, string>) => void;
  playQueue: (tracks: Track[], startIndex?: number) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  jumpTo: (index: number) => void;
  /** Advance to the next queue entry. Returns false at the queue end. */
  next: () => boolean;
  previous: () => void;
  /**
   * The current preview finished. Advances and plays the next entry
   * when there is one; returns false at the end of the queue so the
   * audio engine can settle into the clean ended state.
   */
  handleTrackEnded: () => boolean;
  /**
   * The current preview failed to load or play. Skips to the next
   * entry when there is one; returns false when there is nowhere to
   * skip to. The audio engine caps consecutive skips.
   */
  handlePlaybackError: () => boolean;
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

export const usePlayerStore = create<PlayerState>((set, get) => {
  /** Load a queue entry as the current track, resetting progress. */
  const loadEntry = (
    queue: QueueEntry[],
    queueIndex: number,
    isPlaying: boolean,
  ) => {
    const entry = queue[queueIndex];
    set({
      queue,
      queueIndex,
      currentEntryId: entry?.entryId ?? null,
      currentTrack: entry?.track ?? null,
      isPlaying: entry ? isPlaying : false,
      currentTime: 0,
      duration: 0,
      progress: 0,
      seekRequest: null,
    });
  };

  const advance = (isPlaying: boolean): boolean => {
    const { queue, queueIndex } = get();
    if (queueIndex < 0 || queueIndex >= queue.length - 1) return false;
    loadEntry(queue, queueIndex + 1, isPlaying);
    return true;
  };

  return {
    currentTrack: null,
    queue: [],
    queueIndex: -1,
    currentEntryId: null,
    isPlaying: false,

    currentTime: 0,
    duration: 0,
    progress: 0,
    seekRequest: null,

    isFullscreenOpen: false,

    setTrack: (track) => {
      loadEntry([createEntry(track)], 0, true);
    },

    restoreSession: (session) => {
      const queue = session.queue.filter(isPlayable).map(createEntry);
      if (queue.length === 0) return;
      const queueIndex = clamp(session.queueIndex, 0, queue.length - 1);
      const entry = queue[queueIndex];
      const duration = session.duration || entry.track.duration || 0;
      const position =
        duration > 0 ? clamp(session.position, 0, duration) : session.position;
      set({
        queue,
        queueIndex,
        currentEntryId: entry.entryId,
        currentTrack: entry.track,
        // Never autoplay on entry: restored paused at the position.
        isPlaying: false,
        currentTime: position,
        duration,
        progress: duration > 0 ? (position / duration) * 100 : 0,
        seekRequest: position > 0 ? { id: 1, time: position } : null,
        isFullscreenOpen: false,
      });
    },

    updateQueuePreviewUrls: (previews) => {
      if (previews.size === 0) return;
      const { queue, queueIndex } = get();
      let changed = false;
      const nextQueue = queue.map((entry) => {
        const previewUrl =
          entry.track.id !== undefined
            ? previews.get(entry.track.id)
            : undefined;
        if (!previewUrl || previewUrl === entry.track.previewUrl) {
          return entry;
        }
        changed = true;
        return { ...entry, track: { ...entry.track, previewUrl } };
      });
      if (!changed) return;
      set({
        queue: nextQueue,
        currentTrack: nextQueue[queueIndex]?.track ?? get().currentTrack,
      });
    },

    playQueue: (tracks, startIndex = 0) => {
      const playable = tracks.filter(isPlayable);
      if (playable.length === 0) return;
      const queue = playable.map(createEntry);
      const index = clamp(
        Number.isFinite(startIndex) ? Math.trunc(startIndex) : 0,
        0,
        queue.length - 1,
      );
      loadEntry(queue, index, true);
    },

    addToQueue: (track) => {
      if (!isPlayable(track)) return;
      const { queue, queueIndex, currentTrack } = get();

      if (!currentTrack || queue.length === 0) {
        // Nothing loaded: adding starts playback, like tapping play.
        loadEntry([createEntry(track)], 0, true);
        return;
      }

      set({
        queue: [...queue, createEntry(track)],
        // Defensive: a currentTrack set outside the queue actions
        // still gets a coherent index.
        queueIndex: queueIndex >= 0 ? queueIndex : 0,
      });
    },

    removeFromQueue: (index) => {
      const { queue, queueIndex, isPlaying } = get();
      if (index < 0 || index >= queue.length) return;

      const nextQueue = queue.filter((_, i) => i !== index);

      if (nextQueue.length === 0) {
        loadEntry([], -1, false);
        return;
      }

      if (index < queueIndex) {
        set({ queue: nextQueue, queueIndex: queueIndex - 1 });
        return;
      }

      if (index > queueIndex) {
        set({ queue: nextQueue });
        return;
      }

      // Removing the current entry loads whatever slides into its
      // place (or the new last entry), preserving play/pause.
      loadEntry(
        nextQueue,
        Math.min(index, nextQueue.length - 1),
        isPlaying,
      );
    },

    clearQueue: () => {
      loadEntry([], -1, false);
    },

    jumpTo: (index) => {
      const { queue, queueIndex, seekRequest } = get();
      if (index < 0 || index >= queue.length) return;

      if (index === queueIndex) {
        // Tapping the current row restarts it and plays.
        set({
          isPlaying: true,
          currentTime: 0,
          progress: 0,
          seekRequest: { id: (seekRequest?.id ?? 0) + 1, time: 0 },
        });
        return;
      }

      loadEntry(queue, index, true);
    },

    next: () => advance(get().isPlaying),

    previous: () => {
      const { queue, queueIndex, currentTime, isPlaying, seekRequest } =
        get();
      if (!get().currentTrack) return;

      if (
        currentTime > PREVIOUS_RESTART_THRESHOLD_SECONDS ||
        queueIndex <= 0
      ) {
        set({
          currentTime: 0,
          progress: 0,
          seekRequest: { id: (seekRequest?.id ?? 0) + 1, time: 0 },
        });
        return;
      }

      loadEntry(queue, queueIndex - 1, isPlaying);
    },

    handleTrackEnded: () => advance(true),

    handlePlaybackError: () => advance(true),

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

      const target =
        duration > 0 ? clamp(time, 0, duration) : Math.max(0, time);
      const reachedEnd = duration > 0 && target >= duration;

      // Scrubbing to the exact end while playing behaves like the
      // preview ending: advance to the next queue entry when there
      // is one. loadEntry clears the seek request, so the audio
      // element never seeks the old track to its end and cannot fire
      // a second `ended` that would skip another track.
      if (reachedEnd && isPlaying && advance(true)) {
        return;
      }

      set({
        currentTime: target,
        progress: duration > 0 ? (target / duration) * 100 : 0,
        // Seeking to the exact end with nothing queued after it is a
        // deliberate stop. Scrubbing back or pressing play afterwards
        // recovers cleanly instead of leaving the store claiming
        // playback while the audio element has ended.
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
  };
});

/** Whether a next queue entry exists after the current one. */
export const selectHasNext = (state: PlayerState) =>
  state.queueIndex >= 0 && state.queueIndex < state.queue.length - 1;
