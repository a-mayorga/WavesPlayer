const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

export function timeFromPointer(
	clientX: number,
	rect: Pick<DOMRect, 'left' | 'width'>,
	duration: number
) {
	if (!Number.isFinite(duration) || duration <= 0 || rect.width <= 0) return 0;
	return clamp(((clientX - rect.left) / rect.width) * duration, 0, duration);
}
