#!/usr/bin/env python3
"""
Print the one-line checkpoint progress footer used throughout iterate.md:
  Progress: Iteration <N> · <current_epic> · <X>/<Y> epics done · Skeleton ✓ · MVP 4/9
(milestone parts appear only when the Backlog table has a Slice column)

Reads state.md directly so the orchestrator doesn't parse the Backlog table
and count DONE rows by hand at every checkpoint.

Usage:
  python3 checkpoint_footer.py --state .project-artifacts/state.md
"""
import argparse
import re
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from bundle_select import parse_table  # reuse the same table parser


def field(text, name, default="?"):
    m = re.search(rf"^{name}:\s*(.+)$", text, re.MULTILINE)
    return m.group(1).strip() if m else default


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", required=True)
    args = ap.parse_args()

    text = open(args.state, encoding="utf-8").read()
    lines = text.splitlines()

    iteration = field(text, "iteration")
    current_epic = field(text, "current_epic", "none")

    rows = parse_table(lines, r"^##\s+Backlog\b")
    total = len(rows)

    def is_done(r):
        return r.get("Status", "").strip().upper() == "DONE"

    done = sum(1 for r in rows if is_done(r))

    # Milestones: Skeleton (first testable version) → MVP → released.
    def sl(r):
        return r.get("Slice", "").strip().lower()

    skel = [r for r in rows if sl(r) == "skeleton"]
    mvp = [r for r in rows if sl(r) in ("skeleton", "mvp")]
    released = bool(parse_table(lines, r"^##\s+Releases\b"))
    parts = []
    if skel:
        s_done = sum(1 for r in skel if is_done(r))
        parts.append("Skeleton ✓" if s_done == len(skel) else f"Skeleton {s_done}/{len(skel)}")
    if released:
        parts.append("MVP released")
    elif mvp:
        m_done = sum(1 for r in mvp if is_done(r))
        parts.append("MVP ✓ (not released)" if m_done == len(mvp) else f"MVP {m_done}/{len(mvp)}")
    milestones = (" · " + " · ".join(parts)) if parts else ""

    print(f"Progress: Iteration {iteration} · {current_epic} · {done}/{total} epics done{milestones}")


if __name__ == "__main__":
    main()
