import { useEffect, useRef } from 'react';

import {
	clearPlayerSession,
	loadPlayerSession,
	loadRepeatMode,
	savePlayerSession,
	saveRepeatMode,
	SESSION_PREVIEW_REFRESH_AFTER_MS,
	type PlayerSession
} from '@/components/common/Player/playerSession';
import { usePlayerStore } from '@/components/common/Player/player.store';
import { getTrackById } from '@/services/deezer';

/** Position writes during playback are throttled to this cadence. */
export const SESSION_SAVE_THROTTLE_MS = 5000;

function snapshotSession(): PlayerSession | null {
	const state = usePlayerStore.getState();
	if (!state.currentTrack || state.queue.length === 0) return null;
	return {
		version: 1,
		savedAt: Date.now(),
		queue: state.queue.map(entry => entry.track),
		queueIndex: state.queueIndex,
		position: state.currentTime,
		duration: state.duration || state.currentTrack.duration || 0
	};
}

function persistNow() {
	const session = snapshotSession();
	if (session) {
		savePlayerSession(session);
	} else {
		clearPlayerSession();
	}
}

/**
 * Restore the last playback session on entry (paused, at the saved
 * position, queue intact) and keep it persisted as playback evolves:
 * immediately on track/queue/play-state changes, throttled while the
 * position advances, and flushed when the page hides or unloads.
 * The repeat-mode preference is restored and persisted alongside,
 * under its own key so it outlives the session itself.
 */
export function usePlayerSession() {
	const restoredRef = useRef(false);

	useEffect(() => {
		if (restoredRef.current) return;
		restoredRef.current = true;

		// Repeat preference first: it applies even with no saved
		// session to restore.
		usePlayerStore.getState().setRepeatMode(loadRepeatMode());

		const session = loadPlayerSession();
		if (!session || usePlayerStore.getState().currentTrack) return;
		usePlayerStore.getState().restoreSession(session);

		// Signed preview URLs rotate; refresh stale ones in the
		// background like favorites do. Failures keep the stored URL
		// and the player's error-skip is the last resort.
		if (Date.now() - session.savedAt <= SESSION_PREVIEW_REFRESH_AFTER_MS) {
			return;
		}
		const ids = [
			...new Set(
				session.queue
					.map(track => track.id)
					.filter((id): id is number => id !== undefined)
			)
		];
		if (ids.length === 0) return;
		let cancelled = false;
		Promise.allSettled(ids.map(id => getTrackById(id))).then(results => {
			if (cancelled) return;
			const previews = new Map<number, string>();
			results.forEach((result, index) => {
				if (result.status === 'fulfilled' && result.value?.preview) {
					previews.set(ids[index], result.value.preview);
				}
			});
			usePlayerStore.getState().updateQueuePreviewUrls(previews);
			persistNow();
		});
		return () => {
			cancelled = true;
		};
	}, []);

	useEffect(() => {
		let lastSaveAt = 0;
		let pendingTimer: ReturnType<typeof setTimeout> | null = null;

		const saveThrottled = () => {
			const now = Date.now();
			const elapsed = now - lastSaveAt;
			if (elapsed >= SESSION_SAVE_THROTTLE_MS) {
				lastSaveAt = now;
				persistNow();
				return;
			}
			if (pendingTimer) return;
			pendingTimer = setTimeout(() => {
				pendingTimer = null;
				lastSaveAt = Date.now();
				persistNow();
			}, SESSION_SAVE_THROTTLE_MS - elapsed);
		};

		const unsubscribe = usePlayerStore.subscribe((state, previous) => {
			if (state.repeatMode !== previous.repeatMode) {
				saveRepeatMode(state.repeatMode);
			}
			const structuralChange =
				state.currentEntryId !== previous.currentEntryId ||
				state.queue !== previous.queue ||
				state.queueIndex !== previous.queueIndex ||
				state.isPlaying !== previous.isPlaying ||
				state.seekRequest !== previous.seekRequest;
			if (structuralChange) {
				lastSaveAt = Date.now();
				persistNow();
			} else if (state.currentTime !== previous.currentTime) {
				saveThrottled();
			}
		});

		const flush = () => persistNow();
		const onVisibilityChange = () => {
			if (document.visibilityState === 'hidden') flush();
		};
		document.addEventListener('visibilitychange', onVisibilityChange);
		window.addEventListener('pagehide', flush);

		return () => {
			unsubscribe();
			if (pendingTimer) clearTimeout(pendingTimer);
			document.removeEventListener('visibilitychange', onVisibilityChange);
			window.removeEventListener('pagehide', flush);
		};
	}, []);
}
