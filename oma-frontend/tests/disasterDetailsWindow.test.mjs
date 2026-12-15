// The Disaster Details window (crop and fisheries logs) must open. A disaster has no status any more (only a submission state for fisheries),
// and a leftover STATUS_TONES pill with no import crashed the whole page when a log was opened.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const src = fs.readFileSync(new URL('../src/pages/Monitoring/DisasterLogDetailsModal.jsx', import.meta.url), 'utf8')

ok(!src.includes('STATUS_TONES'), 'no status pill is drawn from a name this file never imports')
ok(!/doc\.status\b/.test(src), 'a disaster log has no status to show')
ok(src.includes('SUBMISSION_TONES'), 'the fisheries submission state (Submitted / Draft) is still shown')

console.log(`${n} checks passed`)
