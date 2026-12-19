#!/usr/bin/env bash
# Runs a command, normally the verify build, with page-probe.js prepended to the injected
# ad-blocker.js so the probe starts before TuneBar's scripts. The file is restored afterwards and
# touched, so `tunebar-verify doctor` reports the probed build as stale until it is rebuilt.
#
#   scripts/bench/with-probe.sh [--repo <checkout>] <command...>
#   scripts/bench/with-probe.sh .claude/skills/verify-tunebar/scripts/tunebar-verify build
#   scripts/bench/with-probe.sh --repo ../tunebar-main .claude/skills/verify-tunebar/scripts/tunebar-verify build
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
if [[ "${1:-}" == "--repo" ]]; then
  repo="$(cd "$2" && pwd)"
  shift 2
fi
[[ $# -gt 0 ]] || { echo "usage: $0 [--repo <checkout>] <command...>" >&2; exit 2; }

target="$repo/src/scripts/ad-blocker.js"
backup="$(mktemp)"
cat "$target" > "$backup"
restore() {
  cat "$backup" > "$target"
  rm -f "$backup"
  touch "$target"
}
trap restore EXIT
cat "$here/page-probe.js" "$backup" > "$target"

cd "$repo"
"$@"
