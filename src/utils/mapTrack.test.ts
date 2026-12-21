import { describe, expect, it } from 'vitest';

import { mapDeezerToTrack } from './mapTrack';

describe('mapDeezerToTrack', () => {
	it('maps Deezer metadata to the player track shape', () => {
		expect(
			mapDeezerToTrack({
				id: 42,
				title: 'Midnight City',
				preview: 'https://example.com/preview.mp3',
				duration: 30,
				artist: { name: 'M83' },
				album: {
					id: 123,
					title: "Hurry Up, We're Dreaming",
					cover_medium: 'https://example.com/cover.jpg'
				}
			})
		).toEqual({
			id: 42,
			title: 'Midnight City',
			artist: 'M83',
			album: "Hurry Up, We're Dreaming",
			albumId: 123,
			cover: 'https://example.com/cover.jpg',
			previewUrl: 'https://example.com/preview.mp3',
			duration: 30
		});
	});
});
