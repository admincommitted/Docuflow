const STARS = [
  [40, 30],
  [120, 70],
  [210, 24],
  [300, 90],
  [380, 40],
  [470, 80],
  [560, 28],
  [650, 66],
  [730, 34],
  [770, 110],
  [90, 140],
  [260, 150],
  [520, 130],
  [700, 170],
]

/** Draws its children twice side by side, so a layer can scroll left by `width` and start again unseen. */
export function Loop({ width = 800, children }) {
  return (
    <g>
      {children}
      <g transform={`translate(${width} 0)`}>{children}</g>
    </g>
  )
}

/** A layer that scrolls left forever; `time` is one full pass. */
export function Scroll({ time, children }) {
  return (
    <g className="sc-scroll" style={{ '--sc-time': time }}>
      <Loop>{children}</Loop>
    </g>
  )
}

export function Sky({ horizon }) {
  return (
    <>
      <rect width="800" height={horizon + 1} fill="url(#sc-g-sky)" />
      <rect y={horizon * 0.55} width="800" height={horizon * 0.45 + 1} fill="url(#sc-g-haze)" />
      <g className="sc-stars">
        {STARS.map(([x, y]) => (
          <circle key={`${x}-${y}`} className="sc-twinkle" cx={x} cy={y} r="1.4" fill="#fff" />
        ))}
      </g>
      <g className="sc-rays">
        {Array.from({ length: 12 }, (_, index) => (
          <path
            key={index}
            d="M640 110 L632 -120 L648 -120 Z"
            fill="var(--sc-sun)"
            opacity="0.14"
            transform={`rotate(${index * 30} 640 110)`}
          />
        ))}
      </g>
      <circle className="sc-pulse" cx="640" cy="110" r="120" fill="url(#sc-g-sun-glow)" />
      <circle cx="640" cy="110" r="34" fill="url(#sc-g-sun)" />
    </>
  )
}

export function Cloud({ x, y, size = 1 }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M0 30 Q0 14 18 14 Q22 0 40 0 Q58 0 62 14 Q80 12 82 26 Q82 34 72 34 H8 Q0 34 0 30 Z"
      fill="url(#sc-g-cloud)"
    />
  )
}

export function Wheel({ x, y, r = 20 }) {
  return (
    <g className="sc-wheel">
      <circle cx={x} cy={y} r={r} fill="#1f2937" />
      <circle cx={x} cy={y} r={r * 0.48} fill="url(#sc-g-rim)" />
      {[0, 60, 120].map((angle) => (
        <rect
          key={angle}
          x={x - 1.5}
          y={y - r * 0.48}
          width="3"
          height={r * 0.96}
          fill="#4b5563"
          transform={`rotate(${angle} ${x} ${y})`}
        />
      ))}
      <circle cx={x} cy={y} r={r * 0.14} fill="#1f2937" />
    </g>
  )
}

/** A shipping container seen from the side, with a light top edge and door lines. */
export function Box({ x, y, width = 30, height = 17, color }) {
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={color} />
      <rect x={x} y={y} width={width} height={height} fill="url(#sc-g-shade)" />
      <rect x={x} y={y} width={width} height="2" fill="#fff" opacity="0.35" />
      <rect x={x + width / 3} y={y + 4} width="1" height={height - 6} fill="#000" opacity="0.18" />
      <rect x={x + (width * 2) / 3} y={y + 4} width="1" height={height - 6} fill="#000" opacity="0.18" />
    </g>
  )
}
