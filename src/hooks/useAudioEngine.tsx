import { useEffect, useRef } from "react";

import { usePlayerStore } from "@/components/common/Player/player.store";

export function useAudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const seekRequest = usePlayerStore((state) => state.seekRequest);
  const pause = usePlayerStore((state) => state.pause);
  const setTime = usePlayerStore((state) => state.setTime);
  const clearSeekRequest = usePlayerStore((state) => state.clearSeekRequest);

  useEffect(() => {
    audioRef.current = new Audio();
    audioRef.current.preload = "auto";

    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!audioRef.current || !currentTrack) return;

    audioRef.current.src = currentTrack.previewUrl;
    audioRef.current.currentTime = 0;

    audioRef.current.play().catch(() => {
      pause();
    });
  }, [currentTrack, pause]);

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
      audio.play().catch(() => pause());
    } else {
      audio.pause();
    }
  }, [isPlaying, pause, setTime]);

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
      audio.play().catch(() => pause());
    }

    clearSeekRequest(seekRequest.id);
  }, [clearSeekRequest, currentTrack, pause, seekRequest, setTime]);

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

    const onEnded = () => {
      const duration =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : usePlayerStore.getState().duration;
      pause();
      // Keep the playhead at the end so the user can scrub back or press
      // play to replay, rather than snapping the UI to zero.
      setTime(duration, duration);
    };

    audio.addEventListener("loadedmetadata", syncTime);
    audio.addEventListener("durationchange", syncTime);
    audio.addEventListener("seeked", syncTime);
    audio.addEventListener("timeupdate", syncTime);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("loadedmetadata", syncTime);
      audio.removeEventListener("durationchange", syncTime);
      audio.removeEventListener("seeked", syncTime);
      audio.removeEventListener("timeupdate", syncTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, [pause, setTime]);
}
