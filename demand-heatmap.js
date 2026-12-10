/* Xpress Marketing: Demand Heatmap (standalone page, Data group).
 * Two datasets, picked with the tabs above the map:
 *   Ride Requests   the sheet's "Map" tab. Amplitude chart "Daily Unique Users by Location: App Opened and Ride Requested":
 *                   App opened users by location, plus the Ride requested total (that event has no location in the export).
 *   Xpass Bookings  the sheet's "xMap" tab. Amplitude chart "Xpass Booking Succeeded Locations" (header "longitude; latitude", one column per date).
 * Import CSV sends the non-zero cells to Code.gs (POST map_import / xmap_import) with the event and the days that have data;
 * the sheet replaces exactly those event + day rows, so days that are blank in the file are never touched.
 * A date picker shows only days that have data. The full-screen button lays the controls over the map, with Hide / Show details. */
(function () {
  "use strict";
  var KEY = "xpm_amp", MKEY = "xpm_map", CAP = 10000;
  var PHB = [116, 4.5, 127, 21.5]; // lng/lat box used to drop points that are not in the Philippines
  var FALL = [119.9, 11.75, 122.4, 15.45];
  var REG = {
    metro: { n: "Metro Manila", b: [120.92, 14.38, 121.16, 14.78] },
    bataan: { n: "Bataan", b: [120.30, 14.36, 120.70, 14.88] },
    pampanga: { n: "Pampanga", b: [120.40, 14.88, 121.00, 15.30] },
    boracay: { n: "Boracay", b: [121.88, 11.90, 121.98, 12.02] },
    all: { n: "Philippines", b: FALL }
  };
  var ORDER = ["metro", "bataan", "pampanga", "boracay", "all"];
  var MODES = [["open", "Ride Requests"], ["xpass", "Xpass Bookings"]];
  var TAB = { open: "Map", xpass: "xMap" };
  /* sheet-backed datasets: which Map rows belong to them (by event) and how to talk about them */
  var SHEET = {
    open: { ev: function (e) { return /open/.test(e) && !/xpass/.test(e); }, unit: "app opens", metric: "app_opened · unique users by location, added up day by day" },
    xpass: { ev: function (e) { return /xpass/.test(e); }, unit: "Xpass bookings", metric: "app_opened by users with xpass_payment_started · unique users by location, added up day by day" }
  };
  var XPASS_EVENT = "Xpass booking";
  function pref(k) { try { return (JSON.parse(localStorage.getItem("xpm_prefs")) || {})[k]; } catch (e) { return undefined; } }
  var AREA = { all: "all", metro: "metro", bataan: "bataan", pampanga: "pampanga" };
  var LL = /^(latitude|longitude)\s*;\s*(latitude|longitude)$/i;

  /* ---------- parsing ---------- */
  function parseCSV(t) {
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    var rows = [], r = [], f = "", q = false, i, c;
    for (i = 0; i < t.length; i++) {
      c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ",") { r.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; r.push(f); f = ""; rows.push(r); r = []; }
      else f += c;
    }
    if (f !== "" || r.length) { r.push(f); rows.push(r); }
    return rows;
  }
  function num(v) { var n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : NaN; }
  var RX = /(\d{4}-\d{2}-\d{2})\s*(?:to|–|—|-)\s*(\d{4}-\d{2}-\d{2})/;
  function findRange(rows, hdr) {
    var i, m, ds;
    if (hdr) {
      for (i = 1; i < hdr.length; i++) { m = RX.exec(hdr[i]); if (m) return { from: m[1], to: m[2] }; }
      ds = hdr.slice(1).filter(function (c) { return /^\d{4}-\d{2}-\d{2}$/.test(c.trim()); });
      if (ds.length) return { from: ds[0].trim(), to: ds[ds.length - 1].trim() };
    }
    for (i = 0; i < Math.min(rows.length, 12); i++) { m = RX.exec(rows[i].join(" ")); if (m) return { from: m[1], to: m[2] }; }
    return null;
  }
  function titleOf(rows, hi) { for (var i = 0; i < hi; i++) { var t = (rows[i][0] || "").trim(); if (t && !/^https?:/i.test(t)) return t; } return ""; }
  /* Daily exports that go to the sheet. Two layouts:
       Ride Requests  "Event, latitude; longitude, 2026-11-04, …"   one row per event and location
       Xpass Bookings "longitude; latitude, 2026-01-01, …"           one row per location, chart title mentions Xpass
     Returns null for anything else. Only non-zero cells are kept; rows without a location keep blank coordinates.
     Each event's scope is only the days where it has data, so a blank day in the file never replaces anything in the sheet. */
  function evLabel(s) { s = String(s || "").replace(/\s*\(.*$/, "").trim(); return s || "App opened"; }
  function parseDaily(text, name) {
    var rows = parseCSV(text), hi = -1, lc = -1, i, k, head = rows.slice(0, 8).join(" ").toLowerCase();
    for (i = 0; i < Math.min(rows.length, 20) && hi < 0; i++) {
      if (/^event$/i.test((rows[i][0] || "").trim()) && LL.test((rows[i][1] || "").trim())) { hi = i; lc = 1; }
      else if (LL.test((rows[i][0] || "").trim()) && /^\d{4}-\d{2}-\d{2}$/.test((rows[i][1] || "").trim()) && /xpass/.test(head)) { hi = i; lc = 0; }
    }
    if (hi < 0) return null;
    var h = rows[hi], latFirst = /^\s*lat/i.test(h[lc]), dc = [];
    for (k = lc + 1; k < h.length; k++) if (/^\d{4}-\d{2}-\d{2}$/.test(h[k].trim())) dc.push([k, h[k].trim()]);
    if (!dc.length) return { error: name + " has no date columns (yyyy-mm-dd) in its header row." };
    var out = [], lines = 0, locs = 0, sum = {}, evs = {}, hit = {};
    for (i = hi + 1; i < rows.length; i++) {
      var r = rows[i]; if (r.length <= lc + 1 || !(r[0] || "").trim()) continue; // column A: the event, or the location for Xpass
      var ev = lc ? evLabel(r[0]) : XPASS_EVENT, a = (r[lc] || "").split(";"), la = parseFloat(latFirst ? a[0] : a[1]), ln = parseFloat(latFirst ? a[1] : a[0]);
      var ok = a.length === 2 && isFinite(la) && isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180;
      lines++; if (ok) locs++; if (!(ev in sum)) sum[ev] = 0; evs[ev] = 1;
      dc.forEach(function (c) { var v = num(r[c[0]]); if (!(v > 0)) return; out.push([c[1], ev, ok ? +la.toFixed(6) : "", ok ? +ln.toFixed(6) : "", v]); sum[ev] += v; (hit[ev] = hit[ev] || {})[c[1]] = 1; });
    }
    if (!lines) return { error: name + " has a header but no data rows." };
    var scope = {};
    Object.keys(evs).forEach(function (e) { scope[e] = Object.keys(hit[e] || {}).sort(); if (!scope[e].length) delete scope[e]; });
    if (!Object.keys(scope).length) return { error: name + " has no non-zero values, so there is nothing to import." };
    return { daily: true, kind: lc ? "open" : "xpass", name: name, title: titleOf(rows, hi), scope: scope, fileDays: dc.length, from: dc[0][1], to: dc[dc.length - 1][1], rows: out, lines: lines, locs: locs, sum: sum, capped: lines >= 5000 };
  }
  /* Several daily files of one dataset picked together. Each file only covers its own events and days; where two files cover the
     same event and day, the later one wins. */
  function mergeDaily(list) {
    if (list.length === 1) return list[0];
    var by = {}, scope = {}, sum = {}, lines = 0, locs = 0;
    list.forEach(function (f) {
      var mine = {};
      Object.keys(f.scope).forEach(function (e) { scope[e] = scope[e] || {}; f.scope[e].forEach(function (d) { scope[e][d] = 1; mine[e + "|" + d] = []; }); });
      f.rows.forEach(function (r) { mine[r[1] + "|" + r[0]].push(r); });
      Object.keys(mine).forEach(function (k) { by[k] = mine[k]; });
      lines += f.lines; locs += f.locs;
    });
    var rows = [], sc = {};
    Object.keys(by).sort().forEach(function (k) { by[k].forEach(function (r) { rows.push(r); sum[r[1]] = (sum[r[1]] || 0) + r[4]; }); });
    Object.keys(scope).forEach(function (e) { sc[e] = Object.keys(scope[e]).sort(); if (!(e in sum)) sum[e] = 0; });
    return { daily: true, kind: list[list.length - 1].kind, name: list.map(function (f) { return f.name; }).join(", "), title: list.length + " files", scope: sc, fileDays: list.reduce(function (a, f) { return a + f.fileDays; }, 0), rows: rows, lines: lines, locs: locs, sum: sum, capped: list.some(function (f) { return f.capped; }) };
  }
  function parseFile(text, name) {
    return parseDaily(text, name) || { error: "I could not recognise " + name + ". Use the Amplitude exports \"Daily Unique Users by Location: App Opened and Ride Requested\" or \"Xpass Booking Succeeded Locations\"." };
  }

  /* ---------- state ---------- */
  var imp = null, dead = true, inited = false, gen = 0, raf = 0, ro = null, fm = null;
  var mode = "open", cur = "metro", fs = false, fsHide = false;
  var W = 0, H = 0, D = 1, view, anim = null, dirty = true, need = true, fade = 1, gr, GW, GH, CWd = 0, CHd = 0, ker, kr = -1, lastR = 0, hv = null, msg = "";
  var sm, sx, cv, ctx, mapReady = false, mapTO = 0;
  var GS = 3, PAD = 1.4;
  function load() { if (imp) return; imp = {}; try { [KEY, "xpm_amp_geo", "xpm_amp_lim"].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {} } /* the old browser-only datasets are no longer used */
  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function day(s) { return new Date(s + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(/[\s ]+(AM|PM)/i, "$1"); }
  function q(id) { return document.getElementById("am-" + id); }
  var U = function (l) { return (l + 180) / 360; }, V = function (a) { return .5 - Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360)) / (2 * Math.PI); };
  function inR(lng, lat, k) { var b = REG[k].b; return lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3]; }
  function mk(p) { return { lat: p[0], lng: p[1], n: p[2], u: U(p[1]), v: V(p[0]) }; }
  function isSheet(m) { return !!SHEET[m]; }
  function pts() { return SP[mode] || []; }
  function cnt(k) { return pts().reduce(function (a, p) { return a + (k === "all" || inR(p.lng, p.lat, k) ? p.n : 0); }, 0); }

  /* ---------- daily datasets: the sheet's Map tab ---------- */
  var MAPD = null, MD = {}, MDS = {}, SP = {}, MS = {}, sel = {}, mapBusy = "", mapErr = "", dfOpen = false, dfYM = "", dfA = null, PV = null, pvErr = "", pvBusy = false;
  var TODAY = (function () { var n = new Date(); return n.getFullYear() + "-" + ("0" + (n.getMonth() + 1)).slice(-2) + "-" + ("0" + n.getDate()).slice(-2); })();
  function addD(s, n) { var a = s.split("-"); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2] + n)).toISOString().slice(0, 10); }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function mapLoad() { if (MAPD) return; try { MAPD = JSON.parse(localStorage.getItem(MKEY)) || null; } catch (e) { MAPD = null; } mapIndex(); }
  function mapSave() { try { localStorage.setItem(MKEY, JSON.stringify(MAPD)); } catch (e) { try { localStorage.removeItem(MKEY); } catch (x) {} } }
  /* dates with data for each dataset, and keeps each selection on them (default: the latest 7 days) */
  function mapIndex() {
    Object.keys(SHEET).forEach(function (m) {
      var s = {}; (MAPD ? MAPD.rows : []).forEach(function (r) { if (SHEET[m].ev(r[1])) s[r[0]] = 1; });
      MDS[m] = s; MD[m] = Object.keys(s).sort();
      if (!MD[m].length) { sel[m] = null; return; }
      if (sel[m]) sel[m] = snap(m, sel[m].from, sel[m].to);
      if (!sel[m]) sel[m] = preset(m, 7);
    });
  }
  function snap(m, a, b) { var f = MD[m].filter(function (d) { return d >= a && d <= b; }); return f.length ? { from: f[0], to: f[f.length - 1] } : null; }
  function preset(m, n) { var l = MD[m][MD[m].length - 1]; return n ? snap(m, addD(l, 1 - n), l) : { from: MD[m][0], to: l }; }
  function selText(m) { var s = sel[m]; return !s ? "" : s.from === s.to ? day(s.from) : day(s.from) + " – " + day(s.to); }
  function buildSP(m) {
    var mm = {}, s = { located: 0, req: 0, none: 0, outside: 0, days: 0 }, se = sel[m], f = SHEET[m].ev;
    if (se) {
      MD[m].forEach(function (d) { if (d >= se.from && d <= se.to) s.days++; });
      (MAPD ? MAPD.rows : []).forEach(function (r) {
        if (r[0] < se.from || r[0] > se.to) return;
        if (!f(r[1])) { if (m === "open" && /request/.test(r[1])) s.req += r[4]; return; }
        if (r[2] == null || r[3] == null) { s.none += r[4]; return; }
        s.located += r[4];
        if (r[2] < PHB[1] || r[2] > PHB[3] || r[3] < PHB[0] || r[3] > PHB[2]) { s.outside += r[4]; return; }
        var k = r[2].toFixed(4) + "," + r[3].toFixed(4); mm[k] = (mm[k] || 0) + r[4];
      });
    }
    SP[m] = Object.keys(mm).map(function (k) { var p = k.split(","); return mk([+p[0], +p[1], mm[k]]); }); MS[m] = s;
  }
  function buildAll() { Object.keys(SHEET).forEach(buildSP); }
  /* Map holds Ride Requests, xMap holds Xpass Bookings. Each feed only contributes its own dataset's rows. */
  function feed(src) {
    return fetch(XPM.feed("source=" + src + "&t=" + Date.now())).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source !== src) throw new Error("redeploy Code.gs as a new version");
      return j;
    });
  }
  function mapSync() {
    if (mapBusy) return Promise.resolve(); mapBusy = "load"; mapErr = ""; ui();
    var old = MAPD ? MAPD.rows : [], errs = [], got = {};
    function own(m, rows) { return rows.filter(function (r) { return m === "xpass" ? SHEET.xpass.ev(r[1]) : !SHEET.xpass.ev(r[1]); }); }
    return Promise.all(["open", "xpass"].map(function (m) {
      return feed(m === "xpass" ? "xmap" : "map").then(function (j) { got[m] = { rows: own(m, j.rows || []), imp: j.imported || "" }; }, function (e) { errs.push(TAB[m] + " tab: " + e.message); got[m] = { rows: own(m, old), imp: "" }; });
    })).then(function () {
      MAPD = { at: Date.now(), imported: got.open.imp > got.xpass.imp ? got.open.imp : got.xpass.imp, rows: got.open.rows.concat(got.xpass.rows) };
      mapSave(); mapIndex(); buildAll(); fade = 0; need = dirty = true;
      if (errs.length) mapErr = "Could not load the " + errs.join("; ") + ".";
    }).then(function () { mapBusy = ""; ui(); });
  }

  /* date picker: a month calendar where only days with data can be picked, plus quick ranges */
  function dfRender() {
    var el = q("df"); if (!el) return;
    if (!isSheet(mode)) { el.hidden = true; return; }
    el.hidden = false;
    var ds = MD[mode] || [], se = sel[mode];
    if (!ds.length) { el.innerHTML = "<span class='amp-dfe'>" + (mapBusy ? "Loading dates…" : "No dates yet") + "</span>"; return; }
    var h = "<button type='button' class='amp-dfb' data-df='t' aria-expanded='" + dfOpen + "'><svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' aria-hidden='true'><rect x='3.5' y='4.5' width='17' height='16' rx='3'/><path d='M3.5 9.5h17M8 2.5v4M16 2.5v4'/></svg><span>" + selText(mode) + "</span><i>▾</i></button>";
    if (dfOpen) {
      var a = dfYM.split("-"), y = +a[0], mo = +a[1] - 1, dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, mo, 1)).getUTCDay() + 6) % 7, d, dd;
      var minYM = ds[0].slice(0, 7), maxYM = ds[ds.length - 1].slice(0, 7), has = MDS[mode];
      h += "<div class='amp-dfp' role='dialog' aria-label='Date range'><div class='amp-dfq'>" + [[1, "Latest day"], [7, "Last 7 days"], [14, "Last 14 days"], [30, "Last 30 days"], [0, "All dates"]].map(function (p) { return "<button type='button' data-dp='" + p[0] + "'>" + p[1] + "</button>"; }).join("") + "</div>" +
        "<div class='amp-dfc'><div class='amp-dfh'><button type='button' data-df='p'" + (dfYM <= minYM ? " disabled" : "") + " aria-label='Previous month'>‹</button><b>" + new Date(Date.UTC(y, mo, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) + "</b><button type='button' data-df='n'" + (dfYM >= maxYM ? " disabled" : "") + " aria-label='Next month'>›</button></div><div class='amp-dfg'>" +
        ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(function (w) { return "<span class='wk'>" + w + "</span>"; }).join("");
      for (d = 0; d < lead; d++) h += "<span></span>";
      for (d = 1; d <= dim; d++) {
        dd = dfYM + "-" + (d < 10 ? "0" : "") + d;
        if (!has[dd]) { h += "<span class='off' title='No data'>" + d + "</span>"; continue; }
        var lo = dfA || se.from, hi2 = dfA || se.to, inr = dd >= lo && dd <= hi2, end = dd === lo || dd === hi2;
        h += "<button type='button' data-dd='" + dd + "' class='" + (end ? "end" : inr ? "in" : "") + "'>" + d + "</button>";
      }
      h += "</div><small>" + (dfA ? "Now pick the end date." : "Pick a start date, then an end date. Greyed-out days have no data.") + "</small></div></div>";
    }
    el.innerHTML = h;
  }
  function dfApply(s) { if (s) sel[mode] = s; dfA = null; buildSP(mode); fade = 0; need = dirty = true; ui(); }
  function dfClick(e) {
    var b = e.target.closest("button"); if (!b || b.disabled || !isSheet(mode)) return;
    if (b.dataset.df === "t") { dfOpen = !dfOpen; dfA = null; dfYM = sel[mode].to.slice(0, 7); dfRender(); return; }
    if (b.dataset.df === "p" || b.dataset.df === "n") { var a = dfYM.split("-"); dfYM = new Date(Date.UTC(+a[0], +a[1] - 1 + (b.dataset.df === "n" ? 1 : -1), 1)).toISOString().slice(0, 7); dfRender(); return; }
    if (b.dataset.dp != null) { dfOpen = false; dfApply(preset(mode, +b.dataset.dp)); return; }
    if (b.dataset.dd) {
      var ds = b.dataset.dd;
      if (!dfA) { dfA = ds; sel[mode] = { from: ds, to: ds }; buildSP(mode); fade = 0; need = dirty = true; ui(); return; }
      var x = dfA < ds ? dfA : ds, z = dfA < ds ? ds : dfA; dfOpen = false; dfApply({ from: x, to: z });
    }
  }
  function dfOut(e) { if (dfOpen && !(e.target.closest && e.target.closest("#am-df"))) { dfOpen = false; dfA = null; dfRender(); } }
  function dfKey(e) { if (e.key === "Escape" && dfOpen) { dfOpen = false; dfA = null; dfRender(); } }

  /* import preview for daily exports, then the upload to the Map tab */
  var NICE = { "App opened": "Ride Requests · App opened (located)", "Ride requested": "Ride Requests · Ride requested (total)" };
  NICE[XPASS_EVENT] = "Xpass Bookings";
  function pvRender() {
    var md = document.getElementById("modal"); if (!md) return;
    if (!PV) { md.innerHTML = ""; return; }
    var have = {}, rep = 0, tot = 0, last = "", U = {};
    Object.keys(PV.scope).forEach(function (e) { PV.scope[e].forEach(function (d) { U[d] = 1; }); });
    var skip = Math.max(0, (PV.fileDays || 0) - Object.keys(U).length);
    (MAPD ? MAPD.rows : []).forEach(function (r) { have[r[1] + "|" + r[0]] = 1; });
    var lines = Object.keys(PV.scope).map(function (e) {
      var ds = PV.scope[e], n = ds.filter(function (d) { return have[slug(e) + "|" + d]; }).length, a = ds[0], b = ds[ds.length - 1];
      rep += n; tot += ds.length; if (b > last) last = b;
      return "<div><span>" + esc(NICE[e] || e) + "</span><b>" + fmt(PV.sum[e] || 0) + " unique users, summed by day · " + ds.length + (ds.length === 1 ? " day" : " days") + " with data, " + day(a) + (a === b ? "" : " to " + day(b)) + (n ? " (" + n + " already in " + TAB[PV.kind] + ")" : "") + "</b></div>";
    }).join("");
    md.innerHTML = "<div class='modal' id='am-pvw'><form id='am-pvf'><h2>Import into " + TAB[PV.kind] + "</h2><div class='dx-sum'>" +
      "<div><span>File</span><b>" + esc(PV.name) + "</b></div>" + (PV.title ? "<div><span>Chart</span><b>" + esc(PV.title) + "</b></div>" : "") +
      "<div><span>Tab</span><b>" + TAB[PV.kind] + " (" + (PV.kind === "xpass" ? "Xpass Bookings" : "Ride Requests") + ")</b></div>" +
      "<div><span>Locations</span><b>" + fmt(PV.locs) + " · " + fmt(PV.rows.length) + " non-zero day rows to save</b></div>" + lines + "</div>" +
      "<p class='dx-warn'>" + (rep ? "<b>Days already in " + TAB[PV.kind] + " are replaced</b> with this file's numbers." : "None of these days are in " + TAB[PV.kind] + " yet, so everything is added.") + " Only days with data are imported" + (skip > 0 ? " (" + fmt(skip) + " blank " + (skip === 1 ? "day" : "days") + " in the file skipped)" : "") + "; every other day is left alone.</p>" +
      (PV.capped ? "<p class='dx-warn'><b>This export hit Amplitude's 5,000-row limit,</b> so the least busy locations are missing. Export shorter date ranges (a week at a time, say) to get them; each import only replaces its own dates.</p>" : "") +
      (last >= TODAY ? "<p class='note' style='margin:0'>" + day(last) + " is today, so its numbers are probably partial. Importing a newer file later replaces it.</p>" : "") +
      (pvErr ? "<p class='dx-err'>" + esc(pvErr) + "</p>" : "") +
      "<div class='btns'><button class='btn pri' type='submit'" + (pvBusy ? " disabled" : "") + ">" + (pvBusy ? "Importing…" : "Import") + "</button><button class='btn' type='button' id='am-pvx'" + (pvBusy ? " disabled" : "") + ">Cancel</button></div></form></div>";
    function close() { if (pvBusy) return; PV = null; pvErr = ""; md.innerHTML = ""; }
    document.getElementById("am-pvx").onclick = close;
    document.getElementById("am-pvw").onclick = function (e) { if (e.target.id === "am-pvw") close(); };
    document.getElementById("am-pvf").onsubmit = function (e) { e.preventDefault(); pvSend(); };
  }
  function pvSend() {
    if (!PV || pvBusy) return; pvBusy = true; pvErr = ""; pvRender();
    var P = PV;
    fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: P.kind === "xpass" ? "xmap_import" : "map_import", scope: P.scope, rows: P.rows }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can import into " + TAB[P.kind] : (j && j.error) || "The script returned an error");
        var ds = {}; Object.keys(P.scope).forEach(function (e) { P.scope[e].forEach(function (d) { ds[d] = 1; }); }); ds = Object.keys(ds).sort();
        msg = (MODES.filter(function (m) { return m[0] === P.kind; })[0] || ["", "Map"])[1] + ": imported " + ds.length + (ds.length === 1 ? " day" : " days") + " (" + day(ds[0]) + (ds.length > 1 ? " to " + day(ds[ds.length - 1]) : "") + "), " + j.newDates + " new and " + j.replacedDates + " replaced.";
        pvBusy = false; PV = null; pvRender(); mode = P.kind; dfOpen = false;
        return mapSync().then(function () { var s = MD[mode] && MD[mode].length ? snap(mode, ds[0], ds[ds.length - 1]) : null; if (s) dfApply(s); else ui(); });
      }).catch(function (e) { pvBusy = false; pvErr = "Import failed (" + e.message + "). Nothing was changed if the sheet couldn't be reached."; pvRender(); });
  }

  /* ---------- page markup ---------- */
  var FSI = "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'/></svg>";
  var FSX = "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'/></svg>";
  function html() {
    return "<div class='card amp' id='am-card'><div class='amp-ctl' id='am-ctl'><div class='amp-head'><h2>Location heatmap<span class='mu' id='am-range'></span></h2>" +
      "<div class='btns'><button class='btn amp-fsh' type='button' id='am-hide' hidden>Hide details</button>" + (XPM.canImport() ? "<button class='btn pri' type='button' data-am='import'>Import CSV</button>" : "") + "</div></div>" +
      "<input type='file' id='am-file' accept='.csv,text/csv' multiple hidden>" +
      "<div class='amp-row'><div class='tabs' id='am-modes'>" + MODES.map(function (m) { return "<button type='button' data-m='" + m[0] + "'>" + m[1] + "</button>"; }).join("") + "</div><div class='amp-df' id='am-df' hidden></div></div>" +
      "<div class='amp-meta' id='am-meta'></div><p class='note amp-msg' id='am-msg' role='status'></p>" +
      "<div class='amp-st' id='am-stats'></div><div class='chips' id='am-seg'></div></div>" +
      "<button class='btn amp-fss' type='button' id='am-show' hidden>Show details</button>" +
      "<div class='amp-map' id='am-mp'" + (pref("darkMap") === false ? "" : " data-dk='1'") + "><div id='am-mf'></div><canvas id='am-c'></canvas>" +
      "<div class='amp-cap'><b id='am-ct'></b><span id='am-cs'></span></div>" +
      "<div class='amp-ld' id='am-ld' hidden role='status' aria-live='polite'></div>" +
      "<div class='amp-lg'><div><span>Fewer</span><span>More</span></div><i></i><div><span>Relative to area in view</span></div></div>" +
      "<div class='amp-zm'><button type='button' id='am-fs' aria-label='Full screen' title='Full screen'>" + FSI + "</button><button type='button' id='am-zi' aria-label='Zoom in'>+</button><button type='button' id='am-zo' aria-label='Zoom out'>−</button></div></div>" +
      "<div class='amp-dis' id='am-dis'></div></div>";
  }

  /* ---------- UI refresh ---------- */
  function st(b, l) { return "<div><b>" + b + "</b><span>" + l + "</span></div>"; }
  function ui() {
    if (dead || !q("mp")) return;
    var c = {};
    ORDER.forEach(function (k) { c[k] = cnt(k); });
    Array.prototype.forEach.call(q("modes").children, function (b) { b.className = b.dataset.m === mode ? "on" : ""; });
    q("seg").innerHTML = "";
    ORDER.forEach(function (k) {
      var b = document.createElement("button"); b.type = "button"; b.className = "chip" + (k === cur ? " on" : "");
      b.innerHTML = (k === "all" ? "All" : REG[k].n) + "<small>" + fmt(c[k]) + "</small>"; b.onclick = function () { fly(k); }; q("seg").appendChild(b);
    });
    q("ct").textContent = REG[cur].n;
    var n = pts().filter(function (p) { return cur === "all" || inR(p.lng, p.lat, cur); }).length;
    uiSheet(c, n); ld(); dfRender(); fsUi();
  }
  function uiSheet(c, n) {
    var m = mode, S = MS[m] || {}, has = (MD[m] || []).length > 0, cfg = SHEET[m];
    q("range").textContent = selText(m);
    q("meta").innerHTML = "<span>Source: <b>" + TAB[m] + " tab</b></span><span class='chip" + (has ? " good" : "") + "'>" + (mapBusy ? "Loading…" : MAPD ? "Synced " + stamp(MAPD.at) : "Not loaded") + "</span>" +
      (MAPD && MAPD.imported ? "<span>Last import: <b>" + stamp(Date.parse(MAPD.imported)) + "</b></span>" : "") + (has ? "<span>Data: <b>" + day(MD[m][0]) + " – " + day(MD[m][MD[m].length - 1]) + "</b></span>" : "") +
      "<span>Metric: <b>" + cfg.metric + "</b></span><a href='#' data-ms='1'>" + (mapBusy ? "Refreshing…" : "Refresh") + "</a>";
    q("msg").textContent = mapErr || msg;
    q("cs").textContent = has ? fmt(c[cur]) + " " + cfg.unit + " at " + fmt(n) + " spots" + (fs ? " · " + selText(m) : "") : mapBusy ? "Loading the " + TAB[m] + " tab…" : "No data yet. Import the Amplitude CSV.";
    q("stats").innerHTML = (m === "open" ? st(fmt(S.req || 0), "Ride requests (total, no location in export)") + st(fmt(S.located || 0), "App opens with location")
      : st(fmt((S.located || 0) + (S.none || 0)), "Xpass bookings") + st(fmt(S.located || 0), "With location")) + st(fmt(S.days || 0), "Days with data in range");
    q("dis").innerHTML = "<p><b>Disclaimer:</b> Daily unique users are added up across the selected days, so someone counted on three days counts three times." +
      (m === "open" ? " The map shows where users opened the app; ride requests carry no location in this export, so they are a total only." : " " + fmt(S.none || 0) + " Xpass bookings in this range have no location.") +
      " Regional counts use approximate bounding boxes, " + fmt(S.outside || 0) + " located users fall outside the Philippines and are not shown, and heat colors are relative to the area in view. Amplitude caps each export at 5,000 rows, so export long periods in shorter pieces to keep the quieter spots.</p>";
  }

  /* ---------- camera ---------- */
  function pct(P, key, f) {
    var a = P.map(function (x) { return [x[key], x.n]; }).sort(function (x, y) { return x[0] - y[0]; }), t = a.reduce(function (s, x) { return s + x[1]; }, 0), c = 0, i;
    for (i = 0; i < a.length; i++) { c += a[i][1]; if (c >= t * f) return a[i][0]; }
    return a[a.length - 1][0];
  }
  function allB() {
    var P = pts(); if (!P.length) return FALL;
    var w = pct(P, "lng", .005), e = pct(P, "lng", .995), s = pct(P, "lat", .005), n = pct(P, "lat", .995), dx = Math.max((e - w) * .08, .15), dy = Math.max((n - s) * .08, .15);
    return [w - dx, s - dy, e + dx, n + dy];
  }
  function fitZ(b) { return Math.max(4, Math.log2(Math.min(W * .82 / (Math.abs(U(b[2]) - U(b[0])) * 256), H * .82 / (Math.abs(V(b[1]) - V(b[3])) * 256)))); }
  function target(k) { var b = k === "all" ? allB() : REG[k].b; return { u: U((b[0] + b[2]) / 2), v: (V(b[1]) + V(b[3])) / 2, z: fitZ(b) }; }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function fly(k) { cur = k; anim = { from: Object.assign({}, view), to: target(k), t0: performance.now(), d: 1600 }; ui(); }
  function step(to) { anim = { from: Object.assign({}, view), to: to, t0: performance.now(), d: 500 }; }
  function cam() { return { center: [view.u * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * view.v))) * 180 / Math.PI], zoom: view.z - 1 }; }

  /* ---------- heat layer ---------- */
  var LUT = new Uint8ClampedArray(1024), stops = [[0, [20, 30, 120, 0]], [.15, [60, 40, 170, 115]], [.35, [200, 40, 140, 180]], [.55, [255, 100, 60, 215]], [.75, [255, 180, 40, 235]], [1, [255, 245, 170, 248]]];
  (function () { for (var i = 0; i < 256; i++) { var t = i / 255, k = 0; while (k < 4 && t > stops[k + 1][0]) k++; var a = stops[k], b = stops[k + 1], f = (t - a[0]) / (b[0] - a[0]); for (var c = 0; c < 4; c++) LUT[i * 4 + c] = a[1][c] + (b[1][c] - a[1][c]) * f; } })();
  function kernel(R) { if (kr === R) return ker; kr = R; var n = 2 * R + 1; ker = new Float32Array(n * n); for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { var d = Math.hypot(x - R, y - R) / R; ker[y * n + x] = d < 1 ? (1 - d * d) * (1 - d * d) : 0; } return ker; }
  function renderHeat() {
    if (!gr) return;
    var S = 256 * Math.pow(2, view.z), ox = CWd / 2 - view.u * S, oy = CHd / 2 - view.v * S, sp = mode === "xpass";
    var r = Math.max(8, Math.min(sp ? 48 : 34, (sp ? 11 : 7) + (view.z - 7) * 3.5)), R = Math.max(3, Math.round(r / GS)), K = kernel(R), n = 2 * R + 1, P = pts();
    var al = sp ? 1 : Math.min(1, Math.max(.25, .5 / Math.pow(2, Math.max(0, view.z - 7) * .15))); gr.fill(0);
    for (var i = 0; i < P.length; i++) {
      var p = P[i], gx = Math.round((ox + p.u * S) / GS), gy = Math.round((oy + p.v * S) / GS);
      if (gx < -R || gy < -R || gx >= GW + R || gy >= GH + R) continue;
      var w = Math.sqrt(p.n) * al;
      for (var y = Math.max(0, gy - R); y <= Math.min(GH - 1, gy + R); y++) for (var x = Math.max(0, gx - R); x <= Math.min(GW - 1, gx + R); x++) gr[y * GW + x] += w * K[(y - gy + R) * n + (x - gx + R)];
    }
    var mx = 0; for (i = 0; i < gr.length; i++) if (gr[i] > mx) mx = gr[i];
    hv = { u: view.u, v: view.v, z: view.z }; if (mx <= 0) { sx.clearRect(0, 0, GW, GH); return; }
    var ref = mx * .85, im = sx.createImageData(GW, GH), dd = im.data;
    for (i = 0; i < gr.length; i++) { var t = gr[i] / ref; if (t < .02) continue; t = Math.pow(Math.min(1, t), .6); var j = (t * 255 | 0) * 4, o = i * 4; dd[o] = LUT[j]; dd[o + 1] = LUT[j + 1]; dd[o + 2] = LUT[j + 2]; dd[o + 3] = LUT[j + 3]; }
    sx.putImageData(im, 0, 0);
  }
  function compose() {
    if (!ctx) return; ctx.setTransform(D, 0, 0, D, 0, 0); ctx.clearRect(0, 0, W, H); if (!hv) return;
    var S = 256 * Math.pow(2, view.z), k = S / (256 * Math.pow(2, hv.z)), x = W / 2 + (hv.u - view.u) * S - CWd * k / 2, y = H / 2 + (hv.v - view.v) * S - CHd * k / 2;
    ctx.globalAlpha = fade * .92; ctx.imageSmoothingQuality = "high"; ctx.drawImage(sm, x, y, CWd * k, CHd * k); ctx.globalAlpha = 1;
  }
  function resize() {
    var m = q("mp"); if (dead || !m) return;
    var r = m.getBoundingClientRect(); W = r.width; H = r.height; D = Math.min(window.devicePixelRatio || 1, 2); if (fm) fm.resize();
    cv.width = W * D; cv.height = H * D; GW = Math.ceil(W * PAD / GS); GH = Math.ceil(H * PAD / GS); CWd = GW * GS; CHd = GH * GS; sm.width = GW; sm.height = GH; gr = new Float32Array(GW * GH);
    need = true; if (!anim) view = target(cur); if (fm) fm.jumpTo(cam()); dirty = true;
  }
  function loop(now) {
    if (dead) return; var ch = false;
    if (anim) {
      var t = Math.min(1, (now - anim.t0) / anim.d), e = ease(t);
      ["u", "v", "z"].forEach(function (k) { view[k] = anim.from[k] + (anim.to[k] - anim.from[k]) * e; });
      if (fm) { fm.jumpTo(cam()); fm.redraw(); } if (t >= 1) anim = null; ch = need = true;
    }
    if (fade < 1) { fade = Math.min(1, fade + .06); ch = true; }
    if (need && now - lastR > 80) { need = false; lastR = now; renderHeat(); ch = true; }
    if (ch || dirty) { dirty = false; compose(); }
    raf = requestAnimationFrame(loop);
  }
  function readMap() { if (anim || !fm) return; var c = fm.getCenter(); view = { u: U(c.lng), v: V(c.lat), z: fm.getZoom() + 1 }; need = true; compose(); }

  /* ---------- base map ---------- */
  function loadML() {
    if (window.maplibregl) return Promise.resolve();
    return new Promise(function (ok, no) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css"; document.head.appendChild(l);
      var s = document.createElement("script"); s.src = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }
  function initMap() {
    var my = gen;
    loadML().then(function () {
      if (dead || my !== gen || !q("mf")) return;
      fm = new maplibregl.Map(Object.assign({ container: "am-mf", style: "https://tiles.openfreemap.org/styles/positron", attributionControl: { compact: true }, dragRotate: false }, cam()));
      fm.touchZoomRotate.disableRotation(); fm.on("move", readMap); fm.on("load", function () { mapReady = true; ld(); });
    }, function () { mapReady = true; ld(); if (!dead && q("cs")) q("cs").textContent = "Could not load the map. Check your internet connection and reload."; });
  }
  function ld() {
    var el = q("ld"); if (!el) return;
    if (mapReady) { el.hidden = true; return; }
    el.hidden = false; el.className = "amp-ld"; el.innerHTML = "<div class='amp-ld-in'><div class='amp-ld-t'><b>Loading the map…</b></div></div>";
  }

  /* ---------- import ---------- */
  function importFiles(files) {
    var list = Array.prototype.slice.call(files), out = [], daily = [];
    return list.reduce(function (p, f) {
      return p.then(function () { return f.text(); }).then(function (t) { var r = parseFile(t, f.name); if (r.error) out.push(r.error); else daily.push(r); });
    }, Promise.resolve()).then(function () {
      var kinds = {}; daily.forEach(function (d) { kinds[d.kind] = 1; });
      if (Object.keys(kinds).length > 1) { out.push("Import Ride Requests and Xpass Bookings files separately."); daily = []; }
      msg = out.join(" "); ui();
      if (daily.length) { PV = mergeDaily(daily); pvErr = ""; pvRender(); }
    });
  }

  /* ---------- full screen: the card covers the window (and goes truly full screen where the browser allows),
     the controls float over the map, and Hide details tucks them away ---------- */
  function fsUi() {
    var c = q("card"); if (!c) return;
    c.classList.toggle("amp-full", fs); c.classList.toggle("amp-hid", fs && fsHide);
    q("hide").hidden = !fs; q("show").hidden = !(fs && fsHide);
    var b = q("fs"); b.innerHTML = fs ? FSX : FSI; b.setAttribute("aria-label", fs ? "Exit full screen" : "Full screen"); b.title = fs ? "Exit full screen (Esc)" : "Full screen";
    document.body.style.overflow = fs ? "hidden" : "";
  }
  function setFs(on) {
    if (fs === !!on) return; fs = !!on; fsHide = false; dfOpen = false; fsUi(); ui();
    var c = q("card"), d = document;
    try {
      if (fs && c.requestFullscreen && !d.fullscreenElement) c.requestFullscreen().catch(function () {});
      else if (!fs && d.fullscreenElement && d.exitFullscreen) d.exitFullscreen().catch(function () {});
    } catch (e) {}
  }
  function fsChange() { if (!document.fullscreenElement && fs) { fs = false; fsHide = false; fsUi(); ui(); } }
  function fsKey(e) { if (e.key === "Escape" && fs && !dfOpen && !PV) setFs(false); } /* in true full screen the browser also leaves it on Esc */

  /* ---------- lifecycle ---------- */
  function mount() {
    load(); dead = false; gen++; mapReady = false; anim = null; hv = null; fade = 1; fm = null;
    if (!inited) { cur = AREA[pref("area")] || "metro"; inited = true; }
    view = { u: U(121), v: V(13.5), z: 7 };
    sm = document.createElement("canvas"); sx = sm.getContext("2d"); cv = q("c"); ctx = cv.getContext("2d");
    mapLoad(); buildAll();
    q("fs").onclick = function () { setFs(!fs); };
    q("hide").onclick = function () { fsHide = true; dfOpen = false; fsUi(); dfRender(); };
    q("show").onclick = function () { fsHide = false; fsUi(); };
    document.addEventListener("fullscreenchange", fsChange); document.addEventListener("keydown", fsKey);
    q("df").onclick = dfClick; document.addEventListener("mousedown", dfOut); document.addEventListener("keydown", dfKey);
    q("meta").onclick = function (e) { if (e.target.closest("[data-ms]")) { e.preventDefault(); mapSync(); } };
    Array.prototype.forEach.call(q("modes").children, function (b) { b.onclick = function () { mode = b.dataset.m; dfOpen = false; dfA = null; msg = ""; fade = 0; ui(); dirty = need = true; }; });
    var file = q("file");
    document.querySelector("[data-am='import']").onclick = function () { file.click(); };
    file.onchange = function () { if (file.files.length) importFiles(file.files).then(function () { file.value = ""; }); };
    clearTimeout(mapTO); mapTO = setTimeout(function () { if (!mapReady) { mapReady = true; ld(); } }, 12000);
    q("zi").onclick = function () { step(Object.assign({}, view, { z: Math.min(18, view.z + 1) })); };
    q("zo").onclick = function () { step(Object.assign({}, view, { z: Math.max(3, view.z - 1) })); };
    ro = new ResizeObserver(resize); ro.observe(q("mp"));
    resize(); ui(); raf = requestAnimationFrame(loop); initMap();
    mapSync();
  }
  function unmount() {
    if (dead) return; dead = true; gen++; clearTimeout(mapTO); cancelAnimationFrame(raf);
    document.removeEventListener("mousedown", dfOut); document.removeEventListener("keydown", dfKey);
    document.removeEventListener("fullscreenchange", fsChange); document.removeEventListener("keydown", fsKey); if (fs) setFs(false);
    if (ro) { ro.disconnect(); ro = null; } if (fm) { try { fm.remove(); } catch (e) {} fm = null; }
  }
  function wipe() { MAPD = null; MD = {}; SP = {}; sel = {}; PV = null; try { localStorage.removeItem(KEY); localStorage.removeItem(MKEY); localStorage.removeItem("xpm_amp_geo"); localStorage.removeItem("xpm_amp_lim"); } catch (e) {} }

  window.AMP = { html: html, mount: mount, unmount: unmount, wipe: wipe, parseFile: parseFile, parseCSV: parseCSV };
})();
/* ---------- page: sign-in and sidebar come from shell.js ---------- */
XPM.ready(function () {
  document.querySelector("#main").innerHTML = "<div class='view'><div class='top'><div><h1>Demand Heatmap</h1><p class='sub'>Where passengers open the app to request rides, and where Xpass buyers book. Built from Amplitude exports.</p></div></div>" + AMP.html() + "</div>";
  AMP.mount();
});
