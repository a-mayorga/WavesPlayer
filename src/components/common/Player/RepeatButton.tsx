import { Repeat } from 'lucide-react';
import { useId } from 'react';

import {
	usePlayerStore,
	type RepeatMode
} from '@/components/common/Player/player.store';

type RepeatButtonProps = {
	className?: string;
	iconClassName?: string;
};

/** Accessible name announces the current mode, e.g. "Repeat one". */
const REPEAT_LABELS: Record<RepeatMode, string> = {
	off: 'Repeat off',
	all: 'Repeat all',
	one: 'Repeat one'
};

/**
 * Repeat toggle shared by the fullscreen controls, the desktop
 * player and the "Up next" header, cycling off -> all -> one -> off
 * so the state reads the same everywhere: muted icon when off, app
 * violet→blue gradient icon with a gradient dot under it for
 * repeat-all (like shuffle), and the gradient icon with a "1"
 * badge for repeat-one. `aria-pressed` is true in both repeat
 * modes; the label names which one. Carries `data-player-no-drag`
 * and stops propagation like ShuffleButton: cycling repeat must
 * never start an expand/collapse or swipe prev/next gesture on
 * the mobile sheet.
 */
export function RepeatButton({
	className = 'flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted',
	iconClassName = 'h-5 w-5'
}: RepeatButtonProps) {
	const repeatMode = usePlayerStore(state => state.repeatMode);
	const queueLength = usePlayerStore(state => state.queue.length);
	const cycleRepeatMode = usePlayerStore(state => state.cycleRepeatMode);
	// Several instances can be mounted at once (fullscreen controls
	// plus the queue panel), so the gradient id must be per-instance.
	const gradientId = `repeat-gradient-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

	const isOn = repeatMode !== 'off';
	// With nothing queued there is nothing to repeat yet; an
	// already-on repeat stays toggleable so it can be turned off
	// after the queue empties. A single entry can repeat, so unlike
	// shuffle this does not need two entries.
	const disabled = queueLength === 0 && !isOn;

	return (
		<button
			type="button"
			data-player-no-drag
			aria-label={REPEAT_LABELS[repeatMode]}
			aria-pressed={isOn}
			disabled={disabled}
			onPointerUp={event => event.stopPropagation()}
			onClick={event => {
				event.stopPropagation();
				cycleRepeatMode();
			}}
			className={`relative touch-manipulation ${
				isOn ? '' : 'text-muted-foreground'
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
			<Repeat
				className={iconClassName}
				aria-hidden="true"
				{...(isOn ? { stroke: `url(#${gradientId})` } : {})}
			/>
			{repeatMode === 'all' && (
				<span
					aria-hidden="true"
					data-testid="repeat-active-dot"
					className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
					style={{ background: 'var(--waves-gradient)' }}
				/>
			)}
			{repeatMode === 'one' && (
				<span
					aria-hidden="true"
					data-testid="repeat-one-badge"
					className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-[9px] font-bold leading-none text-white"
					style={{ background: 'var(--waves-gradient)' }}>
					1
				</span>
			)}
		</button>
	);
}
