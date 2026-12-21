import { create } from 'zustand';

import type { Track } from '@/components/common/Player/player.store';

/**
 * A favorited track, stored locally (no backend/auth). Carries
 * everything needed to render and play without refetching; the
 * preview URL is signed and rotates, so `previewRefreshedAt` tracks
 * when it was last refreshed from Deezer.
 */
export type FavoriteTrack = {
	id: number;
	title: string;
	artist: string;
	album?: string;
	albumId?: number;
	cover: string;
	previewUrl: string;
	duration?: number;
	addedAt: number;
	previewRefreshedAt?: number;
};

export const FAVORITES_STORAGE_KEY = 'wavesplayer:favorites:v1';

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

const isNonEmptyString = (value: unknown): value is string =>
	typeof value === 'string' && value.trim().length > 0;

function parseFavorite(value: unknown): FavoriteTrack | null {
	if (!isRecord(value)) return null;
	const { id, title, artist, album, albumId, cover, previewUrl, duration } =
		value;
	if (
		typeof id !== 'number' ||
		!Number.isSafeInteger(id) ||
		id <= 0 ||
		!isNonEmptyString(title) ||
		!isNonEmptyString(artist) ||
		!isNonEmptyString(cover) ||
		!isNonEmptyString(previewUrl)
	) {
		return null;
	}
	return {
		id,
		title,
		artist,
		album: isNonEmptyString(album) ? album : undefined,
		albumId:
			typeof albumId === 'number' &&
			Number.isSafeInteger(albumId) &&
			albumId > 0
				? albumId
				: undefined,
		cover,
		previewUrl,
		duration:
			typeof duration === 'number' && Number.isFinite(duration) && duration > 0
				? duration
				: undefined,
		addedAt:
			typeof value.addedAt === 'number' && Number.isFinite(value.addedAt)
				? value.addedAt
				: 0,
		previewRefreshedAt:
			typeof value.previewRefreshedAt === 'number' &&
			Number.isFinite(value.previewRefreshedAt)
				? value.previewRefreshedAt
				: undefined
	};
}

/**
 * Load favorites from localStorage. Any corrupt or unexpected data
 * (bad JSON, wrong shape, invalid entries) degrades to the valid
 * subset — or an empty list — instead of breaking the app.
 */
export function loadFavorites(): FavoriteTrack[] {
	try {
		const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		const list = isRecord(parsed) ? parsed.favorites : parsed;
		if (!Array.isArray(list)) return [];

		const seen = new Set<number>();
		const favorites: FavoriteTrack[] = [];
		for (const entry of list) {
			const favorite = parseFavorite(entry);
			if (favorite && !seen.has(favorite.id)) {
				seen.add(favorite.id);
				favorites.push(favorite);
			}
		}
		// Most recently added first.
		return favorites.sort((a, b) => b.addedAt - a.addedAt);
	} catch {
		return [];
	}
}

function persistFavorites(favorites: FavoriteTrack[]) {
	try {
		window.localStorage.setItem(
			FAVORITES_STORAGE_KEY,
			JSON.stringify({ version: 1, favorites })
		);
	} catch {
		// Storage full/blocked: favorites still work for the session.
	}
}

type FavoritesState = {
	favorites: FavoriteTrack[];
	toggleFavorite: (track: Track) => void;
	removeFavorite: (id: number) => void;
	isFavorite: (id: number | undefined) => boolean;
	/** Apply freshly fetched preview URLs, keyed by Deezer track id. */
	updatePreviewUrls: (previews: Map<number, string>) => void;
};

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
	favorites: loadFavorites(),

	toggleFavorite: track => {
		if (!track.id) return;
		const { favorites } = get();
		const exists = favorites.some(favorite => favorite.id === track.id);
		const next = exists
			? favorites.filter(favorite => favorite.id !== track.id)
			: [
					{
						id: track.id,
						title: track.title,
						artist: track.artist,
						album: track.album,
					albumId: track.albumId,
						cover: track.cover,
						previewUrl: track.previewUrl,
						duration: track.duration,
						addedAt: Date.now(),
						previewRefreshedAt: Date.now()
					},
					...favorites
				];
		persistFavorites(next);
		set({ favorites: next });
	},

	removeFavorite: id => {
		const next = get().favorites.filter(favorite => favorite.id !== id);
		persistFavorites(next);
		set({ favorites: next });
	},

	isFavorite: id =>
		id !== undefined && get().favorites.some(favorite => favorite.id === id),

	updatePreviewUrls: previews => {
		if (previews.size === 0) return;
		const now = Date.now();
		const next = get().favorites.map(favorite => {
			const previewUrl = previews.get(favorite.id);
			return previewUrl
				? { ...favorite, previewUrl, previewRefreshedAt: now }
				: favorite;
		});
		persistFavorites(next);
		set({ favorites: next });
	}
}));

/** Selector factory: `useFavoritesStore(selectIsFavorite(track.id))`. */
export const selectIsFavorite =
	(id: number | undefined) =>
	(state: FavoritesState): boolean =>
		id !== undefined && state.favorites.some(favorite => favorite.id === id);
