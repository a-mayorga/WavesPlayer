import {
	ArrowLeft,
	AudioLines,
	Check,
	Heart,
	LayoutGrid,
	List,
	ListPlus,
	Play
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { FavoriteButton } from '@/components/common/FavoriteButton';
import {
	MobileTabBar,
	type MobileTab
} from '@/components/layout/MobileTabBar';
import { useIsMobile } from '@/hooks/useMobile';
import { Input } from '@/components/ui/input';
import { useFavoritesStore } from '@/features/favorites.store';
import { getTrackById } from '@/services/deezer';
import { Skeleton } from '@/components/ui/skeleton';
import { mapDeezerToTrack } from '@/utils/mapTrack';
import { usePlayerStore } from '@/components/common/Player/player.store';
import {
	useAlbumTracks,
	useChartTracks,
	useArtistTopTracks,
	useSearchAlbums,
	useSearchArtists,
	useSearchTracks
} from '@/hooks/useSearchTracks';
import type {
	DeezerAlbum,
	DeezerArtist,
	DeezerTrack,
	SearchFilter
} from '@/types/deezer.types';

type ResultsView = 'list' | 'grid';

/** Filter chips: the Deezer search filters plus local favorites. */
type HomeFilter = SearchFilter | 'favorites';

type DrillDown =
	| { kind: 'artist'; artist: DeezerArtist }
	| { kind: 'album'; album: DeezerAlbum };

const VIEW_STORAGE_KEY = 'wavesplayer:search-view';

const FILTERS: { value: HomeFilter; label: string }[] = [
	{ value: 'all', label: 'All' },
	{ value: 'track', label: 'Tracks' },
	{ value: 'artist', label: 'Artists' },
	{ value: 'album', label: 'Albums' },
	{ value: 'favorites', label: 'Favorites' }
];

/** Stored preview URLs are signed; refresh favorites older than this. */
const PREVIEW_REFRESH_AFTER_MS = 60 * 60 * 1000;

const compactNumber = new Intl.NumberFormat(undefined, {
	notation: 'compact',
	maximumFractionDigits: 1
});

function loadStoredView(): ResultsView {
	try {
		return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'grid'
			? 'grid'
			: 'list';
	} catch {
		return 'list';
	}
}

const isPlayable = (track: DeezerTrack) =>
	!!track.preview && track.preview.trim().length > 0;

export default function Home() {
	const [query, setQuery] = useState('');
	const [debouncedQuery, setDebouncedQuery] = useState('');
	const [filter, setFilter] = useState<HomeFilter>('all');
	const [view, setView] = useState<ResultsView>(loadStoredView);
	const [drillDown, setDrillDown] = useState<DrillDown | null>(null);
	// Mobile gets Home/Search/Favorites tabs (floating pill tab bar);
	// desktop keeps the single search view with the Favorites chip.
	// Tab state is session-only; search state lives here so switching
	// tabs preserves the query and results.
	const isMobile = useIsMobile();
	const [tab, setTab] = useState<MobileTab>('home');
	const showHome = isMobile && tab === 'home';
	const showFavorites = isMobile
		? tab === 'favorites'
		: filter === 'favorites';

	const favorites = useFavoritesStore(s => s.favorites);
	const updatePreviewUrls = useFavoritesStore(s => s.updatePreviewUrls);
	const playQueue = usePlayerStore(s => s.playQueue);
	const addToQueue = usePlayerStore(s => s.addToQueue);
	const currentTrackId = usePlayerStore(s => s.currentTrack?.id ?? null);
	const isPlaying = usePlayerStore(s => s.isPlaying);

	const [lastAddedId, setLastAddedId] = useState<number | null>(null);
	const addedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 300);
		return () => clearTimeout(timeout);
	}, [query]);

	useEffect(
		() => () => {
			if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
		},
		[]
	);

	// Preview URLs are signed and rotate, so a favorite stored days
	// ago may no longer play. When the favorites view opens, refresh
	// stale previews in the background (one lookup per stale track);
	// failures keep the stored URL and the player's error-skip is
	// the last resort.
	const refreshedForRef = useRef<string>('');
	useEffect(() => {
		if (!showFavorites || drillDown) return;
		const now = Date.now();
		const stale = favorites.filter(
			favorite =>
				now - (favorite.previewRefreshedAt ?? favorite.addedAt) >
				PREVIEW_REFRESH_AFTER_MS
		);
		const staleKey = stale.map(favorite => favorite.id).join(',');
		if (stale.length === 0 || refreshedForRef.current === staleKey) return;
		refreshedForRef.current = staleKey;
		let cancelled = false;
		Promise.allSettled(stale.map(favorite => getTrackById(favorite.id))).then(
			results => {
				if (cancelled) return;
				const previews = new Map<number, string>();
				results.forEach((result, index) => {
					if (result.status === 'fulfilled' && result.value?.preview) {
						previews.set(stale[index].id, result.value.preview);
					}
				});
				updatePreviewUrls(previews);
			}
		);
		return () => {
			cancelled = true;
		};
	}, [showFavorites, drillDown, favorites, updatePreviewUrls]);

	const changeView = (nextView: ResultsView) => {
		setView(nextView);
		try {
			window.localStorage.setItem(VIEW_STORAGE_KEY, nextView);
		} catch {
			// View preference is a nicety; ignore storage failures.
		}
	};

	const changeFilter = (nextFilter: HomeFilter) => {
		setFilter(nextFilter);
		setDrillDown(null);
	};

	const trackFilter = filter === 'track' ? 'track' : 'all';
	const chartQuery = useChartTracks(showHome && !drillDown);
	const tracksQuery = useSearchTracks(
		debouncedQuery,
		trackFilter,
		!drillDown &&
			!showHome &&
			!showFavorites &&
			(filter === 'all' || filter === 'track')
	);
	const artistsQuery = useSearchArtists(
		debouncedQuery,
		!drillDown && !showHome && !showFavorites && filter === 'artist'
	);
	const albumsQuery = useSearchAlbums(
		debouncedQuery,
		!drillDown && !showHome && !showFavorites && filter === 'album'
	);
	const artistTopQuery = useArtistTopTracks(
		drillDown?.kind === 'artist' ? drillDown.artist.id : null
	);
	const albumTracksQuery = useAlbumTracks(
		drillDown?.kind === 'album' ? drillDown.album : null
	);

	const drillTracks =
		drillDown?.kind === 'artist'
			? artistTopQuery.data
			: drillDown?.kind === 'album'
				? albumTracksQuery.data
				: undefined;
	const favoriteTracks: DeezerTrack[] = favorites.map(favorite => ({
		id: favorite.id,
		title: favorite.title,
		preview: favorite.previewUrl,
		duration: favorite.duration ?? 0,
		artist: { name: favorite.artist },
		album: {
			title: favorite.album ?? '',
			cover_medium: favorite.cover
		}
	}));
	const activeTracks = drillDown
		? (drillTracks ?? [])
		: showHome
			? (chartQuery.data ?? [])
			: showFavorites
				? favoriteTracks
				: (tracksQuery.data ?? []);
	// Only tracks with a playable preview join the queue; Deezer
	// sometimes returns results without one.
	const playableTracks = activeTracks.filter(isPlayable);

	const handlePlay = (trackId: number) => {
		const startIndex = playableTracks.findIndex(track => track.id === trackId);
		if (startIndex < 0) return;
		playQueue(playableTracks.map(mapDeezerToTrack), startIndex);
	};

	const handleAddToQueue = (trackId: number) => {
		const track = playableTracks.find(t => t.id === trackId);
		if (!track) return;
		addToQueue(mapDeezerToTrack(track));
		setLastAddedId(trackId);
		if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
		addedTimeoutRef.current = setTimeout(() => setLastAddedId(null), 1500);
	};

	const addButton = (track: DeezerTrack, className: string) => {
		const wasJustAdded = lastAddedId === track.id;
		return (
			<button
				type="button"
				aria-label={
					wasJustAdded
						? `${track.title} added to queue`
						: `Add ${track.title} to queue`
				}
				onClick={() => handleAddToQueue(track.id)}
				className={className}>
				{wasJustAdded ? (
					<Check className="h-5 w-5" aria-hidden="true" />
				) : (
					<ListPlus className="h-5 w-5" aria-hidden="true" />
				)}
			</button>
		);
	};

	const currentIndicator = (track: DeezerTrack) =>
		currentTrackId === track.id ? (
			<span
				className="flex items-center gap-1 text-xs font-medium text-primary"
				aria-label={isPlaying ? 'Now playing' : 'Current track'}>
				<AudioLines
					className={`h-4 w-4 ${isPlaying ? 'animate-pulse' : ''}`}
					aria-hidden="true"
				/>
			</span>
		) : null;

	const renderTrackList = (tracks: DeezerTrack[]) => (
		<ul className="space-y-2">
			{tracks.map(track => {
				const playable = isPlayable(track);
				return (
					<li
						key={track.id}
						className={`flex items-center gap-1 rounded pr-1 hover:bg-muted ${
							playable ? '' : 'opacity-50'
						}`}>
						<button
							type="button"
							disabled={!playable}
							aria-label={`Play ${track.title} by ${track.artist.name}`}
							aria-current={currentTrackId === track.id || undefined}
							onClick={() => handlePlay(track.id)}
							className="flex min-w-0 flex-1 items-center gap-3 rounded p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
							<img
								src={track.album.cover_medium}
								alt=""
								className="h-12 w-12 rounded"
							/>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-sm font-medium">
									{track.title}
								</span>
								<span className="block truncate text-xs text-muted-foreground">
									{track.artist.name}
								</span>
							</span>
							{currentIndicator(track)}
						</button>

						{playable && <FavoriteButton track={mapDeezerToTrack(track)} />}
						{playable &&
							addButton(
								track,
								'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-background [@media(hover:hover)]:hover:text-foreground'
							)}
					</li>
				);
			})}
		</ul>
	);

	const renderTrackGrid = (tracks: DeezerTrack[]) => (
		<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
			{tracks.map(track => {
				const playable = isPlayable(track);
				const isCurrent = currentTrackId === track.id;
				return (
					<li
						key={track.id}
						className={`group relative ${playable ? '' : 'opacity-50'}`}>
						<button
							type="button"
							disabled={!playable}
							aria-label={`Play ${track.title} by ${track.artist.name}`}
							aria-current={isCurrent || undefined}
							onClick={() => handlePlay(track.id)}
							className="block w-full rounded-lg p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
							<span className="relative block overflow-hidden rounded-md">
								<img
									src={track.album.cover_medium}
									alt=""
									className="aspect-square w-full object-cover"
								/>
								<span
									className={`absolute inset-0 flex items-center justify-center bg-black/35 text-white transition-opacity ${
										isCurrent
											? 'opacity-100'
											: 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
									}`}>
									{isCurrent ? (
										<AudioLines
											className={`h-10 w-10 ${isPlaying ? 'animate-pulse' : ''}`}
											aria-hidden="true"
										/>
									) : (
										<Play className="h-10 w-10 fill-current" aria-hidden="true" />
									)}
								</span>
							</span>
							<span className="mt-2 block truncate text-sm font-medium">
								{track.title}
							</span>
							<span className="block truncate text-xs text-muted-foreground">
								{track.artist.name}
							</span>
						</button>
						{playable && (
							<FavoriteButton
								track={mapDeezerToTrack(track)}
								className={`absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
									favorites.some(favorite => favorite.id === track.id)
										? 'opacity-100'
										: '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100'
								}`}
							/>
						)}
						{playable &&
							addButton(
								track,
								'absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100'
							)}
					</li>
				);
			})}
		</ul>
	);

	const renderTracks = (tracks: DeezerTrack[]) =>
		view === 'grid' ? renderTrackGrid(tracks) : renderTrackList(tracks);

	const artistSubtitle = (artist: DeezerArtist) => {
		const parts: string[] = [];
		if (artist.nb_fan) parts.push(`${compactNumber.format(artist.nb_fan)} fans`);
		if (artist.nb_album)
			parts.push(`${artist.nb_album} ${artist.nb_album === 1 ? 'album' : 'albums'}`);
		return parts.join(' · ') || 'Artist';
	};

	const albumSubtitle = (album: DeezerAlbum) => {
		const parts = [album.artist.name];
		if (album.release_date) parts.push(album.release_date.slice(0, 4));
		if (album.nb_tracks)
			parts.push(`${album.nb_tracks} ${album.nb_tracks === 1 ? 'track' : 'tracks'}`);
		return parts.join(' · ');
	};

	const renderArtists = (artists: DeezerArtist[]) =>
		view === 'grid' ? (
			<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
				{artists.map(artist => (
					<li key={artist.id}>
						<button
							type="button"
							aria-label={`View top tracks by ${artist.name}`}
							onClick={() => setDrillDown({ kind: 'artist', artist })}
							className="block w-full rounded-lg p-3 text-center transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
							<img
								src={artist.picture_medium}
								alt=""
								className="mx-auto aspect-square w-full max-w-36 rounded-full object-cover"
							/>
							<span className="mt-2 block truncate text-sm font-medium">
								{artist.name}
							</span>
							<span className="block truncate text-xs text-muted-foreground">
								{artistSubtitle(artist)}
							</span>
						</button>
					</li>
				))}
			</ul>
		) : (
			<ul className="space-y-2">
				{artists.map(artist => (
					<li key={artist.id}>
						<button
							type="button"
							aria-label={`View top tracks by ${artist.name}`}
							onClick={() => setDrillDown({ kind: 'artist', artist })}
							className="flex w-full items-center gap-3 rounded p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
							<img
								src={artist.picture_medium}
								alt=""
								className="h-12 w-12 rounded-full object-cover"
							/>
							<span className="min-w-0">
								<span className="block truncate text-sm font-medium">
									{artist.name}
								</span>
								<span className="block truncate text-xs text-muted-foreground">
									{artistSubtitle(artist)}
								</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		);

	const renderAlbums = (albums: DeezerAlbum[]) =>
		view === 'grid' ? (
			<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
				{albums.map(album => (
					<li key={album.id}>
						<button
							type="button"
							aria-label={`View tracks from ${album.title} by ${album.artist.name}`}
							onClick={() => setDrillDown({ kind: 'album', album })}
							className="block w-full rounded-lg p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
							<img
								src={album.cover_medium}
								alt=""
								className="aspect-square w-full rounded-md object-cover"
							/>
							<span className="mt-2 block truncate text-sm font-medium">
								{album.title}
							</span>
							<span className="block truncate text-xs text-muted-foreground">
								{albumSubtitle(album)}
							</span>
						</button>
					</li>
				))}
			</ul>
		) : (
			<ul className="space-y-2">
				{albums.map(album => (
					<li key={album.id}>
						<button
							type="button"
							aria-label={`View tracks from ${album.title} by ${album.artist.name}`}
							onClick={() => setDrillDown({ kind: 'album', album })}
							className="flex w-full items-center gap-3 rounded p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
							<img
								src={album.cover_medium}
								alt=""
								className="h-12 w-12 rounded object-cover"
							/>
							<span className="min-w-0">
								<span className="block truncate text-sm font-medium">
									{album.title}
								</span>
								<span className="block truncate text-xs text-muted-foreground">
									{albumSubtitle(album)}
								</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		);

	const renderSkeletons = () =>
		view === 'grid' ? (
			<div
				className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
				aria-label="Loading results">
				{Array.from({ length: 10 }).map((_, index) => (
					<div key={index} className="space-y-2 p-2">
						<Skeleton className="aspect-square w-full" />
						<Skeleton className="h-4 w-3/4" />
						<Skeleton className="h-3 w-1/2" />
					</div>
				))}
			</div>
		) : (
			<div className="space-y-2" aria-label="Loading results">
				{Array.from({ length: 8 }).map((_, index) => (
					<div key={index} className="flex items-center gap-3 p-2">
						<Skeleton className="h-12 w-12 rounded" />
						<div className="flex-1 space-y-2">
							<Skeleton className="h-4 w-2/5" />
							<Skeleton className="h-3 w-1/4" />
						</div>
					</div>
				))}
			</div>
		);

	const renderError = (retry: () => void) => (
		<div className="space-y-3 py-8 text-center">
			<p className="text-sm text-muted-foreground">
				Something went wrong while searching.
			</p>
			<button
				type="button"
				onClick={retry}
				className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
				Try again
			</button>
		</div>
	);

	const renderEmpty = (message: string) => (
		<p className="py-8 text-center text-sm text-muted-foreground">{message}</p>
	);

	const renderResults = () => {
		if (drillDown) {
			const drillQuery =
				drillDown.kind === 'artist' ? artistTopQuery : albumTracksQuery;
			if (drillQuery.isLoading) return renderSkeletons();
			if (drillQuery.isError) return renderError(() => drillQuery.refetch());
			if (activeTracks.length === 0)
				return renderEmpty('No tracks available here yet.');
			return renderTracks(activeTracks);
		}

		if (showFavorites) {
			if (activeTracks.length === 0) {
				return (
					<div className="space-y-3 py-10 text-center">
						<Heart
							className="mx-auto h-10 w-10 text-muted-foreground"
							aria-hidden="true"
						/>
						<p className="text-sm font-medium">No favorites yet</p>
						<p className="mx-auto max-w-xs text-sm text-muted-foreground">
							Tap the heart on any song to save it here. Favorites are
							stored on this device.
						</p>
					</div>
				);
			}
			return renderTracks(activeTracks);
		}

		if (showHome) {
			if (chartQuery.isLoading) return renderSkeletons();
			if (chartQuery.isError) return renderError(() => chartQuery.refetch());
			return activeTracks.length === 0
				? renderEmpty('No chart tracks available right now.')
				: renderTracks(activeTracks);
		}

		if (!debouncedQuery) {
			return renderEmpty('Search for songs, artists, or albums to get started.');
		}

		if (filter === 'artist') {
			if (artistsQuery.isLoading) return renderSkeletons();
			if (artistsQuery.isError)
				return renderError(() => artistsQuery.refetch());
			const artists = artistsQuery.data ?? [];
			return artists.length === 0
				? renderEmpty(`No artists found for “${debouncedQuery}”.`)
				: renderArtists(artists);
		}

		if (filter === 'album') {
			if (albumsQuery.isLoading) return renderSkeletons();
			if (albumsQuery.isError) return renderError(() => albumsQuery.refetch());
			const albums = albumsQuery.data ?? [];
			return albums.length === 0
				? renderEmpty(`No albums found for “${debouncedQuery}”.`)
				: renderAlbums(albums);
		}

		if (tracksQuery.isLoading) return renderSkeletons();
		if (tracksQuery.isError) return renderError(() => tracksQuery.refetch());
		return activeTracks.length === 0
			? renderEmpty(`No tracks found for “${debouncedQuery}”.`)
			: renderTracks(activeTracks);
	};

	const drillHeader = drillDown && (
		<div className="flex items-center gap-3">
			<button
				type="button"
				aria-label="Back to search results"
				onClick={() => setDrillDown(null)}
				className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
				<ArrowLeft className="h-5 w-5" aria-hidden="true" />
			</button>
			<img
				src={
					drillDown.kind === 'artist'
						? drillDown.artist.picture_medium
						: drillDown.album.cover_medium
				}
				alt=""
				className={`h-14 w-14 object-cover ${
					drillDown.kind === 'artist' ? 'rounded-full' : 'rounded'
				}`}
			/>
			<div className="min-w-0">
				<h2 className="truncate text-lg font-semibold">
					{drillDown.kind === 'artist'
						? drillDown.artist.name
						: drillDown.album.title}
				</h2>
				<p className="truncate text-sm text-muted-foreground">
					{drillDown.kind === 'artist'
						? `Top tracks · ${artistSubtitle(drillDown.artist)}`
						: albumSubtitle(drillDown.album)}
				</p>
			</div>
		</div>
	);

	const resultsKey = drillDown
		? `drill-${drillDown.kind}-${
				drillDown.kind === 'artist' ? drillDown.artist.id : drillDown.album.id
			}-${view}`
		: isMobile
			? `${tab}-${filter}-${view}`
			: `${filter}-${view}`;

	const viewToggle = (
		<div
			className="flex shrink-0 rounded-full bg-muted p-1"
			role="group"
			aria-label="Results view">
			<button
				type="button"
				aria-label="List view"
				aria-pressed={view === 'list'}
				onClick={() => changeView('list')}
				className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
					view === 'list'
						? 'bg-background text-foreground shadow-sm'
						: 'text-muted-foreground hover:text-foreground'
				}`}>
				<List className="h-4 w-4" aria-hidden="true" />
			</button>
			<button
				type="button"
				aria-label="Grid view"
				aria-pressed={view === 'grid'}
				onClick={() => changeView('grid')}
				className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
					view === 'grid'
						? 'bg-background text-foreground shadow-sm'
						: 'text-muted-foreground hover:text-foreground'
				}`}>
				<LayoutGrid className="h-4 w-4" aria-hidden="true" />
			</button>
		</div>
	);

	// On mobile Favorites is a tab, so its chip only exists on desktop.
	const visibleFilters = isMobile
		? FILTERS.filter(({ value }) => value !== 'favorites')
		: FILTERS;

	const filterChips = (
		<div
			className="flex flex-1 flex-wrap gap-2"
			role="group"
			aria-label="Filter search results">
			{visibleFilters.map(({ value, label }) => (
				<button
					key={value}
					type="button"
					aria-pressed={filter === value}
					onClick={() => changeFilter(value)}
					className={`shrink-0 rounded-full px-3 py-2 text-sm sm:px-4 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
						filter === value
							? 'bg-primary text-primary-foreground'
							: 'bg-muted text-muted-foreground hover:text-foreground'
					}`}>
					<span className="flex items-center gap-1.5">
						{value === 'favorites' && (
							<Heart
								className={`h-4 w-4 ${
									filter === value ? 'fill-current' : ''
								}`}
								aria-hidden="true"
							/>
						)}
						{label}
						{value === 'favorites' && favorites.length > 0 && (
							<span
								className={`rounded-full px-1.5 text-xs font-semibold ${
									filter === value
										? 'bg-primary-foreground/20'
										: 'bg-background text-muted-foreground'
								}`}>
								{favorites.length}
							</span>
						)}
					</span>
				</button>
			))}
		</div>
	);

	const results = (
		<div key={resultsKey} className="animate-in fade-in-0 duration-200">
			{renderResults()}
		</div>
	);

	if (isMobile) {
		return (
			<div className="space-y-4 px-4 pt-2">
				{tab === 'home' && (
					<>
						<div className="flex items-center justify-between gap-2">
							<h2 className="text-lg font-semibold">Top tracks</h2>
							{viewToggle}
						</div>
						<button
							type="button"
							onClick={() => setTab('favorites')}
							className="flex w-full items-center gap-3 rounded-2xl border border-border bg-muted/50 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
							<span
								className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
								style={{ background: 'var(--waves-gradient)' }}>
								<Heart className="h-5 w-5 fill-current" aria-hidden="true" />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block text-sm font-semibold">
									Your favorites
								</span>
								<span className="block truncate text-xs text-muted-foreground">
									{favorites.length === 0
										? 'Songs you heart will live here'
										: `${favorites.length} saved ${favorites.length === 1 ? 'song' : 'songs'}`}
								</span>
							</span>
						</button>
						{results}
					</>
				)}

				{tab === 'search' && (
					<>
						<Input
							className="h-12"
							placeholder="Search songs, artists, or albums"
							aria-label="Search songs, artists, or albums"
							value={query}
							onChange={e => {
								setQuery(e.target.value);
								setDrillDown(null);
							}}
						/>
						<div className="flex items-start gap-2">
							{filterChips}
							{viewToggle}
						</div>
						{drillHeader}
						{results}
					</>
				)}

				{tab === 'favorites' && (
					<>
						<div className="flex items-center justify-between gap-2">
							<h2 className="text-lg font-semibold">
								Favorites
								{favorites.length > 0 && (
									<span className="ml-2 text-sm font-normal text-muted-foreground">
										{favorites.length}
									</span>
								)}
							</h2>
							{viewToggle}
						</div>
						{results}
					</>
				)}

				<MobileTabBar
					activeTab={tab}
					onChange={nextTab => {
						setTab(nextTab);
						setDrillDown(null);
					}}
					favoritesCount={favorites.length}
				/>
			</div>
		);
	}

	return (
		<div className="xs:px-6 space-y-4 md:p-6">
			<Input
				className="h-12"
				placeholder="Search songs, artists, or albums"
				aria-label="Search songs, artists, or albums"
				value={query}
				onChange={e => {
					setQuery(e.target.value);
					setDrillDown(null);
				}}
			/>

			<div className="flex items-start gap-2">
				{filterChips}
				{viewToggle}
			</div>

			{drillHeader}

			{results}
		</div>
	);
}
