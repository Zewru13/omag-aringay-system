// A disaster is only recorded: no screen offers a recovery or a remedy, or shows a disaster as Active or Recovered. Total loss stays.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

let n = 0
const ok = (value, label) => { assert.ok(value, label); n++ }
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const src = fileURLToPath(new URL('../src', import.meta.url))
const read = (file) => fs.readFileSync(path.join(src, file), 'utf8').replaceAll(String.fromCharCode(13), '')
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]))

// ── nothing on any screen recovers or remedies a disaster (the Citizen label file is older text, not a screen)
const offenders = walk(src)
  .filter((f) => /\.(js|jsx)$/.test(f) && !/Citizen[\\/]labels\.js$/.test(f))
  .filter((f) => /Mark(ed)? [Rr]ecovered|disasters\/[^'"`]*resolve|recovery_note|can_recover|has_recovered|disasterRecovery|not yet recovered|Ongoing disasters|open_disasters|active_disasters/
    .test(fs.readFileSync(f, 'utf8')))
  .map((f) => path.relative(src, f).replaceAll('\\', '/'))
eq(offenders, [], 'files that still recover or remedy a disaster')

ok(!fs.existsSync(path.join(src, 'pages/Monitoring/disasterRecovery.js')), 'the recovery helper is gone')

// ── the office list: no Active / Recovered filter, a Total Loss column instead of Status
const admin = read('pages/Monitoring/AdminDisasterPage.jsx')
ok(!/aria-label="Status"/.test(admin) && !/Active|Recovered/.test(admin), 'no status filter or status words')
eq((admin.match(/\{ key: 'loss_cell', label: 'Total Loss' \}/g) || []).length, 2, 'both tables show Total Loss')
ok(!read('pages/Reports/DisasterReportTab.jsx').includes('filters.status'), 'the disaster reports have no status filter')

// ── people are grouped with their total losses counted
const { groupDisasterRows } = await import(new URL('../src/pages/Monitoring/disasterGroups.js', import.meta.url).href)
const groups = groupDisasterRows([{ id: 1, farmer_id: 7, farmer_name: 'Ana', is_total_loss: true }, { id: 2, farmer_id: 7, farmer_name: 'Ana' }],
  { idKey: 'farmer_id', nameKey: 'farmer_name', barangayKey: 'b' })
eq([groups[0].total, groups[0].totalLosses, groups[0].summary], [2, 1, '1 total loss'], 'a group of two, one total loss')
eq(groupDisasterRows([{ id: 3, farmer_id: 8, farmer_name: 'Ben' }], { idKey: 'farmer_id', nameKey: 'farmer_name', barangayKey: 'b' })[0].summary, '', 'no total loss, nothing to say')

// ── one mark on a crop or pond that has a disaster on record
const mark = read('components/UI/DisasterIndicator.jsx')
ok(!mark.includes('hasRecoveredDisaster') && mark.includes('recorded'), 'one mark: disasters recorded')

console.log(`disasterRecordOnly: ${n} checks passed`)
