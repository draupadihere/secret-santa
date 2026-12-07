const FLAKES = Array.from({ length: 52 }, (_, i) => ({
  id: i,
  left: `${(i * 19 + (i % 7) * 3) % 100}%`,
  delay: `${(i % 14) * 0.55}s`,
  duration: `${8 + (i % 10) * 1.1}s`,
  size: i % 5 === 0 ? `${0.9 + (i % 3) * 0.25}rem` : `${0.35 + (i % 4) * 0.16}rem`,
  opacity: 0.28 + (i % 6) * 0.1,
  drift: i % 2 === 0 ? 28 : -22,
  kind: i % 7 === 0 ? 'crystal' : 'dot',
}))

export default function Snow() {
  return (
    <div className="snow-layer" aria-hidden="true">
      {FLAKES.map((flake) => (
        <span
          key={flake.id}
          className={`flake flake-${flake.kind}`}
          style={{
            left: flake.left,
            fontSize: flake.size,
            opacity: flake.opacity,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            '--drift': `${flake.drift}px`,
          }}
        />
      ))}
    </div>
  )
}
