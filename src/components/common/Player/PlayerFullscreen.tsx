import { ChevronDown } from 'lucide-react';
import type { CSSProperties } from 'react';

import { PlayerControls } from './PlayerControls';
import { rangeProgress } from './mobilePlayerTransition';

type PlayerFullscreenProps = {
	expansion: number;
	controlsTop: number;
	onCollapse: () => void;
};

/**
 * The fullscreen-only chrome for the unified mobile player.
 *
 * The cover and metadata live in PlayerMobile so the same elements can morph
 * continuously between the mini and fullscreen states; this component only
 * fades in the header, collapse affordance, and expanded controls.
 */
export function PlayerFullscreen({
	expansion,
	controlsTop,
	onCollapse
}: PlayerFullscreenProps) {
	const headerOpacity = rangeProgress(expansion, 0.45, 0.9);
	const controlsOpacity = rangeProgress(expansion, 0.5, 0.95);
	const isInteractive = expansion > 0.9;

	const headerStyle: CSSProperties = {
		opacity: headerOpacity,
		transform: `translateY(${(1 - headerOpacity) * -12}px)`,
		pointerEvents: isInteractive ? 'auto' : 'none'
	};

	const controlsStyle: CSSProperties = {
		top: controlsTop,
		opacity: controlsOpacity,
		transform: `translateY(${(1 - controlsOpacity) * 24}px)`,
		pointerEvents: isInteractive ? 'auto' : 'none'
	};

	return (
		<>
			<div
				aria-hidden={expansion < 0.5}
				inert={!isInteractive}
				className="absolute inset-x-0 top-0 z-20"
				style={{
					...headerStyle,
					paddingTop: 'env(safe-area-inset-top)'
				}}>
				<div className="relative flex h-16 items-center justify-center px-4">
					<button
						type="button"
						data-player-no-drag
						aria-label="Collapse player"
						onClick={onCollapse}
						className="absolute left-3 flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
						<ChevronDown className="h-7 w-7" aria-hidden="true" />
					</button>

					<div
						aria-hidden="true"
						className="absolute top-2 h-1.5 w-11 rounded-full bg-muted-foreground/40"
					/>
					<p className="pt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
						Now playing
					</p>
				</div>
			</div>

			<div
				data-player-no-drag
				aria-hidden={expansion < 0.5}
				inert={!isInteractive}
				className="absolute inset-x-6 z-20"
				style={controlsStyle}>
				<PlayerControls />
			</div>
		</>
	);
}
