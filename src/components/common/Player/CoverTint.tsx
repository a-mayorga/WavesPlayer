import { useEffect, useRef, useState } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';
import {
	COVER_TINT_TRANSITION_MS,
	FALLBACK_PALETTE,
	coverTintBackground,
	getCoverPalette,
	peekCoverPalette,
	type CoverPalette,
	type CoverTheme,
	type CoverTintVariant
} from '@/utils/coverColor';

/**
 * The resolved theme, read from the class ThemeProvider puts on
 * <html> (so "system" is already resolved) and kept current when
 * the user toggles it.
 */
function useResolvedTheme(): CoverTheme {
	const [theme, setTheme] = useState<CoverTheme>(() =>
		typeof document !== 'undefined' &&
		document.documentElement.classList.contains('dark')
			? 'dark'
			: 'light'
	);

	useEffect(() => {
		const root = document.documentElement;
		const update = () =>
			setTheme(root.classList.contains('dark') ? 'dark' : 'light');
		update();
		if (typeof MutationObserver === 'undefined') return;
		const observer = new MutationObserver(update);
		observer.observe(root, {
			attributes: true,
			attributeFilter: ['class']
		});
		return () => observer.disconnect();
	}, []);

	return theme;
}

function prefersReducedMotion() {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

/**
 * Palette for the current track. A cached cover applies
 * synchronously; an uncached one keeps the previous track's tint
 * until extraction lands (then crossfades), rather than flashing
 * the fallback gradient between every pair of tracks. Extraction
 * failure resolves to the fallback palette.
 */
function useCoverPalette(override?: CoverPalette): CoverPalette {
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const [palette, setPalette] = useState<CoverPalette>(
		() =>
			(currentTrack ? peekCoverPalette(currentTrack) : undefined) ??
			FALLBACK_PALETTE
	);

	useEffect(() => {
		if (override || !currentTrack) return;
		const cached = peekCoverPalette(currentTrack);
		if (cached) {
			setPalette(cached);
			return;
		}
		let cancelled = false;
		void getCoverPalette(currentTrack).then(next => {
			if (!cancelled) setPalette(next);
		});
		return () => {
			cancelled = true;
		};
	}, [currentTrack, override]);

	return override ?? palette;
}

type TintLayer = {
	id: number;
	background: string;
};

/**
 * Ambient cover-color tint for one player surface, crossfading over
 * ~600ms when the track (or theme) changes: the incoming gradient
 * fades in above the outgoing one, which is dropped once the fade
 * completes. With prefers-reduced-motion the new tint replaces the
 * old instantly. Purely decorative and pointer-transparent; the
 * parent controls placement and any expansion-driven opacity.
 */
export function CoverTint({
	variant,
	palette: paletteOverride
}: {
	variant: CoverTintVariant;
	/** Test/preview seam; production reads the current track. */
	palette?: CoverPalette;
}) {
	const palette = useCoverPalette(paletteOverride);
	const theme = useResolvedTheme();
	const background = coverTintBackground(palette, theme, variant);

	const layerIdRef = useRef(0);
	const [layers, setLayers] = useState<TintLayer[]>(() => [
		{ id: 0, background }
	]);
	const currentBackgroundRef = useRef(background);

	useEffect(() => {
		if (background === currentBackgroundRef.current) return;
		currentBackgroundRef.current = background;
		const incoming: TintLayer = {
			id: ++layerIdRef.current,
			background
		};
		if (prefersReducedMotion()) {
			setLayers([incoming]);
			return;
		}
		setLayers(previous => [...previous.slice(-1), incoming]);
		const timer = window.setTimeout(() => {
			setLayers(current =>
				current.filter(layer => layer.id === incoming.id)
			);
		}, COVER_TINT_TRANSITION_MS + 50);
		return () => window.clearTimeout(timer);
	}, [background]);

	return (
		<div
			aria-hidden="true"
			data-testid={`cover-tint-${variant}`}
			className="pointer-events-none absolute inset-0 overflow-hidden">
			{layers.map((layer, index) => (
				<div
					key={layer.id}
					data-cover-tint-layer=""
					className={`absolute inset-0 ${
						index === layers.length - 1 && layers.length > 1
							? 'cover-tint-in'
							: ''
					}`}
					style={{ background: layer.background }}
				/>
			))}
		</div>
	);
}
