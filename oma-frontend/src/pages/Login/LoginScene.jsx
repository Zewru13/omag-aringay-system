import { useId } from 'react'
import { Farmer, Fisherfolk } from './LoginPeople.jsx'

// The picture along the bottom of the login page's brand panel: the two sectors the Office serves, one above the
// other. On the green side, layered rice terraces climb away from the shore, planted in rows and fading into the
// hills; on the blue side, fish of several kinds swim in clear water among bubbles and eelgrass. One person for each sector
// (LoginPeople): a farmer harvesting on the near terrace, and a fisherfolk fishing from a bangka above the sardines.
// It is drawn from the colours the login page already uses (Field green, Tide blue, the sage contour lines) plus one
// warm note, harvest gold, which is only ever a ripening rice head or the gold fish.
//
// Layout: one SVG pinned to the bottom of the panel, as tall as 56% of it, scaled to fit (`meet`) and anchored bottom
// centre. Everything that must reach the panel's edges (the terraces, the water) is drawn far past the viewBox and the
// SVG does not clip it, so a wide panel shows more field and more water rather than bigger fish.
// The contour lines draw themselves once (.login-draw). The slow movement under the surface (sway, bobbing, drift,
// rising bubbles; see index.css) stops under reduced motion.

const W = 640
const H = 420
const SHORE_Y = 238
const EDGE = 960 // how far past the viewBox the land and the water are drawn

// ───────────────────────────────────────────────────────────────────────────────────────────── wavy lines
// A wavy horizontal line from x0 to x1, centred on y, as a list of points. Deterministic, so the picture never changes
// between renders.
const points = (x0, x1, y, amp, phase, step = 80) => {
  const out = []
  for (let x = x0; x <= x1 + step; x += step) out.push([x, y + Math.sin((x / step) * 1.15 + phase) * amp])
  return out
}
// The smooth line through the points, as SVG path segments (each piece leaves and arrives flat).
const curve = (pts) =>
  pts.slice(1).reduce((d, [x, py], i) => {
    const [px, ppy] = pts[i]
    const mx = (px + x) / 2
    return `${d} C${mx.toFixed(1)} ${ppy.toFixed(1)} ${mx.toFixed(1)} ${py.toFixed(1)} ${x} ${py.toFixed(1)}`
  }, '')
const line = (pts) => `M${pts[0][0]} ${pts[0][1].toFixed(1)}${curve(pts)}`
// The strip between two lines, as one closed shape.
const strip = (top, bottom) => {
  const back = [...bottom].reverse()
  return `${line(top)} L${back[0][0]} ${back[0][1].toFixed(1)}${curve(back)} Z`
}
// Where the drawn curve is at `x` (so that plants stand exactly on a line). Each piece of the curve is a cubic whose
// x and y both ease from one point to the next; solve for the position along it.
const heightAt = (pts, x) => {
  let i = pts.findIndex((p, n) => n < pts.length - 1 && x >= p[0] && x <= pts[n + 1][0])
  if (i < 0) i = 0
  const [x0, y0] = pts[i]
  const [x1, y1] = pts[i + 1]
  let lo = 0
  let hi = 1
  for (let n = 0; n < 24; n++) {
    const t = (lo + hi) / 2
    if (1.5 * t - 1.5 * t * t + t * t * t < (x - x0) / (x1 - x0)) lo = t
    else hi = t
  }
  const t = (lo + hi) / 2
  return y0 + (y1 - y0) * (3 * t * t - 2 * t * t * t)
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────── the land
// Seven terraces, far to near. Their top edges are y = 74 ... 212, and the shoreline is the last edge.
const EDGE_YS = [74, 92, 112, 134, 158, 184, 212]
const edges = [
  ...EDGE_YS.map((y, i) => points(-EDGE, W + EDGE, y, 4 + i * 1.1, i * 0.7 + 0.3)),
  points(-EDGE, W + EDGE, SHORE_Y, 8, 0.4),
]
const BAND_FILLS = ['#1C4A2E', '#1E4F31', '#205435', '#225A38', '#255F3C', '#286642', '#2B6C46']
// Rows of rice drawn as a texture on the far terraces (small to large with distance), real plants on the near ones.
const BAND_TEXTURE = ['s', 's', 'm', 'm', 'l', 'l', null]

// Two ridges of low hills behind the first terrace.
const hills = [
  { top: points(-EDGE, W + EDGE, 56, 15, 1.0, 160), fill: '#2C6B47', opacity: 0.24 },
  { top: points(-EDGE, W + EDGE, 66, 11, 2.4, 120), fill: '#27613F', opacity: 0.4 },
]
const hillBase = points(-EDGE, W + EDGE, 96, 0, 0, 160)

// A row of rice plants standing on one of the lines, from `from` to `to`.
const row = (pts, { from = -160, to = 800, gap, scale, lift = 0, gold = 0, seed = 0 }) => {
  const plants = []
  for (let x = from, i = 0; x <= to; x += gap, i++) {
    const jitter = Math.sin((i + seed) * 12.9898)
    plants.push({
      x: x + jitter * gap * 0.22,
      y: heightAt(pts, Math.min(Math.max(x, pts[0][0]), pts[pts.length - 1][0])) + lift,
      s: scale * (1 + jitter * 0.14),
      golden: gold > 0 && (i + seed) % gold === 0,
    })
  }
  return plants
}
const nearRows = [
  row(edges[5], { gap: 11, scale: 0.42, lift: 26, seed: 1 }),
  row(edges[6], { gap: 15, scale: 0.62, lift: 22, seed: 2 }),
  row(edges[7], { gap: 19, scale: 0.86, lift: -10, gold: 6, seed: 3 }),
]
const bank = row(edges[7], { gap: 24, scale: 1.24, lift: 3, gold: 3, seed: 5 })

// ─────────────────────────────────────────────────────────────────────────────────────────────────── the water
const SHORE = line(edges[7])
const ripples = [
  { pts: points(-EDGE, W + EDGE, 256, 3, 0.3, 64), opacity: 0.34, shift: -1 },
  { pts: points(-EDGE, W + EDGE, 280, 3.6, 1.6, 64), opacity: 0.26, shift: 1 },
  { pts: points(-EDGE, W + EDGE, 308, 4.4, 2.9, 64), opacity: 0.2, shift: -1 },
  { pts: points(-EDGE, W + EDGE, 340, 5, 4.2, 64), opacity: 0.14, shift: 1 },
]
const bed = line(points(-EDGE, W + EDGE, 410, 4, 0.8, 100))

const GOLD = '#E6CF84'

// Where the two people stand: the farmer in the paddy just behind the bank (its rice hides his feet), the bangka on the water
// above the school of sardines, its line reaching down to them.
const FARMER_X = 104
const FARMER_Y = heightAt(edges[7], FARMER_X) - 2
const BOAT_X = 418
const BOAT_Y = heightAt(edges[7], BOAT_X) + 1
const LEAF = '#9BD08A'
const SEAGRASS = ['#3E9C84', '#2C7D6B', '#4DAE8E']

// One tuft of rice: arching leaves, and (when ripening) a drooping, grain-bearing panicle. Drawn at the origin, about
// 34 units tall.
function RiceTuft({ id, golden }) {
  return (
    <g id={id} fill="none" strokeLinecap="round">
      <g stroke={LEAF} strokeWidth="1.6">
        <path d="M0 0 C-1 -10 -4 -19 -13 -26" />
        <path d="M0 0 C0 -13 -1 -23 -4 -32" />
        <path d="M0 0 C1 -13 2 -24 1 -34" />
        <path d="M0 0 C2 -11 6 -20 14 -25" />
        <path d="M0 0 C-1 -8 -8 -13 -18 -14" />
        <path d="M0 0 C1 -8 9 -12 19 -12" />
        <path d="M0 0 C0 -9 3 -16 8 -21" />
      </g>
      {golden && (
        <g stroke={GOLD}>
          <path d="M1 -34 C7 -37 12 -31 11 -21" strokeWidth="1" />
          {/* the grains, as a row of dots along the drooping stem */}
          <path d="M3 -35 C8 -36 12 -31 11.4 -21" strokeWidth="3.4" strokeDasharray="0.01 3.1" />
        </g>
      )}
    </g>
  )
}

// A little rice-row texture for the far terraces: two sprigs per cell, the second set half a row up and half a cell
// across, so the rows read as planted rather than as a grid.
function Sprig({ id, w, h, width }) {
  const sprig = (bx, by) => {
    const up = h * 0.5
    const lean = w * 0.2
    return (
      `M${bx} ${by} Q${bx - lean * 0.3} ${by - up * 0.5} ${bx - lean} ${by - up * 0.9} ` +
      `M${bx} ${by} Q${bx + lean * 0.12} ${by - up * 0.55} ${bx - lean * 0.1} ${by - up} ` +
      `M${bx} ${by} Q${bx + lean * 0.3} ${by - up * 0.5} ${bx + lean} ${by - up * 0.85}`
    )
  }
  return (
    <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
      <path d={`${sprig(w * 0.25, h * 0.96)} ${sprig(w * 0.75, h * 0.46)}`} stroke={LEAF} strokeWidth={width} strokeLinecap="round" fill="none" />
    </pattern>
  )
}

// ──────────────────────────────────────────────────────────────────────────────────────────────────────── fish
// Each fish is drawn nose-left at the origin; `flip` turns it to swim right. Sizes are about 130 (milkfish), 120 (tilapia)
// and 34 (sardine) long at scale 1.
const KINDS = {
  bangus: {
    // milkfish: slender, silver, with a deeply forked tail
    body: 'M0 0 C8 -9 30 -16 58 -14 C80 -12 96 -6 106 -2 L106 2 C96 6 80 12 58 14 C30 16 8 9 0 0 Z',
    tail: 'M103 0 L128 -18 L120 0 L128 18 Z',
    fins: ['M44 -14 C50 -27 58 -29 68 -12 Z', 'M48 13 C54 23 60 25 68 14 Z'],
    belly: 'M3 2 C20 10 44 13 70 10 C88 8 99 3 105 0 C97 6 80 12 58 14 C30 16 8 9 0 0 Z',
    pectoral: 'M22 3 C30 12 38 14 46 10 C38 7 30 5 22 3 Z',
    eye: [11, -3], gill: 'M21 -9 C25 -3 25 3 21 9', lateral: 'M16 0 C40 -1 72 -1 100 0',
  },
  tilapia: {
    // tilapia: deep-bodied, with a long spiny back fin
    body: 'M0 2 C6 -12 26 -24 54 -22 C76 -21 92 -12 98 -3 L98 5 C92 15 76 23 54 23 C28 23 8 15 0 2 Z',
    tail: 'M96 0 C104 -9 112 -14 120 -11 C115 -4 115 6 120 12 C112 14 104 9 96 3 Z',
    fins: ['M26 -21 L31 -31 L38 -25 L45 -34 L52 -26 L60 -33 L67 -25 L75 -19 Z', 'M60 22 C66 30 74 31 82 20 Z'],
    belly: 'M4 4 C20 14 44 22 70 19 C86 17 94 10 98 5 C92 15 76 23 54 23 C28 23 8 15 0 2 Z',
    pectoral: 'M26 6 C34 15 42 17 50 13 C42 10 34 8 26 6 Z',
    eye: [12, -3], gill: 'M24 -12 C29 -4 29 6 24 14', lateral: 'M18 0 C44 -3 72 -3 94 0',
    stripes: ['M42 -19 C39 -6 39 8 43 20', 'M58 -20 C55 -6 55 9 59 21'],
  },
}

function Fish({ kind, x, y, scale = 1, flip = false, rotate = 0, fill, opacity = 1, bob }) {
  const k = KINDS[kind]
  const ink = '#0E3C56'
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${flip ? -scale : scale} ${scale})`} opacity={opacity}>
      <g className={bob ? 'login-bob' : undefined} style={bob ? { '--t': `${bob[0]}s`, '--d': `${bob[1]}s` } : undefined}>
        <g fill={fill} stroke={ink} strokeOpacity="0.22" strokeWidth="0.8" strokeLinejoin="round">
          <path d={k.tail} />
          {k.fins.map((d) => <path key={d} d={d} opacity="0.78" />)}
          <path d={k.body} />
        </g>
        <path d={k.belly} fill="#FFFFFF" opacity="0.26" />
        {k.stripes && (
          <g fill="none" stroke={ink} strokeOpacity="0.1" strokeWidth="1.3" strokeLinecap="round">
            {k.stripes.map((d) => <path key={d} d={d} />)}
          </g>
        )}
        <path d={k.lateral} fill="none" stroke={ink} strokeOpacity="0.16" strokeWidth="0.9" strokeLinecap="round" />
        <path d={k.gill} fill="none" stroke={ink} strokeOpacity="0.3" strokeWidth="1" strokeLinecap="round" />
        <path d={k.pectoral} fill={fill} stroke={ink} strokeOpacity="0.22" strokeWidth="0.7" opacity="0.9" />
        <circle cx={k.eye[0]} cy={k.eye[1]} r="3.1" fill="#F4FAFB" />
        <circle cx={k.eye[0] - 0.3} cy={k.eye[1]} r="1.9" fill={ink} />
        <circle cx={k.eye[0] - 1} cy={k.eye[1] - 0.9} r="0.6" fill="#FFFFFF" />
      </g>
    </g>
  )
}

// A small fish of a school: no fins to speak of, just a body, a tail and an eye.
function Sardine({ x, y, scale, fill, rotate = 0, opacity = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      <path d="M0 0 C4 -4 12 -6 22 -3 L31 -8 L29 0 L31 8 L22 3 C12 6 4 4 0 0 Z" fill={fill} stroke="#0E3C56" strokeOpacity="0.2" strokeWidth="0.8" />
      <path d="M3 1 C10 4 18 4 24 1.5 C18 5 8 5 3 1 Z" fill="#FFFFFF" opacity="0.3" />
      <circle cx="5" cy="-1" r="1.1" fill="#0E3C56" />
    </g>
  )
}

// A clump of eelgrass: blades that grow from the sandy bed and sway slowly.
function Eelgrass({ x, blades, height, seed = 0 }) {
  return (
    <g>
      {Array.from({ length: blades }, (_, i) => {
        const j = Math.sin((i + seed) * 7.31)
        const bx = x + (i - (blades - 1) / 2) * 6.5 + j * 2
        const h = height * (0.62 + 0.38 * Math.abs(Math.sin((i + seed) * 2.1)))
        const lean = (i % 2 ? 1 : -1) * (6 + 5 * Math.abs(j))
        return (
          <path
            key={i}
            className="login-sway"
            style={{ '--t': `${4.2 + (i % 3) * 0.9}s`, '--d': `${-i * 0.7}s` }}
            d={`M${bx} ${H + 8} C${bx - lean} ${H - h * 0.35} ${bx + lean} ${H - h * 0.7} ${bx + lean * 0.6} ${H - h}`}
            stroke={SEAGRASS[(i + seed) % 3]} strokeWidth={3.4 - (i % 3) * 0.5} strokeLinecap="round" fill="none" opacity="0.85"
          />
        )
      })}
    </g>
  )
}

// [x, y, radius, seconds, delay]: bubbles rising from the fish's mouths and the grass.
const BUBBLES = [
  [292, 292, 2.6, 7, 0], [287, 278, 1.8, 7, 1.4], [296, 266, 3.1, 7, 2.8],
  [243, 333, 2.2, 8, 0.6], [248, 321, 1.6, 8, 2.1],
  [34, 392, 2.4, 9, 0.3], [49, 378, 1.7, 9, 3.2], [606, 394, 2.6, 9, 1.1], [622, 380, 1.8, 9, 4.2],
  [160, 372, 1.5, 8, 5.0], [470, 368, 2.0, 8, 2.4], [372, 380, 1.6, 8, 3.7],
]

export default function LoginScene({ className = '' }) {
  const uid = useId().replace(/:/g, '')
  const id = (name) => `scene-${name}-${uid}`
  const tuft = id('tuft')
  const tuftGold = id('tuft-gold')
  const texture = { s: id('sprig-s'), m: id('sprig-m'), l: id('sprig-l') }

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
        <linearGradient id={id('tide')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#155E82" />
          <stop offset="1" stopColor="#0E3C56" />
        </linearGradient>
        <linearGradient id={id('ray')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E6F4F8" stopOpacity="0.22" />
          <stop offset="1" stopColor="#E6F4F8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('step')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B2412" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#0B2412" stopOpacity="0" />
          <stop offset="1" stopColor="#CFE6D2" stopOpacity="0.1" />
        </linearGradient>
        <radialGradient id={id('haze')}>
          <stop offset="0" stopColor="#CFE6D2" stopOpacity="0.16" />
          <stop offset="1" stopColor="#CFE6D2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('silver')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FB9CB" />
          <stop offset="0.55" stopColor="#CFE6EE" />
          <stop offset="1" stopColor="#F0F8FA" />
        </linearGradient>
        <linearGradient id={id('gold')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C9A24A" />
          <stop offset="0.55" stopColor="#E6CF84" />
          <stop offset="1" stopColor="#F7EBC0" />
        </linearGradient>
        <linearGradient id={id('teal')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3E8FA8" />
          <stop offset="0.6" stopColor="#7FBBCB" />
          <stop offset="1" stopColor="#C9E4EA" />
        </linearGradient>
        <RiceTuft id={tuft} />
        <RiceTuft id={tuftGold} golden />
        <Sprig id={texture.s} w={5} h={4} width={0.6} />
        <Sprig id={texture.m} w={8} h={6} width={0.8} />
        <Sprig id={texture.l} w={13} h={9} width={1} />
      </defs>

      {/* ── the green side: hills, then terraces from far to near ───────────────────────────────────────────── */}
      <ellipse cx="470" cy="80" rx="300" ry="64" fill={`url(#${id('haze')})`} />
      {hills.map((h, i) => (
        <path key={i} d={strip(h.top, hillBase)} fill={h.fill} opacity={h.opacity} />
      ))}
      {EDGE_YS.map((_, k) => (
        <g key={k}>
          <path d={strip(edges[k], edges[k + 1])} fill={BAND_FILLS[k]} />
          {BAND_TEXTURE[k] && (
            <path d={strip(edges[k], edges[k + 1])} fill={`url(#${texture[BAND_TEXTURE[k]]})`} opacity={0.34 + k * 0.06} />
          )}
          {/* each terrace is a little darker where it steps down from the one above, and catches light at its foot */}
          <path d={strip(edges[k], edges[k + 1])} fill={`url(#${id('step')})`} />
          {/* the still water of the paddy, catching the light along the terrace's top edge */}
          <path
            d={line(edges[k])} pathLength="1" className="login-draw" style={{ '--i': k }}
            stroke="#B7D8B9" strokeOpacity={0.2 + k * 0.05} strokeWidth="1.5" strokeLinecap="round"
          />
          {k >= 4 && k <= 5 &&
            nearRows[k - 4].map((p, n) => (
              <use key={n} href={`#${tuft}`} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s.toFixed(2)})`} opacity={0.5 + p.s * 0.4} />
            ))}
        </g>
      ))}

      {/* ── the blue side: the water, its light and its surface ───────────────────────────────────────────────── */}
      <path d={`${SHORE} L${W + EDGE + 80} ${H + 400} L${-EDGE} ${H + 400} Z`} fill={`url(#${id('tide')})`} />
      <g className="login-rays" fill={`url(#${id('ray')})`}>
        <path d="M70 244 L150 244 L70 420 L-30 420 Z" />
        <path d="M250 244 L318 244 L262 420 L170 420 Z" />
        <path d="M430 244 L520 244 L500 420 L398 420 Z" />
      </g>
      {ripples.map((r, i) => (
        <g key={i} className="login-drift" style={{ '--t': `${9 + i * 1.7}s`, '--d': `${-i * 2}s`, '--dir': r.shift }}>
          <path
            d={line(r.pts)} pathLength="1" className="login-draw" style={{ '--i': 8 + i }}
            stroke="#9BC1CF" strokeOpacity={r.opacity} strokeWidth="1.5" strokeLinecap="round"
          />
        </g>
      ))}
      <path d={SHORE} pathLength="1" className="login-draw" style={{ '--i': 7 }} stroke="#9BC1CF" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" />

      <Farmer x={FARMER_X} y={FARMER_Y} scale={1.62} />

      {/* the nearest terrace and the bank, standing in front of the water's edge */}
      {nearRows[2].map((p, n) => (
        <use key={n} href={`#${p.golden ? tuftGold : tuft}`} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s.toFixed(2)})`} opacity={0.55 + p.s * 0.3} />
      ))}
      {bank.map((p, n) => (
        <use key={n} href={`#${p.golden ? tuftGold : tuft}`} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s.toFixed(2)})`} opacity={0.92} />
      ))}

      <Fisherfolk x={BOAT_X} y={BOAT_Y} scale={1.42} lineDepth={82} />

      {/* ── underwater ──────────────────────────────────────────────────────────────────────────────────────── */}
      <path d={`${bed} L${W + EDGE + 80} ${H + 400} L${-EDGE} ${H + 400} Z`} fill="#0B3550" opacity="0.7" />
      <Eelgrass x={36} blades={7} height={70} seed={0} />
      <Eelgrass x={612} blades={6} height={58} seed={3} />
      <Eelgrass x={352} blades={4} height={34} seed={6} />

      {/* far, small, and a little faded: they sit deeper in the water */}
      <Fish kind="bangus" x={118} y={276} scale={0.48} flip rotate={3} fill={`url(#${id('teal')})`} opacity={0.72} bob={[8, -1]} />
      <Fish kind="tilapia" x={380} y={388} scale={0.5} rotate={-3} fill={`url(#${id('teal')})`} opacity={0.8} bob={[9, -3]} />
      <Fish kind="bangus" x={270} y={262} scale={0.3} rotate={-2} fill={`url(#${id('teal')})`} opacity={0.5} />
      <Fish kind="bangus" x={170} y={396} scale={0.32} flip rotate={-3} fill={`url(#${id('teal')})`} opacity={0.5} />

      {/* a school of sardines, turning together */}
      {[
        [508, 330, 0.62, -4, 1], [538, 340, 0.56, -2, 0.92], [566, 332, 0.5, -5, 0.85], [524, 358, 0.6, -1, 1],
        [556, 362, 0.52, -3, 0.9], [582, 352, 0.46, -4, 0.8], [498, 374, 0.5, 0, 0.8], [534, 384, 0.44, -2, 0.75],
      ].map(([x, y, s, r, o], i) => (
        <g key={i} className="login-bob" style={{ '--t': `${6 + (i % 4)}s`, '--d': `${-i * 0.9}s` }}>
          <Sardine x={x} y={y} scale={s} rotate={r} opacity={o} fill={`url(#${id('silver')})`} />
        </g>
      ))}

      {/* the two near fish: the milkfish (bangus) La Union is known for, and a golden tilapia */}
      <Fish kind="bangus" x={300} y={296} scale={0.95} rotate={-3} fill={`url(#${id('silver')})`} bob={[7, 0]} />
      <Fish kind="tilapia" x={236} y={342} scale={0.78} flip rotate={4} fill={`url(#${id('gold')})`} bob={[8, -2]} />

      {BUBBLES.map(([x, y, r, t, d], i) => (
        <g key={i} className="login-bubble" style={{ '--t': `${t}s`, '--d': `${d}s` }}>
          <circle cx={x} cy={y} r={r} fill="#FFFFFF" fillOpacity="0.1" stroke="#DDF0F5" strokeOpacity="0.7" strokeWidth="0.9" />
          <circle cx={x - r * 0.35} cy={y - r * 0.35} r={Math.max(0.5, r * 0.22)} fill="#FFFFFF" fillOpacity="0.85" />
        </g>
      ))}
    </svg>
  )
}
