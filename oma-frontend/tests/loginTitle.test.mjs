import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitSystemTitle } from '../src/pages/Login/loginTitle.js'
import { SYSTEM_TITLE_READABLE } from '../src/constants/appInfo.js'

test('the sign-in title is the system title, cut in two tiers with nothing lost', () => {
  const { main, rest, lines } = splitSystemTitle(SYSTEM_TITLE_READABLE)
  assert.equal(main, 'Integrated Agricultural Monitoring Management System')
  assert.equal(rest, 'for the Office of Municipal Agriculturist of Aringay, La Union')
  assert.equal(`${main} ${rest}`, SYSTEM_TITLE_READABLE)
  assert.equal(lines.join(' '), main)
})

test('the big name is set on two lines that are close in length, never ending on a lone word', () => {
  const { lines } = splitSystemTitle(SYSTEM_TITLE_READABLE)
  assert.deepEqual(lines, ['Integrated Agricultural', 'Monitoring Management System'])
})

test('a title without "for the" stays whole, with no second tier', () => {
  const { main, rest, lines } = splitSystemTitle('Farm Records System')
  assert.equal(main, 'Farm Records System')
  assert.equal(rest, '')
  assert.equal(lines.join(' '), main)
})
