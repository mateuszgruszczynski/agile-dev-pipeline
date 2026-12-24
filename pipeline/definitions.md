# Definitions: Ready / Testability / Done / Scope Fidelity

Single source of truth for the four gates the pipeline applies. Each definition lists conditions that must hold before a phase can advance. Update the conditions here, not in the phases that reference them.

These are quality gates, not phases. They are checked from inside the phases listed under "Where this is enforced".

---

## Definition of Ready (DoR)

**Purpose:** Gate before an epic enters Refinement. Confirms the backlog detail block is complete enough to start spec work.

**Conditions:**
- Epic has a name, type (FEATURE / INFRA / FIX / etc.), priority, and rough size
- Epic has a Journey step (or "cross-cutting") and a Slice (`Skeleton` / `MVP` / `Deferred`) — see the Story Map in [backlog.md](backlog.md)
- Description states what the epic delivers and why it matters
- 2–3 key scenarios are written (`As a [user], I can [action]`)
- 3–5 high-level acceptance criteria are listed
- Out-of-scope statement is present (1–2 sentences)
- Risks and unknowns are listed, or explicitly noted as none
- Dependencies on other epics are identified, and any blocking ones are resolved or scheduled
- The HLACs look testable in principle — a tester reading them can imagine writing scenarios for each

**Where this is enforced:**
- [backlog.md](backlog.md) — when producing the epic detail block
- [iterate.md](../commands/iterate.md), Refinement phase — refuse to start Refinement if the picked epic fails DoR; either fix the backlog block first, or pick a different epic

If DoR fails, fix the backlog block before continuing — do not paper over it inside Refinement.

---

## Definition of Testability (DoT)

**Purpose:** Gate inside Refinement and Test Plan. Each AC must be observable and verifiable in plain language; if it isn't, the AC is too implementation-specific or too vague.

**Conditions per AC:**
- Stated as an observable outcome — what the user sees or what the system makes available, not what function ran or what record was inserted
- Specific and unambiguous — two readers would agree whether it passed or failed on a given run
- Written in domain language — no class names, HTTP status codes, SQL, or table names
- Written in plain wording — one condition per sentence, at most 20 words, active voice, glossary terms (see [refinement.md](refinement.md), *Plain wording*)
- Has at least one BDD scenario that can be written for it without technical jargon
- Edge cases and failure modes for the AC are either covered by additional scenarios or explicitly listed as out of scope

**Where this is enforced:**
- [refinement.md](refinement.md) — when finalising the AC list. Each AC is checked against the DoT before the spec checkpoint.
- [test-plan.md](test-plan.md) — when writing scenarios. If a scenario cannot be written for an AC without technical jargon, the AC fails DoT — return to Refinement and rewrite it.

If DoT fails, the cheapest fix is almost always rewriting the AC, not adding more test scaffolding.

---

## Definition of Done (DoD)

**Purpose:** Gate at Integration close. The epic is not done until every condition holds.

**Conditions:**
- Production build succeeds with no errors
- Application starts and connects to all required services
- Manual smoke test of the core user journey passes
- Full **in-process** test suite passes (Unit + Component + in-process Contract) — no regressions
- Full **out-of-process** test suite passes (System-integration + E2E + out-of-process Contract) — no regressions; any quarantined test has a written reason and a follow-up FIX task
- Every AC traces to at least one passing scenario: a Verification-level scenario when the AC has any out-of-process observable, in-process otherwise (explicitly noted)
- Self-review checklist from [development.md](development.md) is satisfied
- No hardcoded credentials anywhere; `.env.example` and `.gitignore` are up to date
- Regression coverage exists for behaviour this epic touched (within the epic's scope)
- Documentation tasks listed in Decomposition are complete (README, API docs, runbook, ADRs as applicable)
- CHANGELOG.md has an entry for this iteration
- `i2-plan.md` and `i3-outcome.md` are written and accurate

**Where this is enforced:**
- [verification.md](verification.md) — Verification cannot complete until every non-quarantined out-of-process scenario passes and AC coverage is confirmed.
- [integration.md](integration.md) — Integration cannot be APPROVED until every DoD condition holds.
- [iterate.md](../commands/iterate.md), iteration close — closing the iteration is gated on a passing Integration checkpoint, which is gated on DoD.

**SPIKE epics (see [backlog.md](backlog.md)) — DoD adapts, it doesn't disappear:**
- Replace "every AC traces to a passing scenario" with: every AC (a question) has a recorded, reproducible answer in the findings document, tagged `works` / `works with limits` / `does not work` / `unverified` / `unresolved`. `unverified` or `unresolved` are legitimate, complete answers — they are not the same as an AC left unaddressed.
- Replace the pass/fail test-suite conditions with: the Test Plan variant for SPIKE epics (see [test-plan.md](test-plan.md)) passes — the evidence record exists and its reproduction steps actually reproduce it.
- The foundation-impact section (mandatory in the findings document) is complete, even when its content is "no impact."
- Everything else (no hardcoded credentials, documentation, CHANGELOG entry, `i2`/`i3` accuracy) applies unchanged.

**Policy effects on DoD** (driven by `.project-artifacts/policy.md`):

| Policy | DoD adaptation |
|---|---|
| `test_coverage = risk-based` (default) | All conditions above apply. "Regression coverage for behaviour this epic touched" means: an `anchor` scenario per AC, risk-tagged scenarios for touched risky behaviour, and a `bugfix` test for every defect fixed — not uniform coverage of every touched line (see [test-plan.md](test-plan.md)). |
| `test_coverage = thorough` | All conditions above apply unchanged, with edge / failure / regression scenarios for every AC. |
| `test_coverage = minimal` | Out-of-process scenarios are limited to happy paths; "no regressions" still applies but is measured against the reduced scenario set. AC trace still required (one happy-path scenario per AC is enough). |
| `test_coverage = none` | Drop "Full in-process suite passes", "Full out-of-process suite passes", and "Every AC traces to ≥1 passing scenario" from the DoD. Replace with: "Production build succeeds. Application starts and connects. Manual smoke test passes. Each AC marked pass/fail in the manual-smoke walkthrough with a one-line note in the Integration section of `i3-outcome.md`." The Verification section of `i3-outcome.md` is not produced and is not part of DoD. |
| `detail` and `autonomy` axes | Do not change DoD conditions; they only change verbosity / approval behaviour, not what counts as "done". |
| `packaging = each` | Adds to DoD: **a runnable deliverable artifact exists in `dist/<NNN>-<slug>/`** matching the type declared in `f2-architecture.md`, smoke-tested per `test_coverage`. Run instructions and external runtime requirements are recorded in `i3-outcome.md`. |
| `packaging = milestone` or `final` | DoD unchanged at iteration close (no `dist/` produced). At `/agile-dev:release` boundary, the release-time DoD adds: `releases/v<version>/` contains the deliverable artifact, `RUN.md`, runtime requirements, and `MANIFEST.txt` with sha256 hashes. |
| `iteration_size` (any value) | DoD conditions apply to **every epic in the bundle** when the iteration covers multiple. Every bundled epic's ACs must trace to passing scenarios (or in-process coverage with note, or manual smoke when `test_coverage = none`); `i3-outcome.md` covers every bundled epic; CHANGELOG entry lists every bundled epic. |

If DoD fails, fix it before approving Integration. Do not defer DoD failures to the next iteration without an explicit decision at the Integration checkpoint and a follow-up FIX epic in the backlog.

---

## Definition of Scope Fidelity (DoSF)

**Purpose:** Gate on any subagent-drafted content (Vision, Architecture, Backlog, Refinement). DoR and DoT catch a requirement that's *incomplete or ambiguous relative to what the user asked for*. Neither one catches a requirement that's complete, unambiguous, and correctly implemented — but that nobody asked for in the first place. A draft can pass DoR and DoT perfectly while still containing fabricated scope (e.g. a stated requirement for "a selector" silently expanded into "automatic detection logic," or example documents shown for context turned into a requirement to migrate them). This is a different failure mode and needs its own gate.

**Conditions:**
- The "Added beyond what was stated" list — every capability, feature, or behaviour in the draft that the user did not explicitly request, named individually, with a one-line reason it seemed reasonable to add — is produced by **an independent spec-critic subagent, not by the drafting subagent self-reporting on its own work.** A drafter checking its own output for what it silently added is the same weak check as an orchestrator trusting that self-report; neither is independent. The critic subagent receives the draft plus the actual requirements context (the conversation's confirmed worked examples, non-goals, ACs, design decisions — whatever the phase has) and is instructed to find gaps, ambiguity, inconsistency, and interpretation-space as well as unstated scope — adversarial review is its only job. If it finds nothing added, the list says so explicitly ("None — every item traces to something the user said") — never just omitted.
- **Coverage scan.** Alongside the added-scope list, the critic rates each category below as **Clear** / **Partial** / **Missing** for the draft in hand (skip categories that genuinely don't apply to the phase, saying so):

  | Category | What "Clear" means |
  |---|---|
  | Functional scope & behaviour | Every capability has a stated trigger, input, and observable result |
  | Domain & data | Entities, identity / dedup rules, lifecycle and state transitions, volume |
  | Interaction & UX flow | Steps, error / empty / loading states, what the user sees on failure |
  | Non-functional | Performance, reliability, security / privacy, accessibility, observability — with numbers where it matters, not "fast" or "robust" |
  | Integrations & external dependencies | Each dependency's failure mode, versioning, limits, mockability |
  | Edge cases & failure handling | Boundaries, concurrency, partial failure, retries |
  | Constraints & trade-offs | Tech, budget, compliance, deadlines, explicit rejected alternatives |
  | Terminology | Every domain term used consistently and matching the project glossary (`.project-artifacts/glossary.md`) |
  | Completion signals | Every AC / success criterion is testable (DoT) |
  | Placeholders | No `TBD`, `TODO`, "etc.", or vague quantifiers left in requirements |

  Every **Partial** or **Missing** becomes an **open question**, written in plain language and ranked by **impact × uncertainty** (high / medium / low each). **There is no cap on the number of questions** — the pipeline is spec-first and every real gap is resolved with the user, never silently defaulted. The orchestrator asks them before the checkpoint, highest-ranked first — in foundation phases one at a time (the usual one-question-per-message rule), in Refinement inside its single prepared batch (see [refinement.md](refinement.md), *Question flow*); low-impact ones may be grouped into one question as **Intended approach** defaults the user confirms or overrides — each still listed individually. When answers change the draft materially, re-run the critic on the changed parts until it reports no remaining high-impact gap.
- The orchestrator still reviews the critic's list against the actual conversation before presenting anything — a second check on top of the critic's independence, not a replacement for it.
- At the checkpoint, the list is presented **separately and first**, before the main artifact — short, bolded, one line per item. (In Refinement it is the first question of the batch instead — see [refinement.md](refinement.md).) It is never folded into the body of the spec/vision/architecture doc, where it's easy to miss in a long document.
- Each item needs an explicit confirm or strike from the user — not a blanket APPROVE of the whole checkpoint. An item the user strikes is removed from the artifact before it's saved. An item they confirm becomes a stated requirement going forward; it does not need to be re-flagged on a later pass.

**Where this is enforced:**
- [vision.md](vision.md) — Vision Statement, MVP definition, user journeys
- [architecture.md](architecture.md) — architecture decisions
- [backlog.md](backlog.md) — epic generation
- [refinement.md](refinement.md) — spec and AC drafting

If DoSF surfaces an added item the user wants to keep, that's a legitimate requirement now — update the artifact and move on. The gate exists to make that an explicit decision, not a silent one.
