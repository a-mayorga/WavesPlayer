import { describe, expect, it } from 'vitest';

import {
	decideSnapTarget,
	getDragExpansion,
	getMobilePlayerGeometry,
	rangeProgress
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

	it('ramps secondary elements only across their assigned range', () => {
		expect(rangeProgress(0.2, 0.45, 0.9)).toBe(0);
		expect(rangeProgress(0.675, 0.45, 0.9)).toBeCloseTo(0.5);
		expect(rangeProgress(1, 0.45, 0.9)).toBe(1);
	});
});
