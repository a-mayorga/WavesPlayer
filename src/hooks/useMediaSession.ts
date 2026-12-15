import { useEffect } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';

function getMediaSession(): MediaSession | null {
	if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
		return null;
	}
	return navigator.mediaSession;
}

/**
 * Lock-screen / notification media controls via the Media Session
 * API: metadata for the current track plus play, pause, next,
 * previous, and seek handlers. Everything is feature-detected —
 * browsers without Media Session simply skip it.
 */
export function useMediaSession() {
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const isPlaying = usePlayerStore(state => state.isPlaying);

	useEffect(() => {
		const mediaSession = getMediaSession();
		if (!mediaSession) return;

		if (!currentTrack) {
			mediaSession.metadata = null;
			return;
		}

		if (typeof MediaMetadata !== 'undefined') {
			mediaSession.metadata = new MediaMetadata({
				title: currentTrack.title,
				artist: currentTrack.artist,
				album: currentTrack.album ?? '',
				artwork: currentTrack.cover
					? [{ src: currentTrack.cover, sizes: '250x250' }]
					: []
			});
		}
	}, [currentTrack]);

	useEffect(() => {
		const mediaSession = getMediaSession();
		if (!mediaSession) return;
		mediaSession.playbackState = currentTrack
			? isPlaying
				? 'playing'
				: 'paused'
			: 'none';
	}, [currentTrack, isPlaying]);

	useEffect(() => {
		const mediaSession = getMediaSession();
		if (!mediaSession) return;

		const store = () => usePlayerStore.getState();
		const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
			['play', () => store().play()],
			['pause', () => store().pause()],
			['nexttrack', () => store().next()],
			['previoustrack', () => store().previous()],
			[
				'seekto',
				details => {
					if (details.seekTime !== undefined) {
						store().seekTo(details.seekTime);
					}
				}
			]
		];

		for (const [action, handler] of handlers) {
			try {
				mediaSession.setActionHandler(action, handler);
			} catch {
				// Some browsers know Media Session but not every action.
			}
		}

		return () => {
			for (const [action] of handlers) {
				try {
					mediaSession.setActionHandler(action, null);
				} catch {
					// Ignore: handler was never registered.
				}
			}
		};
	}, []);
}
