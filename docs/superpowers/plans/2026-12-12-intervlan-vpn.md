# テーマ11「VLAN間ルーティングとVPN」 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add L3 switches (VLAN interfaces with routing and per-VLAN filters) and VPN (route-based site-to-site tunnels with ESP, remote-access VPN with login and a log) to the shared engine. Then build theme 11 (`apps/11-intervlan-vpn/index.html`) with a tutorial, 6 cases and reports on top of it.

**Architecture:**
- All engine additions live in `src/l3/engine.html` behind `FEAT.svi` and `FEAT.vpn`, so themes 5–10 behave exactly as before.
- An L3 switch is a `type: 'switch'` device with `svi: [...]`. Each VLAN interface becomes a virtual iface with port `SVI_BASE + vlan`, and the existing router functions (arpRx, ipRx, lookup, forward, l3Send) run on it through a few routing-aware helpers.
- A tunnel is a virtual iface on a router (port `TUN_BASE + id`). Sending into it wraps the packet in ESP and originates the outer packet; receiving ESP unwraps it and forwards the inner packet as if it had arrived on the tunnel.

**Tech Stack:** a single HTML file with vanilla JS. Build with `bash tools/build-l3.sh`. Self-test runs in headless Edge through `sh tools/selftest-all.sh [themes]` (now tracked in git).

**Spec:** `docs/superpowers/specs/2026-12-12-intervlan-vpn-design.md`

## Global Constraints

- Deliverable: `apps/11-intervlan-vpn/index.html`, built from `src/l3/engine.html` + `src/l3/themes/11-intervlan-vpn.js`. No external servers, no real traffic.
- Explanations in simple Japanese. Body text ≥ 18px. WCAG AA.
- Cite these: IEEE 802.1Q, RFC 1812, RFC 4301, RFC 4303 (ESP, IP protocol number 50), RFC 7296 (2.16 EAP, 3.15 configuration payload), RFC 3948 (UDP 4500), RFC 5737. Mark anything not checked against the original text as 未確認.
- Every simplification goes on screen and in `docs/11-intervlan-vpn/spec.md`:
  - no IKE packet-by-packet exchange;
  - the home PC is directly on the internet (no home NAT / UDP 4500);
  - vulnerable firmware means the attacker gets in regardless (auth bypass);
  - one MAC address for all VLAN interfaces.
- No attack procedures, no real product names, no CVE numbers.
- Themes 1–10 keep their test counts and stay FAIL 0: 113/127/109/115/109/107/104/101/155/162.
- Addresses:
  - HQ outside 203.0.113.2/29 (internet side 203.0.113.1);
  - branch outside 198.51.100.2/24 (internet .1);
  - home PC 192.0.2.50/24 (internet 192.0.2.1);
  - internet web server 192.0.2.80;
  - remote-access pool 192.168.200.0/24;
  - HQ VLANs 10/20/30/99 = 192.168.<v>.0/24 with interface .1;
  - VLAN 100 = 192.168.100.0/24 (L3 switch .1, HQ router .254);
  - branch LAN 192.168.50.0/24 (router .1).
- Source files must be LF. If git checkout turned them into CRLF, run `perl -pi -e 's/\r$//'` before editing. The tools normalize the line endings.

## Review Focus

1. **A frame sent to the VLAN interface's MAC on a VLAN that has no interface.** It must not be routed. It is switched or flooded like before.
2. **A tunnel that goes down after it was up, or a PSK changed on one side only.** Packets routed into the tunnel are dropped with the log "トンネル1が張れていない". They are never sent in the clear and never NAT'd to the internet.
3. **TTL and ICMP errors through an L3 switch and through a tunnel.**
   - The L3 switch decrements TTL by 1.
   - The tunnel decrements the inner TTL once at each router (RFC 1812). The outer TTL is separate.
   - traceroute-style TTL=1 gets an ICMP Time Exceeded from the L3 switch's VLAN interface address.
4. **Per-VLAN filter edge cases.**
   - A list that is attached but empty means deny all from that VLAN.
   - A filter on VLAN 99 must not affect traffic arriving on VLAN 10.
   - Return traffic arriving on VLAN 100 is not filtered.
5. **Remote-access login combinations.**
   - Disabled account.
   - MFA required but not registered: the employee is rejected with a reason.
   - Password reset after a leak: the attacker is rejected.
   - Vulnerable firmware: the attacker succeeds even with MFA.
   - A VPN-connected PC sends to an internet address: in full tunnel it goes via HQ. The design is full tunnel; the log must say so.

---

### Task 1: L3 switch routing (engine)

**Files:**
- Modify: `src/l3/engine.html` (createDevice/loadScenario, switchRx, receive, transmit, ipRx/local/forward/lookup/l3Send router checks, framePanel)
- Create: `src/l3/themes/11-intervlan-vpn.js`. It is a temporary seed: copy of 10-vlan.js's THEME head with `features: { vlan: true, stp: true, svi: true, extraWork: true }`, `slug: '11-intervlan-vpn'`, and a storage key `netsec-sim-intervlan-vpn-progress-v1`. Tests go in `sviTests`.
- Workspace: run `sdd-workspace` for the ledger. Tests run with `sh tools/selftest-all.sh`.

**Interfaces:**
- Produces:
  - Constants `SVI_BASE = 1000` and `TUN_BASE = 2000`.
  - `isL3(d) → bool`. True for a router, or for a switch that has a non-empty `svi` when `FEAT.svi` is on.
  - `sviIfc(d, vlan) → ifc | undefined`. The virtual iface `{ port: SVI_BASE+vlan, vlan, ip, prefix, mac, acl }`.
  - `sviUp(W, d, vlan) → bool`. True if any port of the switch that can carry that VLAN (access in it, or a trunk allowing it) has link up.
  - `portUp(W, d, port)`. Wraps `linkUpIn`, sends virtual ports to sviUp or tunnelUp (tunnelUp is added in T3), and is used by lookup and l3Send.
  - Scenario keys `svi`, `routes`, `acl` are copied for switches.
  - Every VLAN interface has the MAC `bridgeMac(d)`.

- [ ] **Step 1: Write the failing tests** (`sviTests({check, sim, R})` in the theme file, scenario `SVI_SAMPLE`):
  - L3SW (svi 10, 20, and 100 with ip .1; ports 1=VLAN10 PC-A, 2=VLAN20 SRV-B, 3=VLAN30 PC-C with no interface).
  - Tests:
    - `check('VLAN間：PC-A → SRV-B に届く', sim('PC-A',{kind:'ping',dst:'192.168.20.5'}).result.ok)`
    - `check('VLAN間：L3スイッチでTTLが1減る', <hop into SRV-B has ip.ttl === 63>)`
    - `check('VLAN間：インタフェースのないVLAN 30 からは届かない', !sim('PC-C',{kind:'ping',dst:'192.168.20.5'}).result.ok)`
    - `check('L3スイッチはARP要求に自分のVLANインタフェースのMACで答える', <arp effect on PC-A for 192.168.10.1 has mac === bridgeMac(L3SW)>)`
    - `check('TTL=1 はL3スイッチのVLANインタフェースから時間超過が返る', <trace kind from PC-A to 192.168.20.5 first reply src === '192.168.10.1'>)`
    - `check('同じVLANの中はルーティングしない（TTLはそのまま）', <PC-A to second VLAN10 host, ttl 64 at receiver>)`
    - `check('L3スイッチのVLANインタフェース宛て以外のユニキャストは、今までどおりスイッチする', ...)`
    - `check('テーマ10の機能だけなら isL3 はスイッチで false', ...)`
- [ ] **Step 2: Build and run; expect FAIL** (`bash tools/build-l3.sh 11-intervlan-vpn && sh tools/selftest-all.sh 11-intervlan-vpn`)
- [ ] **Step 3: Implement.**
  - In switchRx, after learning: if `isL3(d)`, `sviIfc(d, vl)` exists, and `f.dst` is the bridge MAC or broadcast, hand a copy to the router path (`arpRx` / `ipRx` with that ifc and where=`VLAN ${vl} のインタフェースで`).
    - Broadcast is still flooded.
    - Unicast to the VLAN interface's MAC stops here.
  - `transmit(t, d, port, f)` from a virtual SVI port runs `switchRx`-style forwarding inside that VLAN from the switch itself. It does no ingress check and no learning, and does not exclude a received port. Factor the forwarding half of switchRx into `switchFwd(t, d, inPort|null, vl, f)`.
  - Replace the `d.type === 'router'` routing checks in ipRx/local/forward/icmpErr/originate with `isL3(d)`. Leave the NAT and DHCP relay checks router-only.
- [ ] **Step 4: Run; expect PASS. Then run all themes; expect the counts in Global Constraints.**
- [ ] **Step 5: Commit** — "L3スイッチ：VLANインタフェースでVLAN間ルーティング（features.svi）"

### Task 2: L3 switch filters and UI

**Files:** `src/l3/engine.html` (tabs, forms, forward), theme seed tests.

**Interfaces:**
- Consumes: `isL3`, `sviIfc`.
- Produces:
  - The per-VLAN inbound filter is `sviIfc(d,v).acl = { on: bool, rules: [rule] }`. A rule is the same shape as a router rule (`act, proto, src, dst, sport, dport`).
    - It is stateless.
    - It is checked in `forward()` when `inIfc.vlan != null && inIfc.acl?.on`.
    - First match decides; if nothing matches, the packet is dropped with the log `…VLAN ${v} のフィルタのどのルールにも当てはまらないので、最後の「暗黙の拒否」で捨てます`.
  - Switch tabs when `isL3(d)` or `FEAT.svi`:
    - `['svi','VLANインタフェース']`: a table, plus a form to add, change or delete a VLAN interface (vlan 1..4094, ip, prefix).
    - `['routes','経路表']`: the existing UI.
    - `['sviacl','フィルタ']`: choose the VLAN, then on/off and a rule list using the existing rule form.
    - `['arp','ARP表']`.
  - Extra-work targets:
    - `svi:<dev>:<vlan>` for VLAN interface changes and `acl:<dev>:<vlan>` for filter changes;
    - `route:<dev>` for route add or delete (routers too, when `FEAT.extraWork`);
    - `host:<dev>` for PC/server address or gateway changes.

- [ ] **Step 1: Failing tests:**
  - `check('VLAN 99 のフィルタ：社内宛てを拒否し、それ以外を許可すると、来客→社内は届かず、来客→インターネットは届く', ...)`
  - `check('VLAN 99 のフィルタは VLAN 10 から来たパケットに使わない', ...)`
  - `check('フィルタを有効にしてルールが空なら、そのVLANから出られない', ...)`
  - `check('戻り（VLAN 100 から来る返事）はフィルタされない', ...)`
  - UI through the forms:
    - `check('VLANインタフェースのタブで VLAN 30 を足すと、PC-C から届く', ...)`
    - `check('VLANインタフェースのフォームは VLAN 0、4095、不正なIPアドレスを受け付けず理由を出す', ...)`
    - `check('経路表のタブがL3スイッチにも出る', ...)`
    - `check('ホストのゲートウェイを変えると余計な作業として数える', <state.work includes 'host:PC-A'>)`
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement** the filter check in forward, the tabs and forms (reuse `routesTabHtml`, the rule form, and the ARP table), the work notes, and the L3 switch drawing (`look: 'l3switch'`: the switch icon labelled "L3").
- [ ] **Step 4: Run; expect PASS. Run all themes.**
- [ ] **Step 5: Commit** — "L3スイッチ：VLANごとのフィルタと設定画面"

### Task 3: Site-to-site VPN (route-based, ESP)

**Files:** `src/l3/engine.html`, theme seed tests (`vpnTests`, scenario `VPN_SAMPLE`: HQ router, internet cloud, branch router, a server, a branch PC).

**Interfaces:**
- Produces:
  - Router `tunnels: [{ id, name, peer, psk }]`. The scenario key `tunnels` is copied.
  - `tunnelState(W) → { [devId]: { [id]: { up: bool, why: string, local: ip|null } } }`. A tunnel is up when all of these hold:
    - `lookup` (ignoring tunnels) finds a route to `peer` on the outside;
    - a router owning `peer` has a tunnel whose `peer` equals this router's outgoing address toward it;
    - the PSKs are equal;
    - the reverse route exists.

    `why` is one of: `相手のアドレスへの経路がない`, `相手が見つからない`, `事前共有鍵が違う`.
  - Routes accept `via: 'tun:<id>'`.
    - lookup builds the candidate `{ ifc: tunIfc(d,id), nh: dst, kind: '静的経路（トンネル）' }` whether the tunnel is up or not, so the route stays in the table.
    - l3Send on a tunnel ifc calls `tunnelSend(t, d, id, pkt)`. If the tunnel is down, it logs `${d.name}：トンネル${id}が張れていない（${why}）ので、送れずに捨てます。` and adds a note. If it is up, it wraps the packet: outer `{ src: local, dst: peer, proto: 'ESP', ttl: 64, esp: { spi, inner: pkt } }` and calls `originate`.
  - Receiving `proto: 'ESP'` addressed to self, from a peer with an up tunnel, unwraps and calls `forward(t, d, tunIfc, inner, …)`. If there is no matching tunnel, it drops with a log.
  - NAT never applies to tunnel ifcs. The outer packet comes from the router itself.
  - framePanel ESP layer: "IPsec ESP（RFC 4303、プロトコル番号 50）" + SPI + "中身は暗号化されている（この教材では説明のため中を見せます）".
  - Router tab `['vpn','VPN']`, shown when `FEAT.vpn`:
    - a tunnel table (id, name, peer, state with reason);
    - a form to edit peer and PSK (shown as `••••` with a "表示" toggle);
    - the route form's "次の行き先" gets a select with tunnels.
  - Extra-work target `tunnel:<dev>`.

- [ ] **Step 1: Failing tests:**
  - `check('トンネルが張れている：支店PC → 本社サーバに届く', ...)`
  - `check('インターネットの上ではESPに包まれ、外側は 198.51.100.2 → 203.0.113.2', <hop over internet links has ip.proto==='ESP'>)`
  - `check('内側のTTLは本社ルータ・支店ルータでそれぞれ1減る', ...)`
  - `check('事前共有鍵が違うと張れず、理由が出る', tunnelState(...).why === '事前共有鍵が違う')`
  - `check('張れていないトンネルへの経路のパケットは、その場で捨て、インターネットへ平文で出さない', <no hop with dst private on internet link; log includes 'トンネル1が張れていない'>)`
  - `check('経路がないと、既定の経路へ流れて NAT され、インターネットで捨てられる', ...)`
  - `check('支店のインターネット（Webサーバ）はトンネルを通らない', ...)`
  - `check('VPNタブで鍵をそろえると張れる', ...)`
  - `check('経路のフォームでトンネルを選べる', ...)`
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run; expect PASS. Run all themes.**
- [ ] **Step 5: Commit** — "VPN：ルートベースの拠点間トンネル（ESPで包む、張れないときは捨てる）"

### Task 4: Remote-access VPN, login and log

**Files:** `src/l3/engine.html`, theme seed tests (`raTests`).

**Interfaces:**
- Produces:
  - Router `ra: { on, firmware: { ver, latest, vulnerable }, pool: '192.168.200.0/24', mfaRequired, accounts: [{ user, enabled, mfa, leaked }], log: [{ time, user, from, country, result }] }`. The scenario key `ra` is copied.
  - Host `vpnClient: { server, user }`. When connected, the host has `vpn = { addr, server }`.
  - `raLogin(d, { user, hasMfa, attacker }) → { ok, why }`. Rules:
    - !ra.on → `VPNが無効`;
    - attacker and firmware.vulnerable → ok (`脆弱性で認証を回避された`);
    - no account or not enabled → `アカウントが無効`;
    - attacker and !leaked → `パスワードが違う`;
    - (mfaRequired or acct.mfa) and !hasMfa → `多要素認証ができない`;
    - mfaRequired and !acct.mfa → `多要素認証が未登録`;
    - otherwise ok.
  - `attackerCanLogin(d) → bool`. It is true if `raLogin(d, { user, hasMfa: false, attacker: true }).ok` holds for any account.
  - Host action kind `'vpn'`, with the button "VPNにつなぐ" when the host has `vpnClient`.
    1. The host sends UDP 500 (labelled IKE_SA_INIT, IKEv2 RFC 7296) to the server.
    2. The router with `ra.on` evaluates `raLogin({ user, hasMfa: acct.mfa, attacker: false })`. It appends a log row (effect `'ralog'`) and replies on UDP 500 with an address from the pool (RFC 7296 3.15).
    3. The client sets `vpn` (effect `'vpn'`).
    4. On failure the client logs the reason.
  - Connected host traffic:
    - `originate` on a host with `vpn` sends every packet not in its own subnet through the tunnel (full tunnel; the log says so).
    - The inner src is `vpn.addr`. The outer is the host IP → server, as ESP.
    - The router unwraps ESP from a known client and forwards the inner packet.
    - The pool counts as directly connected to the router through `raIfc(d)` (port `TUN_BASE + 0`). Sending to a pool address wraps it to that client's outer IP.
  - Router tabs:
    - `['ra','リモートアクセス']`: on/off; firmware (version, latest, vulnerable warning, a "最新に更新する" button → `vulnerable: false, ver: latest`); "多要素認証を必須にする"; "全員のパスワードを一斉に変える" (sets every `leaked: false`); an accounts table with 有効/無効 toggles and an MFA-registered column.
    - `['log','ログ']`: a table with a filter "失敗だけ / 海外だけ". Country values are fictional labels.
  - Extra-work targets: `fw:<dev>`, `acct:<dev>:<user>`, `ra:<dev>` (mfaRequired, bulk reset, on/off).

- [ ] **Step 1: Failing tests** (all `raLogin` rules above, one check each):
  - `check('在宅PCがVPNにつなぐと 192.168.200.x をもらい、本社サーバに ping が届く', ...)`
  - `check('在宅PCの通信はインターネットの上でESP', ...)`
  - `check('脆弱性があると、多要素認証を必須にしても攻撃者は入れる', ...)`
  - `check('更新しても、漏れたパスワードのままでは攻撃者が入れる（多要素認証なしのアカウント）', ...)`
  - `check('更新＋一斉変更で攻撃者は入れない', ...)`
  - `check('多要素認証を必須にすると、未登録の社員は理由付きで拒否される', ...)`
  - `check('ログイン1回ごとにログが1行増える', ...)`
  - UI:
    - `check('更新ボタンで脆弱性の表示が消え、余計な作業の対象 fw: が記録される', ...)`
    - `check('アカウントの無効化ボタン', ...)`
    - `check('ログのタブで海外だけに絞れる', ...)`
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run; expect PASS. Run all themes.**
- [ ] **Step 5: Commit** — "VPN：リモートアクセス（ログイン、ログ、ファームウェア、アカウント）"

### Task 5: Theme 11 content

**Files:** `src/l3/themes/11-intervlan-vpn.js`. Replace the seed head; keep the sviTests/vpnTests/raTests functions.

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Write the content and its case tests together.** A case's "直す前は不合格" assertion is its red state.
  - THEME: features `{ vlan: true, svi: true, fw: true, nat: true, vpn: true, extraWork: true }`, the home/free/tutorial texts, and the simplifications.
  - `company({...overrides})` builds:
    - HQ: L3 switch with VLANs 10/20/99/100 and access ports; a file server at 192.168.10.5:445; an accounting server at 192.168.20.5:443; three accounting PCs on VLAN 20; a guest PC on VLAN 99; the HQ router (inside 192.168.100.254, outside 203.0.113.2, NAT inside→outside, `tunnels: [{ id: 1, peer: '198.51.100.2', psk: 'branch-key' }]`, routes to 192.168.0.0/16 via 192.168.100.1 and to 192.168.50.0/24 via tun:1, `ra`).
    - The internet cloud, with the web server at 192.0.2.80.
    - Branch router: LAN 192.168.50.1, NAT, a route to 192.168.10.0/24, 20.0/24, 30.0/24 via tun:1, default to the internet.
    - A branch PC, and a home PC with `vpnClient`.
  - Tutorial, 5 steps, as in the design.
  - Cases:

    | case | Broken | Culprits | Checks |
    |---|---|---|---|
    | 1 | VLAN 30 + 会議室PC with no interface | `svi:L3スイッチ:30` | 会議室PC→ファイルサーバ |
    | 2 | VLAN 20 interface .254 | `svi:L3スイッチ:20` | each accounting PC→ファイルサーバ and →web; `sviIfc(L3,20).ip === '192.168.20.1'` |
    | 3 | no filter | `acl:L3スイッチ:99` | guest !→ファイルサーバ, guest !→会計サーバ, guest → web, staff ok |
    | 4 | HQ tunnel psk differs | `tunnel:本社ルータ` | 支店PC→ファイルサーバ, 支店PC→web |
    | 5 | branch missing route 192.168.30.0/24 | `route:支店ルータ` | 支店PC→会議室PC and →ファイルサーバ |
    | 6 | firmware vulnerable; accounts 山田 (mfa, leaked), 佐藤 (no mfa, leaked), 退職した田中 (enabled, no mfa, leaked); log rows incl. 田中 at 03:12 from 海外 (架空) | `fw:本社ルータ`, `acct:本社ルータ:tanaka`, `ra:本社ルータ` | `!attackerCanLogin`; 在宅PC(山田) vpn connects and pings ファイルサーバ; tanaka disabled |

  - Guess tests that must fail:
    - case 1: adding VLAN 30 with the wrong ip (.254);
    - case 2: changing one PC's gateway, or all three PCs' gateways (the SVI-ip check);
    - case 3: a filter with only the deny rule (web fails); deleting the VLAN 99 interface (web fails);
    - case 4: changing the branch psk to something else;
    - case 5: adding the route on HQ instead;
    - case 6: update only; disable tanaka only; ra off (staff fails).
  - Pass tests: the design's fix for each case. For case 6, both paths (update + MFA required + disable tanaka; update + bulk reset + disable tanaka).
  - REPORTS case1–6 (`REPORT_SALT = 11`): cause 4, mech 4, prevent 6 with the first 2 correct (tech/rule), exam, ref. The case 6 prevent/explain covers isolation, preserving logs, reporting (上司・警察・IPA), restoring from backups, and inventory of VPN devices. No attack steps.
- [ ] **Step 2: Build and run theme 11; expect FAIL 0. Run all themes.**
- [ ] **Step 3: Commit** — "テーマ11（VLAN間ルーティングとVPN）の中身"

### Task 6: Entry page, docs, roadmap

**Files:** `index.html`, `README.md`, `docs/concept.md`, `docs/roadmap.md`, `docs/references.md`, `docs/11-intervlan-vpn/spec.md`.

- [ ] **Step 1:** In `index.html`, add an L3 row `<li data-key="netsec-sim-intervlan-vpn-progress-v1">` (number 11) → `apps/11-intervlan-vpn/index.html`. The keys count becomes 11.
- [ ] **Step 2:** Write the spec.md, following the 10-vlan spec. Add a references section with the RFCs above (未確認 marks), and the 警察庁 statement with "割合は未確認".
- [ ] **Step 3:** README: add the table row, the case list, "全66件", and the spec link. concept: L3 row; next is the application layer. roadmap: L3 ✅ (theme 11), a note, and the test counts.
- [ ] **Step 4:** Rebuild all, sync the report kit, run the full suite; expect FAIL 0 everywhere.
- [ ] **Step 5: Commit** — "テーマ11を入口のページにつなぎ、仕様・根拠・進み具合を更新"
