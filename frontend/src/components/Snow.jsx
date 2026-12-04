const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  id: i,
  left: `${(i * 17) % 100}%`,
  delay: `${(i % 12) * 0.45}s`,
  duration: `${9 + (i % 8)}s`,
  size: `${0.55 + (i % 5) * 0.18}rem`,
  opacity: 0.35 + (i % 5) * 0.1,
}))

export default function Snow() {
  return (
    <div className="snow-layer" aria-hidden="true">
      {FLAKES.map((flake) => (
        <span
          key={flake.id}
          className="flake"
          style={{
            left: flake.left,
            fontSize: flake.size,
            opacity: flake.opacity,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
        >
          •
        </span>
      ))}
    </div>
  )
}
