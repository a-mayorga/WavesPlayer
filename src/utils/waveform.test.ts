import { describe, expect, it } from 'vitest';

import {
	barCountForWidth,
	computePeaks,
	hashSeed,
	MIN_PEAK,
	resamplePeaks,
	seededWaveform
} from './waveform';

describe('barCountForWidth', () => {
	it('adapts bar count to container width with sane bounds', () => {
		expect(barCountForWidth(0)).toBe(64);
		expect(barCountForWidth(-10)).toBe(64);
		expect(barCountForWidth(100)).toBe(24);
		expect(barCountForWidth(350)).toBe(70);
		expect(barCountForWidth(2000)).toBe(180);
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
