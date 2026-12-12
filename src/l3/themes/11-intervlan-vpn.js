// @title: VLAN間ルーティングとVPN シミュレーター（作成中）
/* =====================================================================
   テーマ10：VLAN・スパニングツリー（L2）
   情シスとして、業者が作った「VLANの表」を読み、席替え・機器の追加・トラブルのたびに
   「どのポートがどのVLANか」「スイッチの間で何が通るか」「ループはなぜ起きるか」を判断できるようになるテーマ
   ===================================================================== */
const THEME = {
  title: 'VLAN・スパニングツリー シミュレーター',
  sub: '1台のスイッチを、VLANで「別々のネットワーク」に分けて使う',
  key: 'netsec-sim-intervlan-vpn-progress-v1',
  tools: ['pc', 'server', 'switch'],
  legend: [['ARP', '#8a4b00'], ['ping', '#0a4a8a'], ['TCP', '#6a1b9a'], ['ICMPエラー', '#a61b1b']],
  features: { vlan: true, stp: true, svi: true, nat: true, vpn: true, extraWork: true },
  homeIntro: `<p>会社のスイッチは、ふつう <strong>VLAN</strong> で部署ごとに分けて使います。同じスイッチにつながっていても、VLANが違えば別のネットワークです。スイッチの間は <strong>トランク</strong> で、複数のVLANをタグ（IEEE 802.1Q）で区別して運びます。冗長化のためにスイッチを2本でつなぐと輪（ループ）ができるので、<strong>スパニングツリー（STP）</strong> で1本を止めます。情シスとして、業者が作ったVLANの表を読んで判断できるようになることが目標です。</p>`,
  tutBlurb: 'ガイドに沿って、スイッチの「VLAN」タブでポートごとのVLANを見て、2階のPCから ping を送り、トランクでタグが付く様子とSTPの表を見ます（約5分）。',
  freeBlurb: 'サンプルを読み込み、ポートのVLANを変えたり、トランクの許可するVLANやネイティブVLANを変えたり、スイッチを2本でつないでSTPを切り替えたりして、通信がどう変わるか試します。',
  learn: [
    'アクセスポートとトランクポート、802.1Q タグ、許可するVLAN、ネイティブVLAN（PVID）の意味',
    'VLANが違うと、同じスイッチでも通信できないこと。来客用のネットワークを分ける理由',
    'ループとスパニングツリー（ルートブリッジ、ルートポート、止めるポート）',
  ],
  caseSteps: [
    'つながらないPCから <strong>ping</strong> を送り、どこで止まるか見る。パケットの <strong>中身</strong> でタグも見られる',
    '両側のスイッチの <strong>「VLAN」タブ</strong>（ポートのVLAN、トランク）と <strong>「STP」タブ</strong> を見比べる',
    '原因の場所だけを直して、もう一度試してから <strong>「対応完了を報告」</strong>（関係ない場所をいじると評価が下がる）',
  ],
  caseCan: 'スイッチのVLANの設定（モード・VLAN・許可するVLAN・ネイティブVLAN）とSTPの設定を変える／ポートを有効・無効にする／ケーブルを抜く。機器の追加・削除と、新しいケーブルの接続はできません。',
  info: {},
  tutorialRun({ check, R, NT }) {
    openWindow(R('スイッチ1').id);
    check('チュートリアル：スイッチ1を開くと2へ', $('guide').textContent.includes(`2 / ${NT}`));
    $('tab-vlan').click();
    check('チュートリアル：VLANタブで3へ', $('guide').textContent.includes(`3 / ${NT}`) && winBodyEl.textContent.includes('トランク'));
    openWindow(R('営業B').id, 'comm');
    $('f-dst').value = '192.168.10.5';
    $('ping-btn').click();
    check('チュートリアル：2階の営業から ping の再生が始まる', state.busy && $('guide').textContent.includes(`3 / ${NT}`));
    $('end-btn').click();
    check('チュートリアル：再生が終わると4へ', !state.busy && $('guide').textContent.includes(`4 / ${NT}`));
    openWindow(R('スイッチ2').id, 'stp');
    check('チュートリアル：STPタブで最後の5へ', $('guide').textContent.includes(`5 / ${NT}`) && winBodyEl.textContent.includes('ルートブリッジ'));
  },
  uiFix({ R }) {
    // ケース1：席替えした経理の人のポート（スイッチ1のポート3）を VLAN 20 にする
    openWindow(R('スイッチ1').id, 'vlan');
    const fm = $('vlan-form');
    fm.querySelector('[name="port"]').value = '3';
    fm.querySelector('[name="mode"]').value = 'access';
    fm.querySelector('[name="vlan"]').value = '20';
    fm.requestSubmit();
  },
};

/* ===== 共通の事務所：1階のスイッチ1（コア）と2階のスイッチ2をトランク（ポート8）でつなぐ =====
   VLAN 10＝営業（192.168.10.0/24）、VLAN 20＝経理（192.168.20.0/24）、VLAN 99＝来客用（192.168.99.0/24）
   VLAN間はつながない（つなぐのは L3 のテーマ） */
const ACC = (v) => ({ mode: 'access', vlan: v });
const TRUNK_ALL = { mode: 'trunk', allowed: [10, 20, 99], native: 1 };
const STP_ON = { on: true, priority: 32768 };
function office({ sw1 = {}, sw2 = {}, stp1 = STP_ON, stp2 = STP_ON, extraDevices = [], extraCables = [], noGuest = false } = {}) {
  return {
    title: '1階と2階の事務所',
    devices: [
      { type: 'pc', name: '営業A', x: 40, y: 60, ip: '192.168.10.11', prefix: 24, gw: '192.168.10.1' },
      { type: 'pc', name: '経理A', x: 40, y: 250, ip: '192.168.20.11', prefix: 24, gw: '192.168.20.1' },
      { type: 'server', name: 'ファイルサーバ', x: 40, y: 440, ip: '192.168.10.5', prefix: 24, gw: '192.168.10.1', listen: [445] },
      { type: 'server', name: '会計サーバ', x: 300, y: 500, ip: '192.168.20.5', prefix: 24, gw: '192.168.20.1', listen: [443] },
      { type: 'switch', name: 'スイッチ1', x: 300, y: 250, vlan: { 1: ACC(10), 2: ACC(20), 3: ACC(10), 5: ACC(10), 6: ACC(20), 8: TRUNK_ALL, ...sw1 }, stp: stp1 },
      { type: 'switch', name: 'スイッチ2', x: 600, y: 250, vlan: { 1: ACC(10), 2: ACC(20), 3: ACC(99), 4: ACC(99), 8: TRUNK_ALL, ...sw2 }, stp: stp2 },
      { type: 'pc', name: '営業B', x: 860, y: 40, ip: '192.168.10.21', prefix: 24, gw: '192.168.10.1' },
      { type: 'pc', name: '経理B', x: 860, y: 220, ip: '192.168.20.21', prefix: 24, gw: '192.168.20.1' },
      ...(noGuest ? [] : [{ type: 'pc', name: '来客B', x: 860, y: 400, ip: '192.168.99.21', prefix: 24, gw: '192.168.99.1' }]),
      ...extraDevices,
    ],
    cables: [
      ['営業A', 1, 'スイッチ1', 1], ['経理A', 1, 'スイッチ1', 2], ['ファイルサーバ', 1, 'スイッチ1', 5], ['会計サーバ', 1, 'スイッチ1', 6],
      ['スイッチ1', 8, 'スイッチ2', 8],
      ['営業B', 1, 'スイッチ2', 1], ['経理B', 1, 'スイッチ2', 2], ...(noGuest ? [] : [['来客B', 1, 'スイッチ2', 4]]),
      ...extraCables,
    ],
  };
}
THEME.tutSample = { ...office(), title: '1階と2階の事務所（チュートリアル）' };
const SAMPLES = { office: THEME.tutSample, lan: BASE_SAMPLES.lan };

Object.assign(THEME.info, {
  home: `
    <h3>この教材について</h3>
    <p>スイッチの <strong>VLAN</strong> と <strong>スパニングツリー（STP）</strong> を、画面の中のスイッチで設定して確かめる教材です。</p>
    <ul>
      <li><strong>アクセスポート</strong>：PCやサーバをつなぐ。1つのVLANに入り、タグは付けない</li>
      <li><strong>トランクポート</strong>：スイッチ同士をつなぐ。複数のVLANを、802.1Q タグ（VLAN ID）で区別して運ぶ</li>
      <li><strong>ネイティブVLAN</strong>：トランクでタグを付けずに運ぶVLAN。両側でそろえる</li>
      <li><strong>STP</strong>：スイッチの輪（ループ）を見つけ、1か所のポートを止めて、ブロードキャストが回り続けるのを防ぐ</li>
    </ul>
    <div class="note"><strong>注意：</strong>ブラウザの中だけで動く疑似シミュレーションです。本物の通信は一切行いません。VLAN同士をつなぐ（ルーティングする）のは、L3 のテーマで扱います。</div>
    <p class="source">根拠：IEEE 802.1Q（VLAN、タグ、PVID）、IEEE 802.1D-2004 Clause 17（RSTP）<br>用語：${BOOK} 3章 データリンク（章番号は目安・未確認）</p>`,
  free: `
    <h3>自由に試す</h3>
    <ul>
      <li>サンプルを読み込み、営業B（2階）から 192.168.10.5（ファイルサーバ）へ ping を送る。スイッチの間のパケットの「中身」を開くと、802.1Q タグが見える</li>
      <li>スイッチ2の「VLAN」タブで、ポート8の許可するVLANから 20 を消すと、経理Bはどうなるか</li>
      <li>スイッチ1のポート8だけネイティブVLANを 10 にすると、どちらの向きで壊れるか</li>
    </ul>
    <div class="note"><strong>単純化：</strong>STP は全VLANで1つの木（VLANごとの木は作らない）。計算は一度に行い、実際にかかる時間は再現しません。PC・サーバはタグ付きのフレームを受け取りません。アクセスポートはタグ付きのフレームを捨てます（機種によっては、同じVLANのタグなら受け取るものもあります）。スイッチのMACアドレスは、この教材では機器の番号から決めています。ループの判定は、VLANを区別せず、スイッチ同士のケーブルの輪で決めます（スイッチの間は全VLANを通すトランクの前提）。新しく置いたスイッチの STP は「使わない」から始まります（多くの管理型スイッチは、出荷時に STP が有効です）。ポートのVLANを変えても、PCのIPアドレスはそのまま変わりません（実際は、新しいVLANのDHCPサーバから別のアドレスをもらうのがふつうです）。VLANやSTPの設定を変えると、MACアドレス表の関係する行を消します。</div>
    <p class="source">根拠：IEEE 802.1Q、IEEE 802.1D-2004 Clause 17</p>`,
  switch: INFO.switch + `
    <h3>VLAN と STP</h3>
    <p>「VLAN」タブで、ポートごとのVLAN（アクセス）や、スイッチの間で運ぶVLAN（トランク）を設定します。「STP」タブで、ルートブリッジや止めているポートが分かります。作業エリアのポート番号の横の「V10」はVLAN 10のアクセスポート、「T」はトランク、「止」はSTPで止めているポートです。</p>`,
});

/* =====================================================================
   ケース（会社・人物・出来事はすべて架空）
   ===================================================================== */
const vlanIs = (T, dev, port, v) => { const d = T.W.devices.find(x => x.name === dev); const c = portVlan(d, port); return c.mode === 'access' && c.vlan === v; };
const staff = (T, who = ['営業A', '経理A', '営業B', '経理B']) => who.map(n => n.startsWith('営業')
  ? [`${n} → ファイルサーバ（445番）`, T.tcp(n, '192.168.10.5', 445)]
  : [`${n} → 会計サーバ（443番）`, T.tcp(n, '192.168.20.5', 443)]);

const CASES = [
  {
    id: 'case1', level: 1,
    company: 'あおば会計事務所',
    title: '席替えした人だけ、会計サーバにつながらない',
    ticket: {
      from: '経理 青木さん',
      body: [
        '今日から1階の窓ぎわの席（経理C）に移りました。会計サーバにつながりません。',
        '同じ経理の経理Aさんは使えています。PCの設定は何も変えていません。',
      ],
    },
    hints: [
      '経理Cから会計サーバ（192.168.20.5）へ ping を送りましょう。ARPの要求（全員宛て）は、どのポートへ届いていますか。',
      'ARPの要求は、営業のPCやファイルサーバの方へ配られています。スイッチ1の「VLAN」タブで、経理Cがつながっているポート3のVLANを見ましょう。',
      'ポート3は VLAN 10（営業）のままでした。前にこの席を使っていたのは営業の人だったのでしょう。ポート3を VLAN 20 のアクセスポートにします。',
    ],
    scenario: office({ extraDevices: [{ type: 'pc', name: '経理C', x: 160, y: 640, ip: '192.168.20.13', prefix: 24, gw: '192.168.20.1' }], extraCables: [['経理C', 1, 'スイッチ1', 3]] }),
    culprits: ['port:スイッチ1:3'],
    checks: (T) => [['経理C → 会計サーバ（443番）', T.tcp('経理C', '192.168.20.5', 443)], ...staff(T)],
    explain: {
      cause: '経理Cがつながっているスイッチ1のポート3が、営業のVLAN 10のままでした。',
      why: 'スイッチは、受け取ったポートのVLANの中だけでフレームを配ります。経理CのARPの要求（全員宛て）はVLAN 10の機器にしか届かず、VLAN 20の会計サーバには届きません。IPアドレスやケーブルが正しくても、VLANが違えば別のネットワークです。',
      fix: 'ポート3を VLAN 20 のアクセスポートにする。',
      prevent: ['席ごとのポートとVLANの表（台帳）を作り、席替えのときに確かめる', '席替えのあとは、その人の業務のサーバに届くか確かめる'],
      exam: 'VLANはL2を分ける仕組みで、違うVLANとはルータ（L3）を通さないと通信できません。',
      refs: 'IEEE 802.1Q（VLAN、アクセスポート）',
    },
  },
  {
    id: 'case2', level: 1,
    company: 'いちょう建設',
    title: '2階の経理だけ、会計サーバにつながらない',
    ticket: {
      from: '総務 井口さん',
      body: [
        '先週、2階にスイッチを増やしてもらいました。2階の経理Bさんが会計サーバを使えません。',
        '2階の営業Bさんは、ファイルサーバを使えています。1階の人は全員使えています。',
      ],
    },
    hints: [
      '経理Bから会計サーバへ ping を送りましょう。パケットは、2階のスイッチ2からスイッチ1へ出ていますか。',
      'スイッチ2で止まっています。スイッチ2の「VLAN」タブで、スイッチ1へつながるポート8（トランク）の「許可するVLAN」を見ましょう。',
      '許可するVLANに 20 がありません（10, 99 だけ）。スイッチを足したときの設定漏れです。ポート8の許可するVLANを 10, 20, 99 にします。',
    ],
    scenario: office({ sw2: { 8: { mode: 'trunk', allowed: [10, 99], native: 1 } } }),
    culprits: ['port:スイッチ2:8'],
    checks: (T) => staff(T),
    explain: {
      cause: 'スイッチ2のトランク（ポート8）の「許可するVLAN」に、経理のVLAN 20が入っていませんでした。',
      why: 'トランクは、許可したVLANのフレームだけを運びます。営業（VLAN 10）は許可されていたので届き、経理（VLAN 20）のフレームはスイッチ2から送り出されませんでした。症状が「一部の部署だけ」のときは、トランクの許可するVLANを疑います。',
      fix: 'スイッチ2のポート8の許可するVLANに 20 を足す（10, 20, 99）。',
      prevent: ['スイッチを足したら、トランクの両側の許可するVLANを、VLANの表と照らして確かめる', '増設のあとは、部署ごとに1台ずつ通信を確かめてから作業完了とする'],
      exam: 'トランクとタグVLANは、複数のスイッチにまたがってVLANを使うための仕組みです。',
      refs: 'IEEE 802.1Q（タグ付きのフレーム、VLANのメンバー）',
    },
  },
  {
    id: 'case3', level: 2,
    company: 'うめの木デザイン',
    title: 'スイッチ交換のあと、2階の全員が1階のサーバにつながらない',
    ticket: {
      from: '代表 梅田さん',
      body: [
        '昨日、業者さんに2階のスイッチ2を新品に交換してもらいました。2階の全員が、1階のサーバにつながりません。',
        '2階の中どうし（営業Bさんと営業Cさん）は、ファイルのやり取りができます。ランプも点いています。',
      ],
    },
    hints: [
      '営業Bからファイルサーバへ ping を送りましょう。パケットはスイッチ1まで届いていますか。届いているなら、スイッチ1はそれをどう扱っていますか。',
      'パケットはスイッチ2で止まっています。スイッチ2は「VLAN 10 を送れるポートがほかにない」と記録しています。スイッチ2の「VLAN」タブで、スイッチ1へつながるポート8を見ましょう。',
      '交換したスイッチ2のポート8が、工場出荷時のまま（VLAN 1 のアクセスポート）でした。スイッチ1と同じトランク（許可 10, 20, 99、ネイティブ 1）にします。',
    ],
    scenario: office({ sw2: { 5: ACC(10), 8: ACC(1) }, extraDevices: [{ type: 'pc', name: '営業C', x: 860, y: 580, ip: '192.168.10.22', prefix: 24, gw: '192.168.10.1', listen: [445] }], extraCables: [['営業C', 1, 'スイッチ2', 5]] }),
    culprits: ['port:スイッチ2:8'],
    checks: (T) => staff(T),
    explain: {
      cause: '交換したスイッチ2の、スイッチ1へつながるポート8が、工場出荷時のまま（VLAN 1 のアクセスポート）でした。スイッチ1の側はトランクのままでした。',
      why: 'スイッチ2のポート8が VLAN 1 のアクセスポートなので、VLAN 10 や 20 のフレームは、そもそもポート8から送り出されません。1階からのタグ付きのフレームも、アクセスポートでは捨てられます。スイッチを新品に交換すると、設定は工場出荷時（全ポートが VLAN 1）に戻ります。',
      fix: 'スイッチ2のポート8を、スイッチ1と同じトランクにする（許可 10, 20, 99、ネイティブ 1）。',
      prevent: ['交換する前のスイッチの設定を保存しておき、交換したら書き戻す', 'スイッチの間のポートは、両側の設定（モード・許可するVLAN・ネイティブVLAN）を表にして見比べる'],
      exam: 'トランクは両側の設定をそろえて初めて働きます。片側だけを見ても原因は分かりません。',
      refs: 'IEEE 802.1Q（PVID、入口での選別）',
    },
  },
  {
    id: 'case4', level: 2,
    company: 'えのき製作所',
    title: '業者の作業のあと、2階の営業だけファイルサーバに届かない',
    ticket: {
      from: '営業 榎本さん',
      body: [
        '昨日、業者さんが1階のスイッチ1の設定を整理しました。それから、2階の営業Bからファイルサーバが開けません。',
        '2階の経理Bさんは会計サーバを使えています。1階の営業Aさんも使えています。',
      ],
    },
    hints: [
      '営業Bからファイルサーバへ ping を送り、スイッチの間のパケットの「中身」を見ましょう。行き（2階→1階）と帰り（1階→2階）で、タグはどう違いますか。',
      '行きはタグ（VLAN 10）付きで届いていますが、帰りはタグなしで送られ、スイッチ2で捨てられています。両方のスイッチの「VLAN」タブで、ポート8のネイティブVLANを見比べましょう。',
      'スイッチ1はネイティブVLANが 10、スイッチ2は 1 でした。食い違っています。両側を同じ値（たとえば 1）にそろえます。',
    ],
    scenario: office({ sw1: { 8: { mode: 'trunk', allowed: [10, 20, 99], native: 10 } } }),
    culprits: ['port:スイッチ1:8', 'port:スイッチ2:8'],
    checks: (T) => staff(T),
    explain: {
      cause: 'トランクのネイティブVLAN（タグを付けずに運ぶVLAN）が、スイッチ1は 10、スイッチ2は 1 と食い違っていました。',
      why: '行き：スイッチ2にとって VLAN 10 はネイティブではないので、タグ（VLAN 10）を付けて送り、スイッチ1は正しく VLAN 10 として受け取ります。帰り：スイッチ1にとって VLAN 10 はネイティブなので、タグを付けずに送ります。スイッチ2はタグのないフレームを自分のネイティブVLAN（1）として扱い、VLAN 1 は許可していないので捨てます。ARPの返事も ping の返事も、2階の営業に戻りません。経理（VLAN 20）は両側ともタグ付きなので、影響を受けませんでした。',
      fix: '両側のネイティブVLANを同じ値にそろえる。',
      prevent: ['ネイティブVLANは、使っていないVLANの番号に決めて、全部のトランクでそろえる', '設定の整理のあとは、両側のトランクの設定を見比べ、各VLANで行きと帰りの通信を確かめる'],
      exam: 'ネイティブVLANの食い違いは、別のVLANにフレームが入り込む原因になり、セキュリティの問題（VLANホッピング）にもつながります。',
      refs: 'IEEE 802.1Q（PVID、タグなしで送るVLAN）',
    },
  },
  {
    id: 'case5', level: 3,
    company: 'おおば物流',
    title: '冗長化のケーブルを足したら、フロア全体が止まった',
    ticket: {
      from: '情報システム担当 大場さん',
      body: [
        '1階と2階のスイッチの間のケーブルが1本だと、切れたときに困るので、2本目（ポート7どうし）を足しました。',
        'その直後から、1階も2階も、全員がつながらなくなりました。2本ともランプは点いています。',
      ],
    },
    hints: [
      '営業Aからファイルサーバへ ping を送りましょう。同じブロードキャストが、スイッチ1とスイッチ2の間をぐるぐる回っていませんか。',
      'スイッチ同士が2本でつながり、輪（ループ）になっています。両方のスイッチの「STP」タブを見ましょう。',
      'スイッチ2の STP が「使わない」になっていました。STP を使わないスイッチは BPDU を中継しないので、スイッチ1は輪に気づけません。スイッチ2の STP を「使う」にします（冗長化のため、ケーブルは2本とも残します）。',
    ],
    scenario: office({ sw1: { 7: TRUNK_ALL }, sw2: { 7: TRUNK_ALL }, stp2: { on: false, priority: 32768 }, extraCables: [['スイッチ1', 7, 'スイッチ2', 7]] }),
    culprits: ['stp:スイッチ2'],
    checks: (T) => [['スイッチ同士の輪（ループ）で、ブロードキャストが回り続けていない', T.noLoop()], ['冗長化のケーブルが2本ともつながっている', T.linkUp('スイッチ1', 7) && T.linkUp('スイッチ1', 8)], ...staff(T)],
    explain: {
      cause: 'スイッチの間を2本のケーブルでつないで輪（ループ）ができ、スイッチ2の STP が無効だったため、輪が切れませんでした。',
      why: 'スイッチは、ブロードキャストを受け取ったポート以外の全部に送ります。輪があると、同じブロードキャストが回り続けて増え、ネットワークが使えなくなります（ブロードキャストストーム）。STP は BPDU という連絡用のフレームをやり取りして輪を見つけ、1か所のポートを止めます。STP を使わないスイッチは BPDU を中継しないので（規格どおり）、スイッチ1だけでは輪に気づけませんでした。',
      fix: 'スイッチ2の STP を有効にする。ケーブルは2本とも残し、片方が切れたら、止めていたポートが使われる。',
      prevent: ['ネットワークの全部のスイッチで STP を有効にし、ルートブリッジにするスイッチ（コア）の優先度を小さくしておく', '冗長化の配線を足すときは、STP の設定を先に確かめ、作業後に「STP」タブで止めたポートを確かめる'],
      exam: 'STP のルートブリッジの選び方（ブリッジIDの小さいもの）と、ポートの役割は定番の問題です。',
      refs: 'IEEE 802.1D-2004 Clause 17（RSTP）、IEEE 802.1Q（BPDU の宛先は中継しない予約アドレス。節番号は未確認）',
    },
  },
  {
    id: 'case6', level: 3,
    company: 'かしわ商事',
    title: '来客用の席から、社内のファイルサーバが見える',
    ticket: {
      from: '監査 柏木さん',
      body: [
        '社内の点検で、2階の来客用の席（来客A）のPCから、社内のファイルサーバ（192.168.10.5）にアクセスできることが分かりました。',
        'もう1つの来客用の席（来客B）からはアクセスできません。社内の人の仕事は止めずに直してください。',
      ],
    },
    hints: [
      '来客Aからファイルサーバへ ping を送りましょう。届いてしまうはずです。来客Aは、社内（営業）のネットワークのアドレス 192.168.10.60 を使っています。',
      'スイッチ2の「VLAN」タブで、来客Aのポート3と、来客Bのポート4を見比べましょう。',
      'ポート3が社内の VLAN 10 のままでした。来客用の VLAN 99 のアクセスポートにします（ポートを止めるのではなく、来客用として使えるようにします）。',
    ],
    scenario: office({ sw2: { 3: ACC(10) }, extraDevices: [{ type: 'pc', name: '来客A', x: 860, y: 580, ip: '192.168.10.60', prefix: 24, gw: '192.168.10.1' }], extraCables: [['来客A', 1, 'スイッチ2', 3]] }),
    culprits: ['port:スイッチ2:3'],
    checks: (T) => [['来客Aから社内のファイルサーバに届かない', !T.ping('来客A', '192.168.10.5')], ['来客Aの席のポートが、来客用の VLAN 99', vlanIs(T, 'スイッチ2', 3, 99) && T.linkUp('スイッチ2', 3)], ...staff(T)],
    explain: {
      cause: '2階の来客Aの席のポート（スイッチ2のポート3）が、社内の VLAN 10 のままでした。',
      why: 'VLANは、どのポートがどのネットワークに入るかを決めます。来客用の席のポートが社内のVLANに入っていると、来客のPCは社内のPCと同じネットワークにいることになり、ファイルサーバに直接アクセスできます。持ち込みのPCがウイルスに感染していれば、社内に広がるおそれもあります。',
      fix: 'ポート3を来客用の VLAN 99 のアクセスポートにする。',
      prevent: ['来客用・社内用のポートを台帳で管理し、定期的に設定と照らし合わせる', 'IEEE 802.1X（ポートごとの認証）で、社内の機器だけが社内のVLANに入れるようにする'],
      exam: 'ネットワークの分離（セグメンテーション）は、マルウェアの横展開を防ぐ基本の対策です。',
      refs: 'IEEE 802.1Q（VLAN）、IEEE 802.1X（ポートごとの認証）',
    },
  },
];

const TUT_STEPS = [
  { text: '作業エリアの <strong>スイッチ1</strong>（1階）をダブルクリックして、設定ウィンドウを開きましょう。',
    target: () => canvas.querySelector(`.device[data-id="${byName('スイッチ1')?.id}"]`),
    done: () => state.win?.devId === byName('スイッチ1')?.id },
  { text: '設定ウィンドウの <strong>「VLAN」</strong> タブを押しましょう。ポートごとに、どのVLANに入っているかが分かります。',
    target: () => $('tab-vlan'), done: () => state.win?.devId === byName('スイッチ1')?.id && state.win.tab === 'vlan' },
  { text: 'ポート1・3・5は VLAN 10（営業）、ポート2・6は VLAN 20（経理）、ポート8はスイッチ2への <strong>トランク</strong> です。次は2階の <strong>営業B</strong> をダブルクリックし、「通信を試す」で宛先を <strong>192.168.10.5</strong>（ファイルサーバ）にして <strong>「ping を送る」</strong> を押し、最後まで再生しましょう。',
    target: () => $('ping-btn') || canvas.querySelector(`.device[data-id="${byName('営業B')?.id}"]`),
    done: () => !!state.tut?.sawBusy && !state.busy },
  { text: '届きました。スイッチの間を通ったパケットを「記録」から開くと、<strong>802.1Q タグ（VLAN ID 10）</strong> が付いているのが分かります。最後に、<strong>スイッチ2</strong> をダブルクリックして <strong>「STP」</strong> タブを開きましょう。',
    target: () => canvas.querySelector(`.device[data-id="${byName('スイッチ2')?.id}"]`),
    done: () => state.win?.devId === byName('スイッチ2')?.id && state.win.tab === 'stp' },
  { text: 'チュートリアルはここまでです。今はスイッチの間が1本なので、止めているポートはありません。トラブルのときは、<strong>自分のポートのVLAN → トランク（両側）→ 相手のポート</strong> の順に見ていきます。次は <strong>ケース</strong> に挑戦してみましょう。',
    target: () => null, done: () => false, last: true },
];

/* =====================================================================
   テーマの自動テスト
   ===================================================================== */
/* =====================================================================
   VLAN の確かめ用：1階のスイッチ1（コア）と2階のスイッチ2をトランク（ポート8）でつなぐ
   VLAN 10＝営業（192.168.10.0/24）、VLAN 20＝経理（192.168.20.0/24）
   ===================================================================== */
const TRUNK = { mode: 'trunk', allowed: [10, 20], native: 1 };
const VLAN_SAMPLE = {
  title: 'VLANの確かめ用',
  devices: [
    { type: 'pc', name: '営業A', x: 40, y: 60, ip: '192.168.10.11', prefix: 24, gw: '192.168.10.1' },
    { type: 'pc', name: '経理A', x: 40, y: 260, ip: '192.168.20.11', prefix: 24, gw: '192.168.20.1' },
    { type: 'server', name: '営業サーバ', x: 40, y: 460, ip: '192.168.10.5', prefix: 24, gw: '192.168.10.1', listen: [445] },
    { type: 'server', name: '会計サーバ', x: 300, y: 520, ip: '192.168.20.5', prefix: 24, gw: '192.168.20.1', listen: [443] },
    { type: 'switch', name: 'スイッチ1', x: 300, y: 260, vlan: { 1: ACC(10), 2: ACC(20), 5: ACC(10), 6: ACC(20), 8: TRUNK } },
    { type: 'switch', name: 'スイッチ2', x: 600, y: 260, vlan: { 1: ACC(10), 2: ACC(20), 8: TRUNK } },
    { type: 'pc', name: '営業B', x: 860, y: 160, ip: '192.168.10.21', prefix: 24, gw: '192.168.10.1' },
    { type: 'pc', name: '経理B', x: 860, y: 380, ip: '192.168.20.21', prefix: 24, gw: '192.168.20.1' },
  ],
  cables: [
    ['営業A', 1, 'スイッチ1', 1], ['経理A', 1, 'スイッチ1', 2], ['営業サーバ', 1, 'スイッチ1', 5], ['会計サーバ', 1, 'スイッチ1', 6],
    ['スイッチ1', 8, 'スイッチ2', 8],
    ['営業B', 1, 'スイッチ2', 1], ['経理B', 1, 'スイッチ2', 2],
  ],
};

function vlanTests({ check, sim, has, R }) {
  const reset = () => { state.view = 'free'; state.caseId = null; loadScenario(VLAN_SAMPLE, true); };
  const ping = (from, ip) => sim(from, { kind: 'ping', dst: ip });
  const V = (dev, port, cfg) => { const d = R(dev); d.vlan = { ...(d.vlan || {}), [port]: cfg }; };
  const trunkFrames = (r) => r.hops.filter(h => h.from === R('スイッチ1').id && h.to === R('スイッチ2').id || h.from === R('スイッチ2').id && h.to === R('スイッチ1').id);
  reset();
  check('VLAN：設定のないポートは VLAN 1 のアクセスポート', JSON.stringify(portVlan(R('スイッチ1'), 3)) === JSON.stringify({ mode: 'access', vlan: 1 }));
  check('VLAN：シナリオの設定を読み込む', portVlan(R('スイッチ1'), 8).mode === 'trunk' && portVlan(R('スイッチ1'), 1).vlan === 10);
  let r = ping('営業A', '192.168.10.5');
  check('VLAN：同じスイッチ・同じVLANには届く', r.result.ok);
  r = ping('営業B', '192.168.10.5');
  check('VLAN：トランクを通って、別のスイッチの同じVLANに届く', r.result.ok);
  check('VLAN：トランクの上では VLAN 10 のタグが付く', trunkFrames(r).length > 0 && trunkFrames(r).every(h => h.frame.tag === 10), JSON.stringify(trunkFrames(r).map(h => h.frame.tag)));
  check('VLAN：アクセスポートから出るフレームにはタグがない', r.hops.filter(h => h.to === R('営業サーバ').id).every(h => !h.frame.tag));
  { const keys = r.effects.filter(e => e.kind === 'mac' && e.devId === R('スイッチ1').id).map(e => e.key);
    check('VLAN：MACアドレス表はVLANごと（キーが「VLAN|MAC」）', keys.length > 0 && keys.every(k => k.startsWith('10|')), keys.join(' ')); }
  check('VLAN：macKey と macSplit', macKey(20, '02:00:00:00:00:01') === '20|02:00:00:00:00:01' && macSplit('20|02:00:00:00:00:01').vlan === 20 && macSplit('20|02:00:00:00:00:01').mac === '02:00:00:00:00:01');
  r = ping('経理B', '192.168.20.5');
  check('VLAN：経理（VLAN 20）もトランクを通って届く', r.result.ok && trunkFrames(r).every(h => h.frame.tag === 20));
  check('VLAN：営業のブロードキャストは経理のポートへ出ない', !ping('営業A', '192.168.10.5').hops.some(h => h.to === R('経理A').id || h.to === R('会計サーバ').id));
  // 経理のPCを営業のVLANのポートにつなぐと、同じスイッチでも会計サーバに届かない
  V('スイッチ1', 2, ACC(10));
  r = ping('経理A', '192.168.20.5');
  check('VLAN：違うVLANのポートでは、同じスイッチでも届かない', !r.result.ok && !r.hops.some(h => h.to === R('会計サーバ').id));
  reset();
  // ネイティブVLAN（タグなしで送るVLAN）
  V('スイッチ1', 8, { mode: 'trunk', allowed: [10, 20], native: 10 });
  V('スイッチ2', 8, { mode: 'trunk', allowed: [10, 20], native: 10 });
  r = ping('営業B', '192.168.10.5');
  check('VLAN：ネイティブVLANはタグなしで運ばれる', r.result.ok && trunkFrames(r).every(h => !h.frame.tag));
  // ネイティブVLANの食い違い：スイッチ1=10、スイッチ2=1 → 行きはタグ10で届き、帰りはタグなしでスイッチ2に VLAN 1 として入り捨てられる
  V('スイッチ2', 8, { mode: 'trunk', allowed: [10, 20], native: 1 });
  r = ping('営業B', '192.168.10.5');
  const up = r.hops.filter(h => h.from === R('スイッチ2').id && h.to === R('スイッチ1').id);
  const down = r.hops.filter(h => h.from === R('スイッチ1').id && h.to === R('スイッチ2').id);
  check('VLAN：ネイティブの食い違い → 2階の営業は届かない', !r.result.ok);
  check('VLAN：ネイティブの食い違い → 行きはタグ10で届き、帰りはタグなし', up.length > 0 && up.every(h => h.frame.tag === 10) && down.length > 0 && down.every(h => !h.frame.tag), JSON.stringify([up.map(h => h.frame.tag), down.map(h => h.frame.tag)]));
  check('VLAN：ネイティブの食い違い → 帰りは許可していないVLAN 1 として捨てる', has(r, '許可していない'));
  check('VLAN：ネイティブの食い違いでも経理（タグ付き）は届く', ping('経理B', '192.168.20.5').result.ok);
  reset();
  // 片側だけアクセスポート（スイッチ2のポート8が VLAN 1 のアクセス、スイッチ1はトランク native 1）
  V('スイッチ2', 8, ACC(1));
  check('VLAN：片側が工場出荷時のアクセスポート → 2階の営業も経理も届かない', !ping('営業B', '192.168.10.5').result.ok && !ping('経理B', '192.168.20.5').result.ok);
  check('VLAN：アクセスポートはタグ付きのフレームを捨てる', has(ping('営業A', '192.168.10.21'), 'タグ'));
  reset();
  // 許可するVLANから 20 を抜く
  V('スイッチ1', 8, { mode: 'trunk', allowed: [10], native: 1 });
  check('VLAN：許可していないVLAN（20）はトランクを通らない', !ping('経理B', '192.168.20.5').result.ok && ping('営業B', '192.168.10.5').result.ok);
  reset();
  // 両側ともアクセス10 → 営業は届き、経理は届かない
  V('スイッチ1', 8, ACC(10)); V('スイッチ2', 8, ACC(10));
  check('VLAN：両側アクセス10 → 営業だけ通る（タグなし）', ping('営業B', '192.168.10.5').result.ok && !ping('経理B', '192.168.20.5').result.ok);
  reset();
  // PCがトランクにつながっている：タグ付きは受け取らない
  V('スイッチ2', 1, { mode: 'trunk', allowed: [10, 20], native: 99 });
  check('VLAN：PCはタグ付きのフレームを受け取らない', !ping('営業B', '192.168.10.5').result.ok);
  reset();
}

// STP の確かめ用：スイッチA・B を2本でつなぐ（輪）。スイッチC を足すと三角形
const STP_SAMPLE = {
  title: 'STPの確かめ用',
  devices: [
    { type: 'pc', name: 'PC1', x: 40, y: 240, ip: '192.168.1.11', prefix: 24, gw: '' },
    { type: 'switch', name: 'スイッチA', x: 300, y: 240, stp: STP_ON },
    { type: 'switch', name: 'スイッチB', x: 600, y: 240, stp: STP_ON },
    { type: 'pc', name: 'PC2', x: 860, y: 240, ip: '192.168.1.12', prefix: 24, gw: '' },
  ],
  cables: [['PC1', 1, 'スイッチA', 1], ['スイッチA', 7, 'スイッチB', 7], ['スイッチA', 8, 'スイッチB', 8], ['PC2', 1, 'スイッチB', 1]],
};
const STP_TRIANGLE = {
  title: 'STPの三角形',
  devices: [
    { type: 'pc', name: 'PC1', x: 40, y: 100, ip: '192.168.1.11', prefix: 24, gw: '' },
    { type: 'switch', name: 'スイッチA', x: 300, y: 100, stp: STP_ON },
    { type: 'switch', name: 'スイッチB', x: 600, y: 100, stp: STP_ON },
    { type: 'switch', name: 'スイッチC', x: 450, y: 400, stp: { on: true, priority: 4096 } },
    { type: 'pc', name: 'PC2', x: 860, y: 100, ip: '192.168.1.12', prefix: 24, gw: '' },
  ],
  cables: [['PC1', 1, 'スイッチA', 1], ['スイッチA', 7, 'スイッチB', 7], ['スイッチA', 8, 'スイッチC', 8], ['スイッチB', 8, 'スイッチC', 7], ['PC2', 1, 'スイッチB', 1]],
};

function stpTests({ check, sim, has, R }) {
  const ping = (from, ip) => sim(from, { kind: 'ping', dst: ip });
  const alts = () => { const s = stpState(state); return Object.entries(s).flatMap(([id, v]) => Object.entries(v.roles).filter(([, r]) => r === 'alternate').map(([p]) => ({ dev: byId(Number(id)).name, port: Number(p) }))); };
  state.view = 'free'; state.caseId = null;
  loadScenario({ ...STP_SAMPLE, cables: [STP_SAMPLE.cables[0], STP_SAMPLE.cables[1], STP_SAMPLE.cables[3]] }, true);
  check('STP：輪がなければ止めるポートはない', alts().length === 0);
  loadScenario(STP_SAMPLE, true);
  const s = stpState(state);
  check('STP：ブリッジIDは「優先度＋MACアドレス」', /^32768 \/ ([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(bridgeIdText(s[R('スイッチA').id].bridgeId)), bridgeIdText(s[R('スイッチA').id].bridgeId));
  check('STP：2台を2本でつなぐと、止めるポートはちょうど1つ', alts().length === 1, JSON.stringify(alts()));
  check('STP：ルートブリッジは2台で同じ', s[R('スイッチA').id].rootId === s[R('スイッチB').id].rootId);
  check('STP：ルートブリッジの全ポートは指定ポート', Object.values(s[R('スイッチA').id].rootId === s[R('スイッチA').id].bridgeId ? s[R('スイッチA').id].roles : s[R('スイッチB').id].roles).every(r => r === 'designated'));
  check('STP：止めたポートのケーブルもリンクはつながっている', linkUpIn(state, R('スイッチA').id, 7) && linkUpIn(state, R('スイッチA').id, 8));
  let r = ping('PC1', '192.168.1.12');
  check('STP：輪があっても ping が届き、ストームにならない', r.result.ok && !r.storm);
  check('STP：ループの判定は「なし」', !hasSwitchLoop(state));
  const a = alts()[0];
  check('STP：止めたポートでは MACアドレスを覚えない', !r.effects.some(e => e.kind === 'mac' && e.devId === R(a.dev).id && e.value === a.port));
  check('STP：止めたポートは stpBlocked で分かる', stpBlocked(state, R(a.dev).id, a.port) && !stpBlocked(state, R(a.dev).id, a.port === 7 ? 8 : 7));
  // 片側の STP を無効にすると、BPDU を中継しないので輪は止まらない
  R('スイッチB').stp = { on: false, priority: 32768 };
  check('STP：片側が無効 → 止めるポートはない', alts().length === 0);
  r = ping('PC1', '192.168.1.12');
  check('STP：片側が無効 → ブロードキャストストーム', r.storm);
  check('STP：片側が無効 → ループの判定は「あり」', hasSwitchLoop(state));
  // 三角形：優先度 4096 のスイッチC がルート。ルートから遠い A-B の間で片側が止まる
  loadScenario(STP_TRIANGLE, true);
  const t = stpState(state);
  check('STP：優先度の小さいスイッチC がルートブリッジ', [R('スイッチA'), R('スイッチB'), R('スイッチC')].every(d => t[d.id].rootId === t[R('スイッチC').id].bridgeId));
  check('STP：ルートポートはルートへ向かうポート', t[R('スイッチA').id].roles[8] === 'root' && t[R('スイッチB').id].roles[8] === 'root');
  const ta = alts();
  check('STP：三角形では A-B の間の片側だけ止める', ta.length === 1 && ['スイッチA', 'スイッチB'].includes(ta[0].dev) && ta[0].port === 7, JSON.stringify(ta));
  check('STP：三角形でも ping が届く', ping('PC1', '192.168.1.12').result.ok);
  R('スイッチA').stp = { on: true, priority: 0 };
  check('STP：優先度を変えるとルートが変わる', stpState(state)[R('スイッチB').id].rootId === stpState(state)[R('スイッチA').id].bridgeId);
}

// VLAN・STP の画面
function vlanUiTests({ check, sim, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(VLAN_SAMPLE, true);
  const sw = R('スイッチ1');
  openWindow(sw.id, 'vlan');
  check('VLANタブ：タブがある', !!$('tab-vlan') && !!$('tab-stp'));
  const rows = winBodyEl.querySelectorAll('.vlan-tbl tbody tr');
  check('VLANタブ：8ポートの表', rows.length === 8);
  check('VLANタブ：モード・VLAN・ネイティブの列', winBodyEl.textContent.includes('アクセス') && winBodyEl.textContent.includes('トランク') && winBodyEl.textContent.includes('ネイティブVLAN') && winBodyEl.textContent.includes('PVID'));
  const fm = () => $('vlan-form');
  const submit = (v) => { const f = fm(); for (const [k, x] of Object.entries(v)) f.querySelector(`[name="${k}"]`).value = x; f.requestSubmit(); };
  submit({ port: '2', mode: 'access', vlan: '10', allowed: '', native: '1' });
  check('VLANタブ：アクセスのVLANを変えられる', portVlan(sw, 2).vlan === 10);
  submit({ port: '3', mode: 'trunk', vlan: '1', allowed: '10, 20', native: '1' });
  check('VLANタブ：トランクにできる（許可は「10, 20」と書ける）', portVlan(sw, 3).mode === 'trunk' && portVlan(sw, 3).allowed.join() === '10,20');
  check('VLANタブ：ネイティブが許可に入っていないと注意', winBodyEl.textContent.includes('ネイティブVLAN') && /許可するVLANに入っていない/.test(winBodyEl.textContent));
  const before = JSON.stringify(sw.vlan);
  for (const bad of [{ port: '4', mode: 'access', vlan: '0' }, { port: '4', mode: 'access', vlan: '4095' }, { port: '4', mode: 'access', vlan: 'abc' }, { port: '4', mode: 'trunk', vlan: '1', allowed: '', native: '1' }, { port: '4', mode: 'trunk', vlan: '1', allowed: '10,x', native: '1' }]) {
    submit({ allowed: '', native: '1', ...bad });
    check(`VLANタブ：不正な値（${JSON.stringify(bad)}）は変えずに理由を出す`, JSON.stringify(sw.vlan) === before && state.msg?.kind === 'err');
  }
  closeWindow();
  // 作業エリアのポートの印
  renderCables();
  const labels = [...wires.querySelectorAll('.port-label')].map(t => t.textContent);
  check('作業エリア：アクセスは V10、トランクは T', labels.some(s => s.includes('V10')) && labels.some(s => /T$/.test(s)), labels.join(' '));
  // MACアドレス表の VLAN の列
  sw.macTable = { [macKey(10, '02:00:00:00:00:01')]: 1 };
  openWindow(sw.id, 'mac');
  check('MACアドレス表：VLANの列がある', winBodyEl.querySelector('.tbl th')?.textContent === 'VLAN' && winBodyEl.textContent.includes('02:00:00:00:00:01'));
  closeWindow();
  // フレームの中身の 802.1Q タグ
  const r = sim('営業B', { kind: 'ping', dst: '192.168.10.5' });
  const tagged = r.logs.find(l => l.frame && l.frame.tag === 10);
  state.selected = { kind: 'frame', frame: tagged.frame, text: tagged.text };
  check('フレームの中身：802.1Q タグと VLAN ID', framePanel(tagged.frame).includes('802.1Q') && framePanel(tagged.frame).includes('VLAN ID') && framePanel(tagged.frame).includes('0x8100'));
  const plain = r.logs.find(l => l.frame && !l.frame.tag);
  check('フレームの中身：タグなしでは出ない', !framePanel(plain.frame).includes('802.1Q'));
  state.selected = null;
  // STP タブ
  loadScenario(STP_SAMPLE, true);
  openWindow(R('スイッチA').id, 'stp');
  check('STPタブ：ルートブリッジとポートの役割の表', winBodyEl.textContent.includes('ルートブリッジ') && winBodyEl.querySelectorAll('.stp-tbl tbody tr').length >= 3);
  const sf = $('stp-form');
  sf.querySelector('[name="priority"]').value = '4096';
  sf.requestSubmit();
  check('STPタブ：優先度を変えるとルートになる', stpState(state)[R('スイッチA').id].rootId === stpState(state)[R('スイッチA').id].bridgeId && winBodyEl.textContent.includes('このスイッチがルートブリッジ'));
  closeWindow();
  renderCables();
  check('作業エリア：止めたポートに「止」', [...wires.querySelectorAll('.port-label')].some(t => t.textContent.includes('止')));
  // ケースの中では、VLAN・STP の設定変更が余計な作業になる
  startCase(CASES[0].id);
  physAction('vlan', 'port:だれか:3', () => {});
  physAction('stp', 'stp:だれか', () => {});
  check('余計な作業：VLAN と STP の変更も数える', state.caseRun.extra === 2);
  state.view = 'free'; state.caseId = null;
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
  vlanTests({ check, sim, has, R });
  stpTests({ check, sim, has, R });
  vlanUiTests({ check, sim, R });
  sviTests({ check, sim, R });
  sviUiTests({ check, sim, R, loadCase });
  vpnTests({ check, sim, R });
  raTests({ check, sim, R });
  const V = (dev, port, cfg) => { const d = R(dev); d.vlan = { ...(d.vlan || {}), [port]: cfg }; };
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);
  check('チュートリアルの配置：営業B → ファイルサーバ', sim('営業B', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  check('チュートリアルの配置：経理B → 会計サーバ', sim('経理B', { kind: 'ping', dst: '192.168.20.5' }).result.ok);
  check('チュートリアルの配置：営業から経理のサーバには届かない', !sim('営業A', { kind: 'ping', dst: '192.168.20.5' }).result.ok);

  loadCase('case1');
  check('ケース1 直す前は不合格', !caseOk('case1'));
  V('スイッチ1', 3, ACC(99));
  check('ケース1 VLAN 99 にしても不合格', !caseOk('case1'));
  V('スイッチ1', 3, ACC(20));
  check('ケース1 ポート3を VLAN 20 にすると合格', caseOk('case1'));

  loadCase('case2');
  check('ケース2 直す前は不合格（営業Bは使える）', !caseOk('case2') && sim('営業B', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  V('スイッチ1', 8, { mode: 'trunk', allowed: [20], native: 1 });
  check('ケース2 スイッチ1側をいじっても不合格', !caseOk('case2'));
  loadCase('case2');
  V('スイッチ2', 8, TRUNK_ALL);
  check('ケース2 スイッチ2の許可に 20 を足すと合格', caseOk('case2'));

  loadCase('case3');
  check('ケース3 直す前は不合格（2階の全員）', !caseOk('case3') && !sim('営業B', { kind: 'ping', dst: '192.168.10.5' }).result.ok && !sim('経理B', { kind: 'ping', dst: '192.168.20.5' }).result.ok);
  V('スイッチ1', 8, ACC(10)); V('スイッチ2', 8, ACC(10));
  check('ケース3 両側をアクセス10にしても経理が届かず不合格', !caseOk('case3'));
  loadCase('case3');
  V('スイッチ1', 8, ACC(1));
  check('ケース3 スイッチ1側をアクセスにしても不合格', !caseOk('case3'));
  loadCase('case3');
  V('スイッチ2', 8, TRUNK_ALL);
  check('ケース3 スイッチ2をトランクにすると合格', caseOk('case3'));

  loadCase('case4');
  check('ケース4 直す前は不合格（経理Bは使える）', !caseOk('case4') && sim('経理B', { kind: 'ping', dst: '192.168.20.5' }).result.ok);
  V('スイッチ2', 8, { mode: 'trunk', allowed: [10, 20, 99], native: 20 });
  check('ケース4 スイッチ2を別の値（20）にしても不合格', !caseOk('case4'));
  loadCase('case4');
  V('スイッチ1', 8, TRUNK_ALL);
  check('ケース4 スイッチ1をネイティブ1にそろえると合格', caseOk('case4'));
  loadCase('case4');
  V('スイッチ2', 8, { mode: 'trunk', allowed: [10, 20, 99], native: 10 });
  check('ケース4 両側を10にそろえても合格', caseOk('case4'));

  loadCase('case5');
  check('ケース5 直す前は不合格（ストーム）', !caseOk('case5') && sim('営業A', { kind: 'ping', dst: '192.168.10.5' }).storm);
  state.cables = state.cables.filter(c => c !== cableAt(R('スイッチ1').id, 7));
  check('ケース5 ケーブルを抜くと冗長化がなく不合格', !caseOk('case5'));
  loadCase('case5');
  R('スイッチ1').stp = { on: false, priority: 32768 };
  check('ケース5 スイッチ1のSTPを切っても不合格', !caseOk('case5'));
  loadCase('case5');
  R('スイッチ2').stp = { on: true, priority: 32768 };
  check('ケース5 スイッチ2のSTPを有効にすると合格', caseOk('case5'));

  loadCase('case6');
  check('ケース6 直す前は不合格（来客Aから届く）', !caseOk('case6') && sim('来客A', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  R('スイッチ2').down = [3];
  check('ケース6 ポートを無効にしても不合格', !caseOk('case6'));
  loadCase('case6');
  V('スイッチ2', 3, ACC(20));
  check('ケース6 VLAN 20 にしても不合格', !caseOk('case6'));
  loadCase('case6');
  V('スイッチ2', 3, ACC(99));
  check('ケース6 VLAN 99 にすると合格', caseOk('case6'));
  // ---- レビューの指摘：古いMACアドレス表で、VLANの違うポートや止めたポートへ送らない ----
  loadCase('case6');
  { const g = R('来客A').ifaces[0].mac;
    R('スイッチ2').macTable[macKey(10, g)] = 3; R('スイッチ1').macTable[macKey(10, g)] = 8;
    R('ファイルサーバ').arp['192.168.10.60'] = { mac: g, port: 1 };
    V('スイッチ2', 3, ACC(99));
    const r = sim('ファイルサーバ', { kind: 'ping', dst: '192.168.10.60' }, false);
    check('古い表：VLANを変えたポートへは、前のVLANのフレームを送らない', !r.hops.some(h => h.to === R('来客A').id)); }
  state.view = 'free'; state.caseId = null;
  loadScenario(STP_SAMPLE, true);
  { const st = stpState(state);
    const [id, v] = Object.entries(st).find(([, x]) => Object.values(x.roles).includes('alternate'));
    const port = Number(Object.entries(v.roles).find(([, r]) => r === 'alternate')[0]), dev = byId(Number(id));
    const far = dev.name === 'スイッチA' ? 'PC2' : 'PC1', near = dev.name === 'スイッチA' ? 'PC1' : 'PC2';
    dev.macTable[macKey(1, R(far).ifaces[0].mac)] = port;
    R(near).arp[R(far).ifaces[0].ip] = { mac: R(far).ifaces[0].mac, port: 1 };
    const r = sim(near, { kind: 'ping', dst: R(far).ifaces[0].ip }, false);
    check('古い表：STPで止めたポートへは送らない', !r.logs.some(l => l.devId === dev.id && l.text.includes(`ポート${port}だけへ`)) && r.result.ok); }
  // 設定を変えると、表を消す（実際のスイッチも、VLANの変更やトポロジの変化で表を消す）
  loadScenario(VLAN_SAMPLE, true);
  R('スイッチ1').macTable = { [macKey(10, '02:00:00:00:00:aa')]: 3, [macKey(10, '02:00:00:00:00:bb')]: 1 };
  openWindow(R('スイッチ1').id, 'vlan');
  { const f = $('vlan-form'); f.querySelector('[name="port"]').value = '3'; f.querySelector('[name="mode"]').value = 'access'; f.querySelector('[name="vlan"]').value = '20'; f.requestSubmit(); }
  check('VLANを変えたポートで覚えていたMACアドレスは消える', !Object.values(R('スイッチ1').macTable).includes(3) && Object.values(R('スイッチ1').macTable).includes(1));
  R('スイッチ2').macTable = { [macKey(10, '02:00:00:00:00:cc')]: 1 };
  openWindow(R('スイッチ1').id, 'stp');
  $('stp-form').requestSubmit();
  check('STPの設定を変えると、全部のスイッチの表を消す', Object.keys(R('スイッチ1').macTable).length === 0 && Object.keys(R('スイッチ2').macTable).length === 0);
  closeWindow();
  // ---- レビューの指摘：画面の説明の正確さ ----
  check('ケース3のヒント2は「スイッチ2で止まる」と書く', CASES[2].hints[1].includes('スイッチ2') && !CASES[2].hints[1].includes('スイッチ1はタグのないフレーム'));
  check('ケース6にDHCPの話を書かない（このテーマにDHCPはない）', !JSON.stringify(CASES[5]).includes('DHCP') && !JSON.stringify(REPORTS.case6).includes('DHCP'));
  state.selected = null;
  check('ケース3：2階の中どうしで通じる相手がいる', CASES[2].scenario.devices.filter(d => d.type === 'pc' && d.ip?.startsWith('192.168.10.') && d.x >= 800).length >= 2);
  state.view = 'free'; state.caseId = null;
  state.view = 'free'; state.caseId = null;
}

/*@@REPORTS@@*/
// ===== 報告書のデータ（ケースごと）。各問いの最初の選択肢が正解。再発防止は、最初の2つが正解（技術・運用ルール）。画面では並べ替えて出す =====
const REPORT_SALT = 10;
const REPORTS = {
  case1: {
    exam: 'VLANの基本：VLANが違えば、同じスイッチにつながっていても別のネットワーク。ポートごとにVLANを決める',
    ref: 'IEEE 802.1Q（VLAN、アクセスポート）',
    cause: [
      ['経理Cの席のポート（スイッチ1のポート3）が、営業の VLAN 10 のままだった', '正しい。前にこの席を使っていたのは営業の人でした。'],
      ['経理CのPCのIPアドレスが間違っていた', '違う。192.168.20.13 は経理のネットワークの正しいアドレスでした。'],
      ['会計サーバが止まっていた', '違う。経理Aは会計サーバを使えていました。'],
      ['スイッチ1とスイッチ2の間のトランクの設定が間違っていた', '違う。経理Cも会計サーバも1階のスイッチ1につながっていて、トランクは通りません。'],
    ],
    mech: [
      ['スイッチはポートのVLANの中だけでフレームを配るので、経理CのARPの要求は VLAN 10 の機器にしか届かず、会計サーバは返事をできなかった', '正しい。IPアドレスが正しくても、VLANが違えば届きません。'],
      ['同じスイッチにつながっていれば、VLANに関係なく必ず通信できる', '違う。VLANが違えば、同じスイッチでも別のネットワークです。'],
      ['VLANが違うと、ケーブルのランプが消える', '違う。リンクはつながっていてランプも点きます。分かれているのはフレームの配り先です。'],
      ['スイッチがMACアドレス表を消してしまったため', '違う。表が空でも、同じVLANならフラッディングで届きます。'],
    ],
    prevent: [
      ['tech', '席ごとのポートとVLANを、スイッチの設定と台帳で一致させ、空いた席のポートは使う部署が決まるまで無効にしておく', '正しい。席替えのときに、どのポートを直せばよいかすぐ分かります。'],
      ['rule', '席替えの申請に「部署」を書いてもらい、情シスがポートのVLANを確かめてから席を使ってもらう手順にする', '正しい。つながらない状態で業務を始めることがなくなります。'],
      ['tech', '全部のポートを同じVLANにする', '違う。部署を分けた意味がなくなり、セキュリティも下がります。'],
      ['tech', '経理CのIPアドレスを営業のネットワークのものに変える', '違う。経理のサーバには届かず、営業のネットワークに入ってしまいます。'],
      ['rule', 'つながらないときは、利用者がスイッチの別のポートに挿し直してよいことにする', '違う。どのVLANに入るか分からなくなり、トラブルとセキュリティの原因になります。'],
      ['rule', '席替えは年に1回だけにする', '違う。原因の確かめ方は変わらず、業務の都合にも合いません。'],
    ],
  },
  case2: {
    exam: 'トランク：複数のスイッチにまたがるVLANは、トランクの「許可するVLAN」に入れたものだけが運ばれる',
    ref: 'IEEE 802.1Q（タグ付きのフレーム、VLANのメンバー）',
    cause: [
      ['スイッチ2のトランク（ポート8）の許可するVLANに、経理の VLAN 20 が入っていなかった', '正しい。許可するVLANが 10, 99 だけでした。'],
      ['経理BのPCのポートが VLAN 10 になっていた', '違う。経理Bのポート2は VLAN 20 で正しく、2階の中まではフレームが届いていました。'],
      ['会計サーバが2階からの通信を拒否していた', '違う。会計サーバまでフレームが届いていませんでした。'],
      ['スイッチ1とスイッチ2の間のケーブルが壊れていた', '違う。営業（VLAN 10）は同じケーブルを通って届いていました。'],
    ],
    mech: [
      ['トランクは許可したVLANのフレームだけを送るので、VLAN 20 のフレームはスイッチ2から送り出されず、営業の VLAN 10 だけが通った', '正しい。「一部の部署だけ」のときは、トランクの許可するVLANを疑います。'],
      ['トランクは、どのVLANでも自動で運ぶ', '違う。運ぶVLANは許可するVLANで決まります。'],
      ['許可していないVLANのフレームは、タグなしで送られる', '違う。許可していないVLANのフレームは送られません。'],
      ['VLAN 20 のフレームは、ネイティブVLANとして運ばれた', '違う。ネイティブVLANは 1 で、VLAN 20 のフレームは送られていません。'],
    ],
    prevent: [
      ['tech', 'スイッチを足したら、トランクの両側の許可するVLANを、VLANの表と照らして確かめる', '正しい。設定漏れにすぐ気づけます。'],
      ['rule', '増設のあとは、部署ごとに1台ずつ通信を確かめてから作業完了とする手順にする', '正しい。今回のように一部の部署だけの問題を見逃しません。'],
      ['tech', '経理のPCを全部1階に移す', '違う。原因が残ったままで、業務の都合にも合いません。'],
      ['tech', 'VLANを使うのをやめる', '違う。部署を分ける目的が果たせなくなります。'],
      ['rule', 'つながらないと言われたら、まずスイッチを再起動する決まりにする', '違う。設定の漏れは再起動では直りません。'],
      ['rule', 'スイッチの設定は業者に任せ、社内では確かめない', '違う。VLANの表を持っている社内でも確かめる必要があります。'],
    ],
  },
  case3: {
    exam: 'トランクの両側：片側だけトランクでは働かない。新品のスイッチは工場出荷時（全ポートが VLAN 1）',
    ref: 'IEEE 802.1Q（PVID、入口での選別）',
    cause: [
      ['交換したスイッチ2の、スイッチ1へつながるポート8が、工場出荷時のまま（VLAN 1 のアクセスポート）だった', '正しい。スイッチ1の側はトランクのままでした。'],
      ['スイッチ1のトランクの設定が消えていた', '違う。スイッチ1は交換していないので、トランクのままでした。'],
      ['2階のPCのIPアドレスが変わっていた', '違う。2階の中どうしでは通信できていました。'],
      ['新しいスイッチ2が故障していた', '違う。2階の中ではフレームを正しく配っていました。'],
    ],
    mech: [
      ['スイッチ2のポート8が VLAN 1 のアクセスポートなので、VLAN 10・20 のフレームはポート8から送られず、1階からのタグ付きのフレームもアクセスポートで捨てられた', '正しい。トランクは両側の設定がそろって初めて働きます。'],
      ['新しいスイッチは、つながった相手の設定を自動でまねる', '違う。この教材のスイッチも多くの実機も、手で設定する必要があります（自動で決める機能はメーカー独自）。'],
      ['アクセスポートでも、タグ付きのフレームは全部そのまま通る', '違う。アクセスポートはタグ付きのフレームを受け取りません（この教材での扱い。機種によって違う）。'],
      ['スイッチを交換すると、MACアドレス表が消えるので通信できない', '違う。表が空でもフラッディングで届きます。原因は VLAN の設定です。'],
    ],
    prevent: [
      ['tech', '交換する前のスイッチの設定を保存しておき、交換したら書き戻す', '正しい。工場出荷時の設定のまま使うことがなくなります。'],
      ['rule', 'スイッチの交換の完了は、スイッチの間の両側の設定を見比べ、各VLANで1階のサーバに届くことを確かめてから受け取る', '正しい。業者の作業の確かめ方を決めておきます。'],
      ['tech', 'スイッチ1のポート8もアクセスポートにする', '違う。1つのVLANしか運べなくなります。'],
      ['tech', '2階のPCを全部 VLAN 1 にする', '違う。部署の分け方が崩れ、1階のサーバにも届きません。'],
      ['rule', 'スイッチは壊れるまで交換しない決まりにする', '違う。交換のときの手順の問題で、交換そのものは必要です。'],
      ['rule', 'ランプが点いていれば、作業は完了とする', '違う。今回もランプは点いていました。'],
    ],
  },
  case4: {
    exam: 'ネイティブVLANの食い違い：タグなしのフレームが別のVLANに入る。片方向だけ壊れることがある。VLANホッピングの原因にもなる',
    ref: 'IEEE 802.1Q（PVID、タグなしで送るVLAN）',
    cause: [
      ['トランクのネイティブVLANが、スイッチ1は 10、スイッチ2は 1 と食い違っていた', '正しい。業者が設定を整理したときに、スイッチ1だけ変わっていました。'],
      ['スイッチ2のトランクで、VLAN 10 を許可していなかった', '違う。許可していたので、行きのフレームはタグ付きで届いていました。'],
      ['ファイルサーバが2階からの通信を拒否していた', '違う。ファイルサーバは返事を送っていました。'],
      ['営業BのPCのポートが VLAN 20 になっていた', '違う。営業Bのポートは VLAN 10 で正しく設定されていました。'],
    ],
    mech: [
      ['行きはタグ（VLAN 10）付きで届いたが、帰りはスイッチ1が VLAN 10 をタグなしで送り、スイッチ2がそれを VLAN 1 として扱って捨てたので、返事が戻らなかった', '正しい。壊れていたのは帰りの向きでした。'],
      ['ネイティブVLANが違うと、トランクのリンクが切れる', '違う。リンクはつながったままで、経理（VLAN 20）は通信できていました。'],
      ['行きのフレームが、スイッチ1で VLAN 1 として扱われた', '違う。スイッチ2にとって VLAN 10 はネイティブではないので、行きはタグ付きで正しく届きました。'],
      ['ネイティブVLANは、タグ付きのフレームにだけ関係する', '違う。ネイティブVLANは、タグなしのフレームをどのVLANにするかの決まりです。'],
    ],
    prevent: [
      ['tech', 'ネイティブVLANは、使っていないVLANの番号に決めて、全部のトランクでそろえる', '正しい。食い違いが起きにくく、タグなしのフレームが業務のVLANに入り込むこともなくなります。'],
      ['rule', '設定の変更のあとは、トランクの両側の設定を見比べ、各VLANで行きと帰りの通信を確かめてから完了とする', '正しい。片方向だけの問題に気づけます。'],
      ['tech', '営業のVLANを 10 から別の番号に変える', '違う。食い違いは残ったままです。'],
      ['tech', 'トランクをやめて、VLANごとにケーブルを1本ずつ引く', '違う。ケーブルとポートが増え、管理が難しくなります。'],
      ['rule', '業者の作業は、問い合わせが来るまで確かめない', '違う。今回のように、一部の人だけの問題は気づくのが遅れます。'],
      ['rule', 'ネイティブVLANは、スイッチごとに好きな番号にしてよいことにする', '違う。今回の原因そのものです。'],
    ],
  },
  case5: {
    exam: 'STP：ブリッジIDの小さいスイッチがルートブリッジ。ルートポート・指定ポートを決め、残りを止めて輪を切る',
    ref: 'IEEE 802.1D-2004 Clause 17（RSTP）、IEEE 802.1Q（BPDU の宛先。節番号は未確認）',
    cause: [
      ['スイッチの間を2本のケーブルでつないで輪ができ、スイッチ2の STP が無効だったため、輪が切れなかった', '正しい。スイッチ2の STP を有効にすると、片方のポートが止まりました。'],
      ['2本目のケーブルが壊れていた', '違う。2本ともリンクはつながっていました。'],
      ['スイッチ1の STP が無効だった', '違う。スイッチ1の STP は有効でした。'],
      ['ファイルサーバが大量のデータを送っていた', '違う。回っていたのは、同じブロードキャストでした。'],
    ],
    mech: [
      ['輪があると、ブロードキャストが回り続けて増える。STP を使わないスイッチは BPDU を中継しないので、スイッチ1は輪に気づけず、ポートを止められなかった', '正しい。STP は、輪のすべてのスイッチで有効にして初めて働きます。'],
      ['ケーブルを2本にすると、通信が2倍速くなる', '違う。ふつうのスイッチ同士を2本でつなぐと輪になります（束ねて使うにはリンクアグリゲーションの設定が要ります）。'],
      ['STP は、2本のケーブルのうち速いほうを止める', '違う。ルートに近いほうのポートを残し、そうでないポートを止めます。'],
      ['STP が有効なスイッチが1台あれば、輪は必ず止まる', '違う。相手が BPDU を中継しなければ、輪があることが分かりません。'],
    ],
    prevent: [
      ['tech', 'ネットワークの全部のスイッチで STP を有効にし、コアのスイッチの優先度を小さくしてルートブリッジにする', '正しい。輪を確実に見つけられ、止めるポートも予想できます。'],
      ['rule', '冗長化の配線を足すときは、STP の設定を先に確かめ、作業後に「STP」タブで止めたポートを確かめる手順にする', '正しい。作業の順番の問題も防げます。'],
      ['tech', '2本目のケーブルを抜いて、1本に戻す', '違う。冗長化の目的が果たせません。'],
      ['tech', 'スイッチ1の STP も無効にする', '違う。輪を止める仕組みがなくなります。'],
      ['rule', '問題が起きたら、全部のスイッチの電源を入れ直す決まりにする', '違う。輪が残っている限り、またストームが起きます。'],
      ['rule', 'スイッチ同士のケーブルは、絶対に2本以上つながない決まりにする', '違う。冗長化ができなくなります。STP はそのための仕組みです。'],
    ],
  },
  case6: {
    exam: 'ネットワークの分離：来客用・社内用のVLANを分け、IEEE 802.1X で認証する。マルウェアの横展開を防ぐ',
    ref: 'IEEE 802.1Q（VLAN）、IEEE 802.1X（ポートごとの認証）',
    cause: [
      ['来客Aの席のポート（スイッチ2のポート3）が、社内の VLAN 10 のままだった', '正しい。来客Bの席のポート4は VLAN 99 で正しく設定されていました。'],
      ['ファイルサーバのパスワードがなかった', '違う。今回の問題は、来客の席が社内のネットワークに入っていたことです。'],
      ['来客AのPCのIPアドレスを、誰かが社内のものに書き換えた', '違う。問題はIPアドレスではなく、来客Aの席のポートが社内のVLANに入っていたことです。ポートが来客用のVLANなら、社内のアドレスを使っても社内のサーバには届きません。'],
      ['スイッチの間のトランクで VLAN 99 を許可していなかった', '違う。来客Bの席の問題は起きていません。'],
    ],
    mech: [
      ['ポートが社内の VLAN 10 に入っていたので、来客AのPCは社内のPCと同じネットワークにいることになり、ファイルサーバに直接届いた', '正しい。VLANは、どのポートがどのネットワークに入るかを決めます。'],
      ['VLAN 99 と VLAN 10 は、同じスイッチなら自動でつながる', '違う。VLANが違えば別のネットワークです。'],
      ['来客用のVLANにすると、来客はインターネットも使えなくなる', '違う。来客用のVLANからインターネットへの出口は、L3（ルータ）で別に用意します。'],
      ['来客用のPCは、どのポートにつないでも社内のサーバには届かない', '違う。ポートのVLAN次第です。今回は届いてしまいました。'],
    ],
    prevent: [
      ['tech', 'IEEE 802.1X（ポートごとの認証）で、社内の機器だけが社内のVLANに入れるようにする', '正しい。ポートの設定を間違えても、認証されない機器は社内に入れません。'],
      ['rule', '来客用・社内用のポートを台帳で管理し、定期的にスイッチの設定と照らし合わせる', '正しい。今回のような設定の漏れを、点検で見つけられます。'],
      ['tech', '来客用の席のポートを無効にする', '違う。来客用の席が使えなくなります。'],
      ['tech', '来客用の席を、経理の VLAN 20 に入れる', '違う。来客が経理のネットワークに入ってしまい、もっと危険です。'],
      ['rule', '来客には、社内のファイルサーバの場所を教えない決まりにする', '違う。場所を知らなくても、同じネットワークなら見つけられます。'],
      ['rule', '来客用の席は監視カメラで見張る決まりにする', '違う。ネットワークの分離の代わりにはなりません。'],
    ],
  },
};
/*@@REPORTS-END@@*/
