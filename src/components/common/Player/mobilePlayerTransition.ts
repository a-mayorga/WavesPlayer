export const MINI_PLAYER_HEIGHT = 68;

/** Height of the bottom-attached mobile tab row (icon + label). */
export const MOBILE_TAB_BAR_HEIGHT = 56;

/**
 * Vertical space reserved under the collapsed mini-player for the
 * bottom-attached tab bar: the 56px tab row plus the 1px divider
 * line between player and tabs. The mini-player and tab bar form
 * one unit at the bottom edge; fullscreen covers both. Safe-area
 * inset is added separately by the caller.
 */
export const MOBILE_TAB_BAR_CLEARANCE = MOBILE_TAB_BAR_HEIGHT + 1;

export type MobilePlayerViewport = {
	width: number;
	height: number;
};

export type MobilePlayerGeometry = {
	containerHeight: number;
	cover: {
		left: number;
		top: number;
		size: number;
		borderRadius: number;
	};
	metadata: {
		left: number;
		top: number;
		width: number;
		titleFontSize: number;
		artistFontSize: number;
	};
	expandedControlsTop: number;
};

export function clamp(value: number, min = 0, max = 1) {
	return Math.min(max, Math.max(min, value));
}

export function lerp(from: number, to: number, progress: number) {
	return from + (to - from) * clamp(progress);
}

/** Smooth 0-to-1 ramp between two expansion-progress stops. */
export function rangeProgress(progress: number, start: number, end: number) {
	if (end <= start) return progress >= end ? 1 : 0;
	const normalized = clamp((progress - start) / (end - start));
	return normalized * normalized * (3 - 2 * normalized);
}

export function getDragExpansion({
	startExpansion,
	deltaY,
	travelDistance
}: {
	startExpansion: number;
	deltaY: number;
	travelDistance: number;
}) {
	if (travelDistance <= 0) return clamp(startExpansion);
	return clamp(startExpansion - deltaY / travelDistance);
}

/**
 * Decide where the player settles after a drag.
 *
 * A clear flick wins over position; otherwise the release velocity is
 * projected a short distance into the future before applying the threshold.
 * `velocityY` is measured in pixels per millisecond, positive when moving
 * down (towards the mini-player).
 */
export function decideSnapTarget({
	expansion,
	velocityY,
	travelDistance
}: {
	expansion: number;
	velocityY: number;
	travelDistance: number;
}): 0 | 1 {
	if (velocityY <= -0.45) return 1;
	if (velocityY >= 0.45) return 0;

	const projectedExpansion =
		travelDistance > 0
			? expansion - (velocityY * 160) / travelDistance
			: expansion;

	return projectedExpansion >= 0.42 ? 1 : 0;
}

/**
 * Critically damped spring (damping = 2 * sqrt(stiffness)) so the sheet
 * settles without oscillation. Stiffness 190 gives a peak velocity of
 * ~4.5 expansions/sec from rest and ~90% of travel in the first 300ms.
 */
export const SPRING_STIFFNESS = 190;
export const SPRING_DAMPING = 2 * Math.sqrt(SPRING_STIFFNESS);
/** Cap release velocity so a hard flick cannot make the sheet jump. */
export const MAX_SPRING_VELOCITY = 2.6;

export type SpringState = { position: number; velocity: number };

/**
 * Advance the spring by `dtSeconds` of real elapsed time, sub-stepped at
 * 240Hz for stability. Negative or huge frame gaps (tab switch, rAF
 * timestamp predating the pointer handler) are clamped so a single bad
 * frame can neither integrate backwards nor teleport the sheet.
 */
export function stepSpring(
	state: SpringState,
	target: 0 | 1,
	dtSeconds: number
): SpringState {
	const elapsed = clamp(dtSeconds, 0, 0.05);
	if (elapsed === 0) return state;
	const steps = Math.max(1, Math.ceil(elapsed / (1 / 240)));
	const dt = elapsed / steps;
	let { position, velocity } = state;
	for (let i = 0; i < steps; i++) {
		const acceleration =
			SPRING_STIFFNESS * (target - position) - SPRING_DAMPING * velocity;
		velocity += acceleration * dt;
		position += velocity * dt;
	}
	return { position, velocity };
}

export function isSpringSettled(state: SpringState, target: 0 | 1) {
	return (
		Math.abs(target - state.position) < 0.001 &&
		Math.abs(state.velocity) < 0.02
	);
}

/**
 * Finger velocity goes stale the moment the finger stops moving. Decay
 * the tracked velocity by how long ago the last move sample arrived so
 * "drag, hold, release" does not launch the spring like a flick.
 */
export function decayVelocity(velocityY: number, ageMs: number) {
	if (ageMs <= 0) return velocityY;
	return velocityY * Math.exp(-ageMs / 90);
}

/**
 * The cover's local (pre-scale) border radius that produces the desired
 * visible radius, quantized to whole pixels. Writing border-radius
 * every frame forces the cover layer to repaint its clip (and shadow);
 * quantizing means most frames skip the write entirely while the
 * visible radius still morphs smoothly at these sizes.
 */
export function getCoverLocalBorderRadius(
	visibleRadius: number,
	scale: number
) {
	if (scale <= 0) return visibleRadius;
	return Math.round(visibleRadius / scale);
}

export function getMobilePlayerGeometry(
	expansion: number,
	viewport: MobilePlayerViewport
): MobilePlayerGeometry {
	const progress = clamp(expansion);
	const width = Math.max(viewport.width, 280);
	const height = Math.max(viewport.height, 480);

	const expandedCoverSize = clamp(
		Math.min(width - 32, height * 0.52, 440),
		220,
		440
	);
	const expandedCoverLeft = (width - expandedCoverSize) / 2;
	const expandedCoverTop = clamp(height * 0.115, 72, 112);

	const coverSize = lerp(48, expandedCoverSize, progress);
	const coverLeft = lerp(16, expandedCoverLeft, progress);
	const coverTop = lerp(12, expandedCoverTop, progress);

	const expandedMetadataTop = expandedCoverTop + expandedCoverSize + 24;
	// Metadata needs to move slightly ahead of linear progress so it clears
	// the growing cover instead of sliding underneath its bottom edge.
	const metadataTopProgress = Math.pow(progress, 0.85);
	const metadataTop = lerp(17, expandedMetadataTop, metadataTopProgress);
	const metadataLayoutProgress = rangeProgress(progress, 0.15, 0.75);

	return {
		containerHeight: lerp(MINI_PLAYER_HEIGHT, height, progress),
		cover: {
			left: coverLeft,
			top: coverTop,
			size: coverSize,
			borderRadius: lerp(8, 16, progress)
		},
		metadata: {
			left: lerp(76, 24, metadataLayoutProgress),
			top: metadataTop,
			width: lerp(
				Math.max(width - 192, 120),
				width - 48,
				metadataLayoutProgress
			),
			titleFontSize: lerp(14, 22, metadataLayoutProgress),
			artistFontSize: lerp(12, 15, metadataLayoutProgress)
		},
		expandedControlsTop: expandedMetadataTop + 82
	};
}
