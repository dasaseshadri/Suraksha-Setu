---
description: Add a new user intent end to end (enum, classifier prompt, routing, node, i18n, evals, SPEC)
argument-hint: <INTENT_NAME> <what the user is trying to do>
---

Add a new intent: **$ARGUMENTS**

Read `SPEC.md` sections 4 (graph design), 8 (multilingual) and 11 (evals) first, then:

1. **Define.** Add the intent to the intent enum and its zod schema in `agent/src/graph/state.ts`. Decide whether it needs an incident type (if so, update the incident-type enum and `claim_requirement` rows through a migration).
2. **Classifier.** Update the `classify_intent` prompt and structured-output schema in `agent/src/llm/prompts/`. Include short examples in Telugu, Hindi, Urdu and English, including a romanized-Latin example. Keep model ids out of prompts.
3. **Routing.** Add the conditional edge in `agent/src/graph/edges.ts` and update the mermaid diagram and edge table in SPEC.md 4.5. Prefer routing to an existing domain node; add a node under `agent/src/nodes/` only if needed. Deterministic workflow first: do not add a free tool-calling loop.
4. **Facts and wording.** Any new facts the answer needs must come from tools and be exposed as `{{placeholders}}` in the fact catalogue. Add localized strings to `agent/src/i18n/{en,te,hi,ur}.json` (never rely on the model to translate domain terms).
5. **Guardrails.** Check that the guardrail rules still pass for this intent's responses; add banned-pattern or numeral-allowlist updates if required.
6. **Evals.** Add at least 2 cases per language (8 total) with `/add-eval-case`, including one ambiguous or low-confidence input.
7. **Verify.** `npm run typecheck && npm run test && npm run eval` in `agent/`. Then run the `langgraph-reviewer` and `i18n-checker` subagents on the diff.

Report: intent definition, routing change, eval results (intent accuracy before and after), and open issues.
