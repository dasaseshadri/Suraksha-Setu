---
description: Add a golden evaluation case (YAML) for the agent in one or more languages
argument-hint: <scenario> [languages: te,hi,ur,en]
---

Add golden eval case(s) for: **$ARGUMENTS**

Read `SPEC.md` section 11.2 and look at existing files in `agent/evals/cases/` to match the format.

1. Create or extend a file in `agent/evals/cases/` (one file per scenario family, one case per language).
2. Each case declares: `id`, `principal` (seeded user id and role), fixtures (seed references, never real personal data), `turns` (user messages, with `language` and `channel`), and expectations: `intent`, `incidentType`, `toolSequence`, `readiness` (`done`, `total`, `percent`), `language`, `mustContain` / `mustNotContain` (use localized document labels from the seed, not model-dependent wording), and `needsInput` when an interrupt is expected.
3. Write realistic, short messages as a rural user would: include at least one with spelling variation or a romanized (Latin-script) Telugu/Hindi message when relevant. Keep Indic text in UTF-8.
4. Include negative cases where useful: out-of-scope request, another family's data (must return nothing), ambiguous policy (must ask).
5. Run `npm run eval -- --case <id>` in `agent/` for the new cases and report pass/fail with the actual versus expected values. Do not loosen an expectation just to make a case pass; if the agent is wrong, say so.
