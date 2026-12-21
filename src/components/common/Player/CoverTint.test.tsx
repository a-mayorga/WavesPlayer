import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CoverTint } from './CoverTint';
import { usePlayerStore } from './player.store';
import {
	clearCoverColorCache,
	paletteFromColor
} from '@/utils/coverColor';

const redPalette = paletteFromColor({ h: 356, s: 0.8, l: 0.45 });
const tealPalette = paletteFromColor({ h: 183, s: 0.85, l: 0.4 });

const layers = (variant: 'fullscreen' | 'mini') =>
	screen
		.getByTestId(`cover-tint-${variant}`)
		.querySelectorAll('[data-cover-tint-layer]');

beforeEach(() => {
	clearCoverColorCache();
	usePlayerStore.setState({ currentTrack: null });
	document.documentElement.classList.remove('dark', 'light');
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	document.documentElement.classList.remove('dark', 'light');
});

describe('CoverTint', () => {
	it('renders the deep tint in the dark theme', () => {
		document.documentElement.classList.add('dark');
		render(<CoverTint variant="fullscreen" palette={redPalette} />);
		const [layer] = layers('fullscreen');
		// jsdom normalizes hsl() to rgba() in the style attribute:
		// hsl(356 78% 32% / 0.36) is rgba(145, 18, 26, 0.36).
		expect(layer.getAttribute('style')).toContain('rgba(145, 18, 26, 0.36)');
	});

	it('renders the pastel tint in the light theme', () => {
		document.documentElement.classList.add('light');
		render(<CoverTint variant="fullscreen" palette={redPalette} />);
		const [layer] = layers('fullscreen');
		expect(layer.getAttribute('style')).toContain('rgba(245, 163, 169, 0.55)');
	});

	it('follows a theme toggle on <html>', async () => {
		document.documentElement.classList.add('dark');
		render(<CoverTint variant="mini" palette={redPalette} />);
		expect(layers('mini')[0].getAttribute('style')).toContain('rgba(163, 20, 30, 0.16)');

		await act(async () => {
			document.documentElement.classList.replace('dark', 'light');
			// MutationObserver callbacks are microtasks in jsdom.
			await Promise.resolve();
		});
		const current = layers('mini');
		expect(
			current[current.length - 1].getAttribute('style')
		).toContain('rgba(246, 172, 177, 0.24)');
	});

	it('crossfades to the next palette, then drops the old layer', () => {
		vi.useFakeTimers();
		document.documentElement.classList.add('dark');
		const { rerender } = render(
			<CoverTint variant="fullscreen" palette={redPalette} />
		);
		expect(layers('fullscreen')).toHaveLength(1);

		rerender(<CoverTint variant="fullscreen" palette={tealPalette} />);
		const during = layers('fullscreen');
		expect(during).toHaveLength(2);
		expect(during[1].className).toContain('cover-tint-in');
		expect(during[1].getAttribute('style')).toContain('rgba(18, 139, 145, 0.36)');

		act(() => {
			vi.advanceTimersByTime(700);
		});
		const after = layers('fullscreen');
		expect(after).toHaveLength(1);
		expect(after[0].getAttribute('style')).toContain('rgba(18, 139, 145, 0.36)');
	});

	it('replaces the tint instantly with prefers-reduced-motion', () => {
		vi.stubGlobal(
			'matchMedia',
			vi.fn((query: string) => ({
				matches: query.includes('prefers-reduced-motion'),
				media: query,
				addEventListener: vi.fn(),
				removeEventListener: vi.fn()
			}))
		);
		document.documentElement.classList.add('dark');
		const { rerender } = render(
			<CoverTint variant="fullscreen" palette={redPalette} />
		);
		rerender(<CoverTint variant="fullscreen" palette={tealPalette} />);
		const current = layers('fullscreen');
		expect(current).toHaveLength(1);
		expect(current[0].className).not.toContain('cover-tint-in');
		expect(current[0].getAttribute('style')).toContain('rgba(18, 139, 145, 0.36)');
	});

	it('shows the app violet/blue fallback before extraction lands', () => {
		document.documentElement.classList.add('dark');
		usePlayerStore.setState({
			currentTrack: {
				id: 1,
				albumId: 2,
				title: 'Song',
				artist: 'Artist',
				cover: 'https://example.com/cover.jpg',
				previewUrl: 'https://example.com/preview.mp3'
			}
		});
		render(<CoverTint variant="fullscreen" />);
		const [layer] = layers('fullscreen');
		// Violet primary, blue secondary: the identity gradient.
		expect(layer.getAttribute('style')).toContain('rgba(56, 18, 145, 0.36)');
		expect(layer.getAttribute('style')).toContain('rgba(16, 58, 127, 0.2)');
	});
});
