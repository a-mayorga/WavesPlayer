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

				<div className="h-1 w-full bg-muted rounded cursor-pointer">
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
					className="w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center"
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
