# Agile Dev Pipeline

A structured, agile-inspired development pipeline for Claude Code, packaged as a **Claude Code plugin**. Describe what you want to build, and the pipeline guides you — and Claude — through discovery, architecture, planning, and iterative implementation, with checkpoints at every key decision so you stay in control.

Inspired by Scrum, Kanban, the V-model, and lean practices. Works for any app type: CLI tools, web apps, desktop apps, mobile apps, backend services, distributed systems.

**Built for Claude Code, on purpose.** The pipeline relies on Claude Code's slash commands, subagents, clickable questions, hooks, and mods, so it does not run in other coding assistants. That is a deliberate choice: it uses those features fully instead of the lowest common denominator across tools.

---

## How it works

The pipeline runs as a set of **slash commands** inside Claude Code. Once the plugin is installed, the commands are available in every Claude Code session under the `/agile-dev:` namespace.

When you run a pipeline command, Claude acts as an orchestrator: it interviews you, produces plans and specs, waits for your approval at every major step, and then implements the work — all within a single conversation (or split across short sessions, since each phase runs independently).

All outputs (vision, architecture, backlog, specs, test scenarios, iteration outcomes) are saved as markdown files in a `.project-artifacts/` folder inside your project, so the pipeline survives session restarts and you can review everything at any time.

### The three modes

| Command | When to use |
|---|---|
| `/agile-dev:start` | Building something new from scratch |
| `/agile-dev:improve` | Improving or extending an existing codebase |
| `/agile-dev:change` | A single bounded change (feature, refactor, bug fix) without full foundation phases |
| `/agile-dev:tweak` | A small change with no spec (a value, a text, a layout nudge, a one-line fix): tests, commit, changelog line |

Modes `start` and `improve` share the same iteration loop once the foundation is established. Mode `change` is a lightweight path for one-off work, and `tweak` is lighter still. For a small, clear new project, `/agile-dev:start --lite <idea>` runs a shorter foundation: a short Vision, then Architecture and Backlog approved together.

Closed a session and not sure what to type next? Run `/agile-dev:resume` — it takes no arguments, reads where the project actually left off (Foundation, iteration, or a paused standalone change), and continues from there. It's a pure dispatcher to whichever of the above already owns that state, so it's always safe to run and never starts anything new.

### What a session looks like

```
You:    /agile-dev:start a CLI tool that converts CSV files to JSON

Claude: Starting Vision
        What problem does this solve? Who is the primary user?

You:    developers who need to quickly transform data files in scripts

Claude: [asks 2–3 more focused questions]
        ...produces a Vision Statement...
        Please review the above. Reply APPROVE to continue, or describe what needs to change.

You:    APPROVE

Claude: Starting Architecture
        [proposes architecture, asks about preferences]
        ...APPROVE...

Claude: Starting Backlog → Environment
        [generates the production build recipe; dev container only if the stack needs one]
        Foundation complete. Run /agile-dev:iterate.

You:    /agile-dev:iterate

Claude: [picks the first epic, runs Refinement → Decomposition + Plan → Development → Verification → Integration]
```

Claude stops for your approval where it matters most — the **Refinement** checkpoint, where the spec, acceptance criteria, and design decisions are settled together. Claude drafts the spec first and then asks everything it needs in one back-to-back batch, so you answer in one sitting; the last question lets you approve in advance (and leave while it builds) or see the updated spec first. After that, the iteration runs to a verified, demoable result without further prompts (under the default autonomy): decisions the build has to make on its own are logged and shown to you at the end, checks that need you (a device, a play-test) wait for the end of the iteration, and the next iteration's questions are prepared while this one builds — so one sitting both reviews this iteration and starts the next. Permissions for routine dev tools are auto-approved by the plugin's hooks, so you're not asked to approve every build or test command. On Claude Code v2.1.287+, a bundled mod reinforces this under auto mode's classifier as well as the older prompt-based flow; on earlier versions the same approvals still work, just via the shell-script hook alone.

The transcript above shows "Reply APPROVE" for simplicity, but every checkpoint actually presents **Approve** / **Request changes** as clickable options (via Claude Code's `AskUserQuestion` tool), with a free-text option for describing exactly what to change — typing APPROVE still works too, and is the automatic fallback if clickable options aren't available in your session.

### Pipeline policy — knobs you set once per project

Before any phase runs, you choose a handful of things that control how the pipeline behaves for this project. Stored in `.project-artifacts/policy.md` — editable by hand at any time.

| Knob | Options | What it controls |
|---|---|---|
| **autonomy** | `user-driven` / `semi-automatic` (default) / `ai-driven` | How often the pipeline pauses for your approval. `user-driven` = every checkpoint. `semi-automatic` = conditional checkpoints auto-skip when work is straightforward. `ai-driven` = only Vision pauses; everything else runs through. |
| **detail** | `full` (default) / `sparse` / `minimal` | How verbose the produced artifacts are. `full` = current behaviour with rationale and edge cases. `sparse` = facts only, no narrative. `minimal` = one-line outputs, just enough to drive the next phase. |
| **test_coverage** | `risk-based` (default) / `thorough` / `minimal` / `none` | How much testing the pipeline produces. `risk-based` = one BDD scenario per AC, plus tests only where code reading can't prove correctness (integrations, persistence, concurrency, config), where a mistake is costly (money, auth, data loss), where the agent flagged low confidence, and for every bug fixed — each scenario carries a "why tested" tag; no TDD ritual. `thorough` = edge / failure / regression for every AC, full pyramid; for safety-critical work. `minimal` = one happy-path scenario per AC. `none` = skips Test Plan + Verification entirely; manual smoke is the only gate. For prototypes. |
| **packaging** | `each` (default) / `milestone` / `final` | When a runnable artifact (binary / jar / docker image / etc.) gets produced. `each` = every iteration writes one to `dist/<NNN>-<slug>/`. `milestone` = only at `/agile-dev:release` boundaries. `final` = only on explicit user request. Architecture decides *what* the artifact is and which platforms it targets; Environment generates the build recipe; Integration runs it and smoke-tests the result. |
| **iteration_size** | `xs` / `s` / `m` / `l` / `xl` (default) / `xxl` | How much work goes into one iteration. T-shirt sizes have point values (XS=1, S=1.7, M=3, L=5.2, XL=9, XXL=15.6, scaling as √3). The iteration bundler picks a set of TODO epics from the backlog summing closest to this budget, respecting priority order and dependencies. Default `xl` = 9 points ≈ one XL epic, two L epics, three M epics, or any equivalent combination. Larger = fewer checkpoints per real-world unit of work. |
| **requirement_rigor** | `auto` (default) / `always` / `never` | Whether Vision's deep-requirements playback (worked examples, explicit non-goals, confirmed assumptions register) runs automatically, always, or never. `auto` turns it on when research findings exist, the app depends on external data/APIs, or the idea stays abstract — a judgment call made mid-conversation. `always` forces it on regardless of how concrete the idea sounds. `never` skips it even when the auto-trigger would fire; it does not affect the separate MUST-VERIFY research gate, which still blocks on unresolved access/cost items regardless. |

Existing projects keep whatever their `policy.md` says — the `risk-based` default only applies to new projects (or a missing `policy.md`); set `test_coverage: thorough` to keep the old uniform coverage. You're asked once during `/agile-dev:start` / `/agile-dev:improve` / `/agile-dev:change`. Combining `ai-driven` with `none` triggers an extra confirmation since it removes both human and automated gates — only appropriate for throwaway code.

### The two halves: Foundation and Iteration

```
Foundation (runs once per project)         Iteration loop (per epic, repeats)
──────────────────────────────────         ──────────────────────────────────
Vision → Architecture → Backlog            Refinement → Decomposition + Plan
   → Environment                              → Development → Verification
                                              → Integration ──── next epic ──┐
                                                                              ↓
                                              (continue, stop, or release)
```

**Foundation** sets up the project once: what to build, how to build it, the list of epics, and a reproducible dev environment. Each phase stops at a ⛳ checkpoint too — closing the session after approving one (e.g. after Vision, before Architecture) is just as safe a pause as between iterations. Re-run `/agile-dev:start` (or `/agile-dev:improve`), or just run `/agile-dev:resume`, in the new session and it resumes from the next phase; it does not redo anything already approved.

**Iteration** runs through every epic in the backlog. Each iteration produces a spec, a test plan, code, automated tests, and a verified, demoable result. The loop flows forward continuously and only stops at ⛳ approval checkpoints. Closing the Claude session at any approval is a safe pause — `/agile-dev:resume` (or the command that got you here) picks up where you left.

### Foundation phases

| Phase | What it produces | Checkpoint? |
|---|---|---|
| **Analysis** *(improve mode only)* | Snapshot of the existing codebase | Yes |
| **Vision** | Statement of what we're building and why | Yes |
| **Architecture** | Tech stack, component layout, integration plan | Yes |
| **Backlog** | Prioritised list of epics, sliced Skeleton / MVP / Deferred, with a milestone forecast | Yes |
| **Environment** | Production build recipe; optional dev container only when the stack needs one | Notify (semi-auto) / Yes (user-driven) |

### Iteration phases

| Phase | What it produces | Checkpoint? |
|---|---|---|
| **Refinement** | Spec + Acceptance Criteria + **design decisions** (how it's built) for this epic | **Yes — the one engagement point: one batch of questions, then approve in advance or after review** |
| **Decomposition + Plan** | Task breakdown by role (DEV / QA / DEVOPS / SRE / SECURITY / DESIGN / DATA) + BDD scenarios per AC, each tagged with level + type | Auto-skip when straightforward |
| **Development** | Code + **in-process** tests (Unit, Component) | None |
| **Verification** | **Out-of-process** tests (System-integration, E2E) run against the running application | None |
| **Integration** | Production build, manual smoke test, demo readiness | Auto-continue on green |

### Milestones: first testable version → MVP → releases

| Milestone | What it is | When |
|---|---|---|
| **First testable version** (`Skeleton` slice) | Thinnest build that runs the core journey end to end — fake data, stubs and rough UI allowed. For trying it, giving feedback, and checking Vision's assumptions. | Targeted at ~2 iterations after setup; the bundler schedules only Skeleton epics until it's reached |
| **MVP** (`MVP` slice) | The depth that makes it genuinely useful and releasable | First `/agile-dev:release` |
| **Releases** (`Deferred` slice and beyond) | Everything after | Each `/agile-dev:release` |

**Feedback points.** Once the first testable version exists, the pipeline stops for you to run the app and react — at the skeleton milestone (every autonomy setting), whenever a journey step reaches MVP depth, and at the latest every `feedback_every` iterations (default 5, `0` = off, in `policy.md`). Each one hands you a runnable build, a short "try this" list and the assumptions to check; your answers become backlog changes (bugs → FIX epics, contradictions → `/agile-dev:revise`). In a 50-iteration project that's roughly 10 prompts, not 45. The checkpoint footer shows progress as `Skeleton ✓ · MVP 4/9`.

Design and behaviour are settled together at the **Refinement** checkpoint, so the rest of the iteration runs without further approvals (under the default `semi-automatic` autonomy). The old separate Test Plan and Retrospective checkpoints are gone — test scenarios are produced inside Decomposition + Plan, and the iteration-boundary decision happens at the Integration checkpoint.

> **A few terms worth a one-line gloss:**
> - **AC** (Acceptance Criteria): testable conditions stating "this epic is done when …"
> - **BDD** (Behaviour-Driven Development): scenarios in plain language — *Given X, When Y, Then Z* — that non-engineers can read and verify.
> - **In-process tests:** run inside your application's own process. Fast, cheap (Unit, Component).
> - **Out-of-process tests:** drive the real running application from outside — over HTTP, message queues, the UI, a CLI, etc. Slower, but prove the deployed app actually works (System-integration, E2E).
> - **Level** vs **type:** every test scenario carries both. Level = scope (Unit / Component / Contract / System-integration / E2E). Type = interface (UI / API / Protocol / CLI / File-batch). A backend service can have E2E tests entirely over HTTP — E2E does **not** imply UI.

### Quality gates

Every gate below is required, not optional. The reviewers are separate agents from the ones that wrote the spec or the code.

| Gate | When | What it checks |
|---|---|---|
| **Definition of Ready** | Before Refinement | The epic's backlog block is complete enough to spec |
| **Spec critic** (independent agent) | Every spec, and Vision / Architecture / Backlog | Gaps, ambiguity, and scope nobody asked for. Every gap becomes a question for you |
| **Scope Fidelity** | At every approval | Everything added beyond what you asked is listed; you keep or strike each item |
| **Testability** | Every acceptance criterion | Observable, testable, in plain wording |
| **Risk-based tests** | Plan, Development, Verification | Every test has a stated reason; in-process tests plus tests against the running app |
| **Independent code review** (separate agent) | End of Development | A blind pass on the code alone (purpose, standards), then a pass against the approved spec and acceptance criteria (spec fit, scope creep, missing or wasted tests) |
| **Verify before done** | Development | The orchestrator reads the diff and runs the tests itself — an agent's "done, tests pass" is not evidence |
| **Integration** | End of every iteration | Production build, app starts, the core journey works, the packaged artifact is smoke-tested |
| **Definition of Done** | Before an iteration closes | All of the above hold |

### Parallel build in isolated worktrees

The plan splits an iteration's work into **streams** (each owns its files) and **waves** (dependency order). Development runs one agent per stream for each wave, each in its own git worktree outside the repository, so parallel agents never edit the same working copy. While working, each agent runs only its own stream's tests. At the end of a wave, the streams are merged in the planned order and the full suite runs before the next wave starts. A plan with a single stream, or one long dependency chain, is built by one agent.

---

## Prerequisites

1. **Claude Code** installed and set up. If you haven't done this yet, follow the official guide: https://platform.claude.com/docs/claude-code
2. A Claude Code account with an active session.
3. **Git** installed and your project initialised as a git repo. The pipeline relies on git for commits, history, and recovery flows. If your directory isn't a repo yet, `/agile-dev:start` will offer to `git init` for you.
4. **Docker** — *optional*, only needed if your stack requires it: containerised deliverables, Testcontainers / docker-compose for out-of-process tests, or an opt-in dev container. For most projects on common stacks (modern Node, Go, Rust, Python, Java), the host toolchain is enough and no container is generated.

> **Dev container?** Opt-in. The Environment phase asks whether your project needs one (useful for unusual runtimes, conflicting versions, or strict isolation). If yes, it writes the container config and you reopen the project inside it; if no — the common case — everything runs on the host.

---

## Installation

The pipeline is distributed as a Claude Code plugin. Installation is two commands inside any Claude Code session.

### Step 1 — Add the marketplace

```
/plugin marketplace add mateuszgruszczynski/agile-dev-pipeline
```

This registers the GitHub repository as a plugin source.

### Step 2 — Install the plugin

```
/plugin install agile-dev@agile-dev
```

That's it. The commands are now available in every Claude Code session:

- `/agile-dev:research` — investigate feasibility of a novel idea before committing (web research + probe scripts → findings)
- `/agile-dev:start`
- `/agile-dev:improve`
- `/agile-dev:change`
- `/agile-dev:iterate`
- `/agile-dev:resume` — continue from wherever the project actually left off, without knowing which command that is
- `/agile-dev:status`
- `/agile-dev:release` — bundle iterations into a versioned release (MVP-first)
- `/agile-dev:revise` — revise a foundation phase (Vision / Architecture / Backlog) when an iteration surfaces the need

### Updating

When a new version of the pipeline is released, update with:

```
/plugin update agile-dev
```

Updates handle file removals cleanly — orphaned files from older versions are pruned automatically.

### Uninstalling

```
/plugin uninstall agile-dev
```

### After install — no extra permission setup needed

Nothing to configure. The plugin ships its own PreToolUse hooks (`hooks/permission-gate.sh`, `hooks/write-guard.sh`) that auto-approve recognised dev tools and in-project writes with no prompt, on every version of Claude Code. On v2.1.287+, a bundled mod (`hooks/register.js`) reinforces the same approvals under auto mode's background classifier. You don't add anything to `~/.claude/settings.json` yourself. The Environment phase does not generate an allowlist for common tools, which would only duplicate the hooks. For the project's own tools that the hooks don't know (Godot, `adb`, …), it asks once whether to add Claude Code allow rules for them to the project's `.claude/settings.local.json`.

**Heads-up: occasional prompts can still appear.** A genuinely unrecognised command (one the hooks don't match) falls through to the normal permission flow and prompts once — that's expected, not a bug. See the FAQ for details.

**What auto-approval is — and isn't.** It is a convenience layer, not a sandbox.
- An approved tool runs with your own user permissions. Approving a test runner, `npm run`, `make`, an interpreter, or a script inside the project approves whatever that code does.
- Commands that reach outside the project still get the normal prompt:
  - paths outside the project or temp folders, and redirects into your home folder;
  - uploads, and reads of secret files such as `~/.ssh` or `~/.aws`;
  - risky Docker flags (`--privileged`, mounting the disk);
  - `git push`;
  - any program that isn't on the list, including one started through `env`, `xargs`, or `find -exec`.
- The deny list (`sudo`, wiping your home folder, global installs, force-push, …) matches the command's raw text. It can also block a harmless command that only mentions one of these; run that one yourself with `!`.
- For real isolation, use the dev container the Environment phase offers.
- `python3 hooks/tests/run_tests.py` checks these rules against the cases in `hooks/tests/bash_cases.json`.

**Your own tools.** The built-in list covers common dev tools. For a tool only your projects use (Godot, `adb`, `xcodebuild`), use Claude Code's own permission rules:
- **One project:** pick "don't ask again" when the prompt appears. The rule is saved for that project.
- **Every project:** add a rule such as `Bash(godot:*)` to `~/.claude/settings.json`.
- **Review or edit:** `/permissions` shows and edits your rules.

---

## Usage

### Starting a new project

Open a terminal in your project folder and start a Claude Code session, then run:

```
/agile-dev:start <brief description of what you want to build>
```

Example:
```
/agile-dev:start a web app that lets teams track their weekly goals and celebrate completions
```

Claude will begin the foundation phase, asking clarifying questions one at a time.

For a small, clear project (a tool, a script, a small app), add `--lite`: a short Vision, then Architecture and Backlog drafted together and approved at one checkpoint.

```
/agile-dev:start --lite a CLI that turns a CSV file into a Markdown table
```

### Improving an existing project

Navigate to the existing project folder, start Claude Code, and run:

```
/agile-dev:improve <description of what the system should do or become>
```

Example:
```
/agile-dev:improve add user authentication and a REST API to the existing data processing tool
```

Claude will first read and analyse your codebase before asking any questions, then propose a delta plan based on what already exists.

### A single bounded change

For a one-off feature, refactor, or bug fix that doesn't warrant the full foundation flow:

```
/agile-dev:change <description of the change>
```

Example:
```
/agile-dev:change add CSV export to the reports page
```

Goes through Refinement → Decomposition + Plan → Development → Verification → Integration for that single change only. (When the project already has a pipeline, the change becomes the next iteration in the main history instead.)

### A quick tweak

For a small change that doesn't need a spec (a value, a text, a layout nudge, a one-line bug fix):

```
/agile-dev:tweak make the boss twice as tough
```

Claude makes the smallest change, runs the affected tests, and commits it. It adds a `[Tweak]` line to `CHANGELOG.md` (which the next release picks up) and a row in `state.md`'s Tweaks table. If the change turns out bigger (a new capability, a data-format change, more than a few files), it stops and offers `/agile-dev:change` instead. It doesn't run while an iteration is being built.

### Running iterations

After Foundation is complete, drive the iteration loop with:

```
/agile-dev:iterate
```

Each invocation runs **forward through every iteration phase** until it hits an approval checkpoint, the iteration boundary, or the end of the backlog. After every approval, the loop continues in the same session — you don't have to re-invoke the command between phases. Closing the session at any approval saves your place; the next `/agile-dev:iterate` resumes from there.

To work on a specific epic out of priority order:

```
/agile-dev:iterate <epic name>
```

Only allowed when no other iteration is in progress.

### Checking status

At any point — including after restarting a session — you can check where you are:

```
/agile-dev:status
```

Claude will read `.project-artifacts/state.md` and report the current phase, current epic, remaining backlog, and what comes next.

### Resuming after a restart

Just open Claude Code in the same project folder and run `/agile-dev:resume` — it reads `.project-artifacts/state.md` automatically, figures out whether you're mid-Foundation, mid-iteration, or mid standalone-change, and continues from there. Running `/agile-dev:iterate` (or `/agile-dev:start` / `/agile-dev:improve`) directly works too, as long as it matches whatever state you're actually in; `/agile-dev:resume` exists so you don't have to know which one that is.

---

## Project files

After the pipeline has run for a while, your project will contain a `.project-artifacts/` folder:

```
.project-artifacts/
  state.md                        ← current position, backlog, and per-iteration history
  policy.md                       ← pipeline policy (six knobs — see Pipeline policy above)
  pipeline-feedback.md            ← meta-feedback about the pipeline itself (created on first entry)
  token-usage.md                  ← per-phase subagent token log, diagnostic (created on first phase completion)
  pipeline-lessons.md             ← pipeline's own mistakes and fixes, auto-written (created on first genuine mistake)
  ana-analysis.md                 ← codebase analysis (improve mode only)
  f1-vision.md                    ← approved vision and goals
  f2-architecture.md              ← approved architecture decisions
  f3-backlog.md                   ← epic backlog
  research/                       ← optional, from /agile-dev:research (feasibility findings + probe scripts)
  iterations/
    001-<epic-name>/              ← split iterations use 001-A / 001-B
      i1-spec.md                  ← spec, acceptance criteria, and design decisions
      i1-questions.md             ← Refinement's prepared question batch and your answers
      i2-plan.md                  ← task breakdown by role + BDD test scenarios
      i3-outcome.md               ← development + verification + integration results
  changes/
    <change-slug>/                ← /agile-dev:change outputs (standalone changes only)
      change-state.md
      spec.md
      plan.md
      outcome.md
  releases/
    v1.0.0.md                     ← release notes (created by /agile-dev:release)
```

Also at your project root — outside `.project-artifacts/`, created only once the pipeline produces a runnable artifact. Note `releases/` here is a different directory from `.project-artifacts/releases/` above: that one holds release *notes* (markdown), this one holds the release *artifacts* themselves.

```
dist/                             ← per-iteration runnable artifacts (created when policy.packaging=each) — .gitignored
  001-<epic-slug>/
    <artifact-files>              ← runnable build of iteration 001
releases/                         ← runnable release artifacts (binaries / images / jars) — usually .gitignored
  v1.0.0/
    <artifact-files>              ← the actual built artifact(s)
    RUN.md                        ← run instructions copied from architecture
    MANIFEST.txt                  ← sha256 of every file in this dir
CHANGELOG.md                      ← appended at iteration close
```

These files are yours — you can read, edit, and commit them alongside your code.

The Environment phase generates a production build recipe (`Dockerfile` or `build.sh`) and, **only when the stack needs it**, an opt-in dev container (`.devcontainer/`). Tool permissions are handled by the plugin's PreToolUse hooks, so no project `.claude/settings.json` allowlist is generated by default.

### Feeding pipeline issues back

`pipeline-feedback.md` is the place to capture **meta-feedback about the pipeline tool itself** — things like ambiguous prompts, awkward orchestration, generated files that needed manual fixup, or surprising checkpoint behaviour. It is project-agnostic. To turn the file into pipeline improvements, open Claude Code in the `agile-dev-pipeline` repo, run `/agile-dev:improve` (or paste the file directly), and the entries become epics in the pipeline's own backlog. Larger architectural proposals that aren't ready for implementation live in `IDEAS.md` at this repo's root.

---

## Evidence: evaluations and measured results

**Repeatable evaluations.** `evals/` holds three end-to-end cases for `claude plugin eval`:
- a new project through `/agile-dev:start --lite`;
- a feature in an existing codebase through `/agile-dev:change`;
- a bug fix through `/agile-dev:tweak`.

Each case sets up its own folder and turns on `unattended: true`, so the pipeline takes the recommended answer to every question and records it. Graders check that the stages ran, the files were produced, the tests pass, and nothing was built beyond the request. Each case runs a full pipeline command, so give the run a budget:

```
claude plugin eval . --allow-tools Bash Write Edit --runs 1 --max-cost-usd 20
```

**Measured on real projects** (10 projects, 79 iterations, built with this pipeline):
- **Rework from iterating is small.** A typical iteration changed about 1% of the code written in earlier iterations (median 1.1%; 9 in 10 iterations under 5%), and that share did not grow as projects got bigger. 92% of all changed lines were new code. The few large rewrites came from scope changes after the MVP, not from splitting the work into iterations.
- **Writing the spec is fast; the wait is for your answers.** A spec draft took the agent about 3 minutes and the spec critic about 2. Most of Refinement's elapsed time was questions waiting for an answer, which is why the questions now come in one prepared batch.
- **Permission hooks:** replaying 3,907 real commands from three projects, the share approved without a prompt went from 26% to 77% under the stricter rules.

**Measure your own project:**

```
python3 <plugin folder>/scripts/pipeline_metrics.py --project .
```

It reports, per iteration, how much earlier code was changed, the test-to-source ratio, agent time and waiting time per phase from your Claude Code session logs, how many questions were asked and how long answers took, and subagent tokens. Everything stays on your machine.

## FAQ

**What is `policy.md` and how do I change it?**
A markdown file at `.project-artifacts/policy.md` holding six project-wide settings: `autonomy`, `detail`, `test_coverage`, `packaging`, `iteration_size`, and `requirement_rigor` — see the policy table above for what each one does. Set once, at Step 0 of whichever command starts the project (`/agile-dev:start`, `/agile-dev:improve`, or `/agile-dev:change` run standalone). To change later, open the file and edit the values directly — the orchestrator reads it at the start of every `/agile-dev:iterate`, `/agile-dev:change`, and `/agile-dev:resume` session. There's no slash command for editing; hand-edit is intentional, since policy changes are rare and a deliberate decision.

**What happens if I run `/agile-dev:start` or `/agile-dev:improve` on a project that already has artifacts?**

Five cases, handled explicitly in Step 1b (start) / Step 2b (improve):

- **Truly fresh** (no `state.md`, no foundation artifacts) — runs from the first foundation phase.
- **Orphaned artifacts** (no `state.md` but foundation artifacts exist — manual setup, prior failed run, or migration) — the pipeline stops and asks: reconstruct `state.md` from what exists and resume; archive everything and start fresh; or cancel.
- **Foundation in progress** (some foundation phases ✓, others not) — resumes from the marked `current_phase`. Existing ✓ artifacts are the base; the pending phase is what runs. No silent overwrites.
- **Foundation complete, iteration in flight** — refuses. Points you at `/agile-dev:iterate` (continue), `/agile-dev:revise <phase>` (targeted foundation change), or abandon-and-restart.
- **Foundation complete, project at rest** (`current_phase: Idle`) — treats it as a major pivot. After explicit confirmation, MOVES (not copies) all existing project artifacts (`state.md`, `f1/f2/f3`, `iterations/`, `releases/`, `changes/`) into `.project-artifacts/archive/<YYYY-MM-DD-HHMMSS>/` as project history, writes an `archive-reason.md` note, then begins a fresh Foundation. `policy.md` and `pipeline-feedback.md` stay in place. Old work is never lost — it lives in `archive/` and you can browse or restore it.

So: existing artifacts are never silently overwritten. Either they're preserved in place (resume), reconstructed into state (orphans → reconstruct), or moved to `archive/` as history (major pivot or orphans → archive).

**How many epics per iteration? Why does the pipeline sometimes bundle several?**

The `iteration_size` policy sets a points budget for each iteration (default = XL = 9 points, scaling as √3 across t-shirt sizes). The bundler picks unblocked TODO epics from the backlog in priority order, accumulating until the sum is as close to the budget as possible. So a single XL epic is one iteration; two L epics together (10.4 pts) is also one iteration; three M epics (9 pts) is one iteration. Aim: less time spent on approvals, more work per pause. Dependencies are respected — a dependent epic won't bundle until its blocker is DONE. Smaller iterations (`m`, `l`) give tighter feedback loops; larger (`xxl`) give longer focused stretches. Edit `policy.md` to change anytime.

**What is a "slug"?**

A short, filename-friendly identifier derived from a longer name: lowercase, hyphens for spaces, no special characters. The pipeline uses slugs in directory paths: `iterations/001-user-authentication/`, `changes/add-csv-export/`. For a multi-epic iteration the slug is the first (highest-priority) epic's slug — so a bundle led by "Search Index" lives at `iterations/002-search-index/`.

**What if I want different policies for different iterations?**
Not supported in v1. Policy is project-wide. The workaround is to change `policy.md` between iterations and accept that you'll need to remember to switch it back. If per-iteration override becomes common, it's a future enhancement.

**Where does the runnable app end up?**
At Integration close, the pipeline writes the packaged deliverable to `dist/<NNN>-<slug>/` in your project root. If you're on the host (the common case), it's just a regular directory. If you opted into a dev container, the same path is accessible from the host too, through the container's bind mount. The directory contains the artifact itself (binary, jar, docker image tarball, etc.) plus run instructions copied from `f2-architecture.md`. Copy that directory to any machine that meets the runtime requirements (e.g. has a JVM if the deliverable is a jar) and you can run the app without checking out code or installing build tools. At `/agile-dev:release` boundaries, the same artifact is copied to `releases/v<version>/` with a `MANIFEST.txt` of sha256 hashes for verification.

**Why is the production Dockerfile separate from `.devcontainer/Dockerfile`?**
The dev container has Claude Code, build toolchains, language compilers, debuggers — everything you need to develop, but bloated for shipping. The project-root `Dockerfile` (generated by Environment when the deliverable type is `docker-image`) is multi-stage: a build stage that uses heavyweight tools, and a slim runtime stage (e.g. `distroless`, `alpine`) that contains only what the running app actually needs. The result is a small, secure image ready for production.

**Cross-platform builds — do they work?**
Depends on the stack. Architecture's "target platforms" list drives this. Go and Rust cross-compile cleanly from one host. JVM and Node bytecode/JS run anywhere the runtime is installed, so a single artifact covers all platforms. Native C/C++ is the hardest case — Environment may produce only the native-architecture artifact and write a `BUILDING-OTHER-PLATFORMS.md` note in `dist/` explaining how to build the others. Platform-installer types (`.dmg`, `.msi`, `.deb`) usually require building on the target platform.

**Can I disable tests entirely for a quick prototype?**
Yes — set `test_coverage: none` in `.project-artifacts/policy.md`. The pipeline skips Test Plan and Verification phases entirely. Manual smoke at Integration becomes the only quality gate, and the Definition of Done adapts (`definitions.md` describes the changes). Combining this with `autonomy: ai-driven` triggers a confirmation prompt because you're removing both human approval and automated test gates — appropriate only for throwaway code.

**What is the Definition of Scope Fidelity?**
A fourth quality gate in `definitions.md`, alongside Ready/Testability/Done. Whenever a subagent drafts Vision, Architecture, Backlog, or Refinement content, it must also list every capability in the draft you didn't actually ask for — shown separately and first at the checkpoint, each needing an explicit confirm or strike from you. It exists because the other gates catch a requirement that's incomplete or ambiguous, not one that's complete, unambiguous, and simply never requested — a spec can pass Ready and Testability perfectly while still containing fabricated scope.

**Why am I still prompted for some commands?**
The plugin's hooks (`permission-gate.sh`, and on Claude Code v2.1.287+ the `register.js` mod too) auto-approve recognised dev tools — build/test/lint/format runners, local git, in-project writes — with no prompt. A command they don't recognise, or one that reaches outside the project (see *What auto-approval is — and isn't* above), falls through to the normal permission flow and prompts; that's expected, not a bug. For a tool only your projects use, add a Claude Code permission rule (see *Your own tools* above). For a common dev tool that every user of the plugin would want, add it to `hooks/guards.json`'s allow list (a plugin change, via a PR or your own fork). Separately, under auto mode a background classifier reviews some actions independently of the hooks — if it's unsure about something the hooks already allowed, you may still see a prompt or a brief pause there; that's Claude Code's own auto-mode behaviour, not something this plugin controls.

**Do I really need to be in a git repository?**
Yes. The pipeline relies on git for commits, history, CHANGELOG entries, and mid-iteration recovery. `/agile-dev:start` will offer to `git init` if your directory isn't a repo yet. `/agile-dev:improve` and `/agile-dev:change` will warn and ask, because a non-git existing codebase usually means you're in the wrong directory.

**The Environment phase offered a dev container — do I have to use it?**
Only if you said yes. Dev containers are opt-in; the Environment phase asks whether your project needs one and most projects don't. If you do opt in, it generates `.devcontainer/Dockerfile` and `.devcontainer/devcontainer.json`; in VS Code press `Cmd+Shift+P` → **Dev Containers: Reopen in Container** (Cursor and other container-aware editors have the same action) and Claude restarts inside it. If you don't, everything runs on the host with no further setup.

**How do I pause in the middle of an iteration?**
Close the Claude session at any approval checkpoint. `state.md` records where you are; running `/agile-dev:resume` (or `/agile-dev:iterate` directly) in the next session resumes from the exact same phase.

**What is `state.md`?**
A markdown file at `.project-artifacts/state.md` tracking the current phase, the current epic, the backlog (with statuses), completed iterations, and releases. The pipeline reads it on every command. Run `/agile-dev:status` to see a human-readable summary at any time.

**What is `pipeline-feedback.md`?**
A separate file at `.project-artifacts/pipeline-feedback.md` capturing **meta-feedback about the pipeline tool itself** (not your project). Append to it whenever something about the pipeline is awkward or surprising; it's reviewed at the iteration boundary. To turn the file into pipeline improvements, open Claude Code in the `agile-dev-pipeline` repo and run `/agile-dev:improve` against it.

**What is `token-usage.md`?**
A diagnostic log at `.project-artifacts/token-usage.md`, one row per completed phase: phase name, context (Foundation / iteration + epic / standalone change), subagent tokens spent in that phase, number of `Agent` calls, and a running cumulative total. Written automatically — nothing to turn on. It covers delegated subagent work only, since that's the only token usage a tool result exposes to the orchestrator; it does not include tokens the orchestrator itself spends on direct generation. Use it to find which phase or iteration used unexpectedly many tokens.

**What is `pipeline-lessons.md`?**
A diagnostic log at `.project-artifacts/pipeline-lessons.md`, written automatically whenever the *pipeline itself* — not your project — makes a genuine mistake and recovers from it: a Mid-iteration recovery tier firing, a checkpoint getting rejected because the draft substantively misread the request or added unrequested scope, or a hook denial that needed explaining. Each entry: what happened, why, how it was resolved. Different from `pipeline-feedback.md` in both author and trigger: that one is something *you* append when *you* notice friction; this one the pipeline writes on its own, without being asked, and only for real mistakes — ordinary checkpoint revisions (wording tweaks, preference changes) don't get logged.

**Something went wrong mid-iteration — how do I recover?**
The pipeline has three tiers:
1. **Loop back** — re-run a single phase that produced wrong output. Small fix, no work lost.
2. **Split** — close the partial work as iteration N-A and replan the rest as N-B. Use when half the spec was wrong but what shipped is keepable.
3. **Abandon** — record why and reset. Use when nothing is salvageable.
Claude offers the appropriate tier when defects surface; you confirm.

**An iteration surfaced that Architecture needs revising. Now what?**
Run `/agile-dev:revise <phase>` (where `<phase>` is `vision`, `architecture`, or `backlog`). It redoes that foundation phase and cascades changes downstream. Only allowed at `Idle` (between iterations) and only when an iteration explicitly flagged the need (e.g. at the Integration checkpoint).

**When do I run `/agile-dev:release`?**
At a milestone — MVP done, public release, end of a stable batch. It bundles all iterations closed since the last release into a versioned release note (`releases/v<version>.md`), tags the CHANGELOG, and bumps the `version` field in `state.md`. Releases are explicit, not automatic per iteration.

**Can I redo a phase I've already approved?**
Yes. Edit `state.md` to set `current_phase` back to the phase you want to redo, then run `/agile-dev:iterate`. For a clean approach, use the **Tier 1 — Loop back** recovery flow described above; the pipeline will re-run the phase and re-checkpoint.

**Do I need a dev container?**
No — it's opt-in. The whole pipeline runs on the host by default. The Environment phase only offers a dev container when the stack genuinely benefits (an unusual runtime, conflicting versions, or you want strict isolation). Tool permissions are handled by the plugin's PreToolUse hooks in every session, so you are *not* prompted to approve routine build/test/lint commands whether or not you use a container.

**Where do I report bugs or request features in the pipeline itself?**
Capture them in your project's `pipeline-feedback.md` during normal use. For deliberate reports, open an issue at https://github.com/mateuszgruszczynski/agile-dev-pipeline.

---

## What the pipeline does not do

- It does not push code, open pull requests, or deploy anything without your explicit instruction.
- It does not skip checkpoints — every plan and spec requires your approval before implementation begins.
- It does not make architectural decisions unilaterally — proposals always go through the Architecture phase with your review.

---

## Repository layout

For contributors or anyone curious about the plugin internals:

```
agile-dev-pipeline/
  .claude-plugin/
    plugin.json                   ← plugin manifest
    marketplace.json              ← marketplace listing (this repo serves as its own marketplace)
  commands/
    research.md
    start.md
    improve.md
    change.md
    tweak.md                      ← small change, no spec cycle: tests, commit, changelog line
    iterate.md
    resume.md                     ← continues from wherever state.md says the project is
    status.md
    release.md
    revise.md
  pipeline/
    analysis.md
    vision.md
    architecture.md
    backlog.md
    environment.md
    refinement.md
    decomposition.md
    test-plan.md
    development.md
    verification.md
    integration.md
    subagents.md                  ← model tier per subagent role (opus / sonnet / haiku)
    debugging.md                  ← reproduce-red → hypothesise → root-cause loop, loaded by any phase that hits a non-obvious failure
    retrospective.md              ← retired; explains what replaced it + still defines pipeline-feedback.md capture
    definitions.md                ← Definition of Ready / Testability / Done / Scope Fidelity
  hooks/
    hooks.json                    ← registers the PreToolUse permission + write guards, and the mod below
    permission-gate.sh            ← auto-approves safe dev tools, blocks dangerous commands, gates git commit
    bash_policy.py                ← the Bash decision permission-gate.sh uses (paths, uploads, secrets, wrappers)
    write-guard.sh                ← blocks credential writes, auto-approves in-project writes
    register.js                   ← mod: same Bash policy (JavaScript port) under auto mode's classifier (Claude Code v2.1.287+)
    guards.json                   ← policy lists the hooks and the mod read
    tests/                        ← bash_cases.json + run_tests.py: both policy copies checked on the same cases
  scripts/                        ← stdlib-only Python for mechanical steps (no tokens spent)
    bundle_select.py              ← iteration bundler
    backlog_integrity_check.py    ← broken epic-ID references + dependency cycles
    checkpoint_footer.py          ← progress footer line (incl. Skeleton / MVP milestones)
    feedback_check.py             ← decides whether an iteration is a hands-on feedback point
    log_tokens.py                 ← token-usage log rows
    pipeline_metrics.py           ← per-project report: rework per iteration, phase times, question waits, tokens
  evals/                          ← end-to-end cases for `claude plugin eval` (start --lite, change, tweak)
```

The commands reference phase definitions via `${CLAUDE_PLUGIN_ROOT}/pipeline/<phase>.md`. The hooks are wired through `hooks/hooks.json` (auto-discovered when the plugin is enabled); the same file's `modules` key loads `register.js`.
