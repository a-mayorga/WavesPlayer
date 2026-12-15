import { act, fireEvent, render, screen } from '@testing-library/react';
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
			isFullscreenOpen: false,
			queue: [],
			queueIndex: -1,
			currentEntryId: null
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

describe('PlayerMobile play/pause during transitions (double-tap regression)', () => {
	let frameCallbacks: Map<number, FrameRequestCallback>;
	let nextFrameId: number;
	let frameTime: number;

	function mockAnimationFrames() {
		frameCallbacks = new Map();
		nextFrameId = 1;
		frameTime = performance.now();
		vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
			const id = nextFrameId++;
			frameCallbacks.set(id, cb);
			return id;
		});
		vi.stubGlobal('cancelAnimationFrame', (id: number) => {
			frameCallbacks.delete(id);
		});
	}

	function advanceFrames(count: number) {
		for (let i = 0; i < count; i++) {
			const pending = [...frameCallbacks.values()];
			if (pending.length === 0) return;
			frameCallbacks.clear();
			frameTime += 16.7;
			const time = frameTime;
			act(() => pending.forEach(cb => cb(time)));
		}
	}

	function advanceUntil(predicate: () => boolean, maxFrames = 120) {
		for (let i = 0; i < maxFrames && !predicate(); i++) advanceFrames(1);
	}

	function tap(element: Element, x = 195, y = 700) {
		fireEvent.pointerDown(element, {
			pointerId: 9,
			isPrimary: true,
			button: 0,
			clientX: x,
			clientY: y
		});
		fireEvent.pointerUp(element, {
			pointerId: 9,
			isPrimary: true,
			button: 0,
			clientX: x,
			clientY: y
		});
		fireEvent.click(element);
	}

	function playPauseButtons(container: HTMLElement, label: 'Play' | 'Pause') {
		const buttons = [
			...container.querySelectorAll<HTMLButtonElement>(
				`button[aria-label="${label}"]`
			)
		];
		return {
			mini: buttons.find(b => b.className.includes('w-11'))!,
			fullscreen: buttons.find(b => b.className.includes('w-14'))!
		};
	}

	beforeEach(() => {
		setViewport();
		mockReducedMotion(false);
		mockAnimationFrames();
		usePlayerStore.setState({
			currentTrack: track,
			isPlaying: true,
			currentTime: 15,
			duration: 30,
			progress: 50,
			isFullscreenOpen: false,
			queue: [],
			queueIndex: -1,
			currentEntryId: null
		});
	});

	it('pauses with one tap in fullscreen while the opening animation is still running', () => {
		const { container } = render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		tap(player, 120, 800);
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);

		// ~170ms into the spring: controls are visible but the sheet has
		// not settled. This is where the first tap used to be swallowed.
		advanceFrames(10);
		const expansion = Number(player.dataset.expansion);
		expect(expansion).toBeGreaterThan(0.45);
		expect(expansion).toBeLessThan(0.95);

		const { fullscreen } = playPauseButtons(container, 'Pause');
		const controls = fullscreen.closest('[data-player-no-drag]') as HTMLElement;
		expect(controls.style.pointerEvents).toBe('auto');
		expect(controls.inert).toBe(false);

		tap(fullscreen);
		expect(usePlayerStore.getState().isPlaying).toBe(false);
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);
	});

	it('pauses with one tap in the mini-player while the collapse animation is still running', () => {
		usePlayerStore.setState({ isFullscreenOpen: true });
		const { container } = render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');
		advanceFrames(2);
		expect(player).toHaveAttribute('data-expansion', '1.000');

		fireEvent.click(screen.getByRole('button', { name: 'Collapse player' }));
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);

		advanceUntil(() => Number(player.dataset.expansion) <= 0.55);
		expect(Number(player.dataset.expansion)).toBeGreaterThan(0.05);

		const { mini } = playPauseButtons(container, 'Pause');
		expect(mini.style.pointerEvents).toBe('auto');
		expect(mini.inert).toBe(false);

		tap(mini, 340, 800);
		expect(usePlayerStore.getState().isPlaying).toBe(false);
		// The tap must not re-open the player.
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);

		advanceUntil(() => player.dataset.expansion === '0.000');
		expect(player).toHaveAttribute('data-expansion', '0.000');
	});

	it('does not re-open when a tap lands on the surface mid-collapse', () => {
		usePlayerStore.setState({ isFullscreenOpen: true });
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');
		advanceFrames(2);

		fireEvent.click(screen.getByRole('button', { name: 'Collapse player' }));
		advanceUntil(() => Number(player.dataset.expansion) < 0.5);
		expect(Number(player.dataset.expansion)).toBeGreaterThan(0.05);

		tap(player, 340, 800);
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);

		advanceUntil(() => player.dataset.expansion === '0.000');
		expect(player).toHaveAttribute('data-expansion', '0.000');
	});

	it('plays with one tap from paused in both mini and fullscreen', () => {
		mockReducedMotion(true);
		usePlayerStore.setState({ isPlaying: false });
		const { container } = render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		tap(playPauseButtons(container, 'Play').mini, 340, 800);
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		tap(playPauseButtons(container, 'Pause').mini, 340, 800);
		expect(usePlayerStore.getState().isPlaying).toBe(false);

		tap(player, 120, 800);
		expect(player).toHaveAttribute('data-expansion', '1.000');
		tap(playPauseButtons(container, 'Play').fullscreen);
		expect(usePlayerStore.getState().isPlaying).toBe(true);
	});

	it('toggles on pointer-up even if no click follows, and ignores the trailing click', () => {
		const { container } = render(<PlayerMobile />);
		const { mini } = playPauseButtons(container, 'Pause');

		// While the sheet moves, the button travels away from the finger
		// and the browser may never fire click on it.
		fireEvent.pointerDown(mini, {
			pointerId: 7, isPrimary: true, button: 0, clientX: 356, clientY: 810
		});
		fireEvent.pointerUp(mini, {
			pointerId: 7, isPrimary: true, button: 0, clientX: 356, clientY: 810
		});
		expect(usePlayerStore.getState().isPlaying).toBe(false);

		// A trailing click (when the browser does fire one) must not
		// toggle a second time.
		fireEvent.click(mini);
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});

	it('dragging open and closed does not toggle playback', () => {
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		fireEvent.pointerDown(player, {
			pointerId: 5, isPrimary: true, button: 0, clientX: 195, clientY: 800
		});
		fireEvent.pointerMove(player, {
			pointerId: 5, isPrimary: true, clientX: 195, clientY: 300
		});
		fireEvent.pointerUp(player, {
			pointerId: 5, isPrimary: true, button: 0, clientX: 195, clientY: 300
		});
		expect(usePlayerStore.getState().isPlaying).toBe(true);
		advanceUntil(() => player.dataset.expansion === '1.000');

		fireEvent.pointerDown(player, {
			pointerId: 6, isPrimary: true, button: 0, clientX: 195, clientY: 240
		});
		fireEvent.pointerMove(player, {
			pointerId: 6, isPrimary: true, clientX: 195, clientY: 700
		});
		fireEvent.pointerUp(player, {
			pointerId: 6, isPrimary: true, button: 0, clientX: 195, clientY: 700
		});
		expect(usePlayerStore.getState().isPlaying).toBe(true);
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
	});
});
