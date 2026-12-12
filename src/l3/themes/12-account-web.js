// @title: VLAN間ルーティングとVPN シミュレーター
/* =====================================================================
   テーマ11：VLAN間ルーティングとVPN（L3）
   情シスとして、L3スイッチが部署のVLANをどうつなぐか、本社と支店・在宅の人を VPN がどうつなぐかを読み、
   「別の部署につながらない」「支店からつながらない」「VPN機器から入られた」のときに、どこを見ればよいかを判断できるようになるテーマ
   ===================================================================== */
const THEME = {
  title: 'アカウント乗っ取りとWebの入口 シミュレーター（作成中）',
  sub: 'L3スイッチで部署のVLANをつなぎ、VPNで本社・支店・在宅をつなぐ',
  key: 'netsec-sim-account-web-progress-v1',
  tools: ['pc', 'server', 'switch', 'router'],
  legend: [['ARP', '#8a4b00'], ['ping', '#0a4a8a'], ['TCP', '#6a1b9a'], ['ESP・IKE（VPN）', '#37474f'], ['ICMPエラー', '#a61b1b']],
  features: { vlan: true, svi: true, fw: true, nat: true, vpn: true, web: true, extraWork: true },
  homeIntro: `<p>VLANが違えば別のネットワークです（テーマ10）。部署のVLANどうしをつなぐのは <strong>L3スイッチ</strong>（VLAN間ルーティング）、本社と支店・在宅の人をインターネット越しにつなぐのは <strong>VPN</strong> です。「別の部署につながらない」「支店からつながらない」「VPN機器から入られたかもしれない」を、L3スイッチと VPN機器の設定・ログを読んで解決します。</p>`,
  tutBlurb: 'ガイドに沿って、L3スイッチの「VLANインタフェース」を見て、別のVLANへ ping を送り、本社ルータの VPN の表を見ます（約5分）。',
  freeBlurb: 'サンプルを読み込み、VLANインタフェースを足したり、VLANごとのフィルタを変えたり、VPNの鍵や経路を変えたり、在宅のPCからVPNにつないだりして、通信がどう変わるか試せます。',
  learn: [
    'L3スイッチの VLANインタフェースと、PCのデフォルトゲートウェイの関係（VLAN間ルーティング）',
    '来客用のVLANを社内から切り離し、インターネットには出すフィルタ（最後の「暗黙の拒否」）',
    '拠点間VPN（トンネルと経路、ESP）と、リモートアクセスVPN。VPN機器のログの読み方と、侵入されたときの対策',
  ],
  caseSteps: [
    'つながらない機器から <strong>ping</strong> や <strong>TCP</strong> を送り、どこで止まるか、<strong>記録</strong> で見る',
    'L3スイッチの <strong>「VLANインタフェース」「経路表」「フィルタ」</strong>、ルータの <strong>「VPN」「リモートアクセス」「ログ」</strong> を見る',
    '原因の場所だけを直して、もう一度試してから <strong>「対応完了を報告」</strong>（関係ない場所をいじると評価が下がる）',
  ],
  caseCan: 'L3スイッチのVLANインタフェース・経路・VLANごとのフィルタ、ルータの経路・トンネル・リモートアクセス（ファームウェア・アカウント・多要素認証）、PC・サーバの設定を変える。機器の追加・削除はできません。',
  info: {},
  tutorialRun({ check, R, NT }) {
    openWindow(R('L3スイッチ').id);
    check('チュートリアル：L3スイッチを開くと2へ', $('guide').textContent.includes(`2 / ${NT}`));
    $('tab-svi').click();
    check('チュートリアル：VLANインタフェースのタブで3へ', $('guide').textContent.includes(`3 / ${NT}`) && winBodyEl.textContent.includes('192.168.20.1'));
    openWindow(R('営業A').id, 'comm');
    $('f-dst').value = '192.168.20.5';
    $('ping-btn').click();
    check('チュートリアル：営業Aから会計サーバへ ping の再生が始まる', state.busy && $('guide').textContent.includes(`3 / ${NT}`));
    $('end-btn').click();
    check('チュートリアル：再生が終わると4へ', !state.busy && $('guide').textContent.includes(`4 / ${NT}`));
    openWindow(R('本社ルータ').id, 'vpn');
    check('チュートリアル：本社ルータのVPNタブで最後の5へ', $('guide').textContent.includes(`5 / ${NT}`) && winBodyEl.textContent.includes('張れている'));
  },
  uiFix({ R }) {
    // ケース1：L3スイッチに VLAN 30 のインタフェース（192.168.30.1）を作る
    openWindow(R('L3スイッチ').id, 'svi');
    const fm = $('svi-form');
    fm.querySelector('[name="vlan"]').value = '30';
    fm.querySelector('[name="ip"]').value = '192.168.30.1';
    fm.querySelector('[name="prefix"]').value = '24';
    fm.requestSubmit();
  },
};

/* ===== 共通の会社 =====
   本社：L3スイッチ（コア）。VLAN 10＝営業、20＝経理、30＝会議室、99＝来客、100＝本社ルータへの出口（192.168.<VLAN>.0/24、インタフェースは .1）
         経理の3人は2階のスイッチ2から、トランク（ポート7）で L3スイッチへ
   本社ルータ：社内側 192.168.100.254、外側 203.0.113.2（NAT、VPN機器を兼ねる）
   支店ルータ：支店のネットワーク 192.168.50.0/24、外側 198.51.100.2
   インターネット：Webサーバ 192.0.2.80、在宅のPC 192.0.2.150（アドレスは RFC 5737 の説明用のもの） */
const ACC = (v) => ({ mode: 'access', vlan: v });
const TRUNK_HQ = { mode: 'trunk', allowed: [10, 20, 30, 99], native: 1 };
const GUEST_FILTER = { on: true, rules: [
  { act: 'deny', proto: 'any', src: 'any', dst: '192.168.0.0/16', sport: '', dport: '' },
  { act: 'allow', proto: 'any', src: 'any', dst: 'any', sport: '', dport: '' },
] };
const PSK = 'shiten-2026';
const ACCOUNTS = () => [
  { user: 'yamada', name: '山田（営業。在宅勤務）', enabled: true, mfa: true, leaked: false },
  { user: 'sato', name: '佐藤（経理）', enabled: true, mfa: false, leaked: false },
];
function company({ svi = null, guestFilter = GUEST_FILTER, l3routes = null, hq = {}, br = {}, extraDevices = [], extraCables = [], noRoom = false } = {}) {
  const sviList = svi || [
    { vlan: 10, ip: '192.168.10.1', prefix: 24 }, { vlan: 20, ip: '192.168.20.1', prefix: 24 },
    { vlan: 30, ip: '192.168.30.1', prefix: 24 }, { vlan: 99, ip: '192.168.99.1', prefix: 24, acl: guestFilter },
    { vlan: 100, ip: '192.168.100.1', prefix: 24 },
  ];
  return {
    title: '本社・支店・在宅',
    devices: [
      { type: 'pc', name: '営業A', x: 30, y: 40, ip: '192.168.10.11', prefix: 24, gw: '192.168.10.1' },
      { type: 'server', name: 'ファイルサーバ', x: 30, y: 220, ip: '192.168.10.5', prefix: 24, gw: '192.168.10.1', listen: [445] },
      { type: 'server', name: '会計サーバ', x: 30, y: 400, ip: '192.168.20.5', prefix: 24, gw: '192.168.20.1', listen: [443] },
      { type: 'pc', name: '来客', x: 130, y: 570, ip: '192.168.99.21', prefix: 24, gw: '192.168.99.1' },
      ...(noRoom ? [] : [{ type: 'pc', name: '会議室PC', x: 320, y: 570, ip: '192.168.30.11', prefix: 24, gw: '192.168.30.1' }]),
      { type: 'switch', name: 'L3スイッチ', x: 250, y: 300, look: 'l3switch',
        vlan: { 1: ACC(10), 2: ACC(10), 3: ACC(20), 4: ACC(99), 5: ACC(30), 7: TRUNK_HQ, 8: ACC(100) },
        svi: sviList, routes: l3routes || [{ net: '0.0.0.0', prefix: 0, via: '192.168.100.254' }] },
      { type: 'switch', name: 'スイッチ2', x: 250, y: 90, vlan: { 1: ACC(20), 2: ACC(20), 3: ACC(20), 8: TRUNK_HQ } },
      { type: 'pc', name: '経理A', x: 420, y: 0, ip: '192.168.20.11', prefix: 24, gw: '192.168.20.1' },
      { type: 'pc', name: '経理B', x: 420, y: 95, ip: '192.168.20.12', prefix: 24, gw: '192.168.20.1' },
      { type: 'pc', name: '経理C', x: 420, y: 190, ip: '192.168.20.13', prefix: 24, gw: '192.168.20.1' },
      { type: 'router', name: '本社ルータ', x: 480, y: 330,
        ifaces: [{ ip: '192.168.100.254', prefix: 24 }, { ip: '203.0.113.2', prefix: 29 }],
        nat: { on: true, inside: [1], outside: 2 },
        routes: [{ net: '0.0.0.0', prefix: 0, via: '203.0.113.1' }, { net: '192.168.0.0', prefix: 16, via: '192.168.100.1' }, { net: '192.168.50.0', prefix: 24, via: 'tun:1' }],
        tunnels: [{ id: 1, name: '支店', peer: '198.51.100.2', psk: PSK }],
        ra: { on: true, firmware: { ver: '7.2', latest: '7.2', vulnerable: false }, pool: '192.168.200.0/24', mfaRequired: false, accounts: ACCOUNTS(), log: [] },
        ...hq },
      { type: 'router', name: 'インターネット', look: 'cloud', x: 690, y: 330, locked: true, filterPrivate: true,
        ifaces: [{ ip: '203.0.113.1', prefix: 29 }, { ip: '198.51.100.1', prefix: 24 }, { ip: '192.0.2.1', prefix: 25 }, { ip: '192.0.2.129', prefix: 25 }] },
      { type: 'router', name: '支店ルータ', x: 880, y: 200,
        ifaces: [{ ip: '192.168.50.1', prefix: 24 }, { ip: '198.51.100.2', prefix: 24 }],
        nat: { on: true, inside: [1], outside: 2 },
        routes: [{ net: '0.0.0.0', prefix: 0, via: '198.51.100.1' }, { net: '192.168.10.0', prefix: 24, via: 'tun:1' },
                 { net: '192.168.20.0', prefix: 24, via: 'tun:1' }, { net: '192.168.30.0', prefix: 24, via: 'tun:1' }],
        tunnels: [{ id: 1, name: '本社', peer: '203.0.113.2', psk: PSK }],
        ...br },
      { type: 'pc', name: '支店PC', x: 880, y: 30, ip: '192.168.50.11', prefix: 24, gw: '192.168.50.1' },
      { type: 'server', name: 'Webサーバ', x: 690, y: 560, ip: '192.0.2.80', prefix: 25, gw: '192.0.2.1', listen: [80, 443], locked: true },
      { type: 'pc', name: '在宅PC', x: 880, y: 470, ip: '192.0.2.150', prefix: 25, gw: '192.0.2.129', vpnClient: { server: '203.0.113.2', user: 'yamada' } },
      ...extraDevices,
    ],
    cables: [
      ['営業A', 1, 'L3スイッチ', 1], ['ファイルサーバ', 1, 'L3スイッチ', 2], ['会計サーバ', 1, 'L3スイッチ', 3], ['来客', 1, 'L3スイッチ', 4],
      ...(noRoom ? [] : [['会議室PC', 1, 'L3スイッチ', 5]]),
      ['スイッチ2', 8, 'L3スイッチ', 7], ['経理A', 1, 'スイッチ2', 1], ['経理B', 1, 'スイッチ2', 2], ['経理C', 1, 'スイッチ2', 3],
      ['本社ルータ', 1, 'L3スイッチ', 8], ['本社ルータ', 2, 'インターネット', 1], ['支店ルータ', 2, 'インターネット', 2],
      ['支店PC', 1, '支店ルータ', 1], ['Webサーバ', 1, 'インターネット', 3], ['在宅PC', 1, 'インターネット', 4],
      ...extraCables,
    ],
  };
}
THEME.tutSample = { ...company(), title: '本社・支店・在宅（チュートリアル）' };
const SAMPLES = { company: THEME.tutSample, lan: BASE_SAMPLES.lan };

Object.assign(THEME.info, {
  home: `
    <h3>この教材について</h3>
    <p><strong>L3スイッチ</strong> と <strong>VPN</strong> を、画面の中の会社で設定して確かめる教材です。</p>
    <ul>
      <li><strong>VLANインタフェース</strong>：L3スイッチが、VLANごとに持つアドレス。そのVLANのPCのデフォルトゲートウェイになる</li>
      <li><strong>VLAN間ルーティング</strong>：VLANインタフェースのあるVLANどうしを、L3スイッチが経路表を見て中継する（TTLが1減る）</li>
      <li><strong>拠点間VPN</strong>：本社と支店のルータの間に、暗号化したトンネルを張る。経路表で「この宛先はトンネルへ」と決める</li>
      <li><strong>リモートアクセスVPN</strong>：在宅のPCが VPN機器にログインし、社内用のアドレスをもらって社内に入る</li>
    </ul>
    <div class="note"><strong>注意：</strong>ブラウザの中だけで動く疑似シミュレーションです。本物の通信は一切行いません。会社・人物・出来事はすべて架空です。攻撃の手順は扱いません（扱うのは、調べ方・対策・報告です）。</div>
    <p class="source">根拠：IEEE 802.1Q（VLAN）、RFC 1812（ルータ）、RFC 4301（IPsec）、RFC 4303（ESP）、RFC 7296（IKEv2）、RFC 5737（説明用のアドレス）<br>用語：${BOOK} 3章・4章・9章（章番号は目安・未確認）</p>`,
  free: `
    <h3>自由に試す</h3>
    <ul>
      <li>サンプルを読み込み、営業Aから 192.168.20.5（会計サーバ）へ ping を送る。L3スイッチで VLAN 10 から VLAN 20 へ移り、TTLが1減る</li>
      <li>支店PCから 192.168.10.5（ファイルサーバ）へ ping を送り、インターネットの上のパケットの「中身」を開く（ESP）</li>
      <li>本社ルータの「VPN」タブで事前共有鍵を変えると、支店からどうなるか</li>
      <li>在宅PCの「通信を試す」で「VPNにつなぐ」を押してから、社内のサーバへ ping を送る。本社ルータの「ログ」タブを見る</li>
    </ul>
    <div class="note"><strong>単純化：</strong>経路は静的経路だけです。VPNのトンネルは、IKE（鍵交換）のやり取りを見せず、設定を比べて張れるかを決めます。在宅のPCは家庭のルータ（NAT）を通らずインターネットにつながっているものとして扱います（実際は家庭のルータで NAT され、ESP を UDP 4500 で包みます。RFC 3948）。在宅のPCは、VPNにつないでいても自宅と同じネットワーク宛てはトンネルを通しません。L3スイッチのフィルタは、L3スイッチ自身宛てのパケットには使いません。全部のVLANインタフェースが同じMACアドレスを使います。</div>
    <p class="source">根拠：RFC 1812、RFC 4301、RFC 4303、RFC 7296、RFC 3948</p>`,
});

/* =====================================================================
   ケース（会社・人物・出来事はすべて架空）
   ===================================================================== */
const findDev = (T, n) => T.W.devices.find(d => d.name === n);
const staff = (T) => [
  ['営業A → ファイルサーバ（445番）', T.tcp('営業A', '192.168.10.5', 445)],
  ['経理A → 会計サーバ（443番）', T.tcp('経理A', '192.168.20.5', 443)],
  ['営業A → 会計サーバ（443番。部署をまたぐ）', T.tcp('営業A', '192.168.20.5', 443)],
  ['営業A → インターネットのWebサーバ（443番）', T.tcp('営業A', '192.0.2.80', 443)],
];

const CASES = [
  {
    id: 'case1', level: 1,
    company: 'あさひ不動産',
    title: '新しい会議室のVLANから、ファイルサーバに届かない',
    ticket: {
      from: '総務 朝日さん',
      body: [
        '会議室を作り、業者さんに会議室用の VLAN 30（192.168.30.0/24）を用意してもらいました。会議室PCから、ファイルサーバが開けません。',
        '会議室PCのデフォルトゲートウェイは 192.168.30.1 にしてあります。ほかの部署は今までどおり使えています。',
      ],
    },
    hints: [
      '会議室PCからファイルサーバ（192.168.10.5）へ ping を送りましょう。会議室PCは、まずデフォルトゲートウェイ 192.168.30.1 の MACアドレスを ARP で問い合わせます。返事は来ますか。',
      'ARPの要求に、誰も答えていません。L3スイッチの「VLANインタフェース」タブで、VLAN 30 のインタフェースがあるか見ましょう。',
      'VLAN 30 のインタフェースがありませんでした。VLAN（ポート）は作ってあっても、VLANインタフェースがなければ、そのVLANはほかのVLANとつながりません。VLAN 30 のインタフェースを 192.168.30.1/24 で作ります。',
    ],
    scenario: company({ svi: [
      { vlan: 10, ip: '192.168.10.1', prefix: 24 }, { vlan: 20, ip: '192.168.20.1', prefix: 24 },
      { vlan: 99, ip: '192.168.99.1', prefix: 24, acl: GUEST_FILTER }, { vlan: 100, ip: '192.168.100.1', prefix: 24 }] }),
    culprits: ['svi:L3スイッチ:30'],
    checks: (T) => [['会議室PC → ファイルサーバ（445番）', T.tcp('会議室PC', '192.168.10.5', 445)], ...staff(T)],
    explain: {
      cause: 'L3スイッチに、会議室の VLAN 30 のインタフェースがありませんでした。',
      why: 'VLAN（ポートの設定）があっても、L3スイッチに VLANインタフェースがなければ、そのVLANの中に「ルータ」がいないのと同じです。会議室PCがデフォルトゲートウェイ 192.168.30.1 の MACアドレスを ARP で問い合わせても、答える機器がいないので、ほかのVLANへ送れません。',
      fix: 'L3スイッチに VLAN 30 のインタフェースを 192.168.30.1/24 で作る（PCのデフォルトゲートウェイと同じアドレス）。',
      prevent: ['VLANを作るときは「ポートのVLAN」「VLANインタフェース」「経路」「フィルタ」をまとめた手順書（チェックリスト）にする', 'VLANを作ったら、そのVLANのPCから、ほかのVLANのサーバとインターネットへの通信を確かめてから完了とする'],
      exam: 'VLAN間の通信には、ルータまたは L3スイッチ（VLANごとのインタフェース）が必要です。',
      refs: 'IEEE 802.1Q（VLAN）、RFC 1812（ルータ）、RFC 826（ARP）',
    },
  },
  {
    id: 'case2', level: 1,
    company: 'いずみ食品',
    title: 'L3スイッチを交換したら、経理の全員がほかの部署に届かない',
    ticket: {
      from: '経理 泉さん',
      body: [
        '週末に業者さんが L3スイッチを新しくしました。経理の3人とも、ファイルサーバもインターネットも使えません。',
        '会計サーバ（経理のVLAN）は使えます。経理のPCは何も変えていません。経理のVLANには、プリンタや複合機など、デフォルトゲートウェイを 192.168.20.1 にした機器がほかにもたくさんあります。',
      ],
    },
    hints: [
      '経理Aからファイルサーバへ ping を送りましょう。経理Aは、デフォルトゲートウェイ 192.168.20.1 の MACアドレスを ARP で問い合わせます。返事は来ますか。',
      '192.168.20.1 に答える機器がいません。L3スイッチの「VLANインタフェース」タブで、VLAN 20 のアドレスを見ましょう。',
      'VLAN 20 のインタフェースが 192.168.20.254 になっていました（前の L3スイッチは .1）。PCを1台ずつ直すのではなく、L3スイッチの VLAN 20 のインタフェースを 192.168.20.1 に直します。',
    ],
    scenario: company({ svi: [
      { vlan: 10, ip: '192.168.10.1', prefix: 24 }, { vlan: 20, ip: '192.168.20.254', prefix: 24 }, { vlan: 30, ip: '192.168.30.1', prefix: 24 },
      { vlan: 99, ip: '192.168.99.1', prefix: 24, acl: GUEST_FILTER }, { vlan: 100, ip: '192.168.100.1', prefix: 24 }] }),
    culprits: ['svi:L3スイッチ:20'],
    checks: (T) => [
      ...['経理A', '経理B', '経理C'].map(n => [`${n} → ファイルサーバ（445番）`, T.tcp(n, '192.168.10.5', 445)]),
      ['L3スイッチの VLAN 20 のインタフェースが、経理の機器のデフォルトゲートウェイ（192.168.20.1）と同じ', sviIfc(findDev(T, 'L3スイッチ'), 20)?.ip === '192.168.20.1'],
      ...staff(T)],
    explain: {
      cause: '交換した L3スイッチの VLAN 20 のインタフェースが 192.168.20.254 で、経理の機器のデフォルトゲートウェイ（192.168.20.1）と違っていました。',
      why: '経理のPCは、ほかのネットワーク宛ての通信を、デフォルトゲートウェイ 192.168.20.1 に預けます。そのアドレスを持つ機器がいないので、ARP に返事がなく、どこへも送れませんでした。同じVLANの会計サーバへは直接届くので、使えていました。',
      fix: 'L3スイッチの VLAN 20 のインタフェースを 192.168.20.1 にする。PCの設定は変えない。',
      prevent: ['機器を交換するときは、前の機器の設定を保存して書き戻し、VLANインタフェースのアドレスを表で見比べる', '交換のあとは、VLANごとに1台ずつ、ほかのVLANとインターネットへの通信を確かめてから受け取る'],
      exam: 'デフォルトゲートウェイは、自分のネットワークの外へ出るときの出口です。',
      refs: 'RFC 1122 3.3.1節（デフォルトゲートウェイ）、RFC 826（ARP）',
    },
  },
  {
    id: 'case3', level: 2,
    company: 'うすい税理士法人',
    title: 'VLAN間ルーティングを入れたら、来客用の席から社内が見える',
    ticket: {
      from: '代表 臼井さん',
      body: [
        'L3スイッチを入れて、部署のVLANどうしをつなぎました。ところが、来客用の席（VLAN 99）のPCから、ファイルサーバや会計サーバが見えてしまいます。',
        '来客の人には、インターネットだけ使ってもらいたいです。社員の仕事は止めないでください。',
      ],
    },
    hints: [
      '来客からファイルサーバへ ping を送りましょう。L3スイッチは、VLAN 99 から VLAN 10 へ、そのまま中継しています。',
      'VLANインタフェースのあるVLANどうしは、L3スイッチが全部つないでしまいます。L3スイッチの「フィルタ（VLANごと）」のタブで、VLAN 99 を選んで見ましょう。',
      'VLAN 99 のフィルタがありません。VLAN 99 のフィルタを使い、ルール「拒否：宛先 192.168.0.0/16（社内）」と「許可：すべて」をこの順に入れます。最後に「どれにも当てはまらなければ拒否」があるので、許可のルールがないとインターネットにも出られません。',
    ],
    scenario: company({ guestFilter: { on: false, rules: [] } }),
    culprits: ['acl:L3スイッチ:99'],
    checks: (T) => [
      ['来客 → ファイルサーバに届かない', !T.ping('来客', '192.168.10.5')],
      ['来客 → 会計サーバ（443番）につながらない', !T.tcp('来客', '192.168.20.5', 443)],
      ['来客 → インターネットのWebサーバ（443番）', T.tcp('来客', '192.0.2.80', 443)],
      ...staff(T)],
    explain: {
      cause: 'L3スイッチで VLAN間ルーティングを始めたのに、来客用の VLAN 99 から社内へのパケットを止めるフィルタがありませんでした。',
      why: 'L3スイッチは、VLANインタフェースのあるVLANどうしを、経路表に従って全部つなぎます。VLANで分けても、L3スイッチがつなげば同じ社内のネットワークのように届きます。分けたいときは、フィルタで止める必要があります。',
      fix: 'VLAN 99 で受け取るパケットのフィルタを使い、「拒否：宛先 192.168.0.0/16」「許可：すべて」の2行にする。',
      prevent: ['来客用・社内用など、VLANごとに「どこへ通してよいか」を表にして、フィルタに反映する', 'VLAN間ルーティングを入れるときは、来客用のVLANから社内に届かないことを確かめてから使い始める'],
      exam: 'フィルタ（ACL）は上から順に調べ、どれにも当てはまらなければ拒否（暗黙の拒否）です。',
      refs: 'RFC 1812（ルータ）、IEEE 802.1Q（VLAN）',
    },
  },
  {
    id: 'case4', level: 2,
    company: 'えびす工務店',
    title: '本社ルータを交換した翌日から、支店から本社に全くつながらない',
    ticket: {
      from: '支店長 恵比寿さん',
      body: [
        '昨日、本社のルータが新しくなりました。今朝から、支店のPCで本社のファイルサーバも会計サーバも使えません。',
        '支店のインターネットは使えています。支店のルータは何も変えていません。',
      ],
    },
    hints: [
      '支店PCからファイルサーバへ ping を送りましょう。支店ルータの記録に、何と書かれていますか。',
      '「トンネル1が張れていない」と書かれています。両方のルータの「VPN」タブで、トンネルの状態と理由を見ましょう。',
      '理由は「事前共有鍵が違う」です。新しい本社ルータに入れた鍵が、支店の鍵と違っていました。本社ルータのトンネル1の鍵を、支店と同じ shiten-2026 にします（台帳の鍵）。',
    ],
    scenario: company({ hq: { tunnels: [{ id: 1, name: '支店', peer: '198.51.100.2', psk: 'shiten-2025' }] } }),
    culprits: ['tunnel:本社ルータ', 'tunnel:支店ルータ'],
    checks: (T) => [
      ['支店PC → ファイルサーバ（445番）', T.tcp('支店PC', '192.168.10.5', 445)],
      ['支店PC → 会計サーバ（443番）', T.tcp('支店PC', '192.168.20.5', 443)],
      ['支店PC → インターネットのWebサーバ（443番）', T.tcp('支店PC', '192.0.2.80', 443)],
      ...staff(T)],
    explain: {
      cause: '交換した本社ルータのトンネル1の事前共有鍵が、支店ルータの鍵と違っていました。',
      why: 'トンネルは、両側の「相手のアドレス」と「事前共有鍵」がそろって初めて張れます。張れていないトンネルへの経路のパケットは、ルータがその場で捨てます。インターネット宛ては、トンネルを使わないので届いていました。',
      fix: '本社ルータのトンネル1の事前共有鍵を、支店と同じにする（台帳の鍵）。',
      prevent: ['ルータの交換では、前の設定（トンネルの鍵を含む）を保存して書き戻し、鍵は安全な台帳で管理する', 'VPN機器を交換・変更したら、すべての拠点のトンネルの状態と、拠点から本社への通信を確かめてから完了とする'],
      exam: 'IPsec のトンネルモードは、元のパケットを暗号化して ESP で包み、外側に新しいIPヘッダを付けます。',
      refs: 'RFC 4301（IPsec）、RFC 4303（ESP）、RFC 7296（IKEv2）',
    },
  },
  {
    id: 'case5', level: 2,
    company: 'おおぞら設計',
    title: '本社の会議室のVLANにだけ、支店から届かない',
    ticket: {
      from: '支店 大空さん',
      body: [
        '本社に会議室（VLAN 30）ができ、会議室PCで図面を共有することになりました。支店から会議室PCに届きません。',
        '支店から本社のファイルサーバや会計サーバは、今までどおり使えます。本社の中では、会議室PCに届きます。',
      ],
    },
    hints: [
      '支店PCから会議室PC（192.168.30.11）へ ping を送りましょう。パケットは、インターネットの上で ESP に包まれていますか。',
      '包まれていません。支店ルータは NAT をして、そのままインターネットへ送り、プライベートアドレスなので捨てられています。支店ルータの「経路表」を見ましょう。',
      '支店ルータの経路表に、192.168.30.0/24 をトンネル1へ送る経路がありません。トンネルは張れているので、経路を足せば届きます（本社側は設定済み）。',
    ],
    scenario: company({ br: { routes: [{ net: '0.0.0.0', prefix: 0, via: '198.51.100.1' }, { net: '192.168.10.0', prefix: 24, via: 'tun:1' }, { net: '192.168.20.0', prefix: 24, via: 'tun:1' }] } }),
    culprits: ['route:支店ルータ'],
    checks: (T) => [
      ['支店PC → 会議室PC（ping）', T.ping('支店PC', '192.168.30.11')],
      ['支店PC → ファイルサーバ（445番）', T.tcp('支店PC', '192.168.10.5', 445)],
      ...staff(T)],
    explain: {
      cause: '支店ルータの経路表に、本社の会議室のネットワーク（192.168.30.0/24）をトンネル1へ送る経路がありませんでした。',
      why: '拠点間VPNは「トンネル」と「経路」の2つでできています。トンネルが張れていても、経路表でトンネルを選ばない宛先は、既定の経路（インターネット）へ流れます。支店ルータは NAT をしてインターネットへ送り、プライベートアドレス宛てなのでインターネットで捨てられました。',
      fix: '支店ルータに「192.168.30.0/24 → トンネル1」の経路を足す。',
      prevent: ['本社にVLANを足すときの手順書に「各拠点のVPNの経路」を入れる', '拠点の経路は、本社のネットワークの一覧と照らして、定期的に確かめる'],
      exam: '経路表は、宛先にいちばん長く一致する行（ロンゲストマッチ）を使い、なければ既定の経路を使います。',
      refs: 'RFC 1812 5.2.4.3節（経路の選び方。節番号は未確認）、RFC 4301（IPsec）',
    },
  },
  {
    id: 'case6', level: 3,
    company: 'かえで物産',
    title: '夜中にファイルサーバが開けなくなった（ランサムウェアの疑い）',
    ticket: {
      from: '社長 楓さん',
      body: [
        '朝来たら、ファイルサーバのファイルが開けず、「身代金を払え」という文書が置かれていました。ファイルサーバはネットワークから外し、バックアップから戻してつなぎ直しました。',
        '侵入された入口をふさいでください。在宅勤務の山田さんは、VPNで仕事を続けられるようにしてください。',
      ],
    },
    hints: [
      '本社ルータの「ログ」タブを開き、「海外からだけ」で絞りましょう。夜中に、誰のアカウントで入られていますか。',
      '退職した田中さんのアカウント（tanaka）で、夜中に海外から入られています。「リモートアクセス」タブで、ファームウェアとアカウントを見ましょう。ファームウェアには、公表された脆弱性があります。',
      'ファームウェアを最新に更新し、tanaka を無効にします。さらに、パスワードはすでに漏れているので、多要素認証を全員に必須にするか、全員のパスワードを一斉に変えます。VPNそのものは止めません。',
    ],
    scenario: company({ hq: { ra: {
      on: true, firmware: { ver: '7.0', latest: '7.2', vulnerable: true }, pool: '192.168.200.0/24', mfaRequired: false,
      accounts: [
        { user: 'yamada', name: '山田（営業。在宅勤務）', enabled: true, mfa: true, leaked: true },
        { user: 'sato', name: '佐藤（経理）', enabled: true, mfa: false, leaked: true },
        { user: 'tanaka', name: '田中（3か月前に退職）', enabled: true, mfa: false, leaked: true },
      ],
      log: [
        { time: '前日 09:02', user: 'yamada', from: '192.0.2.150', country: '国内', result: '成功' },
        { time: '前日 18:40', user: 'sato', from: '192.0.2.170', country: '国内', result: '成功' },
        { time: '02:47', user: 'tanaka', from: '203.0.113.200', country: '海外（架空）', result: '失敗（パスワードが違う）' },
        { time: '02:51', user: 'tanaka', from: '203.0.113.200', country: '海外（架空）', result: '成功' },
        { time: '03:12', user: 'sato', from: '203.0.113.201', country: '海外（架空）', result: '成功' },
      ] } } }),
    culprits: ['fw:本社ルータ', 'acct:本社ルータ:tanaka', 'ra:本社ルータ'],
    checks: (T) => [
      ['攻撃者（漏れたパスワードを試す）が、VPN機器にログインできない', !attackerCanLogin(findDev(T, '本社ルータ'))],
      ['退職者のアカウント（tanaka）が無効', !findDev(T, '本社ルータ').ra.accounts.find(a => a.user === 'tanaka').enabled],
      ['在宅PC（山田さん）が VPN につながる', T.vpn('在宅PC')],
      ['在宅PC（VPN）→ 会計サーバ（443番）', T.tcp('在宅PC', '192.168.20.5', 443)],
      ...staff(T)],
    explain: {
      cause: 'VPN機器（本社ルータ）のファームウェアに公表された脆弱性があり、アカウントのパスワードが読み取られていました。退職者のアカウントも残っていて、夜中に海外から入られていました。',
      why: 'VPN機器にログインできれば、社内にいるのと同じです。脆弱性が直っていない VPN機器、消し忘れたアカウント、多要素認証のないアカウントは、そのまま侵入口になります。ファームウェアを更新しても、すでに漏れたパスワードは使えるままです。',
      fix: 'ファームウェアを最新にする。退職者のアカウントを無効にする。多要素認証を全員に必須にする（または、全員のパスワードを一斉に変える）。VPNは止めない。気づいたあとの対応も大切です：感染した機器をネットワークから外す（電源は切らない）、VPN機器と機器のログを消さずに残す、上司に報告し、警察・IPA に相談する（個人情報が関わるときは個人情報保護委員会への報告も）、入口をふさいでから、まっさらにした機器にバックアップから戻す。',
      prevent: ['VPN機器のファームウェアを、脆弱性の情報が出たらすぐ更新する（メーカー・IPA・JPCERT/CC の情報を見る担当を決める）。多要素認証を全員に必須にする', '退職・異動の手続きに「VPNのアカウントを止める」を入れ、アカウントの一覧を定期的に棚卸しする'],
      exam: 'ランサムウェアの侵入経路として、VPN機器の脆弱性や認証情報の悪用が多く報告されています（警察庁の報告。割合は年によって違う・未確認）。',
      refs: 'RFC 7296（IKEv2）、IPA「情報セキュリティ10大脅威」、警察庁「サイバー空間をめぐる脅威の情勢等について」（年度・数値は未確認）',
    },
  },
];

const TUT_STEPS = [
  { text: '作業エリアの <strong>L3スイッチ</strong> をダブルクリックして、設定ウィンドウを開きましょう。',
    target: () => canvas.querySelector(`.device[data-id="${byName('L3スイッチ')?.id}"]`),
    done: () => state.win?.devId === byName('L3スイッチ')?.id },
  { text: '設定ウィンドウの <strong>「VLANインタフェース」</strong> タブを押しましょう。VLANごとのアドレスが分かります。',
    target: () => $('tab-svi'), done: () => state.win?.devId === byName('L3スイッチ')?.id && state.win.tab === 'svi' },
  { text: 'VLAN 10（営業）は 192.168.10.1、VLAN 20（経理）は 192.168.20.1 です。これが各VLANのPCの <strong>デフォルトゲートウェイ</strong> です。次は <strong>営業A</strong> をダブルクリックし、「通信を試す」で <strong>192.168.20.5</strong>（会計サーバ）へ ping を送って、最後まで再生しましょう。',
    target: () => $('ping-btn') || canvas.querySelector(`.device[data-id="${byName('営業A')?.id}"]`),
    done: () => !!state.tut?.sawBusy && !state.busy },
  { text: '届きました。記録を見ると、L3スイッチが VLAN 10 で受け取り、経路表を見て VLAN 20 へ送り出しています（TTLが1減る）。次は <strong>本社ルータ</strong> を開き、<strong>「VPN」</strong> タブを見ましょう。',
    target: () => canvas.querySelector(`.device[data-id="${byName('本社ルータ')?.id}"]`),
    done: () => state.win?.devId === byName('本社ルータ')?.id && state.win.tab === 'vpn' },
  { text: 'チュートリアルはここまでです。支店とのトンネル1は「張れている」です。支店PCから本社のサーバへ ping を送ると、インターネットの上では ESP に包まれます。トラブルのときは、<strong>デフォルトゲートウェイ → VLANインタフェース → 経路 → フィルタ</strong>、VPNなら <strong>トンネルの状態 → 経路</strong> の順に見ましょう。',
    target: () => null, done: () => false, last: true },
];


/* =====================================================================
   Webの入口（名前の表・プロキシ・Webページを開く）の確かめ用
   ===================================================================== */
const WEB_NAMES = [
  { host: 'gyomu.example', ip: '192.0.2.10', category: '業務' },
  { host: 'new-shop.example', ip: '192.0.2.20', category: '新しく登録されたドメイン' },
  { host: 'gyomu-login.example', ip: '192.0.2.20', category: '未分類', note: '本物そっくりのログイン画面（偽のログインページ）です。ドメイン名をよく見ると違います' },
];
const WEB_SAMPLE = {
  title: 'Webの入口（確かめ用）',
  names: WEB_NAMES,
  devices: [
    { type: 'pc', name: 'PC1', x: 30, y: 40, ip: '192.168.10.21', prefix: 24, gw: '192.168.10.1', proxy: '192.168.10.8:8080' },
    { type: 'pc', name: 'PC2', x: 30, y: 200, ip: '192.168.10.22', prefix: 24, gw: '192.168.10.1', proxy: '' },
    { type: 'server', name: 'プロキシ', x: 30, y: 360, ip: '192.168.10.8', prefix: 24, gw: '192.168.10.1', listen: [8080], look: 'proxy',
      proxy: { port: 8080, blockHosts: [], blockCategories: ['新しく登録されたドメイン'], allowHosts: [], log: [] } },
    { type: 'switch', name: 'SW', x: 250, y: 200 },
    { type: 'router', name: '本社ルータ', x: 450, y: 200, ifaces: [{ ip: '192.168.10.1', prefix: 24 }, { ip: '203.0.113.2', prefix: 29 }],
      nat: { on: true, inside: [1], outside: 2 }, routes: [{ net: '0.0.0.0', prefix: 0, via: '203.0.113.1' }],
      acl: { on: true, stateful: true, rules: [
        { act: 'allow', proto: 'TCP', src: '192.168.10.8/32', dst: 'any', sport: '', dport: '443' },
        { act: 'deny', proto: 'TCP', src: 'any', dst: 'any', sport: '', dport: '443' },
        { act: 'allow', proto: 'any', src: 'any', dst: 'any', sport: '', dport: '' }] } },
    { type: 'router', name: 'インターネット', look: 'cloud', x: 650, y: 200, locked: true, filterPrivate: true,
      ifaces: [{ ip: '203.0.113.1', prefix: 29 }, { ip: '192.0.2.1', prefix: 24 }] },
    { type: 'switch', name: 'ISP', x: 850, y: 200 },
    { type: 'server', name: '業務クラウド', x: 850, y: 40, ip: '192.0.2.10', prefix: 24, gw: '192.0.2.1', listen: [443] },
    { type: 'server', name: '新しいサイト', x: 850, y: 360, ip: '192.0.2.20', prefix: 24, gw: '192.0.2.1', listen: [443] },
  ],
  cables: [
    ['PC1', 1, 'SW', 1], ['PC2', 1, 'SW', 2], ['プロキシ', 1, 'SW', 3], ['本社ルータ', 1, 'SW', 8],
    ['本社ルータ', 2, 'インターネット', 1], ['インターネット', 2, 'ISP', 8], ['業務クラウド', 1, 'ISP', 1], ['新しいサイト', 1, 'ISP', 2],
  ],
};
function webTests({ check, sim, has, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(WEB_SAMPLE, true);
  const px = () => R('プロキシ').proxy;
  let s = sim('PC1', { kind: 'web', host: 'gyomu.example' });
  check('Web：プロキシ経由で業務のサイトが開ける', !!s.result.ok);
  check('Web：記録に CONNECT gyomu.example:443 が出る', has(s, 'CONNECT gyomu.example:443'));
  check('Web：名前の表で名前をアドレスに変える（記録に出る）', has(s, '192.0.2.10'));
  const s2 = sim('PC1', { kind: 'web', host: 'new-shop.example' });
  check('Web：禁止する分類のサイトは 403 で拒否され、理由に分類が出る', !s2.result.ok && has(s2, '禁止する分類：新しく登録されたドメイン') && has(s2, '403'));
  px().allowHosts.push('new-shop.example');
  check('Web：例外の許可は、禁止する分類より先に当たる', !!sim('PC1', { kind: 'web', host: 'new-shop.example' }).result.ok);
  px().allowHosts = []; px().blockHosts.push('gyomu.example');
  check('Web：禁止するサイトに入れると開けない', !sim('PC1', { kind: 'web', host: 'gyomu.example' }).result.ok);
  px().blockHosts = [];
  check('Web：サブドメインは当たり、似た名前は当たらない', hostMatches('a.gyomu.example', 'gyomu.example') && hostMatches('GYOMU.example', 'gyomu.example') && !hostMatches('xgyomu.example', 'gyomu.example') && !hostMatches('gyomu.example', ''));
  check('Web：proxyDecide の順番（例外→禁止サイト→禁止分類→許可）', (() => {
    const p = { allowHosts: ['a.example'], blockHosts: ['a.example', 'b.example'], blockCategories: ['悪い'] };
    return proxyDecide(p, { category: '悪い' }, 'a.example').ok && !proxyDecide(p, { category: '業務' }, 'b.example').ok
      && proxyDecide(p, { category: '悪い' }, 'c.example').rule === '禁止する分類：悪い' && proxyDecide(p, { category: '業務' }, 'c.example').ok && !proxyDecide(p, null, 'c.example').ok;
  })());
  const s3 = sim('PC1', { kind: 'web', host: 'none.example' });
  check('Web：名前の表にない名前は開けない', !s3.result.ok && has(s3, '名前の表'));
  const s4 = sim('PC2', { kind: 'web', host: 'gyomu.example' });
  check('Web：プロキシを通さないPCは、ルータのフィルタで外の443に出られない', !s4.result.ok && has(s4, '拒否'));
  check('Web：プロキシ自身は外の443に出られる', !!sim('プロキシ', { kind: 'tcp', dst: '192.0.2.10', dport: 443 }).result.ok);
  R('新しいサイト').listen = [];
  px().allowHosts.push('new-shop.example');
  const s5 = sim('PC1', { kind: 'web', host: 'new-shop.example' });
  check('Web：プロキシが相手につながらないと 502', !s5.result.ok && has(s5, '502'));
  R('新しいサイト').listen = [443]; px().allowHosts = [];
  check('Web：偽のログインページの名前は、開くと注意が出る', (sim('PC1', { kind: 'web', host: 'gyomu-login.example' }).result.text || '').includes('偽のログインページ'));
  // 遊んでいるとき：画面のボタンで開くと、アクセスのログに1行増える
  const before = px().log.length;
  openWindow(R('PC1').id, 'comm');
  check('Web：「通信を試す」に「Webページを開く」がある', !!$('web-host') && !!$('web-btn'));
  $('web-host').value = 'gyomu.example';
  $('web-btn').click();
  $('end-btn').click();
  const row = px().log[px().log.length - 1];
  check('Web：遊んでいるときの通信で、アクセスのログに1行増える（PC名・名前・結果）', px().log.length === before + 1 && row.from === 'PC1' && row.host === 'gyomu.example' && row.result === '許可');
  const n = px().log.length;
  caseTools().web('PC1', 'new-shop.example');
  check('Web：判定（caseTools）ではアクセスのログが増えない', px().log.length === n && caseTools().web('PC1', 'gyomu.example') === true);
  openWindow(R('プロキシ').id, 'pxlog');
  check('Web：アクセスのログのタブに行が出る', winBodyEl.textContent.includes('gyomu.example') && !!$('pxlog-filter'));
  $('pxlog-filter').value = 'deny'; $('pxlog-filter').onchange();
  check('Web：「拒否だけ」で絞ると許可の行が消える', !winBodyEl.querySelector('tbody')?.textContent.includes('許可'));
  state.pxlogFilter = 'all';
  openWindow(R('プロキシ').id, 'pxrules');
  check('Web：プロキシのルールのタブがある', !!$('px-form'));
  { const f = $('px-form'); f.querySelector('[name="list"]').value = 'blockHosts'; f.querySelector('[name="host"]').value = 'news.example'; f.requestSubmit(); }
  check('Web：ルールのタブで禁止するサイトを足せる', px().blockHosts.includes('news.example'));
  { const f = $('px-form'); f.querySelector('[name="list"]').value = 'blockHosts'; f.querySelector('[name="host"]').value = 'not a name'; f.requestSubmit(); }
  check('Web：名前の形でないものは足さず、理由を出す', !px().blockHosts.includes('not a name') && state.msg?.kind === 'err');
  winBodyEl.querySelector('[data-px-del="blockHosts|news.example"]').click();
  check('Web：ルールを消せる', !px().blockHosts.includes('news.example'));
  closeWindow();
  openWindow(R('PC1').id, 'cfg');
  check('Web：PCの基本設定にプロキシの欄がある', $('cfg-form').querySelector('[name="proxy"]')?.value === '192.168.10.8:8080');
  $('cfg-form').querySelector('[name="proxy"]').value = '';
  $('cfg-form').requestSubmit();
  check('Web：プロキシの欄を空にして保存できる', R('PC1').proxy === '');
  closeWindow();
  check('Web：プロキシの絵', lookOf(R('プロキシ')) === 'proxy');
}

/* ===== 業務クラウド（架空）の確かめ用 ===== */
function svcSample() {
  const s = JSON.parse(JSON.stringify(WEB_SAMPLE));
  s.title = '業務クラウド（確かめ用）';
  s.devices.find(d => d.name === 'PC1').user = 'a';
  const g = s.devices.find(d => d.name === '業務クラウド');
  g.look = 'cloud-svc';
  g.svc = { name: '業務クラウド（架空）', host: 'gyomu.example',
    accounts: [
      { user: 'a', name: '社員A', enabled: true, mfa: 'none', leaked: false, fatigued: false, forward: '' },
      { user: 'b', name: '社員B', enabled: true, mfa: 'push', leaked: true, fatigued: true, forward: 'someone@mail.example' }],
    policy: { mfaRequired: false, mfaMethod: 'push' },
    sessions: [{ user: 'b', from: '203.0.113.200', country: '海外（架空）', who: '攻撃者' }],
    log: [{ time: '03:10', user: 'b', from: '203.0.113.200', country: '海外（架空）', result: '成功', mfa: '承認された' }] };
  return s;
}
function svcTests({ check, sim, has, R, loadCase }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(svcSample(), true);
  const svc = () => R('業務クラウド').svc, acct = (u) => svc().accounts.find(a => a.user === u);
  check('クラウド：本人はサインインできる', caseTools().signin('PC1'));
  check('クラウド：漏れていないパスワードでは、攻撃者は入れない', !attackerHasAccess(svc(), 'a'));
  acct('a').leaked = true;
  check('クラウド：漏れていて多要素認証なしなら、攻撃者は入れる', attackerHasAccess(svc(), 'a'));
  check('クラウド：承認ボタンだけで、押してしまう人なら、攻撃者は入れる', svcSignin(svc(), 'b', '攻撃者').ok);
  svc().policy.mfaMethod = 'number';
  check('クラウド：番号の一致なら、攻撃者は入れない', !svcSignin(svc(), 'b', '攻撃者').ok && svcSignin(svc(), 'b', '攻撃者').reason === '番号が入力されなかった');
  check('クラウド：番号の一致でも、本人は入れる', svcSignin(svc(), 'b', '本人').ok);
  svc().policy = { mfaRequired: true, mfaMethod: 'push' };
  const r1 = svcSignin(svc(), 'a', '本人'), r2 = svcSignin(svc(), 'a', '攻撃者');
  check('クラウド：必須にすると、未登録の本人は登録してサインインでき、攻撃者は登録できない', r1.ok && r1.reason.includes('登録') && !r2.ok && r2.reason === '多要素認証の登録は社内からだけ');
  svc().policy = { mfaRequired: false, mfaMethod: 'push' };
  acct('b').leaked = false;
  check('クラウド：パスワードを変えても、攻撃者のセッションは残る', attackerHasAccess(svc(), 'b'));
  svc().sessions = []; acct('b').leaked = true;
  check('クラウド：セッションを消しても、パスワードが漏れたままなら入り直せる', attackerHasAccess(svc(), 'b'));
  acct('b').leaked = false;
  check('クラウド：パスワードを変えてセッションも消すと、攻撃者は入れない', !attackerHasAccess(svc(), 'b'));
  acct('a').enabled = false;
  check('クラウド：無効のアカウントは、本人も入れない', !svcSignin(svc(), 'a', '本人').ok && !caseTools().signin('PC1'));
  acct('a').enabled = true;
  R('プロキシ').proxy.blockHosts.push('gyomu.example');
  check('クラウド：プロキシで止められたら、サインインもできない', !caseTools().signin('PC1'));
  R('プロキシ').proxy.blockHosts = [];
  const s = sim('PC1', { kind: 'signin' });
  check('クラウド：サインインの記録に、アカウントと結果が出る', !!s.result.ok && has(s, 'アカウント a'));
  // 遊んでいるとき：画面のボタンでサインインすると、サインインのログに1行増える。判定では増えない
  const n0 = svc().log.length;
  openWindow(R('PC1').id, 'comm');
  check('クラウド：PCに「業務クラウドにサインイン」のボタンがある', !!$('signin-btn'));
  $('signin-btn').click(); $('end-btn').click();
  const last = svc().log[svc().log.length - 1];
  check('クラウド：遊んでいるときのサインインで、ログに1行増える（接続元は会社の外側のアドレス）', svc().log.length === n0 + 1 && last.user === 'a' && last.result === '成功' && last.from === '203.0.113.2');
  caseTools().signin('PC1');
  check('クラウド：判定ではサインインのログが増えない', svc().log.length === n0 + 1);
  closeWindow();
  // 画面：アカウント・ポリシー・ログ・セッション（ケースの中では余計な作業の印が付く）
  loadCase('case1');
  loadScenario(svcSample(), true);
  const touched = () => state.caseRun.touched || [];
  openWindow(R('業務クラウド').id, 'svcacct');
  check('クラウド：アカウントのタブに、転送先が出る', winBodyEl.textContent.includes('someone@mail.example'));
  winBodyEl.querySelector('[data-pw-reset="b"]').click();
  check('クラウド：「パスワードを変える」で漏れが消え、acct の印が付く', !acct('b').leaked && touched().includes('acct:業務クラウド:b'));
  winBodyEl.querySelector('[data-sess-end="b"]').click();
  check('クラウド：「サインアウトさせる」でセッションが消え、session の印が付く', !svc().sessions.some(x => x.user === 'b') && touched().includes('session:業務クラウド:b'));
  winBodyEl.querySelector('[data-fwd-stop="b"]').click();
  check('クラウド：「転送をやめる」で転送が消え、fwd の印が付く', !acct('b').forward && touched().includes('fwd:業務クラウド:b'));
  winBodyEl.querySelector('[data-acct-en="a"]').click();
  check('クラウド：アカウントを無効にできる', !acct('a').enabled && touched().includes('acct:業務クラウド:a'));
  { const sel = winBodyEl.querySelector('[data-acct-mfa="a"]'); sel.value = 'number'; sel.onchange(); }
  check('クラウド：アカウントの多要素認証の方式を変えられる', acct('a').mfa === 'number');
  openWindow(R('業務クラウド').id, 'policy');
  { const f = $('policy-form'); f.querySelector('[name="mfa-required"]').checked = true; f.querySelector('[name="mfa-method"]').value = 'number'; f.requestSubmit(); }
  check('クラウド：ポリシーで多要素認証を全員に必須・番号の一致にでき、policy の印が付く', svc().policy.mfaRequired && svc().policy.mfaMethod === 'number' && touched().includes('policy:業務クラウド'));
  openWindow(R('業務クラウド').id, 'signlog');
  $('signlog-filter').value = 'abroad'; $('signlog-filter').onchange();
  check('クラウド：サインインのログを「海外からだけ」で絞れる', winBodyEl.textContent.includes('203.0.113.200') && !!$('signlog-filter'));
  state.signlogFilter = 'all';
  openWindow(R('業務クラウド').id, 'sess');
  check('クラウド：セッションのタブがある', !!winBodyEl.textContent.includes('セッション'));
  closeWindow();
  state.view = 'free'; state.caseId = null; state.caseRun = null;
  check('クラウド：クラウドの絵', lookOf(R('業務クラウド')) === 'cloud-svc');
}

/* =====================================================================
   L3スイッチ（VLANインタフェース）の確かめ用
   L3SW：VLAN 10・20 にインタフェース（.1）。ポート1=PC-A（VLAN 10）、2=SRV-B（VLAN 20）、3=PC-C（VLAN 30。インタフェースなし）、4=PC-D（VLAN 10）
   ===================================================================== */
const SVI_SAMPLE = {
  devices: [
    { type: 'switch', name: 'L3SW', x: 480, y: 260, look: 'l3switch',
      vlan: { 1: ACC(10), 2: ACC(20), 3: ACC(30), 4: ACC(10) },
      svi: [{ vlan: 10, ip: '192.168.10.1', prefix: 24 }, { vlan: 20, ip: '192.168.20.1', prefix: 24 }] },
    { type: 'pc', name: 'PC-A', x: 200, y: 140, ip: '192.168.10.11', prefix: 24, gw: '192.168.10.1' },
    { type: 'server', name: 'SRV-B', x: 760, y: 140, ip: '192.168.20.5', prefix: 24, gw: '192.168.20.1', listen: [443] },
    { type: 'pc', name: 'PC-C', x: 200, y: 420, ip: '192.168.30.11', prefix: 24, gw: '192.168.30.1' },
    { type: 'pc', name: 'PC-D', x: 760, y: 420, ip: '192.168.10.12', prefix: 24, gw: '192.168.10.1' },
  ],
  cables: [['PC-A', 1, 'L3SW', 1], ['SRV-B', 1, 'L3SW', 2], ['PC-C', 1, 'L3SW', 3], ['PC-D', 1, 'L3SW', 4]],
};
function sviTests({ check, sim, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(SVI_SAMPLE, true);
  const sw = R('L3SW');
  check('L3スイッチ：VLANインタフェースが機器の設定に入る', isL3(sw) && sviIfc(sw, 10)?.ip === '192.168.10.1' && sviIfc(sw, 10).port === SVI_BASE + 10 && !sviIfc(sw, 30));
  let r = sim('PC-A', { kind: 'ping', dst: '192.168.20.5' });
  check('VLAN間：PC-A → SRV-B に届く', r.result.ok);
  const into = r.hops.filter(h => h.to === R('SRV-B').id && h.frame.type === 'IPv4');
  check('VLAN間：L3スイッチでTTLが1減る', into.length > 0 && into[0].frame.ip.ttl === 63);
  check('L3スイッチはARP要求に自分のVLANインタフェースのMACで答える',
    r.effects.some(e => e.kind === 'arp' && e.devId === R('PC-A').id && e.key === '192.168.10.1' && e.value.mac === bridgeMac(sw)));
  check('VLAN間：TCP 443 もつながる', sim('PC-A', { kind: 'tcp', dst: '192.168.20.5', dport: 443 }).result.ok);
  check('VLAN間：インタフェースのないVLAN 30 からは届かない', !sim('PC-C', { kind: 'ping', dst: '192.168.20.5' }).result.ok);
  r = sim('PC-A', { kind: 'trace', dst: '192.168.20.5' });
  check('TTL=1 はL3スイッチのVLANインタフェース（192.168.10.1）から時間超過が返る', r.trace?.[0]?.ip === '192.168.10.1' && r.trace?.[1]?.ip === '192.168.20.5');
  r = sim('PC-A', { kind: 'ping', dst: '192.168.10.12' });
  const intoD = r.hops.filter(h => h.to === R('PC-D').id && h.frame.type === 'IPv4');
  check('同じVLANの中はルーティングしない（TTLはそのまま）', r.result.ok && intoD.length > 0 && intoD[0].frame.ip.ttl === 64);
  check('VLANインタフェース宛てでないユニキャストは、今までどおりスイッチする（L3スイッチは中継の記録を出さない）',
    !r.logs.some(l => l.devId === sw.id && l.text.includes('経路表')));
  check('L3スイッチのVLANインタフェースに ping が届く', sim('PC-A', { kind: 'ping', dst: '192.168.20.1' }).result.ok);
  // VLAN 20 のポートが全部切れると、VLAN 20 のインタフェースは使えない
  sw.down = [2];
  check('VLAN 20 のポートがすべて切れると、インタフェースは使えない', !sviUp(state, sw, 20) && sviUp(state, sw, 10));
  sw.down = [];
  check('ふつうのスイッチは isL3 が false', !isL3({ type: 'switch', name: 'x' }));
  { const s = createDevice('switch', 'X', 0, 0); setSvi(s, [{ vlan: 10, ip: '10.0.0.1', prefix: 24 }]);
    check('VLANインタフェースを作ったスイッチは「L3スイッチ」の絵と名前になる', labelOf(s) === 'L3スイッチ' && iconOf(s).includes('>L3<') && labelOf(createDevice('switch', 'Y', 0, 0)) !== 'L3スイッチ'); }
}

/* =====================================================================
   L3スイッチのフィルタと設定画面の確かめ用
   L3SW：VLAN 10（PC-A）・20（SRV-B）・99（来客）・100（出口。GW ルータの先にインターネットのWeb）
   ===================================================================== */
const FILTER_SAMPLE = {
  devices: [
    { type: 'switch', name: 'L3SW', x: 480, y: 300, look: 'l3switch',
      vlan: { 1: ACC(10), 2: ACC(20), 3: ACC(99), 5: ACC(100) },
      svi: [{ vlan: 10, ip: '192.168.10.1', prefix: 24 }, { vlan: 20, ip: '192.168.20.1', prefix: 24 },
            { vlan: 99, ip: '192.168.99.1', prefix: 24 }, { vlan: 100, ip: '192.168.100.1', prefix: 24 }],
      routes: [{ net: '0.0.0.0', prefix: 0, via: '192.168.100.254' }] },
    { type: 'pc', name: 'PC-A', x: 200, y: 160, ip: '192.168.10.11', prefix: 24, gw: '192.168.10.1' },
    { type: 'server', name: 'SRV-B', x: 200, y: 440, ip: '192.168.20.5', prefix: 24, gw: '192.168.20.1', listen: [443] },
    { type: 'pc', name: '来客', x: 480, y: 520, ip: '192.168.99.21', prefix: 24, gw: '192.168.99.1' },
    { type: 'router', name: 'GW', x: 760, y: 300, ifaces: [{ ip: '192.168.100.254', prefix: 24 }, { ip: '192.0.2.1', prefix: 24 }],
      routes: [{ net: '192.168.0.0', prefix: 16, via: '192.168.100.1' }] },
    { type: 'server', name: 'WEB', x: 960, y: 300, ip: '192.0.2.80', prefix: 24, gw: '192.0.2.1', listen: [80] },
  ],
  cables: [['PC-A', 1, 'L3SW', 1], ['SRV-B', 1, 'L3SW', 2], ['来客', 1, 'L3SW', 3], ['GW', 1, 'L3SW', 5], ['WEB', 1, 'GW', 2]],
};
const GUEST_RULES = [
  { act: 'deny', proto: 'any', src: 'any', dst: '192.168.0.0/16', sport: '', dport: '' },
  { act: 'allow', proto: 'any', src: 'any', dst: 'any', sport: '', dport: '' },
];
function sviUiTests({ check, sim, R, loadCase }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(FILTER_SAMPLE, true);
  let sw = R('L3SW');
  check('フィルタなし：来客 → SRV-B に届く（VLAN間ルーティングで全部つながる）', sim('来客', { kind: 'ping', dst: '192.168.20.5' }).result.ok);
  check('フィルタなし：来客 → インターネットのWebに届く', sim('来客', { kind: 'tcp', dst: '192.0.2.80', dport: 80 }).result.ok);
  sviIfc(sw, 99).acl = { on: true, rules: clone(GUEST_RULES) };
  let r = sim('来客', { kind: 'ping', dst: '192.168.20.5' });
  check('VLAN 99 のフィルタ：来客 → 社内（SRV-B）は届かない', !r.result.ok && r.logs.some(l => l.devId === sw.id && l.text.includes('VLAN 99 のフィルタ')));
  check('VLAN 99 のフィルタ：来客 → インターネットは届く（戻りは VLAN 100 から来るのでフィルタされない）', sim('来客', { kind: 'tcp', dst: '192.0.2.80', dport: 80 }).result.ok);
  check('VLAN 99 のフィルタは VLAN 10 から来たパケットに使わない', sim('PC-A', { kind: 'tcp', dst: '192.168.20.5', dport: 443 }).result.ok);
  sviIfc(sw, 99).acl = { on: true, rules: [] };
  r = sim('来客', { kind: 'tcp', dst: '192.0.2.80', dport: 80 });
  check('フィルタを有効にしてルールが空なら、そのVLANから出られない（暗黙の拒否）', !r.result.ok && r.logs.some(l => l.text.includes('暗黙の拒否')));
  sviIfc(sw, 99).acl = { on: true, rules: [clone(GUEST_RULES[0])] };
  check('拒否のルールだけでは、インターネットにも出られない', !sim('来客', { kind: 'tcp', dst: '192.0.2.80', dport: 80 }).result.ok);
  sviIfc(sw, 99).acl = { on: false, rules: [] };

  // 設定画面
  const tabs = tabsOf(sw).map(t => t[0]);
  check('L3スイッチのタブ：VLANインタフェース・経路表・フィルタ・ARP表', ['svi', 'routes', 'sviacl', 'arp'].every(t => tabs.includes(t)));
  loadScenario(SVI_SAMPLE, true);
  sw = R('L3SW');
  openWindow(sw.id, 'svi');
  const sviForm = (v, ip) => { const f = $('svi-form'); f.querySelector('[name="vlan"]').value = v; f.querySelector('[name="ip"]').value = ip; f.querySelector('[name="prefix"]').value = '24'; f.requestSubmit(); };
  check('VLANインタフェースのタブに一覧が出る', winBodyEl.textContent.includes('192.168.10.1') && winBodyEl.textContent.includes('192.168.20.1'));
  for (const [v, ip, why] of [['0', '192.168.30.1', 'VLAN 0'], ['4095', '192.168.30.1', 'VLAN 4095'], ['x', '192.168.30.1', '文字のVLAN'], ['30', '192.168.300.1', '不正なIPアドレス'], ['30', '192.168.10.2', 'ほかのVLANと同じネットワーク']]) {
    sviForm(v, ip);
    check(`VLANインタフェースのフォームは${why}を受け付けず理由を出す`, !sviIfc(sw, 30) && state.msg?.kind === 'err' && !!state.msg.text);
  }
  sviForm('30', '192.168.30.1');
  check('VLANインタフェースのタブで VLAN 30 を足すと、PC-C から届く', sviIfc(sw, 30)?.ip === '192.168.30.1' && sim('PC-C', { kind: 'ping', dst: '192.168.20.5' }).result.ok);
  sviForm('30', '192.168.30.254');
  check('同じVLANを入れ直すと、アドレスを変える', sviIfc(sw, 30)?.ip === '192.168.30.254' && sw.ifaces.filter(i => i.vlan === 30).length === 1);
  winBodyEl.querySelector('[data-svi-del="30"]').click();
  check('VLANインタフェースを削除できる', !sviIfc(sw, 30));
  openWindow(sw.id, 'routes');
  { const f = $('route-form'); f.querySelector('[name="net"]').value = '0.0.0.0'; f.querySelector('[name="prefix"]').value = '0'; f.querySelector('[name="via"]').value = '192.168.10.254'; f.requestSubmit(); }
  check('L3スイッチの経路表のタブで経路を足せる', sw.routes.some(x => x.net === '0.0.0.0' && x.via === '192.168.10.254') && winBodyEl.textContent.includes('VLAN 10 のインタフェース'));
  openWindow(sw.id, 'sviacl');
  { const pick = $('svi-acl-vlan'); pick.value = '20'; pick.dispatchEvent(new Event('change')); }
  { const f = $('acl-form'); f.querySelector('[name="acl-on"]').value = '1'; f.requestSubmit(); }
  { const f = $('rule-form'); f.querySelector('[name="act"]').value = 'allow'; f.querySelector('[name="proto"]').value = 'any'; f.querySelector('[name="src"]').value = 'any'; f.querySelector('[name="dst"]').value = 'any'; f.requestSubmit(); }
  check('フィルタのタブで選んだVLAN（20）のフィルタだけが変わる', sviIfc(sw, 20).acl.on && sviIfc(sw, 20).acl.rules.length === 1 && !sviIfc(sw, 10).acl.on && !sw.acl);
  check('フィルタのタブに「受け取る向き」「状態を持たない」の説明', winBodyEl.textContent.includes('VLAN 20 で受け取った') && winBodyEl.textContent.includes('状態'));
  closeWindow();
  // 余計な作業：ホストの設定の変更も数える
  loadCase('case1');
  openWindow(R('営業A').id, 'cfg');
  $('cfg-form').querySelector('[name="gw"]').value = '192.168.10.254';
  $('cfg-form').requestSubmit();
  check('ホストの設定を変えると余計な作業として数える', (state.caseRun.touched || []).includes('host:営業A'));
  closeWindow();
  state.view = 'free'; state.caseId = null; state.selected = null;
}

/* =====================================================================
   拠点間VPN（ルートベース）の確かめ用
   本社ルータ HQ（LAN 192.168.10.0/24、外側 203.0.113.2）と支店ルータ BR（LAN 192.168.50.0/24、外側 198.51.100.2）を
   インターネット越しのトンネル1でつなぐ
   ===================================================================== */
const VPN_SAMPLE = {
  devices: [
    { type: 'server', name: 'SRV', x: 120, y: 160, ip: '192.168.10.5', prefix: 24, gw: '192.168.10.1', listen: [445] },
    { type: 'router', name: 'HQ', x: 320, y: 160, ifaces: [{ ip: '192.168.10.1', prefix: 24 }, { ip: '203.0.113.2', prefix: 29 }],
      nat: { on: true, inside: [1], outside: 2 },
      routes: [{ net: '0.0.0.0', prefix: 0, via: '203.0.113.1' }, { net: '192.168.50.0', prefix: 24, via: 'tun:1' }],
      tunnels: [{ id: 1, name: '支店', peer: '198.51.100.2', psk: 'k1' }] },
    { type: 'router', name: 'NET', look: 'cloud', x: 560, y: 260, locked: true, filterPrivate: true,
      ifaces: [{ ip: '203.0.113.1', prefix: 29 }, { ip: '198.51.100.1', prefix: 24 }, { ip: '192.0.2.1', prefix: 24 }] },
    { type: 'router', name: 'BR', x: 800, y: 160, ifaces: [{ ip: '192.168.50.1', prefix: 24 }, { ip: '198.51.100.2', prefix: 24 }],
      nat: { on: true, inside: [1], outside: 2 },
      routes: [{ net: '0.0.0.0', prefix: 0, via: '198.51.100.1' }, { net: '192.168.10.0', prefix: 24, via: 'tun:1' }],
      tunnels: [{ id: 1, name: '本社', peer: '203.0.113.2', psk: 'k1' }] },
    { type: 'pc', name: 'BPC', x: 1000, y: 160, ip: '192.168.50.11', prefix: 24, gw: '192.168.50.1' },
    { type: 'server', name: 'WEB', x: 560, y: 480, ip: '192.0.2.80', prefix: 24, gw: '192.0.2.1', listen: [80] },
  ],
  cables: [['SRV', 1, 'HQ', 1], ['HQ', 2, 'NET', 1], ['NET', 2, 'BR', 2], ['BPC', 1, 'BR', 1], ['WEB', 1, 'NET', 3]],
};
function vpnTests({ check, sim, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(VPN_SAMPLE, true);
  const hq = R('HQ'), br = R('BR'), net = R('NET');
  const onNet = (r) => r.hops.filter(h => h.frame.type === 'IPv4' && (h.from === net.id || h.to === net.id));
  check('トンネルの状態：両側の設定が合っていれば張れている', tunnelState(state)[hq.id]?.[1]?.up && tunnelState(state)[br.id]?.[1]?.up);
  let r = sim('BPC', { kind: 'ping', dst: '192.168.10.5' });
  check('トンネルが張れている：支店PC → 本社サーバに届く', r.result.ok);
  check('インターネットの上ではESPに包まれ、外側は 198.51.100.2 → 203.0.113.2',
    onNet(r).length > 0 && onNet(r).every(h => h.frame.ip.proto === 'ESP') && onNet(r).some(h => h.frame.ip.src === '198.51.100.2' && h.frame.ip.dst === '203.0.113.2'));
  const intoSrv = r.hops.filter(h => h.to === R('SRV').id && h.frame.type === 'IPv4' && h.frame.ip.icmp?.type === 8);
  check('内側のTTLは支店ルータ・本社ルータでそれぞれ1減る（64→62）', intoSrv.length > 0 && intoSrv[0].frame.ip.ttl === 62 && intoSrv[0].frame.ip.src === '192.168.50.11');
  const esp = onNet(r).find(h => h.frame.ip.proto === 'ESP');
  check('パケットの名前は ESP', !!esp && pktLabel(esp.frame).text.includes('ESP') && describe(esp.frame).includes('ESP'));
  { const keep = state.selected; state.selected = { kind: 'hop', text: 'ESP' };
    const html = framePanel(esp.frame); state.selected = keep;
    check('パケットの中身：プロトコル番号 50、ESP の層、内側のIPヘッダ', html.includes('50') && html.includes('ESP') && html.includes('192.168.50.11') && html.includes('RFC 4303')); }
  check('支店のインターネット（Webサーバ）はトンネルを通らない', (() => { const x = sim('BPC', { kind: 'tcp', dst: '192.0.2.80', dport: 80 }); return x.result.ok && !x.hops.some(h => h.frame.ip?.proto === 'ESP'); })());
  hq.tunnels[0].psk = 'zz';
  check('事前共有鍵が違うと張れず、理由が出る', !tunnelState(state)[hq.id][1].up && tunnelState(state)[br.id][1].why === '事前共有鍵が違う');
  r = sim('BPC', { kind: 'ping', dst: '192.168.10.5' });
  check('張れていないトンネルへの経路のパケットは、その場で捨てる（記録「トンネル1が張れていない」）',
    !r.result.ok && r.logs.some(l => l.devId === br.id && l.text.includes('トンネル1が張れていない')));
  check('張れていないトンネルのパケットを、インターネットへ平文で出さない', !onNet(r).some(h => isPrivate(h.frame.ip.dst) || isPrivate(h.frame.ip.src)));
  hq.tunnels[0].psk = 'k1';
  br.routes = br.routes.filter(x => x.via !== 'tun:1');
  r = sim('BPC', { kind: 'ping', dst: '192.168.10.5' });
  check('経路がないと、既定の経路へ流れて NAT され、インターネットで捨てられる',
    !r.result.ok && onNet(r).some(h => h.frame.ip.src === '198.51.100.2' && h.frame.ip.dst === '192.168.10.5') && r.logs.some(l => l.devId === net.id && l.text.includes('プライベートアドレス')));
  br.tunnels[0].peer = '203.0.113.99';
  check('相手のアドレスにトンネルの相手がいないと「相手が見つからない」', tunnelState(state)[br.id][1].why === '相手が見つからない');
  br.tunnels[0].peer = '203.0.113.2';
  // 画面：経路のフォームでトンネルを選ぶ
  openWindow(br.id, 'routes');
  { const f = $('route-form'); f.querySelector('[name="net"]').value = '192.168.10.0'; f.querySelector('[name="prefix"]').value = '24'; f.querySelector('[name="via"]').value = ''; f.querySelector('[name="via-tun"]').value = '1'; f.requestSubmit(); }
  check('経路のフォームでトンネルを選べる', br.routes.some(x => x.net === '192.168.10.0' && x.via === 'tun:1') && winBodyEl.textContent.includes('トンネル1') && sim('BPC', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  // 画面：VPNタブで鍵をそろえる
  hq.tunnels[0].psk = 'zz';
  openWindow(hq.id, 'vpn');
  check('VPNタブにトンネルの表と状態（理由）が出る', winBodyEl.textContent.includes('198.51.100.2') && winBodyEl.textContent.includes('事前共有鍵が違う') && !winBodyEl.textContent.includes('zz'));
  { const f = $('tun-form'); f.querySelector('[name="id"]').value = '1'; f.querySelector('[name="peer"]').value = '198.51.100.2'; f.querySelector('[name="psk"]').value = 'k1'; f.requestSubmit(); }
  check('VPNタブで鍵をそろえると張れる', hq.tunnels[0].psk === 'k1' && tunnelState(state)[hq.id][1].up && sim('BPC', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  { const f = $('tun-form'); f.querySelector('[name="id"]').value = '1'; f.querySelector('[name="peer"]').value = '1.2.3'; f.querySelector('[name="psk"]').value = 'k1'; f.requestSubmit(); }
  check('VPNタブは不正な相手のアドレス・空の鍵を受け付けない', hq.tunnels[0].peer === '198.51.100.2' && state.msg?.kind === 'err');
  closeWindow();
  check('ルータのタブに VPN', tabsOf(hq).some(t => t[0] === 'vpn'));
  state.selected = null;
}

/* =====================================================================
   リモートアクセスVPNの確かめ用：VPN_SAMPLE に、在宅のPC（HOME 192.0.2.50）と、本社ルータのリモートアクセスの設定を足す
   ===================================================================== */
const RA_ACCOUNTS = [
  { user: 'yamada', name: '山田', enabled: true, mfa: true, leaked: true },
  { user: 'sato', name: '佐藤', enabled: true, mfa: false, leaked: true },
  { user: 'tanaka', name: '田中（退職）', enabled: true, mfa: false, leaked: true },
];
function raSample() {
  const s = JSON.parse(JSON.stringify(VPN_SAMPLE));
  const hq = s.devices.find(d => d.name === 'HQ');
  hq.ra = { on: true, firmware: { ver: '7.0', latest: '7.2', vulnerable: true }, pool: '192.168.200.0/24', mfaRequired: false,
    accounts: JSON.parse(JSON.stringify(RA_ACCOUNTS)),
    log: [{ time: '03:12', user: 'tanaka', from: '203.0.113.200', country: '海外（架空）', result: '成功' },
          { time: '09:01', user: 'yamada', from: '192.0.2.50', country: '国内', result: '成功' }] };
  s.devices.push({ type: 'switch', name: 'ISP', x: 560, y: 420, locked: true });
  s.devices.push({ type: 'pc', name: 'HOME', x: 760, y: 520, ip: '192.0.2.50', prefix: 24, gw: '192.0.2.1', vpnClient: { server: '203.0.113.2', user: 'yamada' } });
  s.cables = s.cables.filter(c => c[0] !== 'WEB');
  s.cables.push(['NET', 3, 'ISP', 1], ['WEB', 1, 'ISP', 2], ['HOME', 1, 'ISP', 3]);
  return s;
}
function raTests({ check, sim, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(raSample(), true);
  const hq = R('HQ'), net = R('NET');
  const login = (user, hasMfa, attacker = false) => raLogin(hq, { user, hasMfa, attacker });
  check('ログイン：正しい社員（多要素認証あり）は成功', login('yamada', true).ok);
  check('ログイン：脆弱性があると、攻撃者は多要素認証があっても入れる', login('yamada', false, true).ok && login('yamada', false, true).why.includes('脆弱性'));
  hq.ra.firmware = { ver: '7.2', latest: '7.2', vulnerable: false };
  check('ログイン：更新後も、漏れたパスワード＋多要素認証なしのアカウントには攻撃者が入れる', login('sato', false, true).ok && attackerCanLogin(hq));
  check('ログイン：多要素認証を登録した人のアカウントには、攻撃者は入れない（多要素認証ができない）', !login('yamada', false, true).ok && login('yamada', false, true).why === '多要素認証ができない');
  hq.ra.mfaRequired = true;
  check('ログイン：更新＋多要素認証を必須にすると、攻撃者は入れない', !attackerCanLogin(hq));
  check('ログイン：多要素認証を必須にすると、未登録の社員は理由付きで拒否される', !login('sato', false).ok && login('sato', false).why === '多要素認証が未登録');
  hq.ra.mfaRequired = false;
  hq.ra.accounts.forEach(a => { a.leaked = false; });
  check('ログイン：更新＋一斉変更で攻撃者は入れない（パスワードが違う）', !attackerCanLogin(hq) && login('tanaka', false, true).why === 'パスワードが違う');
  hq.ra.accounts[2].enabled = false;
  check('ログイン：無効のアカウントは入れない', !login('tanaka', false).ok && login('tanaka', false).why === 'アカウントが無効');
  hq.ra.on = false;
  check('ログイン：VPNが無効なら誰も入れない', !login('yamada', true).ok && login('yamada', true).why === 'VPNが無効');
  hq.ra.firmware.vulnerable = true;
  check('ログイン：VPNが無効なら、脆弱性があっても入れない', !login('yamada', false, true).ok);

  // 通信：在宅PCがVPNにつなぎ、社内へ ping
  loadScenario(raSample(), true);
  const net2 = R('NET');
  let W = cloneWorld(false);
  const home = () => W.devices.find(d => d.name === 'HOME'), hqW = () => W.devices.find(d => d.name === 'HQ');
  let r = simulate(W, { kind: 'vpn', from: R('HOME').id });
  check('在宅PCがVPNにつなぐと 192.168.200.x をもらう', r.result.ok && /^192\.168\.200\.\d+$/.test(home().vpn?.addr || ''));
  check('VPNのログインは UDP 500（IKE）で本社ルータへ送る', r.hops.some(h => h.frame.ip?.proto === 'UDP' && h.frame.ip.udp.dport === 500 && h.frame.ip.dst === '203.0.113.2'));
  check('ログイン1回ごとにログが1行増える', hqW().ra.log.length === 3 && hqW().ra.log[2].user === 'yamada' && hqW().ra.log[2].result === '成功');
  check('つないだ結果が、機器に書き込む記録（効果）に入る', r.effects.some(e => e.kind === 'vpn') && r.effects.some(e => e.kind === 'ralog'));
  r = simulate(W, { kind: 'ping', from: R('HOME').id, dst: '192.168.10.5' });
  const onNet = r.hops.filter(h => h.frame.type === 'IPv4' && (h.from === net2.id || h.to === net2.id));
  check('VPNにつないだ在宅PC → 本社サーバに ping が届く', r.result.ok);
  check('在宅PCの通信はインターネットの上でESP', onNet.length > 0 && onNet.every(h => h.frame.ip.proto === 'ESP'));
  check('サーバには、送信元が VPN でもらったアドレスで届く', r.hops.some(h => h.to === R('SRV').id && h.frame.ip?.src === home().vpn.addr));
  r = simulate(W, { kind: 'ping', from: R('HOME').id, dst: '198.51.100.2' });
  check('VPNにつないだまま、インターネットの別のネットワーク（支店ルータの外側）へ送ると、本社を通る（フルトンネル。記録に書く）', r.result.ok && r.hops.some(h => h.from === R('HOME').id && h.frame.ip?.proto === 'ESP') && r.logs.some(l => l.text.includes('フルトンネル')));
  { const x = simulate(W, { kind: 'tcp', from: R('HOME').id, dst: '192.0.2.80', dport: 80 });
    check('VPNにつないでいても、自宅と同じネットワーク（192.0.2.0/24）宛てはトンネルを通らない', x.result.ok && !x.hops.some(h => h.from === R('HOME').id && h.frame.ip?.proto === 'ESP')); }
  W = cloneWorld(false);
  W.devices.find(d => d.name === 'HQ').ra.accounts[0].enabled = false;
  r = simulate(W, { kind: 'vpn', from: R('HOME').id });
  check('アカウントが無効だと、VPNにつなげず理由が出る', !r.result.ok && r.result.text.includes('アカウントが無効') && !home().vpn);
  check('つなげなかったログも残る（失敗）', W.devices.find(d => d.name === 'HQ').ra.log.slice(-1)[0].result.includes('失敗'));
  check('VPNにつないでいないと、在宅PCから社内のアドレスには届かない', !sim('HOME', { kind: 'ping', dst: '192.168.10.5' }).result.ok);

  // 画面（シナリオを読み直したので、機器を取り直す）
  const hq2 = R('HQ');
  openWindow(hq2.id, 'ra');
  check('リモートアクセスのタブ：ファームウェアの版と脆弱性の注意', winBodyEl.textContent.includes('7.0') && winBodyEl.textContent.includes('7.2') && winBodyEl.textContent.includes('脆弱性'));
  $('fw-update').click();
  check('更新ボタンで最新の版になり、脆弱性の表示が消える', hq2.ra.firmware.ver === '7.2' && !hq2.ra.firmware.vulnerable);
  winBodyEl.querySelector('[data-acct-toggle="tanaka"]').click();
  check('アカウントを無効にするボタン', hq2.ra.accounts.find(a => a.user === 'tanaka').enabled === false);
  { const f = $('ra-form'); f.querySelector('[name="mfa-required"]').checked = true; f.requestSubmit(); }
  check('多要素認証を必須にするフォーム', hq2.ra.mfaRequired === true);
  $('pw-reset').click();
  check('全員のパスワードを一斉に変えるボタン', hq2.ra.accounts.every(a => !a.leaked));
  openWindow(hq2.id, 'log');
  { const sel = $('log-filter'); sel.value = 'abroad'; sel.dispatchEvent(new Event('change')); }
  check('ログのタブで海外だけに絞れる', winBodyEl.textContent.includes('03:12') && !winBodyEl.textContent.includes('09:01'));
  { const sel = $('log-filter'); sel.value = 'all'; sel.dispatchEvent(new Event('change')); }
  check('ログのタブ：すべて', winBodyEl.textContent.includes('09:01'));
  openWindow(R('HOME').id, 'comm');
  check('在宅PCの「通信を試す」に「VPNにつなぐ」のボタン', !!$('vpn-btn'));
  closeWindow();
  check('ルータのタブにリモートアクセスとログ', ['ra', 'log'].every(k => tabsOf(R('HQ')).some(t => t[0] === k)));
  state.selected = null;
}

function themeTests({ check, sim, has, caseOk, loadCase, R }) {
  webTests({ check, sim, has, R });
  svcTests({ check, sim, has, R, loadCase });
  sviTests({ check, sim, R });
  sviUiTests({ check, sim, R, loadCase });
  vpnTests({ check, sim, R });
  raTests({ check, sim, R });
  const SV = (v, ip) => { const d = R('L3スイッチ'); setSvi(d, [...d.ifaces.filter(i => i.vlan !== v), { vlan: v, ip, prefix: 24 }]); };
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);
  check('チュートリアルの配置：営業A → 会計サーバ（VLAN間）', sim('営業A', { kind: 'tcp', dst: '192.168.20.5', dport: 443 }).result.ok);
  check('チュートリアルの配置：経理C（2階）→ ファイルサーバ', sim('経理C', { kind: 'tcp', dst: '192.168.10.5', dport: 445 }).result.ok);
  check('チュートリアルの配置：支店PC → ファイルサーバ（VPN）', sim('支店PC', { kind: 'tcp', dst: '192.168.10.5', dport: 445 }).result.ok);
  check('チュートリアルの配置：来客 → インターネットは届き、社内には届かない', sim('来客', { kind: 'tcp', dst: '192.0.2.80', dport: 443 }).result.ok && !sim('来客', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  check('チュートリアルの配置：攻撃者は入れない', !attackerCanLogin(R('本社ルータ')));
  // レビューの指摘：トンネルの先へ返すICMPの送信元、記録のポート番号、変えていない保存、ケース6の解説
  { R('支店ルータ').routes.push({ net: '192.168.100.0', prefix: 24, via: 'tun:1' });
    const s = sim('支店PC', { kind: 'ping', dst: '192.168.100.77' });
    R('支店ルータ').routes.pop();
    check('トンネルの先へ返すICMPエラーの送信元は、ルータの社内側のアドレス（null にならない）', !s.logs.some(l => l.text.includes('null')) && has(s, '192.168.100.254 から')); }
  { const virt = (s) => s.logs.some(l => /ポート(10|20)\d\d/.test(l.text));
    check('記録に「ポート1020」「ポート2001」のような内部の番号が出ない', !virt(sim('営業A', { kind: 'ping', dst: '192.168.20.5' })) && !virt(sim('支店PC', { kind: 'ping', dst: '192.168.10.5' })));
    check('L3スイッチの記録は「VLAN 20 のインタフェースから送ります」', has(sim('営業A', { kind: 'ping', dst: '192.168.20.5' }), 'VLAN 20 のインタフェースから送ります')); }
  check('ケース6の解説に、気づいたあとの対応（ネットワークから外す・ログを残す・報告・バックアップから戻す）がある', ['ネットワークから外', 'ログを消さずに残', '警察', 'バックアップから戻'].every(w => CASES.find(c => c.id === 'case6').explain.fix.includes(w)));
  loadCase('case1');
  openWindow(R('営業A').id);
  $('cfg-form').requestSubmit();
  check('何も変えずにPCの設定を保存しても、余計な作業に数えない', !(state.caseRun.touched || []).length);
  closeWindow();
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);

  loadCase('case1');
  check('ケース1 直す前は不合格', !caseOk('case1'));
  SV(30, '192.168.30.254');
  check('ケース1 VLAN 30 を .254 で作っても不合格（PCのゲートウェイと違う）', !caseOk('case1'));
  SV(30, '192.168.30.1');
  check('ケース1 VLAN 30 を .1 で作ると合格', caseOk('case1'));

  loadCase('case2');
  check('ケース2 直す前は不合格（経理の中は使える）', !caseOk('case2') && sim('経理A', { kind: 'tcp', dst: '192.168.20.5', dport: 443 }).result.ok);
  R('経理A').gw = '192.168.20.254';
  check('ケース2 PCを1台だけ直しても不合格', !caseOk('case2'));
  R('経理B').gw = '192.168.20.254'; R('経理C').gw = '192.168.20.254';
  check('ケース2 PCを3台とも .254 にしても不合格（ほかの機器のゲートウェイは .1）', !caseOk('case2') && sim('経理B', { kind: 'tcp', dst: '192.168.10.5', dport: 445 }).result.ok);
  loadCase('case2');
  SV(20, '192.168.20.1');
  check('ケース2 L3スイッチの VLAN 20 を .1 にすると合格', caseOk('case2'));

  loadCase('case3');
  check('ケース3 直す前は不合格（来客から社内に届く）', !caseOk('case3') && sim('来客', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  sviIfc(R('L3スイッチ'), 99).acl = { on: true, rules: [clone(GUEST_FILTER.rules[0])] };
  check('ケース3 拒否のルールだけでは不合格（インターネットにも出られない）', !caseOk('case3'));
  loadCase('case3');
  SV(99, '192.168.99.1'); setSvi(R('L3スイッチ'), R('L3スイッチ').ifaces.filter(i => i.vlan !== 99));
  check('ケース3 VLAN 99 のインタフェースを消しても不合格（インターネットにも出られない）', !caseOk('case3'));
  loadCase('case3');
  sviIfc(R('L3スイッチ'), 99).acl = clone(GUEST_FILTER);
  check('ケース3 VLAN 99 に「社内宛ては拒否・それ以外は許可」で合格', caseOk('case3'));

  loadCase('case4');
  check('ケース4 直す前は不合格（支店のインターネットは使える）', !caseOk('case4') && sim('支店PC', { kind: 'tcp', dst: '192.0.2.80', dport: 443 }).result.ok);
  R('支店ルータ').tunnels[0].psk = 'shiten-2027';
  check('ケース4 支店の鍵を別の値にしても不合格', !caseOk('case4'));
  loadCase('case4');
  R('本社ルータ').tunnels[0].psk = 'shiten-2026';
  check('ケース4 本社の鍵を台帳の鍵にそろえると合格', caseOk('case4'));

  loadCase('case5');
  check('ケース5 直す前は不合格（ファイルサーバには届く）', !caseOk('case5') && sim('支店PC', { kind: 'tcp', dst: '192.168.10.5', dport: 445 }).result.ok);
  R('本社ルータ').routes.push({ net: '192.168.30.0', prefix: 24, via: '192.168.100.1' });
  check('ケース5 本社ルータに経路を足しても不合格', !caseOk('case5'));
  loadCase('case5');
  R('支店ルータ').routes.push({ net: '192.168.30.0', prefix: 24, via: 'tun:1' });
  check('ケース5 支店ルータに 192.168.30.0/24 → トンネル1 を足すと合格', caseOk('case5'));

  const hqRa = () => R('本社ルータ').ra;
  const fw = () => { hqRa().firmware.ver = '7.2'; hqRa().firmware.vulnerable = false; };
  const offTanaka = () => { hqRa().accounts.find(a => a.user === 'tanaka').enabled = false; };
  loadCase('case6');
  check('ケース6 直す前は不合格（攻撃者が入れる）', !caseOk('case6') && attackerCanLogin(R('本社ルータ')));
  fw();
  check('ケース6 更新だけでは不合格（漏れたパスワードが使える）', !caseOk('case6'));
  loadCase('case6');
  offTanaka();
  check('ケース6 退職者を止めるだけでは不合格（脆弱性が残る）', !caseOk('case6'));
  loadCase('case6');
  hqRa().mfaRequired = true; offTanaka();
  check('ケース6 更新せずに多要素認証を必須にしても不合格（脆弱性が残る）', !caseOk('case6'));
  loadCase('case6');
  hqRa().on = false;
  check('ケース6 VPNを止めると不合格（在宅の山田さんが使えない）', !caseOk('case6'));
  loadCase('case6');
  fw(); hqRa().mfaRequired = true;
  check('ケース6 更新＋多要素認証でも、退職者を止めなければ不合格', !caseOk('case6'));
  offTanaka();
  check('ケース6 更新＋多要素認証を必須＋退職者を止めると合格', caseOk('case6'));
  loadCase('case6');
  fw(); hqRa().accounts.forEach(a => { a.leaked = false; }); offTanaka();
  check('ケース6 更新＋全員のパスワードを一斉に変える＋退職者を止めても合格', caseOk('case6'));
  // 余計な作業：画面のボタンで原因の場所を直すと数えず、原因でない場所は数える
  loadCase('case6');
  openWindow(R('本社ルータ').id, 'ra');
  $('fw-update').click();
  check('ケース6 ファームウェアの更新は原因の場所なので、余計な作業に数えない', !(state.caseRun.touched || []).length);
  openWindow(R('支店ルータ').id, 'vpn');
  { const f = $('tun-form'); f.querySelector('[name="id"]').value = '1'; f.querySelector('[name="peer"]').value = '203.0.113.2'; f.querySelector('[name="psk"]').value = 'shiten-2026'; f.requestSubmit(); }
  check('ケース6 関係ないトンネルの変更は、余計な作業に数える', (state.caseRun.touched || []).includes('tunnel:支店ルータ'));
  closeWindow();
  state.view = 'free'; state.caseId = null; state.selected = null;
}

/*@@REPORTS@@*/
// ===== 報告書のデータ（ケースごと）。各問いの最初の選択肢が正解。再発防止は、最初の2つが正解（技術・運用ルール）。画面では並べ替えて出す =====
const REPORT_SALT = 11;
const REPORTS = {
  case1: {
    exam: 'VLAN間の通信には、ルータまたは L3スイッチ（VLANごとのインタフェース）が必要',
    ref: 'IEEE 802.1Q（VLAN）、RFC 1812（ルータ）、RFC 826（ARP）',
    cause: [
      ['L3スイッチに、会議室の VLAN 30 のインタフェースがなかった', '正しい。VLAN 30 のポートはあっても、つなぐ役のインタフェースがありませんでした。'],
      ['会議室PCのデフォルトゲートウェイが間違っていた', '違う。192.168.30.1 は、会議室のネットワークの正しいゲートウェイのアドレスでした。'],
      ['ファイルサーバが止まっていた', '違う。ほかの部署はファイルサーバを使えていました。'],
      ['会議室PCのケーブルが抜けていた', '違う。会議室PCは L3スイッチのポート5につながり、リンクもありました。'],
    ],
    mech: [
      ['会議室PCがデフォルトゲートウェイ 192.168.30.1 の MACアドレスを ARP で聞いても、答える機器がいないので、ほかのVLANへ送れなかった', '正しい。VLANインタフェースが、そのVLANの「ルータ」の役をします。'],
      ['L3スイッチは、VLANを作れば自動で全部のVLANをつなぐ', '違う。つなぐのは、VLANインタフェースのあるVLANだけです。'],
      ['VLAN 30 のフレームは、L3スイッチで全部捨てられていた', '違う。VLAN 30 の中ではフレームは配られていました。答える相手がいなかったのです。'],
      ['会議室PCから見て、ファイルサーバは同じネットワークにいる', '違う。192.168.30.0/24 と 192.168.10.0/24 は別のネットワークなので、ゲートウェイを通ります。'],
    ],
    prevent: [
      ['tech', 'VLANを作るときの手順書（ポートのVLAN・VLANインタフェース・経路・フィルタ）を作り、その順に設定する', '正しい。設定の漏れを防げます。'],
      ['rule', 'VLANを作ったら、そのVLANのPCから、ほかのVLANのサーバとインターネットへの通信を確かめてから完了とする', '正しい。今回のような漏れに、使い始める前に気づけます。'],
      ['tech', '会議室PCを営業の VLAN 10 に入れる', '違う。会議室を分けた意味がなくなります。'],
      ['tech', 'ファイルサーバを VLAN 30 にも置く', '違う。サーバが増えて管理が難しくなり、原因も残ります。'],
      ['rule', 'VLANの追加は、使う人が自分でしてよいことにする', '違う。設定がばらばらになり、漏れや危険な設定が増えます。'],
      ['rule', 'つながらないときは、まずPCを再起動してもらう', '違う。L3スイッチの設定の漏れは、再起動では直りません。'],
    ],
  },
  case2: {
    exam: 'デフォルトゲートウェイは、自分のネットワークの外へ出るときの出口',
    ref: 'RFC 1122 3.3.1節（デフォルトゲートウェイ）、RFC 826（ARP）',
    cause: [
      ['交換した L3スイッチの VLAN 20 のインタフェースが 192.168.20.254 で、経理の機器のデフォルトゲートウェイ（.1）と違っていた', '正しい。前の L3スイッチは .1 でした。'],
      ['経理のPCのデフォルトゲートウェイが間違っていた', '違う。経理のPCは何も変えておらず、.1 は前から使っていたアドレスです。'],
      ['経理のVLANのトランク（スイッチ2との間）が切れていた', '違う。同じVLANの会計サーバには届いていました。'],
      ['ファイルサーバが経理からの通信を拒否していた', '違う。パケットは L3スイッチまでも届いていませんでした。'],
    ],
    mech: [
      ['経理のPCは、ほかのネットワーク宛てをデフォルトゲートウェイ 192.168.20.1 に預けるが、そのアドレスを持つ機器がいないので ARP に返事がなく、送れなかった', '正しい。同じVLANの会計サーバへは直接届くので使えていました。'],
      ['L3スイッチは、どのアドレスのインタフェースでも、PCのゲートウェイとして自動で使われる', '違う。PCが使うのは、設定されたデフォルトゲートウェイのアドレスだけです。'],
      ['インタフェースのアドレスが違うと、VLAN 20 のフレームは全部捨てられる', '違う。VLAN 20 の中のフレームは配られていました。'],
      ['会計サーバに届くので、ファイルサーバにも届くはず', '違う。会計サーバは同じネットワーク、ファイルサーバは別のネットワークです。'],
    ],
    prevent: [
      ['tech', '機器を交換するときは前の機器の設定を保存して書き戻し、VLANインタフェースのアドレスを表で見比べる', '正しい。アドレスの食い違いを防げます。'],
      ['rule', '交換のあとは、VLANごとに1台ずつ、ほかのVLANとインターネットへの通信を確かめてから受け取る', '正しい。業者の作業の確かめ方を決めておきます。'],
      ['tech', '経理のPCを1台ずつ .254 に変える', '違う。プリンタなどほかの機器が残り、台数が多いほど漏れます。'],
      ['tech', '経理のPCを全部、営業の VLAN 10 に移す', '違う。部署を分けた意味がなくなります。'],
      ['rule', 'L3スイッチの交換は、夜間に業者に任せて、確かめずに受け取る', '違う。今回のように朝になって全員が困ります。'],
      ['rule', 'デフォルトゲートウェイは、VLANごとに好きな番号にしてよいことにする', '違う。決まりがないと、交換や追加のたびに食い違います。'],
    ],
  },
  case3: {
    exam: 'フィルタ（ACL）は上から順に調べ、どれにも当てはまらなければ拒否（暗黙の拒否）',
    ref: 'RFC 1812（ルータ）、IEEE 802.1Q（VLAN）',
    cause: [
      ['L3スイッチで VLAN間ルーティングを始めたのに、来客用の VLAN 99 から社内へのパケットを止めるフィルタがなかった', '正しい。L3スイッチは、VLANインタフェースのあるVLANどうしを全部つなぎます。'],
      ['来客用の席のポートが、社内の VLAN 10 になっていた', '違う。来客の席は VLAN 99 で、正しく分けられていました。'],
      ['ファイルサーバにパスワードがなかった', '違う。問題は、来客用のネットワークから社内に届くことです。'],
      ['インターネットから社内に入られていた', '違う。来客用の席から、L3スイッチを通って届いていました。'],
    ],
    mech: [
      ['L3スイッチは VLAN 99 で受け取ったパケットを、経路表に従って VLAN 10 や 20 へ中継するので、VLANで分けても届いてしまった', '正しい。VLANで分け、つなぐところでフィルタをかけます。'],
      ['VLANが違えば、L3スイッチがあっても通信は届かない', '違う。それはVLAN間ルーティングがないとき（テーマ10）の話です。'],
      ['拒否のルールを1行入れれば、ほかの通信はそのまま通る', '違う。最後に「暗黙の拒否」があるので、許可のルールも必要です。'],
      ['L3スイッチのフィルタは、戻りの通信も自動で通す（状態を覚える）', '違う。この教材の L3スイッチのフィルタは状態を覚えません。今回は、来客のVLANで受け取る向きだけにかけています。'],
    ],
    prevent: [
      ['tech', 'VLANごとに「どこへ通してよいか」を表にして、L3スイッチのフィルタに反映する', '正しい。分けたい通信を確実に止められます。'],
      ['rule', 'VLAN間ルーティングを入れるときは、来客用のVLANから社内に届かないことを確かめてから使い始める', '正しい。今回は使い始めてから気づきました。'],
      ['tech', '来客用の VLAN 99 のインタフェースを消す', '違う。来客がインターネットを使えなくなります。'],
      ['tech', 'VLAN 99 のフィルタに「拒否：社内宛て」だけを入れる', '違う。暗黙の拒否で、インターネットにも出られなくなります。'],
      ['rule', '来客には、社内のサーバのアドレスを教えない決まりにする', '違う。アドレスは調べれば分かります。技術で止める必要があります。'],
      ['rule', '来客用の席は使わないことにする', '違う。来客用の席が必要という業務の目的が果たせません。'],
    ],
  },
  case4: {
    exam: 'IPsec のトンネルモード：元のパケットを暗号化して ESP で包み、外側に新しいIPヘッダを付ける',
    ref: 'RFC 4301（IPsec）、RFC 4303（ESP）、RFC 7296（IKEv2）',
    cause: [
      ['交換した本社ルータのトンネル1の事前共有鍵が、支店ルータの鍵と違っていた', '正しい。トンネルの状態に「事前共有鍵が違う」と出ていました。'],
      ['支店ルータの経路表に、本社への経路がなかった', '違う。経路は前のままで、トンネル1を向いていました。'],
      ['支店のインターネットの回線が切れていた', '違う。支店のインターネットは使えていました。'],
      ['本社のファイルサーバが止まっていた', '違う。本社の中ではファイルサーバを使えていました。'],
    ],
    mech: [
      ['トンネルは両側の相手のアドレスと事前共有鍵がそろって張れる。張れていないトンネルへの経路のパケットは、支店ルータがその場で捨てた', '正しい。インターネット宛てはトンネルを使わないので届いていました。'],
      ['トンネルが張れていないと、パケットは暗号化されずにインターネットを通って本社に届く', '違う。張れていないトンネルへのパケットは捨てられます。社内のアドレスはインターネットでは運ばれません。'],
      ['事前共有鍵が違うと、支店のインターネットも使えなくなる', '違う。インターネット宛ては、トンネルを使いません。'],
      ['事前共有鍵は、片方のルータにだけ設定すればよい', '違う。両側に同じ鍵を設定します。'],
    ],
    prevent: [
      ['tech', 'ルータの交換では、前の設定（トンネルの鍵を含む）を保存して書き戻す。鍵は安全な台帳（パスワード管理の仕組み）で管理する', '正しい。鍵の打ち間違いを防げます。'],
      ['rule', 'VPN機器を交換・変更したら、すべての拠点のトンネルの状態と、拠点から本社への通信を確かめてから完了とする', '正しい。翌朝に気づくことがなくなります。'],
      ['tech', 'VPNをやめて、本社のサーバをインターネットに公開する', '違う。社内のサーバが攻撃にさらされ、とても危険です。'],
      ['tech', '支店ルータの鍵を、本社の新しい鍵（打ち間違いの値）に合わせる', '違う。台帳と違う鍵になり、ほかの拠点との食い違いや管理の混乱を生みます（今回の判定では通りますが、勧めません）。'],
      ['rule', '事前共有鍵は、覚えやすいように全部の拠点で「1234」にする', '違う。推測されやすく、漏れたときに全部の拠点が危険になります。'],
      ['rule', 'ルータの交換は、支店に知らせずに行う', '違う。影響を受ける拠点に知らせ、確かめてもらう必要があります。'],
    ],
  },
  case5: {
    exam: '経路表は、宛先にいちばん長く一致する行（ロンゲストマッチ）を使い、なければ既定の経路を使う',
    ref: 'RFC 1812（経路の選び方。節番号は未確認）、RFC 4301（IPsec）',
    cause: [
      ['支店ルータの経路表に、本社の会議室のネットワーク（192.168.30.0/24）をトンネル1へ送る経路がなかった', '正しい。トンネルは張れていました。'],
      ['トンネル1の事前共有鍵が違っていた', '違う。ファイルサーバには、同じトンネルで届いていました。'],
      ['本社の L3スイッチに VLAN 30 のインタフェースがなかった', '違う。本社の中では会議室PCに届いていました。'],
      ['本社ルータに、支店への経路がなかった', '違う。本社ルータには 192.168.50.0/24 → トンネル1 がありました。'],
    ],
    mech: [
      ['経路表でトンネルを選ばない宛先は既定の経路へ流れ、支店ルータは NAT をしてインターネットへ送り、プライベートアドレス宛てなので捨てられた', '正しい。拠点間VPNは「トンネル」と「経路」の2つでできています。'],
      ['トンネルが張れていれば、どの宛先も自動でトンネルを通る', '違う。トンネルを通るのは、経路表でトンネルを選んだ宛先だけです（ルートベースのVPN）。'],
      ['会議室PCへのパケットは、トンネルの中で捨てられた', '違う。トンネルに入らず、インターネットへ出ていました。'],
      ['インターネットは、プライベートアドレス宛てのパケットも運ぶ', '違う。プライベートアドレスは、インターネットでは使えません（RFC 1918）。'],
    ],
    prevent: [
      ['tech', '本社にVLANを足すときの手順書に、各拠点のVPNの経路を入れる', '正しい。拠点側の設定漏れを防げます。'],
      ['rule', '拠点の経路を、本社のネットワークの一覧と照らして定期的に確かめ、VLANを足したら拠点からの通信も確かめる', '正しい。今回のような漏れに早く気づけます。'],
      ['tech', '会議室PCをインターネットに公開する', '違う。社内の機器を外にさらすことになり、危険です。'],
      ['tech', '本社ルータに、会議室への経路をもう1つ足す', '違う。足りないのは支店ルータの経路です。'],
      ['rule', '支店の人は会議室PCを使わない決まりにする', '違う。業務の目的が果たせません。'],
      ['rule', 'つながらないときは、トンネルを作り直す', '違う。トンネルは張れていました。原因の場所を調べずに作り直しても直りません。'],
    ],
  },
  case6: {
    exam: 'ランサムウェアの侵入経路として、VPN機器の脆弱性や認証情報の悪用が多く報告されている。多要素認証・更新・アカウントの棚卸しが基本の対策',
    ref: 'RFC 7296（IKEv2）、IPA「情報セキュリティ10大脅威」、警察庁「サイバー空間をめぐる脅威の情勢等について」（年度・数値は未確認）',
    cause: [
      ['VPN機器のファームウェアに公表された脆弱性があり、パスワードが漏れていた。退職者のアカウントも残っていた', '正しい。ログに、退職者と佐藤さんのアカウントで夜中に海外から入られた記録がありました。'],
      ['在宅勤務の山田さんのPCがウイルスに感染していた', '違う。ログでは、山田さんのアカウントで不審なログインはありませんでした。'],
      ['ファイルサーバのバックアップがなかった', '違う。バックアップは復旧に必要ですが、侵入の入口ではありません（今回は戻せました）。'],
      ['支店とのトンネルから入られた', '違う。ログは、リモートアクセスVPNへのログインの記録でした。'],
    ],
    mech: [
      ['VPN機器にログインできれば社内にいるのと同じなので、脆弱性・消し忘れたアカウント・多要素認証のないアカウントが、そのまま侵入口になった', '正しい。VPN機器は会社の「玄関」です。'],
      ['ファームウェアを更新すれば、漏れたパスワードも使えなくなる', '違う。更新は脆弱性を直すだけで、すでに漏れたパスワードは使えるままです。'],
      ['VPNは暗号化しているので、ログインできる人が誰でも安全', '違う。暗号化は通信の盗み見を防ぐもので、誰がログインできるかとは別です。'],
      ['多要素認証を登録している人だけを守れば、ほかのアカウントは関係ない', '違う。多要素認証のないアカウントが1つでもあれば、そこから入られます。'],
    ],
    prevent: [
      ['tech', 'VPN機器のファームウェアを、脆弱性の情報が出たらすぐ更新し、多要素認証を全員に必須にする', '正しい。脆弱性とパスワードの漏れの両方に備えられます。'],
      ['rule', '退職・異動の手続きに「VPNのアカウントを止める」を入れ、アカウントの一覧と、VPN機器のログを定期的に確かめる', '正しい。消し忘れと不審なログインに早く気づけます。'],
      ['tech', 'VPNを止めて、在宅勤務をやめる', '違う。業務が止まります。入口をふさいで、安全に使い続けるのが目的です。'],
      ['tech', 'ファイルサーバのファイル名を変えて、見つかりにくくする', '違う。侵入の入口が残ったままです。'],
      ['rule', 'ログは容量を使うので、毎日消す', '違う。侵入の調べ（いつ・どこから・どのアカウントで）に必要です。消さずに残します。'],
      ['rule', '侵入に気づいても、社外には知らせずに社内だけで片付ける', '違う。上司・警察・IPA などへの報告や相談、個人情報が関わるときの届け出が必要です。'],
    ],
  },
};
/*@@REPORTS-END@@*/
