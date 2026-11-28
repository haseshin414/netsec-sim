// @title: DHCP シミュレーター
/* =====================================================================
   テーマ7：DHCP（IPアドレスの自動設定）
   ===================================================================== */
const THEME = {
  title: 'DHCP シミュレーター',
  sub: 'PCがIPアドレスを自動で受け取るまでの4つのメッセージと、リレー・偽のDHCPサーバを見てみよう',
  key: 'netsec-sim-dhcp-progress-v1',
  tools: ['pc', 'server', 'switch', 'router'],
  legend: [['DHCP', '#1d6b35'], ['ARP', '#8a4b00'], ['ping', '#0a4a8a'], ['TCP', '#6a1b9a'], ['ICMPエラー', '#a61b1b']],
  features: { dhcp: true },
  homeIntro: `<p>PCをネットワークにつなぐと、IPアドレス・サブネットマスク・デフォルトゲートウェイが自動で設定されます。これは <strong>DHCP</strong> のはたらきです。<strong>DISCOVER → OFFER → REQUEST → ACK</strong> の4つのメッセージで、DHCPサーバからアドレスを借ります。その流れを1コマずつ見る教材です。</p>`,
  tutBlurb: 'ガイドに沿って、PC1がDHCPサーバからIPアドレスを受け取る4つのメッセージを見て、サーバの「貸し出し表」を確かめます（約5分）。',
  freeBlurb: 'サンプルを読み込み、PCの「基本設定」で「DHCPで受け取る」を選んで、アドレスを受け取り直したり、DHCPサーバの範囲を変えたりして試します。',
  learn: [
    'PCがIPアドレスを自動で受け取るまでの4つのメッセージ（DISCOVER・OFFER・REQUEST・ACK）',
    'ルータを越えて受け取るための「DHCPリレー」と、サーバの貸し出し表',
    '持ち込まれた機器が偽のDHCPサーバになる危険と、その防ぎ方',
  ],
  caseSteps: [
    '問い合わせを読み、困っている人のPCを <strong>ダブルクリック →「通信を試す」→「IPアドレスを受け取り直す」</strong> で、何が起きるか確かめる',
    '受け取ったアドレス・ゲートウェイと記録を見て、DHCPサーバの <strong>範囲・貸し出し表</strong> や、ルータの <strong>DHCPリレー</strong> を確かめる',
    '直したら、もう一度受け取り直して通信を試し、<strong>「対応完了を報告」</strong> を押す',
  ],
  info: {},
  tutorialRun({ check, R, NT }) {
    openWindow(R('PC1').id);
    check('チュートリアル2へ進む', $('guide').textContent.includes(`2 / ${NT}`));
    $('tab-comm').click();
    check('チュートリアル3へ進む', $('guide').textContent.includes(`3 / ${NT}`));
    $('dhcp-btn').click();
    check('DHCPで再生が始まり、チュートリアル4へ', state.busy && $('guide').textContent.includes(`4 / ${NT}`));
    check('吹き出しが出る', bubbles.children.length > 0);
    $('end-btn').click();
    check('「最後まで」で再生が終わり、チュートリアル5へ', !state.busy && $('guide').textContent.includes(`5 / ${NT}`));
    check('PC1がアドレスを受け取った', R('PC1').ifaces[0].ip === '192.168.1.100' && R('PC1').gw === '192.168.1.1');
    openWindow(R('DHCPサーバ').id, 'dhcpd');
    check('チュートリアル6（最後）へ', $('guide').textContent.includes(`6 / ${NT}`));
    check('貸し出し表に PC1 が載る', winBodyEl.textContent.includes('192.168.1.100') && winBodyEl.textContent.includes('PC1'));
  },
  uiFix({ R }) {
    // ケース1：1階の範囲のデフォルトゲートウェイを直す
    openWindow(R('DHCPサーバ').id, 'dhcpd');
    const fm = winBodyEl.querySelector('.pool-form[data-pool="0"]');
    fm.querySelector('[name="gw"]').value = '192.168.10.1';
    fm.requestSubmit();
  },
};

const DH = (name, x, y) => ({ type: 'pc', name, x, y, dhcp: true, ip: '', prefix: 24, gw: '' });
THEME.tutSample = {
  title: 'DHCPのある事務所',
  devices: [
    DH('PC1', 40, 80), DH('PC2', 40, 400),
    { type: 'switch', name: 'スイッチ1', x: 240, y: 240 },
    { type: 'server', name: 'DHCPサーバ', x: 240, y: 520, ip: '192.168.1.5', prefix: 24, gw: '192.168.1.1',
      dhcpd: { pools: [{ net: '192.168.1.0', prefix: 24, start: '192.168.1.100', end: '192.168.1.199', gw: '192.168.1.1' }], bindings: {} } },
    { type: 'router', name: 'ルータ1', x: 440, y: 240, ifaces: [{ ip: '192.168.1.1', prefix: 24 }, { ip: '192.168.2.1', prefix: 24 }] },
    { type: 'server', name: '業務サーバ', x: 680, y: 240, ip: '192.168.2.10', prefix: 24, gw: '192.168.2.1', listen: [443] },
  ],
  cables: [['PC1', 1, 'スイッチ1', 1], ['PC2', 1, 'スイッチ1', 2], ['DHCPサーバ', 1, 'スイッチ1', 3], ['スイッチ1', 8, 'ルータ1', 1], ['ルータ1', 2, '業務サーバ', 1]],
};
const SAMPLES = { office: THEME.tutSample, lan: BASE_SAMPLES.lan, routed: BASE_SAMPLES.routed };

Object.assign(THEME.info, {
  home: `
    <h3>この教材について</h3>
    <p>DHCP（Dynamic Host Configuration Protocol）で、PCがIPアドレスを自動で受け取る様子を、1コマずつ目で見て確かめる教材です。</p>
    <ol>
      <li><strong>DISCOVER</strong>：PCが「使えるアドレスをください」と全員宛てに送る（まだアドレスがないので送信元は 0.0.0.0）</li>
      <li><strong>OFFER</strong>：DHCPサーバが「このアドレスはどうですか」と提案する</li>
      <li><strong>REQUEST</strong>：PCが「それにします」と全員宛てに送る</li>
      <li><strong>ACK</strong>：サーバが確定し、貸し出し表に記録する</li>
    </ol>
    <p>別のネットワークにあるDHCPサーバには、ルータの <strong>DHCPリレー</strong> が取り次ぎます。</p>
    <div class="note"><strong>注意：</strong>ブラウザの中だけで動く疑似シミュレーションです。本物の通信は一切行いません。</div>
    <p class="source">根拠：RFC 2131（DHCP）、RFC 2132（オプション）、RFC 1542（リレー）、RFC 3927（リンクローカルアドレス）<br>用語：${BOOK} 5章 IPに関連する技術（章番号は目安・未確認）</p>`,
  free: `
    <h3>自由に試す</h3>
    <ul>
      <li>サンプル「DHCPのある事務所」を読み込み、PC1とPC2で、それぞれ「IPアドレスを受け取り直す（DHCP）」を押してみる</li>
      <li>DHCPサーバの範囲（プール）を2つだけにして、3台目が受け取れないとどうなるか試す</li>
      <li>DHCPサーバを別のネットワークに移し、ルータの「ポートの設定」で DHCPリレーの宛先を入れてみる</li>
    </ul>
    <div class="note"><strong>単純化：</strong>DHCPは、アドレスを初めて受け取る流れ（DISCOVER〜ACK）だけを再現しています。貸し出し期間の更新（RENEW）、返却（RELEASE）、使用中かどうかの確認（サーバのping、PCのARPによる確認。RFC 2131 2.2節・4.4.1節、RFC 5227）、DNSサーバなどのほかのオプションは再現していません。PCは、最初に届いたOFFERを選びます。DHCPサーバから返事がないときは、169.254.0.0/16 のアドレス（リンクローカルアドレス）を自分で決めます（RFC 3927）。DHCPサーバのOFFERとACKは、全員宛てで返します（RFC 2131 4.1節では、PCの求めに応じて相手のMACアドレス宛てに返すこともできる）。</div>
    <p class="source">根拠：RFC 2131 3.1節・4.1節・4.3節、RFC 3927</p>`,
  pc: INFO.pc + `
    <h3>DHCPで受け取る</h3>
    <p>「基本設定」で「DHCPで受け取る」を選ぶと、IPアドレス・サブネットマスク・デフォルトゲートウェイを、DHCPサーバから受け取ります。「通信を試す」タブの「IPアドレスを受け取り直す（DHCP）」で、受け取り直せます。</p>
    <p class="source">根拠：RFC 2131 3.1節</p>`,
  router: INFO.router + `
    <h3>DHCPリレー</h3>
    <p>DISCOVER は全員宛て（ブロードキャスト）なので、ルータを越えません。DHCPサーバが別のネットワークにあるときは、ルータのポートに <strong>DHCPリレーの宛先</strong>（DHCPサーバのIPアドレス）を設定します。ルータは、受け取ったポートのアドレスを「どのネットワークからの問い合わせか」（giaddr）として書き込み、DHCPサーバへ1対1で取り次ぎます。サーバは giaddr を見て、どの範囲からアドレスを選ぶかを決めます。</p>
    <p class="source">根拠：RFC 2131 4.1節、RFC 1542 4節</p>`,
  wifi: `
    <h3>無線LANルータ</h3>
    <p>家庭用の無線LANルータです。多くの製品は、最初からDHCPサーバとして動き、つながった機器に自分のネットワークのアドレスを配ります。会社のネットワークに持ち込んでつなぐと、会社のDHCPサーバより先に返事をしてしまい、PCが間違ったアドレスやゲートウェイを受け取ることがあります（偽のDHCPサーバ）。</p>
    <p class="source">根拠：RFC 2131 7節（セキュリティ：許可のないDHCPサーバ）</p>`,
});

/* =====================================================================
   ケース（会社・人物・出来事はすべて架空）
   ===================================================================== */
// 会社のネットワーク：1階（192.168.10.0/24、ポート1）、サーバ室（192.168.30.0/24、ポート2）、2階（192.168.20.0/24、ポート3）
const POOL1 = { net: '192.168.10.0', prefix: 24, start: '192.168.10.100', end: '192.168.10.199', gw: '192.168.10.1' };
const POOL2 = { net: '192.168.20.0', prefix: 24, start: '192.168.20.100', end: '192.168.20.199', gw: '192.168.20.1' };
function dhNet({ f1 = [], f2 = null, helper1 = '192.168.30.5', helper3 = '192.168.30.5', pools = [POOL1, POOL2], bindings = {}, dhcpIp = '192.168.30.5', extra = [] }) {
  const devices = [], cables = [];
  const y1 = f2 ? [40, 200] : [40, 200, 360, 520];
  f1.forEach((h, k) => { devices.push({ ...(h.dhcp === false ? { type: h.type || 'pc', ip: h.ip, prefix: 24, gw: h.gw || '' } : DH(h.name, 0, 0)), look: h.look, listen: h.listen || [], name: h.name, x: 40, y: y1[k] }); cables.push([h.name, 1, '1階スイッチ', k + 1]); });
  devices.push({ type: 'switch', name: '1階スイッチ', x: 200, y: f2 ? 120 : 200 });
  devices.push({ type: 'router', name: 'コアルータ', x: 360, y: 300,
    ifaces: [{ ip: '192.168.10.1', prefix: 24, helper: helper1 }, { ip: '192.168.30.1', prefix: 24 }, { ip: '192.168.20.1', prefix: 24, helper: helper3 }] });
  cables.push(['1階スイッチ', 8, 'コアルータ', 1]);
  if (f2) {
    devices.push({ type: 'switch', name: '2階スイッチ', x: 200, y: 480 });
    cables.push(['2階スイッチ', 8, 'コアルータ', 3]);
    f2.forEach((h, k) => { devices.push({ ...DH(h.name, 40, [400, 560][k]) }); cables.push([h.name, 1, '2階スイッチ', k + 1]); });
  }
  devices.push({ type: 'switch', name: 'サーバ室スイッチ', x: 540, y: 300 });
  cables.push(['コアルータ', 2, 'サーバ室スイッチ', 8]);
  devices.push({ type: 'server', name: 'DHCPサーバ', x: 720, y: 140, ip: dhcpIp, prefix: 24, gw: '192.168.30.1', dhcpd: { pools: JSON.parse(JSON.stringify(pools)), bindings: { ...bindings } } });
  devices.push({ type: 'server', name: '業務サーバ', x: 720, y: 460, ip: '192.168.30.10', prefix: 24, gw: '192.168.30.1', listen: [443] });
  cables.push(['DHCPサーバ', 1, 'サーバ室スイッチ', 1], ['業務サーバ', 1, 'サーバ室スイッチ', 2]);
  extra.forEach(e => e(devices, cables));
  return { devices, cables };
}
const SRV = '192.168.30.10';
const reach = (c, names) => names.map(n => [`${n} → 業務サーバ（443番）`, c.tcp(n, SRV, 443)]);

const CASES = [
  {
    id: 'ajisai', level: 1,
    company: 'あじさい薬局',
    title: 'ルータを入れ替えたら、業務サーバにつながらない',
    ticket: {
      from: '薬局長 安達さん',
      body: [
        '週末に、業者さんがルータを新しいものに入れ替えました。新しいルータのアドレスは 192.168.10.1 だそうです（古いルータは 192.168.10.254 でした）。',
        '月曜の朝、PCを起動すると、IPアドレスは付いているようなのですが、サーバ室の業務サーバ（192.168.30.10）につながりません。',
        'PCの設定は「自動（DHCP）」のままで、だれも変えていません。',
      ],
    },
    hints: [
      '受付PCの「通信を試す」で「IPアドレスを受け取り直す（DHCP）」を押しましょう。受け取ったアドレスとデフォルトゲートウェイは何ですか（「基本設定」タブでも見られます）。',
      'PCに配られたデフォルトゲートウェイは、どこから来たのでしょうか。DHCPサーバの「DHCPサーバ」タブで、1階の範囲の設定を見ましょう。',
      'DHCPサーバの 192.168.10.0/24 の範囲の「デフォルトゲートウェイ（ルータ）」を 192.168.10.1 に直して保存します。',
    ],
    scenario: dhNet({
      f1: [{ name: '受付PC' }, { name: '調剤PC1' }, { name: '調剤PC2' }],
      pools: [{ ...POOL1, gw: '192.168.10.254' }, POOL2],
    }),
    checks: (c) => [
      ['DHCPで受け取る全員がアドレスを受け取れる', c.renewAll()],
      ...reach(c, ['受付PC', '調剤PC1', '調剤PC2']),
    ],
    explain: {
      cause: 'DHCPサーバが配る「デフォルトゲートウェイ（ルータ）」が、古いルータのアドレス 192.168.10.254 のままでした。',
      why: 'PCは、IPアドレスと一緒に、DHCPサーバからデフォルトゲートウェイも受け取ります（DHCPの「ルータ」オプション）。PCは別のネットワーク（サーバ室）宛てのパケットを 192.168.10.254 に預けようとしますが、その機器はもういないのでARPに返事がなく、送れませんでした。アドレスの受け取り自体は、ルータのDHCPリレーが働くので成功していました。',
      fix: 'DHCPサーバの1階の範囲のデフォルトゲートウェイを 192.168.10.1 にして、PCが受け取り直す。',
      caution: '実際には、PCは貸し出し期間の途中でアドレスを更新するまで、古い設定を使い続けることがあります。設定を直したあと、PCを再起動するか、受け取り直し（Windowsなら ipconfig /renew）をします。',
      prevent: ['ルータの入れ替え手順に、DHCPサーバのゲートウェイの設定を入れる', '新しいルータに、古いルータと同じアドレスを付ける方法もある', '入れ替えの後、DHCPのPCで実際に通信できるか確かめる'],
      exam: 'DHCPで配る情報（IPアドレス、サブネットマスク、デフォルトゲートウェイ、DNSサーバ）は、午前問題でよく問われます。',
      refs: 'RFC 2132 3.5節（ルータのオプション）、RFC 2131 3.1節',
    },
  },
  {
    id: 'komachi', level: 1,
    company: 'こまち旅館',
    title: '新しいタブレットを入れたら、何台かつながらない',
    ticket: {
      from: '女将 小松さん',
      body: [
        '先週、宴会場でイベントがあり、業者さんの機械をたくさん館内のネットワークにつなぎました（もう片付けました）。',
        '今朝、フロントの端末を入れ替えたところ、何台かがネットワークにつながりません。画面には「169.254.○.○」というアドレスが出ています。',
      ],
    },
    hints: [
      'つながらない端末で「IPアドレスを受け取り直す（DHCP）」を押し、記録を追いましょう。DHCPサーバは、なぜ返事をしないのでしょうか。',
      'DHCPサーバの「DHCPサーバ」タブで、1階の範囲と貸し出し表を見ましょう。貸し出し表の「持ち主」が分からない行は、だれのものでしょうか。',
      '範囲が 192.168.10.100〜192.168.10.103 の4つしかありません。範囲の最後を 192.168.10.199 に広げて保存します（片付けた機械の分を貸し出し表から消す方法もあります）。',
    ],
    scenario: dhNet({
      f1: [{ name: 'フロント1' }, { name: 'フロント2' }, { name: 'フロント3' }, { name: '事務所PC' }],
      pools: [{ ...POOL1, end: '192.168.10.103' }, POOL2],
      bindings: { '02:00:5e:10:00:01': '192.168.10.100', '02:00:5e:10:00:02': '192.168.10.101', '02:00:5e:10:00:03': '192.168.10.102' },
    }),
    checks: (c) => [
      ['DHCPで受け取る全員がアドレスを受け取れる', c.renewAll()],
      ['アドレスの重複がない', c.noDuplicate()],
      ...reach(c, ['フロント1', 'フロント2', 'フロント3', '事務所PC']),
    ],
    explain: {
      cause: 'DHCPサーバの1階の範囲が4つ（192.168.10.100〜103）しかなく、そのうち3つが、イベントで使った業者の機械に貸し出されたままでした。',
      why: 'DHCPサーバは、貸し出したアドレスを貸し出し期間が終わるまで、ほかの機器には貸しません。空きがなくなると、DISCOVER に返事をしなくなります。DHCPサーバから返事がないPCは、169.254.0.0/16 のアドレス（リンクローカルアドレス）を自分で決めて使いますが、このアドレスでは、ルータを越えた通信はできません。',
      fix: '範囲を広げる（例：192.168.10.100〜199）。または、もう使わない機械の貸し出しを消す。',
      caution: '貸し出し表を消すと、まだ使っている機器と同じアドレスを、別の機器に貸してしまうおそれがあります。実際には、範囲を広げるか、貸し出し期間が終わるのを待つほうが安全です。',
      prevent: ['範囲は、つなぐ機器の数に余裕を持たせる', '来客用・イベント用の機器は、別のネットワーク（ゲスト用）につなぐ', '機器の出入りが多いネットワークは、貸し出し期間を短くする'],
      exam: '169.254.0.0/16 のアドレスが付いたら「DHCPサーバから返事がなかった」と分かることは、トラブルの切り分けでよく使います。',
      refs: 'RFC 2131 4.3.1節（DISCOVERへの返事）、RFC 3927 2.1節（リンクローカルアドレス）',
    },
  },
  {
    id: 'fuji', level: 2,
    company: 'ふじ印刷',
    title: '2階に増やした席だけ、アドレスがもらえない',
    ticket: {
      from: '総務 藤田さん',
      body: [
        '2階に席を増やし、業者さんに2階用のネットワーク（192.168.20.0/24）を作ってもらいました。コアルータのポート3につながっています。',
        'DHCPサーバ（サーバ室）には、2階用の範囲を私が追加しました。',
        'でも、2階のPCは「169.254.○.○」のアドレスになってしまいます。1階のPCは問題ありません。',
      ],
    },
    hints: [
      '2階PC1で「IPアドレスを受け取り直す（DHCP）」を押し、DISCOVER がどこまで届くかを追いましょう。',
      'DISCOVER は全員宛てなので、ルータを越えません。1階のPCの DISCOVER は、なぜサーバ室のDHCPサーバに届くのでしょうか。コアルータの「ポートの設定」で、ポート1とポート3を比べましょう。',
      'コアルータの「ポートの設定」で、ポート3の「DHCPリレーの宛先」に 192.168.30.5（DHCPサーバ）を入れて保存します。',
    ],
    scenario: dhNet({ f1: [{ name: '1階PC1' }, { name: '1階PC2' }], f2: [{ name: '2階PC1' }, { name: '2階PC2' }], helper3: '' }),
    checks: (c) => [
      ['DHCPで受け取る全員がアドレスを受け取れる', c.renewAll()],
      ...reach(c, ['1階PC1', '1階PC2', '2階PC1', '2階PC2']),
    ],
    explain: {
      cause: 'コアルータのポート3（2階）に、DHCPリレーの設定がありませんでした。',
      why: 'DISCOVER は全員宛て（ブロードキャスト）なので、ルータはふつう次のネットワークへ転送しません。1階のポートにはDHCPリレーの設定があり、ルータがサーバ室のDHCPサーバへ取り次いでいました。2階のポートにはそれがないため、DISCOVER はルータで止まり、DHCPサーバに届きませんでした。',
      fix: 'コアルータのポート3に、DHCPリレーの宛先 192.168.30.5 を設定する。',
      prevent: ['ネットワークを増やす作業の手順書に、DHCPリレーの設定を入れる', 'DHCPサーバの範囲の追加と、ルータのリレーの設定は、セットで確かめる'],
      exam: '「ブロードキャストはルータを越えない」「別のネットワークのDHCPサーバにはリレーが必要」は、午前問題の定番です。',
      refs: 'RFC 2131 4.1節（リレー経由の問い合わせ）、RFC 1542 4節（リレーの動き）、RFC 1812 4.2.2.11節（ブロードキャストは転送しない）',
    },
  },
  {
    id: 'satsuki', level: 2,
    company: 'さつき税理士法人',
    title: '朝いちばんのPCだけ、印刷が変になる',
    ticket: {
      from: '事務長 佐藤さん',
      body: [
        '昨日、複合機を新しくし、業者さんが複合機に 192.168.10.100 を固定で設定しました。',
        '今朝から、「印刷が別の人のPCに飛んでいるようだ」「ときどき印刷できない」という声があります。',
        'PCはすべて「自動（DHCP）」です。',
      ],
    },
    hints: [
      'PCで順番に「IPアドレスを受け取り直す（DHCP）」を押し、受け取ったアドレスを複合機のアドレスと比べましょう。',
      'DHCPサーバの1階の範囲は 192.168.10.100 から始まっています。複合機の固定のアドレスと重なっていませんか。',
      'DHCPサーバの1階の範囲の最初を 192.168.10.101 以上（例：192.168.10.110）に直して保存します。',
    ],
    scenario: dhNet({
      f1: [{ name: '税理士PC-A' }, { name: '税理士PC-B' }, { name: '事務PC' }, { name: '複合機', dhcp: false, look: 'printer', ip: '192.168.10.100', gw: '192.168.10.1', listen: [9100] }],
    }),
    checks: (c) => [
      ['DHCPで受け取る全員がアドレスを受け取れる', c.renewAll()],
      ['アドレスの重複がない', c.noDuplicate()],
      ['税理士PC-A → 複合機（9100番：印刷）', c.tcp('税理士PC-A', c.ipOf('複合機'), 9100)],
      ['事務PC → 複合機（9100番：印刷）', c.tcp('事務PC', c.ipOf('複合機'), 9100)],
      ...reach(c, ['税理士PC-A', '税理士PC-B', '事務PC']),
    ],
    explain: {
      cause: '複合機に固定で付けた 192.168.10.100 が、DHCPサーバが配る範囲（192.168.10.100〜199）の中にありました。DHCPサーバは、同じアドレスを最初に受け取ったPCにも配ってしまいました。',
      why: 'DHCPサーバは、自分の貸し出し表だけを見て空いているアドレスを選びます。手で固定したアドレスは貸し出し表に載らないので、DHCPサーバは知りません。同じアドレスの機器が2台あると、ARPの返事がどちらから来るかで、印刷のデータが届く先が変わります（テーマ1のケース2と同じ）。',
      fix: 'DHCPサーバの範囲を、固定のアドレスと重ならないようにする（例：192.168.10.110〜199）。',
      caution: '実際のDHCPサーバの多くは、貸す前にそのアドレスにpingを送って使われていないかを確かめ、PCも受け取ったアドレスをARPで確かめます（RFC 2131 2.2節・4.4.1節、RFC 5227）。この教材では、その確認を再現していません。それでも重なりは起こりうるので、範囲の設計で防ぎます。',
      prevent: ['固定で使うアドレス（サーバ、プリンタ、ルータ）と、DHCPで配る範囲を分けて、台帳に書く', '複合機などは、DHCPの「予約」（決まった機器に決まったアドレスを配る）を使う方法もある'],
      exam: 'IPアドレスの重複の原因として、DHCPの範囲と固定のアドレスの重なりはよく出ます。',
      refs: 'RFC 2131 2.2節・4.4.1節（使用中かどうかの確認）、RFC 5227（ARPによる重複の検出）',
    },
  },
  {
    id: 'hamayu', level: 3,
    company: 'はまゆう英会話教室',
    title: '教室のPCが、ときどきおかしなアドレスになる',
    ticket: {
      from: '教室長 浜田さん',
      body: [
        '今週から、教室のPCが「インターネットにも、予約システム（業務サーバ）にもつながらない」ことがあります。',
        '確認すると、PCのアドレスが 192.168.0.○ になっていました。うちのネットワークは 192.168.10.○ のはずです。',
        'そういえば、講師の一人が「教室のWi-Fiが弱いので、家の無線LANルータを持ってきてつないだ」と言っていました。',
      ],
    },
    hints: [
      '教室PC1で「IPアドレスを受け取り直す（DHCP）」を押し、記録を追いましょう。OFFER は、だれから届いていますか。',
      '持ち込まれた無線LANルータが、DHCPサーバとして返事をしています。社外の機器なので設定は変えられません。1階スイッチで、この機器からのDHCPの返事を止める方法はないでしょうか。',
      '1階スイッチの「DHCPスヌーピング」を「使う」にし、信頼するポートに、コアルータにつながるポート8だけを選んで保存します（無線LANルータのポートを無効にする方法もあります）。',
    ],
    scenario: dhNet({
      f1: [{ name: '教室PC1' }, { name: '教室PC2' }, { name: '受付PC' }],
      extra: [(D, C) => {
        D.push({ type: 'server', look: 'wifi', name: '持ち込みの無線LANルータ', x: 360, y: 40, ip: '192.168.0.1', prefix: 24, gw: '', locked: true,
          dhcpd: { pools: [{ net: '192.168.0.0', prefix: 24, start: '192.168.0.2', end: '192.168.0.50', gw: '192.168.0.1' }], bindings: {} } });
        C.push(['持ち込みの無線LANルータ', 1, '1階スイッチ', 5]);
      }],
    }),
    checks: (c) => [
      ['DHCPで受け取る全員がアドレスを受け取れる', c.renewAll()],
      ['全員が会社のネットワークのアドレス（192.168.10.○）を受け取る', ['教室PC1', '教室PC2', '受付PC'].every(n => c.ipOf(n).startsWith('192.168.10.'))],
      ...reach(c, ['教室PC1', '教室PC2', '受付PC']),
    ],
    explain: {
      cause: '講師が持ち込んだ無線LANルータが、DHCPサーバとして動いていました。サーバ室の本物のDHCPサーバより近いので、先に OFFER を返し、PCは最初に届いたその提案（192.168.0.○、ゲートウェイ 192.168.0.1）を選んでいました。',
      why: 'DHCPには、返事をしたサーバが本物かどうかを確かめる仕組みがありません。PCは最初に届いた OFFER を選びます。偽のDHCPサーバが、自分をデフォルトゲートウェイやDNSサーバとして配ると、PCの通信をすべて自分に向けさせることもできます（中間者攻撃）。今回は悪意のない持ち込みでしたが、攻撃者が同じことをすると、通信の盗み見や偽サイトへの誘導に使われます。',
      fix: '1階スイッチでDHCPスヌーピングを使い、信頼するポートをコアルータの方向（ポート8）だけにする。または、無線LANルータのつながったポートを無効にする（そして持ち主に返す）。',
      caution: '実際には、持ち込みの無線LANルータは取り外し、使うならDHCPサーバの機能を止めた「アクセスポイントモード」にします。DHCPスヌーピングの設定の名前や方法は、スイッチの製品によって異なります。',
      prevent: ['会社のネットワークに、許可のない機器をつながせない（持ち込みのルールと、つないだ機器の検知）', 'スイッチでDHCPスヌーピングを使う', '使っていない情報コンセントやスイッチのポートは無効にしておく'],
      exam: '偽のDHCPサーバ（不正なDHCPサーバ）と DHCPスヌーピングは、LANの中の攻撃と対策として午後問題に出ることがあります。',
      refs: 'RFC 2131 7節（セキュリティ）、RFC 2131 3.1節（最初の提案を選ぶ）',
    },
  },
  {
    id: 'izumi', level: 3,
    company: 'いずみ工業',
    title: 'DHCPサーバを新しくしたら、2階だけつながらない',
    ticket: {
      from: '情報システム担当 泉さん',
      body: [
        '先週末、古いDHCPサーバ（192.168.30.4）を止めて、新しいDHCPサーバ（192.168.30.5）に切り替えました。範囲の設定は、古いサーバの画面を見ながら手で入れ直しました。',
        '1階のPCは問題ありません。2階のPCは「169.254.○.○」になってしまいます。',
        'コアルータの設定は、1階のポートだけ直した気がします。',
      ],
    },
    hints: [
      '2階PC1で「IPアドレスを受け取り直す（DHCP）」を押し、コアルータがどこへ取り次いでいるかを見ましょう。',
      'コアルータのポート3のリレーの宛先を直したら、もう一度受け取り直して、業務サーバへ接続してみましょう。直すところは1つではありません。',
      'コアルータのポート3の「DHCPリレーの宛先」を 192.168.30.5 にします。さらに、DHCPサーバの 192.168.20.0/24 の範囲のデフォルトゲートウェイが 192.168.2.1（打ち間違い）なので、192.168.20.1 に直します。',
    ],
    scenario: dhNet({
      f1: [{ name: '1階PC1' }, { name: '1階PC2' }], f2: [{ name: '2階PC1' }, { name: '2階PC2' }],
      helper3: '192.168.30.4',
      pools: [POOL1, { ...POOL2, gw: '192.168.2.1' }],
    }),
    checks: (c) => [
      ['DHCPで受け取る全員がアドレスを受け取れる', c.renewAll()],
      ...reach(c, ['1階PC1', '1階PC2', '2階PC1', '2階PC2']),
    ],
    explain: {
      cause: '2つありました。①コアルータのポート3（2階）のDHCPリレーの宛先が、止めた古いDHCPサーバ（192.168.30.4）のままだった。②新しいDHCPサーバの2階の範囲のデフォルトゲートウェイが、192.168.2.1 と打ち間違えられていた。',
      why: '①のため、2階の DISCOVER は、もういない古いサーバへ取り次がれ、返事がありませんでした。①を直すとアドレスは受け取れますが、②のため、2階のPCは存在しないゲートウェイにパケットを預けようとして、業務サーバに届きません。',
      fix: 'ポート3のリレーの宛先を 192.168.30.5 にし、2階の範囲のゲートウェイを 192.168.20.1 にする。',
      prevent: ['サーバの切り替えでは、そのサーバのアドレスを書いている場所（ルータのリレー、ファイアウォールのルールなど）を洗い出す', '新しいサーバに、古いサーバと同じアドレスを付ける方法もある', '設定は手で入れ直さず、書き出し・読み込みの機能を使う', '切り替えの後、すべてのネットワークのPCで確かめる'],
      exam: '「1つ直したら次の問題が見える」という切り分けは、午後問題でも実務でもよくあります。層の下から順に（アドレスを受け取れるか → ゲートウェイに届くか → 相手に届くか）確かめましょう。',
      refs: 'RFC 2131 4.1節、RFC 1542 4節、RFC 2132 3.5節',
    },
  },
];

/* =====================================================================
   チュートリアル
   ===================================================================== */
const TUT_STEPS = [
  { text: '作業エリアの <strong>PC1</strong> をダブルクリックして、設定ウィンドウを開きましょう。PC1は「DHCPで受け取る」設定で、まだIPアドレスがありません。',
    target: () => canvas.querySelector(`.device[data-id="${byName('PC1')?.id}"]`),
    done: () => state.win?.devId === byName('PC1')?.id },
  { text: '設定ウィンドウの <strong>「通信を試す」</strong> タブを押しましょう。',
    target: () => $('tab-comm'), done: () => state.win?.tab === 'comm' },
  { text: '<strong>「IPアドレスを受け取り直す（DHCP）」</strong> を押しましょう。',
    target: () => $('dhcp-btn'), done: () => !!state.tut?.sawBusy },
  { text: '再生中です。緑のパケットがDHCPです。<strong>DISCOVER</strong>（ください）→ <strong>OFFER</strong>（どうぞ）→ <strong>REQUEST</strong>（それにします）→ <strong>ACK</strong>（確定）の順に流れます。最後まで再生されると次へ進みます。',
    target: () => $('step-btn'), done: () => !!state.tut?.sawBusy && !state.busy, resetBusy: true },
  { text: '<strong>DHCPサーバ</strong> をダブルクリックし、<strong>「DHCPサーバ」</strong> タブで「貸し出し表」を見ましょう。PC1のMACアドレスと、貸したアドレスが記録されています。',
    target: () => (state.win?.devId === byName('DHCPサーバ')?.id ? $('tab-dhcpd') : canvas.querySelector(`.device[data-id="${byName('DHCPサーバ')?.id}"]`)),
    done: () => state.win?.devId === byName('DHCPサーバ')?.id && state.win.tab === 'dhcpd' },
  { text: 'チュートリアルはここまでです。PC2でも受け取ってみると、次のアドレスが配られます。次は <strong>ケース</strong> に挑戦してみましょう。',
    target: () => null, done: () => false, last: true },
];

/* =====================================================================
   テーマの自動テスト
   ===================================================================== */
function themeTests({ check, sim, has, caseOk, loadCase, R }) {
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);
  let r = sim('PC1', { kind: 'dhcp' });
  check('DHCP：アドレスを受け取れる', r.result.ok && r.result.text.includes('192.168.1.100'), r.result.text);
  const ops = r.hops.filter(h => h.frame.ip?.dhcp).map(h => h.frame.ip.dhcp.op);
  check('DHCP：DISCOVER → OFFER → REQUEST → ACK の順', ['DISCOVER', 'OFFER', 'REQUEST', 'ACK'].every((o, k, a) => ops.indexOf(o) >= 0 && (k === 0 || ops.indexOf(o) > ops.indexOf(a[k - 1]))), ops.join(','));
  check('DHCP：DISCOVER の送信元は 0.0.0.0、宛先は全員', r.hops.some(h => h.frame.ip?.dhcp?.op === 'DISCOVER' && h.frame.ip.src === '0.0.0.0' && h.frame.ip.dst === '255.255.255.255' && h.frame.dst === BCAST));
  check('DHCP：貸し出し表に記録', r.effects.some(e => e.kind === 'bind'));
  // sim は写しの上で試すので、受け取った結果を本体に移してから次を試す
  R('PC1').ifaces[0].ip = '192.168.1.100'; R('PC1').gw = '192.168.1.1'; R('DHCPサーバ').dhcpd.bindings[R('PC1').ifaces[0].mac] = '192.168.1.100';
  r = sim('PC2', { kind: 'dhcp' });
  check('DHCP：2台目には次のアドレス', r.result.ok && r.result.text.includes('192.168.1.101'), r.result.text);
  r = sim('PC1', { kind: 'dhcp' });
  check('DHCP：同じ機器には同じアドレス', r.result.ok && r.result.text.includes('192.168.1.100'), r.result.text);
  R('DHCPサーバ').dhcpd.pools[0].end = '192.168.1.100';
  r = sim('PC2', { kind: 'dhcp' });
  check('DHCP：空きがないと返事がなく、169.254 のアドレスになる', !r.result.ok && has(r, '空きがありません') && r.effects.some(e => e.kind === 'lease' && String(e.value?.ip).startsWith('169.254.')), r.result.text);

  // ---- ケース ----
  loadCase('ajisai');
  check('ケース1 直す前は不合格', !caseOk('ajisai'));
  R('DHCPサーバ').dhcpd.pools[0].gw = '192.168.10.1';
  check('ケース1 ゲートウェイを直すと合格', caseOk('ajisai'));
  R('コアルータ').ifaces[0].helper = '';
  check('ケース1 リレーを消すと不合格', !caseOk('ajisai'));

  loadCase('komachi');
  check('ケース2 直す前は不合格', !caseOk('komachi'));
  R('DHCPサーバ').dhcpd.pools[0].end = '192.168.10.199';
  check('ケース2 範囲を広げると合格', caseOk('komachi'));
  loadCase('komachi');
  R('DHCPサーバ').dhcpd.bindings = {};
  check('ケース2 貸し出し表を消しても合格', caseOk('komachi'));

  loadCase('fuji');
  r = sim('2階PC1', { kind: 'dhcp' });
  check('ケース3 2階のDISCOVERはルータで止まる', !r.result.ok && has(r, 'リレー'), r.result.text);
  check('ケース3 直す前は不合格', !caseOk('fuji'));
  R('コアルータ').ifaces[2].helper = '192.168.30.5';
  r = sim('2階PC1', { kind: 'dhcp' });
  check('ケース3 リレーで取り次ぐと 192.168.20.○ がもらえる', r.result.ok && r.result.text.includes('192.168.20.100'), r.result.text);
  check('ケース3 直すと合格', caseOk('fuji'));

  loadCase('satsuki');
  check('ケース4 直す前は不合格（重複）', !caseOk('satsuki'));
  R('DHCPサーバ').dhcpd.pools[0].start = '192.168.10.110';
  check('ケース4 範囲をずらすと合格', caseOk('satsuki'));
  R('複合機').listen = [];
  check('ケース4 ほかを壊すと不合格', !caseOk('satsuki'));

  loadCase('hamayu');
  r = sim('教室PC1', { kind: 'dhcp' });
  check('ケース5 持ち込みのルータのOFFERを選んでしまう', r.result.ok && r.result.text.includes('192.168.0.'), r.result.text);
  check('ケース5 直す前は不合格', !caseOk('hamayu'));
  R('1階スイッチ').snoop = { on: true, trusted: [] };
  check('ケース5 信頼するポートがないと本物も止まり不合格', !caseOk('hamayu'));
  R('1階スイッチ').snoop = { on: true, trusted: [8] };
  r = sim('教室PC1', { kind: 'dhcp' });
  check('ケース5 スヌーピングで偽のOFFERを捨てる', r.result.ok && r.result.text.includes('192.168.10.') && has(r, 'スヌーピング'), r.result.text);
  check('ケース5 スヌーピングで合格', caseOk('hamayu'));
  loadCase('hamayu');
  R('1階スイッチ').down = [5];
  check('ケース5 ポートを無効にしても合格', caseOk('hamayu'));

  loadCase('izumi');
  check('ケース6 直す前は不合格', !caseOk('izumi'));
  R('コアルータ').ifaces[2].helper = '192.168.30.5';
  check('ケース6 リレーだけでは不合格', !caseOk('izumi'));
  R('DHCPサーバ').dhcpd.pools[1].gw = '192.168.20.1';
  check('ケース6 2か所直すと合格', caseOk('izumi'));
}
