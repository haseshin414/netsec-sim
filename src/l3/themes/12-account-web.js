// @title: アカウント乗っ取りとWebの入口 シミュレーター
/* =====================================================================
   テーマ12：アカウント乗っ取りとWebの入口（アプリケーション層）
   情シスとして、クラウドサービスのサインインのログとプロキシのアクセスのログを読み、
   「偽のページにパスワードを入れた」「知らない国からサインインがあった」「承認の通知が何度も来た」
   「サイトが開けない」「PCが変な通信をしている」のときに、何が起きたかを判断し、必要な場所だけを直せるようになるテーマ
   ===================================================================== */
const THEME = {
  title: 'アカウント乗っ取りとWebの入口 シミュレーター',
  sub: 'プロキシとクラウドサービスのログを読み、乗っ取りと不審な通信に対応する',
  key: 'netsec-sim-account-web-progress-v1',
  tools: ['pc', 'server', 'switch', 'router'],
  legend: [['ARP', '#8a4b00'], ['ping', '#0a4a8a'], ['TCP', '#6a1b9a'], ['HTTP（プロキシへの頼み）', '#00695c'], ['ICMPエラー', '#a61b1b']],
  features: { fw: true, nat: true, web: true, extraWork: true },
  homeIntro: `<p>社員のPCは、<strong>プロキシ</strong> を通ってWebのサイトを開き、<strong>クラウドサービス</strong>（この教材では架空の「業務クラウド」）にサインインして仕事をします。「偽のページにパスワードを入れてしまった」「知らない国からサインインがあった」「承認の通知が何度も来た」「サイトが開けない」「PCが重い」を、<strong>サインインのログ</strong> と <strong>アクセスのログ</strong> を読んで解決します。</p>`,
  tutBlurb: 'ガイドに沿って、PCからWebページを開き、プロキシのアクセスのログと、業務クラウドのサインインのログを見ます（約5分）。',
  freeBlurb: 'サンプルを読み込み、プロキシのルールを変えたり、PCからWebページを開いたりサインインしたりして、ログがどう増えるか試せます。',
  learn: [
    'プロキシの働き（CONNECT、ルールの順番、例外の許可）と、アクセスのログの読み方',
    'サインインのログから、乗っ取り（パスワードの漏れ・使い回し・承認の通知の悪用）を見分ける',
    '乗っ取られたときの対応（パスワードの変更とセッションの無効化、多要素認証、転送の確認）と再発防止',
  ],
  caseSteps: [
    'PCから <strong>Webページを開く</strong>・<strong>サインイン</strong> を試し、どこで止まるか、<strong>記録</strong> で見る',
    'プロキシの <strong>「アクセスのログ」</strong>、業務クラウドの <strong>「サインインのログ」「セッション」「アカウント」</strong> を読む',
    '原因の場所だけを直して、もう一度試してから <strong>「対応完了を報告」</strong>（関係ない場所をいじると評価が下がる）',
  ],
  caseCan: 'プロキシのルール、業務クラウドのアカウント（有効・無効、多要素認証、パスワード、サインアウト、転送）とポリシー、スイッチのポート、PCの設定を変える。機器の追加・削除はできません。',
  info: {},
  tutorialRun({ check, R, NT }) {
    openWindow(R('社員A').id, 'comm');
    $('web-host').value = 'gyomu.example';
    $('web-btn').click();
    check('チュートリアル：Webページを開くと再生が始まる', state.busy && $('guide').textContent.includes(`1 / ${NT}`));
    $('end-btn').click();
    check('チュートリアル：gyomu.example が開けると2へ', !state.busy && $('guide').textContent.includes(`2 / ${NT}`));
    $('web-host').value = 'new-shop.example';
    $('web-btn').click(); $('end-btn').click();
    check('チュートリアル：new-shop.example がプロキシで拒否されると3へ', $('guide').textContent.includes(`3 / ${NT}`));
    openWindow(R('プロキシ').id, 'pxlog');
    check('チュートリアル：アクセスのログを開くと4へ（拒否の行が見える）', $('guide').textContent.includes(`4 / ${NT}`) && winBodyEl.textContent.includes('禁止する分類'));
    openWindow(R('業務クラウド').id, 'signlog');
    $('signlog-filter').value = 'abroad'; $('signlog-filter').onchange();
    check('チュートリアル：サインインのログを「海外からだけ」で絞ると最後の5へ', $('guide').textContent.includes(`5 / ${NT}`) && winBodyEl.textContent.includes('海外'));
    state.signlogFilter = 'all';
  },
  uiFix({ R }) {
    // ケース1：プロキシの「例外の許可」に hatchu.example を足す
    openWindow(R('プロキシ').id, 'pxrules');
    const f = $('px-form');
    f.querySelector('[name="list"]').value = 'allowHosts';
    f.querySelector('[name="host"]').value = 'hatchu.example';
    f.requestSubmit();
  },
};

/* ===== 共通の会社 =====
   社内 192.168.10.0/24：社員A〜D・経理E（PC、プロキシ 192.168.10.8:8080 を使う）、プロキシ、スイッチ、本社ルータ（.1）
   本社ルータ：外側 203.0.113.2（NAT）。フィルタで「プロキシ以外から外の443番へは拒否」（プロキシを迂回させない）
   インターネット：業務クラウド（架空）192.0.2.10、発注サイト 192.0.2.20、ニュース 192.0.2.30、不審なサーバ 198.51.100.66
   名前はすべて .example（RFC 2606・RFC 6761 で予約された名前）。アドレスは RFC 5737 の説明用のもの */
const CO_PUB = '203.0.113.2';
const STAFF = [['社員A', 'a', 21], ['社員B', 'b', 22], ['社員C', 'c', 23], ['社員D', 'd', 24], ['経理E', 'e', 25]];
const NAMES = (cat = {}) => [
  { host: 'gyomu.example', ip: '192.0.2.10', category: '業務' },
  { host: 'hatchu.example', ip: '192.0.2.20', category: cat['hatchu.example'] || '業務' },
  { host: 'news.example', ip: '192.0.2.30', category: 'ニュース' },
  { host: 'new-shop.example', ip: '198.51.100.66', category: '新しく登録されたドメイン' },
  { host: 'gyomu-login.example', ip: '198.51.100.66', category: '未分類', note: '業務クラウドにそっくりのログイン画面（偽のログインページ）です。名前をよく見ると gyomu.example ではありません' },
  { host: 'cdn-update.example', ip: '198.51.100.66', category: '未分類' },
];
const PX_LOG_BASE = [
  { time: '08:51', from: '社員A', ip: '192.168.10.21', host: 'gyomu.example', category: '業務', result: '許可', rule: 'どのルールにも当たらない（許可）' },
  { time: '08:55', from: '経理E', ip: '192.168.10.25', host: 'gyomu.example', category: '業務', result: '許可', rule: 'どのルールにも当たらない（許可）' },
  { time: '09:02', from: '社員C', ip: '192.168.10.23', host: 'news.example', category: 'ニュース', result: '許可', rule: 'どのルールにも当たらない（許可）' },
];
const SIGN_LOG_BASE = [
  { time: '08:50', user: 'a', from: CO_PUB, country: '国内', result: '成功', mfa: '承認' },
  { time: '08:54', user: 'e', from: CO_PUB, country: '国内', result: '成功', mfa: 'なし' },
  { time: '09:01', user: 'c', from: CO_PUB, country: '国内', result: '成功', mfa: '承認' },
];
const ACCOUNTS_BASE = () => [
  { user: 'a', name: '社員A（営業）', enabled: true, mfa: 'push', leaked: false, fatigued: false, forward: '' },
  { user: 'b', name: '社員B（営業）', enabled: true, mfa: 'none', leaked: false, fatigued: false, forward: '' },
  { user: 'c', name: '社員C（総務）', enabled: true, mfa: 'push', leaked: false, fatigued: false, forward: '' },
  { user: 'd', name: '社員D（設計）', enabled: true, mfa: 'push', leaked: false, fatigued: false, forward: '' },
  { user: 'e', name: '経理E（経理）', enabled: true, mfa: 'none', leaked: false, fatigued: false, forward: '' },
];
const PROXY_FILTER = { on: true, stateful: true, rules: [
  { act: 'allow', proto: 'TCP', src: '192.168.10.8/32', dst: 'any', sport: '', dport: '443' },
  { act: 'deny', proto: 'TCP', src: 'any', dst: 'any', sport: '', dport: '443' },
  { act: 'allow', proto: 'any', src: 'any', dst: 'any', sport: '', dport: '' },
] };
function company({ cat = {}, acct = {}, sessions = [], signlog = [], pxlog = [], policy = {}, blockCategories = ['新しく登録されたドメイン'] } = {}) {
  const accounts = ACCOUNTS_BASE().map(a => ({ ...a, ...(acct[a.user] || {}) }));
  return {
    title: '社内と業務クラウド',
    names: NAMES(cat),
    devices: [
      ...STAFF.map(([n, u, h], i) => ({ type: 'pc', name: n, x: 20, y: 10 + i * 118, ip: `192.168.10.${h}`, prefix: 24, gw: '192.168.10.1', proxy: '192.168.10.8:8080', user: u })),
      { type: 'server', name: 'プロキシ', x: 250, y: 520, ip: '192.168.10.8', prefix: 24, gw: '192.168.10.1', listen: [8080], look: 'proxy',
        proxy: { port: 8080, blockHosts: [], blockCategories, allowHosts: [], log: [...PX_LOG_BASE, ...pxlog] } },
      { type: 'switch', name: 'スイッチ', x: 250, y: 260 },
      { type: 'router', name: '本社ルータ', x: 450, y: 260, ifaces: [{ ip: '192.168.10.1', prefix: 24 }, { ip: CO_PUB, prefix: 29 }],
        nat: { on: true, inside: [1], outside: 2 }, routes: [{ net: '0.0.0.0', prefix: 0, via: '203.0.113.1' }], acl: JSON.parse(JSON.stringify(PROXY_FILTER)) },
      { type: 'router', name: 'インターネット', look: 'cloud', x: 650, y: 260, locked: true, filterPrivate: true,
        ifaces: [{ ip: '203.0.113.1', prefix: 29 }, { ip: '192.0.2.1', prefix: 24 }, { ip: '198.51.100.1', prefix: 24 }] },
      { type: 'switch', name: 'データセンタ', x: 850, y: 140, locked: true },
      { type: 'server', name: '業務クラウド', x: 850, y: -10, ip: '192.0.2.10', prefix: 24, gw: '192.0.2.1', listen: [443], look: 'cloud-svc',
        svc: { name: '業務クラウド（架空）', host: 'gyomu.example', accounts, policy: { mfaRequired: false, mfaMethod: 'push', ...policy }, sessions, log: [...SIGN_LOG_BASE, ...signlog] } },
      { type: 'server', name: '発注サイト', x: 1030, y: 60, ip: '192.0.2.20', prefix: 24, gw: '192.0.2.1', listen: [443], locked: true },
      { type: 'server', name: 'ニュース', x: 1030, y: 220, ip: '192.0.2.30', prefix: 24, gw: '192.0.2.1', listen: [443], locked: true },
      { type: 'server', name: '不審なサーバ', x: 850, y: 470, ip: '198.51.100.66', prefix: 24, gw: '198.51.100.1', listen: [443], locked: true },
    ],
    cables: [
      ...STAFF.map(([n], i) => [n, 1, 'スイッチ', i + 1]), ['プロキシ', 1, 'スイッチ', 6], ['本社ルータ', 1, 'スイッチ', 8],
      ['本社ルータ', 2, 'インターネット', 1], ['インターネット', 2, 'データセンタ', 8], ['インターネット', 3, '不審なサーバ', 1],
      ['業務クラウド', 1, 'データセンタ', 1], ['発注サイト', 1, 'データセンタ', 2], ['ニュース', 1, 'データセンタ', 3],
    ],
  };
}
THEME.tutSample = { ...company({ signlog: [{ time: '03:40', user: 'd', from: '198.51.100.200', country: '海外（架空）', result: '失敗（パスワードが違う）', mfa: '―' }] }), title: '社内と業務クラウド（チュートリアル）' };
const SAMPLES = { company: THEME.tutSample, lan: BASE_SAMPLES.lan };

Object.assign(THEME.info, {
  home: `
    <h3>この教材について</h3>
    <p>会社の <strong>Webの入口</strong>（プロキシ）と <strong>アカウント</strong>（クラウドサービスのサインイン）を、画面の中の会社で調べて直す教材です。</p>
    <ul>
      <li><strong>プロキシ</strong>：社員のPCからのWebの通信を中継し、サイトの名前と分類を見て、許可・拒否する。誰がどこへ行ったかを <strong>アクセスのログ</strong> に残す</li>
      <li><strong>サインインのログ</strong>：いつ・誰が・どこから・成功したか失敗したか。乗っ取りに気づく一番の手がかり</li>
      <li><strong>多要素認証</strong>：パスワードのほかに、スマホの承認などをもう1つ求める。承認ボタンだけの方式は、通知を何度も送りつけられると押してしまうことがある</li>
      <li><strong>セッション</strong>：サインインしたままの状態。パスワードを変えても、残っていることがある</li>
    </ul>
    <div class="note"><strong>注意：</strong>ブラウザの中だけで動く疑似シミュレーションです。本物の通信は一切行いません。会社・人物・サービス・出来事はすべて架空です。名前はすべて .example（説明用に予約された名前。RFC 2606・RFC 6761）です。攻撃の手順は扱いません（扱うのは、調べ方・対策・報告です）。</div>
    <p class="source">根拠：RFC 9110 9.3.6節（CONNECT）、RFC 6265（Cookie）、NIST SP 800-63B（認証。版・節は未確認）、IPA「情報セキュリティ10大脅威」、フィッシング対策協議会（年度は未確認）<br>用語：${BOOK} 8章（アプリケーション。章番号は目安・未確認）</p>`,
  free: `
    <h3>自由に試す</h3>
    <ul>
      <li>サンプルを読み込み、社員Aの「通信を試す」で gyomu.example を開く。プロキシへの CONNECT と「200」を記録で見る</li>
      <li>new-shop.example を開くと、プロキシの「禁止する分類」で拒否される。プロキシの「アクセスのログ」に理由が出る</li>
      <li>社員Aの基本設定でプロキシの欄を空にすると、本社ルータのフィルタで外に出られない（プロキシを迂回できない）</li>
      <li>「業務クラウドにサインイン」を押し、業務クラウドの「サインインのログ」に1行増えるのを見る</li>
    </ul>
    <div class="note"><strong>単純化：</strong>名前の問い合わせ（DNS。テーマ2）は省き、名前の表で済ませます。HTTP は CONNECT の1行だけを見せ、その先は TLS（テーマ4）で暗号化されていて見えないものとします。パスワードを変えても、サインインしたままのセッションは消えません（サービスによって違います）。攻撃者の動きは「パスワードが漏れている」「通知を押してしまう」の印と、ログの行として扱います。多要素認証の登録は社内のネットワークからだけにしてあるものとします。接続元の国は説明用の架空の値です。プロキシの分類は製品の機能で、規格はありません。</div>
    <p class="source">根拠：RFC 9110、RFC 9112、RFC 6265、RFC 2606、RFC 6761、RFC 5737</p>`,
});

/* =====================================================================
   ケース（会社・人物・サービス・出来事はすべて架空）
   ===================================================================== */
const findDev = (T, n) => T.W.devices.find(d => d.name === n);
const svcIn = (T) => findDev(T, '業務クラウド').svc;
const others = (T, who = '社員A') => [
  [`${who} → 業務クラウドにサインイン`, T.signin(who)],
  [`${who} → 業務のサイト（gyomu.example）を開く`, T.web(who, 'gyomu.example')],
];
const ATT = '198.51.100.200';
const sess = (u, from = ATT) => [{ user: u, from, country: '海外（架空）', who: '攻撃者' }];

const CASES = [
  {
    id: 'case1', level: 1,
    company: 'あおば商事',
    title: '取引先の新しい発注サイトが開けない',
    ticket: {
      from: '営業 社員Aさん（発注も担当）',
      body: [
        '取引先から「新しい発注サイト（hatchu.example）に切り替えました」と連絡がありました。開こうとすると「拒否」と出て開けません。',
        '取引先に電話して、本物のサイトであることは確かめました。今日中に発注したいです。',
      ],
    },
    hints: [
      '社員Aで hatchu.example を開いてみましょう。記録に、プロキシが何と答えたか出ます。',
      'プロキシの「アクセスのログ」を「拒否だけ」で絞りましょう。hatchu.example の行の「当たったルール」は「禁止する分類：新しく登録されたドメイン」です。作ったばかりのサイトなので、この分類になっていました。',
      '分類の禁止をやめると、ほかの危ないサイトも開いてしまいます。プロキシの「ルール」で、確かめた hatchu.example だけを「例外の許可」に足します。',
    ],
    scenario: company({ cat: { 'hatchu.example': '新しく登録されたドメイン' },
      pxlog: [{ time: '09:14', from: '社員A', ip: '192.168.10.21', host: 'hatchu.example', category: '新しく登録されたドメイン', result: '拒否', rule: '禁止する分類：新しく登録されたドメイン' }] }),
    culprits: ['proxy:プロキシ'],
    checks: (T) => [
      ['社員A → 発注サイト（hatchu.example）が開ける', T.web('社員A', 'hatchu.example')],
      ['ほかの「新しく登録されたドメイン」（new-shop.example）は、今までどおり開けない', !T.web('社員A', 'new-shop.example')],
      ['プロキシで「新しく登録されたドメイン」の禁止は続けている', findDev(T, 'プロキシ').proxy.blockCategories.includes('新しく登録されたドメイン')],
      ...others(T, '経理E')],
    explain: {
      cause: '取引先の新しい発注サイトが「新しく登録されたドメイン」に分類され、プロキシのその分類の禁止に当たっていました。',
      why: 'プロキシは、サイトの名前と分類を見て許可・拒否します。作ったばかりのサイトは、偽のサイトと同じく「新しく登録されたドメイン」になりやすいので、この分類をまとめて禁止するのは安全のための正しい設定です。業務で使うと確かめたサイトだけを、例外として許可します。',
      fix: 'プロキシの「例外の許可」に hatchu.example を足す（分類の禁止はそのまま）。',
      prevent: ['例外の許可の申請の手順（誰が・どのサイトを・何のために・本物だとどう確かめたか）を決め、許可した一覧を定期的に見直す', 'プロキシの拒否で業務が止まったときの問い合わせ先と、アクセスのログで理由を確かめる手順を、情シスの手順書にしておく'],
      exam: 'プロキシ（フォワードプロキシ）は、利用者の代わりにWebの通信を中継し、URLフィルタやログで出口を管理します。',
      refs: 'RFC 9110 9.3.6節（CONNECT）、RFC 9110 3.7節（中継する機器。節番号は未確認）',
    },
  },
  {
    id: 'case2', level: 1,
    company: 'いろは印刷',
    title: 'メールのリンクから、業務クラウドに似たページにパスワードを入れてしまった',
    ticket: {
      from: '営業 社員Aさん',
      body: [
        '「パスワードの期限が切れます」というメールのリンクを開き、いつもの業務クラウドの画面だと思ってパスワードを入れました。そのあと画面が真っ白になりました。',
        'あとで見ると、アドレスが gyomu-login.example でした。どうすればよいですか。ほかの社員にも同じメールが届いているようです。',
      ],
    },
    hints: [
      '業務クラウドの「サインインのログ」を「a だけ」で絞りましょう。社員Aさんが入力した直後に、海外からのサインインが成功していませんか。',
      '「セッション」ボタンに、海外からのアカウント a のセッションが残っています。パスワードを変えるだけでは、このセッションは残ります（この教材のサービスの動き）。',
      'アカウント a の「パスワードを変える」と「サインアウトさせる」の両方をします。ほかの社員が同じページを開かないよう、プロキシで gyomu-login.example を「禁止するサイト」に足します。',
    ],
    scenario: company({ acct: { a: { mfa: 'none', leaked: true } }, sessions: sess('a'),
      signlog: [{ time: '09:31', user: 'a', from: ATT, country: '海外（架空）', result: '成功', mfa: 'なし' }],
      pxlog: [{ time: '09:28', from: '社員A', ip: '192.168.10.21', host: 'gyomu-login.example', category: '未分類', result: '許可', rule: 'どのルールにも当たらない（許可）' }] }),
    culprits: ['acct:業務クラウド:a', 'session:業務クラウド:a', 'proxy:プロキシ'],
    checks: (T) => [
      ['攻撃者（漏れたパスワード・残ったセッション）が、アカウント a を使えない', !attackerHasAccess(svcIn(T), 'a')],
      ['アカウント a の漏れたパスワードを変えた', !svcIn(T).accounts.find(a => a.user === 'a').leaked],
      ['社員A → 業務クラウドにサインインできる（仕事を続けられる）', T.signin('社員A')],
      ['ほかの社員 → 偽のログインページ（gyomu-login.example）が開けない', !T.web('社員B', 'gyomu-login.example')],
      ...others(T, '社員B')],
    explain: {
      cause: '社員Aさんが偽のログインページにパスワードを入れたため、パスワードが攻撃者に渡り、海外からサインインされてセッションが残っていました。',
      why: '偽のログインページは、本物そっくりの画面でパスワードを入力させます。手に入れたパスワードですぐサインインされ、「サインインしたまま」のセッションが残ります。パスワードを変えても、すでにあるセッションは残る（サービスによる）ので、両方の手当てが要ります。',
      fix: 'アカウント a のパスワードを変え、サインアウトさせる（セッションを消す）。プロキシで gyomu-login.example を禁止する。気づいたあとの対応：本人に聞き取る（いつ・どのメール・何を入れたか）、サインインのログを消さずに残す、上司に報告する、同じメールを受け取った人に注意を出す、フィッシング対策協議会などに報告する。',
      prevent: ['パスキーなどのフィッシングに強い認証（偽のページでは使えない）を進め、それまでは多要素認証を全員に必須にする', '「パスワードを入れてしまった」をすぐ情シスに言える窓口と手順を作り、怪しいメールの見分け方の訓練をする'],
      exam: 'フィッシングは、本物そっくりの偽のサイトで、パスワードなどを入力させてだまし取る手口です。',
      refs: 'RFC 6265（Cookie。セッション）、フィッシング対策協議会、NIST SP 800-63B（フィッシングに強い認証。版・節は未確認）',
    },
  },
  {
    id: 'case3', level: 2,
    company: 'うみかぜ観光',
    title: '「業務クラウドに知らない国からサインインがあった」という通知',
    ticket: {
      from: '営業 社員Bさん',
      body: [
        '業務クラウドから「新しい場所からサインインがありました（海外）」という通知が来ました。私は海外には行っていません。',
        '業務クラウドのパスワードは、前に使っていた通販サイトと同じものです。その通販サイトからは、最近「情報が漏れた」というお知らせが来ていました。',
      ],
    },
    hints: [
      '業務クラウドの「サインインのログ」を「海外からだけ」で絞りましょう。同じ接続元から、いろいろなアカウントへのサインインが続いていませんか。',
      '198.51.100.200 から、a・c・d・e は「パスワードが違う」で失敗し、b だけ成功しています。ほかのサービスで漏れたパスワードを、そのまま試されました（パスワードの使い回し）。b は多要素認証を登録していませんでした。',
      'アカウント b のパスワードを変え、サインアウトさせます。次の同じ攻撃に備えて、「ポリシー」で多要素認証を全員に必須にします（未登録の人は、次に社内からサインインしたときに登録します）。',
    ],
    scenario: company({ acct: { b: { leaked: true } }, sessions: sess('b'),
      signlog: [
        { time: '02:10', user: 'a', from: ATT, country: '海外（架空）', result: '失敗（パスワードが違う）', mfa: '―' },
        { time: '02:10', user: 'c', from: ATT, country: '海外（架空）', result: '失敗（パスワードが違う）', mfa: '―' },
        { time: '02:11', user: 'd', from: ATT, country: '海外（架空）', result: '失敗（パスワードが違う）', mfa: '―' },
        { time: '02:11', user: 'e', from: ATT, country: '海外（架空）', result: '失敗（パスワードが違う）', mfa: '―' },
        { time: '02:12', user: 'b', from: ATT, country: '海外（架空）', result: '成功', mfa: 'なし' },
      ] }),
    culprits: ['acct:業務クラウド:b', 'session:業務クラウド:b', 'policy:業務クラウド'],
    checks: (T) => [
      ['攻撃者が、アカウント b を使えない', !attackerHasAccess(svcIn(T), 'b')],
      ['アカウント b の漏れたパスワードを変えた', !svcIn(T).accounts.find(a => a.user === 'b').leaked],
      ['多要素認証が全員に必須', !!svcIn(T).policy.mfaRequired],
      ['社員B → 業務クラウドにサインインできる', T.signin('社員B')],
      ...others(T, '経理E')],
    explain: {
      cause: 'ほかのサービスから漏れたパスワードを、業務クラウドでも使い回していたため、多要素認証のないアカウント b にサインインされました。',
      why: '漏れたアカウントとパスワードの一覧を、いろいろなサービスで試す攻撃があります（リスト型攻撃）。同じパスワードを使い回していると、ほかのサービスの漏れがそのまま会社の入口になります。多要素認証があれば、パスワードだけではサインインできません。',
      fix: 'アカウント b のパスワードを変え、サインアウトさせる。多要素認証を全員に必須にする。気づいたあとの対応：サインインのログを残す、b が使える範囲（メール・ファイル）で見られた・送られたものを確かめる、上司に報告する。',
      prevent: ['多要素認証を全員に必須にし、登録は社内のネットワークからだけに限る', 'パスワードの使い回しを禁止し、パスワード管理の仕組み（パスワードマネージャ）を会社で用意する。漏えいのお知らせが来たら情シスに知らせる決まりにする'],
      exam: 'リスト型攻撃（パスワードリスト攻撃）は、ほかで漏れたIDとパスワードの組を使ってログインを試す攻撃です。',
      refs: 'NIST SP 800-63B（漏れたパスワードの確認。版・節は未確認）、IPA「情報セキュリティ10大脅威」',
    },
  },
  {
    id: 'case4', level: 2,
    company: 'えだまめ物流',
    title: '夜中に承認の通知が何十回も来て、1回押してしまった',
    ticket: {
      from: '総務 社員Cさん',
      body: [
        '夜中の1時ごろから、業務クラウドの「サインインを承認しますか」という通知がスマホに何十回も来ました。眠くて、止めたくて、1回「承認」を押してしまいました。',
        '私はそのときサインインしていません。大丈夫でしょうか。',
      ],
    },
    hints: [
      '業務クラウドの「サインインのログ」を「c だけ」で絞りましょう。夜中に、同じ接続元から「承認されなかった」が続き、最後に「成功」になっています。',
      'パスワードはすでに漏れていて、多要素認証の通知を何度も送りつけられ、押してしまいました。今もアカウント c のセッションが残っています。',
      'アカウント c のパスワードを変え、サインアウトさせます。通知を押すだけでは承認できないよう、「ポリシー」で承認の方式を「番号の一致」にします。多要素認証をやめるのは逆効果です。',
    ],
    scenario: company({ acct: { c: { leaked: true, fatigued: true } }, sessions: sess('c'),
      signlog: [
        ...['01:02', '01:05', '01:09', '01:14', '01:20', '01:27'].map(t => ({ time: t, user: 'c', from: ATT, country: '海外（架空）', result: '失敗（承認されなかった）', mfa: '承認されなかった' })),
        { time: '01:33', user: 'c', from: ATT, country: '海外（架空）', result: '成功', mfa: '承認された（何度も求められて押した）' },
      ] }),
    culprits: ['acct:業務クラウド:c', 'session:業務クラウド:c', 'policy:業務クラウド'],
    checks: (T) => [
      ['攻撃者が、アカウント c を使えない', !attackerHasAccess(svcIn(T), 'c')],
      ['アカウント c の漏れたパスワードを変えた', !svcIn(T).accounts.find(a => a.user === 'c').leaked],
      ['承認の方式が「番号の一致」', svcIn(T).policy.mfaMethod === 'number'],
      ['社員C → 業務クラウドにサインインできる', T.signin('社員C')],
      ...others(T)],
    explain: {
      cause: 'パスワードが漏れていたうえ、多要素認証が「承認ボタンだけ」の方式だったため、夜中に通知を何度も送りつけられて承認してしまい、サインインされました。',
      why: '承認ボタンだけの方式は、通知が来たら押すだけです。何度も送りつけられると、止めたくて押してしまうことがあります（多要素認証の疲れを狙う攻撃）。「番号の一致」は、サインインの画面に出た番号を入れないと承認できないので、自分でサインインしていないときは承認できません。',
      fix: 'アカウント c のパスワードを変え、サインアウトさせる。承認の方式を「番号の一致」にする。気づいたあとの対応：本人に、身に覚えのない通知は押さずに報告するよう伝える、ログを残す、上司に報告する。',
      prevent: ['承認の方式を「番号の一致」にし、さらにパスキーなどのフィッシングに強い認証へ移る', '「身に覚えのない承認の通知は押さずに、すぐ情シスに知らせる」を全員に周知し、知らせた人を責めない'],
      exam: '多要素認証は、知識（パスワード）・所持（スマホなど）・生体（指紋など）のうち、2つ以上を組み合わせる認証です。',
      refs: 'NIST SP 800-63B（認証の強さ。版・節は未確認）、IPA「情報セキュリティ10大脅威」',
    },
  },
  {
    id: 'case5', level: 2,
    company: 'おかやま精機',
    title: '「最近PCが重い」（社員D）',
    ticket: {
      from: '設計 社員Dさん',
      body: [
        '先週、ネットで見つけた「無料の図面ビューア」を入れてから、PCが重い気がします。',
        '仕事で使うので、早く直してほしいです。',
      ],
    },
    hints: [
      'プロキシの「アクセスのログ」を「社員D だけ」で絞りましょう。業務では使わない名前への通信が、決まった間隔でくり返されていませんか。',
      '社員DのPCから、cdn-update.example（分類は「未分類」）へ5分おきに通信しています。ウイルスに感染したPCが、外の指令サーバと連絡を取るときの特徴です。',
      '社員DのPCをネットワークから切り離します（スイッチの「ポートの一覧」で、社員Dのポート4を無効にする。電源は切らない）。ほかのPCが同じ相手と通信しないよう、プロキシで cdn-update.example を「禁止するサイト」に足します。',
    ],
    scenario: company({ pxlog: ['09:00', '09:05', '09:10', '09:15', '09:20', '09:25'].map(t => ({ time: t, from: '社員D', ip: '192.168.10.24', host: 'cdn-update.example', category: '未分類', result: '許可', rule: 'どのルールにも当たらない（許可）' })) }),
    culprits: ['port:スイッチ:4', 'proxy:プロキシ'],
    checks: (T) => [
      ['社員DのPCを切り離した（スイッチのポート4が無効）', (findDev(T, 'スイッチ').down || []).includes(4)],
      ['どのPCからも、cdn-update.example へ通信できない', !T.web('社員A', 'cdn-update.example')],
      ...others(T), ...others(T, '経理E')],
    explain: {
      cause: '社員DのPCが、入れたソフトに紛れていたウイルスに感染し、外の指令サーバ（cdn-update.example）と5分おきに通信していました。',
      why: '感染したPCは、決まった間隔で外のサーバに「指令はあるか」を問い合わせることがあります。プロキシのアクセスのログで、業務と関係ない名前・知らない分類への、一定の間隔のくり返しを見つけるのが手がかりです。PCをつないだままだと、社内のほかの機器に広がったり、情報を送られたりします。',
      fix: '社員DのPCのスイッチのポートを無効にして切り離す（電源は切らず、調べる担当に渡す。メモリの中の手がかりが消えないように）。プロキシで cdn-update.example を禁止する。ほかのPCのアクセスのログにも同じ名前がないか確かめる。上司に報告する。',
      prevent: ['許可していないソフトを入れられないようにし（管理者の権限を渡さない）、使ってよいソフトの一覧を作る', 'プロキシのアクセスのログを定期的に見て、知らない名前への一定の間隔の通信を探す。見つけたときの切り離しの手順を決めておく'],
      exam: 'C&Cサーバ（指令サーバ）は、感染したPCに命令を送ったり、盗んだ情報を受け取ったりするサーバです。',
      refs: 'IPA「情報セキュリティ10大脅威」、JPCERT/CC（インシデント対応の手引き。名称・年度は未確認）',
    },
  },
  {
    id: 'case6', level: 3,
    company: 'かすみ建材',
    title: '取引先から「振込先が変わったという御社からのメールは本当か」',
    ticket: {
      from: '取引先の購買担当 霞さん（電話）',
      body: [
        '御社の経理Eさんから「振込先の口座が変わりました」というメールが来ました。念のため確かめたくて電話しました。',
        '経理Eさんは、そんなメールは送っていないと言っています。先週、Eさんは「業務クラウドのパスワードの確認」というメールのリンクを開いたそうです。',
      ],
    },
    hints: [
      '業務クラウドの「サインインのログ」を「e だけ」で、プロキシの「アクセスのログ」を「経理E だけ」で見ましょう。先週、偽のログインページを開いたあとに、海外からのサインインがあります。',
      'アカウント e のセッションが残っていて、「アカウント」ボタンを見ると、メールの自動転送が外のアドレスに設定されています。攻撃者は、転送で取引のメールを読み、取引先をだます準備をしていました。',
      'アカウント e の「パスワードを変える」「サインアウトさせる」「転送をやめる」をします。同じ手口を防ぐため、多要素認証を全員に必須にし、プロキシで gyomu-login.example を禁止します。',
    ],
    scenario: company({ acct: { e: { leaked: true, forward: 'keiri-backup@free-mail.example' } }, sessions: sess('e', '198.51.100.201'),
      signlog: [{ time: '先週 14:22', user: 'e', from: '198.51.100.201', country: '海外（架空）', result: '成功', mfa: 'なし' }],
      pxlog: [{ time: '先週 14:18', from: '経理E', ip: '192.168.10.25', host: 'gyomu-login.example', category: '未分類', result: '許可', rule: 'どのルールにも当たらない（許可）' }] }),
    culprits: ['acct:業務クラウド:e', 'session:業務クラウド:e', 'fwd:業務クラウド:e', 'policy:業務クラウド', 'proxy:プロキシ'],
    checks: (T) => [
      ['攻撃者が、アカウント e を使えない', !attackerHasAccess(svcIn(T), 'e')],
      ['アカウント e の漏れたパスワードを変えた', !svcIn(T).accounts.find(a => a.user === 'e').leaked],
      ['アカウント e のメールの自動転送がない', !svcIn(T).accounts.find(a => a.user === 'e').forward],
      ['多要素認証が全員に必須', !!svcIn(T).policy.mfaRequired],
      ['偽のログインページ（gyomu-login.example）が開けない', !T.web('社員A', 'gyomu-login.example')],
      ['経理E → 業務クラウドにサインインできる', T.signin('経理E')],
      ...others(T)],
    explain: {
      cause: '経理Eさんが偽のログインページにパスワードを入れたため、アカウントを乗っ取られ、外のアドレスへのメールの自動転送を仕込まれていました。攻撃者は取引のメールを読み、Eさんになりすまして取引先に偽の振込先を送りました。',
      why: '乗っ取ったアカウントに自動転送を設定すると、パスワードを変えられても、転送をやめるまでメールを読み続けられます。取引のやり取りを読んで、本物らしい時期と文面で「振込先の変更」を送るのが、ビジネスメール詐欺の手口です。',
      fix: 'アカウント e のパスワードを変え、サインアウトさせ、転送をやめる。多要素認証を全員に必須にし、偽のログインページを禁止する。気づいたあとの対応：取引先に「そのメールは偽物、振り込まないで」とすぐ伝える、ほかの取引先にも注意を出す、ログを残す、上司と経営者に報告し、警察に相談する（振り込んでしまったときは、すぐ金融機関にも連絡する）。',
      prevent: ['外のアドレスへの自動転送を、会社の設定で禁止する（または管理者に通知する）。多要素認証を全員に必須にする', '振込先の変更は、メールだけで受け付けず、前から知っている電話番号で相手に確かめる決まりにし、取引先にも伝えておく'],
      exam: 'ビジネスメール詐欺（BEC）は、取引先や経営者になりすましたメールで、偽の口座に送金させる詐欺です。',
      refs: 'IPA「情報セキュリティ10大脅威」（ビジネスメール詐欺。年度は未確認）、警察庁（相談の窓口。名称は未確認）',
    },
  },
];

const TUT_STEPS = [
  { text: '作業エリアの <strong>社員A</strong> をダブルクリックし、「通信を試す」ボタンの <strong>Webページ（名前）</strong> に <strong>gyomu.example</strong> を入れて <strong>「Webページを開く」</strong> を押し、最後まで再生しましょう。',
    target: () => $('web-btn') || canvas.querySelector(`.device[data-id="${byName('社員A')?.id}"]`),
    done: () => !state.busy && tutRow('gyomu.example', '許可') },
  { text: '開けました。社員Aは、プロキシに「CONNECT gyomu.example:443」と頼み、プロキシが名前を調べて業務クラウドへつなぎ、「200」を返しました。次は同じ欄に <strong>new-shop.example</strong> を入れて開いてみましょう。',
    target: () => $('web-btn'),
    done: () => !state.busy && tutRow('new-shop.example', '拒否') },
  { text: '「403 拒否」でした。作ったばかりのサイトは「新しく登録されたドメイン」に分類され、プロキシがこの分類を禁止しています。次は <strong>プロキシ</strong> を開き、<strong>「アクセスのログ」</strong> ボタンを見ましょう。',
    target: () => canvas.querySelector(`.device[data-id="${byName('プロキシ')?.id}"]`),
    done: () => state.win?.devId === byName('プロキシ')?.id && state.win.tab === 'pxlog' },
  { text: 'いつ・どのPCが・どの名前に・どうなったか（当たったルール）が並んでいます。次は <strong>業務クラウド</strong> を開き、<strong>「サインインのログ」</strong> ボタンで、表示を <strong>「海外からだけ」</strong> にしましょう。',
    target: () => canvas.querySelector(`.device[data-id="${byName('業務クラウド')?.id}"]`),
    done: () => state.win?.devId === byName('業務クラウド')?.id && state.win.tab === 'signlog' && state.signlogFilter === 'abroad' },
  { text: 'チュートリアルはここまでです。夜中の海外からの失敗が1行あります（パスワードが違うので入られていません）。不審なときは、<strong>サインインのログ → セッション → アカウント → ポリシー</strong> の順に見て、プロキシのアクセスのログで、その前にどのページを開いたかも確かめましょう。',
    target: () => null, done: () => false, last: true },
];
// チュートリアル：遊んでいるときに、その名前の行がアクセスのログに増えたか
const tutRow = (host, result) => !!byName('プロキシ')?.proxy.log.some(r => r.time === 'いま' && r.host === host && r.result === result);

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
  check('Web：プロキシを使うPCは自分で名前を調べず、プロキシが調べる', !has(s, 'PC1：gyomu.example を名前の表で') && has(s, 'プロキシ：'));
  const s3 = sim('PC1', { kind: 'web', host: 'none.example' });
  check('Web：名前の表にない名前も、プロキシまでは届き、プロキシが拒否してログに残す', s3.effects.some(e => e.kind === 'proxylog' && e.value.rule === '名前の表にない'));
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
  state.selected = null; renderInfo();
  check('Web：情報の欄に名前の表が出る（名前・アドレス・分類）', $('info-body')?.textContent.includes('名前の表') && $('info-body').textContent.includes('new-shop.example') && $('info-body').textContent.includes('新しく登録されたドメイン'));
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
  loadScenario(svcSample(), true);
  svc().accounts.find(a => a.user === 'b').enabled = false;
  check('クラウド：アカウントを無効にすると、残ったセッションの攻撃者も使えない', !attackerHasAccess(svc(), 'b'));
  svc().policy.mfaRequired = true;
  openWindow(R('PC1').id, 'comm'); $('signin-btn').click(); $('end-btn').click();
  check('クラウド：必須にしたあと社内からサインインすると、多要素認証の登録が残る', svc().accounts.find(a => a.user === 'a').mfa === 'push');
  openWindow(R('PC1').id, 'comm'); $('signin-btn').click(); $('end-btn').click();
  check('クラウド：2回目のサインインでは、もう登録しない', !svc().log[svc().log.length - 1].mfa.includes('登録'));
  openWindow(R('業務クラウド').id, 'svcacct');
  check('クラウド：アカウントの表のボタンには、どのアカウントかが分かる名前がある', [...winBodyEl.querySelectorAll('tbody button')].every(b => /(^| )[ab] /.test(b.getAttribute('aria-label') || '')));
  openWindow(R('プロキシ').id, 'pxrules');
  check('クラウド：プロキシの分類のボタンには、どの分類かが分かる名前がある', [...winBodyEl.querySelectorAll('[data-px-cat]')].every(b => (b.getAttribute('aria-label') || '').includes(b.dataset.pxCat)));
  closeWindow();
}

function themeTests({ check, sim, has, caseOk, loadCase, R }) {
  webTests({ check, sim, has, R });
  svcTests({ check, sim, has, R, loadCase });
  state.view = 'free'; state.caseId = null;
  loadScenario(THEME.tutSample, true);
  const T0 = caseTools();
  check('チュートリアルの配置：全員が業務クラウドにサインインでき、業務のサイトが開ける', STAFF.every(([n]) => T0.signin(n) && T0.web(n, 'gyomu.example')));
  check('チュートリアルの配置：新しく登録されたドメインは拒否、偽のページは（まだ）開ける', !T0.web('社員A', 'new-shop.example') && T0.web('社員A', 'gyomu-login.example'));
  check('チュートリアルの配置：プロキシを空にしたPCは外に出られない', (() => { R('社員B').proxy = ''; const ok = caseTools().web('社員B', 'gyomu.example'); R('社員B').proxy = '192.168.10.8:8080'; return !ok; })());
  check('チュートリアルの配置：攻撃者はどのアカウントも使えない', STAFF.every(([, u]) => !attackerHasAccess(R('業務クラウド').svc, u)));

  const px = () => R('プロキシ').proxy, svc = () => R('業務クラウド').svc, A = (u) => svc().accounts.find(a => a.user === u);
  const pw = (u) => { A(u).leaked = false; }, end = (u) => { svc().sessions = svc().sessions.filter(x => x.user !== u); };

  loadCase('case1');
  check('ケース1 直す前は不合格（発注サイトが開けない）', !caseOk('case1') && !caseTools().web('社員A', 'hatchu.example'));
  px().blockCategories = [];
  check('ケース1 分類の禁止をやめると不合格（ほかの危ないサイトも開く）', !caseOk('case1'));
  loadCase('case1');
  R('社員A').proxy = ''; R('経理E').proxy = '';
  check('ケース1 PCのプロキシを外しても不合格（ルータのフィルタで出られない）', !caseOk('case1'));
  loadCase('case1');
  px().allowHosts.push('hatchu.example');
  check('ケース1 例外の許可に hatchu.example を足すと合格', caseOk('case1'));

  loadCase('case2');
  check('ケース2 直す前は不合格（攻撃者がアカウント a を使える）', !caseOk('case2') && attackerHasAccess(svc(), 'a'));
  pw('a');
  check('ケース2 パスワードを変えるだけでは不合格（セッションが残る）', !caseOk('case2'));
  loadCase('case2');
  end('a');
  check('ケース2 サインアウトさせるだけでは不合格（漏れたパスワードで入り直せる）', !caseOk('case2'));
  loadCase('case2');
  A('a').enabled = false; px().blockHosts.push('gyomu-login.example');
  check('ケース2 アカウント a を止めると不合格（本人が仕事できない）', !caseOk('case2'));
  loadCase('case2');
  pw('a'); end('a');
  check('ケース2 偽のページを禁止しないと不合格', !caseOk('case2'));
  px().blockHosts.push('gyomu-login.example');
  check('ケース2 パスワード変更＋サインアウト＋偽のページの禁止で合格', caseOk('case2'));
  loadCase('case2');
  pw('a'); end('a'); px().blockCategories.push('未分類');
  check('ケース2 偽のページを「未分類」の禁止で止めても合格', caseOk('case2'));
  loadCase('case2');
  A('a').mfa = 'push'; end('a'); px().blockHosts.push('gyomu-login.example');
  check('ケース2 パスワードを変えずに多要素認証を付けても不合格（漏れたパスワードが残る）', !caseOk('case2'));

  loadCase('case3');
  check('ケース3 直す前は不合格', !caseOk('case3') && attackerHasAccess(svc(), 'b'));
  svc().accounts.forEach(a => { a.enabled = false; });
  check('ケース3 全員のアカウントを止めると不合格', !caseOk('case3'));
  loadCase('case3');
  pw('b'); end('b');
  check('ケース3 パスワード変更＋サインアウトだけでは不合格（多要素認証が任意のまま）', !caseOk('case3'));
  svc().policy.mfaRequired = true;
  check('ケース3 ＋多要素認証を全員に必須で合格（未登録の社員Bも次のサインインで登録）', caseOk('case3') && caseTools().signin('社員B'));

  loadCase('case4');
  check('ケース4 直す前は不合格', !caseOk('case4') && attackerHasAccess(svc(), 'c'));
  A('c').mfa = 'none'; svc().policy.mfaRequired = false; pw('c'); end('c');
  check('ケース4 多要素認証をやめると不合格', !caseOk('case4'));
  loadCase('case4');
  pw('c'); end('c');
  check('ケース4 パスワード変更＋サインアウトだけでは不合格（承認ボタンだけのまま）', !caseOk('case4'));
  svc().policy.mfaMethod = 'number';
  check('ケース4 ＋承認の方式を「番号の一致」で合格', caseOk('case4'));
  loadCase('case4');
  svc().policy.mfaMethod = 'number'; end('c');
  check('ケース4 番号の一致＋サインアウト（パスワードはそのまま）でも、攻撃者は入れない', !attackerHasAccess(svc(), 'c'));
  check('ケース4 ただし、漏れたパスワードを変えないと不合格', !caseOk('case4'));
  loadCase('case3');
  svc().policy.mfaRequired = true; end('b');
  check('ケース3 多要素認証を必須＋サインアウトでも、漏れたパスワードを変えないと不合格', !caseOk('case3'));

  loadCase('case5');
  check('ケース5 直す前は不合格', !caseOk('case5') && caseTools().web('社員D', 'cdn-update.example'));
  px().blockHosts.push('cdn-update.example');
  check('ケース5 禁止するだけでは不合格（感染したPCがつながったまま）', !caseOk('case5'));
  loadCase('case5');
  R('スイッチ').down = [4];
  check('ケース5 切り離すだけでは不合格（ほかのPCも同じ相手に行ける）', !caseOk('case5'));
  R('スイッチ').down = [1, 2, 3, 4, 5];
  px().blockHosts.push('cdn-update.example');
  check('ケース5 全員のPCを切り離すと不合格', !caseOk('case5'));
  R('スイッチ').down = [4];
  check('ケース5 社員Dだけを切り離し＋禁止で合格', caseOk('case5'));

  loadCase('case6');
  check('ケース6 直す前は不合格', !caseOk('case6') && !!A('e').forward);
  A('e').forward = '';
  check('ケース6 転送をやめるだけでは不合格', !caseOk('case6'));
  loadCase('case6');
  pw('e'); end('e');
  check('ケース6 パスワード変更＋サインアウトだけでは不合格（転送が残る）', !caseOk('case6'));
  A('e').forward = ''; px().blockHosts.push('gyomu-login.example');
  check('ケース6 多要素認証を必須にしないと不合格', !caseOk('case6'));
  svc().policy.mfaRequired = true;
  check('ケース6 パスワード変更＋サインアウト＋転送をやめる＋多要素認証を必須＋偽のページの禁止で合格', caseOk('case6'));

  // 画面のボタンで直す：原因の場所は余計な作業に数えず、原因でない場所は数える
  loadCase('case5');
  openWindow(R('スイッチ').id, 'portlist');
  winBodyEl.querySelector('[data-port-toggle="4"]').click();
  check('ケース5 社員Dのポートを止めるのは、余計な作業に数えない', !(state.caseRun.touched || []).length && R('スイッチ').down.includes(4));
  openWindow(R('業務クラウド').id, 'svcacct');
  winBodyEl.querySelector('[data-pw-reset="a"]').click();
  check('ケース5 関係ないアカウントのパスワードを変えると、余計な作業に数える', (state.caseRun.touched || []).includes('acct:業務クラウド:a'));
  closeWindow();
  state.view = 'free'; state.caseId = null; state.selected = null;
}

/*@@REPORTS@@*/
// ===== 報告書のデータ（ケースごと）。各問いの最初の選択肢が正解。再発防止は、最初の2つが正解（技術・運用ルール）。画面では並べ替えて出す =====
const REPORT_SALT = 12;
const REPORTS = {
  case1: {
    exam: 'プロキシ（フォワードプロキシ）は、利用者の代わりにWebの通信を中継し、URLフィルタやログで出口を管理する',
    ref: 'RFC 9110 9.3.6節（CONNECT）',
    cause: [
      ['新しい発注サイトが「新しく登録されたドメイン」に分類され、プロキシのその分類の禁止に当たっていた', '正しい。アクセスのログの「当たったルール」に出ていました。'],
      ['発注サイトが止まっていた', '違う。取引先は動いていると確かめていて、拒否したのはプロキシでした。'],
      ['社員AのPCのプロキシの設定が間違っていた', '違う。ほかのサイトはプロキシ経由で開けていました。'],
      ['本社ルータのフィルタが、発注サイトを止めていた', '違う。ルータはプロキシからの443番を許可しています。拒否したのはプロキシでした。'],
    ],
    mech: [
      ['プロキシは名前と分類を見て判断し、作ったばかりのサイトは偽のサイトと同じ「新しく登録されたドメイン」になりやすい', '正しい。だからこの分類は禁止したままにし、確かめたサイトだけを例外にします。'],
      ['プロキシは、取引先のサイトかどうかを自動で見分けて許可する', '違う。プロキシは取引先かどうかを知りません。'],
      ['PCが直接インターネットに出れば、プロキシに関係なく開ける', '違う。本社ルータのフィルタで、プロキシ以外から外の443番へは出られません。'],
      ['プロキシは、HTTPS の暗号化された中身を読んで拒否した', '違う。CONNECT で見えるのは名前（と分類）だけで、その先は暗号化されています。'],
    ],
    prevent: [
      ['tech', '確かめたサイトだけを例外の許可に足し、許可の一覧を定期的に見直す', '正しい。分類の禁止の安全を保ったまま、業務を止めません。'],
      ['rule', '例外の申請の手順（誰が・どのサイトを・何のために・本物だとどう確かめたか）を決める', '正しい。だまされて偽のサイトを許可することを防げます。'],
      ['tech', '「新しく登録されたドメイン」の禁止をやめる', '違う。偽のログインページなどの危ないサイトも開いてしまいます。'],
      ['tech', '購買の人のPCだけ、プロキシを使わない設定にする', '違う。出口の管理とログがなくなり、ルータのフィルタでも止まります。'],
      ['rule', '開けないサイトがあったら、各自でスマホから開くことにする', '違う。会社の管理の外で業務をすることになり、危険です。'],
      ['rule', 'プロキシの拒否は、問い合わせがあっても調べない', '違う。拒否の理由はログで分かるので、調べて正しく判断します。'],
    ],
  },
  case2: {
    exam: 'フィッシングは、本物そっくりの偽のサイトで、パスワードなどを入力させてだまし取る手口',
    ref: 'RFC 6265（Cookie。セッション）、フィッシング対策協議会、NIST SP 800-63B（版・節は未確認）',
    cause: [
      ['社員Aさんが偽のログインページにパスワードを入れ、攻撃者にサインインされてセッションが残っていた', '正しい。アクセスのログとサインインのログの時刻がつながっていました。'],
      ['業務クラウドが攻撃されて、全員のパスワードが漏れた', '違う。サインインのログで不審なのはアカウント a だけでした。'],
      ['社員AさんのPCがウイルスに感染していた', '違う。パスワードは、偽のページに自分で入力したものが渡りました。'],
      ['プロキシが偽のページを作っていた', '違う。偽のページは外の不審なサーバにありました。'],
    ],
    mech: [
      ['手に入れたパスワードですぐサインインされ、セッションが残るので、パスワードの変更とサインアウトの両方が要る', '正しい。この教材のサービスでは、パスワードを変えてもセッションは消えません。'],
      ['パスワードを変えれば、サインインしたままの攻撃者も自動で追い出される', '違う。サービスによっては残ります。セッションの一覧を確かめて消します。'],
      ['偽のページは、名前を見れば必ず見分けられる', '違う。似た名前で作られるので、見分けにくいことがあります。仕組みでも防ぎます。'],
      ['偽のページを開いただけで、パスワードが自動で盗まれる', '違う。今回は、パスワードを入力したことで渡りました。'],
    ],
    prevent: [
      ['tech', 'パスキーなどのフィッシングに強い認証を進め、それまでは多要素認証を全員に必須にする', '正しい。偽のページでパスワードを取られても、サインインされにくくなります。'],
      ['rule', '「パスワードを入れてしまった」をすぐ情シスに言える窓口を作り、怪しいメールの見分け方の訓練をする', '正しい。気づくのが早いほど、被害が小さくなります。'],
      ['tech', '社員Aさんのアカウントを削除する', '違う。本人が仕事できなくなります。パスワードの変更とサインアウトで足ります。'],
      ['tech', 'メールの受信をすべて止める', '違う。業務が止まります。'],
      ['rule', 'だまされた人の名前を社内に公表する', '違う。報告しにくくなり、次に気づくのが遅れます。'],
      ['rule', 'パスワードを毎週変える決まりにする', '違う。覚えにくくなり、使い回しや書き残しが増えます。漏れたときに変えるのが基本です。'],
    ],
  },
  case3: {
    exam: 'リスト型攻撃（パスワードリスト攻撃）は、ほかで漏れたIDとパスワードの組を使ってログインを試す攻撃',
    ref: 'NIST SP 800-63B（版・節は未確認）、IPA「情報セキュリティ10大脅威」',
    cause: [
      ['ほかのサービスで漏れたパスワードを業務クラウドでも使い回していて、多要素認証のないアカウント b にサインインされた', '正しい。同じ接続元から、b だけ成功していました。'],
      ['業務クラウドのパスワードが短すぎた', '違う。今回は、ほかで漏れたパスワードそのものを試されました。'],
      ['社員Bさんが偽のログインページにパスワードを入れた', '違う。アクセスのログに、偽のページを開いた記録はありませんでした。'],
      ['社員全員のパスワードが漏れていた', '違う。ほかのアカウントは「パスワードが違う」で失敗していました。'],
    ],
    mech: [
      ['漏れたIDとパスワードの組を、いろいろなサービスで試すので、使い回していたアカウントだけ成功する', '正しい。1つの接続元から多くのアカウントへの失敗のあとの成功が手がかりです。'],
      ['攻撃者は、パスワードを1文字ずつ全部試して当てた', '違う。ログの失敗はアカウントごとに1回で、総当たりではありません。'],
      ['多要素認証を必須にすると、未登録の人は二度とサインインできなくなる', '違う。この教材では、次に社内からサインインしたときに登録します。'],
      ['接続元のアドレスを1つ止めれば、同じ攻撃は二度と来ない', '違う。攻撃者は接続元を変えられます。'],
    ],
    prevent: [
      ['tech', '多要素認証を全員に必須にし、登録は社内のネットワークからだけに限る', '正しい。パスワードだけではサインインできなくなります。'],
      ['rule', 'パスワードの使い回しを禁止し、パスワード管理の仕組みを会社で用意する', '正しい。ほかのサービスの漏れが会社に及ばなくなります。'],
      ['tech', '社員全員のアカウントを止める', '違う。業務が止まります。'],
      ['tech', '接続元 198.51.100.200 だけを止めて終わりにする', '違う。接続元を変えれば同じことができます。'],
      ['rule', 'パスワードの使い回しは、各自の判断に任せる', '違う。今回のように会社の入口になります。'],
      ['rule', '海外からの通知は、迷惑メールとして無視する決まりにする', '違う。今回のように、本当の乗っ取りの知らせのことがあります。'],
    ],
  },
  case4: {
    exam: '多要素認証は、知識（パスワード）・所持（スマホなど）・生体（指紋など）のうち、2つ以上を組み合わせる認証',
    ref: 'NIST SP 800-63B（版・節は未確認）、IPA「情報セキュリティ10大脅威」',
    cause: [
      ['パスワードが漏れていたうえ、承認ボタンだけの方式だったため、何度も送りつけられた通知を承認してしまった', '正しい。夜中に「承認されなかった」が続き、最後に成功していました。'],
      ['社員Cさんのスマホが盗まれた', '違う。社員Cさんは自分のスマホで承認を押しています。'],
      ['多要素認証が設定されていなかった', '違う。設定されていましたが、承認ボタンだけの方式でした。'],
      ['業務クラウドの不具合で、通知が何度も出た', '違う。ログでは、海外の接続元からのサインインごとに通知が出ていました。'],
    ],
    mech: [
      ['承認ボタンだけの方式は、押すだけで承認になるので、通知を何度も送りつけて押させることができる', '正しい。番号の一致なら、自分がサインインしていないときは承認できません。'],
      ['多要素認証があれば、パスワードが漏れても絶対に安全', '違う。方式によっては、今回のように押させられます。'],
      ['通知を押さなければ、パスワードが漏れていても問題はない', '違う。漏れたパスワードは変える必要があります。'],
      ['多要素認証をやめれば、通知が来なくなるので安全になる', '違う。パスワードだけで入られるようになります。'],
    ],
    prevent: [
      ['tech', '承認の方式を「番号の一致」にし、さらにパスキーなどのフィッシングに強い認証へ移る', '正しい。通知を押させる手口が効かなくなります。'],
      ['rule', '身に覚えのない承認の通知は押さずにすぐ知らせる、を全員に周知し、知らせた人を責めない', '正しい。早く気づけます。'],
      ['tech', '多要素認証をやめる', '違う。パスワードだけで入られます。'],
      ['tech', '夜中は業務クラウドを使えなくする', '違う。攻撃は昼にも来ます。根本の対策になりません。'],
      ['rule', '通知が多いときは、全部「承認」して止める', '違う。攻撃者を入れてしまいます。'],
      ['rule', '押してしまった人の評価を下げる', '違う。報告しなくなり、被害が広がります。'],
    ],
  },
  case5: {
    exam: 'C&Cサーバ（指令サーバ）は、感染したPCに命令を送ったり、盗んだ情報を受け取ったりするサーバ',
    ref: 'IPA「情報セキュリティ10大脅威」、JPCERT/CC（名称・年度は未確認）',
    cause: [
      ['社員DのPCが、入れたソフトに紛れていたウイルスに感染し、外の指令サーバと5分おきに通信していた', '正しい。アクセスのログに、決まった間隔のくり返しがありました。'],
      ['PCのメモリが足りなかった', '違う。重さだけでなく、業務と関係ない名前への定期的な通信がありました。'],
      ['プロキシが遅かった', '違う。ほかのPCは普通に使えていました。'],
      ['業務クラウドが乗っ取られていた', '違う。サインインのログに不審な記録はありませんでした。'],
    ],
    mech: [
      ['感染したPCは、決まった間隔で外のサーバに指令を問い合わせることがあり、アクセスのログに一定の間隔のくり返しとして残る', '正しい。業務と関係ない名前・知らない分類も手がかりです。'],
      ['感染したPCは、電源を切れば何も残らないので、すぐ切るのがよい', '違う。メモリの中の手がかりが消えます。切り離して、電源は切らずに調べる担当へ渡します。'],
      ['プロキシで名前を禁止すれば、PCの中のウイルスも消える', '違う。外との連絡は止まりますが、PCの中には残っています。'],
      ['同じ社内のほかのPCは、感染したPCがつながっていても影響を受けない', '違う。社内のほかの機器に広がることがあります。'],
    ],
    prevent: [
      ['tech', '許可していないソフトを入れられないようにし（管理者の権限を渡さない）、使ってよいソフトの一覧を作る', '正しい。感染の入口を減らせます。'],
      ['rule', 'アクセスのログを定期的に見て、知らない名前への一定の間隔の通信を探し、見つけたときの切り離しの手順を決めておく', '正しい。早く気づいて、広がる前に止められます。'],
      ['tech', '社員全員のPCをネットワークから切り離す', '違う。業務が止まります。感染したPCから切り離します。'],
      ['tech', '社員DのPCを再起動して様子を見る', '違う。感染は直らず、つながったままです。'],
      ['rule', '無料のソフトは、各自の判断で入れてよいことにする', '違う。今回の感染の入口でした。'],
      ['rule', 'PCが重いという相談は、再起動を案内して終わりにする', '違う。感染の手がかりを見逃します。'],
    ],
  },
  case6: {
    exam: 'ビジネスメール詐欺（BEC）は、取引先や経営者になりすましたメールで、偽の口座に送金させる詐欺',
    ref: 'IPA「情報セキュリティ10大脅威」（年度は未確認）、警察庁（相談の窓口。名称は未確認）',
    cause: [
      ['経理Eさんが偽のログインページにパスワードを入れてアカウントを乗っ取られ、外への自動転送を仕込まれていた', '正しい。アクセスのログ・サインインのログ・アカウントの転送先がつながっていました。'],
      ['取引先のメールが乗っ取られていた', '違う。偽のメールは、御社の経理Eさんのアカウントから送られていました。'],
      ['経理EさんのPCがウイルスに感染していた', '違う。プロキシのログに定期的な不審な通信はなく、パスワードは偽のページで渡りました。'],
      ['業務クラウドの管理者のアカウントが乗っ取られた', '違う。不審なのはアカウント e だけでした。'],
    ],
    mech: [
      ['転送を仕込むと、パスワードを変えられても転送をやめるまでメールを読み続けられ、取引のやり取りに合わせて偽の振込先を送れる', '正しい。だから転送の確認が欠かせません。'],
      ['パスワードを変えれば、仕込まれた転送も自動で消える', '違う。転送はアカウントの設定として残ります。'],
      ['攻撃者は、経理Eさんのメールを読まずに、適当な時期に偽のメールを送った', '違う。取引のやり取りを読み、本物らしい時期と文面で送るのが手口です。'],
      ['取引先が確かめの電話をしたのは、余計なことだった', '違う。電話での確かめが、今回の被害を防ぎました。'],
    ],
    prevent: [
      ['tech', '外のアドレスへの自動転送を会社の設定で禁止し、多要素認証を全員に必須にする', '正しい。乗っ取りと情報の持ち出しの両方を防ぎます。'],
      ['rule', '振込先の変更はメールだけで受け付けず、前から知っている電話番号で確かめる決まりにし、取引先にも伝える', '正しい。だましのメールが届いても、お金が動きません。'],
      ['tech', '経理Eさんのアカウントを削除して、作り直す', '違う。転送やログの調べがしにくくなり、業務も止まります。'],
      ['tech', 'メールの署名を新しくする', '違う。署名は簡単にまねされます。'],
      ['rule', '取引先には知らせず、社内だけで片付ける', '違う。取引先がだまされて振り込むおそれがあります。すぐ伝えます。'],
      ['rule', '振込先の変更は、急ぎのときはメールの返信だけで確かめる', '違う。返信先は攻撃者かもしれません。別の手段で確かめます。'],
    ],
  },
};
/*@@REPORTS-END@@*/
