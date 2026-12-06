// A citizen's temporary password is shown to the staff member once AND emailed to the citizen: the Set Up Account dialog and the Help say so
// (they used to say it is never emailed). No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replaceAll(String.fromCharCode(13), '')
let n = 0
const ok = (value, label) => { assert.ok(value, label); n++ }

const dialog = read('src/components/ActivateCitizenAccountButton.jsx')
ok(!/It is never emailed/.test(dialog), 'the dialog no longer says the password is never emailed')
ok(dialog.includes('also emailed to the address below'), 'it says the password is also emailed')
ok(dialog.includes('We emailed that address the password and the sign-in details') && dialog.includes('The email could not be sent, so read the address and the password to them'), 'and what to do when the email was or was not sent')
ok(dialog.includes('Account is now active and the password was emailed') && dialog.includes('Password regenerated and emailed'), 'the result says it was emailed')

const help = read('src/pages/Help/helpContent.js')
ok(help.includes('How do I set up a login for a farmer, fisherfolk or cooperative, and what is the temporary password?'), 'Help answers how a login is set up')
ok(help.includes('a simple word and five numbers') && help.includes('also emailed to that address'), 'and says what the password looks like and that it is emailed')
ok(help.includes('are written in Tagalog; staff accounts get them in English'), 'Help says the citizen emails are in Tagalog')
ok(!/Bangus#|\[#@!\$%\]/.test(help), 'no old-style password example')

console.log(`citizenPasswordEmail: ${n} checks passed`)
