// ===== 報告書（全テーマ共通。src/shared/report-kit.js を tools/sync-report-kit.pl で各テーマに入れる） =====
// 通信の判定に合格したあと、原因・しくみ・再発防止策を選んで提出する。
// 評価（★）は「調べ方（ヒントの数・判定の回数）」と「報告書（最初の提出の正解数）」の低いほうになる。
// データ（REPORTS）は、最初の選択肢が正解の形で書く。画面では決まった規則で並べ替えて、正解の位置が偏らないようにする。
const REPORT_KIND = { tech: '技術の対策', rule: '運用・ルールの対策' };
const REPORT_RULE = '評価の決め方：<strong>調べ方</strong>（ヒントなし・1回目の判定で合格 → ★3、ヒント1個まで・判定3回まで → ★2、それ以外 → ★1）と、<strong>報告書</strong>（最初の提出で4問中4問正解 → ★3、2〜3問 → ★2、0〜1問 → ★1）の、<strong>低いほう</strong>が評価になります。報告書は何度でも出し直せますが、評価は最初の提出で決まります。';
// 物理層のテーマだけ、調べ方の評価に「余計な作業」が加わる
function reportRule() {
  if (typeof FEAT === 'undefined' || !FEAT.extraWork) return REPORT_RULE;
  return REPORT_RULE + 'このテーマでは、原因ではない場所を挿し直す・取り替える・設定を変えると<strong>余計な作業</strong>として数え（同じ場所は1回）、2回以上で調べ方は最大★2、4回以上で★1になります。';
}
// 再発防止策の正解2つの位置（ケースごとに順に使う）
const REPORT_PAIRS = [[1, 4], [0, 3], [2, 5], [3, 4], [0, 5], [1, 2], [2, 4], [0, 1], [3, 5]];

function reportData(cs) {
  if (cs._report) return cs._report;
  const R = (typeof REPORTS !== 'undefined' && REPORTS[cs.id]) || cs.report;
  if (!R) return null;
  const idx = CASES.indexOf(cs), salt = (typeof REPORT_SALT === 'number' ? REPORT_SALT : 0);
  const tidy = (w) => String(w).replace(/^(正しい|違う)。/, '');
  const place = (list, pos) => { const ok = list[0], rest = list.slice(1); rest.splice(pos, 0, ok); return rest; };
  const one = (arr, pos) => place(arr.map(([t, why], i) => ({ t, why: tidy(why), ok: i === 0 })), pos % arr.length);
  // 再発防止：0=技術の正解、1=運用・ルールの正解、2〜=間違い（kind は各選択肢の3番目）
  const pv = R.prevent.map(([kind, t, why], i) => ({ kind, t, why: tidy(why), ok: i < 2 }));
  const pair = REPORT_PAIRS[(idx + salt) % REPORT_PAIRS.length].filter(p => p < pv.length);
  const order = new Array(pv.length).fill(null);
  const goods = (idx % 2) ? [pv[1], pv[0]] : [pv[0], pv[1]];
  order[pair[0]] = goods[0]; order[pair[1]] = goods[1];
  const bads = pv.slice(2);
  for (let i = 0; i < order.length; i++) if (!order[i]) order[i] = bads.shift();
  cs._report = {
    exam: R.exam, ref: R.ref,
    cause: one(R.cause, idx + salt),
    mech: one(R.mech, idx * 3 + salt + 1),
    prevent: order,
  };
  return cs._report;
}

// 調べ方の評価（判定に合格したときに決まる）
function investStars(r) {
  const base = (r.hints === 0 && r.reports <= 1) ? 3 : (r.hints <= 1 && r.reports <= 3) ? 2 : 1;
  if (typeof FEAT === 'undefined' || !FEAT.extraWork) return base;
  // 物理層のテーマだけ：原因ではない場所への変更（余計な作業）が多いと下がる
  const extra = r.extra || 0;
  return extra >= 4 ? 1 : extra >= 2 ? Math.min(base, 2) : base;
}
function reportStars(score) { return score >= 4 ? 3 : score >= 2 ? 2 : 1; }

// 判定に合格したとき（各テーマの reportCase から呼ぶ）
function caseSolved(cs, r) {
  r.inv = investStars(r);
  r.stars = 0;
  r.report = null;
  r.picks = { cause: -1, mech: -1, prevent: [] };
  log(`通信が回復しました（判定 ${r.reports} 回、ヒント ${r.hints} 個${typeof FEAT !== 'undefined' && FEAT.extraWork ? `、余計な作業 ${r.extra || 0} 回` : ''}）。最後に報告書を書いてください。`, 'good');
  state.selected = null;
  state.reportOpen = true;
  r.view = 'form';
}

// 解決したときの左の欄のメッセージ
function solvedMsg(r) {
  if (!r.solved) return '';
  if (!r.report) return `<div class="msg ok"><strong>通信が回復しました</strong><br>最後に、原因と再発防止策をまとめた<strong>報告書</strong>を書くと、評価と解説が出ます。<div class="btn-row"><button class="btn" data-report-open="1">報告書を書く</button></div></div>`;
  return `<div class="msg ok"><strong>解決しました ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</strong>（報告書 ${r.report.first.score} / 4 問正解）<br>説明の欄に解説があります。<div class="btn-row"><button class="btn sub btn-small" id="debrief-btn">解説を見る</button><button class="btn sub btn-small" data-report-open="1">報告書を見る</button></div>${nextButtons()}</div>`;
}

// 解説の欄：報告書を出す前は、解説を出さない（答えが分かってしまうため）
function reportPending() {
  return `<h3>報告書を書いてください</h3><p>通信は回復しました。報告書（原因・しくみ・再発防止策）を提出すると、評価と解説が出ます。</p><button class="btn" data-report-open="1">報告書を書く</button>`;
}
function reportSummary(r) {
  if (!r.report) return '';
  const f = r.report.first;
  return `<p>報告書（最初の提出）：4問中 <strong>${f.score}</strong> 問正解 → 報告書の評価 ${'★'.repeat(reportStars(f.score))}／調べ方の評価 ${'★'.repeat(r.inv)}</p><p class="hint-small">${reportRule()}</p>`;
}

function reportDlg() {
  let d = document.getElementById('report-dlg');
  if (!d) {
    d = document.createElement('div');
    d.id = 'report-dlg'; d.className = 'report-dlg'; d.hidden = true;
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'report-title');
    document.body.appendChild(d);
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeReport(); });
  }
  return d;
}
function reportShown() { const d = document.getElementById('report-dlg'); return !!d && !d.hidden; }

function openReport() {
  const r = state.caseRun;
  if (!inCase() || !r?.solved) return false;   // 判定に合格する前は出さない
  state.reportOpen = true;
  r.view = r.report ? 'result' : 'form';
  renderReport();
  return true;
}
function closeReport() {
  state.reportOpen = false;
  const d = reportDlg(); d.hidden = true;
  const lay = document.getElementById('layout'); if (lay) lay.inert = false;
}

function renderReport() {
  const d = reportDlg(), cs = currentCase(), r = state.caseRun;
  if (!state.reportOpen || !inCase() || !r?.solved || !reportData(cs)) { d.hidden = true; const lay = document.getElementById('layout'); if (lay) lay.inert = false; return; }
  const R = reportData(cs), p = r.picks, result = r.view === 'result' && r.report;
  const last = result ? r.report.last : null;
  const idx = CASES.indexOf(cs);
  const opt = (q, o, i, type) => {
    const chosen = result ? (q === 'prevent' ? last.prevent.includes(i) : last[q] === i) : (q === 'prevent' ? p.prevent.includes(i) : p[q] === i);
    const kind = o.kind ? `<span class="rep-kind">［${REPORT_KIND[o.kind]}］</span>` : '';
    if (!result) {
      return `<label class="rep-opt"><input type="${type}" name="rep-${q}" value="${i}" ${chosen ? 'checked' : ''}><span>${kind}${o.t}</span></label>`;
    }
    const mark = o.ok ? '<span class="rep-mark ok">✓ 正しい</span>' : '<span class="rep-mark ng">✗ 違う</span>';
    return `<div class="rep-opt done ${chosen ? 'chosen' : ''}"><div>${mark}${chosen ? '<span class="rep-you">あなたの答え</span>' : ''}</div><div>${kind}${o.t}</div><div class="rep-why">${o.why}</div></div>`;
  };
  const group = (q, title, lead, type) => `<fieldset class="rep-q"><legend>${title}</legend><p class="rep-lead">${lead}</p>${R[q].map((o, i) => opt(q, o, i, type)).join('')}</fieldset>`;
  const scoreLine = result ? (() => {
    const f = r.report.first;
    return `<p class="rep-score">今回の答え：4問中 <strong>${last.score}</strong> 問正解。<br>評価（最初の提出で決定）：<strong class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</strong>（調べ方 ${'★'.repeat(r.inv)}、報告書 ${f.score} / 4 問）</p>`;
  })() : '';
  d.innerHTML = `<div class="rep-box">
    <div class="rep-head"><h2 id="report-title" tabindex="-1">報告書：ケース${idx + 1}　${cs.company}</h2>
      <p>${result ? '答え合わせ。選択肢ごとに理由を書いています。' : '上司に出すつもりで、原因と対策を選んでください。'}</p></div>
    <div class="rep-body">
      ${group('cause', '(1) 原因', '何が原因でしたか。1つ選んでください。', 'radio')}
      ${group('mech', '(2) なぜその症状になったか（しくみ）', '症状が出たしくみを、1つ選んでください。', 'radio')}
      ${result && R.ref ? `<p class="source">しくみの根拠：${R.ref}</p>` : ''}
      ${group('prevent', '(3) 再発防止策', '<strong>2つ</strong>選んでください。正解は「技術の対策」と「運用・ルールの対策」が1つずつです。', 'checkbox')}
      <p class="rep-exam"><strong>支援士試験での問われ方：</strong>${R.exam}</p>
      <p class="hint-small">${reportRule()}</p>
    </div>
    <div class="rep-foot">
      ${scoreLine}
      <p class="rep-msg" id="rep-msg" role="status"></p>
      <div class="btn-row">
        ${result
          ? `<button class="btn" id="rep-debrief">解説を見る</button><button class="btn sub" id="rep-retry">もう一度答える</button><button class="btn sub" id="rep-close">閉じる</button>`
          : `<button class="btn" id="rep-submit">提出する</button><button class="btn sub" id="rep-close">${r.report ? '答え合わせに戻る' : 'あとで書く'}</button>`}
      </div>
    </div></div>`;
  const wasHidden = d.hidden;
  d.hidden = false;
  const lay = document.getElementById('layout'); if (lay) lay.inert = true;
  if (!result) {
    d.querySelectorAll('input').forEach(inp => {
      inp.onchange = () => {
        const q = inp.name.slice(4), v = Number(inp.value);
        if (q === 'prevent') p.prevent = [...d.querySelectorAll('input[name="rep-prevent"]:checked')].map(x => Number(x.value));
        else p[q] = v;
        const m = document.getElementById('rep-msg'); if (m) m.textContent = '';
      };
    });
    document.getElementById('rep-submit').onclick = () => submitReport();
    document.getElementById('rep-close').onclick = () => { if (r.report) { r.view = 'result'; renderReport(); } else closeReport(); };
  } else {
    document.getElementById('rep-debrief').onclick = () => { closeReport(); state.selected = { kind: 'debrief' }; render(); };
    document.getElementById('rep-retry').onclick = () => { r.picks = { cause: -1, mech: -1, prevent: [] }; r.view = 'form'; renderReport(); };
    document.getElementById('rep-close').onclick = () => closeReport();
  }
  if (wasHidden || r._lastView !== r.view) { const h = document.getElementById('report-title'); if (h) h.focus({ preventScroll: true }); d.querySelector('.rep-body').scrollTop = 0; }
  r._lastView = r.view;
}

// 画面を描き直すたびに呼ぶ：出す場面でなければ隠し、出すべきなのに隠れていれば出す（出ているときは描き直さない）
function syncReport() {
  const d = document.getElementById('report-dlg'), r = state.caseRun;
  const want = state.reportOpen && inCase() && r?.solved;
  if (!want) { if (d && !d.hidden) { d.hidden = true; const lay = document.getElementById('layout'); if (lay) lay.inert = false; } return; }
  if (!d || d.hidden) { r.view = r.view || (r.report ? 'result' : 'form'); renderReport(); }
}

function scoreReport(R, p) {
  return (R.cause[p.cause]?.ok ? 1 : 0) + (R.mech[p.mech]?.ok ? 1 : 0) + p.prevent.filter(i => R.prevent[i]?.ok).length;
}
function submitReport() {
  const cs = currentCase(), r = state.caseRun, R = reportData(cs), p = r.picks;
  const msg = document.getElementById('rep-msg');
  const missing = [p.cause < 0 && '(1) 原因', p.mech < 0 && '(2) しくみ', p.prevent.length !== 2 && `(3) 再発防止策（2つ。いま${p.prevent.length}つ）`].filter(Boolean);
  if (missing.length) { if (msg) msg.textContent = `まだ答えていない問いがあります：${missing.join('、')}`; return false; }
  const score = scoreReport(R, p);
  const ans = { cause: p.cause, mech: p.mech, prevent: p.prevent.slice(), score };
  if (!r.report) {
    r.report = { first: ans, last: ans, tries: 1 };
    r.stars = Math.min(r.inv, reportStars(score));
    const prev = state.progress[cs.id];
    if (!prev || prev.stars < r.stars) { state.progress[cs.id] = { stars: r.stars }; saveProgress(); }
    log(`報告書を提出しました：4問中 ${score} 問正解。ケース解決！ 評価 ${'★'.repeat(r.stars)}（判定 ${r.reports} 回、ヒント ${r.hints} 個）`, 'good');
  } else {
    r.report.last = ans; r.report.tries++;
    log(`報告書を出し直しました：4問中 ${score} 問正解（評価は最初の提出のまま）。`, 'muted');
  }
  r.view = 'result';
  renderReport();
  render();
  return true;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-report-open]');
  if (b && !b.disabled) openReport();
});

// ---- 自動テスト：報告書 ----
function reportTests(check) {
  const KEY = typeof PROGRESS_KEY !== 'undefined' ? PROGRESS_KEY : null;
  let saved = null; try { saved = KEY ? localStorage.getItem(KEY) : null; } catch (e) { /* 読めなくてもよい */ }
  // データの決まり
  const bad = [];
  for (const cs of CASES) {
    const R = reportData(cs);
    if (!R) { bad.push(cs.id + '：データなし'); continue; }
    const okN = (a) => a.filter(o => o.ok).length;
    if (R.cause.length !== 4 || okN(R.cause) !== 1) bad.push(cs.id + '：原因');
    if (R.mech.length !== 4 || okN(R.mech) !== 1) bad.push(cs.id + '：しくみ');
    if (R.prevent.length < 5 || R.prevent.length > 6 || okN(R.prevent) !== 2) bad.push(cs.id + '：再発防止の数');
    const goods = R.prevent.filter(o => o.ok).map(o => o.kind).sort().join(',');
    if (goods !== 'rule,tech') bad.push(cs.id + '：再発防止の正解の種類 ' + goods);
    if (R.prevent.some(o => !REPORT_KIND[o.kind])) bad.push(cs.id + '：種類の名前');
    if (!R.prevent.some(o => !o.ok && o.kind === 'tech') || !R.prevent.some(o => !o.ok && o.kind === 'rule')) bad.push(cs.id + '：間違いの選択肢に技術と運用の両方がない');
    if ([...R.cause, ...R.mech, ...R.prevent].some(o => !o.t || !o.why)) bad.push(cs.id + '：理由のない選択肢');
    if (!R.exam || !R.ref) bad.push(cs.id + '：試験での問われ方・根拠');
  }
  check(`報告書：全${CASES.length}件に報告書のデータがあり、選択肢の数と正解の数が決まりどおり`, bad.length === 0, bad.join(' / '));
  check('報告書：再発防止の正解は「技術」と「運用・ルール」が1つずつ', CASES.every(cs => reportData(cs).prevent.filter(o => o.ok).map(o => o.kind).sort().join() === 'rule,tech'));
  const pos = (q) => new Set(CASES.map(cs => reportData(cs)[q].findIndex(o => o.ok)));
  const ppos = new Set(CASES.map(cs => reportData(cs).prevent.map((o, i) => o.ok ? i : '').join('')));
  check('報告書：正解の位置がケースごとに偏らない（原因・しくみ・再発防止で、それぞれ3通り以上）', pos('cause').size >= 3 && pos('mech').size >= 3 && ppos.size >= 3, `${pos('cause').size}/${pos('mech').size}/${ppos.size}`);

  const cs = CASES[0];
  startCase(cs.id); render();
  const r = state.caseRun;
  check('報告書：判定に合格する前は報告書が出ない', !openReport() && !reportShown() && !document.querySelector('#tools [data-report-open], #case-panel [data-report-open]'));
  $('report-btn').click();
  check('報告書：直す前の報告では報告書が出ない', !r.solved && !reportShown());
  // 合格したことにする（通信の判定は、各テーマのケースのテストで確かめている）
  r.reports = 1; r.hints = 0; r.solved = true; caseSolved(cs, r); render(); renderReport();
  const d = reportDlg();
  check('報告書：判定に合格すると報告書が出る', reportShown() && d.querySelectorAll('input[name="rep-cause"]').length === 4 && d.querySelectorAll('input[name="rep-prevent"]').length >= 5);
  { const b = $('rep-submit')?.getBoundingClientRect();
    check('報告書：幅1366×高さ768で「提出する」が見える', !!b && b.height > 0 && b.top >= 0 && b.bottom <= Math.min(768, window.innerHeight) && b.right <= Math.min(1366, window.innerWidth), b ? `${Math.round(b.top)}-${Math.round(b.bottom)}` : 'なし'); }
  { const R = reportData(cs), html = d.innerHTML, txt = d.textContent;
    const leak = [...R.cause, ...R.mech, ...R.prevent].some(o => txt.includes(o.why.replace(/<[^>]+>/g, '').slice(0, 20)));
    check('報告書：提出する前は、画面にもHTMLにも正解の印がない', !d.querySelector('.rep-mark, .rep-why, .ok, .ng, [data-ok]') && !/✓ 正しい|✗ 違う/.test(txt) && !leak && !/data-ok|class="[^"]*\bok\b/.test(html)); }
  check('報告書：評価の決め方が画面に書いてある', d.textContent.includes('評価の決め方') && d.textContent.includes('低いほう'));
  check('報告書：解決画面には「報告書を書く」が出て、出す前は「次のケースへ」が出ない', !!document.querySelector('[data-report-open]') && !document.querySelector('#tools [data-go-case], #case-panel [data-go-case]'));
  state.selected = { kind: 'debrief' }; renderInfo();
  check('報告書：出す前は解説（原因）を出さない', !infoBody.textContent.includes(cs.explain.cause.replace(/<[^>]+>/g, '').slice(0, 15)));
  // 答えずに提出
  $('rep-submit').click();
  check('報告書：答えていない問いがあると提出できない', !r.report && $('rep-msg').textContent.includes('まだ答えていない'));
  const R = reportData(cs);
  const pick = reportPick;
  // 間違えた答えで最初に提出 → ★は上がらない
  pick(false); $('rep-submit').click();
  check('報告書：間違えると★が上がらない（調べ方は★3でも、報告書0問なら★1）', r.report?.first.score === 0 && r.stars === 1, `${r.report?.first.score} ${r.stars}`);
  { const n = R.cause.length + R.mech.length + R.prevent.length;
    check('報告書：提出すると、選択肢ごとに「正しい／違う」と理由が出る', d.querySelectorAll('.rep-why').length === n && d.querySelectorAll('.rep-mark').length === n && d.querySelectorAll('.rep-you').length === 4); }
  // 出し直し（全問正解）→ 評価は最初のまま
  $('rep-retry').click(); pick(true); $('rep-submit').click();
  check('報告書：出し直しても、評価は最初の提出で決まる', r.report.tries === 2 && r.report.last.score === 4 && r.report.first.score === 0 && r.stars === 1 && state.progress[cs.id]?.stars >= 1);
  $('rep-debrief').click();
  check('報告書：提出後は解説が出て、報告書の結果と評価の決め方も載る', !reportShown() && infoBody.textContent.includes(cs.explain.cause.replace(/<[^>]+>/g, '').slice(0, 15)) && infoBody.textContent.includes('報告書（最初の提出）') && infoBody.textContent.includes('評価の決め方'));
  check('報告書：提出後は「次のケースへ」が出る', !!document.querySelector(`[data-go-case="${CASES[1].id}"]`));
  // 正しく答えると★が上がる
  startCase(cs.id); render();
  const r2 = state.caseRun; r2.reports = 1; r2.hints = 0; r2.solved = true; caseSolved(cs, r2); render(); renderReport();
  pick(true); $('rep-submit').click();
  check('報告書：正しく答えると★が上がる（調べ方★3・報告書4問正解なら★3）', r2.report.first.score === 4 && r2.stars === 3);
  closeReport();
  check('報告書：閉じると画面がまた使える', !reportShown() && !document.getElementById('layout')?.inert);
  // 後片付け（進み具合を元に戻す）
  try { if (KEY) { if (saved === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, saved); } } catch (e) { /* 書けなくてもよい */ }
  state.progress = loadProgress();
  state.caseId = null; state.caseRun = null; state.selected = null; state.reportOpen = false;
}

// テスト用：正しい答え（good=true）か、間違いの答えを選ぶ
function reportPick(good) {
  const R = reportData(currentCase()), d = reportDlg();
  const sel = (q) => { const i = R[q].findIndex(o => good ? o.ok : !o.ok); d.querySelector(`input[name="rep-${q}"][value="${i}"]`).click(); };
  sel('cause'); sel('mech');
  R.prevent.map((o, i) => [o, i]).filter(([o]) => good ? o.ok : !o.ok).slice(0, 2).forEach(([, i]) => d.querySelector(`input[name="rep-prevent"][value="${i}"]`).click());
}
// テスト用：報告書を開いて答え、提出して閉じる
function reportAnswer(good) {
  if (!openReport()) return false;
  reportPick(good);
  const ok = submitReport();
  closeReport(); state.selected = { kind: 'debrief' }; render();
  return ok;
}

// 見やすさのテストで、報告書（答える前・答え合わせ）も確かめる
function reportAudit(cs, audit) {
  const r = state.caseRun;
  if (!r || !reportData(cs)) return;
  const KEY = typeof PROGRESS_KEY !== 'undefined' ? PROGRESS_KEY : null;
  let saved = null; try { saved = KEY ? localStorage.getItem(KEY) : null; } catch (e) { /* 読めなくてもよい */ }
  r.solved = true; caseSolved(cs, r); render(); renderReport();
  audit('報告書「' + cs.company + '」');
  const R = reportData(cs), d = reportDlg();
  d.querySelector(`input[name="rep-cause"][value="${R.cause.findIndex(o => o.ok)}"]`).click();
  d.querySelector(`input[name="rep-mech"][value="${R.mech.findIndex(o => !o.ok)}"]`).click();
  R.prevent.forEach((o, i) => { if (o.ok) d.querySelector(`input[name="rep-prevent"][value="${i}"]`).click(); });
  submitReport(); audit('報告書の答え合わせ「' + cs.company + '」');
  closeReport();
  state.selected = { kind: 'debrief' }; renderInfo(); audit('解説（報告書のあと）「' + cs.company + '」');
  try { if (KEY) { if (saved === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, saved); } } catch (e) { /* 書けなくてもよい */ }
  state.progress = loadProgress();
}
