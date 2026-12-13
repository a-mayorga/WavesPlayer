import { describe, expect, it } from 'vitest';

import {
	decideSnapTarget,
	decayVelocity,
	getCoverLocalBorderRadius,
	getDragExpansion,
	getMobilePlayerGeometry,
	isSpringSettled,
	rangeProgress,
	stepSpring,
	type SpringState
} from './mobilePlayerTransition';

describe('mobile player transition logic', () => {
	it('maps upward and downward drags to clamped expansion progress', () => {
		expect(
			getDragExpansion({
				startExpansion: 0,
				deltaY: -350,
				travelDistance: 700
			})
		).toBe(0.5);
		expect(
			getDragExpansion({
				startExpansion: 1,
				deltaY: 175,
				travelDistance: 700
			})
		).toBe(0.75);
		expect(
			getDragExpansion({
				startExpansion: 0,
				deltaY: -900,
				travelDistance: 700
			})
		).toBe(1);
		expect(
			getDragExpansion({
				startExpansion: 1,
				deltaY: 900,
				travelDistance: 700
			})
		).toBe(0);
	});

	it('snaps by position when the release velocity is low', () => {
		expect(
			decideSnapTarget({ expansion: 0.6, velocityY: 0, travelDistance: 700 })
		).toBe(1);
		expect(
			decideSnapTarget({ expansion: 0.25, velocityY: 0, travelDistance: 700 })
		).toBe(0);
	});

	it('lets a clear flick override the release position', () => {
		expect(
			decideSnapTarget({
				expansion: 0.15,
				velocityY: -0.8,
				travelDistance: 700
			})
		).toBe(1);
		expect(
			decideSnapTarget({
				expansion: 0.85,
				velocityY: 0.8,
				travelDistance: 700
			})
		).toBe(0);
	});

	it('projects moderate velocity before choosing the snap target', () => {
		expect(
			decideSnapTarget({
				expansion: 0.36,
				velocityY: -0.3,
				travelDistance: 700
			})
		).toBe(1);
		expect(
			decideSnapTarget({
				expansion: 0.48,
				velocityY: 0.3,
				travelDistance: 700
			})
		).toBe(0);
	});

	it('interpolates one cover from thumbnail to large artwork', () => {
		const viewport = { width: 390, height: 844 };
		const mini = getMobilePlayerGeometry(0, viewport);
		const middle = getMobilePlayerGeometry(0.5, viewport);
		const fullscreen = getMobilePlayerGeometry(1, viewport);

		expect(mini.cover).toMatchObject({ left: 16, top: 12, size: 48 });
		expect(fullscreen.cover.size).toBe(358);
		expect(fullscreen.cover.left).toBe(16);
		expect(middle.cover.size).toBeGreaterThan(mini.cover.size);
		expect(middle.cover.size).toBeLessThan(fullscreen.cover.size);
		expect(middle.cover.top).toBeGreaterThan(mini.cover.top);
		expect(middle.cover.top).toBeLessThan(fullscreen.cover.top);
		expect(middle.metadata.top).toBeGreaterThan(
			middle.cover.top + middle.cover.size
		);
		expect(fullscreen.containerHeight).toBe(844);
	});

	it('spring settles at the target without oscillation at 60Hz and 120Hz', () => {
		for (const fps of [60, 120]) {
			let spring: SpringState = { position: 0.15, velocity: 2.2 };
			let previous = spring.position;
			let frames = 0;
			while (!isSpringSettled(spring, 1) && frames < fps * 2) {
				spring = stepSpring(spring, 1, 1 / fps);
				// Critically damped with positive release velocity:
				// monotonic approach, never overshoots past fullscreen.
				expect(spring.position).toBeGreaterThanOrEqual(previous - 1e-9);
				expect(spring.position).toBeLessThanOrEqual(1.001);
				previous = spring.position;
				frames++;
			}
			expect(isSpringSettled(spring, 1)).toBe(true);
			expect(frames / fps).toBeLessThan(1.1);
		}
	});

	it('spring frame steps stay even (no alternating big/small jumps)', () => {
		let spring: SpringState = { position: 0, velocity: 0 };
		const steps: number[] = [];
		for (let i = 0; i < 30; i++) {
			const next = stepSpring(spring, 1, 1 / 120);
			steps.push(next.position - spring.position);
			spring = next;
		}
		// After the initial ramp, consecutive steps change gradually.
		for (let i = 6; i < steps.length; i++) {
			expect(Math.abs(steps[i] - steps[i - 1])).toBeLessThan(0.004);
		}
	});

	it('spring clamps negative and huge frame gaps', () => {
		const state: SpringState = { position: 0.4, velocity: 1 };
		expect(stepSpring(state, 1, -0.016)).toEqual(state);
		const jumped = stepSpring(state, 1, 5);
		expect(jumped.position).toBeLessThan(0.75);
		expect(Number.isFinite(jumped.velocity)).toBe(true);
	});

	it('decays stale finger velocity before release', () => {
		expect(decayVelocity(-1.2, 0)).toBe(-1.2);
		expect(Math.abs(decayVelocity(-1.2, 90))).toBeLessThan(0.45);
		expect(Math.abs(decayVelocity(-1.2, 300))).toBeLessThan(0.05);
	});

	it('quantizes the cover local border radius to whole pixels', () => {
		// Mini: visible 8px at scale 48/358; fullscreen: 16px at scale 1.
		expect(getCoverLocalBorderRadius(8, 48 / 358)).toBe(60);
		expect(getCoverLocalBorderRadius(16, 1)).toBe(16);
		expect(getCoverLocalBorderRadius(12, 0.5)).toBe(24);
	});

	it('ramps secondary elements only across their assigned range', () => {
		expect(rangeProgress(0.2, 0.45, 0.9)).toBe(0);
		expect(rangeProgress(0.675, 0.45, 0.9)).toBeCloseTo(0.5);
		expect(rangeProgress(1, 0.45, 0.9)).toBe(1);
	});
});
