# Focal Persons by barangay and sector

**Why.** Separate Focal Persons look after farmers and fisherfolk, and they can share a barangay. Each must see and work on only their own
sector in their own barangays, and two people must never hold the same sector of the same barangay.

Builds on `2026-12-07-focal-barangay-scope-design.md` (barangay limit, already merged). It replaces that design's rule "a barangay may be ticked
for two people".

## Rules (approved by the owner: "Option A")
- A Focal Person has a **Monitoring Assignment**: Farmers, Fisherfolk, or Both.
- A Focal Person can hold **any number of barangays**. The limit is one person per barangay per sector, never one barangay per person.
- A barangay has at most one Farmers and at most one Fisherfolk Focal Person. Both takes both places.
- Focal Persons who are **active, or still waiting to activate by e-mail**, hold places (a new account is inactive until the e-mail link is
  clicked, so counting only active ones would let two new accounts take the same barangay). Removing a barangay, changing the sector,
  deactivating or changing the role frees them. So that a waiting account's places can be released, the Admin can edit or deactivate it, which
  today is not possible; deactivating also cancels its activation link.
- When the Admin adds or edits a Focal Person, at least one barangay and the sector are required. Deactivating alone asks for nothing.
- Reactivating an account whose places were taken meanwhile is refused, naming who holds them. Reactivating one that never activated sends a
  new link and password, and it waits again (its old link stays dead).
- The user list hides waiting accounts by default, so the notice on User Management names the ones holding barangays.
- The Admin is never limited. There is no separate Staff role: "Staff" means the Focal Person.
- Nobody's assigned barangays are changed by the release.

## Existing accounts (no sector yet) - my call, please check
The six have no sector and none is guessed. Until the Admin sets one, an account:
- keeps working as today (both sectors, in its barangays);
- holds no place, so its barangays stay selectable for others, marked "Also: <name> (sector not set)".
Setting its sector then checks for clashes like any save. User Management shows a notice listing who still needs a sector and which barangays are
held by more than one person.

## Screens
- Add User and Edit User: Monitoring Assignment first, then **Assigned Barangay/s**: a searchable dropdown; chosen ones show as chips that can be
  removed. A taken barangay is disabled and says "Assigned to <name>". The list is asked afresh each time it is opened. A person's own barangays
  stay selectable. If changing the sector makes a chosen barangay taken, its chip turns red and saving is refused until it is removed.
- The user list shows the sector with the barangays.
- A Focal Person's menu shows only their sector.

## What each sector reaches (inside its own barangays)
| Farmers | Fisherfolk |
|---|---|
| Farmers, Farmers Cooperatives | Fisherfolk, Fisherfolk Cooperatives |
| Crop Records, Crop Monitoring, Crop Forecasting | Aquaculture Records, Aquaculture and Capture Monitoring, Fisheries Forecasting |
| Crop disasters, Crop Assistance | Fisheries disasters, Fisheries Assistance |

Dashboard, Citizen Accounts, Cooperative Accounts, Reports, exports and notifications show only the Focal Person's sector. Cooperatives and
Assistance were not in the request; they follow the sector (my call). The Audit Log stays Admin only. Settings lists are shared and unchanged.

## Enforcement
The server decides, in the same place as the barangay limit (`core/barangay_scope.py`): every record kind belongs to one sector, and the other
sector's records are not listed, found, counted, exported, created or imported, even by a direct link. Hiding menus is only for tidiness. A test
walks every limited address as a Farmers-only and as a Fisherfolk-only person. Same on/off setting as today (`FOCAL_SCOPE_ENABLED`).

## Approaches to "no two people for the same place"
1. **Check while saving, one save at a time (chosen).** The server locks the staff accounts while it checks and saves, so two Admin windows cannot
   both succeed. One new column (the sector), no new table.
2. A table of (barangay, sector) claims that the database keeps unique. The database itself would refuse a duplicate, but it is a new table, a new
   live lock-down step, and two places to keep in step.
3. Only disable the choices on screen: rejected, it does not stop two windows or a direct request.

## Database
One new column on the accounts table. It must be added to the live database **before** the new code is merged, or sign-in breaks. The SQL will be
shown and run only after the owner approves it.

## Delivery
Three pull requests, each asked before commit and merge: (1) sector field, picker and no-duplicates rule; (2) sector limit on the server;
(3) menus, pages and Help. After (1) the sector is recorded but limits nothing until (2). Manual pictures are not retaken.

## Testing
An available barangay can be chosen; a taken one is disabled with the holder's name; it frees up when released; own barangays stay selectable;
Farmers and Fisherfolk people can share a barangay; Both blocks both; two simultaneous saves give one success; each sector sees only its own
records in its barangays; the Admin sees everything; existing assignments are unchanged.
