import { Pause, Play } from 'lucide-react';
import {
	useCallback,
	useEffect,
	useRef,
	useState,
	type CSSProperties,
	type PointerEvent as ReactPointerEvent
} from 'react';

import { PlayerFullscreen } from './PlayerFullscreen';
import {
	clamp,
	decideSnapTarget,
	getDragExpansion,
	getMobilePlayerGeometry,
	MINI_PLAYER_HEIGHT,
	rangeProgress,
	type MobilePlayerViewport
} from './mobilePlayerTransition';
import { usePlayerStore } from '@/components/common/Player/player.store';

type DragState = {
	pointerId: number;
	startX: number;
	startY: number;
	startExpansion: number;
	startTime: number;
	lastY: number;
	lastTime: number;
	velocityY: number;
	maxDistance: number;
};

function getViewport(): MobilePlayerViewport {
	if (typeof window === 'undefined') return { width: 390, height: 844 };
	return {
		width: window.innerWidth,
		height: window.visualViewport?.height ?? window.innerHeight
	};
}

function prefersReducedMotion() {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

export function PlayerMobile() {
	const {
		isPlaying,
		progress,
		play,
		pause,
		currentTrack,
		isFullscreenOpen,
		openFullscreen,
		closeFullscreen
	} = usePlayerStore();

	const [viewport, setViewport] = useState<MobilePlayerViewport>(getViewport);
	const [safeArea, setSafeArea] = useState({ top: 0, bottom: 0 });
	const [expansion, setExpansion] = useState(() =>
		isFullscreenOpen && currentTrack ? 1 : 0
	);
	const [isDragging, setIsDragging] = useState(false);

	const expansionRef = useRef(expansion);
	const animationFrameRef = useRef<number | null>(null);
	const dragRef = useRef<DragState | null>(null);
	const suppressStoreEffectRef = useRef(false);
	const suppressCoverClickRef = useRef(false);
	const safeAreaProbeRef = useRef<HTMLDivElement | null>(null);

	const setExpansionValue = useCallback((value: number) => {
		const next = clamp(value);
		expansionRef.current = next;
		setExpansion(next);
	}, []);

	const cancelAnimation = useCallback(() => {
		if (animationFrameRef.current !== null) {
			cancelAnimationFrame(animationFrameRef.current);
			animationFrameRef.current = null;
		}
	}, []);

	const animateTo = useCallback(
		(target: 0 | 1, initialVelocity = 0) => {
			cancelAnimation();

			if (prefersReducedMotion()) {
				setExpansionValue(target);
				return;
			}

			let position = expansionRef.current;
			let velocity = clamp(initialVelocity, -4, 4);
			let lastTime = performance.now();

			const tick = (now: number) => {
				const deltaSeconds = Math.min((now - lastTime) / 1000, 0.032);
				lastTime = now;

				// A critically-damped-feeling spring: fast enough to follow a
				// flick, without overshooting past the mini/fullscreen states.
				const stiffness = 180;
				const damping = 27;
				const acceleration =
					stiffness * (target - position) - damping * velocity;
				velocity += acceleration * deltaSeconds;
				position += velocity * deltaSeconds;

				if (
					Math.abs(target - position) < 0.001 &&
					Math.abs(velocity) < 0.02
				) {
					setExpansionValue(target);
					animationFrameRef.current = null;
					return;
				}

				setExpansionValue(position);
				animationFrameRef.current = requestAnimationFrame(tick);
			};

			animationFrameRef.current = requestAnimationFrame(tick);
		},
		[cancelAnimation, setExpansionValue]
	);

	const setFullscreenTarget = useCallback(
		(target: 0 | 1, initialVelocity = 0) => {
			const storeIsOpen = usePlayerStore.getState().isFullscreenOpen;
			if (storeIsOpen !== (target === 1)) {
				// This component is already animating with the gesture velocity;
				// don't let the store effect restart the spring from rest.
				suppressStoreEffectRef.current = true;
				if (target === 1) {
					openFullscreen();
				} else {
					closeFullscreen();
				}
			}
			animateTo(target, initialVelocity);
		},
		[animateTo, closeFullscreen, openFullscreen]
	);

	useEffect(() => {
		const updateViewport = () => {
			setViewport(getViewport());
			const probe = safeAreaProbeRef.current;
			if (probe) {
				const styles = window.getComputedStyle(probe);
				setSafeArea({
					top: Number.parseFloat(styles.paddingTop) || 0,
					bottom: Number.parseFloat(styles.paddingBottom) || 0
				});
			}
		};

		updateViewport();
		window.addEventListener('resize', updateViewport);
		window.visualViewport?.addEventListener('resize', updateViewport);
		return () => {
			window.removeEventListener('resize', updateViewport);
			window.visualViewport?.removeEventListener('resize', updateViewport);
		};
	}, []);

	useEffect(() => {
		if (suppressStoreEffectRef.current) {
			suppressStoreEffectRef.current = false;
			return;
		}
		if (dragRef.current) return;
		animateTo(isFullscreenOpen && currentTrack ? 1 : 0);
	}, [animateTo, currentTrack, isFullscreenOpen]);

	useEffect(() => {
		if (!currentTrack && isFullscreenOpen) closeFullscreen();
	}, [closeFullscreen, currentTrack, isFullscreenOpen]);

	useEffect(() => {
		if (!isFullscreenOpen) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setFullscreenTarget(0);
		};
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	}, [isFullscreenOpen, setFullscreenTarget]);

	useEffect(() => {
		if (expansion <= 0.001 && !isDragging) return;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = previousOverflow;
		};
	}, [expansion, isDragging]);

	useEffect(() => cancelAnimation, [cancelAnimation]);

	const travelDistance = Math.max(viewport.height - MINI_PLAYER_HEIGHT, 1);
	const geometry = getMobilePlayerGeometry(expansion, viewport);
	const miniControlsOpacity = 1 - rangeProgress(expansion, 0, 0.35);
	const isExpanded = expansion > 0.9;

	const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
		if (!currentTrack || !event.isPrimary || event.button !== 0) return;
		if ((event.target as HTMLElement).closest('[data-player-no-drag]')) return;

		cancelAnimation();
		suppressCoverClickRef.current = false;
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			startExpansion: expansionRef.current,
			startTime: performance.now(),
			lastY: event.clientY,
			lastTime: performance.now(),
			velocityY: 0,
			maxDistance: 0
		};
		setIsDragging(true);

		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is a progressive enhancement; dragging still works
			// while the pointer remains over the player.
		}
	};

	const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;

		const now = performance.now();
		const elapsed = now - drag.lastTime;
		if (elapsed > 0) {
			const instantVelocity = (event.clientY - drag.lastY) / elapsed;
			drag.velocityY = drag.velocityY * 0.3 + instantVelocity * 0.7;
			drag.lastY = event.clientY;
			drag.lastTime = now;
		}

		drag.maxDistance = Math.max(
			drag.maxDistance,
			Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY)
		);

		setExpansionValue(
			getDragExpansion({
				startExpansion: drag.startExpansion,
				deltaY: event.clientY - drag.startY,
				travelDistance
			})
		);
	};

	const finishDrag = (
		event: ReactPointerEvent<HTMLElement>,
		cancelled = false
	) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		dragRef.current = null;
		setIsDragging(false);
		suppressCoverClickRef.current = drag.maxDistance >= 8;

		const wasTap =
			!cancelled &&
			drag.maxDistance < 10 &&
			performance.now() - drag.startTime < 500;

		if (wasTap && drag.startExpansion < 0.5) {
			setFullscreenTarget(1);
			return;
		}

		if (wasTap) {
			// A tap on the expanded cover/header does not collapse it; the
			// chevron, Escape, and downward drag are the deliberate exits.
			animateTo(1);
			return;
		}

		const target = decideSnapTarget({
			expansion: expansionRef.current,
			velocityY: cancelled ? 0 : drag.velocityY,
			travelDistance
		});
		const initialVelocity = cancelled
			? 0
			: (-drag.velocityY * 1000) / travelDistance;
		setFullscreenTarget(target, initialVelocity);
	};

	const handleCoverClick = (event: React.MouseEvent<HTMLButtonElement>) => {
		if (suppressCoverClickRef.current) {
			suppressCoverClickRef.current = false;
			return;
		}
		// Pointer taps are handled on pointer-up so a drag cannot also toggle.
		// Keyboard activation has detail 0 and should toggle directly.
		if (event.detail !== 0 || !currentTrack) return;
		setFullscreenTarget(isFullscreenOpen ? 0 : 1);
	};

	const containerStyle: CSSProperties = {
		height:
			geometry.containerHeight + (1 - expansion) * safeArea.bottom,
		borderTopLeftRadius: Math.sin(Math.PI * expansion) * 24,
		borderTopRightRadius: Math.sin(Math.PI * expansion) * 24,
		boxShadow:
			expansion > 0.001
				? `0 ${-12 - expansion * 18}px ${32 + expansion * 32}px rgb(0 0 0 / ${0.18 + expansion * 0.22})`
				: '0 -1px 0 rgb(0 0 0 / 0.08)',
		touchAction: currentTrack ? 'none' : 'auto'
	};

	const coverStyle: CSSProperties = {
		left: geometry.cover.left,
		top: geometry.cover.top + expansion * safeArea.top,
		width: geometry.cover.size,
		height: geometry.cover.size,
		borderRadius: geometry.cover.borderRadius,
		boxShadow: `0 ${4 + expansion * 20}px ${12 + expansion * 36}px rgb(0 0 0 / ${0.18 + expansion * 0.25})`
	};

	const metadataStyle: CSSProperties = {
		left: geometry.metadata.left,
		top: geometry.metadata.top + expansion * safeArea.top,
		width: geometry.metadata.width
	};

	return (
		<>
			<div
				ref={safeAreaProbeRef}
				aria-hidden="true"
				className="pointer-events-none fixed left-0 top-0 h-0 w-0 opacity-0"
				style={{
					paddingTop: 'env(safe-area-inset-top)',
					paddingBottom: 'env(safe-area-inset-bottom)'
				}}
			/>

			<div
				aria-hidden="true"
				className="fixed inset-0 z-40 bg-black"
				style={{
					opacity: expansion * 0.45,
					pointerEvents: isExpanded ? 'auto' : 'none'
				}}
				onClick={() => setFullscreenTarget(0)}
			/>

			<section
				data-testid="mobile-player"
				data-expansion={expansion.toFixed(3)}
				aria-label="Music player"
				className={`fixed inset-x-0 bottom-0 z-50 select-none overflow-hidden border-t border-border bg-background text-foreground ${
					currentTrack
						? isDragging
							? 'cursor-grabbing'
							: 'cursor-grab'
						: ''
				}`}
				style={containerStyle}
				onPointerDown={handlePointerDown}
				onPointerMove={handlePointerMove}
				onPointerUp={event => finishDrag(event)}
				onPointerCancel={event => finishDrag(event, true)}>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0"
					style={{
						opacity: expansion,
						background:
							'radial-gradient(circle at 50% 0%, rgb(139 92 246 / 0.28), transparent 55%), linear-gradient(180deg, rgb(59 130 246 / 0.12), transparent 55%)'
					}}
				/>

				<div
					aria-hidden="true"
					className="absolute inset-x-0 top-0 z-30 h-1 bg-muted"
					style={{ opacity: 1 - rangeProgress(expansion, 0, 0.25) }}>
					<div
						className="h-full rounded-r-full transition-[width] duration-100 ease-linear"
						style={{
							width: `${progress}%`,
							background: 'var(--waves-gradient)'
						}}
					/>
				</div>

				<button
					type="button"
					disabled={!currentTrack}
					aria-label={
						isFullscreenOpen
							? 'Collapse player from album cover'
							: 'Expand player'
					}
					aria-expanded={isFullscreenOpen}
					onClick={handleCoverClick}
					className="absolute z-10 overflow-hidden bg-muted p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default"
					style={coverStyle}>
					{currentTrack ? (
						<img
							src={currentTrack.cover}
							alt={`${currentTrack.title} cover`}
							draggable={false}
							className="h-full w-full object-cover"
						/>
					) : (
						<span aria-hidden="true" className="block h-full w-full" />
					)}
				</button>

				<div
					className="absolute z-10 min-w-0"
					style={metadataStyle}>
					<p
						className="truncate font-semibold leading-tight"
						style={{ fontSize: geometry.metadata.titleFontSize }}>
						{currentTrack?.title ?? 'No track selected'}
					</p>
					<p
						className="truncate leading-tight text-muted-foreground"
						style={{
							fontSize: geometry.metadata.artistFontSize,
							marginTop: 2 + expansion * 4
						}}>
						{currentTrack?.artist ??
							'Search for a song to start listening'}
					</p>
				</div>

				{currentTrack && (
					<button
						type="button"
						data-player-no-drag
						aria-label={isPlaying ? 'Pause' : 'Play'}
						aria-hidden={expansion > 0.5}
						inert={expansion > 0.5}
						onClick={event => {
							event.stopPropagation();
							if (isPlaying) {
								pause();
							} else {
								play();
							}
						}}
						className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
						style={{
							opacity: miniControlsOpacity,
							transform: `scale(${0.9 + miniControlsOpacity * 0.1})`,
							pointerEvents: expansion < 0.05 ? 'auto' : 'none'
						}}>
						{isPlaying ? (
							<Pause className="h-6 w-6" aria-hidden="true" />
						) : (
							<Play className="h-6 w-6" aria-hidden="true" />
						)}
					</button>
				)}

				{currentTrack && (
					<PlayerFullscreen
						expansion={expansion}
						controlsTop={geometry.expandedControlsTop + safeArea.top}
						onCollapse={() => setFullscreenTarget(0)}
					/>
				)}
			</section>
		</>
	);
}
