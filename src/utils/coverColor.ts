/**
 * Dynamic cover color for the player surfaces.
 *
 * The current album cover is sampled on a small canvas and reduced to
 * one saturated representative hue; the fullscreen player glows with
 * that hue and the desktop bar gets a subtle tint of it. The
 * collapsed mobile mini-player stays static by design.
 * Deezer's cover CDN (cdn-images.dzcdn.net, also reachable as
 * e-cdns-images.dzcdn.net) answers with
 * `Access-Control-Allow-Origin: *` (verified against a live cover),
 * so an `crossOrigin="anonymous"` image does not taint the canvas
 * and no proxy is needed. Any failure — network, decode, a tainted
 * canvas, or a cover with no saturated color at all (grayscale
 * artwork) — falls back to the app's violet/blue gradient, which is
 * also what shows while extraction is still in flight.
 *
 * The waveform/progress gradient deliberately stays on the app
 * colors (`--waves-gradient`); only ambient surfaces take the cover
 * tint, so progress readability never depends on the artwork.
 */

/** Hue in degrees [0, 360); saturation and lightness in [0, 1]. */
export type Hsl = {
	h: number;
	s: number;
	l: number;
};

export type CoverPalette = {
	primary: Hsl;
	/** Analogous hue (+34°) so the gradient has somewhere to go. */
	secondary: Hsl;
	source: 'cover' | 'fallback';
};

export type CoverTheme = 'dark' | 'light';
export type CoverTintVariant = 'fullscreen' | 'mini';

/** Crossfade duration on track change; keep in sync with index.css. */
export const COVER_TINT_TRANSITION_MS = 600;

/** App violet (#8b5cf6) to blue (#3b82f6), the identity gradient. */
export const FALLBACK_PALETTE: CoverPalette = {
	primary: { h: 258, s: 0.9, l: 0.66 },
	secondary: { h: 217, s: 0.91, l: 0.6 },
	source: 'fallback'
};

const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

export function rgbToHsl(r: number, g: number, b: number): Hsl {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	const delta = max - min;
	if (delta === 0) return { h: 0, s: 0, l };
	const s = delta / (1 - Math.abs(2 * l - 1));
	let h: number;
	if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
	else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
	else h = 60 * ((rn - gn) / delta + 4);
	return { h: (h + 360) % 360, s, l };
}

const hueDistance = (a: number, b: number) => {
	const diff = Math.abs(a - b) % 360;
	return diff > 180 ? 360 - diff : diff;
};

/** Pixels below this saturation are treated as neutral backdrop. */
const MIN_SATURATION = 0.12;
/** Hue buckets of 10°; neighbors are smoothed in when picking a winner. */
const HUE_BUCKETS = 36;

type Sample = { hsl: Hsl; weight: number };

/**
 * Reduce RGBA pixels to the cover's vibrant representative color, or
 * null when the artwork carries no usable color (grayscale, blank,
 * fully transparent).
 *
 * Each saturated pixel votes for its hue bucket with weight
 * saturation², discounted toward pure black/white. Squaring the
 * saturation is what lets a small vivid accent win over a large
 * muted field — the red rose on Violator's black sleeve, a blue logo
 * on a white sleeve — while a large saturated field still beats a
 * tiny accent. The winner's neighborhood (±25°) is then averaged
 * (circularly for hue) so the result is the accent's actual color,
 * not a bucket center.
 */
export function extractVibrantColor(
	pixels: ArrayLike<number>
): Hsl | null {
	const samples: Sample[] = [];
	const bucketScores = new Array<number>(HUE_BUCKETS).fill(0);

	for (let i = 0; i + 3 < pixels.length; i += 4) {
		const alpha = pixels[i + 3];
		if (alpha < 128) continue;
		const hsl = rgbToHsl(pixels[i], pixels[i + 1], pixels[i + 2]);
		if (hsl.s < MIN_SATURATION || hsl.l <= 0.02 || hsl.l >= 0.98) {
			continue;
		}
		// Saturated near-black/near-white still counts, but far less
		// than the same hue at a mid lightness: at L=0.04 a pixel's
		// "saturation" is mostly JPEG noise in a black sleeve (the
		// Discovery cover otherwise votes green), while a genuinely
		// dark accent like Violator's rose sits near L=0.26.
		const lightnessFactor = 1 - Math.pow(hsl.l * 2 - 1, 2);
		const weight = hsl.s * hsl.s * lightnessFactor;
		if (weight <= 0) continue;
		samples.push({ hsl, weight });
		bucketScores[Math.floor(hsl.h / (360 / HUE_BUCKETS)) % HUE_BUCKETS] +=
			weight;
	}

	// A handful of stray saturated pixels (compression noise on a
	// grayscale sleeve) must not tint the whole player.
	if (samples.length < 6) return null;

	let winner = 0;
	let winnerScore = -1;
	for (let bucket = 0; bucket < HUE_BUCKETS; bucket++) {
		const score =
			bucketScores[bucket] +
			0.5 * bucketScores[(bucket + HUE_BUCKETS - 1) % HUE_BUCKETS] +
			0.5 * bucketScores[(bucket + 1) % HUE_BUCKETS];
		if (score > winnerScore) {
			winnerScore = score;
			winner = bucket;
		}
	}
	const winnerCenter = winner * (360 / HUE_BUCKETS) + 180 / HUE_BUCKETS;

	let weightSum = 0;
	let hueX = 0;
	let hueY = 0;
	let saturationSum = 0;
	let lightnessSum = 0;
	for (const { hsl, weight } of samples) {
		const distance = hueDistance(hsl.h, winnerCenter);
		if (distance > 25) continue;
		const falloff = Math.cos((distance / 25) * (Math.PI / 2));
		const w = weight * (0.25 + 0.75 * falloff);
		const radians = (hsl.h * Math.PI) / 180;
		hueX += Math.cos(radians) * w;
		hueY += Math.sin(radians) * w;
		saturationSum += hsl.s * w;
		lightnessSum += hsl.l * w;
		weightSum += w;
	}
	if (weightSum < 1.5) return null;

	// A winner that is barely above black (or below white) without
	// real saturation is sleeve noise, not a color: chrome-on-black
	// artwork (Discovery) would otherwise glow green from JPEG
	// artifacts. The fallback gradient is more tasteful there. A
	// genuinely dark but saturated accent still passes.
	const averageLightness = lightnessSum / weightSum;
	const averageSaturation = saturationSum / weightSum;
	if (
		(averageLightness < 0.08 || averageLightness > 0.92) &&
		averageSaturation < 0.55
	) {
		return null;
	}

	const h =
		((Math.atan2(hueY, hueX) * 180) / Math.PI + 360) % 360;
	return { h, s: averageSaturation, l: averageLightness };
}

/**
 * Clamp a representative color into a palette that can tint a
 * background: saturation floored so a muted cover still reads as a
 * tint instead of muddy gray, capped so neon covers don't vibrate;
 * lightness kept mid-range here and re-clamped per theme below.
 */
export function paletteFromColor(color: Hsl | null): CoverPalette {
	if (!color) return FALLBACK_PALETTE;
	const primary: Hsl = {
		h: color.h,
		s: clamp(color.s, 0.42, 0.85),
		l: clamp(color.l, 0.34, 0.64)
	};
	return {
		primary,
		secondary: {
			h: (color.h + 34) % 360,
			s: clamp(color.s, 0.4, 0.8),
			l: clamp(color.l, 0.32, 0.6)
		},
		source: 'cover'
	};
}

const hslCss = (color: Hsl, alpha: number) =>
	`hsl(${Math.round(color.h)} ${Math.round(color.s * 100)}% ${Math.round(color.l * 100)}% / ${alpha})`;

/**
 * The tint gradient for one surface, layered over the theme's
 * `--background`. Lightness and alpha are clamped per theme so text
 * and controls keep their contrast on any hue:
 *
 * - Dark: a deep version of the hue (L≈32%) at moderate alpha over
 *   the near-black background — the glow is clearly colored, the
 *   surface stays dark, white/muted text stays readable even on a
 *   yellow cover.
 * - Light: a pastel version (L≈80%) over white — a soft wash that
 *   dark text reads on easily.
 *
 * The mini variant is the same idea at roughly half strength.
 */
export function coverTintBackground(
	palette: CoverPalette,
	theme: CoverTheme,
	variant: CoverTintVariant
): string {
	const { primary, secondary } = palette;
	if (variant === 'mini') {
		if (theme === 'dark') {
			const from = { ...primary, s: clamp(primary.s, 0.5, 0.78), l: 0.36 };
			const to = { ...secondary, s: clamp(secondary.s, 0.5, 0.78), l: 0.32 };
			return `linear-gradient(90deg, ${hslCss(from, 0.16)}, ${hslCss(to, 0.1)} 70%, transparent)`;
		}
		const from = { ...primary, s: clamp(primary.s, 0.55, 0.85), l: 0.82 };
		const to = { ...secondary, s: clamp(secondary.s, 0.55, 0.85), l: 0.86 };
		return `linear-gradient(90deg, ${hslCss(from, 0.24)}, ${hslCss(to, 0.15)} 70%, transparent)`;
	}

	if (theme === 'dark') {
		const glow = { ...primary, s: clamp(primary.s, 0.5, 0.78), l: 0.32 };
		const wash = { ...secondary, s: clamp(secondary.s, 0.5, 0.78), l: 0.28 };
		return (
			`radial-gradient(circle at 50% 0%, ${hslCss(glow, 0.36)}, transparent 62%), ` +
			`linear-gradient(180deg, ${hslCss(wash, 0.2)}, transparent 62%)`
		);
	}
	const glow = { ...primary, s: clamp(primary.s, 0.55, 0.85), l: 0.8 };
	const wash = { ...secondary, s: clamp(secondary.s, 0.55, 0.85), l: 0.84 };
	return (
		`radial-gradient(circle at 50% 0%, ${hslCss(glow, 0.55)}, transparent 62%), ` +
		`linear-gradient(180deg, ${hslCss(wash, 0.38)}, transparent 62%)`
	);
}

/** Identity used for caching: album first, then track, then the URL. */
export type CoverIdentity = {
	albumId?: number;
	id?: number;
	cover: string;
};

export function coverCacheKey(track: CoverIdentity): string {
	if (track.albumId) return `album:${track.albumId}`;
	if (track.id) return `track:${track.id}`;
	return `cover:${track.cover}`;
}

/** Loads a cover and extracts its color; null means "use fallback". */
export type CoverColorLoader = (coverUrl: string) => Promise<Hsl | null>;

/** Downscale target: plenty for a hue vote, cheap to sample. */
const SAMPLE_SIZE = 48;

export const loadCoverColor: CoverColorLoader = coverUrl =>
	new Promise(resolve => {
		if (!coverUrl || typeof Image === 'undefined') {
			resolve(null);
			return;
		}
		const image = new Image();
		// Deezer's cover CDN sends Access-Control-Allow-Origin: *, so
		// this keeps the canvas readable instead of tainted.
		image.crossOrigin = 'anonymous';
		image.decoding = 'async';
		image.onload = () => {
			try {
				const canvas = document.createElement('canvas');
				canvas.width = SAMPLE_SIZE;
				canvas.height = SAMPLE_SIZE;
				const context = canvas.getContext('2d', {
					willReadFrequently: true
				});
				if (!context) {
					resolve(null);
					return;
				}
				context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
				const { data } = context.getImageData(
					0,
					0,
					SAMPLE_SIZE,
					SAMPLE_SIZE
				);
				resolve(extractVibrantColor(data));
			} catch {
				// Tainted canvas or decode failure: fallback gradient.
				resolve(null);
			}
		};
		image.onerror = () => resolve(null);
		image.src = coverUrl;
	});

export type CoverColorCache = {
	get: (track: CoverIdentity) => Promise<CoverPalette>;
	/** Synchronous hit, so a known cover tints without a flash. */
	peek: (track: CoverIdentity) => CoverPalette | undefined;
	clear: () => void;
};

/**
 * Bounded LRU of extracted palettes keyed by album/track. In-flight
 * extractions are shared. Fallbacks are not cached: a transient
 * network failure (or a grayscale cover) retries next time the track
 * plays instead of pinning the app gradient to that album forever.
 */
export function createCoverColorCache(
	loader: CoverColorLoader = loadCoverColor,
	maxEntries = 64
): CoverColorCache {
	const entries = new Map<string, Promise<CoverPalette>>();
	const resolved = new Map<string, CoverPalette>();

	return {
		get(track) {
			const key = coverCacheKey(track);
			const existing = entries.get(key);
			if (existing) {
				// Refresh recency.
				entries.delete(key);
				entries.set(key, existing);
				return existing;
			}
			const pending = loader(track.cover)
				.catch(() => null)
				.then(color => {
					const palette = paletteFromColor(color);
					if (palette.source === 'cover') {
						resolved.set(key, palette);
					} else if (entries.get(key) === pending) {
						entries.delete(key);
					}
					return palette;
				});
			entries.set(key, pending);
			while (entries.size > maxEntries) {
				const oldest = entries.keys().next().value;
				if (oldest === undefined) break;
				entries.delete(oldest);
				resolved.delete(oldest);
			}
			return pending;
		},
		peek(track) {
			return resolved.get(coverCacheKey(track));
		},
		clear() {
			entries.clear();
			resolved.clear();
		}
	};
}

const sharedCache = createCoverColorCache();

export const getCoverPalette = (track: CoverIdentity) =>
	sharedCache.get(track);

export const peekCoverPalette = (track: CoverIdentity) =>
	sharedCache.peek(track);

/** Test hook: forget every extracted palette. */
export const clearCoverColorCache = () => sharedCache.clear();
