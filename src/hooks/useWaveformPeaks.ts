import { useEffect, useMemo, useState } from 'react';

import type { Track } from '@/components/common/Player/player.store';
import {
	computePeaks,
	resamplePeaks,
	seededWaveform
} from '@/utils/waveform';

/** Peaks are decoded once at this resolution, then resampled per width. */
const PEAK_RESOLUTION = 240;

/**
 * In-memory cache keyed by Deezer id (preview URLs are signed and rotate,
 * ids do not). Values are promises so concurrent mounts share one decode;
 * failures resolve to null and fall back to the seeded waveform.
 */
const peaksCache = new Map<string, Promise<number[] | null>>();

function trackKey(track: Track): string {
	return track.id != null
		? `deezer:${track.id}`
		: `${track.title}::${track.artist}`;
}

async function decodePeaks(previewUrl: string): Promise<number[] | null> {
	try {
		const AudioContextCtor =
			window.AudioContext ??
			(window as unknown as { webkitAudioContext?: typeof AudioContext })
				.webkitAudioContext;
		if (!AudioContextCtor) return null;

		const response = await fetch(previewUrl);
		if (!response.ok) return null;
		const buffer = await response.arrayBuffer();
		if (buffer.byteLength === 0) return null;

		// Decoding does not need a running context or a user gesture; a
		// throwaway context keeps this independent from playback.
		const context = new AudioContextCtor();
		try {
			const audio = await context.decodeAudioData(buffer);
			// Mix down manually: previews are stereo, peaks read better
			// from the average than from one side alone.
			const left = audio.getChannelData(0);
			if (audio.numberOfChannels < 2) {
				return computePeaks(left, PEAK_RESOLUTION);
			}
			const right = audio.getChannelData(1);
			const mono = new Float32Array(left.length);
			for (let i = 0; i < left.length; i++) {
				mono[i] = (left[i] + right[i]) / 2;
			}
			return computePeaks(mono, PEAK_RESOLUTION);
		} finally {
			void context.close().catch(() => undefined);
		}
	} catch {
		return null;
	}
}

function loadPeaks(track: Track): Promise<number[] | null> {
	const key = trackKey(track);
	let cached = peaksCache.get(key);
	if (!cached) {
		cached = decodePeaks(track.previewUrl);
		peaksCache.set(key, cached);
	}
	return cached;
}

/**
 * Bars for the current track at the requested count. Returns the seeded
 * pseudo-waveform immediately (no layout shift, no empty bar) and swaps
 * in the real decoded peaks when they arrive; on any failure the seeded
 * waveform simply stays.
 */
export function useWaveformPeaks(
	track: Track | null,
	count: number
): number[] {
	const [realPeaks, setRealPeaks] = useState<{
		key: string;
		peaks: number[];
	} | null>(null);

	const key = track ? trackKey(track) : null;
	const previewUrl = track?.previewUrl;

	useEffect(() => {
		if (!track || !key || !previewUrl) return;
		let cancelled = false;
		void loadPeaks(track).then(peaks => {
			if (!cancelled && peaks) setRealPeaks({ key, peaks });
		});
		return () => {
			cancelled = true;
		};
		// track identity is captured by key/previewUrl; the object itself
		// changes identity on queue operations without changing the song.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key, previewUrl]);

	return useMemo(() => {
		if (realPeaks && key && realPeaks.key === key) {
			return resamplePeaks(realPeaks.peaks, count);
		}
		return seededWaveform(key ?? 'waves-player', count);
	}, [realPeaks, key, count]);
}
