// The default avatars: no photo or logo is uploaded any more; every account shows the avatar of its kind, a man's or a
// woman's for a person. Which avatar an account gets, that each one draws, and that the screens use them and no longer upload.
// No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { AVATAR_KEYS, avatarKeyFor, avatarKeyForUser, avatarLabel, avatarMarkup } = await import(here('src/components/Avatar/avatarArt.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

// ── the ten avatars
eq(AVATAR_KEYS, ['admin-m', 'admin-f', 'focal-m', 'focal-f', 'farmer-m', 'farmer-f', 'fisher-m', 'fisher-f', 'coop-farm', 'coop-fish'], 'a man and a woman for each person, a group for each cooperative')
for (const key of AVATAR_KEYS) {
  const svg = avatarMarkup(key, `clip-${key}`)
  ok(svg.includes(`<clipPath id="clip-${key}">`) && svg.includes(`clip-path="url(#clip-${key})"`), `${key}: cropped to its own circle`)
  ok(svg.length > 2500 && !svg.includes('undefined') && !svg.includes('NaN'), `${key}: a full drawing`)
  ok(avatarLabel(key).length > 3, `${key}: has a name`)
}
eq(avatarLabel('farmer-f'), 'Farmer, woman', 'named for screen readers')
eq(avatarMarkup('nonsense', 'c'), avatarMarkup('admin-m', 'c'), 'an unknown key draws the default')

// ── which one an account gets
const cases = [
  [{ role: 'ADMIN', sex: 'Female' }, 'admin-f'], [{ role: 'ADMIN', sex: 'Male' }, 'admin-m'], [{ role: 'ADMIN', sex: '' }, 'admin-m'],
  [{ role: 'EVALUATOR', sex: 'female' }, 'focal-f'], [{ role: 'EVALUATOR' }, 'focal-m'],
  [{ role: 'CITIZEN', linkedRecordType: 'FARMER', sex: 'Female' }, 'farmer-f'], [{ role: 'CITIZEN', linkedRecordType: 'FARMER', sex: 'Male' }, 'farmer-m'],
  [{ role: 'CITIZEN', linkedRecordType: 'FISHERFOLK', sex: 'Female' }, 'fisher-f'], [{ role: 'CITIZEN', linkedRecordType: 'FISHERFOLK' }, 'fisher-m'],
  [{ role: 'CITIZEN', linkedRecordType: 'FARMERS_ORG' }, 'coop-farm'], [{ role: 'CITIZEN', linkedRecordType: 'FISHERFOLK_ORG' }, 'coop-fish'],
  [{ linkedRecordType: 'FARMER', sex: 'Female' }, 'farmer-f'], [{ linkedRecordType: 'FISHERFOLK', sex: 'Male' }, 'fisher-m'],
]
for (const [input, key] of cases) eq(avatarKeyFor(input), key, JSON.stringify(input))
eq(avatarKeyForUser({ role: 'ADMIN', sex: 'Female' }), 'admin-f', 'a staff account: its own Sex')
eq(avatarKeyForUser({ role: 'CITIZEN', linked_record_type: 'FARMER', linked_record: { gender: 'Female' } }), 'farmer-f', 'a farmer: the gender on the record')
eq(avatarKeyForUser({ role: 'CITIZEN', linked_record_type: 'FISHERFOLK_ORG', linked_record: {} }), 'coop-fish', 'a cooperative')
eq(avatarKeyForUser(null), 'farmer-m', 'nobody yet: a default, never an error')

// ── the screens: the avatar everywhere a photo or initials were, and no upload anywhere
const live = {
  navbar: 'src/components/Layout/Navbar.jsx', kit: 'src/components/Profile/ProfileKit.jsx', staff: 'src/pages/Profile/ProfilePage.jsx',
  account: 'src/pages/Account/AccountProfilePage.jsx', chrome: 'src/pages/Citizen/FarmerChrome.jsx', farmer: 'src/pages/Farmers/FarmerProfileParts.jsx',
  fisher: 'src/pages/Fisheries/FisherfolkDetailPage.jsx', org: 'src/pages/Organizations/OrganizationDetailPage.jsx',
}
const src = Object.fromEntries(Object.entries(live).map(([k, p]) => [k, read(p)]))
for (const [k, text] of Object.entries(src)) {
  ok(!/\/accounts\/me\/photo\/|\/profile\/image\/|type="file"|Change photo|Change logo|Upload a new photo/.test(text), `${k}: no photo or logo upload`)
  ok(!/profile_picture_url|logo_url|userInitial/.test(text), `${k}: no photo URL or initials`)
}
ok(src.navbar.includes('<RoleAvatar avatarKey={avatarKeyForUser(user)}'), 'the top bar shows the account\'s avatar')
ok(src.chrome.includes('avatarKeyForUser(user)'), 'so does the phone header')
ok(src.kit.includes('export function AvatarBox({ avatarKey })') && src.kit.includes('<RoleAvatar'), 'the profile hero draws the avatar')
ok(src.staff.includes('avatarKeyForUser(profile)'), 'the staff My Profile')
ok(src.account.includes('avatarKeyForUser(user)'), 'the farmer, fisherfolk and cooperative My Profile')
ok(src.farmer.includes("linkedRecordType: 'FARMER', sex: farmer.gender"), 'a farmer\'s profile, by the farmer\'s gender')
ok(src.fisher.includes("linkedRecordType: 'FISHERFOLK', sex: fisherfolk.gender"), 'a fisherfolk\'s profile, by the fisherfolk\'s gender')
ok(src.org.includes('"coop-fish" : "coop-farm"'), 'a cooperative\'s profile')

// ── User Management: the Sex of a staff account
const form = read('src/pages/Users/UserFormSections.jsx')
ok(form.includes('label="Sex"') && form.includes('value="Female"') && form.includes('value="Male"') && form.includes('{!accountType && ('), 'staff forms ask the Sex; citizen accounts do not (theirs is on the record)')
ok(read('src/pages/Users/CreateUserModal.jsx').includes('        sex,\n'), 'Add User sends it')
ok(read('src/pages/Users/EditUserModal.jsx').includes('{ role, is_active: isActive, sex }'), 'Edit User sends it for staff only')

console.log(`roleAvatars: ${n} checks passed`)
