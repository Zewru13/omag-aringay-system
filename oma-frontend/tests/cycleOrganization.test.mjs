import assert from 'node:assert/strict'
import fs from 'node:fs'

// Start Production Cycle: the Organization follows the selected fisherfolk's organization membership.
let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

const { organizationChoice, organizationPlaceholder, organizationHint } = await import(new URL('../src/pages/Monitoring/cycleOrganization.js', import.meta.url).href)

// ── which organization is filled in by itself: the only one; with none or several the Admin decides
eq(organizationChoice([{ id: 7, name: 'Samara Fishers' }]), '7', 'one membership: that organization')
eq(organizationChoice([]), '', 'no membership: blank')
eq(organizationChoice([{ id: 7 }, { id: 9 }]), '', 'several memberships: the Admin chooses')
eq(organizationChoice(undefined), '', 'nothing loaded')
eq(organizationChoice(null), '', 'null')

// ── what the box says while it is empty
eq(organizationPlaceholder({ hasFisherfolk: false, loading: false, count: 0 }), 'Select Fisherfolk first', 'no fisherfolk yet')
eq(organizationPlaceholder({ hasFisherfolk: true, loading: true, count: 0 }), 'Loading organizations…', 'loading')
eq(organizationPlaceholder({ hasFisherfolk: true, loading: false, count: 0 }), 'No registered organizations', 'not a member of any')
eq(organizationPlaceholder({ hasFisherfolk: true, loading: false, count: 1 }), 'Select Organization', 'one')
eq(organizationPlaceholder({ hasFisherfolk: true, loading: false, count: 3 }), 'Select Organization', 'several')

// ── the line under the box
eq(organizationHint(2), 'This fisherfolk belongs to 2 organizations - choose the one for this cycle.', 'several')
eq(organizationHint(1), '', 'one: nothing to say')
eq(organizationHint(0), '', 'none: nothing to say')

// ── the form uses them, reads the memberships, and still sends the organization with the cycle
const form = fs.readFileSync(new URL('../src/pages/Monitoring/StartProductionCycleModal.jsx', import.meta.url), 'utf8')
eq(form.includes("/organizations/fisherfolk/"), true, 'the fisherfolk\'s own organizations are read from the existing endpoint')
eq(form.includes('organizationChoice('), true, 'the single organization is filled in')
eq(form.includes('organizationHint('), true, 'several memberships get the choose-one note')
const batch = fs.readFileSync(new URL('../src/pages/Monitoring/cycleBatch.js', import.meta.url), 'utf8')
eq(batch.includes('organization: f.organization ? Number(f.organization) : null'), true, 'the chosen organization is sent with the cycle (each fisherfolk\'s own)')
// several fisherfolk: the cooperatives are read once per fisherfolk and filled in once per form, so a restored draft (orgInit already true) keeps its own choice
eq(form.includes('orgInit') && batch.includes('orgInit'), true, 'the organization is filled in once per fisherfolk\'s form')
eq(form.includes('organization: e.form.organization || organizationChoice('), true, 'an organization already chosen is never overwritten')
eq(form.includes('orgs[current.ff?.id]'), true, 'the options shown are the open fisherfolk\'s own')

console.log(`ok - ${n} assertions`)
