import { describe, expect, it } from 'vitest';

import {
	buildCrestPaths,
	computePeaks,
	crestPointCountForWidth,
	crestPoints,
	flowingCrestPoints,
	hashSeed,
	MIN_PEAK,
	resamplePeaks,
	seededWaveform,
	smoothPeaks
} from './waveform';

describe('crestPointCountForWidth', () => {
	it('adapts crest points to container width with sane bounds', () => {
		expect(crestPointCountForWidth(0)).toBe(48);
		expect(crestPointCountForWidth(-10)).toBe(48);
		expect(crestPointCountForWidth(100)).toBe(32);
		expect(crestPointCountForWidth(350)).toBe(50);
		expect(crestPointCountForWidth(2000)).toBe(64);
	});
});

describe('smoothPeaks', () => {
	it('flattens spiky peaks into gentle humps', () => {
		const spiky = [0.1, 1, 0.1, 1, 0.1, 1, 0.1, 1, 0.1, 1, 0.1];
		const smoothed = smoothPeaks(spiky);
		expect(smoothed).toHaveLength(spiky.length);
		const jumps = smoothed
			.slice(1)
			.map((value, i) => Math.abs(value - smoothed[i]));
		expect(Math.max(...jumps)).toBeLessThan(0.35);
		for (const peak of smoothed) {
			expect(peak).toBeGreaterThanOrEqual(0);
			expect(peak).toBeLessThanOrEqual(1);
		}
	});

	it('preserves the loudest peak and handles empty input', () => {
		const peaks = [0.2, 0.4, 1, 0.4, 0.2];
		expect(Math.max(...smoothPeaks(peaks))).toBeCloseTo(1);
		expect(smoothPeaks([])).toEqual([]);
	});
});

describe('crest paths', () => {
	it('maps peaks above the baseline with monotonic x', () => {
		const points = crestPoints([0.2, 1, 0.5, 0.9], 100, 31, 26);
		const xs = points.map(point => point.x);
		expect(xs[0]).toBe(0);
		expect(xs[1]).toBeCloseTo(100 / 3);
		expect(xs[2]).toBeCloseTo(200 / 3);
		expect(xs[3]).toBe(100);
		for (const point of points) {
			expect(point.y).toBeLessThanOrEqual(31);
			expect(point.y).toBeGreaterThanOrEqual(31 - 26);
		}
		// The loudest peak rises highest.
		expect(points[1].y).toBe(Math.min(...points.map(p => p.y)));
	});

	it('builds a smooth filled silhouette that starts and ends on the baseline', () => {
		const points = crestPoints(
			smoothPeaks(seededWaveform('deezer:123', 36)),
			100,
			31,
			26
		);
		const { fillPath, linePath } = buildCrestPaths(points, 31);

		expect(fillPath.startsWith('M 0 31')).toBe(true);
		expect(fillPath.endsWith('L 100 31 Z')).toBe(true);
		expect(linePath).toContain('C');
		// Every x coordinate in the outline is non-decreasing, so the
		// crest never folds back on itself.
		const coords = linePath.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
		const xs = coords.filter((_, i) => i % 2 === 0);
		const ys = coords.filter((_, i) => i % 2 === 1);
		for (let i = 1; i < xs.length; i++) {
			expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1]);
		}
		// The crest never dips below the baseline.
		for (const y of ys) expect(y).toBeLessThanOrEqual(31);
	});

	it('flows while playing: shape changes with time, envelope preserved at depth 0', () => {
		const envelope = smoothPeaks(seededWaveform('deezer:123', 48));
		const at = (time: number, depth = 1) =>
			flowingCrestPoints(envelope, 100, 31, 28, time, depth);

		// Deterministic for a given time, but visibly different later:
		// humps travel instead of sitting as a static silhouette.
		expect(at(0.4)).toEqual(at(0.4));
		const early = at(0);
		const later = at(0.6);
		const maxShift = Math.max(
			...early.map((point, i) => Math.abs(point.y - later[i].y))
		);
		expect(maxShift).toBeGreaterThan(2);

		// Depth 0 is exactly the static envelope (pause settle target),
		// and partial depth sits between static and full flow.
		expect(at(0.6, 0)).toEqual(crestPoints(envelope, 100, 31, 28));
		const partial = at(0.6, 0.5);
		const fullShift = Math.max(
			...partial.map(
				(point, i) =>
					Math.abs(point.y - crestPoints(envelope, 100, 31, 28)[i].y)
			)
		);
		expect(fullShift).toBeGreaterThan(0);
		expect(fullShift).toBeLessThan(maxShift + 2);

		// At every sampled time the crest stays above the baseline,
		// within amplitude, with monotonic x and tapered ends.
		for (const time of [0, 0.3, 0.9, 1.7, 3.2]) {
			const points = at(time);
			for (let i = 0; i < points.length; i++) {
				expect(points[i].y).toBeLessThanOrEqual(31);
				expect(points[i].y).toBeGreaterThanOrEqual(31 - 28);
				if (i > 0) {
					expect(points[i].x).toBeGreaterThan(points[i - 1].x);
				}
			}
			expect(points[0].y).toBeGreaterThan(31 - 28 * 0.45);
			expect(points[points.length - 1].y).toBeGreaterThan(
				31 - 28 * 0.45
			);
		}
	});

	it('is deterministic for the same track', () => {
		const build = () =>
			buildCrestPaths(
				crestPoints(
					smoothPeaks(seededWaveform('deezer:123', 36)),
					100,
					31,
					26
				),
				31
			);
		expect(build()).toEqual(build());
	});
});

describe('seededWaveform', () => {
	it('is deterministic for the same track seed', () => {
		const a = seededWaveform('deezer:123', 48);
		const b = seededWaveform('deezer:123', 48);
		expect(a).toEqual(b);
	});

	it('differs between tracks and stays in range', () => {
		const a = seededWaveform('deezer:123', 48);
		const b = seededWaveform('deezer:456', 48);
		expect(a).not.toEqual(b);
		for (const peak of [...a, ...b]) {
			expect(peak).toBeGreaterThanOrEqual(MIN_PEAK);
			expect(peak).toBeLessThanOrEqual(1);
		}
	});

	it('hashes seeds stably', () => {
		expect(hashSeed('Midnight City::M83')).toBe(
			hashSeed('Midnight City::M83')
		);
		expect(hashSeed('a')).not.toBe(hashSeed('b'));
	});
});

describe('computePeaks', () => {
	it('normalizes loud and quiet sections', () => {
		const data = new Float32Array(4000);
		// First half quiet, second half loud.
		for (let i = 0; i < 2000; i++) data[i] = 0.05;
		for (let i = 2000; i < 4000; i++) data[i] = i % 2 === 0 ? 0.9 : -0.9;

		const peaks = computePeaks(data, 20);
		expect(peaks).toHaveLength(20);
		expect(Math.max(...peaks.slice(0, 8))).toBeLessThan(0.3);
		expect(Math.max(...peaks.slice(12))).toBeGreaterThan(0.8);
		for (const peak of peaks) {
			expect(peak).toBeGreaterThanOrEqual(MIN_PEAK);
			expect(peak).toBeLessThanOrEqual(1);
		}
	});

	it('handles silence and empty data with the minimum peak', () => {
		expect(computePeaks(new Float32Array(100), 10)).toEqual(
			new Array(10).fill(MIN_PEAK)
		);
		expect(computePeaks(new Float32Array(0), 4)).toEqual(
			new Array(4).fill(MIN_PEAK)
		);
		expect(computePeaks(new Float32Array(10), 0)).toEqual([]);
	});
});

describe('resamplePeaks', () => {
	it('resamples to the requested count keeping loud peaks', () => {
		const peaks = [0.1, 0.9, 0.2, 0.3, 0.8, 0.1];
		expect(resamplePeaks(peaks, 3)).toEqual([0.9, 0.3, 0.8]);
		expect(resamplePeaks(peaks, 6)).toEqual(peaks);
		expect(resamplePeaks([], 3)).toEqual(new Array(3).fill(MIN_PEAK));
	});
});
