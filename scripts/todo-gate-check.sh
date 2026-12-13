#!/usr/bin/env bash
# todo-gate-check.sh: is a todo gated against automatic work?
#
# Ported from OCRecipes. A "do not start this yet" note written in a todo's body
# is advice an agent can talk itself past. Two frontmatter fields make the gate a
# fact that one command can check, whatever the todo's `status:` says:
#
#   blocked_until: YYYY-MM-DD   never started automatically before this date;
#                               the gate clears on the date itself.
#   blocked_reason: "..."       optional; shown in run summaries.
#   human_led: true             never started automatically, ever. It does not
#                               expire when blocked_until passes.
#
# See todos/README.md, "Gates". The only override is a person naming the todo to
# /todo-fast and confirming after reading the reason. Never edit these fields,
# or `status`, to get a todo past this check.
#
# Usage (from the folder that holds todos/):
#   scripts/todo-gate-check.sh               scan every todos/*.md
#   scripts/todo-gate-check.sh <todo-file>   check one todo
#
# Exit 0 = clear. Exit 1 = gated (scan: one TSV line per gated file,
# "<path>\t<blocked_until or ->\t<reason>"). Exit 2 = the check could not run.
# Callers treat exit 2 the same as exit 1.
set -euo pipefail

TODAY="$(date +%Y-%m-%d)"

check_one() {
  local path="$1"
  if [ ! -f "$path" ]; then
    printf '%s\t-\tERROR: file not found\n' "$path"
    return 2
  fi

  local raw fm blocked_until human_led reason
  raw="$(cat "$path")" || { printf '%s\t-\tERROR: could not read file\n' "$path"; return 2; }
  # Frontmatter is the text between the first pair of --- lines.
  fm="$(awk '/^---[[:space:]]*$/{n++; next} n==1' <<< "$raw")"
  blocked_until="$(awk '/^blocked_until:/{sub(/^blocked_until:[[:space:]]*/,""); print; exit}' <<< "$fm" | tr -d "\"'" | tr -d '[:space:]')"
  human_led="$(awk '/^human_led:/{sub(/^human_led:[[:space:]]*/,""); print; exit}' <<< "$fm" | tr -d "\"'" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')"
  reason="$(awk '/^blocked_reason:/{sub(/^blocked_reason:[[:space:]]*/,""); print; exit}' <<< "$fm" | sed -e 's/^[[:space:]]*"\{0,1\}//' -e 's/"\{0,1\}[[:space:]]*$//')"

  # A value this script cannot read counts as gated: reading it as "not gated"
  # is the failure the script exists to prevent.
  if [ -n "$human_led" ] && [ "$human_led" != "true" ] && [ "$human_led" != "false" ]; then
    printf '%s\t%s\tPARSE_ERROR: human_led is not true/false (%s)\n' "$path" "${blocked_until:--}" "$human_led"
    return 1
  fi
  if [ "$human_led" = "true" ]; then
    printf '%s\t%s\thuman_led: true (%s)\n' "$path" "${blocked_until:--}" "${reason:-no blocked_reason given}"
    return 1
  fi

  if [ -n "$blocked_until" ]; then
    case "$blocked_until" in
      [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]) : ;;
      *)
        printf '%s\t%s\tPARSE_ERROR: blocked_until is not YYYY-MM-DD\n' "$path" "$blocked_until"
        return 1 ;;
    esac
    # ISO dates compare correctly as plain strings.
    if [[ "$blocked_until" > "$TODAY" ]]; then
      printf '%s\t%s\tblocked_until %s is in the future (%s)\n' "$path" "$blocked_until" "$blocked_until" "${reason:-no blocked_reason given}"
      return 1
    fi
  fi

  printf '%s\t%s\tclear\n' "$path" "${blocked_until:--}"
  return 0
}

if [ "$#" -ge 1 ]; then
  target="$1"
  rc=0
  out="$(check_one "$target")" || rc=$?
  msg="$(printf '%s' "$out" | cut -f3)"
  case "$rc" in
    0) echo "gate-check: CLEAR $target" ;;
    1) echo "gate-check: GATED $target: $msg" ;;
    *) echo "gate-check: ERROR $target: $msg" ;;
  esac
  exit "$rc"
fi

if [ ! -d todos ]; then
  echo "gate-check: ERROR: todos/ not found (run from the folder that holds it)"
  exit 2
fi

found=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  rc=0
  out="$(check_one "$f")" || rc=$?
  if [ "$rc" -ne 0 ]; then
    found=1
    printf '%s\n' "$out"
  fi
done < <(find todos -maxdepth 1 -name '*.md' ! -name 'README.md' ! -name 'TEMPLATE.md' | sort)

if [ "$found" -eq 0 ]; then
  echo "gate-check: no gated todos found"
  exit 0
fi
exit 1
