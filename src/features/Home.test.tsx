import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePlayerStore } from '@/components/common/Player/player.store';
import { useFavoritesStore } from './favorites.store';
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
	chartTracks: [] as ReturnType<typeof deezerTrack>[],
	artistsError: false,
	refetchArtists: vi.fn(),
	searchTracksCalls: [] as [string, string, boolean][],
	getTrackById: vi.fn()
}));

vi.mock('@/services/deezer', () => ({
	getTrackById: (id: number) => mocks.getTrackById(id)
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
	useChartTracks: (enabled: boolean) => ({
		data: enabled ? mocks.chartTracks : [],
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
		Object.defineProperty(window, 'innerWidth', {
			configurable: true,
			value: 1024
		});
		mocks.tracks = [deezerTrack(1), deezerTrack(2, ''), deezerTrack(3)];
		mocks.artists = [deezerArtist];
		mocks.albums = [deezerAlbum];
		mocks.topTracks = [deezerTrack(11), deezerTrack(12)];
		mocks.albumTracks = [deezerTrack(21), deezerTrack(22)];
		mocks.chartTracks = [deezerTrack(31), deezerTrack(32)];
		mocks.artistsError = false;
		mocks.refetchArtists.mockClear();
		mocks.searchTracksCalls = [];
		mocks.getTrackById.mockReset();
		mocks.getTrackById.mockResolvedValue(null);
		useFavoritesStore.setState({ favorites: [] });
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
	it('favorites a track from the list without playing it', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

		const heart = screen.getByRole('button', {
			name: 'Add Track 1 to favorites'
		});
		expect(heart).toHaveAttribute('aria-pressed', 'false');
		await user.click(heart);

		expect(useFavoritesStore.getState().isFavorite(1)).toBe(true);
		expect(usePlayerStore.getState().currentTrack).toBeNull();
		expect(
			screen.getByRole('button', { name: 'Remove Track 1 from favorites' })
		).toHaveAttribute('aria-pressed', 'true');
		// Count badge on the Favorites chip.
		expect(screen.getByRole('button', { name: /Favorites/ })).toHaveTextContent(
			'1'
		);
	});

	it('shows the favorites empty state without a query', async () => {
		const user = userEvent.setup();
		render(<Home />);

		await user.click(screen.getByRole('button', { name: /Favorites/ }));

		expect(screen.getByText('No favorites yet')).toBeInTheDocument();
	});

	it('plays favorites as a queue and unfavorites while playing', async () => {
		const user = userEvent.setup();
		useFavoritesStore.getState().toggleFavorite({
			id: 1,
			title: 'Track 1',
			artist: 'Artist 1',
			album: 'Album 1',
			cover: 'https://example.com/1.jpg',
			previewUrl: 'https://example.com/1.mp3',
			duration: 30
		});
		useFavoritesStore.getState().toggleFavorite({
			id: 3,
			title: 'Track 3',
			artist: 'Artist 3',
			album: 'Album 3',
			cover: 'https://example.com/3.jpg',
			previewUrl: 'https://example.com/3.mp3',
			duration: 30
		});
		render(<Home />);

		await user.click(screen.getByRole('button', { name: /Favorites/ }));
		// Most recently added first.
		await user.click(
			await screen.findByRole('button', { name: 'Play Track 3 by Artist 3' })
		);
		expect(usePlayerStore.getState().queue.map(e => e.track.id)).toEqual([
			3, 1
		]);
		expect(usePlayerStore.getState().isPlaying).toBe(true);

		// Removing the playing track from favorites keeps playback going.
		await user.click(
			screen.getByRole('button', { name: 'Remove Track 3 from favorites' })
		);
		expect(useFavoritesStore.getState().isFavorite(3)).toBe(false);
		expect(usePlayerStore.getState().currentTrack?.id).toBe(3);
		expect(usePlayerStore.getState().isPlaying).toBe(true);
		expect(
			screen.queryByRole('button', { name: 'Play Track 3 by Artist 3' })
		).not.toBeInTheDocument();
	});

	it('favorites from grid cards', async () => {
		const user = userEvent.setup();
		render(<Home />);
		await searchFor(user);
		await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });
		await user.click(screen.getByRole('button', { name: 'Grid view' }));

		await user.click(
			screen.getByRole('button', { name: 'Add Track 3 to favorites' })
		);
		expect(useFavoritesStore.getState().isFavorite(3)).toBe(true);
		expect(usePlayerStore.getState().currentTrack).toBeNull();
	});

	it('refreshes stale favorite preview URLs when the view opens', async () => {
		const user = userEvent.setup();
		useFavoritesStore.setState({
			favorites: [
				{
					id: 9,
					title: 'Old Favorite',
					artist: 'Artist 9',
					cover: 'https://example.com/9.jpg',
					previewUrl: 'https://example.com/stale.mp3',
					addedAt: Date.now() - 7 * 24 * 60 * 60 * 1000,
					previewRefreshedAt: Date.now() - 7 * 24 * 60 * 60 * 1000
				}
			]
		});
		mocks.getTrackById.mockResolvedValue({
			id: 9,
			title: 'Old Favorite',
			preview: 'https://example.com/fresh.mp3',
			duration: 30,
			artist: { name: 'Artist 9' },
			album: { title: 'Album 9', cover_medium: 'https://example.com/9.jpg' }
		});
		render(<Home />);

		await user.click(screen.getByRole('button', { name: /Favorites/ }));

		await waitFor(() =>
			expect(useFavoritesStore.getState().favorites[0].previewUrl).toBe(
				'https://example.com/fresh.mp3'
			)
		);
		expect(mocks.getTrackById).toHaveBeenCalledWith(9);
	});

	describe('mobile tab bar', () => {
		beforeEach(() => {
			Object.defineProperty(window, 'innerWidth', {
				configurable: true,
				value: 390
			});
			vi.stubGlobal(
				'matchMedia',
				vi.fn().mockImplementation((query: string) => ({
					matches: true,
					media: query,
					onchange: null,
					addEventListener: vi.fn(),
					removeEventListener: vi.fn(),
					addListener: vi.fn(),
					removeListener: vi.fn(),
					dispatchEvent: vi.fn()
				}))
			);
		});

		it('shows Home with chart tracks and queues them on tap', async () => {
			const user = userEvent.setup();
			render(<Home />);

			const homeTab = await screen.findByRole('tab', { name: 'Home' });
			expect(homeTab).toHaveAttribute('aria-selected', 'true');
			// Bottom-attached bar (not floating): flush to the edge with
			// a 1px top divider, vertical icon-over-label tabs.
			const tabBar = screen.getByTestId('mobile-tab-bar');
			expect(tabBar.className).toContain('inset-x-0');
			expect(tabBar.className).toContain('bottom-0');
			expect(tabBar.className).toContain('border-t');
			// Visible white/gray divider between player and tabs.
			expect(tabBar.className).toContain('border-gray-300');
			expect(tabBar.className).toContain('dark:border-white/30');
			expect(tabBar.className).not.toContain('rounded-full');
			expect(homeTab.className).toContain('flex-col');
			// No top indicator on the selected tab; the gradient lives
			// on the icon (stroke) and label (clipped background).
			expect(homeTab.querySelector('.absolute')).toBeNull();
			expect(homeTab.querySelector('svg')?.getAttribute('stroke')).toBe(
				'url(#mobile-tab-gradient)'
			);
			const homeLabel = homeTab.querySelector('span');
			expect(homeLabel?.getAttribute('style')).toContain(
				'var(--waves-gradient)'
			);
			expect(homeLabel?.getAttribute('style')).toContain(
				'background-clip: text'
			);
			expect(homeLabel?.style.color).toBe('transparent');
			// Inactive tabs stay muted, without the gradient.
			const searchTab = screen.getByRole('tab', { name: 'Search' });
			expect(searchTab.className).toContain('text-muted-foreground');
			expect(
				searchTab.querySelector('svg')?.getAttribute('stroke')
			).not.toBe('url(#mobile-tab-gradient)');
			expect(screen.getByText('Top tracks')).toBeInTheDocument();
			expect(screen.getByText('Your favorites')).toBeInTheDocument();

			await user.click(
				screen.getByRole('button', { name: 'Play Track 32 by Artist 32' })
			);
			expect(usePlayerStore.getState().queue.map(e => e.track.id)).toEqual([
				31, 32
			]);
			expect(usePlayerStore.getState().queueIndex).toBe(1);
		});

		it('switches to Search without a Favorites chip and preserves query', async () => {
			const user = userEvent.setup();
			render(<Home />);
			await screen.findByRole('tab', { name: 'Search' });

			await user.click(screen.getByRole('tab', { name: 'Search' }));
			expect(screen.getByRole('tab', { name: 'Search' })).toHaveAttribute(
				'aria-selected',
				'true'
			);
			expect(
				screen.queryByRole('button', { name: /^Favorites/ })
			).not.toBeInTheDocument();

			await searchFor(user);
			await screen.findByRole('button', { name: 'Play Track 1 by Artist 1' });

			await user.click(screen.getByRole('tab', { name: 'Home' }));
			await user.click(screen.getByRole('tab', { name: 'Search' }));
			expect(
				screen.getByRole('textbox', { name: /search songs/i })
			).toHaveValue('daft');
			expect(
				screen.getByRole('button', { name: 'Play Track 1 by Artist 1' })
			).toBeInTheDocument();
		});

		it('plays favorites as a queue from the Favorites tab', async () => {
			const user = userEvent.setup();
			useFavoritesStore.getState().toggleFavorite({
				id: 1,
				title: 'Track 1',
				artist: 'Artist 1',
				album: 'Album 1',
				cover: 'https://example.com/1.jpg',
				previewUrl: 'https://example.com/1.mp3',
				duration: 30
			});
			render(<Home />);

			const favoritesTab = await screen.findByRole('tab', {
				name: 'Favorites'
			});
			// No count badge on the tab, even with a favorite saved.
			expect(favoritesTab.textContent).toBe('Favorites');
			await user.click(favoritesTab);
			await user.click(
				screen.getByRole('button', { name: 'Play Track 1 by Artist 1' })
			);
			expect(usePlayerStore.getState().queue.map(e => e.track.id)).toEqual([
				1
			]);
			expect(usePlayerStore.getState().isPlaying).toBe(true);
		});

		it('hides the tab bar on desktop', () => {
			Object.defineProperty(window, 'innerWidth', {
				configurable: true,
				value: 1280
			});
			render(<Home />);
			expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
			expect(
				screen.getByRole('button', { name: /Favorites/ })
			).toBeInTheDocument();
		});
	});
});
