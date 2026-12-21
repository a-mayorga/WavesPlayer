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
			seekRequest: null,
			isFullscreenOpen: false,
			queue: [],
			queueIndex: -1,
			currentEntryId: null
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

	it('clamps seeks, preserves playback, and stops at the exact end', () => {
		usePlayerStore.setState({
			currentTrack: track,
			isPlaying: true,
			currentTime: 6,
			duration: 30,
			progress: 20
		});

		usePlayerStore.getState().seekTo(21);
		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 21,
			progress: 70,
			isPlaying: true,
			seekRequest: { time: 21 }
		});

		usePlayerStore.getState().seekTo(999);
		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 30,
			progress: 100,
			isPlaying: false,
			seekRequest: { time: 30 }
		});

		usePlayerStore.getState().seekTo(-5);
		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 0,
			progress: 0,
			isPlaying: false,
			seekRequest: { time: 0 }
		});
	});

	it('opens and closes the fullscreen player', () => {
		usePlayerStore.getState().openFullscreen();
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);

		usePlayerStore.getState().closeFullscreen();
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
	});
});

const makeTrack = (id: number, previewUrl = `https://example.com/${id}.mp3`): Track => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl
});

describe('usePlayerStore queue', () => {
	beforeEach(() => {
		usePlayerStore.setState({
			currentTrack: null,
			queue: [],
			queueIndex: -1,
			currentEntryId: null,
			isPlaying: false,
			currentTime: 0,
			duration: 0,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false
		});
	});

	it('builds the queue from playable tracks and starts at the clicked one', () => {
		const tracks = [makeTrack(1), makeTrack(2, ''), makeTrack(3)];

		usePlayerStore.getState().playQueue(tracks, 1);

		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 3]);
		expect(state.queueIndex).toBe(1);
		expect(state.currentTrack?.id).toBe(3);
		expect(state.isPlaying).toBe(true);
	});

	it('gives duplicate tracks distinct queue entry identities', () => {
		const duplicate = makeTrack(7);
		usePlayerStore.getState().playQueue([duplicate, duplicate], 0);

		const [first, second] = usePlayerStore.getState().queue;
		expect(first.entryId).not.toBe(second.entryId);

		usePlayerStore.getState().next();
		expect(usePlayerStore.getState().currentEntryId).toBe(second.entryId);
	});

	it('advances with next, preserves pause, and stops at the queue end', () => {
		usePlayerStore.getState().playQueue([makeTrack(1), makeTrack(2)], 0);
		usePlayerStore.getState().pause();

		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 1,
			isPlaying: false
		});
		expect(usePlayerStore.getState().currentTrack?.id).toBe(2);

		expect(usePlayerStore.getState().next()).toBe(false);
		expect(usePlayerStore.getState().queueIndex).toBe(1);
	});

	it('restarts with previous after 3 seconds, otherwise goes back', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 2);
		usePlayerStore.setState({ currentTime: 10, duration: 30 });

		usePlayerStore.getState().previous();
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 2,
			currentTime: 0,
			seekRequest: { time: 0 }
		});

		usePlayerStore.setState({ currentTime: 2 });
		usePlayerStore.getState().previous();
		expect(usePlayerStore.getState().queueIndex).toBe(1);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(2);

		usePlayerStore.getState().jumpTo(0);
		usePlayerStore.setState({ currentTime: 1 });
		usePlayerStore.getState().previous();
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			currentTime: 0,
			seekRequest: { time: 0 }
		});
	});

	it('jumps to a queue entry and plays; jumping to current restarts it', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		usePlayerStore.getState().pause();

		usePlayerStore.getState().jumpTo(2);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 2,
			isPlaying: true
		});

		usePlayerStore.setState({ currentTime: 12, duration: 30 });
		usePlayerStore.getState().jumpTo(2);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 2,
			currentTime: 0,
			seekRequest: { time: 0 }
		});

		usePlayerStore.getState().jumpTo(99);
		expect(usePlayerStore.getState().queueIndex).toBe(2);
	});

	it('appends with addToQueue without interrupting, and starts when idle', () => {
		usePlayerStore.getState().addToQueue(makeTrack(1));
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: true
		});
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);

		usePlayerStore.setState({ currentTime: 8 });
		usePlayerStore.getState().addToQueue(makeTrack(2));
		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 2]);
		expect(state.queueIndex).toBe(0);
		expect(state.currentTime).toBe(8);
	});

	it('removes queue entries and keeps the index coherent', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 1);

		usePlayerStore.getState().removeFromQueue(0);
		expect(usePlayerStore.getState().queueIndex).toBe(0);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(2);

		// Removing the current entry loads the next one.
		usePlayerStore.getState().removeFromQueue(0);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(3);
		expect(usePlayerStore.getState().queueIndex).toBe(0);

		usePlayerStore.getState().removeFromQueue(0);
		expect(usePlayerStore.getState()).toMatchObject({
			currentTrack: null,
			queue: [],
			queueIndex: -1,
			isPlaying: false
		});
	});

	it('autoplays the next entry when a preview ends, then stops cleanly', () => {
		usePlayerStore.getState().playQueue([makeTrack(1), makeTrack(2)], 0);

		expect(usePlayerStore.getState().handleTrackEnded()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 1,
			isPlaying: true,
			currentTime: 0
		});

		expect(usePlayerStore.getState().handleTrackEnded()).toBe(false);
		expect(usePlayerStore.getState().queueIndex).toBe(1);
	});

	it('scrubbing to the end while playing advances; while paused it stops', () => {
		usePlayerStore.getState().playQueue([makeTrack(1), makeTrack(2)], 0);
		usePlayerStore.setState({ duration: 30, currentTime: 20 });

		usePlayerStore.getState().seekTo(30);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 1,
			isPlaying: true,
			seekRequest: null
		});

		usePlayerStore.getState().pause();
		usePlayerStore.setState({ duration: 30, currentTime: 20 });
		usePlayerStore.getState().seekTo(30);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 1,
			isPlaying: false,
			currentTime: 30
		});
	});

	it('clears the queue and stops playback', () => {
		usePlayerStore.getState().playQueue([makeTrack(1), makeTrack(2)], 0);
		usePlayerStore.getState().clearQueue();
		expect(usePlayerStore.getState()).toMatchObject({
			currentTrack: null,
			queue: [],
			queueIndex: -1,
			isPlaying: false
		});
	});
});

describe('usePlayerStore session restore', () => {
	beforeEach(() => {
		usePlayerStore.setState({
			currentTrack: null,
			queue: [],
			queueIndex: -1,
			currentEntryId: null,
			isPlaying: false,
			currentTime: 0,
			duration: 0,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false
		});
	});

	it('restores queue and position paused, never autoplaying', () => {
		usePlayerStore.getState().restoreSession({
			version: 1,
			savedAt: Date.now(),
			queue: [makeTrack(1), makeTrack(2)],
			queueIndex: 1,
			position: 9,
			duration: 30
		});

		const state = usePlayerStore.getState();
		expect(state.currentTrack?.id).toBe(2);
		expect(state.isPlaying).toBe(false);
		expect(state.currentTime).toBe(9);
		expect(state.progress).toBe(30);
		expect(state.queue).toHaveLength(2);
		// Next/previous/up-next work from the restored queue.
		usePlayerStore.setState({ currentTime: 1 });
		usePlayerStore.getState().previous();
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
	});
});
