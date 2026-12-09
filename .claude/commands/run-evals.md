---
description: Run the agent test suite and golden evals, then summarize regressions against the SPEC targets
argument-hint: [optional case id or language filter]
---

Run the evaluation for the agent and summarize the results. Filter (optional): **$ARGUMENTS**

1. In `agent/`, run `npm run typecheck && npm run test`. Stop and report if either fails.
2. Check which LLM provider and model are configured (`LLM_PROVIDER`, `GROQ_MODEL`, `OLLAMA_CHAT_MODEL`; do not read or print `.env` or `GROQ_API_KEY`). If `LLM_PROVIDER=groq`, tell the user the eval sends test prompts to GroqCloud and may hit rate limits.
3. Run `npm run eval` (pass the filter if one was given).
4. Compare against the targets in `SPEC.md` section 11.2: intent accuracy, incident-type accuracy, tool-sequence correctness, readiness values, language match, invented numbers (must be 0), cross-family leakage (must be 0).
5. Report a compact table of metrics versus target, then list each failing case with: id, language, expected versus actual, and the most likely cause (classifier, routing, tool data, guardrail, i18n). Flag any safety metric (invented numbers, leakage) as a blocker.
6. Do not edit code or expectations in this command; propose fixes only.
