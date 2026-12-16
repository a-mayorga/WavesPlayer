import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePlayerStore } from '@/components/common/Player/player.store';
import Home from './Home';

const deezerTrack = (id: number, preview = `https://example.com/${id}.mp3`) => ({
	id,
	title: `Track ${id}`,
	preview,
	duration: 30,
	artist: { id: 100 + id, name: `Artist ${id}` },
	album: {
		id: 200 + id,
		title: `Album ${id}`,
		cover_medium: `https://example.com/${id}.jpg`
	}
});

const deezerArtist = {
	id: 27,
	name: 'Daft Punk',
	picture_medium: 'https://example.com/daft.jpg',
	nb_fan: 5200000,
	nb_album: 38
};

const deezerAlbum = {
	id: 302127,
	title: 'Discovery',
	cover_medium: 'https://example.com/discovery.jpg',
	nb_tracks: 14,
	release_date: '2001-03-12',
	artist: { id: 27, name: 'Daft Punk' }
};

const mocks = vi.hoisted(() => ({
	tracks: [] as ReturnType<typeof deezerTrack>[],
	artists: [] as (typeof deezerArtist)[],
	albums: [] as (typeof deezerAlbum)[],
	topTracks: [] as ReturnType<typeof deezerTrack>[],
	albumTracks: [] as ReturnType<typeof deezerTrack>[],
	artistsError: false,
	refetchArtists: vi.fn(),
	searchTracksCalls: [] as [string, string, boolean][]
}));

vi.mock('@/hooks/useSearchTracks', () => ({
	useSearchTracks: (query: string, filter: string, enabled: boolean) => {
		mocks.searchTracksCalls.push([query, filter, enabled]);
		return {
			data: enabled && query ? mocks.tracks : [],
			isLoading: false,
			isError: false,
			refetch: vi.fn()
		};
	},
	useSearchArtists: (query: string, enabled: boolean) => ({
		data: enabled && query ? mocks.artists : [],
		isLoading: false,
		isError: enabled && mocks.artistsError,
		refetch: mocks.refetchArtists
	}),
	useSearchAlbums: (query: string, enabled: boolean) => ({
		data: enabled && query ? mocks.albums : [],
		isLoading: false,
		isError: false,
		refetch: vi.fn()
	}),
	useArtistTopTracks: (artistId: number | null) => ({
		data: artistId ? mocks.topTracks : undefined,
		isLoading: false,
		isError: false,
		refetch: vi.fn()
	}),
	useAlbumTracks: (album: { id: number } | null) => ({
		data: album ? mocks.albumTracks : undefined,
		isLoading: false,
		isError: false,
		refetch: vi.fn()
	})
}));

async function searchFor(user: ReturnType<typeof userEvent.setup>, text = 'daft') {
	await user.type(
		screen.getByRole('textbox', { name: /search songs/i }),
		text
	);
}

describe('Home search views and filters', () => {
	beforeEach(() => {
		window.localStorage.clear();
		mocks.tracks = [deezerTrack(1), deezerTrack(2, ''), deezerTrack(3)];
		mocks.artists = [deezerArtist];
		mocks.albums = [deezerAlbum];
		mocks.topTracks = [deezerTrack(11), deezerTrack(12)];
		mocks.albumTracks = [deezerTrack(21), deezerTrack(22)];
		mocks.artistsError = false;
		mocks.refetchArtists.mockClear();
		mocks.searchTracksCalls = [];
		usePlayerStore.setState({
			currentTrack: null,
			queue: [],
			queueIndex: -1,
			currentEntryId: null,
			isPlaying: false,
			currentTime: 0,
			duration: 0,
			progress: 0,
			seekRequest: null,
			isFullscreenOpen: false
		});
	});

	it('queues the playable results when a track is tapped', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);

		await user.click(
			await screen.findByRole('button', { name: 'Play Track 3 by Artist 3' })
		);

		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 3]);
		expect(state.queueIndex).toBe(1);
		expect(state.currentTrack?.id).toBe(3);
		expect(state.isPlaying).toBe(true);
	});

	it('disables results without a preview', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);

		expect(
			await screen.findByRole('button', { name: 'Play Track 2 by Artist 2' })
		).toBeDisabled();
		expect(
			screen.queryByRole('button', { name: 'Add Track 2 to queue' })
		).not.toBeInTheDocument();
	});

	it('adds to the queue without interrupting playback', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);

		await user.click(
			await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' })
		);
		usePlayerStore.setState({ currentTime: 9 });

		await user.click(
			screen.getByRole('button', { name: 'Add Track 3 to queue' })
		);

		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 3, 3]);
		expect(state.queueIndex).toBe(0);
		expect(state.currentTime).toBe(9);
		expect(
			screen.getByRole('button', { name: 'Track 3 added to queue' })
		).toBeInTheDocument();
	});

	it('switches to grid view, persists it, and still queues and adds', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		await user.click(screen.getByRole('button', { name: 'Grid view' }));

		expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		expect(window.localStorage.getItem('wavesplayer:search-view')).toBe(
			'grid'
		);

		await user.click(
			screen.getByRole('button', { name: 'Add Track 3 to queue' })
		);
		expect(usePlayerStore.getState().queue.map(e => e.track.id)).toEqual([3]);

		await user.click(
			screen.getByRole('button', { name: 'Play Track 1 by Artist 1' })
		);
		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([1, 3]);
		expect(state.currentTrack?.id).toBe(1);
	});

	it('restores the stored grid preference on mount', async () => {
		window.localStorage.setItem('wavesplayer:search-view', 'grid');
		render(<Home />);

		expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute(
			'aria-pressed',
			'false'
		);
	});

	it('uses the track-title filter for the Tracks chip', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user, 'silence');
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		await user.click(screen.getByRole('button', { name: 'Tracks' }));

		expect(screen.getByRole('button', { name: 'Tracks' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		expect(mocks.searchTracksCalls).toContainEqual(['silence', 'track', true]);
	});

	it('drills into an artist top tracks and queues from there', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		await user.click(screen.getByRole('button', { name: 'Artists' }));
		expect(await screen.findByText(/5\.2M fans/)).toBeInTheDocument();

		await user.click(
			screen.getByRole('button', { name: 'View top tracks by Daft Punk' })
		);

		expect(
			await screen.findByRole('heading', { name: 'Daft Punk' })
		).toBeInTheDocument();
		await user.click(
			screen.getByRole('button', { name: 'Play Track 12 by Artist 12' })
		);

		const state = usePlayerStore.getState();
		expect(state.queue.map(entry => entry.track.id)).toEqual([11, 12]);
		expect(state.queueIndex).toBe(1);

		await user.click(
			screen.getByRole('button', { name: 'Back to search results' })
		);
		expect(
			await screen.findByRole('button', {
				name: 'View top tracks by Daft Punk'
			})
		).toBeInTheDocument();
	});

	it('drills into an album tracklist and queues from there', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user, 'discovery');
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		await user.click(screen.getByRole('button', { name: 'Albums' }));
		expect(await screen.findByText(/2001 · 14 tracks/)).toBeInTheDocument();

		await user.click(
			screen.getByRole('button', {
				name: 'View tracks from Discovery by Daft Punk'
			})
		);

		expect(
			await screen.findByRole('heading', { name: 'Discovery' })
		).toBeInTheDocument();
		await user.click(
			screen.getByRole('button', { name: 'Add Track 22 to queue' })
		);
		expect(usePlayerStore.getState().queue.map(e => e.track.id)).toEqual([22]);
	});

	it('shows an empty state per filter', async () => {
		mocks.artists = [];
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user, 'zzzz');
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		await user.click(screen.getByRole('button', { name: 'Artists' }));

		expect(
			await screen.findByText('No artists found for “zzzz”.')
		).toBeInTheDocument();
	});

	it('shows an error state with retry', async () => {
		mocks.artistsError = true;
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		await user.click(screen.getByRole('button', { name: 'Artists' }));
		await user.click(
			await screen.findByRole('button', { name: 'Try again' })
		);

		expect(mocks.refetchArtists).toHaveBeenCalledTimes(1);
	});
});
