# テーマ12「アカウント乗っ取りとWebの入口」 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a web proxy (rules + access log), a name table, a PC "Webページを開く" action, and a fictional cloud service (accounts, MFA policy, sign-in log, sessions, mail forwarding) to the shared engine. Then build theme 12 (`apps/12-account-web/index.html`) with a tutorial, 6 cases and reports on top of it.

**Architecture:**
- All engine additions live in `src/l3/engine.html` behind `FEAT.web`, so themes 5–11 behave exactly as before.
- A web request is a real TCP connection in the simulator. Through a proxy, the PC connects to `proxy:8080` and sends one data segment carrying `CONNECT host:443`. The proxy decides by its rules, and when it allows, opens its own TCP connection to the destination's port 443 and then answers `200`. Without a proxy, the PC connects straight to `ip:443`.
- The cloud service is a `server` with a `svc` object. Sign-in is decided by a pure function (`svcSignin`), and checks use `attackerHasAccess`. Sign-in log rows and proxy log rows are appended through simulation effects, like theme 11's `ralog`.

**Tech Stack:** a single HTML file with vanilla JS. Build with `bash tools/build-l3.sh`. Self-test runs in headless Edge through `sh tools/selftest-all.sh [themes]`.

**Spec:** `docs/superpowers/specs/2026-12-12-account-web-design.md`

## Global Constraints

- Deliverable: `apps/12-account-web/index.html`, built from `src/l3/engine.html` + `src/l3/themes/12-account-web.js`. Storage key `netsec-sim-account-web-progress-v1`. No external servers, no real traffic.
- Explanations in simple Japanese. Body text ≥ 18px. WCAG AA.
- Cite: RFC 9110 (CONNECT 9.3.6), RFC 9112, RFC 6265, RFC 2606, RFC 6761, RFC 5737, NIST SP 800-63B (版・節は未確認), IPA 10大脅威 / フィッシング対策協議会 / JPCERT/CC (年度・数値は未確認). Mark anything not checked against the original text as 未確認.
- Domain names end in `.example` only. No real product, service or company names. No attack procedures. No password-like strings on screen.
- Every simplification goes on screen and in `docs/12-account-web/spec.md` (the list in the design's 「単純化」 section, plus "MFA registration only from the company network").
- Themes 1–11 keep their test counts and stay FAIL 0: 113/127/109/115/109/107/104/101/155/162/191.
- Source files must be LF. If git checkout turned them into CRLF, run `perl -pi -e 's/\r$//'` before editing.

## Review Focus

1. **Proxy rule order and matching.** An `allowHosts` entry beats a `blockHosts` entry and a blocked category for the same name. A subdomain (`a.gyomu.example`) matches `gyomu.example`, but `xgyomu.example` does not.
2. **Bypassing the proxy.** A PC whose proxy setting is cleared cannot reach the internet on 443 when the HQ router's filter is set as in the scenario; the proxy itself can.
3. **Password change vs sessions.** Changing a password removes `leaked` but leaves an attacker session; ending the session without changing the password lets the attacker sign in again. Only both close the account.
4. **MFA combinations.** Required + unregistered employee → signs in (registers). Required + attacker on an account with `mfa:'none'` → judged by `policy.mfaMethod` (push + fatigued → in; number → out). Disabled account → nobody.
5. **Logs during play vs judging.** Trying a sign-in or a web page in play appends one row to the right log (with the PC's name and address); judging (`caseTools`) must not change the visible logs.

---

### Task 1: Name table, proxy and "Webページを開く" (engine)

**Files:**
- Modify: `src/l3/engine.html` (loadScenario copy keys, comm tab, simulate start + tcpRx, effects, tabs, framePanel/describe, LOOKS).
- Create: `src/l3/themes/12-account-web.js`. A temporary seed: copy of 11-intervlan-vpn.js's THEME head with `title: '…（作成中）'`, key `netsec-sim-account-web-progress-v1`, `features: { fw: true, nat: true, web: true, extraWork: true }`, empty CASES/TUT_STEPS/REPORTS, and `themeTests` calling `webTests`.
- Workspace: run `sdd-workspace` for the ledger.

**Interfaces:**
- Produces:
  - Scenario key `names: [{ host, ip, category, note? }]` (copied to `W.names`). `nameLookup(W, host) → entry | null` (exact host match, case-insensitive).
  - Host key `proxy: 'a.b.c.d:port'` (string, '' = none) and `user` (cloud account name) on PCs.
  - Server key `proxy: { port: 8080, blockHosts: [], blockCategories: [], allowHosts: [], log: [] }`.
  - `hostMatches(host, pattern) → bool` (equal, or host ends with `'.' + pattern`).
  - `proxyDecide(px, entry, host) → { ok: bool, rule: string }`. Order: allowHosts → `{ok:true, rule:'例外の許可：<p>'}`; blockHosts → `{ok:false, rule:'禁止するサイト：<p>'}`; blockCategories includes entry.category → `{ok:false, rule:'禁止する分類：<c>'}`; else `{ok:true, rule:'どのルールにも当たらない（許可）'}`. Unknown name (no entry) → `{ok:false, rule:'名前の表にない'}`.
  - Action `{ kind: 'web', from, host }`. Result `{ ok, text }`; text for a `note` entry includes the note (e.g. 偽のログインページ).
  - TCP data segment: `tcp.flags ['PSH','ACK']` with `http: { line, host?, status?, reason? }`. `describe` shows `HTTP（CONNECT gyomu.example:443）` / `HTTP（200 接続しました）` / `HTTP（403 拒否）`. framePanel shows an HTTP layer (RFC 9110) and the note that what follows is TLS-encrypted (テーマ4).
  - Effect `proxylog` (devId, row) appending `{ time:'今', from:<PC name>, ip, host, category, result:'許可'|'拒否', rule }` to the proxy's `log` in `state` during play.
  - `caseTools` → `T.web(pcName, host) → bool`.
  - Proxy tabs (server with `proxy`): `['pxrules','プロキシのルール']` (three lists with add/delete, category checkboxes from the categories present in `W.names`) and `['pxlog','アクセスのログ']` (filter `#pxlog-filter`: all / deny / by PC). Extra-work target `proxy:<dev>` on every rules change.
  - PC comm tab: `#web-host` input + `#web-btn` ("Webページを開く"). PC cfg tab: proxy field `name="proxy"` (when FEAT.web).
  - LOOKS: `proxy` and `cloud-svc` icons (drawn, not copied from any product).

- [ ] **Step 1: Write the failing tests** (`webTests({check, sim, R})`, scenario `WEB_SAMPLE`: PC1 `192.168.10.21` with proxy `192.168.10.8:8080`, PC2 with proxy '', プロキシ `192.168.10.8` listen [8080], switch, HQ router (inside 192.168.10.1, outside 203.0.113.2/29, NAT, fw filter: allow TCP from 192.168.10.8 to any dport 443; deny TCP any → any dport 443; allow any), internet cloud, web server 192.0.2.10 listen [443] named `gyomu.example` (category 業務), 192.0.2.20 `new-shop.example` (category 新しく登録されたドメイン), proxy blockCategories ['新しく登録されたドメイン']):
  - `check('プロキシ経由で業務のサイトが開ける', sim('PC1',{kind:'web',host:'gyomu.example'}).result.ok)`
  - `check('記録に CONNECT gyomu.example:443 が出る', has(s,'CONNECT gyomu.example:443'))`
  - `check('禁止する分類のサイトは 403 で拒否、理由に分類', !s2.result.ok && has(s2,'禁止する分類：新しく登録されたドメイン'))`
  - `check('例外の許可は、禁止する分類より先', <allowHosts ['new-shop.example'] → ok>)`
  - `check('サブドメインも当たる／似た名前は当たらない', hostMatches('a.gyomu.example','gyomu.example') && !hostMatches('xgyomu.example','gyomu.example'))`
  - `check('名前の表にない名前は開けない', !sim('PC1',{kind:'web',host:'none.example'}).result.ok)`
  - `check('プロキシを通さないPCは、ルータのフィルタで外の443に出られない', !sim('PC2',{kind:'web',host:'gyomu.example'}).result.ok)`
  - `check('プロキシ自身は外の443に出られる', <tcp from プロキシ to 192.0.2.10:443 ok>)`
  - `check('遊んでいるときの通信で、アクセスのログに1行増える（PC名・名前・結果）', <UI: openWindow PC1 comm, #web-host, #web-btn, end-btn; proxy log +1 with from 'PC1'>)`
  - `check('判定（caseTools）ではアクセスのログが増えない', <T.web then state log length unchanged>)`
  - `check('ルールのタブで禁止するサイトを足すと、余計な作業の印 proxy:プロキシ が付く', ...)`
  - `check('テーマ11の機能だけなら「Webページを開く」は出ない', ...)` (FEAT.web off → no web tab elements; assert via `FEAT.web` guard function `webOn()`)
- [ ] **Step 2: Build and run; expect FAIL** (`bash tools/build-l3.sh 12-account-web && sh tools/selftest-all.sh 12-account-web`)
- [ ] **Step 3: Implement.**
  - Start of simulate for `kind:'web'`: resolve the name (`nameLookup`); no entry → fail "名前の表にない". With a proxy: TCP to the proxy, tcp state carries `app: { kind:'connect', host }`. Without: TCP to `entry.ip:443`, `app: { kind:'direct', host }`.
  - In tcpRx: when the client reaches ESTABLISHED with `app.kind==='connect'`, send the CONNECT segment. When a server with `proxy` receives a CONNECT: decide; deny → reply `403` with the rule and log row; allow → log row, open TCP to `entry.ip:443` with `app: { kind:'relay', back: <client key info> }`; when that reaches ESTABLISHED, reply `200` to the client. Client receives `200` / `403` → result. `direct` → result on ESTABLISHED.
  - A proxy with no route / the destination not listening → the client gets `502`（相手につながらない）.
- [ ] **Step 4: Run; expect PASS. Run all themes; expect the counts in Global Constraints.**
- [ ] **Step 5: Commit** — "Webの入口：名前の表、プロキシ（ルールとアクセスのログ）、Webページを開く（features.web）"

### Task 2: Cloud service, sign-in and logs (engine)

**Files:** `src/l3/engine.html`, theme seed tests (`svcTests`, scenario `SVC_SAMPLE` = WEB_SAMPLE + the gyomu server's `svc`).

**Interfaces:**
- Consumes: Task 1's web action, `proxylog`-style effects, `nameLookup`.
- Produces:
  - Server key `svc: { name, host, accounts: [{ user, name, enabled, mfa:'none'|'push'|'number', leaked, fatigued, forward }], policy: { mfaRequired, mfaMethod:'push'|'number' }, sessions: [{ user, from, country, who:'本人'|'攻撃者' }], log: [{ time, user, from, country, result, mfa }] }`.
  - `mfaNeeded(svc, a) → 'none'|'push'|'number'`: if `a.mfa==='none' && !policy.mfaRequired` → 'none'; else if `policy.mfaMethod==='number'` → 'number' (the policy's method applies to every account that uses MFA); else `a.mfa !== 'none' ? a.mfa : 'push'`.
  - `svcSignin(svc, user, who) → { ok, reason }`, rules in this order:
    1. no account / `!enabled` → `アカウントが無効`
    2. 本人 → ok (if `a.mfa==='none' && policy.mfaRequired`: ok with reason `多要素認証を登録した（社内から）`)
    3. 攻撃者 + `!leaked` → `パスワードが違う`
    4. 攻撃者 + `a.mfa==='none' && policy.mfaRequired` → `多要素認証の登録は社内からだけ`
    5. 攻撃者 + mfaNeeded 'none' → ok; 'push' → ok iff `fatigued` (`承認された`) else `承認されなかった`; 'number' → `番号が入力されなかった`
  - `attackerHasAccess(svc, user) → bool` = a session `{user, who:'攻撃者'}` exists or `svcSignin(svc,user,'攻撃者').ok`.
  - Action `{ kind: 'signin', from }`: a web request to the service's host (through the PC's proxy); when it is allowed and established, the service runs `svcSignin(svc, pc.user, '本人')`, appends a log row (effect `svclog`), and the result says signed in or why not.
  - `caseTools` → `T.signin(pcName) → bool`.
  - Service tabs: `['acct','アカウント']` (per account: enabled toggle `[data-acct-en]`, mfa select `[data-acct-mfa]`, `[data-pw-reset]`「パスワードを変える」 (clears `leaked`), `[data-sess-end]`「サインアウトさせる」 (removes that user's sessions), forward shown with `[data-fwd-stop]`「転送をやめる」), `['policy','ポリシー']` (`#policy-form`: checkbox `mfa-required`, select `mfa-method`), `['signlog','サインインのログ']` (`#signlog-filter`: all / fail / abroad / user:<u>), `['sess','セッション']`.
  - Extra-work targets: `acct:<dev>:<user>` (enabled, mfa, password), `session:<dev>:<user>`, `fwd:<dev>:<user>`, `policy:<dev>`.
  - PC comm tab: `#signin-btn` 「業務クラウドにサインイン」 when the PC has `user` and a service exists.

- [ ] **Step 1: Failing tests:**
  - `check('本人はサインインできる', T.signin('PC1'))`
  - `check('漏れていないパスワードでは攻撃者は入れない', !attackerHasAccess(svc,'a'))`
  - `check('漏れていて多要素認証なし → 攻撃者は入れる', ...)`
  - `check('承認ボタンだけ＋押してしまう人 → 入れる／番号の一致 → 入れない', ...)`
  - `check('必須にすると未登録の本人は登録してサインインでき、攻撃者は登録できない', ...)`
  - `check('パスワードを変えても攻撃者のセッションは残る', <leaked false, session kept → attackerHasAccess true>)`
  - `check('セッションを消しても、パスワードが漏れたままなら入り直せる', ...)`
  - `check('両方すると入れない', ...)`
  - `check('無効のアカウントは本人も入れない', ...)`
  - `check('プロキシで止められたら、サインインもできない', ...)`
  - `check('遊んでいるときのサインインで、サインインのログに1行増える／判定では増えない', ...)`
  - UI: `check('「パスワードを変える」「サインアウトさせる」「転送をやめる」「ポリシー」がそれぞれ余計な作業の印を付ける', ...)`, `check('サインインのログを「海外からだけ」で絞れる', ...)`
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement** the model, the signin action, the tabs and the work notes. `cloneWorld(fresh)` keeps `svc` and `proxy` objects (deep copy) and does not carry play-time log rows into judging.
- [ ] **Step 4: Run; expect PASS. Run all themes.**
- [ ] **Step 5: Commit** — "業務クラウド（架空）：アカウント、多要素認証、サインインのログ、セッション、転送"

### Task 3: Theme 12 content

**Files:** `src/l3/themes/12-account-web.js`. Replace the seed head; keep webTests/svcTests.

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Write the content and its case tests together.** A case's "直す前は不合格" assertion is its red state.
  - THEME: features `{ fw: true, nat: true, web: true, extraWork: true }`; tools pc/server/switch/router; legend adds HTTP; home/free/tutorial texts and the simplifications.
  - `company({...overrides})`: 社内 192.168.10.0/24 (switch, PC 社員A〜D + 経理E as cases need, each with `proxy:'192.168.10.8:8080'` and `user`), プロキシ 192.168.10.8, 本社ルータ (inside .1, outside 203.0.113.2/29, NAT, the proxy-only filter), internet cloud, servers: 業務クラウド `gyomu.example` 192.0.2.10 (svc), `hatchu.example`, `news.example`, and a "不審なサーバ" in 198.51.100.0/24 holding `gyomu-login.example` (note: 偽のログインページ) and `cdn-update.example`. Default proxy blockCategories: ['新しく登録されたドメイン', '不審'].
  - Tutorial, 5 steps, as in the design (`tutorialRun` / `uiFix` for case 1 via `#pxrules`).
  - Cases (culprits / checks):

    | case | Broken | Culprits | Checks (besides "others can use 業務クラウド and gyomu.example") |
    |---|---|---|---|
    | 1 | hatchu.example category 新しく登録されたドメイン, blocked | `proxy:プロキシ` | 社員→hatchu ok; new-shop still blocked; blockCategories still includes 新しく登録されたドメイン |
    | 2 | A leaked, mfa none, attacker session; gyomu-login.example category 未分類 (allowed); log has abroad success | `acct:業務クラウド:a`, `session:業務クラウド:a`, `proxy:プロキシ` | !attackerHasAccess(a); A signs in; 社員→gyomu-login blocked |
    | 3 | log: many failures from one address, then B success; B leaked, no mfa; attacker session for B | `acct:…:b`, `session:…:b`, `policy:業務クラウド` | !attackerHasAccess(b); policy.mfaRequired; all signs in |
    | 4 | C push + fatigued + leaked; night log of repeated push then 承認; attacker session | `acct:…:c`, `session:…:c`, `policy:業務クラウド` | !attackerHasAccess(c); policy.mfaMethod==='number'; C signs in |
    | 5 | 社員D's PC; proxy log rows every 5 min to cdn-update.example (未分類) | `port:スイッチ:<D's port>`, `proxy:プロキシ` | D's port down; 社員→cdn-update blocked; others ok |
    | 6 | E leaked, mfa none, forward to an outside address, attacker session; gyomu-login allowed | `acct:…:e`, `session:…:e`, `fwd:…:e`, `policy:業務クラウド`, `proxy:プロキシ` | !attackerHasAccess(e); !forward; policy.mfaRequired; gyomu-login blocked; E signs in |

  - Guess tests that must fail: case 1 removing the category block / clearing a PC's proxy; case 2 password only, session only, disabling A; case 3 disabling all accounts, password+session without policy; case 4 MFA off (policy none and C mfa none), password+session only; case 5 block only, port only, all ports down; case 6 forward stop only, password+session only.
  - Pass tests: the design's fix for each case.
  - REPORTS case1–6 (`REPORT_SALT = 12`): cause 4, mech 4, prevent 6 with the first 2 correct (tech/rule), exam, ref. Cases 2/3/4/6 include after-detection steps (本人への聞き取り, ログを残す, 上司への報告, 警察・IPA・フィッシング対策協議会への相談, case 6: 取引先への連絡); case 5 includes 電源は切らずに切り離す. Prevent examples: パスキーなどフィッシングに強い認証, パスワード管理の仕組み, 外部への自動転送の禁止, 多要素認証の登録を社内からだけに, プロキシの例外の申請手順. No attack steps.
- [ ] **Step 2: Build and run theme 12; expect FAIL 0. Run all themes.**
- [ ] **Step 3: Commit** — "テーマ12（アカウント乗っ取りとWebの入口）の中身"

### Task 4: Entry page, docs, roadmap

**Files:** `index.html`, `README.md`, `docs/concept.md`, `docs/roadmap.md`, `docs/references.md`, `docs/12-account-web/spec.md`.

- [ ] **Step 1:** `index.html`: add an アプリケーション層 row `<li data-key="netsec-sim-account-web-progress-v1">` (number 12) → `apps/12-account-web/index.html`. Keys count becomes 12.
- [ ] **Step 2:** Write spec.md following 11-intervlan-vpn's (screens, behaviour table, cases, simplifications, sources). Add a references section for theme 12.
- [ ] **Step 3:** README: table row, case list, "全72件", spec link. concept: アプリケーション層 row adds 12; "次に作る順番" says the four genres are complete. roadmap: row 4 ✅ (テーマ12), a dated note with test counts.
- [ ] **Step 4:** Rebuild all, sync the report kit, run the full suite; expect FAIL 0 everywhere.
- [ ] **Step 5: Commit** — "テーマ12を入口のページにつなぎ、仕様・根拠・進み具合を更新"
