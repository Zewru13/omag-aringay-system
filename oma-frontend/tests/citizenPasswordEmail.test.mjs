// A citizen's temporary password is shown to the staff member once AND emailed to the citizen: the Set Up Account dialog and the Help say so
// (they used to say it is never emailed). No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replaceAll(String.fromCharCode(13), '')
let n = 0
const ok = (value, label) => { assert.ok(value, label); n++ }

const dialog = read('src/components/ActivateCitizenAccountButton.jsx')
ok(!/It is never emailed/.test(dialog), 'the dialog no longer says the password is never emailed')
ok(!dialog.includes('Read it aloud to them as well'), 'the old read-it-aloud sentence is gone')
ok(dialog.includes('We emailed that address the password and the sign-in details') && dialog.includes('The email could not be sent, so read the address and the password to them'), 'and what to do when the email was or was not sent')
ok(dialog.includes('Account is now active and the password was emailed') && dialog.includes('Password regenerated and emailed'), 'the result says it was emailed')

// closing the window without copying the password loses nothing: the key button shows the same password again until the first sign-in
ok(/const openModal = \(\) => \{[\s\S]*?readPasswordReveal\(accountId, citizenAccount\.last_login\)[\s\S]*?setResult\(\{ generated_password: stored\.password \}\)/.test(dialog), 'opening the window shows the saved password again')
ok(dialog.includes('Make a new password') && dialog.includes('clearPasswordReveal(accountId)'), 'and a way to set it aside for a new one')
ok(!dialog.includes('useEffect'), 'the saved password does not open the window by itself, so Done closes it')
const reveal = read('src/utils/passwordReveal.js')
ok(reveal.includes('3 * 24 * 60 * 60 * 1000') && reveal.includes('if (lastLogin)'), 'it is kept for the 3 days of the setup, and ends at the first sign-in')

const help = read('src/pages/Help/helpContent.js')
ok(help.includes('How do I set up a login for a farmer, fisherfolk or organization, and what is the temporary password?'), 'Help answers how a login is set up')
ok(help.includes('a simple word and five numbers') && help.includes('also emailed to that address'), 'and says what the password looks like and that it is emailed')
ok(help.includes('are written in Tagalog; staff accounts get them in English'), 'Help says the citizen emails are in Tagalog')
ok(!/Bangus#|\[#@!\$%\]/.test(help), 'no old-style password example')

console.log(`citizenPasswordEmail: ${n} checks passed`)
