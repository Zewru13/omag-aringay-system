// Two messages shown at the same moment (saving a cooperative shows two) must not share an id: the screen would draw them as one and
// dismiss both together.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const { nextToastId } = await import(here('src/utils/toastId.js').href)

const ids = Array.from({ length: 1000 }, () => nextToastId())
assert.equal(new Set(ids).size, 1000, 'a thousand ids in the same moment are all different')
const context = readFileSync(here('src/context/ToastContext.jsx'), 'utf8')
assert.ok(context.includes('const id = nextToastId();'), 'the messages use them')
assert.ok(!context.includes('Date.now()'), 'not the clock')
console.log('toastIds: 3 checks passed')
