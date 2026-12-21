import { clamp } from './mobilePlayerTransition';

/**
 * Pure logic for the fullscreen horizontal swipe (previous/next).
 *
 * The vertical expand/collapse drag and this horizontal track-change
 * drag share one pointer surface, so the first decision is axis
 * locking: once the finger has moved far enough to tell intent, the
 * dominant axis owns the whole gesture. A diagonal that starts
 * vertical collapses; one that starts horizontal changes track.
 */

export type SwipeAxis = 'pending' | 'horizontal' | 'vertical';
export type SwipeDirection = 'next' | 'previous';

/** Movement (px) before the gesture axis locks. */
export const AXIS_LOCK_THRESHOLD_PX = 12;
/** Flick velocity (px/ms) that commits a swipe on its own. */
export const SWIPE_FLICK_VELOCITY = 0.45;
/** A flick still needs this much travel so taps/jitter never commit. */
export const SWIPE_FLICK_MIN_DISTANCE_PX = 24;

/**
 * Decide the gesture axis from total displacement. Until the finger
 * passes the lock threshold the axis stays pending; afterwards the
 * dominant axis wins. Exact diagonals resolve to vertical so a
 * collapse attempt is never hijacked into a track change.
 */
export function decideSwipeAxis(deltaX: number, deltaY: number): SwipeAxis {
	if (
		Math.max(Math.abs(deltaX), Math.abs(deltaY)) < AXIS_LOCK_THRESHOLD_PX
	) {
		return 'pending';
	}
	return Math.abs(deltaX) > Math.abs(deltaY) ? 'horizontal' : 'vertical';
}

/** Swipe left goes to the next track, swipe right to the previous. */
export function swipeDirectionFromDelta(deltaX: number): SwipeDirection {
	return deltaX < 0 ? 'next' : 'previous';
}

/** Distance (px) a slow drag must cover to commit a track change. */
export function swipeCommitDistance(viewportWidth: number) {
	return clamp(viewportWidth * 0.27, 72, 120);
}

/**
 * Whether releasing the swipe changes the track. A clear flick in
 * the swipe direction commits even over a short distance; otherwise
 * the drag must pass the distance threshold. Velocity is px/ms,
 * signed like deltaX.
 */
export function shouldCommitSwipe({
	deltaX,
	velocityX,
	viewportWidth
}: {
	deltaX: number;
	velocityX: number;
	viewportWidth: number;
}) {
	const distance = Math.abs(deltaX);
	if (distance >= swipeCommitDistance(viewportWidth)) return true;
	return (
		distance >= SWIPE_FLICK_MIN_DISTANCE_PX &&
		Math.abs(velocityX) >= SWIPE_FLICK_VELOCITY &&
		Math.sign(velocityX) === Math.sign(deltaX)
	);
}

/**
 * Whether a swipe in `direction` can do anything from the current
 * queue position. Next needs a following entry, unless repeat is
 * on (`wrapNext`): a swipe is a manual next, so at the queue end
 * it wraps to the start like the button does. Previous mirrors the
 * button: it restarts the track after the restart threshold, so it
 * is available mid-track even at the queue start; at the very start
 * of the first track there is nowhere to go (previous never wraps).
 */
export function canSwipeDirection({
	direction,
	queueIndex,
	queueLength,
	currentTime,
	restartThresholdSeconds,
	wrapNext = false
}: {
	direction: SwipeDirection;
	queueIndex: number;
	queueLength: number;
	currentTime: number;
	restartThresholdSeconds: number;
	wrapNext?: boolean;
}) {
	if (queueIndex < 0 || queueLength === 0) return false;
	if (direction === 'next') return wrapNext || queueIndex < queueLength - 1;
	return queueIndex > 0 || currentTime > restartThresholdSeconds;
}

/**
 * Elastic resistance for swiping past a queue end: the cover follows
 * the finger with diminishing returns and never travels far, so the
 * limit is felt instead of the track silently not changing.
 */
export function elasticSwipeOffset(deltaX: number) {
	const magnitude = 72 * (1 - Math.exp(-Math.abs(deltaX) / 90));
	return Math.sign(deltaX) * magnitude;
}

/**
 * Visual state for a given horizontal offset: the cover shrinks,
 * fades, and tilts slightly as it leaves, like a card being swiped
 * away. Progress is relative to the viewport width.
 */
export function getSwipeVisual(offsetX: number, viewportWidth: number) {
	const progress =
		viewportWidth > 0 ? clamp(Math.abs(offsetX) / viewportWidth) : 0;
	return {
		progress,
		scale: 1 - progress * 0.06,
		opacity: 1 - progress * 0.35,
		rotationDeg: (offsetX / Math.max(viewportWidth, 1)) * 4
	};
}

/**
 * Spring for the horizontal offset in pixels (spring-back and the
 * commit slide-out). Critically damped like the expansion spring so
 * the cover settles without oscillation; slightly stiffer because
 * the distances are smaller and the gesture should feel snappy.
 */
export const SWIPE_SPRING_STIFFNESS = 260;
export const SWIPE_SPRING_DAMPING = 2 * Math.sqrt(SWIPE_SPRING_STIFFNESS);
/** Cap release velocity (px/s) so a hard flick cannot teleport. */
export const MAX_SWIPE_SPRING_VELOCITY = 2400;

export type SwipeSpringState = { position: number; velocity: number };

export function stepSwipeSpring(
	state: SwipeSpringState,
	target: number,
	dtSeconds: number
): SwipeSpringState {
	const elapsed = clamp(dtSeconds, 0, 0.05);
	if (elapsed === 0) return state;
	const steps = Math.max(1, Math.ceil(elapsed / (1 / 240)));
	const dt = elapsed / steps;
	let { position, velocity } = state;
	for (let i = 0; i < steps; i++) {
		const acceleration =
			SWIPE_SPRING_STIFFNESS * (target - position) -
			SWIPE_SPRING_DAMPING * velocity;
		velocity += acceleration * dt;
		position += velocity * dt;
	}
	return { position, velocity };
}

export function isSwipeSpringSettled(
	state: SwipeSpringState,
	target: number
) {
	return (
		Math.abs(target - state.position) < 0.5 &&
		Math.abs(state.velocity) < 8
	);
}
