// The rules behind the Feeding Log and Health Log forms of a production cycle (AquacultureCycleDetailModal.jsx), kept apart so they can be
// tested on their own. Display and checking only: the backend decides (monitoring.models) and checks everything again.

// What the "Log Activity" button of an expanded production cycle offers.
export const LOG_ACTIVITY_OPTIONS = [
  { key: 'feeding', label: 'Feeding Log' },
  { key: 'health', label: 'Health Log' },
]

// Feed Type choices for the Feeding Log. The backend stores feed_type as plain free text (no choices), so the
// submitted value is always a plain string: one of these names, or a custom name typed by the user.
export const FEED_TYPE_CHOICES = [
  'Starter/Fingerling Feed',
  'Grower Feed',
  'Production Feed',
  'Finisher Feed',
  'Natural Pond Food',
  'Others',
]
// "Others" -> second dropdown. These are alternative/supplemental feed examples documented for particular
// aquaculture systems/species - not feeds that suit every species. "Custom Feed" asks for a typed name.
export const OTHER_FEED_OPTIONS = [
  'Rice Bran',
  'Cooked Broken Rice',
  'Trash Fish',
  'Chopped/Blanched Chicken Entrails + Rice Bran',
  'Stale Bread/Bakery Waste',
  'Corn Bran',
  'Natural Pond Food/Algae',
  'Plant/Leaf Meal',
  'Custom Feed',
]

// The Other Feed Type box: the fixed choices, then the feed names staff typed before (the feed_name list of core.RememberedChoice), then Custom Feed.
// A name already chosen (a saved draft, or one since deleted from the list) stays in the box. Names are the same when they differ only in capitals
// or spacing. Picking a remembered name saves it as the feed's name, exactly as if it had been typed under Custom Feed.
export function otherFeedChoices(added, current = '') {
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase()
  const fixed = OTHER_FEED_OPTIONS.filter((o) => o !== 'Custom Feed')
  const names = [...fixed]
  for (const name of [...(added || []), current]) {
    const clean = String(name || '').trim()
    if (clean && !same(clean, 'Custom Feed') && !names.some((n) => same(n, clean))) names.push(clean)
  }
  return [...names, 'Custom Feed']
}

export const unitLabel =(u) => `${u.unit_type === 'cage' ? 'Cage' : 'Pond'} ${u.unit_number}`

export const HEALTH_OBSERVATION_OPTIONS = [
  'Fish Mortality',
  'Bacterial Infection',
  'Fungal Infection',
  'Fin Rot',
  'Gill Disease',
  'White Spot (Ich)',
  'Parasites',
  'Poor Water Quality',
  'Low Dissolved Oxygen',
  'Weak Swimming',
  'Feeding Issue',
  'Injury',
  'Predator Attack',
  'Other',
]

// The disease entries of HEALTH_OBSERVATION_OPTIONS. Mirrors monitoring.models.HEALTH_DISEASE_OBSERVATIONS,
// which is the authoritative rule; this only drives the live banner.
export const HEALTH_DISEASE_OBSERVATIONS = [
  'Bacterial Infection',
  'Fungal Infection',
  'Fin Rot',
  'Gill Disease',
  'White Spot (Ich)',
  'Parasites',
]

export const HEALTH_RECOMMENDED_TREATMENT = {
  'Fish Mortality': 'Remove dead fish and disinfect pond',
  'Bacterial Infection': 'Oxytetracycline',
  'Fungal Infection': 'Salt Bath',
  'Fin Rot': 'Oxytetracycline',
  'Gill Disease': 'Improve water quality',
  'White Spot (Ich)': 'Salt Treatment',
  Parasites: 'Formalin Bath',
  'Poor Water Quality': 'Water Exchange',
  'Low Dissolved Oxygen': 'Increase Aeration',
  'Weak Swimming': 'Improve water quality, increase aeration, and closely observe affected fish.',
  'Feeding Issue': 'Adjust Feeding Schedule',
  Injury: 'Isolate Injured Fish',
  'Predator Attack': 'Install Protective Netting',
  Other: 'Manual Input',
}

export const HEALTH_TREATMENT_OPTIONS = [
  'Oxytetracycline',
  'Salt Bath',
  'Improve water quality',
  'Salt Treatment',
  'Formalin Bath',
  'Water Exchange',
  'Increase Aeration',
  'Improve water quality, increase aeration, and closely observe affected fish.',
  'Adjust Feeding Schedule',
  'Isolate Injured Fish',
  'Install Protective Netting',
  'Manual Input',
]

// Same rule as the backend (monitoring.models.health_requires_force_harvest) - display only.
export const isForceObservation = (obs) => obs === 'Fish Mortality' || HEALTH_DISEASE_OBSERVATIONS.includes(obs)

// Which boxes a pond/cage row needs once its observation is chosen: a mortality count for Fish Mortality, a treatment for every
// observation that is not a force-harvest one.
export function unitEntryNeeds(entry) {
  const observation = entry?.observation || ''
  const force = isForceObservation(observation)
  return { observation: true, mortality: observation === 'Fish Mortality', treatment: Boolean(observation) && !force, force }
}

// The message for a pond/cage row that is not complete yet, or '' when it is.
export function validateUnitEntry(e) {
  if (!e.observation) return 'Observation is required.'
  if (e.observation === 'Other' && !e.observation_other.trim()) return 'Specify the observation.'
  if (e.observation === 'Fish Mortality' && !(Number(e.mortality_count) > 0)) return 'Mortality Count is required for Fish Mortality.'
  if (!isForceObservation(e.observation) && !e.treatment_applied) return 'Treatment is required for this observation.'
  return ''
}
