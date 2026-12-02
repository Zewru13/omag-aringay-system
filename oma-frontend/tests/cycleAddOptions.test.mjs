// "+ Add Species" and "+ Add Fingerling Source" in Start Production Cycle: who sees them, what a new species needs, what counts as a repeat,
// what is sent (the same body as Fisheries Settings > Species), and how the form is wired. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const {
  ADD_SPECIES, ADD_SOURCE, EMPTY_SPECIES, canAddOptions, tidySpaces, sameSpecies, sameSource, speciesProblem, speciesPayload, sourceProblem,
  refusalMessage, withSpecies, withSource,
} = await import(here('src/pages/Monitoring/cycleAddOptions.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

// ── who
eq(['ADMIN', 'EVALUATOR', 'CITIZEN', 'FARMER', undefined, ''].map(canAddOptions), [true, true, false, false, false, false], 'only Admin and Focal Person')
ok(ADD_SPECIES !== ADD_SOURCE && ADD_SPECIES !== '' && ADD_SOURCE !== '', 'two different values no real option can have')

// ── a species: every field Fisheries Settings requires
const FULL = { ...EMPTY_SPECIES, species_name: 'Red Tilapia', category: '3', culture_duration_days: '120', default_survival_rate_pct: '80', default_avg_body_weight_kg: '0.35' }
eq(EMPTY_SPECIES.culture_environment, 'Freshwater', 'Freshwater to begin with, as in Fisheries Settings')
eq(speciesProblem(FULL, []), '', 'a complete species')
eq(speciesProblem({ ...FULL, species_name: '   ' }, []), 'Enter the species name.', 'a name is needed')
eq(speciesProblem({ ...FULL, category: '' }, []), 'Choose a category.', 'a category is needed')
eq(speciesProblem({ ...FULL, culture_environment: '' }, []), 'Choose the culture environment.', 'an environment is needed')
for (const bad of ['', '0', '12.5', '-3']) eq(speciesProblem({ ...FULL, culture_duration_days: bad }, []), 'Culture duration must be a whole number of days, at least 1.', `duration "${bad}"`)
for (const bad of ['', '0', '100.5', '150']) eq(speciesProblem({ ...FULL, default_survival_rate_pct: bad }, []), 'Default survival rate must be more than 0 and at most 100 (%).', `survival "${bad}"`)
eq(speciesProblem({ ...FULL, culture_duration_days: '3651' }, []), 'Culture duration cannot be more than 3,650 days.', 'duration is capped like the column')
eq(speciesProblem({ ...FULL, default_survival_rate_pct: '100' }, []), '', '100% is allowed')
for (const bad of ['', '0', '0.000']) eq(speciesProblem({ ...FULL, default_avg_body_weight_kg: bad }, []), 'Default average body weight must be more than 0 kg.', `weight "${bad}"`)
eq(speciesProblem({ ...FULL, default_avg_body_weight_kg: '100000' }, []), 'Default average body weight must be less than 100,000 kg.', 'too heavy for the column')

// ── repeats: capitals and extra spaces only, for a species; the fingerling source keeps the rule the server has for it
const LIST = [{ id: 1, species_name: 'Nile Tilapia' }, { id: 2, species_name: 'Milkfish (Bangus)' }]
eq(tidySpaces('  Nile \t  Tilapia  '), 'Nile Tilapia', 'spaces tidied')
eq(sameSpecies('nile tilapia', LIST), 'Nile Tilapia', 'other capitals')
eq(sameSpecies('  NILE    TILAPIA ', LIST), 'Nile Tilapia', 'extra spaces')
for (const different of ['NileTilapia', 'Nile-Tilapia', 'Tilapia Nile', 'Nile Tilapia 2', 'Milkfish Bangus', 'Milkfish']) eq(sameSpecies(different, LIST), '', `${different} is a different species`)
eq(sameSpecies('', LIST), '', 'nothing typed is not a repeat')
eq(speciesProblem({ ...FULL, species_name: 'nile  TILAPIA' }, LIST), "A species named 'Nile Tilapia' already exists. Pick it from the list.", 'the repeat names the existing species')
const SOURCES = ['BFAR', 'Own Production', 'Private Hatchery']
eq(sameSource('bfar', SOURCES), 'BFAR', 'a source in other capitals')
eq(sameSource(' Private   HATCHERY ', SOURCES), 'Private Hatchery', 'a source with extra spaces')
eq(sameSource('Private-Hatchery', SOURCES), 'Private Hatchery', 'a source differing by punctuation (the source list has always counted it a repeat)')
eq(sameSource('Provincial Hatchery', SOURCES), '', 'a different source')
eq(sourceProblem('  ', SOURCES), 'Enter the fingerling source name.', 'a name is needed')
eq(sourceProblem('x'.repeat(101), SOURCES), 'The name can be at most 100 characters.', 'a name that is too long')
eq(sourceProblem('own production', SOURCES), "A fingerling source named 'Own Production' already exists. Pick it from the list.", 'the repeat names the existing source')
eq(sourceProblem('Provincial Hatchery', SOURCES), '', 'a new source')

// ── what is sent: the body Fisheries Settings > Species sends
const settings = read('src/pages/FisheriesSettings/SpeciesOptionPage.jsx')
const sent = speciesPayload({ ...FULL, species_name: '  Red   Tilapia ' })
eq(sent, {
  species_name: 'Red Tilapia', category: 3, culture_environment: 'Freshwater', culture_duration_days: 120,
  default_survival_rate_pct: '80', default_avg_body_weight_kg: '0.35', fingerling_start_day: null, juvenile_start_day: null, adult_start_day: null,
}, 'the body')
ok(['species_name', 'category', 'culture_environment', 'culture_duration_days', 'default_survival_rate_pct', 'default_avg_body_weight_kg', 'fingerling_start_day', 'juvenile_start_day', 'adult_start_day']
  .every((field) => settings.includes(field) && field in sent), 'every field the Species settings page sends is sent')

// ── what the server said
eq(refusalMessage({ species_name: ["A species named 'Nile Tilapia' already exists."] }, 'x'), "A species named 'Nile Tilapia' already exists.", 'a refused name')
eq(refusalMessage({ culture_duration_days: ['A valid integer is required.'] }, 'x'), 'culture duration days: A valid integer is required.', 'any other field')
eq(refusalMessage({ name: ['That fingerling source is already in this list.'] }, 'x'), 'That fingerling source is already in this list.', 'a refused source')
eq(refusalMessage({ detail: 'You do not have permission to perform this action.' }, 'x'), 'You do not have permission to perform this action.', 'a plain refusal')
eq(refusalMessage(undefined, 'Failed to save.'), 'Failed to save.', 'no answer')
eq(refusalMessage('<html>', 'Failed to save.'), 'Failed to save.', 'a page instead of an answer')

// ── the lists after adding: the new one in place, nothing else changed
const added = { id: 9, species_name: 'Catfish' }
eq(withSpecies(LIST, added).map((s) => s.species_name), ['Catfish', 'Milkfish (Bangus)', 'Nile Tilapia'], 'the new species is in the alphabetical place the list has')
eq(LIST.length, 2, 'the old list is untouched')
eq(withSource(SOURCES, 'Coop Hatchery'), ['BFAR', 'Coop Hatchery', 'Own Production', 'Private Hatchery'], 'the new source in place')
eq(withSource(SOURCES, 'bfar'), SOURCES, 'a source already listed is not added twice')

// ── the form: the options are last, only for Admin and Focal Person, and the windows sit outside the form
const form = read('src/pages/Monitoring/StartProductionCycleModal.jsx')
ok(form.includes('canAddOptions(user?.role) && !isFisherfolk'), 'only Admin and Focal Person (never a fisherfolk account) get the options')
ok(/\{canAdd && <option value=\{ADD_SPECIES\}>\+ Add Species<\/option>\}\s*<\/select>/.test(form), '+ Add Species is the last choice of Species Farmed')
ok(/\{canAdd && <option value=\{ADD_SOURCE\}>\+ Add Fingerling Source<\/option>\}\s*<\/select>/.test(form), '+ Add Fingerling Source is the last choice of Fingerling Source')
ok(form.includes('if (value === ADD_SPECIES)') && form.includes('if (value === ADD_SOURCE)'), 'choosing one opens its window and keeps the box as it was')
ok(form.indexOf('<AddSpeciesModal') > form.indexOf('</form>') && form.indexOf('<AddFingerlingSourceModal') > form.indexOf('</form>'), 'the windows are outside the form: their Save can never submit it')
ok(form.includes('updateEntry(b, adding.key'), 'the new option is applied to the fisherfolk the window was opened from, whichever is open when it saves')
const windows = read('src/pages/Monitoring/AddCycleOptionModals.jsx')
for (const piece of ["'/fisheries/species-categories/'", "api.post('/fisheries/species/'", "api.post('/fisheries/fingerling-sources/'", 'ModalShell', 'FormCell', 'Save Species', 'Save Fingerling Source', 'Cancel', 'role="alert"', 'speciesProblem(', 'sourceProblem(']) {
  ok(windows.includes(piece), `the windows have ${piece}`)
}
eq(windows.split('<form ').length - 1, 2, 'each window is its own form')

console.log(`cycleAddOptions: ${n} checks passed`)
