import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayerQueuePanel } from './PlayerQueue';
import { usePlayerStore, type Track } from './player.store';

const makeTrack = (id: number): Track => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl: `https://example.com/${id}.mp3`
});

describe('PlayerQueuePanel', () => {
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

	it('shows the queue with the current track highlighted', () => {
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 1);

		render(
			<PlayerQueuePanel variant="desktop" open onClose={vi.fn()} />
		);

		expect(screen.getByText('Up next')).toBeInTheDocument();
		expect(screen.getByText('2 of 3')).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: /Now playing: Track 2/ })
		).toHaveAttribute('aria-current', 'true');
		expect(
			screen.getByRole('button', { name: 'Play Track 3 by Artist 3' })
		).toBeInTheDocument();
	});

	it('jumps to a tapped track and closes on mobile', async () => {
		const user = userEvent.setup();
		const onClose = vi.fn();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		usePlayerStore.getState().pause();

		render(<PlayerQueuePanel variant="mobile" open onClose={onClose} />);

		await user.click(
			screen.getByRole('button', { name: 'Play Track 3 by Artist 3' })
		);

		expect(usePlayerStore.getState()).toMatchObject({
			queueIndex: 2,
			isPlaying: true
		});
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('removes a track from the queue', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);

		render(
			<PlayerQueuePanel variant="desktop" open onClose={vi.fn()} />
		);

		await user.click(
			screen.getByRole('button', {
				name: 'Remove Track 2 from queue'
			})
		);

		expect(usePlayerStore.getState().queue).toHaveLength(1);
		expect(
			screen.getByText(/Nothing else queued/)
		).toBeInTheDocument();
	});

	it('shows an empty state when nothing is queued', () => {
		render(
			<PlayerQueuePanel variant="mobile" open onClose={vi.fn()} />
		);
		expect(screen.getByText(/The queue is empty/)).toBeInTheDocument();
	});

	it('ignores the trailing click of the opening tap on the backdrop', () => {
		// Regression: the mobile toggle opens on pointer-up, the
		// backdrop mounts under the finger, and the same tap's click
		// lands on it — closing the panel instantly (reported when
		// opening Up next while playing from Favorites).
		const onClose = vi.fn();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);

		render(<PlayerQueuePanel variant="mobile" open onClose={onClose} />);

		fireEvent.click(screen.getByTestId('queue-backdrop'));
		expect(onClose).not.toHaveBeenCalled();
		expect(screen.getByTestId('queue-panel')).toBeInTheDocument();
	});

	it('closes on a backdrop click after the opening guard window', () => {
		const onClose = vi.fn();
		const nowSpy = vi.spyOn(performance, 'now');
		nowSpy.mockReturnValue(1_000);
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);

		render(<PlayerQueuePanel variant="mobile" open onClose={onClose} />);

		nowSpy.mockReturnValue(1_000 + 500);
		fireEvent.click(screen.getByTestId('queue-backdrop'));
		expect(onClose).toHaveBeenCalledTimes(1);
		nowSpy.mockRestore();
	});

	it('renders nothing when closed', () => {
		render(
			<PlayerQueuePanel variant="mobile" open={false} onClose={vi.fn()} />
		);
		expect(screen.queryByTestId('queue-panel')).not.toBeInTheDocument();
	});
});
