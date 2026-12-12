import {
	Pause,
	Play,
	Shuffle,
	SkipBack,
	SkipForward,
	Volume2
} from 'lucide-react';

import { PlayerProgress } from './PlayerProgress';
import { Slider } from '@/components/ui/slider';
import { formatTime } from '@/utils/formatTime';
import { usePlayerStore } from '@/components/common/Player/player.store';

export function PlayerDesktop() {
	const { isPlaying, play, pause, currentTrack, currentTime, duration } =
		usePlayerStore();

	return (
		<div className="flex items-center justify-between h-20 px-8 py-2">
			<div className="flex items-center gap-4 w-1/4 min-w-0">
				{currentTrack ? (
					<img
						src={currentTrack.cover}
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
			</div>

			<div className="flex flex-col items-center gap-2 w-1/2">
				<div className="flex items-center gap-4">
					<Shuffle className="w-4 h-4 text-muted-foreground" />
					<SkipBack className="w-5 h-5" />

					<button
						className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center"
						onClick={e => {
							e.stopPropagation();
							if (isPlaying) {
								pause();
							} else {
								play();
							}
						}}>
						{isPlaying ? <Pause /> : <Play />}
					</button>

					<SkipForward className="w-5 h-5" />
				</div>

				<div className="flex items-center gap-2 w-full text-xs text-muted-foreground">
					<span>{formatTime(currentTime)}</span>
					<PlayerProgress />
					<span className="ml-auto">{formatTime(duration)}</span>
				</div>
			</div>

			<div className="flex justify-end w-1/4">
				<div className="relative flex items-center">
					<button>
						<Volume2 className="w-5 h-5" />
					</button>
					<div className="hidden md:flex ml-2 w-24 h-1 bg-muted rounded">
						<Slider defaultValue={[33]} max={100} step={1} />
					</div>
				</div>
			</div>
		</div>
	);
}
