# Add Cooperative as a Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Cooperative is filled in one step at a time.

**Architecture:** `CreateOrganizationModal` keeps its form, draft and saving; it shows one step at a time. The step rules are pure functions in
`organizationWizard.js`; the review is `CooperativeReviewStep.jsx`. No server change.

**Spec:** `docs/superpowers/specs/2026-11-28-six-item-forms-and-templates-design.md` (item 2)

## Global Constraints

- Steps, exactly: `Details`, `Equipment`, `Members`, `Review and Save`. Equipment and members are optional, file import included.
- Both kinds of cooperative (the one window). Edit Cooperative is unchanged.
- Everything is saved at the end, the way it is saved now. The review step replaces the old "Add new … ?" confirmation.
- The draft keeps its name and shape, so a draft kept before this change still opens.
- No Help text or pictures (spec step 6). No commit until the user says so.

## Review Focus

- Going back must keep everything typed, attached files included (Task 2 browser).
- A refusal from the server on save (a name or number already used) must land on the step that can fix it, with the field marked (Task 1 test, Task 2 browser).
- Pressing Enter on a step must never save the cooperative before the review (Task 2 browser).
- A double click on "Next" must not save (each footer button is its own element) (Task 1 test, Task 2 browser).
- The steps must fit a phone without sideways scrolling (Task 2 browser).

---

### Task 1: Rules and window

**Files:** Create `oma-frontend/src/pages/Organizations/organizationWizard.js`, `CooperativeReviewStep.jsx`; Modify `CreateOrganizationModal.jsx`;
Test: Create `tests/organizationWizard.test.mjs`; Modify `tests/organizationForm.test.mjs`.

**Interfaces:**
- Produces: `CREATE_STEPS` (keys `details`, `equipment`, `members`, `review`); `stepProblem(step, work, today) -> null | { message, fields? }`;
  `firstStepProblem(work, today) -> null | { step, message, fields? }`; `serverRefusal(data) -> { step, message, fields }`;
  `reviewDetails(form, agencyOptions) -> [label, value][]`, `reviewEquipment(lines) -> string[]`,
  `reviewMembers(lines, registered, today) -> { key, name, rsbsa, position, joined }[]`. `work` is `{ form, equipment, members }`.

- [ ] **Step 1: Failing tests** for each function and the wiring of the constraints above.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`, build, eslint.

### Task 2: Proof (browser, throwaway copy)

- [ ] Both kinds: each step stops its own problem; back and forward keeps entries and an attached file; Enter does not save early; review shows
  what will be saved; save creates the cooperative with equipment and members (read back from the database); a duplicate name lands on Details
  with the field marked; an attached file opens its Import window afterwards; 390 px width; no console errors. Remove the test records.
