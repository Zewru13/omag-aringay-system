// The system's name as the sign-in page sets it: two tiers, then the big tier on two lines of nearly equal length.
// Everything is cut from the one title in constants/appInfo.js, so the words can only ever change there.

const CUT = ' for the '

// 'Integrated Agricultural Monitoring Management System for the Office of ...' becomes
//   main:  'Integrated Agricultural Monitoring Management System'
//   rest:  'for the Office of ...'
//   lines: ['Integrated Agricultural', 'Monitoring Management System']   (the word break that evens the two out best)
export function splitSystemTitle(title) {
  const cut = title.indexOf(CUT)
  const main = cut > 0 ? title.slice(0, cut) : title
  const rest = cut > 0 ? title.slice(cut + 1) : ''
  const words = main.split(' ')
  let lines = [main]
  let gap = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ')
    const b = words.slice(i).join(' ')
    if (Math.abs(a.length - b.length) < gap) {
      gap = Math.abs(a.length - b.length)
      lines = [a, b]
    }
  }
  return { main, rest, lines }
}
