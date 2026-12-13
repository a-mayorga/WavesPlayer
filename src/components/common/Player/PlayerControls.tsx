import { Play, Pause } from 'lucide-react';

import { usePlayerStore } from '@/components/common/Player/player.store';
import { formatTime } from '@/utils/formatTime';

export function PlayerControls() {
	const { isPlaying, pause, play, progress, currentTime, duration } =
		usePlayerStore();

	return (
		<div>
			<div className="mb-6">
				<div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
					<span>{formatTime(currentTime)}</span>
					<span className="ml-auto">{formatTime(duration)}</span>
				</div>

				<div
					role="progressbar"
					aria-label="Track progress"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Math.round(progress)}
					className="h-1 w-full bg-muted rounded">
					<div
						className="h-full bg-primary rounded transition-[width] duration-100 ease-linear"
						style={{
							width: `${progress}%`,
							background: 'var(--waves-gradient)'
						}}
					/>
				</div>
			</div>

			<div className="flex justify-center">
				<button
					type="button"
					aria-label={isPlaying ? 'Pause' : 'Play'}
					className="w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
					onClick={e => {
						e.stopPropagation();
						if (isPlaying) {
							pause();
						} else {
							play();
						}
					}}>
					{isPlaying ? (
						<Pause className="w-6 h-6" />
					) : (
						<Play className="w-6 h-6" />
					)}
				</button>
			</div>
		</div>
	);
}
