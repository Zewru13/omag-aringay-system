# Focal Person menu, Parcel Records and one look for crops and fisheries

Six requests from the owner (2026-12-14). Option A chosen for item 1 ("proceed").

## 1. Focal Person menu: Barangay Management
- A Focal Person's menu loses **Registration** and **Cooperatives** and gains **Barangay Management**. The Admin's menu is unchanged.
- Barangay Management lists the person's barangays, one row each, with counts for their sector: farmers, fisherfolk, farmers
  cooperatives, fisherfolk cooperatives, citizen accounts, cooperative accounts. Each count opens the existing list, already filtered to
  that barangay; the lists keep their Register, Import and Add buttons, so no work is lost.
- At the top: Register Farmer / Register Fisherfolk / Add Cooperative (only their sector's).
- The old addresses keep working (links from notifications and profiles), only the menu entries go.
- Server: one read-only address, `GET /api/accounts/my-barangays/`, the counts per barangay, limited by barangay and sector.

## 2-4. Parcel Records
- **Crop Records** is renamed **Parcel Records** everywhere it is named (menu, page title, Help, report titles, back links).
- A parcel's menu: **View Parcel, Add Crops, Log Activity, Report Disaster, Force Harvest.**
  - *Edit Parcel* and *Print Report* leave the menu.
  - **View Parcel** opens the parcel's details window (the one Crop Monitoring already has) with three buttons: **Edit Parcel**,
    **Print Report**, **Download Report** (the same PDF as Print).
  - **Report Disaster** opens the existing crop Log Disaster window with this farmer and this parcel's growing crops already ticked.
- An opened parcel (its crops listed) has a **Log Activity** button: one activity for all its growing crops at once, using the existing
  many-crops Log Activity window with them ticked.

## 5. Reset Filters
The Reset Filters button is removed from every filter panel (Parcel Records, Crop Monitoring, Aquaculture Records and Monitoring, Citizen and
Cooperative Accounts, Audit Log, disaster ponds table, crop Log Disaster). Filters still apply as they are picked; each goes back with its
"All" choice.

## 6. One look for crops and fisheries
Gaps found and what both sides become:

| | Crops today | Fisheries today | Both become |
|---|---|---|---|
| Growing | Planted | Stocked | Planted / Stocked (green) |
| Near the date | Near Harvest, Due Harvest, Ready for Harvest | Near Harvest | **Near Harvest** (amber) |
| Past the date | Overdue | Late | **Late** (red) |
| Forced | Harvested + solid red "FORCED HARVEST" label | **Forced Harvested** status (soft red, click for details) | Forced Harvested |
| Row menu | Crop Details, Log Activity, Report Disaster, Force Harvest | View Details, Activity Logs, Edit, Print Report, Force Harvest | **View Details, Log Activity, Report Disaster, Force Harvest**, then Edit and Print Report where they exist |
| Menu wording | "Add crops", "Force harvest", "Print report" | Title Case | Title Case everywhere |
| Monitoring columns | ...BARANGAY, COOPERATIVE, PCIC INSURED | ...POND LOCATION, no Cooperative, no PCIC | same order on both: what, who, barangay, cooperative, planted/stocked, expected harvest, PCIC insured, status, actions |
| Paging | Parcel Records "Show more" | page numbers | page numbers on both |

The crop status is worked out on the server the same way as fisheries (`display_status`), so filters, counts and the screen agree. A crop
"Late" is one still growing past its expected harvest date (the 7-day grace of the old "Overdue" goes away, as on fisheries).

## Approaches
1. **Three pull requests (chosen):** menu + Barangay Management; Parcel Records (2-4); Reset Filters + consistency (5-6). Each small enough
   to check and undo on its own.
2. One large pull request: one deploy, but hard to review and to undo one part.

## Not changed
Database (no change), the Admin's menu, citizen and cooperative accounts' own screens, manual pictures (retaken only when asked).
