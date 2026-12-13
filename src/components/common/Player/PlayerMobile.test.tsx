import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayerMobile } from './PlayerMobile';
import { usePlayerStore, type Track } from './player.store';

const track: Track = {
	title: 'Midnight City',
	artist: 'M83',
	cover: 'https://example.com/cover.jpg',
	previewUrl: 'https://example.com/preview.mp3'
};

function setViewport(width = 390, height = 844) {
	Object.defineProperty(window, 'innerWidth', {
		configurable: true,
		value: width
	});
	Object.defineProperty(window, 'innerHeight', {
		configurable: true,
		value: height
	});
}

function mockReducedMotion(matches = true) {
	vi.stubGlobal(
		'matchMedia',
		vi.fn().mockImplementation((query: string) => ({
			matches,
			media: query,
			onchange: null,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			addListener: vi.fn(),
			removeListener: vi.fn(),
			dispatchEvent: vi.fn()
		}))
	);
}

describe('PlayerMobile', () => {
	beforeEach(() => {
		setViewport();
		mockReducedMotion(true);
		usePlayerStore.setState({
			currentTrack: track,
			isPlaying: true,
			currentTime: 15,
			duration: 30,
			progress: 50,
			isFullscreenOpen: false
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		document.body.style.overflow = '';
	});

	it('renders one shared cover element and opens on tap', () => {
		render(<PlayerMobile />);

		expect(screen.getAllByAltText('Midnight City cover')).toHaveLength(1);
		expect(screen.getByTestId('mobile-player')).toHaveAttribute(
			'data-expansion',
			'0.000'
		);

		const player = screen.getByTestId('mobile-player');
		fireEvent.pointerDown(player, {
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 800
		});
		fireEvent.pointerUp(player, {
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 800
		});

		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);
		expect(player).toHaveAttribute('data-expansion', '1.000');
		expect(screen.getAllByAltText('Midnight City cover')).toHaveLength(1);
	});

	it('tracks expansion continuously while dragging up', () => {
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		fireEvent.pointerDown(player, {
			pointerId: 2,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 800
		});
		fireEvent.pointerMove(player, {
			pointerId: 2,
			isPrimary: true,
			clientX: 120,
			clientY: 412
		});

		// 388px of the 776px travel distance is exactly halfway.
		expect(player).toHaveAttribute('data-expansion', '0.500');
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);

		fireEvent.pointerUp(player, {
			pointerId: 2,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 412
		});
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);
	});

	it('collapses when dragged down from fullscreen', () => {
		usePlayerStore.setState({ isFullscreenOpen: true });
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');
		expect(player).toHaveAttribute('data-expansion', '1.000');

		fireEvent.pointerDown(player, {
			pointerId: 3,
			isPrimary: true,
			button: 0,
			clientX: 195,
			clientY: 240
		});
		fireEvent.pointerMove(player, {
			pointerId: 3,
			isPrimary: true,
			clientX: 195,
			clientY: 700
		});
		expect(Number(player.dataset.expansion)).toBeLessThan(0.5);

		fireEvent.pointerUp(player, {
			pointerId: 3,
			isPrimary: true,
			button: 0,
			clientX: 195,
			clientY: 700
		});
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
		expect(player).toHaveAttribute('data-expansion', '0.000');
	});

	it('provides labelled play/pause and collapse controls', () => {
		usePlayerStore.setState({ isFullscreenOpen: true });
		render(<PlayerMobile />);

		expect(screen.getAllByRole('button', { name: 'Pause' })).toHaveLength(1);
		fireEvent.click(screen.getByRole('button', { name: 'Collapse player' }));

		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
	});

	it('closes with Escape while expanded', () => {
		usePlayerStore.setState({ isFullscreenOpen: true });
		render(<PlayerMobile />);

		fireEvent.keyDown(window, { key: 'Escape' });

		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
	});

	it('does not expand without a current track', () => {
		usePlayerStore.setState({ currentTrack: null, isPlaying: false });
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		fireEvent.pointerDown(player, {
			pointerId: 4,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 800
		});
		fireEvent.pointerMove(player, {
			pointerId: 4,
			isPrimary: true,
			clientX: 120,
			clientY: 300
		});
		fireEvent.pointerUp(player, {
			pointerId: 4,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 300
		});

		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
		expect(player).toHaveAttribute('data-expansion', '0.000');
		expect(screen.getByText('No track selected')).toBeInTheDocument();
	});
});
