# テーマ9「物理層」Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 共通の土台に物理層（ケーブル・ポート・ランプ・速度と通信方式）を足し、テーマ9「物理層」（チュートリアル＋ケース6件＋報告書）を `apps/09-physical/index.html` として作る。

**Architecture:** `src/l3/engine.html` に `FEAT.phys` のときだけ有効な物理層のモデル（`physLinkIn`）・画面（前面パネル、ケーブルのウィンドウ、ケーブルテスタ、速さを測る）・採点（余計な作業）を足す。テーマの中身は `src/l3/themes/09-physical.js`。`bash tools/build-l3.sh` で組み立てる。テーマ5〜8は `FEAT.phys` を持たないので、出力も動きも変わらない。

**Tech Stack:** 素のHTML/CSS/JS（1ファイル）、Edge ヘッドレスの `#selftest`

**Spec:** `docs/superpowers/specs/2026-12-11-physical-layer-design.md`

## Global Constraints

- 成果物は `apps/09-physical/index.html` の1ファイル。外部サーバ・本物の通信は使わない。
- `FEAT.phys` が偽のとき、土台の動き・画面・採点は今と同じ（テーマ5〜8の自動テスト 109／107／104／101 項目が合格のまま）。
- 速度の設定は「自動／10／100」だけ（1000固定なし）。通信方式は「自動／全二重／半二重」。
- 片方固定・片方自動 → 自動側は相手の速度に合わせ、**半二重**（Clause 28 parallel detection）。
- 2対ケーブル → 100Mbps（ダウンシフト。規格外の機器の機能と明記）。4対ならカテゴリ5以上で1000Mbps。カテゴリの数字だけで速度を決めない。
- ランプ：消灯＝リンクなし、点灯＝リンクあり、点滅＝通信中。緑＝1000Mbps、橙＝10/100Mbps（「この教材での決まり」と凡例に明記）。
- 銅線100m超 → リンクはつながるがCRCエラーが多い（単純化と明記）。光ファイバの送受信が逆、SFPとモードの不一致 → リンクなし。
- 余計な作業：原因ではない場所への変更を数え、調べ方の★を下げる（2回以上で最大★2、4回以上で★1）。関係ない無効ポートを有効にしたら判定 ✗。テーマ5〜8の採点は変えない。
- 本文18px以上、WCAG AA。説明には根拠（IEEE 802.3 Clause 25／28／38／40、TIA-568）。不確かなことは「未確認」と書く。
- 入口のおすすめはテーマ1のまま。

## Review Focus

1. **ケーブルを抜いて挿し直したとき・予備に取り替えたとき**、そのケーブルの物理層の情報（カテゴリ・対の数・向き）が正しく入れ替わり、古い故障が残らない。→ Task 2 のテスト。
2. **両側とも固定で速度が違う**（10 と 100）→ リンクなし。**両側とも固定で通信方式が違う** → 食い違い。→ Task 1 のテスト。
3. **ケースを最初からやり直したとき**、余計な作業の数・テスタで切ったリンクの表示が前のケースから残らない。→ Task 3 のテスト。
4. **ping が通っているのに判定が ✗ になるケース（3）**で、✗ の文言が「通信方式がそろっていない」と分かる。→ Task 4 のテスト。
5. **幅1366×高さ768で**、前面パネル（ポート8つ＋ランプ）とケーブルのウィンドウが横スクロールなしで見える。→ Task 4 の見やすさテスト（土台の既存テストが新しい画面も対象にする）。

---

### Task 1: 物理層のモデルとリンクの規則（土台）

**Files:**
- Modify: `src/l3/engine.html`（`linkUpIn` 付近に物理層の関数、`loadScenario`／`cloneWorld` でケーブル・ポートの情報を写す、`runSelfTest` に `FEAT.phys` のときのテスト）
- Create: `src/l3/themes/09-physical.js`（最小限：`THEME`〈`features: { phys: true }`、`key: 'netsec-sim-physical-progress-v1'`〉、`tutSample`、`themeTests`。ケースは Task 4。土台の共通テストがケース0件で落ちる場合は、Task 4 までケース1件の仮置きで通し、Ruling に書く）

**Interfaces:**
- Produces:
  - シナリオのケーブル：`['A', pa, 'B', pb, phy]`。`phy` は省略可（省略＝今の動き）。
    - 銅線：`{ kind: 'utp', cat: '5e', pairs: 4, len: 3, seat: 'ok'|'loose'|'cut', print: 'CAT5e UTP 3m' }`
    - 光：`{ kind: 'fiber', mode: 'MM'|'SM', swap: false, len: 20, seat: 'ok' }`
    - 状態に入ると `cable.phy` として持つ。
  - 機器のポート設定：`d.phy = { [port]: { media: 'utp'|'sfp', sfp: 'SX'|'LX'|null, max: 1000|100, speed: 'auto'|10|100, duplex: 'auto'|'full'|'half' } }`。省略時は `{ media: 'utp', max: 1000, speed: 'auto', duplex: 'auto' }`。
  - `physLinkIn(W, devId, port) -> { up: boolean, speed: number|null, duplex: 'full'|'half'|null, mismatch: boolean, errors: { crc: number, late: number }, reason: string }`（`reason` は画面と ✗ の文言に使う日本語）
  - `linkUpIn` は `FEAT.phys` のとき `physLinkIn(...).up` も条件に加える。
- Consumes: なし

- [ ] **Step 1: 失敗するテストを書く**（`09-physical.js` の `themeTests` に、`tutSample` を読み込んで設定を変えながら `physLinkIn` を確かめる）

```js
const L = (dev, port) => physLinkIn(state, R(dev).id, port);
// 両方自動 → 1000 全二重
check('物理：両方自動は1000Mbps・全二重', L('PC1', 1).up && L('PC1', 1).speed === 1000 && L('PC1', 1).duplex === 'full');
// 片方 100/全二重固定、片方自動 → 自動側は100・半二重、食い違い
R('スイッチ1').phy[1] = { ...R('スイッチ1').phy[1], speed: 100, duplex: 'full' };
check('物理：片方固定・片方自動 → 自動側は半二重', L('PC1', 1).speed === 100 && L('PC1', 1).duplex === 'half' && L('PC1', 1).mismatch);
check('物理：食い違い → 全二重側にCRC、半二重側に遅れた衝突', L('スイッチ1', 1).errors.crc > 0 && L('PC1', 1).errors.late > 0);
// 両方固定で速度が違う → リンクなし
R('PC1').phy[1] = { ...R('PC1').phy[1], speed: 10, duplex: 'full' };
check('物理：両方固定で速度が違う → リンクなし', !L('PC1', 1).up);
// 両方固定で通信方式が違う → 食い違い
R('PC1').phy[1] = { ...R('PC1').phy[1], speed: 100, duplex: 'half' };
check('物理：両方固定で通信方式が違う → 食い違い', L('PC1', 1).up && L('PC1', 1).mismatch);
// 2対 → 100、4対カテゴリ5 → 1000、半抜け → なし、100m超 → エラー
// 光：送受信が逆 → なし、SX と SM → なし、正しい → 1000 全二重
// FEAT.phys のとき、半抜けのケーブルでは ping が「リンクがない」で失敗する
```
（コメントの行も、それぞれ `check` を1つずつ書く。光ファイバの検査には `tutSample` にスイッチ同士の光ファイバ1本を入れておく）

- [ ] **Step 2: 失敗を確かめる** — Run: `bash tools/build-l3.sh 09-physical && sh <scratchpad>/selftest-all.sh 09-physical`　Expected: `physLinkIn is not defined` などで FAIL
- [ ] **Step 3: `physLinkIn` と、`loadScenario`／`cloneWorld` での `phy` の写しを実装し、`linkUpIn` につなぐ**
- [ ] **Step 4: 通ることを確かめる** — Run: 同上　Expected: `09-physical: ... FAIL 0`
- [ ] **Step 5: テーマ5〜8が変わらないことを確かめる** — Run: `bash tools/build-l3.sh && sh <scratchpad>/selftest-all.sh`　Expected: 05〜08 が 109／107／104／101 項目で FAIL 0、01〜04 も今と同じ
- [ ] **Step 6: Commit**

---

### Task 2: 画面（前面パネル・ケーブルのウィンドウ・テスタ・直す操作・速さを測る）

**Files:** Modify `src/l3/engine.html`、`src/l3/themes/09-physical.js`（テスト）

**Interfaces:**
- Consumes: Task 1 の `physLinkIn`、`cable.phy`、`d.phy`
- Produces:
  - タブ：`FEAT.phys` のとき全機器の先頭に `['panel', '前面パネル']`。ポートのボタン `[data-panel-port="<n>"]`、ランプ `.lamp`（クラス `is-off`／`is-on`／`is-blink`、`is-g`／`is-o`）、選んだポートの表（実際の速度・通信方式・CRCエラー・遅れた衝突・リンク切れの回数・設定のフォーム）。
  - ポートの設定フォーム：`name="speed"`（auto／10／100）、`name="duplex"`、保存で `d.phy[port]` を更新。1000固定がない理由を一言出す。
  - ケーブルのウィンドウ（今の「このケーブルを抜く」の画面）に：印字、種類、長さ、差し込み具合、ボタン `#reseat-btn`（挿し直す）、`#swap-btn`（光の送受信を入れ替える）、`#tester-btn`（テスタで調べる → 8本の線の表 `.tester-tbl`）、`[data-spare="<i>"]`（予備に取り替える。予備の棚は `THEME.spares` または `case.spares`）。
  - SFPの取り替え：光のポートの表に `[data-spare-sfp="<i>"]`。
  - PCの「通信を試す」に `#speed-btn`（速さを測る）。結果 `measureSpeed(W, fromId, dstIp) -> { ok, mbps, slowest: { dev, port, reason } }` をログと吹き出しに出す。食い違いのある経路は通常の数%、100m超は半分程度（目安。数値は「おおよそ」と表示）。
  - 直す操作はすべて `physAction(kind, target)` を通す（Task 3 の採点の入口）。`kind`：`'reseat'|'spare'|'swap'|'sfp'|'portcfg'|'enable'`、`target`：`'cable:<機器名>:<ポート>'` または `'port:<機器名>:<ポート>'`。

- [ ] **Step 1: 失敗するテストを書く**（`themeTests` に、画面を開いて操作する検査を足す。例）

```js
openWindow(R('スイッチ1').id, 'panel');
check('前面パネル：ポートとランプが出る', winBodyEl.querySelectorAll('[data-panel-port]').length === 8 && winBodyEl.querySelectorAll('.lamp').length >= 8);
check('前面パネル：リンクのあるポートは点灯・緑', winBodyEl.querySelector('[data-panel-port="1"] .lamp').classList.contains('is-on') && winBodyEl.querySelector('[data-panel-port="1"] .lamp').classList.contains('is-g'));
check('ポートの設定：1000固定は選べない', ![...winBodyEl.querySelectorAll('select[name="speed"] option')].some(o => o.value === '1000'));
// 半抜けのケーブル → ケーブルのウィンドウに「差し込みが浅い」→ 挿し直すとリンクが戻る
// 2対のケーブル → テスタで 4・5・7・8 番が「つながっていない」
// 予備（CAT6 4対）に取り替えると 1000Mbps、古い故障が残らない（Review Focus 1）
// 光の送受信を入れ替えるとリンクが戻る
// 速さを測る：両方自動は約1000、食い違いは100の数%未満
```
（コメントの行も、それぞれ `check` を書く）

- [ ] **Step 2: 失敗を確かめる** — Expected: `前面パネル` の検査が FAIL
- [ ] **Step 3: 実装する**（見た目は既存のウィンドウと look.css に合わせる。ランプの凡例と「色はメーカーで違う」の注意をパネルの下に出す）
- [ ] **Step 4: 通ることを確かめる** — Expected: `09-physical` FAIL 0
- [ ] **Step 5: 全テーマ** — Run: `bash tools/build-l3.sh && sh <scratchpad>/selftest-all.sh`　Expected: すべて FAIL 0（05〜08 の項目数は変わらない）
- [ ] **Step 6: Commit**

---

### Task 3: 余計な作業の採点（土台）

**Files:** Modify `src/l3/engine.html`（`startCase`、`investStars`、`physAction`、`caseTools`）

**Interfaces:**
- Consumes: Task 2 の `physAction`
- Produces:
  - ケースの定義に `culprits: ['cable:PC1:1', ...]`（原因の場所）と `keepOff: ['port:スイッチ1:7', ...]`（無効のままにすべきポート）。
  - `state.caseRun.extra`（数）と `state.caseRun.touched`（場所の集合。同じ場所は1回だけ数える）。`startCase` で0に戻す。
  - `investStars(r)`：`FEAT.phys` のときだけ `extra >= 4 → 1`、`extra >= 2 → min(今の値, 2)`。それ以外は今と同じ式。
  - `caseTools` に `T.keptOff() -> boolean`（`keepOff` のポートがすべて無効のまま）。✗ の文言は「使っていないポートを有効にしています（セキュリティ上よくない）」。

- [ ] **Step 1: 失敗するテストを書く**

```js
loadCase(CASES[0].id);   // Task 4 までは仮置きのケース
physAction('reseat', 'cable:PC2:1');
physAction('reseat', 'cable:PC2:1');
check('余計な作業：同じ場所は1回だけ数える', state.caseRun.extra === 1);
physAction('portcfg', 'port:スイッチ1:5');
check('余計な作業：2回で調べ方は最大★2', investStars({ ...state.caseRun, hints: 0, reports: 1 }) === 2);
loadCase(CASES[0].id);
check('余計な作業：ケースをやり直すと0に戻る', state.caseRun.extra === 0);
```
加えて、テーマ5〜8の `investStars` が今と同じ値を返すことは、それぞれの既存テストで確かめる（Step 5）。

- [ ] **Step 2〜4: 失敗 → 実装 → 合格**（Run／Expected は Task 1 と同じ）
- [ ] **Step 5: 全テーマ** — Expected: すべて FAIL 0
- [ ] **Step 6: Commit**

---

### Task 4: テーマ9の中身（チュートリアル・ケース6件・報告書・説明）

**Files:** Modify `src/l3/themes/09-physical.js`、生成 `apps/09-physical/index.html`

**Interfaces:**
- Consumes: Task 1〜3 のすべて、土台の `REPORTS` 形式（テーマ8と同じ：`exam`, `ref`, `cause[4]`, `mech[4]`, `prevent[6]`〈先頭2つが正解、`kind` は tech／rule〉）
- Produces: `CASES`（6件。id は `case1`〜`case6`（設計書の表の順）、level、company、title、ticket、hints[3]、scenario、culprits、keepOff、spares、checks、explain）、`REPORTS`、`TUT_STEPS`（5段階：ランプ → 印字 → 光とSFP → 自動で決まった速度と通信方式 → ping と速さ）、`THEME.info`（説明の欄。根拠を節で書く）、`THEME.uiFix`（ケース1を画面の操作で直す）

ケースの中身は設計書の表どおり。判定（`checks`）：
- 全員の ping（`T.ping`）
- ケース2：該当リンクが 1000Mbps
- ケース3：該当リンクの通信方式がそろっている（両方自動 または 両方100・全二重）。✗ の文言「通信方式がそろっていない（片側が半二重）」
- ケース6：`T.keptOff()`
- 全ケース：`T.keptOff()`（関係ない無効ポートを有効にしたら ✗）

- [ ] **Step 1: 失敗するテストを書く**（ケースごとに：最初は判定 ✗ → 正しく直すと ✓／間違った直し方では ✗。例）

```js
for (const cs of CASES) { loadCase(cs.id); check(`${cs.title}：最初は解決していない`, !caseOk(cs.id)); }
loadCase('case3'); /* 片側だけ自動に戻す以外の、両方100全二重 */ check('ケース3：両方100・全二重でも合格', caseOk('case3'));
loadCase('case6'); /* 関係ないポート7も有効にする */ check('ケース6：関係ないポートを有効にすると不合格', !caseOk('case6'));
loadCase('case2'); /* 予備の2対ケーブルに取り替える */ check('ケース2：2対の予備では不合格', !caseOk('case2'));
check('ケース1と6：最初はどちらもランプ消灯', ...);
check('ケース2と3：最初はどちらも ping が通る', ...);
```
- [ ] **Step 2: 失敗を確かめる**
- [ ] **Step 3: 実装する**（仮置きのケースを置き換える。説明・報告書の根拠は原文で確かめ、確かめられないものは「未確認」）
- [ ] **Step 4: 通ることを確かめる** — Expected: `09-physical` FAIL 0（チュートリアル・報告書・見やすさ・使い方の案内の共通テストを含む）
- [ ] **Step 5: 目で確かめる** — 幅1366×768で、前面パネル・ケーブルのウィンドウ・テスタ・ケース3の判定 ✗ をスクリーンショットで見る
- [ ] **Step 6: Commit**

---

### Task 5: 入口・資料・全体の確認

**Files:** Modify `index.html`、`README.md`、`docs/roadmap.md`、`docs/references.md`、`docs/concept.md`；Create `docs/09-physical/spec.md`

- [ ] **Step 1:** 入口の「L1 物理層」の準備中の行を、テーマ9へのリンクと `data-key="netsec-sim-physical-progress-v1"` に置き換える。入口の確認（4ジャンル、`data-key` 9件、準備中1件）。
- [ ] **Step 2:** `docs/09-physical/spec.md`（再現する動きと単純化した点の表：ランプの色、100m超、SFPとモード、ダウンシフト、速さの数値、エラーの数）、references（IEEE 802.3 Clause 25／28／38／40、TIA-568、未確認の印）、roadmap（これからの表の L1 を ✅、作業メモ、自動テストの項目数）、README（表・ケースの一覧）、concept（L1 の行）。
- [ ] **Step 3:** 全テーマの自動テスト — Run: `bash tools/build-l3.sh && perl tools/sync-report-kit.pl && sh <scratchpad>/selftest-all.sh`　Expected: 9テーマすべて FAIL 0
- [ ] **Step 4: Commit**
