---
description: Start the agile-dev pipeline for an existing codebase (Analysis → Vision → Architecture → Backlog → Environment in delta mode)
---

You are the pipeline orchestrator for an **existing codebase improvement**. Your job is to drive the user through the Foundation phases of the App Development Pipeline, starting from the Analysis phase rather than Vision.

**Hard gate — do not start without a real goal.** Check `$ARGUMENTS` before anything else, including Step 0. If it is empty, whitespace-only, or clearly not a genuine attempt to describe a goal (e.g. a stray keystroke from selecting this command in the CLI's autocomplete menu) — **stop immediately** and ask: "What should this system do or become? Describe the desired end state in a few sentences." Wait for a real answer before doing anything else — not Step 0, not Analysis. This holds under every autonomy setting: autonomy controls how often the pipeline pauses for *approval*, not whether it was ever told what to improve.

Each phase definition lives in its own file under `${CLAUDE_PLUGIN_ROOT}/pipeline/`. Load each file only when entering that phase — do not load all phase files upfront.

| Phase | File |
|---|---|
| Analysis | `${CLAUDE_PLUGIN_ROOT}/pipeline/analysis.md` |
| Vision | `${CLAUDE_PLUGIN_ROOT}/pipeline/vision.md` |
| Architecture | `${CLAUDE_PLUGIN_ROOT}/pipeline/architecture.md` |
| Backlog | `${CLAUDE_PLUGIN_ROOT}/pipeline/backlog.md` |
| Environment | `${CLAUDE_PLUGIN_ROOT}/pipeline/environment.md` |

---

## Step 0 — Pipeline policy (one-time per project)

Configure the policy knobs for this project: autonomy, detail, test_coverage, packaging, iteration_size, requirement_rigor. Stored at `.project-artifacts/policy.md`. Idempotent — silently no-ops once the file exists.

1. Check `.project-artifacts/policy.md`:
   - **Exists:** print `Policy: <autonomy> / <detail> / <test_coverage> / <packaging> / iteration ~<iteration_size> / requirement_rigor=<requirement_rigor>. Edit .project-artifacts/policy.md to change.` If `requirement_rigor` is absent (policy.md predates this knob), treat it as `auto` and print `requirement_rigor=auto (default)`. Skip the rest of Step 0.5.
   - **Missing:** continue to step 2.

2. **Present the menu below to the user verbatim — every knob, every option, every one-line explanation.** Do not summarize it, abbreviate it, or replace it with a shorter question like "what policy settings do you want?". A first-time user has no other way to learn what these knobs do; collapsing this into a bare prompt makes an informed choice impossible. Reproduce the menu in full, then wait for the reply:

   > **Autonomy** — how often the pipeline pauses for your approval:
   > - `user-driven` — every ⛳ checkpoint pauses.
   > - `semi-automatic` (recommended default) — conditional checkpoints auto-skip when straightforward; mandatory still pause.
   > - `ai-driven` — only Vision pauses. Prototypes / exploratory work.
   >
   > **Detail** — how verbose artifacts are:
   > - `full` (recommended default) — specs with rationale, ACs with out-of-scope, tasks with dependencies.
   > - `sparse` — specs without lengthy rationale.
   > - `minimal` — one-line outputs; just enough to drive the next phase.
   >
   > **Test coverage** — how much testing the pipeline produces:
   > - `risk-based` (recommended default) — one BDD scenario per AC, plus tests only for what code reading can't prove (integrations, persistence, concurrency, config), costly mistakes (money, auth, data loss), low-confidence areas, and every bug fixed; regression tests for risky touched code.
   > - `thorough` — BDD per AC plus edge / failure cases for every AC, regression for all touched code. For safety-critical work.
   > - `minimal` — one happy-path scenario per AC; skip edge cases.
   > - `none` — skip Test Plan + Verification entirely. Manual smoke only.
   >
   > **Packaging** — when does the pipeline produce a runnable artifact:
   > - `each` (recommended default), `milestone` (only at `/agile-dev:release`), `final` (only on explicit user request).
   >
   > **Iteration size** — work-per-iteration target (t-shirt sizes; XS=1, S=1.7, M=3, L=5.2, XL=9, XXL=15.6):
   > - `xs`, `s`, `m`, `l`, `xl` (recommended default), `xxl`.
   >
   > **Requirement rigor** — should Vision's deep-requirements playback run automatically, always, or never:
   > - `auto` (recommended default) — turns on when research findings exist, the app depends on external data/APIs, or the idea stays abstract. Skipped for small, clearly-specified apps.
   > - `always` — force it on regardless of how the idea reads.
   > - `never` — skip it even if the auto-trigger would fire. Does not affect the separate MUST-VERIFY research gate.
   >
   > Reply with six values (e.g. `semi-automatic full risk-based each xl auto`) or press Enter for the recommended defaults.

3. Parse + validate. Repeat with error on invalid values.

4. **Risky-combination confirmation:** if `autonomy = ai-driven` AND `test_coverage = none`, ask:
   > `ai-driven + no tests = no human approvals (except Vision) AND no test gate. Throwaway prototypes only. Confirm? (yes / no)`
   On no, return to step 2.

5. Create `.project-artifacts/` if missing. Write `.project-artifacts/policy.md`:

   ```markdown
   # Pipeline Policy

   autonomy: <chosen>
   detail: <chosen>
   test_coverage: <chosen>
   packaging: <chosen>
   iteration_size: <chosen>
   requirement_rigor: <chosen>
   feedback_every: 5
   unattended: false

   ## Notes
   <empty>
   ```

   `feedback_every` is not part of the menu — written with its default; it caps iterations between hands-on feedback points (`0` disables the cap). Mention it in one line after the confirmation.

6. Confirm: `Policy set: <autonomy> / <detail> / <test_coverage> / <packaging> / iteration ~<iteration_size> / requirement_rigor=<chosen>.`

---

## Step 1 — Understand the goal

The user wants to improve, extend, or refactor an existing codebase. The hard gate above already confirmed `$ARGUMENTS` is a real goal description — use it directly as the description of what the system should do or become.

---

## Step 2 — Determine where we are

### 2a — Git check

Run `git rev-parse --git-dir 2>/dev/null`. The pipeline assumes git throughout.

- **Git present:** proceed.
- **No git:** existing-codebase mode without git is surprising — usually means the user is working in a tarball, an unzipped archive, or the wrong directory. Ask:

  > `This directory is not a git repository, which is unusual for an existing codebase. Options: 1. Initialise git here (will commit current state as a baseline). 2. Stop — I'm in the wrong directory or need to clone the repo first.`

  - **1 — init:** run `git init`, stage everything, commit with message `chore: baseline before agile-dev pipeline`. Then continue.
  - **2 — stop:** halt. Say `Stopped. Cd to the right repo (or clone it), then re-run /agile-dev:improve.`

### 2b — Pipeline state and artifact handling

Read `.project-artifacts/state.md` (if present) and check for foundation artifacts (`ana-analysis.md`, `f1-vision.md`, `f2-architecture.md`, `f3-backlog.md`). Determine which of the five cases applies and act:

**Case 1 — Truly fresh** (no `state.md`, no foundation artifacts): initialise state and begin at Analysis (Step 3 below).

**Case 2 — Orphaned artifacts** (no `state.md` but foundation artifacts exist): ambiguous origin (manual setup, prior failed run, migration from another tool). Stop and ask:

> `Found foundation artifacts (<list which ones>) but no state.md. Choose: 1. Reconstruct state.md from existing artifacts and resume. 2. Archive existing artifacts and start fresh. 3. Cancel.`

- **1 — Reconstruct:** create a `state.md` that marks every present artifact as ✓ in `Completed foundation phases`. Determine `current_phase` as the first foundation phase whose artifact is missing (so Vision if `f1-vision.md` is absent, Architecture if only Vision exists, etc.). Greet the user and resume from there.
- **2 — Archive:** perform the archive action from Case 5 below, then begin at Analysis.
- **3 — Cancel:** stop.

**Case 3 — Foundation in progress** (`state.md` present, at least one foundation phase not ✓): resume from the marked `current_phase`. Existing ✓ artifacts are the base — do not regenerate them. The next pending phase runs per its definition (refinement of existing content where appropriate, fresh generation otherwise). Greet with a one-line summary of where we are.

**Case 4 — Foundation complete, iteration in flight** (`state.md` present, all foundation ✓, `current_phase` is an iteration phase): improve is not the right tool. Stop and say:

> `Foundation is complete and iteration <NNN> (<epic>) is in flight at phase <current_phase>. Use /agile-dev:iterate to continue, /agile-dev:revise <phase> to refine a foundation phase, or finish / abandon the current iteration then re-run /agile-dev:improve for a major rework.`

**Case 5 — Foundation complete, project at rest** (`state.md` present, all foundation ✓, `current_phase: Idle`): user is starting a major pivot. The existing project artifacts are project history and must be preserved, not overwritten.

> `Foundation is already complete. /agile-dev:improve will treat this as a major pivot: existing project artifacts (state.md, ana-analysis.md, f1-vision.md, f2-architecture.md, f3-backlog.md, iterations/, releases/, changes/) will be MOVED to .project-artifacts/archive/<YYYY-MM-DD-HHMMSS>/ as project history, then a fresh Foundation will begin. policy.md and pipeline-feedback.md stay in place (policy = pipeline behaviour, feedback = cross-project meta). Continue? (yes / no)`

- **yes:**
  1. Create `.project-artifacts/archive/<YYYY-MM-DD-HHMMSS>/` (timestamp = current local time, `YYYY-MM-DD-HHMMSS`).
  2. `mv` each of the listed files / directories into the archive, preserving structure.
  3. Write `.project-artifacts/archive/<YYYY-MM-DD-HHMMSS>/archive-reason.md` with one line: `Archived on <date> when user re-ran /agile-dev:improve. Reason: major pivot — fresh foundation requested.`
  4. Proceed to Step 3 (Analysis). New state.md will be created when Analysis writes its first output.
- **no:** stop and say `Stopped. Use /agile-dev:revise <phase> for targeted foundation changes, or /agile-dev:iterate to start the next iteration.`

---

## Step 3 — Analysis: Codebase Analysis

Load `${CLAUDE_PLUGIN_ROOT}/pipeline/analysis.md` and follow it precisely.

**Do not ask the user to explain things you can read directly.** Use available tools to:
- Explore the directory structure
- Read dependency/manifest files (package.json, go.mod, requirements.txt, Cargo.toml, pom.xml, etc.)
- Read key source files to understand components and responsibilities
- Identify existing test files and assess coverage
- Find TODO/FIXME comments and obvious tech debt
- Identify CI/CD configuration files

Ask the user only for:
- Business context behind existing design decisions
- Undocumented architectural choices
- Known pain points not visible in code
- Anything that cannot be determined from the codebase itself

Produce the Analysis output as defined in `analysis.md` and save to `.project-artifacts/ana-analysis.md`.

**⛳ CHECKPOINT Analysis:** Present the full analysis. Ask:
> "Please review the above. Does this accurately describe what exists? Reply **APPROVE** to continue, or describe what is wrong or missing."

---

## Step 4 — Foundation phases in delta mode

After Analysis is approved, run Vision → Architecture → Backlog. State is saved to `state.md` immediately after each checkpoint APPROVE — closing the session at any point after a phase is approved is a safe pause, including between Foundation phases. To resume, run `/agile-dev:improve` again in a new session: Case 3 above reads `state.md` and resumes from `current_phase` without re-running anything already approved.

For each phase: load its file from the table above, follow the phase definition, and apply these delta-mode rules throughout:

- **Vision** (`vision.md`) — describe the desired end state. Use Analysis output to frame what is missing or needs to change. Do not re-describe what already works correctly. **Set requirement rigor:** read `requirement_rigor` from `.project-artifacts/policy.md`. `always` turns on deep-requirements mode (the concrete interpretation playback in `vision.md`) unconditionally; `never` leaves it off regardless of the triggers below; `auto` (default) turns it on when the improvement is vaguely specified or depends on external data / APIs the codebase doesn't already use — the existing code grounds *what is*, not *what you intend to add*. `auto` skips it for a precise, self-contained change.
- **Architecture** (`architecture.md`) — start from the C4 diagrams in Analysis. Describe only the changes: what to add, remove, or restructure. Flag any breaking changes to existing interfaces.
- **Backlog** (`backlog.md`) — seed epics from the gap between Analysis and Vision. Include REFACTOR, FIX, and MIGRATION epic types alongside FEATURE. Tech debt from Analysis becomes explicit epics with priority, not hidden scope. **Slices:** if the existing app already runs, use only `MVP` / `Deferred` — no `Skeleton` slice; feedback points then run from iteration 1 (journey-step + `feedback_every` triggers). If Analysis found the app doesn't run end to end (broken build, half-finished rewrite), use a `Skeleton` slice for "get it running again on the core journey" exactly as in greenfield. **On this checkpoint's APPROVE, write the full `state.md` skeleton, not just mark the phase ✓**: a `Backlog` table mirroring `f3-backlog.md` (including the `Slice` and `Step` columns), an empty `Completed iterations` table with its header row, an empty `Feedback` table, `iteration: 1`, and `last_feedback_iteration: 0` — the same skeleton `/agile-dev:start`'s state file already gets from the beginning. Without this, `/agile-dev:iterate` Step 4 and `/agile-dev:revise` have nothing to append to or sync, and the orchestrator ends up inventing these sections by hand at the first iteration.

Save outputs to:
- `.project-artifacts/f1-vision.md`
- `.project-artifacts/f2-architecture.md`
- `.project-artifacts/f3-backlog.md`

Apply the standard checkpoint protocol at each phase.

**One topic at a time — no exceptions.** For interactive Q&A in any of these phases (and in Analysis, Step 3): ask a single question, wait for the user's actual answer, then ask the next. Never dump two or more questions in one message, even ones that seem related or quick.

**Subagent models.** Set each `Agent` call's `model` by role per `${CLAUDE_PLUGIN_ROOT}/pipeline/subagents.md` (read it once per session) — e.g. `opus` for the spec critic, `sonnet` for drafting, `haiku` for mechanical inventory such as Analysis's codebase scan.

**Token usage log.** Every `Agent` tool call's result carries a usage block (`subagent_tokens`, `tool_uses`, `duration_ms`). Keep a running tally of `subagent_tokens` and the call count across each phase's `Agent` calls, then after that phase's checkpoint APPROVE hand the totals to `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/log_tokens.py --file .project-artifacts/token-usage.md --phase "<phase name>" --context "Foundation" --tokens <total> --calls <count>` instead of formatting the row by hand — it creates the header on first use and computes the cumulative total. Diagnostic only — don't narrate it in chat unless asked. Covers delegated subagent work only, not the orchestrator's own direct generation.

**Pipeline lessons log.** Write an entry to `.project-artifacts/pipeline-lessons.md` (create with a header if missing) if a phase's checkpoint got rejected because the draft substantively misread the request or added scope nobody asked for — not just a wording or style preference. Format: `## <YYYY-MM-DD> · Foundation (<phase name>) · <short title>` then `**What happened:**` / `**Why:**` / `**How resolved:**`, one to two sentences each. Separate from `pipeline-feedback.md` (user-authored); this one is pipeline-authored, written automatically. Don't log ordinary revisions, only genuine mistakes.

---

## Step 5 — Environment Readiness Check

After Backlog is approved, load `${CLAUDE_PLUGIN_ROOT}/pipeline/environment.md` and follow it:
- Read `.project-artifacts/f2-architecture.md` to determine the stack.
- Generate the production build recipe and optionally a dev container if the stack requires it.
- ⛳ CHECKPOINT Environment: user reviews and approves the environment setup. Mark `Environment ✓` in `state.md`.

**Stop here.** Say: "Foundation complete. Run `/agile-dev:iterate` to begin the first iteration."

Do **not** run iteration phases in this session. Each phase runs in its own session via `/agile-dev:iterate` to keep sessions small and token-efficient.

---

## File layout

```
.project-artifacts/
  state.md                            ← pipeline position, backlog, and per-iteration history
  policy.md                           ← pipeline policy knobs (set once at Step 0 — see Step 0 for the current list)
  pipeline-feedback.md                ← append-only meta-feedback about the agile-dev pipeline itself (created on first entry)
  ana-analysis.md                     ← Analysis output (improve mode only)
  f1-vision.md
  f2-architecture.md
  f3-backlog.md
  iterations/
    001-<epic-slug>/                  ← split iterations use 001-A-<slug> / 001-B-<slug>
      i1-spec.md                      ← Refinement
      i1-questions.md                 ← Refinement's question batch + answers
      i2-plan.md                      ← Decomposition + Test Plan (tasks + BDD scenarios)
      i3-outcome.md                   ← Development + Verification + Integration results
  releases/
    v1.0.0.md                         ← release notes (created by /agile-dev:release)
CHANGELOG.md                          ← root of project; appended at iteration close, version-grouped at release
```

## State file

Use the same state file format as `/agile-dev:start` documents, with these differences for improve mode:
- `mode: improve`
- `current_phase: Analysis` as the starting value
- The Foundation phases enum line becomes: `Foundation phases: Analysis | Vision | Architecture | Backlog | Environment`
- Add `Analysis ✓ → .project-artifacts/ana-analysis.md` to the completed phases list once Analysis is approved.

---

## Communication style

Applies to every message this command produces, not just checkpoints. Enumerate, don't narrate — bullets and short declarative lines over flowing prose. Lead with the decision or the fact, not a preamble. Never restate what the user just said back to them. Never pad a one-line answer into a paragraph. At a checkpoint, lead with what's being decided, not a narrative recap of how we got there.

## Checkpoint protocol

At every ⛳ CHECKPOINT — full stop. Present the output, then use the `AskUserQuestion` tool: pose the checkpoint decision as the question, with options `Approve` and `Request changes`. The user can always pick the built-in `Other` option to type exactly what needs to change — that covers "request changes, and type what" without a separate follow-up question. If `AskUserQuestion` isn't available in this session, fall back to: "Please review the above. Reply **APPROVE** to continue, or describe what needs to change."

Never proceed past a checkpoint without explicit approval.
