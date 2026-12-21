# Test Plan Phase

**Purpose:** Translate the approved ACs into a concrete, human-readable test plan — a set of acceptance test scenarios written in BDD format **before any code is written** (shift-left). The output is a plan, not executed tests: it specifies expected behaviour and tags each scenario with a **level** (scope/isolation) and a **type** (interface/medium). Implementation is split between Development (in-process levels) and Verification (out-of-process levels).

**Format per test scenario:**

- **ID** — short identifier (e.g. T-01)
- **Feature** — the epic or feature being tested
- **Scenario** — one-line description of what is being verified (e.g. "User logs in with valid credentials")
- **Covers AC** — reference to the AC from Refinement this scenario validates
- **Level** — assigned using the decision rule below: Unit / Component / Contract / System-integration / E2E
- **Type** — UI / API (HTTP/gRPC/GraphQL) / Protocol (TCP/UDP/sockets/pub-sub/MQTT/Kafka/WebSocket) / CLI / File-batch / etc. A scenario may carry more than one type (e.g. *API + Pub-Sub* for a request that triggers a downstream message)
- **Owned by** — derived from level: in-process levels (Unit, Component) → Development; out-of-process levels (System-integration, E2E) → Verification; Contract → either, depending on form (see below)
- **Why tested** — one tag from *Risk-based selection* below (`anchor` / `unreadable` / `high-cost` / `low-confidence` / `bugfix`). A scenario with no honest tag is not written.
- **BDD scenario:**
  ```
  Given [the context or preconditions — system state, user role, data setup]
  When  [the action the user or system takes]
  Then  [the observable outcome — what the user sees or what the system makes available]
  And   [additional outcome assertions, if needed]
  ```
- **Notes** — edge cases, variants, or explicit exclusions

**Writing guidelines:**
- Write in plain language that a non-technical stakeholder can read, follow, and verify during a live demo
- Use domain language from the spec — no class names, HTTP status codes, SQL, or database table names in the scenario text
- "Then" describes what the user observes or what the system makes available — not what function was called or what record was inserted
- Happy path scenarios first, then alternative paths and failure cases
- If a scenario cannot be written without technical jargon, the AC is probably too implementation-specific — go back and rewrite the AC in Refinement
- Each scenario should be independently executable: a reader with no prior context should be able to follow it

**Levels and types — orthogonal axes:**

- **Level** describes scope and isolation (what is real vs. faked, in-process vs. out-of-process). It is independent of the medium.
- **Type** describes the interface or medium the test exercises. UI is one type; an HTTP API is another; a Kafka topic, a TCP socket, a CLI invocation are others. A backend service can have E2E tests entirely at the API or protocol type — there is no rule that E2E means UI.

Assign **both** axes per scenario. The level decides which phase owns the test; the type decides what tooling is used to drive it.

**Level decision rule (assign the lowest level that meaningfully verifies the scenario):**

```
1. UNIT — in-process, owned by Development
   Can this be verified by calling a function/method/class in isolation,
   with all dependencies replaced by fakes or test inputs?
   → Yes: Unit test. Stop.

2. COMPONENT — in-process, owned by Development
   (Also called module-integration or in-process integration.)
   Does this require two or more real internal classes working together
   (e.g. service + repository, handler + use-case), with external
   dependencies (DB, queue, third-party API) replaced by mocks or fakes?
   Does it run inside the same process as the application code
   (e.g. Spring's @SpringBootTest, FastAPI TestClient, ASP.NET WebApplicationFactory)?
   → Yes: Component test. Stop.

3. CONTRACT — owned by either phase
   Does this verify the schema/shape/protocol at a boundary with an external service?
   - If the test runs against a static contract or mock server in-process: Development.
   - If the test requires the running service or a deployed mock: Verification.
   → Yes: Contract test. Stop, and tag which phase owns it.

4. SYSTEM-INTEGRATION — out-of-process, owned by Verification
   Does this require the assembled application running behind its real interface
   (HTTP / gRPC / message queue / socket / CLI), with real internal infra
   (real DB, real Redis, real broker — typically via Testcontainers or a deployed
   stack), and external third parties stubbed via a real mock server?
   → Yes: System-integration test. Stop.

5. E2E — out-of-process, owned by Verification
   Does this require a full operator/user journey across the system, possibly
   chaining multiple interfaces (e.g. HTTP request triggers a Kafka message that
   updates a DB read by another HTTP endpoint)?
   The journey may or may not involve a UI — type is independent of level.
   → Yes: E2E test. Tag the type(s) it spans.
```

**Anti-conflation reminder:** Do not write "E2E (UI)" or "E2E (non-UI)" as if they were levels. Write *Level: E2E, Type: UI* or *Level: E2E, Type: HTTP API*.

**Definition of Testability:** Every AC must satisfy the DoT in [definitions.md](definitions.md). If you cannot write a scenario for an AC without technical jargon, the AC fails DoT — return to Refinement and rewrite it before continuing.

**Anti-duplication rule:** If a scenario is assigned to Unit, do not also write a Component or System-integration test for the same behaviour. Higher-level tests verify integration paths and user flows — not logic already covered below. When in doubt, ask: "what would break here that a lower-level test would not catch?"

**Risk-based selection.** Tests exist to catch what reading the code can't, and to remember intended behaviour for the next session or agent that edits it — not to restate logic an agent can verify by reading. Every scenario carries exactly one **Why tested** tag:

| Tag | Write a scenario when… |
|---|---|
| `anchor` | **One per AC, always** — the AC's observable behaviour, at the level the decision rule below picks. Plus one smoke scenario per user-journey step the epic touches, and table-driven or property-based cases for branch-heavy pure logic (parsers, calculators, state machines, format conversions). |
| `unreadable` | Correctness depends on behaviour code reading can't confirm: integration boundaries and external contracts, persistence and migrations, concurrency / timing / time zones / clocks, config and environment differences, serialization / encoding / numeric precision, performance budgets, real library or platform behaviour. |
| `high-cost` | Getting it wrong is expensive or irreversible: money, auth and permissions, data loss or corruption, privacy / security boundaries, destructive or irreversible operations. Edge and failure paths are written here, not everywhere. |
| `low-confidence` | Decomposition flagged a task `confidence: low` (see [decomposition.md](decomposition.md)), the spec-critic or a blind-read review found ambiguity, or the implementer becomes unsure mid-Development. Confidence is a trigger, never an exemption: high confidence does not remove an `unreadable` or `high-cost` scenario. |
| `bugfix` | Every defect fixed in this iteration (pre-existing failure, Verification failure, user-reported bug) — written red-first, see [debugging.md](debugging.md). |

**Do not write:** tests that restate the implementation (getters/setters, field mapping, framework wiring, constants, delegation glue); tests of what the compiler or type system already guarantees; layout-only UI checks (Integration's manual smoke covers them); a second test for behaviour already covered at a lower level (anti-duplication rule above).

**Coverage requirement:** Each AC needs at least one scenario at its lowest meaningful level — but every AC with an out-of-process observable (anything visible at the application's real interface) **must also have a System-integration or E2E scenario** owned by Verification. In-process coverage alone is not sufficient when the AC describes behaviour the user or another system observes through the wire.

**Guidelines:**
- Write at least one scenario per AC (its `anchor`); write additional edge-case and failure-path scenarios only where a risk tag justifies them (under `test_coverage = thorough`, write them for every AC)
- Scenarios should be readable by someone who did not write the spec
- If a scenario cannot be written clearly, the AC is probably too vague — go back and tighten Refinement
- After assigning levels, verify the set covers all ACs without obvious gaps or redundancy
- *When working on an existing codebase:* also write regression scenarios for existing behaviour that this epic touches and that carries a risk tag (`unreadable` / `high-cost`), or that sits on a journey step the epic changes. If such behaviour has no tests, write them now before changing anything.
- *For DATA, format, or specification-style epics* (the epic's output is defined by a document or schema, not just behaviour): document-structure tests alone tend to miss real ambiguity. Prefer a small reference implementation written strictly from the document's own rules, plus machine-checkable worked examples (`example:` lines checked against fixtures), compared against hand-computed expectations. This has caught real ambiguities that reading the document didn't surface.
- *For SPIKE epics* (see [backlog.md](backlog.md)): the usual levels don't apply — there's no code to put a Unit or Component test around. Instead, write one scenario per AC that checks the evidence record itself: did the probe produce output, is the result tagged with one of the allowed outcomes (`works` / `works with limits` / `does not work` / `unverified` / `unresolved`), and does re-running the recorded reproduction steps actually reproduce it. Owned by whichever phase ran the spike — usually Development, since there's no separate out-of-process layer to speak of. Skip entirely when the evidence requires the user's own login or account — record that as manual evidence instead (see [verification.md](verification.md)).

**Subagent — default for BDD scenario drafting.** Skip only for very small epics (<3 ACs). Level/type tagging stays with the orchestrator — the pyramid rule needs judgment.

- **Pass:** approved spec (`i1-spec.md`) with ACs, the Tasks section with its `confidence: low` flags, writing guidelines and the Risk-based selection table from this file, BDD format spec. Tell it to produce one `anchor` scenario per AC plus only the risk-tagged scenarios the table justifies, each with its proposed **Why tested** tag and a one-line reason.
- **Expect:** draft scenarios in BDD format with proposed Why-tested tags, no level/type tags. Orchestrator checks each tag (drops scenarios whose reason doesn't hold, adds missing ones for risky areas the draft skipped), assigns level (decision rule) and type (matching architecture interfaces), writes `i2-plan.md`.

**Output:**
- Append a **Test Scenarios** section to `i2-plan.md`:

  ```markdown
  ## Test Scenarios

  [BDD scenarios, one anchor per AC minimum, with level/type/owner/why-tested tags]
  ```

**Policy effects:**

`test_coverage` axis:
- `risk-based` (default) — full behaviour above: one `anchor` per AC plus only the scenarios a risk tag justifies.
- `thorough` — ≥1 scenario per AC plus edge / failure / regression scenarios for every AC, risky or not. Tags are still recorded. For safety-critical or regulated work where uniform coverage is itself a requirement.
- `minimal` — one happy-path `anchor` scenario per AC; skip edge-case and failure-path scenarios unless an AC explicitly names one. No regression scenarios unless the touched code has no existing tests at all. `bugfix` scenarios are still written.
- `none` — this phase is **skipped entirely** by the orchestrator; `i2-plan.md` is not produced. Iteration goes Decomposition → Development (no Test Plan, no Verification). DoD adapts accordingly (see definitions.md).

`detail` axis (applies whenever the Test Plan runs):
- `full` — full BDD scenarios with Given / When / Then / And + Notes per scenario, Why-tested tag with its one-line reason.
- `sparse` — Given / When / Then only, no Notes block; Why-tested tag without the reason.
- `minimal` — scenario ID + one-line scenario name + level/type tag + Why-tested tag + AC reference. No Given/When/Then. The orchestrator can fill the BDD later if needed.

**Bundle handling**: the Test Scenarios section of `i2-plan.md` covers all bundled epics. Each scenario's `Covers AC` field references the epic-prefixed AC (e.g. `Covers AC: EP-3.AC-1`). Scenarios can be grouped per epic or interleaved — but tags must be unambiguous so Verification knows which epic each test belongs to.

**⛳ CHECKPOINT Plan:** Present the complete `i2-plan.md` (tasks + scenarios). User confirms both the task breakdown and the scenario coverage are correct. No implementation begins until approved. (Skipped entirely when `test_coverage = none` — in that case Decomposition's conditional checkpoint still applies.)
