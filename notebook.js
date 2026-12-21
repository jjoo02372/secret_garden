/* 비밀의 식물원 — 2단계: 식물원 기록장(노트)
   쪽마다 render 함수가 있고, 이야기가 진행되면 G.note.unlock(id)로 쪽이 열린다.
   주소 끝에 #review 를 붙이면 검토 모드: 모든 쪽이 열려 있다. */
{
const G = window.G, $ = id => document.getElementById(id);
const REVIEW = location.hash === '#review';
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

/* 학생이 고른 예상(P)에 따라 자료상 가장 좋은 흙(B), 세 번째 흙(T)의 색이 정해진다 */
function roles() {
  const P = G.S.predict || 'blue', v = G.VERSION[P];
  const c = k => ({ k, ko:G.SOILS[k].ko, css:G.SOILS[k].css });
  return { P:c(P), B:c(v.best), T:c(v.third) };
}
const dot = r => `<span class="dot" style="background:${r.css}"></span>`;
const bar = (label, val, max, css, unit='송이') => `<div class="bar"><span>${esc(label)}</span><i style="width:${(val / max * 100).toFixed(1)}%;background:${css}"></i><b>${val}${unit}</b></div>`;

/* ---------- 쪽 ---------- */
const PAGES = [
  { id:'mission', title:'미션 노트', render() {
    return `<h3>${esc(G.name || '연구원')} 연구원의 기록장</h3><p class="sub">학교의 오래된 온실을 AI 로봇 피코와 함께 식물원으로 바꿔요.</p>
      <ul class="plan"><li><b>미션 1</b> 식물 살리기: 빛, 물, 비료 실험 꾸미기</li><li><b>미션 2</b> 실험 결과 살펴보기</li><li><b>미션 3</b> 식물원 설계: 식물 자리 정하기</li><li><b>미션 4</b> 식물원 완성: 설명판과 방문객 안내</li></ul>
      <p class="sub">달빛콩은 이 학교 온실에서만 자라는 콩이에요. 어떤 조건이 알맞은지는 실험으로 알아내야 해요.</p>`;
  }},
  { id:'plan', title:'내가 꾸민 실험', render() {
    const S = G.S.data.setups || {}, name = { s1:'빛 실험', s2:'비료 실험', s3:'물 실험' };
    const rows = Object.keys(name).filter(k => S[k]);
    return `<h3>내가 꾸민 실험</h3><p class="sub">화분 A, B, C의 조건</p>
      ${rows.length ? rows.map(k => `<div class="seat"><h4>${name[k]}</h4><table class="nt"><tr><th></th><th>빛 (하루)</th><th>물 (하루)</th><th>비료</th></tr>${S[k].map((p, i) => `<tr><th>${'ABC'[i]}</th><td>${p.light}시간</td><td>${p.water} mL</td><td>${p.fert}숟가락</td></tr>`).join('')}</table></div>`).join('') : '<p class="empty">아직 꾸민 실험이 없어요.</p>'}`;
  }},
  { id:'res_light', title:'실험 1 · ☀️ 빛 실험 결과', render() {
    return `<h3>빛 실험 결과 (2주 뒤)</h3><p class="sub">빛 시간만 다르게, 물·비료는 같게</p>
      ${bar('4시간', 6, 15, '#5aa98a', ' cm')}${bar('8시간', 11, 15, '#5aa98a', ' cm')}${bar('12시간', 13, 15, '#5aa98a', ' cm')}${bar('16시간', 9, 15, '#5aa98a', ' cm')}
      <div class="memo">16시간 화분: 잎 끝이 갈색으로 탐</div>`;
  }},
  { id:'res_fert', title:'실험 2 · 🥄 비료 실험 결과', render() {
    return `<h3>비료 실험 결과 (2주 뒤)</h3><p class="sub">비료 양만 다르게, 빛·물은 같게</p>
      ${bar('0숟가락', 7, 15, '#c9a03a', ' cm')}${bar('1숟가락', 10, 15, '#c9a03a', ' cm')}${bar('2숟가락', 12, 15, '#c9a03a', ' cm')}
      <div class="bar"><span>4숟가락</span><i style="width:0"></i><b>시듦</b></div>`;
  }},
  { id:'res_water', title:'실험 3 · 💧 물 실험 결과', render() {
    return `<h3>물 실험 결과 (2주 뒤)</h3><p class="sub">물 양만 다르게, 빛·비료는 같게</p>
      ${bar('200 mL', 12.3, 14, '#6aa7c9', ' cm')}${bar('300 mL', 12.1, 14, '#6aa7c9', ' cm')}${bar('400 mL', 12.2, 14, '#6aa7c9', ' cm')}
      <p class="sub">같은 화분을 다시 재면 키가 0.3 cm쯤 오르내려요.</p>`;
  }},
  { id:'summary2', title:'실험 결과 요약', render() {
    return `<h3>실험 결과 요약</h3><p class="sub">원장님이 모두에게 똑같이 붙여 준 요약이에요.</p>
      <table class="nt"><tr><th>조건</th><th>알게 된 점</th></tr>
      <tr><td>빛</td><td>12시간일 때 가장 컸어요(13 cm). 16시간은 잎 끝이 타고 9 cm였어요.</td></tr>
      <tr><td>비료</td><td>2숟가락일 때 가장 컸어요(12 cm). 4숟가락은 시들었어요.</td></tr>
      <tr><td>물</td><td>200~400 mL 사이에서 키 차이가 0.2 cm 이하로, 다시 잴 때의 흔들림과 비슷했어요.</td></tr></table>`;
  }},
  { id:'cards', title:'식물 자료 카드', render() {
    const C = [['이끼별', [[4, 9], [8, 6], [12, 3]], '잎이 얇아 강한 빛에 약해요.'], ['물방울초', [[4, 5], [8, 10], [12, 7]], '흙이 늘 촉촉해야 잘 자라요.'], ['별꽃', null, '새로 들어온 식물. 아직 실험한 적 없어요.']];
    return `<h3>식물 자료 카드</h3>${C.map(([n, rows, note]) => `<div class="seat"><h4>${n}</h4>${rows ? `<table class="nt"><tr><th>빛 (하루)</th>${rows.map(r => `<th>${r[0]}시간</th>`).join('')}</tr><tr><th>2주 뒤 키</th>${rows.map(r => `<td>${r[1]} cm</td>`).join('')}</tr></table>` : ''}<p>${note}</p></div>`).join('')}`;
  }},
  { id:'map', title:'정원 지도', render() {
    const S = [['남쪽 유리창 아래', 15, '보통'], ['동쪽 창가', 12, '보통'], ['가운데 화단', 10, '보통'], ['서쪽 연못가', 8, '늘 촉촉함'], ['북쪽 구석', 4, '보통']];
    return `<h3>정원 지도</h3><p class="sub">자리마다 하루에 빛이 드는 시간과 흙의 물기</p>
      <table class="nt"><tr><th>자리</th><th>빛 (하루)</th><th>흙</th></tr>${S.map(s => `<tr><td>${s[0]}</td><td>${s[1]}시간</td><td>${s[2]}</td></tr>`).join('')}</table>`;
  }},
];
const byId = Object.fromEntries(PAGES.map(p => [p.id, p]));

/* ---------- 열기·닫기·넘기기 ---------- */
const panel = $('panel'), body = $('panelBody');
let openedAt = 0, pageAt = 0;
const unlocked = () => REVIEW ? PAGES.map(p => p.id) : PAGES.map(p => p.id).filter(id => G.S.pages.includes(id));

function open(pageId) {
  document.getElementById('noteBtn')?.classList.remove('newpg');
  const list = unlocked();
  if (pageId) G.S.page = pageId;
  if (!list.includes(G.S.page)) G.S.page = list[list.length - 1] || 'predict';
  openedAt = pageAt = performance.now();
  G.log('note_open', { page:G.S.page }); G.sfx?.('page');
  panel.classList.remove('hidden');
  render();
}
function close() {
  if (panel.classList.contains('hidden')) return;
  logPageLeave();
  G.log('note_close', { ms: Math.round(performance.now() - openedAt) });
  panel.classList.add('hidden');
}
function logPageLeave() { G.log('page_leave', { page:G.S.page, ms: Math.round(performance.now() - pageAt) }); }
function go(id) {
  if (id === G.S.page) return;
  logPageLeave(); G.S.page = id; pageAt = performance.now();
  G.log('page_view', { page:id }); G.sfx?.('page', { vol:.6, rate:1.1 }); render();
}
function render() {
  const list = unlocked(), i = list.indexOf(G.S.page), page = byId[G.S.page];
  body.innerHTML = `<div class="nbHead"><h2>식물원 기록장</h2><small>${list.length}쪽</small></div>
    <div class="nb"><nav class="nbTabs" aria-label="기록장 쪽">${list.map(id => `<button class="nbTab" data-go="${id}" aria-current="${id === G.S.page}">${esc(byId[id].title)}</button>`).join('')}</nav>
    <div class="paper" id="paper">${page ? page.render() : '<p class="empty">아직 적은 것이 없어요.</p>'}</div></div>
    <div class="nbNav"><button id="nbPrev" ${i <= 0 ? 'disabled' : ''}>◀ 앞 쪽</button><span>${i + 1} / ${list.length}</span><button id="nbNext" ${i >= list.length - 1 ? 'disabled' : ''}>다음 쪽 ▶</button></div>`;
  body.querySelector('[aria-current=true]')?.scrollIntoView({ block:'nearest', inline:'nearest' });
}
body.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const list = unlocked(), i = list.indexOf(G.S.page);
  if (t.dataset.go) go(t.dataset.go);
  else if (t.id === 'nbPrev' && i > 0) go(list[i - 1]);
  else if (t.id === 'nbNext' && i < list.length - 1) go(list[i + 1]);
  else if (t.dataset.cell) openCell(t.dataset.cell);
});
function openCell(id) {
  const c = G.S.cells.music = G.S.cells.music || [];
  if (c.includes(id)) return;
  c.push(id); G.log('cell_open', { table:'music', cell:id, order:c.length });
  if (!panel.classList.contains('hidden')) { const y = $('paper').scrollTop; render(); $('paper').scrollTop = y; }
}
$('panelClose').addEventListener('click', close);
panel.addEventListener('click', e => { if (e.target === panel) close(); });
addEventListener('keydown', e => {
  if (panel.classList.contains('hidden')) return;
  const list = unlocked(), i = list.indexOf(G.S.page);
  if (e.code === 'ArrowRight' && i < list.length - 1) go(list[i + 1]);
  if (e.code === 'ArrowLeft' && i > 0) go(list[i - 1]);
});

function unlock(...ids) {
  let added = [];
  for (const id of ids) if (byId[id] && !G.S.pages.includes(id)) { G.S.pages.push(id); added.push(id); }
  if (added.length) { G.log('page_unlock', { pages:added }); G.toast(`기록장에 새 쪽이 생겼어요: ${added.map(id => byId[id].title).join(', ')}`); document.getElementById('noteBtn')?.classList.add('newpg'); }
}

G.note = { openCell, open, close, toggle: () => panel.classList.contains('hidden') ? open() : close(), unlock, render, isOpen: () => !panel.classList.contains('hidden'), PAGES };

if (REVIEW) { const b = document.createElement('div'); b.className = 'revBadge'; b.textContent = '검토 모드: 기록장 모든 쪽 보기'; document.body.appendChild(b); }
}
