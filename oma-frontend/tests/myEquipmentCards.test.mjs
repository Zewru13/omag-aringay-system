import assert from 'node:assert/strict'
import fs from 'node:fs'

// Borrow equipment of a farmer or fisherfolk: what can be borrowed, then their own loans, as the same cards as their other pages.
const { availableCards, loanCards, LOAN_SECTIONS } = await import(new URL('../src/pages/Equipment/myEquipment.js', import.meta.url).href)
let n = 0
const eq = (a, e, label) => { assert.deepEqual(a, e, `${label}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(e)}`); n++ }
const ok = (v, label) => { assert.ok(v, label); n++ }
const groups = [{
  organization: { id: 3, name: 'Demo Coop' },
  equipment: [{ id: 1, equipment_name: 'Other — Demo Tractor', available: 1, remarks: '' }, { id: 2, equipment_name: 'Sprayer', available: 2, remarks: 'Blue' }, { id: 4, equipment_name: 'Sprayer', available: 1, remarks: '' }],
  loans: [
    { id: 8, equipment_name: 'Sprayer', quantity: 2, status: 'RETURNED', returned_at: '2026-12-01T03:00:00Z' },
    { id: 9, equipment_name: 'Other — Demo Tractor', quantity: 1, status: 'BORROWED', due_date: '2027-01-05', borrowed_at: null, overdue: false },
    { id: 10, equipment_name: 'Sprayer', quantity: 1, status: 'REJECTED', reject_reason: 'In repair' },
  ],
}]
const free = availableCards(groups)
eq(free.map((r) => [r.card.name, r.card.meta, r.card.facts]), [['Demo Tractor', '1 available', [['From', 'Demo Coop']]], ['Sprayer', '3 available', [['From', 'Demo Coop'], ['Remarks', 'Blue']]]], 'one card for each kind, whatever its batches')
eq(free[1].lines.map((l) => l.id), [2, 4], 'the batches stay behind it')
const loans = loanCards(groups)
eq(loans.map((r) => [r.id, r.card.name, r.card.meta]), [[8, 'Sprayer', '2 units'], [9, 'Demo Tractor', '1 unit'], [10, 'Sprayer', '1 unit']], 'units in words')
eq(loans[1].card.facts, [['Return by', 'Jan 5, 2027'], ['From', 'Demo Coop']], 'only the dates it has')
eq(loans[2].card.facts, [['Reason', 'In repair'], ['From', 'Demo Coop']], 'why it was refused')
eq(LOAN_SECTIONS.map((s) => loans.filter(s.match).map((r) => r.id)), [[9], [8, 10]], 'what is open first, then the past ones')
const page = fs.readFileSync(new URL('../src/pages/Equipment/MyEquipmentPage.jsx', import.meta.url), 'utf8')
ok(page.includes('<AccountPage') && page.includes('<RecordList') && page.includes('<LoadFailed') === false, 'the same page parts as their other pages')
ok(!page.includes('OrgCompactList') && !page.includes('uppercase'), 'not the old list')
console.log(`myEquipmentCards: ${n} checks passed`)
