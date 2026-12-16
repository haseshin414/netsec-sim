// 当直チケットモード（apps/13-oncall）の自動テストのうち、画面（DOM）を使わない部分を Node で実行する。
// ヘッドレスのブラウザがない環境での代わり。見やすさ（文字の大きさ・コントラスト）と画面の操作のテストは含まない。
// 使い方：node tools/selftest-oncall-node.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.join(__dirname, '..', 'apps', '13-oncall', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const core = /<script id="core">([\s\S]*?)<\/script>/.exec(html);
if (!core) { console.log('FAIL core のスクリプトが見つからない'); process.exit(1); }
const scripts = [...html.matchAll(/<script(?: id="core")?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

const lines = [];
const check = (name, cond, extra = '') => lines.push(`${cond ? 'PASS' : 'FAIL'} ${name}${!cond && extra ? ' :: ' + extra : ''}`);
try {
  // 画面の操作のスクリプトも、文法の誤りがないかだけ確かめる
  scripts.forEach((src, i) => new vm.Script(src, { filename: `script${i}` }));
  check('すべてのスクリプトに文法の誤りがない', true);
  const ctx = vm.createContext({ console });
  vm.runInContext(core[1] + '\n;globalThis.__run = runCoreTests;', ctx, { filename: 'core' });
  ctx.__run(check);
} catch (e) {
  check('自動テストの途中でエラー', false, String(e && e.stack || e));
}
console.log(lines.join('\n'));
const fail = lines.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n13-oncall（Node・DOMなしの部分）: PASS ${lines.length - fail} / FAIL ${fail}`);
process.exit(fail ? 1 : 0);
