// Wet (May - October) or Dry (November - April) from a YYYY-MM-DD date; '' while there is no date. La Union's usual climate pattern.
// The server's rule is core/seasons.py - keep the two the same. The month is read from the text, so a browser's time zone cannot move
// a date across a boundary.
export function seasonOf(dateStr) {
  const month = Number(String(dateStr || '').slice(5, 7))
  if (!month) return ''
  return month >= 5 && month <= 10 ? 'Wet' : 'Dry'
}
