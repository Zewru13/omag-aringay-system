import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The Admin and Focal Person profile ("My Profile"): the avatar, name and role with a plain pencil button, then one plain table of the account's
// details. A line of warning shows only when something needs doing.
let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const { profileRows, profileWarnings, roleLabel } = await import(new URL('../src/pages/Profile/staffProfile.js', import.meta.url).href)

eq(roleLabel('ADMIN'), 'Admin', 'the Admin')
eq(roleLabel('EVALUATOR'), 'Focal Person', 'the Focal Person')

const date = (value) => `on ${value}`
const focal = {
  role: 'EVALUATOR', email: 'a@x.test', username: 'a@x.test', contact_number: '09171234567', barangays: ['Basca', 'Manga'], date_joined: '2026-12-12',
}
eq(profileRows(focal, date).map((r) => [r.label, r.value]), [
  ['Email', 'a@x.test'], ['Contact number', '09171234567'], ['Monitoring', 'Not set yet. Ask the Admin to set it.'], ['Assigned barangays', 'Basca, Manga'], ['Date joined', 'on 2026-12-12'],
], 'a Focal Person: the username is not repeated when it is the email')
eq(profileRows({ ...focal, username: 'ana' }, date).map((r) => r.label), ['Email', 'Username', 'Contact number', 'Monitoring', 'Assigned barangays', 'Date joined'],
  'a username of their own is shown')
eq(profileRows({ ...focal, barangays: [] }, date).find((r) => r.key === 'barangays').value, 'None yet. Ask the Admin to assign them.', 'none assigned')
const admin = profileRows({ role: 'ADMIN', email: 'b@x.test', username: 'b@x.test' }, date)
eq(admin.map((r) => [r.label, r.value]), [['Email', 'b@x.test'], ['Contact number', ''], ['Date joined', '']], 'the Admin has no barangays row; blanks stay blank')

eq(profileWarnings({ is_email_verified: true, must_change_password: false }), [], 'nothing to do: no warning')
eq(profileWarnings({ is_email_verified: false, must_change_password: true }), [
  'Your email address is not verified yet. Open the link sent to it.', 'Change your password with the pencil button.',
], 'what needs doing, in plain words')
eq(profileWarnings(null), [], 'nothing loaded: no warning')

const page = read('src/pages/Profile/ProfilePage.jsx')
const view = page.split('{isEditOpen')[0]
ok(/<AvatarBox/.test(view) && /avatarKeyForUser\(profile\)/.test(view), 'the avatar of the kind of account')
const button = view.match(/<Button icon=\{Pencil\}.*?>Edit profile<\/Button>/)?.[0] || ''
ok(button.includes('variant="ghost" iconOnly'), 'a plain pencil (no square drawn around it), see-through, still named Edit profile')
ok(button.includes('hover:!bg-transparent') && button.includes('focus-visible:!ring-0') && button.includes('focus-visible:!ring-offset-0'), 'no circle when pointed at or after a click')
ok(button.includes('focus-visible:[&>svg]:scale-125'), 'a keyboard user still sees where they are: the pencil grows')
ok(/profileRows\(profile, formatDate\)/.test(view) && /<dl/.test(view), 'the details are one table')
ok(/profileWarnings\(profile\)/.test(view), 'warnings only when there are any')
ok(!/ProfileHero|InfoCard|Account Status|Role & Access|title="Contact"/.test(page), 'no banner and no cards')
ok(!/handlePickPhoto|handlePhotoChange|\/accounts\/me\/photo\//.test(page), 'no photo upload')
ok(/title="Edit Profile"/.test(page) && /Change Password/.test(page), 'the edit window and its password section stay')

console.log(`staffProfile: ${n} checks passed`)
