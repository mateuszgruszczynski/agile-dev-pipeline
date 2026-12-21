# Debugging

**Purpose:** A disciplined loop for any failure whose cause isn't obvious after one read of the code and the error. Used from Development, Verification, Integration, and FIX epics / bug-fix changes. Not a phase — a procedure the current phase loads when it needs it.

**Use it when:** a test fails and the fix isn't evident; a flaky test; a Verification or smoke failure; a user-reported bug; a pre-existing baseline failure turned into a FIX epic. **Skip it** for typos and failures whose cause the error message states outright.

---

## The loop

1. **Build a feedback loop that can go red.** Reproduce the failure with the smallest, fastest thing that shows it — a unit test, a single-scenario run, a short script with fixed input. Aim for seconds, not minutes; a slow loop is worth shrinking before debugging further. If you can't reproduce it, don't fix it: add instrumentation (logs, assertions at the suspected boundary), record what was tried, and say so.
2. **Confirm it fails for the right reason.** The red must be the reported symptom, not a setup error, missing fixture, or wrong environment.
3. **Hypothesise, cheapest test first.** List candidate causes. For each, the cheapest check that would confirm or kill it. Run them in order of cost × likelihood. One change at a time.
4. **Narrow mechanically when guessing stalls:** `git bisect` against the last known-good commit; halve the input; disable half the pipeline; diff a working vs. failing environment (versions, config, data).
5. **Fix the root cause, not the symptom.** Grep every caller of the code you touch; fix once in the shared code. Never: special-case the test's input, add sleeps or retries, catch-and-ignore, or weaken the test ([development.md](development.md) — never lower the bar).
6. **Keep the reproduction as the regression test** — a `bugfix` scenario at the lowest level that reproduces it ([test-plan.md](test-plan.md)). It was red before the fix and is green after; that's the proof.
7. **Re-run scoped, then full:** the repro, then the tests of touched modules; the full suite once at the end of the phase.

## Stop rule

After **three hypotheses killed** without progress: stop editing code. Re-read the spec and design decisions, re-check assumptions (versions, environment, data shape, clock/time zone, which binary is actually running). If the cause still isn't found, surface it to the user with [refinement.md](refinement.md)'s **Decision needed** template — what fails, what was ruled out, the options left — instead of trying more fixes.

## Keep context small

Large logs, stack dumps and bisect runs belong in a **subagent**: pass the failing command, the repro, and the hypothesis list; expect back only the conclusion — root cause, evidence (a few lines), proposed fix. The orchestrator applies and verifies the fix.

## Record

When the loop ran more than one hypothesis, add a **Debugging notes** line to the current phase's section of `i3-outcome.md` (or `outcome.md` for standalone changes): symptom → root cause → fix → regression test name. One line per bug.

## Policy effects

- `test_coverage = none` — steps 1–5 still apply (you still reproduce before fixing); step 6's reproduction isn't committed as a test.
- `detail` — Debugging notes are written at every level; `minimal` keeps only `symptom → root cause`.
