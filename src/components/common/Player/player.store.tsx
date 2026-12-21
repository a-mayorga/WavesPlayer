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

/** Random source returning [0, 1); injectable so tests are deterministic. */
export type RandomSource = () => number;

/** Fisher-Yates shuffle; returns a new array, input untouched. */
export const shuffleEntries = <T,>(
  entries: readonly T[],
  random: RandomSource = Math.random,
): T[] => {
  const shuffled = [...entries];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

/**
 * The stored original order is only trusted when it holds exactly
 * the same entries as the effective queue. State assembled outside
 * the queue actions (tests, a future session restore) may carry a
 * queue without a matching original; then the queue itself is the
 * original order.
 */
const coherentOriginal = (
  queue: QueueEntry[],
  originalQueue: QueueEntry[],
): QueueEntry[] => {
  if (originalQueue.length !== queue.length) return queue;
  const originalIds = new Set(originalQueue.map((entry) => entry.entryId));
  return queue.every((entry) => originalIds.has(entry.entryId))
    ? originalQueue
    : queue;
};

type PlayerState = {
  currentTrack: Track | null;
  /**
   * The effective playback order: what next/previous, autoplay,
   * swipe and the "Up next" panel follow. Equals `originalQueue`
   * while shuffle is off.
   */
  queue: QueueEntry[];
  /**
   * The queue in its original (unshuffled) order, kept so turning
   * shuffle off restores it with the current entry back at its
   * original position. Entries added while shuffle is on append to
   * the end of both orders, so they stay last after unshuffling.
   */
  originalQueue: QueueEntry[];
  /**
   * Shuffle is session-only state: it is not persisted, and starting
   * a new queue (search, favorites, chart, single track) turns it
   * off.
   */
  isShuffleOn: boolean;
  /** Index into `queue` (the effective order), or -1 when empty. */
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
  /**
   * Toggle shuffle. Enabling keeps the already-played entries and
   * the current entry in place (playback is uninterrupted) and
   * randomizes only the remaining queue. Disabling restores the
   * original order with the current entry at its original position,
   * and playback continues from there — entries already heard while
   * shuffled that originally sit after the current one will play
   * again in original order.
   */
  toggleShuffle: (random?: RandomSource) => void;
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
  /**
   * Load a queue entry as the current track, resetting progress.
   * `order` replaces the original-order/shuffle state when the
   * action changes it (new queue, removal); omitting it keeps the
   * current shuffle state (next/previous/jump).
   */
  const loadEntry = (
    queue: QueueEntry[],
    queueIndex: number,
    isPlaying: boolean,
    order?: { originalQueue: QueueEntry[]; isShuffleOn: boolean },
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
      ...(order ?? {}),
    });
  };

  /** Order state for a brand-new queue: shuffle always starts off. */
  const freshOrder = (queue: QueueEntry[]) => ({
    originalQueue: queue,
    isShuffleOn: false,
  });

  const advance = (isPlaying: boolean): boolean => {
    const { queue, queueIndex } = get();
    if (queueIndex < 0 || queueIndex >= queue.length - 1) return false;
    loadEntry(queue, queueIndex + 1, isPlaying);
    return true;
  };

  return {
    currentTrack: null,
    queue: [],
    originalQueue: [],
    isShuffleOn: false,
    queueIndex: -1,
    currentEntryId: null,
    isPlaying: false,

    currentTime: 0,
    duration: 0,
    progress: 0,
    seekRequest: null,

    isFullscreenOpen: false,

    setTrack: (track) => {
      const queue = [createEntry(track)];
      loadEntry(queue, 0, true, freshOrder(queue));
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
      loadEntry(queue, index, true, freshOrder(queue));
    },

    addToQueue: (track) => {
      if (!isPlayable(track)) return;
      const { queue, originalQueue, queueIndex, currentTrack } = get();

      if (!currentTrack || queue.length === 0) {
        // Nothing loaded: adding starts playback, like tapping play.
        const freshQueue = [createEntry(track)];
        loadEntry(freshQueue, 0, true, freshOrder(freshQueue));
        return;
      }

      // Appends to the end of the effective order (so it plays last
      // even while shuffled) and to the end of the original order
      // (so it is still last after unshuffling; it is not shuffled
      // into the remaining queue).
      const entry = createEntry(track);
      set({
        queue: [...queue, entry],
        originalQueue: [...coherentOriginal(queue, originalQueue), entry],
        // Defensive: a currentTrack set outside the queue actions
        // still gets a coherent index.
        queueIndex: queueIndex >= 0 ? queueIndex : 0,
      });
    },

    removeFromQueue: (index) => {
      const { queue, originalQueue, isShuffleOn, queueIndex, isPlaying } =
        get();
      if (index < 0 || index >= queue.length) return;

      const removed = queue[index];
      const nextQueue = queue.filter((_, i) => i !== index);
      // The entry leaves both orders, by identity, so unshuffling
      // later cannot resurrect it.
      const nextOriginal = coherentOriginal(queue, originalQueue).filter(
        (entry) => entry.entryId !== removed.entryId,
      );

      if (nextQueue.length === 0) {
        loadEntry([], -1, false, freshOrder([]));
        return;
      }

      if (index < queueIndex) {
        set({
          queue: nextQueue,
          originalQueue: nextOriginal,
          queueIndex: queueIndex - 1,
        });
        return;
      }

      if (index > queueIndex) {
        set({ queue: nextQueue, originalQueue: nextOriginal });
        return;
      }

      // Removing the current entry loads whatever slides into its
      // place in the effective order (or the new last entry),
      // preserving play/pause and the shuffle state.
      loadEntry(nextQueue, Math.min(index, nextQueue.length - 1), isPlaying, {
        originalQueue: nextOriginal,
        isShuffleOn,
      });
    },

    clearQueue: () => {
      loadEntry([], -1, false, freshOrder([]));
    },

    toggleShuffle: (random = Math.random) => {
      const { queue, originalQueue, isShuffleOn, queueIndex, currentEntryId } =
        get();
      if (!currentEntryId || queueIndex < 0 || queueIndex >= queue.length) {
        return;
      }

      const original = coherentOriginal(queue, originalQueue);

      if (!isShuffleOn) {
        // Played entries and the current entry keep their places, so
        // the current track, its progress and the index are untouched
        // and playback continues uninterrupted; only what comes next
        // is randomized.
        const head = queue.slice(0, queueIndex + 1);
        const rest = shuffleEntries(queue.slice(queueIndex + 1), random);
        set({
          queue: [...head, ...rest],
          originalQueue: original,
          isShuffleOn: true,
        });
        return;
      }

      const restoredIndex = original.findIndex(
        (entry) => entry.entryId === currentEntryId,
      );
      set({
        queue: original,
        originalQueue: original,
        queueIndex: restoredIndex >= 0 ? restoredIndex : queueIndex,
        isShuffleOn: false,
      });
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
