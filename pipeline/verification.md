# Verification Phase

**Purpose:** Author and run out-of-process tests against the assembled, running application. In-process tests (Unit, Component) cannot prove a deployed app works; Verification closes that gap before Integration.

**Owns:** System-integration, E2E, and out-of-process Contract scenarios from the Test Plan. Levels and types are defined in [test-plan.md](test-plan.md) — do not duplicate that material here.

> **Skipped entirely when `test_coverage = none`** in `.project-artifacts/policy.md`. The orchestrator goes Development → Integration, the Verification section of `i3-outcome.md` is not written, and Integration's AC table changes to a manual-smoke check (see [integration.md](integration.md)).

> **For SPIKE epics (see [backlog.md](backlog.md)) where the evidence requires the user's own login or account:** skip automated Verification for that piece of evidence specifically — it can't be run unattended. Record it as manual evidence instead: what was checked, by whom, when, and the result tag (`works` / `works with limits` / `does not work` / `unverified` / `unresolved`). This is narrower than `test_coverage = none` — it applies to the one piece of evidence that genuinely needs the user present, not the whole epic.

> **Checks that need the user are not requested mid-run** (`semi-automatic` / `ai-driven`) — a physical device, a hands-on play-test, their own login, a visual judgement only they can make. Run everything that doesn't need them, and queue each check in the Verification section of `i3-outcome.md` under **Waiting for you**: what to do, roughly how long it takes, and what to report back. Integration presents the queue at the end of the iteration, in one sitting (see [iterate.md](../commands/iterate.md), Integration checkpoint). Under `user-driven`, ask when the check is reached.

---

## Inputs

- `i1-spec.md` — spec and ACs
- `i2-plan.md` (Test Scenarios section) — scenarios tagged by level and type; this phase owns the out-of-process ones
- `i3-outcome.md` (Development section) — Development summary
- `f2-architecture.md` — Integration Strategy table + Project Type Adaptations (load these sections only)

---

## Steps

1. **Stand up the test environment.** Pick one based on architecture:
   - **Testcontainers** for real infra per test run (DB, Redis, Kafka, etc.)
   - **Local docker-compose / devcontainer stack** when the test env is the dev container
   - **Ephemeral or shared deployed env** when production-like infra is required

   Record reproduction steps. Non-reproducible tests are not tests.

   **Design for parallel-safe execution once the regression suite is likely to grow large** (roughly a few hundred scenarios or more, or any sign the project will run for multiple weeks): isolated temp dirs per test, per-process ports instead of a fixed port, one shared read-only built binary rather than rebuilding per test, and sharding test files across workers. A suite crossing roughly 15–20 minutes is the signal to invest in this now — retrofitting parallelism onto a suite that's already grown to tens of minutes is much more expensive than designing for it from the environment setup. Do not drop risk-tagged scenarios to buy speed — that trades a slow suite for a suite that misses real regressions. *Which* scenarios exist is decided once, at the Test Plan's risk-based selection; speed comes from parallelism, lower test levels, and removing duplicates. Track the run against the time budget in [development.md](development.md) (Test discipline).

2. **Stub external third parties via real mock-server processes** (WireMock, Pact, hoverfly, Mockoon, hand-rolled HTTP stubs). Never in-process mocks at this level. Pin contracts to the production schema/version. **Stop every mock-server process once the run finishes** — a mock server left running unnoticed has gone undetected for hours before. Check for and kill it explicitly as part of finishing this step, don't rely on remembering.

3. **Implement System-integration scenarios as test files** in the project's test framework (pytest, jest, junit, go test, rspec, vitest). The test file is the artifact — committed, re-runs in CI.
   - Drive the application via the language's real client (HTTP via `requests`/`supertest`/`RestAssured`, gRPC via generated client, broker client, socket, subprocess, filesystem).
   - Use real internal infra (DB / queue / cache).
   - Assert what the BDD `Then` clause names. Do not assert internal state unless the AC names it.
   - Verify before claiming done: when a test-authoring subagent reports its file passes, the orchestrator runs it itself and reads the assertions — a self-reported green is not evidence.

4. **Implement E2E scenarios as test files.** Type follows architecture: UI (Playwright / Cypress / WebDriver / Appium), API-only chained, protocol-driven (Kafka producer+consumer, MQTT, socket), or multi-channel. E2E does not imply UI.

5. **Run the suite** via the project's runner (`pytest`, `npm test`, `mvn verify`, `go test ./...`). Every System-integration and E2E scenario from the Test Plan must execute. A scenario waiting on external dependency or missing infra is flagged explicitly — fix now or move to a follow-up FIX epic. Do not mark uncovered scenarios as covered.

6. **Stabilise flakes by root cause.** No sleeps, no retries. If unfixable this iteration: quarantine with written reason + follow-up task. **Node-specific:** running `node --test` from inside a `node:test` test inherits `NODE_TEST_CONTEXT` and reports success regardless of nested failures — clear it explicitly for any nested test run, and show a new gate test fail once (a deliberately planted failure) before trusting it to actually gate anything.

7. **Confirm AC coverage.** Each AC has ≥1 Verification scenario unless it has no out-of-process observable (then in-process coverage from Development is sufficient and explicitly noted).

8. **Fix failures with the debugging loop, then re-run scoped → full.** Non-obvious failures go through [debugging.md](debugging.md) (reproduce red, root cause, `bugfix` regression test). After each fix, re-run the failing scenario, every scenario covering the same ACs, and the in-process tests of the modules the fix touched. Once the last fix is in, re-run the **whole** out-of-process suite (plus the full in-process suite if any production code changed) before Verification completes — a narrow fix can break a path it didn't consider, and the final full run is what catches that. One full run at the end, not one per fix. Never weaken, skip, or quarantine a test just to get green ([development.md](development.md) — Test discipline); quarantine is only for a genuinely flaky test per step 6.

---

## ⛔ Anti-pattern — do not chat-drive HTTP/protocol calls

Invoking `curl http://localhost:8080/...` (or `grpcurl`, `kafkacat`, ad-hoc socket scripts) one request at a time from the chat is **not Verification**. Costs:

- Each request + response lands in conversation context (~500–2000 tokens per call). A 5-roundtrip scenario can burn 10k+ tokens that a single test-file run compresses into a one-line pass/fail.
- Nothing is committed. The "passing" result vanishes with the session. No regression coverage.
- Test Plan scenarios become orphaned: tagged but with no test file in the repo.

`curl` is fine for one-off debugging or Integration's brief manual smoke. Not for Verification.

---

## Use subagents — default for independent test authoring

Delegate test authoring to subagents by default. Scenarios are usually independent and parallelizable. The orchestrator owns environment setup, mock-server configuration, and AC coverage confirmation.

- **Pass:** the scenario(s), test environment description, interface contract, BDD `Then` clause to assert. Tell it to produce a runnable test file in the project's framework.
- **Expect:** the test file content. Orchestrator integrates, runs, aggregates results.

Parallelize when scenarios are independent. Sequential when they share fixtures.

Skip for <3 scenarios or one-line additions to existing files.

---

## Output

Append a **Verification** section to `i3-outcome.md`:

```markdown
## Verification

- Test environment — setup + reproduction steps
- External-service stubs — which third parties, which mock server / contract
- System-integration tests — count by type + AC each covers
- E2E tests — count by type + AC each covers
- Run results — totals, pass/fail, failures with fix (root cause + `bugfix` test), wall-clock time vs. budget
- Quarantined tests — reason + follow-up task
- AC coverage table — one row per AC: Verification scenarios that prove it, or "in-process only" with justification
```

---

## Bundle handling

When the iteration covers multiple epics, the Verification section's AC coverage table groups rows per epic. Same DoD applies across all bundled epics — every AC of every epic in the bundle traces to a passing scenario (unless `test_coverage = none`).

---

## Definition of Done

- Test environment reproducible and recorded in `i3-outcome.md`
- Every System-integration and E2E scenario from the Test Plan implemented and run
- All non-quarantined tests pass
- Every quarantined test has reason + follow-up FIX task
- Each AC covered by ≥1 Verification scenario, or in-process coverage with explicit note
- Verification section of `i3-outcome.md` written and accurate

Fix any failure before Integration. No deferral.

## Policy effects

`test_coverage` axis:
- `risk-based` (default) / `thorough` — full behaviour above: implement every out-of-process scenario in `i2-plan.md`, full AC coverage, mock-server stubs, real internal infra. The two differ only in how many scenarios the Test Plan produced.
- `minimal` — implement only the System-integration / E2E scenarios that exist in `i2-plan.md`. Under `test_coverage = minimal`, the Test Plan itself contains only happy-path scenarios — so this phase implements those happy paths only. No additional scenarios.
- `none` — phase **skipped entirely**. Orchestrator goes Development → Integration. No `i3-outcome.md`. Quality gate in Integration becomes manual smoke + the build passing.

`detail` axis (applies to `i3-outcome.md` content when phase runs):
- `full` — full output as above.
- `sparse` — drop the per-scenario "AC each covers" breakdown; keep counts and run results.
- `minimal` — environment + run results table only (pass/fail counts).
