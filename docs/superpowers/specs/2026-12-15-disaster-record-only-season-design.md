# Disasters are only recorded; Season Planted

Owner's request (2026-12-15): remove the disaster response, remedy and status; a disaster is a record that helps explain a low harvest;
fix the wet/dry detection and call the crop column "Season Planted". Approved: "proceed".

## Why
A disaster record exists to explain why a crop or pond harvested less than estimated. Nothing is done about it inside the system.

## Disasters
- Removed for every account: Active / Recovered, Mark recovered, recovery notes, the recovery block reasons, the green "recovered" mark, the
  "Disaster Remedy" activity, the status filter and status columns in disaster lists and reports, the "not yet recovered" dashboard count.
- Kept: recording (type, date, damage, loss, area, photos), Total loss (still ends the crop or pond), the Crop and Fisheries Disaster pages,
  their reports and PDFs.
- Added: disasters show in View Parcel, and in Yield Analysis "Possible Factors" (screen, PDF, Excel) for crops and ponds.
- Database: nothing changes. The old status and recovery columns stay, unused, so no data is lost.

## Season
- Wet = May to October, Dry = November to April (La Union's usual pattern), for crops and ponds. One server rule, mirrored on the screens.
- The add-crops table and the crop edit form say **Season Planted**.
- Older records keep their saved season until a one-time live update, shown and approved separately.

## Approaches
1. **Remove from screens and server, keep the columns (chosen):** no migration, reversible, old data kept.
2. Also drop the columns and rule tables: cleaner database, but a live migration and lost history.
3. Only hide on screens: smallest, but the server would still accept recovery and count "Active".
