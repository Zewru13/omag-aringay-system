# Focal Persons by barangay and sector: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each Focal Person gets barangays plus a sector (Farmers, Fisherfolk, Both), with one holder per barangay per sector, enforced by the server.

**Architecture:** One new column on the account. A small rules module decides who holds what and is checked under a row lock on every path that can
create a holder. The sector limit extends the existing barangay rule (`core/barangay_scope.py`, `core/barangay_gate.py`), so it applies in one place.

**Tech Stack:** Django 5.2 + DRF, React 19 / Vite, node `--test`.

**Spec:** `docs/superpowers/specs/2026-12-13-focal-sector-assignment-design.md`

## Global Constraints
- Sector values: `'FARMERS'`, `'FISHERFOLK'`, `'BOTH'`, `''` (not set, existing accounts only).
- A Focal Person may hold any number of barangays. Never add a cap.
- Messages, verbatim: `Choose at least one barangay.` / `Choose Farmers, Fisherfolk or Both.` /
  `{barangay} is already assigned to {name} for {Farmers|Fisherfolk}.` / `That is outside your assigned sector.`
- No existing barangay assignment is changed by code or SQL. No sector is guessed.
- Sector limits apply only while `FOCAL_SCOPE_ENABLED` is on. The no-duplicates rule applies always.
- Tests run on the throwaway MariaDB only, with `EMAIL_HOST_USER=` and `EMAIL_HOST_PASSWORD=` blank. Never the live database.
- Commits, pushes, pull requests and merges happen once per pull request, and only after the owner's yes (this replaces per-task commits).
- Live SQL is shown first and run only after a separate yes, **before** pull request 1 is merged.
- Green-and-white design as on the other forms. Manual pictures are not retaken. `package-lock.json` is not committed.
- Server test command (from `oma_aringay/`): `PYTHONPATH="$SP" python manage.py test <modules> --settings=mysqlplain --noinput`.

## Review Focus
1. A new account that has not clicked its e-mail link yet holds its barangays; a second account cannot take them.
2. A deactivated account cannot get back into taken barangays through its old link, "resend e-mail" or a password reset by the Admin.
3. Saving only a phone number on an existing account with no sector asks for the sector and keeps the typed changes.
4. A one-sector person opens Dashboard, Disaster, Reports and Citizen Accounts: own data shows, nothing errors.
5. A draft saved in the Add User window before this release (no sector in it) opens without breaking.

---

## Pull request 1: sector field, picker, no duplicates (branch `focal-sector-1`)

### Task 1: The column and the rules
**Files:** Modify `oma_aringay/accounts/models.py`; create `accounts/migrations/0018_user_monitoring_sector.py`, `accounts/focal_assignments.py`,
`accounts/test_focal_assignments.py`.

**Interfaces (produces):**
- `User.monitoring_sector = CharField(max_length=12, blank=True, default='', choices=FARMERS/FISHERFOLK/BOTH)`
- `focal_assignments.PLACES = {'FARMERS': ('FARMERS',), 'FISHERFOLK': ('FISHERFOLK',), 'BOTH': ('FARMERS', 'FISHERFOLK'), '': ()}`
- `holding(exclude_id=None) -> QuerySet[User]`: role EVALUATOR and (`is_active` or (not `is_email_verified` and token not null))
- `clashes(barangays, sector, exclude_id=None) -> list[str]` (the message above, in barangay order)
- `check_free(barangays, sector, exclude_id=None)`: inside a transaction, locks every Admin and Focal Person row (ordered by pk), then raises
  `serializers.ValidationError({'barangays': clashes})`

- [ ] Tests, then watch them fail: `test_farmers_and_fisherfolk_people_may_share_a_barangay`, `test_both_takes_both_places`,
  `test_one_person_may_hold_many_barangays`, `test_a_waiting_account_holds_and_a_deactivated_one_does_not`,
  `test_an_account_with_no_sector_holds_nothing`, `test_a_persons_own_places_are_not_a_clash`
- [ ] Implement; tests pass.

### Task 2: Every path that can make a holder
**Files:** Modify `accounts/serializers.py`, `accounts/views.py`; test `accounts/test_focal_assignment_accounts.py`.
**Consumes:** Task 1.

- [ ] Tests first:
  - `test_adding_a_focal_person_needs_a_barangay_and_a_sector` (400, both messages)
  - `test_a_taken_barangay_is_refused_and_no_account_is_made` (400; user count unchanged)
  - `test_two_saves_at_once_give_one_success` (`TransactionTestCase`, two threads: statuses sorted == `[201, 400]`)
  - `test_editing_keeps_own_barangays_and_releasing_frees_them`
  - `test_saving_an_account_with_no_sector_asks_for_it`
  - `test_deactivating_asks_nothing_frees_places_and_cancels_the_link`
  - `test_a_waiting_account_can_be_edited_and_deactivated`
  - `test_reactivating_into_taken_places_is_refused` (400 `detail`, stays deactivated)
  - `test_a_deactivated_account_cannot_come_back_by_resend_or_old_link`
  - `test_admin_password_reset_of_a_deactivated_account_checks_places`
  - `test_becoming_admin_clears_barangays_and_sector`
- [ ] Implement: `UserCreateSerializer`/`UserUpdateSerializer` gain `monitoring_sector`; required fields when the result is an active or waiting
  Focal Person; `check_free` inside the same transaction as the save; `is_active: false` in a PATCH means deactivate (clears the token);
  `UserUpdateView` accepts a waiting account; reactivate, resend and Admin password reset apply the same rule.

### Task 3: What the screen asks the server
**Files:** Modify `accounts/views.py`, `urls.py`, `serializers.py`, `core/scope_catalog.py`; test `accounts/test_focal_assignment_list.py`.

**Produces:** `GET /api/accounts/focal-assignments/?exclude=<id>` (Admin only):
```json
{"barangays": [{"name": "Samara", "farmers": null, "fisherfolk": "Grace", "unset": ["Diana"]}],
 "without_sector": [{"id": 7, "full_name": "Diana"}], "shared": [{"name": "Samara", "people": ["Diana", "Grace"]}]}
```
`barangays` lists all 24 in list order. `UserListSerializer` and `UserSerializer` add `monitoring_sector`.

- [ ] Tests: `test_lists_every_barangay_with_its_holders`, `test_excluded_person_is_not_a_holder`, `test_admin_only` (403 for a Focal Person)
- [ ] Implement; catalog entry is `ADMIN`; tests pass.

### Task 4: The form
**Files:** Modify `pages/Users/focalBarangays.js`, `UserFormSections.jsx`, `CreateUserModal.jsx`, `EditUserModal.jsx`, `userForm.js`,
`UserManagementPage.jsx` (all under `oma-frontend/src/`); create `pages/Users/BarangayPicker.jsx`; test `oma-frontend/tests/focalAssignment.test.mjs`.

**Produces:**
- `SECTOR_OPTIONS` (Farmers, Fisherfolk, Both Farmers and Fisherfolk)
- `takenBy(assignments, barangay, sector) -> string` (holder name, or `''`); `unsetHolders(assignments, barangay) -> string[]`
- `validateUserForm` also returns `errors.sector` / `errors.barangays` for a Focal Person
- `<BarangayPicker chosen sector assignments onOpen onChange />`: searchable list, chips with a remove button, disabled rows labelled
  `Assigned to <name>`, `Also: <name> (sector not set)` not disabled, red chip for a chosen barangay that is taken; disabled until a sector is chosen

- [ ] Tests for the helpers and that the window loads `focal-assignments` on every open of the list; watch them fail.
- [ ] Implement: sector field above the picker; Edit shows the Status row for waiting accounts as "Waiting to activate / Deactivated" and sends
  `is_active` only when changed; row menu offers Edit for waiting accounts; list shows the sector; notice for `without_sector` and `shared`.
- [ ] `npm test`, `npm run build`, eslint on changed files: clean.

### Task 5: Check and hand over
- [ ] Help text for Add New User (`pages/Help/helpContent.js`).
- [ ] Browser on the throwaway site, computer and phone: add, edit, remove, a taken barangay, two Admin tabs.
- [ ] Full server suite: only the 7 errors that already happen on this PC.
- [ ] Show the live SQL: add `accounts_user.monitoring_sector varchar(12) not null default ''` (default kept, so the running old code can still add
  users) and the `django_migrations` row. Run after a yes, verify, then ask to commit, push and merge.

## Pull request 2: the sector limit on the server (branch `focal-sector-2`)

### Task 6: Records
**Files:** Modify `core/barangay_scope.py`; test `core/test_barangay_scope.py`.
**Produces:** `sector_of(user) -> None | 'FARMERS' | 'FISHERFOLK'` (None for Admin, citizens, Both, not set, switch off);
`SECTOR_OF: dict[str, str]` with every key of `PATHS`; `scoped()` returns `none()` for the other sector.

- [ ] Tests: `test_every_record_kind_has_a_sector`, `test_one_sector_sees_nothing_of_the_other`, `test_both_and_not_set_see_both`
- [ ] Implement; tests pass.

### Task 7: Addresses
**Files:** Modify `core/scope_catalog.py`, `core/barangay_gate.py`, `accounts/serializers.py` (`sector_limit`); test `core/test_focal_sector.py`.
**Produces:** `route_sector(route) -> 'FARMERS' | 'FISHERFOLK' | 'ANY'`; the gate raises 403 with the message above; `/accounts/me/` has `sector_limit`.

`ANY` (data is narrowed by Task 6 instead): citizen and cooperative accounts, import batches, change requests, assistance removals,
confirmed-for-members, `production/dashboard*`, `reports/registered/`, `reports/organization-assistance/`.
`FISHERFOLK`: `fisheries/`, `monitoring/aquaculture-*`, `monitoring/fisherfolk-disasters`, `organizations/fisherfolk/`,
`interventions/fisherfolk-*`, the fisheries reports. `FARMERS`: the rest, including `monitoring/farm-visits`.

- [ ] Tests: `test_every_limited_address_has_a_sector`, `test_each_sector_is_refused_the_other_sectors_addresses` (walks all, both ways, including
  create and import), `test_shared_pages_show_only_the_persons_sector` (dashboard, registered report, assistance report, citizen accounts,
  notifications), `test_admin_is_not_limited`
- [ ] Implement; tests pass; extend `core/test_focal_scope_sweep.py` with a one-sector person.
- [ ] Full suite, then ask to commit, push and merge.

## Pull request 3: menus, pages and Help (branch `focal-sector-3`)

### Task 8: Show only the person's sector
**Files:** Create `oma-frontend/src/utils/sectorAccess.js`, `tests/sectorAccess.test.mjs`; modify `components/Layout/Sidebar.jsx` and the staff phone
menu, `components/ProtectedRoute.jsx`, `pages/Dashboard/StaffDashboard.jsx`, `pages/Monitoring/DisasterPage.jsx`, `pages/Reports/ReportsPage.jsx`,
`pages/Users/CitizenAccountsPage.jsx`, `CooperativeAccountsPage.jsx`, `pages/Profile/ProfilePage.jsx`, Help text.
**Produces:** `sectorAllows(sectorLimit, addressOrTabSector) -> boolean`; `menuFor(groups, sectorLimit) -> groups`.

- [ ] Tests: a Farmers person's menu has no fisheries entry and the reverse; no empty group; an Admin's menu is unchanged; the other sector's
  address goes to `/dashboard`.
- [ ] Implement; `npm test`, build, lint clean.
- [ ] Browser on the throwaway site as a Farmers, a Fisherfolk and a Both person, computer and phone.
- [ ] Ask to commit, push and merge. Remind the owner to set each of the six accounts' sector.
