import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePlayerStore } from '@/components/common/Player/player.store';
import Home from './Home';

const deezerTrack = (id: number, preview = `https://example.com/${id}.mp3`) => ({
	id,
	title: `Track ${id}`,
	preview,
	duration: 30,
	artist: { name: `Artist ${id}` },
	album: { title: `Album ${id}`, cover_medium: `https://example.com/${id}.jpg` }
});

vi.mock('@/hooks/useSearchTracks', () => ({
	useSearchTracks: () => ({
		data: [deezerTrack(1), deezerTrack(2, ''), deezerTrack(3)],
		isLoading: false
	})
}));

describe('Home queue actions', () => {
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

	it('queues the playable results when a track is tapped', async () => {
		const user = userEvent.setup();
		render(<Home />);

		await user.click(
			screen.getByRole('button', { name: 'Play Track 3 by Artist 3' })
		);

		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 3]);
		expect(state.queueIndex).toBe(1);
		expect(state.currentTrack?.id).toBe(3);
		expect(state.isPlaying).toBe(true);
	});

	it('disables results without a preview', () => {
		render(<Home />);
		expect(
			screen.getByRole('button', { name: 'Play Track 2 by Artist 2' })
		).toBeDisabled();
		expect(
			screen.queryByRole('button', { name: 'Add Track 2 to queue' })
		).not.toBeInTheDocument();
	});

	it('adds to the queue without interrupting playback', async () => {
		const user = userEvent.setup();
		render(<Home />);

		await user.click(
			screen.getByRole('button', { name: 'Play Track 1 by Artist 1' })
		);
		usePlayerStore.setState({ currentTime: 9 });

		await user.click(
			screen.getByRole('button', { name: 'Add Track 3 to queue' })
		);

		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 3, 3]);
		expect(state.queueIndex).toBe(0);
		expect(state.currentTime).toBe(9);
		expect(
			screen.getByRole('button', { name: 'Track 3 added to queue' })
		).toBeInTheDocument();
	});
});
