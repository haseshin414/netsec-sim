#!/usr/bin/env bash
# テーマ5〜8（NAT、ファイアウォール、DHCP、traceroute）の index.html を組み立てる。
# 共通の土台 src/l3/engine.html の「/*@@THEME@@*/」の行に、テーマごとの内容
# src/l3/themes/<テーマ>.js を差し込んで、apps/<テーマ>/index.html に書き出す。
# 使い方：bash tools/build-l3.sh            （全部）
#         bash tools/build-l3.sh 05-nat     （1つだけ）
set -euo pipefail
cd "$(dirname "$0")/.."
themes=("$@")
if [ ${#themes[@]} -eq 0 ]; then
  for f in src/l3/themes/*.js; do themes+=("$(basename "$f" .js)"); done
fi
for t in "${themes[@]}"; do
  src="src/l3/themes/$t.js"
  title=$(sed -n 's#^// @title: ##p' "$src" | head -1)
  mkdir -p "apps/$t"
  THEME_FILE="$src" TITLE="$title" perl -0pe '
    BEGIN { local $/; open my $fh, "<:raw", $ENV{THEME_FILE} or die; our $theme = <$fh>; close $fh; $theme =~ s/\r\n/\n/g; }
    s/\r\n/\n/g;   # Git の改行の自動変換（CRLF）で書き出されていても、LF にそろえてから組み立てる
    s{<title>[^<]*</title>}{<title>$ENV{TITLE}</title>};
    s{^/\*\@\@THEME\@\@\*/\n}{$theme}m;
  ' src/l3/engine.html > "apps/$t/index.html"
  echo "built apps/$t/index.html"
done
