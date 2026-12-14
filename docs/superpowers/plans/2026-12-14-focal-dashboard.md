# Focal Person Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Focal Persons get a short "to do" Dashboard; the Admin's stays as it is.

**Architecture:** One added figure on the existing activity-status answer; a new `FocalDashboard` component chosen by `DashboardPage` for
`role === 'EVALUATOR'`; pure helpers in `pages/Dashboard/focalDashboard.js` so the rules are tested without a screen.

**Spec:** `docs/superpowers/specs/2026-12-14-focal-dashboard-design.md`

## Global Constraints
- No database change. Admin Dashboard unchanged. Green-and-white look of the existing panels (`DashPanel`, `WelcomeBand`).
- Tests on the throwaway MariaDB only; full suite under Django 5.2.18 before merge (recipe in memory). Ask before commit/push/merge.

## Review Focus
1. A "Both" person and a person with no sector: both sectors' counts and links.
2. Loading and failure: counts show "—", never 0, when the answer has not come.
3. No barangays assigned: the line says so; counts are 0 from the server.

### Task 1: harvest_soon on the server
**Files:** `oma_aringay/production/dashboard_activity.py`, `production/views.py` (`DashboardActivityStatusView`), test
`production/test_dashboard_harvest_soon.py`.
- [ ] Tests: `test_counts_growing_records_due_within_seven_days_or_late`, `test_harvested_and_total_loss_are_not_counted`,
  `test_only_the_focal_persons_barangays_and_sector` → fail, then implement `harvest_soon(user) -> {'crop': int, 'fisheries': int}`, pass.

### Task 2: the screen
**Files:** create `pages/Dashboard/FocalDashboard.jsx`, `pages/Dashboard/focalDashboard.js`, test `tests/focalDashboard.test.mjs`; modify
`pages/Dashboard/DashboardPage.jsx`.
- `focalTiles(board, sectorLimit) -> [{key, label, value|null, links: [{label, to}]}]`
- `areaLine(user) -> string`
- `ongoingDisasters(board, 5) -> rows`
- [ ] Tests first, then build; `npm test`, build, lint (no new findings).
- [ ] Browser on the throwaway site as Farmers, Fisherfolk, Both and Admin, computer and phone.
- [ ] Help text for the Dashboard; full server suite under Django 5.2.18; ask to commit, push and merge.
