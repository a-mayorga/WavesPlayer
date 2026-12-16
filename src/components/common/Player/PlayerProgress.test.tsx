import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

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

	it('renders a wave crest clipped to progress over a straight remainder line', () => {
		render(<PlayerProgress layout="stacked" />);

		const remaining = screen.getByTestId('waveform-remaining');
		const played = screen.getByTestId('waveform-played');
		const thumb = screen.getByTestId('waveform-thumb');
		// Remainder is a plain straight line, not bars.
		expect(remaining.children.length).toBe(0);
		// Played portion is an SVG crest silhouette with smooth curves.
		const paths = played.querySelectorAll('path');
		expect(paths.length).toBe(2);
		expect(paths[0].getAttribute('d')).toContain('C');
		expect(paths[0].getAttribute('d')).toContain('Z');
		// currentTime 6 of 30s = 20% played.
		expect((played as HTMLElement).style.clipPath).toContain('80%');
		expect(thumb.style.left).toBe('20%');
	});

	it('emphasizes the crest and thumb while scrubbing', () => {
		render(<PlayerProgress layout="stacked" />);
		const slider = screen.getByRole('slider', { name: 'Seek' });
		mockRect(slider);

		fireEvent.pointerDown(slider, {
			pointerId: 3,
			isPrimary: true,
			button: 0,
			clientX: 250
		});

		const thumb = screen.getByTestId('waveform-thumb');
		// Scrub preview at 15s of 30s = 50%, thumb scaled up.
		expect(thumb.style.left).toBe('50%');
		expect(thumb.style.transform).toContain('scale(1.3)');
		const crest = screen
			.getByTestId('waveform-played')
			.querySelector('g');
		expect(crest?.style.transform).toContain('scaleY(1.14)');
	});

	it('flows the crest while playing and settles to static on pause', () => {
		const callbacks: FrameRequestCallback[] = [];
		vi.stubGlobal(
			'requestAnimationFrame',
			vi.fn((callback: FrameRequestCallback) => {
				callbacks.push(callback);
				return callbacks.length;
			})
		);
		vi.stubGlobal('cancelAnimationFrame', vi.fn());

		render(<PlayerProgress layout="stacked" />);
		const fill = screen
			.getByTestId('waveform-played')
			.querySelector('path');
		const staticPath = fill?.getAttribute('d');
		expect(callbacks.length).toBeGreaterThan(0);

		// Drive ~0.6s of frames; depth eases in and humps travel, so
		// the path must differ from the static envelope.
		let now = performance.now();
		for (let i = 0; i < 12; i++) {
			now += 50;
			const callback = callbacks.shift();
			expect(callback).toBeDefined();
			act(() => callback?.(now));
		}
		expect(fill?.getAttribute('d')).not.toBe(staticPath);

		// Pausing settles depth back to 0: exact static envelope again,
		// and the loop stops scheduling frames.
		act(() => usePlayerStore.setState({ isPlaying: false }));
		for (let i = 0; i < 12 && callbacks.length > 0; i++) {
			now += 50;
			const callback = callbacks.shift();
			act(() => callback?.(now));
		}
		expect(fill?.getAttribute('d')).toBe(staticPath);
		expect(callbacks.length).toBe(0);
	});

	it('keeps a static crest with prefers-reduced-motion', () => {
		const raf = vi.fn(() => 1);
		vi.stubGlobal('requestAnimationFrame', raf);
		vi.stubGlobal('cancelAnimationFrame', vi.fn());
		vi.stubGlobal(
			'matchMedia',
			vi.fn(() => ({
				matches: true,
				media: '(prefers-reduced-motion: reduce)',
				addEventListener: vi.fn(),
				removeEventListener: vi.fn()
			}))
		);

		render(<PlayerProgress layout="stacked" />);
		expect(raf).not.toHaveBeenCalled();
		const fill = screen
			.getByTestId('waveform-played')
			.querySelector('path');
		expect(fill?.getAttribute('d')).toContain('C');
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
