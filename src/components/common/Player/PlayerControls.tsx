import { Play, Pause } from 'lucide-react';
import { useRef } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';
import { formatTime } from '@/utils/formatTime';

export function PlayerControls() {
	const isPlaying = usePlayerStore(state => state.isPlaying);
	const pause = usePlayerStore(state => state.pause);
	const play = usePlayerStore(state => state.play);
	const progress = usePlayerStore(state => state.progress);
	const currentTime = usePlayerStore(state => state.currentTime);
	const duration = usePlayerStore(state => state.duration);
	const suppressClickUntilRef = useRef(0);

	const togglePlayback = () => {
		if (isPlaying) {
			pause();
		} else {
			play();
		}
	};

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
						className="h-full w-full origin-left bg-primary rounded transition-transform duration-100 ease-linear"
						style={{
							transform: `scaleX(${progress / 100})`,
							background: 'var(--waves-gradient)'
						}}
					/>
				</div>
			</div>

			<div className="flex justify-center">
				<button
					type="button"
					aria-label={isPlaying ? 'Pause' : 'Play'}
					className="w-14 h-14 touch-manipulation rounded-full bg-primary text-primary-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
					onPointerUp={e => {
						// Toggle on pointer-up, not click: while the sheet
						// is still moving, the button travels away from
						// the finger and the browser never fires click
						// on it — the first tap appeared to do nothing.
						if (!e.isPrimary || e.button !== 0) return;
						e.stopPropagation();
						suppressClickUntilRef.current = performance.now() + 500;
						togglePlayback();
					}}
					onClick={e => {
						e.stopPropagation();
						if (performance.now() < suppressClickUntilRef.current) return;
						togglePlayback();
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
