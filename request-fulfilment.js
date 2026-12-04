/* Xpress Marketing: Request Fulfilment (Data group). Standalone page; sign-in and sidebar come from shell.js.
 * Data: the "AMP Req" tab, read with ?source=amp_req (Code.gs). Rows: Date | Region | Event | Ride type | Unique users | Imported.
 * Import: the Amplitude export "Daily Unique Users by Region and Service (Ride Type)" (a CSV with one column per date).
 * The file is read here, turned into one row per date, region, event and ride type, and sent to Code.gs (POST amp_import).
 * Every date in the file replaces whatever AMP Req already had for that date.
 * Dashboard: Ride Requests, Ride Completed and Fulfilled (%) for a day, week or month against the one before, filtered by area and
 * service, with a target and a status set by hand on each row (datakit.js). */
(function () {
  "use strict";
  var KEY = "xpm_ampreq", SHOW = 500, D = null, busy = "", err = "", msg = "", P = null;
  var TODAY = (function () { var n = new Date(); return n.getFullYear() + "-" + ("0" + (n.getMonth() + 1)).slice(-2) + "-" + ("0" + n.getDate()).slice(-2); })();

  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function N(n) { return Math.round(n || 0).toLocaleString("en-US"); }
  function day(s) { var a = s.split("-"); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} }
  var EVN = { requested: "Ride requested", completed: "Ride completed" };

  /* ---------- reading the Amplitude CSV ---------- */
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
  function evName(s) { s = String(s || ""); return /request/i.test(s) ? "Ride requested" : /complet/i.test(s) ? "Ride completed" : s.replace(/\s*\(.*$/, "").trim() || "Event"; }
  /* Header row is "Segment, Event, ride_type, ride_type, 2026-09-01, …". The ride type sits in whichever ride_type column is filled. */
  function parseAmp(text, name) {
    var rows = parseCSV(text), hi = -1, i, k;
    for (i = 0; i < rows.length; i++) if (/^segment$/i.test((rows[i][0] || "").trim()) && /^event$/i.test((rows[i][1] || "").trim())) { hi = i; break; }
    if (hi < 0) throw new Error("This doesn't look like the Amplitude export: no \"Segment, Event\" header row was found.");
    var h = rows[hi], dc = [];
    for (k = 2; k < h.length; k++) if (/^\d{4}-\d{2}-\d{2}$/.test(h[k].trim())) dc.push([k, h[k].trim()]);
    if (!dc.length) throw new Error("The header row has no date columns (yyyy-mm-dd).");
    var first = dc[0][0], out = [], regions = {}, events = {}, lines = 0, sum = { "Ride requested": 0, "Ride completed": 0 };
    for (i = hi + 1; i < rows.length; i++) {
      var r = rows[i]; if (r.length <= first || !(r[0] || "").trim()) continue;
      var reg = r[0].trim(), ev = evName(r[1]), type = r.slice(2, first).map(function (x) { return x.trim(); }).filter(Boolean)[0] || "(none)";
      lines++; regions[reg] = 1; events[ev] = 1;
      dc.forEach(function (c) { var v = parseFloat(String(r[c[0]] || "").replace(/[^0-9.\-]/g, "")); v = isFinite(v) ? v : 0; out.push([c[1], reg, ev, type, v]); if (ev in sum) sum[ev] += v; });
    }
    if (!lines) throw new Error("The file has a header but no data rows.");
    var title = ""; for (i = 0; i < hi; i++) { var t = (rows[i][0] || "").trim(); if (t && !/^https?:/i.test(t)) { title = t; break; } }
    return { name: name, title: title, dates: dc.map(function (c) { return c[1]; }), rows: out, lines: lines, regions: Object.keys(regions), events: Object.keys(events), sum: sum };
  }

  /* ---------- sheet: read and import ---------- */
  function sync() {
    if (busy) return; busy = "load"; err = ""; draw();
    return fetch(XPM.feed("source=amp_req&t=" + Date.now())).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source !== "amp_req") throw new Error("Redeploy Code.gs as a new version so it can read the AMP Req tab");
      D = { at: Date.now(), imported: j.imported || "", rows: j.rows || [] }; save();
    }).catch(function (e) { err = "Could not load AMP Req (" + e.message + ")."; }).then(function () { busy = ""; draw(); });
  }
  function send() {
    if (!P || busy) return; busy = "import"; err = ""; msg = ""; drawModal();
    fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: "amp_import", dates: P.dates, rows: P.rows }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can import into AMP Req" : (j && j.error) || "The script returned an error");
        msg = "Imported " + P.dates.length + (P.dates.length === 1 ? " day (" : " days (") + day(P.dates[0]) + " to " + day(P.dates[P.dates.length - 1]) + "): " + j.newDates + " new, " + j.replacedDates + " replaced. AMP Req now has " + N(j.total) + " rows.";
        P = null; $("#modal").innerHTML = ""; busy = ""; return sync();
      }).catch(function (e) { busy = ""; err = "Import failed (" + e.message + "). Nothing was changed if the sheet couldn't be reached."; drawModal(); });
  }
  function pick(file) {
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      try { P = parseAmp(String(rd.result || ""), file.name); err = ""; drawModal(); }
      catch (e) { P = null; err = file.name + ": " + e.message; draw(); }
    };
    rd.onerror = function () { err = "Could not read " + file.name + "."; draw(); };
    rd.readAsText(file);
  }

  /* ---------- import preview ---------- */
  function drawModal() {
    var md = $("#modal"); if (!md) return;
    if (!P) { md.innerHTML = ""; return; }
    var have = {}, n = 0; (D ? D.rows : []).forEach(function (r) { have[r[0]] = 1; });
    P.dates.forEach(function (d) { if (have[d]) n++; });
    var a = P.dates[0], b = P.dates[P.dates.length - 1], go = busy === "import";
    md.innerHTML = "<div class='modal' id='imw'><form id='imf'><h2>Import into AMP Req</h2>" +
      "<div class='dx-sum'><div><span>File</span><b>" + esc(P.name) + "</b></div>" + (P.title ? "<div><span>Chart</span><b>" + esc(P.title) + "</b></div>" : "") +
      "<div><span>Dates</span><b>" + day(a) + " to " + day(b) + " (" + P.dates.length + " days)</b></div>" +
      "<div><span>Regions</span><b>" + esc(P.regions.join(", ")) + "</b></div>" +
      "<div><span>Rows</span><b>" + P.lines + " ride type lines → " + N(P.rows.length) + " sheet rows</b></div>" +
      "<div><span>Unique users</span><b>" + N(P.sum["Ride requested"]) + " requested · " + N(P.sum["Ride completed"]) + " completed</b></div></div>" +
      "<p class='dx-warn'>" + (D ? (n ? "<b>" + n + " of these " + P.dates.length + " dates are already in AMP Req.</b> Their old rows are replaced with this file's numbers; " + (P.dates.length - n) + " dates are new." : "None of these dates are in AMP Req yet, so everything is added.") : "Any of these dates already in AMP Req are replaced with this file's numbers.") + " Dates outside the file are left alone.</p>" +
      (b >= TODAY ? "<p class='note' style='margin:0'>" + day(b) + " is today, so its numbers are probably partial. Import a newer file later and it will be replaced.</p>" : "") +
      (err ? "<p class='dx-err'>" + esc(err) + "</p>" : "") +
      "<div class='btns'><button class='btn pri' type='submit'" + (go ? " disabled" : "") + ">" + (go ? "Importing…" : "Import") + "</button><button class='btn' type='button' id='imx'" + (go ? " disabled" : "") + ">Cancel</button></div></form></div>";
    function close() { if (busy === "import") return; P = null; err = ""; md.innerHTML = ""; draw(); }
    $("#imx").onclick = close;
    $("#imw").onclick = function (e) { if (e.target.id === "imw") close(); };
    $("#imf").onsubmit = function (e) { e.preventDefault(); send(); };
  }

  /* ---------- dashboard ---------- */
  var PKEY = "xpm_rf_prefs", PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.view = PF.view || "week"; PF.area = PF.area || "all"; PF.svc = PF.svc || "all"; PF.per = PF.per || {};
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }
  var VIEWS = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]];
  var AREAS = [["all", "All"], ["metro", "Metro Manila"], ["bataan", "Bataan"], ["pampanga", "Pampanga"]];
  /* Amplitude names ride types differently for the two events (requests say "Fastest", completions "Fastest 2W" / "Fastest 4W",
     "EV Taxi", "EV Moto"), so each ride type is grouped into a service. */
  var SVCS = [["all", "All services"], ["moto", "Moto", "Moto, EV Moto"], ["fastest", "Fastest", "Fastest, 2W, 4W"], ["taxi", "Taxi", "Taxi, EV Taxi"], ["sedan", "Sedan"], ["suv", "SUV"], ["other", "Other"]];
  function svcOf(t) { t = String(t || "").toLowerCase(); return /fastest/.test(t) ? "fastest" : /moto/.test(t) ? "moto" : /taxi/.test(t) ? "taxi" : /sedan/.test(t) ? "sedan" : /suv/.test(t) ? "suv" : "other"; }
  function label(list, k) { return (list.filter(function (x) { return x[0] === k; })[0] || list[0])[1]; }

  function model() {
    var rows = D ? D.rows : [], v = PF.view, dd = {}, keys = {}, i;
    rows.forEach(function (r) { dd[r[0]] = 1; keys[XDK.pkey(r[0], v)] = 1; });
    keys = Object.keys(keys).sort();
    var cur = keys.indexOf(PF.per[v]) > -1 ? PF.per[v] : keys[keys.length - 1], prv = cur ? XDK.prev(cur, v) : null;
    function sum(k) {
      var set = {}, o = { req: 0, comp: 0, days: 0 }; if (!k) return o;
      XDK.pdays(k, v).forEach(function (d) { set[d] = 1; if (dd[d]) o.days++; });
      for (i = 0; i < rows.length; i++) {
        var r = rows[i]; if (!set[r[0]]) continue;
        if (PF.area !== "all" && r[1] !== PF.area) continue;
        if (PF.svc !== "all" && svcOf(r[4]) !== PF.svc) continue;
        if (r[3] === "requested") o.req += r[5]; else if (r[3] === "completed") o.comp += r[5];
      }
      o.ful = o.req ? o.comp / o.req * 100 : null; o.len = XDK.pdays(k, v).length; return o;
    }
    var svcs = {}; rows.forEach(function (r) { svcs[svcOf(r[4])] = 1; });
    return { keys: keys, cur: cur, prv: prv, a: sum(cur), b: sum(prv), svcs: svcs, days: Object.keys(dd).sort() };
  }
  function part(o) { return o.days < o.len ? o.days + " of " + o.len + " days" : ""; }
  function dash() {
    var M = model(), v = PF.view;
    if (!M.cur) return "<div class='card'><h2>Request fulfilment</h2><div class='empty'>" + (busy === "load" ? "Loading…" : "No data yet. Import the Amplitude CSV.") + "</div></div>";
    var dd = {}; M.days.forEach(function (d) { dd[d] = 1; });
    function partOf(k) { var n = XDK.pdays(k, v).filter(function (d) { return dd[d]; }).length, L = XDK.pdays(k, v).length; return n < L ? n + " of " + L + " days" : ""; }
    var svcOpts = SVCS.filter(function (s) { return s[0] === "all" || M.svcs[s[0]] || s[0] === PF.svc; });
    var ctx = [label(AREAS, PF.area) === "All" ? "All areas" : label(AREAS, PF.area), label(SVCS, PF.svc)].join(" · ");
    var tk = function (k) { return "rf|" + v + "|" + PF.area + "|" + PF.svc + "|" + k; };
    var h = "<div class='card'><h2>Request fulfilment<span class='mu'>" + XDK.esc(ctx) + "</span></h2><div class='dk-bar'>" +
      "<div class='dk-f'><span>View</span>" + XDK.seg("rf-view", VIEWS, v) + "</div>" +
      "<div class='dk-f'><span>" + (v === "day" ? "Day" : v === "week" ? "Week" : "Month") + "</span>" + XDK.picker("rf-pp", v, M.keys, M.cur, partOf) + "</div>" +
      "<div class='dk-f'><span>Area</span>" + XDK.seg("rf-area", AREAS, PF.area) + "</div>" +
      "<div class='dk-f'><span>Service</span>" + XDK.dd("rf-svc", svcOpts, PF.svc) + "</div></div>";
    h += XDK.table({
      id: "rf-t", view: v, curNote: XDK.plabel(M.cur, v) + (part(M.a) ? " · " + part(M.a) : ""), prevNote: XDK.plabel(M.prv, v) + (M.b.days ? (part(M.b) ? " · " + part(M.b) : "") : " · no data"),
      rows: [
        { k: "req", label: "Ride Requests", u: "n", cur: M.a.req, prev: M.b.days ? M.b.req : null, info: "Unique users who requested a ride (excluding e-trikes), added up day by day." },
        { k: "comp", label: "Ride Completed", u: "n", cur: M.a.comp, prev: M.b.days ? M.b.comp : null, info: "Unique users who completed a ride (excluding e-trikes), added up day by day." },
        { k: "ful", label: "Fulfilled (%)", u: "pc", cur: M.a.ful, prev: M.b.days ? M.b.ful : null, info: "Ride Completed ÷ Ride Requests." }
      ],
      tkey: tk, skey: function (k) { return tk(k) + "|" + M.cur; }, onChange: draw
    });
    h += "<ul class='dk-notes'>" + (part(M.a) ? "<li>The " + (v === "day" ? "day" : v) + " on screen has data for " + part(M.a) + ", so it isn't complete yet; the change compares it with the full " + (v === "week" ? "week" : v === "month" ? "month" : "day") + " before.</li>" : "") +
      "<li>Unique users are counted per day and added up, so a passenger who requests on two days counts twice.</li>" +
      "<li>Services group the ride types: Moto includes EV Moto, Fastest includes Fastest 2W and 4W, Taxi includes EV Taxi.</li>" +
      "<li>Targets apply to this view, area and service. Statuses are set per " + (v === "day" ? "day" : v) + ". Both are saved in this browser.</li></ul></div>";
    return h;
  }
  XDK.onPick("rf-view", function (x) { PF.view = x; savePF(); draw(); });
  XDK.onPick("rf-pp", function (x) { PF.per[PF.view] = x; savePF(); draw(); });
  XDK.onPick("rf-area", function (x) { PF.area = x; savePF(); draw(); });
  XDK.onPick("rf-svc", function (x) { PF.svc = x; savePF(); draw(); });

  /* ---------- page ---------- */
  function draw() {
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>";
    var rows = D ? D.rows : [], ds = {}, i;
    rows.forEach(function (r) { ds[r[0]] = 1; });
    var days = Object.keys(ds).sort(), ld = busy === "load";
    var st = ld ? "Loading AMP Req…" : D ? "AMP Req: " + (days.length ? XDK.dlab(days[0], 1) + " to " + XDK.dlab(days[days.length - 1], 1) + " · " : "") + "refreshed " + stamp(D.at) + (D.imported ? " · last import " + stamp(Date.parse(D.imported)) : "") : "Press Refresh to load the AMP Req tab.";
    var h = "<div class='top'><div><h1>Request Fulfilment</h1><p class='sub'>" + esc(st) + "</p></div><div class='btns'>" +
      "<label class='btn pri dx-file'>Import CSV<input type='file' id='imp' accept='.csv,text/csv'" + (busy ? " disabled" : "") + "></label>" +
      "<button class='btn' id='rf'" + (busy ? " disabled" : "") + ">" + (ld ? "Refreshing…" : "Refresh") + "</button></div></div>";
    if (err && !P) h += "<p class='dx-err'>" + esc(err) + "</p>";
    if (msg) h += "<p class='dx-ok'>" + esc(msg) + "</p>";
    h += dash();
    var shown = [];
    for (i = rows.length - 1; i >= 0 && shown.length < SHOW; i--) shown.push(rows[i]);
    if (shown.length) h += "<div class='card'><details class='dk-raw'><summary>Raw rows in AMP Req (" + N(rows.length) + (rows.length > SHOW ? ", newest " + SHOW + " shown" : "") + ")</summary>" +
      "<div class='wrap rw'><table><tr><th>Date</th><th>Region</th><th>Event</th><th>Ride type</th><th class='n'>Unique users</th></tr>" +
      shown.map(function (r) { return "<tr><td>" + day(r[0]) + "</td><td>" + esc(r[2]) + "</td><td>" + esc(EVN[r[3]] || r[3]) + "</td><td>" + esc(r[4]) + "</td><td class='n'>" + N(r[5]) + "</td></tr>"; }).join("") + "</table></div></details></div>";
    h += "<p class='note'>Import the Amplitude chart \"Daily Unique Users by Region and Service (Ride Type)\" as CSV. Each date in the file replaces that date's rows in AMP Req, so overlapping exports are safe.</p>";
    var open = $("#dxv details.dk-raw") && $("#dxv details.dk-raw").open;
    $("#dxv").innerHTML = h;
    if (open && $("#dxv details.dk-raw")) $("#dxv details.dk-raw").open = true;
    $("#rf").onclick = sync;
    $("#imp").onchange = function () { var f = this.files && this.files[0]; this.value = ""; msg = ""; pick(f); };
  }

  XPM.reentrant = true;
  XPM.onLock(function () { D = null; P = null; err = msg = busy = ""; });
  XPM.ready(function () { load(); draw(); sync(); });
})();
