---
description: Scaffold a new deterministic agent tool (schema, repository function, tool factory entry, tests, eval case, SPEC row)
argument-hint: <toolName> <one-line purpose>
---

Add a new agent tool: **$ARGUMENTS**

Read `SPEC.md` sections 3.2 (principal injection), 5 (tools) and 6 (data model) first, then:

1. **Design check.** Confirm the tool is deterministic and does not call an LLM. If it must write data, confirm it can be idempotent (SPEC 5). If it needs identity, it takes none as an argument; it uses the principal captured by `makeTools`.
2. **Schemas.** Create `agent/src/tools/<toolName>.ts` with zod input and output schemas (no `familyId`/`userId`/`role` fields) and stable error codes (`NOT_FOUND`, `INVALID_INPUT`, `UPSTREAM_UNAVAILABLE`).
3. **Data access.** Add the repository function in `agent/src/data/` using parameterized SQL scoped by the allowed family ids. If a schema change is needed, add a new migration in `agent/db/migrations/` (never edit existing ones) and update the seed.
4. **Register.** Add the tool to `makeTools` in `agent/src/tools/makeTools.ts`, and wire it into the graph node that owns it (or add a node per SPEC 4.3 and update the edges).
5. **Tests.** Add unit/integration tests: happy path, empty result, out-of-scope family returns `NOT_FOUND`, invalid input. No LLM needed.
6. **Eval.** Add at least one case under `agent/evals/cases/` (use `/add-eval-case`), covering each language the tool's output is localized into.
7. **Docs.** Add or update the tool's row in `SPEC.md` section 5 (and the data model if tables changed).
8. **Verify.** Run `npm run typecheck && npm run test` in `agent/`, then run the `langgraph-reviewer` subagent on the diff and fix its findings.

Report: files changed, test results, and any SPEC.md decisions you had to make.
