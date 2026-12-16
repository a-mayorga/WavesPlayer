import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	usePlayerStore,
	type Track
} from '@/components/common/Player/player.store';
import { useMediaSession } from './useMediaSession';

const makeTrack = (id: number): Track => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	album: `Album ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl: `https://example.com/${id}.mp3`
});

class MockMediaMetadata {
	title: string;
	artist: string;
	album: string;
	artwork: { src: string }[];

	constructor(init: {
		title: string;
		artist: string;
		album: string;
		artwork: { src: string }[];
	}) {
		this.title = init.title;
		this.artist = init.artist;
		this.album = init.album;
		this.artwork = init.artwork;
	}
}

describe('useMediaSession', () => {
	const handlers = new Map<string, ((details?: unknown) => void) | null>();
	const mediaSession = {
		metadata: null as MockMediaMetadata | null,
		playbackState: 'none',
		setActionHandler: vi.fn(
			(action: string, handler: ((details?: unknown) => void) | null) => {
				handlers.set(action, handler);
			}
		)
	};

	beforeEach(() => {
		handlers.clear();
		mediaSession.metadata = null;
		mediaSession.playbackState = 'none';
		mediaSession.setActionHandler.mockClear();
		vi.stubGlobal('MediaMetadata', MockMediaMetadata);
		Object.defineProperty(navigator, 'mediaSession', {
			configurable: true,
			value: mediaSession
		});
		usePlayerStore.setState({
			currentTrack: null,
			queue: [],
			queueIndex: -1,
			currentEntryId: null,
			isPlaying: false,
			currentTime: 0,
			duration: 30,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		// @ts-expect-error removing the mock between tests
		delete navigator.mediaSession;
	});

	it('publishes metadata and playback state for the current track', () => {
		renderHook(() => useMediaSession());

		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2)], 0);
		});

		expect(mediaSession.metadata).toMatchObject({
			title: 'Track 1',
			artist: 'Artist 1',
			album: 'Album 1'
		});
		expect(mediaSession.metadata?.artwork[0].src).toBe(
			'https://example.com/1.jpg'
		);
		expect(mediaSession.playbackState).toBe('playing');

		act(() => {
			usePlayerStore.getState().pause();
		});
		expect(mediaSession.playbackState).toBe('paused');
	});

	it('wires play, pause, next, previous, and seek handlers to the store', () => {
		renderHook(() => useMediaSession());
		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2)], 0);
		});

		act(() => handlers.get('nexttrack')?.());
		expect(usePlayerStore.getState().queueIndex).toBe(1);
		expect(mediaSession.metadata?.title).toBe('Track 2');

		act(() => handlers.get('pause')?.());
		expect(usePlayerStore.getState().isPlaying).toBe(false);

		act(() => handlers.get('play')?.());
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		usePlayerStore.setState({ currentTime: 1, duration: 30 });
		act(() => handlers.get('previoustrack')?.());
		expect(usePlayerStore.getState().queueIndex).toBe(0);

		act(() => handlers.get('seekto')?.({ seekTime: 12 }));
		expect(usePlayerStore.getState().currentTime).toBe(12);
	});

	it('clears handlers on unmount', () => {
		const { unmount } = renderHook(() => useMediaSession());
		unmount();
		expect(handlers.get('play')).toBeNull();
		expect(handlers.get('nexttrack')).toBeNull();
	});
});
