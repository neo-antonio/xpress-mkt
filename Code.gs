/**
 * Xpress Marketing: main sheet feed (calendar, events, Demand Heatmap, Request Fulfilment, AF Acqui, uploads, plans)
 *
 * The ad channel tabs (Meta, Google, TikTok, Pokkt and their AppsFlyer and Regions tabs) live in their own sheet now,
 * read by Ads.gs, which is deployed as a separate web app. This file no longer serves them.
 *
 * DATA TABS
 *   ?source=af_acqui   tab "AF Acqui" (Acquisition page), any row order. Filled by hand or by the page's CSV import (POST acq_import,
 *     which keeps the tab's columns, replaces the file's dates and sorts newest first). Columns are found by their headers:
 *     Date | Installs appsflyer | …signup_completed | …ride_requested (or booking_created) | …ride_completed | (anything else is ignored)
 *     Without recognisable headers the older order is used: A Date | B Installs | C signup_completed | D ride_completed | E booking_created.
 *   ?source=amp_req    four tabs for the Request Fulfilment page, all with columns A to F, one row per date, region, event and ride type:
 *     A Date | B Region | C Event (Ride requested / Ride completed) | D Ride type | E Events (or Unique users) | F Imported (when)
 *       "AMP Req"    daily events: every ride requested and ride completed (Amplitude "Totals", daily)
 *       "AMP uReqD"  daily unique users     (Amplitude "Uniques", daily)
 *       "AMP uReqW"  weekly unique users    (Amplitude "Uniques", weekly; Date = the first day of the week)
 *       "AMP uReqM"  monthly unique users   (Amplitude "Uniques", monthly; Date = the first day of the month)
 *     The unique-user tabs are kept apart because unique users don't add up: someone who requests on two days of a week is 2 in
 *     AMP uReqD but 1 in AMP uReqW. Filled by the app's CSV import (POST action amp_import with kind ev / uday / uweek / umonth).
 *     Every date in an imported file replaces all rows already in that tab for that date; dates not in the file are left alone.
 *     The script creates a tab and its header row the first time something is imported into it.
 *   ?source=map        tab "Map" (Demand Heatmap), columns A to F, one row per day, event and location (non-zero cells only):
 *     A Date | B Event (App opened / Ride requested) | C Latitude | D Longitude | E Unique users | F Imported (when)
 *     Filled by the heatmap's CSV import (POST action map_import) from the Amplitude chart
 *     "Daily Unique Users by Location: App Opened and Ride Requested" (events App opened and Ride requested).
 *     Ride requested and "(none)" locations have blank C and D.
 *     An import replaces only the rows of its own events on its own dates; every other row is kept.
 *   ?source=xmap       tab "xMap" (Demand Heatmap, Xpass Bookings), same columns as Map, event "Xpass booking".
 *     Filled by POST action xmap_import from the Amplitude chart "Xpass Booking Succeeded Locations". The app only sends the
 *     days that have at least one booking, so only those days are replaced.
 *
 * SETUP
 *   1. Open the sheet > Extensions > Apps Script, paste this file as Code.gs, save.
 *   2. Run testRun once and approve the permissions.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Copy the /exec URL into the app under Integrations.
 *   Content Calendar tab "Calendar" (columns A to M) is read with ?source=calendar and written with POST
 *     (action calendar_save / calendar_delete). The script creates the tab on first use:
 *     A ID | B Date | C Time | D Title | E Type | F Channel | G Reference URL | H Caption | I Notes | J Updated | K Cover URL | L Status | M Story
 *     Status = To do, Ready, Posted or Cancelled (blank counts as To do). Story = where it also goes up as a story: "Facebook, Instagram", "Facebook" or "Instagram" (blank = no story).
 *     Type = Image, Video or Carousel. Channel = any of Facebook, Instagram, TikTok, e.g. "Facebook, Instagram". You can also edit rows by hand.
 *   Calendar events tab "Events" (columns A to H) comes back with ?source=calendar (as "events") and is written with POST
 *     (action event_save / event_delete). These are dates not tied to a post, such as a product launch or the company anniversary.
 *     A ID | B Date | C End date | D Title | E Type | F Repeats | G Notes | H Updated
 *     Type is no longer used by the app (left blank). Repeats = "Yearly" or blank. End date is optional (multi-day events).
 *     Philippine holidays are built into the app, so they need no tab.
 *   Image and video uploads from the Content Calendar and the Ad Structure Editor (action calendar_upload; videos up to 35 MB) are saved in the Drive folder set by UPLOAD_FOLDER
 *   and shared as "anyone with the link can view", so the calendar can show them. The Reference URL / Cover URL cell then holds
 *   https://drive.google.com/uc?export=view&id=FILE_ID
 *   When such an image is removed from a post (× in the form) and no other post uses it, the app asks for it to be moved to the
 *   Drive trash on save (action calendar_trash). Only files in UPLOAD_FOLDER are ever trashed.
 *   Sign-in: the app's login screen asks for a username and password and sends them as "user:password" with every request.
 *   USER / PASSWORD below are the admin (full access, user management). The admin adds everyone else in the app
 *   (Settings > Users); those accounts are kept in the "Users" tab with hashed passwords, each with Edit or View access to the
 *   Content Calendar, Ad Structure and Asset Requests. See the accounts block below.
 *
 * After changing this file, use Deploy > Manage deployments > Edit > New version.
 * (The Calendar needs a re-authorization the first time: run testRun again and approve.)
 */

var SHEET_ID = "1i6OFzP9b07wlZ4hY-e7AvkS8XM4WeY7h_Sv_YBBz3jo";
var TABS = { calendar: "Calendar", events: "Events", acq: "AF Acqui", cohort: "AF Cohort", amp: "AMP Req", map: "Map", xmap: "xMap" };
// Request Fulfilment tabs by kind: daily events, and daily, weekly and monthly unique users
var AMP_TABS = { ev: "AMP Req", uday: "AMP uReqD", uweek: "AMP uReqW", umonth: "AMP uReqM" };
var USER = "neo";                 // sign-in username (not case-sensitive)
var PASSWORD = "_xpmkt@2026!";     // sign-in password (case-sensitive)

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

var UPLOAD_FOLDER = "1gVzOWrx4VPDRjv5lMCVNXSGuGklh4wtJ";
var PLAN_FOLDER = "1yg_K2B8DIWt_bL3GkLAQMwS2vINXTKzG";   // Drive folder that holds the Ad Structure Editor's saved plans (one .json file each) // Drive folder that receives images uploaded from the Content Calendar

function doGet(e) {
  try {
    var p = (e && e.parameter) || {}, me = who_(p.token);
    if (!me) return out_({ ok: false, error: "Incorrect username or password" });
    if (p.action === "ping") return out_({ ok: true, ping: true, me: me, app: appSettings_() }); // the login screen: who this is and what they may do
    if (p.source === "dpr") return out_(dprList_()); // Daily Performance Report sheet (Request Fulfilment, Supply)

    var ss = SpreadsheetApp.openById(SHEET_ID);
    if (p.source === "calendar") return calendarList_(ss);
    if (p.source === "af_acqui") return acqList_(ss);
    if (p.source === "af_cohort") return cohortList_(ss);
    if (p.source === "amp_req") return ampList_(ss);
    if (p.source === "map") return mapList_(ss, TABS.map, "map");
    if (p.source === "xmap") return mapList_(ss, TABS.xmap, "xmap");
    if (/^(meta|google|tiktok|pokkt|apple)(_af)?$/.test(p.source || "")) return out_({ ok: false, error: "Ad data moved to the Ads sheet. Add the Ads web app URL (Ads.gs) in Integrations." });
    return out_({ ok: false, error: "Unknown source: " + (p.source || "none") });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

/**
 * Writes from the Content Calendar. The app sends a text/plain JSON body (avoids a CORS preflight):
 *   { token, action: "calendar_save", post: { id, date, time, title, type, channels[], ref, caption, notes, status, stories[], cal, social } }
 *       cal = "pax" | "dax" | "com" (which calendar), social = link to the published post
 *   { token, action: "cal_colors", colors: { pax: "#rrggbb", dax, com } }   the calendars' fill colours, for everyone
 *   { token, action: "calendar_delete", id }
 *   { token, action: "calendar_bulk", del: [ids], save: [posts] }   deletes those posts, then saves the others (month import / Clear month)
 *   { token, action: "calendar_upload", name, mime, data }   data = base64 of an image; the reply has { ok, id, url }
 */
function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || "{}"), me = who_(b.token), a = String(b.action || "");
    if (!me) return out_({ ok: false, error: "Incorrect username or password" });
    /* what each account may do: the admin everything; others by their Edit / View access and the import lock */
    if (/^(calendar_save|calendar_delete|calendar_bulk|event_save|event_delete|cal_colors)$/.test(a) && !can_(me, "cal")) return out_({ ok: false, error: NO_EDIT });
    if (a === "cal_colors") { // Content Calendar: the fill colour of each calendar (PAX, DAX, COM), the same for everyone
      var cc = {}; ["pax", "dax", "com"].forEach(function (k) { var v = String((b.colors || {})[k] || "").trim(); if (/^#[0-9a-f]{6}$/i.test(v)) cc[k] = v.toLowerCase(); });
      setSetting_("cal_colors", JSON.stringify(cc)); settings_(true); return out_({ ok: true, colors: cc });
    }
    if (a === "calendar_upload" && !(can_(me, "cal") || can_(me, "ads") || can_(me, "assets"))) return out_({ ok: false, error: NO_EDIT });
    if (a === "calendar_trash" && !(can_(me, "cal") || can_(me, "ads"))) return out_({ ok: false, error: NO_EDIT });
    if (/^plan_(save|rename|delete)$/.test(a) && !can_(me, "ads")) return out_({ ok: false, error: NO_EDIT });
    if (/_import$/.test(a) && !importOk_(me)) return out_({ ok: false, error: NO_IMPORT });
    if (a === "acq_sources") return out_(importOk_(me) ? acqSources_(b) : { ok: false, error: NO_IMPORT }); // Acquisition: media source settings
    if (/^(user_|settings_save|plan_share)/.test(a) || a === "password_change") return out_(account_(me, b)); // Settings: users, own password, app switches
    if (a === "calendar_upload") return out_(calUpload_(b)); // no lock needed: it only adds a new file
    if (a === "calendar_trash") return out_(calTrash_(b.ids)); // no lock needed: it only touches Drive
    if (a === "drive_thumbs") return out_(driveThumbs_(b.ids)); // Ad Structure Editor PNG / PDF export: pictures of uploaded files
    if (/^plan_/.test(a)) return out_(plans_(b, me));        // Ad Structure Editor plans in PLAN_FOLDER
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var ss = SpreadsheetApp.openById(SHEET_ID);
      if (b.action === "acq_import") return out_(acqImport_(ss, b)); // Acquisition page: AppsFlyer CSV into AF Acqui
      if (b.action === "cohort_import") return out_(cohortImport_(ss, b)); // Acquisition page: AppsFlyer cohort CSV into AF Cohort
      if (b.action === "amp_import") return out_(ampImport_(ss, b)); // Request Fulfilment CSV import into AMP Req
      if (b.action === "map_import") return out_(mapImport_(ss, b, TABS.map, "App opened")); // Demand Heatmap: Ride Requests into Map
      if (b.action === "xmap_import") return out_(mapImport_(ss, b, TABS.xmap, "Xpass booking")); // Demand Heatmap: Xpass Bookings into xMap
      var sh = calSheet_(ss);
      if (b.action === "calendar_save") return out_(calSave_(sh, b.post || {}));
      if (b.action === "calendar_delete") return out_(calDelete_(sh, String(b.id || "")));
      if (b.action === "calendar_bulk") return out_(calBulk_(sh, b)); // month import (JSON) and Clear month
      if (b.action === "event_save") return out_(evSave_(evSheet_(ss), b.event || {}));
      if (b.action === "event_delete") return out_(evDelete_(evSheet_(ss), String(b.id || "")));
      return out_({ ok: false, error: "Unknown action" });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

/* ---------- Data: AF Acqui (Acquisition) ---------- */
/** AF Acqui columns are found by header: Media Source (optional), installs, signup_completed, booking_created (ride_requested in
 *  older tabs), ride_completed, Revenue and Potential Revenue (optional). Returns
 *    rows:  one per day, every media source added together (oldest first)
 *    src:   one per day and media source ("" = a row without a media source, e.g. imported before the breakdown existed)
 *    cfg:   the media source settings from the Settings tab (acq_sources): { "<source>": { t: "paid" | "organic", link: "meta_af" | … } } */
function acqCols_(h) {
  function col(res) { res = [].concat(res); for (var j = 0; j < res.length; j++) for (var i = 1; i < h.length; i++) if (res[j].test(h[i])) return i; return -1; }
  var pr = col([/potential/, /revenue.*(booking|request)|(booking|request).*revenue/]);
  var rv = -1; for (var i = 1; i < h.length; i++) if (/revenue/.test(h[i]) && i !== pr) { rv = i; break; }
  return { m: col([/media.?source/, /^(source|pid|channel)$/]), i: col([/install/]), s: col([/sign.?up|registr/]), q: col([/booking.?created|ride.?requested/, /request|booking/]),
    r: col([/ride.?completed/, /^(first )?rides?$|completed? rides?/]), v: rv, p: pr };
}
function acqList_(ss) {
  var sh = ss.getSheetByName(TABS.acq);
  if (!sh) return out_({ ok: false, error: "Tab not found: " + TABS.acq });
  var tz = ss.getSpreadsheetTimeZone(), last = sh.getLastRow(), w = sh.getLastColumn(), by = {}, bs = {}, cfg = {};
  try { cfg = JSON.parse(settings_().acq_sources || "{}") || {}; } catch (e) { cfg = {}; }
  if (last < 1 || w < 1) return out_({ ok: true, source: "af_acqui", v: 2, updated: new Date().toISOString(), count: 0, rows: [], src: [], cfg: cfg });
  var vals = sh.getRange(1, 1, last, w).getValues(), h = vals[0].map(function (x) { return String(x == null ? "" : x).toLowerCase(); });
  var named = !toDay_(vals[0][0], tz) && h.some(function (x) { return /install/.test(x); });
  var D = { m: -1, i: 1, s: 2, r: 3, q: 4, v: -1, p: -1 }, C = named ? acqCols_(h) : D;
  if (named) ["i", "s", "r", "q"].forEach(function (k) { // a column the header does not name keeps its old A to E place, unless another field took that place
    var used = Object.keys(C).some(function (o) { return C[o] === D[k]; });
    if (C[k] < 0 && !used) C[k] = D[k];
  });
  function v(r, i) { return i >= 0 && i < r.length ? num_(r[i]) : 0; }
  vals.forEach(function (r) {
    var day = toDay_(r[0], tz); if (!day) return; // header or blank
    var m = C.m >= 0 ? String(r[C.m] == null ? "" : r[C.m]).trim() : "";
    var o = by[day] || (by[day] = { day: day, installs: 0, signups: 0, rides: 0, bookings: 0, rev: 0, prev: 0 });
    var x = bs[day + "\u0001" + m] || (bs[day + "\u0001" + m] = { day: day, src: m, installs: 0, signups: 0, rides: 0, bookings: 0, rev: 0, prev: 0 });
    [o, x].forEach(function (t) { t.installs += v(r, C.i); t.signups += v(r, C.s); t.rides += v(r, C.r); t.bookings += v(r, C.q); t.rev += v(r, C.v); t.prev += v(r, C.p); });
  });
  var rows = Object.keys(by).sort().map(function (k) { return by[k]; });
  var src = Object.keys(bs).sort().map(function (k) { return bs[k]; });
  return out_({ ok: true, source: "af_acqui", v: 2, updated: new Date().toISOString(), count: rows.length, rows: rows, src: src, cfg: cfg, hasRev: C.v >= 0, hasPot: C.p >= 0 });
}

/**
 * CSV import from the Acquisition page: { token, action: "acq_import", dates: [...],
 *   rows: [[date, mediaSource, installs, signups, bookings, rides, revenue, potentialRevenue], …] }
 * (bookings = booking_created, rides = ride_completed; "" = blank). Older pages send [date, installs, signups, bookings, rides].
 * The tab keeps its own header and column order; a field it has no column for gets one added at the end. Every row on the
 * file's dates is replaced (all media sources; with scope "src" only the file's media sources), every other row is kept, and the tab is rewritten newest date first.
 */
var ACQ_HEAD = { m: "Media Source", i: "Installs appsflyer", s: "Unique users ltv days cumulative appsflyer signup_completed",
  q: "Unique users ltv days cumulative appsflyer booking_created", r: "Unique users ltv days cumulative appsflyer ride_completed",
  v: "Revenue", p: "Potential Revenue" };
function acqImport_(ss, b) {
  var dates = datesOf_(b.dates); if (!dates) return { ok: false, error: "The file has no dates to import." };
  var sh = ss.getSheetByName(TABS.acq), made = !sh; if (!sh) sh = ss.insertSheet(TABS.acq);
  var tz = ss.getSpreadsheetTimeZone(), last = sh.getLastRow(), w = sh.getLastColumn();
  var vals = last >= 1 && w >= 1 ? sh.getRange(1, 1, last, w).getValues() : [];
  var hasHead = vals.length && !toDay_(vals[0][0], tz);
  var head = hasHead ? vals[0].map(function (x) { return String(x == null ? "" : x); }) : ["Date", ACQ_HEAD.m, ACQ_HEAD.i, ACQ_HEAD.s, ACQ_HEAD.r, ACQ_HEAD.q, ACQ_HEAD.v, ACQ_HEAD.p];
  var body = hasHead ? vals.slice(1) : vals;
  if (!hasHead && vals.length && (vals[0] || []).length === 5) { head = ["Date", ACQ_HEAD.i, ACQ_HEAD.s, ACQ_HEAD.r, ACQ_HEAD.q]; } // old unnamed A to E layout
  var C = acqCols_(head.map(function (x) { return x.toLowerCase(); }));
  var wide = (b.rows || []).some(function (r) { return r && r.length >= 8; }), F = wide ? ["m", "i", "s", "q", "r", "v", "p"] : ["i", "s", "q", "r"];
  F.forEach(function (k) { if (C[k] < 0) { C[k] = head.length; head.push(ACQ_HEAD[k]); } });
  var W = head.length, keep = [], hit = {}, removed = 0, onlySrc = null;
  if (wide && b.scope === "src") { onlySrc = {}; (b.rows || []).forEach(function (r) { onlySrc[String(r[1] == null ? "" : r[1]).trim()] = 1; }); } // replace only the file's media sources
  body.forEach(function (r) {
    var d = toDay_(r[0], tz); if (!d) return; // blank rows are tidied away
    var ms = C.m >= 0 && C.m < r.length ? String(r[C.m] == null ? "" : r[C.m]).trim() : "";
    if (dates.has[d] && (!onlySrc || onlySrc[ms])) { removed++; hit[d] = 1; return; }
    var o = []; for (var i = 0; i < W; i++) o.push(i < r.length ? r[i] : ""); o[0] = d; keep.push(o);
  });
  var add = [];
  (b.rows || []).forEach(function (r) {
    var d = String((r && r[0]) || ""); if (!dates.has[d]) return;
    var o = []; for (var i = 0; i < W; i++) o.push(""); o[0] = d;
    (wide ? [["m", 1], ["i", 2], ["s", 3], ["q", 4], ["r", 5], ["v", 6], ["p", 7]] : [["i", 1], ["s", 2], ["q", 3], ["r", 4]]).forEach(function (p) {
      var v = r[p[1]]; o[C[p[0]]] = p[0] === "m" ? String(v == null ? "" : v).trim() : v === "" || v == null ? "" : num_(v);
    });
    add.push(o);
  });
  var mc = C.m;
  var all = keep.concat(add).sort(function (x, y) { // newest first, then media source A to Z
    if (x[0] !== y[0]) return x[0] < y[0] ? 1 : -1;
    var a = mc >= 0 ? String(x[mc]) : "", z = mc >= 0 ? String(y[mc]) : ""; return a < z ? -1 : a > z ? 1 : 0;
  });
  sh.clearContents();
  sh.getRange(1, 1, 1, W).setValues([head]).setFontWeight("bold"); sh.setFrozenRows(1);
  if (all.length) {
    if (sh.getMaxRows() < all.length + 1) sh.insertRowsAfter(sh.getMaxRows(), all.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, all.length, 1).setNumberFormat("@");
    sh.getRange(2, 1, all.length, W).setValues(all);
  }
  var replaced = Object.keys(hit).length;
  return { ok: true, tab: TABS.acq, created: made, dates: dates.n, replacedDates: replaced, newDates: dates.n - replaced, removed: removed, added: add.length, total: all.length };
}
/* ---------- Data: Daily Performance Report (Request Fulfilment, Supply) ----------
 * A separate Google Sheet that another account updates every 07:00 PHT. This script only reads it, so view access is enough.
 * Its ID is REPORT_SHEET below; the admin can point to another sheet in Integrations (Settings tab, key report_sheet). Tabs are found by name and columns by header:
 *   Data_Orders  Date | Area | Service | Booking requests | Unique Passengers | Completed trips | Cancelled trips |
 *                Cancelled: no Driver matched | Cancelled: Driver | Cancelled: Passenger after match | Cancelled: other after match
 *   Data_Pax     Date | All areas | Metro Manila | Bataan | Pampanga | Other areas   (distinct Passengers per day)
 *   Supply       two header rows: Car Drivers… / Moto Taxi Drivers… over Online Drivers, Median hours online, …
 * Returns compact rows: orders [day, area, svc, req, pax, comp, canc, noDrv, drv, paxAfter, other],
 * pax [day, all, metro, bataan, pampanga, other], supply [{ day, car: {...}, moto: {...} }]. */
function dprHead_(vals) { for (var i = 0; i < Math.min(vals.length, 15); i++) if (String(vals[i][0]).trim().toLowerCase() === "date") return i; return -1; }
function dprTab_(rs, name) {
  var sh = rs.getSheetByName(name); if (sh) return sh;
  var l = rs.getSheets(); for (var i = 0; i < l.length; i++) if (l[i].getName().toLowerCase().replace(/[\s_]/g, "") === name.toLowerCase().replace(/[\s_]/g, "")) return l[i];
  return null;
}
var REPORT_SHEET = "15XMX2hlAeuHQifHRFO6WqRnYadg-TLHwfxLkwv_UIvs"; // the Daily Performance Report (updated 07:00 PHT by another account; read only)
function dprList_() {
  var id = String(settings_().report_sheet || REPORT_SHEET);
  if (!id) return { ok: false, source: "dpr", error: "Add the Daily Performance Report sheet link in Integrations (admin)." };
  var rs; try { rs = SpreadsheetApp.openById(id); } catch (e) { return { ok: false, source: "dpr", error: "Can't open the Daily Performance Report sheet. The account running Code.gs needs at least view access." }; }
  var tz = rs.getSpreadsheetTimeZone(), out = { ok: true, source: "dpr", v: 1, updated: new Date().toISOString(), orders: [], pax: [], supply: [], missing: [] };
  function num(v) { if (v === "" || v == null) return null; var n = Number(v); return isFinite(n) ? n : null; }
  function grab(name) { var sh = dprTab_(rs, name); if (!sh || sh.getLastRow() < 2) { out.missing.push(name); return null; } return sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues(); }
  var AREA = function (s) { s = String(s).toLowerCase(); return /metro/.test(s) ? "metro" : /bataan/.test(s) ? "bataan" : /pampanga/.test(s) ? "pampanga" : "other"; };
  var SVC = function (s) { s = String(s).toLowerCase(); return /moto/.test(s) ? "moto" : /^car|car \(/.test(s) ? "car" : "other"; };
  var o = grab("Data_Orders");
  if (o) {
    var hi = dprHead_(o), h = (o[hi] || []).map(function (x) { return String(x).trim().toLowerCase(); });
    function c(re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) return i; return -1; }
    var C = [c(/^area/), c(/^service/), c(/booking requests|^requests/), c(/unique passengers/), c(/^completed/), c(/^cancelled trips/), c(/no driver/), c(/cancelled: driver|due to driver/), c(/passenger after match|pax after match/), c(/other after match/)];
    o.slice(hi + 1).forEach(function (r) {
      var d = toDay_(r[0], tz); if (!d || C[0] < 0) return;
      out.orders.push([d, AREA(r[C[0]]), SVC(r[C[1]])].concat(C.slice(2).map(function (k) { return k < 0 ? null : num(r[k]); })));
    });
  }
  var x = grab("Data_Pax");
  if (x) {
    var hx = dprHead_(x), hh = (x[hx] || []).map(function (v) { return String(v).trim().toLowerCase(); });
    var P = [/^all/, /metro/, /bataan/, /pampanga/, /other/].map(function (re) { for (var i = 1; i < hh.length; i++) if (re.test(hh[i])) return i; return -1; });
    x.slice(hx + 1).forEach(function (r) { var d = toDay_(r[0], tz); if (d) out.pax.push([d].concat(P.map(function (k) { return k < 0 ? null : num(r[k]); }))); });
  }
  var s = grab("Supply");
  if (s) {
    var hs = dprHead_(s), top = s[hs - 1] || [], hd = (s[hs] || []).map(function (v) { return String(v).trim().toLowerCase(); }), grp = "", G = [];
    var KEY = [[/^online drivers/, "on"], [/median hours/, "hrs"], [/matching pool/, "pool"], [/drivers offered/, "offd"], [/offers sent/, "sent"], [/drivers who accepted/, "accd"], [/offers accepted/, "acc"], [/offers rejected/, "rej"], [/offers ignored/, "ign"]];
    for (var i = 1; i < hd.length; i++) {
      var t = String(top[i] || "").toLowerCase(); if (t) grp = /moto/.test(t) ? "moto" : /car/.test(t) ? "car" : "";
      var k = ""; KEY.forEach(function (q) { if (!k && q[0].test(hd[i])) k = q[1]; });
      if (grp && k) G.push([i, grp, k]);
    }
    s.slice(hs + 1).forEach(function (r) {
      var d = toDay_(r[0], tz); if (!d) return; var row = { day: d, car: {}, moto: {} }, any = 0;
      G.forEach(function (g) { var v = num(r[g[0]]); if (v != null) { row[g[1]][g[2]] = v; any = 1; } });
      if (any) out.supply.push(row);
    });
  }
  var last = ""; out.orders.forEach(function (r) { if (r[0] > last) last = r[0]; }); out.latest = last;
  return out;
}

/* ---------- Data: AF Cohort (Acquisition cohort chart) ---------- */
/** AF Cohort: Date (install day) | Event (booking_created / ride_completed) | Media Source | Installs | Day 0 | Day 1 | …
 *  one row per date, event and media source ("" = an export without media sources). Day N = unique users with that event
 *  N days after installing (AppsFlyer "on-period"). Columns are found by header, so the older layout without Media Source still reads.
 *  Returns { rows: [{ day, ev, src, inst, d: [...] }] }. */
function cohortCols_(head) {
  var h = head.map(function (x) { return String(x).trim().toLowerCase(); }), c = { ev: h.indexOf("event"), src: -1, inst: h.indexOf("installs"), d: [] };
  h.forEach(function (x, i) { var m = x.match(/^day\s*(\d+)$/); if (m) c.d[+m[1]] = i; if (/media.?source/.test(x)) c.src = i; });
  if (c.ev < 0) c.ev = 1; if (c.inst < 0) c.inst = 2;
  return c;
}
function cohortList_(ss) {
  var sh = ss.getSheetByName(TABS.cohort), tz = ss.getSpreadsheetTimeZone();
  if (!sh || sh.getLastRow() < 2) return out_({ ok: true, source: "af_cohort", v: 2, updated: new Date().toISOString(), rows: [] });
  var vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues(), C = cohortCols_(vals[0]), rows = [];
  vals.slice(1).forEach(function (r) {
    var day = toDay_(r[0], tz); if (!day) return;
    var d = []; for (var n = 0; n < C.d.length; n++) d.push(C.d[n] == null || r[C.d[n]] === "" ? null : num_(r[C.d[n]]));
    rows.push({ day: day, ev: /ride/i.test(String(r[C.ev])) ? "ride" : "booking", src: C.src >= 0 ? String(r[C.src] == null ? "" : r[C.src]).trim() : "", inst: num_(r[C.inst]), d: d });
  });
  return out_({ ok: true, source: "af_cohort", v: 2, updated: new Date().toISOString(), rows: rows });
}
/** { token, action: "cohort_import", ev: "booking" | "ride", rows: [[date, mediaSource, installs, day0, day1, …], …] }
 *  Every row for the file's dates and that event is replaced (all media sources); everything else is kept. The tab is rewritten
 *  in the current layout, newest date first. */
function cohortImport_(ss, b) {
  var ev = b.ev === "ride" ? "ride_completed" : "booking_created", rows = b.rows || [];
  var dates = datesOf_(rows.map(function (r) { return r && r[0]; })); if (!dates) return { ok: false, error: "The file has no dates to import." };
  var sh = ss.getSheetByName(TABS.cohort), made = !sh; if (!sh) sh = ss.insertSheet(TABS.cohort);
  var tz = ss.getSpreadsheetTimeZone(), last = sh.getLastRow(), w = sh.getLastColumn();
  var vals = last >= 1 && w >= 1 ? sh.getRange(1, 1, last, w).getValues() : [], C = vals.length ? cohortCols_(vals[0]) : { ev: 1, src: -1, inst: 2, d: [] };
  var nd = C.d.length; rows.forEach(function (r) { nd = Math.max(nd, (r || []).length - 3); });
  var head = ["Date", "Event", "Media Source", "Installs"]; for (var k = 0; k < nd; k++) head.push("Day " + k);
  var keep = [], removed = 0;
  vals.slice(1).forEach(function (r) {
    var d = toDay_(r[0], tz); if (!d) return;
    if (dates.has[d] && String(r[C.ev]) === ev) { removed++; return; }
    var o = [d, r[C.ev], C.src >= 0 ? r[C.src] : "", r[C.inst]]; for (var i = 0; i < nd; i++) o.push(C.d[i] == null ? "" : r[C.d[i]]); keep.push(o);
  });
  var add = rows.filter(function (r) { return r && dates.has[String(r[0])]; }).map(function (r) {
    var o = [String(r[0]), ev, String(r[1] == null ? "" : r[1]).trim(), r[2] === "" || r[2] == null ? "" : num_(r[2])];
    for (var i = 0; i < nd; i++) { var v = r[3 + i]; o.push(v === "" || v == null ? "" : num_(v)); } return o;
  });
  var all = keep.concat(add).sort(function (x, y) { return x[0] !== y[0] ? (x[0] < y[0] ? 1 : -1) : String(x[1]) !== String(y[1]) ? (String(x[1]) < String(y[1]) ? -1 : 1) : String(x[2]) < String(y[2]) ? -1 : 1; });
  sh.clearContents();
  if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold"); sh.setFrozenRows(1);
  if (all.length) {
    if (sh.getMaxRows() < all.length + 1) sh.insertRowsAfter(sh.getMaxRows(), all.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, all.length, 1).setNumberFormat("@");
    sh.getRange(2, 1, all.length, head.length).setValues(all);
  }
  return { ok: true, tab: TABS.cohort, created: made, ev: ev, dates: dates.n, removed: removed, added: add.length, total: all.length };
}
/** Acquisition media source settings (paid / organic, and which ad channel's AppsFlyer tab stands in for it), shared by everyone. */
function acqSources_(b) {
  var src = b.sources || {}, out = {};
  Object.keys(src).slice(0, 500).forEach(function (k) {
    var x = src[k] || {}, key = String(k).trim().slice(0, 120); if (!key) return;
    out[key] = { t: x.t === "organic" ? "organic" : "paid", link: /^[a-z_]{0,30}$/.test(String(x.link || "")) ? String(x.link || "") : "" };
  });
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { setSetting_("acq_sources", JSON.stringify(out)); settings_(true); } finally { lock.releaseLock(); }
  return { ok: true, cfg: out };
}

/* ---------- Data: AMP Req tabs (Request Fulfilment) ---------- */
var AMP_HEAD = ["Date", "Region", "Event", "Ride type", "Unique users", "Imported"];
function ampHead_(kind) { var h = AMP_HEAD.slice(); if (kind === "ev") h[4] = "Events"; return h; }

/** The tab of one kind (ev, uday, uweek, umonth). Created with its header row when `make` is set; otherwise null when missing. */
function ampSheet_(ss, kind, make) {
  var name = AMP_TABS[kind] || AMP_TABS.ev, sh = ss.getSheetByName(name), w = AMP_HEAD.length;
  if (!sh) { if (!make) return null; sh = ss.insertSheet(name); }
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  var a1 = sh.getRange(1, 1).getValue();
  if (!toDay_(a1, ss.getSpreadsheetTimeZone()) && (String(a1).trim() !== AMP_HEAD[0] || make)) { // header written (or relabelled on import)
    sh.getRange(1, 1, 1, w).setValues([ampHead_(kind)]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function ampEvent_(v) { var s = String(v || ""); return /request/i.test(s) ? "requested" : /complet/i.test(s) ? "completed" : s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

/** Every AMP Req tab as compact arrays [date, area, region, event, rideType, value], sorted by date, keyed by kind. */
function ampList_(ss) {
  var tz = ss.getSpreadsheetTimeZone(), out = {}, imported = {}, n = 0;
  Object.keys(AMP_TABS).forEach(function (kind) {
    var sh = ampSheet_(ss, kind, false), rows = [], imp = "";
    out[kind] = rows; if (!sh) return;
    var last = sh.getLastRow();
    if (last >= 2) sh.getRange(2, 1, last - 1, AMP_HEAD.length).getValues().forEach(function (r) {
      var day = toDay_(r[0], tz); if (!day) return;
      var region = String(r[1] || "").trim() || "Metro Manila";
      rows.push([day, areaNorm_(region), region, ampEvent_(r[2]), String(r[3] || "").trim() || "(none)", num_(r[4])]);
      var t = r[5] instanceof Date ? r[5].toISOString() : String(r[5] || ""); if (t > imp) imp = t;
    });
    rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    imported[kind] = imp; n += rows.length;
  });
  return out_({ ok: true, source: "amp_req", v: 3, updated: new Date().toISOString(), imported: imported, tabs: AMP_TABS,
    cols: ["date", "area", "region", "event", "type", "value"], count: n, rows: out });
}

/**
 * CSV import from the Request Fulfilment page:
 *   { token, action: "amp_import", kind: "ev" | "uday" | "uweek" | "umonth", dates: ["yyyy-mm-dd", …], rows: [[date, region, event, rideType, value], …] }
 * Weekly and monthly dates are the first day of the week / month, as Amplitude labels them.
 * Every date listed in `dates` is cleared from that kind's tab first, then the file's rows for those dates are written,
 * so re-importing a date always leaves exactly what the newest file says (even a period that is now all zeros).
 */
function ampImport_(ss, b) {
  if (!AMP_TABS.hasOwnProperty(b.kind)) return { ok: false, error: "Redeploy needed: the app sent an unknown tab kind (" + b.kind + ")." };
  var kind = b.kind;
  var dates = datesOf_(b.dates); if (!dates) return { ok: false, error: "The file has no dates to import." };
  var now = new Date().toISOString(), add = [];
  (b.rows || []).forEach(function (r) {
    var d = String((r && r[0]) || ""); if (!dates.has[d]) return;
    add.push([d, String(r[1] || "").trim() || "Metro Manila", String(r[2] || "").trim(), String(r[3] || "").trim() || "(none)", num_(r[4]), now]);
  });
  var res = replaceDates_(ampSheet_(ss, kind, true), ss.getSpreadsheetTimeZone(), AMP_HEAD.length, dates, add);
  res.kind = kind; res.tab = AMP_TABS[kind];
  return res;
}

/* ---------- Data: Map (Demand Heatmap, daily locations) ---------- */
var MAP_HEAD = ["Date", "Event", "Latitude", "Longitude", "Unique users", "Imported"];

function mapSheet_(ss, name) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name), w = MAP_HEAD.length;
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  var a1 = sh.getRange(1, 1).getValue();
  if (!toDay_(a1, ss.getSpreadsheetTimeZone()) && String(a1).trim() !== MAP_HEAD[0]) {
    sh.getRange(1, 1, 1, w).setValues([MAP_HEAD]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function slug_(v) { return String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function coord_(v) { if (v === "" || v == null) return null; var n = Number(v); return isFinite(n) ? n : null; }

/** Map / xMap rows as compact arrays: [day, event, lat, lng, users]. lat and lng are null for rows without a location. */
function mapList_(ss, name, src) {
  var sh = mapSheet_(ss, name), tz = ss.getSpreadsheetTimeZone(), last = sh.getLastRow(), rows = [], imp = "";
  if (last >= 2) sh.getRange(2, 1, last - 1, MAP_HEAD.length).getValues().forEach(function (r) {
    var day = toDay_(r[0], tz); if (!day) return;
    rows.push([day, slug_(r[1]) || "app-opened", coord_(r[2]), coord_(r[3]), num_(r[4])]);
    var t = r[5] instanceof Date ? r[5].toISOString() : String(r[5] || ""); if (t > imp) imp = t;
  });
  rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  return out_({ ok: true, source: src, updated: new Date().toISOString(), imported: imp, cols: ["day", "event", "lat", "lng", "users"], count: rows.length, rows: rows });
}

/** CSV import from the Demand Heatmap: { token, action: "map_import" | "xmap_import", scope: {event: [dates]}, rows: [[date, event, lat, lng, users], ...] }
 *  Only non-zero cells are sent. The scoped event + date rows are cleared first, then the file's rows for them are written. */
function mapImport_(ss, b, name, defEv) {
  // scope = { "App opened": [dates], "Ride requested": [dates], "Xpass booking": [dates] }: only those event + date rows are replaced,
  // so an Xpass import never touches Ride Requests rows and the other way round. (Older callers send plain `dates` = every event.)
  var sc = {}, all = {}, n = 0;
  if (b.scope && typeof b.scope === "object") Object.keys(b.scope).forEach(function (e) {
    var ds = datesOf_(b.scope[e]); if (!ds) return; sc[slug_(e)] = ds.has; Object.keys(ds.has).forEach(function (d) { if (!all[d]) { all[d] = 1; n++; } });
  });
  else { var ds0 = datesOf_(b.dates); if (ds0) { sc["*"] = ds0.has; all = ds0.has; n = ds0.n; } }
  if (!n) return { ok: false, error: "The file has no dates to import." };
  function inScope(ev, d) { var h = sc["*"] || sc[slug_(ev)]; return !!(h && h[d]); }
  var now = new Date().toISOString(), add = [];
  (b.rows || []).forEach(function (r) {
    var d = String((r && r[0]) || ""), ev = String((r && r[1]) || "").trim() || defEv; if (!inScope(ev, d)) return;
    var la = coord_(r[2]), ln = coord_(r[3]);
    add.push([d, ev, la == null ? "" : la, ln == null ? "" : ln, num_(r[4]), now]);
  });
  return replaceDates_(mapSheet_(ss, name), ss.getSpreadsheetTimeZone(), MAP_HEAD.length, { has: all, n: n }, add, function (r, d) { return inScope(r[1], d); });
}

/* ---------- shared by the date-keyed data tabs ---------- */
function datesOf_(list) {
  var has = {}, n = 0;
  (list || []).forEach(function (d) { d = String(d || ""); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !has[d]) { has[d] = 1; n++; } });
  return n ? { has: has, n: n } : null;
}
/** Rewrites a tab whose column A is a date: rows for any date in `dates` are dropped and replaced by `add`,
 *  every other row is kept. The result is sorted (date first) and written back in one go. */
function replaceDates_(sh, tz, w, dates, add, hits) { // hits(row, date): optional, narrows which rows on those dates are replaced
  var last = sh.getLastRow(), keep = [], hit = {}, removed = 0;
  if (last >= 2) sh.getRange(2, 1, last - 1, w).getValues().forEach(function (r) {
    var d = toDay_(r[0], tz); if (!d) return;            // blank or broken rows are tidied away
    if (dates.has[d] && (!hits || hits(r, d))) { removed++; hit[d] = 1; return; } // replaced by the file
    r[0] = d; keep.push(r);
  });
  var all = keep.concat(add);
  function key(r) { return r.slice(0, w - 2).join("|"); }
  all.sort(function (a, c) { var x = key(a), y = key(c); return x < y ? -1 : x > y ? 1 : 0; });
  if (last >= 2) sh.getRange(2, 1, last - 1, w).clearContent();
  if (all.length) {
    if (sh.getMaxRows() < all.length + 1) sh.insertRowsAfter(sh.getMaxRows(), all.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, all.length, 1).setNumberFormat("@"); // dates stay as typed text (yyyy-mm-dd)
    sh.getRange(2, 1, all.length, w).setValues(all);
  }
  var replaced = Object.keys(hit).length;
  return { ok: true, dates: dates.n, replacedDates: replaced, newDates: dates.n - replaced, removed: removed, added: add.length, total: all.length };
}

var CAL_HEAD = ["ID", "Date", "Time", "Title", "Type", "Channel", "Reference URL", "Caption", "Notes", "Updated", "Cover URL", "Status", "Story", "Calendar", "Social URL"];
/** Calendar column: PAX (passengers, every older post), DAX (drivers) or COM (community). */
function calNorm_(v) { var s = String(v == null ? "" : v).toLowerCase(); return /dax|driver/.test(s) ? "dax" : /com/.test(s) ? "com" : "pax"; }
/** Status as typed (the Asset Requests statuses: Doing, For Posting…); only the old built-in values are turned into their keys. */
function statusOut_(v) { var s = String(v == null ? "" : v).trim(); return /^(to ?do|ready|cancell?ed)?$/i.test(s) ? statusNorm_(s) : s; }

/** The Calendar tab. Created with a header row on first use. */
function calSheet_(ss) {
  var sh = ss.getSheetByName(TABS.calendar);
  if (!sh) {
    sh = ss.insertSheet(TABS.calendar);
    sh.getRange(1, 1, 1, CAL_HEAD.length).setValues([CAL_HEAD]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, CAL_HEAD.length).setNumberFormat("@"); // keep dates, times and captions as typed
    sh.setColumnWidths(1, 1, 90); sh.setColumnWidths(4, 1, 220); sh.setColumnWidths(7, 3, 260);
  } else if (String(sh.getRange(1, CAL_HEAD.length).getValue()).trim() !== CAL_HEAD[CAL_HEAD.length - 1]) { // tab made before the Cover URL or Status column existed
    if (sh.getMaxColumns() < CAL_HEAD.length) sh.insertColumnsAfter(sh.getMaxColumns(), CAL_HEAD.length - sh.getMaxColumns());
    var hd = sh.getRange(1, 1, 1, CAL_HEAD.length).getValues()[0];
    for (var i = 0; i < CAL_HEAD.length; i++) if (String(hd[i]).trim() === "") { // only fills in missing headers
      sh.getRange(1, i + 1).setValue(CAL_HEAD[i]).setFontWeight("bold");
      if (sh.getMaxRows() > 1) sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat("@");
    }
  }
  return sh;
}

function calendarList_(ss) {
  var sh = calSheet_(ss), tz = ss.getSpreadsheetTimeZone(), last = sh.getLastRow(), posts = [];
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, CAL_HEAD.length).getValues(), fill = [], dirty = false;
    vals.forEach(function (r, i) {
      var day = toDay_(r[1], tz);
      var id = String(r[0] == null ? "" : r[0]).trim();
      if (!day) { fill.push([r[0]]); return; } // blank or unfinished row
      if (!id) { id = newId_(); dirty = true; }  // row typed by hand: give it an ID so the app can edit it
      fill.push([id]);
      posts.push({
        id: id, date: day, time: timeNorm_(r[2], tz), title: String(r[3] || "").trim(),
        type: typeNorm_(r[4]), channels: chNorm_(r[5]),
        ref: String(r[6] || "").trim(), caption: String(r[7] || ""), notes: String(r[8] || ""), cover: String(r[10] || "").trim(), status: statusOut_(r[11]), stories: storyNorm_(r[12]),
        cal: calNorm_(r[13]), social: String(r[14] || "").trim()
      });
    });
    if (dirty) sh.getRange(2, 1, fill.length, 1).setValues(fill);
  }
  posts.sort(function (a, b) { return (a.date + " " + (a.time || "99:99")).localeCompare(b.date + " " + (b.time || "99:99")); });
  var colors = {}; try { colors = JSON.parse(settings_().cal_colors || "{}") || {}; } catch (e) { colors = {}; }
  return out_({ ok: true, source: "calendar", updated: new Date().toISOString(), count: posts.length, posts: posts, events: eventsList_(ss, tz), calColors: colors });
}

/* ---------- Calendar events (not tied to a post) ---------- */
var EV_HEAD = ["ID", "Date", "End date", "Title", "Type", "Repeats", "Notes", "Updated"];

function evSheet_(ss) {
  var sh = ss.getSheetByName(TABS.events);
  if (!sh) {
    sh = ss.insertSheet(TABS.events);
    sh.getRange(1, 1, 1, EV_HEAD.length).setValues([EV_HEAD]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, EV_HEAD.length).setNumberFormat("@");
    sh.setColumnWidths(1, 1, 90); sh.setColumnWidths(4, 1, 240); sh.setColumnWidths(7, 1, 300);
  }
  return sh;
}

function eventsList_(ss, tz) {
  var sh = evSheet_(ss), last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  var vals = sh.getRange(2, 1, last - 1, EV_HEAD.length).getValues(), fill = [], dirty = false;
  vals.forEach(function (r) {
    var day = toDay_(r[1], tz), id = String(r[0] == null ? "" : r[0]).trim();
    if (!day) { fill.push([r[0]]); return; }
    if (!id) { id = "e" + newId_().slice(1); dirty = true; }
    fill.push([id]);
    var end = toDay_(r[2], tz);
    out.push({
      id: id, date: day, end: end && end > day ? end : "", title: String(r[3] || "").trim(),
      yearly: /year|annual|yes|true/i.test(String(r[5] || "")), notes: String(r[6] || "")
    });
  });
  if (dirty) sh.getRange(2, 1, fill.length, 1).setValues(fill);
  out.sort(function (a, b) { return a.date.localeCompare(b.date); });
  return out;
}

function evSave_(sh, e) {
  var id = String(e.id || "").trim() || "e" + newId_().slice(1);
  var day = /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || "")) ? e.date : null;
  if (!day) return { ok: false, error: "Date is required (yyyy-mm-dd)" };
  var end = /^\d{4}-\d{2}-\d{2}$/.test(String(e.end || "")) && e.end > day ? e.end : "";
  var row = [id, day, end, String(e.title || "").trim() || "Untitled event", "", e.yearly ? "Yearly" : "", String(e.notes || ""), new Date().toISOString()];
  var at = calFind_(sh, id);
  if (!at) at = Math.max(sh.getLastRow(), 1) + 1;
  var rng = sh.getRange(at, 1, 1, EV_HEAD.length);
  rng.setNumberFormat("@");
  rng.setValues([row]);
  return { ok: true, id: id };
}

function evDelete_(sh, id) {
  var at = id ? calFind_(sh, id) : 0;
  if (at) sh.deleteRow(at);
  return { ok: true, deleted: !!at };
}

/** Several posts at once: rows in del are removed (bottom up, so row numbers stay right), then each post in save is written. */
function calBulk_(sh, b) {
  var del = {}, nd = 0; (b.del || []).forEach(function (x) { x = String(x || "").trim(); if (x) del[x] = 1; });
  var last = sh.getLastRow();
  if (last >= 2 && Object.keys(del).length) {
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = ids.length - 1; i >= 0; i--) if (del[String(ids[i][0]).trim()]) { sh.deleteRow(i + 2); nd++; }
  }
  var saved = [], bad = 0;
  (b.save || []).slice(0, 500).forEach(function (p) { var r = calSave_(sh, p || {}); if (r.ok) saved.push(r.id); else bad++; });
  return { ok: true, deleted: nd, saved: saved.length, ids: saved, skipped: bad };
}

function calSave_(sh, p) {
  var id = String(p.id || "").trim() || newId_();
  var day = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || "")) ? p.date : null;
  if (!day) return { ok: false, error: "Date is required (yyyy-mm-dd)" };
  var type = typeNorm_(p.type);
  var chs = chNorm_((p.channels || []).join(","));
  var row = [
    id, day, timeNorm_(p.time, "UTC"), String(p.title || ""), type.charAt(0).toUpperCase() + type.slice(1),
    chs.map(function (c) { return { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", linkedin: "LinkedIn" }[c]; }).join(", "),
    String(p.ref || ""), String(p.caption || ""), String(p.notes || ""), new Date().toISOString(),
    /^https?:\/\//i.test(String(p.cover || "").trim()) ? String(p.cover).trim() : "",
    String(p.status == null ? "" : p.status).trim().slice(0, 60), // the status name as picked (Asset Requests statuses)
    storyNorm_(Array.isArray(p.stories) ? p.stories.join(",") : p.story ? "yes" : "").map(function (c) { return { facebook: "Facebook", instagram: "Instagram" }[c]; }).join(", "),
    calNorm_(p.cal).toUpperCase(),
    /^https?:\/\//i.test(String(p.social || "").trim()) ? String(p.social).trim() : ""
  ];
  var at = calFind_(sh, id);
  if (!at) at = Math.max(sh.getLastRow(), 1) + 1;
  var rng = sh.getRange(at, 1, 1, CAL_HEAD.length);
  rng.setNumberFormat("@"); // text format first so a caption starting with "=" is never read as a formula
  rng.setValues([row]);
  return { ok: true, id: id };
}

/** Saves an image sent as base64 into the Drive folder and returns a link the calendar can display. */
function calUpload_(b) {
  var mime = String(b.mime || "").toLowerCase(), data = String(b.data || "");
  if (!data) return { ok: false, error: "No file data received" };
  var ext = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }[mime];
  if (!ext) return { ok: false, error: "Only JPG, PNG, GIF, WebP, AVIF images or MP4, MOV, WebM videos can be uploaded" };
  var bytes = Utilities.base64Decode(data), vid = /^video\//.test(mime);
  if (bytes.length > (vid ? 35 : 15) * 1024 * 1024) return { ok: false, error: vid ? "That video is over 35 MB. Upload it to the Drive folder yourself and paste its link." : "That image is over 15 MB" };
  var base = String(b.name || "image").replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "image";
  var name = Utilities.formatDate(new Date(), "UTC", "yyyyMMdd-HHmmss") + "-" + base + "." + ext;
  var folder;
  try { folder = DriveApp.getFolderById(UPLOAD_FOLDER); } catch (err) { return { ok: false, error: "Can't open the Drive folder. Check UPLOAD_FOLDER and that this account can edit it." }; }
  var f = folder.createFile(Utilities.newBlob(bytes, mime, name)), warn = "";
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (err) { warn = "Saved, but the file couldn't be shared by link (" + String((err && err.message) || err) + "). Share the folder as 'Anyone with the link' so the calendar can show it."; }
  return { ok: true, id: f.getId(), name: name, kind: vid ? "video" : "image", warn: warn,
    url: vid ? "https://drive.google.com/file/d/" + f.getId() + "/view" : "https://drive.google.com/uc?export=view&id=" + f.getId() };
}

/** Moves images that the calendar uploaded, and no post uses any more, to the Drive trash (restorable for 30 days).
 *  Only files inside UPLOAD_FOLDER are touched, whatever ids are sent. */
/** Small pictures of uploaded images and videos, as data: URLs, for the Ad Structure Editor's PNG and PDF exports
 *  (a browser can't draw pictures straight from Drive into an image). Only files inside UPLOAD_FOLDER are read. */
function driveThumbs_(ids) {
  var folder, out = {};
  try { folder = DriveApp.getFolderById(UPLOAD_FOLDER); } catch (err) { return { ok: false, error: "Can't open the Drive folder." }; }
  var fid = folder.getId();
  (ids || []).slice(0, 60).forEach(function (id) {
    id = String(id || ""); if (!/^[\w-]{10,}$/.test(id)) return;
    try {
      var f = DriveApp.getFileById(id), ps = f.getParents(), inside = false, bl = null;
      while (ps.hasNext()) if (ps.next().getId() === fid) inside = true;
      if (!inside) return;
      try { bl = f.getThumbnail(); } catch (e) {}
      if (!bl && /^image\//.test(f.getMimeType()) && f.getSize() < 3e6) bl = f.getBlob();
      if (bl) out[id] = "data:" + (bl.getContentType() || "image/png") + ";base64," + Utilities.base64Encode(bl.getBytes());
    } catch (e) {} // gone or not readable: the export shows a placeholder tile
  });
  return { ok: true, thumbs: out };
}

function calTrash_(ids) {
  var folder;
  try { folder = DriveApp.getFolderById(UPLOAD_FOLDER); } catch (err) { return { ok: false, error: "Can't open the Drive folder." }; }
  var fid = folder.getId(), n = 0;
  (ids || []).slice(0, 50).forEach(function (id) {
    try {
      var f = DriveApp.getFileById(String(id)), ps = f.getParents(), inside = false;
      while (ps.hasNext()) if (ps.next().getId() === fid) inside = true;
      if (inside) { f.setTrashed(true); n++; }
    } catch (err) {} // already gone or not ours: skip
  });
  return { ok: true, trashed: n };
}

/** Ad Structure Editor plans: one JSON file per plan in PLAN_FOLDER. The file name is the plan name.
 *    plan_list → { plans: [{ id, name, updated, size }] }   plan_load { id } → { data }
 *    plan_save { id?, name, data } → { id }  (with an id it overwrites that plan)   plan_rename { id, name }   plan_delete { id } (to the Drive trash)
 *  Only files inside PLAN_FOLDER are ever read, changed or trashed. */
function plans_(b, me) {
  var folder, share = appSettings_().share, viewer = !can_(me, "ads");
  try { folder = DriveApp.getFolderById(PLAN_FOLDER); } catch (err) { return { ok: false, error: "Can't open the plans folder. Check PLAN_FOLDER and that this account can edit it." }; }
  function own(id) {
    var f = DriveApp.getFileById(String(id || "")), ps = f.getParents();
    while (ps.hasNext()) if (ps.next().getId() === folder.getId()) return f;
    throw new Error("That plan isn't in the plans folder.");
  }
  function clean(n) { return String(n || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Untitled plan"; }
  function info(f) { return { id: f.getId(), name: f.getName().replace(/\.json$/i, ""), updated: f.getLastUpdated().toISOString(), size: f.getSize() }; }
  try {
    if (b.action === "plan_list") { // view-only accounts get only the structure the admin shares with everyone
      var out = [], it = folder.getFiles();
      while (it.hasNext()) { var f = it.next(); if (/\.json$/i.test(f.getName()) && !f.isTrashed()) { var o = info(f); o.shared = o.id === share.id; if (!viewer || o.shared) out.push(o); } }
      out.sort(function (a, c) { return c.updated.localeCompare(a.updated); });
      return { ok: true, plans: out, share: share };
    }
    if (b.action === "plan_load") {
      if (viewer && String(b.id) !== share.id) return { ok: false, error: "That structure isn't shared. Ask the admin to share it." };
      return { ok: true, data: own(b.id).getBlob().getDataAsString(), share: share };
    }
    if (b.action === "plan_save") {
      var data = typeof b.data === "string" ? b.data : JSON.stringify(b.data || {}), name = clean(b.name) + ".json", g;
      if (b.id) { g = own(b.id); g.setContent(data); if (g.getName() !== name) g.setName(name); }
      else g = folder.createFile(name, data, "application/json");
      return { ok: true, plan: info(g) };
    }
    if (b.action === "plan_rename") { var r = own(b.id); r.setName(clean(b.name) + ".json"); return { ok: true, plan: info(r) }; }
    if (b.action === "plan_delete") { own(b.id).setTrashed(true); return { ok: true }; }
    return { ok: false, error: "Unknown action" };
  } catch (err) { return { ok: false, error: String((err && err.message) || err) }; }
}

/* ---------- accounts and app settings (Settings page) ---------- */
/** What the app needs to know about the switches: { importLock, share: { id, name, hideBudget } } */
function appSettings_() {
  var st = settings_();
  return { importLock: String(st.import_lock || "").toUpperCase() === "TRUE", reportSheet: String(st.report_sheet || REPORT_SHEET),
    share: { id: String(st.plan_shared || ""), name: String(st.plan_shared_name || ""), hideBudget: String(st.plan_hide_budget || "").toUpperCase() === "TRUE" } };
}
function acctSheet_(name, head) {
  var ss = SpreadsheetApp.openById(ACCOUNTS_SHEET), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function setSetting_(key, val) {
  var sh = acctSheet_(SETTINGS_TAB, ["Key", "Value"]), last = sh.getLastRow(), keys = last > 0 ? sh.getRange(1, 1, last, 1).getValues() : [];
  for (var i = 0; i < keys.length; i++) if (String(keys[i][0]).trim() === key) { sh.getRange(i + 1, 2).setValue(val); return; }
  sh.appendRow([key, val]);
}
function userOut_(r) { return { u: r.u, name: r.name, cal: r.cal, ads: r.ads, assets: r.assets }; }
function pwOk_(pw) { return typeof pw === "string" && pw.length >= 8 && pw.length <= 200; }
/**
 * POST actions from Settings:
 *   admin:  user_list → { users } · user_save { user: { u, name, password?, cal, ads, assets }, isNew } · user_delete { u }
 *           settings_save { importLock } · plan_share { id, name, hideBudget } (id "" = share nothing)
 *   anyone else: password_change { old, password } (their own password; the admin's is USER / PASSWORD in the scripts)
 */
function account_(me, b) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var a = b.action;
    if (a === "password_change") {
      if (me.admin) return { ok: false, error: "The admin password is set in the Apps Script files (USER / PASSWORD)." };
      if (!pwOk_(b.password)) return { ok: false, error: "Use at least 8 characters." };
      var r0 = users_(true)[me.u.toLowerCase()]; if (!r0) return { ok: false, error: "Account not found." };
      if (hash_(r0.s, String(b.old || "")) !== r0.h) return { ok: false, error: "Your current password isn't right." };
      var s0 = Utilities.getUuid();
      acctSheet_(USERS_TAB, USERS_HEAD).getRange(r0.row, 3, 1, 2).setValues([[hash_(s0, b.password), s0]]);
      acctSheet_(USERS_TAB, USERS_HEAD).getRange(r0.row, 9).setValue(new Date());
      users_(true); return { ok: true };
    }
    if (!me.admin) return { ok: false, error: "Only the admin can do this." };
    if (a === "user_list") return { ok: true, users: Object.keys(users_(true)).sort().map(function (k) { return userOut_(users_()[k]); }), app: appSettings_() };
    if (a === "user_save") {
      var x = b.user || {}, u = String(x.u || "").trim(), key = u.toLowerCase(), all = users_(true), cur = all[key], sh = acctSheet_(USERS_TAB, USERS_HEAD), now = new Date();
      if (!/^[a-z0-9._-]{3,40}$/i.test(u)) return { ok: false, error: "Usernames are 3 to 40 letters, numbers, dots, dashes or underscores." };
      if (key === USER.toLowerCase()) return { ok: false, error: "That username belongs to the admin." };
      if (b.isNew && cur) return { ok: false, error: "There's already a user called " + cur.u + "." };
      if (!cur && !pwOk_(x.password)) return { ok: false, error: "Give the new user a password of at least 8 characters." };
      if (x.password && !pwOk_(x.password)) return { ok: false, error: "Passwords need at least 8 characters." };
      var acc = function (v) { return access_(v) === "edit" ? "Edit" : "View"; };
      if (cur) {
        sh.getRange(cur.row, 2).setValue(String(x.name || "").trim());
        sh.getRange(cur.row, 5, 1, 3).setValues([[acc(x.cal), acc(x.ads), acc(x.assets)]]);
        if (x.password) { var s1 = Utilities.getUuid(); sh.getRange(cur.row, 3, 1, 2).setValues([[hash_(s1, x.password), s1]]); }
        sh.getRange(cur.row, 9).setValue(now);
      } else {
        var s2 = Utilities.getUuid();
        sh.appendRow([u, String(x.name || "").trim(), hash_(s2, x.password), s2, acc(x.cal), acc(x.ads), acc(x.assets), now, now]);
      }
      var r2 = users_(true)[key]; return { ok: true, user: userOut_(r2) };
    }
    if (a === "user_delete") {
      var d = users_(true)[String(b.u || "").trim().toLowerCase()]; if (!d) return { ok: false, error: "No such user." };
      acctSheet_(USERS_TAB, USERS_HEAD).deleteRow(d.row); users_(true); return { ok: true };
    }
    if (a === "settings_save") {
      if (b.hasOwnProperty("importLock")) setSetting_("import_lock", b.importLock ? "TRUE" : "FALSE");
      if (b.hasOwnProperty("reportSheet")) { // the Daily Performance Report sheet: a link or an ID
        var rid = String(b.reportSheet || "").trim(), m = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(rid); rid = m ? m[1] : rid;
        if (rid && !/^[a-zA-Z0-9_-]{20,}$/.test(rid)) return { ok: false, error: "That doesn't look like a Google Sheets link." };
        if (rid) { try { SpreadsheetApp.openById(rid).getSheets(); } catch (e) { return { ok: false, error: "Can't open that sheet. Make sure the account running Code.gs can at least view it." }; } }
        setSetting_("report_sheet", rid);
      }
      settings_(true); return { ok: true, app: appSettings_() };
    }
    if (a === "plan_share") {
      setSetting_("plan_shared", String(b.id || "")); setSetting_("plan_shared_name", String(b.name || "")); setSetting_("plan_hide_budget", b.hideBudget ? "TRUE" : "FALSE");
      settings_(true); return { ok: true, app: appSettings_() };
    }
    return { ok: false, error: "Unknown action" };
  } finally { lock.releaseLock(); }
}

function calDelete_(sh, id) {
  var at = id ? calFind_(sh, id) : 0;
  if (at) sh.deleteRow(at);
  return { ok: true, deleted: !!at };
}

function calFind_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) return i + 2;
  return 0;
}

function newId_() { return "p" + Utilities.getUuid().replace(/-/g, "").slice(0, 10); }

/** Story column: "Facebook, Instagram", "Facebook" or "Instagram" (Yes, from older rows, means both). */
function storyNorm_(v) {
  var s = String(v == null ? "" : v).trim();
  if (/^(yes|y|true|1|story|both)$/i.test(s)) return ["facebook", "instagram"];
  return chNorm_(s).filter(function (c) { return c === "facebook" || c === "instagram"; });
}

function statusNorm_(v) {
  var s = String(v == null ? "" : v).toLowerCase();
  return /cancel|archiv|hold/.test(s) ? "cancelled" : /post|publish|live|done/.test(s) ? "posted" : /ready|approved/.test(s) ? "ready" : "todo";
}

function typeNorm_(v) {
  var s = String(v == null ? "" : v).toLowerCase();
  return /video|reel/.test(s) ? "video" : /carousel|slide/.test(s) ? "carousel" : "image";
}

function chNorm_(v) {
  var s = String(v == null ? "" : v).toLowerCase(), out = [];
  if (/facebook|\bfb\b|meta/.test(s)) out.push("facebook");   // "Meta" (older rows) means Facebook + Instagram
  if (/instagram|\big\b|meta/.test(s)) out.push("instagram");
  if (/tiktok|tik tok/.test(s)) out.push("tiktok");
  if (/linkedin|linked in/.test(s)) out.push("linkedin");
  return out;
}

/** Anything a person might type in the Time column to "HH:mm" (24h), or "" when blank. */
function timeNorm_(v, tz) {
  if (v instanceof Date) return isNaN(v.getTime()) ? "" : Utilities.formatDate(v, tz, "HH:mm");
  if (typeof v === "number") { var m = Math.round((v % 1) * 1440); return pad_(Math.floor(m / 60) % 24) + ":" + pad_(m % 60); }
  var x = String(v == null ? "" : v).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap]m)?$/i);
  if (!x) return "";
  var h = +x[1], mi = +(x[2] || 0), ap = (x[3] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return h > 23 || mi > 59 ? "" : pad_(h) + ":" + pad_(mi);
}
function pad_(n) { return (n < 10 ? "0" : "") + n; }

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Area column: blank means Metro Manila; anything else is the area it names, e.g. "Pampanga" → "pampanga". */
function areaNorm_(v) {
  var s = String(v == null ? "" : v).trim().toLowerCase();
  if (!s || /metro|manila|ncr/.test(s)) return "metro";
  var known = ["pampanga", "bataan", "boracay"];
  for (var i = 0; i < known.length; i++) if (s.indexOf(known[i]) > -1) return known[i];
  return s.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function num_(v) {
  if (typeof v === "number") return isNaN(v) ? 0 : v;
  var n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? 0 : n;
}

function toDay_(v, tz) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : Utilities.formatDate(v, tz, "yyyy-MM-dd");
  var s = String(v == null ? "" : v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (s.length < 6 || !/\d/.test(s)) return null;
  var d = new Date(s);
  return isNaN(d.getTime()) ? null : Utilities.formatDate(d, tz, "yyyy-MM-dd");
}

/** Run once from the editor to authorize and preview the first rows in the log. */
function testRun() {
  var res = JSON.parse(doGet({ parameter: { token: USER + ":" + PASSWORD, source: "af_acqui" } }).getContent());
  Logger.log(res.ok ? "AF Acqui: " + res.count + " days" : res.error);
  var cal = JSON.parse(doGet({ parameter: { token: USER + ":" + PASSWORD, source: "calendar" } }).getContent()); // creates the Calendar tab
  Logger.log(cal.ok ? "Calendar tab ready, " + cal.count + " posts, " + (cal.events || []).length + " events" : cal.error);
  Logger.log("Upload folder: " + DriveApp.getFolderById(UPLOAD_FOLDER).getName()); // asks for Drive permission the first time
}
