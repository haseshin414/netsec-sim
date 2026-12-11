# 入口のページを4ジャンルに整理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 入口のページと資料を L1 / L2 / L3 / アプリケーション層 の4ジャンルで整理する。
**Architecture:** 静的HTML（index.html）と Markdown の資料だけを変える。各テーマのファイルは触らない。
**Tech Stack:** HTML/CSS/素のJS
**Spec:** `docs/superpowers/specs/2026-12-11-four-genres-design.md`

## Global Constraints
- テーマ番号・URL・`data-key`（進み具合の記録のキー）は変えない。
- 準備中の行は `data-key` を持たない（進み具合の読み込み対象外）、リンクにしない。
- 本文18px以上、既存の色（WCAG AA）を使う。

## Review Focus
1. 進み具合の表示が、並べ直した後も各テーマの行に出る。
2. 準備中の行がクリックできるように見えない（リンク色・下線なし）。
3. 幅390pxで見出し・準備中の行が崩れない。

---

### Task 1: index.html を4ジャンルに
**Files:** Modify `index.html`
- [ ] Step 1: 確認用スクリプト（scratchpad）で、変更前のページに「L1 物理層」見出しが無いことを確かめる（ヘッドレスChromeで `document.querySelectorAll('h2')` の文言を出す）。Expected: 4ジャンルの見出しが無い。
- [ ] Step 2: 見出し4つ・各1行の説明・準備中の行（`li.soon`、`data-key` なし）・L3の一言を入れる。進み具合のスクリプトは変えない。
- [ ] Step 3: 同じ確認スクリプトで、見出しが「L1 物理層／L2 ネットワーク／L3 ネットワーク／アプリケーション層」、`[data-key]` が8件、`li.soon a` が0件、localStorage に進み具合を入れたとき該当行に「解決 n / 6」が出ることを確かめる。
- [ ] Step 4: 幅1366と390でスクリーンショットを撮って目で確かめる。
- [ ] Step 5: Commit

### Task 2: 資料の更新
**Files:** Modify `README.md`, `docs/concept.md`, `docs/roadmap.md`
- [ ] Step 1: README のテーマ表に「ジャンル」列を追加。
- [ ] Step 2: concept.md に目的（社内SE・情シス向けの実務の理解）と4ジャンルの構成を追記。
- [ ] Step 3: roadmap.md に「全体の仕上げ 8：4ジャンルに整理」✅ と、今後の予定（物理層テーマ、L2テーマ）⬜、作業メモ1行を追記。
- [ ] Step 4: Commit
