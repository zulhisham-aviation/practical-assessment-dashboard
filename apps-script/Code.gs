/**
 * PRACTICAL ASSESSMENT TRACKER — ADTEC JTM Kampus Shah Alam
 * Google Apps Script web app (backend). Data: Google Sheet. Gambar: Google Drive (kekal peribadi).
 *
 * LANGKAH PERTAMA (sekali sahaja, dari editor Apps Script):
 *   1. Jalankan  setup()                      -> cipta database + senarai batch dari folder gambar
 *   2. Jalankan  importAllFromTrackingFolder() -> import semua fail "Sem N - x/yyyy Practical Assessment Tracking"
 *   3. Jalankan  linkFromChecklists()  -> isi no. matrik dari fail AMT_xxxxx_checklist.docx & pautkan gambar
 *      Jalankan  photosFromChecklists() -> ambil gambar terus dari checklist untuk pelajar yang masih tiada gambar
 *   BATCH BAHARU: letak AMT_<batch>_checklist.docx dalam folder gambar, kemudian jalankan importNewBatches()
 *   4. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
 *   PIN pengajar dipaparkan dalam Execution log selepas setup(). Tukar dengan setAdminPin('123456').
 */

/* ===================== KONFIGURASI ===================== */
const CONFIG = {
  APP_TITLE: 'PRACTICAL ASSESSMENT DASHBOARD',
  APP_SUBTITLE: 'Practical Validation & Practical Assessment',
  TEACHER_NICK: 'Ts. Zulhisham',
  ORG_NAME: 'ADTEC JTM Kampus Shah Alam',
  TRACKING_FOLDER_ID: '1McQ1kzAuKTFc1YSgvkyK2YcOii-ruDya', // 001 VALIDATION & PRACTICAL ASSESSMENT TRACKING DATA
  PHOTO_ROOT_ID: '11lH6HuHUOXg4Gp1vUi5btHfghBGg5UOF',      // 022 GAMBAR STUDENT AMT (sub-folder ikut batch: 22025, 12026 ...)
  LOGO_FILE_ID: '',   // ID fail logo ADTEC dalam Drive (PNG lut sinar paling cantik). Kosong = monogram.
  PHOTO_SIZE: 420,    // saiz gambar (px) yang dihantar ke telefon
  REMOVE_PHOTO_BG: true // buang latar gambar pelajar di pelayar
};

/* Senarai tugasan lalai (dari RawData Intake 2/2025). I = Internal, E = External.
   Boleh diubah terus dalam sheet "Tasks" selepas setup(). */
const DEFAULT_TASKS = [
  ['AF01',1,'E'],['AF03',1,'I'],['AF06',1,'I'],['AF42',1,'I'],['AF44',1,'I'],['AF45',1,'I'],['AF46',1,'I'],
  ['AF47',1,'I'],['AF48',1,'I'],['AF49',1,'I'],['AF50',1,'I'],['AF51',1,'I'],['AF52',1,'I'],['AF53',1,'I'],
  ['AF54',1,'I'],['AF55',1,'I'],['AF56',1,'I'],['AF57',1,'I'],['AV16',1,'I'],['AV20',1,'I'],
  ['AV05',2,'E'],['AV09',2,'E'],['AV10',2,'E'],['AV11',2,'E'],['AF10',2,'E'],['AF18',2,'E'],['AV06',2,'E'],
  ['AV07',2,'E'],['AV08',2,'E'],['AF21',2,'E'],['EG03',2,'I'],
  ['AF07',3,'I'],['AF08',3,'E'],['AF25',3,'E'],['AF26',3,'E'],['AF27',3,'E'],['AF28',3,'E'],['AF29',3,'E'],
  ['AF34',3,'E'],['AF35',3,'E'],['AF36',3,'E'],['AF37',3,'E'],['AF38',3,'E'],['AF39',3,'E'],['AV01',3,'E'],
  ['AV04',3,'E'],['AF04',3,'E'],['AF05',3,'E'],
  ['AF09',4,'E'],['EG01',4,'I'],['EG02',4,'I'],['AF15',4,'E'],['AF16',4,'I'],['AF17',4,'I'],['AF19',4,'E'],
  ['AF20',4,'E'],['AF22',4,'E'],['AF23',4,'E'],['AF24',4,'E'],['AF30',4,'E'],['AF31',4,'E'],['AF33',4,'E'],
  ['AF40',4,'E'],
  ['AF64',5,'E']
];

const EMOJI_SETS = ['✈️🔧⭐🛠️','🚀🔩🏆🧰','🛩️⚙️💡📐','🪛🌟🎯🧑‍✈️','🛫🔍🥇📏','🚁🔨✨📋','🛬🧪🏅🗜️','🌍🔋💪📌'];

const SH = { BATCH: 'Batches', TASK: 'Tasks', STU: 'Students', REC: 'Records', LOG: 'Log' };
const HEAD = {
  Batches:  ['BatchId', 'Name', 'CurrentSemester', 'PhotoFolderId', 'Theme', 'Emojis', 'Active'],
  Tasks:    ['Code', 'Semester', 'Type', 'Description', 'Order'],
  Students: ['StudentId', 'BatchId', 'No', 'Name', 'IC', 'Matric', 'PhotoFileId', 'Active'],
  Records:  ['StudentId', 'Code', 'Status', 'UpdatedAt', 'UpdatedBy'],
  Log:      ['Time', 'StudentId', 'Name', 'Code', 'From', 'To', 'By']
};

/* ===================== WEB APP / API ===================== */
// Halaman dashboard dihoskan di GitHub Pages. Apps Script ini ialah API (JSON) untuknya.
const API = { getData: getData, getPhotos: getPhotos, studentLogin: studentLogin,
              adminLogin: adminLogin, saveStatus: saveStatus, setMyMatric: setMyMatric };
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action) return json_(call_(p.action, p.args ? JSON.parse(p.args) : []));
  return json_({ ok: true, result: 'PA Tracker API aktif' });
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  return json_(call_(body.action, body.args || []));
}
function call_(action, args) {
  try {
    if (!API[action]) throw new Error('Tindakan tidak dikenali: ' + action);
    return { ok: true, result: API[action].apply(null, args) };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Semua data dashboard (tanpa No. KP). */
function getData() {
  const ss = db_();
  const batches = rows_(ss, SH.BATCH)
    .filter(b => b.BatchId && String(b.Active).toUpperCase() !== 'FALSE')
    .map((b, i) => ({
      id: String(b.BatchId), name: b.Name || batchName_(b.BatchId), sem: b.CurrentSemester || autoSem_(b.BatchId),
      theme: b.Theme === '' ? i : Number(b.Theme), emojis: b.Emojis || EMOJI_SETS[i % EMOJI_SETS.length]
    }));
  const tasks = rows_(ss, SH.TASK).filter(t => t.Code)
    .sort((a, b) => (Number(a.Semester) - Number(b.Semester)) || (Number(a.Order) - Number(b.Order)))
    .map(t => ({ code: String(t.Code).toUpperCase(), sem: Number(t.Semester) || 0,
                 type: /^i/i.test(t.Type) ? 'I' : 'E', desc: t.Description || '' }));
  const students = rows_(ss, SH.STU)
    .filter(s => s.StudentId && String(s.Active).toUpperCase() !== 'FALSE')
    .map(s => ({ id: String(s.StudentId), b: String(s.BatchId), no: Number(s.No) || 0,
                 name: s.Name, photo: !!s.PhotoFileId }));
  const rec = {};
  rows_(ss, SH.REC).forEach(r => {
    if (r.Status) (rec[r.StudentId] = rec[r.StudentId] || {})[String(r.Code).toUpperCase()] = r.Status;
  });
  const act = activity_(ss, students);
  return {
    last: act.last, weekly: act.weekly, recent: act.recent,
    cfg: { title: CONFIG.APP_TITLE, subtitle: CONFIG.APP_SUBTITLE, nick: CONFIG.TEACHER_NICK,
           org: CONFIG.ORG_NAME, logo: logo_(), cutout: CONFIG.REMOVE_PHOTO_BG },
    batches, tasks, students, rec, at: new Date().toISOString()
  };
}

/** Aktiviti: kemaskini terakhir setiap pelajar, kiraan mingguan V/A setiap batch, 20 kemaskini terkini. */
function activity_(ss, students) {
  const bySid = {};
  students.forEach(s => bySid[s.id] = s);
  const last = {}, weekly = {}, recent = [];
  const tz = Session.getScriptTimeZone();
  const V = x => x === 'X' || x === 'L', A = x => x === 'A' || x === 'L';
  const rs = ss.getSheetByName(SH.REC), n = rs.getLastRow() - 1;
  if (n > 0) rs.getRange(2, 1, n, 5).getValues().forEach(r => {
    if (String(r[4]) === 'Import' || !(r[3] instanceof Date)) return;
    const sid = String(r[0]), t = r[3].getTime();
    if (!last[sid] || t > last[sid]) last[sid] = t;
  });
  Object.keys(last).forEach(k => last[k] = new Date(last[k]).toISOString());
  const lg = ss.getSheetByName(SH.LOG), m = lg.getLastRow() - 1;
  if (m > 0) {
    const rows = lg.getRange(2, 1, m, 7).getValues();
    rows.forEach(r => {
      const s = bySid[String(r[1])];
      if (!s || !(r[0] instanceof Date)) return;
      const d = r[0], from = String(r[4] || ''), to = String(r[5] || '');
      const wk = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
      const key = Utilities.formatDate(wk, tz, 'yyyy-MM-dd');
      const w = (weekly[s.b] = weekly[s.b] || {}), c = (w[key] = w[key] || [0, 0]);
      if (V(to) && !V(from)) c[0]++;
      if (A(to) && !A(from)) c[1]++;
    });
    rows.slice(-25).reverse().forEach(r => {
      const s = bySid[String(r[1])];
      if (!s || !(r[0] instanceof Date) || recent.length >= 20) return;
      recent.push({ t: r[0].toISOString(), b: s.b, name: s.name, code: String(r[3]), to: String(r[5] || '') });
    });
  }
  return { last: last, weekly: weekly, recent: recent };
}

/** Gambar pelajar sebagai data URL (dari Drive, melalui akaun pemilik — fail kekal peribadi). */
function getPhotos(ids) {
  ids = (ids || []).slice(0, 12).map(String);
  const ss = db_();
  const map = {};
  rows_(ss, SH.STU).forEach(s => { if (ids.indexOf(String(s.StudentId)) > -1 && s.PhotoFileId) map[s.StudentId] = s.PhotoFileId; });
  const cache = CacheService.getScriptCache();
  const out = {}, miss = [];
  Object.keys(map).forEach(sid => {
    const c = cache.get('ph5_' + map[sid]);
    if (c) out[sid] = c; else miss.push(sid);
  });
  if (!miss.length) return out;
  const metas = UrlFetchApp.fetchAll(miss.map(sid => ({
    url: 'https://www.googleapis.com/drive/v3/files/' + map[sid] + '?fields=thumbnailLink&supportsAllDrives=true',
    headers: auth_(), muteHttpExceptions: true })));
  const reqs = [], who = [];
  metas.forEach((m, i) => {
    try {
      const link = JSON.parse(m.getContentText()).thumbnailLink;
      if (link) { reqs.push({ url: link.replace(/=s\d+(-[a-z0-9-]+)?$/i, '') + '=s' + CONFIG.PHOTO_SIZE, headers: auth_(), muteHttpExceptions: true }); who.push(miss[i]); }
    } catch (e) {}
  });
  if (!reqs.length) return out;
  UrlFetchApp.fetchAll(reqs).forEach((r, i) => {
    if (r.getResponseCode() !== 200) return;
    const b = r.getBlob();
    const data = 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes());
    out[who[i]] = data;
    if (data.length < 95000) cache.put('ph5_' + map[who[i]], data, 21600);
  });
  return out;
}

/** Pengesahan pelajar dengan No. Kad Pengenalan. */
function studentLogin(sid, ic) {
  const s = findStudent_(db_(), sid);
  if (!s) return { ok: false, msg: 'Nama pelajar tidak dijumpai.' };
  if (!icMatch_(s.IC, ic)) { Utilities.sleep(900); return { ok: false, msg: 'No. Kad Pengenalan tidak sepadan.' }; }
  return { ok: true, name: s.Name, needMatric: !s.PhotoFileId };
}

function adminLogin(pin) {
  if (!isAdmin_(pin)) { Utilities.sleep(900); return { ok: false, msg: 'PIN pengajar salah.' }; }
  return { ok: true };
}

/** Simpan perubahan status. p = {sid, ic | pin, changes: {AF03:'X'|'L'|''}} */
function saveStatus(p) {
  p = p || {};
  const ss = db_();
  const sid = String(p.sid || '');
  const stu = findStudent_(ss, sid);
  if (!stu) return { ok: false, msg: 'Pelajar tidak dijumpai.' };
  let by;
  if (p.pin) { if (!isAdmin_(p.pin)) return { ok: false, msg: 'PIN pengajar salah.' }; by = 'Pengajar'; }
  else { if (!icMatch_(stu.IC, p.ic)) return { ok: false, msg: 'No. Kad Pengenalan tidak sepadan.' }; by = 'Pelajar'; }

  const valid = {};
  rows_(ss, SH.TASK).forEach(t => { if (t.Code) valid[String(t.Code).toUpperCase()] = 1; });
  const changes = p.changes || {};
  let n = 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = ss.getSheetByName(SH.REC);
    const last = sh.getLastRow();
    const vals = last > 1 ? sh.getRange(2, 1, last - 1, 3).getDisplayValues() : [];
    const idx = {};
    vals.forEach((r, i) => { if (r[0] === sid) idx[String(r[1]).toUpperCase()] = i; });
    const now = new Date(), appends = [], logs = [];
    Object.keys(changes).forEach(code => {
      code = String(code).toUpperCase();
      if (!valid[code]) return;
      const st = String(changes[code] || '').toUpperCase();
      if (['', 'X', 'A', 'L'].indexOf(st) < 0) return;  // X=Validation, A=Assessment, L=kedua-dua
      if (code in idx) {
        const i = idx[code], prev = vals[i][2] || '';
        if (prev === st) return;
        sh.getRange(i + 2, 3, 1, 3).setValues([[st, now, by]]);
        logs.push([now, sid, stu.Name, code, prev, st, by]);
      } else if (st) {
        appends.push([sid, code, st, now, by]);
        logs.push([now, sid, stu.Name, code, '', st, by]);
      }
    });
    if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, 5).setValues(appends);
    if (logs.length) { const lg = ss.getSheetByName(SH.LOG); lg.getRange(lg.getLastRow() + 1, 1, logs.length, 7).setValues(logs); }
    n = logs.length;
  } finally { lock.releaseLock(); }
  return { ok: true, n: n, rec: recFor_(ss, sid) };
}

/** Pelajar paut gambar sendiri dengan no. matrik (nama fail gambar dalam folder batch). */
function setMyMatric(sid, ic, matric, pin) {
  const ss = db_();
  const s = findStudent_(ss, sid);
  if (!s) return { ok: false, msg: 'Pelajar tidak dijumpai.' };
  if (pin ? !isAdmin_(pin) : !icMatch_(s.IC, ic)) return { ok: false, msg: 'Pengesahan gagal.' };
  matric = String(matric || '').trim();
  if (!/^[A-Za-z0-9-]{4,20}$/.test(matric)) return { ok: false, msg: 'No. matrik tidak sah.' };
  const b = rows_(ss, SH.BATCH).filter(x => String(x.BatchId) === String(s.BatchId))[0];
  const files = b && b.PhotoFolderId ? photoIndex_(b.PhotoFolderId) : {};
  const fid = files[matric.toUpperCase()] || '';
  const sh = ss.getSheetByName(SH.STU);
  sh.getRange(s._row, 6, 1, 2).setValues([[matric, fid || s.PhotoFileId]]);
  return fid ? { ok: true, photo: true } : { ok: true, photo: false, msg: 'Matrik disimpan, tetapi gambar ' + matric + ' tiada dalam folder batch.' };
}

/* ===================== FUNGSI PEMILIK (jalankan dari editor) ===================== */
function setup() {
  ownerOnly_();
  const props = PropertiesService.getScriptProperties();
  let ss, id = props.getProperty('SHEET_ID');
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create('PA Tracker – Database'); props.setProperty('SHEET_ID', ss.getId()); }
  Object.keys(HEAD).forEach(n => {
    const sh = ss.getSheetByName(n) || ss.insertSheet(n);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEAD[n]); sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, HEAD[n].length).setFontWeight('bold').setBackground('#f2f2f7');
    }
  });
  ['Sheet1', 'Helaian1'].forEach(n => { const s = ss.getSheetByName(n); if (s && ss.getSheets().length > 1) ss.deleteSheet(s); });
  ss.getSheetByName(SH.BATCH).getRange('A:A').setNumberFormat('@');
  ss.getSheetByName(SH.STU).getRange('A:B').setNumberFormat('@');
  ss.getSheetByName(SH.STU).getRange('E:F').setNumberFormat('@');
  ss.getSheetByName(SH.REC).getRange('A:B').setNumberFormat('@');
  const ts = ss.getSheetByName(SH.TASK);
  if (ts.getLastRow() < 2) ts.getRange(2, 1, DEFAULT_TASKS.length, 5)
    .setValues(DEFAULT_TASKS.map((t, i) => [t[0], t[1], t[2] === 'I' ? 'Internal' : 'External', '', i + 1]));
  syncBatchesFromPhotoFolders_(ss);
  if (!props.getProperty('ADMIN_PIN')) props.setProperty('ADMIN_PIN', String(Math.floor(100000 + Math.random() * 900000)));
  Logger.log('Database : ' + ss.getUrl());
  Logger.log('PIN pengajar : ' + props.getProperty('ADMIN_PIN'));
}

function setAdminPin(pin) {
  ownerOnly_();
  PropertiesService.getScriptProperties().setProperty('ADMIN_PIN', String(pin || '').trim());
  Logger.log('PIN dikemas kini.');
}

/** Import semua fail "Sem N - x/yyyy Practical Assessment Tracking" dari folder tracking.
 *  overwrite=false: batch yang sudah ada pelajar akan dilangkau. */
function importAllFromTrackingFolder(overwrite) {
  ownerOnly_();
  const it = DriveApp.getFolderById(CONFIG.TRACKING_FOLDER_ID).getFiles();
  while (it.hasNext()) {
    const f = it.next();
    const m = f.getName().match(/^Sem(?:ester)?\s*(\d+)\s*-\s*([12])\s*\/\s*(\d{4}).*Practical Assessment/i);
    if (!m) continue;
    try { importLegacy(f.getId(), m[2] + m[3], Number(m[1]), overwrite); }
    catch (e) { Logger.log('✗ ' + f.getName() + ' : ' + e.message); }
  }
  linkPhotos();
}

/** Import satu fail lama (xlsx / Google Sheet) ke batch tertentu. Contoh: importLegacy('FILE_ID','22025',3) */
function importLegacy(fileId, batchId, sem, overwrite) {
  ownerOnly_();
  const ss = db_();
  batchId = String(batchId);
  const existing = rows_(ss, SH.STU).filter(s => String(s.BatchId) === batchId);
  if (existing.length && !overwrite) { Logger.log('• ' + batchId + ' sudah ada ' + existing.length + ' pelajar — dilangkau'); return; }
  if (existing.length && overwrite) removeBatchStudents_(ss, batchId);

  const file = DriveApp.getFileById(fileId);
  const conv = toGoogleSheet_(file);
  let parsed;
  try { parsed = parseLegacy_(conv.ss); }
  finally { if (conv.temp) DriveApp.getFileById(conv.id).setTrashed(true); }

  // tugasan baharu
  const ts = ss.getSheetByName(SH.TASK);
  const known = {}; rows_(ss, SH.TASK).forEach(t => known[String(t.Code).toUpperCase()] = 1);
  const newTasks = parsed.cols.filter(c => !known[c.code]).map((c, i) => [c.code, c.sem, 'External', '', 900 + i]);
  if (newTasks.length) ts.getRange(ts.getLastRow() + 1, 1, newTasks.length, 5).setValues(newTasks);

  // batch
  ensureBatch_(ss, batchId, sem ? 'Semester ' + sem : '');

  // pelajar + rekod
  const stuRows = [], recRows = [], now = new Date();
  parsed.students.forEach((s, i) => {
    const sid = batchId + '-' + ('0' + (i + 1)).slice(-2);
    stuRows.push([sid, batchId, i + 1, s.name, s.ic, '', '', true]);
    Object.keys(s.rec).forEach(code => recRows.push([sid, code, s.rec[code], now, 'Import']));
  });
  const st = ss.getSheetByName(SH.STU);
  if (stuRows.length) st.getRange(st.getLastRow() + 1, 1, stuRows.length, 8).setValues(stuRows);
  const rs = ss.getSheetByName(SH.REC);
  if (recRows.length) rs.getRange(rs.getLastRow() + 1, 1, recRows.length, 5).setValues(recRows);
  Logger.log('✓ ' + file.getName() + ' → batch ' + batchId + ' : ' + stuRows.length + ' pelajar, ' + recRows.length + ' rekod');
}

/** Padankan gambar (nama fail = no. matrik) untuk pelajar yang ada lajur Matric. */
function linkPhotos() {
  ownerOnly_();
  const ss = db_();
  const batches = rows_(ss, SH.BATCH);
  const sh = ss.getSheetByName(SH.STU);
  let n = 0;
  batches.forEach(b => {
    if (!b.PhotoFolderId) return;
    const idx = photoIndex_(b.PhotoFolderId);
    rows_(ss, SH.STU).filter(s => String(s.BatchId) === String(b.BatchId) && s.Matric && !s.PhotoFileId).forEach(s => {
      const fid = idx[String(s.Matric).trim().toUpperCase()];
      if (fid) { sh.getRange(s._row, 7).setValue(fid); n++; }
    });
  });
  Logger.log('Gambar dipautkan: ' + n);
}

/** Baca fail "AMT_xxxxx_checklist.docx" (NAMA | NO. IC | NO MATRIK) dalam folder gambar.
 *  Padanan ikut NAMA dalam batch yang sama (nombor batch dari nama fail, cth. 22025).
 *  Lajur Matric dan IC pelajar dikemas kini dari checklist, kemudian gambar dipautkan semula. */
function linkFromChecklists() {
  ownerOnly_();
  const ss = db_();
  const sh = ss.getSheetByName(SH.STU);
  const students = rows_(ss, SH.STU);
  const it = DriveApp.getFolderById(CONFIG.PHOTO_ROOT_ID).getFiles();
  let total = 0, miss = [];
  while (it.hasNext()) {
    const f = it.next();
    const bm = f.getName().match(/checklist/i) && f.getName().match(/([12]\d{4})/);
    if (!bm) continue;
    const batchId = bm[1];
    let tmp = '';
    try {
      let id = f.getId();
      if (f.getMimeType() !== MimeType.GOOGLE_DOCS) {
        const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/copy?supportsAllDrives=true', {
          method: 'post', contentType: 'application/json', headers: auth_(), muteHttpExceptions: true,
          payload: JSON.stringify({ name: '_tmp_checklist_' + f.getName(), mimeType: 'application/vnd.google-apps.document' }) });
        if (res.getResponseCode() !== 200) throw new Error(res.getContentText().slice(0, 150));
        id = tmp = JSON.parse(res.getContentText()).id;
      }
      const html = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=text%2Fhtml',
        { headers: auth_(), muteHttpExceptions: true }).getContentText();
      let nC = -1, icC = -1, mC = -1;
      const list = [];
      (html.match(/<tr[\s\S]*?<\/tr>/gi) || []).forEach(tr => {
        const cells = (tr.match(/<td[\s\S]*?<\/td>/gi) || []).map(td => td.replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ').replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());
        const n = cells.findIndex(x => /^NAMA$|^NAME$/i.test(x)), ic = cells.findIndex(x => /^NO\.?\s*(IC|K\/?P)/i.test(x)),
              mm = cells.findIndex(x => /MATRI/i.test(x));
        if (n > -1 && mm > -1) { nC = n; icC = ic; mC = mm; return; }
        if (nC < 0 || !cells[nC]) return;
        const m = String(cells[mC] || '').replace(/\s+/g, '');
        if (!/^[A-Za-z0-9-]{4,20}$/.test(m)) return;
        list.push({ name: cells[nC], key: nameKey_(cells[nC]), ic: icC > -1 ? cells[icC] : '', matric: m });
      });
      const inBatch = students.filter(s => String(s.BatchId) === batchId);
      let n = 0;
      inBatch.forEach(s => {
        const k = nameKey_(s.Name);
        let hit = list.filter(x => x.key === k)[0];
        if (!hit) {
          let best = null, bestScore = 0;
          list.forEach(x => { const sc = nameScore_(k, x.key); if (sc > bestScore) { bestScore = sc; best = x; } });
          if (bestScore >= 0.75) hit = best;
        }
        if (hit) {
          sh.getRange(s._row, 5, 1, 3).setValues([[hit.ic || s.IC, hit.matric, '']]);
          n++;
        } else {
          sh.getRange(s._row, 6, 1, 2).setValues([['', '']]);
          miss.push(batchId + ': ' + s.Name);
        }
      });
      total += n;
      Logger.log('✓ ' + f.getName() + ' → batch ' + batchId + ' : ' + n + '/' + inBatch.length + ' dipadankan');
    } catch (e) { Logger.log('✗ ' + f.getName() + ' : ' + e.message); }
    finally { if (tmp) DriveApp.getFileById(tmp).setTrashed(true); }
  }
  SpreadsheetApp.flush();
  Logger.log('Jumlah dipadankan: ' + total);
  if (miss.length) Logger.log('Tidak dijumpai dalam checklist (' + miss.length + '):\n' + miss.join('\n'));
  linkPhotos();
}
/** Ambil gambar pelajar terus dari fail checklist .docx (gambar & no. matrik dalam baris yang sama),
 *  untuk pelajar yang ada no. matrik tetapi belum ada gambar. Gambar disimpan dalam folder
 *  "Gambar dari checklist (PA Tracker)" di dalam folder gambar utama. */
function photosFromChecklists() {
  ownerOnly_();
  const ss = db_(), sh = ss.getSheetByName(SH.STU);
  const need = {};
  rows_(ss, SH.STU).forEach(s => { if (s.Matric && !s.PhotoFileId) need[String(s.Matric).trim().toUpperCase()] = s._row; });
  if (!Object.keys(need).length) { Logger.log('Semua pelajar bermatrik sudah ada gambar.'); return; }
  const root = DriveApp.getFolderById(CONFIG.PHOTO_ROOT_ID);
  const outName = 'Gambar dari checklist (PA Tracker)';
  const oi = root.getFoldersByName(outName);
  const out = oi.hasNext() ? oi.next() : root.createFolder(outName);
  let n = 0;
  const it = root.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/checklist/i.test(f.getName()) || !/\.docx$/i.test(f.getName())) continue;
    try {
      const parts = {};
      Utilities.unzip(f.getBlob().setContentType('application/zip')).forEach(b => parts[b.getName()] = b);
      const doc = parts['word/document.xml'].getDataAsString('UTF-8');
      const rels = parts['word/_rels/document.xml.rels'].getDataAsString('UTF-8');
      const relMap = {};
      (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(r => {
        const id = (r.match(/Id="([^"]+)"/) || [])[1], t = (r.match(/Target="([^"]+)"/) || [])[1];
        if (id && t) relMap[id] = 'word/' + t.replace(/^\.?\//, '');
      });
      let k = 0;
      (doc.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || []).forEach(tr => {
        const emb = (tr.match(/r:embed="([^"]+)"/) || [])[1];
        if (!emb) return;
        const text = (tr.split(/<w:tc[\s>]/).map(tc => (tc.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g) || [])
          .map(t => t.replace(/<[^>]+>/g, '')).join(''))).join(' | ');
        const m = (text.match(/\b(1\d{7})\b/) || [])[1];
        if (!m || !need[m]) return;
        const img = parts[relMap[emb]];
        if (!img) return;
        const ext = ((relMap[emb].match(/\.(\w+)$/) || [])[1] || 'jpg').toLowerCase();
        const file = out.createFile(img.copyBlob().setName(m + '.' + ext));
        sh.getRange(need[m], 7).setValue(file.getId());
        delete need[m]; n++; k++;
      });
      Logger.log('✓ ' + f.getName() + ' : ' + k + ' gambar');
    } catch (e) { Logger.log('✗ ' + f.getName() + ' : ' + e.message); }
  }
  Logger.log('Gambar diambil dari checklist: ' + n + '. Masih tiada gambar: ' + Object.keys(need).length +
    (Object.keys(need).length ? ' (' + Object.keys(need).join(', ') + ')' : ''));
}
function nameKey_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/@.*$/, ' ').replace(/\b(BIN|BINTI|BT|B|A\/L|A\/P|AL|AP)\b/g, ' ')
    .replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
}
function nameScore_(a, b) {
  const A = a.split(' ').filter(Boolean), B = b.split(' ').filter(Boolean);
  if (!A.length || !B.length) return 0;
  const hit = A.filter(w => B.indexOf(w) > -1).length;
  return hit / Math.max(A.length, B.length);
}

/** BATCH BAHARU: letak "AMT_<batch>_checklist.docx" (GAMBAR | NAMA | NO. IC | NO MATRIK) dalam folder
 *  gambar utama, kemudian jalankan fungsi ini. Batch yang belum ada pelajar akan dicipta terus dari
 *  checklist (nama, No. KP, no. matrik & gambar). Semester dikira automatik dari tarikh intake. */
function importNewBatches() {
  ownerOnly_();
  const ss = db_();
  syncBatchesFromPhotoFolders_(ss);
  const have = {};
  rows_(ss, SH.STU).forEach(s => have[String(s.BatchId)] = 1);
  const it = DriveApp.getFolderById(CONFIG.PHOTO_ROOT_ID).getFiles();
  let added = 0;
  while (it.hasNext()) {
    const f = it.next();
    const bm = /checklist/i.test(f.getName()) && /\.docx$/i.test(f.getName()) && f.getName().match(/([12]\d{4})/);
    if (!bm || have[bm[1]]) continue;
    const bid = bm[1];
    try {
      const list = checklistRows_(f);
      if (!list.length) { Logger.log('• ' + f.getName() + ' : tiada pelajar dijumpai'); continue; }
      ensureBatch_(ss, bid, '');
      const st = ss.getSheetByName(SH.STU);
      const vals = list.map((r, i) => [bid + '-' + ('0' + (i + 1)).slice(-2), bid, i + 1, r.name, r.ic, r.matric, '', true]);
      st.getRange(st.getLastRow() + 1, 1, vals.length, 8).setValues(vals);
      have[bid] = 1; added++;
      Logger.log('✓ Batch baharu ' + bid + ' : ' + vals.length + ' pelajar');
    } catch (e) { Logger.log('✗ ' + f.getName() + ' : ' + e.message); }
  }
  SpreadsheetApp.flush();
  if (!added) { Logger.log('Tiada batch baharu. (Batch yang sudah ada pelajar dilangkau.)'); return; }
  linkPhotos();
  photosFromChecklists();
}

/** Kosongkan lajur CurrentSemester supaya semester semua batch dikira automatik dari tarikh intake. */
function useAutoSemester() {
  ownerOnly_();
  const sh = db_().getSheetByName(SH.BATCH);
  if (sh.getLastRow() > 1) sh.getRange(2, 3, sh.getLastRow() - 1, 1).clearContent();
  Logger.log('Semester kini dikira automatik.');
}

function autoSem_(id) {
  id = String(id);
  if (!/^[12]\d{4}$/.test(id)) return '';
  const start = new Date(Number(id.slice(1)), id[0] === '1' ? 0 : 6, 1), now = new Date();
  const m = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
  return m < 0 ? 'Belum mula' : 'Semester ' + (Math.floor(m / 6) + 1);
}

function checklistRows_(file) {
  const parts = {};
  Utilities.unzip(file.getBlob().setContentType('application/zip')).forEach(b => parts[b.getName()] = b);
  const doc = parts['word/document.xml'].getDataAsString('UTF-8');
  const dec = x => x.replace(/&amp;/g, '&').replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  let nC = -1, icC = -1, mC = -1;
  const out = [];
  (doc.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || []).forEach(tr => {
    const cells = tr.split(/<w:tc[\s>]/).slice(1).map(tc => tc.split(/<\/w:p>/).map(p =>
      (p.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join('')).join(' ')
      .replace(/\s+/g, ' ').trim()).map(dec);
    const n = cells.findIndex(x => /^NAMA$|^NAME$/i.test(x)), ic = cells.findIndex(x => /^NO\.?\s*(IC|K\/?P)/i.test(x)),
          m = cells.findIndex(x => /MATRI/i.test(x));
    if (n > -1 && m > -1) { nC = n; icC = ic; mC = m; return; }
    if (nC < 0 || !cells[nC]) return;
    const mt = String(cells[mC] || '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9-]{4,20}$/.test(mt)) return;
    out.push({ name: cells[nC], ic: icC > -1 ? cells[icC] : '', matric: mt });
  });
  return out;
}

/* ===================== DALAMAN ===================== */
function db_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Jalankan setup() dahulu.');
  return SpreadsheetApp.openById(id);
}
function rows_(ss, name) {
  const sh = ss.getSheetByName(name);
  const v = sh.getDataRange().getDisplayValues();
  const h = v.shift() || [];
  return v.map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j]); return o; });
}
function recFor_(ss, sid) {
  const o = {};
  rows_(ss, SH.REC).forEach(r => { if (r.StudentId === sid && r.Status) o[String(r.Code).toUpperCase()] = r.Status; });
  return o;
}
function findStudent_(ss, sid) { return rows_(ss, SH.STU).filter(s => s.StudentId === String(sid))[0]; }
function normIc_(s) { return String(s || '').replace(/\D/g, '').replace(/^0+/, ''); }
function icMatch_(a, b) {
  const n = s => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
  return !!n(a) && n(a) === n(b);
}
function isAdmin_(pin) {
  const p = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  return !!p && String(pin || '').trim() === p;
}
function ownerOnly_() {
  const a = Session.getActiveUser().getEmail();
  if (!a || a !== Session.getEffectiveUser().getEmail()) throw new Error('Fungsi ini hanya untuk pemilik.');
}
function auth_() { return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }; }
function batchName_(id) { id = String(id); return /^[12]\d{4}$/.test(id) ? 'Intake ' + id[0] + '/' + id.slice(1) : id; }

function logo_() {
  if (!CONFIG.LOGO_FILE_ID) return '';
  const c = CacheService.getScriptCache(), k = 'logo_' + CONFIG.LOGO_FILE_ID, v = c.get(k);
  if (v) return v;
  try {
    const b = DriveApp.getFileById(CONFIG.LOGO_FILE_ID).getBlob();
    const d = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
    if (d.length < 95000) c.put(k, d, 21600);
    return d;
  } catch (e) { return ''; }
}

function photoIndex_(folderId) {
  const out = {};
  const it = DriveApp.getFolderById(folderId).getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/^image\//.test(f.getMimeType())) continue;
    out[f.getName().replace(/\.[^.]+$/, '').trim().toUpperCase()] = f.getId();
  }
  return out;
}

function syncBatchesFromPhotoFolders_(ss) {
  const sh = ss.getSheetByName(SH.BATCH);
  const have = {}; rows_(ss, SH.BATCH).forEach(b => have[String(b.BatchId)] = b);
  const it = DriveApp.getFolderById(CONFIG.PHOTO_ROOT_ID).getFolders();
  const add = [];
  while (it.hasNext()) {
    const f = it.next(), n = f.getName().trim();
    if (!/^[12]\d{4}$/.test(n)) continue;
    if (have[n]) { if (!have[n].PhotoFolderId) sh.getRange(have[n]._row, 4).setValue(f.getId()); continue; }
    add.push([n, batchName_(n), '', f.getId(), '', '', true]);
  }
  add.sort((a, b) => (b[0].slice(1) + b[0][0]).localeCompare(a[0].slice(1) + a[0][0])); // terbaru dahulu
  const start = Math.max(0, sh.getLastRow() - 1);
  add.forEach((r, i) => { r[4] = (start + i) % 8; r[5] = EMOJI_SETS[(start + i) % EMOJI_SETS.length]; });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 7).setValues(add);
}

function ensureBatch_(ss, batchId, semLabel) {
  const sh = ss.getSheetByName(SH.BATCH);
  const b = rows_(ss, SH.BATCH).filter(x => String(x.BatchId) === batchId)[0];
  if (b) { if (semLabel) sh.getRange(b._row, 3).setValue(semLabel); return; }
  const i = Math.max(0, sh.getLastRow() - 1);
  sh.appendRow([batchId, batchName_(batchId), semLabel, '', i % 8, EMOJI_SETS[i % EMOJI_SETS.length], true]);
}

function removeBatchStudents_(ss, batchId) {
  const st = ss.getSheetByName(SH.STU);
  const ids = {};
  rows_(ss, SH.STU).filter(s => String(s.BatchId) === batchId).reverse().forEach(s => { ids[s.StudentId] = 1; st.deleteRow(s._row); });
  const rs = ss.getSheetByName(SH.REC);
  rows_(ss, SH.REC).filter(r => ids[r.StudentId]).reverse().forEach(r => rs.deleteRow(r._row));
}

function toGoogleSheet_(file) {
  if (file.getMimeType() === MimeType.GOOGLE_SHEETS) return { ss: SpreadsheetApp.openById(file.getId()), temp: false, id: file.getId() };
  const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + file.getId() + '/copy?supportsAllDrives=true', {
    method: 'post', contentType: 'application/json', headers: auth_(), muteHttpExceptions: true,
    payload: JSON.stringify({ name: '_tmp_import_' + file.getName(), mimeType: 'application/vnd.google-apps.spreadsheet' })
  });
  if (res.getResponseCode() !== 200) throw new Error('Gagal tukar fail: ' + res.getContentText().slice(0, 200));
  const id = JSON.parse(res.getContentText()).id;
  return { ss: SpreadsheetApp.openById(id), temp: true, id: id };
}

/** Baca sheet RawData format lama: baris "NO. | NAME | Identification Card | AF01 ..." */
function parseLegacy_(ss) {
  const sh = ss.getSheetByName('RawData') || ss.getSheets().filter(s => /raw/i.test(s.getName()))[0] || ss.getSheets()[0];
  const v = sh.getDataRange().getDisplayValues();
  const hr = v.findIndex(r => /^NO\.?$/i.test(String(r[0]).trim()));
  if (hr < 0) throw new Error('Baris tajuk "NO." tidak dijumpai dalam ' + sh.getName());
  const head = v[hr], semRow = v[hr - 1] || [];
  const nameCol = head.findIndex(h => /^(NAME|NAMA)/i.test(String(h).trim()));
  const icCol = head.findIndex(h => /IDENTIFICATION|K\/?P|MYKAD/i.test(String(h)));
  const cols = [];
  let cur = '';
  for (let c = Math.max(nameCol, icCol) + 1; c < head.length; c++) {
    if (semRow[c]) cur = semRow[c];
    const h = String(head[c]).trim();
    if (/^X\s*=|^L\s*=|COMPLETE|PERCENT|STATUS/i.test(h)) break;
    const code = h.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2,3}$/.test(code)) continue;
    const sm = String(cur).match(/(\d+)/);
    cols.push({ c: c, code: code, sem: sm ? Number(sm[1]) : 0 });
  }
  const students = [];
  for (let r = hr + 1; r < v.length; r++) {
    const name = String(v[r][nameCol] || '').trim();
    if (!name || /^(VALIDATION|PERCENT|ASSESSMENT|TOTAL)/i.test(name)) continue;
    const rec = {};
    cols.forEach(k => {
      const x = String(v[r][k.c] || '').trim().toUpperCase();
      if (x === 'L') rec[k.code] = 'L'; else if (x === 'X') rec[k.code] = 'X';
    });
    students.push({ name: name, ic: String(v[r][icCol] || '').trim(), rec: rec });
  }
  return { cols: cols, students: students };
}
