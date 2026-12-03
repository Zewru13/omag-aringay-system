// The two people of the login picture, one for each sector the Office serves: a farmer harvesting rice on the near terrace,
// and a fisherfolk fishing from a bangka on the water above the school of sardines. Drawn in the picture's own style (flat
// shapes, a soft shade, thin dark ink lines) and in its colours, plus the browns and skin tones people need.
// Both are drawn at the origin: the farmer stands with his feet at (0, 0), the bangka floats with its waterline at y = 0.
// Movement is slow and small (index.css): the farmer leans into his work and swings the sickle, the bangka bobs and the rod
// tip dips. Reduced motion stops all of it.

const INK = '#1F2A24'
const SKIN = '#A86B42'
const SKIN_SHADE = '#8A5433'
const HAT = '#D9B567'
const HAT_SHADE = '#A88A45'
const HAT_LINE = '#B08F4B'
const GOLD = '#E6CF84'

// A salakot, the wide woven hat, centred on x with its rim at y. `w` is half its width.
function Salakot({ x, y, w = 17, h = 14 }) {
  const apex = [x, y - h]
  return (
    <g>
      <ellipse cx={x} cy={y + 1.2} rx={w * 0.86} ry="2.2" fill={HAT_SHADE} opacity="0.55" />
      <path d={`M${x - w} ${y} Q${x} ${y - 4} ${x + w} ${y} L${apex[0]} ${apex[1]} Z`} fill={HAT} stroke={HAT_SHADE} strokeWidth="0.8" strokeLinejoin="round" />
      {/* the shade on the far side, and the woven ribs from the top down to the rim */}
      <path d={`M${apex[0]} ${apex[1]} L${x + w} ${y} Q${x + w * 0.5} ${y - 2.6} ${x + w * 0.18} ${y - 3.2} Z`} fill={HAT_SHADE} opacity="0.35" />
      <g stroke={HAT_LINE} strokeWidth="0.6" strokeLinecap="round" opacity="0.9">
        {[-0.75, -0.45, -0.15, 0.15, 0.45, 0.75].map((t) => (
          <path key={t} d={`M${apex[0]} ${apex[1] + 1} L${x + w * t} ${y - 2.6 + Math.abs(t) * 2}`} />
        ))}
        <path d={`M${x - w * 0.62} ${y - h * 0.38} Q${x} ${y - h * 0.5} ${x + w * 0.62} ${y - h * 0.38}`} fill="none" />
        <path d={`M${x - w * 0.32} ${y - h * 0.7} Q${x} ${y - h * 0.77} ${x + w * 0.32} ${y - h * 0.7}`} fill="none" />
      </g>
      <circle cx={apex[0]} cy={apex[1] + 0.6} r="1.6" fill="#8C6A30" />
    </g>
  )
}

// A head in profile facing right, with an ear, the nose and a closed, content eye.
function Head({ x, y, r = 6.2 }) {
  return (
    <g>
      <rect x={x - 2.4} y={y + r - 2} width="4.8" height="4.6" rx="1.6" fill={SKIN_SHADE} />
      <circle cx={x} cy={y} r={r} fill={SKIN} />
      <path d={`M${x + r - 0.6} ${y - 0.6} l2.2 1.8 l-2 0.8`} fill={SKIN} stroke={SKIN_SHADE} strokeWidth="0.6" strokeLinejoin="round" />
      <circle cx={x - r * 0.35} cy={y + 0.4} r="1.5" fill={SKIN_SHADE} />
      <path d={`M${x + r * 0.28} ${y - 0.4} q1.3 0.9 2.4 0`} stroke={INK} strokeWidth="0.75" strokeLinecap="round" fill="none" />
      <path d={`M${x + r * 0.45} ${y + r * 0.5} q1.2 0.5 2 -0.3`} stroke={SKIN_SHADE} strokeWidth="0.7" strokeLinecap="round" fill="none" />
    </g>
  )
}

// A rice harvester: salakot, a work shirt with a red kerchief, trousers rolled at the knee (his legs are in the paddy, behind
// the rice). One arm holds the cut bundle at his hip; the other swings a sickle (karit).
export function Farmer({ x, y, scale = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="login-lean" style={{ '--t': '3.4s' }}>
        {/* legs and trousers */}
        <path d="M-8 -34 L-10 -3 L-3.5 -3 L-1.5 -31 Z" fill="#3B4F5E" />
        <path d="M-2 -34 L4 -3 L10.5 -3 L5 -34 Z" fill="#46606F" />
        <path d="M-10 -12 L-3.6 -12 L-3.8 -8.5 L-10.2 -8.5 Z M3.4 -12 L9.8 -12 L10.2 -8.5 L3.9 -8.5 Z" fill="#6E8796" />
        <path d="M-10 -5 L-3.5 -5 L-3.5 -2 L-10.2 -2 Z M4 -5 L10.5 -5 L10.8 -2 L4.2 -2 Z" fill={SKIN_SHADE} />
        {/* the shirt, leaning a little into the work, with its shade and buttons */}
        <path d="M-10 -33 C-12.5 -43 -10.5 -53 -4 -58 L5.5 -58 C10.5 -54 12.5 -46 10 -33 Z" fill="#ECE6D3" stroke="#B9AE90" strokeWidth="0.7" />
        <path d="M-10 -33 C-12.5 -43 -10.5 -53 -4 -58 L-1.5 -58 C-6 -52 -7.5 -43 -5.5 -33 Z" fill="#CFC5A8" opacity="0.8" />
        <path d="M3 -55 L3.6 -36" stroke="#B9AE90" strokeWidth="0.6" />
        {[-51, -46, -41].map((cy) => <circle key={cy} cx="3.3" cy={cy} r="0.7" fill="#9C9172" />)}
        <path d="M-10.4 -35 L10.4 -35 L10 -32 L-10 -32 Z" fill="#5A3E2B" />
        <rect x="-1.4" y="-35.2" width="3.2" height="3.4" rx="0.6" fill="#C9A24A" />
        {/* back arm with the bundle of cut rice */}
        <g>
          <g stroke={GOLD} strokeWidth="1.1" strokeLinecap="round" fill="none">
            {[-6, -3, 0, 3, 6].map((d, i) => (
              <path key={d} d={`M${-7 + d * 0.2} -40 C${-9 + d * 0.5} -30 ${-12 + d} -24 ${-15 + d * 1.3} ${-17 + i * 0.6}`} />
            ))}
          </g>
          <path d="M-15 -17 C-18 -14 -16 -10 -13 -12 M-11 -16 C-13 -12 -10 -9 -8 -12 M-18 -19 C-21 -16 -19 -12 -16 -14" stroke={GOLD} strokeWidth="2.4" strokeDasharray="0.01 2.4" strokeLinecap="round" fill="none" />
          <path d="M-9.5 -33 L-6 -32.5" stroke="#7A5A2E" strokeWidth="2" strokeLinecap="round" />
          <path d="M-5 -55 C-9 -50 -10 -43 -8.5 -36" stroke="#DCD4BC" strokeWidth="4.6" strokeLinecap="round" fill="none" />
          <circle cx="-8" cy="-35" r="2.4" fill={SKIN} />
        </g>
        {/* the kerchief and the head under the salakot */}
        <path d="M-4 -58.5 L6 -58.5 L2.2 -52.5 Z" fill="#C0503A" />
        <path d="M-0.2 -58.2 L1.4 -54.5" stroke="#8E3424" strokeWidth="0.5" />
        <Head x={1.6} y={-64.5} />
        <Salakot x={1.6} y={-68.5} />
        {/* front arm with the sickle: it swings from the shoulder */}
        <g className="login-reap" style={{ '--t': '2.6s' }}>
          <path d="M5.5 -55 C10 -51 13 -46 16 -41" stroke="#ECE6D3" strokeWidth="4.8" strokeLinecap="round" fill="none" />
          <path d="M5.5 -55 C10 -51 13 -46 16 -41" stroke="#B9AE90" strokeWidth="0.6" strokeLinecap="round" fill="none" />
          <path d="M14.6 -43 L17.2 -40.4" stroke={SKIN_SHADE} strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="17.2" cy="-40" r="2.4" fill={SKIN} />
          <path d="M17 -40 L22 -34" stroke="#6B4A2A" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M21.6 -34.5 C31 -37 36.5 -28 29 -20.5 C32 -26.5 29 -32.5 22.5 -32.2 Z" fill="#CBD5DA" stroke="#6E7E86" strokeWidth="0.7" strokeLinejoin="round" />
          <path d="M24 -33.6 C30 -34.4 33.4 -29 31.2 -24.5" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="0.6" fill="none" strokeLinecap="round" />
        </g>
      </g>
    </g>
  )
}

// A bangka (outrigger boat) with a fisherfolk seated aft, fishing with a bamboo rod. The line runs from the rod tip to a
// float on the surface and on down to the hook among the sardines. In the boat: a bucket with the catch and a folded net.
export function Fisherfolk({ x, y, scale = 1, lineDepth = 80 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* rings on the water around the hull */}
      <ellipse cx="2" cy="1" rx="70" ry="3.2" fill="none" stroke="#CFE6EE" strokeOpacity="0.5" strokeWidth="1" />
      <ellipse cx="2" cy="2.2" rx="82" ry="4" fill="none" stroke="#CFE6EE" strokeOpacity="0.22" strokeWidth="0.8" />
      <g className="login-bob" style={{ '--t': '4.6s', '--d': '-1s' }}>
        {/* the outrigger: a long bamboo float alongside, held by two curved arms */}
        <g stroke="#6B4A2A" strokeWidth="2" strokeLinecap="round" fill="none">
          <path d="M-46 -12 Q-44 -22 -36 -24 Q-30 -20 -32 -12" />
          <path d="M28 -14 Q30 -24 38 -26 Q44 -22 42 -14" />
          <path d="M-40 -23 L-40 3" /><path d="M40 -25 L40 3" />
        </g>
        <rect x="-70" y="1" width="142" height="5" rx="2.5" fill="#9A7748" stroke="#6B4A2A" strokeWidth="0.7" />
        <g stroke="#6B4A2A" strokeWidth="0.7">{[-50, -24, 2, 28, 54].map((nx) => <path key={nx} d={`M${nx} 1.4 L${nx} 5.6`} />)}</g>
        {/* the hull: white, a painted band, a raised prow and stern */}
        <path d="M-62 -16 C-56 -12 46 -12 66 -20 C62 -6 50 6 32 9 L-36 9 C-50 7 -58 -2 -62 -16 Z" fill="#F2EFE4" stroke="#7A7160" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M-61 -13 C-50 -9 46 -9 64 -16 L62.5 -11.5 C44 -5 -48 -5 -59 -8.5 Z" fill="#2E6FA3" />
        <path d="M-58.5 -7.6 C-48 -4.2 44 -4.2 62 -10.6 L61.2 -8.6 C44 -2.6 -47 -2.6 -57.6 -5.8 Z" fill="#C0392B" />
        <path d="M-36 9 C-50 7 -58 -2 -60 -10 C-48 -4 40 -4 58 -10 C54 -1 46 6 32 9 Z" fill="#0E3C56" opacity="0.12" />
        <circle cx="52" cy="-12.6" r="1.6" fill="#F2EFE4" stroke="#0E3C56" strokeWidth="0.5" />
        {/* the catch: a bucket with a tail showing, and a folded net */}
        <path d="M18 -26 L30 -26 L28.6 -13 L19.4 -13 Z" fill="#3E7CB1" stroke="#28547A" strokeWidth="0.6" />
        <path d="M18 -26 L30 -26" stroke="#9CC4E0" strokeWidth="1.2" />
        <path d="M23 -26 L27.5 -32.5 L24.6 -27 L29.5 -29 Z" fill="#CFE6EE" stroke="#6E93A6" strokeWidth="0.5" />
        <path d="M34 -14 C35 -21 46 -22 48 -14 Z" fill="#8FA3A0" />
        <path d="M36 -14 L40 -20 M40 -14 L44 -20 M44 -14 L46.5 -18 M36.5 -17 L47 -17" stroke="#5C706D" strokeWidth="0.5" />
        {/* the fisherfolk, seated aft */}
        <g className="login-lean" style={{ '--t': '4.2s', '--d': '-0.8s' }}>
          <path d="M-30 -14 C-31 -18 -24 -20 -14 -19 L-10 -14 Z" fill="#2F4858" />
          <path d="M-14 -18.5 C-9 -18 -2 -17 1 -14" stroke="#2F4858" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M1 -14.5 L3 -10.5" stroke={SKIN} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M-29 -16 C-31 -27 -27 -36 -20 -38 L-14 -38 C-10 -34 -10 -25 -12 -16 Z" fill="#D98E4A" stroke="#A9672F" strokeWidth="0.6" />
          <path d="M-29 -16 C-31 -27 -27 -36 -20 -38 L-18.5 -38 C-23 -33 -24 -24 -23 -16 Z" fill="#B9733A" opacity="0.7" />
          <path d="M-20 -38 C-17 -35 -14 -35 -12.5 -37.6" stroke="#F0D9B5" strokeWidth="1.2" fill="none" />
          <Head x={-15.5} y={-44} r={5.8} />
          <Salakot x={-15.5} y={-48} w={13} h={11} />
          <path d="M-13 -35 C-8 -31 -4 -28 0 -27" stroke="#D98E4A" strokeWidth="4.2" strokeLinecap="round" fill="none" />
          <circle cx="0.6" cy="-27" r="2.2" fill={SKIN} />
          <path d="M-17 -34 C-12 -28 -6 -25 -2 -25" stroke="#B9733A" strokeWidth="4" strokeLinecap="round" fill="none" />
          <circle cx="-1.6" cy="-24.8" r="2.1" fill={SKIN_SHADE} />
        </g>
        {/* the rod, the line, the float and the hook: the tip dips now and then */}
        <g className="login-tug" style={{ '--t': '3.2s' }}>
          <path d="M-3 -24 L66 -70" stroke="#A07A3C" strokeWidth="2" strokeLinecap="round" />
          <path d="M20 -39.4 L66 -70" stroke="#C49A55" strokeWidth="1" strokeLinecap="round" />
          {[6, 18, 32, 46].map((t) => <circle key={t} cx={-3 + t * 1.0} cy={-24 - t * 0.667} r="0.9" fill="#7A5A2E" />)}
          <path d={`M66 -70 Q76 -38 80 -1 L82 ${lineDepth}`} stroke="#EAF4F7" strokeOpacity="0.85" strokeWidth="0.7" fill="none" />
          <ellipse cx="80" cy="-1.5" rx="2.6" ry="3.4" fill="#F2EFE4" />
          <path d="M77.4 -1.5 A2.6 3.4 0 0 1 82.6 -1.5 Z" fill="#C0392B" />
          <path d={`M82 ${lineDepth} q0 5 -3.2 5 q-2.4 0 -2.6 -2.6`} stroke="#DDE9EE" strokeWidth="0.9" fill="none" strokeLinecap="round" />
          <circle cx="79.6" cy={lineDepth - 6} r="1.3" fill="#7A6A5A" />
        </g>
      </g>
    </g>
  )
}
