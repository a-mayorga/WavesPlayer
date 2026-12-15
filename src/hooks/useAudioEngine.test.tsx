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
			isFullscreenOpen: false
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
