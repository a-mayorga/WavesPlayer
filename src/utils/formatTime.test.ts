import { describe, expect, it } from 'vitest';

import { formatTime } from './formatTime';

describe('formatTime', () => {
	it('returns 0:00 for zero and invalid values', () => {
		expect(formatTime(0)).toBe('0:00');
		expect(formatTime(Number.NaN)).toBe('0:00');
	});

	it('formats seconds with zero-padded seconds', () => {
		expect(formatTime(5)).toBe('0:05');
		expect(formatTime(65)).toBe('1:05');
		expect(formatTime(600)).toBe('10:00');
	});

	it('truncates fractional seconds', () => {
		expect(formatTime(61.9)).toBe('1:01');
	});
});
