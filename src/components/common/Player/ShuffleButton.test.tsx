import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayerControls } from './PlayerControls';
import { PlayerQueuePanel } from './PlayerQueue';
import { ShuffleButton } from './ShuffleButton';
import { usePlayerStore, type Track } from './player.store';

const makeTrack = (id: number): Track => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl: `https://example.com/${id}.mp3`
});

describe('ShuffleButton', () => {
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
			duration: 30,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false,
			repeatMode: 'off'
		});
	});

	it('toggles shuffle with aria-pressed and the gradient active state', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		render(<ShuffleButton />);

		const button = screen.getByRole('button', { name: 'Shuffle' });
		expect(button).toHaveAttribute('aria-pressed', 'false');
		expect(screen.queryByTestId('shuffle-active-dot')).not.toBeInTheDocument();

		await user.click(button);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);
		expect(button).toHaveAttribute('aria-pressed', 'true');
		const dot = screen.getByTestId('shuffle-active-dot');
		expect(dot.getAttribute('style')).toContain('var(--waves-gradient)');
		// The icon stroke uses the violet→blue gradient definition.
		expect(
			button
				.querySelector('svg.lucide-shuffle')
				?.getAttribute('stroke')
		).toMatch(/^url\(#shuffle-gradient-/);
		expect(
			button
				.querySelector('stop[offset="0%"]')
				?.getAttribute('style')
		).toContain('var(--waves-from)');
		expect(
			button
				.querySelector('stop[offset="100%"]')
				?.getAttribute('style')
		).toContain('var(--waves-to)');

		await user.click(button);
		expect(usePlayerStore.getState().isShuffleOn).toBe(false);
		expect(button).toHaveAttribute('aria-pressed', 'false');
		expect(screen.queryByTestId('shuffle-active-dot')).not.toBeInTheDocument();
	});

	it('is disabled with fewer than two queued tracks', () => {
		render(<ShuffleButton />);
		expect(screen.getByRole('button', { name: 'Shuffle' })).toBeDisabled();
	});

	it('appears in the fullscreen controls', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		render(<PlayerControls />);

		const button = screen.getByRole('button', { name: 'Shuffle' });
		expect(button).toHaveAttribute('aria-pressed', 'false');
		await user.click(button);
		expect(usePlayerStore.getState().isShuffleOn).toBe(true);
		expect(button).toHaveAttribute('aria-pressed', 'true');
		// Toggling does not disturb the current track.
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
	});

	it('appears in the Up next header and the panel shows the effective order', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue(
				[1, 2, 3, 4, 5, 6].map(id => makeTrack(id)),
				1
			);
		// Deterministic shuffle: effective order becomes 1, 2, 4, 5, 6, 3.
		usePlayerStore.getState().toggleShuffle(() => 0);

		render(
			<PlayerQueuePanel variant="desktop" open onClose={vi.fn()} />
		);

		const panel = screen.getByTestId('queue-panel');
		expect(
			within(panel).getByRole('button', { name: 'Shuffle' })
		).toHaveAttribute('aria-pressed', 'true');

		const rowLabels = within(panel)
			.getAllByRole('button', { name: /^(Now playing:|Play) Track/ })
			.map(row => row.getAttribute('aria-label'));
		expect(rowLabels).toEqual([
			'Play Track 1 by Artist 1',
			'Now playing: Track 2 by Artist 2',
			'Play Track 4 by Artist 4',
			'Play Track 5 by Artist 5',
			'Play Track 6 by Artist 6',
			'Play Track 3 by Artist 3'
		]);

		// Turning shuffle off from the header restores the panel order.
		await user.click(
			within(panel).getByRole('button', { name: 'Shuffle' })
		);
		expect(usePlayerStore.getState().isShuffleOn).toBe(false);
		const restoredLabels = within(panel)
			.getAllByRole('button', { name: /^(Now playing:|Play) Track/ })
			.map(row => row.getAttribute('aria-label'));
		expect(restoredLabels).toEqual([
			'Play Track 1 by Artist 1',
			'Now playing: Track 2 by Artist 2',
			'Play Track 3 by Artist 3',
			'Play Track 4 by Artist 4',
			'Play Track 5 by Artist 5',
			'Play Track 6 by Artist 6'
		]);
	});
});
