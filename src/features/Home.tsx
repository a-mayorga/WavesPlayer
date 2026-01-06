import { useState } from 'react';

import { Input } from '@/components/ui/input';
import { mapDeezerToTrack } from '@/utils/mapTrack';
import { usePlayerStore } from '@/components/common/Player/player.store';
import { useSearchTracks } from '@/hooks/useSearchTracks';

export default function Home() {
	const [query, setQuery] = useState('');
	const { data = [], isLoading } = useSearchTracks(query);
	const setTrack = usePlayerStore(s => s.setTrack);
	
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
				{data.map(track => (
					<li
						key={track.id}
						onClick={() => setTrack(mapDeezerToTrack(track))}
						className="flex items-center gap-3 p-2 rounded hover:bg-muted cursor-pointer">
						<img src={track.album.cover_medium} className="w-12 h-12 rounded" />

						<div className="min-w-0">
							<p className="text-sm font-medium truncate">{track.title}</p>
							<p className="text-xs text-muted-foreground truncate">
								{track.artist.name}
							</p>
						</div>
					</li>
				))}
			</ul>
		</div>
	);
}
