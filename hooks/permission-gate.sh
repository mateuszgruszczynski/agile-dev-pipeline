#!/usr/bin/env bash
# PreToolUse hook (matcher: Bash). Three jobs:
#   1. Deny dangerous commands (sudo, rm -rf /, global installs, ...) — permissionDecision: deny.
#   2. Auto-allow recognised dev tools used inside the project — permissionDecision: allow, no prompt.
#   3. Gate `git commit`: run a fast unit-test subset; block on failure (exit 2).
# Anything not matched is left to the normal permission flow (exit 0, no output).
#
# The decision itself lives in bash_policy.py (and its JavaScript port in
# register.js); hooks/tests/ checks both. This is a convenience layer, not a
# sandbox: an approved tool runs with the user's own permissions.
#
# Reads a JSON object on stdin: { tool_name, cwd, tool_input: { command } }.
# Policy lists live in guards.json next to this script.

set -uo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARDS="$SCRIPT_DIR/guards.json"

INPUT=$(cat)

emit() { # $1 = allow|deny  $2 = reason
  printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"%s","permissionDecisionReason":"%s"}}\n' "$1" "$2"
}

# Pure decision: JSON\t<deny line> | ALLOW | COMMIT | COMMIT_DEFER | DEFER. No side effects.
DECISION=$(printf '%s' "$INPUT" | GUARDS="$GUARDS" python3 "$SCRIPT_DIR/bash_policy.py")

KIND=${DECISION%%$'\t'*}
REASON=${DECISION#*$'\t'}

# Fast unit-test gate. Only a cheap subset — the full suite is enforced at Verification/Integration.
run_fast_tests() {
  if [ -f "Cargo.toml" ]; then
    echo "cargo test --lib --quiet"; return 0
  elif [ -f "go.mod" ]; then
    # Scope to packages containing staged Go changes, not the whole
    # module: `go test -short ./...` on every commit blocks parallel
    # agents editing different packages in the same working tree against
    # each other's unfinished work. Falls back to the whole module when
    # nothing is staged yet (e.g. `git commit -a`) or git isn't available.
    local pkgs
    pkgs=$(git diff --cached --name-only --diff-filter=ACMR -- '*.go' 2>/dev/null \
      | xargs -r -n1 dirname 2>/dev/null | sort -u | sed 's#^#./#')
    if [ -n "$pkgs" ]; then
      echo "go test -short $pkgs"
    else
      echo "go test -short ./..."
    fi
    return 0
  elif [ -f "package.json" ] && python3 -c "import json,sys; sys.exit(0 if 'test:unit' in (json.load(open('package.json')).get('scripts') or {}) else 1)" 2>/dev/null; then
    if   [ -f "pnpm-lock.yaml" ]; then echo "pnpm run test:unit"
    elif [ -f "yarn.lock" ];      then echo "yarn run test:unit"
    else echo "npm run test:unit"; fi
    return 0
  elif [ -f "pom.xml" ]; then
    echo "mvn -q -o test"; return 0
  elif [ -f "build.gradle" ] || [ -f "build.gradle.kts" ]; then
    echo "./gradlew test --offline -q"; return 0
  fi
  return 1
}

# 0 = tests passed, 1 = no fast subset for this stack, 2 = tests failed.
commit_gate() {
  local runner
  if runner=$(run_fast_tests); then
    echo "▶ agile-dev: fast unit tests before commit ($runner)..." >&2
    if eval "$runner" >&2 2>&1; then
      return 0
    fi
    echo "✗ BLOCKED: unit tests failed. Fix them, or commit with --no-verify to bypass." >&2
    return 2
  fi
  return 1
}

case "$KIND" in
  JSON)
    # Already a complete, correctly-escaped hookSpecificOutput line — print it verbatim.
    printf '%s\n' "$REASON"
    exit 0
    ;;
  ALLOW)
    emit allow "Recognised dev tool — auto-approved by agile-dev"
    exit 0
    ;;
  COMMIT)
    commit_gate; rc=$?
    if [ "$rc" -eq 2 ]; then exit 2; fi
    if [ "$rc" -eq 0 ]; then
      emit allow "Fast unit tests passed"
    else
      emit allow "No fast unit subset detected; full suite enforced at Verification/Integration"
    fi
    exit 0
    ;;
  COMMIT_DEFER)
    # Something else on this line isn't auto-approvable: still gate the commit,
    # but leave the approval itself to the normal permission flow.
    commit_gate; rc=$?
    if [ "$rc" -eq 2 ]; then exit 2; fi
    exit 0
    ;;
  *)
    exit 0   # DEFER — normal permission flow
    ;;
esac
