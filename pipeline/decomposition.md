# Decomposition Phase

**Purpose:** Break the approved epic spec into concrete tasks, assigned by role. Tasks should be small enough to be independently completable and reviewable.

**What to define per task:**
- Short title
- Role responsible: DEV / QA / DEVOPS / SRE / SECURITY / DESIGN / DATA
- Description (what exactly needs to be done)
- Dependencies on other tasks in this iteration
- Testability notes (how will we know this task is done?)

**Roles reference:**

Use the role set chosen during Architecture. Small projects may use only DEV + QA; large distributed systems may use all. Apply only the roles relevant to this project.

| Role | Responsibility | Typical app types |
|---|---|---|
| DEV | Implementation, in-process tests (Unit / Component / in-process Contract), code review | All |
| QA | Test strategy and out-of-process tests (System-integration / E2E / out-of-process Contract) — owned by Verification phase. Type follows architecture: UI, API, protocol, CLI, file-batch | All |
| DEVOPS | CI/CD, containers, infrastructure, deployments | Web, backend, distributed |
| SRE | Reliability, observability, alerting, runbooks | Backend, distributed |
| SECURITY | Threat modeling, dependency audits, secrets, input review | All (scaled to risk) |
| DESIGN | UX/UI design, accessibility, design system, visual styling | Web, desktop, mobile |
| DATA | Analytics, event tracking, data pipelines, dashboards | Web, mobile, data products |

**Task types to consider (only include relevant ones):**
- DEV: implementation tasks plus in-process tests (Unit, Component, in-process Contract), broken down by component or layer
- QA: out-of-process test tasks owned by Verification — System-integration, E2E, out-of-process Contract — with the **type** specified per task (UI, API/HTTP/gRPC/GraphQL, Protocol/TCP/UDP/sockets/pub-sub/MQTT/Kafka/WebSocket, CLI, File-batch). E2E does not imply UI; pick the type the user or system actually uses.
- DEVOPS: pipeline, containerization, environment config, deployment scripts, **local run verification** (ensuring `npm start` / `docker compose up` / equivalent works end-to-end on a developer machine)
- SRE: monitoring, alerting, runbooks, dashboards
- SECURITY: dependency audit, secrets management, input validation review, threat model update
- DESIGN: component design, accessibility review, design tokens, styling, UX review
- DOCS: any documentation that must be produced or updated as part of this epic (see Documentation Policy below)

**Documentation Policy:**
Generate documentation as part of the iteration that produces the thing being documented — not as a separate later effort. For each epic, determine at decomposition time which docs are needed:

- **API docs** (e.g. OpenAPI spec, man page, CLI --help) — DEV task, done when the API is done
- **README / getting started** — DEV or DOCS task; update on any public-facing change
- **Architecture Decision Records (ADRs)** — written in Architecture for foundation decisions; during an iteration, one ADR per design decision that meets **all three**: (1) hard to reverse — changing it later means migrating data, breaking a contract, or rewriting more than the epic itself; (2) surprising without context — a future reader (or agent) would likely "fix" it back to the obvious choice; (3) a real trade-off — a genuine alternative was considered and rejected for a stated reason. Anything failing a criterion stays as a one-line entry in the spec's Design Decisions section — no ADR. Keep ADRs short: context, decision, rejected alternative(s), consequences.
- **Changelog entry** — added to CHANGELOG.md as part of every merged feature or fix
- **Runbook / ops guide** — SRE task, done alongside the observability work in Development
- **Onboarding / user guide** — DOCS task; only for user-facing features, written when the feature is stable

Documentation tasks appear in the task list like any other task, with a role owner and a done condition.

**Guidelines:**
- **Streams and waves, so the build can run in parallel.** Group tasks into **streams**: each stream owns its new files and one agent can build it. Order the tasks in **waves** by dependency: a task's wave comes after every task it needs. List the files more than one stream must touch, and the order of their edits. A single stream is fine when the work is one chain. Development builds the streams in parallel, wave by wave ([development.md](development.md), *Parallel build*).
- No time estimates in the plan — no hours, working days or calendar days (see [refinement.md](refinement.md), *No time estimates*).
- Flag tasks that block others clearly
- Each DEV task's tests follow the Test Plan's risk-based selection ([test-plan.md](test-plan.md)) — in-process tests where a scenario is tagged at an in-process level, plus a Verification-owned scenario (QA) where the behaviour is observable out-of-process. A task with only trivial glue gets no test of its own.
- Infrastructure and security tasks should not be deferred to the end
- For epics with a UI: always include at least one DESIGN task and at least one E2E scenario of type UI. For backend / protocol-only epics, the equivalent E2E task is API / Protocol / CLI / File-batch typed — pick the type that matches how the epic is actually used
- **Confidence flag per DEV task.** Mark a task `confidence: low — <reason>` when its correct behaviour can't be predicted confidently from the spec and the code: unfamiliar library or API, an ambiguous corner the spec leaves open, a non-trivial algorithm, behaviour that depends on data you haven't seen. Unmarked means normal confidence. The Test Plan turns each flag into a `low-confidence` scenario ([test-plan.md](test-plan.md)). Flag honestly — an agent's confidence is not well calibrated, so the flag only adds tests; it never removes a scenario that a risk tag requires.
- **Any epic that handles untrusted input (user-supplied data, external API responses, file uploads, anything crossing a trust boundary) gets a SECURITY task by default** — not only when someone thinks to add one. Run it after the CLI/API surface is wired, so there's something real to check (input validation, output encoding, secret handling).

**Step 1 — Read the locked design decisions (no new approval gate)**

The non-trivial implementation choices were surfaced and confirmed during **Refinement** and live in the **Design Decisions** section of `i1-spec.md`. Read them — they are constraints for the task breakdown. Do **not** re-open them with the user.

Decomposition occasionally surfaces a genuinely new decision the spec didn't anticipate (a task ordering forces a structural choice, a dependency reveals a missing integration call). When that happens:
- `semi-automatic` (default) / `ai-driven` → pick the reasonable default consistent with the spec and the existing decisions, and **record it** as an added line in the Design Decisions carried into `i2-plan.md`. Only pause if the new decision materially changes scope or contradicts an AC — that's a Refinement loop-back, not a task-planning question.
- `user-driven` → present the new decision using [refinement.md](refinement.md)'s **Decision needed** / **Intended approach** template — topic, options with tradeoffs, or the intended approach and why — not a short title, then wait.

This keeps Refinement as the single engagement point: by the time Decomposition runs, *how* is already settled.

---

**Step 2 — Task list**

**Subagent — default for task list drafting.** Skip only for very small epics (<5 tasks). Role assignments and dependencies stay with the orchestrator — they need conversation context.

- **Pass:** approved spec (`i1-spec.md`) including its Design Decisions, active role set (from `f2-architecture.md`), Task types + Documentation Policy below.
- **Expect:** ordered draft list with proposed role + description + done condition per task, and a `confidence: low — <reason>` flag on any DEV task that warrants one. Orchestrator reviews roles, adjusts dependencies, writes tasks into `i2-plan.md`.

**Output:**
- Write `i2-plan.md` (create the file with a `# Iteration NNN Plan` heading):

  ```markdown
  # Iteration NNN Plan

  ## Design Decisions

  [carried from i1-spec.md, plus any default recorded in Step 1; one line each: topic → chosen approach]

  ## Tasks

  [ordered task list]
  ```

After writing Tasks, **immediately run the Test Plan phase** (load `${CLAUDE_PLUGIN_ROOT}/pipeline/test-plan.md`) without pausing for user input. Test Plan appends the **Test Scenarios** section to the same `i2-plan.md`. The combined checkpoint at the end of Test Plan presents the full `i2-plan.md`.

**Policy effects** (`detail` axis):
- `full` — task title + role + description + dependencies + testability/done condition.
- `sparse` — task title + role + one-line description. Drop dependencies unless critical, drop testability note.
- `minimal` — task title + role only (one line per task). No description, no deps.
- `confidence: low` flags are kept at every `detail` level — the Test Plan depends on them.

**Bundle handling**: when the iteration has multiple epics, `i2-plan.md` Tasks section has one sub-section per epic. Tasks within each sub-section are tagged with the parent epic (e.g. `EP-3 DEV-1 — Index schema`). The straightforward / judgment-needed checkpoint rule applies to the bundle as a whole, not per epic.
