import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useRef, type ReactNode } from 'react';

import {
	selectHasNext,
	usePlayerStore
} from '@/components/common/Player/player.store';
import { FavoriteButton } from '@/components/common/FavoriteButton';
import { PlayerProgress } from './PlayerProgress';
import { RepeatButton } from './RepeatButton';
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
					: 'h-11 w-11 [@media(hover:hover)]:hover:bg-muted'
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

			{/*
			 * Three zones with equal side columns: the transport group
			 * (previous / play / next) sits on the screen axis no matter
			 * what the side buttons do, with favorite at the left edge
			 * and the repeat + shuffle group at the right edge.
			 * Absolute positioning failed here before — ShuffleButton's
			 * own `relative` class won over `absolute right-0`, leaving
			 * shuffle in flow and pushing the transport group off
			 * center. Every side/transport button is a 44px target
			 * (play stays 56px) and the transport gap is 4px, so the
			 * two-button right group fits its zone even at 360px wide
			 * (328px row inside inset-x-4: 152px transport, 88px side
			 * zones, 88px repeat + shuffle) instead of forcing its
			 * grid column wider and pushing play off axis; at 390px
			 * the zones are 103px with 15px clearance from next.
			 */}
			<div
				data-testid="player-controls-row"
				className="grid grid-cols-[1fr_auto_1fr] items-center">
				<div className="flex items-center justify-start">
					{currentTrack?.id && (
						<FavoriteButton
							track={currentTrack}
							className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted"
							iconClassName="h-6 w-6"
						/>
					)}
				</div>

				<div className="flex items-center justify-center gap-1">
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
				</div>

				<div className="flex items-center justify-end">
					<RepeatButton
						className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted"
						iconClassName="h-6 w-6"
					/>
					<ShuffleButton
						className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted"
						iconClassName="h-6 w-6"
					/>
				</div>
			</div>
		</div>
	);
}
