// @title: 物理層 シミュレーター
/* =====================================================================
   テーマ9：物理層（ケーブル・ランプ・ポート・光ファイバ）
   情シスとして「つながらない」「遅い」と呼ばれたとき、ランプ → ケーブル → ポートの順に見て、
   物理的な原因かどうかを切り分けられるようになるテーマ
   ===================================================================== */
const THEME = {
  title: '物理層 シミュレーター',
  sub: 'ランプ・ケーブル・ポートを見て、「線の問題」なのかを見分けよう',
  key: 'netsec-sim-physical-progress-v1',
  tools: ['pc', 'server', 'switch'],
  legend: [['ARP', '#8a4b00'], ['ping', '#0a4a8a'], ['TCP', '#6a1b9a'], ['ICMPエラー', '#a61b1b']],
  features: { phys: true, extraWork: true },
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
// 物理層の確かめ用：PC2台とサーバ、フロアのスイッチ2台を光ファイバ（マルチモード、SFPは1000BASE-SX）でつなぐ
const PHYS_SAMPLE = {
  title: '2フロアの事務所',
  devices: [
    { type: 'pc', name: 'PC1', x: 40, y: 80, ip: '192.168.1.11', prefix: 24, gw: '192.168.1.1' },
    { type: 'pc', name: 'PC2', x: 40, y: 400, ip: '192.168.1.12', prefix: 24, gw: '192.168.1.1' },
    { type: 'switch', name: 'スイッチ1', x: 260, y: 240, phy: { 8: SFP_SX } },
    { type: 'switch', name: 'スイッチ2', x: 520, y: 240, phy: { 8: SFP_SX } },
    { type: 'server', name: 'サーバ', x: 760, y: 240, ip: '192.168.1.10', prefix: 24, gw: '192.168.1.1', listen: [445] },
  ],
  cables: [
    ['PC1', 1, 'スイッチ1', 1, { kind: 'utp', cat: '6', pairs: 4, len: 3, seat: 'ok', print: 'CAT6 UTP 3m' }],
    ['PC2', 1, 'スイッチ1', 2, { kind: 'utp', cat: '5e', pairs: 4, len: 5, seat: 'ok', print: 'CAT5e UTP 5m' }],
    ['スイッチ1', 8, 'スイッチ2', 8, { kind: 'fiber', mode: 'MM', swap: false, len: 40, seat: 'ok', print: 'OM3 LC-LC 40m' }],
    ['サーバ', 1, 'スイッチ2', 1, { kind: 'utp', cat: '6', pairs: 4, len: 2, seat: 'ok', print: 'CAT6 UTP 2m' }],
  ],
};

function physTests({ check, sim, has, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(PHYS_SAMPLE, true);
  const L = (dev, port) => physLinkIn(state, R(dev).id, port);
  const cab = (dev, port) => cableAt(R(dev).id, port);
  const set = (dev, port, v) => { R(dev).phy = R(dev).phy || {}; R(dev).phy[port] = { ...(R(dev).phy[port] || {}), ...v }; };
  const reset = () => loadScenario(PHYS_SAMPLE, true);

  let l = L('PC1', 1);
  check('物理：両方自動は1000Mbps・全二重', l.up && l.speed === 1000 && l.duplex === 'full' && !l.mismatch, JSON.stringify(l));
  check('物理：ケーブルの情報を読み込む', cab('PC1', 1).phy?.print === 'CAT6 UTP 3m');
  set('スイッチ1', 1, { speed: 100, duplex: 'full' });
  l = L('PC1', 1);
  check('物理：片方固定・片方自動 → 自動側は相手の速度で半二重', l.up && l.speed === 100 && l.duplex === 'half' && l.mismatch, JSON.stringify(l));
  check('物理：固定した側は100Mbps・全二重のまま', L('スイッチ1', 1).duplex === 'full' && L('スイッチ1', 1).speed === 100);
  check('物理：食い違い → 全二重側にCRCエラー、半二重側に遅れた衝突', L('スイッチ1', 1).errors.crc > 0 && L('PC1', 1).errors.late > 0);
  set('PC1', 1, { speed: 10, duplex: 'full' });
  check('物理：両方固定で速度が違う → リンクなし', !L('PC1', 1).up);
  set('PC1', 1, { speed: 100, duplex: 'half' });
  l = L('PC1', 1);
  check('物理：両方固定で通信方式が違う → 食い違い', l.up && l.mismatch);
  set('PC1', 1, { speed: 100, duplex: 'full' });
  l = L('PC1', 1);
  check('物理：両方 100・全二重にそろえる → 食い違いなし', l.up && l.speed === 100 && l.duplex === 'full' && !l.mismatch);
  reset();
  cab('PC1', 1).phy.pairs = 2;
  l = L('PC1', 1);
  check('物理：2対のケーブル → 100Mbps（ダウンシフト）', l.up && l.speed === 100 && l.duplex === 'full', JSON.stringify(l));
  cab('PC1', 1).phy.pairs = 4; cab('PC1', 1).phy.cat = '5';
  check('物理：4対ならカテゴリ5でも1000Mbps', L('PC1', 1).speed === 1000);
  cab('PC1', 1).phy.seat = 'loose';
  check('物理：半分抜けている → リンクなし', !L('PC1', 1).up && L('PC1', 1).reason.includes('差し込み'));
  check('物理：半分抜けていると ping は「リンク」で失敗する', (() => { const r = sim('PC1', { kind: 'ping', dst: '192.168.1.10' }, false); return !r.result.ok && has(r, 'リンク'); })());
  cab('PC1', 1).phy.seat = 'cut';
  check('物理：断線 → リンクなし', !L('PC1', 1).up && L('PC1', 1).reason.includes('断線'));
  reset();
  cab('PC1', 1).phy.len = 120;
  l = L('PC1', 1);
  check('物理：100m超 → つながるがCRCエラーが多い', l.up && l.errors.crc > 0 && l.reason.includes('100m'), JSON.stringify(l));
  reset();
  l = L('スイッチ1', 8);
  check('物理：光ファイバ（SX・マルチモード）→ 1000Mbps・全二重', l.up && l.speed === 1000 && l.duplex === 'full', JSON.stringify(l));
  cab('スイッチ1', 8).phy.swap = true;
  check('物理：光の送受信が逆 → 両側ともリンクなし', !L('スイッチ1', 8).up && !L('スイッチ2', 8).up && L('スイッチ1', 8).reason.includes('送信と受信'));
  reset();
  cab('スイッチ1', 8).phy.mode = 'SM';
  check('物理：SFP（SX）とシングルモードのケーブル → リンクなし', !L('スイッチ1', 8).up && L('スイッチ1', 8).reason.includes('合わない'));
  reset();
  check('物理：両方自動なら ping が通る', sim('PC1', { kind: 'ping', dst: '192.168.1.10' }).result.ok);
  R('スイッチ1').down = [1];
  check('物理：無効のポート → リンクなし', !L('PC1', 1).up && L('PC1', 1).reason.includes('無効'));
  reset();

  // ---- 画面：前面パネル ----
  openWindow(R('スイッチ1').id, 'panel');
  check('前面パネル：タブがある', !!$('tab-panel'));
  check('前面パネル：ポート8つとランプ', winBodyEl.querySelectorAll('[data-panel-port]').length === 8 && winBodyEl.querySelectorAll('[data-panel-port] .lamp').length === 8);
  const lamp = (p) => winBodyEl.querySelector(`[data-panel-port="${p}"] .lamp`).classList;
  check('前面パネル：1000Mbpsのリンクは点灯・緑', lamp(1).contains('is-on') && lamp(1).contains('is-g'));
  check('前面パネル：つながっていないポートは消灯', lamp(5).contains('is-off'));
  check('前面パネル：ランプの色は「この教材での決まり」と書く', winBodyEl.textContent.includes('この教材での決まり') && winBodyEl.textContent.includes('メーカー'));
  check('ポートの設定：1000固定は選べない', !!winBodyEl.querySelector('select[name="speed"]') && ![...winBodyEl.querySelectorAll('select[name="speed"] option')].some(o => o.value === '1000'));
  {
    const fm = $('phy-form');
    fm.querySelector('[name="speed"]').value = '100';
    fm.querySelector('[name="duplex"]').value = 'full';
    fm.requestSubmit();
    check('ポートの設定：100・全二重に固定すると、相手（自動）と食い違う', L('PC1', 1).mismatch && L('スイッチ1', 1).speed === 100);
    check('前面パネル：100Mbpsのリンクは橙', lamp(1).contains('is-o'));
    check('前面パネル：ポートの表にエラーの数と食い違いが出る', winBodyEl.textContent.includes('CRCエラー') && winBodyEl.textContent.includes('食い違'));
  }
  reset();
  // ---- 画面：ケーブル ----
  const pick = (dev, port) => { state.selected = { kind: 'cable', id: cab(dev, port).id }; renderInfo(); };
  pick('PC1', 1);
  check('ケーブル：印字・種類・長さが出る', infoBody.textContent.includes('CAT6 UTP 3m') && infoBody.textContent.includes('3m') && infoBody.textContent.includes('4対'));
  cab('PC1', 1).phy.seat = 'loose'; renderInfo();
  check('ケーブル：差し込みが浅いことが分かる', infoBody.textContent.includes('差し込みが浅い'));
  $('reseat-btn').click();
  check('ケーブル：挿し直すとリンクが戻る', L('PC1', 1).up && cab('PC1', 1).phy.seat === 'ok');
  cab('PC1', 1).phy.pairs = 2; pick('PC1', 1);
  $('tester-btn').click();
  {
    const rows = [...infoBody.querySelectorAll('.tester-tbl tbody tr')];
    const bad = rows.filter(r => r.textContent.includes('つながっていない')).map(r => r.cells[0].textContent.trim());
    check('テスタ：8本の線の表が出る', rows.length === 8);
    check('テスタ：2対のケーブルは 4・5・7・8 番がつながっていない', bad.join(',') === '4,5,7,8', bad.join(','));
  }
  const saved = THEME.spares;
  THEME.spares = [{ kind: 'utp', cat: '6', pairs: 4, len: 3, print: 'CAT6 UTP 3m（予備）' }];
  cab('PC1', 1).phy.seat = 'loose'; pick('PC1', 1);
  infoBody.querySelector('[data-spare="0"]').click();
  { const k = cab('PC1', 1).phy;
    check('予備に取り替える：新しいケーブルの情報になり、古い故障が残らない', k.pairs === 4 && k.seat === 'ok' && k.print.includes('予備') && L('PC1', 1).speed === 1000); }
  THEME.spares = saved;
  cab('スイッチ1', 8).phy.swap = true; pick('スイッチ1', 8);
  check('光ファイバ：送受信の向きが分かる', infoBody.textContent.includes('逆'));
  $('swap-btn').click();
  check('光ファイバ：送信と受信を入れ替えるとリンクが戻る', L('スイッチ1', 8).up);
  reset();
  R('スイッチ1').phy[8] = { ...R('スイッチ1').phy[8], sfp: 'LX' };
  openWindow(R('スイッチ1').id, 'panel');
  winBodyEl.querySelector('[data-panel-port="8"]').click();
  check('SFP：入っているSFPの種類が出る', winBodyEl.textContent.includes('1000BASE-LX'));
  winBodyEl.querySelector('[data-spare-sfp="SX"]').click();
  check('SFP：予備のSFP（SX）に取り替えるとリンクが戻る', L('スイッチ1', 8).up && portPhy(R('スイッチ1'), 8).sfp === 'SX');
  closeWindow();
  reset();
  // ---- 速さを測る ----
  openWindow(R('PC1').id, 'comm');
  check('速さを測る：ボタンがある', !!$('speed-btn'));
  closeWindow();
  let m = measureSpeed(cloneWorld(false), R('PC1').id, '192.168.1.10');
  check('速さを測る：すべて1000Mbps・全二重なら900Mbps前後', m.ok && m.mbps >= 850 && m.mbps <= 1000, JSON.stringify(m));
  set('スイッチ1', 1, { speed: 100, duplex: 'full' });
  m = measureSpeed(cloneWorld(false), R('PC1').id, '192.168.1.10');
  check('速さを測る：通信方式の食い違いがあると、とても遅い', m.ok && m.mbps < 10 && m.slowest && m.slowest.reason.includes('食い違'), JSON.stringify(m));
  reset();
  cab('PC1', 1).phy.pairs = 2;
  m = measureSpeed(cloneWorld(false), R('PC1').id, '192.168.1.10');
  check('速さを測る：2対のケーブルがあると100Mbps前後', m.ok && m.mbps >= 80 && m.mbps <= 100, JSON.stringify(m));
  reset();
}

// 余計な作業（原因ではない場所への変更）の数え方
function physScoreTests({ check }) {
  const cs = CASES[0];
  const firstCable = () => state.cables[0];
  const target = () => cableTarget(firstCable());
  const savedCul = cs.culprits;
  cs.culprits = [];
  startCase(cs.id);
  check('余計な作業：ケースの始めは0', state.caseRun.extra === 0);
  physAction('reseat', target(), () => {});
  physAction('reseat', target(), () => {});
  check('余計な作業：同じ場所は1回だけ数える', state.caseRun.extra === 1);
  physAction('portcfg', 'port:だれか:5', () => {});
  check('余計な作業：2回で調べ方は最大★2', investStars({ ...state.caseRun, hints: 0, reports: 1 }) === 2);
  physAction('spare', 'cable:だれか:6', () => {});
  physAction('swap', 'cable:だれか:7', () => {});
  check('余計な作業：4回で調べ方は★1', investStars({ ...state.caseRun, hints: 0, reports: 1 }) === 1);
  cs.culprits = [target()];
  startCase(cs.id);
  physAction('reseat', target(), () => {});
  check('余計な作業：原因の場所を直すのは数えない', state.caseRun.extra === 0 && investStars({ ...state.caseRun, hints: 0, reports: 1 }) === 3);
  check('余計な作業：ケースをやり直すと0に戻る', state.caseRun.extra === 0 && state.caseRun.touched.length === 0);
  cs.culprits = savedCul;
  state.view = 'free'; state.caseId = null;
}


function themeTests({ check, sim, has, caseOk, loadCase, R }) {
  physTests({ check, sim, has, R });
  physScoreTests({ check });
  const cab = (dev, port) => cableAt(R(dev).id, port);
  const P = (dev, port, v) => { const d = R(dev); d.phy = d.phy || {}; d.phy[port] = { ...portPhy(d, port), ...v }; };
  // チュートリアルの配置：全部1000Mbpsでつながる
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);
  check('チュートリアルの配置：PC1→ファイルサーバに ping が届く', sim('PC1', { kind: 'ping', dst: '192.168.10.5' }).result.ok);
  check('チュートリアルの配置：光ファイバのリンクは 1000Mbps', physLinkIn(state, R('スイッチ1').id, 8).speed === 1000);

  loadCase('case1');
  check('ケース1 直す前は不合格（PC2のリンクがない）', !caseOk('case1') && !physLinkIn(state, R('PC2').id, 1).up);
  cab('PC2', 1).phy.seat = 'ok';
  check('ケース1 挿し直すと合格', caseOk('case1'));
  R('スイッチ1').down = [];
  check('ケース1 使っていないポート7を有効にすると不合格', !caseOk('case1'));
  loadCase('case1');
  cab('PC2', 1).phy = { ...SP_LONG };
  check('ケース1 120mの予備（長すぎ）に替えても不合格', !caseOk('case1'));

  loadCase('case2');
  check('ケース2 直す前：pingは通るがPC1は100Mbps', sim('PC1', { kind: 'ping', dst: '192.168.10.5' }).result.ok && physLinkIn(state, R('PC1').id, 1).speed === 100 && !caseOk('case2'));
  check('ケース2 印字は「CAT5e」', cab('PC1', 1).phy.print.includes('CAT5e'));
  cab('PC1', 1).phy = { ...SP_FLAT };
  check('ケース2 2対のフラットケーブルに替えても不合格', !caseOk('case2'));
  cab('PC1', 1).phy = { ...SP_LONG };
  check('ケース2 120mのケーブルでは1000Mbpsでも長すぎてエラー', physLinkIn(state, R('PC1').id, 1).errors.crc > 0);
  cab('PC1', 1).phy = { ...SP_LONG };
  check('ケース2 120mの予備（長すぎ）に替えても不合格', !caseOk('case2'));
  cab('PC1', 1).phy = { ...SP_CAT5E };
  check('ケース2 4対のCAT5eに替えると合格', caseOk('case2'));

  loadCase('case3');
  check('ケース3 直す前：pingは通るが食い違い', sim('PC1', { kind: 'ping', dst: '192.168.10.5' }).result.ok && physLinkIn(state, R('ファイルサーバ').id, 1).mismatch && !caseOk('case3'));
  check('ケース3 自動側（ファイルサーバ）は半二重', physLinkIn(state, R('ファイルサーバ').id, 1).duplex === 'half');
  P('スイッチ2', 1, { speed: 'auto', duplex: 'auto' });
  check('ケース3 スイッチ2を自動に戻すと合格', caseOk('case3'));
  loadCase('case3');
  P('ファイルサーバ', 1, { speed: 100, duplex: 'full' });
  check('ケース3 両側を100Mbps・全二重にそろえても合格', caseOk('case3'));
  loadCase('case3');
  P('ファイルサーバ', 1, { speed: 100, duplex: 'half' });
  check('ケース3 サーバを100・半二重に固定しても食い違ったままで不合格', !caseOk('case3'));
  loadCase('case3');
  P('スイッチ2', 1, { speed: 10, duplex: 'full' }); P('ファイルサーバ', 1, { speed: 10, duplex: 'full' });
  check('ケース3 両側を10Mbpsにそろえても遅いので不合格', !caseOk('case3'));
  loadCase('case3');
  P('スイッチ2', 1, { speed: 100, duplex: 'half' }); P('ファイルサーバ', 1, { speed: 100, duplex: 'half' });
  check('ケース3 両側を半二重にそろえても不合格', !caseOk('case3'));

  loadCase('case4');
  check('ケース4 直す前は不合格（両側のランプが消える）', !caseOk('case4') && !physLinkIn(state, R('スイッチ1').id, 8).up && !physLinkIn(state, R('スイッチ2').id, 8).up);
  cab('スイッチ1', 8).phy.swap = false;
  check('ケース4 送受信を入れ替えると合格', caseOk('case4'));
  loadCase('case4');
  P('スイッチ1', 8, { sfp: 'LX' });
  cab('スイッチ1', 8).phy.swap = false;
  check('ケース4 SFPをLXに替えると、マルチモードと合わず不合格', !caseOk('case4'));

  loadCase('case5');
  check('ケース5 直す前は不合格（ループ）', !caseOk('case5') && hasSwitchLoop(state));
  state.cables = state.cables.filter(c => c !== cab('スイッチ1', 4));
  check('ケース5 ケーブルを1本抜くと合格', caseOk('case5'));

  loadCase('case6');
  check('ケース6 直す前は不合格', !caseOk('case6'));
  check('ケース6 ケーブルは正常', cablePhy(cab('PC3', 1)).seat === 'ok' && cablePhy(cab('PC3', 1)).pairs === 4);
  R('スイッチ1').down = [];
  check('ケース6 ポート7まで有効にすると不合格', !caseOk('case6'));
  R('スイッチ1').down = [7];
  check('ケース6 ポート3だけ有効にすると合格', caseOk('case6'));
  // 評価の決め方の説明と記録
  check('評価の決め方に「余計な作業」が書いてある', reportRule().includes('余計な作業'));
  loadCase('case1');
  state.caseRun.extra = 2;
  caseSolved(currentCase(), state.caseRun);
  check('解決の記録に余計な作業の回数が出る', logList.textContent.includes('余計な作業 2 回'));
  state.reportOpen = false;
  // 自由に試す：予備の棚がある
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);
  state.selected = { kind: 'cable', id: cab('PC1', 1).id }; renderInfo();
  check('自由に試す：予備の棚に4種類', infoBody.querySelectorAll('[data-spare]').length === 4);
  check('画面の節番号には「未確認」の印', CASES.every(c => !/d+.d+/.test(c.explain.refs) || c.explain.refs.includes('未確認')) && Object.values(REPORTS).every(r => !/d+.d+/.test(r.ref) || r.ref.includes('未確認')));
  check('ケース5のヒントはランプの点滅に頼らない', !CASES[4].hints[0].includes('ランプ'));
  state.selected = null;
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
