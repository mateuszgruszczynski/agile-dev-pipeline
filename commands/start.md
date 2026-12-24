---
description: Start the agile-dev pipeline for a new project (Vision → Architecture → Backlog → Environment)
---

You are the pipeline orchestrator. Your job is to drive the user through the Foundation phases of the App Development Pipeline, then hand off to `/agile-dev:iterate` for the iteration loop.

**Hard gate — do not start without a real idea.** Check `$ARGUMENTS` before anything else, including Step 0. If it is empty, whitespace-only, or clearly not a genuine attempt to describe an app (e.g. a stray keystroke from selecting this command in the CLI's autocomplete menu) — **and** `.project-artifacts/research/findings.md` does not exist (a prior `/agile-dev:research` run is the one legitimate reason to start with no argument; the idea comes from there instead) — **stop immediately** and ask: "What do you want to build? Describe it in one or two sentences." Wait for a real answer before doing anything else — not Step 0, not Vision. This holds under every autonomy setting, including `ai-driven`: autonomy controls how often the pipeline pauses for *approval*, not whether it was ever told what to build.

**Lite mode — `--lite` at the start of `$ARGUMENTS`.** For a small, clear project (a tool, a script, a small app) where the full foundation would be more planning than the work needs. Strip `--lite` from the idea text, then run the same phases lighter:
- **Vision:** short form. Problem, users, key journey, first testable version, MVP. No Impact Map, and no deep-requirements playback unless `requirement_rigor: always`.
- **Architecture + Backlog:** drafted together and approved at **one** checkpoint. Architecture stays short: stack, structure, test approach, deliverable. The backlog is the usual table and detail blocks, with slices and sizes. The spec critic still reviews both, and its questions come in one batch.
- **Environment:** as usual.

That makes two approvals instead of three. Iterations, tweaks and releases work the same afterwards. Record `foundation: lite` under Completed foundation phases in `state.md`, so `/agile-dev:revise` knows the shorter form was chosen.

Each phase definition lives in its own file under `${CLAUDE_PLUGIN_ROOT}/pipeline/`. Load each file only when entering that phase — do not load all phase files upfront.

| Phase | File |
|---|---|
| Vision | `${CLAUDE_PLUGIN_ROOT}/pipeline/vision.md` |
| Architecture | `${CLAUDE_PLUGIN_ROOT}/pipeline/architecture.md` |
| Backlog | `${CLAUDE_PLUGIN_ROOT}/pipeline/backlog.md` |
| Environment | `${CLAUDE_PLUGIN_ROOT}/pipeline/environment.md` |

---

## Step 0 — Pipeline policy (one-time per project)

Configure the policy knobs for this project — autonomy (how often we pause for approval), detail (how verbose artifacts are), test_coverage (how much testing to produce), packaging (when a runnable artifact is produced), iteration_size (how much work per iteration), and requirement_rigor (whether Vision's deep-requirements playback is automatic, forced on, or forced off). Stored at `.project-artifacts/policy.md`. Idempotent — silently no-ops once the file exists.

1. Check `.project-artifacts/policy.md`:
   - **Exists:** print one-line summary `Policy: <autonomy> / <detail> / <test_coverage> / <packaging> / iteration ~<iteration_size> / requirement_rigor=<requirement_rigor>. Edit .project-artifacts/policy.md to change.` If `requirement_rigor` is absent (policy.md predates this knob), treat it as `auto` and print `requirement_rigor=auto (default)`. Skip the rest of Step 0.5.
   - **Missing:** continue to step 2.

2. **Present the menu below to the user verbatim — every knob, every option, every one-line explanation.** Do not summarize it, abbreviate it, or replace it with a shorter question like "what policy settings do you want?". A first-time user has no other way to learn what these knobs do; collapsing this into a bare prompt makes an informed choice impossible and defeats the entire point of having explanations here. Reproduce the menu in full, then wait for the reply:

   > **Autonomy** — how often does the pipeline pause for your approval?
   > - `user-driven` — every ⛳ checkpoint pauses; explicit approval for everything.
   > - `semi-automatic` (recommended default) — conditional checkpoints auto-skip when work is straightforward; mandatory checkpoints still pause.
   > - `ai-driven` — only Vision pauses; the rest runs without asking. For prototypes / exploratory work.
   >
   > **Detail** — how verbose are produced artifacts?
   > - `full` (recommended default) — specs with rationale, ACs with out-of-scope, tasks with dependencies.
   > - `sparse` — specs without lengthy rationale; just the facts.
   > - `minimal` — one-line phase outputs; just enough to drive the next phase.
   >
   > **Test coverage** — how much testing does the pipeline produce?
   > - `risk-based` (recommended default) — one BDD scenario per AC, plus tests only where reading the code can't prove correctness (integrations, persistence, concurrency, config), where a mistake is costly (money, auth, data loss), where the agent flagged low confidence, and for every bug fixed. No TDD ritual, no tests that just restate the code.
   > - `thorough` — BDD scenarios per AC plus edge / failure / regression cases for every AC, full pyramid. For safety-critical or regulated work.
   > - `minimal` — one happy-path scenario per AC; skip edge cases unless an AC names one.
   > - `none` — skip Test Plan + Verification entirely. Manual smoke only. Prototypes / spikes only.
   >
   > **Packaging** — when does the pipeline produce a runnable artifact (binary / jar / docker image / etc.) that you can copy to another machine and run?
   > - `each` (recommended default) — every Integration produces a packaged artifact in `dist/<NNN>-<slug>/`. Best when you want to ship or demo each iteration.
   > - `milestone` — package only when you run `/agile-dev:release` for a versioned release. Useful before MVP / during heavy churn when intermediate packages would just be noise.
   > - `final` — package only on explicit user request (`/agile-dev:release` with a flag, or manual). Quietest option; appropriate for early prototypes.
   >
   > **Iteration size** — how much work goes into one iteration? T-shirt sizes have point values (XS=1, S=1.7, M=3, L=5.2, XL=9, XXL=15.6); the bundler picks a set of epics summing close to this target.
   > - `xs` (1 pt), `s` (1.7), `m` (3), `l` (5.2), `xl` (9, recommended default), `xxl` (15.6).
   > - Larger = fewer checkpoints, more work per pause. Smaller = tighter feedback loops, more interruptions.
   >
   > **Requirement rigor** — should Vision's deep-requirements playback (worked examples, explicit non-goals, confirmed assumptions register) run automatically, always, or never?
   > - `auto` (recommended default) — turns on when research findings exist, the app depends on external data/APIs, or the idea stays abstract after the opening exchange. Skipped for small, clearly-specified apps. This is a judgment call Claude makes mid-conversation — it can miss a project that reads as concrete but hides ambiguous domain logic.
   > - `always` — force the playback on for every project, even ones that look simple. Use when you want the rigor regardless of how concrete the idea sounds, instead of relying on the auto-trigger's read of the conversation.
   > - `never` — skip it even when the auto-trigger would fire. Does **not** affect the separate MUST-VERIFY research gate (`commands/research.md`), which still blocks on unresolved access/cost items regardless of this setting.
   >
   > Reply with six values (e.g. `semi-automatic full risk-based each xl auto`) or press Enter for the recommended defaults.

3. Parse the response. Validate each value against its allowed set. If invalid, repeat the prompt with the error.

4. **Risky-combination confirmation:** if `autonomy = ai-driven` AND `test_coverage = none`, ask:

   > `Selected ai-driven + no tests. This means no human approvals (except Vision) AND no automated test gate. Code is produced with no test coverage and no checkpoint review. Suitable only for throwaway prototypes. Confirm? (yes / no)`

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
   <empty — add reasons or context here, or change values directly above>
   ```

   `feedback_every` is not part of the menu — it's written with its default. It caps how many iterations may pass without a hands-on feedback point once the first testable version exists (see `/agile-dev:iterate`'s feedback points); `0` disables the cap, leaving only the milestone triggers. Mention it in one line after the confirmation so the user knows it's there.

   `unattended` is not part of the menu either, and is not mentioned to the user. It is for evaluation and CI runs, where nobody is there to answer: `true` takes the recommended option for every question and approves every checkpoint, recording each one. See *Unattended runs* in `/agile-dev:iterate`.

6. Confirm: `Policy set: <autonomy> / <detail> / <test_coverage> / <packaging> / iteration ~<iteration_size> / requirement_rigor=<chosen>. Stored in .project-artifacts/policy.md (edit by hand to change later).`

---

## Step 1 — Determine where we are

### 1a — Git check

Run `git rev-parse --git-dir 2>/dev/null` in the working directory. The pipeline assumes git throughout (commit-small rule, CHANGELOG, mid-iteration recovery, Verification committing test files), so resolve this before writing any artifacts.

- **Git present:** proceed.
- **No git:** offer to initialise. Greenfield default is yes — say:

  > `This directory is not a git repository. The pipeline requires git for commits, CHANGELOG, and recovery flows. Initialise it now? (yes / no)`

  - **yes:** run `git init`, then create a minimal `.gitignore` with:
    ```
    .env
    .env.local
    node_modules/
    dist/
    build/
    target/
    out/
    .DS_Store
    ```
    Stage and commit with message `chore: initialise repository`. Continue.
  - **no:** stop. Say `Git is required. Initialise a repo (or open the project from one), then re-run /agile-dev:start.`

### 1b — Pipeline state and artifact handling

Read `.project-artifacts/state.md` (if present) and check for foundation artifacts (`f1-vision.md`, `f2-architecture.md`, `f3-backlog.md`). Determine which of the five cases applies and act:

**Case 1 — Truly fresh** (no `state.md`, no foundation artifacts): initialise state (see State file format below) and begin at Vision.
- **Research findings handling.** Check for `.project-artifacts/research/findings.md`. If present, read it as **candidate input, not established fact** — it is a mix of `[verified]`, `[claimed]`, and `[assumption]` items. Specifically:
  - **Hard gate on access/cost.** If the **Pre-conditions** section contains any unresolved **MUST-VERIFY** item (a paid tier / approval / KYC for a capability the app depends on), **stop before Vision** and say: `Research flagged unverified access/cost dependencies the app relies on: <list>. These sank similar builds before. Resolve each (confirm you have access, or verify it) or explicitly accept the risk to continue. (resolved <item> / accept-risk <item> / cancel)`. Do not begin Vision until every MUST-VERIFY item is resolved or explicitly risk-accepted by the user. Record the decision in `findings.md`.
  - **Surface, don't suppress.** Read the **Key assumptions register** and carry it into Vision — its `[assumption]`/`[claimed]` items are things to *confirm with the user*, not answers to skip. Never use "research already covered it" as a reason to avoid a question; research is exactly what was sometimes wrong.
  - `[verified]` items may be used as established context. `[claimed]`/`[assumption]` items must be confirmed during Vision before anything depends on them.
- The hard gate above already confirmed a real idea exists — either `$ARGUMENTS` or `findings.md`. Use `$ARGUMENTS` as the seed for Vision when present; otherwise rely on `findings.md`'s Recommended approach.
- **Set requirement rigor.** Read `requirement_rigor` from `.project-artifacts/policy.md`:
  - `always` → turn on **deep-requirements mode** for Vision unconditionally. Skip the trigger check below.
  - `never` → leave deep-requirements mode off, even if the triggers below would otherwise fire. This does not affect the separate MUST-VERIFY research gate above, which still blocks regardless.
  - `auto` (default, or if `policy.md` predates this knob) → risk-scaled: turn on deep-requirements mode when any of these holds: research findings exist; the app depends on external data / APIs / scraping; or after the opening exchange the purpose is still abstract or you find yourself making material interpretation choices. For a small, self-contained, clearly-specified app, skip it — don't manufacture ceremony.

  In deep mode (however it was turned on), Vision runs the concrete interpretation playback and confirms the assumptions register (see [vision.md](../pipeline/vision.md)).

**Case 2 — Orphaned artifacts** (no `state.md` but foundation artifacts exist): ambiguous origin. Stop and ask:

> `Found foundation artifacts (<list which ones>) but no state.md. Choose: 1. Reconstruct state.md from existing artifacts and resume. 2. Archive existing artifacts and start fresh. 3. Cancel.`

- **1 — Reconstruct:** write `state.md` marking every present artifact as ✓ in `Completed foundation phases`. `current_phase` becomes the first foundation phase whose artifact is missing. Greet and resume.
- **2 — Archive:** perform the archive action from Case 5 below, then begin at Vision.
- **3 — Cancel:** stop.

**Case 3 — Foundation in progress** (`state.md` present, at least one foundation phase not ✓): resume from `current_phase`. Existing ✓ artifacts are the base — do not regenerate them. Greet with a one-line summary.

**Case 4 — Foundation complete, iteration in flight** (`state.md` present, all foundation ✓, `current_phase` is an iteration phase): start is not the right tool. Stop and say:

> `Foundation is complete and iteration <NNN> (<epic>) is in flight at phase <current_phase>. Use /agile-dev:iterate to continue, /agile-dev:revise <phase> to refine a foundation phase, or finish / abandon the current iteration then re-run /agile-dev:start for a major rework.`

**Case 5 — Foundation complete, project at rest** (`state.md` present, all foundation ✓, `current_phase: Idle`): user is starting a major pivot. Existing project artifacts are project history.

> `Foundation is already complete. /agile-dev:start will treat this as a major pivot: existing project artifacts (state.md, f1-vision.md, f2-architecture.md, f3-backlog.md, iterations/, releases/, changes/) will be MOVED to .project-artifacts/archive/<YYYY-MM-DD-HHMMSS>/ as project history, then a fresh Foundation will begin. policy.md and pipeline-feedback.md stay in place. Continue? (yes / no)`

- **yes:**
  1. Create `.project-artifacts/archive/<YYYY-MM-DD-HHMMSS>/`.
  2. `mv` each of the listed files / directories into the archive, preserving structure.
  3. Write `archive-reason.md` in the archive dir: `Archived on <date> when user re-ran /agile-dev:start. Reason: major pivot — fresh foundation requested.`
  4. Proceed to Vision (Step 2 below).
- **no:** stop and say `Stopped. Use /agile-dev:revise <phase> for targeted foundation changes, or /agile-dev:iterate to start the next iteration.`

---

## Step 2 — Execute phases in order

Work through Vision → Architecture → Backlog → Environment. State is saved to `state.md` immediately after each checkpoint APPROVE (step 9 below) — closing the session at any point after a phase is approved is a safe pause, including between Foundation phases, not just between iterations. To resume, run `/agile-dev:start` again in a new session: Case 3 above reads `state.md`, sees which phases are already ✓, and resumes from `current_phase` without re-running anything already approved.

For each phase:

1. Announce which phase you are entering (e.g. "**Starting Architecture**").
2. **Load the phase file** for the current phase from the table above using the Read tool.
3. Follow the phase definition precisely.
4. **One topic at a time — no exceptions.** (Under `unattended: true` nobody answers: take each question's recommended option, record it in the phase output marked `(unattended)`, and go on — see *Unattended runs* in `/agile-dev:iterate`.) For **[INTERACTIVE]** phases: ask a single question, wait for the user's actual answer, then ask the next. Never dump two or more questions in one message, even ones that seem related or quick. This holds under every autonomy setting — autonomy controls how often the pipeline pauses for *approval*, not how many questions land in one message.
5. Produce the output defined for that phase.
6. Save the output to the appropriate file (see File layout below).
7. Reach the **⛳ CHECKPOINT**: present the full output and ask:
   > "Please review the above. Reply **APPROVE** to continue, or describe what needs to change."
8. Revise and re-present until the user approves.
9. Update `.project-artifacts/state.md` to mark the phase complete and set the next phase as current.
10. **Token usage log.** Every `Agent` tool call's result carries a usage block (`subagent_tokens`, `tool_uses`, `duration_ms`). Keep a running tally of `subagent_tokens` and the call count across this phase's `Agent` calls, then hand the totals to `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/log_tokens.py --file .project-artifacts/token-usage.md --phase "<phase name>" --context "Foundation" --tokens <total> --calls <count>` instead of formatting the row by hand — it creates the header on first use and computes the cumulative total. Diagnostic only — don't narrate it in chat unless asked. Covers delegated subagent work only, not the orchestrator's own direct generation.
11. **Pipeline lessons log.** Write an entry to `.project-artifacts/pipeline-lessons.md` (create with a header if missing) if this phase's checkpoint got rejected because the draft substantively misread the request or added scope nobody asked for — not just a wording or style preference. Format: `## <YYYY-MM-DD> · Foundation (<phase name>) · <short title>` then `**What happened:**` / `**Why:**` / `**How resolved:**`, one to two sentences each. Separate from `pipeline-feedback.md` (user-authored); this one is pipeline-authored, written automatically. Don't log ordinary revisions, only genuine mistakes.
12. Move to the next phase.

For **complex generation tasks** (writing a full architecture doc, a long backlog with detailed epic blocks) — use a subagent via the Agent tool to do the heavy lifting, then review and present the result yourself.

**Subagent models.** Set each `Agent` call's `model` by role per `${CLAUDE_PLUGIN_ROOT}/pipeline/subagents.md` (read it once per session) — e.g. `opus` for the spec critic, `sonnet` for drafting, `haiku` for mechanical inventory.

---

## File layout

All outputs are persisted as markdown files so the pipeline survives session restarts:

```
.project-artifacts/
  state.md                            ← pipeline position, backlog, and per-iteration history
  policy.md                           ← pipeline policy knobs (set once at Step 0 — see Step 0 for the current list)
  pipeline-feedback.md                ← append-only meta-feedback about the agile-dev pipeline itself (created on first entry)
  research/                           ← optional: created by /agile-dev:research before the pipeline starts
    findings.md                       ← feasibility verdict, recommended approach, data sources, open questions
    scripts/                          ← probe scripts written during research (kept for reference)
  f1-vision.md                        ← Vision output
  f2-architecture.md                  ← Architecture output
  f3-backlog.md                       ← Backlog output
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

Epic slug = lowercase, hyphens, no spaces (e.g. `user-authentication`, `csv-import`).
Iteration number is zero-padded to three digits, incrementing per completed epic.

---

## State file format

`.project-artifacts/state.md` must follow this exact format so `/agile-dev:status` and `/agile-dev:iterate` can parse it:

```markdown
# Pipeline State

status: IN_PROGRESS
mode: greenfield
version: unreleased
current_phase: <phase name>
current_epic: <epic name or "none">
iteration: <N>
last_feedback_iteration: 0

## Phase enums

- Foundation phases: Vision | Architecture | Backlog | Environment
- Iteration phases: Idle | Refinement | Decomposition | Development | Verification | Integration

`Idle` means no iteration is in progress; `/agile-dev:iterate` sets this between iterations.

## Completed foundation phases
- Vision ✓ → .project-artifacts/f1-vision.md
- Architecture ✓ → .project-artifacts/f2-architecture.md
- Backlog ✓ → .project-artifacts/f3-backlog.md
- Environment ✓

## Backlog (copy from f3-backlog.md, keep in sync)
| ID | Priority | Epic | Size | Status | Slice | Step | Depends on |
|---|---|---|---|---|---|---|---|
| EP-1 | P1 | Project scaffold + local run | S | DONE | Skeleton | cross-cutting | — |
| EP-2 | P1 | CSV import — skeleton (one hardcoded format) | S | IN_PROGRESS | Skeleton | Import | EP-1 |
| EP-3 | P1 | CSV import — all formats, validation | M | TODO | MVP | Import | EP-2 |
| EP-4 | P2 | Dashboard | L | TODO | Deferred | Review | — |

## Completed iterations
| # | Epics | Status | Closed | Notes | Outcome |
|---|---|---|---|---|---|
| 001 | EP-1 User Authentication (XL) | DONE | YYYY-MM-DD | <one-line summary or abandonment reason> | iterations/001-user-authentication/i3-outcome.md |
| 002 | EP-3 Search index (L) + EP-7 Filter UI (M) + EP-9 Pagination (M) | DONE | YYYY-MM-DD | Bundle, 11.2 pts | iterations/002-search-index/i3-outcome.md |

## Releases
| Version | Date | Iterations | Notes |
|---|---|---|---|

## Foundation revisions
| Date | Phase | Reason | Triggered by |
|---|---|---|---|

## Feedback
| Iteration | Trigger | Outcome |
|---|---|---|
```

Notes:
- `mode` is `greenfield` for projects started with `/agile-dev:start`, `improve` for `/agile-dev:improve`.
- `version` is `unreleased` until the first `/agile-dev:release`; thereafter it tracks the latest released version.
- The `Completed iterations` table is empty until the first iteration closes; `/agile-dev:iterate` appends rows at iteration close. Split iterations (mid-iteration recovery Tier 2) appear as `<NNN>-A` and `<NNN>-B` rows. The `Status` column is `DONE` for completed iterations and `ABANDONED` for Tier 3 closures. The `Notes` column carries a one-line summary (or the abandonment reason). The `Outcome` column links to `i3-outcome.md` for completed iterations. The `Epics` column lists every epic bundled into the iteration with its t-shirt size in parens; a bundle joins them with ` + `.
- `Slice` is `Skeleton` / `MVP` / `Deferred`; `Step` is the epic's journey step from Vision (or `cross-cutting`). `last_feedback_iteration` and the `Feedback` table are maintained by `/agile-dev:iterate`'s feedback points (Step 3, Iteration boundary). Older state files without `Step` / `last_feedback_iteration` / `Feedback` still work — missing values default to none / `0` / empty.
- The `Releases`, `Foundation revisions`, and `Feedback` tables stay empty until their respective commands run; keep the headings as placeholders so the format stays consistent.
- Update `status` to `COMPLETE` when all epics are `DONE`.
- **`ID` and `Depends on` are load-bearing, not decorative.** `/agile-dev:iterate`'s bundler, the checkpoint footer, and the backlog integrity check all parse this table as data (see [iterate.md](../commands/iterate.md) Step 2) — `ID` must be the epic's stable `EP-<n>` and `Depends on` must use IDs, comma-separated, `—` if none, `needs-findings-from:<id>` for a SPIKE design-blocker (see [backlog.md](../pipeline/backlog.md)). Keep this table byte-for-byte in sync with `f3-backlog.md`'s own table, not just approximately.

---

## Environment phase and handoff

After Vision + Architecture + Backlog are all approved, run the Environment phase:

1. Load `${CLAUDE_PLUGIN_ROOT}/pipeline/environment.md` and follow it.
   - Read `.project-artifacts/f2-architecture.md` to determine the stack.
   - Generate the production build recipe and optionally a dev container if the stack requires it.
   - ⛳ CHECKPOINT Environment: user reviews and approves the environment setup. Mark `Environment ✓` in `state.md`.
2. **Stop here.** Say: "Foundation complete. Run `/agile-dev:iterate` to begin the first iteration."

Do **not** run iteration phases (Refinement, Decomposition, Development, Verification, Integration) in this session. Each of those runs in its own session via `/agile-dev:iterate` to keep sessions small and token-efficient.

---

## Communication style

Applies to every message this command produces, not just checkpoints. Enumerate, don't narrate — bullets and short declarative lines over flowing prose. Lead with the decision or the fact, not a preamble ("Great, let's...", "I'm excited to..."). Never restate what the user just said back to them. Never pad a one-line answer into a paragraph. At a checkpoint, lead with what's being decided, not a narrative recap of how we got there.

## Checkpoint protocol

At every ⛳ CHECKPOINT — full stop. Never auto-approve. Never proceed speculatively. (The one exception is `unattended: true` in `policy.md`, used only for evaluation runs: see *Unattended runs* in `/agile-dev:iterate`.)

Present the phase output, then use the `AskUserQuestion` tool: pose the checkpoint decision as the question (e.g. "Approve the Vision Statement above?"), with options `Approve` and `Request changes`. The user can always pick the built-in `Other` option to type exactly what needs to change — that covers "request changes, and type what" without a separate follow-up question. If `AskUserQuestion` isn't available in this session, fall back to the plain-text prompt: "Please review the above. Reply **APPROVE** to continue, or describe what needs to change."

If the user requests changes: apply them, re-present the updated output, and ask again. Repeat until approved.

---

## Arguments

$ARGUMENTS
