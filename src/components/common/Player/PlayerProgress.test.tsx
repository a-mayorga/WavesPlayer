import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayerProgress } from './PlayerProgress';
import { timeFromPointer } from '@/utils/seek';
import { usePlayerStore, type Track } from './player.store';

const track: Track = {
	title: 'Midnight City',
	artist: 'M83',
	cover: 'https://example.com/cover.jpg',
	previewUrl: 'https://example.com/preview.mp3'
};

function mockRect(element: HTMLElement) {
	vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
		left: 100,
		right: 400,
		width: 300,
		top: 0,
		bottom: 44,
		height: 44,
		x: 100,
		y: 0,
		toJSON: () => ({})
	} as DOMRect);
}

describe('PlayerProgress scrubbing', () => {
	beforeEach(() => {
		usePlayerStore.setState({
			currentTrack: track,
			isPlaying: true,
			currentTime: 6,
			duration: 30,
			progress: 20,
			seekRequest: null,
			isFullscreenOpen: true,
			queue: [],
			queueIndex: -1,
			currentEntryId: null
		});
	});

	it('maps pointer position to clamped seek time', () => {
		const rect = { left: 100, width: 300 };
		expect(timeFromPointer(100, rect, 30)).toBe(0);
		expect(timeFromPointer(250, rect, 30)).toBe(15);
		expect(timeFromPointer(999, rect, 30)).toBe(30);
		expect(timeFromPointer(0, rect, 30)).toBe(0);
		expect(timeFromPointer(250, rect, 0)).toBe(0);
	});

	it('previews while dragging and commits the seek on release', () => {
		render(<PlayerProgress layout="stacked" />);
		const slider = screen.getByRole('slider', { name: 'Seek' });
		mockRect(slider);

		fireEvent.pointerDown(slider, {
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientX: 190
		});
		expect(screen.getByText('0:09')).toBeInTheDocument();
		expect(usePlayerStore.getState().seekRequest).toBeNull();

		// A timeupdate arriving mid-scrub must not fight the preview.
		usePlayerStore.getState().setTime(7, 30);
		fireEvent.pointerMove(slider, {
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientX: 310
		});
		expect(screen.getByText('0:21')).toBeInTheDocument();
		expect(slider).toHaveAttribute('aria-valuetext', '0:21 of 0:30');

		fireEvent.pointerUp(slider, {
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientX: 310
		});
		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 21,
			progress: 70,
			isPlaying: true,
			seekRequest: { time: 21 }
		});
	});

	it('seeks immediately on tap and preserves paused state', () => {
		usePlayerStore.setState({ isPlaying: false });
		render(<PlayerProgress layout="inline" />);
		const slider = screen.getByRole('slider', { name: 'Seek' });
		mockRect(slider);

		fireEvent.pointerDown(slider, {
			pointerId: 2,
			isPrimary: true,
			button: 0,
			clientX: 400
		});
		fireEvent.pointerUp(slider, {
			pointerId: 2,
			isPrimary: true,
			button: 0,
			clientX: 400
		});

		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 30,
			progress: 100,
			isPlaying: false,
			seekRequest: { time: 30 }
		});
	});

	it('supports keyboard seeking with arrows, Home, and End', () => {
		render(<PlayerProgress layout="stacked" />);
		const slider = screen.getByRole('slider', { name: 'Seek' });
		slider.focus();

		fireEvent.keyDown(slider, { key: 'ArrowRight' });
		expect(usePlayerStore.getState().currentTime).toBe(11);

		fireEvent.keyDown(slider, { key: 'ArrowLeft', shiftKey: true });
		expect(usePlayerStore.getState().currentTime).toBe(1);

		fireEvent.keyDown(slider, { key: 'End' });
		expect(usePlayerStore.getState()).toMatchObject({
			currentTime: 30,
			isPlaying: false
		});

		fireEvent.keyDown(slider, { key: 'Home' });
		expect(usePlayerStore.getState().currentTime).toBe(0);
	});

	it('renders waveform bars with the played portion clipped to progress', () => {
		render(<PlayerProgress layout="stacked" />);

		const remaining = screen.getByTestId('waveform-remaining');
		const played = screen.getByTestId('waveform-played');
		expect(remaining.children.length).toBeGreaterThan(20);
		expect(played.children.length).toBe(remaining.children.length);
		// currentTime 6 of 30s = 20% played.
		expect(played.style.clipPath).toContain('80%');
	});

	it('emphasizes bars near the playhead while scrubbing', () => {
		render(<PlayerProgress layout="stacked" />);
		const slider = screen.getByRole('slider', { name: 'Seek' });
		mockRect(slider);

		fireEvent.pointerDown(slider, {
			pointerId: 3,
			isPrimary: true,
			button: 0,
			clientX: 250
		});

		const played = screen.getByTestId('waveform-played');
		const transforms = Array.from(played.children).map(
			child => (child as HTMLElement).style.transform
		);
		expect(
			transforms.some(transform => {
				const match = /scaleY\(([\d.]+)\)/.exec(transform);
				return match ? Number(match[1]) > 1.1 : false;
			})
		).toBe(true);
	});

	it('is disabled without a track or known duration', () => {
		usePlayerStore.setState({ currentTrack: null, duration: 0 });
		render(<PlayerProgress layout="stacked" />);
		const slider = screen.getByRole('slider', { name: 'Seek' });

		expect(slider).toHaveAttribute('aria-disabled', 'true');
		expect(slider).toHaveAttribute('tabindex', '-1');
		fireEvent.keyDown(slider, { key: 'ArrowRight' });
		expect(usePlayerStore.getState().seekRequest).toBeNull();
	});
});
