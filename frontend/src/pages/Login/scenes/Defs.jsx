/**
 * Gradients and filters every scene uses. Each scene draws <SceneDefs /> once; the ids are the same in all three, which
 * is fine because the definitions are the same too.
 */
export default function SceneDefs() {
  return (
    <defs>
      <linearGradient id="sc-g-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--sc-sky1)" />
        <stop offset="0.6" stopColor="var(--sc-sky2)" />
        <stop offset="1" stopColor="var(--sc-sky3)" />
      </linearGradient>
      <linearGradient id="sc-g-haze" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--sc-haze)" stopOpacity="0" />
        <stop offset="1" stopColor="var(--sc-haze)" stopOpacity="0.55" />
      </linearGradient>
      <radialGradient id="sc-g-sun-glow">
        <stop offset="0" stopColor="var(--sc-sun)" stopOpacity="0.9" />
        <stop offset="0.25" stopColor="var(--sc-sun)" stopOpacity="0.45" />
        <stop offset="1" stopColor="var(--sc-sun)" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="sc-g-sun" cx="0.4" cy="0.38">
        <stop offset="0" stopColor="#fff" />
        <stop offset="0.45" stopColor="var(--sc-sun)" />
        <stop offset="1" stopColor="var(--sc-sun-edge)" />
      </radialGradient>
      <linearGradient id="sc-g-cloud" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--sc-cloud)" />
        <stop offset="1" stopColor="var(--sc-cloud-shade)" />
      </linearGradient>
      {/* laid over any shape: light on top, darker at the bottom = a rounded, lit look */}
      <linearGradient id="sc-g-shade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
        <stop offset="0.35" stopColor="#fff" stopOpacity="0.06" />
        <stop offset="0.65" stopColor="#000" stopOpacity="0.06" />
        <stop offset="1" stopColor="#000" stopOpacity="0.38" />
      </linearGradient>
      <linearGradient id="sc-g-side" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity="0.28" />
        <stop offset="0.25" stopColor="#000" stopOpacity="0" />
        <stop offset="0.8" stopColor="#fff" stopOpacity="0.08" />
        <stop offset="1" stopColor="#fff" stopOpacity="0.3" />
      </linearGradient>
      <linearGradient id="sc-g-gloss" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset="0.12" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="0.24" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="sc-g-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
        <stop offset="0.35" stopColor="var(--sc-glass-car)" />
        <stop offset="0.36" stopColor="#fff" stopOpacity="0.5" />
        <stop offset="0.45" stopColor="var(--sc-glass-car)" />
        <stop offset="1" stopColor="var(--sc-glass-deep)" />
      </linearGradient>
      <radialGradient id="sc-g-rim" cx="0.38" cy="0.35">
        <stop offset="0" stopColor="#f1f5f9" />
        <stop offset="0.6" stopColor="#94a3b8" />
        <stop offset="1" stopColor="#475569" />
      </radialGradient>
      <linearGradient id="sc-g-water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--sc-sea-horizon)" />
        <stop offset="0.08" stopColor="var(--sc-sea1)" />
        <stop offset="1" stopColor="var(--sc-sea2)" />
      </linearGradient>
      <linearGradient id="sc-g-road" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--sc-road-far)" />
        <stop offset="1" stopColor="var(--sc-road)" />
      </linearGradient>
      <linearGradient id="sc-g-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="sc-g-vignette" cx="0.5" cy="0.45" r="0.75">
        <stop offset="0.6" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.35" />
      </radialGradient>
      <linearGradient id="sc-g-sweep" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset="0.5" stopColor="#fff" stopOpacity="0.16" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <filter id="sc-f-shadow" x="-20%" y="-100%" width="140%" height="300%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
      <filter id="sc-f-soft" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="1.4" />
      </filter>
      <filter id="sc-f-glow" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  )
}

/** Last layer of every scene: darker edges (depth) and a slow sheet of light passing over. */
export function SceneFinish() {
  return (
    <>
      <g className="sc-sweep">
        <rect x="-300" y="-100" width="260" height="900" fill="url(#sc-g-sweep)" transform="rotate(18)" />
      </g>
      <rect width="800" height="640" fill="url(#sc-g-vignette)" pointerEvents="none" />
    </>
  )
}
