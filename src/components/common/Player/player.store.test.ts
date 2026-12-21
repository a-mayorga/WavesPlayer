import { beforeEach, describe, expect, it } from 'vitest';

import {
	nextRepeatMode,
	selectHasNext,
	shuffleEntries,
	usePlayerStore,
	type Track
} from './player.store';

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
			currentEntryId: null,
			repeatMode: 'off'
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
describe('usePlayerStore shuffle', () => {
	/** Deterministic RNG: always picks index 0 in Fisher-Yates. */
	const zeroRandom = () => 0;
	/** Deterministic seeded RNG for permutation checks. */
	const seededRandom = (seed: number) => {
		let value = seed;
		return () => {
			value = (value * 1103515245 + 12345) % 2147483648;
			return value / 2147483648;
		};
	};
	const queueIds = () =>
		usePlayerStore.getState().queue.map(entry => entry.track.id);
	const originalIds = () =>
		usePlayerStore.getState().originalQueue.map(entry => entry.track.id);

	beforeEach(() => {
		usePlayerStore.setState({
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
			repeatMode: 'off'
		});
	});

	it('shuffleEntries returns a permutation and leaves the input untouched', () => {
		const entries = [1, 2, 3, 4, 5, 6, 7, 8];
		const shuffled = shuffleEntries(entries, seededRandom(42));

		expect([...shuffled].sort((a, b) => a - b)).toEqual(entries);
		expect(entries).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
		expect(shuffleEntries(entries, zeroRandom)).toEqual([
			2, 3, 4, 5, 6, 7, 8, 1
		]);
	});

	it('enabling shuffle keeps the current track playing and shuffles only the rest', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4, 5, 6].map(id => makeTrack(id)),
				1
			);
		usePlayerStore.setState({ currentTime: 11, duration: 30, progress: 36 });
		const currentEntryId = usePlayerStore.getState().currentEntryId;

		usePlayerStore.getState().toggleShuffle(zeroRandom);

		const state = usePlayerStore.getState();
		expect(state.isShuffleOn).toBe(true);
		// Played entry and current entry stay in place; the remaining
		// [3, 4, 5, 6] is Fisher-Yates shuffled with the zero RNG.
		expect(queueIds()).toEqual([1, 2, 4, 5, 6, 3]);
		expect(originalIds()).toEqual([1, 2, 3, 4, 5, 6]);
		// Playback is uninterrupted.
		expect(state).toMatchObject({
			queueIndex: 1,
			currentEntryId,
			isPlaying: true,
			currentTime: 11,
			progress: 36,
			seekRequest: null
		});
		expect(state.currentTrack?.id).toBe(2);
	});

	it('next, autoplay and error-skip follow the shuffled order', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4, 5, 6].map(id => makeTrack(id)),
				1
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(queueIds()).toEqual([1, 2, 4, 5, 6, 3]);

		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(4);

		expect(usePlayerStore.getState().handleTrackEnded()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(5);

		expect(usePlayerStore.getState().handlePlaybackError()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(6);

		// Previous (within 3s) walks back through the shuffled order.
		usePlayerStore.setState({ currentTime: 1 });
		usePlayerStore.getState().previous();
		expect(usePlayerStore.getState().currentTrack?.id).toBe(5);
	});

	it('disabling shuffle restores the original order and current position', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4, 5, 6].map(id => makeTrack(id)),
				1
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		usePlayerStore.getState().next(); // shuffled: now on track 4
		expect(usePlayerStore.getState().currentTrack?.id).toBe(4);
		usePlayerStore.setState({ currentTime: 7 });

		usePlayerStore.getState().toggleShuffle();

		const state = usePlayerStore.getState();
		expect(state.isShuffleOn).toBe(false);
		expect(queueIds()).toEqual([1, 2, 3, 4, 5, 6]);
		// Track 4 is back at its original index and keeps playing.
		expect(state).toMatchObject({
			queueIndex: 3,
			isPlaying: true,
			currentTime: 7
		});
		// Playback continues in original order from there.
		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(5);
	});

	it('re-enabling shuffle reshuffles the remaining queue', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4].map(id => makeTrack(id)),
				0
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(queueIds()).toEqual([1, 3, 4, 2]);

		usePlayerStore.getState().toggleShuffle();
		expect(queueIds()).toEqual([1, 2, 3, 4]);

		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(queueIds()).toEqual([1, 3, 4, 2]);
		expect(originalIds()).toEqual([1, 2, 3, 4]);
	});

	it('jump and remove stay coherent while shuffled', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4, 5, 6].map(id => makeTrack(id)),
				1
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(queueIds()).toEqual([1, 2, 4, 5, 6, 3]);

		// Jump uses the effective (displayed) index.
		usePlayerStore.getState().jumpTo(4);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(6);

		// Removing a non-current entry removes it from both orders.
		usePlayerStore.getState().removeFromQueue(5); // track 3
		expect(queueIds()).toEqual([1, 2, 4, 5, 6]);
		expect(originalIds()).toEqual([1, 2, 4, 5, 6]);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(6);

		// Removing the current entry loads its effective successor
		// (the new last entry here) and keeps shuffle on.
		usePlayerStore.getState().removeFromQueue(4); // track 6
		expect(usePlayerStore.getState().currentTrack?.id).toBe(5);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);
		expect(originalIds()).toEqual([1, 2, 4, 5]);

		usePlayerStore.getState().toggleShuffle();
		expect(queueIds()).toEqual([1, 2, 4, 5]);
		expect(usePlayerStore.getState().queueIndex).toBe(3);
	});

	it('addToQueue while shuffled appends to the end of both orders', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4].map(id => makeTrack(id)),
				0
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(queueIds()).toEqual([1, 3, 4, 2]);

		usePlayerStore.getState().addToQueue(makeTrack(9));
		expect(queueIds()).toEqual([1, 3, 4, 2, 9]);
		expect(originalIds()).toEqual([1, 2, 3, 4, 9]);

		usePlayerStore.getState().toggleShuffle();
		expect(queueIds()).toEqual([1, 2, 3, 4, 9]);
	});

	it('starting a new queue resets shuffle off', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4].map(id => makeTrack(id)),
				0
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);

		// New queue from search / favorites / chart.
		usePlayerStore
			.getState()
			.playQueue([makeTrack(10), makeTrack(11)], 0);
		expect(usePlayerStore.getState().isShuffleOn).toBe(false);
		expect(queueIds()).toEqual([10, 11]);
		expect(originalIds()).toEqual([10, 11]);

		usePlayerStore.getState().toggleShuffle(zeroRandom);
		usePlayerStore.getState().setTrack(makeTrack(12));
		expect(usePlayerStore.getState().isShuffleOn).toBe(false);
		expect(queueIds()).toEqual([12]);

		usePlayerStore.getState().addToQueue(makeTrack(13));
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);
		usePlayerStore.getState().clearQueue();
		expect(usePlayerStore.getState()).toMatchObject({
			isShuffleOn: false,
			queue: [],
			originalQueue: []
		});
	});

	it('toggling with nothing queued is a no-op', () => {
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(usePlayerStore.getState().isShuffleOn).toBe(false);
	});

	it('enabling shuffle at the last entry keeps order until unshuffled', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3].map(id => makeTrack(id)),
				2
			);
		usePlayerStore.getState().toggleShuffle(zeroRandom);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);
		expect(queueIds()).toEqual([1, 2, 3]);
		expect(usePlayerStore.getState().next()).toBe(false);

		usePlayerStore.getState().toggleShuffle();
		expect(queueIds()).toEqual([1, 2, 3]);
		expect(usePlayerStore.getState().queueIndex).toBe(2);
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
			isFullscreenOpen: false,
			repeatMode: 'off'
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
			isFullscreenOpen: false,
			repeatMode: 'off'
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

describe('usePlayerStore repeat', () => {
	const queueIds = () =>
		usePlayerStore.getState().queue.map(entry => entry.track.id);

	beforeEach(() => {
		usePlayerStore.setState({
			currentTrack: null,
			queue: [],
			originalQueue: [],
			isShuffleOn: false,
			repeatMode: 'off',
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

	it('cycles off -> all -> one -> off', () => {
		expect(nextRepeatMode('off')).toBe('all');
		expect(nextRepeatMode('all')).toBe('one');
		expect(nextRepeatMode('one')).toBe('off');

		const { cycleRepeatMode } = usePlayerStore.getState();
		cycleRepeatMode();
		expect(usePlayerStore.getState().repeatMode).toBe('all');
		cycleRepeatMode();
		expect(usePlayerStore.getState().repeatMode).toBe('one');
		cycleRepeatMode();
		expect(usePlayerStore.getState().repeatMode).toBe('off');
	});

	it('repeat-all wraps autoplay and manual next to the queue start', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 2);
		usePlayerStore.getState().setRepeatMode('all');

		expect(usePlayerStore.getState().handleTrackEnded()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: true,
			currentTime: 0
		});
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);

		// Manual next at the end wraps too, preserving pause.
		usePlayerStore.getState().jumpTo(2);
		usePlayerStore.getState().pause();
		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: false
		});
	});

	it('repeat-all wraps in shuffled order without reshuffling', () => {
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4, 5, 6].map(id => makeTrack(id)),
				1
			);
		// Deterministic shuffle: effective order becomes 1, 2, 4, 5, 6, 3.
		usePlayerStore.getState().toggleShuffle(() => 0);
		usePlayerStore.getState().setRepeatMode('all');
		expect(queueIds()).toEqual([1, 2, 4, 5, 6, 3]);

		usePlayerStore.getState().jumpTo(5); // track 3, end of shuffled order
		expect(usePlayerStore.getState().handleTrackEnded()).toBe(true);
		// Wraps to the start of the same shuffled sequence.
		expect(usePlayerStore.getState().queueIndex).toBe(0);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
		expect(queueIds()).toEqual([1, 2, 4, 5, 6, 3]);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);

		// And playback continues through that same order again.
		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(2);
		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(4);
	});

	it('repeat-one restarts the same track when it ends or is scrubbed to the end', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);
		usePlayerStore.getState().setRepeatMode('one');
		const entryId = usePlayerStore.getState().currentEntryId;
		usePlayerStore.setState({ currentTime: 29, duration: 30, progress: 96 });

		expect(usePlayerStore.getState().handleTrackEnded()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			currentEntryId: entryId,
			isPlaying: true,
			currentTime: 0,
			progress: 0,
			seekRequest: { time: 0 }
		});

		// Scrubbing to the exact end while playing restarts it too.
		usePlayerStore.setState({ currentTime: 20, duration: 30 });
		usePlayerStore.getState().seekTo(30);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: true,
			currentTime: 0,
			seekRequest: { time: 0 }
		});

		// Scrubbing to the end while paused stays a deliberate stop.
		usePlayerStore.getState().pause();
		usePlayerStore.setState({ currentTime: 20, duration: 30 });
		usePlayerStore.getState().seekTo(30);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: false,
			currentTime: 30
		});
	});

	it('manual next overrides repeat-one and wraps at the queue end', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		usePlayerStore.getState().setRepeatMode('one');

		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(2);

		usePlayerStore.getState().jumpTo(2);
		expect(selectHasNext(usePlayerStore.getState())).toBe(true);
		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: true
		});
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
	});

	it('a single track repeats under all and one, and manual next restarts it', () => {
		usePlayerStore.getState().playQueue([makeTrack(1)], 0);
		expect(selectHasNext(usePlayerStore.getState())).toBe(false);
		expect(usePlayerStore.getState().next()).toBe(false);

		usePlayerStore.getState().setRepeatMode('all');
		expect(selectHasNext(usePlayerStore.getState())).toBe(true);
		usePlayerStore.setState({ currentTime: 29, duration: 30 });
		expect(usePlayerStore.getState().handleTrackEnded()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			isPlaying: true,
			currentTime: 0,
			seekRequest: { time: 0 }
		});

		usePlayerStore.getState().setRepeatMode('one');
		usePlayerStore.setState({ currentTime: 12, duration: 30 });
		expect(usePlayerStore.getState().next()).toBe(true);
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			currentTime: 0,
			seekRequest: { time: 0 }
		});
	});

	it('error-skip overrides repeat-one and never restarts a broken entry', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		usePlayerStore.getState().setRepeatMode('one');

		// Mid-queue: a broken preview skips forward instead of repeating.
		expect(usePlayerStore.getState().handlePlaybackError()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(2);

		// At the end of a multi-entry queue it wraps like manual next;
		// the audio engine cap bounds a queue of broken previews.
		usePlayerStore.getState().jumpTo(2);
		expect(usePlayerStore.getState().handlePlaybackError()).toBe(true);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);

		// A single broken entry has nowhere to skip to under either
		// repeat mode, so it stops instead of retrying itself.
		usePlayerStore.getState().playQueue([makeTrack(9)], 0);
		usePlayerStore.getState().setRepeatMode('one');
		expect(usePlayerStore.getState().handlePlaybackError()).toBe(false);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(9);
		usePlayerStore.getState().setRepeatMode('all');
		expect(usePlayerStore.getState().handlePlaybackError()).toBe(false);
	});

	it('previous never wraps, even under repeat-all', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);
		usePlayerStore.getState().setRepeatMode('all');
		usePlayerStore.setState({ currentTime: 1, duration: 30 });

		usePlayerStore.getState().previous();
		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 0,
			currentTime: 0,
			seekRequest: { time: 0 }
		});
	});

	it('keeps the repeat mode across new queues, clear and session restore', () => {
		usePlayerStore.getState().setRepeatMode('one');

		// New queue from search / favorites / chart: shuffle resets,
		// repeat (a preference) does not.
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);
		expect(usePlayerStore.getState().repeatMode).toBe('one');

		usePlayerStore.getState().setTrack(makeTrack(3));
		expect(usePlayerStore.getState().repeatMode).toBe('one');

		usePlayerStore.getState().clearQueue();
		expect(usePlayerStore.getState().repeatMode).toBe('one');

		usePlayerStore.getState().restoreSession({
			version: 1,
			savedAt: Date.now(),
			queue: [makeTrack(4), makeTrack(5)],
			queueIndex: 0,
			position: 0,
			duration: 30
		});
		expect(usePlayerStore.getState().repeatMode).toBe('one');
	});
});
