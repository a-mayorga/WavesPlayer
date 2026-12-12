import { beforeEach, describe, expect, it } from 'vitest';

import { usePlayerStore, type Track } from './player.store';

const track: Track = {
	title: 'Midnight City',
	artist: 'M83',
	cover: 'https://example.com/cover.jpg',
	previewUrl: 'https://example.com/preview.mp3'
};

describe('usePlayerStore', () => {
	beforeEach(() => {
		usePlayerStore.setState({
			currentTrack: null,
			isPlaying: false,
			currentTime: 0,
			duration: 30,
			progress: 0,
			isFullscreenOpen: false
		});
	});

	it('starts playback and resets progress when a track is selected', () => {
		usePlayerStore.setState({ currentTime: 12, progress: 40 });

		usePlayerStore.getState().setTrack(track);

		expect(usePlayerStore.getState()).toMatchObject({
			currentTrack: track,
			isPlaying: true,
			currentTime: 0,
			progress: 0
		});
	});

	it('toggles playback state with play and pause', () => {
		usePlayerStore.getState().play();
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		usePlayerStore.getState().pause();
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});

	it('derives progress from current time and duration', () => {
		usePlayerStore.getState().setTime(15, 30);

		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 15,
			duration: 30,
			progress: 50
		});
	});

	it('keeps progress at zero when duration is unknown', () => {
		usePlayerStore.getState().setTime(15, 0);

		expect(usePlayerStore.getState().progress).toBe(0);
	});

	it('opens and closes the fullscreen player', () => {
		usePlayerStore.getState().openFullscreen();
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);

		usePlayerStore.getState().closeFullscreen();
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
	});
});
