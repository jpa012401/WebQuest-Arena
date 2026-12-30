#!/usr/bin/env bash
# Fails if a table in docs/agents/features.md names a path that doesn't exist.
# Everything in backticks in a table row counts as a path from the repo root.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"

map=docs/agents/features.md
[ -f "$map" ] || { echo "not found: $map"; exit 1; }

checked=0
problems=0
problem() { echo "$1"; problems=$((problems + 1)); }

while IFS= read -r row; do
  ticks=${row//[^\`]/}
  if [ $((${#ticks} % 2)) -ne 0 ]; then
    problem "unmatched backtick: $row"
    continue
  fi
  while IFS= read -r path; do
    checked=$((checked + 1))
    case "/$path/" in
      //* | */../*) problem "not a path from the repo root: $path" ;;
      *) [ -e "$path" ] || problem "missing: $path" ;;
    esac
  done < <(printf '%s\n' "$row" | grep -o '`[^`]*`' | tr -d '`')
done < <(grep '^[[:space:]]*|' "$map")

[ "$checked" -gt 0 ] || problem "no paths to check: write file paths in backticks in $map"
echo "$checked paths checked, $problems problems"
[ "$problems" -eq 0 ]
