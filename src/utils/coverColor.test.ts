import { describe, expect, it, vi } from 'vitest';

import {
	FALLBACK_PALETTE,
	coverCacheKey,
	coverTintBackground,
	createCoverColorCache,
	extractVibrantColor,
	paletteFromColor,
	rgbToHsl,
	type Hsl
} from './coverColor';

type Rgb = [number, number, number];

/** Build an RGBA pixel array from [color, count] runs. */
function pixels(...runs: [Rgb, number][]): Uint8ClampedArray {
	const total = runs.reduce((sum, [, count]) => sum + count, 0);
	const data = new Uint8ClampedArray(total * 4);
	let offset = 0;
	for (const [[r, g, b], count] of runs) {
		for (let i = 0; i < count; i++) {
			data[offset++] = r;
			data[offset++] = g;
			data[offset++] = b;
			data[offset++] = 255;
		}
	}
	return data;
}

const hueNear = (color: Hsl | null, expected: number, tolerance = 12) => {
	expect(color).not.toBeNull();
	const diff = Math.abs((color as Hsl).h - expected) % 360;
	expect(Math.min(diff, 360 - diff)).toBeLessThanOrEqual(tolerance);
};

describe('rgbToHsl', () => {
	it('converts primaries and neutrals', () => {
		expect(rgbToHsl(255, 0, 0)).toEqual({ h: 0, s: 1, l: 0.5 });
		expect(rgbToHsl(0, 255, 0).h).toBe(120);
		expect(rgbToHsl(0, 0, 255).h).toBe(240);
		expect(rgbToHsl(128, 128, 128)).toEqual({ h: 0, s: 0, l: 128 / 255 });
		expect(rgbToHsl(0, 0, 0)).toEqual({ h: 0, s: 0, l: 0 });
		expect(rgbToHsl(255, 255, 255)).toEqual({ h: 0, s: 0, l: 1 });
	});
});

describe('extractVibrantColor', () => {
	it('finds the red accent on a near-black cover (Violator-style)', () => {
		// 90% black sleeve, 10% saturated red rose.
		const color = extractVibrantColor(
			pixels([[8, 8, 10], 900], [[205, 24, 36], 100])
		);
		hueNear(color, 356);
		expect(color?.s).toBeGreaterThan(0.6);
		// The palette is a tasteful red tint, not muddy gray.
		const palette = paletteFromColor(color);
		expect(palette.source).toBe('cover');
		expect(palette.primary.s).toBeGreaterThanOrEqual(0.42);
		expect(palette.primary.l).toBeGreaterThanOrEqual(0.34);
	});

	it('finds the colored logo on a near-white cover', () => {
		const color = extractVibrantColor(
			pixels([[250, 250, 248], 850], [[30, 90, 220], 150])
		);
		hueNear(color, 221);
	});

	it('lets a large saturated field beat a tiny accent', () => {
		const color = extractVibrantColor(
			pixels([[20, 160, 60], 800], [[220, 30, 30], 40], [[0, 0, 0], 160])
		);
		hueNear(color, 137);
	});

	it('lets a vivid accent beat a large muted field', () => {
		// Beige backdrop (low saturation) vs a smaller vivid teal.
		const color = extractVibrantColor(
			pixels([[205, 190, 170], 800], [[0, 170, 180], 120])
		);
		hueNear(color, 183);
	});

	it('averages hues across the 0° seam instead of splitting reds', () => {
		const color = extractVibrantColor(
			pixels([[220, 20, 40], 100], [[220, 40, 20], 100], [[10, 10, 10], 300])
		);
		hueNear(color, 0, 8);
	});

	it('returns null for grayscale, blank, and transparent covers', () => {
		expect(
			extractVibrantColor(pixels([[40, 40, 40], 500], [[200, 200, 200], 500]))
		).toBeNull();
		expect(extractVibrantColor(new Uint8ClampedArray(0))).toBeNull();
		const transparent = pixels([[255, 0, 0], 200]);
		for (let i = 3; i < transparent.length; i += 4) transparent[i] = 0;
		expect(extractVibrantColor(transparent)).toBeNull();
	});

	it('rejects near-black sleeve noise without real saturation', () => {
		// Chrome-on-black style artwork: a whole field of pixels a
		// hair above black with a green JPEG tint is not a color.
		expect(
			extractVibrantColor(pixels([[5, 12, 5], 1000], [[200, 200, 200], 200]))
		).toBeNull();
		// But a genuinely dark, saturated accent still counts.
		hueNear(
			extractVibrantColor(pixels([[5, 5, 5], 900], [[120, 0, 60], 100])),
			330
		);
	});

	it('ignores a few stray saturated pixels on a grayscale sleeve', () => {
		expect(
			extractVibrantColor(pixels([[120, 120, 120], 1000], [[255, 0, 0], 3]))
		).toBeNull();
	});
});

describe('paletteFromColor', () => {
	it('falls back to the app violet/blue gradient', () => {
		const palette = paletteFromColor(null);
		expect(palette).toBe(FALLBACK_PALETTE);
		expect(palette.primary.h).toBe(258);
		expect(palette.secondary.h).toBe(217);
	});

	it('clamps saturation and lightness into background-safe ranges', () => {
		const neon = paletteFromColor({ h: 60, s: 1, l: 0.5 });
		expect(neon.primary.s).toBeLessThanOrEqual(0.85);
		const muted = paletteFromColor({ h: 200, s: 0.15, l: 0.5 });
		expect(muted.primary.s).toBeGreaterThanOrEqual(0.42);
		const nearBlack = paletteFromColor({ h: 240, s: 0.9, l: 0.06 });
		expect(nearBlack.primary.l).toBeGreaterThanOrEqual(0.34);
		const nearWhite = paletteFromColor({ h: 320, s: 0.7, l: 0.95 });
		expect(nearWhite.primary.l).toBeLessThanOrEqual(0.64);
	});

	it('derives an analogous secondary hue, wrapping past 360', () => {
		expect(paletteFromColor({ h: 350, s: 0.8, l: 0.5 }).secondary.h).toBe(24);
	});
});

describe('coverTintBackground', () => {
	const red = paletteFromColor({ h: 356, s: 0.8, l: 0.45 });

	it('dark fullscreen is a deep tint that keeps the surface dark', () => {
		const background = coverTintBackground(red, 'dark', 'fullscreen');
		expect(background).toContain('radial-gradient');
		expect(background).toContain('hsl(356 78% 32% / 0.36)');
		expect(background).toContain('transparent 62%');
	});

	it('light fullscreen is a soft pastel wash', () => {
		const background = coverTintBackground(red, 'light', 'fullscreen');
		expect(background).toContain('hsl(356 80% 80% / 0.55)');
	});

	it('mini tint is subtler than the fullscreen glow in both themes', () => {
		expect(coverTintBackground(red, 'dark', 'mini')).toContain(
			'hsl(356 78% 36% / 0.16)'
		);
		expect(coverTintBackground(red, 'light', 'mini')).toContain(
			'hsl(356 80% 82% / 0.24)'
		);
	});

	it('fallback palette renders the violet/blue app gradient', () => {
		const background = coverTintBackground(
			FALLBACK_PALETTE,
			'dark',
			'fullscreen'
		);
		expect(background).toContain('hsl(258');
		expect(background).toContain('hsl(217');
	});
});

describe('coverCacheKey', () => {
	it('prefers album id, then track id, then cover URL', () => {
		expect(coverCacheKey({ albumId: 7, id: 9, cover: 'u' })).toBe('album:7');
		expect(coverCacheKey({ id: 9, cover: 'u' })).toBe('track:9');
		expect(coverCacheKey({ cover: 'u' })).toBe('cover:u');
	});
});

describe('createCoverColorCache', () => {
	it('caches by album so sibling tracks share one extraction', async () => {
		const loader = vi.fn(async () => ({ h: 120, s: 0.7, l: 0.4 }));
		const cache = createCoverColorCache(loader);
		const first = await cache.get({ albumId: 7, id: 1, cover: 'a.jpg' });
		const second = await cache.get({ albumId: 7, id: 2, cover: 'a.jpg' });
		expect(loader).toHaveBeenCalledTimes(1);
		expect(second).toBe(first);
		expect(cache.peek({ albumId: 7, id: 3, cover: 'a.jpg' })).toBe(first);
	});

	it('shares one in-flight extraction between concurrent callers', async () => {
		let resolveLoader: (color: Hsl) => void = () => {};
		const loader = vi.fn(
			() =>
				new Promise<Hsl>(resolve => {
					resolveLoader = resolve;
				})
		);
		const cache = createCoverColorCache(loader);
		const a = cache.get({ id: 1, cover: 'a.jpg' });
		const b = cache.get({ id: 1, cover: 'a.jpg' });
		resolveLoader({ h: 200, s: 0.6, l: 0.5 });
		expect(await a).toBe(await b);
		expect(loader).toHaveBeenCalledTimes(1);
	});

	it('does not cache fallbacks, so a failed cover retries', async () => {
		const loader = vi
			.fn()
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce({ h: 20, s: 0.8, l: 0.5 });
		const cache = createCoverColorCache(loader);
		const failed = await cache.get({ id: 1, cover: 'a.jpg' });
		expect(failed.source).toBe('fallback');
		const retried = await cache.get({ id: 1, cover: 'a.jpg' });
		expect(retried.source).toBe('cover');
		expect(loader).toHaveBeenCalledTimes(2);
	});

	it('resolves to the fallback when the loader rejects', async () => {
		const cache = createCoverColorCache(async () => {
			throw new Error('network');
		});
		const palette = await cache.get({ id: 1, cover: 'a.jpg' });
		expect(palette).toBe(FALLBACK_PALETTE);
	});

	it('evicts the least recently used palette past the bound', async () => {
		const loader = vi.fn(async () => ({ h: 100, s: 0.7, l: 0.4 }));
		const cache = createCoverColorCache(loader, 2);
		await cache.get({ albumId: 1, cover: '1.jpg' });
		await cache.get({ albumId: 2, cover: '2.jpg' });
		await cache.get({ albumId: 3, cover: '3.jpg' });
		expect(cache.peek({ albumId: 1, cover: '1.jpg' })).toBeUndefined();
		expect(cache.peek({ albumId: 3, cover: '3.jpg' })).toBeDefined();
	});
});
