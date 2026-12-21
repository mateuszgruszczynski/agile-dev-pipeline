# Subagent model tiering

**Purpose:** Pick the model for each subagent by its role, instead of every subagent inheriting the orchestrator's model. Judgment-heavy, adversarial roles get the strongest model; drafting and implementation get the balanced one; mechanical work gets the fast one. The orchestrator itself stays on the session's model.

Set it with the `Agent` tool's `model` parameter, using the **alias** (`opus` / `sonnet` / `haiku`) — aliases track the current model generation, so this file doesn't go stale when versions change.

| Tier | Roles |
|---|---|
| `opus` | Spec critic (every phase's DoSF review). Independent code review (both passes). Architecture drafting for non-trivial projects. Debugging investigation after the stop rule fired ([debugging.md](debugging.md)). |
| `sonnet` | Drafting: Vision Statement, Architecture document (small projects), backlog epic blocks, spec, task list, BDD scenarios. Implementation subagents. Test authoring (in-process and Verification). Debugging investigation (first attempt). Release-notes condensation and foundation revisions (`/agile-dev:release`, `/agile-dev:revise`). |
| `haiku` | Mechanical, low-judgment work: read-only file / codebase inventory and search; triaging long test or build output into "which tests failed, first error line each"; confidential-content fetch that reports only metadata ([development.md](development.md) — Confidential inputs); reformatting an artifact to a known template. |

**Rules:**
- **A reviewer is never on a weaker tier than the author it reviews.** If implementation ran on `opus`, the code review runs on `opus` too.
- **When in doubt between two tiers, take the stronger one.** A wrong cheap draft costs a re-run plus the user's attention; that's more than the tier difference.
- **Tier not available** (plan or provider without it): omit `model` so the subagent inherits the session model — never fail the phase over it.
- **Per-project overrides:** a `## Model overrides` section in `.project-artifacts/policy.md`, one line per role, e.g. `code-review: sonnet` or `implementation: opus`. Overrides win over the table above.
- **Token log:** the per-phase token log ([iterate.md](../commands/iterate.md)) is unchanged — it counts subagent tokens regardless of tier.
