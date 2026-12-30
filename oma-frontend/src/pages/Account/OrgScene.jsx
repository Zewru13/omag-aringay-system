// The picture in the banner of an organization's Home, in the style and colours of the login picture and the avatars: rice terraces and a
// field hut for a farmers organization; the bay with a bangka and fish cages for a fisherfolk organization. Decoration only.

const SUN = '#F4E7B8'

const seedlings = (y, from, to, step, color) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
  .map((x, i) => {
    const top = y + Math.sin(x / 70) * 5
    return <path key={x} d={`M${x} ${top} v-9 M${x} ${top - 1} l-4 -6 M${x} ${top - 1} l4 -6`} stroke={color} strokeWidth="1.8" strokeLinecap="round" opacity={i % 2 ? 0.9 : 0.7} />
  })

function Terraces() {
  return (
    <>
      <circle cx="520" cy="86" r="42" fill={SUN} opacity="0.4" />
      <circle cx="520" cy="86" r="28" fill="#EFD98C" />
      <path d="M110 240 C190 130 270 92 350 112 S480 66 640 96 V240 Z" fill="#BFDDB4" />
      <path d="M60 240 C150 150 250 134 350 142 S520 108 640 130 V240 Z" fill="#9CC98A" />
      {/* the field hut */}
      <g transform="translate(398 88)">
        <path d="M8 26 V50 M44 26 V50" stroke="#8C6A30" strokeWidth="3" />
        <rect x="7" y="22" width="38" height="17" fill="#C9A24A" />
        <rect x="21" y="26" width="10" height="13" fill="#7A5A2A" />
        <path d="M-3 24 L26 1 L55 24 Z" fill="#A88A45" />
        <path d="M26 1 L55 24 H36 Z" fill="#8C6A30" opacity="0.5" />
      </g>
      <path d="M20 240 C130 176 250 170 380 168 S560 144 640 160 V240 Z" fill="#7FB36A" />
      <path d="M0 240 C110 202 250 200 380 194 S560 176 640 188 V240 Z" fill="#5E9E52" />
      <path d="M0 240 C140 222 260 222 380 217 S560 204 640 212 V240 Z" fill="#43833F" />
      <g fill="none" stroke="#DCEFE0" strokeWidth="1.6" opacity="0.75">
        <path d="M60 240 C150 150 250 134 350 142 S520 108 640 130" />
        <path d="M20 240 C130 176 250 170 380 168 S560 144 640 160" />
        <path d="M0 240 C110 202 250 200 380 194 S560 176 640 188" />
        <path d="M0 240 C140 222 260 222 380 217 S560 204 640 212" />
      </g>
      {seedlings(188, 300, 630, 22, '#CDE7B4')}
      {seedlings(212, 240, 630, 26, '#B4DB9B')}
    </>
  )
}

const cage = (x, y, s) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="0" cy="0" rx="46" ry="13" fill="#17597A" opacity="0.55" />
    <ellipse cx="0" cy="-3" rx="46" ry="13" fill="none" stroke="#E6CF84" strokeWidth="4" />
    <path d="M-46 -3 V-15 M-23 -14 V-25 M23 -14 V-25 M46 -3 V-15 M-23 8 V-4 M23 8 V-4" stroke="#C9A24A" strokeWidth="2.4" />
    <ellipse cx="0" cy="-15" rx="46" ry="12" fill="none" stroke="#F2EFE4" strokeWidth="1.8" />
  </g>
)

function Bay() {
  return (
    <>
      <circle cx="548" cy="80" r="42" fill={SUN} opacity="0.45" />
      <circle cx="548" cy="80" r="28" fill="#EFD98C" />
      <path d="M210 116 C270 84 330 92 390 100 S540 74 640 96 V130 H190 Z" fill="#A9CFBF" />
      <path d="M322 62 q9 -8 17 0 q9 -8 17 0 M366 44 q7 -6 13 0 q7 -6 13 0" fill="none" stroke="#5E93A8" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M100 240 C150 126 290 132 390 125 S560 116 640 125 V240 Z" fill="#7DB9CF" />
      {/* the bangka */}
      <g transform="translate(330 96)">
        <path d="M46 34 V-26 L80 26 Z" fill="#FFFFFF" />
        <path d="M46 -26 L20 26 H46 Z" fill="#E3EEF1" />
        <path d="M46 36 V-28" stroke="#8C6A30" strokeWidth="2.4" />
        <path d="M0 32 H98 L88 47 H12 Z" fill="#F2EFE4" />
        <path d="M4 38 H94" stroke="#C0503A" strokeWidth="3" />
        <path d="M-6 52 H104 M18 46 V52 M80 46 V52" stroke="#8C6A30" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <path d="M60 240 C130 156 280 164 390 155 S560 146 640 156 V240 Z" fill="#4E93B0" />
      {cage(540, 172, 1)}
      <path d="M20 240 C110 186 270 196 390 187 S560 178 640 188 V240 Z" fill="#2E7FA6" />
      {cage(446, 210, 1.05)}
      <path d="M0 240 C120 214 270 228 390 219 S560 212 640 220 V240 Z" fill="#1F6A8E" />
      <g fill="none" stroke="#D6ECF3" strokeWidth="1.6" opacity="0.7">
        <path d="M100 240 C150 126 290 132 390 125 S560 116 640 125" />
        <path d="M60 240 C130 156 280 164 390 155 S560 146 640 156" />
        <path d="M20 240 C110 186 270 196 390 187 S560 178 640 188" />
        <path d="M0 240 C120 214 270 228 390 219 S560 212 640 220" />
      </g>
    </>
  )
}

export default function OrgScene({ fish, className = '' }) {
  return (
    <svg viewBox="0 30 640 210" preserveAspectRatio="xMaxYMax meet" className={className} aria-hidden="true" focusable="false">
      {fish ? <Bay /> : <Terraces />}
    </svg>
  )
}
