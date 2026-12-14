// One colour for each status word, for crops and ponds / cages alike.
export const STATUS_TONES = {
  Planted: 'green',
  Stocked: 'green',
  'In Progress': 'green',        // a cycle with some ponds / cages emergency force harvested and others still growing
  'Near Harvest': 'amber',
  Late: 'rose',                  // past the expected harvest date, not yet harvested
  Harvested: 'blue',
  'Forced Harvested': 'rose',
  'Total Loss': 'rose',
}

export const statusTone = (label) => STATUS_TONES[label] || 'slate'
