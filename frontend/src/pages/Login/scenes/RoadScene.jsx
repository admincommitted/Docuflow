import { Cloud, Scroll, Sky, Wheel } from './common'
import SceneDefs, { SceneFinish } from './Defs'

const BUILDINGS = [
  [10, 70],
  [52, 110],
  [96, 84],
  [150, 140],
  [196, 96],
  [248, 124],
  [300, 76],
  [350, 150],
  [402, 92],
  [450, 118],
  [506, 80],
  [552, 134],
  [604, 100],
  [656, 160],
  [708, 88],
  [752, 120],
]

function City() {
  return BUILDINGS.map(([x, height]) => (
    <g key={x}>
      <rect x={x} y={360 - height} width="40" height={height} fill="var(--sc-far)" />
      <rect x={x} y={360 - height} width="40" height={height} fill="url(#sc-g-side)" />
      {Array.from({ length: Math.floor(height / 24) }, (_, row) => (
        <rect
          key={row}
          className="sc-window"
          x={x + 8}
          y={360 - height + 10 + row * 24}
          width="24"
          height="6"
          fill="var(--sc-far-window)"
        />
      ))}
    </g>
  ))
}

function Roadside() {
  return [0, 200, 400, 600].map((x) => (
    <g key={x}>
      <line x1={x + 20} y1="330" x2={x + 20} y2="432" stroke="var(--sc-grey-dark)" strokeWidth="4" />
      <rect x={x + 6} y="332" width="28" height="4" fill="var(--sc-grey-dark)" />
      <circle className="sc-lamp" cx={x + 32} cy="340" r="4" fill="#fde68a" />
      <rect x={x + 116} y="396" width="6" height="36" fill="var(--sc-trunk)" />
      <circle cx={x + 119} cy="384" r="22" fill="var(--sc-tree)" />
      <circle cx={x + 104} cy="396" r="14" fill="var(--sc-tree)" />
      <circle cx={x + 136} cy="396" r="15" fill="var(--sc-tree)" />
    </g>
  ))
}

function Truck({ reflection = false }) {
  return (
    <g>
      {!reflection && (
        <>
          <ellipse cx="380" cy="620" rx="260" ry="10" fill="#000" opacity="0.5" filter="url(#sc-f-shadow)" />
          <path className="sc-beam" d="M624 556 L800 520 L800 610 L624 570 Z" fill="url(#sc-g-beam)" />
        </>
      )}
      <g className="sc-bounce">
        <rect x="140" y="462" width="330" height="110" rx="4" fill="var(--sc-brand)" />
        <rect x="140" y="462" width="330" height="110" rx="4" fill="url(#sc-g-shade)" />
        <rect x="140" y="462" width="330" height="110" rx="4" fill="url(#sc-g-gloss)" />
        <rect x="140" y="462" width="330" height="6" rx="3" fill="#fff" opacity="0.22" />
        {Array.from({ length: 14 }, (_, index) => (
          <rect key={index} x={158 + index * 22} y="470" width="2" height="96" fill="#000" opacity="0.12" />
        ))}
        <text x="305" y="524" textAnchor="middle" className="sc-truck-text">
          COMMITTED CARGO
        </text>
        <text x="305" y="546" textAnchor="middle" className="sc-truck-subtext">
          AIR · SEA · ROAD
        </text>
        <rect x="130" y="572" width="490" height="12" fill="#1f2937" />
        <rect x="484" y="450" width="6" height="40" fill="#6b7280" />
        {[0, 0.55, 1.1].map((delay) => (
          <circle
            key={delay}
            className="sc-smoke"
            cx="487"
            cy="446"
            r="7"
            fill="var(--sc-smoke)"
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
        <path
          d="M480 584 V500 Q480 488 492 488 H548 Q562 488 570 500 L598 540 H612 Q624 540 624 552 V584 Z"
          fill="var(--sc-cab)"
        />
        <path
          d="M480 584 V500 Q480 488 492 488 H548 Q562 488 570 500 L598 540 H612 Q624 540 624 552 V584 Z"
          fill="url(#sc-g-shade)"
        />
        <rect x="480" y="550" width="144" height="8" fill="#f28c28" />
        <path d="M532 498 H548 Q556 498 562 506 L584 538 H532 Z" fill="url(#sc-g-glass)" />
        <rect x="524" y="498" width="2" height="80" fill="#000" opacity="0.15" />
        <rect x="508" y="530" width="10" height="3" rx="1.5" fill="#000" opacity="0.3" />
        <rect className="sc-headlight" x="614" y="560" width="10" height="8" rx="2" />
        <rect x="600" y="578" width="28" height="8" rx="2" fill="#1f2937" />
      </g>
      <Wheel x={196} y={598} />
      <Wheel x={244} y={598} />
      <Wheel x={520} y={598} />
      <Wheel x={588} y={598} />
    </g>
  )
}

function Car() {
  return (
    <g className="sc-car">
      <g transform="translate(0 452)">
        <path d="M0 34 V22 Q0 16 8 15 L26 12 L42 0 H86 Q94 0 100 8 L110 16 Q120 18 120 26 V34 Z" fill="#ef4444" />
        <path
          d="M0 34 V22 Q0 16 8 15 L26 12 L42 0 H86 Q94 0 100 8 L110 16 Q120 18 120 26 V34 Z"
          fill="url(#sc-g-shade)"
        />
        <path d="M46 4 H64 V14 H34 Z M68 4 H84 Q88 4 92 10 L96 14 H68 Z" fill="url(#sc-g-glass)" />
        <rect className="sc-headlight" x="0" y="22" width="6" height="5" rx="1" />
        <circle cx="26" cy="36" r="9" fill="#1f2937" />
        <circle cx="94" cy="36" r="9" fill="#1f2937" />
      </g>
    </g>
  )
}

export default function RoadScene() {
  return (
    <svg viewBox="0 0 800 640" preserveAspectRatio="xMidYMid slice">
      <SceneDefs />
      <defs>
        <linearGradient id="sc-g-beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fde68a" stopOpacity="var(--sc-beam)" />
          <stop offset="1" stopColor="#fde68a" stopOpacity="0" />
        </linearGradient>
        <mask id="sc-m-truck-reflect" maskUnits="userSpaceOnUse">
          <rect x="0" y="618" width="800" height="60" fill="url(#sc-g-fade)" />
        </mask>
      </defs>
      <Sky horizon={360} />
      <Scroll time="120s">
        <Cloud x={60} y={60} size={1.1} />
        <Cloud x={360} y={130} size={0.8} />
        <Cloud x={600} y={80} size={1} />
      </Scroll>
      <Scroll time="70s">
        <City />
      </Scroll>
      <rect y="180" width="800" height="182" fill="url(#sc-g-haze)" opacity="0.8" />
      <Scroll time="34s">
        <path d="M0 392 Q100 352 200 376 T400 368 T600 372 T800 392 V420 H0 Z" fill="var(--sc-sand2)" />
      </Scroll>
      <rect y="400" width="800" height="32" fill="var(--sc-sand)" />
      <Scroll time="7s">
        <Roadside />
      </Scroll>
      <rect y="430" width="800" height="210" fill="url(#sc-g-road)" />
      <rect y="436" width="800" height="26" fill="#000" opacity="0.18" />
      <rect y="430" width="800" height="6" fill="var(--sc-kerb)" />
      <Scroll time="1.6s">
        {Array.from({ length: 10 }, (_, index) => (
          <rect key={index} x={index * 80} y="514" width="44" height="6" rx="3" fill="var(--sc-road-line)" />
        ))}
      </Scroll>
      <Car />
      <g transform="translate(50 -34)">
        <g opacity="0.16" mask="url(#sc-m-truck-reflect)">
          <g transform="translate(0 1236) scale(1 -1)">
            <Truck reflection />
          </g>
        </g>
        <Truck />
      </g>
      <SceneFinish />
    </svg>
  )
}
