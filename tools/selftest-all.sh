#!/bin/sh
# 自動テストを Edge のヘッドレスで実行する（幅1366×高さ768）。引数なしで全テーマ、引数でテーマを指定
# 例：sh tools/selftest-all.sh 10-vlan
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
cd "$(dirname "$0")/.." || exit 1
ROOT=$(pwd -W 2>/dev/null || pwd)
themes="$*"
[ -z "$themes" ] && themes=$(ls apps)
fail=0
for t in $themes; do
  pre=$("$EDGE" --headless=new --disable-gpu --no-first-run --window-size=1366,768 --virtual-time-budget=60000 \
        --dump-dom "file:///$ROOT/apps/$t/index.html#selftest" 2>/dev/null \
      | perl -0ne 'print $1 if /id="selftest-out">([^<]*)</')
  np=$(printf '%s\n' "$pre" | grep -c '^PASS ')
  nf=$(printf '%s\n' "$pre" | grep -c '^FAIL ')
  if [ -z "$pre" ]; then echo "$t: (結果なし)"; fail=1; continue; fi
  echo "$t: PASS $np / FAIL $nf"
  if [ "$nf" != 0 ]; then fail=1; printf '%s\n' "$pre" | grep '^FAIL ' | sed 's/^/   /' | head -20; fi
done
exit $fail
