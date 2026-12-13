import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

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
			isFullscreenOpen: false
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
		const button = screen.getByRole('button');

		await user.click(button);
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		await user.click(button);
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});
});
