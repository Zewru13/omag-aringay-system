# Reports, Organization wording, staff-only distribution, remembered "Other", forced harvest limits

Owner's nine items (2026-12-15), approved: "Go for your suggestions" / item 6 "we already have it".

## Decisions
1. **All Crops report:** every crop record, any status, with filters (barangay, crop, status, date planted).
2. **Accounts report:** farmers and fisherfolk with and without an activated account.
3. **Organization:** the screens, messages, reports, printouts, templates and file names say Organization again (undo the wording of
   commit 3beea975 and everything added since). Addresses, field names and saved values do not change. No database change.
4. **Distribution:** only the Admin and Focal Persons distribute assistance. An organization account only views it.
5. **Forced harvest details** (crops and ponds): Estimated vs Actual, and Factors from the activities (missed ones).
6. Member disaster reports: already in the organization account's Reports ("Losses and disasters"). Nothing to build.
7. **Every "Other" box** remembers what was typed and offers it next time.
8. **Forced harvest limit:** a harvest more than 7 days before the expected date cannot exceed the estimate (the share for the area
   harvested for crops; per pond or cage for fish). On time or near harvest there is no limit. No estimate on record: no limit.
9. **Nothing to harvest yet** (crops only): Crop Settings gets "First day it can give a harvest" per crop. A forced harvest before that
   day records 0 and the box is locked. Blank: half of the growing time. Needs one database column (live SQL shown and approved first).

## Delivery
Four pull requests, each tested with the full suite and asked before commit and merge:
A (3, 4), B (1, 2), C (7), D (5, 8, 9).
