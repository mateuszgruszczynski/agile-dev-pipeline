# Development Phase

**Purpose:** Implement the epic — code + in-process tests (Unit, Component, in-process Contract). Code Review has two passes: a self-applied checklist first, then an independent review subagent second — no separate human-facing Review checkpoint either way. Out-of-process tests (System-integration, E2E, out-of-process Contract) belong to [Verification](verification.md).

**Tests follow the Test Plan's risk-based selection, not a TDD ritual.** Write exactly the in-process scenarios `i2-plan.md` assigns to Development, each carrying its Why-tested tag ([test-plan.md](test-plan.md)) — no extra tests that restate the implementation.

- Write each test alongside or right after the code it covers, in the same commit — never batched to the end of the phase.
- **Bug fixes are red-first:** reproduce with a failing test, confirm it fails for the right reason, then fix ([debugging.md](debugging.md)). This applies to pre-existing failures, Verification failures, and FIX epics.
- Mid-implementation doubt about behaviour → add a `low-confidence` test for it and note it in the Development section.
- Refactor under green.
- Follow the agreed stack / architecture — no unilateral tech changes
- Commit small and often. Each commit passes the tests of the modules it touches (the commit hook runs a fast subset); the full in-process suite passes before every push and before the phase ends. Do not bundle the iteration into one commit.
- No commented-out code, no untracked TODOs

**Implementation principles — the smallest complete change.** These govern *how code is written*; they do not narrow the spec. Refinement decides what to build, as completely as the user wants; Development builds exactly that.

- **Reuse first, in this order:** existing project code (helper, component, service, pattern — used the way surrounding code uses it) → standard library / platform feature → an already-installed dependency → new code. Never add a dependency for a few lines.
- **Complete, not bigger:** finish everything the task needs — callers, tests, fixtures, config, docs your change touches. Add nothing it doesn't: no speculative options, abstractions for single-use code, unrequested configurability, or error handling for impossible states. If 200 lines could be 50, rewrite.
- **Surgical:** every changed line traces to a task or AC. Match existing style. Don't reformat, rename, or refactor adjacent code that isn't broken; note unrelated problems you spot as follow-ups in the Development section instead of fixing them silently. Remove imports/functions *your* change orphaned; leave pre-existing dead code alone.
- **Bug fix:** grep every caller of the function you touch, then fix the root cause once in the shared code — not per call site.
- **Known-limit shortcuts are labelled** in a one-line code comment: `shortcut: <the limit>, upgrade when <trigger>`.
- **Never cut:** validation at trust boundaries, error handling that prevents data loss, security, accessibility, anything an AC or design decision requires. Code you move or merge keeps its error handling and validation.

**Test discipline.**

- **Never lower the bar to get green.** Don't delete, skip, or quarantine a failing test, loosen its assertion, or raise a tolerance/timeout to make it pass — unless the approved spec changed that behaviour, in which case record it under Deviations with the reason. A test that "needs" weakening is a finding, not an obstacle.
- **Scope runs to the diff while working.** Run the tests for touched modules during the edit loop; the full in-process suite at push and phase end, not after every edit.
- **Time budgets** (defaults — override in `f2-architecture.md`'s Integration Strategy if the project records its own): per-commit fast subset ≤ 2 min; full in-process suite ≤ 10 min; full out-of-process suite ≤ 30 min. A stage over budget is recorded in the Development/Verification section with a follow-up INFRA task (parallelise, move tests to a lower level, remove duplicates) — never fixed by silently dropping risk-tagged scenarios.
- **Verify before claiming done.** When a subagent reports "implemented, tests pass", the orchestrator reads the diff and runs the tests itself before accepting it — a self-report is not evidence.

*Existing codebases:* run the existing in-process suite first to establish a green baseline. Pre-existing failures become FIX epics, not silent inheritance. Match existing style unless the epic calls for a change.

**If implementation surfaces a genuine ambiguity the spec and design decisions don't resolve:**
- `semi-automatic` / `ai-driven` → **don't ask — the user is likely away while the build runs.** Pick the option most consistent with the spec, the design decisions, and Vision; between equals, the smaller and more easily reversed one. Record it in the Development section of `i3-outcome.md` under **Decisions made during the build** — one line each: topic → choice, why, how to reverse it — and keep going. The user confirms or changes them at the next sitting ([iterate.md](../commands/iterate.md), Integration checkpoint).
- Only a decision that would change agreed scope, contradict an AC, be irreversible (data loss, a destructive migration), or cost money may wait for the user. Even then, finish every task it doesn't block first, then ask once.
- `user-driven` → ask right away.

Whenever you do ask, use [refinement.md](refinement.md)'s **Decision needed** / **Intended approach** template, worded per its **Plain wording** rules — the same rich format (topic, options with tradeoffs, or the intended approach and why) used for Refinement's own design decisions — not a short title and a one-line summary. A terse ad hoc question is exactly what forces the user to ask for elaboration before they can answer it at all.

**Parallel build — use the plan's streams.** When `i2-plan.md` defines more than one stream, build them in parallel by default:
- For each wave, run one subagent per stream that has tasks in that wave, each in its own git worktree outside the repository (see below). Give each subagent only its stream's tasks and the spec sections they cite.
- While working, each subagent runs only its own stream's tests. The full suite runs once per wave, after the merge.
- At the end of a wave, merge the streams in the plan's order for shared files, run the full in-process suite, and fix any conflict or failure before the next wave starts. Check each stream's result before merging it (*Verify before claiming done*, above).
- One agent builds everything only when the plan has a single stream, or the remaining work is one dependency chain.
- **Tests that write to one shared per-user location collide across worktrees**: Godot's `user://` folder (the same for every copy of a project), an app-support folder, a fixed temp path, or a fixed port. Run those tests only at merge points, or give each worktree its own location.

Apply the self-review checklist to subagent output the same as your own.

**Git worktrees for parallel tracks, if used, stay outside the repository.** A worktree created under a path the project's own tests scan (e.g. inside `.claude/` or anywhere under the repo root) can make repo-wide static checks see the worktree's second copy of the source and false-fail every commit until it's removed. If a parallel track also needs its own commit-time test gate (the fast per-commit tests run on the whole working tree, which blocks other parallel tracks touching the same language — see `hooks/permission-gate.sh`), isolating that track in its own worktree is the practical workaround; just keep the worktree itself outside any path the project's own static/regression tests walk.

**Security rules — from the first commit:**
- No hardcoded credentials, API keys, DB passwords, tokens
- Environment-specific config (URLs, connection strings, feature flags) externalised via env vars or untracked config file
- `.env.example` with placeholders committed; real `.env` in `.gitignore`
- Verify no secrets committed before every push (pre-commit hook or scanner)

**Confidential inputs.** When an epic needs to read confidential content (internal docs, customer data, proprietary systems) to inform behaviour or supply fixtures: delegate the fetch to a subagent that writes raw content to a git-ignored folder and reports only metadata back (sizes, counts, error text) — keep the actual content out of both the orchestrator's context and any committed file. Add a leak-scan test to Verification whenever confidential samples exist: check sample lines against tracked files, sanity-checked with a deliberately planted line so the scan is known to actually catch something.

---

## Self-review checklist

Apply before declaring Development complete. First pass — the independent code review below runs after this one, not instead of it.

- [ ] Matches ACs from Refinement and in-process scenarios from the Test Plan
- [ ] Edge cases handled in code (separate from out-of-process coverage)
- [ ] No hardcoded secrets / credentials
- [ ] Error handling is appropriate
- [ ] All in-process scenarios implemented (Unit / Component / Contract-in-process)
- [ ] Every test would fail if its behaviour broke — no tautological assertions (recomputing the expected value the same way the code does, asserting a mock returns what it was told to return, a test that still passes with the implementation deleted)
- [ ] Mocks and stubs match the real contract — built from the contract spec or recorded fixtures, not hand-guessed shapes that can drift
- [ ] No existing test was deleted, skipped, or weakened to get green (or the spec-driven reason is recorded under Deviations)
- [ ] Every changed line traces to a task or AC; reuse checked before new code; no speculative abstractions or options
- [ ] New dependencies are justified
- [ ] Follows agreed architecture — no unilateral structural changes
- [ ] New public interfaces documented (API, CLI flags, config)
- [ ] External interfaces (HTTP routes, message handlers, CLI commands) wired up so Verification can drive them out-of-process

**AI-generated code — extra attention to:**
- Hallucinated or subtly wrong library usage — verify against actual docs
- Logic that looks plausible but fails at edge cases
- License compatibility of suggested dependencies
- Over-engineering that doesn't fit the project's simplicity level

Any item fails → fix before producing the summary.

---

## Independent code review

Runs after the self-review checklist, not instead of it. Done by a **second subagent, separate from whichever subagent or the orchestrator wrote the code** — the same author checking their own blind spots is exactly the thing that doesn't reliably work. Review the diff on **two separate axes** — *Standards* (is it built well?) and *Spec fit* (is it the right thing?) — plus tests. A change can be clean code that builds the wrong thing, or the right thing built badly, and one blended "looks good" misses both.

Run it as **two passes** so the blind read isn't primed by the spec: a *blind pass* with the code only (items 1–2), then an *informed pass* that adds `i1-spec.md` and `i2-plan.md` (items 3–4) — continue the same reviewer subagent with the spec, or start a fresh one with the blind-pass findings.

1. **Purpose comprehension, via a blind read** *(blind pass)*. Give the reviewing subagent *only* the code, not the spec or ACs. Have it state in its own words what each component appears to be for. Compare that inferred purpose against the actual spec/ACs, which it wasn't shown. A real divergence is a strong, concrete signal the code doesn't express its own intent clearly — missing names, docs, or structure — independent of whether it technically passes its tests.
2. **Axis A — Standards** *(blind pass)*. Readability, structure, consistency with the agreed architecture and the project's conventions, the implementation principles above (reuse checked first, no speculative abstraction, surgical diff). Baseline smell list to check against: duplicated code, long function, long parameter list, large class, feature envy, data clumps, primitive obsession, switch/if chains that should be polymorphism or a table, shotgun surgery (one change touching many places), speculative generality, dead code, message chains, inappropriate intimacy between modules, misleading names. Flag a smell only when it costs something here — not as a style preference.
3. **Axis B — Spec fit** *(informed pass)*. Every AC implemented; every changed file and public behaviour traces to a task or AC — anything that doesn't is **scope creep** and is listed individually, like DoSF's "Added beyond what was stated"; design decisions followed, not quietly swapped; no AC satisfied only in the test (e.g. special-cased input); glossary terms used for names of domain concepts.
4. **Test coverage, in both directions** *(informed pass)* — not just "are there tests" (self-review already claims this) but whether they're the right ones. *Missing:* risky code with no test — an integration boundary, persistence, concurrency, money/auth/data-loss path, or a `confidence: low` task without its scenario; claimed AC coverage that doesn't actually hold. *Wasted:* tests with no honest Why-tested reason, tautological assertions, mocks that drifted from the real contract, duplicates of a lower-level test. For `high-cost` scenarios, spot-check that the test bites: invert one condition in the code mentally (or actually, then revert) and confirm the test would fail.

Findings surface the same way as the Scope Fidelity gate's list (see [definitions.md](definitions.md)): explicit and separate, grouped by axis (Standards / Spec fit / Tests / Blind read), called out before Development is declared complete — not buried as one more line in the self-review checklist's own output. Scope-creep findings are removed from the code unless they're required to make an AC work, in which case they're recorded under Deviations.

Any finding that's a real defect → fix before producing the summary, same as a self-review failure. Skip only for trivial-scope epics (one-line FIX, single-AC tweak) — same threshold as skipping subagent delegation elsewhere in the pipeline.

---

## Test policies — in-process only

| Level | Owned by | Real | Faked | When |
|---|---|---|---|---|
| Unit | Development | Single function/class | All collaborators | Every commit, CI |
| Component | Development | Multiple internal classes in-process (e.g. service + repo) | External deps (DB / queue / 3rd-party API) via mocks | Every commit, CI |
| Contract (in-process) | Development | App's serialization / parsing | Counterparty (mock server / static spec) | Every commit, CI |
| Contract (out-of-process) | Verification | App calling/providing the real contract | Counterparty (real mock-server process) | Per iteration |
| System-integration | Verification | Assembled app + real internal infra | External 3rd parties via mock-server processes | Per iteration |
| E2E | Verification | Full operator/user journey through real interfaces | Production-like env; 3rd parties real or mock-stubbed | Per iteration |

**In-process rules:**
- Unit: no external infra. In-process fakes / stubs / test doubles. Never spin a container.
- Component: same process as application code (`@SpringBootTest`, FastAPI `TestClient`, ASP.NET `WebApplicationFactory`, Rails request specs). Mock at the dependency boundary.
- Contract (in-process): verify serialization/parsing against contract spec or in-memory mock server. The wire boundary is exercised in Verification, not here.

**Build / config parity:** Component tests must use the same middleware chain, routing, auth setup, and DB schema as the running application. Same composition root, no alternate "test wiring". In-process tests are the cheap fast layer, not a substitute for Verification.

**Regression:** full in-process suite (Unit + Component) on every push. No fix merged without a red-first `bugfix` regression test at the lowest level that reproduces it. Out-of-process suite owned by Verification, runs per iteration.

---

## Cross-cutting tasks

Apply alongside DEV work when Decomposition assigned them.

**Infrastructure & Deployment (DEVOPS):** CI/CD updates; containerization/packaging; env var and secret management; deployment scripts/manifests.

**Observability (SRE):** structured logging on new paths; metrics + dashboards; alerts on new failure modes; runbook updates.

**Security (SECURITY) — always:** dependency vuln scan; secret-scanner pass before push; input validation / output encoding review; verify env-var usage; threat-model update for significant new features.

---

## Output

Write the **Development** section of `i3-outcome.md` (create the file with a `# Iteration NNN Outcome` heading):

```markdown
# Iteration NNN Outcome

## Development

- Files changed (added / modified / removed)
- In-process tests written, by level (Unit / Component / Contract-in-process), with the AC and Why-tested tag each covers
- Follow-ups noticed but not fixed (unrelated issues, `shortcut:` limits introduced), or "none"
- Test-time budget status (within / over, with follow-up task if over)
- External interfaces wired up and ready for Verification (HTTP routes, message handlers, CLI commands)
- Key implementation decisions (and why)
- Deviations from spec / task list (with reason)
- Self-review checklist result
- Independent code review result (findings and resolutions, or "none")
```

Persisted in `i3-outcome.md` for Verification to append to.

## Bundle handling

When the iteration has multiple epics, the Development section of `i3-outcome.md` groups Files-changed, In-process tests, and Key decisions per epic (with `EP-x` headings). Commit messages reference the epic with a conventional-commit footer or prefix: `feat(EP-3): add search index schema`. This keeps history navigable per epic even when many were implemented in one iteration.

No per-epic checkpoint within Development — the bundle flows as one continuous implementation pass. The whole iteration's worth of in-process tests must be green before the phase completes.

## Policy effects

`test_coverage` axis:
- `risk-based` (default) — write in-process tests for every Test Plan scenario tagged Unit / Component / in-process Contract; each carries its Why-tested tag. Nothing beyond the plan except `bugfix` and mid-implementation `low-confidence` tests.
- `thorough` — same, but the plan itself covers edge / failure / regression for every AC. Aim for the standard test pyramid.
- `minimal` — write in-process tests only for the happy-path Test Plan scenarios. Skip edge / failure / regression unless the AC explicitly names one. `bugfix` tests are still written.
- `none` — write **no in-process tests**. Implementation only. The self-review checklist's "tests cover ACs" item becomes "self-review confirms behaviour matches ACs (no tests, per policy)". Bug fixes are still reproduced before fixing ([debugging.md](debugging.md)), but the reproduction isn't committed as a test.

`detail` axis (applies to `i3-outcome.md` summary):
- `full` — every section from Output above with rationale per decision and full deviation explanations.
- `sparse` — files-changed list, tests-by-level totals (not per-AC), decisions as one-liners, deviations as one-liners.
- `minimal` — files-changed list and tests-by-level totals only. No decisions section, no deviations section.
