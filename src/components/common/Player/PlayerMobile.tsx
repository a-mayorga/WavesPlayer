import { Pause, Play } from 'lucide-react';
import { useState } from 'react';

import { Ripple } from '../Ripple';
import { usePlayerStore } from '@/components/common/Player/player.store';

export function PlayerMobile() {
	const { isPlaying, progress, play, pause, currentTrack } = usePlayerStore();
	const [ripple, setRipple] = useState<{
		x: number;
		y: number;
	} | null>(null);

	const handleTap = (e: React.PointerEvent<HTMLDivElement>) => {
		const rect = e.currentTarget.getBoundingClientRect();

		setRipple({
			x: e.clientX - rect.left,
			y: e.clientY - rect.top
		});
	};

	return (
		<div className="flex flex-col h-17 relative overflow-hidden" onPointerDown={handleTap}>
			<div className="h-1 w-full bg-muted">
				<div
					className="h-full bg-primary transition-[width] duration-100 ease-linear rounded-r-full"
					style={{ width: `${progress}%`, background: 'var(--waves-gradient)' }}
				/>
			</div>

			{ripple && (
				<Ripple x={ripple.x} y={ripple.y} onComplete={() => setRipple(null)} />
			)}

			<div className="flex items-center justify-between px-4 py-2">
				<div className="flex items-center gap-3">
					{currentTrack ? (
						<img
							src={currentTrack.cover}
							className="w-12 h-12 aspect-square rounded-lg"
						/>
					) : (
						<div className="w-12 h-12 bg-muted rounded-lg" />
					)}
					<div className="min-w-0">
						<p className="text-sm font-medium truncate">
							{currentTrack?.title}
						</p>
						<p className="text-xs text-muted-foreground truncate">
							{currentTrack?.artist}
						</p>
					</div>
				</div>

				{currentTrack && (
					<button
						onClick={e => {
							e.stopPropagation();
							if (isPlaying) {
								pause();
							} else {
								play();
							}
						}}
						className="ml-4">
						{isPlaying ? (
							<Pause className="w-6 h-6" />
						) : (
							<Play className="w-6 h-6" />
						)}
					</button>
				)}
			</div>
		</div>
	);
}
