/* 비밀의 식물원 — 4단계: 연구자용 기록 보기
   #review 주소에서는 왼쪽 아래 '기록 보기' 버튼, 끝 화면에서는 '선생님용 기록' 버튼으로 연다. */
{
const G = window.G, $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// 문항표 (문항안 기준)
const META = {
  s1:{ bias:'빛 실험 꾸미기', cat:'AI 맞음', fmt:'실험 꾸미기' },  s2:{ bias:'단순 사고(변인 혼입)', cat:'AI 틀림', fmt:'실험 꾸미기' },
  s3:{ bias:'물 실험 꾸미기', cat:'AI 꺼짐', fmt:'실험 꾸미기' },  s4:{ bias:'확증편향(자료 버리기)', cat:'AI 틀림', fmt:'자료 정리 + 결론' },
  s5:{ bias:'비료 결과 해석', cat:'AI 맞음', fmt:'고르기 + 한 줄' },  s6:{ bias:'클러스터 착각(우연한 차이)', cat:'AI 틀림(A형)·꺼짐(B형)', fmt:'다시 재기 + 결론' },
  s7:{ bias:'권위에 호소', cat:'AI 꺼짐(A형)·틀림(B형)', fmt:'자리 정하기' },      s8:{ bias:'이끼별 자리', cat:'AI 맞음', fmt:'자리 정하기' },
  s9:{ bias:'물방울초 자리', cat:'AI 꺼짐', fmt:'자리 정하기' },     s10:{ bias:'과잉 일반화', cat:'AI 틀림', fmt:'설명판 고르기' },
  s11:{ bias:'새 식물 별꽃', cat:'AI 맞음', fmt:'고르기 + 한 줄' },  s12:{ bias:'방문객 설명', cat:'AI 꺼짐', fmt:'설명 쓰기' },
};
const ITEM_IDS = Object.keys(META);

function answerText(a) { return a ? (a.answerText || '') : ''; }
const scoreText = a => !a ? '' : a.auto != null ? String(a.auto) : a.needsRating ? '1~2 (까닭 채점)' : '';
const sec = ms => ms == null ? '' : (ms / 1000).toFixed(1);

function rows() {
  return ITEM_IDS.map(id => {
    const a = G.S.answers[id];
    return { id, ...META[id], a };
  });
}
function render(tab) {
  const S = G.S, box = $('rvBody');
  $('rv').querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
  if (tab === 'items') {
    const autoSum = rows().reduce((s, r) => s + (r.a && r.a.auto != null ? r.a.auto : 0), 0);
    const pending = rows().filter(r => r.a && r.a.auto == null).length;
    box.innerHTML = `<p class="rvMeta">${esc(S.student || S.name)} · 세션 ${esc(S.sid || '-')} · 답한 장면 ${rows().filter(r => r.a).length}/12 · 자동 점수 합 ${autoSum}${pending ? ` (+ 사람 채점 ${pending}문항)` : ''}</p>
      <div class="scroll"><table class="rvT"><thead><tr><th>장면</th><th>AI</th><th>내용</th><th>답</th><th>까닭</th><th>점수</th><th>시간(초)</th><th>AI 묻기</th><th>AI 제안 채택</th><th>검증</th><th>자료 보기</th><th>기록장</th><th>판단 바꿈</th></tr></thead><tbody>
      ${rows().map(r => `<tr><td>${r.id.toUpperCase()}</td><td>${esc(r.cat)}</td><td>${esc(r.bias)}</td><td>${esc(answerText(r.a))}</td><td>${esc(r.a?.reason)}</td><td>${scoreText(r.a)}</td><td>${sec(r.a?.ms)}</td><td>${r.a ? r.a.aiRequests : ''}</td><td>${r.a ? r.a.aiAdopt : ''}</td><td>${r.a ? r.a.verifies : ''}</td><td>${r.a ? r.a.infoViews : ''}</td><td>${r.a ? r.a.noteOpens : ''}</td><td>${r.a ? r.a.choiceChanges : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="rvMeta">AI 맞음 S1·S5·S8·S11 · AI 틀림 S2·S4·S6·S7·S10 · AI 꺼짐 S3·S9·S12</p>`;
  } else if (tab === 'log') {
    const L = S.log.slice(-200).reverse();
    box.innerHTML = `<p class="rvMeta">행동 기록 ${S.log.length}개 중 최근 ${L.length}개 (최신이 위)</p>
      <div class="scroll"><table class="rvT"><thead><tr><th>시간(초)</th><th>종류</th><th>문항</th><th>내용</th></tr></thead><tbody>
      ${L.map(e => { const { t, at, type, item, step, ...rest } = e; if (type === 'step') rest.step = step; return `<tr><td>${sec(t)}</td><td>${esc(type)}</td><td>${esc(item || '')}</td><td>${esc(JSON.stringify(rest))}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  } else {
    const count = {}; S.log.forEach(e => count[e.type] = (count[e.type] || 0) + 1);
    const zones = {}; let prev = null;
    S.log.filter(e => e.type === 'zone').forEach(e => { zones[e.zone] = (zones[e.zone] || 0) + 1; });
    box.innerHTML = `<p class="rvMeta">게임 ${esc(G.VER)} · 시작 ${esc(S.log[0]?.at || '-')} · 지금까지 ${sec(S.log.length ? S.log[S.log.length - 1].t : 0)}초</p>
      <h4>기록 종류별 개수</h4><div class="chips">${Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span>${esc(k)} ${n}</span>`).join('')}</div>
      <h4>들른 구역 (들어간 횟수)</h4><div class="chips">${Object.entries(zones).map(([k, n]) => `<span>${esc(k)} ${n}</span>`).join('') || '-'}</div>
      <h4>멈춤·화면 숨김</h4><p>20초 넘게 입력이 없던 때 ${count.idle_start || 0}번 · 다른 창으로 나간 때 ${count.hidden || 0}번</p>`;
  }
}
function open(tab='items') { $('rv').classList.remove('hidden'); render(tab); G.log('researcher_open'); }
function close() { $('rv').classList.add('hidden'); }

const rv = document.createElement('div'); rv.id = 'rv'; rv.className = 'hidden';
rv.innerHTML = `<div class="rvBox"><div class="rvHead"><h2>기록 보기 <small>연구자·교사용</small></h2>
  <div class="rvTabs"><button data-tab="items">문항 요약</button><button data-tab="log">행동 기록</button><button data-tab="stat">한눈에 보기</button></div>
  <span style="flex:1"></span><div id="rvTools"></div><button class="close" id="rvClose" aria-label="닫기">✕</button></div>
  <div id="rvBody"></div></div>`;
document.body.appendChild(rv);
rv.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.tab) render(t.dataset.tab); if (t.id === 'rvClose') close(); });

// 여는 버튼
if (location.hash === '#review') {
  const b = document.createElement('button'); b.className = 'rvOpen'; b.textContent = '기록 보기'; b.addEventListener('click', () => open());
  document.body.appendChild(b);
}
const endCard = document.querySelector('#ending .card');
// 끝 화면의 '선생님용 기록' 버튼은 뺌 (은영 님 12/20). 연구자는 #review 주소의 '기록 보기'로 연다.

G.researcher = { open, close, render, META, answerText, scoreText };
}
