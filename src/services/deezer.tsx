import type { DeezerTrack } from '@/types/deezer.types';

export const searchTracks = async (query: string): Promise<DeezerTrack[]> => {
	if (!query) return [];

	const res = await fetch(`/api/deezer/search?q=${encodeURIComponent(query)}`);

	if (!res.ok) {
		throw new Error('Failed to fetch tracks');
	}

	const data = await res.json();
	return data.data;
};
