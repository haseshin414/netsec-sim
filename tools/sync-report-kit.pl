#!/usr/bin/env perl
# 報告書の共通部品（src/shared/report-kit.js と report-kit.css）と、見た目の上書き（src/shared/look.css）を、
# テーマ1〜4の apps/<テーマ>/index.html と、テーマ5〜8の土台 src/l3/engine.html に入れる。
# 2回目からは、印（@@REPORT-KIT@@）の間を入れ替える。
# 使い方：perl tools/sync-report-kit.pl   （そのあと bash tools/build-l3.sh でテーマ5〜8を組み立て直す）
use strict; use warnings; use utf8;
use FindBin; chdir "$FindBin::Bin/.." or die;
sub slurp { my $f = shift; local $/; open my $h, '<:utf8', $f or die "$f: $!"; my $s = <$h>; close $h; $s =~ s/\r\n/\n/g; $s }   # CRLF でも読めるように LF にそろえる
my $js  = slurp('src/shared/report-kit.js');
my $css = slurp('src/shared/report-kit.css');
my $JS  = "/*\@\@REPORT-KIT\@\@*/\n$js/*\@\@REPORT-KIT-END\@\@*/\n";
my $CSS = "  /*\@\@REPORT-KIT-CSS\@\@*/\n$css  /*\@\@REPORT-KIT-CSS-END\@\@*/\n";
my $look = slurp('src/shared/look.css');
my $LOOK = "  /*\@\@LOOK-CSS\@\@*/\n$look  /*\@\@LOOK-CSS-END\@\@*/\n";
for my $f ('apps/01-packet/index.html', 'apps/02-dns/index.html', 'apps/03-mail/index.html', 'apps/04-tls/index.html', 'src/l3/engine.html') {
  my $s = slurp($f);
  unless ($s =~ s{/\*\@\@REPORT-KIT\@\@\*/\n.*?/\*\@\@REPORT-KIT-END\@\@\*/\n}{$JS}s) {
    # はじめて入れるとき：起動の行（setLogMode('simple'); の行）の前に入れる
    $s =~ s{^(setLogMode\('simple'\);\n)}{$JS$1}m or die "起動の行が見つかりません：$f\n";
  }
  unless ($s =~ s{  /\*\@\@REPORT-KIT-CSS\@\@\*/\n.*?  /\*\@\@REPORT-KIT-CSS-END\@\@\*/\n}{$CSS}s) {
    $s =~ s{</style>}{$CSS</style>} or die "</style> が見つかりません：$f\n";
  }
  # 見た目の上書き（look.css）は、いちばん後ろに置く（前の決まりを上書きするため）
  unless ($s =~ s{  /\*\@\@LOOK-CSS\@\@\*/\n.*?  /\*\@\@LOOK-CSS-END\@\@\*/\n}{$LOOK}s) {
    $s =~ s{</style>}{$LOOK</style>} or die "</style> が見つかりません：$f\n";
  }
  open my $h, '>:utf8', $f or die; print $h $s; close $h;
  print "ok $f\n";
}
