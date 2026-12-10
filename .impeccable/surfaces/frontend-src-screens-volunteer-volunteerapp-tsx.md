---
version: 1
slug: "frontend-src-screens-volunteer-volunteerapp-tsx"
primary_target: "frontend/src/screens/volunteer/VolunteerApp.tsx"
related_targets: []
---

# Volunteer dashboard

Mode: Operate. Scope: the whole volunteer surface (sign-in picker, beneficiaries dashboard, beneficiary page with documents),
inside the established Suraksha Saathi world (saffron silk, maroon pallu, zari hairlines; see frontend/src/styles/).

Audience and task: a Trust volunteer, literate, shown on a laptop and on a phone. Today about 25 beneficiaries each; the user
asked for a layout that holds many more. Opens the app, sees who needs action, filters, opens a beneficiary, fixes records,
attaches documents, marks policies verified. Telugu and English.

History: the first build was a split view (list rail + family panel), locked by the user from three offered structures. The user
then replaced it: a central table with filters and totals, because the volunteer will manage many beneficiaries.

## Direction contract

THESIS: One working table, triage first. The volunteer's whole caseload is a sortable, filterable table whose default order puts
beneficiaries needing action on top, and the totals above it are the filters. It refuses the sidebar list and the grid of
summary tiles; the numbers are a strip of counts you can press, not a hero.

OWN-WORLD: Inherited, not new. A white sheet on the silk-pale ground under the maroon pallu header; zari hairline under the table
head and under the tabs; warm muted secondary text; black body text. Status is icon + text + tint, never hue alone; a small pallu
diamond marks rows that need action and the zari underline appears under the name of the row you are about to open. Gold fill is
reserved for the single primary action (upload, on the Documents tab). Noto Sans Telugu / Noto Sans everywhere; Anek Telugu only
for headings of 24px and up. One radius family from the tokens, layered warm shadow.

STORY: Sign in. See the caseload and how many need action. Narrow it by status, village, language or policy type, or press a
total. Open a beneficiary, correct the record, attach the paper, verify. Come back to the same filtered table.

FIRST VIEWPORT: Desktop 1440: existing header; a slim bar with the volunteer's name and sign out; one white sheet holding the
title, a strip of four counts (beneficiaries, needing action, lapsed policies, renewals in 30 days), a filter bar (search plus
status, village, language, policy type), then the table with sortable headers, needs-action rows first, chips in the last column.
Phone 390: the same sheet; the four selects fold behind one Filters button (with a count of active filters); table rows become
stacked blocks with labelled fields. The beneficiary page opens on its own page with a back link; its first viewport is the name,
village and language, status chips and the tab bar. The gold action lives on the Documents tab, not on every view.

FORM: Central filterable table dashboard, user-directed replacement of the split view (no concept roll: the user specified the
structure). Seed key b59875db was used for the earlier split-view round.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
