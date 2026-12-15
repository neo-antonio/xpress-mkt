/* Xpress Marketing: Request Fulfilment (Data group). Standalone page; sign-in and sidebar come from shell.js.
 * Data: the Daily Performance Report sheet, read by Code.gs (?source=dpr). It's updated every 07:00 PHT by another account;
 * this page only reads it (Amplitude data is no longer used here).
 *   orders  one row per day, area and service: [day, area, svc, requests, unique passengers, completed, cancelled,
 *           cancelled: no Driver, cancelled: Driver, cancelled: Passenger after match, cancelled: other after match]
 *   pax     distinct Passengers per day: [day, all areas, metro, bataan, pampanga, other areas]
 * Areas: Metro Manila, Bataan, Pampanga, Other areas. Services: Car (Go Car + Go SUV, no Taxi), Moto Taxi (Go Moto),
 * Other services (Taxi, EV Taxi and the rest).
 * Unique Passengers are distinct per day only: a week or month adds up the days. Across areas for one service they're
 * added up too (a Passenger in two areas counts twice); for all services the sheet's own distinct counts are used.
 * Today's row (the sheet can hold a partial day) is left out until the next 07:00 run completes it. */
(function () {
  "use strict";
  var KEY = "xpm_dpr", SHOW = 400, D = null, busy = false, err = "";
  /* today in the Philippines (UTC+8), whatever the browser's zone */
  var TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  var AREAS = [["all", "All areas"], ["metro", "Metro Manila"], ["bataan", "Bataan"], ["pampanga", "Pampanga"], ["other", "Other areas"]];
  var SVCS = [["all", "All services"], ["car", "Car"], ["moto", "Moto Taxi"], ["other", "Other services"]];
  var SVCN = { car: "Car (Go Car, Go SUV)", moto: "Moto Taxi (Go Moto)", other: "Other services (incl. Taxi, EV Taxi)" };
  var PAXCOL = { all: 1, metro: 2, bataan: 3, pampanga: 4, other: 5 };
  var VIEWS = [["day", "DoD"], ["week", "WoW"], ["month", "MoM"]], PERN = { day: "day", week: "week", month: "month" };
  var DS = [["req", "Ride Requests"], ["comp", "Ride Completed"], ["nod", "No Driver available"], ["uq", "Unique Passengers"]];
  var PKEY = "xpm_rf2_prefs", PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.view = PF.view || "week"; PF.area = PF.area || "all"; PF.svc = PF.svc || "all"; PF.per = PF.per || {}; PF.rng = PF.rng || "30";
  PF.dsr = Array.isArray(PF.dsr) && PF.dsr.length ? PF.dsr : ["req", "comp"];
  if (!AREAS.some(function (x) { return x[0] === PF.area; })) PF.area = "all";
  if (!SVCS.some(function (x) { return x[0] === PF.svc; })) PF.svc = "all";
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }

  function $(s) { return document.querySelector(s); }
  var esc = XDK.esc, N = XDK.N;
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function label(list, k) { return (list.filter(function (x) { return x[0] === k; })[0] || list[0])[1]; }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } if (D && !D.orders) D = null; if (D) index(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} }
  function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }

  function sync() {
    if (busy) return; busy = true; err = ""; draw();
    fetch(XPM.feed("source=dpr&t=" + Date.now())).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source !== "dpr") throw new Error("Redeploy Code.gs as a new version so it can read the Daily Performance Report");
      D = { at: Date.now(), orders: j.orders || [], pax: j.pax || [], supply: j.supply || [], latest: j.latest || "", missing: j.missing || [] }; index(); save();
    }).catch(function (e) { err = e.message; }).then(function () { busy = false; draw(); });
  }

  /* ---------- the model ---------- */
  var BY = {}, PX = {}, DAYS = [], PART = "";
  function index() {
    BY = {}; PX = {};
    D.orders.forEach(function (r) { (BY[r[0]] || (BY[r[0]] = [])).push(r); });
    D.pax.forEach(function (r) { PX[r[0]] = r; });
    var all = Object.keys(BY).sort();
    PART = all.filter(function (d) { return d >= TODAY; })[0] || "";
    DAYS = all.filter(function (d) { return d < TODAY; }); /* complete days only */
  }
  function z() { return { req: 0, uq: 0, comp: 0, canc: 0, nod: 0, drv: 0, pam: 0, oth: 0, days: 0, uqx: 0 }; }
  /* one day for an area and service; uq = distinct Passengers (see the header note) */
  function dayOf(d, area, svc) {
    var rows = BY[d]; if (!rows) return null;
    var o = z(); o.days = 1;
    rows.forEach(function (r) {
      if ((area !== "all" && r[1] !== area) || (svc !== "all" && r[2] !== svc)) return;
      o.req += r[3] || 0; o.comp += r[5] || 0; o.canc += r[6] || 0; o.nod += r[7] || 0; o.drv += r[8] || 0; o.pam += r[9] || 0; o.oth += r[10] || 0;
      if (svc !== "all") o.uq += r[4] || 0;
    });
    if (svc === "all") { var p = PX[d], v = p ? p[PAXCOL[area]] : null; if (v != null) o.uq = v; else rows.forEach(function (r) { if (area === "all" || r[1] === area) o.uq += r[4] || 0; }); }
    else if (area === "all") o.uqx = 1; /* added up across areas */
    return o;
  }
  function agg(days, area, svc) {
    var o = z(); area = area || PF.area; svc = svc || PF.svc;
    days.forEach(function (d) { var x = dayOf(d, area, svc); if (!x) return; Object.keys(o).forEach(function (k) { o[k] += x[k]; }); });
    if (!o.days) return null;
    function r(a, b) { return b ? a / b * 100 : null; }
    o.ful = r(o.comp, o.req); o.cr = r(o.canc, o.req); o.ndp = r(o.nod, o.req); o.dvp = r(o.drv, o.req); o.pmp = r(o.pam, o.req); o.otp = r(o.oth, o.req);
    o.bf = o.uq ? o.req / o.uq : null;
    return o;
  }

  /* ---------- top: dates, area, service, scorecards, daily chart ---------- */
  function rRange() { return XDK.range(DAYS, PF); }
  function top() {
    var R = rRange(); if (!R) return "";
    var a = agg(R.days), b = R.pdays.length ? agg(R.pdays) : null, k = XDK.kpi, p = function (x) { return b ? b[x] : null; };
    var h = "<div class='card'>" + XDK.rangeBar("rf", PF, R, "<div class='dk-f'><span>Area</span>" + XDK.seg("rf-area", AREAS, PF.area) + "</div><div class='dk-f'><span>Service</span>" + XDK.seg("rf-svc", SVCS, PF.svc) + "</div>");
    if (!a) return h + "<div class='empty'>No data in " + esc(XDK.rlab(R.a, R.b)) + ".</div></div>";
    function pct(v) { return v == null ? "" : v.toFixed(1) + "% of requests"; }
    h += XDK.kpis([
      k("Ride Requests", "n", a.req, p("req"), 0, "Booking requests: every order created in the app"),
      k("Unique Passengers", "n", a.uq, p("uq"), 0, "Distinct Passengers who requested, counted per day and added up over the range"),
      k("Ride Completed", "n", a.comp, p("comp"), 0, "Orders with status Completed"),
      k("Fulfilment Rate", "pc", a.ful, p("ful"), 0, "Ride Completed ÷ Ride Requests"),
      k("Booking Frequency", "x2", a.bf, p("bf"), 0, "Ride Requests ÷ Unique Passengers")
    ]) + XDK.kpis([
      k("Cancelled trips", "n", a.canc, p("canc"), 1, "Every cancelled order", pct(a.cr)),
      k("No Driver available", "n", a.nod, p("nod"), 1, "Cancelled before a Driver was matched, including Passengers who stopped waiting", pct(a.ndp)),
      k("Cancelled by Driver", "n", a.drv, p("drv"), 1, "Cancelled by the Driver after a match", pct(a.dvp)),
      k("Passenger cancelled after match", "n", a.pam, p("pam"), 1, "Cancelled by the Passenger after a Driver was matched", pct(a.pmp)),
      k("Other after match", "n", a.oth, p("oth"), 1, "Cancelled after a match by another role (admin or system)", pct(a.otp))
    ]);
    var ttl = PF.dsr.map(function (x) { return label(DS, x).toLowerCase(); }).join(", ").replace(/, ([^,]*)$/, " and $1");
    return h + "<div class='dk-daily'><div class='dk-dh'><h3>Daily " + esc(ttl) + "</h3><div>" + XDK.multi("rf-ds", DS, PF.dsr, (function () { var pal = dark() ? ["#338ced", "#e76624", "#00a888", "#d28e05"] : ["#257de0", "#f47230", "#00b894", "#f2a600"], o = {}; DS.forEach(function (s, i) { o[s[0]] = pal[i]; }); return o; })()) + "</div></div><div id='rf-dl'></div></div></div>";
  }
  function topDraw() {
    var el = $("#rf-dl"), R = rRange(); if (!el || !R) return;
    var per = R.days.map(function (d) { return dayOf(d, PF.area, PF.svc); }), pal = dark() ? ["#338ced", "#e76624", "#00a888", "#d28e05"] : ["#257de0", "#f47230", "#00b894", "#f2a600"];
    XDK.line(el, { labels: R.days, xl: function (d) { return XDK.dlab(d); }, tl: function (d) { return XDK.plabel(d, "day"); }, height: 230, label: "Daily requests and fulfilment", nolegend: 1,
      series: DS.map(function (s, i) { return { k: s[0], name: s[1], color: pal[i], vals: per.map(function (o) { return o ? o[s[0]] : null; }) }; }).filter(function (x) { return PF.dsr.indexOf(x.k) > -1; }),
      fmt: function (v) { return N(v); } });
  }

  /* ---------- the comparison tables: day, week or month against the one before ---------- */
  function model() {
    var v = PF.view, keys = {}; DAYS.forEach(function (d) { keys[XDK.pkey(d, v)] = 1; }); keys = Object.keys(keys).sort();
    var cur = keys.indexOf(PF.per[v]) > -1 ? PF.per[v] : keys[keys.length - 1], prv = cur ? XDK.prev(cur, v) : null, dd = {};
    DAYS.forEach(function (d) { dd[d] = 1; });
    function inP(k) { return k ? XDK.pdays(k, v).filter(function (d) { return dd[d]; }) : []; }
    return { keys: keys, cur: cur, prv: prv, a: agg(inP(cur)) || z(), b: agg(inP(prv)), dd: dd };
  }
  function tables() {
    var M = model(), v = PF.view, pn = PERN[v];
    if (!M.cur) return "";
    function partOf(k) { var pd = XDK.pdays(k, v), n = pd.filter(function (d) { return M.dd[d]; }).length; return v !== "day" && n && n < pd.length ? n + " of " + pd.length + " days" : ""; }
    var ctx = [label(AREAS, PF.area), label(SVCS, PF.svc), { day: "Day on day", week: "Week on week", month: "Month on month" }[v]].join(" · ");
    var tk = function (k) { return "rf4|" + v + "|" + PF.area + "|" + PF.svc + "|" + k; };
    var a = M.a, b = M.b || {}, pa = partOf(M.cur), pb = M.b ? partOf(M.prv) : "";
    function R(k, lab, u, info, x) { return Object.assign({ k: k, label: lab, u: u, info: info, cur: a[k], prev: M.b ? b[k] : null }, x || {}); }
    var curNote = XDK.plabel(M.cur, v) + (pa ? " · " + pa : ""), prevNote = XDK.plabel(M.prv, v) + (M.b ? (pb ? " · " + pb : "") : " · no data");
    function tbl(id, rows) { return XDK.table({ id: id, view: v, curNote: curNote, prevNote: prevNote, rows: rows, tkey: tk, skey: function (k) { return tk(k) + "|" + M.cur; }, onChange: draw }); }
    var uqi = "Distinct Passengers who requested, counted per day" + (v === "day" ? "" : " and added up over the " + pn) + (a.uqx ? ". For one service across all areas, each area's count is added up too." : ".");
    var h = "<div class='card'><h2>Comparison<span class='mu'>" + esc(ctx) + "</span></h2><div class='dk-bar'>" +
      "<div class='dk-f'><span>Compare</span>" + XDK.seg("rf-view", VIEWS, v) + "</div>" +
      "<div class='dk-f'><span>" + (v === "day" ? "Day" : v === "week" ? "Week" : "Month") + "</span>" + XDK.picker("rf-pp", v, M.keys, M.cur, partOf) + "</div></div>";
    h += tbl("rf-t", [
      R("req", "Ride Requests", "n", "Booking requests: every order created in the Xpress app, whatever happened to it."),
      R("uq", "Unique Passengers", "n", uqi),
      R("comp", "Ride Completed", "n", "Orders with status Completed."),
      R("ful", "Fulfilment Rate", "pc", "Ride Completed ÷ Ride Requests."),
      R("bf", "Booking Frequency", "x2", "Ride Requests ÷ Unique Passengers: requests per requesting Passenger.")
    ]);
    var notes = [];
    if (pa) notes.push("This " + pn + " has " + pa + " so far, so it's partial; the change compares it with the " + pn + " before.");
    if (PART) notes.push(XDK.dlab(PART, 1) + " (today) is left out: the sheet only has part of the day until the next 07:00 run.");
    if (PF.svc === "other") notes.push("Other services includes Taxi and EV Taxi.");
    notes.push("Targets apply to this view, area and service. Statuses are set per " + pn + ". Both are saved in this browser.");
    h += "<ul class='dk-notes'>" + notes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";

    h += "<div class='card'><h2>Cancellations<span class='mu'>" + esc(ctx) + "</span></h2>" + tbl("rf-c", [
      R("canc", "Cancelled trips", "n", "Every cancelled order.", { lo: 1 }),
      R("cr", "Cancel rate", "pc", "Cancelled trips ÷ Ride Requests.", { lo: 1, sub: 1 }),
      R("nod", "No Driver available", "n", "Cancelled before reaching a Driver-assigned status, including Passengers who stopped waiting.", { lo: 1 }),
      R("ndp", "% of requests", "pc", "No Driver available ÷ Ride Requests.", { lo: 1, sub: 1 }),
      R("drv", "Cancelled by Driver", "n", "Cancelled after a match, by the Driver.", { lo: 1 }),
      R("dvp", "% of requests", "pc", "Cancelled by Driver ÷ Ride Requests.", { lo: 1, sub: 1 }),
      R("pam", "Passenger cancelled after match", "n", "Cancelled after a match, by the Passenger.", { lo: 1 }),
      R("pmp", "% of requests", "pc", "Passenger cancelled after match ÷ Ride Requests.", { lo: 1, sub: 1 }),
      R("oth", "Other after match", "n", "Cancelled after a match by another role (admin or system).", { lo: 1 }),
      R("otp", "% of requests", "pc", "Other after match ÷ Ride Requests.", { lo: 1, sub: 1 })
    ]) + "</div>";
    return h;
  }

  /* ---------- by area: the date range above, the service filter ---------- */
  function byArea() {
    var R = rRange(); if (!R) return "";
    var rows = AREAS.slice(1).concat([AREAS[0]]).map(function (x) { return [x, agg(R.days, x[0], PF.svc)]; }), mx = 0;
    rows.forEach(function (r) { if (r[0][0] !== "all" && r[1]) mx = Math.max(mx, r[1].req); });
    function pc(v) { return v == null ? "–" : v.toFixed(1) + "%"; }
    return "<div class='card'><h2>By area<span class='mu'>" + esc(label(SVCS, PF.svc) + " · " + XDK.rlab(R.a, R.b)) + "</span></h2><div class='wrap rw'><table class='rf-ar'><tr><th>Area</th><th class='n'>Ride Requests</th><th></th><th class='n'>Unique Passengers</th><th class='n'>Ride Completed</th><th class='n'>Fulfilment Rate</th><th class='n'>Cancel rate</th><th class='n'>No Driver %</th></tr>" +
      rows.map(function (r) {
        var o = r[1], all = r[0][0] === "all";
        if (!o) return "<tr><td>" + esc(r[0][1]) + "</td><td class='n' colspan='7'><span class='dk-mu'>No data</span></td></tr>";
        return "<tr" + (all ? " class='rf-tot'" : "") + "><td>" + esc(r[0][1]) + "</td><td class='n'>" + N(o.req) + "</td><td class='rf-bw'>" + (all ? "" : "<i style='width:" + (mx ? (o.req / mx * 100).toFixed(1) : 0) + "%'></i>") + "</td><td class='n'>" + N(o.uq) + "</td><td class='n'>" + N(o.comp) + "</td><td class='n'><b>" + pc(o.ful) + "</b></td><td class='n'>" + pc(o.cr) + "</td><td class='n'>" + pc(o.ndp) + "</td></tr>";
      }).join("") + "</table></div><ul class='dk-notes'><li>Areas are matched from the pickup city and address. Other areas is everywhere else.</li>" +
      (PF.svc === "all" ? "" : "<li>For one service, All areas adds up each area's Unique Passengers, so a Passenger who booked in two areas counts twice.</li>") + "</ul></div>";
  }

  /* picking the value that's already on does nothing */
  function pickTo(key) { return function (x) { if (PF[key] === x) return; PF[key] = x; savePF(); draw(); }; }
  XDK.onPick("rf-view", pickTo("view"));
  XDK.onPick("rf-pp", function (x) { if (PF.per[PF.view] === x) return; PF.per[PF.view] = x; savePF(); draw(); });
  XDK.onPick("rf-area", pickTo("area"));
  XDK.onPick("rf-svc", pickTo("svc"));
  XDK.onPick("rf-ds", function (x) { PF.dsr = XDK.toggle(PF.dsr, x); savePF(); draw(); });
  var RZ = 0, RW = innerWidth; addEventListener("resize", function () { clearTimeout(RZ); RZ = setTimeout(function () { if (innerWidth !== RW) { RW = innerWidth; topDraw(); } }, 150); });

  /* ---------- page ---------- */
  function sheetUrl() { var id = (XPM.app() || {}).reportSheet; return id ? "https://docs.google.com/spreadsheets/d/" + id + "/edit" : ""; }
  function draw() {
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>"; else m.classList.add("dk-calm");
    var st = busy ? "Loading the Daily Performance Report…" : D && DAYS.length ? "Daily Performance Report: " + XDK.dlab(DAYS[0], 1) + " to " + XDK.dlab(DAYS[DAYS.length - 1], 1) + " · refreshed " + stamp(D.at) : D ? "The Daily Performance Report has no complete days yet." : "Press Refresh to load the Daily Performance Report.";
    var su = sheetUrl();
    var h = "<div class='top'><div><h1>Request Fulfilment</h1><p class='sub'>" + esc(st) + "</p></div><div class='btns dk-xbar'>" + (D ? XDK.pdfBtn("rf-pdf") : "") +
      (su ? "<a class='btn' href='" + esc(su) + "' target='_blank' rel='noopener'>Open sheet ↗</a>" : "") +
      "<button class='btn pri' id='rf'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh") + "</button></div></div>";
    if (err) h += "<p class='dx-err'>" + esc(err) + (/Integrations/.test(err) && XPM.admin() ? " <a href='index.html#integrations'>Open Integrations</a>" : "") + "</p>";
    if (D && D.missing && D.missing.length) h += "<p class='dx-err'>Not found in the sheet: " + esc(D.missing.join(", ")) + ".</p>";
    if (D && DAYS.length) {
      h += top() + byArea() + tables();
      var rows = [], i, l = D.orders;
      for (i = l.length - 1; i >= 0 && rows.length < SHOW; i--) { var r = l[i]; if ((PF.area === "all" || r[1] === PF.area) && (PF.svc === "all" || r[2] === PF.svc)) rows.push(r); }
      var AN = {}; AREAS.forEach(function (x) { AN[x[0]] = x[1]; });
      h += "<div class='card'><details class='dk-raw'><summary>Raw rows from Data_Orders (" + esc(label(AREAS, PF.area) + ", " + label(SVCS, PF.svc)) + ", newest " + rows.length + ")</summary><div class='wrap rw'><table><tr><th>Date</th><th>Area</th><th>Service</th><th class='n'>Requests</th><th class='n'>Unique Pax</th><th class='n'>Completed</th><th class='n'>Cancelled</th><th class='n'>No Driver</th><th class='n'>By Driver</th><th class='n'>Pax after match</th><th class='n'>Other</th></tr>" +
        rows.map(function (r) { return "<tr><td>" + XDK.dlab(r[0], 1) + (r[0] >= TODAY ? " <span class='dk-mu'>(partial)</span>" : "") + "</td><td>" + esc(AN[r[1]] || r[1]) + "</td><td>" + esc(SVCN[r[2]] || r[2]) + "</td>" + r.slice(3).map(function (v) { return "<td class='n'>" + (v == null ? "–" : N(v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div></details></div>";
    } else if (!busy && !err) h += "<div class='card'><div class='empty'>Nothing loaded yet. Press Refresh.</div></div>";
    var open = $("#dxv details.dk-raw") && $("#dxv details.dk-raw").open;
    $("#dxv").innerHTML = h;
    if (open && $("#dxv details.dk-raw")) $("#dxv details.dk-raw").open = true;
    $("#rf").onclick = sync;
    XDK.rangeWire("rf", PF, savePF, draw, rRange); topDraw();
    XDK.exportable($("#dxv"), "Request Fulfilment");
    if ($("#rf-pdf")) $("#rf-pdf").onclick = function () { XDK.pagePdf($("#dxv"), "Request Fulfilment", this); };
  }

  XPM.reentrant = true;
  XPM.onLock(function () { D = null; err = ""; busy = false; });
  XPM.ready(function () { load(); draw(); sync(); });
})();
