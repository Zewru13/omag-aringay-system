// The Help page's Search help: the best matches come first (a title before a button's explanation before a question's answer), each result says
// where the words were found, and the topic it opens shows them: the questions that match are open, the numbered rows that match are marked.
// No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const help = await import(here('src/pages/Help/helpTopics.js').href)
const SCREENS = (await import(here('src/pages/Manual/manualScreens.js').href)).default

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const admin = help.groupsFor('admin')
const farmer = help.groupsFor('farmer')
const hits = (query, groups = admin) => help.searchTopics(groups, query)

// ── the best match first, not the menu's order
eq(hits('Backup')[0].key, 'admin.backup', 'a title that holds the word comes first')
ok(hits('Backup').length > 1 && hits('Backup').some((h) => h.key === 'admin.audit-log'), 'the other topics that mention it follow')
const ranks = hits('feeding').map((h) => h.rank)
eq(ranks, [...ranks].sort((a, b) => a - b), 'results are in order of how close the match is')
const titleHits = hits('Aquaculture Monitoring').filter((h) => h.rank === 0).map((h) => h.key)
ok(titleHits.includes('admin.aquaculture-monitoring') && hits('Aquaculture Monitoring')[0].rank === 0, 'a title match ranks 0')
// topics of the same rank keep the menu's order
const same = hits('password').filter((h) => h.rank === hits('password')[0].rank).map((h) => h.key)
const menu = help.flatTopics(admin).map((t) => t.key)
eq(same, [...same].sort((a, b) => menu.indexOf(a) - menu.indexOf(b)), 'the menu\'s order inside a rank')

// ── what each result says about where the words were found
for (const h of hits('feeding stages')) ok(typeof h.hint === 'string', `${h.key}: has a hint`)
const asked = hits('How does the Feeding Log choose the feed').find((h) => h.key === 'admin.questions')
ok(asked && asked.hint.includes('How does the Feeding Log choose the feed'), 'a question is named in full')
const pictured = hits('Save Feed Type').find((h) => h.key === 'admin.aquaculture-monitoring')
ok(pictured && /Save Feed Type/.test(pictured.hint) && pictured.rank === 3, 'a button or field is named')
const tab = hits('Feeding Order').find((h) => h.key === 'admin.fisheries-settings')
ok(tab && tab.picture === 1, 'it opens on the picture whose row holds the words, not on the one that only mentions them')
eq(hits('Backup')[0].hint, '', 'a title match needs no hint')
ok(hits('zzzz-nothing').length === 0 && hits('   ').length === 0 && hits('').length === 0, 'nothing for nothing')

// ── the questions that match are the ones to open
const ids = help.matchedQuestions('admin', 'feeding log choose feed')
ok(ids.size >= 1, 'the question about the Feeding Log is a match')
eq(help.matchedQuestions('admin', 'zzzz-nothing').size, 0, 'no match, none open')
eq(help.matchedQuestions('admin', '   ').size, 0, 'nothing typed, none open')
const { questionsFor } = await import(here('src/pages/Manual/manualFaq.js').href)
ok(help.matchedQuestions('farmer', questionsFor('farmer')[0].items[0].q).size >= 1, "a farmer's question is found too")
ok([...ids].every((id) => /^faq-\d+-\d+$/.test(id)), 'the ids are the ones the questions are given on the page')

// ── the numbered rows that match are the ones to mark
const settings = SCREENS['admin-feed-types-settings']
const rows = help.matchedLegend(settings, 'Feeding Order')
ok(rows.size >= 1 && rows.has(settings.legend.find((r) => /Feeding Order/.test(r.label)).n), 'the row about Feeding Order is marked')
eq(help.matchedLegend(settings, 'zzzz-nothing').size, 0, 'none for no match')
eq(help.matchedLegend(settings, '').size, 0, 'none when nothing is typed')

// ── a Focal Person's Help has no picture of what only an Admin can do
const focalScreens = help.flatTopics(help.groupsFor('focal')).flatMap((t) => t.screens || [])
ok(!focalScreens.includes('admin-add-feed-type-option'), 'no Add Feed Type window picture for a Focal Person')
ok(help.flatTopics(admin).flatMap((t) => t.screens || []).includes('admin-add-feed-type-option'), 'but the Admin has it')

// ── the screens
const page = read('src/pages/Help/HelpPage.jsx')
const list = read('src/pages/Help/HelpTopicList.jsx')
const view = read('src/pages/Help/HelpTopicView.jsx')
ok(page.includes("useState('')") && page.includes('query={query}') && page.includes('onQuery={setQuery}'), 'the page keeps what was typed and gives it to the list and the topic')
ok(list.includes('hit.hint') && list.includes('query') && list.includes('onQuery'), 'the list is controlled by the page and shows each hint')
ok(view.includes('matchedQuestions(') && view.includes('matchedLegend('), 'the topic opens the matching questions and marks the matching rows')
ok(view.includes('scrollIntoView'), 'the first matching question is scrolled to')
ok(list.includes('role="status"') && list.includes('found'), 'the count of results is announced')

console.log(`helpSearch: ${n} checks passed`)
