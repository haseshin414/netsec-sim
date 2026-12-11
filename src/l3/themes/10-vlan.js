// @title: VLAN・スパニングツリー シミュレーター
/* =====================================================================
   テーマ9：物理層（ケーブル・ランプ・ポート・光ファイバ）
   情シスとして「つながらない」「遅い」と呼ばれたとき、ランプ → ケーブル → ポートの順に見て、
   物理的な原因かどうかを切り分けられるようになるテーマ
   ===================================================================== */
const THEME = {
  title: '物理層 シミュレーター',
  sub: 'ランプ・ケーブル・ポートを見て、「線の問題」なのかを見分けよう',
  key: 'netsec-sim-vlan-progress-v1',
  tools: ['pc', 'server', 'switch'],
  legend: [['ARP', '#8a4b00'], ['ping', '#0a4a8a'], ['TCP', '#6a1b9a'], ['ICMPエラー', '#a61b1b']],
  features: { phys: true, vlan: true, stp: true, extraWork: true },   // phys は Task 4 で外す（今はテーマ9の中身を仮に使っているため）
  homeIntro: `<p>「ネットにつながらない」「遅い」と呼ばれたとき、まず確かめるのは、いちばん下の<strong>物理層</strong>です。機器の<strong>ランプ</strong>、<strong>ケーブル</strong>の種類と差し込み、<strong>ポート</strong>の速度と通信方式を見て、線の問題なのか、もっと上の設定の問題なのかを見分けます。ネットワーク機器をほとんど触ったことがない人向けに、ランプの見方から始めます。</p>`,
  tutBlurb: 'ガイドに沿って、スイッチの前面パネルでランプを見て、ケーブルの印字とテスタの結果を読み、PCから速さを測ります（約5分）。',
  freeBlurb: 'サンプルを読み込み、ポートの速度を固定したり、ケーブルを予備に取り替えたり、光ファイバの送受信を入れ替えたりして、ランプや速さがどう変わるか試します。',
  learn: [
    'ランプ（点灯・消灯・点滅、色）と、ケーブルの印字・テスタの結果の読み方',
    '速度と通信方式（全二重・半二重）が、相手との話し合い（オートネゴシエーション）で決まるしくみと、食い違ったときの症状',
    '光ファイバとSFP（送信と受信、シングルモードとマルチモード）',
  ],
  caseSteps: [
    'つながらない機器と、つながる先のスイッチを <strong>ダブルクリック →「前面パネル」</strong> でランプとポートの表を見る',
    'ケーブルを <strong>クリック</strong> して、印字・差し込み・テスタの結果を見る。遅いときは PC の <strong>「通信を試す」→「速さを測る」</strong>',
    '原因の場所だけを直して、もう一度試してから <strong>「対応完了を報告」</strong>（関係ない場所をいじると評価が下がる）',
  ],
  caseCan: '前面パネルとケーブルを調べる／ケーブルを挿し直す・予備に取り替える・抜く／光ファイバの送受信を入れ替える／SFPを取り替える／ポートの速度・通信方式を変える／スイッチのポートを有効・無効にする。機器の追加・削除と、新しいケーブルの接続はできません。',
  info: {},
  tutorialRun({ check, R, NT }) {
    openWindow(R('スイッチ1').id);
    check('チュートリアル：スイッチ1を開くと前面パネルが出て、2へ進む', state.win?.tab === 'panel' && $('guide').textContent.includes(`2 / ${NT}`));
    winBodyEl.querySelector('[data-panel-port="8"]').click();
    check('チュートリアル：SFPのポートを押すと3へ', $('guide').textContent.includes(`3 / ${NT}`) && winBodyEl.textContent.includes('1000BASE-SX'));
    const c = cableAt(R('PC1').id, 1);
    wires.querySelector(`[data-id="${c.id}"]`).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    check('チュートリアル：PC1のケーブルを押すと印字が出て、4へ', infoBody.textContent.includes('CAT6 UTP 3m') && $('guide').textContent.includes(`4 / ${NT}`));
    $('tester-btn').click();
    check('チュートリアル：テスタで8本の線を調べると5へ', !!infoBody.querySelector('.tester-tbl') && $('guide').textContent.includes(`5 / ${NT}`));
    openWindow(R('PC1').id, 'comm');
    $('ping-btn').click();
    check('チュートリアル：pingの再生が始まる', state.busy && $('guide').textContent.includes(`5 / ${NT}`));
    $('end-btn').click();
    check('チュートリアル：再生が終わると6へ', !state.busy && $('guide').textContent.includes(`6 / ${NT}`));
    $('speed-btn').click();
    check('チュートリアル：速さを測ると最後の7へ', $('guide').textContent.includes(`7 / ${NT}`) && winBodyEl.textContent.includes('Mbps'));
  },
  uiFix({ R }) {
    // ケース1：半分抜けていたPC2のケーブルを挿し直す
    state.selected = { kind: 'cable', id: cableAt(R('PC2').id, 1).id };
    renderInfo();
    $('reseat-btn').click();
  },
};

/* ===== 共通の事務所：2階の机のPC → 2階のスイッチ1 →（光ファイバ）→ サーバ室のスイッチ2 → ファイルサーバ ===== */
const SFP_SX = { media: 'sfp', sfp: 'SX' };
const UTP = (cat, len, more = {}) => ({ kind: 'utp', cat, pairs: 4, len, seat: 'ok', print: `CAT${cat} UTP ${len}m`, ...more });
const OM3 = (len, more = {}) => ({ kind: 'fiber', mode: 'MM', swap: false, len, seat: 'ok', print: `OM3 マルチモード LC-LC ${len}m`, ...more });
// 使っていないポート7は、ふだんから無効にしてある（使っていないポートを止めておくのは、よくある運用）
function office({ pcs = ['PC1', 'PC2'], cable = {}, sw1 = {}, sw2 = {}, server = {}, extraDevices = [], extraCables = [], down1 = [7] } = {}) {
  const pcDevs = pcs.map((n, i) => ({ type: 'pc', name: n, x: 40, y: 60 + i * 190, ip: `192.168.10.${11 + i}`, prefix: 24, gw: '192.168.10.1' }));
  return {
    title: '2階の事務所とサーバ室',
    devices: [
      ...pcDevs,
      { type: 'switch', name: 'スイッチ1', x: 300, y: 240, phy: { 8: SFP_SX, ...sw1 }, down: down1 },
      { type: 'switch', name: 'スイッチ2', x: 580, y: 240, phy: { 8: SFP_SX, ...sw2 } },
      { type: 'server', name: 'ファイルサーバ', x: 840, y: 240, ip: '192.168.10.5', prefix: 24, gw: '192.168.10.1', listen: [445], phy: server },
      ...extraDevices,
    ],
    cables: [
      ...pcs.map((n, i) => [n, 1, 'スイッチ1', i + 1, cable[n] || UTP('6', 3)]),
      ['スイッチ1', 8, 'スイッチ2', 8, cable.fiber || OM3(40)],
      ['ファイルサーバ', 1, 'スイッチ2', 1, cable.server || UTP('6', 2)],
      ...extraCables,
    ],
  };
}
THEME.tutSample = {
  ...office(),
  title: '2階の事務所とサーバ室（チュートリアル）',
};
const SAMPLES = { office: THEME.tutSample, lan: BASE_SAMPLES.lan, routed: BASE_SAMPLES.routed };
// 予備の棚（ケースごとに3〜4種類）
const SP_CAT6 = UTP('6', 3, { print: 'CAT6 UTP 3m（予備）' });
const SP_CAT5E = UTP('5e', 3, { print: 'CAT5e UTP 3m（予備）' });
const SP_FLAT = UTP('5e', 3, { pairs: 2, print: 'CAT5e フラット 3m（予備・2対）' });
const SP_LONG = UTP('6', 120, { print: 'CAT6 UTP 120m（予備・ドラム巻き）' });
THEME.spares = [SP_CAT6, SP_CAT5E, SP_FLAT, SP_LONG];   // 自由に試すときの予備の棚（ケースではケースごとに決める）

Object.assign(THEME.info, {
  home: `
    <h3>この教材について</h3>
    <p>OSI参照モデルのいちばん下、<strong>物理層</strong>のトラブルを、画面の中の機器で調べる教材です。</p>
    <ul>
      <li><strong>ランプ</strong>：消灯ならリンク（電気や光のつながり）がない。点灯ならリンクがあり、色で速度が分かる（色の意味は機種による）</li>
      <li><strong>ケーブル</strong>：被覆の印字（カテゴリ、長さ）、差し込み、テスタで8本の線を確かめる</li>
      <li><strong>ポート</strong>：速度と通信方式（全二重・半二重）は、ふつう相手と話し合って自動で決まる（オートネゴシエーション）</li>
      <li><strong>光ファイバ</strong>：送信と受信の2本で1組。SFP（差し込む部品）とケーブルの種類（シングルモード／マルチモード）を合わせる</li>
    </ul>
    <div class="note"><strong>注意：</strong>ブラウザの中だけで動く疑似シミュレーションです。本物の通信は一切行いません。電気信号の波形や符号化は再現していません。</div>
    <p class="source">根拠：IEEE 802.3 Clause 25（100BASE-TX）、Clause 28（オートネゴシエーション）、Clause 38（1000BASE-SX／LX）、Clause 40（1000BASE-T）、ANSI/TIA-568（ケーブルのカテゴリ）<br>用語：${BOOK} 3章 データリンク（章番号は目安・未確認）</p>`,
  free: `
    <h3>自由に試す</h3>
    <ul>
      <li>スイッチ1の「前面パネル」でポート1を選び、速度を「100Mbps に固定・全二重」にしてみる。PC1の側は「自動」のまま。ランプとエラーの数、PC1から測った速さはどう変わるか</li>
      <li>PC1のケーブルを選び、予備の棚から別のケーブルに取り替えてみる（2対のフラットケーブル、120mのケーブル）</li>
      <li>スイッチ1とスイッチ2の間の光ファイバで「送信と受信を入れ替える」を押してみる</li>
    </ul>
    <div class="note"><strong>単純化：</strong>ランプの色（緑＝1000Mbps、橙＝10/100Mbps）はこの教材での決まりです。100mを超える銅線は「つながるがエラーが多い」としています（実際は、つながらない・速度が落ちるなど機器とケーブルによって様々）。SFPの1000BASE-LXはマルチモードでも使える場合がありますが、この教材ではシングルモード専用としています。速さの数値は目安です。</div>
    <p class="source">根拠：IEEE 802.3 Clause 25・28・38・40、ANSI/TIA-568</p>`,
  switch: INFO.switch + `
    <h3>前面パネル</h3>
    <p>スイッチの前面には、ポートごとにランプがあります。<strong>消灯</strong>はリンクがない、<strong>点灯</strong>はリンクがある、<strong>点滅</strong>は通信している印です。8番はSFP（光ファイバ用の部品）を差し込む口です。</p>`,
});

/* =====================================================================
   ケース（会社・人物・出来事はすべて架空）
   ===================================================================== */
const pingAll = (T, pcs = ['PC1', 'PC2']) => pcs.map(n => [`${n} → ファイルサーバ（ping）`, T.ping(n, '192.168.10.5')]);
// どのリンクにもエラーがない（長すぎるケーブルや、通信方式の食い違いが残っていない）
const noErrors = (T) => T.W.cables.every(c => [c.a, c.b].every(e => { const l = physLinkIn(T.W, e.dev, e.port); return !l.up || (l.errors.crc === 0 && l.errors.late === 0); }));
const keep = (T) => [['どのリンクにもエラーがない（長すぎるケーブルや、通信方式の食い違いがない）', noErrors(T)], ['使っていないポート（スイッチ1のポート7）は無効のまま', T.keptOff()]];
const linkOf = (T, dev, port) => { const d = T.W.devices.find(x => x.name === dev); return d ? physLinkIn(T.W, d.id, port) : { up: false, mismatch: false, speed: null }; };

const CASES = [
  {
    id: 'case1', level: 1,
    company: 'あさがお会計事務所',
    title: '朝からネットにつながらない',
    ticket: {
      from: '経理 朝倉さん',
      body: [
        '朝来たら、PC2だけネットにつながりません。共有フォルダ（ファイルサーバ）も開けません。',
        '隣のPC1は使えています。昨日の夕方、机の下を掃除してもらいました。',
      ],
    },
    hints: [
      'スイッチ1をダブルクリックして「前面パネル」を開き、PC2がつながっているポート2のランプを、ポート1と比べましょう。',
      'ポート2のランプが消えています。リンクがない、つまり電気のつながりがありません。PC2とスイッチ1の間のケーブルをクリックして、差し込みの状態を見ましょう。',
      '差し込みが浅くなっています（掃除のときに引っかけて、ツメが外れたのでしょう）。「挿し直す」を押します。',
    ],
    scenario: office({ cable: { PC2: UTP('6', 3, { seat: 'loose' }) } }),
    culprits: ['cable:PC2:1'],
    keepOff: ['port:スイッチ1:7'],
    spares: [SP_CAT6, SP_FLAT, SP_LONG],
    checks: (T) => [...pingAll(T), ...keep(T)],
    explain: {
      cause: 'PC2とスイッチ1の間のLANケーブルが、半分抜けていました（コネクタのツメが掛かっていない状態）。',
      why: 'ケーブルが奥まで挿さっていないと、電気信号が届かず、リンクがつながりません。リンクがないポートのランプは消えます。PC2の設定（IPアドレスなど）は正しくても、いちばん下の物理層でつながっていないので、何も送れませんでした。',
      fix: 'ケーブルを「カチッ」と音がするまで挿し直す。',
      prevent: ['ツメが折れにくい（カバー付きの）コネクタのケーブルを使う', '机の下の配線は、足や掃除機が当たらない所にまとめる'],
      exam: '「つながらない」の切り分けは、物理層（ランプ・ケーブル）から上へ順に確かめるのが基本です。',
      refs: 'IEEE 802.3 Clause 25・40（リンクの確立）',
    },
  },
  {
    id: 'case2', level: 1,
    company: 'すずらん設計',
    title: 'ファイルのコピーが前より遅い',
    ticket: {
      from: '設計課 鈴木さん',
      body: [
        '先週の席替えのあと、図面のファイルを共有フォルダにコピーすると、前よりかなり時間がかかります。',
        'つながらないわけではありません。PC2の人は前と同じ速さだと言っています。',
      ],
    },
    hints: [
      'PC1の「通信を試す」で「ファイルを送って速さを測る」を押し、PC2の結果と比べましょう。スイッチ1の前面パネルで、ポート1と2のランプの色も見ましょう。',
      'ポート1だけ橙（100Mbps）です。ケーブルの印字は「CAT5e」で問題なさそうに見えますが、テスタで8本の線を調べましょう。',
      '4・5番と7・8番の線がつながっていない、2対しかないケーブルでした。1000Mbps（1000BASE-T）は4対すべてを使います。予備の棚の、4対そろったケーブル（CAT6 または CAT5e）に取り替えます。',
    ],
    scenario: office({ cable: { PC1: UTP('5e', 3, { pairs: 2, print: 'CAT5e UTP 3m' }) } }),
    culprits: ['cable:PC1:1'],
    keepOff: ['port:スイッチ1:7'],
    spares: [SP_FLAT, SP_CAT6, SP_LONG, SP_CAT5E],
    checks: (T) => [...pingAll(T), ['PC1のリンクが 1000Mbps', linkOf(T, 'PC1', 1).speed === 1000], ...keep(T)],
    explain: {
      cause: '席替えで、PC1のケーブルが、8本の線のうち4本（2対）しかつながっていないケーブルに替わっていました。印字は「CAT5e」でした。',
      why: '1000BASE-T は、4対（8本）すべての線を使って送ります。100BASE-TX は2対（1・2・3・6番）だけで送れます。2対しかないケーブルでは1000Mbpsでつながれないので、多くの機器は100Mbpsに落としてつなぎます（ダウンシフト。規格ではなく機器の機能で、機能のない機器ではつながりません）。カテゴリの数字は「その速さに耐えられるか」の目安で、線が全部つながっているかは、テスタで確かめないと分かりません。',
      fix: '4対そろったケーブル（CAT5e 以上）に取り替える。',
      prevent: ['ケーブルは4対そろったCAT5e以上（できればCAT6）を、まとめて同じ規格で買う', '席替えなどで配線を変えたら、ランプの色や速さを確かめる'],
      exam: '1000BASE-T が4対を使うこと、100BASE-TX が2対を使うことは、ケーブルの選び方の基本です。',
      refs: 'IEEE 802.3 Clause 25（100BASE-TX）、Clause 40（1000BASE-T）、ANSI/TIA-568',
    },
  },
  {
    id: 'case3', level: 2,
    company: 'ひまわり歯科',
    title: 'つながるが、ひどく遅く、ときどき止まる',
    ticket: {
      from: '受付 日野さん',
      body: [
        '先月、業者さんにサーバ室のスイッチ2を入れ替えてもらってから、ファイルサーバ（レントゲン画像の保存先）がとても遅くなりました。',
        '画像を開くのに何十秒もかかり、ときどき止まります。でも、ping は返ってくるそうです。',
      ],
    },
    hints: [
      'PC1から「ファイルを送って速さを測る」を押しましょう。いちばん遅いのはどのリンクですか。',
      'ファイルサーバとスイッチ2の間のリンクです。スイッチ2の前面パネルでポート1を選び、実際の速度・通信方式とエラーの数を見ましょう。ファイルサーバの前面パネル（LANポート）も見比べます。',
      'スイッチ2のポート1が「100Mbps・全二重に固定」、ファイルサーバは「自動」でした。自動の側は相手の速度しか分からないので、半二重になり、食い違っています。スイッチ2のポート1を「自動」に戻します（両方を100Mbps・全二重にそろえる方法もあります）。',
    ],
    scenario: office({ sw2: { 1: { speed: 100, duplex: 'full' } } }),
    culprits: ['port:スイッチ2:1', 'port:ファイルサーバ:1'],
    keepOff: ['port:スイッチ1:7'],
    spares: [SP_CAT6, SP_CAT5E, SP_FLAT],
    checks: (T) => [...pingAll(T), ['ファイルサーバのリンクが、全二重・100Mbps以上で、通信方式がそろっている', (l => l.up && !l.mismatch && l.duplex === 'full' && l.speed >= 100)(linkOf(T, 'ファイルサーバ', 1))], ...keep(T)],
    explain: {
      cause: '入れ替えたスイッチ2のポート1が「100Mbps・全二重」に固定され、ファイルサーバは「自動」のままでした。',
      why: '速度と通信方式は、ふつう両側が「自動」で話し合って決めます（オートネゴシエーション）。片側を固定すると話し合いができず、自動の側は電気信号から速度だけを読み取り、通信方式は分からないので<strong>半二重</strong>にします（IEEE 802.3 Clause 28 の parallel detection）。全二重の側は相手を気にせず送り、半二重の側は送っている途中でぶつかったと判断して送り直します。半二重の側には「遅れた衝突」、全二重の側には「CRCエラー」が増え、小さな ping は通っても、大きなファイルはとても遅くなります。',
      fix: 'スイッチ2のポート1を「自動」に戻す（または、両側を同じ値に固定する）。',
      prevent: ['速度と通信方式は、両側とも「自動」を基本にする', '機器を入れ替えたら、ポートの速度・通信方式とエラーの数を確かめる'],
      exam: '全二重・半二重の食い違い（デュプレックスミスマッチ）は、「ping は通るのに遅い」の代表的な原因です。',
      refs: 'IEEE 802.3 Clause 28（オートネゴシエーション、28.2.3.1 parallel detection。節番号は未確認）',
    },
  },
  {
    id: 'case4', level: 2,
    company: 'もくれん出版',
    title: '新しく引いた光回線がつながらない',
    ticket: {
      from: '総務 木村さん',
      body: [
        '2階とサーバ室の間に、光ファイバを新しく引いてもらいました。工事の日から、2階のPCが全部、ファイルサーバにつながりません。',
        '工事の人は「ちゃんと挿しました」と言っています。',
      ],
    },
    hints: [
      'スイッチ1とスイッチ2の前面パネルで、ポート8（SFP）のランプを見ましょう。両側とも消えていませんか。',
      '両側とも消えているので、光ファイバかSFPが怪しいです。スイッチ1とスイッチ2の間のケーブルをクリックして、種類と送受信の向きを見ましょう。SFPの種類（SX はマルチモード用）とケーブル（マルチモード）は合っています。',
      '送信と受信が逆に挿さっていました。光ファイバは送信用と受信用の2本で1組なので、逆だと両側とも相手の光を受け取れません。「送信と受信を入れ替える」を押します。',
    ],
    scenario: office({ cable: { fiber: OM3(40, { swap: true }) } }),
    culprits: ['cable:スイッチ1:8'],
    keepOff: ['port:スイッチ1:7'],
    spares: [SP_CAT6, SP_LONG],
    checks: (T) => [...pingAll(T), ...keep(T)],
    explain: {
      cause: '新しい光ファイバの送信（TX）と受信（RX）が、逆に挿さっていました。',
      why: '光ファイバは、送信用と受信用の2本で1組です。片方の機器の「送信」は、相手の「受信」につながっていなければなりません。逆だと、両方の機器が相手の光を受け取れず、どちらのランプも消えます。銅線のLANケーブルのように、機器が自動で入れ替えてくれること（Auto-MDI-X）はありません。',
      fix: '送信と受信を入れ替えて挿す（LCコネクタの2本を入れ替える）。',
      prevent: ['光ファイバの両端に「送信・受信」と行き先のラベルを付ける', '工事の完了は、両側のランプと通信を確かめてから受け取る'],
      exam: '光ファイバのシングルモード／マルチモードと、送受信の向きは、ネットワークの構築で確かめる基本です。',
      refs: 'IEEE 802.3 Clause 38（1000BASE-SX／LX）、Clause 40.4.4（銅線の自動の入れ替え：Auto-MDI-X。節番号は未確認）',
    },
  },
  {
    id: 'case5', level: 3,
    company: 'かえで不動産',
    title: '会議のあと、フロア全体がつながらない',
    ticket: {
      from: '営業 楓さん',
      body: [
        '会議室で打ち合わせをしたあとから、フロアのPCが全部つながりません。',
        '会議室には、小さなスイッチが置いてあります。会議でノートPCを2台つなごうとして、机の上のケーブルを挿したそうです。',
      ],
    },
    hints: [
      'PC1から ping を送り、作業エリアでパケットの動きを見ましょう。同じパケットが、スイッチ1と会議室スイッチの間をぐるぐる回っていませんか。スイッチ1の前面パネルで、ポート3と4の相手も確かめましょう。',
      'スイッチ1のポート3とポート4が、どちらも会議室スイッチにつながっています。スイッチ同士が輪（ループ）になり、ブロードキャストが回り続けています（ブロードキャストストーム）。',
      'スイッチ1と会議室スイッチの間のケーブルを、どちらか1本抜きます。',
    ],
    scenario: office({
      extraDevices: [{ type: 'switch', name: '会議室スイッチ', x: 300, y: 520 }],
      extraCables: [['スイッチ1', 3, '会議室スイッチ', 1, UTP('6', 10)], ['スイッチ1', 4, '会議室スイッチ', 2, UTP('6', 10, { print: 'CAT6 UTP 10m（会議室の机の上）' })]],
    }),
    culprits: [],
    keepOff: ['port:スイッチ1:7'],
    spares: [SP_CAT6, SP_FLAT],
    checks: (T) => [['スイッチ同士の輪（ループ）がない', T.noLoop()], ...pingAll(T), ...keep(T)],
    explain: {
      cause: '会議室スイッチとスイッチ1の間に、ケーブルが2本つながり、輪（ループ）ができていました。',
      why: 'スイッチは、宛先が分からないフレームやブロードキャストを、受け取ったポート以外の全部に送ります。輪があると、同じブロードキャストが回り続けて増え、ネットワークが使えなくなります（ブロードキャストストーム）。ケーブル1本のつなぎ間違いで、フロア全体が止まります。これはL2（データリンク層）の問題ですが、原因は「どこに何が挿さっているか」という物理的な配線です。',
      fix: '余分なケーブルを1本抜く。',
      prevent: ['ループを検知して止める機能（STP など）のある、管理されたスイッチを使う', '会議室など誰でも触れる場所のスイッチは、配線を固定し、つなぎ替えは担当者に頼むルールにする'],
      exam: 'ブロードキャストストームとSTPは、L2の定番の問題です。次はL2のジャンルで、スイッチのしくみをくわしく見ます。',
      refs: 'IEEE 802.1D（STP）、IEEE 802.3',
    },
  },
  {
    id: 'case6', level: 3,
    company: 'つばき商会',
    title: '席を移ったらつながらない。ケーブルを替えてもだめ',
    ticket: {
      from: '営業 椿さん',
      body: [
        '今日から、退職した人の席（PC3の席）を使っています。PCをつないだのに、ネットにつながりません。',
        '自分でケーブルを別のものに替えてみましたが、だめでした。',
      ],
    },
    hints: [
      'スイッチ1の前面パネルで、PC3がつながっているポート3を選びましょう。ランプは消えていますが、ケーブルの差し込みやテスタの結果はどうですか。',
      'ケーブルは正常です。ポートの表の「ポートの状態」を見ましょう。',
      'ポート3が「無効」になっていました。前の人が退職したときに、管理者が止めたのでしょう。ポート3を「有効にする」を押します。ポート7は使っていないので、無効のままにします。',
    ],
    scenario: office({ pcs: ['PC1', 'PC2', 'PC3'], down1: [3, 7] }),
    culprits: ['port:スイッチ1:3'],
    keepOff: ['port:スイッチ1:7'],
    spares: [SP_CAT6, SP_CAT5E, SP_FLAT],
    checks: (T) => [...pingAll(T, ['PC1', 'PC2', 'PC3']), ...keep(T)],
    explain: {
      cause: 'PC3の席のスイッチ1のポート3が、管理者の設定で無効にされていました（前の利用者が退職したときの対応）。',
      why: 'ポートが無効だと、ケーブルが正常でもリンクがつながらず、ランプは消えたままです。ランプが消えていると「ケーブルが悪い」と思いがちですが、ケーブルを替えても直りません。ランプ・ケーブル・ポートの状態を順に確かめると、原因を絞れます。',
      fix: 'ポート3を有効にする（ポート7は使っていないので無効のまま）。',
      prevent: ['ポートを有効にするときは、申請を受けて、どの席の何番のポートかを台帳と照らして行う', '使っていないポートは無効にしておく（勝手に機器をつながれないため）'],
      exam: '使っていないポートを無効にするのは、物理的なセキュリティ対策の基本です。IEEE 802.1X による認証と組み合わせることもあります。',
      refs: 'IEEE 802.3、IEEE 802.1X（ポート単位の認証）',
    },
  },
];

const TUT_STEPS = [
  { text: '作業エリアの <strong>スイッチ1</strong> をダブルクリックしましょう。設定ウィンドウに <strong>前面パネル</strong> が出ます。ポートごとのランプを見てみましょう。緑の点灯は1000Mbpsでつながっている印です（色の意味は、この教材での決まり）。',
    target: () => canvas.querySelector(`.device[data-id="${byName('スイッチ1')?.id}"]`),
    done: () => state.win?.devId === byName('スイッチ1')?.id && state.win.tab === 'panel' },
  { text: 'ポート1は PC1 と <strong>1000Mbps・全二重</strong> でつながっています。両側が「自動」なので、話し合って最も速い組み合わせになりました。次に、右端の <strong>ポート8（SFP）</strong> を押しましょう。光ファイバ用の部品（SFP）が入っています。',
    target: () => winBodyEl.querySelector('[data-panel-port="8"]'),
    done: () => state.panelPort?.[byName('スイッチ1')?.id] === 8 },
  { text: 'ポート8には <strong>1000BASE-SX</strong>（マルチモード用）のSFPが入っています。光ファイバは、SFPとケーブルの種類を合わせ、送信と受信を正しい向きに挿します。次は、作業エリアの <strong>PC1とスイッチ1の間のケーブル</strong> をクリックしましょう。',
    target: () => wires.querySelector(`[data-id="${cableAt(byName('PC1')?.id, 1)?.id}"]`),
    done: () => state.selected?.kind === 'cable' && state.selected.id === cableAt(byName('PC1')?.id, 1)?.id },
  { text: '右の欄に、ケーブルの <strong>印字</strong>（CAT6 UTP 3m）が出ました。カテゴリと長さが分かります。<strong>「テスタで調べる」</strong> を押して、8本の線がつながっているか確かめましょう。',
    target: () => $('tester-btn'), done: () => !!state.tester },
  { text: '次は、実際にパケットを流します。<strong>PC1</strong> をダブルクリックし、<strong>「通信を試す」</strong> で <strong>「ping を送る」</strong> を押しましょう。再生中は、作業エリアでパケットの動きが見られます。前面パネルのランプは、通信している間<strong>点滅</strong>します。最後まで再生しましょう（「最後まで」を押してもかまいません）。',
    target: () => $('ping-btn') || canvas.querySelector(`.device[data-id="${byName('PC1')?.id}"]`),
    done: () => !!state.tut?.sawBusy && !state.busy },
  { text: 'pingの返事が届きました。テスタでは8本とも「つながっている」でした。1000Mbpsは4対（8本）すべてを使います。最後に、<strong>PC1</strong> の「通信を試す」で <strong>「ファイルを送って速さを測る」</strong> を押しましょう。',
    target: () => $('speed-btn') || canvas.querySelector(`.device[data-id="${byName('PC1')?.id}"]`),
    done: () => !!state.msg && !!byName('PC1') && state.msg.devId === byName('PC1').id && /Mbps/.test(state.msg.text || '') },
  { text: 'チュートリアルはここまでです。いちばん遅いリンクで、全体の速さが決まります。トラブルのときは、<strong>ランプ → ケーブル → ポート</strong> の順に見ていきます。次は <strong>ケース</strong> に挑戦してみましょう。',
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
const ACC = (v) => ({ mode: 'access', vlan: v });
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
const STP_ON = { on: true, priority: 32768 };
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

function themeTests({ check, sim, has, caseOk, loadCase, R }) {
  vlanTests({ check, sim, has, R });
  stpTests({ check, sim, has, R });
  vlanUiTests({ check, sim, R });
  state.view = 'free'; state.caseId = null;
}

/*@@REPORTS@@*/
// ===== 報告書のデータ（ケースごと）。各問いの最初の選択肢が正解。再発防止は、最初の2つが正解（技術・運用ルール）。画面では並べ替えて出す =====
const REPORT_SALT = 9;
const REPORTS = {
  case1: {
    exam: '切り分けの順番：「つながらない」は、物理層（ランプ・ケーブル）から上へ順に確かめる',
    ref: 'IEEE 802.3 Clause 25・40（リンクの確立）',
    cause: [
      ['PC2とスイッチ1の間のケーブルが半分抜けていた（コネクタのツメが掛かっていなかった）', '正しい。差し込みが浅いと、電気信号が届かずリンクがつながりません。'],
      ['PC2のIPアドレスの設定が消えていた', '違う。PC2の設定は正しいままでした。'],
      ['スイッチ1が壊れていた', '違う。同じスイッチ1につながったPC1は使えていました。'],
      ['ファイルサーバが止まっていた', '違う。PC1からはファイルサーバを使えていました。'],
    ],
    mech: [
      ['ケーブルが奥まで挿さっておらず、リンクがつながらないため、スイッチ1のポート2のランプが消え、PC2は何も送れなかった', '正しい。いちばん下の物理層でつながっていませんでした。'],
      ['ケーブルが半分抜けると、速度が半分になるだけで通信はできる', '違う。差し込みが浅いと、リンクそのものがつながりません。'],
      ['ランプが消えていても、IPアドレスが正しければ通信できる', '違う。リンクがなければ、フレームを1つも送れません。'],
      ['PC1が通信を占有していたので、PC2の番が回ってこなかった', '違う。スイッチは、ポートごとに別々に通信をさばきます。'],
    ],
    prevent: [
      ['tech', 'ツメが折れにくい（カバー付きの）コネクタのケーブルを使う', '正しい。引っかけて抜けたり、ツメが折れたりしにくくなります。'],
      ['rule', '机の下の配線は、足や掃除機が当たらない所にまとめ、掃除の前後でランプを確かめる手順にする', '正しい。抜けたことにすぐ気づけます。'],
      ['tech', 'PC2のIPアドレスを固定に変える', '違う。原因はケーブルで、IPアドレスとは関係ありません。'],
      ['tech', 'スイッチ1を新しいものに買い替える', '違う。スイッチ1は正常でした。'],
      ['rule', 'つながらないときは、まずPCを再起動する決まりにする', '違う。再起動ではケーブルの差し込みは直りません。'],
      ['rule', '掃除のときは、ケーブルを全部抜いておく決まりにする', '違う。挿し直し忘れが増え、かえってトラブルの元になります。'],
    ],
  },
  case2: {
    exam: 'ケーブルの選び方：1000BASE-T は4対すべて、100BASE-TX は2対を使う。印字だけでなく、テスタで確かめる',
    ref: 'IEEE 802.3 Clause 25（100BASE-TX）、Clause 40（1000BASE-T）、ANSI/TIA-568',
    cause: [
      ['PC1のケーブルが、8本の線のうち2対（4本）しかつながっていないケーブルだった', '正しい。テスタで 4・5・7・8 番がつながっていませんでした。'],
      ['ケーブルの印字が「CAT5e」なので、規格が古すぎた', '違う。CAT5e は1000BASE-Tに使えるカテゴリです。問題は線の数でした。'],
      ['ファイルサーバの性能が足りなかった', '違う。PC2からは前と同じ速さで使えていました。'],
      ['光ファイバのSFPが壊れていた', '違う。光ファイバのリンクは1000Mbpsでつながっていました。'],
    ],
    mech: [
      ['1000BASE-T は4対すべてを使うので、2対しかないケーブルでは1000Mbpsでつながれず、機器が100Mbpsに落としてつないだ（ダウンシフト）', '正しい。ランプが橙（この教材では10/100Mbps）になっていました。'],
      ['ケーブルの線が足りないと、通信方式が半二重になる', '違う。線が足りないと速度が落ちます。半二重になるのは、速度と通信方式の設定が食い違ったときです。'],
      ['ケーブルのカテゴリの数字が小さいと、そのぶん遅くなる', '違う。カテゴリは耐えられる速さの目安で、線が全部つながっているかは別の話です。'],
      ['2対のケーブルでは、まったくつながらないのがふつうだ', '違う。多くの機器は100Mbpsに落としてつなぎます（ただし規格ではなく機器の機能なので、つながらない機器もあります）。'],
    ],
    prevent: [
      ['tech', 'ケーブルは4対そろったCAT5e以上（できればCAT6）を、まとめて同じ規格で買う', '正しい。2対のケーブルが紛れ込まなくなります。'],
      ['rule', '席替えなどで配線を変えたら、ランプの色やリンクの速度を確かめる手順にする', '正しい。遅くなったことに、苦情の前に気づけます。'],
      ['tech', 'ケーブルを、できるだけ長いものに替える', '違う。長さは関係ありません。銅線は100mまでです。'],
      ['tech', 'PC1のポートを100Mbpsに固定する', '違う。原因が残ったままで、遅いのも直りません。'],
      ['rule', '印字が CAT5e 以上なら、確かめずに使ってよいことにする', '違う。今回の原因は、印字では分からない線の数でした。'],
      ['rule', '遅いと言われたら、まずファイルサーバを再起動する決まりにする', '違う。サーバは原因ではありませんでした。'],
    ],
  },
  case3: {
    exam: 'オートネゴシエーション：片側だけ固定すると、自動の側は半二重になり、通信方式が食い違う（デュプレックスミスマッチ）',
    ref: 'IEEE 802.3 Clause 28（オートネゴシエーション、28.2.3.1 parallel detection。節番号は未確認）',
    cause: [
      ['スイッチ2のポート1が100Mbps・全二重に固定され、ファイルサーバは自動のままだった', '正しい。片側だけ固定されていました。'],
      ['ファイルサーバとスイッチ2の間のケーブルが断線していた', '違う。リンクはつながっていて、ping も通っていました。'],
      ['スイッチ2の入れ替えで、ファイルサーバのIPアドレスが変わった', '違う。IPアドレスは変わっていません。'],
      ['光ファイバの送信と受信が逆だった', '違う。光ファイバのリンクは正しくつながっていました。'],
    ],
    mech: [
      ['自動の側は相手の速度しか分からず半二重になり、全二重の側と食い違った。半二重の側に遅れた衝突、全二重の側にCRCエラーが増え、大きなファイルがとても遅くなった', '正しい。小さな ping は通るのに、大きなファイルは遅いのが特徴です。'],
      ['片側を固定すると、もう片方も同じ値に自動でそろう', '違う。自動の側が分かるのは速度だけで、通信方式は分からないので半二重にします。'],
      ['100Mbpsに固定したので、ちょうど10分の1の速さになった', '違う。100Mbpsでも、食い違いがなければ十分に速く使えます。とても遅いのは、衝突と送り直しのためです。'],
      ['速度が食い違うと、ping も通らなくなる', '違う。今回は速度は合っていて、通信方式だけが食い違っていたので、ping は通りました。'],
    ],
    prevent: [
      ['tech', '速度と通信方式は、両側とも「自動」を基本にする', '正しい。両側が話し合えるので、食い違いが起きません。'],
      ['rule', '機器を入れ替えたら、ポートの速度・通信方式とエラーの数を確かめてから作業完了とする', '正しい。食い違いは、エラーの数で気づけます。'],
      ['tech', 'ファイルサーバを1000Mbpsに固定する', '違う。1000BASE-T はオートネゴシエーションが必須で、固定はできません。'],
      ['tech', 'ケーブルをCAT6Aに取り替える', '違う。ケーブルは原因ではありません。'],
      ['rule', 'ping が通れば、ネットワークは正常と判断する決まりにする', '違う。今回のように、ping は通っても遅いことがあります。'],
      ['rule', 'スイッチの入れ替えは、業者にすべて任せて確認しない', '違う。設定の確かめは、自社でも行う必要があります。'],
    ],
  },
  case4: {
    exam: '光ファイバ：送信と受信の2本で1組。SFPの種類（SX：マルチモード、LX：シングルモード）とケーブルを合わせる',
    ref: 'IEEE 802.3 Clause 38（1000BASE-SX／LX）',
    cause: [
      ['新しい光ファイバの送信（TX）と受信（RX）が逆に挿さっていた', '正しい。入れ替えると、両側のランプが点きました。'],
      ['SFPの種類とケーブルの種類が合っていなかった', '違う。SX（マルチモード用）とマルチモードのケーブルで、合っていました。'],
      ['光ファイバが長すぎた', '違う。40mで、1000BASE-SXの届く範囲の中でした。'],
      ['2階のPCのケーブルが全部抜けていた', '違う。PCとスイッチ1の間のランプは点いていました。'],
    ],
    mech: [
      ['送信と受信が逆だと、両方の機器が相手の光を受け取れず、どちらのポートもリンクがつながらない', '正しい。両側のランプが消えていました。'],
      ['送信と受信が逆でも、機器が自動で入れ替えてくれる', '違う。自動で入れ替えるのは銅線（Auto-MDI-X）の話で、光ファイバにはありません。'],
      ['送信と受信が逆だと、片方の向きだけ通信できる', '違う。光ファイバのリンクは、両方の向きで光が届かないとつながりません（この教材での扱い）。'],
      ['光ファイバは向きに関係なく、どちらに挿しても同じだ', '違う。送信用と受信用の2本で1組です。'],
    ],
    prevent: [
      ['tech', '光ファイバの両端に「送信・受信」と行き先のラベルを付ける', '正しい。挿し間違いを防げます。'],
      ['rule', '工事の完了は、両側のランプと通信を確かめてから受け取る', '正しい。工事の日のうちに気づけます。'],
      ['tech', 'SFPをLX（シングルモード用）に取り替える', '違う。ケーブルはマルチモードなので、SXのままが正しい組み合わせです。'],
      ['tech', '光ファイバをやめて、200mの銅線でつなぐ', '違う。銅線は100mまでです。'],
      ['rule', '工事の人が「挿した」と言えば、確かめずに完了とする', '違う。今回のように、挿し間違いに気づけません。'],
      ['rule', 'つながらないときは、SFPを全部新品に替える決まりにする', '違う。SFPは原因ではありませんでした。'],
    ],
  },
  case5: {
    exam: 'ループとブロードキャストストーム：スイッチ同士を2本でつなぐと輪ができる。STPで防ぐ',
    ref: 'IEEE 802.1D（STP）、IEEE 802.3',
    cause: [
      ['会議室スイッチとスイッチ1の間にケーブルが2本つながり、輪（ループ）ができていた', '正しい。1本抜くと直りました。'],
      ['会議室スイッチが壊れていた', '違う。会議室スイッチは正常に動いていました。'],
      ['会議で使ったノートPCがウイルスに感染していた', '違う。原因はケーブルのつなぎ方でした。'],
      ['会議室のケーブルが100mを超えていた', '違う。10mのケーブルでした。'],
    ],
    mech: [
      ['スイッチはブロードキャストを受け取ったポート以外の全部に送るので、輪があると同じブロードキャストが回り続けて増え、フロア全体が使えなくなった', '正しい。ブロードキャストストームといいます。'],
      ['ケーブルが2本あると、通信が2倍速くなる', '違う。ふつうのスイッチ同士を2本でつなぐと、ループになります（束ねて使うには、専用の設定が必要です）。'],
      ['輪ができても、スイッチが自動で正しい道を選ぶ', '違う。STP などのループを防ぐ機能がないスイッチでは、回り続けます。'],
      ['ループの影響は、会議室の中だけにとどまる', '違う。ブロードキャストはフロア全体に広がります。'],
    ],
    prevent: [
      ['tech', 'ループを検知して止める機能（STP など）のある、管理されたスイッチを使う', '正しい。輪ができても、自動で1本を止めます。'],
      ['rule', '会議室など誰でも触れる場所のスイッチは配線を固定し、つなぎ替えは担当者に頼むルールにする', '正しい。つなぎ間違いを防げます。'],
      ['tech', '会議室スイッチの電源を毎晩切る', '違う。ループは電源を入れた時点でまた起きます。'],
      ['tech', 'すべてのPCを固定のIPアドレスにする', '違う。ループはIPアドレスとは関係ありません。'],
      ['rule', 'ケーブルが余ったら、空いているポートに挿しておく決まりにする', '違う。今回の原因そのものです。'],
      ['rule', 'つながらないときは、ルータを再起動する決まりにする', '違う。ループが残っている限り、再起動しても直りません。'],
    ],
  },
  case6: {
    exam: '物理的なセキュリティ：使っていないポートは無効にしておく。有効にするときは申請と台帳で確かめる',
    ref: 'IEEE 802.3、IEEE 802.1X（ポート単位の認証）',
    cause: [
      ['PC3の席のスイッチ1のポート3が、管理者の設定で無効にされていた', '正しい。前の利用者が退職したときの対応でした。'],
      ['PC3のケーブルが壊れていた', '違う。テスタでは8本ともつながっていて、ケーブルを替えても直りませんでした。'],
      ['PC3のIPアドレスが、退職した人と同じだった', '違う。リンクがつながっていないので、IPアドレス以前の問題でした。'],
      ['スイッチ1のポート7が無効だった', '違う。ポート7は使っていないポートで、無効のままが正しい状態です。'],
    ],
    mech: [
      ['ポートが無効だと、ケーブルが正常でもリンクがつながらず、ランプは消えたまま。ケーブルを替えても直らない', '正しい。ポートの状態を見ると分かります。'],
      ['ポートを無効にすると、そのポートだけ速度が10Mbpsに落ちる', '違う。無効のポートは、フレームを送りも受けもしません。'],
      ['ランプが消えていれば、原因は必ずケーブルだ', '違う。今回のように、ポートが無効のこともあります。'],
      ['無効のポートは、PCを再起動すると自動で有効になる', '違う。管理者が設定を変えるまで無効のままです。'],
    ],
    prevent: [
      ['rule', 'ポートを有効にするときは申請を受けて、どの席の何番のポートかを台帳と照らして行う', '正しい。必要なポートだけを有効にできます。'],
      ['tech', '使っていないポートは無効にしておき、つなげる機器を IEEE 802.1X で認証する', '正しい。勝手に機器をつながれるのを防げます。'],
      ['tech', 'スイッチのポートを全部有効にしておく', '違う。誰でも勝手に機器をつなげてしまいます（ポート7を無効にしているのもそのためです）。'],
      ['tech', 'つながらない席には、新しいスイッチを置く', '違う。管理されていない機器が増え、ループなどの原因になります。'],
      ['rule', 'つながらないときは、利用者が自分でケーブルを替える決まりにする', '違う。今回はケーブルが原因ではありませんでした。'],
      ['rule', '退職者が出ても、ポートはそのままにしておく', '違う。空いた席から、知らない機器をつながれるおそれがあります。'],
    ],
  },
};
/*@@REPORTS-END@@*/
