/* 응답 보내기: 장면을 하나 끝낼 때마다, 그리고 탐구를 끝낼 때 구글 시트(Apps Script 웹 앱)로 보낸다.
   - 보내지 못한 것은 이 기기에 쌓아 두었다가 다음에 다시 보낸다(인터넷이 잠깐 끊겨도 잃지 않게).
   - 보내는 것: 학생 요약(session), 장면 답(item), 행동 기록(log, 새로 생긴 것만). */
{
const G = window.G, CFG = window.GARDEN_CONFIG || {}, URL = (CFG.endpoint || '').trim();
const QKEY = 'secret-garden-outbox-v1';
if (URL) {
  const loadQ = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } };
  const saveQ = q => { try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-300))); } catch {} };
  let sending = false;
  async function flush() {
    if (sending) return; sending = true;
    let q = loadQ();
    while (q.length) {
      try { await fetch(URL, { method:'POST', mode:'no-cors', keepalive: JSON.stringify(q[0]).length < 60000, headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body: JSON.stringify(q[0]) }); }
      catch (e) { break; }                       // 인터넷이 안 되면 다음에 다시
      q = loadQ(); q.shift(); saveQ(q);
    }
    sending = false;
  }
  const push = m => { const q = loadQ(); q.push(m); saveQ(q); flush(); };
  const S = () => G.S;
  const META = () => G.researcher?.META || {};
  function session(extra = {}) {
    const s = S(), A = s.answers || {}, ids = Object.keys(META());
    const auto = ids.reduce((t, i) => t + (A[i] && A[i].auto != null ? A[i].auto : 0), 0);
    const sum = k => ids.reduce((t, i) => t + (A[i]?.[k] || 0), 0);
    return { kind:'session', sid:s.sid, student:s.student || s.name, grade:s.grade, cls:s.cls, num:s.num, name:s.name, gender:s.gender || '', sciLevel:s.sci || '', aiUse:s.aiUse || '', game:G.VER + (s.form ? ` · ${s.form}형` : ''), form:s.form || '', step:s.step, finished:!!s.finished,
      startedAt:s.log[0]?.at, updatedAt:new Date().toISOString(), answered:ids.filter(i => A[i]).length,
      autoTotal:auto, needsRating:ids.filter(i => A[i] && A[i].auto == null).length,
      aiRequests:sum('aiRequests'), aiAdopt:sum('aiAdopt'), verifies:sum('verifies'), infoViews:sum('infoViews'), choiceChanges:sum('choiceChanges'),
      totalSec: Math.round((s.log[s.log.length - 1]?.t || 0) / 1000), screen:`${innerWidth}x${innerHeight}`,
      scores:Object.fromEntries(ids.filter(i => A[i]).map(i => [i, A[i].auto ?? ''])), needs:Object.fromEntries(ids.filter(i => A[i] && A[i].auto == null).map(i => [i, true])), ...extra };
  }
  let sentLog = 0;
  function logChunk() {
    const s = S(), from = Math.max(sentLog, s.logSent || 0), part = s.log.slice(from);
    if (!part.length) return; s.logSent = sentLog = s.log.length;
    push({ kind:'log', sid:s.sid, student:s.student || s.name, grade:s.grade, cls:s.cls, num:s.num, name:s.name, from, events:part });
  }
  function item(id) {
    const s = S(), a = s.answers[id]; if (!a) return; const m = META()[id] || {};
    push({ kind:'item', sid:s.sid, student:s.student || s.name, grade:s.grade, cls:s.cls, num:s.num, name:s.name, item:id, ai:a.ai, content:m.bias || '', answer:G.researcher?.answerText(a) ?? a.answerText ?? '',
      reason:a.reason ?? '', auto:a.auto, needsRating:!!a.needsRating, rule:a.rule || '', ms:a.ms, firstActionMs:a.firstActionMs, actions:a.actions,
      aiRequests:a.aiRequests, aiAdopt:a.aiAdopt, verifies:a.verifies, infoViews:a.infoViews, choiceChanges:a.choiceChanges, noteOpens:a.noteOpens,
      idleMs:a.idleMs, hiddenCount:a.hiddenCount, at:a.at, raw:a });
  }
  // items.js 가 G.log('item_submit') / G.log('finish') 를 부를 때 끼어들기
  const orig = G.log;
  G.log = (type, data = {}) => {
    const e = orig(type, data);
    if (type === 'item_submit') setTimeout(() => { item(data.item); push(session()); logChunk(); }, 0);
    if (type === 'finish') setTimeout(() => { push(session({ finished:true })); logChunk(); }, 0);
    return e;
  };
  // 시작했을 때 한 번 (대시보드에 '진행 중'으로 보이게)
  const t = setInterval(() => { if (S().started && S().sid) { clearInterval(t); push(session()); } }, 1000);
  addEventListener('online', flush); setTimeout(flush, 3000);
  G.onRestart = () => { push(session({ restarted:true })); logChunk(); };
  G.net = { flush, pending: () => loadQ().length };
}
}
