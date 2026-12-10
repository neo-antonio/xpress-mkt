/* Xpress Marketing: Request Fulfilment (Data group). Standalone page; sign-in and sidebar come from shell.js.
 * Data: four tabs read with ?source=amp_req (Code.gs). Rows: Date | Region | Event | Ride type | Events (or Unique users) | Imported.
 *   AMP Req    daily events: every Ride requested and Ride completed (Amplitude "Totals", daily)
 *   AMP uReqD  daily unique users, AMP uReqW weekly unique users, AMP uReqM monthly unique users (Amplitude "Uniques")
 * Import: an Amplitude CSV (one column per date). The app reads whether it's Totals or Uniques and daily, weekly or monthly,
 * and sends it to that tab (POST amp_import with kind). Every date in the file replaces what the tab already had for that date.
 * Dashboard, for a day, week or month against the one before, by area and service group:
 *   Fulfilment: Ride Requests, Unique User Ride Requests, Ride Completed, Fulfilment Rate (+ Fastest 2W / 4W)
 *   Frequency:  Booking Frequency (requests ÷ unique requesters), Ride per User (completions ÷ unique completers)
 * Unique users can be counted per day, week or month (no coarser than the view). Targets and statuses are set by hand (datakit.js). */
(function () {
  "use strict";
  var KEY = "xpm_ampreq", SHOW = 500, D = null, busy = "", err = "", msg = "", P = null;
  var TODAY = (function () { var n = new Date(); return n.getFullYear() + "-" + ("0" + (n.getMonth() + 1)).slice(-2) + "-" + ("0" + n.getDate()).slice(-2); })();

  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function N(n) { return Math.round(n || 0).toLocaleString("en-US"); }
  function day(s) { var a = s.split("-"); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } if (D && !D.uday) D = null; } /* an older layout */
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
  var KINDS = { ev: ["AMP Req", "daily events"], uday: ["AMP uReqD", "daily unique users"], uweek: ["AMP uReqW", "weekly unique users"], umonth: ["AMP uReqM", "monthly unique users"] };
  var PERN = { day: "day", week: "week", month: "month" }, PNAME = { day: "Daily", week: "Weekly", month: "Monthly" };
  function gap(a, b) { var x = a.split("-"), y = b.split("-"); return Math.round((Date.UTC(+y[0], +y[1] - 1, +y[2]) - Date.UTC(+x[0], +x[1] - 1, +x[2])) / 864e5); }
  /* Amplitude export: a "Totals" or "Uniques" line, the events under it, then "Segment, [Event,] ride_type, ride_type, <dates>".
     Requests carry the first ride_type, completions the second. Without an Event column the event is the line under Totals/Uniques.
     Daily, weekly or monthly is read from the spacing of the date columns (and the chart title when there is only one). */
  function parseAmp(text, name) {
    var rows = parseCSV(text), hi = -1, i, k, metric = "", evLine = "";
    for (i = 0; i < rows.length; i++) {
      var c0 = (rows[i][0] || "").trim();
      if (/^segment$/i.test(c0)) { hi = i; break; }
      if (/^(uniques|totals)$/i.test(c0)) { metric = c0.toLowerCase(); evLine = (rows[i + 1] || [])[0] || ""; }
    }
    if (hi < 0) throw new Error("This doesn't look like the Amplitude export: no \"Segment\" header row was found.");
    if (!metric) throw new Error("The file doesn't say whether it's Totals (events) or Uniques (unique users). Export it from Amplitude again with that line.");
    var h = rows[hi], dc = [], ec = -1;
    for (k = 1; k < h.length; k++) { var x = h[k].trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(x)) dc.push([k, x]); else if (/^event$/i.test(x)) ec = k; }
    if (!dc.length) throw new Error("The header row has no date columns (yyyy-mm-dd).");
    var title = ""; for (i = 0; i < hi; i++) { var t = (rows[i][0] || "").trim(); if (t && !/^https?:/i.test(t)) { title = t; break; } }
    var per = "day";
    if (dc.length > 1) { var g = gap(dc[0][1], dc[1][1]); per = g === 7 ? "week" : g >= 28 && g <= 31 ? "month" : "day"; }
    else if (/week/i.test(title)) per = "week"; else if (/month/i.test(title)) per = "month";
    var first = dc[0][0], out = [], regions = {}, lines = 0, sum = { "Ride requested": 0, "Ride completed": 0 }, types = {};
    for (i = hi + 1; i < rows.length; i++) {
      var r = rows[i]; if (r.length <= first || !(r[0] || "").trim()) continue;
      var reg = r[0].trim(), ev = ec > -1 ? evName(r[ec]) : evName(evLine) === "Event" ? "Ride requested" : evName(evLine);
      var type = r.slice(1, first).filter(function (x, j) { return j + 1 !== ec; }).map(function (x) { return x.trim(); }).filter(Boolean)[0] || "(none)";
      lines++; regions[reg] = 1; types[type] = 1;
      dc.forEach(function (c) { var v = parseFloat(String(r[c[0]] || "").replace(/[^0-9.\-]/g, "")); v = isFinite(v) ? v : 0; out.push([c[1], reg, ev, type, v]); if (ev in sum) sum[ev] += v; });
    }
    if (!lines) throw new Error("The file has a header but no data rows.");
    var kind = metric === "totals" ? "ev" : "u" + per;
    return { name: name, title: title, metric: metric, per: per, kind: kind, dates: dc.map(function (c) { return c[1]; }), rows: out, lines: lines, regions: Object.keys(regions), types: Object.keys(types), sum: sum };
  }

  /* ---------- sheet: read and import ---------- */
  function sync() {
    if (busy) return; busy = "load"; err = ""; draw();
    return fetch(XPM.feed("source=amp_req&t=" + Date.now())).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source !== "amp_req" || !(j.v >= 3)) throw new Error("Redeploy Code.gs as a new version so it can read the AMP Req and AMP uReq tabs");
      D = { at: Date.now(), imported: j.imported || {} }; Object.keys(KINDS).forEach(function (k) { D[k] = j.rows[k] || []; }); save();
    }).catch(function (e) { err = "Could not load the AMP tabs (" + e.message + ")."; }).then(function () { busy = ""; draw(); });
  }
  function send() {
    if (!P || busy) return; busy = "import"; err = ""; msg = ""; drawModal();
    var kind = P.kind, pn = kind === "ev" ? "day" : PERN[kind.slice(1)];
    fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: "amp_import", kind: kind, dates: P.dates, rows: P.rows }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can import into the AMP tabs" : (j && j.error) || "The script returned an error");
        if (j.kind !== kind) throw new Error("Redeploy Code.gs as a new version, then import this file again");
        msg = "Imported " + P.dates.length + " " + pn + (P.dates.length === 1 ? "" : "s") + " into " + j.tab + " (" + day(P.dates[0]) + " to " + day(P.dates[P.dates.length - 1]) + "): " + j.newDates + " new, " + j.replacedDates + " replaced. " + j.tab + " now has " + N(j.total) + " rows.";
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
    var cur = D && D[P.kind] ? D[P.kind] : [], have = {}, n = 0; cur.forEach(function (r) { have[r[0]] = 1; });
    P.dates.forEach(function (d) { if (have[d]) n++; });
    var a = P.dates[0], b = P.dates[P.dates.length - 1], go = busy === "import", K = KINDS[P.kind], tab = K[0];
    var bad = P.kind === "ev" && P.per !== "day" ? "Events go in day by day (the app adds them up into weeks and months). Export this Totals chart as Daily and import that file." : "";
    var opts = P.metric === "totals" ? ["ev"] : ["uday", "uweek", "umonth"];
    var pn = PERN[P.per];
    md.innerHTML = "<div class='modal' id='imw'><form id='imf'><h2>Import into " + esc(tab) + "</h2>" +
      "<div class='dx-sum'><div><span>File</span><b>" + esc(P.name) + "</b></div>" + (P.title ? "<div><span>Chart</span><b>" + esc(P.title) + "</b></div>" : "") +
      "<div><span>Type</span><b>" + (P.metric === "totals" ? "Events (Totals)" : "Unique users (Uniques)") + ", " + PNAME[P.per].toLowerCase() + "</b></div>" +
      (opts.length > 1 ? "<div><span>Goes into</span><b><select id='imk'>" + opts.map(function (k) { return "<option value='" + k + "'" + (k === P.kind ? " selected" : "") + ">" + KINDS[k][0] + " (" + KINDS[k][1] + ")</option>"; }).join("") + "</select></b></div>" : "<div><span>Goes into</span><b>" + esc(tab) + " (" + K[1] + ")</b></div>") +
      "<div><span>" + (P.per === "day" ? "Dates" : P.per === "week" ? "Weeks starting" : "Months") + "</span><b>" + day(a) + " to " + day(b) + " (" + P.dates.length + " " + pn + (P.dates.length === 1 ? "" : "s") + ")</b></div>" +
      "<div><span>Regions</span><b>" + esc(P.regions.join(", ")) + "</b></div>" +
      "<div><span>Ride types</span><b>" + esc(P.types.join(", ")) + "</b></div>" +
      "<div><span>Rows</span><b>" + P.lines + " lines → " + N(P.rows.length) + " sheet rows</b></div>" +
      "<div><span>" + (P.metric === "totals" ? "Events" : "Unique users") + "</span><b>" + N(P.sum["Ride requested"]) + " requested · " + N(P.sum["Ride completed"]) + " completed</b></div></div>" +
      (bad ? "<p class='dx-err'>" + esc(bad) + "</p>" :
      "<p class='dx-warn'>" + (D ? (n ? "<b>" + n + " of these " + P.dates.length + " " + pn + "s are already in " + esc(tab) + ".</b> Their old rows are replaced with this file's numbers; " + (P.dates.length - n) + " are new." : "None of these " + pn + "s are in " + esc(tab) + " yet, so everything is added.") : "Any of these " + pn + "s already in " + esc(tab) + " are replaced with this file's numbers.") + " Everything else is left alone.</p>") +
      (!bad && XDK.pdays(XDK.pkey(b, P.per), P.per).slice(-1)[0] >= TODAY ? "<p class='note' style='margin:0'>The last " + pn + " in the file isn't over yet, so its numbers are partial. Import a newer file later and it will be replaced.</p>" : "") +
      (err ? "<p class='dx-err'>" + esc(err) + "</p>" : "") +
      "<div class='btns'><button class='btn pri' type='submit'" + (go || bad ? " disabled" : "") + ">" + (go ? "Importing…" : "Import") + "</button><button class='btn' type='button' id='imx'" + (go ? " disabled" : "") + ">Cancel</button></div></form></div>";
    function close() { if (busy === "import") return; P = null; err = ""; md.innerHTML = ""; draw(); }
    $("#imx").onclick = close;
    $("#imw").onclick = function (e) { if (e.target.id === "imw") close(); };
    $("#imf").onsubmit = function (e) { e.preventDefault(); if (!bad) send(); };
    if ($("#imk")) $("#imk").onchange = function () { P.kind = this.value; drawModal(); };
  }

  /* ---------- dashboard ---------- */
  var PKEY = "xpm_rf_prefs", PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.view = PF.view || "week"; PF.area = PF.area || "all"; PF.per = PF.per || {}; PF.uc = PF.uc || {}; PF.rng = PF.rng || "30"; PF.ucr = PF.ucr || "day"; PF.dsr = Array.isArray(PF.dsr) && PF.dsr.length ? PF.dsr : ["req", "comp"];
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }
  var VIEWS = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]];
  var RANK = { day: 0, week: 1, month: 2 };
  var AREAS = [["all", "All"], ["metro", "Metro Manila"], ["bataan", "Bataan"], ["pampanga", "Pampanga"]];
  /* Service groups and the ride types in each (names compared without case, spaces or dashes, so "e-Trike" = "E-Trike").
     Requests only ever say "Fastest"; completions say "Fastest 2W" or "Fastest 4W". "(none)" only counts in All services. */
  var SVCS = [
    ["all", "All services", null],
    ["tnvs", "TNVS", ["moto", "sedan", "suv"], "Moto, Sedan, SUV"],
    ["tnvs2w", "2W TNVS", ["moto"], "Moto"],
    ["tnvs4w", "4W TNVS", ["sedan", "suv"], "Sedan, SUV"],
    ["fastest", "Fastest", ["fastest", "fastest2w", "fastest4w"], "Fastest, 2W, 4W"],
    ["etrike", "E-trike", ["etrike"]],
    ["legacy", "Legacy", ["taxi", "evtaxi", "evmoto"], "Taxi, EV Taxi, EV Moto"],
    ["legtaxi", "Legacy Taxi 4W", ["taxi"], "Taxi"],
    ["legev", "Legacy EV", ["evmoto", "evtaxi"], "EV Moto, EV Taxi"],
    ["legev2w", "Legacy 2W EV", ["evmoto"], "EV Moto"],
    ["legev4w", "Legacy 4W EV", ["evtaxi"], "EV Taxi"]
  ];
  if (!SVCS.some(function (x) { return x[0] === PF.svc; })) PF.svc = "all";
  function tnorm(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function inSvc(t, k) { var g = SVCS.filter(function (x) { return x[0] === k; })[0]; return !g || !g[2] || g[2].indexOf(tnorm(t)) > -1; }
  function label(list, k) { return (list.filter(function (x) { return x[0] === k; })[0] || list[0])[1]; }
  /* how unique users are counted: per day, week or month, never coarser than the view */
  function ucOpts(v) { return VIEWS.filter(function (x) { return RANK[x[0]] <= RANK[v]; }).map(function (x) { return [x[0], "Per " + PERN[x[0]]]; }); }
  function ucOf(v) { var u = PF.uc[v]; return u && RANK[u] <= RANK[v] ? u : v; }

  function model() {
    var v = PF.view, uc = ucOf(v), U = D ? D["u" + uc] || [] : [], E = D ? D.ev || [] : [], keys = {}, evd = {};
    E.forEach(function (r) { keys[XDK.pkey(r[0], v)] = 1; evd[r[0]] = 1; });
    U.forEach(function (r) { keys[XDK.pkey(r[0], v)] = 1; });
    keys = Object.keys(keys).sort();
    var cur = keys.indexOf(PF.per[v]) > -1 ? PF.per[v] : keys[keys.length - 1], prv = cur ? XDK.prev(cur, v) : null;
    function ok(r) { return (PF.area === "all" || r[1] === PF.area) && inSvc(r[4], PF.svc); }
    function rate(a, b) { return b ? a / b * 100 : null; }
    function sum(k) {
      var o = { req: 0, comp: 0, f2: 0, f4: 0, hasE: 0, ureq: 0, ucomp: 0, hasU: 0, un: 0, edays: 0 }; if (!k) return o;
      var pd = XDK.pdays(k, v), uk = {}; o.len = pd.length;
      pd.forEach(function (d) { if (evd[d]) o.edays++; });
      E.forEach(function (r) {
        if (XDK.pkey(r[0], v) !== k) return; o.hasE = 1; if (!ok(r)) return;
        if (r[3] === "requested") o.req += r[5];
        else if (r[3] === "completed") { o.comp += r[5]; var t = tnorm(r[4]); if (t === "fastest2w") o.f2 += r[5]; if (t === "fastest4w") o.f4 += r[5]; }
      });
      U.forEach(function (r) { /* a weekly count belongs to the month its week starts in */
        if (XDK.pkey(r[0], v) !== k) return; o.hasU = 1; uk[r[0]] = 1; if (!ok(r)) return;
        if (r[3] === "requested") o.ureq += r[5]; else if (r[3] === "completed") o.ucomp += r[5];
      });
      o.un = Object.keys(uk).length;
      o.ful = rate(o.comp, o.req); o.f2r = rate(o.f2, o.req); o.f4r = rate(o.f4, o.req);
      o.bf = o.hasE && o.hasU && o.ureq ? o.req / o.ureq : null;
      o.rpu = o.hasE && o.hasU && o.ucomp ? o.comp / o.ucomp : null;
      return o;
    }
    return { keys: keys, cur: cur, prv: prv, uc: uc, a: sum(cur), b: sum(prv), evd: evd };
  }
  function dash() {
    var M = model(), v = PF.view, pn = PERN[v], uc = M.uc, utab = KINDS["u" + uc][0];
    if (!M.cur) return top() + "<div class='card'><h2>Request fulfilment</h2><div class='empty'>" + (busy === "load" ? "Loading…" : "No data yet. Import the Amplitude CSVs.") + "</div></div>";
    function partOf(k) {
      var pd = XDK.pdays(k, v), n = pd.filter(function (d) { return M.evd[d]; }).length;
      return pd[pd.length - 1] >= TODAY ? "in progress" : v !== "day" && n && n < pd.length ? n + " of " + pd.length + " days of events" : "";
    }
    var ctx = [PF.area === "all" ? "All areas" : label(AREAS, PF.area), label(SVCS, PF.svc), PNAME[v]].join(" · ");
    var tk = function (k) { return "rf3|" + v + "|" + PF.area + "|" + PF.svc + "|" + (/^(ureq|bf|rpu)$/.test(k) ? uc + "|" : "") + k; };
    var svcOpts = SVCS.map(function (x) { return [x[0], x[1], x[3]]; });
    var h = top() + "<div class='card'><h2>Comparison<span class='mu'>" + XDK.esc(ctx) + "</span></h2><div class='dk-bar'>" +
      "<div class='dk-f'><span>View</span>" + XDK.seg("rf-view", VIEWS, v) + "</div>" +
      "<div class='dk-f'><span>" + (v === "day" ? "Day" : v === "week" ? "Week" : "Month") + "</span>" + XDK.picker("rf-pp", v, M.keys, M.cur, partOf) + "</div>" +
      "<div class='dk-f'><span>Unique users counted</span>" + XDK.seg("rf-uc", ucOpts(v), uc) + "</div></div>";
    var a = M.a, b = M.b;
    var noU = "No unique users for this " + pn + " in " + utab + ": import the " + PNAME[uc].toLowerCase() + " Uniques CSV.", noE = "No events for this " + pn + " in AMP Req: import the daily Totals CSV.";
    function R(k, lab, u, info, needE, needU, sub) {
      return { k: k, label: lab, u: u, info: info, sub: sub, cur: a[k], prev: (needE ? b.hasE : 1) && (needU ? b.hasU : 1) ? b[k] : null,
        na: needE && !a.hasE ? noE : needU && !a.hasU ? noU : "" };
    }
    var per = v === "day" ? "day" : v, ucw = uc === v ? "in the " + per : uc === "day" ? "per day, added up over the " + per : "per week, added up over the " + per;
    var rows = [
      R("req", "Ride Requests", "n", "Every Ride requested event (AMP Req), so a passenger who requests 3 times counts 3. Weeks and months add up the days.", 1, 0),
      R("ureq", "Unique User Ride Requests", "n", "Passengers who requested at least once, counted " + ucw + " (" + utab + ").", 0, 1),
      R("comp", "Ride Completed", "n", "Every Ride completed event (AMP Req).", 1, 0),
      R("ful", "Fulfilment Rate", "pc", "Ride Completed ÷ Ride Requests (both events).", 1, 0)
    ];
    if (PF.svc === "fastest") rows.push(
      R("f2", "2W Fastest Completed", "n", "Completed rides where Fastest went to a 2W (motorcycle). Requests don't say 2W or 4W, only completions do.", 1, 0, 1),
      R("f2r", "2W Fastest Fulfilment Rate", "pc", "2W Fastest Completed ÷ all Fastest Ride Requests.", 1, 0, 1),
      R("f4", "4W Fastest Completed", "n", "Completed rides where Fastest went to a 4W (car).", 1, 0, 1),
      R("f4r", "4W Fastest Fulfilment Rate", "pc", "4W Fastest Completed ÷ all Fastest Ride Requests.", 1, 0, 1));
    var pa = partOf(M.cur), pb = M.prv ? partOf(M.prv) : "";
    var curNote = XDK.plabel(M.cur, v) + (pa ? " · " + pa : ""), prevNote = XDK.plabel(M.prv, v) + (b.hasE || b.hasU ? (pb ? " · " + pb : "") : " · no data");
    h += XDK.table({ id: "rf-t", view: v, curNote: curNote, prevNote: prevNote, rows: rows, tkey: tk, skey: function (k) { return tk(k) + "|" + M.cur; }, onChange: draw });
    var notes = [];
    if (pa === "in progress") notes.push("This " + pn + " isn't over yet, so its numbers are partial; the change compares it with the full " + pn + " before.");
    if (PF.svc === "fastest") notes.push("Fastest requests aren't split into 2W and 4W; only completions are. So the 2W and 4W rates are each measured against all Fastest requests, and together they make up the Fastest fulfilment rate.");
    if (/^legev/.test(PF.svc) && !a.req && a.comp) notes.push("Requests in Amplitude have no EV Taxi or EV Moto ride type (only completions do), so this group has completions but no requests and no fulfilment rate.");
    if (PF.svc === "all") notes.push("All services includes rides with no ride type (\"(none)\"), which no service group has.");
    notes.push("Targets apply to this view, area and service. Statuses are set per " + per + ". Both are saved in this browser.");
    h += "<ul class='dk-notes'>" + notes.map(function (x) { return "<li>" + XDK.esc(x) + "</li>"; }).join("") + "</ul></div>";

    /* Frequency table */
    var frows = [
      R("bf", "Booking Frequency", "x2", "Ride Requests ÷ Unique User Ride Requests: how many requests each requesting passenger made.", 1, 1),
      R("rpu", "Ride per User", "x2", "Ride Completed ÷ unique users who completed a ride: how many rides each riding passenger took.", 1, 1)
    ];
    h += "<div class='card'><h2>Frequency<span class='mu'>" + XDK.esc(ctx + " · unique users per " + PERN[uc]) + "</span></h2>";
    h += XDK.table({ id: "rf-f", view: v, curNote: curNote, prevNote: prevNote, rows: frows, tkey: tk, skey: function (k) { return tk(k) + "|" + M.cur; }, onChange: draw });
    h += "</div>";

    /* how unique users are counted */
    var g = SVCS.filter(function (x) { return x[0] === PF.svc; })[0];
    var dis = ["<b>Events vs unique users.</b> Ride Requests and Ride Completed count every event: one passenger requesting 3 times is 3. Unique users count each passenger once per day, week or month, whichever you pick under \"Unique users counted\"."];
    dis.push("<b>Per " + PERN[uc] + " (" + esc(utab) + ").</b> " + (uc === "day" ? "Someone who requests on Monday and Tuesday counts once each day" + (v !== "day" ? ", so 2 for the " + per + ". Adding up days overstates people, which makes Booking Frequency look lower than it really is." : ".") :
      uc === "week" ? "Someone who requests several times in a week counts once for that week" + (v === "month" ? ". Weeks are added up into the month they start in, so a passenger active in two weeks counts twice, and a week that crosses into the next month is counted in the month it starts." : ".") :
      "Someone who requests several times in a month counts once for that month."));
    dis.push("<b>Comparing the choices.</b> The longer the counting period, the fewer unique users (people repeat), so the higher Booking Frequency and Ride per User. Compare periods only on the same setting.");
    if (PF.area === "all" || !g[2] || g[2].length > 1) dis.push("<b>Across areas and ride types.</b> Amplitude exports unique users per area and ride type, so " + (PF.area === "all" ? "All areas" : "") + (PF.area === "all" && (!g[2] || g[2].length > 1) ? " and " : "") + (!g[2] || g[2].length > 1 ? "a service choice with several ride types" : "") + " add those counts up. A passenger who used two ride types (or two areas) counts in both, so the unique number can be a little high.");
    h += "<div class='card dk-disc'><h2>How unique users are counted</h2><ul class='dk-notes'>" + dis.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul></div>";
    return h;
  }
  /* picking the value that's already on does nothing */
  function pickTo(key) { return function (x) { if (PF[key] === x) return; PF[key] = x; savePF(); draw(); }; }
  XDK.onPick("rf-view", pickTo("view"));
  XDK.onPick("rf-pp", function (x) { if (PF.per[PF.view] === x) return; PF.per[PF.view] = x; savePF(); draw(); });
  XDK.onPick("rf-area", pickTo("area"));
  XDK.onPick("rf-svc", pickTo("svc"));
  XDK.onPick("rf-ucr", pickTo("ucr"));
  XDK.onPick("rf-ds", function (x) { PF.dsr = XDK.toggle(PF.dsr, x); savePF(); draw(); });
  XDK.onPick("rf-uc", function (x) { if (PF.uc[PF.view] === x) return; PF.uc[PF.view] = x; savePF(); draw(); });

  /* ---------- top: date range, area and service, scorecards and the daily chart ---------- */
  function evDays() { var o = {}; (D ? D.ev || [] : []).forEach(function (r) { o[r[0]] = 1; }); return Object.keys(o).sort(); }
  function okRow(r) { return (PF.area === "all" || r[1] === PF.area) && inSvc(r[4], PF.svc); }
  /* totals for a list of days; unique users come from the daily, weekly or monthly tab, by the day each row is dated */
  function rsum(days) {
    if (!days.length || !D) return null;
    var set = {}; days.forEach(function (d) { set[d] = 1; });
    var o = { req: 0, comp: 0, f2: 0, f4: 0, ureq: 0, ucomp: 0, hasE: 0, hasU: 0 };
    (D.ev || []).forEach(function (r) {
      if (!set[r[0]]) return; o.hasE = 1; if (!okRow(r)) return;
      if (r[3] === "requested") o.req += r[5];
      else if (r[3] === "completed") { o.comp += r[5]; var t = tnorm(r[4]); if (t === "fastest2w") o.f2 += r[5]; if (t === "fastest4w") o.f4 += r[5]; }
    });
    (D["u" + PF.ucr] || []).forEach(function (r) { if (!set[r[0]]) return; o.hasU = 1; if (!okRow(r)) return; if (r[3] === "requested") o.ureq += r[5]; else if (r[3] === "completed") o.ucomp += r[5]; });
    if (!o.hasE && !o.hasU) return null;
    o.ful = o.req ? o.comp / o.req * 100 : null;
    o.bf = o.hasU && o.ureq ? o.req / o.ureq : null; o.rpu = o.hasU && o.ucomp ? o.comp / o.ucomp : null;
    return o;
  }
  function rRange() { return XDK.range(evDays(), PF); }
  function top() {
    var R = rRange(), svcOpts = SVCS.map(function (x) { return [x[0], x[1], x[3]]; });
    if (!R) return "";
    var a = rsum(R.days), b = R.pdays.length ? rsum(R.pdays) : null, k = XDK.kpi, p = function (x) { return b ? b[x] : null; };
    var UC = [["day", "Per day"], ["week", "Per week"], ["month", "Per month"]];
    var h = "<div class='card'>" + XDK.rangeBar("rf", PF, R, "<div class='dk-f'><span>Area</span>" + XDK.seg("rf-area", AREAS, PF.area) + "</div><div class='dk-f'><span>Service</span>" + XDK.dd("rf-svc", svcOpts, PF.svc) + "</div>");
    if (!a) return h + "<div class='empty'>No AMP data in " + esc(XDK.rlab(R.a, R.b)) + ".</div></div>";
    var ks = [
      k("Ride Requests", "n", a.req, p("req"), 0, "Every Ride requested event"),
      k("Unique User Ride Requests", "n", a.hasU ? a.ureq : null, b && b.hasU ? b.ureq : null, 0, "Unique passengers who requested, counted " + PERN[PF.ucr === "day" ? "day" : PF.ucr] + " by " + PERN[PF.ucr === "day" ? "day" : PF.ucr]),
      k("Ride Completed", "n", a.comp, p("comp"), 0, "Every Ride completed event"),
      k("Fulfilment Rate", "pc", a.ful, p("ful"), 0, "Ride Completed ÷ Ride Requests"),
      k("Booking Frequency", "x2", a.bf, p("bf"), 0, "Ride Requests ÷ Unique User Ride Requests"),
      k("Ride per User", "x2", a.rpu, p("rpu"), 0, "Ride Completed ÷ unique users who completed a ride")
    ].concat(PF.svc === "fastest" ? [
      k("2W Fastest Completed", "n", a.f2, p("f2"), 0, "Completed Fastest rides on a 2W"),
      k("4W Fastest Completed", "n", a.f4, p("f4"), 0, "Completed Fastest rides on a 4W")
    ] : []);
    h += ks.length > 6 ? XDK.kpis(ks.slice(0, 4)) + XDK.kpis(ks.slice(4)) : XDK.kpis(ks);
    h += "<div class='dk-bar rf-ucb'><div class='dk-f'><span>Unique users in the scorecards</span>" + XDK.seg("rf-ucr", UC, PF.ucr) + "</div>" +
      (a.hasU ? "" : "<p class='dk-mu' style='margin:0;align-self:center;font-size:12.5px'>No rows in " + esc(KINDS["u" + PF.ucr][0]) + " for these dates.</p>") + "</div>";
    var DS = [["req", "Ride Requests"], ["comp", "Ride Completed"]];
    return h + "<div class='dk-daily'><div class='dk-dh'><h3>Daily " + (PF.dsr.length > 1 ? "requests and completed rides" : PF.dsr[0] === "req" ? "ride requests" : "completed rides") + "</h3><div>" + XDK.multi("rf-ds", DS, PF.dsr) + "</div></div><div id='rf-dl'></div></div></div>";
  }
  function topDraw() {
    var el = $("#rf-dl"), R = rRange(); if (!el || !R) return;
    var per = R.days.map(function (d) { return rsum([d]); });
    var dk = (function () { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; })();
    XDK.line(el, { labels: R.days, xl: function (d) { return XDK.dlab(d); }, tl: function (d) { return XDK.plabel(d, "day"); }, height: 220, label: "Daily requests and completed rides",
      series: [{ k: "req", name: "Ride Requests", color: dk ? "#338ced" : "#257de0", vals: per.map(function (o) { return o && o.hasE ? o.req : null; }) },
               { k: "comp", name: "Ride Completed", color: dk ? "#e76624" : "#f47230", vals: per.map(function (o) { return o && o.hasE ? o.comp : null; }) }].filter(function (x) { return PF.dsr.indexOf(x.k) > -1; }),
      fmt: function (v) { return N(v); } });
  }
  var RZ = 0, RW = innerWidth; addEventListener("resize", function () { clearTimeout(RZ); RZ = setTimeout(function () { if (innerWidth !== RW) { RW = innerWidth; topDraw(); } }, 150); });

  /* ---------- page ---------- */
  function draw() {
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>"; else m.classList.add("dk-calm");
    var v = PF.view, uk = "u" + ucOf(v), ev = D ? D.ev || [] : [], rows = D ? D[uk] || [] : [], i, ld = busy === "load";
    function span(l) { return l.length ? XDK.dlab(l[0][0], 1) + " to " + XDK.dlab(l[l.length - 1][0], 1) : "no data"; }
    var st = ld ? "Loading the AMP tabs…" : D ? "AMP Req: " + span(ev) + " · " + KINDS[uk][0] + ": " + span(rows) + " · refreshed " + stamp(D.at) : "Press Refresh to load the AMP tabs.";
    var h = "<div class='top'><div><h1>Request Fulfilment</h1><p class='sub'>" + esc(st) + "</p></div><div class='btns dk-xbar'>" + (D ? XDK.pdfBtn("rf-pdf") : "") +
      (XPM.canImport() ? "<label class='btn pri dx-file'>Import CSV<input type='file' id='imp' accept='.csv,text/csv'" + (busy ? " disabled" : "") + "></label>" : "") +
      "<button class='btn' id='rf'" + (busy ? " disabled" : "") + ">" + (ld ? "Refreshing…" : "Refresh") + "</button></div></div>";
    if (err && !P) h += "<p class='dx-err'>" + esc(err) + "</p>";
    if (msg) h += "<p class='dx-ok'>" + esc(msg) + "</p>";
    h += dash();
    var shown = [];
    for (i = ev.length - 1; i >= 0 && shown.length < SHOW; i--) shown.push(ev[i]);
    if (shown.length) h += "<div class='card'><details class='dk-raw'><summary>Raw rows in AMP Req (" + N(ev.length) + (ev.length > SHOW ? ", newest " + SHOW + " shown" : "") + ")</summary>" +
      "<div class='wrap rw'><table><tr><th>Date</th><th>Region</th><th>Event</th><th>Ride type</th><th class='n'>Events</th></tr>" +
      shown.map(function (r) { return "<tr><td>" + day(r[0]) + "</td><td>" + esc(r[2]) + "</td><td>" + esc(EVN[r[3]] || r[3]) + "</td><td>" + esc(r[4]) + "</td><td class='n'>" + N(r[5]) + "</td></tr>"; }).join("") + "</table></div></details></div>";
    h += "<p class='note'>Import the Amplitude CSVs here. The Totals chart (\"Request Events by Area & Vehicle\", daily) goes into AMP Req. The Uniques chart goes into AMP uReqD, AMP uReqW or AMP uReqM, depending on whether it's daily, weekly or monthly; the app works that out from the file. Each date in a file replaces that date's rows in its tab, so overlapping exports are safe.</p>";
    var open = $("#dxv details.dk-raw") && $("#dxv details.dk-raw").open;
    $("#dxv").innerHTML = h;
    if (open && $("#dxv details.dk-raw")) $("#dxv details.dk-raw").open = true;
    $("#rf").onclick = sync;
    XDK.rangeWire("rf", PF, savePF, draw, rRange); topDraw();
    XDK.exportable($("#dxv"), "Request Fulfilment");
    if ($("#rf-pdf")) $("#rf-pdf").onclick = function () { XDK.pagePdf($("#dxv"), "Request Fulfilment", this); };
    if ($("#imp")) $("#imp").onchange = function () { var f = this.files && this.files[0]; this.value = ""; msg = ""; pick(f); };
  }

  XPM.reentrant = true;
  XPM.onLock(function () { D = null; P = null; err = msg = busy = ""; });
  XPM.ready(function () { load(); draw(); sync(); });
})();
