import { Box, Cloud, Scroll, Sky } from './common'
import { BOX_COLORS } from './colors'
import SceneDefs, { SceneFinish } from './Defs'

const SHIMMER = [
  [40, 330, 46],
  [150, 352, 30],
  [260, 326, 52],
  [420, 344, 36],
  [560, 330, 44],
  [700, 350, 30],
  [80, 392, 38],
  [330, 380, 28],
  [620, 396, 40],
  [190, 430, 34],
  [480, 424, 30],
  [740, 430, 26],
]
// the sun's glitter on the water, under the sun (x 640)
const GLITTER = [
  [640, 306, 26],
  [628, 318, 18],
  [652, 330, 22],
  [636, 344, 30],
  [646, 360, 16],
  [630, 376, 24],
  [650, 394, 20],
  [638, 412, 28],
  [624, 432, 16],
  [656, 452, 22],
  [640, 474, 30],
  [628, 498, 18],
  [650, 522, 24],
]
const PALM_LEAVES = [
  [-48, 6],
  [-34, 30],
  [-10, -26],
  [28, -24],
  [48, 8],
  [32, 32],
]

function CargoShip({ reflection = false }) {
  const boxes = []
  for (let tier = 0; tier < 4; tier++) {
    for (let column = 0; column < 10; column++) {
      if (tier === 3 && (column === 0 || column === 4 || column === 9)) continue
      if (tier === 2 && column === 9) continue
      boxes.push(
        <Box
          key={`${tier}-${column}`}
          x={170 + column * 31}
          y={412 - tier * 18}
          color={BOX_COLORS[(column * 2 + tier * 3) % BOX_COLORS.length]}
        />,
      )
    }
  }
  return (
    <g>
      {!reflection && (
        <ellipse cx="330" cy="514" rx="270" ry="12" fill="#000" opacity="0.35" filter="url(#sc-f-shadow)" />
      )}
      <rect x="92" y="362" width="66" height="68" fill="var(--sc-white)" />
      <rect x="92" y="362" width="66" height="68" fill="url(#sc-g-side)" />
      <rect x="100" y="334" width="54" height="28" fill="var(--sc-white)" />
      <rect x="100" y="334" width="54" height="28" fill="url(#sc-g-side)" />
      <rect x="84" y="332" width="82" height="5" fill="var(--sc-grey)" />
      <rect className="sc-window" x="104" y="342" width="46" height="8" fill="var(--sc-glass)" />
      {[372, 388, 404].map((y) =>
        [98, 110, 122, 134, 146].map((x) => (
          <rect key={`${x}-${y}`} className="sc-window" x={x} y={y} width="6" height="6" fill="var(--sc-glass)" />
        )),
      )}
      <rect x="112" y="300" width="22" height="34" fill="var(--sc-brand)" />
      <rect x="112" y="309" width="22" height="5" fill="var(--sc-white)" />
      <rect x="112" y="300" width="22" height="34" fill="url(#sc-g-side)" />
      <rect x="112" y="300" width="22" height="4" fill="#1f2937" />
      <line x1="152" y1="300" x2="152" y2="334" stroke="var(--sc-grey)" strokeWidth="2" />
      <circle className="sc-blink" cx="152" cy="298" r="3" fill="#ef4444" />
      {boxes}
      <line x1="548" y1="384" x2="548" y2="430" stroke="var(--sc-grey)" strokeWidth="2" />
      <path d="M80 430 H580 Q574 470 552 506 Q548 512 540 512 H110 Q100 512 96 504 Z" fill="var(--sc-brand)" />
      <path d="M80 430 H580 Q574 470 552 506 Q548 512 540 512 H110 Q100 512 96 504 Z" fill="url(#sc-g-shade)" />
      <rect x="80" y="427" width="500" height="5" fill="var(--sc-white)" />
      <rect x="84" y="436" width="492" height="2.5" rx="1" fill="#fff" opacity="0.45" />
      <path d="M88 482 H566 Q560 496 552 506 Q548 512 540 512 H110 Q100 512 96 504 Z" fill="var(--sc-hull-bottom)" />
      <path d="M88 482 H566 Q560 496 552 506 Q548 512 540 512 H110 Q100 512 96 504 Z" fill="url(#sc-g-shade)" />
      <text x="500" y="462" textAnchor="middle" className="sc-ship-name">
        COMMITTED
      </text>
      <circle cx="556" cy="444" r="4" fill="var(--sc-hull-bottom)" />
    </g>
  )
}

function QuayCrane() {
  return (
    <g>
      <ellipse cx="520" cy="548" rx="80" ry="6" fill="#000" opacity="0.3" filter="url(#sc-f-shadow)" />
      <rect x="470" y="250" width="10" height="296" fill="var(--sc-crane)" />
      <rect x="470" y="250" width="10" height="296" fill="url(#sc-g-side)" />
      <rect x="560" y="250" width="10" height="296" fill="var(--sc-crane)" />
      <rect x="560" y="250" width="10" height="296" fill="url(#sc-g-side)" />
      <rect x="470" y="330" width="100" height="8" fill="var(--sc-crane)" />
      <path d="M475 338 L565 430 M565 338 L475 430" stroke="var(--sc-crane)" strokeWidth="5" />
      <path d="M470 244 L518 198 L570 244" fill="none" stroke="var(--sc-crane)" strokeWidth="6" />
      <path d="M518 198 L360 246 M518 198 L664 246" stroke="var(--sc-crane-dark)" strokeWidth="2" />
      <rect x="356" y="244" width="310" height="12" fill="var(--sc-crane)" />
      <rect x="356" y="244" width="310" height="12" fill="url(#sc-g-shade)" />
      <rect x="592" y="256" width="24" height="17" fill="var(--sc-crane-dark)" />
      <rect className="sc-window" x="597" y="260" width="14" height="6" fill="var(--sc-glass)" />
      <g className="sc-trolley">
        <rect x="398" y="256" width="24" height="8" fill="var(--sc-dark)" />
        <line className="sc-cable" x1="410" y1="264" x2="410" y2="300" stroke="var(--sc-dark)" strokeWidth="2" />
        <g className="sc-hook">
          <Box x={394} y={300} width={32} color="#f28c28" />
        </g>
      </g>
    </g>
  )
}

function Palm({ x, size = 1, delay }) {
  const topX = x + 6 * size
  const topY = 545 - 118 * size
  return (
    <g className="sc-palm" style={{ animationDelay: delay }}>
      <path
        d={`M${x} 545 Q${x + 12 * size} ${545 - 60 * size} ${topX} ${topY}`}
        fill="none"
        stroke="var(--sc-trunk)"
        strokeWidth={7 * size}
        strokeLinecap="round"
      />
      {PALM_LEAVES.map(([dx, dy]) => {
        const endX = topX + dx * size
        const endY = topY + dy * size
        return (
          <path
            key={`${dx}-${dy}`}
            d={`M${topX} ${topY} Q${topX + (dx * size) / 2} ${endY - 16 * size} ${endX} ${endY} Q${topX + (dx * size) / 2} ${endY - 4 * size} ${topX} ${topY} Z`}
            fill="var(--sc-palm)"
          />
        )
      })}
    </g>
  )
}

function Gulls() {
  return (
    <g className="sc-gulls">
      {[
        [0, 170],
        [26, 184],
        [52, 164],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path
            className="sc-flap"
            d="M0 0 Q6 -7 12 0 Q18 -7 24 0"
            fill="none"
            stroke="var(--sc-bird)"
            strokeWidth="2.5"
          />
        </g>
      ))}
    </g>
  )
}

export default function SeaScene() {
  return (
    <svg viewBox="0 0 800 640" preserveAspectRatio="xMidYMid slice">
      <SceneDefs />
      <defs>
        <mask id="sc-m-ship-reflect" maskUnits="userSpaceOnUse">
          <rect x="0" y="512" width="800" height="60" fill="url(#sc-g-fade)" />
        </mask>
      </defs>
      <Sky horizon={300} />
      <Scroll time="110s">
        <Cloud x={70} y={70} size={1.2} />
        <Cloud x={420} y={150} size={0.8} />
        <Cloud x={690} y={56} size={0.9} />
      </Scroll>
      <path d="M0 262 Q140 246 300 258 T600 252 T800 260 V302 H0 Z" fill="var(--sc-sand2)" />
      <path d="M0 262 Q140 246 300 258 T600 252 T800 260 V302 H0 Z" fill="url(#sc-g-haze)" />
      <path d="M0 282 Q220 268 420 278 T800 274 V302 H0 Z" fill="var(--sc-sand)" />
      <path d="M0 282 Q220 268 420 278 T800 274 V302 H0 Z" fill="url(#sc-g-shade)" opacity="0.5" />
      <rect y="300" width="800" height="340" fill="url(#sc-g-water)" />
      <rect y="300" width="800" height="2" fill="#fff" opacity="0.45" />
      <g className="sc-glitter">
        {GLITTER.map(([x, y, width], index) => (
          <ellipse
            key={y}
            cx={x}
            cy={y}
            rx={width / 2}
            ry="1.8"
            fill="var(--sc-sun)"
            opacity={0.85 - index * 0.05}
            style={{ animationDelay: `${-index * 0.23}s` }}
          />
        ))}
      </g>
      <g className="sc-shimmer">
        {SHIMMER.map(([x, y, width]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={width} height="3" rx="1.5" fill="#fff" opacity="0.4" />
        ))}
      </g>
      <Gulls />
      <g className="sc-tug">
        <g transform="translate(0 300)">
          <rect x="22" y="6" width="22" height="12" fill="var(--sc-white)" />
          <rect x="30" y="0" width="6" height="6" fill="var(--sc-brand)" />
          <path d="M0 18 H64 L58 28 H6 Z" fill="var(--sc-hull-bottom)" />
          <rect x="0" y="18" width="64" height="2" fill="#fff" opacity="0.35" />
          <ellipse cx="32" cy="31" rx="34" ry="3" fill="#fff" opacity="0.35" />
        </g>
      </g>
      <g opacity="0.3" filter="url(#sc-f-soft)" mask="url(#sc-m-ship-reflect)">
        <g className="sc-ripple">
          <g transform="translate(0 1024) scale(1 -1)">
            <CargoShip reflection />
          </g>
        </g>
      </g>
      <g className="sc-bob">
        <CargoShip />
      </g>
      <path className="sc-wake" d="M560 508 Q600 500 640 512 Q600 506 560 514 Z" fill="#fff" opacity="0.6" />
      <rect y="540" width="800" height="12" fill="#000" opacity="0.25" filter="url(#sc-f-shadow)" />
      <rect y="545" width="800" height="22" fill="var(--sc-quay)" />
      <rect y="545" width="800" height="22" fill="url(#sc-g-shade)" />
      <rect y="545" width="800" height="3" fill="#facc15" opacity="0.85" />
      <rect y="567" width="800" height="73" fill="var(--sc-quay-side)" />
      <rect y="567" width="800" height="73" fill="url(#sc-g-shade)" />
      {[60, 200, 340, 480, 620, 760].map((x) => (
        <rect key={x} x={x} y="567" width="2" height="73" fill="#000" opacity="0.1" />
      ))}
      {[130, 270, 410, 550, 690].map((x) => (
        <circle key={x} cx={x} cy="588" r="9" fill="none" stroke="#1f2937" strokeWidth="5" />
      ))}
      {[100, 240, 380].map((x) => (
        <rect key={x} x={x} y="536" width="9" height="10" rx="2" fill="#1f2937" />
      ))}
      <QuayCrane />
      <Box x={612} y={528} width={34} color="#2563eb" />
      <Box x={648} y={528} width={34} color="var(--sc-brand)" />
      <Box x={630} y={511} width={34} color="#ef4444" />
      <Palm x={706} delay="-1s" />
      <Palm x={756} size={0.85} delay="-2.6s" />
      <SceneFinish />
    </svg>
  )
}
