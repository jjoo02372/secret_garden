/**
 * 비밀의 식물원 — 응답 받기 + 교사용 대시보드 자료 주기 (구글 Apps Script)
 *
 * 시트 구성 (학생 100명이면 앞의 두 탭은 100줄)
 *   학생별        학생 한 명 = 한 줄. 장면별 점수, AI 묻기·채택·검증 합, 걸린 시간. 학년·반·번호 순으로 저절로 정렬.
 *   답과 까닭     학생 한 명 = 한 줄. 장면마다 '답 · 까닭 · 자동 점수 · 사람 점수'. 사람 점수 칸에 0·1·2를 적어 채점.
 *   원자료_장면   학생×장면 한 줄 (분석용). 행동 요약까지.
 *   행동 기록     학생이 한 일 하나 = 한 줄. 시각, 시작 후 몇 초, 장면, 한 일(한국어), 자세히, 원본(JSON) 모두 담음.
 *                 필터(데이터 → 필터 만들기)로 학생·장면·한 일을 골라 볼 수 있다.
 * 시간은 모두 한국 시간(Asia/Seoul).
 *
 * 쓰는 법: 코드 전체 붙여 넣기 → 저장 → 함수 목록에서 setup ▶ 실행(처음 한 번, 권한 허용)
 *          → 배포 관리 → 연필 → 버전 '새 버전' → 배포 (웹 앱 주소 그대로)
 */
const PASSWORD = '여기에-대시보드-비밀번호';
// 응답을 모을 구글 시트의 ID (시트 주소 /d/ 와 /edit 사이). 비워 두면 시트에 붙은 스크립트면 그 시트, 아니면 새 시트를 만든다.
const SHEET_ID = '';

const TZ = 'Asia/Seoul';
const SCENES = ['s1','s2','s3','s4','s5','s6','s7','s8','s9','s10','s11','s12'];
const S_UP = SCENES.map(s => s.toUpperCase());
const HEAD = {
  '학생별': ['학년', '반', '번호', '이름', '성별', '과학 수준(스스로)', '상태', '답한 장면', '자동 점수 합', '사람 채점 남음', ...S_UP,
            'AI 묻기', 'AI 제안 채택', '검증', '자료 보기', '판단 바꿈', '걸린 시간(분)', '시작', '마지막 기록', '게임 버전', '화면', 'sid', 'AI 사용 경험'],
  '답과 까닭': ['학년', '반', '번호', '이름', ...[].concat(...S_UP.map(s => [s + ' 답', s + ' 까닭', s + ' 자동', s + ' 사람'])), 'sid'],
  '원자료_장면': ['받은 시각', 'sid', '학년', '반', '번호', '이름', '장면', 'AI', '내용', '답', '까닭', '자동 점수', '사람 채점 필요', '채점 기준',
             '걸린 ms', '첫 행동 ms', '행동 수', 'AI 묻기', 'AI 채택', '검증', '자료 보기', '판단 바꿈', '기록장 열기', '멈춤 ms', '화면 숨김', '제출 시각', 'raw'],
  '행동 기록': ['학년', '반', '번호', '이름', '시각', '시작 후(초)', '장면', '한 일', '자세히', '진행 단계', '순서', 'sid', '원본'],
};

function book_() {
  if (SHEET_ID) return SpreadsheetApp.openById(SHEET_ID);
  const bound = SpreadsheetApp.getActiveSpreadsheet();
  if (bound) return bound;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create('비밀의 식물원 응답');
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}
function sheet_(name) {
  const ss = book_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name, Object.keys(HEAD).indexOf(name));
    sh.getRange(1, 1, 1, HEAD[name].length).setValues([HEAD[name]]).setFontWeight('bold').setBackground('#e6f2ec');
    sh.setFrozenRows(1); sh.setFrozenColumns(4);
  } else {
    // 칸을 맨 끝에 새로 붙였을 때(예: 'AI 사용 경험'): 이미 있는 탭의 제목 줄 끝에도 붙여 준다. 앞 칸은 건드리지 않음
    const want = HEAD[name], have = sh.getLastColumn();
    if (have < want.length) {
      const cur = sh.getRange(1, 1, 1, Math.max(have, 1)).getDisplayValues()[0];
      if (cur.every((v, i) => v === want[i])) sh.getRange(1, have + 1, 1, want.length - have).setValues([want.slice(have)]).setFontWeight('bold').setBackground('#e6f2ec');
    }
  }
  return sh;
}
// 처음 한 번 ▶ 실행: 탭을 만들고 주소를 실행 로그에 보여 준다
function setup() {
  const ss = book_();
  Object.keys(HEAD).forEach(sheet_);
  Logger.log('응답이 모이는 시트: ' + ss.getUrl());
}
const kst_ = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm:ss'); };
const num_ = v => (v === '' || v == null || isNaN(+v)) ? v : +v;
// 행동 기록의 종류를 한국어로
const ACT = { start:'게임 시작', resume:'이어서 하기', line:'대화 읽음', interact:'말 걸기·살펴보기', zone:'구역 이동', room_enter:'방 들어감',
  step:'할 일 바뀜', scene:'장면 전환', item_start:'장면 시작', item_submit:'장면 제출', finish:'모든 미션 끝', ending_garden:'엔딩(정원)', ending_close:'엔딩 창 닫음',
  ai_join:'피코 합류', ai_state:'피코 상태 바뀜', ai_request:'🤖 AI에게 묻기', ai_adopt:'🤖 AI 제안 채택', ai_popup_close:'AI 대답 창 닫음',
  verify:'✔ 검증(직접 확인)', info_view:'📄 자료 보기', choice_select:'답 고름', setup_change:'실험 조건 바꿈', value_toggle:'자료 값 지움/되살림',
  reason_input:'까닭 쓰기 시작', cell_open:'기록장 칸 열기', note_open:'기록장 열기', note_close:'기록장 닫기', page_view:'기록장 쪽 넘김', page_leave:'기록장 쪽 떠남', page_unlock:'기록장 쪽 생김',
  idle_start:'멈춤(20초 넘게 입력 없음)', idle_end:'다시 움직임', hidden:'화면 벗어남(다른 창)', visible:'화면 돌아옴', sound_toggle:'소리 켬/끔', plant_get:'식물 보관함에 식물 들어옴', plant_view:'보관함 식물 살펴봄', celebrate:'엔딩 축하(폭죽)', celebrate_again:'폭죽 다시 보기',
  restart_ask:'처음부터 누름', restart_cancel:'처음부터 취소', restart:'처음부터 다시 시작', researcher_open:'연구자 화면 열기', export:'내보내기', new_student:'새 학생' };
const KEY = { aiUse:'AI 사용 경험', form:'문항 형', gender:'성별', sciLevel:'과학 수준', plant:'식물', who:'누가', text:'내용', target:'대상', zone:'구역', from:'이전', room:'방', choice:'고른 답', prev:'바꾸기 전', pot:'화분', var:'조건', to:'바꾼 값',
  what:'무엇', page:'쪽', ms:'걸린 ms', on:'켜짐', off:'꺼짐', context:'상황', n:'몇 번째', ai:'AI', item:'장면', answerText:'답', reason:'까닭', auto:'자동 점수', first:'처음', pages:'쪽' };
const STEP_KO = st => !st ? '' : st === 'meetTeacher' ? '원장님 만나기' : st === 'done' ? '끝' : st === 'end' ? '원장님께 알리기' : String(st).toUpperCase();
const SKIP = { t:1, at:1, type:1, step:1, item:1, name:1, sid:1, ua:1, game:1, screen:1, touch:1, grade:1, cls:1, num:1, pots:1, varied:1, matchesAI:1, reasonEdits:1, needsRating:1, rule:1, adopted:1 };
function detail_(e) {
  const parts = [];
  for (const k in e) { if (SKIP[k]) continue; let v = e[k]; if (v == null || v === '') continue; if (typeof v === 'object') v = JSON.stringify(v); if (typeof v === 'boolean') v = v ? '예' : '아니요'; parts.push((KEY[k] || k) + ': ' + v); }
  if (e.type === 'start') parts.push('기기: ' + (e.touch ? '터치' : '키보드·마우스') + ', 화면 ' + (e.screen || ''));
  return parts.join(' · ');
}
const cell_ = v => v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : v);
const who_ = d => [num_(d.grade), num_(d.cls), num_(d.num), d.name || d.student || ''];

// sid 로 줄 찾기 (없으면 새 줄 번호)
function rowOf_(sh, sid) {
  const col = HEAD[sh.getName()].indexOf('sid') + 1, last = sh.getLastRow();
  if (last < 2) return { row: 2, isNew: true };
  const ids = sh.getRange(2, col, last - 1, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(sid));
  return i >= 0 ? { row: i + 2, isNew: false } : { row: last + 1, isNew: true };
}
function sortByStudent_(sh) { const n = sh.getLastRow() - 1; if (n > 1) sh.getRange(2, 1, n, sh.getLastColumn()).sort([{ column: 1, ascending: true }, { column: 2, ascending: true }, { column: 3, ascending: true }]); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const d = JSON.parse(e.postData.contents), now = kst_(new Date().toISOString());
    if (d.kind === 'session') {
      const sh = sheet_('학생별'), at = rowOf_(sh, d.sid), sc = d.scores || {}, nd = d.needs || {};
      const row = [...who_(d), d.gender || '', d.sciLevel || '', d.finished ? '끝냄' : '진행 중', d.answered, d.autoTotal, d.needsRating,
        ...SCENES.map(s => s in sc ? (nd[s] ? '채점' : sc[s]) : ''),
        d.aiRequests, d.aiAdopt, d.verifies, d.infoViews, d.choiceChanges, Math.round((d.totalSec || 0) / 6) / 10,
        kst_(d.startedAt), kst_(d.updatedAt), d.game, d.screen, d.sid, d.aiUse || ''];
      sh.getRange(at.row, 1, 1, row.length).setValues([row]);
      if (at.isNew) sortByStudent_(sh);
    } else if (d.kind === 'item') {
      const k = SCENES.indexOf(d.item);
      // 답과 까닭: 그 장면의 답·까닭·자동 점수만 쓰고, 사람 점수 칸은 건드리지 않는다
      const wa = sheet_('답과 까닭'), at = rowOf_(wa, d.sid);
      if (at.isNew) { const blank = HEAD['답과 까닭'].map(() => ''); wa.getRange(at.row, 1, 1, blank.length).setValues([blank]); wa.getRange(at.row, HEAD['답과 까닭'].length).setValue(d.sid); }
      wa.getRange(at.row, 1, 1, 4).setValues([who_(d)]);
      if (k >= 0) wa.getRange(at.row, 5 + k * 4, 1, 3).setValues([[cell_(d.answer), cell_(d.reason), d.needsRating ? '채점' : cell_(d.auto)]]);
      if (at.isNew) sortByStudent_(wa);
      // 원자료_장면: 같은 학생·장면이 다시 오면 덮어쓰기
      const raw = sheet_('원자료_장면'), last = raw.getLastRow();
      const row = [now, d.sid, ...who_(d), d.item, d.ai, d.content, cell_(d.answer), cell_(d.reason), cell_(d.auto), !!d.needsRating, d.rule || '',
        d.ms, d.firstActionMs, d.actions, d.aiRequests, d.aiAdopt, d.verifies, d.infoViews, d.choiceChanges, d.noteOpens, d.idleMs, d.hiddenCount, kst_(d.at), cell_(d.raw)];
      let hit = -1;
      if (last > 1) { const v = raw.getRange(2, 2, last - 1, 6).getValues(); hit = v.findIndex(r => String(r[0]) === String(d.sid) && String(r[5]) === String(d.item)); }
      if (hit >= 0) raw.getRange(hit + 2, 1, 1, row.length).setValues([row]); else raw.appendRow(row);
    } else if (d.kind === 'log') {
      // 한 일 하나 = 한 줄 (한꺼번에 적기)
      const sh = sheet_('행동 기록'), ev = d.events || [], w = who_(d);
      const rows = ev.map((e, i) => [...w, kst_(e.at), Math.round((e.t || 0) / 100) / 10, e.item ? String(e.item).toUpperCase() : '',
        ACT[e.type] || e.type, detail_(e), STEP_KO(e.step), (d.from || 0) + i + 1, d.sid, JSON.stringify(e)]);
      if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
    }
    return ContentService.createTextOutput('ok');
  } finally { lock.releaseLock(); }
}

// 대시보드가 부르는 곳: ?pw=비밀번호
function doGet(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  if (!e.parameter.pw || e.parameter.pw !== PASSWORD) return out({ error: 'password' });
  const read = name => {
    const sh = book_().getSheetByName(name); if (!sh || sh.getLastRow() < 2) return [];
    const v = sh.getDataRange().getDisplayValues(), head = v.shift();
    return v.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  };
  const students = read('학생별'), wide = read('답과 까닭'), raw = read('원자료_장면');
  const human = {};
  wide.forEach(r => SCENES.forEach(s => { const v = r[s.toUpperCase() + ' 사람']; if (v !== '') human[r.sid + '|' + s] = v; }));
  const sessions = students.map(r => ({ sid: r.sid, grade: r['학년'], cls: r['반'], num: r['번호'], name: r['이름'], gender: r['성별'], sci: r['과학 수준(스스로)'], aiUse: r['AI 사용 경험'],
    student: `${r['학년']}학년 ${r['반']}반 ${r['번호']}번 ${r['이름']}`, finished: r['상태'] === '끝냄', answered: +r['답한 장면'] || 0,
    aiRequests: +r['AI 묻기'] || 0, aiAdopt: +r['AI 제안 채택'] || 0, verifies: +r['검증'] || 0, infoViews: +r['자료 보기'] || 0, choiceChanges: +r['판단 바꿈'] || 0,
    totalSec: Math.round((+r['걸린 시간(분)'] || 0) * 60), updatedAt: r['마지막 기록'] ? r['마지막 기록'].replace(' ', 'T') + '+09:00' : '', startedAt: r['시작'] }));
  const items = raw.map(r => ({ sid: r.sid, student: `${r['학년']}학년 ${r['반']}반 ${r['번호']}번 ${r['이름']}`, item: r['장면'], ai: r['AI'], content: r['내용'],
    answer: r['답'], reason: r['까닭'], auto: r['자동 점수'], needsRating: r['사람 채점 필요'] === 'TRUE', humanScore: human[r.sid + '|' + r['장면']] ?? '', rule: r['채점 기준'],
    ms: +r['걸린 ms'] || 0, aiRequests: r['AI 묻기'], aiAdopt: r['AI 채택'], verifies: r['검증'], infoViews: r['자료 보기'], choiceChanges: r['판단 바꿈'] }));
  return out({ sessions, items, at: new Date().toISOString(), sheetUrl: book_().getUrl() });
}
