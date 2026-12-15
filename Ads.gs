/**
 * Xpress Marketing: Ads sheet feed (its own Google Sheet and its own web app, separate from Code.gs)
 * https://docs.google.com/spreadsheets/d/1yDX6qUPdn1uYujFMRUOOKVx1qi4Z4Q6dlh47r6QiCRk
 *
 * TABS (row 1 is a header; rows without a valid date are skipped). Columns are found by their header names, so their order can change:
 *   Main ad tabs  "Meta AC", "Meta AW", "Google AC" (filled by GoogleAds.js), …
 *     Day | Amount spent | Impressions | Reach | Link clicks | App installs | Registrations | Purchases | Purchases conversion value | Area
 *   TikTok tabs   "TikTok AW": By Day | Spend | Impressions | Reach | Clicks | App installs | App installs (SKAN) | Registrations (app) |
 *     Registrations (SKAN) | Purchases (app) | Purchases (SKAN) | Purchase value (app) | Purchase value (SKAN) | Area   (app = Android, SKAN = iOS)
 *   Pokkt tabs    "Pokkt AC": Date | Clicks | Installs | Registration Success | PO (USD per conversion) | Spend (USD) | Area
 *   AppsFlyer     "Meta AC AF", "Meta AW AF", "Google AC AF" (or "Google AF"):
 *     Date | Installs appsflyer | …signup_completed | …booking_created | …ride_completed | Revenue | Total attributions appsflyer | Area
 *
 * CSV IMPORT (POST, from the app's Meta Ads and AppsFlyer pages)
 *   action "ads_check":  { token, action, src: "meta" | "tiktok" | "meta_af" | "google_af", obj: "ac" | "aw", regions: true/false, area }
 *                        → which tab it would go into and which of its dates already have rows for that area.
 *   action "ads_import": the same plus dates: ["yyyy-mm-dd", …] and rows: [[date, value, value, …], …] in the standard column order
 *                        (META_HEAD / TT_HEAD / AF_HEAD below, without Date's position changing). Rows already in the tab for those dates AND the
 *                        same Area are replaced; every other row is kept. The tab is rewritten newest date first, with the
 *                        standard header (any other columns the tab had are kept after it). The tab is created when missing.
 *   fixAfHeaders(): run once from the editor to rename "…ride_requested" headers in the AF tabs to "…booking_created".
 *
 * AREAS
 *   The main tab of each objective is the TOTAL for every area (its Area cell blank).
 *   "<tab> Regions" (e.g. "Meta AC Regions", "Meta AW AF Regions") holds one row per day and area (Bataan, Pampanga, Boracay…),
 *   same columns plus Area. For each day:  Metro Manila = total − every region of that day.
 *   No Regions tab: the total is Metro Manila.
 *   A row in a main tab WITH an Area value (Google AC custom targeting, for example) is a standalone area: it is not subtracted
 *   from anything and is not part of "All areas" (the total covers everything). It shows as its own choice in the Area dropdown.
 *   To add a channel or objective later (e.g. "Google AW", "Apple AC"), add its tab name to FEEDS below; its Regions tab is found
 *   automatically.
 *
 * Every feed also returns which objectives and areas have data ("avail"), so the app greys out the choices without any.
 *
 * SETUP
 *   1. Open the Ads sheet > Extensions > Apps Script, paste this file as Ads.gs, save.
 *   2. Run testRun once and approve the permissions.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Paste the /exec URL in the app under Integrations > Ads web app URL (or DEFAULT_ADS_URL in shell.js).
 *   Sign-in uses the same username and password as Code.gs. Change them in both files together.
 *   After changing this file, use Deploy > Manage deployments > Edit > New version.
 */

var SHEET_ID = "1yDX6qUPdn1uYujFMRUOOKVx1qi4Z4Q6dlh47r6QiCRk";
var USER = "neo";                 // same as Code.gs (not case-sensitive)
var PASSWORD = "_xpmkt@2026!";     // same as Code.gs (case-sensitive)

// Tabs read for each source, with the objective of each tab (ac = acquisition, aw = awareness). Tabs that don't exist are skipped.
// Where a tab goes by more than one name, list them all: the first one found is used (Google AF is the Google AC AF tab).
var FEEDS = {
  meta: { kind: "main", tabs: [["Meta AC", "ac"], ["Meta AW", "aw"]] },
  google: { kind: "main", tabs: [["Google AC", "ac"], ["Google AW", "aw"]] },
  tiktok: { kind: "tiktok", tabs: [["TikTok AC", "ac"], ["TikTok AW", "aw"]] },
  pokkt: { kind: "pokkt", tabs: [["Pokkt AC", "ac"], ["Pokkt AW", "aw"]] },
  meta_af: { kind: "af", tabs: [["Meta AC AF", "ac"], ["Meta AW AF", "aw"]] },
  google_af: { kind: "af", tabs: [[["Google AC AF", "Google AF"], "ac"], ["Google AW AF", "aw"]] }
  // apple: { kind: "main", tabs: [["Apple AC", "ac"], ["Apple AW", "aw"]] },   // when Apple Ads has its tabs
};

/* Columns of each kind of tab: the field, a header pattern, and its usual position (used when the header isn't recognised).
   Patterns are tried in order, so the more specific ones come first. */
var COLS = {
  main: [["area", /^area$/, 9], ["day", /^(by )?(day|date)$/, 0], ["purchasesValue", /value|revenue/, 8], ["spend", /spen[dt]|cost|amount/, 1],
    ["impressions", /impression/, 2], ["reach", /reach/, 3], ["clicks", /click/, 4], ["installs", /install/, 5],
    ["registrations", /regist|sign.?up/, 6], ["purchases", /purchase|activat|first ride|booking/, 7]],
  tiktok: [["area", /^area$/, 13], ["day", /^(by )?(day|date)$/, 0], ["spend", null, 1], ["impressions", null, 2], ["reach", null, 3], ["clicks", null, 4],
    ["installsApp", null, 5], ["installsSkan", null, 6], ["registrationsApp", null, 7], ["registrationsSkan", null, 8],
    ["purchasesApp", null, 9], ["purchasesSkan", null, 10], ["purchasesValueApp", null, 11], ["purchasesValueSkan", null, 12]],
  pokkt: [["area", /^area$/, 6], ["day", /^(day|date)$/, 0], ["clicks", null, 1], ["installs", null, 2], ["registrationSuccess", null, 3], ["po", null, 4], ["spendUsd", null, 5]],
  af: [["area", /^area$/, 7], ["day", /^(day|date)$/, 0], ["attributions", /attribution/, 6], ["revenue", /revenue/, 5],
    ["requests", /ride.?requested|booking.?created/, 3], ["rides", /ride.?completed/, 4], ["registrations", /sign.?up|registr/, 2], ["installs", /install/, 1]]
};
// An Area in a main tab that means "everywhere" (Google AC's custom targeting writes "World"): those rows are their own area,
// shown as a choice of its own and counted in All areas, but never treated as Metro Manila. Any other Area value in a main tab
// (e.g. "Clark") is a standalone area: its own choice only, left out of All areas.
var TOTAL_RE = /^(world|worldwide|global|all|all areas|total|philippines|ph|nationwide|national)$/i;
var NON_ADD = { po: 1 }; // not added up: Pokkt's price per conversion (Metro Manila keeps the total's)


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

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (!authOk_(p.token)) return out_({ ok: false, error: "Incorrect username or password" });
    if (p.action === "ping") return out_({ ok: true, ping: true });
    if (!FEEDS.hasOwnProperty(p.source)) return out_({ ok: false, error: "Unknown source: " + (p.source || "none") });
    return out_(feed_(SpreadsheetApp.openById(SHEET_ID), p.source));
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

/* ---------- reading a tab ---------- */
/** Which column holds each field: by header name where it is recognised, otherwise by the usual position. */
function cols_(header, kind) {
  var spec = COLS[kind], got = {}, used = {};
  var h = header.map(function (x) { return String(x == null ? "" : x).trim().toLowerCase(); });
  spec.forEach(function (c) {
    if (!c[1]) return;
    for (var i = 0; i < h.length; i++) if (!used[i] && h[i] && c[1].test(h[i])) { got[c[0]] = i; used[i] = 1; break; }
  });
  var named = kind === "main" ? got.day != null && got.spend != null : kind === "af" ? got.day != null && got.installs != null : false;
  var out = {};
  spec.forEach(function (c) { out[c[0]] = named && got[c[0]] != null ? got[c[0]] : named && c[0] !== "area" ? -1 : c[2]; });
  if (got.area != null) out.area = got.area;
  return out;
}
/** Rows of a tab: [{ day, area (as typed, "" when blank), f: { field: number } }] */
function readTab_(sh, kind, tz) {
  var last = sh.getLastRow(), w = sh.getLastColumn(); if (last < 1 || w < 1) return [];
  var vals = sh.getRange(1, 1, last, w).getValues(), c = cols_(vals[0], kind), out = [];
  vals.forEach(function (r) {
    var day = toDay_(r[c.day], tz); if (!day) return; // header, blank or total rows
    var f = {};
    COLS[kind].forEach(function (k) { if (k[0] !== "area" && k[0] !== "day") f[k[0]] = c[k[0]] >= 0 && c[k[0]] < r.length ? num_(r[c[k[0]]]) : 0; });
    if (kind === "pokkt" && !(c.spendUsd < r.length && String(r[c.spendUsd] == null ? "" : r[c.spendUsd]).trim() !== "")) f.spendUsd = f.registrationSuccess * f.po; // falls back to D * E
    out.push({ day: day, area: c.area >= 0 && c.area < r.length ? String(r[c.area] == null ? "" : r[c.area]).trim() : "", f: f });
  });
  return out;
}
function add_(map, key, f) {
  var o = map[key] || (map[key] = {});
  Object.keys(f).forEach(function (k) { if (NON_ADD[k]) { if (f[k]) o[k] = f[k]; } else o[k] = (o[k] || 0) + f[k]; });
  return o;
}
function r6_(x) { return Math.round(x * 1e6) / 1e6; }

/* ---------- a feed: every tab of the source, split into areas ---------- */
function feed_(ss, src) {
  var cfg = FEEDS[src], tz = ss.getSpreadsheetTimeZone(), rows = [], missing = [], found = 0, labels = {}, notes = [];
  cfg.tabs.forEach(function (t) {
    var names = [].concat(t[0]), obj = t[1], name = names[0], sh = null;
    names.forEach(function (n) { if (!sh && ss.getSheetByName(n)) { sh = ss.getSheetByName(n); name = n; } });
    if (!sh) { missing.push(names[0]); return; }
    found++;
    var rs = ss.getSheetByName(name + " Regions"), tot = {}, alone = {}, world = {}, regs = {}, regSum = {};
    readTab_(sh, cfg.kind, tz).forEach(function (r) {
      var k = r.area ? areaNorm_(r.area) : "metro";
      if (k === "metro") { add_(tot, r.day, r.f); return; } // blank (or "Metro Manila"): the total, Metro Manila = it minus the regions
      labels[k] = labels[k] || r.area;
      if (TOTAL_RE.test(r.area)) { add_(world, r.day + "|" + k, r.f); return; } // "World": its own area, and part of All areas, never Metro Manila
      add_(alone, r.day + "|" + k, r.f); // a standalone area (custom targeting): its own rows, never subtracted
    });
    if (rs) readTab_(rs, cfg.kind, tz).forEach(function (r) {
      var k = r.area ? areaNorm_(r.area) : "";
      if (!k || k === "metro") { notes.push(name + " Regions: a row on " + r.day + " has " + (k ? "Metro Manila" : "no area") + " and was skipped"); return; }
      labels[k] = labels[k] || r.area;
      add_(regs, r.day + "|" + k, r.f); add_(regSum, r.day, r.f);
    });
    Object.keys(tot).forEach(function (day) { // Metro Manila = the day's total minus its regions
      var T = tot[day], R = regSum[day] || {}, o = { day: day, area: "metro", obj: obj };
      Object.keys(T).forEach(function (k) { o[k] = NON_ADD[k] ? T[k] : r6_(T[k] - (R[k] || 0)); });
      rows.push(o);
    });
    [[regs, 0], [world, 0], [alone, 1]].forEach(function (x) {
      Object.keys(x[0]).forEach(function (key) {
        var p = key.split("|"), o = { day: p[0], area: p[1], obj: obj }, F = x[0][key];
        if (x[1]) o.alone = 1;
        Object.keys(F).forEach(function (k) { o[k] = NON_ADD[k] ? F[k] : r6_(F[k]); });
        if (cfg.kind === "pokkt" && !o.po && tot[p[0]]) o.po = tot[p[0]].po || 0;
        rows.push(o);
      });
    });
  });
  if (!found) return { ok: false, error: "Tab not found: " + missing.join(", ") + (src === "google" ? ". Run the Google Ads script once to create it." : "") };
  rows.forEach(function (o) {
    if (cfg.kind === "tiktok") { // combined totals used by the app
      o.installs = o.installsApp + o.installsSkan; o.registrations = o.registrationsApp + o.registrationsSkan;
      o.purchases = o.purchasesApp + o.purchasesSkan; o.purchasesValue = o.purchasesValueApp + o.purchasesValueSkan;
    }
  });
  rows.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.area < b.area ? -1 : a.area > b.area ? 1 : 0; });
  /* what has data: an objective or area is available when any of its rows has a non-zero number */
  var objs = {}, areas = {};
  rows.forEach(function (o) {
    var any = Object.keys(o).some(function (k) { return k !== "day" && k !== "area" && k !== "obj" && k !== "alone" && typeof o[k] === "number" && o[k] !== 0; });
    if (any) { objs[o.obj] = 1; areas[o.area] = 1; }
  });
  var L = { metro: "Metro Manila", pampanga: "Pampanga", bataan: "Bataan", boracay: "Boracay" };
  Object.keys(labels).forEach(function (k) { if (!L[k]) L[k] = labels[k]; });
  return { ok: true, source: src, updated: new Date().toISOString(), count: rows.length, rows: rows,
    areas: L, alone: Object.keys(labels).filter(function (k) { return rows.some(function (o) { return o.alone && o.area === k; }); }),
    avail: { objs: Object.keys(objs), areas: Object.keys(areas) },
    missing: missing.length ? missing : undefined, notes: notes.length ? notes.slice(0, 20) : undefined,
    fx: cfg.kind === "pokkt" ? fxRate_(ss) : undefined };
}

/** USD to PHP from Google Sheets itself. Creates the FX tab on first use; GOOGLEFINANCE refreshes it automatically. */
function fxRate_(ss) {
  var sh = ss.getSheetByName("FX") || ss.insertSheet("FX");
  var c = sh.getRange("B1");
  if (!c.getFormula()) { sh.getRange("A1").setValue("USD to PHP"); c.setFormula('=GOOGLEFINANCE("CURRENCY:USDPHP")'); SpreadsheetApp.flush(); }
  return num_(c.getValue());
}

/** Area cell: blank means Metro Manila; anything else is the area it names, e.g. "Pampanga" → "pampanga", "Cebu City" → "cebu-city". */
function areaNorm_(v) {
  var s = String(v == null ? "" : v).trim().toLowerCase();
  if (!s || /^(metro|manila|ncr|metro manila)$/.test(s) || /metro manila/.test(s)) return "metro";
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

/** Run once from the editor to authorize and check every tab in the log. */
/* ---------- CSV import (POST) ---------- */
var META_HEAD = ["Day", "Amount spent (PHP)", "Impressions", "Reach", "Link clicks", "App installs", "Registrations completed", "Purchases", "Purchases conversion value"];
var AF_HEAD = ["Date", "Installs appsflyer", "Unique users ltv days cumulative appsflyer signup_completed", "Unique users ltv days cumulative appsflyer booking_created",
  "Unique users ltv days cumulative appsflyer ride_completed", "Revenue activity days appsflyer", "Total attributions appsflyer"];
var META_F = ["day", "spend", "impressions", "reach", "clicks", "installs", "registrations", "purchases", "purchasesValue"];
var AF_F = ["day", "installs", "registrations", "requests", "rides", "revenue", "attributions"];
var TT_HEAD = ["By Day", "Spend", "Impressions", "Reach", "Clicks (destination)", "App installs", "App installs (SKAN)", "Registrations (app)", "Registrations (SKAN)",
  "Purchases (app)", "Purchases (SKAN)", "Purchase value (app)", "Purchase value (SKAN)"]; // TikTok Ads daily report (app = Android, SKAN = iOS)
var TT_F = ["day", "spend", "impressions", "reach", "clicks", "installsApp", "installsSkan", "registrationsApp", "registrationsSkan", "purchasesApp", "purchasesSkan", "purchasesValueApp", "purchasesValueSkan"];
var IMPORTS = { meta: "main", tiktok: "tiktok", meta_af: "af", google_af: "af" };

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var me = who_(b.token);
    if (!me) return out_({ ok: false, error: "Incorrect username or password" });
    if (!importOk_(me)) return out_({ ok: false, error: NO_IMPORT });
    if (b.action !== "ads_check" && b.action !== "ads_import") return out_({ ok: false, error: "Unknown action" });
    if (!IMPORTS.hasOwnProperty(b.src) || !FEEDS[b.src]) return out_({ ok: false, error: "Can't import into " + b.src });
    if (b.obj !== "ac" && b.obj !== "aw") return out_({ ok: false, error: "Choose Acquisition (AC) or Awareness (AW)." });
    var area = String(b.area || "").trim();
    if (b.regions && !area) return out_({ ok: false, error: "Choose the region for the Regions tab." });
    lock.waitLock(30000);
    var ss = SpreadsheetApp.openById(SHEET_ID), name = impTab_(ss, b.src, b.obj, !!b.regions), sh = ss.getSheetByName(name);
    if (b.action === "ads_check") return out_({ ok: true, tab: name, exists: !!sh, have: sh ? impDates_(sh, IMPORTS[b.src], area, ss.getSpreadsheetTimeZone()) : [] });
    return out_(impWrite_(ss, name, IMPORTS[b.src], area, b.regions, b.dates || [], b.rows || []));
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

/** The tab for a source, objective and main/Regions: the first of its names that exists, otherwise the first name. */
function impTab_(ss, src, obj, regions) {
  var t = FEEDS[src].tabs.filter(function (x) { return x[1] === obj; })[0];
  var names = [].concat(t[0]), base = names.filter(function (n) { return ss.getSheetByName(n); })[0] || names[0];
  return regions ? base + " Regions" : base;
}
/** cols_, but Area only where a column is really headed "Area" (so a missing Area column never takes another column's place). */
function impCols_(h, kind) { var c = cols_(h, kind); if (!(c.area >= 0 && c.area < h.length && /^area$/i.test(String(h[c.area]).trim()))) c.area = -1; return c; }
function sameArea_(a, b) { return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase(); }
/** Dates that already have a row for this area. */
function impDates_(sh, kind, area, tz) {
  var last = sh.getLastRow(), w = sh.getLastColumn(); if (last < 2 || w < 1) return [];
  var v = sh.getRange(1, 1, last, w).getValues(), c = impCols_(v[0], kind), seen = {};
  v.slice(1).forEach(function (r) {
    var d = toDay_(r[c.day], tz); if (!d) return;
    var a = c.area >= 0 && c.area < r.length ? r[c.area] : "";
    if (sameArea_(a, area)) seen[d] = 1;
  });
  return Object.keys(seen).sort();
}
/** Rewrites the tab: its kept rows plus the file's rows, standard columns first, newest date first. */
function impWrite_(ss, name, kind, area, regions, dates, rows) {
  var tz = ss.getSpreadsheetTimeZone(), HEAD = kind === "af" ? AF_HEAD : kind === "tiktok" ? TT_HEAD : META_HEAD, F = kind === "af" ? AF_F : kind === "tiktok" ? TT_F : META_F;
  var has = {}; dates.forEach(function (d) { has[String(d)] = 1; });
  if (!dates.length) return { ok: false, error: "The file has no dates to import." };
  var sh = ss.getSheetByName(name), made = !sh; if (!sh) sh = ss.insertSheet(name);
  var last = sh.getLastRow(), w = sh.getLastColumn(), old = last >= 1 && w >= 1 ? sh.getRange(1, 1, last, w).getValues() : [];
  var c = old.length ? impCols_(old[0], kind) : null, used = {}, extra = [];
  if (c) { F.concat("area").forEach(function (f) { if (c[f] >= 0) used[c[f]] = 1; }); for (var i = 0; i < old[0].length; i++) if (!used[i] && String(old[0][i]).trim()) extra.push(i); }
  var withArea = regions || !!area || (c && c.area >= 0);
  var keep = [], removed = 0, hit = {};
  old.slice(1).forEach(function (r) {
    var d = toDay_(r[c.day], tz); if (!d) return; // blank rows are tidied away
    var a = c.area >= 0 && c.area < r.length ? String(r[c.area] == null ? "" : r[c.area]).trim() : "";
    if (has[d] && sameArea_(a, area)) { removed++; hit[d] = 1; return; }
    var o = F.map(function (f, j) { return j === 0 ? d : c[f] >= 0 && c[f] < r.length ? r[c[f]] : ""; });
    keep.push({ d: d, a: a, v: o, x: extra.map(function (i) { return r[i]; }) });
  });
  var add = rows.filter(function (r) { return r && has[String(r[0])]; }).map(function (r) {
    var o = F.map(function (f, j) { var x = r[j]; return j === 0 ? String(x) : x === "" || x == null ? "" : Number(x); });
    return { d: String(r[0]), a: area, v: o, x: extra.map(function () { return ""; }) };
  });
  var all = keep.concat(add).sort(function (p, q) { return p.d < q.d ? 1 : p.d > q.d ? -1 : p.a < q.a ? -1 : p.a > q.a ? 1 : 0; }); // newest first
  var head = HEAD.slice(); if (withArea) head.push("Area");
  extra.forEach(function (i) { head.push(old[0][i]); });
  var out = all.map(function (o) { var r = o.v.slice(); if (withArea) r.push(o.a); return r.concat(o.x); });
  sh.clearContents();
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold"); sh.setFrozenRows(1);
  if (out.length) {
    if (sh.getMaxRows() < out.length + 1) sh.insertRowsAfter(sh.getMaxRows(), out.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, out.length, 1).setNumberFormat("@"); // dates stay as yyyy-mm-dd text
    sh.getRange(2, 1, out.length, head.length).setValues(out);
  }
  var replaced = Object.keys(hit).length;
  return { ok: true, tab: name, created: made, area: area, dates: dates.length, replacedDates: replaced, newDates: dates.length - replaced, removed: removed, added: add.length, total: out.length };
}

/** Run once from the editor: renames "…ride_requested" headers in every AF tab to "…booking_created". */
function fixAfHeaders() {
  SpreadsheetApp.openById(SHEET_ID).getSheets().forEach(function (sh) {
    if (!/ AF( Regions)?$/.test(sh.getName()) || sh.getLastColumn() < 1) return;
    var r = sh.getRange(1, 1, 1, sh.getLastColumn()), h = r.getValues()[0], n = 0;
    h = h.map(function (x) { if (/ride.?requested/i.test(String(x))) { n++; return AF_HEAD[3]; } return x; });
    if (n) { r.setValues([h]); Logger.log(sh.getName() + ": renamed " + n + " header(s)"); }
  });
}

function testRun() {
  Object.keys(FEEDS).forEach(function (src) {
    var r = JSON.parse(doGet({ parameter: { token: USER + ":" + PASSWORD, source: src } }).getContent());
    Logger.log(src + ": " + (r.ok ? r.count + " rows · objectives " + r.avail.objs.join(", ") + " · areas " + r.avail.areas.join(", ") + (r.missing ? " · no tab " + r.missing.join(", ") : "") + (r.notes ? " · " + r.notes.join("; ") : "") : r.error));
  });
}
