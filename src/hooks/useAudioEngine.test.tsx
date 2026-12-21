import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePlayerStore, type Track } from '@/components/common/Player/player.store';
import { useAudioEngine } from './useAudioEngine';

const track: Track = {
	title: 'Midnight City',
	artist: 'M83',
	cover: 'https://example.com/cover.jpg',
	previewUrl: 'https://example.com/preview.mp3'
};

class MockAudio {
	static instances: MockAudio[] = [];

	src = '';
	currentTime = 0;
	duration = 30;
	ended = false;
	preload = '';

	play = vi.fn(() => Promise.resolve());
	pause = vi.fn();
	removeAttribute = vi.fn();

	private listeners = new Map<string, () => void>();

	addEventListener = vi.fn((type: string, listener: () => void) => {
		this.listeners.set(type, listener);
	});

	removeEventListener = vi.fn((type: string) => {
		this.listeners.delete(type);
	});

	constructor() {
		MockAudio.instances.push(this);
	}

	dispatch(type: string) {
		this.listeners.get(type)?.();
	}
}

function getAudio() {
	const audio = MockAudio.instances[0];
	expect(audio).toBeDefined();
	return audio;
}

describe('useAudioEngine', () => {
	beforeEach(() => {
		MockAudio.instances = [];
		vi.stubGlobal('Audio', MockAudio);
		usePlayerStore.setState({
			currentTrack: null,
			isPlaying: false,
			currentTime: 0,
			duration: 30,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false,
			queue: [],
			queueIndex: -1,
			currentEntryId: null,
			repeatMode: 'off'
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('creates an audio element with preload enabled', () => {
		renderHook(() => useAudioEngine());

		expect(getAudio().preload).toBe('auto');
	});

	it('loads and plays the selected track preview', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();
		audio.currentTime = 12;

		act(() => {
			usePlayerStore.getState().setTrack(track);
		});

		expect(audio.src).toBe(track.previewUrl);
		expect(audio.currentTime).toBe(0);
		expect(audio.play).toHaveBeenCalled();
	});

	it('pauses and resumes the audio element with the store', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore.getState().setTrack(track);
		});
		audio.play.mockClear();
		audio.pause.mockClear();

		act(() => {
			usePlayerStore.getState().pause();
		});
		expect(audio.pause).toHaveBeenCalledTimes(1);

		act(() => {
			usePlayerStore.getState().play();
		});
		expect(audio.play).toHaveBeenCalledTimes(1);
	});

	it('updates progress on timeupdate and resets when playback ends', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore.getState().setTrack(track);
		});

		audio.currentTime = 15;
		act(() => {
			audio.dispatch('timeupdate');
		});

		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 15,
			duration: 30,
			progress: 50
		});

		act(() => {
			audio.dispatch('ended');
		});

		expect(usePlayerStore.getState()).toMatchObject({
			isPlaying: false,
			currentTime: 30,
			progress: 100
		});
	});

	it('applies seek requests while preserving playing and paused state', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore.getState().setTrack(track);
		});
		audio.play.mockClear();

		act(() => {
			usePlayerStore.setState({ duration: 30 });
			usePlayerStore.getState().seekTo(21);
		});
		expect(audio.currentTime).toBe(21);
		expect(audio.play).toHaveBeenCalled();
		expect(usePlayerStore.getState().isPlaying).toBe(true);
		expect(usePlayerStore.getState().seekRequest).toBeNull();

		act(() => {
			usePlayerStore.getState().pause();
		});
		audio.play.mockClear();
		audio.pause.mockClear();

		act(() => {
			usePlayerStore.getState().seekTo(9);
		});
		expect(audio.currentTime).toBe(9);
		expect(audio.play).not.toHaveBeenCalled();
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});

	it('replays from the beginning when play is pressed after ending', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore.getState().setTrack(track);
		});
		audio.currentTime = 30;
		audio.ended = true;
		act(() => {
			audio.dispatch('ended');
		});
		audio.play.mockClear();

		act(() => {
			usePlayerStore.getState().play();
		});
		expect(audio.currentTime).toBe(0);
		expect(audio.play).toHaveBeenCalledTimes(1);
		expect(usePlayerStore.getState().currentTime).toBe(0);
	});

	it('pauses the store when the browser rejects playback', async () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();
		audio.play.mockRejectedValue(new Error('Playback blocked'));

		act(() => {
			usePlayerStore.getState().setTrack(track);
		});

		await waitFor(() => {
			expect(usePlayerStore.getState().isPlaying).toBe(false);
		});
	});

	it('removes listeners and pauses audio on unmount', () => {
		const { unmount } = renderHook(() => useAudioEngine());
		const audio = getAudio();

		unmount();

		expect(audio.removeEventListener).toHaveBeenCalledWith(
			'loadedmetadata',
			expect.any(Function)
		);
		expect(audio.removeEventListener).toHaveBeenCalledWith(
			'timeupdate',
			expect.any(Function)
		);
		expect(audio.removeEventListener).toHaveBeenCalledWith(
			'ended',
			expect.any(Function)
		);
		expect(audio.pause).toHaveBeenCalled();
	});
});

const makeTrack = (id: number): Track => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl: `https://example.com/${id}.mp3`
});

describe('useAudioEngine queue autoplay and error skipping', () => {
	beforeEach(() => {
		MockAudio.instances = [];
		vi.stubGlobal('Audio', MockAudio);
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
			isFullscreenOpen: false,
			repeatMode: 'off'
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('autoplays the next queue track when a preview ends', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2)], 0);
		});
		expect(audio.src).toBe('https://example.com/1.mp3');
		audio.play.mockClear();

		act(() => {
			audio.dispatch('ended');
		});

		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 1,
			isPlaying: true
		});
		expect(audio.src).toBe('https://example.com/2.mp3');
		expect(audio.play).toHaveBeenCalled();
	});

	it('skips to the next track when a preview fails to load', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2)], 0);
		});

		act(() => {
			audio.dispatch('error');
		});

		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 1,
			isPlaying: true
		});
		expect(audio.src).toBe('https://example.com/2.mp3');
	});

	it('caps consecutive error skips instead of skipping forever', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderHook(() => useAudioEngine());
		const audio = getAudio();
		const tracks = Array.from({ length: 9 }, (_, i) => makeTrack(i + 1));

		act(() => {
			usePlayerStore.getState().playQueue(tracks, 0);
		});

		for (let i = 0; i < 8; i++) {
			act(() => {
				audio.dispatch('error');
			});
		}

		// Five automatic skips, then playback stops on the sixth track.
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 5,
			isPlaying: false
		});
	});

	it('resets the error skip counter once a track actually plays', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderHook(() => useAudioEngine());
		const audio = getAudio();
		const tracks = Array.from({ length: 9 }, (_, i) => makeTrack(i + 1));

		act(() => {
			usePlayerStore.getState().playQueue(tracks, 0);
		});
		for (let i = 0; i < 5; i++) {
			act(() => {
				audio.dispatch('error');
			});
		}
		expect(usePlayerStore.getState().queueIndex).toBe(5);

		act(() => {
			audio.dispatch('playing');
		});
		act(() => {
			audio.dispatch('error');
		});

		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 6,
			isPlaying: true
		});
	});

	it('loads the next track paused when skipping while paused', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2)], 0);
		});
		act(() => {
			usePlayerStore.getState().pause();
		});
		audio.play.mockClear();

		act(() => {
			usePlayerStore.getState().next();
		});

		expect(audio.src).toBe('https://example.com/2.mp3');
		expect(audio.play).not.toHaveBeenCalled();
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});

	it('restarts the same preview when it ends under repeat-one', () => {
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2)], 0);
			usePlayerStore.getState().setRepeatMode('one');
		});
		audio.currentTime = 30;
		audio.play.mockClear();

		act(() => {
			audio.dispatch('ended');
		});

		// Same entry, seeked back to zero and playing again.
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: true,
			currentTime: 0
		});
		expect(audio.src).toBe('https://example.com/1.mp3');
		expect(audio.currentTime).toBe(0);
		expect(audio.play).toHaveBeenCalled();
	});

	it('caps error skips even when repeat-all wraps a broken queue', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore
				.getState()
				.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
			usePlayerStore.getState().setRepeatMode('all');
		});

		// Every preview is broken: skips wrap around the queue, but
		// the consecutive-skip cap still stops playback.
		for (let i = 0; i < 8; i++) {
			act(() => {
				audio.dispatch('error');
			});
		}

		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 2,
			isPlaying: false
		});
	});

	it('stops instead of looping a single broken preview under repeat-one', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderHook(() => useAudioEngine());
		const audio = getAudio();

		act(() => {
			usePlayerStore.getState().playQueue([makeTrack(1)], 0);
			usePlayerStore.getState().setRepeatMode('one');
		});

		act(() => {
			audio.dispatch('error');
		});

		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: false
		});
	});
});
