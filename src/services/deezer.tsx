import type {
	DeezerAlbum,
	DeezerArtist,
	DeezerTrack,
	SearchFilter
} from '@/types/deezer.types';

async function fetchDeezerList<T>(params: Record<string, string>): Promise<T[]> {
	const search = new URLSearchParams(params);
	const res = await fetch(`/api/deezer/search?${search.toString()}`);

	if (!res.ok) {
		throw new Error('Failed to fetch from Deezer');
	}

	const data = await res.json();
	return Array.isArray(data?.data) ? data.data : [];
}

/**
 * Track search. `all` is the mixed catalog search; `track` restricts
 * matching to track titles via Deezer's advanced search syntax
 * (applied by the proxy).
 */
export const searchTracks = async (
	query: string,
	filter: Extract<SearchFilter, 'all' | 'track'> = 'all'
): Promise<DeezerTrack[]> => {
	if (!query.trim()) return [];
	return fetchDeezerList<DeezerTrack>({ q: query, type: filter });
};

/** Deezer chart top tracks, shown on the mobile Home tab. */
export const getChartTracks = async (): Promise<DeezerTrack[]> =>
	fetchDeezerList<DeezerTrack>({ chart: 'tracks' });

export const searchArtists = async (
	query: string
): Promise<DeezerArtist[]> => {
	if (!query.trim()) return [];
	return fetchDeezerList<DeezerArtist>({ q: query, type: 'artist' });
};

export const searchAlbums = async (
	query: string
): Promise<DeezerAlbum[]> => {
	if (!query.trim()) return [];
	return fetchDeezerList<DeezerAlbum>({ q: query, type: 'album' });
};

export const getArtistTopTracks = async (
	artistId: number
): Promise<DeezerTrack[]> =>
	fetchDeezerList<DeezerTrack>({ artistId: String(artistId) });

/**
 * Album tracklists do not repeat the album object on every track, so
 * fill it in from the album the user tapped to keep covers and album
 * names in the player and queue.
 */
export const getAlbumTracks = async (
	album: DeezerAlbum
): Promise<DeezerTrack[]> => {
	const tracks = await fetchDeezerList<DeezerTrack>({
		albumId: String(album.id)
	});
	return tracks.map(track => ({
		...track,
		artist: track.artist ?? album.artist,
		album: track.album ?? {
			id: album.id,
			title: album.title,
			cover_medium: album.cover_medium
		}
	}));
};

/**
 * Single-track lookup, used to refresh the signed preview URL of a
 * locally stored favorite. Returns null when Deezer has no playable
 * preview for the track anymore.
 */
export const getTrackById = async (
	trackId: number
): Promise<DeezerTrack | null> => {
	const search = new URLSearchParams({ trackId: String(trackId) });
	const res = await fetch(`/api/deezer/search?${search.toString()}`);
	if (!res.ok) {
		throw new Error('Failed to fetch from Deezer');
	}
	const data = await res.json();
	return data && typeof data.id === 'number' && data.preview ? data : null;
};
