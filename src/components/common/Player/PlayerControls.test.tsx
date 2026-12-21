import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { useFavoritesStore } from '@/features/favorites.store';
import { PlayerControls } from './PlayerControls';
import { usePlayerStore } from './player.store';

describe('PlayerControls', () => {
	beforeEach(() => {
		usePlayerStore.setState({
			currentTrack: null,
			isPlaying: false,
			currentTime: 15,
			duration: 30,
			progress: 50,
			isFullscreenOpen: false,
			queue: [],
			queueIndex: -1,
			currentEntryId: null,
			repeatMode: 'off'
		});
	});

	it('shows formatted current time and duration', () => {
		render(<PlayerControls />);

		expect(screen.getByText('0:15')).toBeInTheDocument();
		expect(screen.getByText('0:30')).toBeInTheDocument();
	});

	it('toggles playback when the control is clicked', async () => {
		const user = userEvent.setup();
		render(<PlayerControls />);
		const button = screen.getByRole('button', { name: 'Play' });

		await user.click(button);
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		await user.click(button);
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});
});

describe('PlayerControls queue transport', () => {
	const makeTrack = (id: number) => ({
		id,
		title: `Track ${id}`,
		artist: `Artist ${id}`,
		cover: `https://example.com/${id}.jpg`,
		previewUrl: `https://example.com/${id}.mp3`
	});

	beforeEach(() => {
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
			isFullscreenOpen: true,
			repeatMode: 'off'
		});
	});

	it('disables next at the end of the queue', () => {
		usePlayerStore.getState().playQueue([makeTrack(1)], 0);
		render(<PlayerControls />);

		expect(
			screen.getByRole('button', { name: 'Next track' })
		).toBeDisabled();
		expect(
			screen.getByRole('button', { name: 'Previous track' })
		).toBeEnabled();
	});

	it('advances and goes back with next and previous', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 0);
		render(<PlayerControls />);

		await user.click(screen.getByRole('button', { name: 'Next track' }));
		expect(usePlayerStore.getState().queueIndex).toBe(1);
		expect(
			screen.getByRole('button', { name: 'Next track' })
		).toBeDisabled();

		usePlayerStore.setState({ currentTime: 1 });
		await user.click(
			screen.getByRole('button', { name: 'Previous track' })
		);
		expect(usePlayerStore.getState().queueIndex).toBe(0);
	});
	it('centers the transport group with favorite and repeat+shuffle in equal side zones', () => {
		usePlayerStore.getState().playQueue([makeTrack(1), makeTrack(2)], 0);
		render(<PlayerControls />);

		// Equal 1fr side columns put the transport group on the
		// screen axis regardless of the side buttons.
		const row = screen.getByTestId('player-controls-row');
		expect(row).toHaveClass('grid', 'grid-cols-[1fr_auto_1fr]');

		const [leftZone, transport, rightZone] = Array.from(row.children);
		expect(leftZone).toContainElement(
			screen.getByRole('button', { name: 'Add Track 1 to favorites' })
		);
		expect(rightZone).toContainElement(
			screen.getByRole('button', { name: 'Repeat off' })
		);
		expect(rightZone).toContainElement(
			screen.getByRole('button', { name: 'Shuffle' })
		);
		// At 390px the row is 358px (inset-x-4): the 152px transport
		// group (44 + 4 + 56 + 4 + 44) leaves 103px side zones, so
		// the 44px + 44px repeat/shuffle group fits its zone and
		// the equal 1fr columns keep play exactly on the axis:
		// play center = 16 + 103 + 44 + 4 + 28 = 195 = 390 / 2.
		// At 360px the zones shrink to exactly 88px and play stays
		// centered (16 + 88 + 44 + 4 + 28 = 180 = 360 / 2) instead
		// of the right group forcing its column wider.
		expect(transport).toHaveClass('gap-1');
		for (const name of ['Previous track', 'Next track']) {
			expect(screen.getByRole('button', { name })).toHaveClass(
				'h-11',
				'w-11'
			);
		}
		for (const name of ['Repeat off', 'Shuffle']) {
			expect(screen.getByRole('button', { name })).toHaveClass(
				'h-11',
				'w-11'
			);
		}
		expect(
			screen.getByRole('button', { name: 'Add Track 1 to favorites' })
		).toHaveClass('h-11', 'w-11');
		for (const name of ['Previous track', 'Pause', 'Next track']) {
			expect(transport).toContainElement(
				screen.getByRole('button', { name })
			);
		}

		// No absolute positioning: ShuffleButton carries its own
		// `relative` class, which previously won over `absolute
		// right-0` and pushed the transport group off center.
		expect(
			screen.getByRole('button', { name: 'Shuffle' }).className
		).not.toContain('absolute');
		expect(
			screen.getByRole('button', { name: 'Repeat off' }).className
		).not.toContain('absolute');
		expect(
			screen.getByRole('button', { name: 'Add Track 1 to favorites' })
				.className
		).not.toContain('absolute');
	});

	it('enables next at the queue end under repeat and wraps', async () => {
		const user = userEvent.setup();
		usePlayerStore
			.getState()
			.playQueue([makeTrack(1), makeTrack(2)], 1);
		render(<PlayerControls />);

		const nextButton = screen.getByRole('button', { name: 'Next track' });
		expect(nextButton).toBeDisabled();

		// Repeat-all: next wraps to the first track.
		await user.click(screen.getByRole('button', { name: 'Repeat off' }));
		expect(nextButton).toBeEnabled();
		await user.click(nextButton);
		expect(usePlayerStore.getState().queueIndex).toBe(0);

		// Repeat-one: manual next still advances and wraps at the end.
		await user.click(screen.getByRole('button', { name: 'Repeat all' }));
		expect(usePlayerStore.getState().repeatMode).toBe('one');
		await user.click(nextButton);
		expect(usePlayerStore.getState().queueIndex).toBe(1);
		expect(nextButton).toBeEnabled();
		await user.click(nextButton);
		expect(usePlayerStore.getState().queueIndex).toBe(0);
	});

	it('favorites the current track from the fullscreen controls', async () => {
		const user = userEvent.setup();
		window.localStorage.clear();
		useFavoritesStore.setState({ favorites: [] });
		usePlayerStore.getState().playQueue([makeTrack(1), makeTrack(2)], 0);
		render(<PlayerControls />);

		await user.click(
			screen.getByRole('button', { name: 'Add Track 1 to favorites' })
		);
		expect(useFavoritesStore.getState().isFavorite(1)).toBe(true);
		// Favoriting does not disturb playback.
		expect(usePlayerStore.getState().currentTrack?.id).toBe(1);
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		await user.click(
			screen.getByRole('button', { name: 'Remove Track 1 from favorites' })
		);
		expect(useFavoritesStore.getState().isFavorite(1)).toBe(false);
	});
});
