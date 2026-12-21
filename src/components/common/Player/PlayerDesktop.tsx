import {
	ListMusic,
	Pause,
	Play,
	SkipBack,
	SkipForward,
	Volume2
} from 'lucide-react';
import { useState } from 'react';

import { FavoriteButton } from '@/components/common/FavoriteButton';
import { PlayerProgress } from './PlayerProgress';
import { PlayerQueuePanel } from './PlayerQueue';
import { RepeatButton } from './RepeatButton';
import { ShuffleButton } from './ShuffleButton';
import { Slider } from '@/components/ui/slider';
import {
	selectHasNext,
	usePlayerStore
} from '@/components/common/Player/player.store';

export function PlayerDesktop() {
	const isPlaying = usePlayerStore(state => state.isPlaying);
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const hasNext = usePlayerStore(selectHasNext);
	const play = usePlayerStore(state => state.play);
	const pause = usePlayerStore(state => state.pause);
	const next = usePlayerStore(state => state.next);
	const previous = usePlayerStore(state => state.previous);
	const [isQueueOpen, setIsQueueOpen] = useState(false);

	const iconButtonClassName =
		'flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted';

	return (
		<div className="relative flex items-center justify-between h-24 px-8 py-2">
			<div className="flex items-center gap-4 w-1/4 min-w-0">
				{currentTrack ? (
					<img
						src={currentTrack.cover}
						alt=""
						className="w-12 h-12 aspect-square rounded-lg"
					/>
				) : (
					<div className="w-12 h-12 bg-muted rounded-lg" />
				)}
				<div className="min-w-0">
					<p className="text-sm font-medium truncate">{currentTrack?.title}</p>
					<p className="text-xs text-muted-foreground truncate">
						{currentTrack?.artist}
					</p>
				</div>
				{currentTrack?.id && (
					<FavoriteButton
						track={currentTrack}
						className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted [@media(hover:hover)]:hover:text-foreground"
					/>
				)}
			</div>

			<div className="flex flex-col items-center gap-1 w-1/2">
				{/* Same three-zone layout as fullscreen: equal side
				    columns keep the transport group on the center axis,
				    with the repeat + shuffle group mirrored in the left
				    zone (favorite already sits with the track info). */}
				<div className="grid w-full grid-cols-[1fr_auto_1fr] items-center">
					<div className="flex items-center justify-end pr-2">
						<RepeatButton
							className={iconButtonClassName}
							iconClassName="w-5 h-5"
						/>
						<ShuffleButton
							className={iconButtonClassName}
							iconClassName="w-5 h-5"
						/>
					</div>

					<div className="flex items-center justify-center gap-2">
						<button
							type="button"
							aria-label="Previous track"
							disabled={!currentTrack}
							className={iconButtonClassName}
							onClick={previous}>
							<SkipBack className="w-5 h-5" aria-hidden="true" />
						</button>

						<button
							type="button"
							aria-label={isPlaying ? 'Pause' : 'Play'}
							className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
							onClick={() => (isPlaying ? pause() : play())}>
							{isPlaying ? (
								<Pause aria-hidden="true" />
							) : (
								<Play aria-hidden="true" />
							)}
						</button>

						<button
							type="button"
							aria-label="Next track"
							disabled={!hasNext}
							className={iconButtonClassName}
							onClick={() => next()}>
							<SkipForward className="w-5 h-5" aria-hidden="true" />
						</button>
					</div>

					<div aria-hidden="true" />
				</div>

				<PlayerProgress layout="inline" />
			</div>

			<div className="flex items-center justify-end gap-1 w-1/4">
				<button
					type="button"
					aria-label={isQueueOpen ? 'Close queue' : 'Open queue'}
					aria-expanded={isQueueOpen}
					className={iconButtonClassName}
					onClick={() => setIsQueueOpen(open => !open)}>
					<ListMusic className="w-5 h-5" aria-hidden="true" />
				</button>
				<div className="relative flex items-center">
					<button type="button" aria-label="Volume">
						<Volume2 className="w-5 h-5" aria-hidden="true" />
					</button>
					<div className="hidden md:flex ml-2 w-24 h-1 bg-muted rounded">
						<Slider defaultValue={[33]} max={100} step={1} />
					</div>
				</div>
			</div>

			<PlayerQueuePanel
				variant="desktop"
				open={isQueueOpen}
				onClose={() => setIsQueueOpen(false)}
			/>
		</div>
	);
}
