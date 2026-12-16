import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { usePlayerStore } from '@/components/common/Player/player.store';
import { formatTime } from '@/utils/formatTime';
import { timeFromPointer } from '@/utils/seek';
import {
	buildCrestPaths,
	crestPointCountForWidth,
	crestPoints,
	flowingCrestPoints,
	smoothPeaks
} from '@/utils/waveform';
import { useWaveformPeaks } from '@/hooks/useWaveformPeaks';

type PlayerProgressProps = {
	/**
	 * stacked: time labels above the bar (fullscreen mobile).
	 * inline: time labels flanking the bar (desktop).
	 */
	layout?: 'stacked' | 'inline';
};

const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

/** Crest geometry in a 100x40 viewBox stretched to the container. */
const BASELINE = 31;
const AMPLITUDE = 28;

/**
 * Interactive wave-ribbon scrubber for the fullscreen and desktop
 * players, matching Alberto's Samsung One UI reference: the played
 * portion is a smooth, flowing wave crest filled above a baseline in
 * the app's violet-to-blue gradient, ending at a circular thumb with a
 * white ring; the unplayed remainder is a plain straight muted line.
 *
 * The crest shape comes from the real preview audio when it can be
 * decoded (Deezer's preview CDN allows cross-origin reads), heavily
 * smoothed into gentle humps, with a deterministic seeded waveform as
 * placeholder/fallback. While playing, traveling sine waves modulate
 * that envelope so the humps visibly flow along the bar, like the
 * One UI reference recording; pausing settles back to the static
 * envelope. The filled crest is clipped at the progress position, so
 * timeupdate only moves a clip-path and the thumb, and the flow loop
 * writes path `d` attributes directly without React re-renders.
 *
 * The mini-player strip intentionally stays a simple non-interactive
 * strip: it is part of the expand/collapse drag surface.
 *
 * Dragging only previews the target time locally; the seek is committed
 * to the audio element on release so playback does not stutter through
 * every intermediate position. A tap commits on pointer-up, which is
 * immediate from the user's perspective. Keyboard seeks commit
 * immediately.
 */
export function PlayerProgress({ layout = 'inline' }: PlayerProgressProps) {
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const currentTime = usePlayerStore(state => state.currentTime);
	const duration = usePlayerStore(state => state.duration);
	const seekTo = usePlayerStore(state => state.seekTo);
	const isPlaying = usePlayerStore(state => state.isPlaying);

	const [scrubTime, setScrubTime] = useState<number | null>(null);
	const dragRef = useRef<{ pointerId: number } | null>(null);
	const sliderRef = useRef<HTMLDivElement | null>(null);
	const fillPathRef = useRef<SVGPathElement | null>(null);
	const linePathRef = useRef<SVGPathElement | null>(null);
	// Flow animation state lives in refs: the rAF loop updates path
	// attributes directly, so playing never re-renders React per frame.
	const flowDepthRef = useRef(0);
	const flowPhaseRef = useRef(0);
	const [width, setWidth] = useState(0);
	const [prefersReducedMotion, setPrefersReducedMotion] = useState(
		() =>
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);

	useEffect(() => {
		if (typeof window.matchMedia !== 'function') return;
		const query = window.matchMedia('(prefers-reduced-motion: reduce)');
		const onChange = (event: MediaQueryListEvent) =>
			setPrefersReducedMotion(event.matches);
		query.addEventListener?.('change', onChange);
		return () => query.removeEventListener?.('change', onChange);
	}, []);

	useEffect(() => {
		const element = sliderRef.current;
		if (!element) return;
		setWidth(element.getBoundingClientRect().width);
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(entries => {
			const entryWidth = entries[0]?.contentRect.width;
			if (entryWidth) setWidth(entryWidth);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const pointCount = crestPointCountForWidth(width);
	const peaks = useWaveformPeaks(currentTrack, pointCount);
	const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');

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

	// The baseline sits low so the crest has room to rise above it,
	// exactly like the reference: wave above, straight line as base.
	const envelope = useMemo(() => smoothPeaks(peaks), [peaks]);
	const { fillPath, linePath } = useMemo(
		() =>
			buildCrestPaths(
				crestPoints(envelope, 100, BASELINE, AMPLITUDE),
				BASELINE
			),
		[envelope]
	);

	// Flowing-crest loop: while playing, traveling waves modulate the
	// envelope so humps visibly move along the bar. Depth eases in on
	// play and settles back to the static envelope over ~320ms on
	// pause. Reduced motion keeps the static crest with no loop.
	useEffect(() => {
		const applyPaths = (timeSeconds: number, depth: number) => {
			const paths = buildCrestPaths(
				flowingCrestPoints(
					envelope,
					100,
					BASELINE,
					AMPLITUDE,
					timeSeconds,
					depth
				),
				BASELINE
			);
			fillPathRef.current?.setAttribute('d', paths.fillPath);
			linePathRef.current?.setAttribute('d', paths.linePath);
		};

		if (prefersReducedMotion) {
			flowDepthRef.current = 0;
			applyPaths(flowPhaseRef.current, 0);
			return;
		}
		if (!isPlaying && flowDepthRef.current <= 0) {
			applyPaths(flowPhaseRef.current, 0);
			return;
		}

		let raf = 0;
		let last = performance.now();
		let stopped = false;

		const frame = (now: number) => {
			if (stopped) return;
			// Clamp dt so returning from a hidden tab or a long frame
			// never makes the wave jump.
			const dt = Math.min(50, Math.max(0, now - last)) / 1000;
			last = now;
			const target = isPlaying ? 1 : 0;
			const step = dt / 0.32;
			flowDepthRef.current =
				flowDepthRef.current < target
					? Math.min(target, flowDepthRef.current + step)
					: Math.max(target, flowDepthRef.current - step);
			// Phase slows as depth settles, so pause eases out instead
			// of freezing mid-hump.
			flowPhaseRef.current += dt * (0.3 + 0.7 * flowDepthRef.current);
			applyPaths(flowPhaseRef.current, flowDepthRef.current);
			if (!isPlaying && flowDepthRef.current <= 0) return;
			raf = requestAnimationFrame(frame);
		};

		const onVisibilityChange = () => {
			if (document.hidden) {
				cancelAnimationFrame(raf);
			} else if (!stopped) {
				last = performance.now();
				raf = requestAnimationFrame(frame);
			}
		};
		document.addEventListener('visibilitychange', onVisibilityChange);
		raf = requestAnimationFrame(frame);
		return () => {
			stopped = true;
			cancelAnimationFrame(raf);
			document.removeEventListener(
				'visibilitychange',
				onVisibilityChange
			);
		};
	}, [envelope, isPlaying, prefersReducedMotion]);

	const bar = (
		<div
			ref={sliderRef}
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
			<div
				key={
					currentTrack
						? `${currentTrack.id ?? currentTrack.title}::${currentTrack.artist}`
						: 'no-track'
				}
				className="wave-crest-enter relative h-10 w-full">
				{/* Unplayed remainder: a plain straight muted line. */}
				<div
					aria-hidden="true"
					data-testid="waveform-remaining"
					className="absolute right-0 left-0 h-[3px] -translate-y-1/2 rounded-full bg-muted-foreground/35"
					style={{ top: `${BASELINE}px` }}
				/>
				{/* Played portion: gradient wave crest clipped at progress. */}
				<svg
					aria-hidden="true"
					data-testid="waveform-played"
					viewBox="0 0 100 40"
					preserveAspectRatio="none"
					className="absolute inset-0 h-full w-full overflow-visible"
					style={{
						clipPath: `inset(0 ${100 - displayProgress}% 0 0)`,
						transition: isScrubbing
							? 'none'
							: 'clip-path 200ms linear'
					}}>
					<defs>
						<linearGradient
							id={`waves-crest-${gradientId}`}
							x1="0"
							y1="0"
							x2="1"
							y2="0">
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
					<g
						style={{
							transformBox: 'fill-box',
							transformOrigin: '50% 100%',
							transform: isScrubbing
								? 'scaleY(1.14)'
								: undefined,
							transition: 'transform 180ms ease-out'
						}}>
						<path
							ref={fillPathRef}
							d={fillPath}
							fill={`url(#waves-crest-${gradientId})`}
							fillOpacity={0.92}
						/>
						<path
							ref={linePathRef}
							d={linePath}
							fill="none"
							stroke={`url(#waves-crest-${gradientId})`}
							strokeWidth={2}
							strokeLinecap="round"
							vectorEffect="non-scaling-stroke"
						/>
						<line
							x1={0}
							y1={BASELINE}
							x2={100}
							y2={BASELINE}
							stroke={`url(#waves-crest-${gradientId})`}
							strokeWidth={3.5}
							strokeLinecap="round"
							vectorEffect="non-scaling-stroke"
						/>
					</g>
				</svg>
				{/* Circular thumb with white ring, like the reference. */}
				<div
					aria-hidden="true"
					data-testid="waveform-thumb"
					className="absolute h-[18px] w-[18px] rounded-full border-[2.5px] border-white shadow-md shadow-black/25"
					style={{
						left: `${displayProgress}%`,
						top: `${BASELINE}px`,
						backgroundImage: 'var(--waves-gradient)',
						transform: `translate(-50%, -50%) scale(${
							isScrubbing ? 1.3 : 1
						})`,
						transition: isScrubbing
							? 'transform 150ms ease-out'
							: 'left 200ms linear, transform 150ms ease-out'
					}}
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
