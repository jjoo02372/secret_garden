/**
 * 비밀의 식물원 — 응답 받기 + 교사용 대시보드 자료 주기 (구글 Apps Script)
 * 쓰는 법: Apps Script 프로젝트에 이 코드 전체 붙여 넣기 → 저장
 *          → 위쪽 함수 목록에서 setup 을 골라 ▶ 실행 (처음 한 번, 권한 허용) → 실행 로그에 나온 시트 주소 확인
 *          → 배포 (처음: 새 배포 → 웹 앱 / 이미 배포했으면: 배포 관리 → 연필 → 버전 '새 버전' → 배포)
 * 시트 안에서 만든 Apps Script든, 따로 만든 Apps Script든 모두 된다.
 * 따로 만든 경우 '비밀의 식물원 응답' 시트를 구글 드라이브에 저절로 만들어 거기에 모은다.
 * 아래 PASSWORD 를 대시보드에서 쓸 비밀번호로 바꿔 주세요.
 */
const PASSWORD = '여기에-대시보드-비밀번호';
// 응답을 모을 구글 시트의 ID (시트 주소 /d/ 와 /edit 사이). 비워 두면 시트에 붙은 스크립트면 그 시트, 아니면 새 시트를 만든다.
const SHEET_ID = '';

const SHEETS = {
  sessions: ['sid', 'student', 'grade', 'cls', 'num', 'name', 'game', 'step', 'finished', 'startedAt', 'updatedAt', 'answered', 'autoTotal', 'needsRating',
             'aiRequests', 'aiAdopt', 'verifies', 'infoViews', 'choiceChanges', 'totalSec', 'screen'],
  items:    ['receivedAt', 'sid', 'student', 'item', 'ai', 'content', 'answer', 'reason', 'auto', 'needsRating', 'humanScore', 'rule',
             'ms', 'firstActionMs', 'actions', 'aiRequests', 'aiAdopt', 'verifies', 'infoViews', 'choiceChanges', 'noteOpens', 'idleMs', 'hiddenCount', 'at', 'raw'],
  logs:     ['receivedAt', 'sid', 'student', 'from', 'count', 'events'],
};

// 응답을 모을 시트: 시트에 붙은 스크립트면 그 시트, 아니면 저절로 만든 '비밀의 식물원 응답' 시트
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
// 처음 한 번 ▶ 실행: 시트를 만들고(또는 찾고) 주소를 실행 로그에 보여 준다
function setup() {
  const ss = book_();
  Object.keys(SHEETS).forEach(sheet_);
  const first = ss.getSheetByName('시트1') || ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
  Logger.log('응답이 모이는 시트: ' + ss.getUrl());
}

function sheet_(name) {
  const ss = book_();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(SHEETS[name]); sh.setFrozenRows(1); }
  return sh;
}
const cell_ = v => v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : v);

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const now = new Date().toISOString();
    if (d.kind === 'session') {
      const sh = sheet_('sessions'), ids = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues().map(r => String(r[0]));
      const row = SHEETS.sessions.map(k => cell_(d[k]));
      const at = ids.indexOf(String(d.sid));
      if (at > 0) sh.getRange(at + 1, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    } else if (d.kind === 'item') {
      const sh = sheet_('items'), all = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 3).getValues() : [];
      const row = SHEETS.items.map(k => k === 'receivedAt' ? now : k === 'humanScore' ? '' : cell_(d[k]));
      const at = all.findIndex(r => String(r[0]) === String(d.sid) && String(r[2]) === String(d.item));
      if (at >= 0) { row[10] = sh.getRange(at + 2, 11).getValue(); sh.getRange(at + 2, 1, 1, row.length).setValues([row]); }   // 같은 장면을 다시 보내면 덮어쓰되 사람 점수는 둠
      else sh.appendRow(row);
    } else if (d.kind === 'log') {
      const sh = sheet_('logs'), ev = d.events || [];
      for (let i = 0; i < ev.length; i += 150) {          // 한 칸 글자 수 제한(5만 자) 때문에 나눠 적기
        const part = ev.slice(i, i + 150);
        sh.appendRow([now, d.sid, d.student, (d.from || 0) + i, part.length, JSON.stringify(part)]);
      }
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
    const v = sh.getDataRange().getValues(), head = v.shift();
    return v.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  };
  const items = read('items').map(r => { delete r.raw; return r; });
  return out({ sessions: read('sessions'), items, at: new Date().toISOString(), sheetUrl: book_().getUrl() });
}
