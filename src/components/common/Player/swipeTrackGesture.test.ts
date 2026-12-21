import { describe, expect, it } from 'vitest';

import {
	canSwipeDirection,
	decideSwipeAxis,
	elasticSwipeOffset,
	getSwipeVisual,
	isSwipeSpringSettled,
	shouldCommitSwipe,
	stepSwipeSpring,
	swipeCommitDistance,
	swipeDirectionFromDelta
} from './swipeTrackGesture';

describe('decideSwipeAxis', () => {
	it('stays pending below the lock threshold', () => {
		expect(decideSwipeAxis(0, 0)).toBe('pending');
		expect(decideSwipeAxis(8, 3)).toBe('pending');
		expect(decideSwipeAxis(-11, 11)).toBe('pending');
	});

	it('locks horizontal when x dominates', () => {
		expect(decideSwipeAxis(-40, 10)).toBe('horizontal');
		expect(decideSwipeAxis(30, -29)).toBe('horizontal');
	});

	it('locks vertical when y dominates or on exact diagonals', () => {
		expect(decideSwipeAxis(10, 60)).toBe('vertical');
		expect(decideSwipeAxis(30, 30)).toBe('vertical');
		expect(decideSwipeAxis(-30, -30)).toBe('vertical');
	});
});

describe('swipeDirectionFromDelta', () => {
	it('maps swipe left to next and swipe right to previous', () => {
		expect(swipeDirectionFromDelta(-80)).toBe('next');
		expect(swipeDirectionFromDelta(80)).toBe('previous');
	});
});

describe('shouldCommitSwipe', () => {
	it('commits past the distance threshold in either direction', () => {
		const threshold = swipeCommitDistance(390);
		expect(threshold).toBeCloseTo(105.3);
		expect(
			shouldCommitSwipe({ deltaX: -threshold, velocityX: 0, viewportWidth: 390 })
		).toBe(true);
		expect(
			shouldCommitSwipe({ deltaX: threshold + 20, velocityX: 0, viewportWidth: 390 })
		).toBe(true);
	});

	it('does not commit a short slow drag', () => {
		expect(
			shouldCommitSwipe({ deltaX: -60, velocityX: -0.1, viewportWidth: 390 })
		).toBe(false);
	});

	it('commits a flick over a short distance', () => {
		expect(
			shouldCommitSwipe({ deltaX: -40, velocityX: -0.8, viewportWidth: 390 })
		).toBe(true);
		expect(
			shouldCommitSwipe({ deltaX: 40, velocityX: 0.8, viewportWidth: 390 })
		).toBe(true);
	});

	it('ignores velocity against the drag direction or tiny travel', () => {
		expect(
			shouldCommitSwipe({ deltaX: -40, velocityX: 0.8, viewportWidth: 390 })
		).toBe(false);
		expect(
			shouldCommitSwipe({ deltaX: -10, velocityX: -2, viewportWidth: 390 })
		).toBe(false);
	});

	it('clamps the commit distance for narrow and wide viewports', () => {
		expect(swipeCommitDistance(200)).toBe(72);
		expect(swipeCommitDistance(800)).toBe(120);
	});
});

describe('canSwipeDirection', () => {
	const base = { queueLength: 3, restartThresholdSeconds: 3 };

	it('allows next only before the queue end', () => {
		expect(
			canSwipeDirection({ ...base, direction: 'next', queueIndex: 0, currentTime: 0 })
		).toBe(true);
		expect(
			canSwipeDirection({ ...base, direction: 'next', queueIndex: 2, currentTime: 20 })
		).toBe(false);
	});

	it('allows next at the queue end when repeat wraps it', () => {
		expect(
			canSwipeDirection({
				...base,
				direction: 'next',
				queueIndex: 2,
				currentTime: 20,
				wrapNext: true
			})
		).toBe(true);
		// Previous never wraps, repeat or not.
		expect(
			canSwipeDirection({
				...base,
				direction: 'previous',
				queueIndex: 0,
				currentTime: 1,
				wrapNext: true
			})
		).toBe(false);
	});

	it('allows previous with an earlier entry or past the restart threshold', () => {
		expect(
			canSwipeDirection({ ...base, direction: 'previous', queueIndex: 1, currentTime: 0 })
		).toBe(true);
		expect(
			canSwipeDirection({ ...base, direction: 'previous', queueIndex: 0, currentTime: 10 })
		).toBe(true);
		expect(
			canSwipeDirection({ ...base, direction: 'previous', queueIndex: 0, currentTime: 1 })
		).toBe(false);
	});

	it('allows nothing without a queue', () => {
		expect(
			canSwipeDirection({ ...base, direction: 'next', queueIndex: -1, currentTime: 10 })
		).toBe(false);
		expect(
			canSwipeDirection({
				direction: 'previous',
				queueIndex: 0,
				queueLength: 0,
				currentTime: 10,
				restartThresholdSeconds: 3
			})
		).toBe(false);
	});
});

describe('elasticSwipeOffset', () => {
	it('damps travel with diminishing returns and keeps the sign', () => {
		expect(elasticSwipeOffset(0)).toBe(0);
		const small = elasticSwipeOffset(45);
		const large = elasticSwipeOffset(180);
		expect(small).toBeGreaterThan(20);
		expect(small).toBeLessThan(45);
		expect(large).toBeGreaterThan(small);
		expect(large).toBeLessThan(72);
		expect(elasticSwipeOffset(-180)).toBeCloseTo(-large);
	});
});

describe('getSwipeVisual', () => {
	it('shrinks, fades, and tilts with offset progress', () => {
		const atRest = getSwipeVisual(0, 390);
		expect(atRest).toEqual({ progress: 0, scale: 1, opacity: 1, rotationDeg: 0 });

		const halfway = getSwipeVisual(-195, 390);
		expect(halfway.progress).toBe(0.5);
		expect(halfway.scale).toBeCloseTo(0.97);
		expect(halfway.opacity).toBeCloseTo(0.825);
		expect(halfway.rotationDeg).toBeCloseTo(-2);
	});
});

describe('swipe spring', () => {
	it('settles at the target without oscillating past it', () => {
		let state = { position: -80, velocity: -600 };
		let minPosition = state.position;
		for (let i = 0; i < 240 && !isSwipeSpringSettled(state, 0); i++) {
			state = stepSwipeSpring(state, 0, 1 / 120);
			minPosition = Math.min(minPosition, state.position);
		}
		expect(isSwipeSpringSettled(state, 0)).toBe(true);
		expect(state.position).toBeCloseTo(0, 0);
		// Critically damped: it may carry past the start with flick
		// velocity but never overshoots to the other side of target.
		expect(minPosition).toBeLessThan(-80);
		expect(state.position).toBeLessThanOrEqual(0.5);
	});

	it('clamps huge frame gaps instead of teleporting', () => {
		const state = stepSwipeSpring({ position: 100, velocity: 0 }, 0, 5);
		expect(state.position).toBeGreaterThan(0);
		expect(state.position).toBeLessThan(100);
	});
});
