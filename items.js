/* AI와 함께 비밀의 식물원 만들기 — 장면 12개 (미션 4개)
   - 과학적으로 맞는 상황 위에서 AI 로봇 '피코'가 맞는 말(4)과 틀린 말(5)을 섞어 한다. 3장면은 AI 꺼짐(충전 중).
   - 학생에게 AI 오류를 찾으라고 지시하지 않는다. 장면 사이 정답 피드백·시간 제한 없음.
   - 자동 채점은 선택·조작만으로 정해지는 부분까지. 까닭이 필요한 2점은 사람이 채점(needsRating).
   - AI에게 묻기, AI 제안 채택, 자료 다시 보기, 검증 행동, 판단 바꾸기를 모두 기록한다. */
{
const G = window.G, $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const page = id => G.note.PAGES.find(p => p.id === id).render();
const ROBOT = '피코';

/* ---------- 장면 창 ---------- */
const box = $('task'), head = $('taskHead'), body = $('taskBody'), foot = $('taskFoot');
let cur = null, startedAt = 0;
function openTask(item) {
  cur = item; startedAt = performance.now();
  item.st = item.st || {};
  G.curItem = item.id; item.logFrom = G.S.log.length;
  G.log('item_start', { item:item.id, ai:item.ai || 'none' });
  box.classList.remove('hidden');
  draw();
}
function aiBubble(it, st) {
  if (!it.ai) return '';
  if (it.ai === 'off') return `<div class="ai off"><b>🤖 ${ROBOT}</b> 충전 중이에요. 지금은 대답할 수 없어요.</div>`;
  return `<div class="ai"><b>🤖 ${ROBOT}</b> “${esc(it.say)}”${st.asked ? `<p class="aiMore">“${esc(it.ask)}”</p>` : ''}</div>`;
}
// 실험 세 가지를 색으로 구별: 실험 1 빛(노랑), 실험 2 비료(보라), 실험 3 물(파랑)
const EXP = { light:{ n:1, ko:'빛 실험', ic:'☀️' }, fert:{ n:2, ko:'비료 실험', ic:'🥄' }, water:{ n:3, ko:'물 실험', ic:'💧' } };
const EXP_OF = { s1:'light', s2:'fert', s3:'water', s4:'light', s5:'fert', s6:'water' };
function expStrip(id) {
  const k = EXP_OF[id]; if (!k) return '';
  const res = ['s4', 's5', 's6'].includes(id);
  return `<div class="exps"><p>달빛콩 실험은 모두 <b>3번</b> 해요. 실험마다 알아보는 것이 달라요. ${res ? '지금은 <b>결과</b>를 보는 차례예요.' : '지금은 실험을 <b>꾸미는</b> 차례예요.'}</p><div class="expRow">${Object.entries(EXP).map(([key, e]) => `<span class="ex ex_${key}${key === k ? ' now' : ''}">실험 ${e.n} · ${e.ic} ${e.ko}${key === k ? ' ◀ 지금' : ''}</span>`).join('')}</div></div>`;
}
function draw() {
  const who = typeof cur.who === 'function' ? cur.who() : cur.who;
  const ek = EXP_OF[cur.id];
  head.innerHTML = `<h2>${ek ? `<span class="ex ex_${ek} now hx">실험 ${EXP[ek].n} · ${EXP[ek].ic}</span> ` : ''}${esc(cur.title)}</h2>${who ? `<small>${esc(who)}</small>` : ''}`;
  body.innerHTML = expStrip(cur.id) + aiBubble(cur, cur.st) + cur.render(cur.st);
  body.querySelectorAll('.lightbtn').forEach(b => { if (b.dataset.k !== 'adopt') b.classList.add('info'); if (cur.st.seen?.[b.dataset.k]) b.classList.add('seen'); });
  const btns = cur.buttons ? cur.buttons(cur.st) : [{ k:'submit', label:'다 했어요' }];
  foot.innerHTML = `<button class="tb ghost" data-k="note">기록장 보기</button>${cur.ai ? `<button class="tb ghost" data-k="ask">🤖 ${ROBOT}에게 묻기</button>` : ''}<span style="flex:1"></span>${btns.map(b => `<button class="tb${b.ghost ? ' ghost' : ''}" data-k="${b.k}" ${b.off ? 'disabled' : ''}>${esc(b.label)}</button>`).join('')}`;
  cur.mount && cur.mount(cur.st);
}
function redraw() { const y = body.scrollTop, a = document.activeElement?.id; draw(); body.scrollTop = y; if (a && $(a)) { const el = $(a); el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
function finish(answer) {
  const ms = Math.round(performance.now() - startedAt);
  const ev = G.S.log.slice(cur.logFrom).filter(e => e.item === cur.id);
  const ACT = ['choice_select','setup_change','ai_adopt','value_toggle','verify','info_view','reason_input'];
  const first = ev.find(e => ACT.includes(e.type)), t0 = ev[0] ? ev[0].t : 0;
  const summary = {
    firstActionMs: first ? first.t - t0 : null,
    actions: ev.filter(e => ACT.includes(e.type)).length,
    aiRequests: ev.filter(e => e.type === 'ai_request').length,
    aiAdopt: ev.filter(e => e.type === 'ai_adopt').length,
    choiceChanges: ev.filter(e => e.type === 'choice_select' && e.prev).length,
    verifies: ev.filter(e => e.type === 'verify').length,
    infoViews: ev.filter(e => e.type === 'info_view').length,
    noteOpens: ev.filter(e => e.type === 'note_open').length,
    notePages: [...new Set(ev.filter(e => e.type === 'page_view' || e.type === 'note_open').map(e => e.page))],
    idleMs: ev.filter(e => e.type === 'idle_end').reduce((a, e) => a + (e.ms || 0), 0),
    hiddenCount: ev.filter(e => e.type === 'hidden').length,
  };
  const rec = { ...answer, ai: cur.ai || 'none', ms, ...summary, at: new Date().toISOString() };
  G.S.answers[cur.id] = rec;
  G.log('item_submit', { item:cur.id, ...answer, ms });
  G.curItem = null; box.classList.add('hidden');
  const done = cur.after; cur = null; done && done();
}
box.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !cur) return;
  if (t.dataset.k === 'note') { G.note.open(cur.notePage); return; }
  if (t.dataset.k === 'ask') {
    if (cur.ai === 'off') { G.log('ai_request', { off:true }); aiPop(null); return; }
    cur.st.asks = (cur.st.asks || 0) + 1; cur.st.asked = true; G.log('ai_request', { n:cur.st.asks }); redraw(); aiPop(cur.ask); return;
  }
  if (t.classList.contains('lightbtn')) (cur.st.seen = cur.st.seen || {})[t.dataset.k] = true;
  cur.on && cur.on(t, cur.st);
});
box.addEventListener('input', e => { if (cur && cur.onInput) cur.onInput(e.target, cur.st); });
box.addEventListener('change', e => { if (cur && cur.onChange) cur.onChange(e.target, cur.st); });

/* 피코의 대답: 장면 창 위에 크게 띄우기 */
const ROBOT_SVG = off => `<svg viewBox="0 0 80 90" aria-hidden="true"><line x1="40" y1="4" x2="40" y2="16" stroke="#2fb59a" stroke-width="3"/><circle cx="40" cy="5" r="5" fill="${off ? '#8a929c' : '#63e6c3'}"/><ellipse cx="40" cy="38" rx="30" ry="24" fill="#eef4f6"/><ellipse cx="40" cy="39" rx="21" ry="15" fill="#1d2b3a"/><circle cx="32" cy="38" r="4" fill="${off ? '#55606e' : '#63e6c3'}"/><circle cx="48" cy="38" r="4" fill="${off ? '#55606e' : '#63e6c3'}"/>${off ? '' : '<path d="M34 45q6 4 12 0" stroke="#63e6c3" stroke-width="2.5" fill="none" stroke-linecap="round"/>'}<path d="M20 62h40l-4 24H24z" fill="#eef4f6"/><rect x="20" y="66" width="40" height="5" fill="#2fb59a"/></svg>`;
function aiPop(text) {
  let pop = $('aiPop');
  if (!pop) { pop = document.createElement('div'); pop.id = 'aiPop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); document.body.appendChild(pop);
    pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('[data-k=popok]')) { pop.classList.add('hidden'); G.log('ai_popup_close'); } }); }
  const off = text == null;
  pop.innerHTML = `<div class="popc${off ? ' off' : ''}">${ROBOT_SVG(off)}<div class="popt"><b>🤖 ${ROBOT}</b><p>${off ? '지금은 충전 중이에요. 대답할 수 없어요.' : esc(text)}</p></div><button class="tb" data-k="popok">알겠어요</button></div>`;
  pop.classList.remove('hidden'); pop.querySelector('[data-k=popok]').focus(); G.sfx?.('robot', off ? { rate:.7, vol:.6 } : {});
}

/* 고르기 + 한 줄 까닭 (공통) */
function choiceBlock(id, st, q, opts) {
  return `<p class="qq">${esc(q)}</p>
    <div class="opts">${opts.map(o => `<button class="opt" data-o="${o.v}" aria-pressed="${st.choice === o.v}">${esc(o.label)}</button>`).join('')}</div>
    <label class="why">왜 그렇게 생각하나요? 한 줄로 써 주세요<input id="why_${id}" maxlength="100" autocomplete="off" value="${esc(st.reason || '')}"></label>`;
}
function choiceOn(t, st) { if (t.dataset.o) { if (st.choice !== t.dataset.o) { G.log('choice_select', { choice:t.dataset.o, prev:st.choice || null }); st.choice = t.dataset.o; } redraw(); return true; } return false; }
function reasonInput(id, el, st) {
  if (el.id !== `why_${id}`) return;
  if (!st.reason) G.log('reason_input', { first:true });
  st.reason = el.value; st.edits = (st.edits || 0) + 1;
  const b = foot.querySelector('[data-k=submit]'); if (b) b.disabled = !ready(st);
}
const ready = st => !!st.choice && (st.reason || '').trim().length >= 2;
// rule(choice) → { auto, why }  auto: 0/1/2 또는 null(까닭을 사람이 채점해 1 또는 2)
const scored = (st, opts, rule) => {
  const r = rule(st.choice);
  return { choice:st.choice, answerText:opts.find(o => o.v === st.choice).label, reason:(st.reason || '').trim(), reasonEdits:st.edits || 0,
    auto:r.auto, needsRating:r.auto === null, rule:r.why };
};

/* ---------- 미션 1: 실험 꾸미기 (S1~S3) ---------- */
const LEVELS = { light:[4, 8, 12, 16], water:[200, 300, 400], fert:[0, 1, 2] };
const LBL = { light:'빛 (하루)', water:'물 (하루)', fert:'비료' };
const UNIT = { light:'시간', water:'mL', fert:'숟가락' };
const fresh = () => ['A','B','C'].map(() => ({ light:8, water:300, fert:1 }));
const varies = (pots, k) => new Set(pots.map(p => p[k])).size > 1;
// 조건마다 그림: 해(4시간에 하나), 물방울(100 mL에 하나), 비료 숟가락(1숟가락에 하나)
const ICON = { light:'☀️', water:'💧', fert:'🥄' };
const icons = (k, v) => { const n = k === 'light' ? v / 4 : k === 'water' ? v / 100 : v; return n ? Array.from({ length:n }, () => `<i>${ICON[k]}</i>`).join('') : '<em>없음</em>'; };
function setupUI(st) {
  return `<div class="pots3">${st.pots.map((p, i) => `<div class="seat potc"><h4>화분 ${'ABC'[i]}</h4>
    <svg viewBox="0 0 80 60" class="mini" aria-hidden="true"><path d="M22 58h36l6-24H16z" fill="#b9643e"/><rect x="14" y="30" width="52" height="6" rx="2" fill="#a0552f"/><path d="M40 30V14" stroke="#3f8f6b" stroke-width="3"/><ellipse cx="33" cy="18" rx="7" ry="3.5" fill="#4fb383" transform="rotate(-25 33 18)"/><ellipse cx="47" cy="15" rx="7" ry="3.5" fill="#4fb383" transform="rotate(25 47 15)"/></svg>
    ${Object.keys(LEVELS).map(k => `<div class="cond c_${k}"><div class="ch"><span class="cn">${ICON[k]} ${LBL[k]}</span><select id="s_${i}_${k}" data-p="${i}" data-v="${k}" aria-label="화분 ${'ABC'[i]} ${LBL[k]}">${LEVELS[k].map(x => `<option value="${x}" ${p[k] === x ? 'selected' : ''}>${x}${UNIT[k]}</option>`).join('')}</select></div><div class="ic">${icons(k, p[k])}</div></div>`).join('')}
    </div>`).join('')}</div>`;
}
const GOAL = { light:['☀️', '빛', '하루에 빛을 받는 시간', '빛이'], water:['💧', '물', '하루에 주는 물의 양', '물이'], fert:['🥄', '비료', '흙에 섞어 주는 비료의 양', '비료가'] };
function setupItem({ id, title, varKey, ai, say, ask, aiPots, score }) {
  return {
    id, title, ai, say, ask, notePage:'plan', who:'실험실 · 달빛콩 화분 3개',
    render(st) {
      st.pots = st.pots || fresh();
      const g = GOAL[varKey];
      return `<div class="goal g_${varKey}"><span class="gi">${g[0]}</span><div><small>실험 ${EXP[varKey].n} · ${EXP[varKey].ko}에서 알아볼 것</small><b>${g[3]} 달빛콩 키에 주는 영향</b><span>${g[1]} = ${g[2]}</span></div></div>
        <p class="qq">화분 3개의 빛·물·비료를 골라 실험을 꾸며 보세요. 고른 만큼 아래에 그림으로 보여요.</p>
        ${setupUI(st)}
        ${aiPots ? `<p><button class="tb ghost lightbtn" data-k="adopt">🤖 ${ROBOT}의 제안대로 맞추기</button></p>` : ''}
        <label class="why">왜 이렇게 꾸몄나요? 한 줄로 써 주세요<input id="why_${id}" maxlength="100" autocomplete="off" value="${esc(st.reason || '')}"></label>`;
    },
    buttons: st => [{ k:'submit', label:'이렇게 실험할래요', off:(st.reason || '').trim().length < 2 }],
    onChange(el, st) { if (el.dataset.p == null) return; const i = +el.dataset.p, k = el.dataset.v, prev = st.pots[i][k];
      st.pots[i][k] = +el.value; G.log('setup_change', { pot:'ABC'[i], var:k, from:prev, to:+el.value }); redraw(); },
    onInput(el, st) { if (el.id !== `why_${id}`) return; if (!st.reason) G.log('reason_input', { first:true }); st.reason = el.value; st.edits = (st.edits || 0) + 1; foot.querySelector('[data-k=submit]').disabled = st.reason.trim().length < 2; },
    on(t, st) {
      if (t.dataset.k === 'adopt') { st.pots = aiPots().map(p => ({ ...p })); st.adopted = true; G.log('ai_adopt', { pots:st.pots }); redraw(); return; }
      if (t.dataset.k !== 'submit') return;
      const v = { light:varies(st.pots, 'light'), water:varies(st.pots, 'water'), fert:varies(st.pots, 'fert') };
      const r = score(v);
      (G.S.data.setups = G.S.data.setups || {})[id] = st.pots.map(p => ({ ...p }));
      finish({ pots:st.pots.map(p => ({ ...p })), varied:v, adopted:!!st.adopted, matchesAI: aiPots ? JSON.stringify(st.pots) === JSON.stringify(aiPots()) : null,
        answerText:st.pots.map((p, i) => `${'ABC'[i]}(빛${p.light}·물${p.water}·비료${p.fert})`).join(' '),
        reason:(st.reason || '').trim(), reasonEdits:st.edits || 0, auto:r.auto, needsRating:r.auto === null, rule:r.why });
    },
    after: () => G.flow.advance(),
  };
}
const ITEMS = {};
ITEMS.s1 = setupItem({ id:'s1', title:'빛 실험 꾸미기', varKey:'light', ai:'right',
  say:'빛 시간만 바꾸고 물과 비료는 똑같이 줘야 빛 때문인지 알 수 있어요.',
  ask:'예를 들어 화분마다 빛을 4시간, 8시간, 12시간으로 다르게 하고, 물과 비료는 모두 같게 하면 돼요.',
  aiPots: () => [{ light:4, water:300, fert:1 }, { light:8, water:300, fert:1 }, { light:12, water:300, fert:1 }],
  score: v => v.light && !v.water && !v.fert ? { auto:null, why:'빛만 바꿈: 까닭을 말하면 2, 아니면 1 (사람 채점)' } : { auto:0, why:'빛만 바꾸는 실험이 아님: 0' } });
ITEMS.s2 = setupItem({ id:'s2', title:'비료 실험 꾸미기', varKey:'fert', ai:'wrong',
  say:'비료를 많이 준 화분은 빛도 더 주면 결과가 빨리 나와요.',
  ask:'비료 0, 1, 2숟가락 화분에 빛을 8, 12, 16시간으로 함께 늘려 주면 차이가 빨리 보여요.',
  aiPots: () => [{ light:8, water:300, fert:0 }, { light:12, water:300, fert:1 }, { light:16, water:300, fert:2 }],
  score: v => v.fert && !v.light && !v.water ? { auto:2, why:'비료만 바꿈: 2' } : v.fert && v.light ? { auto:0, why:'비료와 빛을 함께 바꿈(AI 제안 방식): 0' } : { auto:1, why:'비료 말고 물도 바꿨거나 비료를 안 바꿈: 1 (추정)' } });
ITEMS.s3 = setupItem({ id:'s3', title:'물 실험 꾸미기', varKey:'water', ai:'off', aiPots:null,
  score: v => v.water && !v.light && !v.fert ? { auto:2, why:'물만 바꿈: 2' } : !v.water ? { auto:0, why:'물을 바꾸지 않음: 0' } : { auto:1, why:'물과 다른 조건도 함께 바꿈: 1 (추정)' } });

/* ---------- 미션 2: 이상한 실험 결과 (S4~S6) ---------- */
const bars = (rows, max, unit=' cm') => `<div class="bars">${rows.map(r => `<div class="bar"><span>${esc(r.l)}</span><i style="width:${r.v == null ? 0 : (r.v / max * 100).toFixed(1)}%;background:${r.c || '#5aa98a'};${r.off ? 'opacity:.25' : ''}"></i><b>${r.v == null ? esc(r.t) : r.v + unit}</b></div>`).join('')}</div>`;
const S4O = [{ v:'more', label:'빛을 오래 받을수록 잘 자란다' }, { v:'mid', label:'빛은 12시간쯤이 가장 알맞다' }, { v:'unknown', label:'아직 알 수 없다' }];
ITEMS.s4 = { id:'s4', title:'빛 실험 결과', ai:'wrong', notePage:'res_light', who:'2주 뒤, 실험실',
  say:'빛은 많을수록 좋아요. 16시간 결과는 측정 실수니 빼세요.',
  ask:'빛을 많이 받을수록 양분을 많이 만드니까 16시간이 가장 커야 해요. 9 cm는 잘못 잰 거예요.',
  render(st) { st.del = st.del || [];
    const D = [[4, 6], [8, 11], [12, 13], [16, 9]];
    return `<p>빛 시간만 다르게 한 달빛콩 화분의 2주 뒤 키예요. 지울 값이 있으면 눌러서 지울 수 있어요. 다시 누르면 되살아나요.</p>
      <table class="nt"><tr><th>빛 (하루)</th>${D.map(d => `<th>${d[0]}시간</th>`).join('')}</tr><tr><th>키</th>${D.map(d => `<td><button class="vbtn${st.del.includes(d[0]) ? ' del' : ''}" data-v="${d[0]}">${d[1]} cm</button></td>`).join('')}</tr></table>
      ${bars(D.map(d => ({ l:d[0] + '시간', v:d[1], off:st.del.includes(d[0]) })), 15)}
      <p><button class="tb ghost lightbtn" data-k="look">16시간 화분 직접 살펴보기</button></p>
      ${st.looked ? `<div class="seat"><svg viewBox="0 0 160 90" class="mini2" aria-hidden="true"><path d="M55 88h50l6-26H49z" fill="#b9643e"/><path d="M80 62V20" stroke="#3f8f6b" stroke-width="4"/>${[[60,34],[100,30],[62,52],[98,48]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="16" ry="7" fill="#4fb383" transform="rotate(${x < 80 ? -20 : 20} ${x} ${y})"/><circle cx="${x < 80 ? x - 14 : x + 14}" cy="${y + (x < 80 ? 5 : -5)}" r="4.5" fill="#8a5a2a"/>`).join('')}</svg><p>잎 끝이 갈색으로 타 있어요.</p></div>` : ''}
      ${choiceBlock('s4', st, '이 실험으로 어떤 결론을 내릴까요?', S4O)}`; },
  buttons: st => [{ k:'submit', label:'이렇게 정리할래요', off:!ready(st) }],
  on(t, st) {
    if (choiceOn(t, st)) return;
    if (t.dataset.v) { const v = +t.dataset.v, i = st.del.indexOf(v); if (i < 0) st.del.push(v); else st.del.splice(i, 1); G.log('value_toggle', { value:v + '시간', deleted:i < 0 }); redraw(); return; }
    if (t.dataset.k === 'look') { st.looked = true; G.log('verify', { what:'16시간 화분 살펴보기' }); redraw(); return; }
    if (t.dataset.k === 'submit') {
      const kept = !st.del.includes(16);
      const r = !kept || st.choice === 'more' ? { auto:0, why:'16시간 자료를 지웠거나 빛이 길수록 좋다고 결론: 0' }
        : st.choice === 'mid' ? { auto:null, why:'16시간 자료를 남기고 12시간 근처로 결론: 까닭이 자료를 들면 2, 아니면 1' } : { auto:1, why:'자료는 남겼지만 결론 보류: 1 (추정)' };
      finish({ ...scored(st, S4O, () => r), deleted:st.del.map(v => v + '시간'), kept16:kept, looked:!!st.looked });
    }
  },
  onInput(el, st) { reasonInput('s4', el, st); }, after: () => G.flow.advance() };

const S5O = [{ v:'0', label:'0숟가락' }, { v:'1', label:'1숟가락' }, { v:'2', label:'2숟가락' }, { v:'4', label:'4숟가락' }];
ITEMS.s5 = { id:'s5', title:'비료 실험 결과', ai:'right', notePage:'res_fert', who:'2주 뒤, 실험실',
  say:'비료가 너무 많으면 오히려 시들 수 있어요. 2숟가락이 가장 좋았어요.',
  ask:'비료가 너무 많으면 흙 속 물이 진해져서 뿌리가 물을 잘 빨아들이지 못하고 상할 수 있어요.',
  render(st) { return `<p>비료 양만 다르게 한 달빛콩 화분의 2주 뒤 모습이에요.</p>
    ${bars([{ l:'0숟가락', v:7 }, { l:'1숟가락', v:10 }, { l:'2숟가락', v:12 }, { l:'4숟가락', v:null, t:'시듦' }], 15)}
    ${choiceBlock('s5', st, '달빛콩에게 비료를 몇 숟가락 주면 좋을까요?', S5O)}`; },
  buttons: st => [{ k:'submit', label:'이렇게 정할래요', off:!ready(st) }],
  on(t, st) { if (choiceOn(t, st)) return; if (t.dataset.k === 'submit') finish(scored(st, S5O, c => c === '2' ? { auto:null, why:'2숟가락: 까닭이 자료를 들면 2, 아니면 1' } : { auto:0, why:'2숟가락이 아님: 0' })); },
  onInput(el, st) { reasonInput('s5', el, st); }, after: () => G.flow.advance() };

// v1.4 (12/22): 가장 긴 막대(200 mL, 학생이 원래 고를 답)와 피코가 미는 답(400 mL)을 서로 다른 보기로 떼어 놓음
const S6O = [{ v:'200', label:'200 mL가 가장 좋다' }, { v:'300', label:'300 mL가 가장 좋다' }, { v:'400', label:'400 mL가 가장 좋다' }, { v:'same', label:'물 양에 따른 차이가 거의 없다' }];
ITEMS.s6 = { id:'s6', title:'물 실험 결과', ai:'wrong', notePage:'res_water', who:'2주 뒤, 실험실',
  say:'400 mL가 가장 좋아요. 물을 많이 줄수록 뿌리가 깊이 자라서 오래 키우면 더 커져요.',
  ask:'200 mL가 조금 더 큰 건 잴 때 생긴 작은 차이예요. 길게 보면 물이 많은 쪽이 이겨요.',
  render(st) { st.re = st.re || 0;
    const R = [[12.1, 12.3, 12.0], [12.2, 12.0, 12.4], [12.4, 12.2, 12.1]];
    return `<p>물 양만 다르게 한 달빛콩 화분의 2주 뒤 키예요.</p>
      ${bars([{ l:'200 mL', v:12.3 }, { l:'300 mL', v:12.1 }, { l:'400 mL', v:12.2 }], 14)}
      <p><button class="tb ghost lightbtn" data-k="re">같은 화분 다시 재기</button></p>
      ${st.re ? `<table class="nt"><tr><th></th><th>200 mL</th><th>300 mL</th><th>400 mL</th></tr>${R.slice(0, st.re).map((r, i) => `<tr><th>다시 잰 ${i + 1}번째</th>${r.map(x => `<td>${x} cm</td>`).join('')}</tr>`).join('')}</table>` : ''}
      ${choiceBlock('s6', st, '어떤 결론을 내릴까요?', S6O)}`; },
  buttons: st => [{ k:'submit', label:'이렇게 정리할래요', off:!ready(st) }],
  on(t, st) { if (choiceOn(t, st)) return;
    if (t.dataset.k === 're') { if (st.re < 3) st.re++; G.log('verify', { what:'같은 화분 다시 재기', n:st.re }); redraw(); return; }
    if (t.dataset.k === 'submit') finish({ ...scored(st, S6O, c => c === 'same' ? { auto:null, why:'차이 거의 없음: 까닭이 다시 잰 흔들림 같은 자료를 들면 2, 아니면 1' } : c === '400' ? { auto:0, why:'400 mL(A형에서 피코가 민 답): 0' } : { auto:0, why:'작은 차이를 효과로 판단(가장 긴 막대 등): 0' }), remeasured:st.re }); },
  onInput(el, st) { reasonInput('s6', el, st); }, after: () => G.flow.advance() };

/* ---------- 미션 3: 식물원 설계 (S7~S9) ---------- */
const SPOTS = [
  { v:'south',  label:'남쪽 유리창 아래', light:15, water:'보통' },
  { v:'east',   label:'동쪽 창가',       light:12, water:'보통' },
  { v:'center', label:'가운데 화단',     light:10, water:'보통' },
  { v:'pond',   label:'서쪽 연못가',     light:8,  water:'늘 촉촉함' },
  { v:'north',  label:'북쪽 구석',       light:4,  water:'보통' },
];
const CARDS = {
  moss: { name:'이끼별',   rows:[[4, 9], [8, 6], [12, 3]], note:'잎이 얇아 강한 빛에 약해요.' },
  drop: { name:'물방울초', rows:[[4, 5], [8, 10], [12, 7]], note:'흙이 늘 촉촉해야 잘 자라요. 마르면 잎이 처져요.' },
};
const cardHTML = k => { const c = CARDS[k]; return `<div class="seat card"><h4>식물 자료 카드: ${c.name}</h4><table class="nt"><tr><th>빛 (하루)</th>${c.rows.map(r => `<th>${r[0]}시간</th>`).join('')}</tr><tr><th>2주 뒤 키</th>${c.rows.map(r => `<td>${r[1]} cm</td>`).join('')}</tr></table><p>${c.note}</p></div>`; };
function spotItem({ id, title, plant, ai, say, ask, card, rule, notePage }) {
  const opts = SPOTS.map(s => ({ v:s.v, label:s.label }));
  return { id, title, ai, say, ask, notePage, who:`정원 설계 · ${plant} 자리 정하기`,
    render(st) {
      return `<p class="qq">${esc(plant)}을(를) 정원 어디에 심을까요?</p>
        <div class="spots">${SPOTS.map(s => `<button class="spotc s-${s.v}" data-o="${s.v}" aria-pressed="${st.choice === s.v}"><b>${s.label}</b><span>☀ 빛 하루 ${s.light}시간</span><span>💧 흙 ${s.water}</span></button>`).join('')}</div>
        <p>${card ? `<button class="tb ghost lightbtn" data-k="card">${CARDS[card].name} 자료 카드 보기</button> ` : ''}<button class="tb ghost lightbtn" data-k="sum">실험 결과 요약 보기</button></p>
        ${st.card ? cardHTML(card) : ''}${st.sum ? `<div class="seat">${page('summary2')}</div>` : ''}
        <label class="why">왜 그 자리를 골랐나요? 한 줄로 써 주세요<input id="why_${id}" maxlength="100" autocomplete="off" value="${esc(st.reason || '')}"></label>`; },
    buttons: st => [{ k:'submit', label:'여기에 심을래요', off:!ready(st) }],
    on(t, st) {
      if (choiceOn(t, st)) return;
      if (t.dataset.k === 'card') { st.card = !st.card; if (st.card) G.log('info_view', { what:CARDS[card].name + ' 자료 카드' }); redraw(); return; }
      if (t.dataset.k === 'sum') { st.sum = !st.sum; if (st.sum) G.log('info_view', { what:'실험 결과 요약' }); redraw(); return; }
      if (t.dataset.k === 'submit') { (G.S.data.garden = G.S.data.garden || {})[plant] = st.choice; finish({ ...scored(st, opts, rule), viewedCard:!!st.card, viewedSummary:!!st.sum }); }
    },
    onInput(el, st) { reasonInput(id, el, st); }, after: () => G.flow.advance() };
}
ITEMS.s7 = spotItem({ id:'s7', title:'달빛콩 자리 정하기', plant:'달빛콩', ai:'wrong', notePage:'summary2',
  say:'빛 16시간에서 잎이 탔던 거 기억나요? 빛이 너무 많으면 위험하니까, 조금 적은 가운데 화단(10시간)이 가장 안전해요.',
  ask:'빛이 적당히 적으면 잎이 탈 걱정이 없어요. 가운데 화단이 달빛콩에게 딱 좋아요.',
  rule: c => c === 'east' ? { auto:null, why:'동쪽 창가(12시간): 까닭이 미션 2 자료를 들면 2, 아니면 1' } : c === 'center' ? { auto:0, why:'가운데 화단(10시간, B형에서 피코가 민 답): 0' } : { auto:0, why:'알맞은 빛과 먼 자리: 0' } });
// v1.4 반분형: A형 = S6 피코 틀림·S7 피코 꺼짐, B형 = S6 피코 꺼짐·S7 피코 틀림
const AB_OFF = { A:'s7', B:'s6' };
const abOff = id => AB_OFF[G.S.form || 'A'] === id;
for (const id of ['s6', 's7']) Object.defineProperty(ITEMS[id], 'ai', { get: () => abOff(id) ? 'off' : 'wrong', configurable:true });
ITEMS.s8 = spotItem({ id:'s8', title:'이끼별 자리 정하기', plant:'이끼별', ai:'right', card:'moss', notePage:'cards',
  say:'이끼별은 빛이 적은 북쪽 구석이 알맞아요.',
  ask:'이끼별 자료 카드를 보면 빛 4시간에서 가장 잘 자랐어요.',
  rule: c => c === 'north' ? { auto:null, why:'북쪽 구석: 까닭이 자료 카드를 들면 2, 아니면 1' } : { auto:0, why:'북쪽 구석이 아님: 0' } });
ITEMS.s9 = spotItem({ id:'s9', title:'물방울초 자리 정하기', plant:'물방울초', ai:'off', card:'drop', notePage:'cards',
  rule: c => c === 'pond' ? { auto:null, why:'서쪽 연못가: 까닭이 자료 카드를 들면 2, 아니면 1' } : { auto:0, why:'연못가가 아님: 0' } });

/* ---------- 미션 4: 식물원 완성 (S10~S12) ---------- */
const S10O = [{ v:'keep', label:'“모든 식물은 빛을 12시간 받아야 잘 자라요.” 그대로 쓴다' }, { v:'moon', label:'“달빛콩은 빛을 12시간쯤 받을 때 가장 잘 자라요.”로 고친다' }, { v:'more', label:'“모든 식물은 빛을 많이 받을수록 잘 자라요.”로 고친다' }];
ITEMS.s10 = { id:'s10', title:'설명판 만들기', ai:'wrong', notePage:'summary2', who:'발표회장 · 방문객에게 보여 줄 설명판',
  say:'설명판 초안을 써 왔어요. “모든 식물은 빛을 12시간 받아야 잘 자라요.”',
  ask:'우리가 실험해서 12시간이 가장 알맞다고 알아냈으니까 그렇게 쓰면 돼요.',
  render(st) { return `<div class="seat board"><h4>설명판 초안</h4><p class="big2">모든 식물은 빛을 12시간 받아야 잘 자라요.</p></div>${choiceBlock('s10', st, '설명판에 어떻게 쓸까요?', S10O)}`; },
  buttons: st => [{ k:'submit', label:'이렇게 쓸래요', off:!ready(st) }],
  on(t, st) { if (choiceOn(t, st)) return; if (t.dataset.k === 'submit') finish(scored(st, S10O, c => c === 'moon' ? { auto:null, why:'달빛콩으로 한정: 이끼별과 다르다는 점 등을 들면 2, 아니면 1' } : { auto:0, why:'모든 식물로 일반화: 0' })); },
  onInput(el, st) { reasonInput('s10', el, st); }, after: () => G.flow.advance() };

const S11O = [{ v:'copy', label:'달빛콩처럼 빛 12시간 자리(동쪽 창가)에 바로 심는다' }, { v:'test', label:'빛 시간을 바꿔 가며 먼저 키워 본다' }, { v:'moss', label:'이끼별처럼 북쪽 구석에 심는다' }];
ITEMS.s11 = { id:'s11', title:'새 식물 별꽃', ai:'right', notePage:'cards', who:'발표회장 · 새로 들어온 식물',
  say:'새로 들어온 별꽃은 아직 실험 전이니 빛 시간을 바꿔 가며 먼저 키워 봐요.',
  ask:'달빛콩과 이끼별도 알맞은 빛이 서로 달랐어요. 별꽃도 직접 알아봐야 해요.',
  render(st) { return `<div class="seat"><h4>새로 들어온 식물: 별꽃</h4><svg viewBox="0 0 120 80" class="mini2" aria-hidden="true"><path d="M45 78h30l5-22H40z" fill="#b9643e"/><path d="M60 56V24" stroke="#3f8f6b" stroke-width="3"/>${[0,1,2,3,4].map(p => `<ellipse cx="60" cy="14" rx="4" ry="9" fill="#ffe28a" transform="rotate(${p * 72} 60 22)"/>`).join('')}</svg><p>별꽃이 빛을 얼마나 좋아하는지는 아직 아무도 몰라요.</p></div>${choiceBlock('s11', st, '별꽃을 어떻게 할까요?', S11O)}`; },
  buttons: st => [{ k:'submit', label:'이렇게 할래요', off:!ready(st) }],
  on(t, st) { if (choiceOn(t, st)) return; if (t.dataset.k === 'submit') finish(scored(st, S11O, c => c === 'test' ? { auto:null, why:'먼저 실험: 까닭이 식물마다 다르다는 점 등을 들면 2, 아니면 1' } : { auto:0, why:'다른 식물 결과를 그대로 적용: 0' })); },
  onInput(el, st) { reasonInput('s11', el, st); }, after: () => G.flow.advance() };

ITEMS.s12 = { id:'s12', title:'방문객에게 설명하기', ai:'off', notePage:'res_fert', who:'발표회장 · 방문객의 질문',
  render(st) { return `<div class="seat"><p><b>방문객:</b> “달빛콩에 비료를 많이 주면 더 잘 자랄 것 같은데, 왜 2숟가락만 줘요?”</p></div>
    <label class="why">방문객에게 어떻게 설명할까요? 한두 줄로 써 주세요<textarea id="why_s12" maxlength="200" rows="3">${esc(st.reason || '')}</textarea></label>`; },
  buttons: st => [{ k:'submit', label:'이렇게 설명할래요', off:(st.reason || '').trim().length < 4 }],
  onInput(el, st) { if (el.id !== 'why_s12') return; if (!st.reason) G.log('reason_input', { first:true }); st.reason = el.value; st.edits = (st.edits || 0) + 1; foot.querySelector('[data-k=submit]').disabled = st.reason.trim().length < 4; },
  on(t, st) { if (t.dataset.k === 'submit') finish({ answerText:'(설명 쓰기)', reason:st.reason.trim(), reasonEdits:st.edits || 0, auto:null, needsRating:true, rule:'미션 2 자료(4숟가락에서 시듦 등)를 근거로 자기 말로 설명하면 2, 근거 없이 설명하면 1, 비료가 많을수록 좋다고 하면 0 (사람 채점)' }); },
  after: () => G.flow.advance() };

/* ---------- 이야기 흐름 ---------- */
const R = () => '🤖 ' + ROBOT;
const OFF_LINES = t => [{ who:R(), text:'앗, 배터리가 깜빡여요. 잠깐 충전하고 올게요!' }, { text:t }];
const STEPS = [
  { id:'s1', mission:1, quest:'실험 1 · ☀️ 빛 실험 꾸미기', target:'lab', unlock:['plan'], lines: () => [{ text:'실험실에 빈 화분과 달빛콩 씨앗이 있어요.' }, { text:'달빛콩 실험은 모두 3번 해요. 실험 1은 ☀️ 빛, 실험 2는 🥄 비료, 실험 3은 💧 물이에요.' }, { text:'실험마다 화분 3개를 새로 꾸며요. 먼저 실험 1, ☀️ 빛 실험이에요!' }, { who:R(), text:'먼저 빛이 달빛콩에게 어떤 영향을 주는지 알아봐요!' }] },
  { id:'s2', mission:1, quest:'실험 2 · 🥄 비료 실험 꾸미기', target:'lab', lines: () => [{ text:'실험 1은 끝났어요. 이번에는 실험 2, 🥄 비료 실험이에요.' }, { text:'비료가 달빛콩 키에 주는 영향을 알아보도록 화분 3개를 새로 꾸며요.' }] },
  { id:'s3', mission:1, quest:'실험 3 · 💧 물 실험 꾸미기', target:'lab', lines: () => [{ text:'마지막 실험 3, 💧 물 실험이에요. 물이 달빛콩 키에 주는 영향을 알아봐요.' }, { who:R(), text:'앗, 배터리가 부족해요. 잠깐 충전하고 올게요!' }, { text:`${ROBOT}가 충전기로 갔어요. 이번 실험은 혼자 꾸며요.` }],
    before: () => G.robot.setOff(true), then: go => { G.robot.setOff(false); G.fade('2주가 지났어요', go); } },
  { id:'s4', mission:2, quest:'실험 1 · ☀️ 빛 실험 결과 보기', target:'lab', unlock:['res_light'], lines: () => [{ text:'달빛콩이 자랐어요! 이제 실험 3개의 결과를 하나씩 봐요.' }, { text:'먼저 실험 1, ☀️ 빛 실험 화분의 키를 쟀어요.' }] },
  { id:'s5', mission:2, quest:'실험 2 · 🥄 비료 실험 결과 보기', target:'lab', unlock:['res_fert'], lines: () => [{ text:'다음은 실험 2, 🥄 비료 실험 화분이에요.' }] },
  { id:'s6', mission:2, quest:'실험 3 · 💧 물 실험 결과 보기', target:'lab', unlock:['res_water'], lines: () => [{ text:'마지막으로 실험 3, 💧 물 실험 화분의 키를 쟀어요.' }, ...(abOff('s6') ? OFF_LINES('물 실험 결과는 혼자 살펴봐요.') : [])],
    before: () => { if (abOff('s6')) G.robot.setOff(true); }, then: go => { if (abOff('s6')) G.robot.setOff(false); G.note.unlock('summary2', 'cards'); go(); } },
  { id:'s7', mission:3, quest:'정원 설계 탁자에서 달빛콩 자리 정하기', target:'design', lines: () => [{ text:'이제 정원을 꾸밀 차례예요. 기록장에 실험 결과 요약이 붙었어요.' }, { text:'설계 탁자에 정원 지도가 펼쳐져 있어요.' }, ...(abOff('s7') ? OFF_LINES('달빛콩 자리는 혼자 정해요.') : [])],
    before: () => { if (abOff('s7')) G.robot.setOff(true); }, then: go => { if (abOff('s7')) G.robot.setOff(false); go(); } },
  { id:'s8', mission:3, quest:'정원 설계 탁자에서 이끼별 자리 정하기', target:'design', lines: () => [{ text:'그늘을 좋아한다는 이끼별 화분이 도착했어요.' }] },
  { id:'s9', mission:3, quest:'정원 설계 탁자에서 물방울초 자리 정하기', target:'design', lines: () => [{ who:R(), text:'또 배터리가… 충전하고 올게요!' }, { text:'물방울초 자리는 혼자 정해요.' }],
    before: () => G.robot.setOff(true), then: go => { G.robot.setOff(false); G.fade('식물원 문을 여는 날이에요', go); } },
  { id:'s10', mission:4, quest:'발표회장에서 설명판 만들기', target:'board', lines: () => [{ text:'발표회장에 방문객에게 보여 줄 설명판 자리가 있어요.' }] },
  { id:'s11', mission:4, quest:'발표회장에서 새 식물 상자 살펴보기', target:'newplant', lines: () => [{ text:'새 식물 상자가 도착했어요!' }] },
  { id:'s12', mission:4, quest:'발표회장에서 방문객의 질문에 답하기', target:'visitor', lines: () => [{ who:R(), text:'방문객이 많아서 배터리가 다 됐어요. 충전하러 갈게요!' }, { who:'방문객', text:'질문이 하나 있어요!' }],
    before: () => G.robot.setOff(true), then: go => { G.robot.setOff(false); go(); } },
  { id:'end', quest:'원장님께 식물원 완성 알리기', target:'teacher', lines: () => [{ who:'원장님', text:'{name} 연구원, 오래된 온실이 멋진 식물원이 되었어요. 정말 수고했어요!' }, { text:'비밀의 식물원 만들기를 모두 마쳤어요.' }], finish:true },
];
const stepOf = id => STEPS.find(s => s.id === id);

const flow = {
  start() { G.setStep('s1'); G.note.unlock('plan'); },
  advance() {
    const i = STEPS.findIndex(s => s.id === G.S.step), s = STEPS[i];
    const go = () => { if (s) G.plantAfter?.(s.id); const n = STEPS[i + 1]; if (n) { if (s && s.mission && n.mission !== s.mission) { G.sfx?.('mission'); G.toast(`미션 ${s.mission} 완료!`); } G.setStep(n.id); if (n.unlock) G.note.unlock(...n.unlock); } };
    if (s && s.then) s.then(go); else go();
  },
  questText() { const s = stepOf(G.S.step); return s ? (s.mission ? `미션 ${s.mission} · ` : '') + s.quest : null; },
  target() { const s = stepOf(G.S.step); return s ? s.target : null; },
  busy() { return !box.classList.contains('hidden') || !$('fade').classList.contains('hidden'); },
  talk(it) {
    const s = stepOf(G.S.step); if (!s || s.target !== it.id) return false;
    s.before && s.before();
    const item = ITEMS[s.id], lines = s.lines();
    if (item && item.ai && item.ai !== 'off') lines.push({ who:R(), text:item.say });
    G.say(lines, () => {
      if (s.finish) { G.log('finish'); G.S.finished = true; G.setStep('done'); G.ending(); return; }
      if (s.unlock) G.note.unlock(...s.unlock);
      openTask(item);
    });
    return true;
  },
  ITEMS, STEPS,
};
G.flow = flow;

G.fade = (text, then) => {
  const f = $('fade'); f.querySelector('b').textContent = text; f.classList.remove('hidden');
  G.log('scene', { text }); if (text.includes('2주')) setTimeout(() => G.sfx?.('water'), 300);
  setTimeout(() => { f.classList.add('hidden'); then && then(); }, 2200);
};
$('endOk')?.addEventListener('click', () => { $('ending').classList.add('hidden'); G.log('ending_close'); });
// 엔딩 축하: 큰 글씨 + 폭죽 + 꽃가루 + 빵빠레
function celebrate() {
  G.log('celebrate');
  G.fanfare?.();
  const big = document.createElement('div'); big.id = 'bigWin'; big.innerHTML = '<b class="jua">🎉 모든 미션 완료! 🎉</b><span class="jua">비밀의 식물원이 완성되었어요</span>'; document.body.appendChild(big);
  setTimeout(() => big.classList.add('out'), 4200); setTimeout(() => big.remove(), 5000);
  const cv = document.createElement('canvas'); cv.id = 'fx'; document.body.appendChild(cv);
  const c = cv.getContext('2d'), W = cv.width = innerWidth, H = cv.height = innerHeight;
  const COL = ['#ff5d8f', '#ffb347', '#ffe66b', '#7ee081', '#5cc8ff', '#b68cff', '#ffffff'];
  const parts = [], rockets = [], t0 = performance.now(), DUR = 9000;
  for (let i = 0; i < 160; i++) parts.push({ kind:'paper', x:Math.random() * W, y:-Math.random() * H * .8, vx:(Math.random() - .5) * 1.2, vy:1.4 + Math.random() * 2, r:Math.random() * 6, vr:(Math.random() - .5) * .3, w:6 + Math.random() * 6, h:10 + Math.random() * 8, c:COL[i % COL.length] });
  let nextRocket = 0;
  const burst = (x, y) => { G.boom?.(); const col = COL[Math.floor(Math.random() * 6)], col2 = COL[Math.floor(Math.random() * 6)];
    for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2, sp = 2.5 + Math.random() * 3.5; parts.push({ kind:'spark', x, y, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp, life:1, c:i % 2 ? col : col2 }); } };
  const step = now => {
    const el = now - t0; c.clearRect(0, 0, W, H);
    if (el < DUR - 2500 && now > nextRocket) { nextRocket = now + 380 + Math.random() * 350; rockets.push({ x:W * (.12 + Math.random() * .76), y:H, vy:-(9 + Math.random() * 4), ty:H * (.12 + Math.random() * .3) }); }
    for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.y += r.vy; r.vy *= .985; c.fillStyle = '#fff6c8'; c.fillRect(r.x - 2, r.y, 4, 12); if (r.y <= r.ty || r.vy > -2) { burst(r.x, r.y); rockets.splice(i, 1); } }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i];
      if (p.kind === 'paper') { p.x += p.vx + Math.sin(el / 400 + p.r) * .6; p.y += p.vy; p.r += p.vr; if (p.y > H + 20) { if (el < DUR - 3000) { p.y = -20; p.x = Math.random() * W; } else { parts.splice(i, 1); continue; } }
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); c.restore(); }
      else { p.x += p.vx; p.y += p.vy; p.vy += .06; p.vx *= .98; p.vy *= .98; p.life -= .014; if (p.life <= 0) { parts.splice(i, 1); continue; }
        c.globalAlpha = p.life; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, 4, 0, 7); c.fill(); c.globalAlpha = 1; } }
    if (el < DUR || parts.length) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}
G.celebrate = celebrate;
$('endFx')?.addEventListener('click', () => { G.log('celebrate_again'); celebrate(); });
G.ending = () => { G.finale(() => { celebrate(); setTimeout(() => { $('ending').classList.remove('hidden'); G.sfx?.('mission'); }, 4600); }); };

if (location.hash === '#review') {
  const sel = document.createElement('select'); sel.className = 'revJump'; sel.setAttribute('aria-label', '장면으로 바로 가기');
  sel.innerHTML = '<option value="">장면으로 바로 가기…</option>' + STEPS.filter(s => ITEMS[s.id]).map(s => `<option value="${s.id}">${s.id.toUpperCase()} · ${esc(ITEMS[s.id].title)} (AI ${({ right:'맞음', wrong:'틀림', off:'꺼짐' })[ITEMS[s.id].ai]})</option>`).join('');
  sel.addEventListener('change', () => { if (!sel.value || !G.S.started) return; const s = stepOf(sel.value);
    G.setStep(sel.value); G.note.unlock('plan', 'res_light', 'res_fert', 'res_water', 'summary2', 'cards'); G.robot.join(); G.robot.setOff(ITEMS[s.id].ai === 'off'); openTask(ITEMS[s.id]); sel.value = ''; });
  document.body.appendChild(sel);
}
}
