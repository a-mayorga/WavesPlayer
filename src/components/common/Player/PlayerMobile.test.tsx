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

	it('paints a solid divider on the sheet bottom edge above the tabs', () => {
		render(<PlayerMobile />);

		// The 1px divider lives on the player sheet (overlapping the
		// tab bar's top row) in solid gray/white, so it reads as a
		// visible line rather than a transparent gap on device.
		const divider = screen.getByTestId('mobile-player-divider');
		expect(divider.className).toContain('h-px');
		expect(divider.className).toContain('bg-gray-400');
		expect(divider.className).toContain('dark:bg-white/50');
		expect(divider.style.top).toBe('67px');
		// Dynamic cover color is fullscreen-only: the collapsed
		// mini-player keeps its static surface, no tint layer.
		expect(screen.queryByTestId('cover-tint-mini')).not.toBeInTheDocument();
		expect(screen.getByTestId('cover-tint-fullscreen')).toBeInTheDocument();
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
			clientY: 440.5
		});

		// 359.5px of the 719px travel distance (viewport minus mini
		// player and the attached tab bar + divider) is exactly halfway.
		expect(player).toHaveAttribute('data-expansion', '0.500');
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);

		fireEvent.pointerUp(player, {
			pointerId: 2,
			isPrimary: true,
			button: 0,
			clientX: 120,
			clientY: 440.5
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

	it('renders no collapsed player without a current track', () => {
		usePlayerStore.setState({ currentTrack: null, isPlaying: false });
		render(<PlayerMobile />);

		// No saved/restored track and nothing playing or paused: the
		// tab bar sits alone, with no placeholder mini-player.
		expect(screen.queryByTestId('mobile-player')).not.toBeInTheDocument();
		expect(screen.queryByText('No track selected')).not.toBeInTheDocument();
	});

	it('keeps the collapsed player visible while paused with a track', () => {
		usePlayerStore.setState({ isPlaying: false, currentTime: 12 });
		render(<PlayerMobile />);

		expect(screen.getByTestId('mobile-player')).toBeInTheDocument();
		expect(screen.getByText('Midnight City')).toBeInTheDocument();
		expect(screen.getAllByLabelText('Play')[0]).toBeInTheDocument();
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

describe('PlayerMobile horizontal swipe previous/next', () => {
	const tracks: Track[] = [
		{ id: 1, title: 'First Song', artist: 'Artist A', cover: 'https://example.com/1.jpg', previewUrl: 'https://example.com/1.mp3' },
		{ id: 2, title: 'Second Song', artist: 'Artist B', cover: 'https://example.com/2.jpg', previewUrl: 'https://example.com/2.mp3' },
		{ id: 3, title: 'Third Song', artist: 'Artist C', cover: 'https://example.com/3.jpg', previewUrl: 'https://example.com/3.mp3' }
	];

	function setupQueue(index: number, currentTime = 1, isPlaying = true) {
		setViewport();
		mockReducedMotion(true);
		usePlayerStore.setState({
			currentTrack: tracks[index],
			isPlaying,
			currentTime,
			duration: 30,
			progress: (currentTime / 30) * 100,
			isFullscreenOpen: true,
			queue: tracks.map((track, i) => ({ entryId: `entry-${i}`, track })),
			queueIndex: index,
			currentEntryId: `entry-${index}`,
			seekRequest: null
		});
	}

	function swipe(
		element: Element,
		fromX: number,
		toX: number,
		fromY = 300,
		toY = 300
	) {
		fireEvent.pointerDown(element, {
			pointerId: 21, isPrimary: true, button: 0, clientX: fromX, clientY: fromY
		});
		fireEvent.pointerMove(element, {
			pointerId: 21, isPrimary: true, clientX: toX, clientY: toY
		});
		fireEvent.pointerUp(element, {
			pointerId: 21, isPrimary: true, button: 0, clientX: toX, clientY: toY
		});
	}

	afterEach(() => {
		vi.unstubAllGlobals();
		document.body.style.overflow = '';
	});

	it('swipe left in fullscreen goes to the next track', () => {
		setupQueue(0);
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		swipe(player, 300, 150);

		expect(usePlayerStore.getState().currentTrack?.title).toBe('Second Song');
		expect(usePlayerStore.getState().queueIndex).toBe(1);
		expect(usePlayerStore.getState().isPlaying).toBe(true);
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(true);
	});

	it('swipe right goes to the previous track early in a song', () => {
		setupQueue(1, 1);
		render(<PlayerMobile />);

		swipe(screen.getByTestId('mobile-player'), 90, 240);

		expect(usePlayerStore.getState().currentTrack?.title).toBe('First Song');
		expect(usePlayerStore.getState().queueIndex).toBe(0);
	});

	it('swipe right past 3s restarts the current track', () => {
		setupQueue(1, 12);
		render(<PlayerMobile />);

		swipe(screen.getByTestId('mobile-player'), 90, 240);

		const state = usePlayerStore.getState();
		expect(state.currentTrack?.title).toBe('Second Song');
		expect(state.queueIndex).toBe(1);
		expect(state.currentTime).toBe(0);
		expect(state.seekRequest?.time).toBe(0);
	});

	it('below-threshold swipe springs back without changing track', () => {
		setupQueue(0);
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		swipe(player, 300, 250);

		expect(usePlayerStore.getState().currentTrack?.title).toBe('First Song');
		expect(player).toHaveAttribute('data-expansion', '1.000');
	});

	it('shows the incoming track while dragging and elastic resistance at the queue end', () => {
		setupQueue(2);
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		fireEvent.pointerDown(player, {
			pointerId: 22, isPrimary: true, button: 0, clientX: 320, clientY: 300
		});
		fireEvent.pointerMove(player, {
			pointerId: 22, isPrimary: true, clientX: 140, clientY: 300
		});

		// At the last track there is no incoming preview, and the cover
		// only travels a damped fraction of the 180px finger travel.
		expect(screen.queryByText('Fourth Song')).not.toBeInTheDocument();
		const cover = screen.getByAltText('Third Song cover').closest('button')!;
		const translateX = Number(
			/translate3d\((-?[\d.]+)px/.exec(cover.style.transform)?.[1]
		);
		const restingLeft = (390 - 358) / 2;
		expect(translateX).toBeLessThan(restingLeft);
		expect(restingLeft - translateX).toBeLessThan(72);

		fireEvent.pointerUp(player, {
			pointerId: 22, isPrimary: true, button: 0, clientX: 140, clientY: 300
		});
		expect(usePlayerStore.getState().currentTrack?.title).toBe('Third Song');
		expect(usePlayerStore.getState().queueIndex).toBe(2);
	});

	it('previews the incoming cover and metadata mid-swipe', () => {
		setupQueue(0);
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		fireEvent.pointerDown(player, {
			pointerId: 23, isPrimary: true, button: 0, clientX: 320, clientY: 300
		});
		fireEvent.pointerMove(player, {
			pointerId: 23, isPrimary: true, clientX: 220, clientY: 300
		});

		// Incoming title appears alongside the current one; the shared
		// cover is still the single labelled cover element.
		expect(screen.getAllByText('Second Song').length).toBeGreaterThan(0);
		expect(screen.getAllByAltText('First Song cover')).toHaveLength(1);

		fireEvent.pointerUp(player, {
			pointerId: 23, isPrimary: true, button: 0, clientX: 320, clientY: 300
		});
	});

	it('vertical drag still collapses instead of changing track', () => {
		setupQueue(1);
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		// Diagonal that starts vertical: axis locks to collapse.
		fireEvent.pointerDown(player, {
			pointerId: 24, isPrimary: true, button: 0, clientX: 195, clientY: 240
		});
		fireEvent.pointerMove(player, {
			pointerId: 24, isPrimary: true, clientX: 205, clientY: 320
		});
		fireEvent.pointerMove(player, {
			pointerId: 24, isPrimary: true, clientX: 60, clientY: 640
		});
		fireEvent.pointerUp(player, {
			pointerId: 24, isPrimary: true, button: 0, clientX: 60, clientY: 640
		});

		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
		expect(usePlayerStore.getState().currentTrack?.title).toBe('Second Song');
	});

	it('horizontal swipe on the mini-player does nothing', () => {
		setupQueue(0);
		usePlayerStore.setState({ isFullscreenOpen: false });
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		swipe(player, 320, 120, 800, 800);

		expect(usePlayerStore.getState().currentTrack?.title).toBe('First Song');
		expect(usePlayerStore.getState().isFullscreenOpen).toBe(false);
	});

	it('preserves paused state across a swipe', () => {
		setupQueue(0, 1, false);
		render(<PlayerMobile />);

		swipe(screen.getByTestId('mobile-player'), 300, 150);

		expect(usePlayerStore.getState().currentTrack?.title).toBe('Second Song');
		expect(usePlayerStore.getState().isPlaying).toBe(false);
	});

	it('dragging on the scrubber or buttons does not swipe tracks', () => {
		setupQueue(0);
		const { container } = render(<PlayerMobile />);

		const slider = screen.getByRole('slider');
		swipe(slider, 320, 120, 620, 620);
		expect(usePlayerStore.getState().currentTrack?.title).toBe('First Song');

		const pauseButton = [
			...container.querySelectorAll<HTMLButtonElement>(
				'button[aria-label="Pause"]'
			)
		].find(b => b.className.includes('w-14'))!;
		fireEvent.pointerDown(pauseButton, {
			pointerId: 25, isPrimary: true, button: 0, clientX: 195, clientY: 700
		});
		fireEvent.pointerMove(pauseButton, {
			pointerId: 25, isPrimary: true, clientX: 60, clientY: 700
		});
		fireEvent.pointerUp(pauseButton, {
			pointerId: 25, isPrimary: true, button: 0, clientX: 60, clientY: 700
		});
		// The button toggles pause; the drag does not change the track.
		expect(usePlayerStore.getState().isPlaying).toBe(false);
		expect(usePlayerStore.getState().currentTrack?.title).toBe('First Song');
	});

	it('reduced motion commits instantly without slide animation', () => {
		setupQueue(0);
		render(<PlayerMobile />);

		swipe(screen.getByTestId('mobile-player'), 300, 150);

		// No frames advanced: the change already happened synchronously.
		expect(usePlayerStore.getState().currentTrack?.title).toBe('Second Song');
	});
});

describe('PlayerMobile swipe commit animation', () => {
	it('slides out before switching the track when motion is allowed', () => {
		setViewport();
		mockReducedMotion(false);
		const frameCallbacks = new Map<number, FrameRequestCallback>();
		let nextFrameId = 1;
		let frameTime = performance.now();
		vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
			const id = nextFrameId++;
			frameCallbacks.set(id, cb);
			return id;
		});
		vi.stubGlobal('cancelAnimationFrame', (id: number) => {
			frameCallbacks.delete(id);
		});

		const queueTracks: Track[] = [
			{ id: 1, title: 'First Song', artist: 'Artist A', cover: 'https://example.com/1.jpg', previewUrl: 'https://example.com/1.mp3' },
			{ id: 2, title: 'Second Song', artist: 'Artist B', cover: 'https://example.com/2.jpg', previewUrl: 'https://example.com/2.mp3' }
		];
		usePlayerStore.setState({
			currentTrack: queueTracks[0],
			isPlaying: true,
			currentTime: 1,
			duration: 30,
			progress: 3,
			isFullscreenOpen: true,
			queue: queueTracks.map((track, i) => ({ entryId: `entry-${i}`, track })),
			queueIndex: 0,
			currentEntryId: 'entry-0'
		});
		render(<PlayerMobile />);
		const player = screen.getByTestId('mobile-player');

		fireEvent.pointerDown(player, {
			pointerId: 31, isPrimary: true, button: 0, clientX: 320, clientY: 300
		});
		fireEvent.pointerMove(player, {
			pointerId: 31, isPrimary: true, clientX: 170, clientY: 300
		});
		fireEvent.pointerUp(player, {
			pointerId: 31, isPrimary: true, button: 0, clientX: 170, clientY: 300
		});

		// The slide-out runs first; the audio switch lands with the
		// incoming cover, not at finger release.
		expect(usePlayerStore.getState().currentTrack?.title).toBe('First Song');

		for (let i = 0; i < 180 && frameCallbacks.size > 0; i++) {
			const pending = [...frameCallbacks.values()];
			frameCallbacks.clear();
			frameTime += 16.7;
			const time = frameTime;
			act(() => pending.forEach(cb => cb(time)));
		}

		expect(usePlayerStore.getState().currentTrack?.title).toBe('Second Song');
		expect(usePlayerStore.getState().isPlaying).toBe(true);
		expect(player).toHaveAttribute('data-expansion', '1.000');
		vi.unstubAllGlobals();
	});

	it('opens Up next from fullscreen when the queue came from Favorites', () => {
		// Regression: the queue toggle opens on pointer-up and the
		// panel backdrop mounts under the finger, so the trailing
		// click of the same tap used to close it instantly.
		const favorites: Track[] = [1, 2, 3].map(i => ({
			id: 1000 + i,
			title: `Fav Track ${i}`,
			artist: `Fav Artist ${i}`,
			album: 'Fav Album',
			cover: `https://example.com/fav${i}.jpg`,
			previewUrl: `https://example.com/fav${i}.mp3`,
			duration: 200
		}));
		usePlayerStore.getState().playQueue(favorites, 0);
		usePlayerStore.setState({ isFullscreenOpen: true });
		render(<PlayerMobile />);

		const toggle = screen.getByRole('button', { name: 'Open queue' });
		fireEvent.pointerUp(toggle, {
			pointerId: 40,
			isPrimary: true,
			button: 0
		});
		// The trailing click of the opening tap lands on the backdrop.
		fireEvent.click(screen.getByTestId('queue-backdrop'));

		expect(screen.getByTestId('queue-panel')).toBeInTheDocument();
		expect(screen.getByText('1 of 3')).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: /Now playing: Fav Track 1/ })
		).toBeInTheDocument();
		expect(
			screen.getByRole('button', {
				name: 'Play Fav Track 3 by Fav Artist 3'
			})
		).toBeInTheDocument();
	});
});
