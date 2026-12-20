/**
 * 비밀의 식물원 — 응답 받기 + 교사용 대시보드 자료 주기 (구글 Apps Script)
 * 쓰는 법: 응답을 모을 구글 시트 → 확장 프로그램 → Apps Script → 이 코드 전체 붙여 넣기 → 저장
 *          → 배포 → 새 배포 → 유형 '웹 앱' → 실행: 나, 액세스: 모든 사용자 → 배포 → 웹 앱 주소 복사
 * 아래 PASSWORD 를 대시보드에서 쓸 비밀번호로 바꿔 주세요.
 */
const PASSWORD = '여기에-대시보드-비밀번호';

const SHEETS = {
  sessions: ['sid', 'student', 'grade', 'cls', 'num', 'name', 'game', 'step', 'finished', 'startedAt', 'updatedAt', 'answered', 'autoTotal', 'needsRating',
             'aiRequests', 'aiAdopt', 'verifies', 'infoViews', 'choiceChanges', 'totalSec', 'screen'],
  items:    ['receivedAt', 'sid', 'student', 'item', 'ai', 'content', 'answer', 'reason', 'auto', 'needsRating', 'humanScore', 'rule',
             'ms', 'firstActionMs', 'actions', 'aiRequests', 'aiAdopt', 'verifies', 'infoViews', 'choiceChanges', 'noteOpens', 'idleMs', 'hiddenCount', 'at', 'raw'],
  logs:     ['receivedAt', 'sid', 'student', 'from', 'count', 'events'],
};

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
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
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); if (!sh || sh.getLastRow() < 2) return [];
    const v = sh.getDataRange().getValues(), head = v.shift();
    return v.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  };
  const items = read('items').map(r => { delete r.raw; return r; });
  return out({ sessions: read('sessions'), items, at: new Date().toISOString() });
}
