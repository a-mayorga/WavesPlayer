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

import { CoverTint } from './CoverTint';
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
	MOBILE_TAB_BAR_CLEARANCE,
	rangeProgress,
	stepSpring,
	type MobilePlayerViewport
} from './mobilePlayerTransition';
import {
	PREVIOUS_RESTART_THRESHOLD_SECONDS,
	selectHasNext,
	usePlayerStore,
	type Track
} from '@/components/common/Player/player.store';
import {
	canSwipeDirection,
	decideSwipeAxis,
	elasticSwipeOffset,
	getSwipeVisual,
	isSwipeSpringSettled,
	MAX_SWIPE_SPRING_VELOCITY,
	shouldCommitSwipe,
	stepSwipeSpring,
	swipeDirectionFromDelta,
	type SwipeAxis,
	type SwipeDirection
} from './swipeTrackGesture';

type DragState = {
	pointerId: number;
	startX: number;
	startY: number;
	startExpansion: number;
	startTarget: 0 | 1;
	startTime: number;
	lastX: number;
	lastY: number;
	lastTime: number;
	velocityX: number;
	velocityY: number;
	maxDistance: number;
	/** Locked gesture axis; pending until intent is clear. */
	axis: SwipeAxis;
};

type SwipePreview = {
	direction: SwipeDirection;
	track: Track;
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
	const previous = usePlayerStore(state => state.previous);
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
	// The incoming track shown sliding in during a horizontal swipe.
	// Discrete state (set once per direction change), never per frame.
	const [swipePreview, setSwipePreview] = useState<SwipePreview | null>(null);

	const expansionRef = useRef<number>(initialExpansion);
	const targetRef = useRef<0 | 1>(initialExpansion);
	const animationFrameRef = useRef<number | null>(null);
	const animatingRef = useRef(false);
	const dragRef = useRef<DragState | null>(null);
	const swipeOffsetRef = useRef(0);
	const swipePreviewRef = useRef<SwipePreview | null>(null);
	const swipeAnimationFrameRef = useRef<number | null>(null);
	const finishSwipeCommitRef = useRef<(() => void) | null>(null);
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
	const miniTintRef = useRef<HTMLDivElement | null>(null);
	const miniStripRef = useRef<HTMLDivElement | null>(null);
	const dividerRef = useRef<HTMLDivElement | null>(null);
	const coverRef = useRef<HTMLButtonElement | null>(null);
	const metadataRef = useRef<HTMLDivElement | null>(null);
	const titleRef = useRef<HTMLParagraphElement | null>(null);
	const artistRef = useRef<HTMLParagraphElement | null>(null);
	const miniButtonRef = useRef<HTMLButtonElement | null>(null);
	const miniNextButtonRef = useRef<HTMLButtonElement | null>(null);
	const headerRef = useRef<HTMLDivElement | null>(null);
	const controlsRef = useRef<HTMLDivElement | null>(null);
	const incomingCoverRef = useRef<HTMLDivElement | null>(null);
	const incomingMetadataRef = useRef<HTMLDivElement | null>(null);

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
		const travel = Math.max(
			vp.height - MINI_PLAYER_HEIGHT - safe.bottom - MOBILE_TAB_BAR_CLEARANCE,
			1
		);
		const target = targetRef.current;
		const dragging = (dragRef.current?.maxDistance ?? 0) >= 8;
		const cache = interactivityRef.current;

		const container = containerRef.current;
		if (container) {
			container.dataset.expansion = expansion.toFixed(3);
			container.style.transform = `translate3d(0, ${(1 - expansion) * travel}px, 0)`;
			// The sheet is viewport-height and opaque, so clip it to
			// the visible strip while collapsed: the mini-player plus
			// its 1px divider sit full-width directly above the tabs,
			// forming one bottom unit instead of covering the tabs.
			// The divider is painted on the sheet (z-50) overlapping
			// the tab bar's top row, so no transparent strip can show
			// through between player and tabs at fractional device
			// pixel ratios. The clip opens fully as the sheet expands
			// to fullscreen.
			const bottomClip =
				(1 - expansion) * (vp.height - MINI_PLAYER_HEIGHT - 1);
			container.style.clipPath = `inset(0 0px ${bottomClip}px 0px round 0px)`;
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

		// The mini-player's cover tint belongs to the collapsed
		// surface; the fullscreen glow takes over as it expands.
		if (miniTintRef.current) {
			miniTintRef.current.style.opacity = String(
				1 - rangeProgress(expansion, 0, 0.25)
			);
		}

		if (miniStripRef.current) {
			miniStripRef.current.style.opacity = String(
				1 - rangeProgress(expansion, 0, 0.25)
			);
		}

		if (dividerRef.current) {
			// The divider belongs to the collapsed unit only; fade it
			// out immediately as the sheet starts expanding.
			dividerRef.current.style.opacity = String(
				1 - rangeProgress(expansion, 0, 0.15)
			);
		}

		const swipeOffset = swipeOffsetRef.current;
		const swipeVisual = getSwipeVisual(swipeOffset, vp.width);

		const cover = coverRef.current;
		if (cover) {
			const scale = geometry.cover.size / expanded.cover.size;
			// Cover/metadata coordinates are relative to the sheet's top
			// edge, which is the mini-player's top edge when collapsed.
			const top = geometry.cover.top + expansion * safe.top;
			cover.style.transform = `translate3d(${geometry.cover.left + swipeOffset}px, ${top}px, 0) scale(${scale * swipeVisual.scale}) rotate(${swipeVisual.rotationDeg}deg)`;
			cover.style.opacity = String(swipeVisual.opacity);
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
			metadata.style.transform = `translate3d(${geometry.metadata.left - 24 + swipeOffset * 0.55}px, ${top - expandedTop}px, 0)`;
			metadata.style.opacity = String(1 - swipeVisual.progress * 0.5);
		}

		// Incoming track slides in from the side opposite the swipe:
		// swipe left (next) brings it from the right edge, and it
		// lands exactly where the shared cover sits at rest, so the
		// commit handoff to the real cover element is seamless.
		const preview = swipePreviewRef.current;
		const incomingCover = incomingCoverRef.current;
		if (incomingCover && preview) {
			const side = preview.direction === 'next' ? 1 : -1;
			const x = expanded.cover.left + side * vp.width + swipeOffset;
			const top = expanded.cover.top + safe.top;
			incomingCover.style.transform = `translate3d(${x}px, ${top}px, 0) scale(${0.94 + swipeVisual.progress * 0.06})`;
			incomingCover.style.opacity = String(
				0.35 + swipeVisual.progress * 0.65
			);
		}
		const incomingMetadata = incomingMetadataRef.current;
		if (incomingMetadata && preview) {
			const side = preview.direction === 'next' ? 1 : -1;
			incomingMetadata.style.transform = `translate3d(${side * vp.width + swipeOffset}px, 0, 0)`;
			incomingMetadata.style.opacity = String(swipeVisual.progress);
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
				[miniTintRef.current, 'opacity'],
				[coverRef.current, 'transform'],
				[metadataRef.current, 'transform'],
				[titleRef.current, 'transform'],
				[artistRef.current, 'transform'],
				[miniButtonRef.current, 'transform, opacity'],
				[miniNextButtonRef.current, 'transform, opacity'],
				[headerRef.current, 'transform, opacity'],
				[controlsRef.current, 'transform, opacity'],
				[incomingCoverRef.current, 'transform, opacity'],
				[incomingMetadataRef.current, 'transform, opacity']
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

	const applySwipeOffset = useCallback(
		(offset: number) => {
			swipeOffsetRef.current = offset;
			applyExpansion(expansionRef.current);
		},
		[applyExpansion]
	);

	const updateSwipePreview = useCallback((preview: SwipePreview | null) => {
		swipePreviewRef.current = preview;
		setSwipePreview(preview);
	}, []);

	const cancelSwipeAnimation = useCallback(() => {
		if (swipeAnimationFrameRef.current !== null) {
			cancelAnimationFrame(swipeAnimationFrameRef.current);
			swipeAnimationFrameRef.current = null;
		}
	}, []);

	/**
	 * Spring the horizontal offset to a target (0 for spring-back,
	 * ±viewport width for a commit slide-out), writing transforms
	 * directly to the DOM each frame like the expansion spring.
	 */
	const animateSwipeOffset = useCallback(
		(target: number, initialVelocity: number, onDone: () => void) => {
			cancelSwipeAnimation();
			if (prefersReducedMotion()) {
				applySwipeOffset(target);
				onDone();
				return;
			}
			let spring = {
				position: swipeOffsetRef.current,
				velocity: clamp(
					initialVelocity,
					-MAX_SWIPE_SPRING_VELOCITY,
					MAX_SWIPE_SPRING_VELOCITY
				)
			};
			let lastTime: number | null = null;
			const tick = (now: number) => {
				const dt = lastTime === null ? 1 / 120 : (now - lastTime) / 1000;
				lastTime = now;
				spring = stepSwipeSpring(spring, target, dt);
				if (isSwipeSpringSettled(spring, target)) {
					swipeAnimationFrameRef.current = null;
					applySwipeOffset(target);
					onDone();
					return;
				}
				applySwipeOffset(spring.position);
				swipeAnimationFrameRef.current = requestAnimationFrame(tick);
			};
			swipeAnimationFrameRef.current = requestAnimationFrame(tick);
		},
		[applySwipeOffset, cancelSwipeAnimation]
	);

	/**
	 * Commit a horizontal swipe: slide the current cover out and the
	 * incoming one in, then switch the track at the moment the
	 * incoming cover lands where the shared cover rests, so the
	 * handoff is seamless and the audio change has no visual hitch.
	 * Play/pause is preserved by next()/previous() themselves.
	 */
	const commitSwipe = useCallback(
		(direction: SwipeDirection, velocityX: number) => {
			try {
				navigator.vibrate?.(10);
			} catch {
				// Haptics are a progressive enhancement.
			}
			const width = viewportRef.current.width;
			const finish = () => {
				finishSwipeCommitRef.current = null;
				if (direction === 'next') {
					next();
				} else {
					previous();
				}
				updateSwipePreview(null);
				applySwipeOffset(0);
			};
			// If a new gesture interrupts the slide-out, finalize the
			// track change immediately instead of losing it.
			finishSwipeCommitRef.current = finish;
			animateSwipeOffset(
				direction === 'next' ? -width : width,
				velocityX * 1000,
				finish
			);
		},
		[animateSwipeOffset, applySwipeOffset, next, previous, updateSwipePreview]
	);

	const springBackSwipe = useCallback(
		(velocityX: number) => {
			animateSwipeOffset(0, velocityX * 1000, () => {
				updateSwipePreview(null);
				applySwipeOffset(0);
			});
		},
		[animateSwipeOffset, applySwipeOffset, updateSwipePreview]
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
	}, [applyExpansion, viewport, safeArea, currentTrack, swipePreview]);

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
			cancelSwipeAnimation();
			if (previousBodyOverflowRef.current !== null) {
				document.body.style.overflow = previousBodyOverflowRef.current;
				previousBodyOverflowRef.current = null;
			}
		},
		[cancelAnimation, cancelSwipeAnimation]
	);

	const travelDistance = Math.max(
		viewport.height -
			MINI_PLAYER_HEIGHT -
			safeArea.bottom -
			MOBILE_TAB_BAR_CLEARANCE,
		1
	);
	const expandedGeometry = getMobilePlayerGeometry(1, viewport);

	const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
		if (!currentTrack || !event.isPrimary || event.button !== 0) return;
		if ((event.target as HTMLElement).closest('[data-player-no-drag]')) return;

		// A swipe commit still sliding out finalizes now, so the new
		// gesture starts from the incoming track at rest.
		if (finishSwipeCommitRef.current) {
			cancelSwipeAnimation();
			finishSwipeCommitRef.current();
		} else {
			cancelSwipeAnimation();
			if (swipeOffsetRef.current !== 0) {
				updateSwipePreview(null);
				applySwipeOffset(0);
			}
		}
		cancelAnimation();
		suppressCoverClickRef.current = false;
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			startExpansion: expansionRef.current,
			startTarget: targetRef.current,
			startTime: performance.now(),
			lastX: event.clientX,
			lastY: event.clientY,
			lastTime: performance.now(),
			velocityX: 0,
			velocityY: 0,
			maxDistance: 0,
			axis: 'pending'
		};
		setMotionPhase('dragging');

		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is a progressive enhancement; dragging still
			// works while the pointer remains over the player.
		}
	};

	/** Horizontal swipe only exists on the settled fullscreen player. */
	const isSwipeEligible = (drag: DragState) =>
		drag.startTarget === 1 && drag.startExpansion >= 0.9;

	const handleSwipeMove = (deltaX: number) => {
		const direction = swipeDirectionFromDelta(deltaX);
		const state = usePlayerStore.getState();
		const canSwipe = canSwipeDirection({
			direction,
			queueIndex: state.queueIndex,
			queueLength: state.queue.length,
			currentTime: state.currentTime,
			restartThresholdSeconds: PREVIOUS_RESTART_THRESHOLD_SECONDS,
			wrapNext: state.repeatMode !== 'off'
		});

		if (canSwipe) {
			// Previous past the restart threshold replays this track, so
			// the incoming cover is the current one sliding back in.
			const incoming =
				direction === 'next'
					? // Repeat wraps manual next, so the incoming cover
						// at the queue end is the first entry again.
						(state.queue[state.queueIndex + 1] ?? state.queue[0])
							?.track
					: state.currentTime > PREVIOUS_RESTART_THRESHOLD_SECONDS
						? state.currentTrack
						: state.queue[state.queueIndex - 1]?.track;
			if (
				incoming &&
				(swipePreviewRef.current?.direction !== direction ||
					swipePreviewRef.current?.track !== incoming)
			) {
				updateSwipePreview({ direction, track: incoming });
			}
		} else if (swipePreviewRef.current) {
			updateSwipePreview(null);
		}

		const width = viewportRef.current.width;
		applySwipeOffset(
			canSwipe
				? clamp(deltaX, -width, width)
				: elasticSwipeOffset(deltaX)
		);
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
				const instantVelocityX = (point.clientX - drag.lastX) / elapsed;
				const instantVelocityY = (point.clientY - drag.lastY) / elapsed;
				drag.velocityX = drag.velocityX * 0.3 + instantVelocityX * 0.7;
				drag.velocityY = drag.velocityY * 0.3 + instantVelocityY * 0.7;
				drag.lastX = point.clientX;
				drag.lastY = point.clientY;
				drag.lastTime = now;
			}
		}

		const deltaX = event.clientX - drag.startX;
		const deltaY = event.clientY - drag.startY;
		drag.maxDistance = Math.max(
			drag.maxDistance,
			Math.hypot(deltaX, deltaY)
		);

		// Axis lock: once intent is clear, one axis owns the gesture.
		// Before that, neither expansion nor swipe offset moves, so a
		// horizontal start never nudges the sheet and vice versa.
		if (drag.axis === 'pending') {
			drag.axis = decideSwipeAxis(deltaX, deltaY);
			if (drag.axis === 'pending') return;
		}

		if (drag.axis === 'horizontal') {
			// Mini-player horizontal movement is ignored cleanly; the
			// gesture is consumed so it cannot become a tap either.
			if (isSwipeEligible(drag)) handleSwipeMove(deltaX);
			return;
		}

		applyExpansion(
			getDragExpansion({
				startExpansion: drag.startExpansion,
				deltaY,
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
		const velocityAge = performance.now() - drag.lastTime;
		const releaseVelocityX = decayVelocity(drag.velocityX, velocityAge);
		const releaseVelocityY = decayVelocity(drag.velocityY, velocityAge);

		if (drag.axis === 'horizontal') {
			if (!isSwipeEligible(drag)) {
				animateTo(drag.startTarget);
				return;
			}
			const deltaX = event.clientX - drag.startX;
			const direction = swipeDirectionFromDelta(deltaX);
			const state = usePlayerStore.getState();
			const canSwipe = canSwipeDirection({
				direction,
				queueIndex: state.queueIndex,
				queueLength: state.queue.length,
				currentTime: state.currentTime,
				restartThresholdSeconds: PREVIOUS_RESTART_THRESHOLD_SECONDS,
				wrapNext: state.repeatMode !== 'off'
			});
			if (
				!cancelled &&
				canSwipe &&
				shouldCommitSwipe({
					deltaX,
					velocityX: releaseVelocityX,
					viewportWidth: viewportRef.current.width
				})
			) {
				commitSwipe(direction, releaseVelocityX);
			} else {
				springBackSwipe(cancelled ? 0 : releaseVelocityX);
			}
			// The sheet itself never moved; keep it settled fullscreen.
			animateTo(1);
			return;
		}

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

	if (!currentTrack) return null;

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
				className={`fixed inset-x-0 bottom-0 z-50 select-none overflow-hidden border-t border-border bg-background text-foreground shadow-[0_-12px_32px_rgb(0_0_0/0.25)] ${
					currentTrack ? 'cursor-grab' : ''
				}`}
				style={containerStyle}
				onPointerDown={handlePointerDown}
				onPointerMove={handlePointerMove}
				onPointerUp={event => finishDrag(event)}
				onPointerCancel={event => finishDrag(event, true)}>
				{/* Subtle cover-color tint on the collapsed mini-player
				    surface, fading out as the sheet expands (opacity is
				    written by the expansion loop). Sits under the cover,
				    metadata, controls, and the solid divider. */}
				<div
					ref={miniTintRef}
					aria-hidden="true"
					className="pointer-events-none absolute inset-x-0 top-0"
					style={{ height: MINI_PLAYER_HEIGHT }}>
					<CoverTint variant="mini" />
				</div>

				{/* Fullscreen ambient glow in the cover's color (app
				    violet/blue until extraction lands or if it fails),
				    crossfading on track change; its opacity follows the
				    expansion loop. */}
				<div
					ref={gradientRef}
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 opacity-0">
					<CoverTint variant="fullscreen" />
				</div>

				<div
					ref={miniStripRef}
					aria-hidden="true"
					className="absolute inset-x-0 top-0 z-30 h-1 bg-muted">
					<MiniProgressStrip />
				</div>

				{/* Solid 1px divider between collapsed player and tabs,
				    painted on the sheet so it overlaps the tab bar's top
				    row: a visible white/gray line, never a transparent
				    gap. Fades out as the sheet expands. */}
				<div
					ref={dividerRef}
					aria-hidden="true"
					data-testid="mobile-player-divider"
					className="pointer-events-none absolute inset-x-0 z-30 h-px bg-gray-400 dark:bg-white/50"
					style={{
						// -1 for the sheet's own 1px top border, so the
						// divider lands inside the clipped visible strip.
						top: MINI_PLAYER_HEIGHT - 1
					}}
				/>

				{swipePreview && (
					<>
						<div
							ref={incomingCoverRef}
							aria-hidden="true"
							className="pointer-events-none absolute z-[9] overflow-hidden rounded-2xl bg-muted shadow-[0_18px_40px_rgb(0_0_0/0.35)]"
							style={coverStyle}>
							<img
								src={swipePreview.track.cover}
								alt=""
								draggable={false}
								decoding="async"
								className="h-full w-full object-cover"
							/>
						</div>
						<div
							ref={incomingMetadataRef}
							aria-hidden="true"
							className="pointer-events-none absolute z-[9] min-w-0"
							style={metadataStyle}>
							<p
								className="truncate font-semibold leading-tight"
								style={{ fontSize: 22 }}>
								{swipePreview.track.title}
							</p>
							<p
								className="truncate leading-tight text-muted-foreground"
								style={{ fontSize: 15, marginTop: 6 }}>
								{swipePreview.track.artist}
							</p>
						</div>
					</>
				)}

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
