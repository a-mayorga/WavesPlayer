import { Pause, Play, SkipForward } from 'lucide-react';
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type PointerEvent as ReactPointerEvent
} from 'react';

import { PlayerFullscreen } from './PlayerFullscreen';
import {
	clamp,
	decideSnapTarget,
	decayVelocity,
	getCoverLocalBorderRadius,
	getDragExpansion,
	getMobilePlayerGeometry,
	isSpringSettled,
	lerp,
	MAX_SPRING_VELOCITY,
	MINI_PLAYER_HEIGHT,
	rangeProgress,
	stepSpring,
	type MobilePlayerViewport
} from './mobilePlayerTransition';
import {
	selectHasNext,
	usePlayerStore
} from '@/components/common/Player/player.store';

type DragState = {
	pointerId: number;
	startX: number;
	startY: number;
	startExpansion: number;
	startTarget: 0 | 1;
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

/** Mini progress strip; subscribes to progress alone so time updates
 * re-render only this 4px bar, never the whole player. */
function MiniProgressStrip() {
	const progress = usePlayerStore(state => state.progress);
	return (
		<div
			className="h-full w-full origin-left rounded-r-full transition-transform duration-100 ease-linear"
			style={{
				transform: `scaleX(${progress / 100})`,
				background: 'var(--waves-gradient)'
			}}
		/>
	);
}

/**
 * Unified expandable mobile player.
 *
 * Performance model: expansion lives in a ref, never in React state.
 * During drags and the snap spring we write transform/opacity directly
 * to the DOM nodes, so a frame costs no React render and no layout —
 * the container and cover move/scale on the compositor. React state
 * only changes on discrete events (drag start/end, target change,
 * play/pause, track change, viewport resize).
 *
 * Interactivity follows the *target* state and becomes available as
 * soon as the relevant controls are visible, not only once the spring
 * fully settles. Previously fullscreen controls stayed inert until
 * expansion > 0.9 and the mini button until expansion < 0.05, so the
 * first tap after opening/collapsing fell through to the drag surface
 * and was swallowed — the reported double-tap bug, made worse by the
 * laggy animation stretching that dead window.
 */
export function PlayerMobile() {
	const isPlaying = usePlayerStore(state => state.isPlaying);
	const currentTrack = usePlayerStore(state => state.currentTrack);
	const isFullscreenOpen = usePlayerStore(state => state.isFullscreenOpen);
	const play = usePlayerStore(state => state.play);
	const pause = usePlayerStore(state => state.pause);
	const next = usePlayerStore(state => state.next);
	const hasNext = usePlayerStore(selectHasNext);
	const openFullscreen = usePlayerStore(state => state.openFullscreen);
	const closeFullscreen = usePlayerStore(state => state.closeFullscreen);

	const [viewport, setViewport] = useState<MobilePlayerViewport>(getViewport);
	const [safeArea, setSafeArea] = useState({ top: 0, bottom: 0 });
	// Dragging/animating are refs, not state: toggling them at finger
	// release used to re-render the whole player in the same frame the
	// spring started, contributing to the released-swipe stutter.
	const [initialExpansion] = useState<0 | 1>(() =>
		isFullscreenOpen && currentTrack ? 1 : 0
	);

	const expansionRef = useRef<number>(initialExpansion);
	const targetRef = useRef<0 | 1>(initialExpansion);
	const animationFrameRef = useRef<number | null>(null);
	const animatingRef = useRef(false);
	const dragRef = useRef<DragState | null>(null);
	const suppressStoreEffectRef = useRef(false);
	const suppressCoverClickRef = useRef(false);
	const suppressMiniClickUntilRef = useRef(0);
	const viewportRef = useRef(viewport);
	const safeAreaRef = useRef(safeArea);
	const lastCoverRadiusRef = useRef<number | null>(null);
	const interactivityRef = useRef({
		mini: null as boolean | null,
		miniNext: null as boolean | null,
		header: null as boolean | null,
		controls: null as boolean | null,
		backdrop: null as boolean | null
	});
	const previousBodyOverflowRef = useRef<string | null>(null);

	const safeAreaProbeRef = useRef<HTMLDivElement | null>(null);
	const containerRef = useRef<HTMLElement | null>(null);
	const backdropRef = useRef<HTMLDivElement | null>(null);
	const gradientRef = useRef<HTMLDivElement | null>(null);
	const miniStripRef = useRef<HTMLDivElement | null>(null);
	const coverRef = useRef<HTMLButtonElement | null>(null);
	const metadataRef = useRef<HTMLDivElement | null>(null);
	const titleRef = useRef<HTMLParagraphElement | null>(null);
	const artistRef = useRef<HTMLParagraphElement | null>(null);
	const miniButtonRef = useRef<HTMLButtonElement | null>(null);
	const miniNextButtonRef = useRef<HTMLButtonElement | null>(null);
	const headerRef = useRef<HTMLDivElement | null>(null);
	const controlsRef = useRef<HTMLDivElement | null>(null);

	viewportRef.current = viewport;
	safeAreaRef.current = safeArea;

	/**
	 * Write every expansion-dependent style directly to the DOM.
	 * Transform/opacity only, apart from the cover's border radius
	 * (counter-scaled so the visible radius morphs 8px -> 16px).
	 */
	const applyExpansion = useCallback((value: number) => {
		const expansion = clamp(value);
		expansionRef.current = expansion;

		const vp = viewportRef.current;
		const safe = safeAreaRef.current;
		const geometry = getMobilePlayerGeometry(expansion, vp);
		const expanded = getMobilePlayerGeometry(1, vp);
		const travel = Math.max(vp.height - MINI_PLAYER_HEIGHT - safe.bottom, 1);
		const target = targetRef.current;
		const dragging = (dragRef.current?.maxDistance ?? 0) >= 8;
		const cache = interactivityRef.current;

		const container = containerRef.current;
		if (container) {
			container.dataset.expansion = expansion.toFixed(3);
			container.style.transform = `translate3d(0, ${(1 - expansion) * travel}px, 0)`;
		}

		const backdrop = backdropRef.current;
		if (backdrop) {
			backdrop.style.opacity = String(expansion * 0.45);
			const interactive = target === 1 && expansion > 0.5;
			if (cache.backdrop !== interactive) {
				cache.backdrop = interactive;
				backdrop.style.pointerEvents = interactive ? 'auto' : 'none';
			}
		}

		if (gradientRef.current) {
			gradientRef.current.style.opacity = String(expansion);
		}

		if (miniStripRef.current) {
			miniStripRef.current.style.opacity = String(
				1 - rangeProgress(expansion, 0, 0.25)
			);
		}

		const cover = coverRef.current;
		if (cover) {
			const scale = geometry.cover.size / expanded.cover.size;
			// Cover/metadata coordinates are relative to the sheet's top
			// edge, which is the mini-player's top edge when collapsed.
			const top = geometry.cover.top + expansion * safe.top;
			cover.style.transform = `translate3d(${geometry.cover.left}px, ${top}px, 0) scale(${scale})`;
			// Border-radius writes force the cover layer to repaint its
			// clip (and shadow) — measured as the single biggest source
			// of dropped frames in the spring. The local radius is
			// quantized and only written when it actually changes by a
			// visible amount, so most frames are pure transform.
			const radius = getCoverLocalBorderRadius(
				geometry.cover.borderRadius,
				scale
			);
			if (
				lastCoverRadiusRef.current === null ||
				Math.abs(radius - lastCoverRadiusRef.current) >= 2 ||
				expansion === 0 ||
				expansion === 1
			) {
				lastCoverRadiusRef.current = radius;
				cover.style.borderRadius = `${radius}px`;
			}
		}

		const metadata = metadataRef.current;
		if (metadata) {
			const expandedTop = expanded.metadata.top + safe.top;
			const top = geometry.metadata.top + expansion * safe.top;
			metadata.style.transform = `translate3d(${geometry.metadata.left - 24}px, ${top - expandedTop}px, 0)`;
		}
		if (titleRef.current) {
			titleRef.current.style.transform = `scale(${geometry.metadata.titleFontSize / 22})`;
		}
		if (artistRef.current) {
			const layoutProgress = rangeProgress(expansion, 0.15, 0.75);
			const dy = lerp(-13.3, 0, layoutProgress);
			artistRef.current.style.transform = `translateY(${dy}px) scale(${geometry.metadata.artistFontSize / 15})`;
		}

		// Controls become tappable as soon as they are visible on the
		// side we are heading to — not after the spring settles.
		// Interactivity/visibility/aria writes are cached: they only hit
		// the DOM when the boolean actually flips, not every frame.
		const miniOpacity = 1 - rangeProgress(expansion, 0, 0.5);
		const miniButton = miniButtonRef.current;
		if (miniButton) {
			const interactive = !dragging && target === 0 && expansion <= 0.55;
			miniButton.style.opacity = String(miniOpacity);
			miniButton.style.transform = `translateY(${expansion * 16}px) scale(${0.9 + miniOpacity * 0.1})`;
			if (cache.mini !== interactive) {
				cache.mini = interactive;
				miniButton.style.pointerEvents = interactive ? 'auto' : 'none';
				miniButton.inert = !interactive;
				miniButton.setAttribute('aria-hidden', String(!interactive));
			}
			const visibility = expansion >= 0.5 ? 'hidden' : 'visible';
			if (miniButton.style.visibility !== visibility) {
				miniButton.style.visibility = visibility;
			}
		}

		const miniNextButton = miniNextButtonRef.current;
		if (miniNextButton) {
			const interactive = !dragging && target === 0 && expansion <= 0.55;
			miniNextButton.style.opacity = String(miniOpacity);
			miniNextButton.style.transform = `translateY(${expansion * 16}px) scale(${0.9 + miniOpacity * 0.1})`;
			if (cache.miniNext !== interactive) {
				cache.miniNext = interactive;
				miniNextButton.style.pointerEvents = interactive ? 'auto' : 'none';
				miniNextButton.inert = !interactive;
				miniNextButton.setAttribute('aria-hidden', String(!interactive));
			}
			const visibility = expansion >= 0.5 ? 'hidden' : 'visible';
			if (miniNextButton.style.visibility !== visibility) {
				miniNextButton.style.visibility = visibility;
			}
		}

		const headerOpacity = rangeProgress(expansion, 0.4, 0.85);
		const header = headerRef.current;
		if (header) {
			const interactive = !dragging && target === 1 && expansion >= 0.75;
			header.style.opacity = String(headerOpacity);
			header.style.transform = `translateY(${(1 - headerOpacity) * -12}px)`;
			if (cache.header !== interactive) {
				cache.header = interactive;
				header.style.pointerEvents = interactive ? 'auto' : 'none';
				header.inert = !interactive;
			}
			const visibility = expansion <= 0.4 ? 'hidden' : 'visible';
			if (header.style.visibility !== visibility) {
				header.style.visibility = visibility;
				header.setAttribute('aria-hidden', String(expansion < 0.5));
			}
		}

		const controlsOpacity = rangeProgress(expansion, 0.35, 0.8);
		const controls = controlsRef.current;
		if (controls) {
			const interactive = !dragging && target === 1 && expansion >= 0.45;
			controls.style.opacity = String(controlsOpacity);
			controls.style.transform = `translateY(${(1 - controlsOpacity) * 24}px)`;
			if (cache.controls !== interactive) {
				cache.controls = interactive;
				controls.style.pointerEvents = interactive ? 'auto' : 'none';
				controls.inert = !interactive;
			}
			const visibility = expansion <= 0.35 ? 'hidden' : 'visible';
			if (controls.style.visibility !== visibility) {
				controls.style.visibility = visibility;
				controls.setAttribute('aria-hidden', String(expansion < 0.5));
			}
		}
	}, []);

	/**
	 * Layer promotion and shadow management, applied once when motion
	 * starts/stops rather than per frame. During the released spring
	 * (the phase Alberto reported as stuttery) the sheet/cover shadows
	 * are dropped entirely: a large blurred shadow repainting while
	 * the cover scales is expensive, and the darkening backdrop
	 * already separates the sheet. Shadows fade back in at rest.
	 * Held dragging keeps shadows, since it already felt fluid.
	 */
	const setMotionPhase = useCallback(
		(phase: 'idle' | 'dragging' | 'spring') => {
			const moving = phase !== 'idle';
			const layers: [HTMLElement | null, string][] = [
				[containerRef.current, 'transform'],
				[backdropRef.current, 'opacity'],
				[gradientRef.current, 'opacity'],
				[coverRef.current, 'transform'],
				[metadataRef.current, 'transform'],
				[titleRef.current, 'transform'],
				[artistRef.current, 'transform'],
				[miniButtonRef.current, 'transform, opacity'],
				[miniNextButtonRef.current, 'transform, opacity'],
				[headerRef.current, 'transform, opacity'],
				[controlsRef.current, 'transform, opacity']
			];
			for (const [el, willChange] of layers) {
				if (el) el.style.willChange = moving ? willChange : '';
			}
			const shadowless = phase === 'spring';
			for (const el of [containerRef.current, coverRef.current]) {
				if (!el) continue;
				el.style.transition = shadowless
					? 'none'
					: 'box-shadow 180ms ease-out';
				el.style.boxShadow = shadowless ? 'none' : '';
			}
			if (containerRef.current) {
				containerRef.current.style.cursor =
					phase === 'dragging' ? 'grabbing' : '';
			}
			// Background scroll lock, managed imperatively so it does
			// not need React state.
			const shouldLock =
				moving || usePlayerStore.getState().isFullscreenOpen;
			if (shouldLock && previousBodyOverflowRef.current === null) {
				previousBodyOverflowRef.current = document.body.style.overflow;
				document.body.style.overflow = 'hidden';
			} else if (!shouldLock && previousBodyOverflowRef.current !== null) {
				document.body.style.overflow = previousBodyOverflowRef.current;
				previousBodyOverflowRef.current = null;
			}
		},
		[]
	);

	const cancelAnimation = useCallback(() => {
		if (animationFrameRef.current !== null) {
			cancelAnimationFrame(animationFrameRef.current);
			animationFrameRef.current = null;
		}
		if (animatingRef.current) {
			animatingRef.current = false;
			setMotionPhase(dragRef.current ? 'dragging' : 'idle');
		}
	}, [setMotionPhase]);

	const animateTo = useCallback(
		(target: 0 | 1, initialVelocity = 0) => {
			cancelAnimation();
			targetRef.current = target;

			if (prefersReducedMotion() || expansionRef.current === target) {
				applyExpansion(target);
				setMotionPhase('idle');
				return;
			}

			let spring = {
				position: expansionRef.current,
				velocity: clamp(
					initialVelocity,
					-MAX_SPRING_VELOCITY,
					MAX_SPRING_VELOCITY
				)
			};
			// Baseline from the first rAF timestamp itself: using
			// performance.now() here can predate that timestamp and
			// integrate the first frame backwards.
			let lastTime: number | null = null;
			animatingRef.current = true;
			setMotionPhase('spring');

			const tick = (now: number) => {
				const dt =
					lastTime === null ? 1 / 120 : (now - lastTime) / 1000;
				lastTime = now;
				spring = stepSpring(spring, target, dt);

				if (isSpringSettled(spring, target)) {
					animatingRef.current = false;
					animationFrameRef.current = null;
					applyExpansion(target);
					setMotionPhase('idle');
					return;
				}

				applyExpansion(spring.position);
				animationFrameRef.current = requestAnimationFrame(tick);
			};

			animationFrameRef.current = requestAnimationFrame(tick);
		},
		[applyExpansion, cancelAnimation, setMotionPhase]
	);

	const setFullscreenTarget = useCallback(
		(target: 0 | 1, initialVelocity = 0) => {
			const storeIsOpen = usePlayerStore.getState().isFullscreenOpen;
			if (storeIsOpen !== (target === 1)) {
				// This component is already animating with the gesture
				// velocity; don't let the store effect restart the spring.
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

	// Re-apply geometry after viewport/safe-area changes and on mount,
	// before paint so the sheet never flashes at the wrong expansion.
	useLayoutEffect(() => {
		applyExpansion(expansionRef.current);
	}, [applyExpansion, viewport, safeArea, currentTrack]);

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

	// Scroll lock follows fullscreen state; drag/spring phases lock
	// imperatively in setMotionPhase.
	useEffect(() => {
		setMotionPhase(
			animatingRef.current
				? 'spring'
				: dragRef.current
					? 'dragging'
					: 'idle'
		);
	}, [isFullscreenOpen, setMotionPhase]);

	useEffect(
		() => () => {
			cancelAnimation();
			if (previousBodyOverflowRef.current !== null) {
				document.body.style.overflow = previousBodyOverflowRef.current;
				previousBodyOverflowRef.current = null;
			}
		},
		[cancelAnimation]
	);

	const travelDistance = Math.max(
		viewport.height - MINI_PLAYER_HEIGHT - safeArea.bottom,
		1
	);
	const expandedGeometry = getMobilePlayerGeometry(1, viewport);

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
			startTarget: targetRef.current,
			startTime: performance.now(),
			lastY: event.clientY,
			lastTime: performance.now(),
			velocityY: 0,
			maxDistance: 0
		};
		setMotionPhase('dragging');

		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is a progressive enhancement; dragging still
			// works while the pointer remains over the player.
		}
	};

	const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;

		// Use coalesced samples when available so velocity reflects the
		// finger's actual path at 120Hz, not just delivered events.
		const samples =
			typeof event.nativeEvent.getCoalescedEvents === 'function'
				? event.nativeEvent.getCoalescedEvents()
				: [];
		const points = samples.length > 0 ? samples : [event.nativeEvent];
		for (const point of points) {
			const now = point.timeStamp || performance.now();
			const elapsed = now - drag.lastTime;
			if (elapsed > 0) {
				const instantVelocity = (point.clientY - drag.lastY) / elapsed;
				drag.velocityY = drag.velocityY * 0.3 + instantVelocity * 0.7;
				drag.lastY = point.clientY;
				drag.lastTime = now;
			}
		}

		drag.maxDistance = Math.max(
			drag.maxDistance,
			Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY)
		);

		applyExpansion(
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
		suppressCoverClickRef.current = drag.maxDistance >= 8;
		// Velocity from a finger that stopped moving before release is
		// stale; decay it so hold-then-release does not launch a flick.
		const releaseVelocityY = decayVelocity(
			drag.velocityY,
			performance.now() - drag.lastTime
		);

		const wasTap =
			!cancelled &&
			drag.maxDistance < 10 &&
			performance.now() - drag.startTime < 500;

		if (wasTap) {
			// Only a tap on the settled mini-player opens it. A tap that
			// lands mid-animation (e.g. aiming for pause while the sheet
			// is still moving) must not reverse or restart the motion;
			// it simply lets the current target finish.
			if (drag.startTarget === 0 && drag.startExpansion <= 0.05) {
				setFullscreenTarget(1);
			} else {
				animateTo(drag.startTarget);
			}
			return;
		}

		const target = decideSnapTarget({
			expansion: expansionRef.current,
			velocityY: cancelled ? 0 : releaseVelocityY,
			travelDistance
		});
		const initialVelocity = cancelled
			? 0
			: (-releaseVelocityY * 1000) / travelDistance;
		setFullscreenTarget(target, initialVelocity);
	};

	const handleCoverClick = (event: React.MouseEvent<HTMLButtonElement>) => {
		if (suppressCoverClickRef.current) {
			suppressCoverClickRef.current = false;
			return;
		}
		// Pointer taps are handled on pointer-up so a drag cannot also
		// toggle. Keyboard activation has detail 0 and toggles directly.
		if (event.detail !== 0 || !currentTrack) return;
		setFullscreenTarget(targetRef.current === 1 ? 0 : 1);
	};

	const containerStyle: CSSProperties = {
		height: viewport.height,
		touchAction: currentTrack ? 'none' : 'auto'
	};

	const coverStyle: CSSProperties = {
		left: 0,
		top: 0,
		width: expandedGeometry.cover.size,
		height: expandedGeometry.cover.size,
		transformOrigin: '0 0'
	};

	const metadataStyle: CSSProperties = {
		left: 24,
		top: expandedGeometry.metadata.top + safeArea.top,
		width: Math.max(viewport.width - 48, 120)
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
				ref={backdropRef}
				aria-hidden="true"
				className="fixed inset-0 z-40 bg-black opacity-0"
				style={{ pointerEvents: 'none' }}
				onClick={() => setFullscreenTarget(0)}
			/>

			<section
				ref={containerRef}
				data-testid="mobile-player"
				data-expansion={initialExpansion.toFixed(3)}
				aria-label="Music player"
				className={`fixed inset-x-0 bottom-0 z-50 select-none overflow-hidden rounded-t-[20px] border-t border-border bg-background text-foreground shadow-[0_-12px_32px_rgb(0_0_0/0.25)] ${
					currentTrack ? 'cursor-grab' : ''
				}`}
				style={containerStyle}
				onPointerDown={handlePointerDown}
				onPointerMove={handlePointerMove}
				onPointerUp={event => finishDrag(event)}
				onPointerCancel={event => finishDrag(event, true)}>
				<div
					ref={gradientRef}
					aria-hidden="true"
					className="pointer-events-none absolute inset-x-0 top-0 h-[60%] opacity-0"
					style={{
						background:
							'radial-gradient(circle at 50% 0%, rgb(139 92 246 / 0.28), transparent 55%), linear-gradient(180deg, rgb(59 130 246 / 0.12), transparent 55%)'
					}}
				/>

				<div
					ref={miniStripRef}
					aria-hidden="true"
					className="absolute inset-x-0 top-0 z-30 h-1 bg-muted">
					<MiniProgressStrip />
				</div>

				<button
					ref={coverRef}
					type="button"
					disabled={!currentTrack}
					aria-label={
						isFullscreenOpen
							? 'Collapse player from album cover'
							: 'Expand player'
					}
					aria-expanded={isFullscreenOpen}
					onClick={handleCoverClick}
					className="absolute z-10 overflow-hidden bg-muted p-0 shadow-[0_18px_40px_rgb(0_0_0/0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default"
					style={coverStyle}>
					{currentTrack ? (
						<img
							src={currentTrack.cover}
							alt={`${currentTrack.title} cover`}
							draggable={false}
							decoding="async"
							className="h-full w-full object-cover"
						/>
					) : (
						<span aria-hidden="true" className="block h-full w-full" />
					)}
				</button>

				<div
					ref={metadataRef}
					className="absolute z-10 min-w-0"
					style={metadataStyle}>
					<p
						ref={titleRef}
						className="origin-top-left truncate font-semibold leading-tight"
						style={{ fontSize: 22 }}>
						{currentTrack?.title ?? 'No track selected'}
					</p>
					<p
						ref={artistRef}
						className="origin-top-left truncate leading-tight text-muted-foreground"
						style={{ fontSize: 15, marginTop: 6 }}>
						{currentTrack?.artist ??
							'Search for a song to start listening'}
					</p>
				</div>

				{currentTrack && (
					<button
						ref={miniNextButtonRef}
						type="button"
						data-player-no-drag
						aria-label="Next track"
						disabled={!hasNext}
						onPointerUp={event => {
							if (!event.isPrimary || event.button !== 0 || !hasNext) return;
							event.stopPropagation();
							suppressMiniClickUntilRef.current = performance.now() + 500;
							next();
						}}
						onClick={event => {
							event.stopPropagation();
							if (performance.now() < suppressMiniClickUntilRef.current) return;
							next();
						}}
						className={`absolute right-14 z-20 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default [@media(hover:hover)]:hover:bg-muted ${hasNext ? '' : 'text-muted-foreground/50'}`}
						style={{ top: 12 }}>
						<SkipForward className="h-6 w-6" aria-hidden="true" />
					</button>
				)}

				{currentTrack && (
					<button
						ref={miniButtonRef}
						type="button"
						data-player-no-drag
						aria-label={isPlaying ? 'Pause' : 'Play'}
						onPointerUp={event => {
							// See PlayerControls: toggle on pointer-up so a
							// tap during the sheet animation is not lost
							// when the moving button leaves the finger.
							if (!event.isPrimary || event.button !== 0) return;
							event.stopPropagation();
							suppressMiniClickUntilRef.current =
								performance.now() + 500;
							if (isPlaying) {
								pause();
							} else {
								play();
							}
						}}
						onClick={event => {
							event.stopPropagation();
							if (performance.now() < suppressMiniClickUntilRef.current)
								return;
							if (isPlaying) {
								pause();
							} else {
								play();
							}
						}}
						className="absolute right-3 z-20 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted"
						style={{ top: 12 }}
					>
						{isPlaying ? (
							<Pause className="h-6 w-6" aria-hidden="true" />
						) : (
							<Play className="h-6 w-6" aria-hidden="true" />
						)}
					</button>
				)}

				{currentTrack && (
					<PlayerFullscreen
						headerRef={headerRef}
						controlsRef={controlsRef}
						controlsTop={expandedGeometry.expandedControlsTop + safeArea.top}
						onCollapse={() => setFullscreenTarget(0)}
					/>
				)}
			</section>
		</>
	);
}
