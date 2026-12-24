# Refinement Phase

**Purpose:** Elaborate the backlog detail block (description, key scenarios, HLACs, out-of-scope, risks) into a full implementable spec with detailed Acceptance Criteria **and the key design decisions for how it will be built**. Output: `i1-spec.md` — the source of truth for this iteration; replaces the backlog block.

Refinement is **the** engagement point for an iteration: behaviour (what) and design (how) are settled together here, so everything downstream (Decomposition, Development, Verification, Integration) can run without further approvals. Spend the user's attention here — in one sitting: everything the spec needs from the user is prepared first, then asked in one back-to-back batch (see **Question flow** below).

If Vision built an Impact Map, don't re-derive "why does this epic matter" from scratch — reference the Impact/Deliverable link this epic already traces to (see [vision.md](vision.md), [backlog.md](backlog.md)). The answer already exists; this phase just needs to stay consistent with it, not re-ask it.

**SPIKE epics — a read-only pre-survey is allowed before sizing, and ACs are questions.** A `SPIKE` epic (see [backlog.md](backlog.md)) can't be sized responsibly without knowing roughly what's there — explicitly permitted: a brief, read-only look at the external system or data before confirming the box (its stopping rule — see [backlog.md](backlog.md)) and ACs, disclosed to the user as part of what Refinement produced, not hidden. Phrase ACs as questions answered with evidence ("Does the API expose historical data, and under what tier?"), not behaviour. The result vocabulary is `works` / `works with limits` / `does not work` / `unverified` / `unresolved` — not pass/fail (see the Definition of Done adaptation in [definitions.md](definitions.md)). The deliverable is a findings document with a mandatory foundation-impact section — see [backlog.md](backlog.md) and [integration.md](integration.md) for what happens with it.

**Discovery/format epics — outcome-phrased ACs, evidence may revise the spec.** For an epic whose job is to *discover* a format or structure from real data (not build against an already-known one), phrase ACs as outcomes ("every status the module needs is defined and justified") rather than locking in literal values before the evidence exists — a literal AC written before real data is seen is a common source of the build later contradicting an approved AC. Add a standing clause to the spec: "evidence from the real data may change the lists in this spec; changes are recorded in a revision section and reported at Integration." Record any such deviation in the spec's revision section as it happens, not as a silent exception discovered later.

**What to produce:**
- Detailed description of the epic's scope
- User stories or scenarios (format: "Given / When / Then" or "As a [user], I want [action] so that [outcome]")
- Acceptance Criteria (ACs) — specific, testable, unambiguous conditions for done
- What is explicitly out of scope for this epic
- Edge cases and failure modes to handle
- UI/UX notes if applicable (rough wireframes, flow descriptions, behavior on error states, design level requirement from Architecture)
- Performance or reliability requirements specific to this epic
- Security considerations specific to this epic
- **Design Decisions** — the non-trivial implementation choices this epic implies (see below)

**No time estimates.** Specs and plans contain no durations — no hours, working days or calendar days. The agents build an iteration in minutes to hours, so a human-effort estimate is meaningless here, and checking it wastes the critic's and the user's attention. Epic sizes are relative points for the bundler, not time. The only duration the pipeline uses is an agent's own expected run time, as a progress signal ([iterate.md](../commands/iterate.md), progress rules).

**Plain wording — for ACs, questions and their options.** Taken from the writing rules of ASD-STE100 (Simplified Technical English), so the user reads fast and nobody misreads. The standard's fixed dictionary is not used: domain terms come from the project glossary.
- One requirement or one decision per sentence.
- At most 20 words per sentence in ACs, questions and options; at most 25 in descriptive text (scope, notes).
- Active voice, present tense: say who does what — "The app saves the run", not "The run is saved". Use "must" for a requirement.
- One word for one meaning: always the glossary term, never a synonym for variety.
- No noun stacks longer than three words ("skip recovery dialog button" → "the button in the Skip dialog").
- A list or a worked example instead of a long sentence; write conditions as "If …, …" or "When …, …".

**Question flow — prepare everything, then ask in one batch.** The user often works on something else while the pipeline runs and switches back when a question appears. A question that arrives after a pause — or after the pipeline went off to look something up — costs them another context switch. So nothing is asked until every question is ready, and once asking starts nothing else runs until the batch is done. This changes *when* questions are asked, never *how many*: every open point is still asked.

1. **Prepare — ask nothing yet.** Say in one line that preparation has started and roughly how long it takes (usually a few minutes — the user can step away). Then:
   - Read what the spec needs: the backlog block, the relevant Vision and Architecture sections, the glossary, and the code and data the epic touches. Any lookup needed to word a question or its options happens now — never between questions.
   - Draft the spec (*Subagent — default for spec drafting* below). Every point the inputs don't settle goes into the draft as a proposed answer marked `[proposed]` and becomes a question, with that answer as the recommended option.
   - Identify the design decisions (below).
   - Run the spec critic on the draft; its open questions join the list.
   - Merge into one list: remove duplicates, group by epic and topic so related questions sit together, highest impact first within each group.
   - Save the list next to the spec before asking — `i1-questions.md` in the iteration folder (`questions.md` for a standalone change) — so a closed session or a context compaction mid-batch loses nothing. If that file already exists and the draft still has `[proposed]` markers (the session ended after preparation), skip straight to step 2 with it. A list prepared ahead during the previous iteration's build is reused the same way, after the change check in [iterate.md](../commands/iterate.md)'s *Look-ahead*.
2. **Ask — one batch, back to back.** Use `AskUserQuestion`, up to 4 questions per call (the tool's limit): one decision per question, worded per **Plain wording** above, options grounded in the draft, the recommended one first and marked `(Recommended)`, a one-line trade-off per option. When a call's answers come back, send the next call straight away — no tool calls, lookups, drafting or subagents in between. Never put several questions in one chat message; without `AskUserQuestion`, ask one question per message, still back to back. Under `unattended: true` (evaluation runs, see [iterate.md](../commands/iterate.md)), ask nothing: write each question's recommended option into the questions file as its answer, marked `(unattended)`, and continue with approval mode A. The batch holds, in this order:
   1. the previous iteration's **Decisions made during the build**, if no one has confirmed them yet (normally that happens at its Integration checkpoint) — `Keep all` / `Change some` (via `Other`); a change becomes a FIX epic or a backlog edit after the batch;
   2. the DoSF **Added beyond what was stated** list, numbered — `Keep all` / `Strike some` (numbers go in `Other`); skipped when the critic found nothing added;
   3. every behavioural and critic question, and each **Decision needed**;
   4. one question listing the **Intended approach** items — `Keep all` / `Change some` (via `Other`);
   5. **what the build will need from you** — real credentials that can't be mocked, a device, an account, a hands-on check — so the build never has to stop for them. Per item: `I'll set it up now` (for a secret: the user puts it in `.env` themselves — never typed into the chat), `At the end of the iteration`, or `Mock it` when mocking is possible. Skipped when nothing is needed;
   6. the open invitation (see Design decisions) — `Nothing to add` / `Other`;
   7. under `semi-automatic` only, always last — the **approval mode**: **A** `Build once my answers are applied` (the final spec is shown with the results) or **B** `Show me the updated spec first`. Asked every time; see the checkpoint below.
3. **Follow-ups — one short round, straight after.** Answers can open questions nobody could prepare: an `Other` answer that introduces new behaviour, or a choice that needs a dependent decision. Ask all of them in one more back-to-back round right after the batch — only reading the answers comes between the two. If an answer asks to discuss a topic rather than settle it, park it ("Parking [topic] — continuing with the rest"), finish the round, then return to it ("Back to [topic] — <one-line recap>") and settle it before applying answers.
4. **Apply.** Record the answers in the questions file, then fold every answer into the spec: each `[proposed]` marker becomes the confirmed answer, struck items are removed, design decisions are recorded. No `[proposed]` marker may remain. If the answers changed the draft materially, re-run the critic on the changed parts (DoSF); a new high-impact gap is asked as one more short round — before the check starts, tell the user it's running and takes a couple of minutes, so they know whether to wait.

**Design decisions — surface them here, before the checkpoint:**

While preparing (Question flow step 1), identify every non-trivial implementation decision the draft implies but does not specify. These are choices Claude would otherwise make silently and bury in code. Common categories:

- Data model: schema structure, how entities are identified or deduplicated over time, indexing strategy
- Algorithm or strategy: matching logic, ranking, caching, retry/backoff approach
- Integration style: sync vs async, polling vs webhook, batch vs streaming
- State management: where/how state is stored, consistency guarantees, handling of concurrent updates
- Error and partial-failure handling: what happens when a multi-step or external operation fails halfway, what the user sees
- **External services & credentials:** which third parties this epic calls; for each, whether it can be **mocked/stubbed** for testing and demo, or genuinely needs a real account/key. (This drives Integration: anything mockable must not block the run later — see [integration.md](integration.md).)
- **Confidential inputs:** if this epic reads anything confidential (internal docs, customer data, proprietary content) to inform the spec or as fixture data, decide now how it's isolated — see the pattern in [development.md](development.md)'s Confidential inputs section.

Write each decision in one of two forms:

> **Decision needed — [topic]**
> - Option A: [description] — [tradeoff]
> - Option B: [description] — [tradeoff]
> *(Option C if genuinely distinct)*
> Which do you prefer?

> **Intended approach — [topic]**
> I'll [approach] because [reason]. Tell me if you'd rather do it differently.

Use **Decision needed** when multiple approaches are genuinely reasonable with meaningful consequences; the user (product owner *and* engineer) chooses. Use **Intended approach** when one path is clearly right for this stack but non-obvious enough that the user should know — a notification with an override window, not a question. In the batch, each **Decision needed** is its own question and the **Intended approach** items share one confirm-or-change question — their override window (Question flow step 2). The open invitation — *"Anything else about how this should work that you want captured rather than left to me?"* — is always asked.

Record every confirmed choice in the **Design Decisions** section of `i1-spec.md`. Treat them as constraints, not suggestions. Decomposition reads them; it does not re-ask. Mark a decision `(ADR)` when it meets all three ADR criteria in [decomposition.md](decomposition.md)'s Documentation Policy — Decomposition then adds the DOCS task for it.

**Behavioural gaps to look for while drafting — adapt to the epic, do not run as a script.** The list below is a non-exhaustive starter set. Pick the ones that close real gaps for *this* epic and skip any that the backlog detail block or earlier decisions already settle. **Preparation is complete when every item in the Output section below can be produced and every AC satisfies the Definition of Testability** — running through every example is not the goal; getting to a confident, testable spec is. There is no question budget: the spec critic's coverage scan (see below) surfaces any gap the draft missed, and those are asked too.

- "What should happen if [edge case]?"
- "Is there a specific UI pattern you have in mind?"
- "Should this be backwards compatible with anything?"
- "What's the acceptable failure behavior?"

**Use the project glossary.** Write the spec in the terms from `.project-artifacts/glossary.md` (create it if missing — e.g. a standalone `/agile-dev:change` on a project without Vision). When the conversation introduces a new domain term, or the user corrects what a term means, add or update its glossary row — before drafting, or in step 4 when the term comes from an answer — the spec, ACs, test scenarios, and code names all inherit it.

**Gates:**
- Before starting Refinement, confirm the picked epic satisfies the **Definition of Ready** in [definitions.md](definitions.md). If it doesn't, fix the backlog block first.
- Before the Refinement checkpoint, confirm every AC satisfies the **Definition of Testability** in [definitions.md](definitions.md). If any AC fails DoT, rewrite it.

**Worked examples for behavior-critical ACs.** For any AC where the *interpretation* of the behaviour could plausibly be misread (matching/identity logic, ranking, transformations, anything where "obvious" hides a choice), attach at least one concrete worked example — specific input → expected output. This is the cheapest defence against a subagent or implementer building the wrong thing from a correct-sounding but ambiguous AC. In deep-requirements mode, reuse the worked examples confirmed in Vision as the anchor and extend them per AC.

**Subagent — default for spec drafting.** Drafting is part of Question flow step 1 — it runs before any question is asked. The questions and answers stay with the orchestrator.

- **Pass:** backlog detail block, the relevant Vision and Architecture sections, the project glossary, **the confirmed worked examples and non-goals from Vision (`f1-vision.md`) when present**, pointers to the code and data the epic touches, the Output requirements below. Tell it to apply DoT to every AC, write ACs and questions per **Plain wording**, make every behavior-critical AC consistent with the worked examples, and never decide silently: wherever its inputs don't settle a point, write the most reasonable choice marked `[proposed]` and return it as a question — 2–4 options, the proposed one first, a one-line trade-off each. The same goes for any design decision it can't settle.
- **Expect:** the draft plus its question list. Orchestrator **reviews the draft against the worked examples and non-goals** — reject any AC that contradicts them or settles an ambiguity without a `[proposed]` marker — then writes `i1-spec.md`.
- **Applying answers (step 4):** continue the same drafting subagent with the answers, or edit the spec directly — whichever is faster. It's a minute or two of edits, not a re-draft.
- **Definition of Scope Fidelity (see [definitions.md](definitions.md)):** do not ask the drafting subagent to self-report its own added scope. Delegate to a **second, independent subagent** — the spec critic — with the draft plus the epic's backlog block, the drafter's question list, and the Vision examples and non-goals. Its only job: find gaps, ambiguity, inconsistency, and interpretation-space, and produce the "Added beyond what was stated" list itself — every AC or scenario that goes beyond what was actually asked for — plus the **coverage scan** (Clear / Partial / Missing per category) and the ranked **open questions** defined in DoSF, leaving out anything the drafter's list already asks. It also lists ACs that break **Plain wording**; the orchestrator rewrites those itself — a wording fix is not a question. All of its questions go into the batch — no limit on how many questions; a spec with unresolved Partial/Missing items doesn't go to the checkpoint.

Skip the subagents only for trivial-scope epics (one-line FIX, single-AC tweak): the orchestrator drafts directly, and the questions still come in one batch.

**Output:**
- Epic Spec document with ACs
- **Design Decisions** section: one line per confirmed decision (`topic → chosen approach`), including the external-services/credentials list with each marked *mockable* or *needs real key*
- Mermaid sequence or flow diagram for any non-trivial multi-step interaction (optional but recommended when the flow is hard to describe in prose)

**Policy effects** (`detail` axis only — autonomy's effect on approval is in the checkpoint below and in iterate.md / change.md):
- `full` — full output above with rationale for each AC, out-of-scope section, edge cases narrative, optional Mermaid.
- `sparse` — drop the per-AC rationale and the edge-case narrative. Keep ACs, out-of-scope, security/perf bullets, optional Mermaid.
- `minimal` — ACs only (numbered list), one-line per AC. Out-of-scope as a single line if it's non-empty. No diagrams, no narrative.

**Bundle handling** (when the iteration has more than one epic): produce a single `i1-spec.md` with one section per bundled epic. Each section has the same internal structure (description, scenarios, ACs, out-of-scope, edge cases, etc.). ACs are numbered with the parent epic ID for traceability — e.g. `EP-3.AC-1`, `EP-3.AC-2`, `EP-7.AC-1`. Delegate per-epic section drafting to subagents in parallel; the orchestrator assembles. For a single-epic iteration the spec is one flat document with no section headers (same as before). One batch covers the whole bundle: questions grouped by epic, the approval-mode question once, at the end.

**⛳ CHECKPOINT Refinement:** User approves the spec, ACs, **and Design Decisions** together. This is the consolidated per-iteration engagement point — approving here locks both what and how, and the remaining phases run without further approval (subject to the `autonomy` policy). No implementation begins until approved. How approval is given:
- **`semi-automatic`, A (approve in advance)** — the answers are the approval. After step 4, add `Approved in advance (A) — <date>` under the spec's title, print one closing line — `Spec locked with your answers — building.`, the one-line coverage summary, and the checkpoint footer — and continue to Decomposition. Fall back to B, saying why in one line, if applying an answer needed a choice the user didn't make, or step 4's critic re-check raised a new question.
- **`semi-automatic`, B — and always under `user-driven`** — present the updated spec: first the Added-beyond-stated outcome (kept / struck), then the one-line coverage summary (e.g. "Coverage: 9 Clear, 1 N/A — 6 questions resolved"), then the spec; wait for APPROVE.
- **`ai-driven`** — no approval-mode question; continue after step 4.
