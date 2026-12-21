import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useRef, type ReactNode } from 'react';

import {
	selectHasNext,
	usePlayerStore
} from '@/components/common/Player/player.store';
import { FavoriteButton } from '@/components/common/FavoriteButton';
import { PlayerProgress } from './PlayerProgress';
import { ShuffleButton } from './ShuffleButton';

type TransportButtonProps = {
	label: string;
	disabled?: boolean;
	primary?: boolean;
	onActivate: () => void;
	children: ReactNode;
};

/**
 * Transport buttons activate on pointer-up, not click: while the
 * mobile sheet is still moving, the button travels away from the
 * finger and the browser never fires click on it — the first tap
 * appeared to do nothing (the double-tap bug). The trailing click
 * is suppressed; keyboard activation still goes through click.
 */
function TransportButton({
	label,
	disabled = false,
	primary = false,
	onActivate,
	children
}: TransportButtonProps) {
	const suppressClickUntilRef = useRef(0);

	return (
		<button
			type="button"
			aria-label={label}
			disabled={disabled}
			className={`flex touch-manipulation items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:opacity-35 ${
				primary
					? 'h-14 w-14 bg-primary text-primary-foreground'
					: 'h-12 w-12 [@media(hover:hover)]:hover:bg-muted'
			}`}
			onPointerUp={event => {
				if (!event.isPrimary || event.button !== 0 || disabled) return;
				event.stopPropagation();
				suppressClickUntilRef.current = performance.now() + 500;
				onActivate();
			}}
			onClick={event => {
				event.stopPropagation();
				if (performance.now() < suppressClickUntilRef.current) return;
				onActivate();
			}}>
			{children}
		</button>
	);
}

export function PlayerControls() {
	const isPlaying = usePlayerStore(state => state.isPlaying);
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const hasNext = usePlayerStore(selectHasNext);
	const pause = usePlayerStore(state => state.pause);
	const play = usePlayerStore(state => state.play);
	const next = usePlayerStore(state => state.next);
	const previous = usePlayerStore(state => state.previous);

	return (
		<div>
			<div className="mb-2">
				<PlayerProgress layout="stacked" />
			</div>

			<div className="relative flex items-center justify-center gap-2">
				{currentTrack?.id && (
					<FavoriteButton
						track={currentTrack}
						className="absolute left-0 flex h-12 w-12 touch-manipulation items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted"
						iconClassName="h-6 w-6"
					/>
				)}
				<TransportButton
					label="Previous track"
					disabled={!currentTrack}
					onActivate={previous}>
					<SkipBack className="h-6 w-6" aria-hidden="true" />
				</TransportButton>

				<TransportButton
					label={isPlaying ? 'Pause' : 'Play'}
					primary
					onActivate={() => (isPlaying ? pause() : play())}>
					{isPlaying ? (
						<Pause className="h-6 w-6" aria-hidden="true" />
					) : (
						<Play className="h-6 w-6" aria-hidden="true" />
					)}
				</TransportButton>

				<TransportButton
					label="Next track"
					disabled={!hasNext}
					onActivate={() => next()}>
					<SkipForward className="h-6 w-6" aria-hidden="true" />
				</TransportButton>

				<ShuffleButton
					className="absolute right-0 flex h-12 w-12 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted"
					iconClassName="h-6 w-6"
				/>
			</div>
		</div>
	);
}
