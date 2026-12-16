import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	FAVORITES_STORAGE_KEY,
	loadFavorites,
	useFavoritesStore
} from './favorites.store';

const track = (id: number) => ({
	id,
	title: `Track ${id}`,
	artist: `Artist ${id}`,
	album: `Album ${id}`,
	cover: `https://example.com/${id}.jpg`,
	previewUrl: `https://example.com/${id}.mp3`,
	duration: 30
});

describe('favorites store', () => {
	beforeEach(() => {
		window.localStorage.clear();
		useFavoritesStore.setState({ favorites: [] });
	});

	it('toggles a favorite on and off', () => {
		const { toggleFavorite, isFavorite } = useFavoritesStore.getState();

		toggleFavorite(track(1));
		expect(isFavorite(1)).toBe(true);
		expect(useFavoritesStore.getState().favorites).toHaveLength(1);

		toggleFavorite(track(1));
		expect(isFavorite(1)).toBe(false);
		expect(useFavoritesStore.getState().favorites).toHaveLength(0);
	});

	it('ignores tracks without a Deezer id', () => {
		useFavoritesStore
			.getState()
			.toggleFavorite({ ...track(1), id: undefined });
		expect(useFavoritesStore.getState().favorites).toHaveLength(0);
	});

	it('orders most recently added first and dedupes by id', () => {
		vi.useFakeTimers();
		try {
			vi.setSystemTime(1000);
			useFavoritesStore.getState().toggleFavorite(track(1));
			vi.setSystemTime(2000);
			useFavoritesStore.getState().toggleFavorite(track(2));
			vi.setSystemTime(3000);
			useFavoritesStore.getState().toggleFavorite(track(3));

			expect(
				useFavoritesStore.getState().favorites.map(f => f.id)
			).toEqual([3, 2, 1]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('persists to localStorage and reloads', () => {
		useFavoritesStore.getState().toggleFavorite(track(7));

		const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
		expect(raw).toBeTruthy();
		expect(JSON.parse(raw as string).version).toBe(1);

		const loaded = loadFavorites();
		expect(loaded).toHaveLength(1);
		expect(loaded[0]).toMatchObject({
			id: 7,
			title: 'Track 7',
			artist: 'Artist 7',
			album: 'Album 7',
			previewUrl: 'https://example.com/7.mp3',
			duration: 30
		});
	});

	it('falls back to empty on corrupt stored data', () => {
		window.localStorage.setItem(FAVORITES_STORAGE_KEY, '{not json');
		expect(loadFavorites()).toEqual([]);

		window.localStorage.setItem(
			FAVORITES_STORAGE_KEY,
			JSON.stringify({ version: 1, favorites: 'nope' })
		);
		expect(loadFavorites()).toEqual([]);
	});

	it('keeps only valid, deduped entries from stored data', () => {
		window.localStorage.setItem(
			FAVORITES_STORAGE_KEY,
			JSON.stringify({
				version: 1,
				favorites: [
					{ ...track(1), addedAt: 100 },
					{ ...track(1), addedAt: 200 },
					{ id: 'bad', title: 'Nope' },
					{ ...track(2), previewUrl: '', addedAt: 300 },
					null,
					{ ...track(3), addedAt: 400 }
				]
			})
		);

		expect(loadFavorites().map(f => f.id)).toEqual([3, 1]);
	});

	it('updates preview URLs and persists the refresh', () => {
		useFavoritesStore.getState().toggleFavorite(track(1));
		useFavoritesStore
			.getState()
			.updatePreviewUrls(new Map([[1, 'https://example.com/fresh.mp3']]));

		const [favorite] = useFavoritesStore.getState().favorites;
		expect(favorite.previewUrl).toBe('https://example.com/fresh.mp3');
		expect(favorite.previewRefreshedAt).toBeGreaterThan(0);
		expect(loadFavorites()[0].previewUrl).toBe(
			'https://example.com/fresh.mp3'
		);
	});
});
