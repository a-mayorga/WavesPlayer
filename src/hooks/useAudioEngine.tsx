import { useCallback, useEffect, useRef } from "react";

import { usePlayerStore } from "@/components/common/Player/player.store";
import { useMediaSession } from "./useMediaSession";

/**
 * Cap on automatic skips after preview load/play failures. Without
 * it, a queue full of expired preview URLs would skip forever; with
 * it, playback stops cleanly after a few dead previews in a row. A
 * track that actually starts playing resets the counter.
 */
export const MAX_CONSECUTIVE_ERROR_SKIPS = 5;

export function useAudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const consecutiveErrorSkipsRef = useRef(0);
  const loadedEntryRef = useRef<{
    entryId: string | null;
    previewUrl: string;
  } | null>(null);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const currentEntryId = usePlayerStore((state) => state.currentEntryId);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const seekRequest = usePlayerStore((state) => state.seekRequest);
  const pause = usePlayerStore((state) => state.pause);
  const setTime = usePlayerStore((state) => state.setTime);
  const clearSeekRequest = usePlayerStore((state) => state.clearSeekRequest);

  useMediaSession();

  /**
   * A preview failed to load or play. Skip to the next queue entry
   * when possible so one expired Deezer preview does not stall the
   * queue; stop cleanly at the queue end or after too many failures
   * in a row.
   */
  const handlePlaybackFailure = useCallback(() => {
    const state = usePlayerStore.getState();
    if (!state.isPlaying || !state.currentTrack) return;

    if (consecutiveErrorSkipsRef.current >= MAX_CONSECUTIVE_ERROR_SKIPS) {
      console.warn(
        "WavesPlayer: stopping after repeated preview failures.",
      );
      pause();
      return;
    }

    consecutiveErrorSkipsRef.current += 1;
    if (!state.handlePlaybackError()) {
      pause();
    }
  }, [pause]);

  const playAudio = useCallback(
    (audio: HTMLAudioElement) => {
      audio.play().catch((error: unknown) => {
        const name =
          error instanceof Error ? error.name : undefined;
        // AbortError just means a newer play/pause/load interrupted
        // this attempt — not a broken preview.
        if (name === "AbortError") return;
        // Autoplay policy blocks every track equally; skipping
        // through the queue would not help.
        if (name === "NotAllowedError") {
          pause();
          return;
        }
        handlePlaybackFailure();
      });
    },
    [handlePlaybackFailure, pause],
  );

  useEffect(() => {
    audioRef.current = new Audio();
    audioRef.current.preload = "auto";

    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack) {
      loadedEntryRef.current = null;
      audio.pause();
      audio.removeAttribute("src");
      return;
    }

    // Same queue entry with a refreshed preview URL (session or
    // favorites refresh): reload the source but keep the position
    // and play state instead of restarting the track.
    const isPreviewRefresh =
      loadedEntryRef.current?.entryId === currentEntryId &&
      loadedEntryRef.current.previewUrl !== currentTrack.previewUrl;
    const resumeAt = isPreviewRefresh
      ? usePlayerStore.getState().currentTime
      : 0;
    loadedEntryRef.current = {
      entryId: currentEntryId,
      previewUrl: currentTrack.previewUrl,
    };
    audio.src = currentTrack.previewUrl;
    audio.currentTime = resumeAt;

    // Respect the store: skipping while paused loads the next track
    // paused, while autoplay/jump/playQueue arrive with isPlaying.
    if (usePlayerStore.getState().isPlaying) {
      playAudio(audio);
    }
    // currentEntryId distinguishes duplicate tracks in the queue:
    // advancing to the same song again must reload and replay it.
  }, [currentEntryId, currentTrack, playAudio]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      // Pressing play after the preview ended (or after scrubbing to the
      // exact end) replays from the beginning instead of staying stuck.
      if (
        audio.ended ||
        (Number.isFinite(audio.duration) &&
          audio.duration > 0 &&
          audio.currentTime >= audio.duration)
      ) {
        audio.currentTime = 0;
        setTime(0, audio.duration);
      }
      playAudio(audio);
    } else {
      audio.pause();
    }
  }, [isPlaying, playAudio, setTime]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack || !seekRequest) return;

    const duration =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : usePlayerStore.getState().duration;
    const target =
      duration > 0
        ? Math.min(duration, Math.max(0, seekRequest.time))
        : Math.max(0, seekRequest.time);

    audio.currentTime = target;
    setTime(target, duration);

    if (usePlayerStore.getState().isPlaying && target < duration) {
      playAudio(audio);
    }

    clearSeekRequest(seekRequest.id);
  }, [clearSeekRequest, currentTrack, playAudio, seekRequest, setTime]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const syncTime = () => {
      const duration =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : usePlayerStore.getState().duration;
      setTime(audio.currentTime, duration);
    };

    const onPlaying = () => {
      consecutiveErrorSkipsRef.current = 0;
    };

    const onEnded = () => {
      // Autoplay: advance to the next queue entry and keep playing.
      // The track-change effect loads and plays the new preview.
      if (usePlayerStore.getState().handleTrackEnded()) {
        return;
      }
      const duration =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : usePlayerStore.getState().duration;
      pause();
      // Keep the playhead at the end so the user can scrub back or press
      // play to replay, rather than snapping the UI to zero.
      setTime(duration, duration);
    };

    const onError = () => {
      // Ignore errors from clearing the source (empty queue).
      if (!usePlayerStore.getState().currentTrack) return;
      console.warn("WavesPlayer: preview failed to load, skipping.");
      handlePlaybackFailure();
    };

    audio.addEventListener("loadedmetadata", syncTime);
    audio.addEventListener("durationchange", syncTime);
    audio.addEventListener("seeked", syncTime);
    audio.addEventListener("timeupdate", syncTime);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("loadedmetadata", syncTime);
      audio.removeEventListener("durationchange", syncTime);
      audio.removeEventListener("seeked", syncTime);
      audio.removeEventListener("timeupdate", syncTime);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [handlePlaybackFailure, pause, setTime]);
}
