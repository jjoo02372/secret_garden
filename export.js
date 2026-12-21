/* 비밀의 식물원 — 5단계: 기록 내보내기
   - 끝까지 한 학생의 기록은 이 기기(브라우저)에 따로 모아 둔다(백업). 여러 학생을 한 기기에서 할 때 한꺼번에 내보낼 수 있다.
   - 내보내기: 복사(JSON, 점수표 CSV, 문항 CSV, 행동 기록 CSV), 파일로 저장(가능한 곳에서만), 새 학생 시작. */
{
const G = window.G, $ = id => document.getElementById(id);
const KEY = 'secret-garden-sessions-v1';

/* ---------- 이 기기에 모아 둔 세션 ---------- */
function loadArchive() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
function saveArchive(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }
function snapshot() {
  const S = G.S;
  return { sid:S.sid, name:S.student || S.name, game:G.VER, form:S.form || '', predict:S.predict, version:S.version, finished:!!S.finished,
    startedAt:S.log[0]?.at, savedAt:new Date().toISOString(), answers:S.answers, tasks:S.tasks, log:S.log };
}
function archiveCurrent() {
  if (!G.S.sid) return false;
  const list = loadArchive().filter(x => x.sid !== G.S.sid);
  list.push(snapshot());
  return saveArchive(list);
}

/* ---------- 표 만들기 ---------- */
const ITEMS = Object.keys(G.researcher.META);
const csvCell = v => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCSV = (head, rows) => '\uFEFF' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');

// 학생 한 줄: 문항별 자동 점수(사람 채점이 필요한 칸은 비움), 선택, 까닭
function scoreCSV(sessions) {
  const head = ['sid', 'name', 'finished', 'auto_total', 'needs_rating_n', 'total_sec',
    ...ITEMS.map(i => i + '_auto'), ...ITEMS.map(i => i + '_answer'), ...ITEMS.map(i => i + '_reason')];
  const rows = sessions.map(s => {
    const A = s.answers || {}, last = s.log[s.log.length - 1];
    const sum = ITEMS.reduce((t, i) => t + (A[i] && A[i].auto != null ? A[i].auto : 0), 0);
    const pend = ITEMS.filter(i => A[i] && A[i].auto == null).length;
    return [s.sid, s.name, s.finished, sum, pend, last ? Math.round(last.t / 1000) : '',
      ...ITEMS.map(i => A[i] ? (A[i].auto ?? '') : ''), ...ITEMS.map(i => G.researcher.answerText(A[i])), ...ITEMS.map(i => A[i]?.reason ?? '')];
  });
  return toCSV(head, rows);
}
// 학생×문항 한 줄: 행동 요약까지
function itemCSV(sessions) {
  const head = ['sid', 'name', 'scene', 'ai', 'content', 'answer', 'reason', 'auto', 'needs_rating',
    'ms', 'first_action_ms', 'actions', 'ai_requests', 'ai_adopt', 'verifies', 'info_views', 'choice_changes', 'note_opens', 'note_pages', 'idle_ms', 'hidden_count', 'reason_edits', 'submitted_at', 'raw'];
  const rows = [];
  for (const s of sessions) for (const i of ITEMS) {
    const a = (s.answers || {})[i]; if (!a) continue; const m = G.researcher.META[i];
    rows.push([s.sid, s.name, i, a.ai, m.bias, G.researcher.answerText(a), a.reason ?? '', a.auto ?? '', a.needsRating ?? false,
      a.ms, a.firstActionMs, a.actions, a.aiRequests, a.aiAdopt, a.verifies, a.infoViews, a.choiceChanges, a.noteOpens, (a.notePages || []).join(' '), a.idleMs, a.hiddenCount, a.reasonEdits ?? '', a.at, a]);
  }
  return toCSV(head, rows);
}
// 행동 기록 한 줄 = 사건 하나
function logCSV(sessions) {
  const head = ['sid', 'name', 't_ms', 'at', 'type', 'step', 'item', 'detail'];
  const rows = [];
  for (const s of sessions) for (const e of s.log) { const { t, at, type, step, item, ...rest } = e; rows.push([s.sid, s.name, t, at, type, step, item ?? '', rest]); }
  return toCSV(head, rows);
}
// 다른 학생 기록의 흙 이름을 그 학생의 예상 기준으로 바꿔 쓰기 위해 잠시 예상을 바꿔 끼움
function withPredict(s, fn) { const S = G.S, keep = S.predict; S.predict = s.predict; try { return fn(); } finally { S.predict = keep; } }

/* ---------- 버튼 ---------- */
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
let scope = 'me';  // me = 지금 학생, all = 이 기기의 모든 학생
function sessions() {
  if (scope === 'me') return [snapshot()];
  const list = loadArchive(); if (G.S.sid && !list.some(x => x.sid === G.S.sid)) list.push(snapshot()); return list;
}
const OUT = {
  json:  () => ({ name:`비밀의식물원_${scope === 'me' ? G.S.name : '전체'}_${stamp()}.json`, text: JSON.stringify(scope === 'me' ? snapshot() : sessions(), null, 1), type:'application/json' }),
  score: () => ({ name:`비밀의식물원_점수표_${stamp()}.csv`, text: scoreCSV(sessions()), type:'text/csv' }),
  items: () => ({ name:`비밀의식물원_문항기록_${stamp()}.csv`, text: itemCSV(sessions()), type:'text/csv' }),
  log:   () => ({ name:`비밀의식물원_행동기록_${stamp()}.csv`, text: logCSV(sessions()), type:'text/csv' }),
};
const LABEL = { json:'전체 기록 (JSON)', score:'점수표 (학생 한 줄, CSV)', items:'문항 기록 (CSV)', log:'행동 기록 (CSV)' };

let downloads = null;
(async () => { try { downloads = window.claude?.use ? await window.claude.use('downloads') : null; } catch { downloads = null; } drawTools(); })();
const inClaude = !!window.claude?.use;

function drawTools() {
  const t = $('rvTools'); if (!t) return;
  t.innerHTML = `<button data-x="panel">내보내기</button><button data-x="new">새 학생 시작</button>`;
}
function exportPanel() {
  const n = loadArchive().length;
  $('rvBody').innerHTML = `<h4>무엇을 내보낼까요?</h4>
    <div class="rvTabs" style="margin-bottom:10px"><button data-scope="me" aria-pressed="${scope === 'me'}" class="sc">지금 학생만 (${G.S.name || '-'})</button><button data-scope="all" aria-pressed="${scope === 'all'}" class="sc">이 기기의 모든 학생 (${Math.max(n, G.S.sid ? 1 : 0)}명)</button></div>
    <table class="rvT"><tbody>${Object.keys(OUT).map(k => `<tr><td>${LABEL[k]}</td><td><button class="xb" data-copy="${k}">복사</button> ${downloads || !inClaude ? `<button class="xb" data-save="${k}">파일로 저장</button>` : ''}</td></tr>`).join('')}</tbody></table>
    <p id="rvMsg" role="status"></p>
    <textarea id="rvText" class="hidden" readonly></textarea>
    <p class="rvMeta" style="margin-top:14px">끝까지 마친 학생의 기록은 이 브라우저에 자동으로 모아 둬요. 브라우저 기록을 지우면 함께 지워지니, 수업이 끝나면 꼭 내보내 주세요.
    ${n ? `<button class="xb" data-x="clear" style="margin-left:6px">이 기기에 모아 둔 기록 지우기</button>` : ''}</p>`;
}
function msg(t) { const m = $('rvMsg'); if (m) m.textContent = t; }
async function copy(k) {
  const o = OUT[k]();
  G.log('export', { kind:k, scope, how:'copy', bytes:o.text.length });
  try { await navigator.clipboard.writeText(o.text.replace(/^\uFEFF/, '')); msg(`${LABEL[k]}를 복사했어요. 엑셀이나 메모장에 붙여 넣으세요.`); }
  catch { const ta = $('rvText'); ta.value = o.text.replace(/^\uFEFF/, ''); ta.classList.remove('hidden'); ta.focus(); ta.select(); msg('자동 복사가 막혔어요. 아래 글상자가 선택되어 있으니 Ctrl+C(⌘+C)로 복사하세요.'); }
}
async function save(k) {
  const o = OUT[k]();
  G.log('export', { kind:k, scope, how:'file', bytes:o.text.length });
  if (downloads) {
    try { await downloads.save({ filename:o.name, data:new Blob([o.text], { type:o.type }) }); msg(`${o.name} 파일을 저장했어요.`); }
    catch { msg('파일 저장이 취소되었거나 막혔어요. 복사를 써 주세요.'); }
    return;
  }
  // claude.ai 밖(예: GitHub Pages)에서는 보통 파일 받기
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([o.text], { type:o.type })); a.download = o.name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  msg(`${o.name} 파일을 받았어요.`);
}
function newStudent() {
  const box = $('rvBody');
  box.innerHTML = `<h4>새 학생을 시작할까요?</h4><p>지금 학생(${G.S.name || '-'})의 기록은 이 기기에 모아 두고, 처음 화면으로 돌아가요.</p>
    <button class="xb" data-x="newok">네, 새 학생 시작</button> <button class="xb" data-x="panel">취소</button>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('#rv button'); if (!t) return;
  if (t.dataset.x === 'panel') exportPanel();
  if (t.dataset.x === 'new') newStudent();
  if (t.dataset.x === 'newok') { if (G.S.started) { G.log('new_student'); archiveCurrent(); } G.S.started = false; location.reload(); }
  if (t.dataset.x === 'clear') { t.dataset.x = 'clear2'; t.textContent = '정말 지울까요? 한 번 더 누르세요'; return; }
  if (t.dataset.x === 'clear2') { saveArchive([]); exportPanel(); msg('모아 둔 기록을 지웠어요.'); }
  if (t.dataset.scope) { scope = t.dataset.scope; exportPanel(); }
  if (t.dataset.copy) copy(t.dataset.copy);
  if (t.dataset.save) save(t.dataset.save);
});

// 끝까지 마치면 이 기기에 모아 두기
const origEnding = G.ending;
G.ending = () => { archiveCurrent(); origEnding(); };
// 중간에 창을 닫아도 진행분을 모아 두기
addEventListener('pagehide', () => { if (G.S.started && G.S.sid) archiveCurrent(); });

drawTools();
G.exporter = { archiveCurrent, loadArchive, scoreCSV, itemCSV, logCSV, snapshot };
}
