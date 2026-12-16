/**
 * Waveform math for the progress scrubber.
 *
 * The preferred data source is the real preview audio: Deezer's preview
 * CDN answers with `Access-Control-Allow-Origin: *`, so the browser can
 * fetch the MP3 and decode it with Web Audio to compute peaks. While
 * those peaks load (or if fetching/decoding fails), a deterministic
 * pseudo-waveform seeded by the track keeps the UI stable and musical
 * instead of flashing an empty bar.
 */

/** Horizontal pitch of one bar: 3px bar + 2px gap. */
export const WAVEFORM_BAR_PITCH_PX = 5;

const MIN_BAR_COUNT = 24;
const MAX_BAR_COUNT = 180;
/** Bars never collapse to nothing; quiet passages stay visible. */
export const MIN_PEAK = 0.12;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** How many bars fit a container of the given CSS pixel width. */
export function barCountForWidth(width: number): number {
	if (!Number.isFinite(width) || width <= 0) return 64;
	return Math.min(
		MAX_BAR_COUNT,
		Math.max(MIN_BAR_COUNT, Math.floor(width / WAVEFORM_BAR_PITCH_PX))
	);
}

/** Stable string hash (FNV-1a) used to seed the pseudo-waveform. */
export function hashSeed(value: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < value.length; i++) {
		hash ^= value.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

/** Small deterministic PRNG (mulberry32) so a track always looks the same. */
function mulberry32(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Deterministic pseudo-waveform for a track: layered sine envelopes plus
 * seeded jitter, shaped like a song (gentle intro, fuller middle, softer
 * outro). Same seed + count always yields the same bars.
 */
export function seededWaveform(seed: string, count: number): number[] {
	if (count <= 0) return [];
	const random = mulberry32(hashSeed(seed));
	const phaseA = random() * Math.PI * 2;
	const phaseB = random() * Math.PI * 2;
	const freqA = 2 + random() * 3;
	const freqB = 7 + random() * 8;

	const bars: number[] = [];
	for (let i = 0; i < count; i++) {
		const t = count === 1 ? 0.5 : i / (count - 1);
		const envelope = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.08));
		const wave =
			0.55 +
			0.28 * Math.sin(phaseA + t * Math.PI * 2 * freqA) +
			0.17 * Math.sin(phaseB + t * Math.PI * 2 * freqB);
		const jitter = 0.82 + random() * 0.36;
		bars.push(clamp01(Math.max(MIN_PEAK, envelope * wave * jitter)));
	}
	return bars;
}

/**
 * Reduce decoded channel data to `count` normalized peaks (0..1).
 * Uses RMS per bucket (closer to perceived loudness than raw max),
 * lightly smoothed against neighbours so bars do not look spiky.
 */
export function computePeaks(
	channelData: Float32Array,
	count: number
): number[] {
	if (count <= 0) return [];
	if (channelData.length === 0) return new Array(count).fill(MIN_PEAK);

	const bucketSize = channelData.length / count;
	const raw: number[] = [];
	let max = 0;
	for (let i = 0; i < count; i++) {
		const start = Math.floor(i * bucketSize);
		const end = Math.max(start + 1, Math.floor((i + 1) * bucketSize));
		let sumSquares = 0;
		let samples = 0;
		// Stride keeps this cheap on long buffers without changing shape.
		const stride = Math.max(1, Math.floor((end - start) / 512));
		for (let j = start; j < end && j < channelData.length; j += stride) {
			sumSquares += channelData[j] * channelData[j];
			samples++;
		}
		const rms = samples > 0 ? Math.sqrt(sumSquares / samples) : 0;
		raw.push(rms);
		if (rms > max) max = rms;
	}

	if (max <= 0) return new Array(count).fill(MIN_PEAK);

	return raw.map((value, i) => {
		const prev = raw[Math.max(0, i - 1)];
		const next = raw[Math.min(count - 1, i + 1)];
		const smoothed = (prev + value * 2 + next) / 4;
		return clamp01(Math.max(MIN_PEAK, smoothed / max));
	});
}

/** Resample a peak array to a different bar count (max of each span). */
export function resamplePeaks(peaks: number[], count: number): number[] {
	if (count <= 0) return [];
	if (peaks.length === 0) return new Array(count).fill(MIN_PEAK);
	if (peaks.length === count) return peaks;

	const result: number[] = [];
	for (let i = 0; i < count; i++) {
		const start = Math.floor((i / count) * peaks.length);
		const end = Math.max(
			start + 1,
			Math.floor(((i + 1) / count) * peaks.length)
		);
		let peak = 0;
		for (let j = start; j < end && j < peaks.length; j++) {
			if (peaks[j] > peak) peak = peaks[j];
		}
		result.push(clamp01(Math.max(MIN_PEAK, peak)));
	}
	return result;
}
