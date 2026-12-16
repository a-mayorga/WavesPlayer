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

/** Peaks never collapse to nothing; quiet passages stay visible. */
export const MIN_PEAK = 0.12;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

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

/**
 * --- Wave ribbon rendering -------------------------------------------------
 * Alberto's reference (Samsung One UI media player) is not vertical bars:
 * the played portion is a smooth, flowing wave crest filled above a
 * baseline, ending at a circular thumb, and the unplayed remainder is a
 * plain straight line. The helpers below turn peaks into that crest.
 */

const MIN_CREST_POINTS = 32;
const MAX_CREST_POINTS = 64;

/** How many crest control points suit a container of the given width. */
export function crestPointCountForWidth(width: number): number {
	if (!Number.isFinite(width) || width <= 0) return 48;
	return Math.min(
		MAX_CREST_POINTS,
		Math.max(MIN_CREST_POINTS, Math.floor(width / 7))
	);
}

/**
 * Heavily smooth peaks into a flowing crest: repeated moving-average
 * passes erase per-beat spikiness so only gentle humps remain. The
 * original maximum is restored afterwards so loud tracks still crest
 * high and quiet ones stay low.
 */
export function smoothPeaks(
	peaks: number[],
	radius = 2,
	passes = 2
): number[] {
	if (peaks.length === 0) return [];
	const originalMax = Math.max(...peaks);
	let current = peaks.map(clamp01);
	for (let pass = 0; pass < passes; pass++) {
		current = current.map((_, i) => {
			let sum = 0;
			let weight = 0;
			for (let offset = -radius; offset <= radius; offset++) {
				const index = Math.min(
					current.length - 1,
					Math.max(0, i + offset)
				);
				// Triangular weights keep the centre dominant.
				const w = radius + 1 - Math.abs(offset);
				sum += current[index] * w;
				weight += w;
			}
			return sum / weight;
		});
	}
	const smoothedMax = Math.max(...current);
	if (smoothedMax > 0 && originalMax > 0) {
		const scale = originalMax / smoothedMax;
		current = current.map(value => clamp01(value * scale));
	}
	return current;
}

export type CrestPoint = { x: number; y: number };

/**
 * Map peaks to crest points above `baseline`. A gentle power curve
 * keeps quiet passages hugging the line while loud ones rise, like the
 * liquid crest in the reference.
 */
function crestLift(peak: number, t: number): number {
	// Taper the very ends so the ribbon starts and finishes thin,
	// like the reference, instead of a blunt vertical edge.
	const taper = 0.3 + 0.7 * Math.min(1, t / 0.05, (1 - t) / 0.05);
	return (0.08 + 0.92 * Math.pow(clamp01(peak), 1.15)) * taper;
}

export function crestPoints(
	peaks: number[],
	width: number,
	baseline: number,
	amplitude: number
): CrestPoint[] {
	if (peaks.length === 0) {
		return [
			{ x: 0, y: baseline },
			{ x: width, y: baseline }
		];
	}
	return peaks.map((peak, i) => {
		const t = peaks.length === 1 ? 0 : i / (peaks.length - 1);
		return {
			x: t * width,
			y: baseline - crestLift(peak, t) * amplitude
		};
	});
}

/**
 * Animated version of the crest: the smoothed real-peak envelope is
 * modulated by two traveling sine waves so humps visibly rise, fall,
 * and travel along the bar while playing, like Samsung's One UI media
 * player. `depth` blends between the static envelope (0, exactly
 * `crestPoints`) and full flow (1), which lets pause settle gracefully
 * instead of freezing mid-hump.
 *
 * Tuning: the dominant wave spans roughly 45% of the bar and passes a
 * fixed point every ~1.6s; a shorter, faster wave (~27% of the bar,
 * ~1.05s) keeps the motion organic rather than metronomic. The crest
 * factor ranges about 0.36x-1.2x of the envelope, plus a small swell
 * so quiet passages still move.
 */
export function flowingCrestPoints(
	peaks: number[],
	width: number,
	baseline: number,
	amplitude: number,
	timeSeconds: number,
	depth = 1
): CrestPoint[] {
	const clampedDepth = clamp01(depth);
	if (peaks.length === 0 || clampedDepth === 0) {
		return crestPoints(peaks, width, baseline, amplitude);
	}
	return peaks.map((peak, i) => {
		const t = peaks.length === 1 ? 0 : i / (peaks.length - 1);
		const taper = 0.3 + 0.7 * Math.min(1, t / 0.05, (1 - t) / 0.05);
		const traveling =
			(Math.sin(Math.PI * 2 * (2.2 * t - timeSeconds / 1.6)) +
				0.45 *
					Math.sin(
						Math.PI * 2 * (3.7 * t - timeSeconds / 1.05) + 1.7
					)) /
			1.45;
		const factor = 1 + clampedDepth * (0.78 + 0.42 * traveling - 1);
		const swell =
			clampedDepth * 0.07 * (0.5 + 0.5 * traveling) * taper;
		const lift = Math.min(1, crestLift(peak, t) * factor + swell);
		return { x: t * width, y: baseline - lift * amplitude };
	});
}

const formatCoord = (value: number) =>
	Number(value.toFixed(2)).toString();

/**
 * Build smooth SVG paths for the crest using Catmull-Rom splines
 * converted to cubic beziers. Control points are clamped so x stays
 * monotonic within each segment and the curve never dips below the
 * baseline. Returns the filled silhouette (crest down to baseline)
 * and the crest outline on its own for a brighter top edge.
 */
export function buildCrestPaths(
	points: CrestPoint[],
	baseline: number
): { fillPath: string; linePath: string } {
	if (points.length === 0) return { fillPath: '', linePath: '' };
	if (points.length === 1) {
		const only = points[0];
		return {
			fillPath:
				`M ${formatCoord(only.x)} ${formatCoord(baseline)} ` +
				`L ${formatCoord(only.x)} ${formatCoord(only.y)} ` +
				`L ${formatCoord(only.x)} ${formatCoord(baseline)} Z`,
			linePath: `M ${formatCoord(only.x)} ${formatCoord(only.y)}`
		};
	}
	const first = points[0];
	const last = points[points.length - 1];

	let line = `M ${formatCoord(first.x)} ${formatCoord(first.y)}`;
	for (let i = 0; i < points.length - 1; i++) {
		const p0 = points[Math.max(0, i - 1)];
		const p1 = points[i];
		const p2 = points[i + 1];
		const p3 = points[Math.min(points.length - 1, i + 2)];
		const clampX = (x: number) =>
			Math.min(p2.x, Math.max(p1.x, x));
		const clampY = (y: number) => Math.min(baseline, y);
		const cp1 = {
			x: clampX(p1.x + (p2.x - p0.x) / 6),
			y: clampY(p1.y + (p2.y - p0.y) / 6)
		};
		const cp2 = {
			x: clampX(p2.x - (p3.x - p1.x) / 6),
			y: clampY(p2.y - (p3.y - p1.y) / 6)
		};
		line +=
			` C ${formatCoord(cp1.x)} ${formatCoord(cp1.y)},` +
			` ${formatCoord(cp2.x)} ${formatCoord(cp2.y)},` +
			` ${formatCoord(p2.x)} ${formatCoord(p2.y)}`;
	}

	const fillPath =
		`M ${formatCoord(first.x)} ${formatCoord(baseline)} ` +
		`L ${formatCoord(first.x)} ${formatCoord(first.y)} ` +
		line.slice(line.indexOf('C')) +
		` L ${formatCoord(last.x)} ${formatCoord(baseline)} Z`;

	return { fillPath, linePath: line };
}
