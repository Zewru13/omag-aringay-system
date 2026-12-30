// Home of an organization account: the banner's line, the members' crops or stocks by state, the next harvests and the organization's own
// figures. No screen and no network.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { cropGroups, nextHarvests, orgFacts, recordStates, seasonLine, whenText } = await import(here('src/pages/Account/orgHome.js').href)
const { orgTodos } = await import(here('src/pages/Account/todoRules.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const TODAY = '2026-12-13'
const record = (id, over) => ({ id, member_id: 1, member_name: 'Ana Cruz', name: 'Rice (Rc222)', group: 'Rice', status: 'Planted', expected: '2027-01-20', ...over })
const records = [
  record(1),
  record(2, { member_id: 2, expected: '2026-12-14' }),
  record(3, { group: 'Corn', expected: '2026-12-28', status: 'Near Harvest' }),
  record(4, { expected: '2026-12-01' }),                       // past its date
  record(5, { expected: null }),
  record(6, { status: 'Harvested' }),
  record(7, { status: 'Harvested', group: 'Corn' }),
  record(8, { status: 'Total Loss' }),
]
const counts = (states) => states.map((s) => [s.key, s.count])

eq(counts(recordStates(records, TODAY)), [['growing', 3], ['due', 2], ['harvested', 2], ['lost', 1]], 'every record is in one state only')
eq(recordStates(records, TODAY).reduce((sum, s) => sum + s.count, 0), records.length, 'the states add up to all the records')
eq(counts(recordStates([record(9, { status: 'Stocked' }), record(10, { status: 'Late', expected: '2026-12-01' })], TODAY)), [['growing', 1], ['due', 1], ['harvested', 0], ['lost', 0]], 'ponds and cages too')
eq(recordStates(null, TODAY), null, 'records that failed to load are unknown, not zero')

eq(cropGroups(records, TODAY).map((g) => [g.group, g.count, counts(g.states).map((s) => s[1])]), [['Rice', 6, [3, 1, 1, 1]], ['Corn', 2, [0, 1, 1, 0]]], 'the most planted crop first')
eq(cropGroups(null, TODAY), [], 'nothing to group')

const next = nextHarvests(records, TODAY, 3)
eq(next.shown.map((r) => [r.id, r.when, r.late]), [[4, '12 days past', true], [2, 'Tomorrow', false], [3, 'In 15 days', false]], 'what is late first, then the nearest')
eq(next.more, 1, 'the rest are counted; a record with no date is not listed')
eq(nextHarvests(null, TODAY), { shown: [], more: 0 }, 'nothing to list')
eq(['2026-12-13', '2026-12-12', '2026-12-14', '2027-01-13'].map((d) => whenText(d, TODAY)), ['Today', '1 day past', 'Tomorrow', 'In 31 days'], 'days in words')

eq(seasonLine('orgFarm', records), '5 crops in the field for 2 members.', 'the banner line')
eq(seasonLine('orgFish', [record(1, { status: 'Stocked' })]), '1 fish stock in the water for 1 member.', 'one of each')
eq(seasonLine('orgFarm', [record(6, { status: 'Harvested' })]), 'No crops in the field right now.', 'all finished')
eq(seasonLine('orgFish', []), 'No fish stocks in the water right now.', 'none at all')
eq(seasonLine('orgFarm', null), null, 'unknown says nothing')

const members = [{ is_active: true }, { is_active: true }, { is_active: false }]
const loans = [{ status: 'BORROWED' }, { status: 'REQUESTED' }, { status: 'RETURNED' }, { status: 'RETURN_PENDING' }]
const facts = orgFacts('orgFarm', { members, loans, totals: { assistance: 7, equipment_units: 4, disasters: 3 } })
eq(facts.map((f) => [f.label, f.value, f.note, f.to]), [
  ['Active members', 2, null, '/my-organization'],
  ['Assistance received', 7, null, '/crop-assistance'],
  ['Equipment units', 4, '2 on loan', '/my-organization?tab=equipment'],
  ['Disasters recorded', 3, null, '/disaster'],
], 'the organization in figures, each opening its page')
eq(orgFacts('orgFish', { members: null, loans: null, totals: null }).map((f) => [f.value, f.note]), [[null, null], [null, null], [null, null], [null, null]], 'failed parts are unknown')
eq(orgFacts('orgFish', { members, loans: [], totals: { assistance: 0, equipment_units: 0, disasters: 0 } }).map((f) => f.to)[1], '/fisheries-assistance', "a fisherfolk organization's assistance")

// a crop due for harvest is something to do today
const brief = (t) => [t.tone, t.title, t.actions[0].label, t.actions[0].to]
eq(orgTodos({ loans: [], records }, { today: TODAY }).map(brief), [['amber', '2 crops are due for harvest', 'View crops', '/member-monitoring']], 'crops due')
eq(orgTodos({ loans: [], records: [record(3, { status: 'Near Harvest' })] }, { kind: 'orgFish', today: TODAY }).map(brief), [['amber', '1 fish stock is due for harvest', 'View stocks', '/member-monitoring']], 'a fish stock due')
eq(orgTodos({ loans: [], records: [record(1)] }, { today: TODAY }), [], 'nothing due')
eq(orgTodos({ loans: null, records: null }, { today: TODAY }), [], 'what failed adds nothing')

const home = read('src/pages/Account/AccountHome.jsx')
ok(home.includes('OrgBanner') && home.includes('<OrgHome '), 'Home draws the organization parts')
const screen = read('src/pages/Account/OrgHome.jsx') + read('src/pages/Account/HomeParts.jsx')
for (const link of ['/member-forecast', '/member-records', '/my-organization?open=log', '/my-organization?open=add', '/disaster?report=1']) ok(screen.includes(link), `links to ${link}`)
ok(!/text-\[(9|10|11|12)(\.\d+)?px\]/.test(screen), 'no text is under 13px')
ok(screen.includes("item.value === null ? '—'"), 'an unknown figure is a dash')
ok(existsSync(here('src/pages/Account/HomeScene.jsx')) && read('src/pages/Account/HomeScene.jsx').includes('aria-hidden="true"'), 'the picture is decoration')
const membersPage = read('src/pages/Account/MyMembersPage.jsx')
ok(membersPage.includes("searchParams.get('open')") && membersPage.includes('setSearchParams({}, { replace: true })'), "Home's buttons open the window on the Members page; closing uses the link up")

console.log(`orgHome: ${n} checks passed`)
