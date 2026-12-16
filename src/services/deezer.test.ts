import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	getAlbumTracks,
	getArtistTopTracks,
	getChartTracks,
	getTrackById,
	searchAlbums,
	searchArtists,
	searchTracks
} from './deezer';

const mockFetch = (data: unknown, ok = true) => {
	const fetchMock = vi.fn(async () => ({
		ok,
		json: async () => data
	}));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
};

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('deezer service', () => {
	it('requests the mixed search by default and track filter on demand', async () => {
		const fetchMock = mockFetch({ data: [{ id: 1 }] });

		await searchTracks('daft punk');
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/deezer/search?q=daft+punk&type=all'
		);

		await searchTracks('silence', 'track');
		expect(fetchMock).toHaveBeenLastCalledWith(
			'/api/deezer/search?q=silence&type=track'
		);
	});

	it('requests chart top tracks for the Home tab', async () => {
		const fetchMock = mockFetch({ data: [{ id: 7 }] });

		const tracks = await getChartTracks();
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/deezer/search?chart=tracks'
		);
		expect(tracks).toEqual([{ id: 7 }]);
	});

	it('requests artist and album searches', async () => {
		const fetchMock = mockFetch({ data: [] });

		await searchArtists('daft punk');
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/deezer/search?q=daft+punk&type=artist'
		);

		await searchAlbums('discovery');
		expect(fetchMock).toHaveBeenLastCalledWith(
			'/api/deezer/search?q=discovery&type=album'
		);
	});

	it('requests artist top tracks by id', async () => {
		const fetchMock = mockFetch({ data: [{ id: 11 }] });

		await expect(getArtistTopTracks(27)).resolves.toEqual([{ id: 11 }]);
		expect(fetchMock).toHaveBeenCalledWith('/api/deezer/search?artistId=27');
	});

	it('fills album metadata into album tracklist entries', async () => {
		mockFetch({
			data: [
				{
					id: 21,
					title: 'One More Time',
					preview: 'https://example.com/21.mp3',
					duration: 320,
					artist: { id: 27, name: 'Daft Punk' }
				}
			]
		});

		const tracks = await getAlbumTracks({
			id: 302127,
			title: 'Discovery',
			cover_medium: 'https://example.com/discovery.jpg',
			artist: { id: 27, name: 'Daft Punk' }
		});

		expect(tracks[0].album).toEqual({
			id: 302127,
			title: 'Discovery',
			cover_medium: 'https://example.com/discovery.jpg'
		});
	});

	it('throws on a failed response and returns [] for blank queries', async () => {
		mockFetch({}, false);
		await expect(searchArtists('daft')).rejects.toThrow(
			'Failed to fetch from Deezer'
		);
		await expect(searchTracks('   ')).resolves.toEqual([]);
	});
	it('looks up a single track for preview refresh', async () => {
		const fetchMock = mockFetch({
			id: 42,
			title: 'Midnight City',
			preview: 'https://example.com/fresh.mp3'
		});

		const track = await getTrackById(42);
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/deezer/search?trackId=42'
		);
		expect(track?.preview).toBe('https://example.com/fresh.mp3');
	});

	it('returns null when a track has no preview anymore', async () => {
		mockFetch({ id: 42, title: 'Midnight City', preview: '' });
		expect(await getTrackById(42)).toBeNull();
	});
});
