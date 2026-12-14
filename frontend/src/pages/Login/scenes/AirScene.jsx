import { Cloud, Scroll, Sky } from './common'
import SceneDefs, { SceneFinish } from './Defs'

function CargoJet() {
  return (
    <g>
      <line className="sc-contrail" x1="350" y1="302" x2="-80" y2="302" />
      <line className="sc-contrail sc-contrail-far" x1="400" y1="246" x2="-80" y2="246" />
      <ellipse cx="420" cy="430" rx="200" ry="14" fill="#000" opacity="0.12" filter="url(#sc-f-shadow)" />
      <path d="M400 252 L330 212 H354 L444 250 Z" fill="var(--sc-grey)" />
      <path d="M400 252 L330 212 H354 L444 250 Z" fill="url(#sc-g-shade)" />
      <rect x="392" y="236" width="40" height="13" rx="6.5" fill="var(--sc-grey-dark)" />
      <path d="M222 250 L192 168 H224 L274 250 Z" fill="var(--sc-brand)" />
      <path d="M222 250 L192 168 H224 L274 250 Z" fill="url(#sc-g-side)" />
      <path d="M200 262 H262 L232 286 H196 Z" fill="var(--sc-grey)" />
      <path
        d="M190 252 Q186 240 206 240 H560 Q612 240 642 262 Q614 284 560 284 H214 Q192 284 190 270 Z"
        fill="var(--sc-white)"
      />
      <path
        d="M190 252 Q186 240 206 240 H560 Q612 240 642 262 Q614 284 560 284 H214 Q192 284 190 270 Z"
        fill="url(#sc-g-shade)"
      />
      <path d="M214 274 H606 Q590 284 560 284 H214 Q198 284 194 276 Z" fill="var(--sc-brand)" />
      <rect x="206" y="243" width="400" height="3" rx="1.5" fill="#fff" opacity="0.8" />
      <rect className="sc-glint" x="200" y="241" width="60" height="6" rx="3" fill="#fff" />
      <path d="M594 248 Q614 248 626 258 H598 Z" fill="url(#sc-g-glass)" />
      {[300, 330, 520, 546].map((x) => (
        <circle key={x} cx={x} cy="254" r="3" fill="var(--sc-glass-car)" />
      ))}
      <text x="425" y="262" textAnchor="middle" className="sc-plane-name">
        COMMITTED CARGO
      </text>
      <path d="M380 270 L300 332 H336 L454 272 Z" fill="var(--sc-wing)" />
      <path d="M380 270 L300 332 H336 L454 272 Z" fill="url(#sc-g-shade)" />
      <path d="M382 271 L454 272 L446 276 Z" fill="#fff" opacity="0.6" />
      <rect x="348" y="292" width="56" height="19" rx="9.5" fill="var(--sc-grey-dark)" />
      <rect x="348" y="292" width="56" height="19" rx="9.5" fill="url(#sc-g-shade)" />
      <rect x="348" y="292" width="12" height="19" rx="6" fill="#1f2937" />
      <circle className="sc-blink" cx="302" cy="331" r="3" fill="#22c55e" />
    </g>
  )
}

export default function AirScene() {
  return (
    <svg viewBox="0 0 800 640" preserveAspectRatio="xMidYMid slice">
      <SceneDefs />
      <Sky horizon={640} />
      <g className="sc-flare">
        <circle cx="560" cy="190" r="12" fill="var(--sc-sun)" opacity="0.22" />
        <circle cx="500" cy="250" r="26" fill="#a5f3fc" opacity="0.12" />
        <circle cx="430" cy="320" r="7" fill="var(--sc-sun)" opacity="0.25" />
        <circle cx="360" cy="390" r="40" fill="#c4b5fd" opacity="0.08" />
      </g>
      <Scroll time="90s">
        <path
          d="M0 520 L80 446 L150 492 L240 410 L330 482 L420 432 L520 500 L600 424 L700 482 L800 520 V640 H0 Z"
          fill="var(--sc-far)"
        />
        <path
          d="M240 410 L222 428 L240 424 L258 430 Z M420 432 L404 446 L420 442 L436 448 Z M600 424 L584 440 L600 436 L616 442 Z"
          fill="var(--sc-snow)"
        />
      </Scroll>
      <rect y="380" width="800" height="260" fill="url(#sc-g-haze)" />
      <Scroll time="40s">
        <Cloud x={40} y={110} size={1} />
        <Cloud x={330} y={60} size={0.7} />
        <Cloud x={560} y={150} size={1.1} />
      </Scroll>
      <g className="sc-far-plane">
        <g transform="translate(0 120) scale(0.18)">
          <path
            d="M190 252 Q186 240 206 240 H560 Q612 240 642 262 Q614 284 560 284 H214 Q192 284 190 270 Z"
            fill="var(--sc-white)"
          />
          <path d="M222 250 L192 168 H224 L274 250 Z" fill="var(--sc-white)" />
          <path d="M380 270 L300 332 H336 L454 272 Z" fill="var(--sc-white)" />
        </g>
      </g>
      <Scroll time="22s">
        <Cloud x={20} y={420} size={2.2} />
        <Cloud x={300} y={470} size={1.6} />
        <Cloud x={540} y={400} size={2} />
      </Scroll>
      <g className="sc-fly">
        <CargoJet />
      </g>
      <Scroll time="12s">
        <path
          d="M0 600 Q40 560 90 580 Q130 540 190 570 Q240 530 300 566 Q350 540 400 572 Q450 536 510 568 Q560 540 610 574 Q660 544 720 572 Q760 556 800 600 V640 H0 Z"
          fill="var(--sc-cloud)"
          opacity="0.95"
        />
      </Scroll>
      <SceneFinish />
    </svg>
  )
}
