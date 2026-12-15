import { useRef, useState } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';
import { formatTime } from '@/utils/formatTime';
import { timeFromPointer } from '@/utils/seek';

type PlayerProgressProps = {
	/**
	 * stacked: time labels above the bar (fullscreen mobile).
	 * inline: time labels flanking the bar (desktop).
	 */
	layout?: 'stacked' | 'inline';
};

const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

/**
 * Interactive progress scrubber for the fullscreen and desktop players.
 *
 * The mini-player strip intentionally stays non-interactive: it is part of
 * the expand/collapse drag surface, and a 4px strip is a poor touch target.
 *
 * Dragging only previews the target time locally; the seek is committed to
 * the audio element on release so playback does not stutter through every
 * intermediate position. A tap commits on pointer-up, which is immediate
 * from the user's perspective. Keyboard seeks commit immediately.
 */
export function PlayerProgress({ layout = 'inline' }: PlayerProgressProps) {
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const currentTime = usePlayerStore(state => state.currentTime);
	const duration = usePlayerStore(state => state.duration);
	const seekTo = usePlayerStore(state => state.seekTo);

	const [scrubTime, setScrubTime] = useState<number | null>(null);
	const dragRef = useRef<{ pointerId: number } | null>(null);

	const displayTime = scrubTime ?? currentTime;
	const displayProgress =
		duration > 0 ? clamp((displayTime / duration) * 100, 0, 100) : 0;
	const disabled = !currentTrack || duration <= 0;
	const isScrubbing = scrubTime !== null;

	const timeFromEvent = (event: React.PointerEvent<HTMLDivElement>) =>
		timeFromPointer(
			event.clientX,
			event.currentTarget.getBoundingClientRect(),
			duration
		);

	const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
		if (disabled || !event.isPrimary || event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		dragRef.current = { pointerId: event.pointerId };
		try {
			event.currentTarget.setPointerCapture?.(event.pointerId);
		} catch {
			// Some environments throw for synthetic/inactive pointers; the
			// drag still works while the pointer remains over the scrubber.
		}
		setScrubTime(timeFromEvent(event));
	};

	const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
		if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		setScrubTime(timeFromEvent(event));
	};

	const finishScrub = (
		event: React.PointerEvent<HTMLDivElement>,
		commit: boolean
	) => {
		if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const target = timeFromEvent(event);
		dragRef.current = null;
		setScrubTime(null);
		if (commit) seekTo(target);
	};

	const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
		if (disabled) return;

		const step = event.shiftKey ? 10 : 5;
		let target: number | null = null;

		switch (event.key) {
			case 'ArrowLeft':
			case 'ArrowDown':
				target = displayTime - step;
				break;
			case 'ArrowRight':
			case 'ArrowUp':
				target = displayTime + step;
				break;
			case 'PageDown':
				target = displayTime - 10;
				break;
			case 'PageUp':
				target = displayTime + 10;
				break;
			case 'Home':
				target = 0;
				break;
			case 'End':
				target = duration;
				break;
			default:
				return;
		}

		event.preventDefault();
		event.stopPropagation();
		seekTo(clamp(target, 0, duration));
	};

	const bar = (
		<div
			role="slider"
			data-player-no-drag
			data-testid="player-scrubber"
			aria-label="Seek"
			aria-disabled={disabled || undefined}
			aria-valuemin={0}
			aria-valuemax={Math.round(duration)}
			aria-valuenow={Math.round(displayTime)}
			aria-valuetext={`${formatTime(displayTime)} of ${formatTime(duration)}`}
			tabIndex={disabled ? -1 : 0}
			className={`group relative flex h-11 min-w-0 flex-1 touch-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
				disabled ? 'cursor-default opacity-60' : 'cursor-pointer'
			}`}
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={event => finishScrub(event, true)}
			onPointerCancel={event => finishScrub(event, false)}
			onKeyDown={handleKeyDown}
			onClick={event => event.stopPropagation()}>
			<div className="relative h-1 w-full overflow-visible rounded-full bg-muted transition-[height] duration-150 group-hover:h-1.5 group-focus-visible:h-1.5">
				<div
					className="h-full w-full origin-left rounded-full"
					style={{
						transform: `scaleX(${displayProgress / 100})`,
						background: 'var(--waves-gradient)'
					}}
				/>
				<div
					aria-hidden="true"
					className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow transition-opacity duration-150 ${
						isScrubbing
							? 'opacity-100'
							: 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
					}`}
					style={{ left: `${displayProgress}%` }}
				/>
			</div>
		</div>
	);

	if (layout === 'stacked') {
		return (
			<div className="w-full">
				<div className="flex items-center gap-2 text-xs text-muted-foreground">
					<span aria-hidden="true">{formatTime(displayTime)}</span>
					<span aria-hidden="true" className="ml-auto">
						{formatTime(duration)}
					</span>
				</div>
				{bar}
			</div>
		);
	}

	return (
		<div className="flex w-full min-w-0 items-center gap-2 text-xs text-muted-foreground">
			<span aria-hidden="true" className="w-8 shrink-0 text-right tabular-nums">
				{formatTime(displayTime)}
			</span>
			{bar}
			<span aria-hidden="true" className="w-8 shrink-0 tabular-nums">
				{formatTime(duration)}
			</span>
		</div>
	);
}
