import { Check, ListPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Input } from '@/components/ui/input';
import { mapDeezerToTrack } from '@/utils/mapTrack';
import { usePlayerStore } from '@/components/common/Player/player.store';
import { useSearchTracks } from '@/hooks/useSearchTracks';

export default function Home() {
	const [query, setQuery] = useState('');
	const { data = [], isLoading } = useSearchTracks(query);
	const playQueue = usePlayerStore(s => s.playQueue);
	const addToQueue = usePlayerStore(s => s.addToQueue);
	const [lastAddedId, setLastAddedId] = useState<number | null>(null);
	const addedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(
		() => () => {
			if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
		},
		[]
	);

	// Only tracks with a playable preview join the queue; Deezer
	// sometimes returns results without one.
	const playableTracks = data.filter(track => track.preview.trim().length > 0);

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

	return (
		<div className="xs:px-6 md:p-6 space-y-4">
			<Input
				className='h-12'
				placeholder="Search songs or artists"
				value={query}
				onChange={e => setQuery(e.target.value)}
			/>
			{isLoading && <p className="text-sm">Searching...</p>}

			<ul className="space-y-2">
				{data.map(track => {
					const isPlayable = track.preview.trim().length > 0;
					const wasJustAdded = lastAddedId === track.id;
					return (
						<li
							key={track.id}
							className={`flex items-center gap-1 rounded pr-1 hover:bg-muted ${
								isPlayable ? '' : 'opacity-50'
							}`}>
							<button
								type="button"
								disabled={!isPlayable}
								aria-label={`Play ${track.title} by ${track.artist.name}`}
								onClick={() => handlePlay(track.id)}
								className="flex min-w-0 flex-1 items-center gap-3 rounded p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
								<img
									src={track.album.cover_medium}
									alt=""
									className="w-12 h-12 rounded"
								/>
								<span className="min-w-0">
									<span className="block text-sm font-medium truncate">
										{track.title}
									</span>
									<span className="block text-xs text-muted-foreground truncate">
										{track.artist.name}
									</span>
								</span>
							</button>

							{isPlayable && (
								<button
									type="button"
									aria-label={
										wasJustAdded
											? `${track.title} added to queue`
											: `Add ${track.title} to queue`
									}
									onClick={() => handleAddToQueue(track.id)}
									className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-background [@media(hover:hover)]:hover:text-foreground">
									{wasJustAdded ? (
										<Check className="h-5 w-5" aria-hidden="true" />
									) : (
										<ListPlus className="h-5 w-5" aria-hidden="true" />
									)}
								</button>
							)}
						</li>
					);
				})}
			</ul>
		</div>
	);
}
