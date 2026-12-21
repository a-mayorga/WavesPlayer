import { ChevronDown, ListMusic } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';
import { PlayerControls } from './PlayerControls';
import { PlayerQueuePanel } from './PlayerQueue';

type PlayerFullscreenProps = {
	headerRef: RefObject<HTMLDivElement | null>;
	controlsRef: RefObject<HTMLDivElement | null>;
	controlsTop: number;
	onCollapse: () => void;
};

/**
 * The fullscreen-only chrome for the unified mobile player.
 *
 * The cover and metadata live in PlayerMobile so the same elements can
 * morph continuously between the mini and fullscreen states. Opacity,
 * transform, and interactivity of these wrappers are written directly
 * to the DOM by PlayerMobile's expansion loop (no React re-render per
 * animation frame); the inline styles here are only the pre-mount
 * hidden state.
 */
export function PlayerFullscreen({
	headerRef,
	controlsRef,
	controlsTop,
	onCollapse
}: PlayerFullscreenProps) {
	const suppressClickUntilRef = useRef(0);
	const [isQueueOpen, setIsQueueOpen] = useState(false);
	const isFullscreenOpen = usePlayerStore(state => state.isFullscreenOpen);

	// The queue sheet belongs to the fullscreen player; collapsing
	// the player closes it instead of leaving it over the mini-player.
	useEffect(() => {
		if (!isFullscreenOpen) setIsQueueOpen(false);
	}, [isFullscreenOpen]);

	return (
		<>
			<div
				ref={headerRef}
				aria-hidden="true"
				inert
				className="absolute inset-x-0 top-0 z-20 opacity-0"
				style={{
					pointerEvents: 'none',
					visibility: 'hidden',
					paddingTop: 'env(safe-area-inset-top)'
				}}>
				<div className="relative flex h-16 items-center justify-center px-4">
					<button
						type="button"
						data-player-no-drag
						aria-label="Collapse player"
						onPointerUp={event => {
							if (!event.isPrimary || event.button !== 0) return;
							suppressClickUntilRef.current = performance.now() + 500;
							onCollapse();
						}}
						onClick={() => {
							if (performance.now() < suppressClickUntilRef.current)
								return;
							onCollapse();
						}}
						className="absolute left-3 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted">
						<ChevronDown className="h-7 w-7" aria-hidden="true" />
					</button>

					<div
						aria-hidden="true"
						className="absolute top-2 h-1.5 w-11 rounded-full bg-muted-foreground/40"
					/>
					<p className="pt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
						Now playing
					</p>

					<button
						type="button"
						data-player-no-drag
						aria-label={isQueueOpen ? 'Close queue' : 'Open queue'}
						aria-expanded={isQueueOpen}
						onPointerUp={event => {
							if (!event.isPrimary || event.button !== 0) return;
							suppressClickUntilRef.current = performance.now() + 500;
							setIsQueueOpen(open => !open);
						}}
						onClick={() => {
							if (performance.now() < suppressClickUntilRef.current)
								return;
							setIsQueueOpen(open => !open);
						}}
						className="absolute right-3 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted">
						<ListMusic className="h-6 w-6" aria-hidden="true" />
					</button>
				</div>
			</div>

			<div
				ref={controlsRef}
				data-player-no-drag
				aria-hidden="true"
				inert
				className="absolute inset-x-4 z-20 opacity-0"
				style={{
					top: controlsTop,
					pointerEvents: 'none',
					visibility: 'hidden'
				}}>
				<PlayerControls />
			</div>

			<PlayerQueuePanel
				variant="mobile"
				open={isQueueOpen}
				onClose={() => setIsQueueOpen(false)}
			/>
		</>
	);
}
