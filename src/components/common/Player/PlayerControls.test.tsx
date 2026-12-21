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
			currentEntryId: null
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
			isFullscreenOpen: true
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
	it('centers the transport group with favorite and shuffle in equal side zones', () => {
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
			screen.getByRole('button', { name: 'Shuffle' })
		);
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
			screen.getByRole('button', { name: 'Add Track 1 to favorites' })
				.className
		).not.toContain('absolute');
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
