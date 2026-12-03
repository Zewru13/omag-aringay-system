// The curved edge where the login picture meets the sign-in form: a river bank instead of a straight cut. The form's white
// side reaches into the picture in one long, smooth S; beside it run three contour lines in the picture's sage, the same lines
// the terraces and the water are drawn with, and the nearest carries a slow current (small dashes drifting along the bank).
// The lines draw themselves once on load (.login-draw); the current is ambient and stops under reduced motion (index.css).
// Desktop: the bank runs down the right side of the picture panel. Phone: it runs across, at the top of the form sheet.

// Points along the bank: one long, smooth S from end to end (a single wave: away from the picture in the first half, into it in the second).
// Many close points, so the line drawn through them stays smooth. Deterministic.
const sBank = (length, base, amp, steps = 40) => Array.from({ length: steps + 1 }, (_, i) => {
  const t = i / steps
  return [t * length, base + Math.sin(t * Math.PI * 2) * amp]
})

// The smooth line through the points; `across` says whether the bank runs across (x along the points) or down (y along them).
const path = (pts, across, shift = 0) => pts.reduce((d, [along, off], i) => {
  const p = across ? [along, off + shift] : [off + shift, along]
  if (i === 0) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`
  const [pAlong, pOff] = pts[i - 1]
  const mid = (pAlong + along) / 2
  const c1 = across ? [mid, pOff + shift] : [pOff + shift, mid]
  const c2 = across ? [mid, off + shift] : [off + shift, mid]
  return `${d} C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`
}, '')

const LINES = [
  { shift: -9, stroke: '#B9DDB9', opacity: 0.95, width: 2.5 },
  { shift: -20, stroke: '#CFE6D2', opacity: 0.6, width: 1.5 },
  { shift: -32, stroke: '#CFE6D2', opacity: 0.3, width: 1 },
]

function Lines({ pts, across, flip }) {
  return (
    <g fill="none" strokeLinecap="round">
      {LINES.map((l, i) => (
        <path key={l.shift} d={path(pts, across, flip * l.shift)} pathLength="1" className="login-draw" style={{ '--i': 4 + i }}
          stroke={l.stroke} strokeOpacity={l.opacity} strokeWidth={l.width} vectorEffect="non-scaling-stroke" />
      ))}
      <path d={path(pts, across, flip * -9)} pathLength="1" className="login-flow" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </g>
  )
}

// Desktop: down the right side of the picture panel. The form's white fills from the bank to the panel's edge.
const DOWN = sBank(1000, 100, 44)
export function LoginEdgeDown({ className = '' }) {
  const fill = `${path(DOWN, false)} L170 1000 L170 0 Z`
  return (
    <svg viewBox="0 0 160 1000" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <Lines pts={DOWN} across={false} flip={1} />
      <path d={fill} fill="var(--color-surface)" />
    </svg>
  )
}

// Phone: across the top of the form sheet. The sheet's white fills from the bank down.
const ACROSS = sBank(400, 50, 13)
export function LoginEdgeAcross({ className = '' }) {
  const fill = `${path(ACROSS, true)} L410 80 L-10 80 Z`
  return (
    <svg viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <Lines pts={ACROSS} across flip={1} />
      <path d={fill} fill="var(--color-surface)" />
    </svg>
  )
}
