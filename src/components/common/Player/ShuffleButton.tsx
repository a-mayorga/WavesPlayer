import { Shuffle } from 'lucide-react';
import { useId } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';

type ShuffleButtonProps = {
	className?: string;
	iconClassName?: string;
};

/**
 * Shuffle toggle shared by the fullscreen controls, the desktop
 * player and the "Up next" header, so the state reads the same
 * everywhere: muted icon when off, app violet→blue gradient icon
 * with a gradient dot under it when on. Carries
 * `data-player-no-drag` and stops propagation like FavoriteButton:
 * toggling shuffle must never start an expand/collapse or swipe
 * prev/next gesture on the mobile sheet.
 */
export function ShuffleButton({
	className = 'flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted',
	iconClassName = 'h-5 w-5'
}: ShuffleButtonProps) {
	const isShuffleOn = usePlayerStore(state => state.isShuffleOn);
	const queueLength = usePlayerStore(state => state.queue.length);
	const toggleShuffle = usePlayerStore(state => state.toggleShuffle);
	// Several instances can be mounted at once (fullscreen controls
	// plus the queue panel), so the gradient id must be per-instance.
	const gradientId = `shuffle-gradient-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

	// With fewer than two entries there is nothing to shuffle; an
	// already-on shuffle stays toggleable so it can be turned off
	// after removals shrink the queue.
	const disabled = queueLength < 2 && !isShuffleOn;

	return (
		<button
			type="button"
			data-player-no-drag
			aria-label="Shuffle"
			aria-pressed={isShuffleOn}
			disabled={disabled}
			onPointerUp={event => event.stopPropagation()}
			onClick={event => {
				event.stopPropagation();
				toggleShuffle();
			}}
			className={`relative touch-manipulation ${
				isShuffleOn ? '' : 'text-muted-foreground'
			} ${className}`}>
			<svg aria-hidden="true" className="absolute h-0 w-0">
				<defs>
					<linearGradient
						id={gradientId}
						x1="0%"
						y1="0%"
						x2="100%"
						y2="100%">
						<stop
							offset="0%"
							style={{ stopColor: 'var(--waves-from)' }}
						/>
						<stop
							offset="100%"
							style={{ stopColor: 'var(--waves-to)' }}
						/>
					</linearGradient>
				</defs>
			</svg>
			<Shuffle
				className={iconClassName}
				aria-hidden="true"
				{...(isShuffleOn ? { stroke: `url(#${gradientId})` } : {})}
			/>
			{isShuffleOn && (
				<span
					aria-hidden="true"
					data-testid="shuffle-active-dot"
					className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
					style={{ background: 'var(--waves-gradient)' }}
				/>
			)}
		</button>
	);
}
