type RippleProps = {
  x: number;
  y: number;
  onComplete: () => void;
};

export function Ripple({ x, y, onComplete }: RippleProps) {
  return (
    <span
      className="absolute rounded-full bg-white/40 pointer-events-none"
      style={{
        width: 30,
        height: 30,
        top: y - 10,
        left: x - 10,
        animation: "ripple 400ms ease-out",
      }}
      onAnimationEnd={onComplete}
    />
  );
}
