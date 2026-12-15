import assert from 'node:assert/strict'

const { groupDisasterRows } = await import(new URL('../src/pages/Monitoring/disasterGroups.js', import.meta.url).href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

const OPTS = { idKey: 'farmer_id', nameKey: 'farmer_name', barangayKey: 'barangay' }
const row = (id, farmerId, name, status = 'Active', extra = {}) => ({ id, farmer_id: farmerId, farmer_name: name, barangay: 'Alaska', status, ...extra })

// one row per person, in the order people first appear
const rows = [row(1, 10, 'Ana Cruz'), row(2, 11, 'Ben Lim'), row(3, 10, 'Ana Cruz', 'Recovered'), row(4, 10, 'Ana Cruz')]
const groups = groupDisasterRows(rows, OPTS)
eq(groups.map((g) => g.name), ['Ana Cruz', 'Ben Lim'], 'people in first-seen order')
eq(groups[0].rows.map((r) => r.id), [1, 3, 4], "a person's rows keep their order")
eq(groups[0].total, 3, 'total per person')
eq([groups[0].totalLosses, groups[0].summary], [0, ''], 'no total loss: nothing to say')
eq(groups[0].barangay, 'Alaska', 'barangay is taken from the rows')
eq(groups.map((g) => g.id), [10, 11], "a group carries its person's id (the ⋮ menu asks for that person's report)")

// two different people with the same name stay two rows when their ids differ
eq(groupDisasterRows([row(1, 10, 'Ana Cruz'), row(2, 12, 'Ana Cruz')], OPTS).length, 2, 'same name, different id: two people')
// without an id the name is the key
eq(groupDisasterRows([row(1, null, 'Ana Cruz'), row(2, undefined, 'Ana Cruz')], OPTS).length, 1, 'no id: grouped by name')
eq(groupDisasterRows([row(1, null, 'Ana Cruz')], OPTS)[0].id, null, 'no id: the group has none')
// total losses are counted per person
const lost = groupDisasterRows([row(1, 10, 'Ana Cruz', 'x', { is_total_loss: true }), row(2, 10, 'Ana Cruz', 'x', { is_total_loss: true }), row(3, 10, 'Ana Cruz')], OPTS)[0]
eq([lost.total, lost.totalLosses, lost.summary], [3, 2, '2 total loss'], 'three disasters, two total losses')

eq(groupDisasterRows([], OPTS), [], 'empty')
eq(groupDisasterRows(null, OPTS), [], 'null')
eq(groupDisasterRows([row(1, 10, '')], OPTS)[0].name, 'Unknown', 'a missing name')

console.log(`disasterGroups: ${n} checks passed`)
