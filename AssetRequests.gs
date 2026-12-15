/**
 * Xpress Marketing: Asset Requests sheet feed (a separate Google Sheet from the ads / calendar one)
 *
 * Tab "Active", row 1 is a header. Columns A to J are yours; K to N are added by this script the first time it runs:
 *   A Deliverables | B Purpose (Socials, Ad…) | C Asset Type (Image, Video, Carousel) | D Status | E Assigned | F Posting Date
 *   G Output Link  | H Instructions | I References | J Captions
 *   K Request ID   | L Source       | M Synced Status | N Updated
 *   - Request ID links a row to the post it came from in the Content Calendar, so sending a post again updates its row
 *     instead of adding a copy. Rows you add by hand get an ID automatically.
 *   - Synced Status is the status the Content Calendar last wrote. When column D no longer matches it, someone changed the
 *     status in the sheet, and the calendar asks what to do before it sends that post again.
 *   - Purpose, Asset Type, Status and Assigned keep your dropdowns: the app reads their choices from the dropdowns in row 2,
 *     and copies row 2's dropdowns (colours included) onto every row it writes. Keep a dropdown in each of those cells of row 2.
 *   - The Content Calendar sends posts with Purpose "Socials"; the Ad Structure Editor sends ad creatives with Purpose "Ad".
 *     Either can also link to a request already in the sheet: any Purpose that mentions "social" (calendar) or "ad" (ads).
 *
 * Tab "Archived": the same columns A to N plus O Archived (when). The Asset Requests page moves finished requests here with its
 *   Archive button (action "archive"); the app never reads them back. To bring one back, move its row to the Active tab by hand.
 *   The tab is created the first time something is archived. The Content Calendar sees archived requests as archived: sending
 *   such a post again does not add it back to Active.
 *
 * SETUP
 *   1. Open the Asset Requests sheet > Extensions > Apps Script, paste this file (e.g. as AssetRequests.gs), save.
 *      (Leave SHEET_ID blank when the script is opened from the sheet like this.)
 *   2. Run testRun once and approve the permissions.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Copy the /exec URL into the app: Integrations > Asset Requests web app URL (or DEFAULT_ASSET_URL in shell.js).
 *   After changing this file, use Deploy > Manage deployments > Edit > New version.
 *   Sign-in uses the same accounts as Code.gs (the admin USER / PASSWORD and the Users tab of the main sheet).
 */

var SHEET_ID = "";                 // blank = the sheet this script belongs to
var TAB = "Active";
var ARCH = "Archived";
var USER = "neo";                  // same as Code.gs (not case-sensitive)
var PASSWORD = "_xpmkt@2026!";     // same as Code.gs (case-sensitive)
var HEAD = ["Deliverables", "Purpose", "Asset Type", "Status", "Assigned", "Posting Date", "Output Link", "Instructions", "References", "Captions", "Request ID", "Source", "Synced Status", "Updated"];
var KEYS = ["deliverables", "purpose", "type", "status", "assigned", "date", "output", "instructions", "refs", "captions"]; // columns A to J
var NK = KEYS.length, C_ID = NK, C_SRC = NK + 1, C_SYN = NK + 2, C_UPD = NK + 3;                          // 0-based: K, L, M, N
var COL = {}; KEYS.forEach(function (k, i) { COL[k] = i; });
var DEF_STATUS = ["Requested", "Awaiting Approval", "Assigned", "Doing", "Revising", "For Posting", "Posted", "Done", "On Hold", "Archived"];


/* ---------- accounts: the same block is in Code.gs, AssetRequests.gs and Ads.gs (change all three together) ----------
 * USER / PASSWORD above are the admin sign-in. Everyone else signs in with an account the admin creates in the app
 * (Settings > Users). Accounts live in the "Users" tab of the main sheet (ACCOUNTS_SHEET):
 *   A Username | B Name | C Password hash | D Salt | E Content Calendar | F Ad Structure | G Asset Requests | H Created | I Updated
 * Passwords are kept only as salted SHA-256 hashes, so nobody (admin included) can read them back; the admin can set a new one.
 * E to G are "Edit" or "View". The "Settings" tab (A Key | B Value) holds app-wide switches such as import_lock.
 * Both tabs are created by Code.gs the first time the admin saves a user or a setting. */
var ACCOUNTS_SHEET = "1i6OFzP9b07wlZ4hY-e7AvkS8XM4WeY7h_Sv_YBBz3jo";
var USERS_TAB = "Users", SETTINGS_TAB = "Settings";
var USERS_HEAD = ["Username", "Name", "Password hash", "Salt", "Content Calendar", "Ad Structure", "Asset Requests", "Created", "Updated"];
var HASH_ROUNDS = 200;
function hash_(salt, pw) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ":" + pw, Utilities.Charset.UTF_8);
  for (var i = 1; i < HASH_ROUNDS; i++) b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b.concat(Utilities.newBlob(salt).getBytes()));
  return Utilities.base64Encode(b);
}
function access_(v) { return /^edit/i.test(String(v || "").trim()) ? "edit" : "view"; }
/** Every account by lower-case username (hashes included; never sent to the app). Cached for 30 seconds. */
function users_(fresh) {
  var c = CacheService.getScriptCache(), k = "xpm_users";
  if (!fresh) { var hit = c.get(k); if (hit) return JSON.parse(hit); }
  var out = {}, sh = SpreadsheetApp.openById(ACCOUNTS_SHEET).getSheetByName(USERS_TAB);
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, USERS_HEAD.length).getValues().forEach(function (r, i) {
    var u = String(r[0]).trim(); if (!u) return;
    out[u.toLowerCase()] = { u: u, name: String(r[1]).trim(), h: String(r[2]), s: String(r[3]), cal: access_(r[4]), ads: access_(r[5]), assets: access_(r[6]), row: i + 2 };
  });
  try { c.put(k, JSON.stringify(out), 30); } catch (e) {}
  return out;
}
/** App-wide switches from the Settings tab ({ import_lock: "TRUE", … }). Cached for 30 seconds. */
function settings_(fresh) {
  var c = CacheService.getScriptCache(), k = "xpm_settings";
  if (!fresh) { var hit = c.get(k); if (hit) return JSON.parse(hit); }
  var out = {}, sh = SpreadsheetApp.openById(ACCOUNTS_SHEET).getSheetByName(SETTINGS_TAB);
  if (sh && sh.getLastRow() > 0) sh.getRange(1, 1, sh.getLastRow(), 2).getValues().forEach(function (r) { var key = String(r[0]).trim(); if (key && key !== "Key") out[key] = String(r[1]); });
  try { c.put(k, JSON.stringify(out), 30); } catch (e) {}
  return out;
}
/** Who sent this token ("username:password"): { u, name, admin, cal, ads, assets } or null. Ten wrong passwords for a
 *  username lock it for 15 minutes. */
function who_(t) {
  var s = String(t || ""), i = s.indexOf(":"); if (i < 1) return null;
  var u = s.slice(0, i).trim().toLowerCase(), pw = s.slice(i + 1), c = CacheService.getScriptCache(), fk = "xpm_fail_" + u;
  if (+(c.get(fk) || 0) >= 10) return null;
  var me = null;
  if (u === USER.toLowerCase()) { if (pw === PASSWORD) me = { u: USER, name: "Neo", admin: true, cal: "edit", ads: "edit", assets: "edit" }; }
  else {
    for (var pass = 0; pass < 2 && !me; pass++) { // second pass re-reads the Users tab: a user or password the admin just changed
      var r = users_(pass === 1)[u];
      if (r && r.h) {
        var ok = "xpm_ok_" + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, u + ":" + pw + ":" + r.h, Utilities.Charset.UTF_8));
        if (c.get(ok) || hash_(r.s, pw) === r.h) { me = { u: r.u, name: r.name || r.u, admin: false, cal: r.cal, ads: r.ads, assets: r.assets }; try { c.put(ok, "1", 600); } catch (e) {} }
      }
    }
  }
  if (!me) { try { c.put(fk, String(+(c.get(fk) || 0) + 1), 900); } catch (e) {} }
  return me;
}
function authOk_(t) { return !!who_(t); }
function can_(me, area) { return !!me && (me.admin || me[area] === "edit"); }
function importOk_(me) { return !!me && (me.admin || String(settings_().import_lock || "").toUpperCase() !== "TRUE"); }
var NO_EDIT = "You have view access only. Ask the admin for edit access.";
var NO_IMPORT = "CSV import is locked to the admin. Ask the admin to unlock it in Settings.";

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ss_() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }

function sheet_() {
  var sh = ss_().getSheetByName(TAB);
  if (!sh) throw new Error("Tab not found: " + TAB);
  if (sh.getMaxColumns() < HEAD.length) sh.insertColumnsAfter(sh.getMaxColumns(), HEAD.length - sh.getMaxColumns());
  var h = sh.getRange(1, NK + 1, 1, 4).getValues()[0]; // only fills in K to N when they are blank
  for (var i = 0; i < 4; i++) if (String(h[i]).trim() === "") sh.getRange(1, NK + 1 + i).setValue(HEAD[NK + i]).setFontWeight("bold");
  return sh;
}

/** The choices of a dropdown column, read from its row-2 validation (a list or a range). */
function listOf_(sh, col) {
  try {
    var dv = sh.getRange(2, col).getDataValidation(); if (!dv) return [];
    var t = dv.getCriteriaType(), v = dv.getCriteriaValues(), C = SpreadsheetApp.DataValidationCriteria;
    if (t === C.VALUE_IN_LIST) return v[0].map(String).filter(function (x) { return x.trim(); });
    if (t === C.VALUE_IN_RANGE) return v[0].getValues().map(function (r) { return String(r[0]); }).filter(function (x) { return x.trim(); });
  } catch (e) {}
  return [];
}

/** The Archived tab, with headers A to O written where they are blank (the tab may already exist with your own header row). */
function archSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(ARCH) || ss.insertSheet(ARCH), w = HEAD.length + 1, h;
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  h = sh.getRange(1, 1, 1, w).getValues()[0];
  for (var i = 0; i < w; i++) if (String(h[i]).trim() === "") sh.getRange(1, i + 1).setValue(i < HEAD.length ? HEAD[i] : "Archived").setFontWeight("bold");
  if (!sh.getFrozenRows()) sh.setFrozenRows(1);
  return sh;
}
/** Request IDs in the Archived tab, with their status and deliverable */
function archived_() {
  var sh = ss_().getSheetByName(ARCH), out = {}; if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues().forEach(function (r) { var id = String(r[C_ID]).trim(); if (id) out[id] = { status: String(r[COL.status]), deliverables: String(r[COL.deliverables]), assigned: String(r[COL.assigned]), output: String(r[COL.output]) }; });
  return out;
}
function archUrl_() { var ss = ss_(), sh = ss.getSheetByName(ARCH); return sh ? ss.getUrl() + "#gid=" + sh.getSheetId() : ""; } // "" until the tab exists: the app then uses its built-in link

function day_(v, tz) {
  if (v instanceof Date) return isNaN(v.getTime()) ? "" : Utilities.formatDate(v, tz, "yyyy-MM-dd");
  var s = String(v == null ? "" : v).trim(); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var d = s ? new Date(s) : null; return d && !isNaN(d.getTime()) ? Utilities.formatDate(d, tz, "yyyy-MM-dd") : "";
}
function dateCell_(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : ""; }
function safe_(v) { v = String(v == null ? "" : v); return /^[=+\-@]/.test(v) ? "'" + v : v; } // never read as a formula
/** Rows the app writes get the same dropdowns (with their colours) as row 2, so Purpose, Asset Type, Status and Assigned
 *  stay dropdown chips instead of plain text, even below the rows the dropdowns were first applied to. */
function keepDropdowns_(sh, row) {
  if (row <= 2) return;
  try { sh.getRange(2, 1, 1, NK).copyTo(sh.getRange(row, 1, 1, NK), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false); } catch (e) {}
}
function newId_() { return "r" + Utilities.getUuid().replace(/-/g, "").slice(0, 10); }
/** A value written exactly as its dropdown spells it */
function statusName_(s, list) { s = String(s || "").trim(); for (var i = 0; i < list.length; i++) if (list[i].toLowerCase() === s.toLowerCase()) return list[i]; return s; }
function lists_(sh) { var st = listOf_(sh, 4); return { status: st.length ? st : DEF_STATUS, purpose: listOf_(sh, 2), type: listOf_(sh, 3), assigned: listOf_(sh, 5) }; }

function rows_(sh, tz) {
  var last = sh.getLastRow(); if (last < 2) return [];
  var v = sh.getRange(2, 1, last - 1, HEAD.length).getValues(), out = [], fill = [], dirty = false;
  v.forEach(function (r, i) {
    var id = String(r[C_ID]).trim(), empty = r.slice(0, NK).every(function (x) { return String(x).trim() === ""; });
    if (empty) { fill.push([r[C_ID]]); return; }
    if (!id) { id = newId_(); dirty = true; } // a row typed in the sheet: give it an ID so the app can edit it
    fill.push([id]);
    var o = { row: i + 2, id: id, source: String(r[C_SRC]), synced: String(r[C_SYN]) };
    KEYS.forEach(function (k, j) { o[k] = k === "date" ? day_(r[j], tz) : String(r[j]); });
    out.push(o);
  });
  if (dirty) sh.getRange(2, C_ID + 1, fill.length, 1).setValues(fill);
  return out;
}
function findRow_(sh, id) {
  var last = sh.getLastRow(); if (last < 2 || !id) return 0;
  var ids = sh.getRange(2, C_ID + 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) return i + 2;
  return 0;
}

function doGet(e) {
  try {
    var p = (e && e.parameter) || {}, me = who_(p.token);
    if (!me) return out_({ ok: false, error: "Incorrect username or password" });
    if (p.action === "ping") return out_({ ok: true, ping: true, me: me });
    var ss = ss_(), sh = sheet_(), tz = ss.getSpreadsheetTimeZone();
    var L = lists_(sh);
    return out_({ ok: true, source: "assets", sheetUrl: ss.getUrl(), archiveUrl: archUrl_(), updated: new Date().toISOString(),
      statuses: L.status, assignees: L.assigned, purposes: L.purpose, types: L.type, rows: rows_(sh, tz) });
  } catch (err) { return out_({ ok: false, error: String((err && err.message) || err) }); }
}

/**
 * POST (text/plain JSON body, like the calendar):
 *   { token, action: "lookup", ids: [...] }              → { ok, rows: { id: { status, synced } } }
 *   { token, action: "push", items: [{ id, deliverables, purpose, type, date, instructions, refs, captions, status, output, source }] }
 *       from the Content Calendar or the Ad Structure Editor. status "" keeps the sheet's status. Assigned is never touched;
 *       Output Link is only filled in when it is blank.
 *   { token, action: "add", req: { deliverables, purpose, type, status, assigned, date, output, instructions, refs, captions } } → { ok, id }
 *   { token, action: "update", id, fields: { status: "Doing", … } }   only the fields sent are changed
 *   { token, action: "link", id: requestId, post: postId }   connects a Content Calendar post to an existing request
 *       (the row's Request ID becomes the post's ID; a request the post was linked to before is unlinked, not deleted)
 *   { token, action: "unlink", post: postId }                 the post's request stays in the sheet with a new ID
 *   { token, action: "archive", ids: [...] }                  moves those rows from Active to Archived → { ok, archived, missing }
 *   { token, action: "delete", id }                           deletes the row from the Active tab (no copy is kept)
 *   Access (accounts block below): Asset Requests editors can do everything; Content Calendar / Ad Structure editors can push,
 *   link, unlink and update status, output or posting date; view-only accounts can update a request's status and output link only.
 *   lookup also reports requests in the Archived tab ({ archived: true }); push never re-adds an archived request.
 */
function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || "{}"), me = who_(b.token), a = String(b.action || "");
    if (!me) return out_({ ok: false, error: "Incorrect username or password" });
    /* who may do what: Asset Requests editors everything, from any tool (Ad Structure view-only included: that only locks the
       structure); Content Calendar and Ad Structure editors may send, link and update status, output and date; everyone else
       may change a request's status and output link */
    var anyEdit = can_(me, "assets") || can_(me, "cal") || can_(me, "ads");
    if (/^(archive|add|delete)$/.test(a) && !can_(me, "assets")) return out_({ ok: false, error: NO_EDIT });
    if (/^(push|link|unlink)$/.test(a) && !anyEdit) return out_({ ok: false, error: NO_EDIT });
    if (a === "update") {
      var fk = Object.keys(b.fields || {});
      if (!can_(me, "assets") && !fk.every(function (k) { return (anyEdit ? /^(status|output|date)$/ : /^(status|output)$/).test(k); })) return out_({ ok: false, error: NO_EDIT });
    }
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var sh = sheet_(), tz = ss_().getSpreadsheetTimeZone(), L = lists_(sh), st = L.status;
      var now = new Date().toISOString();
      if (b.action === "lookup") {
        var want = {}, found = {}; (b.ids || []).forEach(function (id) { want[id] = 1; });
        rows_(sh, tz).forEach(function (r) { if (want[r.id]) found[r.id] = { status: r.status, synced: r.synced, assigned: r.assigned, output: r.output, deliverables: r.deliverables, purpose: r.purpose, type: r.type, date: r.date, instructions: r.instructions, refs: r.refs, captions: r.captions }; });
        var ar = archived_(); Object.keys(want).forEach(function (id) { if (!found[id] && ar[id]) found[id] = Object.assign({ archived: true, synced: ar[id].status }, ar[id]); });
        return out_({ ok: true, rows: found, statuses: st, assignees: L.assigned, types: L.type, purposes: L.purpose }); // the dropdowns, which the calendar and Ad Structure use too
      }
      if (b.action === "push") {
        var added = 0, updated = 0, skippedArch = 0, arch = archived_();
        (b.items || []).forEach(function (it) {
          var id = String(it.id || ""); if (!id) return;
          var at = findRow_(sh, id), status = it.status ? statusName_(it.status, st) : "";
          if (!at && arch[id]) { skippedArch++; return; } // archived: unarchiving is done by hand in the sheet
          var purpose = statusName_(it.purpose || "Socials", L.purpose), type = it.type ? statusName_(it.type, L.type) : "";
          if (!at) {
            if (!status) return;
            var nr = []; for (var c = 0; c < HEAD.length; c++) nr.push("");
            nr[COL.deliverables] = safe_(it.deliverables); nr[COL.purpose] = purpose; nr[COL.type] = type; nr[COL.status] = status;
            nr[COL.date] = dateCell_(it.date); nr[COL.output] = safe_(it.output); nr[COL.instructions] = safe_(it.instructions); nr[COL.refs] = safe_(it.refs); nr[COL.captions] = safe_(it.captions);
            nr[C_ID] = id; nr[C_SRC] = it.source || "Content Calendar"; nr[C_SYN] = status; nr[C_UPD] = now;
            sh.appendRow(nr); keepDropdowns_(sh, sh.getLastRow()); added++; return;
          }
          var rg = sh.getRange(at, 1, 1, HEAD.length), r = rg.getValues()[0];
          r[COL.deliverables] = safe_(it.deliverables);
          if (!String(r[COL.purpose]).trim()) r[COL.purpose] = purpose;
          if (type) r[COL.type] = type;
          if (it.date !== undefined) r[COL.date] = dateCell_(it.date) || r[COL.date];
          r[COL.instructions] = safe_(it.instructions); r[COL.refs] = safe_(it.refs); if (it.captions !== undefined) r[COL.captions] = safe_(it.captions);
          if (it.output && !String(r[COL.output]).trim()) r[COL.output] = safe_(it.output);
          if (status) r[COL.status] = status;
          r[C_SRC] = r[C_SRC] || it.source || "Content Calendar"; r[C_SYN] = r[COL.status]; r[C_UPD] = now; // the status in the sheet now counts as synced
          keepDropdowns_(sh, at); rg.setValues([r]); updated++;
        });
        return out_({ ok: true, added: added, updated: updated, archived: skippedArch });
      }
      if (b.action === "link") { // connect a calendar post to a request already in the sheet: the row takes the post's ID
        var pid = String(b.post || ""), at2 = findRow_(sh, String(b.id || ""));
        if (!pid) return out_({ ok: false, error: "No post given" });
        if (!at2) return out_({ ok: false, error: "That request is no longer in the sheet. Refresh." });
        var old = findRow_(sh, pid); // the post's previous request stays in the sheet, just no longer linked
        if (old && old !== at2) sh.getRange(old, C_ID + 1).setValue(newId_());
        sh.getRange(at2, C_ID + 1).setValue(pid);
        sh.getRange(at2, C_SYN + 1).setValue(""); // not synced yet: the next "Request asset" asks before replacing a different status
        sh.getRange(at2, C_UPD + 1).setValue(now);
        var lr = sh.getRange(at2, 1, 1, NK).getValues()[0];
        return out_({ ok: true, row: { status: String(lr[COL.status]), deliverables: String(lr[COL.deliverables]), assigned: String(lr[COL.assigned]), output: String(lr[COL.output]), synced: "" } });
      }
      if (b.action === "unlink") {
        var ur = findRow_(sh, String(b.post || ""));
        if (ur) { sh.getRange(ur, C_ID + 1).setValue(newId_()); sh.getRange(ur, C_UPD + 1).setValue(now); }
        return out_({ ok: true, unlinked: !!ur });
      }
      if (b.action === "archive") { // move rows from Active to Archived: copy them (dropdowns included), then delete them from Active
        var ids = {}, n = 0; (b.ids || []).forEach(function (x) { x = String(x || ""); if (x && !ids[x]) { ids[x] = 1; n++; } });
        if (!n) return out_({ ok: false, error: "No requests chosen" });
        var last = sh.getLastRow(), hits = [];
        if (last >= 2) sh.getRange(2, C_ID + 1, last - 1, 1).getValues().forEach(function (r, i) { if (ids[String(r[0]).trim()]) hits.push(i + 2); });
        if (!hits.length) return out_({ ok: false, error: "None of those requests are in the Active tab any more. Refresh." });
        var ash = archSheet_(), vals = hits.map(function (row) { var v = sh.getRange(row, 1, 1, HEAD.length).getValues()[0]; v.push(now); return v; });
        var at3 = Math.max(ash.getLastRow(), 1) + 1;
        if (ash.getMaxRows() < at3 + vals.length - 1) ash.insertRowsAfter(ash.getMaxRows(), at3 + vals.length - 1 - ash.getMaxRows());
        try { sh.getRange(2, 1, 1, NK).copyTo(ash.getRange(at3, 1, vals.length, NK), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false); } catch (e) {}
        ash.getRange(at3, 1, vals.length, HEAD.length + 1).setValues(vals);
        if (sh.getMaxRows() - hits.length <= Math.max(1, sh.getFrozenRows())) sh.insertRowsAfter(sh.getMaxRows(), 1); // Sheets won't delete every unfrozen row
        hits.sort(function (a, c) { return c - a; }).forEach(function (row) { sh.deleteRow(row); }); // bottom up, so row numbers stay right
        return out_({ ok: true, archived: hits.length, missing: n - hits.length, archiveUrl: archUrl_() });
      }
      if (b.action === "add") {
        var q = b.req || {}, nid = newId_(), ar = [];
        KEYS.forEach(function (k) { ar.push(k === "date" ? dateCell_(q.date) : k === "status" ? statusName_(q.status || "Requested", st) : safe_(q[k])); });
        ar.push(nid, "Asset Requests", "", now); sh.appendRow(ar); keepDropdowns_(sh, sh.getLastRow());
        return out_({ ok: true, id: nid });
      }
      if (b.action === "delete") { // removes the row from the Active tab for good (Archive keeps a copy instead)
        var drow = findRow_(sh, String(b.id || "")); if (!drow) return out_({ ok: false, error: "That request is no longer in the sheet. Refresh." });
        if (sh.getMaxRows() - 1 <= Math.max(1, sh.getFrozenRows())) sh.insertRowsAfter(sh.getMaxRows(), 1); // Sheets won't delete the last unfrozen row
        sh.deleteRow(drow); return out_({ ok: true, deleted: 1 });
      }
      if (b.action === "update") {
        var row = findRow_(sh, String(b.id || "")); if (!row) return out_({ ok: false, error: "That request is no longer in the sheet. Refresh." });
        var f = b.fields || {}, rg2 = sh.getRange(row, 1, 1, HEAD.length), v = rg2.getValues()[0];
        KEYS.forEach(function (k, i) { if (!f.hasOwnProperty(k)) return; v[i] = k === "date" ? dateCell_(f[k]) : k === "status" ? statusName_(f[k], st) : k === "purpose" ? statusName_(f[k], L.purpose) : k === "type" ? statusName_(f[k], L.type) : safe_(f[k]); });
        v[C_UPD] = now; keepDropdowns_(sh, row); rg2.setValues([v]);
        return out_({ ok: true });
      }
      return out_({ ok: false, error: "Unknown action" });
    } finally { lock.releaseLock(); }
  } catch (err) { return out_({ ok: false, error: String((err && err.message) || err) }); }
}

/** Run once from the editor to authorize and check the tab and dropdowns. */
function testRun() {
  var r = JSON.parse(doGet({ parameter: { token: USER + ":" + PASSWORD } }).getContent());
  Logger.log(r.ok ? r.rows.length + " requests. Statuses: " + r.statuses.join(", ") + ". Assigned: " + (r.assignees.join(", ") || "no dropdown found in E2") +
    ". Purpose: " + (r.purposes.join(", ") || "no dropdown in B2") + ". Asset type: " + (r.types.join(", ") || "no dropdown in C2") : r.error);
}
