import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	loadPlayerSession,
	loadRepeatMode,
	savePlayerSession,
	saveRepeatMode,
	type PlayerSession
} from '@/components/common/Player/playerSession';
import { usePlayerStore } from '@/components/common/Player/player.store';
import { getTrackById } from '@/services/deezer';
import { usePlayerSession } from './usePlayerSession';

vi.mock('@/services/deezer', () => ({
	getTrackById: vi.fn()
}));

const mockedGetTrackById = vi.mocked(getTrackById);

const makeSession = (savedAt = Date.now()): PlayerSession => ({
	version: 1,
	savedAt,
	queue: [
		{
			id: 1,
			title: 'Enjoy the Silence',
			artist: 'Depeche Mode',
			cover: 'https://example.com/1.jpg',
			previewUrl: 'https://example.com/old-1.mp3',
			duration: 30
		},
		{
			id: 2,
			title: 'Krieger',
			artist: 'And One',
			cover: 'https://example.com/2.jpg',
			previewUrl: 'https://example.com/old-2.mp3'
		}
	],
	queueIndex: 1,
	position: 9,
	duration: 30
});

function resetStore() {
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
}

describe('usePlayerSession', () => {
	beforeEach(() => {
		window.localStorage.clear();
		resetStore();
		mockedGetTrackById.mockReset();
	});

	it('restores the last session paused at the saved position with its queue', () => {
		savePlayerSession(makeSession());
		renderHook(() => usePlayerSession());

		const state = usePlayerStore.getState();
		expect(state.currentTrack?.title).toBe('Krieger');
		expect(state.isPlaying).toBe(false);
		expect(state.currentTime).toBe(9);
		expect(state.queue).toHaveLength(2);
		expect(state.queueIndex).toBe(1);
		expect(state.seekRequest).toMatchObject({ time: 9 });
		// Fresh session: no preview refresh needed.
		expect(mockedGetTrackById).not.toHaveBeenCalled();
	});

	it('does nothing without a saved session', () => {
		renderHook(() => usePlayerSession());
		expect(usePlayerStore.getState().currentTrack).toBeNull();
	});

	it('refreshes stale preview URLs in the background', async () => {
		savePlayerSession(makeSession(Date.now() - 2 * 60 * 60 * 1000));
		mockedGetTrackById.mockImplementation(async (id: number) =>
			({
				id,
				preview: `https://example.com/fresh-${id}.mp3`
			}) as Awaited<ReturnType<typeof getTrackById>>
		);

		renderHook(() => usePlayerSession());

		await waitFor(() => {
			expect(usePlayerStore.getState().currentTrack?.previewUrl).toBe(
				'https://example.com/fresh-2.mp3'
			);
		});
		expect(usePlayerStore.getState().queue[0].track.previewUrl).toBe(
			'https://example.com/fresh-1.mp3'
		);
		// Position and pause survive the refresh.
		expect(usePlayerStore.getState().currentTime).toBe(9);
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});

	it('persists playback changes and clears when the queue empties', () => {
		renderHook(() => usePlayerSession());

		act(() => {
			usePlayerStore.getState().playQueue(makeSession().queue, 0);
		});
		expect(loadPlayerSession()?.queue).toHaveLength(2);
		expect(loadPlayerSession()?.queueIndex).toBe(0);

		act(() => {
			usePlayerStore.getState().pause();
			usePlayerStore.getState().seekTo(14);
		});
		expect(loadPlayerSession()?.position).toBe(14);

		act(() => {
			usePlayerStore.getState().clearQueue();
		});
		expect(loadPlayerSession()).toBeNull();
	});

	it('restores the repeat preference even without a saved session', () => {
		saveRepeatMode('one');
		renderHook(() => usePlayerSession());

		expect(usePlayerStore.getState().repeatMode).toBe('one');
		expect(usePlayerStore.getState().currentTrack).toBeNull();
	});

	it('persists repeat changes and keeps them when the queue empties', () => {
		renderHook(() => usePlayerSession());

		act(() => {
			usePlayerStore.getState().playQueue(makeSession().queue, 0);
			usePlayerStore.getState().cycleRepeatMode();
		});
		expect(loadRepeatMode()).toBe('all');

		act(() => {
			usePlayerStore.getState().cycleRepeatMode();
		});
		expect(loadRepeatMode()).toBe('one');

		// Emptying the queue clears the session, not the preference.
		act(() => {
			usePlayerStore.getState().clearQueue();
		});
		expect(loadPlayerSession()).toBeNull();
		expect(loadRepeatMode()).toBe('one');
		expect(usePlayerStore.getState().repeatMode).toBe('one');
	});

	it('flushes the position on pagehide', () => {
		renderHook(() => usePlayerSession());
		act(() => {
			usePlayerStore.getState().playQueue(makeSession().queue, 0);
			usePlayerStore.setState({ currentTime: 21 });
		});

		act(() => {
			window.dispatchEvent(new Event('pagehide'));
		});

		expect(loadPlayerSession()?.position).toBe(21);
	});
});
