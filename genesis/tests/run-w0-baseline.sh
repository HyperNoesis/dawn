#!/usr/bin/env bash
# Run Genesis W0 checks from any directory. The script does not change or delete user media.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
FAILED=0
RUN=0
LOG="${W0_LOG:-/tmp/genesis-w0-baseline.log}"
: > "$LOG"

run() {
  RUN=$((RUN + 1))
  printf '\n===== %s =====\n' "$*" | tee -a "$LOG"
  "$@" 2>&1 | tee -a "$LOG"
  local status=${PIPESTATUS[0]}
  if [[ $status -eq 0 ]]; then
    printf 'RESULT: PASS (%s)\n' "$*" | tee -a "$LOG"
  else
    printf 'RESULT: FAIL (exit %s): %s\n' "$status" "$*" | tee -a "$LOG"
    FAILED=$((FAILED + 1))
  fi
}

for tool in node python3 ffmpeg; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing required tool: $tool" | tee -a "$LOG"
    exit 2
  fi
done

run bash tests/prepare-w0-media.sh
run node tools/unit/run-all.js
shopt -s nullglob
js_tests=(tests/*.test.js)
py_tests=(tests/*_e2e.py)
if ((${#js_tests[@]} == 0)); then
  echo 'No tests/*.test.js files found' | tee -a "$LOG"
  FAILED=$((FAILED + 1))
fi
for test in "${js_tests[@]}"; do run node "$test"; done

# Browser suites expect the site at localhost:8765. Stop only the server started here.
python3 -m http.server 8765 --bind 127.0.0.1 >/tmp/genesis-w0-http.log 2>&1 &
SERVER_PID=$!
cleanup() { kill "$SERVER_PID" 2>/dev/null || true; wait "$SERVER_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
ready=0
for _ in {1..50}; do
  if curl -fsS http://127.0.0.1:8765/editor-pro.html >/dev/null 2>&1; then ready=1; break; fi
  sleep 0.2
done
if [[ $ready -ne 1 ]]; then
  echo 'Local test server did not become ready at http://127.0.0.1:8765' | tee -a "$LOG"
  FAILED=$((FAILED + 1))
else
  if ((${#py_tests[@]} == 0)); then
    echo 'No tests/*_e2e.py files found' | tee -a "$LOG"
    FAILED=$((FAILED + 1))
  fi
  for test in "${py_tests[@]}"; do run python3 "$test"; done
fi

printf '\nW0 summary: %d commands run; %d command(s) failed. Full log: %s\n' "$RUN" "$FAILED" "$LOG" | tee -a "$LOG"
exit "$((FAILED > 0))"
