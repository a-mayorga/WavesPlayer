import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayerControls } from './PlayerControls';
import { PlayerDesktop } from './PlayerDesktop';
import { PlayerQueuePanel } from './PlayerQueue';
import { RepeatButton } from './RepeatButton';
import { usePlayerStore, type Track } from './player.store';

const makeTrack = (id: number): Track => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl: `https://example.com/${id}.mp3`
});

describe('RepeatButton', () => {
	beforeAll(() => {
		// The desktop player's volume slider (Radix) needs it; jsdom
		// does not provide one.
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			}
		);
	});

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
			duration: 30,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false
		});
	});

	it('cycles off -> all -> one -> off with per-mode labels and states', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		render(<RepeatButton />);

		// Off: muted, not pressed, no dot or badge.
		let button = screen.getByRole('button', { name: 'Repeat off' });
		expect(button).toHaveAttribute('aria-pressed', 'false');
		expect(button.className).toContain('text-muted-foreground');
		expect(screen.queryByTestId('repeat-active-dot')).not.toBeInTheDocument();
		expect(screen.queryByTestId('repeat-one-badge')).not.toBeInTheDocument();

		// All: pressed, gradient icon and gradient dot like shuffle.
		await user.click(button);
		expect(usePlayerStore.getState().repeatMode).toBe('all');
		button = screen.getByRole('button', { name: 'Repeat all' });
		expect(button).toHaveAttribute('aria-pressed', 'true');
		expect(button.className).not.toContain('text-muted-foreground');
		const dot = screen.getByTestId('repeat-active-dot');
		expect(dot.getAttribute('style')).toContain('var(--waves-gradient)');
		expect(screen.queryByTestId('repeat-one-badge')).not.toBeInTheDocument();
		expect(
			button.querySelector('svg.lucide-repeat')?.getAttribute('stroke')
		).toMatch(/^url\(#repeat-gradient-/);
		expect(
			button.querySelector('stop[offset="0%"]')?.getAttribute('style')
		).toContain('var(--waves-from)');
		expect(
			button.querySelector('stop[offset="100%"]')?.getAttribute('style')
		).toContain('var(--waves-to)');

		// One: still pressed, gradient icon with a "1" badge instead
		// of the dot.
		await user.click(button);
		expect(usePlayerStore.getState().repeatMode).toBe('one');
		button = screen.getByRole('button', { name: 'Repeat one' });
		expect(button).toHaveAttribute('aria-pressed', 'true');
		const badge = screen.getByTestId('repeat-one-badge');
		expect(badge).toHaveTextContent('1');
		expect(badge.getAttribute('style')).toContain('var(--waves-gradient)');
		expect(screen.queryByTestId('repeat-active-dot')).not.toBeInTheDocument();
		expect(
			button.querySelector('svg.lucide-repeat')?.getAttribute('stroke')
		).toMatch(/^url\(#repeat-gradient-/);

		// Back to off.
		await user.click(button);
		expect(usePlayerStore.getState().repeatMode).toBe('off');
		button = screen.getByRole('button', { name: 'Repeat off' });
		expect(button).toHaveAttribute('aria-pressed', 'false');
		expect(screen.queryByTestId('repeat-active-dot')).not.toBeInTheDocument();
		expect(screen.queryByTestId('repeat-one-badge')).not.toBeInTheDocument();
		// Cycling never disturbed playback.
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
		expect(usePlayerStore.getState().isPlaying).toBe(true);
	});

	it('is disabled with an empty queue but enabled for a single track', () => {
		const { rerender } = render(<RepeatButton />);
		expect(screen.getByRole('button', { name: 'Repeat off' })).toBeDisabled();

		usePlayerStore.getState().playQueue([makeTrack(1)], 0);
		rerender(<RepeatButton />);
		expect(screen.getByRole('button', { name: 'Repeat off' })).toBeEnabled();
	});

	it('appears beside shuffle in the fullscreen controls right zone', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		render(<PlayerControls />);

		const row = screen.getByTestId('player-controls-row');
		const rightZone = Array.from(row.children)[2];
		const repeat = screen.getByRole('button', { name: 'Repeat off' });
		const shuffle = screen.getByRole('button', { name: 'Shuffle' });
		expect(rightZone).toContainElement(repeat);
		expect(rightZone).toContainElement(shuffle);
		// Repeat sits immediately left of shuffle, both 44px targets.
		expect(
			repeat.compareDocumentPosition(shuffle) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(repeat).toHaveClass('h-11', 'w-11');
		expect(shuffle).toHaveClass('h-11', 'w-11');

		await user.click(repeat);
		expect(usePlayerStore.getState().repeatMode).toBe('all');
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
	});

	it('appears beside shuffle in the desktop player', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 1);
		render(<PlayerDesktop />);

		// At the queue end with repeat off, next is disabled...
		expect(screen.getByRole('button', { name: 'Next track' })).toBeDisabled();
		const repeat = screen.getByRole('button', { name: 'Repeat off' });
		expect(screen.getByRole('button', { name: 'Shuffle' })).toBeInTheDocument();

		// ...and repeat-all enables it again so it can wrap.
		await user.click(repeat);
		expect(usePlayerStore.getState().repeatMode).toBe('all');
		expect(screen.getByRole('button', { name: 'Next track' })).toBeEnabled();
		await user.click(screen.getByRole('button', { name: 'Next track' }));
		expect(usePlayerStore.getState().queueIndex).toBe(0);
	});

	it('appears in the Up next header beside shuffle', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2), makeTrack(3)], 0);
		render(
			<PlayerQueuePanel variant="desktop" open onClose={vi.fn()} />
		);

		const panel = screen.getByTestId('queue-panel');
		const repeat = within(panel).getByRole('button', {
			name: 'Repeat off'
		});
		expect(
			within(panel).getByRole('button', { name: 'Shuffle' })
		).toBeInTheDocument();

		await user.click(repeat);
		expect(usePlayerStore.getState().repeatMode).toBe('all');
		expect(
			within(panel).getByRole('button', { name: 'Repeat all' })
		).toHaveAttribute('aria-pressed', 'true');
	});
});
