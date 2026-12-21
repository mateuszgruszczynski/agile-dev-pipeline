#!/usr/bin/env python3
"""
Decide whether the iteration being closed is a hands-on feedback point
(commands/iterate.md, Step 3 "Feedback point"). Three triggers:

  1. skeleton   — this iteration completes the last `Skeleton` epic: the first
                  testable version now exists.
  2. step       — this iteration completes the last Skeleton/MVP epic of a
                  journey step (`Step` column), i.e. the step reached MVP depth.
  3. ceiling    — `feedback_every` (policy.md, default 5, 0 = off) iterations
                  have passed since `last_feedback_iteration` (state.md).

Triggers 2 and 3 only apply once the app is runnable: the Skeleton slice is
complete, or the backlog has no Skeleton slice at all (existing codebases).

Usage:
  python3 feedback_check.py --state .project-artifacts/state.md \
      --policy .project-artifacts/policy.md --iteration 7 --closing "EP-3,EP-9"
"""
import argparse
import json
import re
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from bundle_select import parse_table  # same table parser as the bundler

NON_STEPS = {"", "—", "-", "cross-cutting", "n/a", "none"}


def field(text, name, default=None):
    m = re.search(rf"^{name}:\s*(\S+)", text, re.MULTILINE)
    return m.group(1).strip() if m else default


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", required=True)
    ap.add_argument("--policy", default=None)
    ap.add_argument("--iteration", required=True, type=int, help="number of the iteration being closed")
    ap.add_argument("--closing", default="", help="comma-separated epic IDs this iteration completes")
    args = ap.parse_args()

    text = open(args.state, encoding="utf-8").read()
    lines = text.splitlines()
    rows = parse_table(lines, r"^##\s+Backlog\b")
    closing = {t.strip() for t in args.closing.split(",") if t.strip()}
    warnings = []

    every = 5
    if args.policy:
        try:
            ptext = open(args.policy, encoding="utf-8").read()
            val = field(ptext, "feedback_every")
            if val is not None:
                every = int(val)
        except FileNotFoundError:
            warnings.append("policy.md not found — feedback_every defaults to 5")
        except ValueError:
            warnings.append("feedback_every is not an integer — defaulting to 5")
    try:
        last = int(field(text, "last_feedback_iteration", "0"))
    except ValueError:
        last = 0
        warnings.append("last_feedback_iteration is not an integer — treated as 0")

    unknown = sorted(closing - {r.get("ID", "").strip() for r in rows})
    if unknown:
        warnings.append(f"closing IDs not in Backlog table: {unknown}")

    def slice_of(r):
        return r.get("Slice", "").strip().lower()

    def done_before(r):
        return r.get("Status", "").strip().upper() == "DONE"

    def done_after(r):
        return done_before(r) or r.get("ID", "").strip() in closing

    skeleton = [r for r in rows if slice_of(r) == "skeleton"]
    has_skeleton = bool(skeleton)
    skel_before = has_skeleton and all(done_before(r) for r in skeleton)
    skel_after = has_skeleton and all(done_after(r) for r in skeleton)
    skeleton_reached = has_skeleton and skel_after and not skel_before
    runnable = (not has_skeleton) or skel_after

    # --- trigger 2: journey step reached MVP depth ---
    steps_completed = []
    has_step_col = bool(rows) and "Step" in rows[0]
    if not has_step_col:
        warnings.append("Backlog table has no Step column — journey-step trigger unavailable (ceiling + skeleton still work)")
    elif runnable:
        closing_steps = {r.get("Step", "").strip() for r in rows if r.get("ID", "").strip() in closing}
        for step in sorted(s for s in closing_steps if s.lower() not in NON_STEPS):
            depth = [r for r in rows if r.get("Step", "").strip() == step and slice_of(r) != "deferred"]
            if depth and all(done_after(r) for r in depth) and not all(done_before(r) for r in depth):
                steps_completed.append(step)

    # --- trigger 3: ceiling ---
    since = args.iteration - last
    ceiling_hit = runnable and every > 0 and since >= every

    triggers = []
    if skeleton_reached:
        triggers.append("skeleton")
    if steps_completed:
        triggers.append("step")
    if ceiling_hit:
        triggers.append("ceiling")

    # --- what changed since the last feedback point (for the "try this" script) ---
    changed = []
    for r in parse_table(lines, r"^##\s+Completed iterations\b"):
        m = re.match(r"\s*(\d+)", r.get("#", ""))
        if m and int(m.group(1)) > last and r.get("Status", "").strip().upper() == "DONE":
            changed.append(f"{r.get('#', '').strip()}: {r.get('Epics', '').strip()}")
    names = {r.get("ID", "").strip(): r.get("Epic", "").strip() for r in rows}
    if closing:
        changed.append(f"{args.iteration:03d}: " + " + ".join(f"{i} {names.get(i, '')}".strip() for i in sorted(closing)))

    print(json.dumps({
        "ask": bool(triggers),
        "triggers": triggers,
        "skeleton_reached": skeleton_reached,
        "steps_completed": steps_completed,
        "ceiling_hit": ceiling_hit,
        "runnable": runnable,
        "has_skeleton_slice": has_skeleton,
        "iterations_since_feedback": since,
        "feedback_every": every,
        "changed_since_last_feedback": changed,
        "warnings": warnings,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
