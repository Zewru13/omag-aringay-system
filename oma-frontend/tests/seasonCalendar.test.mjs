// The calendar of one crop or one pond/cage: the day it was planted or stocked, the harvest day, and the day number of every day between.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dayNumber, markOf, monthGrid, seasonOf, seasonSteps, shiftMonth } from '../src/utils/seasonCalendar.js'

let n = 0
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n += 1 }
const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')

const growing = seasonOf({ start: '2026-08-01', expected: '2026-11-29', actual: null, today: '2026-08-11', startWord: 'Planted' })
eq([growing.total, growing.today, growing.harvest, growing.harvested, growing.last], [120, 10, '2026-11-29', false, '2026-11-29'], 'a crop still growing')
eq([dayNumber(growing, '2026-07-31'), dayNumber(growing, '2026-08-01'), dayNumber(growing, '2026-08-02'), dayNumber(growing, '2026-11-29'), dayNumber(growing, '2026-11-30')],
  [null, 0, 1, 120, null], 'counted from the planting day to the harvest day')
eq([markOf(growing, '2026-08-01'), markOf(growing, '2026-11-29'), markOf(growing, '2026-08-02')],
  [{ kind: 'start', label: 'Planted' }, { kind: 'harvest', label: 'Expected harvest' }, null], 'the two marked days')

const late = seasonOf({ start: '2026-08-01', expected: '2026-08-10', actual: null, today: '2026-08-15', startWord: 'Stocked' })
eq([late.last, dayNumber(late, '2026-08-15'), markOf(late, '2026-08-01').label], ['2026-08-15', 14, 'Stocked'], 'past its harvest date: the count goes on to today')

const done = seasonOf({ start: '2026-08-01', expected: '2026-11-29', actual: '2026-11-20', today: '2026-12-30', startWord: 'Planted' })
eq([done.harvested, done.harvest, done.total, dayNumber(done, '2026-11-20'), dayNumber(done, '2026-11-21')], [true, '2026-11-20', 111, 111, null], 'harvested: it ends there')
eq(markOf(done, '2026-11-20').label, 'Harvested')
eq(markOf(done, '2026-11-29'), null, 'the old expected date is not marked')

// Harvested in part but still growing: the coming harvest stays the harvest day, and the day of the part is marked too.
const part = seasonOf({ start: '2026-08-01', expected: '2026-11-29', actual: '2026-08-08', state: 'growing', today: '2026-08-11', startWord: 'Planted' })
eq([part.harvested, part.harvest, markOf(part, '2026-08-08'), markOf(part, '2026-11-29').label], [false, '2026-11-29', { kind: 'harvest', label: 'Part harvested' }, 'Expected harvest'])
eq(seasonSteps(part).map((x) => x.label), ['Planted', 'Expected harvest', 'Today'])
// Lost: nothing is counted up to today.
const lost = seasonOf({ start: '2026-08-01', expected: '2026-08-10', actual: null, state: 'lost', today: '2026-08-15', startWord: 'Planted' })
eq([lost.last, seasonSteps(lost).map((x) => x.label)], ['2026-08-10', ['Planted', 'Expected harvest']])

const open = seasonOf({ start: '2026-08-01', expected: '', actual: '', today: '2026-08-05', startWord: 'Planted' })
eq([open.harvest, open.total, dayNumber(open, '2026-08-05')], ['', null, 4], 'no harvest date yet')
eq(seasonOf({ start: '', expected: '2026-08-01', today: '2026-08-05', startWord: 'Planted' }), null, 'no planting date, nothing to count')
eq(markOf(null, '2026-08-01'), null)
eq(dayNumber(null, '2026-08-01'), null)

// The line above the calendar
eq(seasonSteps(growing), [{ key: 'start', label: 'Planted', date: '2026-08-01' }, { key: 'harvest', label: 'Expected harvest', date: '2026-11-29' }, { key: 'today', label: 'Today', date: '2026-08-11', note: 'Day 10 of 120' }])
eq(seasonSteps(late).at(-1).note, 'Day 14, 5 days past the harvest date')
eq(seasonSteps(done), [{ key: 'start', label: 'Planted', date: '2026-08-01' }, { key: 'harvest', label: 'Harvested', date: '2026-11-20', note: 'Day 111' }])
eq(seasonSteps(open).map((s) => s.key), ['start', 'today'])

eq(monthGrid('2026-02').length, 4)
eq(shiftMonth('2026-12', 1), '2027-01')

// Both calendars use it, and the staff profiles show the email.
for (const file of ['pages/Monitoring/CatchUpPanel.jsx', 'pages/Monitoring/CycleActivityLogsModal.jsx']) {
  assert.ok(read(file).includes('<SeasonCalendar'), `${file} uses the shared calendar`); n += 1
}
for (const file of ['pages/Farmers/FarmerDetailPage.jsx', 'pages/Fisheries/FisherfolkDetailPage.jsx']) {
  const personal = read(file).split('title="Personal Information"')[1].split('</InfoCard>')[0]
  assert.ok(/label="Email" value=\{\w+\.citizen_account\?\.email \|\|/.test(personal), `${file} shows the sign-in email in Personal Information`); n += 1
}
assert.ok(read('pages/Organizations/OrganizationDetailPage.jsx').includes('label="Email"')); n += 1

console.log(`ok - ${n} assertions`)
