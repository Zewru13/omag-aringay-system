# A short "to do" Dashboard for Focal Persons

**Why.** A Focal Person looks after four or five barangays. Their Dashboard today is the Admin's: seven blocks, four of them trend charts.
They need to see what to act on today. Approved by the owner 2026-12-14 ("proceed" on the proposal, charts removed for Focal Persons).

## What a Focal Person sees (top to bottom)
1. **Heading** "What needs attention today", then one line: their barangays and what they monitor (Farmers, Fisherfolk, Both, or "Sector
   not set").
2. **Four counts**, each a link:
   - Overdue activities → the monitoring page
   - Due today → the monitoring page
   - Harvest within 7 days (still growing, harvest date within 7 days or past) → Crop Monitoring filtered to near harvest / Aquaculture
     Monitoring
   - Disasters not yet recovered → the Disaster page
   A "Both" person's counts add both sectors; each tile then has two links, Crop and Fisheries.
3. **My barangays**: the existing activity table (overdue, due today, upcoming per barangay). The Crop/Fisheries switch only for "Both".
4. **Ongoing disasters**: up to 5, newest first, from the data the Dashboard already loads; "See all" opens the Disaster page.
5. A link "See charts in Forecasting".

Removed for Focal Persons: the two sector cards (folded into line 1), the disaster trend chart, the yield variance chart, the two
harvest-vs-estimate charts. **The Admin's Dashboard is unchanged.**

## Approaches
1. **A separate short Dashboard for Focal Persons (chosen).** Clear and quick on a phone.
2. The same Dashboard with the charts folded under "Show charts": less work, still feels busy.
3. Let each person pick their blocks: more to build and explain, not asked for.

## Server
One addition to `GET /production/dashboard/activity-status/`: `crop.harvest_soon` and `fisheries.harvest_soon` (records still growing whose
expected harvest date is within 7 days or past). Same barangay and sector limits as the rest of that answer. No database change.

## My calls
- "Not recovered" counts disasters still Active, as the existing Active Disasters data does.
- The counts link to the existing pages; there is no new "overdue only" filter on the monitoring pages.
- The page loads one request less for a Focal Person (the charts' own requests are not made).
