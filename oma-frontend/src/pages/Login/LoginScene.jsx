import { useId } from 'react'

// The picture along the bottom of the login page's brand panel: Aringay's two livelihoods in one view. A farmer
// stands in the terraced rice paddies on the left; a fisherman casts his net from a bangka (the outrigger boat of the
// Philippine coast) on the right; the shoreline and the water run between them. It is drawn from the colours the
// login page already uses (Field green, Tide blue, the sage contour lines) plus one warm note, harvest gold, which is
// only ever rice, straw and bamboo.
//
// Layout: one SVG pinned to the bottom of the panel, as tall as 54% of it, scaled to fit (`meet`) and anchored bottom
// centre. Everything that must reach the panel's edges (the water, the terrace lines) is drawn far past the viewBox
// and the SVG does not clip it, so a wide panel shows more water and paddy rather than a bigger farmer.
// The contour lines draw themselves once (.login-draw); nothing loops.

const W = 640
const H = 420
const SHORE_Y = 264

// A wavy horizontal line from x0 to x1, centred on y, as an SVG path. Deterministic, so the picture never changes
// between renders.
const wave = (x0, x1, y, amp, phase, step = 80) => {
  const points = []
  for (let x = x0; x <= x1 + step; x += step) points.push([x, y + Math.sin((x / step) * 1.15 + phase) * amp])
  return points.reduce((d, [x, py], i) => {
    if (i === 0) return `M${x} ${py.toFixed(1)}`
    const [px, ppy] = points[i - 1]
    const mx = (px + x) / 2
    return `${d} C${mx.toFixed(1)} ${ppy.toFixed(1)} ${mx.toFixed(1)} ${py.toFixed(1)} ${x} ${py.toFixed(1)}`
  }, '')
}

const EDGE = 960 // how far past the viewBox the land and the water are drawn

// Paddy terraces: contour lines from the upper land down to the shoreline.
const terraces = Array.from({ length: 8 }, (_, i) => ({
  d: wave(-EDGE, W + EDGE, 52 + i * 26, 7 + i * 1.4, i * 0.7),
  opacity: 0.1 + i * 0.045,
}))

// Ripples below the shoreline.
const ripples = Array.from({ length: 5 }, (_, i) => ({
  d: wave(-EDGE, W + EDGE, 304 + i * 26, 3 + i * 0.7, i * 1.3, 64),
  opacity: 0.34 - i * 0.04,
}))

const shoreline = wave(-EDGE, W + EDGE, SHORE_Y, 9, 0.4)

const GOLD = '#E6CF84'
const CREAM = '#F1E9CE'
const SKIN = '#C98F5B'
const SAGE = '#A9D18E'
const WOOD = '#C98B4B'

// One tuft of rice: arching leaves and a drooping, grain-bearing panicle. Drawn at the origin, about 30 units tall.
function RiceTuft({ id }) {
  return (
    <g id={id} fill="none" strokeLinecap="round">
      <g stroke={SAGE} strokeWidth="1.5">
        <path d="M0 0 C-1 -10 -4 -18 -12 -24" />
        <path d="M0 0 C0 -12 1 -22 -1 -30" />
        <path d="M0 0 C2 -10 6 -18 13 -22" />
        <path d="M0 0 C-1 -8 -7 -12 -16 -13" />
        <path d="M0 0 C1 -8 8 -12 17 -12" />
      </g>
      <path d="M-1 -30 C6 -33 10 -27 9 -18" stroke={GOLD} strokeWidth="2.6" strokeDasharray="1.7 1.5" />
    </g>
  )
}

// The farmer: a Filipino rice farmer in a salakot (the wide straw hat), rolled-up trousers and a long-sleeved shirt,
// holding a bundle of cut rice in one arm and a sickle in the other. Origin at the feet; faces right; about 124 tall.
function Farmer() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* legs: rolled-up trousers, bare calves in the paddy water */}
      <path d="M-6 -56 L-8 -32" stroke={CREAM} strokeWidth="12" />
      <path d="M-8 -32 L-11 -3" stroke={SKIN} strokeWidth="6.5" />
      <path d="M7 -56 L10 -32" stroke={CREAM} strokeWidth="12" />
      <path d="M10 -32 L8 -3" stroke={SKIN} strokeWidth="6.5" />
      {/* the arm behind, with the sickle */}
      <path d="M-3 -94 L-17 -78 L-20 -62" stroke={CREAM} strokeWidth="8" opacity="0.8" />
      <path d="M-20 -62 C-30 -66 -33 -76 -27 -84" stroke="#DCE6E0" strokeWidth="2.6" fill="none" />
      <circle cx="-20" cy="-61" r="4" fill={SKIN} />
      {/* shirt */}
      <path d="M-12 -56 L13 -56 L16 -94 Q4 -104 -9 -95 Z" fill={CREAM} stroke={CREAM} strokeWidth="3" />
      {/* the bundle of rice, held across the body */}
      <g stroke={GOLD} strokeLinecap="round">
        <path d="M22 -68 C28 -88 36 -100 46 -108" strokeWidth="2.2" />
        <path d="M23 -68 C32 -86 44 -94 54 -98" strokeWidth="2.2" />
        <path d="M23 -68 C36 -80 50 -84 60 -84" strokeWidth="2.2" />
        <path d="M22 -68 C24 -88 28 -102 32 -114" strokeWidth="2.2" />
      </g>
      <g stroke={GOLD} strokeWidth="3.2" strokeDasharray="2 1.6" fill="none">
        <path d="M46 -108 C52 -106 55 -100 54 -94" />
        <path d="M54 -98 C60 -96 63 -90 62 -84" />
        <path d="M60 -84 C65 -83 68 -78 67 -72" />
        <path d="M32 -114 C38 -113 41 -107 40 -101" />
      </g>
      {/* the arm in front */}
      <path d="M10 -92 L21 -77 L24 -66" stroke={CREAM} strokeWidth="8" />
      <circle cx="23.5" cy="-65" r="4.2" fill={SKIN} />
      {/* head and salakot */}
      <path d="M5 -97 L7 -103" stroke={SKIN} strokeWidth="7" />
      <circle cx="9" cy="-108" r="8.5" fill={SKIN} />
      <path d="M-18 -113 Q9 -146 36 -113 Z" fill={GOLD} stroke={GOLD} strokeWidth="2" />
      <path d="M-18 -113 Q9 -122 36 -113" fill="none" stroke="#B59A4C" strokeWidth="1.6" />
      <ellipse cx="9" cy="-113" rx="30" ry="5.5" fill={GOLD} />
      <path d="M-14 -115 Q9 -108 32 -115" fill="none" stroke="#B59A4C" strokeWidth="1.2" />
    </g>
  )
}

// The bangka with its fisherman, casting a net. The boat and its outrigger are at the origin (its waterline); the
// fisherman faces left, towards the open water. About 215 across.
function FishermanOnBangka() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* the net, thrown open: a mesh with lead weights along its lower edge */}
      <g>
        <path
          d="M-38 -104 C-86 -150 -150 -132 -166 -86 C-172 -64 -136 -46 -100 -54 C-74 -60 -54 -62 -42 -70 Z"
          fill="#EAF4F7" fillOpacity="0.14" stroke="#EAF4F7" strokeOpacity="0.85" strokeWidth="1.4"
        />
        <g fill="none" stroke="#EAF4F7" strokeOpacity="0.5" strokeWidth="0.9">
          <path d="M-38 -104 C-80 -100 -130 -88 -166 -86" />
          <path d="M-40 -96 C-84 -86 -128 -76 -160 -66" />
          <path d="M-42 -84 C-84 -76 -116 -68 -138 -52" />
          <path d="M-42 -70 C-66 -72 -90 -66 -104 -54" />
          <path d="M-62 -122 C-76 -98 -88 -78 -96 -56" />
          <path d="M-92 -134 C-102 -108 -108 -80 -102 -54" />
          <path d="M-124 -134 C-130 -108 -128 -84 -120 -56" />
          <path d="M-150 -120 C-150 -100 -146 -80 -138 -62" />
        </g>
        <g fill="#EAF4F7">
          <circle cx="-166" cy="-86" r="2.2" />
          <circle cx="-158" cy="-68" r="2.2" />
          <circle cx="-142" cy="-54" r="2.2" />
          <circle cx="-120" cy="-49" r="2.2" />
          <circle cx="-100" cy="-54" r="2.2" />
          <circle cx="-76" cy="-59" r="2.2" />
          <circle cx="-56" cy="-64" r="2.2" />
        </g>
      </g>

      {/* the outrigger: bamboo struts and the float, in front of the hull */}
      <g stroke="#D9BE72" strokeWidth="3.2" fill="none">
        <path d="M-50 -17 C-52 -6 -56 2 -60 9" />
        <path d="M46 -17 C48 -6 52 2 56 9" />
      </g>
      <path d="M-112 -1 C-108 8 -96 13 -80 13 L84 13 C100 13 112 8 116 -2 C108 5 98 8 84 8 L-80 8 C-96 8 -106 5 -112 -1 Z" fill={GOLD} />

      {/* the hull */}
      <path
        d="M-108 -36 C-102 -12 -72 0 -40 2 L52 2 C84 0 102 -14 112 -40 C88 -22 62 -17 40 -17 L-52 -17 C-76 -17 -94 -25 -108 -36 Z"
        fill={WOOD}
      />
      <path d="M-100 -32 C-86 -22 -70 -17 -50 -17 L40 -17 C62 -17 86 -21 106 -35" fill="none" stroke="#F0D9A0" strokeWidth="2" />

      {/* the fisherman */}
      <g transform="translate(0 -16)">
        <path d="M-5 -52 L-14 -2" stroke={CREAM} strokeWidth="12" />
        <path d="M6 -52 L13 -2" stroke={CREAM} strokeWidth="12" />
        <path d="M-14 -2 L-14 0 M13 -2 L13 0" stroke={SKIN} strokeWidth="6" />
        {/* the arm behind and the arm in front, both stretched to the net */}
        <path d="M5 -92 L-18 -84 L-40 -70" stroke={CREAM} strokeWidth="8" opacity="0.85" />
        <circle cx="-41" cy="-69" r="4.2" fill={SKIN} />
        <path d="M-1 -56 L8 -56 L10 -92 Q2 -100 -8 -94 Z" fill={CREAM} stroke={CREAM} strokeWidth="3" />
        <path d="M-12 -56 L14 -56 L12 -94 Q-2 -102 -10 -93 Z" fill={CREAM} stroke={CREAM} strokeWidth="3" />
        <path d="M-5 -94 L-20 -102 L-37 -104" stroke={CREAM} strokeWidth="8" />
        <circle cx="-38" cy="-104" r="4.2" fill={SKIN} />
        <path d="M0 -97 L-1 -103" stroke={SKIN} strokeWidth="7" />
        <circle cx="-3" cy="-108" r="8.5" fill={SKIN} />
        <path d="M-30 -113 Q-3 -146 24 -113 Z" fill={GOLD} stroke={GOLD} strokeWidth="2" />
        <ellipse cx="-3" cy="-113" rx="30" ry="5.5" fill={GOLD} />
        <path d="M-26 -115 Q-3 -108 20 -115" fill="none" stroke="#B59A4C" strokeWidth="1.2" />
      </g>
    </g>
  )
}

// A small fish, nose to the left, about 30 long.
function Fish({ x, y, scale = 1, flip = false, opacity = 0.5, fill = '#9BC1CF' }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}
      d="M0 0 C7 -7 18 -7 25 0 C18 7 7 7 0 0 Z M24 0 L33 -6 L31 0 L33 6 Z"
      fill={fill}
      opacity={opacity}
    />
  )
}

export default function LoginScene({ className = '' }) {
  const uid = useId().replace(/:/g, '')
  const tideId = `scene-tide-${uid}`
  const sheenId = `scene-sheen-${uid}`
  const tuft = `scene-tuft-${uid}`
  return (
    <svg
      className={className}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax meet"
      style={{ overflow: 'visible' }}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={tideId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#155E82" />
          <stop offset="1" stopColor="#0E3C56" />
        </linearGradient>
        <radialGradient id={sheenId}>
          <stop offset="0" stopColor="#CFE6D2" stopOpacity="0.34" />
          <stop offset="1" stopColor="#CFE6D2" stopOpacity="0" />
        </radialGradient>
        <RiceTuft id={tuft} />
      </defs>

      {terraces.map((t, i) => (
        <path
          key={i} d={t.d} pathLength="1" className="login-draw" style={{ '--i': i }}
          stroke="#9FC2A4" strokeOpacity={t.opacity} strokeWidth="1.5" strokeLinecap="round"
        />
      ))}

      {/* the water: everything below the shoreline, and well past the picture's sides */}
      <path d={`${shoreline} L${W + EDGE + 80} ${H + 400} L${-EDGE} ${H + 400} Z`} fill={`url(#${tideId})`} />
      <path d={shoreline} pathLength="1" className="login-draw" style={{ '--i': 8 }} stroke="#9BC1CF" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" />
      {ripples.map((r, i) => (
        <path
          key={i} d={r.d} pathLength="1" className="login-draw" style={{ '--i': 9 + i }}
          stroke="#9BC1CF" strokeOpacity={r.opacity} strokeWidth="1.5" strokeLinecap="round"
        />
      ))}

      {/* fish under the surface */}
      <Fish x={236} y={340} scale={0.9} opacity={0.34} />
      <Fish x={262} y={362} scale={0.65} opacity={0.26} />
      <Fish x={160} y={378} scale={0.8} flip opacity={0.28} />
      <Fish x={604} y={384} scale={0.7} flip opacity={0.26} />

      {/* the farmer's paddy: a still sheet of water, with his reflection of sky in it */}
      <ellipse cx="126" cy="244" rx="112" ry="13" fill={`url(#${sheenId})`} />
      <g transform="translate(126 242)">
        <Farmer />
      </g>
      {/* rice in front of and around him, in rows that get smaller up the terraces */}
      <g>
        {[
          [26, 250, 1.05], [58, 255, 1.15], [92, 252, 1.1], [168, 253, 1.12], [204, 250, 1.05], [238, 255, 1.1],
          [14, 232, 0.8], [196, 232, 0.8], [230, 228, 0.72], [266, 244, 0.9], [284, 232, 0.7],
          [52, 214, 0.55], [212, 210, 0.5], [250, 214, 0.55],
        ].map(([x, y, s], i) => (
          <use key={i} href={`#${tuft}`} transform={`translate(${x} ${y}) scale(${s})`} opacity={0.5 + Math.min(s, 1) * 0.5} />
        ))}
      </g>

      {/* the fisherman's bangka */}
      <g transform="translate(494 336)">
        <FishermanOnBangka />
      </g>
      <g stroke="#CFE6EE" strokeLinecap="round" fill="none" opacity="0.55">
        <path d="M382 343 Q494 351 608 342" strokeWidth="1.4" />
        <path d="M410 354 Q494 360 580 353" strokeWidth="1.2" />
      </g>
      <Fish x={348} y={274} scale={0.9} opacity={0.95} fill={GOLD} />
    </svg>
  )
}
