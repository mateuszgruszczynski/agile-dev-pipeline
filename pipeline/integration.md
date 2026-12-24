# Integration & Demo Phase

**Purpose:** Prove the verified code builds, starts, and behaves like a real application end-to-end. Tests are already written and run (in-process in [Development](development.md), out-of-process in [Verification](verification.md)). Integration does not re-run the suite — `i3-outcome.md` is the test-outcome source of truth. This phase handles production-style build, env wiring, manual smoke, and demo readiness.

---

## Inputs

- `i1-spec.md` — ACs to walk
- `i3-outcome.md` (Development + Verification sections) — implementation summary and test results. Any Verification failure or quarantine must be resolved or explicitly accepted before this phase completes.
- `f1-vision.md` — **Key user journeys** section only

---

## Steps

1. **Merge all iteration tasks; resolve conflicts.**

2. **Build the application.** Production build command (`npm run build`, `mvn package`, `go build`, `docker compose build`). Build must succeed before continuing.

3. **Prepare `.env`** before starting the app. Default to a **self-contained test configuration** — Integration must not hard-stop waiting for real third-party credentials. The mockable/needs-real-key status of each external was decided in Refinement's **Design Decisions** and recorded in `i1-spec.md`; read it, don't re-derive.
   - Exists: verify it covers all variables in `.env.example`. Add missing.
   - Does not exist: read `.env.example` and classify each variable:
     - *Safe test defaults* — ports, log levels, `NODE_ENV=development`, local service URLs (`DATABASE_URL=postgresql://localhost:5432/appdb_dev`, `REDIS_URL=redis://localhost:6379`), feature flags. Pre-fill.
     - *External, mockable* — point at the mock/stub servers Verification already stands up (same contracts), or a local fake. Fill with the stub's URL/placeholder so the app exercises the mock path. **Do not block.**
     - *External, needs a real key to be meaningful* — external API keys, OAuth secrets, payment tokens that cannot be mocked for the smoke.
   - Generate `.env` with safe defaults + mock endpoints and start the app. Record in the Integration section which externals ran against mocks vs. real.
   - **Real credentials are requested only when this checkpoint genuinely needs them:** a `/agile-dev:release` boundary, or `packaging = each` where the smoke must hit a real external that truly cannot be mocked. Only then, list the needed variables and ask once. Otherwise proceed on mocks — never block a normal iteration's Integration on a missing third-party secret.
   - Remind the user: local-testing only, never commit.

4. **Start the application; verify service connections.**
   - Web / backend / CLI / containerised: start inside the container as normal.
   - **Native GUI (hybrid mode):** binary built in container, runs on host. Execute the compiled binary on the host (`cargo run --release` or the built artifact directly). Do not open a GUI window inside the container.

5. **Manual smoke test** — walk the core user journey from Vision. Catches what automated tests don't: visual breakage, broken navigation, layout regressions, console noise.
   - Key screens and navigation work (no broken links, 404s, routing errors)
   - Core UI interactions present and functional (buttons / forms / inputs respond)
   - No missing UI elements or unstyled layouts
   - Happy path behaves per spec
   - No console errors or crashes

   *Non-UI apps:* invoke the primary interface (HTTP endpoint, CLI command, message publish) end-to-end and observe output as an operator.

   When a smoke step needs the user (a device, a GUI on the host, their login), add it to **Waiting for you** (see [verification.md](verification.md)) instead of stopping mid-run.

   **Keep the smoke brief.** Verification already proved the scenarios. One or two touchpoints to confirm "assembled app runs, front door works". Long `curl` / click-through sequences here usually mean Verification missed a scenario — record it in the Test Plan for next iteration; do not silently retest in chat.

6. **Confirm Verification results** from the Verification section of `i3-outcome.md`:
   - All System-integration and E2E scenarios passed (or quarantined with reason + follow-up task).
   - Each AC covered by a Verification scenario, or by in-process tests in the Development section when there's no out-of-process observable.
   - Unresolved failure → do not proceed. Loop back per *Mid-iteration recovery* in [iterate.md](../commands/iterate.md).

6a. **Feedback-point check.** Run `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/feedback_check.py --state .project-artifacts/state.md --policy .project-artifacts/policy.md --iteration <N> --closing "<bundled epic IDs>"` and keep its JSON for [iterate.md](../commands/iterate.md)'s Feedback point. `ask: true` means the user will be asked to run the app right after this phase — so step 7 must produce a runnable build regardless of `packaging` policy, and the manual smoke should walk the "Try this" steps first, so the user isn't handed a build that fails on step one.

7. **Package the deliverable artifact** (when `policy.md` has `packaging: each`, always at a `/agile-dev:release` boundary, and always at a feedback point — step 6a).
   - Read the **Deliverable artifact** decision from `f2-architecture.md` and the production build recipe at project root (`Dockerfile` / `build.sh` / etc.) generated by Environment.
   - Create `dist/<NNN>-<slug>/`.
   - Run the recipe. For `docker-image`: `docker build -t <app>:<NNN> .` then `docker save <app>:<NNN> | gzip > dist/<NNN>-<slug>/image.tar.gz`. For other types: invoke `build.sh`, which writes its output into `dist/<NNN>-<slug>/`.
   - If Architecture lists multiple target platforms and the stack supports cross-compile (Go, Rust, JVM via runtime-portability, Node via runtime-portability): produce one artifact per platform.
   - If Architecture lists multiple target platforms but the stack cannot cross-compile cleanly: produce the native-architecture artifact and add a `BUILDING-OTHER-PLATFORMS.md` note in `dist/<NNN>-<slug>/` explaining how to build the others.
   - **Smoke-test the packaged artifact** (target depth depends on `test_coverage` policy):
     - `test_coverage = thorough` → re-run the full Verification suite (`i3-outcome.md` scenarios) against the running packaged artifact. Slow but the strongest gate.
     - `test_coverage = risk-based` → re-run the Verification scenarios tagged `anchor` on journey steps plus every `high-cost` and `unreadable` scenario against the running packaged artifact — the ones packaging can actually break (config, wiring, environment).
     - `test_coverage = minimal` → pick one System-integration or E2E scenario from `i3-outcome.md`, re-run it against the running packaged artifact.
     - `test_coverage = none` → health check only: start the artifact (`docker run` / execute the binary / `java -jar`), confirm no crash within 10 seconds, send one minimal request if the app accepts one, kill it.
   - **Hybrid mode (native GUI app)**: the binary was built inside the container but must run on the host. After Integration places it in `dist/<NNN>-<slug>/` (visible to host via the workspace bind mount), the user launches it on the host as the smoke step — Claude cannot drive a GUI on the host. Queue it under **Waiting for you** rather than stopping here; record the user's smoke result in `i3-outcome.md` once they've done it.
   - Record in `i3-outcome.md`:
     - Artifact location(s) — relative paths under `dist/<NNN>-<slug>/`.
     - Architecture(s) covered + any platforms deferred.
     - Run instructions copied from `f2-architecture.md` (so users don't have to look them up).
     - External runtime requirements (e.g. "JVM 21+", "Docker", "none").
     - Smoke result (which scenarios ran, pass/fail).
   - Skip this entire step when `policy.md` has `packaging: milestone` or `packaging: final` AND this iteration is neither a release boundary nor a feedback point (step 6a). For a dev-server-style app where "running it" means `npm start` / `docker compose up` rather than a packaged artifact, a feedback point may use that instead — record the exact run command. Note in `i3-outcome.md`: `Packaging skipped (policy: <value>). dist/ not produced this iteration.`

8. **Demo preparation.** If the epic produces a demonstrable user-visible state, prepare a short script covering the happy path. Early epics (project setup, CI, base schema) may not — note explicitly and confirm build/start still works.

9. **For SPIKE epics (see [backlog.md](backlog.md)), surface the foundation-impact section.** Read it from the findings document. If it states real impact — Vision, Architecture, or Backlog needs revising — present it as its own, separate checkpoint item: "Foundation changes recommended: `<vision | architecture | backlog>`" — not folded into the AC pass/fail table below, where it would be easy to miss. If it says "no impact," note that in one line and move on. What happens with a real impact (offering to run the revise inline) is handled at the iteration boundary — see [iterate.md](../commands/iterate.md).

---

## Demo readiness checklist

- [ ] Production build green
- [ ] `.env` complete
- [ ] App starts; required services connect
- [ ] Manual smoke passes
- [ ] All non-quarantined Verification scenarios pass (see Verification section of `i3-outcome.md`)
- [ ] Each AC traces to a passing scenario (Verification when out-of-process observable; in-process otherwise)
- [ ] No known blocking bugs
- [ ] Core user flow demonstrable without errors
- [ ] **Deliverable artifact produced in `dist/<NNN>-<slug>/`** (or explicitly skipped per `packaging` policy) and smoke-tested per `test_coverage`

DoD: Integration cannot be APPROVED until every condition in [definitions.md](definitions.md) DoD holds. The list above is the operational view — keep in sync.

---

## Output

Append an **Integration** section to `i3-outcome.md`:

```markdown
## Integration

- Build status — command, success/failure, warnings
- Environment preparation — variables classified, real credentials required
- Application start — health check, services connected
- Manual smoke — what was walked, what passed, observations
- Verification roll-up — one-line confirmation from the Verification section above
- AC pass/fail table — one row per AC, citing the scenario(s) that prove it
- Integration-phase issues — defects from earlier phases should already be closed
- Demo outcome — or "no demo applicable"
```

---

**⛳ CHECKPOINT Integration:** user reviews `i3-outcome.md`, watches the demo or signs off the checklist. Epic accepted or returned with specific feedback. (Conditional auto-continue rules and iteration-boundary handling live in [iterate.md](../commands/iterate.md).)

## Policy effects

`test_coverage` axis:
- `risk-based` / `thorough` / `minimal` — full behaviour above. AC table cites the Verification scenario(s) that prove each AC.
- `none` — Verification phase was skipped, so the Verification section of `i3-outcome.md` is absent. The AC pass/fail table in the Integration section changes to a manual-smoke check: each AC is marked pass or fail based on the manual smoke walk-through, with a one-line note saying what the operator did to verify it. DoD's "every AC traces to a passing scenario" requirement drops; "manual smoke clean + build green" replaces it.

`detail` axis (applies to the Integration section of `i3-outcome.md`):
- `full` — full output above.
- `sparse` — drop the demo outcome if no demo applicable; drop issues if empty.
- `minimal` — build status + smoke outcome + AC pass/fail table only. No verification roll-up, no demo section.

`autonomy` axis: see [iterate.md](../commands/iterate.md) Step 3 — autonomy applies globally to checkpoint behaviour.

## Bundle handling

The Integration section's AC pass/fail table groups rows per bundled epic. The manual smoke covers the union of user journeys touched by the bundle. One Integration phase per iteration regardless of bundle size — no per-epic checkpoints. Auto-continue-on-green still applies; "green" means every AC of every bundled epic traces to a passing scenario (or to a passing manual-smoke note when `test_coverage = none`).
