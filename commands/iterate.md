---
description: Run iteration phases continuously through Refinement / Decomposition+Plan / Development / Verification / Integration. Stops only at ⛳ approval checkpoints. Also used by /agile-dev:change when the project has an existing pipeline.
---

Iteration phase runner. Runs the iteration loop forward through every phase until it hits a ⛳ CHECKPOINT or backlog exhaustion. State is saved to `state.md` after each approval; closing the session at any point is a safe pause.

**Checkpoint footer.** Every ⛳ CHECKPOINT presentation in this command — Environment, Refinement, Decomposition + Plan, Integration — ends with one compact progress line. Run `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/checkpoint_footer.py --state .project-artifacts/state.md` and print its stdout verbatim (`Progress: Iteration <N> · <epic> · <X>/<Y> epics done · Skeleton ✓ · MVP 4/9`) — don't re-derive it by reading the Backlog table yourself. This is the only status output at checkpoint time — do not print the full `/agile-dev:status` report here.

**Communication style.** Applies to every message this command produces. Enumerate, don't narrate — bullets and short declarative lines over flowing prose. Lead with the decision or the fact, not a preamble. At a checkpoint, lead with what's being decided, not a narrative recap of how we got there.

**Checkpoint approval mechanism.** Every "wait for APPROVE" in this file means: use the `AskUserQuestion` tool (per `start.md`'s Checkpoint protocol) instead of a typed reply. Options are `Approve` and `Request changes` for Refinement and Decomposition + Plan; for Integration's checkpoint, add a third option when a release boundary applies (`Approve + flag release boundary`). The built-in `Other` option covers "request changes, and type what" directly. Fall back to the plain-text prompt only if `AskUserQuestion` isn't available in this session.

**Background hand-backs while a checkpoint is pending.** A background subagent's result can arrive after a checkpoint question has been asked but before the user has answered it. That message carries no approval — never treat it as one, and never start the next phase's work on the strength of it. After relaying the result, restate the still-pending checkpoint in one line before waiting again.

**Progress visibility for anything long-running** (a background shell, a subagent, a test run) — four rules, apply throughout every phase below:
1. Never chain a fast step and a slow step in one shell command (`git add ... && npm run verify`) — run them as separate commands, so the process list shows the real one instead of looking hung on the fast part.
2. For any task expected to take more than a couple of minutes, write a one-line current-state header to a log file: phase, N of M done, started at, expected duration.
3. When delegating to a subagent for work that will take a while, tell it to state its expected duration up front and append interim status rather than going silent until it finishes. "Expected duration" here always means the agent's own run time, in minutes — a progress signal for the user, never content. It is not written into specs, plans or outcomes, and no one estimates human effort (hours, working days, calendar days) anywhere in the pipeline.
4. At the end of any task, explicitly check for and stop any process it started (a mock server, a browser instance) — don't leave one running unnoticed.

---

## Step 1 — Validate state

Read `.project-artifacts/state.md`.

- Not present: stop. Say `No pipeline found. Run /agile-dev:start or /agile-dev:improve first.`
- Vision / Architecture / Backlog not complete: stop. Say `Foundation incomplete. Run /agile-dev:start or /agile-dev:improve first.`
- Environment not marked complete: run Environment now.
  - Load `${CLAUDE_PLUGIN_ROOT}/pipeline/environment.md` and `.project-artifacts/f2-architecture.md`.
  - Generate the production build recipe and optionally dev container files.
  - ⛳ CHECKPOINT Environment: user approves the environment setup. Mark `Environment ✓` in `state.md`.

If `$ARGUMENTS` is provided, treat it as an epic-name override. See *Argument behaviour* at the bottom.

---

## Step 2 — Pick next iteration's epic bundle (only when no iteration is in progress)

`current_phase` is `Idle` / empty / legacy `Backlog`:

**Point values** (from `pipeline/backlog.md`):

| Size | XS | S | M | L | XL | XXL |
|---|---|---|---|---|---|---|
| Points | 1.0 | 1.7 | 3.0 | 5.2 | 9.0 | 15.6 |

**Budget:** read `iteration_size` from `.project-artifacts/policy.md` and look up its point value above. Default `xl` = 9 points.

### Bundle selection algorithm

This is a deterministic graph-filter + greedy bin-pack — no judgment needed to compute it, only to act on an ambiguous result. **Run it, don't re-derive it by hand:**

```
python3 ${CLAUDE_PLUGIN_ROOT}/scripts/bundle_select.py --state .project-artifacts/state.md --budget <budget>
```

(Pre-flight, cheap: run `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/backlog_integrity_check.py --state .project-artifacts/state.md` once per iteration start too — it catches a broken `Depends on` reference or a dependency cycle before the bundler trips over it. `ok: false` → stop and fix the Backlog table; don't hand a broken graph to the bundler.)

If `$ARGUMENTS` is provided, pass `--force "<epic ids or names, comma/plus-separated>"` instead of `--budget` logic changing — the script validates the forced set itself (every named epic must be `TODO` and unblocked, deps satisfied by `DONE` or by another epic in the same forced set) and refuses with a clear reason if not. A forced, successful result always has `unambiguous: true` and skips straight to step 7 below — the user naming the epic by name *is* the explicit confirmation the ambiguity gate exists to require.

The script's JSON result gives you everything step 5 below needs: `bundle` (id/name/size/points/priority per epic), `total_points`, `unambiguous`, `reason` (when ambiguous: a lone oversized epic, or a tie at the same slice/priority/size for the last slot), plus `excluded_deferred_pre_mvp` and `excluded_needs_findings_from` for epics it deliberately left out, and `assumed_done` when called with `--assume-done` (look-ahead, Step 3). The algorithm the script implements — unblocked-pool filtering, the Deferred-pre-MVP gate, slice-then-priority-then-size ordering, the Skeleton-first gate (while any `Skeleton` epic is open, only Skeleton epics are scheduled — a smaller-than-budget iteration is intended, it brings the first testable version forward; `excluded_pre_skeleton` lists what waited; the gate lifts itself with a `warnings` entry if every open Skeleton epic is blocked), the closer-to-budget greedy walk, the chain re-check, the `needs-findings-from` hard barrier (see [backlog.md](../pipeline/backlog.md)) — is documented in the script's own docstring; this file doesn't duplicate it twice. If the script's behavior and this paragraph ever disagree, the script is buggy — fix it, don't route around it by hand-deriving the bundle instead.

5. **Present the bundle, and decide whether to pause** (per the `autonomy` policy):

   Build the summary from the script's JSON:
   > `Next iteration <N> bundle (budget = <budget> pts / <size>; total = <total_points> pts):`
   > `  • EP-3 — Search index (L, 5.2 pts) P1`
   > `  • EP-7 — Filter UI (M, 3.0 pts) P1`

   Then, keyed off the script's `unambiguous` field:
   - `ai-driven` → print the summary as a notification and proceed to step 7. Never ask.
   - `semi-automatic` (default) → when `unambiguous: true`, print the summary and proceed to step 7 without asking. When `false`, append the script's `reason` and `Proceed? (yes / edit <add EP-x | remove EP-y> / no)`, and wait.
   - `user-driven` → always append `Proceed? (yes / edit <add EP-x | remove EP-y> / no)` and wait.

6. **edit** branch (only reachable when the question was asked): parse the user's add/remove instructions as a new `--force` list and re-run the script; re-present. Loop until user replies yes or no.
7. **yes** branch: set `current_epic` in `state.md` to a comma-separated list of epic names from the bundle. Mark each bundled epic as `IN_PROGRESS` in the Backlog table. Set `current_phase: Refinement`. Iteration directory slug derives from the first (highest-priority) epic: `iterations/<NNN>-<first-epic-slug>/`. If `iterations/next/` holds a look-ahead preparation for exactly this bundle (see *Look-ahead* in Step 3), move it there and start Refinement at its Question flow step 2. Proceed to Step 3.

8. **no / empty backlog:**
   - Empty, or the script reports no eligible candidates: report `Backlog is empty — pipeline complete.` Stop.
   - User said no: stop. Say `Iteration not started.`

`current_phase` is an iteration phase (bundle in flight):
- `$ARGUMENTS` provided: refuse the override (see *Argument behaviour*). Stop.
- Otherwise: proceed to Step 3 at the saved phase. The bundle is whatever's listed in `current_epic`.

---

## Step 3 — Run phases continuously

**Load policy first.** Read `.project-artifacts/policy.md` once at session start. The three values control orchestrator behaviour for every phase below:

- **autonomy override** — applied globally to all checkpoints in this session:
  - `user-driven` → every ⛳ checkpoint (mandatory and conditional) pauses for explicit APPROVE. Auto-skip / auto-continue rules are disabled.
  - `semi-automatic` → phase-specific rules apply as written. Mandatory checkpoints pause; conditional ones auto-skip / auto-continue per their phase rule.
  - `ai-driven` → all checkpoints auto-continue. User can interrupt only by closing the session.
- **Unattended runs** — `unattended: true` in `policy.md`, for evaluation and CI runs only (it is not in the setup menu). Nobody is there to answer, so:
  - every question takes its recommended option, and every checkpoint is approved, as if the user had chosen Refinement option A;
  - each one is recorded where it would have been asked, marked `(unattended)` — `i1-questions.md`, the phase output, the `Feedback` table;
  - feedback points and **Waiting for you** checks are recorded as skipped, not done;
  - it never adds permission rules, never asks for real credentials (it uses mocks), and never runs `/agile-dev:release`.

  Under `unattended: false` (the default, and what a missing key means), none of this applies.
- **test_coverage override** — applied to the phase sequence:
  - `risk-based` / `thorough` / `minimal` → run all phases. Test Plan (inside Planning) and Verification scope adjusts internally.
  - `none` → **skip Test Plan and Verification entirely**. The phase sequence becomes Refinement → Decomposition → Development → Integration. When advancing past Decomposition, set `current_phase: Development`. Do not write the Test Scenarios section of `i2-plan.md` or the Verification section of `i3-outcome.md`.
- **detail override** — passed through to each phase (each phase file has a Policy effects section explaining its variants).
- **packaging override** — applied at Integration's step 7:
  - `each` → Integration packages a deliverable artifact in `dist/<NNN>-<slug>/` every iteration and smoke-tests it (per `test_coverage`).
  - `milestone` → Integration skips packaging by default; the `/agile-dev:release` command produces the artifact at the release boundary.
  - `final` → Integration skips packaging in normal iterations.

If `policy.md` is missing, default to `semi-automatic / full / risk-based`. Print a one-line note: `No policy.md found; defaulting to semi-automatic / full / risk-based.`

Read the phase file for `current_phase`. Load artifacts listed in the phase's `Load:` line — but **skip Read calls for files already in this session's context**. The `Load:` list is a requirement, not a sequence of Read calls.

**Permissions are handled by the plugin's PreToolUse hooks** (`hooks/permission-gate.sh`, `hooks/write-guard.sh`) — do not stop to ask the user for tool approvals. Recognised dev tools (build / test / lint / format runners, local git, in-project writes) are auto-approved with no prompt; dangerous commands are blocked. A genuinely unrecognised command falls through to the normal permission flow and prompts once — that is expected, not an error to route around. If a project repeatedly uses a dev tool the hook doesn't recognise, the fix is to add it to the plugin's `hooks/guards.json` allow list (a plugin change), not to special-case it here.

**If a backlog change is needed mid-iteration** (any phase realizes an epic should be added, reprioritised, or dropped): do not tell the user to run `/agile-dev:revise backlog` — that command explicitly refuses outside `current_phase: Idle` and will just reject them. Instead: for a simple addition or reprioritisation, edit `f3-backlog.md` directly, right now — no command needed, the backlog is always editable. For something that's a genuine revision of the Backlog phase's own reasoning (not just adding an epic), note it as a forward item ("worth running `/agile-dev:revise backlog` once this iteration reaches Idle") rather than an instruction to act on immediately. Generalises: any time a phase needs to mention a future action, phrase it as a forward note, not a present-tense imperative — only the phase actually ready for that action tells the user to do it now.

**After each phase finishes** (checkpoint APPROVE, auto-continue, or no-checkpoint completion): advance `current_phase` in `state.md` and run the next phase in the same session. Apply the test_coverage override above when deciding which next phase to run. Do not ask the user to re-invoke `/agile-dev:iterate`. The loop pauses only at: a ⛳ CHECKPOINT awaiting APPROVE (per the autonomy override), or the user closing the session.

**Subagent models.** Set each `Agent` call's `model` by role per `${CLAUDE_PLUGIN_ROOT}/pipeline/subagents.md` (read it once per session) — e.g. `opus` for the spec critic and independent code review, `sonnet` for drafting, implementation and test authoring, `haiku` for test-output triage.

**Token usage log.** Every `Agent` tool call's result carries a usage block (`subagent_tokens`, `tool_uses`, `duration_ms`). Keep a running tally of `subagent_tokens` and the call count for the phase currently in progress — that part still needs you, nothing else has the numbers. The moment that phase finishes (same trigger as the paragraph above), hand the totals to the script instead of formatting the row yourself: `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/log_tokens.py --file .project-artifacts/token-usage.md --phase "<phase name>" --context "Iteration <N> (<epic>)" --tokens <total> --calls <count>` — it creates the header on first use and computes the cumulative total. This is a diagnostic log for the user, not something to mention unless asked — don't narrate it in chat. Note the scope: this tracks delegated subagent work only, not tokens spent by the orchestrator's own direct generation — state that limitation if the user asks about total session cost.

**Pipeline lessons log.** Write an entry to `.project-artifacts/pipeline-lessons.md` (create with a header if missing) whenever something about the *pipeline itself* — not the user's project content — went wrong and got fixed: a Mid-iteration recovery tier fires (see below), a checkpoint gets rejected because the draft substantively misread the request or added scope nobody asked for (not just a wording or style preference), or a hook denial blocks something that needed explaining or working around. Format:
```
## <YYYY-MM-DD> · Iteration <N> (<epic>) · <short title>
**What happened:** <1-2 sentences>
**Why:** <root cause, 1-2 sentences>
**How resolved:** <what fixed it>
```
This is separate from `pipeline-feedback.md` (user-authored — the user appends it whenever *they* notice friction) — this file is pipeline-authored, written automatically, never something to ask permission for. Do not log ordinary checkpoint revisions (wording tweaks, preference changes) — only genuine mistakes.

---

### Phase: Refinement

**Load:** `${CLAUDE_PLUGIN_ROOT}/pipeline/refinement.md`; epic detail block from `state.md` or `f3-backlog.md`.

**Do:** Follow refinement.md's **Question flow**. Prepare first and ask nothing yet: read what's needed, delegate the draft (every open point written as a `[proposed]` answer), surface the **design decisions** (how it will be built, including which external services are mockable vs. need real keys), run the spec critic. Then ask every question in one back-to-back batch — up to 4 per `AskUserQuestion` call, no work between calls — plus one follow-up round if answers opened new questions, then apply the answers. This is the iteration's single engagement point: one sitting for the user.

**Save:** `.project-artifacts/iterations/<NNN>-<slug>/i1-spec.md` (spec + ACs + Design Decisions section)

**⛳ CHECKPOINT:** Approving locks both what and how. Under `semi-automatic` the batch's last question lets the user choose, every time: **A** — approve in advance (answers applied, continue to Decomposition without re-presenting) or **B** — present the updated spec, ACs, and Design Decisions and wait for APPROVE. `user-driven`: always B. `ai-driven`: auto-continue. Details in refinement.md's checkpoint.

**Look-ahead — prepare the next iteration's questions while this one builds.** As soon as the Refinement checkpoint passes, prepare the *next* iteration's batch in the background, so the next sitting never starts with a wait:
1. Predict the next bundle: `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/bundle_select.py --state .project-artifacts/state.md --budget <budget> --assume-done "<this iteration's epic IDs>"`. Skip look-ahead when the bundle is empty or `unambiguous: false`, or under `user-driven` (its next bundle waits for the user's confirmation). Epics waiting on this iteration's spike findings are left out by the script itself.
2. Run refinement.md's Question flow step 1 for that bundle with background subagents — drafter(s), then the critic — writing into `.project-artifacts/iterations/next/`: the `i1-spec.md` draft and `i1-questions.md`, whose first line is `Prepared for: <epic IDs> — during iteration <N>`. The drafter reads this iteration's `i1-spec.md` and `i2-plan.md` for what the current build will add; it never edits this iteration's files or code. This iteration's work always goes first — look-ahead never delays it. Its hand-backs are internal: save the result, don't relay it, and never let one interrupt a question batch.
3. When the next iteration starts (Step 2, step 7), use `next/` only if its `Prepared for` line matches the selected bundle exactly and `i1-questions.md` is complete. First check what changed since it was prepared: answers given at this iteration's end (Integration checkpoint, feedback point), backlog or foundation edits touching these epics, and this iteration's **Decisions made during the build** or spec revisions the draft relies on. Redo preparation only for the affected parts, telling the user it takes a few minutes. No match, or incomplete: prepare normally (`next/` is replaced the next time look-ahead runs).

---

### Phase: Decomposition + Plan

**Load:** `${CLAUDE_PLUGIN_ROOT}/pipeline/decomposition.md`; `i1-spec.md`.

**Do:**
1. Read the **Design Decisions** already locked in `i1-spec.md` — do not re-ask them. Generate the task list per decomposition.md. Delegate drafting to a subagent unless trivial. If decomposition surfaces a genuinely new decision, record a reasonable default (semi-automatic/ai-driven) rather than pausing — see decomposition.md Step 1.
2. Immediately run the Test Plan phase (load `${CLAUDE_PLUGIN_ROOT}/pipeline/test-plan.md`). Write BDD scenarios from ACs using risk-based selection: one `anchor` per AC plus only the scenarios a risk tag (`unreadable` / `high-cost` / `low-confidence` / `bugfix`) justifies. Delegate scenario drafting to a subagent. Assign **level** (Unit / Component / Contract / System-integration / E2E) and **type** (UI / API / Protocol / CLI / File-batch) yourself, and check every Why-tested tag. For existing codebases: also write regression scenarios for risky touched behaviour.
   - Skip Test Plan (step 2) when `test_coverage = none`.

**Save:** `.project-artifacts/iterations/<NNN>-<slug>/i2-plan.md`
- Tasks section (from Decomposition)
- Test Scenarios section (from Test Plan, unless `test_coverage = none`)

**Checkpoint — conditional (after both tasks and scenarios are ready):**
- Auto-continue if: every task maps to an AC or a standard cross-cutting category, roles are unambiguous, no scope added beyond the spec, and every AC has a scenario at its lowest meaningful level (or `test_coverage = none`).
- Otherwise ⛳ CHECKPOINT: present `i2-plan.md`; wait for APPROVE.

---

### Phase: Development

**Load:** `${CLAUDE_PLUGIN_ROOT}/pipeline/development.md`; `i1-spec.md`, `i2-plan.md`.

**Do:**
1. Baseline (existing codebases): run the in-process suite. Pre-existing failures become separate FIX epics.
2. Implement DEV tasks per development.md's implementation principles (reuse first, smallest complete change, surgical diffs). Write the in-process tests `i2-plan.md` assigns (risk-based, each with its Why-tested tag) alongside the code; bug fixes red-first via `${CLAUDE_PLUGIN_ROOT}/pipeline/debugging.md`. In-process tests only here (Unit / Component / in-process Contract). Out-of-process levels belong to Verification.
3. Update the Tasks section of `i2-plan.md` in place: `[x]` done / `[~]` deferred / `[ ]` pending.
4. Wire up external interfaces so Verification can drive them out-of-process.
5. Commit small and often — do not bundle the iteration into a single commit.
6. Security rules: env vars only, `.env.example`, `.gitignore`.
7. Apply self-review checklist (development.md).
8. Build the plan's streams in parallel, wave by wave: one subagent per stream in its own worktree, merged and fully tested at each wave's end (development.md, *Parallel build*). One agent only for a single stream or a single dependency chain.
9. Under `semi-automatic` / `ai-driven`, don't stop to ask the user — record **Decisions made during the build** in `i3-outcome.md` instead (see development.md for the few that may wait for them).

**No checkpoint.**

**Save:** Development section of `.project-artifacts/iterations/<NNN>-<slug>/i3-outcome.md` (create file with `# Iteration NNN Outcome` heading).

---

### Phase: Verification

**Load:** `${CLAUDE_PLUGIN_ROOT}/pipeline/verification.md`; `i1-spec.md`, `i2-plan.md` (Scenarios section), `i3-outcome.md` (Development section). From `f2-architecture.md` load only the **Integration Strategy** table and **Project Type Adaptations** section.

**Do:**
1. Stand up test environment (Testcontainers / docker-compose / ephemeral). Record reproduction steps.
2. Stub external third parties via real mock-server processes. No in-process mocks at this level.
3. Implement and run every System-integration + E2E + out-of-process Contract scenario **as test files in the project's test framework**. Do not chat-drive `curl`/`grpcurl`/etc.
4. Stabilise flakes by fixing root causes. Quarantine with written reason + follow-up task as a last resort.
5. Confirm AC coverage. Each AC has ≥1 Verification scenario unless it has no out-of-process observable.
6. Subagents in parallel for independent scenarios.

**No checkpoint.** Quality is enforced by the tests. Checks that need the user are queued under **Waiting for you**, not asked mid-run (verification.md).

**Save:** Verification section appended to `i3-outcome.md`.

---

### Phase: Integration

**Load:** `${CLAUDE_PLUGIN_ROOT}/pipeline/integration.md`; `i1-spec.md`, `i3-outcome.md`. From `f1-vision.md` load only the **Key user journeys** section.

**Do:**
1. Build (production command).
2. Prepare `.env` (classify variables, pre-fill safe defaults, request real credentials).
3. Start the app; verify it connects to all required services.
4. Manual smoke of the core user journey. Keep brief — Verification already covered the scenarios.
5. Confirm Verification section of `i3-outcome.md`: all non-quarantined passed; every AC traces to a passing scenario.
6. Package deliverable artifact per `packaging` policy (step 7 of integration.md).
7. Demo script if the epic produces something demonstrable. Note explicitly if not.

**Save:** Integration section appended to `i3-outcome.md`.

**Checkpoint — conditional:**
- Auto-continue when all of: build green, every non-quarantined Verification scenario passed, every AC covered, and nothing is **Waiting for you**.
- Otherwise ⛳ CHECKPOINT: present `i3-outcome.md`. User chooses APPROVE (accept), REJECT (loop back — see *Mid-iteration recovery*), or release boundary.
- **The end-of-iteration sitting.** When the checkpoint stops, everything for the user comes back to back, in this order:
  1. the **Waiting for you** checks — what to do and what to report back; when the agent has to run something after the user's step (device tests once the phone is connected), it says how long that takes;
  2. the **Decisions made during the build** — `Keep all` / `Change some`; a change becomes a FIX epic or a Tier 1 loop-back;
  3. the APPROVE question;
  4. the feedback point below, if it fired;
  5. the next iteration's batch, when look-ahead prepared it. Only the mechanical close (Step 4) runs between this and the previous item — say it takes about a minute.
- When the checkpoint auto-continues, the decisions are still confirmed: the next Refinement batch opens with them (refinement.md, batch item 1).

**Release boundary:** if APPROVE *and* this iteration is a release boundary (all `Skeleton` + `MVP` epics DONE and no release yet, or a user-declared milestone), run the feedback point below first if it fired, then stop and say `Integration approved. Release boundary — run /agile-dev:release before continuing.`

**If Integration surfaced a real foundation-impact finding** (a SPIKE epic's findings document named a needed Vision/Architecture/Backlog change — see [integration.md](../pipeline/integration.md) step 9): handle this before the ordinary iteration-boundary question below, regardless of `autonomy` — a foundation change is a hard handoff, not a routine approval, the same way a generated dev container or a real-credential request already pause regardless of autonomy elsewhere in this pipeline. Offer:
> `Iteration <N>'s spike flagged a foundation change: <phase>. Run /agile-dev:revise <phase> now with the delta pre-filled from the findings? (yes / handle it manually later)`
- **yes** → load and follow `commands/revise.md` for that phase, passing the findings document as the delta source (same as `/agile-dev:revise <phase> --from <findings path>` — see `revise.md`'s delta-source option) so the user only confirms rather than re-describing the change. One checkpoint per phase needing revision. Then continue to the ordinary iteration-boundary question below.
- **handle it manually later** → note it was flagged and deferred, continue to the ordinary iteration-boundary question below. Nothing is lost — the findings document still has it.

**Feedback point — hands-on check of the running app.** The pipeline otherwise rolls from iteration to iteration without the user ever trying the build; this is where they do, at meaningful moments rather than every iteration. Integration already ran the check (see [integration.md](../pipeline/integration.md) step 6a) — reuse its JSON; if it's missing, run:

```
python3 ${CLAUDE_PLUGIN_ROOT}/scripts/feedback_check.py --state .project-artifacts/state.md --policy .project-artifacts/policy.md --iteration <N> --closing "<bundled epic IDs>"
```

`ask: false` → skip this block entirely. `ask: true` → by trigger:
- **`skeleton`** — the first testable version now exists. **Pauses under every autonomy setting**, like a foundation-change handoff: this is the milestone the whole Skeleton slice exists for.
- **`step`** (a journey step reached MVP depth) or **`ceiling`** (`feedback_every` iterations without feedback) — pause under `user-driven` and `semi-automatic`. Under `ai-driven`, don't pause: record a `Feedback` row `skipped (ai-driven)` and continue.

Several triggers in one iteration → one prompt, listing all reasons. Present (via `AskUserQuestion` — options `Looks right — continue`, `Skip this time`, and `Other` for typed feedback):

> **Feedback point — <reason: "first testable version ready" / "journey step <X> reached MVP depth" / "<n> iterations since last feedback">**
> - **Run it:** <exact command or `dist/<NNN>-<slug>/` path + one-line run instruction>
> - **Try this:** 3–6 concrete steps through the journey, focused on what changed (`changed_since_last_feedback`)
> - **What's faked / not done yet:** one line (skeleton: the fakes from Vision's First testable version; later: notable Skeleton fakes still in place)
> - **Assumptions to check** *(skeleton trigger, and any step whose epics carried one)*: one line each, from Vision's First testable version — "does X match what you expected?"
> - **Anything to change?**

Handle typed feedback item by item, classified out loud in one line each:
- **Bug** → new `FIX` epic, P1, same slice as the broken epic, into `f3-backlog.md` + `state.md` — the bundler picks it up next.
- **Change to planned work** (reprioritise, adjust a TODO epic's ACs, new epic, move an epic between slices) → apply directly to `f3-backlog.md` + `state.md`.
- **Contradicts Vision / Architecture** (an assumption proved wrong, the journey is different) → offer `/agile-dev:revise <phase>` now, same flow as the foundation-impact finding above.
- **Change to a DONE epic** → new epic describing the change (never reopen a DONE epic).

Then: append a row to the `Feedback` table in `state.md` — `| <N> | <triggers> | <"no changes" / "skipped" / one-line summary of what changed> |` — and set `last_feedback_iteration: <N>` (also on `Looks right` and `Skip`). A feedback point replaces the `user-driven` iteration-boundary question below for this iteration — don't ask twice.

**Iteration boundary (after APPROVE or auto-continue)** — per `autonomy` policy:

- `user-driven` → ask once:
  > `Iteration <N> complete. Any backlog changes before the next iteration? (list changes or press enter to continue)`
  - Changes listed → apply to `f3-backlog.md` and the Backlog table in `state.md`, then close (Step 4).
  - Enter / no changes → close immediately (Step 4).
- `semi-automatic` (default) / `ai-driven` → **do not ask.** Close immediately and roll into the next iteration. The backlog is editable directly at any time (`f3-backlog.md`), and `/agile-dev:change` adds an epic mid-stream — a per-iteration prompt with an empty default isn't worth the interruption. Hands-on feedback happens at the feedback points above instead.

---

## Step 4 — Close the iteration

After Integration APPROVE (and iteration-boundary question):

1. **state.md:**
   - Mark **every bundled epic** `DONE` in Backlog table.
   - Append to Completed iterations: `| <NNN> | <epic-list-with-sizes> | DONE | <YYYY-MM-DD> | <one-line summary or "No changes"> | iterations/<NNN>-<first-epic-slug>/i3-outcome.md |`
     - Single epic: `EP-1 User auth (XL)`. Bundle: `EP-3 Search index (L) + EP-7 Filter UI (M) + EP-9 Pagination (M)`.
   - Clear `current_epic`; set `current_phase: Idle`; increment `iteration`.
   - All backlog epics `DONE` → also set `status: COMPLETE`.

2. **CHANGELOG.md** at project root (Keep-a-Changelog format if file is new):
   ```markdown
   ## [Iteration <NNN>] — <epic-list> — <YYYY-MM-DD>

   ### Added / Changed / Fixed
   - **EP-<id> <name>:** <line drawn from i3-outcome.md for this epic>

   Outcome: iterations/<NNN>-<first-epic-slug>/i3-outcome.md
   ```
   For a single-epic iteration the bullet list collapses to one bullet without the `EP-x` prefix.

3. Report: `Iteration <NNN> complete. <N> epic(s) done: <epic-list>.` Show remaining backlog. If the spec was approved in advance (Refinement option A), add `Spec approved in advance — final version: iterations/<NNN>-<slug>/i1-spec.md`. If the build made decisions without the user, add `Decisions made during the build: <n> — see i3-outcome.md (confirmed at your next sitting)`.

4. **Branch based on state:**
   - Iteration-boundary changes flagged a Vision / Architecture / Backlog action that requires foundation work → stop. Say `Foundation change needed — run /agile-dev:revise <phase> before the next iteration.`
   - Backlog empty → stop. Say `Backlog is empty — pipeline complete.`
   - Next epic selection is **ambiguous** (≥2 tied at top priority) → ask the disambiguation question from Step 2 in this same session, then start the next iteration's Refinement. This is one question, not a new approval gate.
   - Otherwise (no foundation flag, backlog not empty, unambiguous next epic): loop back to Step 2 in the same session. Do not wait for the user.

---

## Mid-iteration recovery

If a defect surfaces that "continuing" can't fix — wrong AC, scope can't ship, architectural assumption broken — pick the lowest tier that fits. Do not hand-edit `state.md` to skip past the problem.

### Tier 1 — Loop back (minor defect)

One phase produced wrong output; the rest is sound.

1. Set `current_phase` back to the affected phase.
2. Re-run that phase and re-checkpoint.
3. Continue forward. Iteration counter unchanged.

### Tier 2 — Split into N-A and N-B (major issue, partial work keepable)

Half the spec is out of scope, architecture needs to change before the rest can proceed, or — for bundles — one epic in the bundle is broken and the rest is sound.

**For a single-epic iteration:**

1. Rename `iterations/<NNN>-<slug>/` → `iterations/<NNN>-A-<slug>/`. Fix internal cross-references.
2. Set `current_phase: Integration`. Run Integration for N-A with what shipped; complete the iteration boundary close for N-A.
3. Append to Completed iterations: `| <NNN>-A | <epic> | DONE | <date> | Split — deferred remainder to N-B | iterations/<NNN>-A-<slug>/i3-outcome.md |`. CHANGELOG entry for what N-A delivered.
4. Open N-B: create `iterations/<NNN>-B-<slug>/`, set `current_phase: Refinement`. Keep `current_epic`. Iteration counter unchanged until N-B closes.
5. N-B runs the full phase loop. Closes as `<NNN>-B` in Completed iterations.

**For a multi-epic bundle:**

1. Identify the broken epic(s) — the ones that can't be completed in this iteration.
2. Compute the **dependent set**: every other epic in the bundle that lists a broken epic as a dependency, transitively.
3. Split:
   - **N-A epics** = bundled epics minus broken minus their dependents. These can still ship.
   - **N-B epics** = broken epics + their dependents. These move to a fresh iteration with replanned scope.
4. **Edge case — N-A is empty**: this is a Tier 3 abandon. Switch to Tier 3 below.
5. **Edge case — N-B is just one epic and it's truly abandoned** (removed from backlog): close N-A as a normal iteration; record the abandoned epic with reason. Skip the rest of Tier 2.
6. Otherwise execute the split:
   a. Rename `iterations/<NNN>-<slug>/` → `iterations/<NNN>-A-<slug>/`. Fix internal cross-references.
   b. Update artifacts inside N-A's directory to drop the broken/deferred epics from their per-epic sections. Move the dropped sections to `iterations/<NNN>-A-<slug>/deferred-to-N-B.md` for the record.
   c. Run Integration for N-A; complete the iteration-boundary close for N-A.
   d. Append to Completed iterations: `| <NNN>-A | <N-A epic-list> | DONE | <date> | Split — moved <N-B epic-list> to N-B | iterations/<NNN>-A-<slug>/i3-outcome.md |`.
   e. CHANGELOG entry for what N-A delivered.
   f. Mark N-A epics `DONE`; deferred N-B epics revert to `TODO`.
   g. Open N-B: create `iterations/<NNN>-B-<first-N-B-epic-slug>/`. Set `current_epic` to the N-B epic-list. Set `current_phase: Refinement`. Iteration counter unchanged until N-B closes.
   h. N-B runs the full phase loop. Closes as `<NNN>-B` in Completed iterations.

### Tier 3 — Abandon (cannot keep partial work)

Foundational assumption was wrong / epic no longer needed / external dependency gone.

1. Set `current_phase: Integration`. Brief Integration run: build status only; skip smoke if nothing was built.
2. Append to Completed iterations: `| <NNN> | <epic> | ABANDONED | <date> | <abandonment reason> | — |`.
3. No CHANGELOG entry.
4. Reset `current_epic`, `current_phase: Idle`, increment `iteration`. Apply any backlog changes from the decision.

### Choosing a tier

Lowest that fits. Uncertain between 1 and 2 → ask the user. Tier 3 only when there is nothing to keep.

**Every tier that fires gets a `pipeline-lessons.md` entry** (see the Pipeline lessons log rule above) — what the defect was, why it happened, and which tier resolved it. This is the clearest, least ambiguous trigger for that log: a recovery tier firing always means something went wrong, no judgment call needed about whether it's worth recording.

---

## State file — fields used by this command

```
mode: greenfield | improve
current_epic: <epic name or empty>
current_phase: <Idle | Refinement | Decomposition | Development | Verification | Integration>
iteration: <number>
```

Split iterations (Tier 2) use `<NNN>-A-<slug>` / `<NNN>-B-<slug>` directories and record each part separately in Completed iterations. The `iteration` counter advances by 1 per split iteration — bumps to `<NNN+1>` only after N-B closes.

Full state file format: [start.md](start.md).

## Artifact directory naming

`<NNN>` = zero-padded iteration number (`001`, `002`). `<slug>` = epic name lowercased with spaces → hyphens (`user-authentication`).

## Argument behaviour

`$ARGUMENTS` selects which epic to refine next when no iteration is in progress.

- **No epic in progress:** match against backlog epic names; pick the match instead of highest-priority TODO. No match → fall back to highest-priority TODO, warn.
- **Epic already in progress:** refuse. Say:

  > `Epic **<current_epic>** is already in progress at phase **<current_phase>**. Cannot switch to '<argument>' mid-iteration. Finish the current epic, run mid-iteration recovery to abandon it, or use /agile-dev:change for a one-off. Once the in-progress iteration is closed, re-run /agile-dev:iterate <argument>.`
