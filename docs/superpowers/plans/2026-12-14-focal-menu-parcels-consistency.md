# Focal menu, Parcel Records, consistency: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Spec:** `docs/superpowers/specs/2026-12-14-focal-menu-parcels-consistency-design.md`

## Global Constraints
- No database change. Admin menu unchanged. Tests on the throwaway MariaDB; full suite under Django 5.2.18 before each merge.
- Ask before each commit, push and merge. Manual pictures not retaken.

## Review Focus
1. A Focal Person's saved link to /farmers or /fisherfolk still opens (only the menu changed).
2. A "Both" person sees both sectors' counts and buttons in Barangay Management.
3. Report Disaster on a parcel whose crops are all harvested: refused with a reason, not an empty window.
4. Crop "Late" in filters and counts matches the pill (server and screen agree).
5. Every filter can still be cleared after Reset Filters is gone.

## Pull request 1: Barangay Management (branch `focal-barangay-management`)
- [ ] Server test `accounts/test_my_barangays.py`: counts per assigned barangay, sector-limited, Admin gets all 24, citizens 403 → fail → implement
  `MyBarangaysView` → pass. Catalog entry SCOPED/ANY.
- [ ] `FarmersHub`, `FisherfolkHub`, Citizen and Cooperative Accounts read `?barangay=` as their starting barangay filter (screen tests).
- [ ] New `pages/Barangays/BarangayManagementPage.jsx` + `barangayManagement.js` (pure: rows, links per sector), route `/barangays` (Focal only).
- [ ] Sidebar and phone menu: for a Focal Person, Registration and Cooperatives replaced by Barangay Management (`sectorAccess`/menu tests).
- [ ] Help text; browser check (Farmers, Fisherfolk, Both, Admin; computer and phone); full suite; ask.

## Pull request 2: Parcel Records (branch `parcel-records`)
- [ ] Rename in menu, title, Help, report titles, back links (grep "Crop Records").
- [ ] Parcel menu = View Parcel, Add Crops, Log Activity, Report Disaster, Force Harvest; `ParcelViewModal` gains Edit Parcel / Print Report /
  Download Report.
- [ ] `LogActivityManyCropsModal` and the crop Log Disaster window accept preselected crops; the opened parcel gets a Log Activity button.
- [ ] Screen tests, browser check, full suite, ask.

## Pull request 3: Reset Filters and one look (branch `crops-fisheries-consistency`)
- [ ] Remove Reset Filters (FilterPanel `onReset` and its callers); tests updated.
- [ ] Server: crop `display_status` (Planted / Near Harvest / Late / Harvested / Forced Harvested / Total Loss) and its filter, like
  `stocking_display_status`; tests first.
- [ ] Shared status tones in one file used by both monitoring pages; Forced Harvested status replaces the red label on crops.
- [ ] Row menu names and order, Title Case menus, monitoring column order, page numbers on Parcel Records.
- [ ] Browser check both sides side by side, full suite, ask.
