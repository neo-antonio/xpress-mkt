/* Xpress Marketing: Supply (Data group). Standalone page; sign-in and sidebar come from shell.js.
 * Data: the Daily Performance Report sheet's Supply tab, read by Code.gs (?source=dpr, shared with Request Fulfilment).
 * Metro Manila only, Car Drivers (Go Car / Go SUV, EV Taxi excluded) and Moto Taxi Drivers, one row per day:
 *   on   Online Drivers (an availability session that day)      hrs  median hours online (sessions capped at 12 h)
 *   pool Drivers in the matching pool                          offd Drivers who got at least one offer
 *   sent offers sent                                           accd Drivers who accepted at least one offer
 *   acc / rej / ign  offers accepted / rejected / ignored
 * Drivers are distinct per day, so a week or month shows the average per day. Today's partial row is left out. */
(function () {
  "use strict";
  var KEY = "xpm_dpr", D = null, busy = false, err = "";
  var TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  var TYPES = [["both", "Car and Moto Taxi"], ["car", "Car"], ["moto", "Moto Taxi"]], TN = { car: "Car Drivers (excl. EV Taxi)", moto: "Moto Taxi Drivers" };
  var AM = [["on", "Online Drivers"], ["accd", "Drivers who accepted"], ["offd", "Drivers offered"], ["pool", "Drivers in matching pool"]];
  var VIEWS = [["day", "DoD"], ["week", "WoW"], ["month", "MoM"]];
  var PKEY = "xpm_sup_prefs", PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.rng = PF.rng || "30"; PF.ty = PF.ty || "both"; PF.am = PF.am || "on"; PF.view = PF.view || "week"; PF.per = PF.per || {};
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }
  function $(s) { return document.querySelector(s); }
  var esc = XDK.esc, N = XDK.N;
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } if (D && !D.supply) D = null; if (D) index(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} }
  function sync() {
    if (busy) return; busy = true; err = ""; draw();
    fetch(XPM.feed("source=dpr&t=" + Date.now())).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source !== "dpr") throw new Error("Redeploy Code.gs as a new version so it can read the Daily Performance Report");
      D = { at: Date.now(), orders: j.orders || [], pax: j.pax || [], supply: j.supply || [], latest: j.latest || "", missing: j.missing || [] }; index(); save();
    }).catch(function (e) { err = e.message; }).then(function () { busy = false; draw(); });
  }

  /* ---------- model ---------- */
  var S = {}, REQ = {}, DAYS = [], PART = "";
  function index() {
    S = {}; REQ = {};
    D.supply.forEach(function (r) { S[r.day] = r; });
    D.orders.forEach(function (r) { if (r[1] === "metro" && (r[2] === "car" || r[2] === "moto")) { var o = REQ[r[0]] || (REQ[r[0]] = { car: 0, moto: 0 }); o[r[2]] += r[3] || 0; } });
    var all = Object.keys(S).sort(); PART = all.filter(function (d) { return d >= TODAY; })[0] || ""; DAYS = all.filter(function (d) { return d < TODAY; });
  }
  /* one driver type over some days: averages per day for counts, total for offers sent, rates over the summed offers */
  function agg(days, t) {
    var F = ["on", "hrs", "pool", "offd", "accd"], s = {}, n = {}, o = { sent: null, acc: null, rpd: null, days: 0 }, ac = 0, rs = 0, rq = 0, on = 0, sent = 0, hs = 0;
    days.forEach(function (d) {
      var r = S[d] && S[d][t]; if (!r) return; o.days++;
      F.forEach(function (k) { if (r[k] != null) { s[k] = (s[k] || 0) + r[k]; n[k] = (n[k] || 0) + 1; } });
      if (r.sent != null) { sent += r.sent; hs = 1; }
      if (r.acc != null && (r.rej != null || r.ign != null)) { ac += r.acc; rs += r.acc + (r.rej || 0) + (r.ign || 0); }
      if (r.on && REQ[d]) { rq += REQ[d][t]; on += r.on; }
    });
    if (!o.days) return null;
    F.forEach(function (k) { o[k] = n[k] ? s[k] / n[k] : null; o[k + "_n"] = n[k] || 0; });
    o.sent = hs ? sent : null; o.ar = rs ? ac / rs * 100 : null; o.rpd = on ? rq / on : null;
    return o;
  }
  function rRange() { return XDK.range(DAYS, PF); }
  function types() { return PF.ty === "both" ? ["car", "moto"] : [PF.ty]; }

  /* ---------- top card: dates, driver type, scorecards ---------- */
  function top() {
    var R = rRange(); if (!R) return "";
    var h = "<div class='card'>" + XDK.rangeBar("sp", PF, R, "<div class='dk-f'><span>Drivers</span>" + XDK.seg("sp-ty", TYPES, PF.ty) + "</div>");
    types().forEach(function (t) {
      var a = agg(R.days, t), b = R.pdays.length ? agg(R.pdays, t) : null, k = XDK.kpi, p = function (x) { return b ? b[x] : null; };
      h += "<h3 class='sp-h'>" + esc(TN[t]) + "</h3>";
      if (!a) { h += "<div class='empty'>No supply data in this range.</div>"; return; }
      h += XDK.kpis([
        k("Online Drivers", "n1", a.on, p("on"), 0, "Average per day: Drivers with an availability session that day"),
        k("Median hours online", "n1", a.hrs, p("hrs"), 0, "Average of each day's median hours online (sessions capped at 12 hours)"),
        k("Drivers in matching pool", "n1", a.pool, p("pool"), 0, "Average per day: Drivers who were a candidate for at least one request (from Oct 15)"),
        k("Drivers who accepted", "n1", a.accd, p("accd"), 0, "Average per day: Drivers who accepted at least one offer (from Nov 19)"),
        k("Acceptance rate", "pc", a.ar, p("ar"), 0, "Offers accepted ÷ (accepted + rejected + ignored). Not comparable after Dec 10"),
        k("Requests per online Driver", "x2", a.rpd, p("rpd"), 1, "Metro Manila " + (t === "car" ? "Car" : "Moto Taxi") + " Ride Requests ÷ Online Drivers: demand on each Driver")
      ]);
    });
    return h + "</div>";
  }

  /* ---------- Active Drivers chart ---------- */
  function activeCard() {
    return "<div class='card'><div class='dk-dh'><h2 style='margin:0'>Active Drivers<span class='mu'>Metro Manila · per day</span></h2><div>" + XDK.seg("sp-am", AM, PF.am) + "</div></div><div id='sp-al'></div>" +
      "<p class='note' style='margin:8px 0 0'>" + esc({ on: "Online = an availability session that day.", accd: "Accepted at least one offer that day. Logged from Nov 19.", offd: "Received at least one offer that day. Logged from Oct 15.", pool: "A candidate Driver for at least one request that day. Logged from Oct 15." }[PF.am]) + (PF.am === "on" ? " Moto Taxi counts jump from about 30 to 100 on Nov 27: likely onboarding or a logging change, so check before reading it as growth." : "") + "</p></div>";
  }
  function activeDraw(go) {
    var el = $("#sp-al"), R = rRange(); if (!el || !R) return;
    var pal = dark() ? { car: "#338ced", moto: "#e76624" } : { car: "#257de0", moto: "#f47230" }, k = PF.am;
    XDK.line(el, { labels: R.days, xl: function (d) { return XDK.dlab(d); }, tl: function (d) { return XDK.plabel(d, "day"); }, height: 240, label: "Active Drivers",
      series: types().map(function (t) { return { name: t === "car" ? "Car Drivers" : "Moto Taxi Drivers", color: pal[t], vals: R.days.map(function (d) { var r = S[d] && S[d][t]; return r && r[k] != null ? r[k] : null; }) }; }),
      fmt: function (v) { return N(v) + " Drivers"; }, yfmt: function (v) { return N(v); } });
    if (go && motion()) drawIn(el);
  }

  /* ---------- motion: cards rise in one after another, numbers count up, chart lines draw from left to right.
     Runs when the page first shows data and when the type, range or chart metric changes; other redraws stay still. ---------- */
  var SIG = "";
  function motion() { return !matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function countUp(root) {
    [].forEach.call(root.querySelectorAll(".kpi b"), function (b, i) {
      var tn = b.firstChild; if (!tn || tn.nodeType !== 3) return;
      var m = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/.exec(tn.nodeValue); if (!m) return;
      var to = parseFloat(m[2].replace(/,/g, "")), dp = (m[2].split(".")[1] || "").length, t0 = 0, dur = 900, wait = 80 + i * 45;
      if (!isFinite(to)) return;
      function txt(v) { return m[1] + v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }) + m[3]; }
      tn.nodeValue = txt(0);
      function step(ts) { if (!t0) t0 = ts + wait; var k = Math.max(0, Math.min(1, (ts - t0) / dur)); tn.nodeValue = k >= 1 ? m[1] + m[2] + m[3] : txt(to * ease(k)); if (k < 1) requestAnimationFrame(step); }
      requestAnimationFrame(step);
    });
  }
  function drawIn(el) {
    [].forEach.call(el.querySelectorAll("svg.dk-ln path"), function (p, i) {
      var L = p.getTotalLength ? p.getTotalLength() : 0; if (!L) return;
      p.style.strokeDasharray = L + " " + L; p.style.strokeDashoffset = L;
      p.getBoundingClientRect();
      p.style.transition = "stroke-dashoffset 1.1s cubic-bezier(.4,.1,.2,1) " + (0.25 + i * 0.15) + "s";
      p.style.strokeDashoffset = 0;
      p.addEventListener("transitionend", function () { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; p.style.transition = ""; }, { once: true });
    });
  }

  /* ---------- comparison: day, week or month (averages per day) ---------- */
  function tables() {
    var v = PF.view, keys = {}; DAYS.forEach(function (d) { keys[XDK.pkey(d, v)] = 1; }); keys = Object.keys(keys).sort();
    if (!keys.length) return "";
    var cur = keys.indexOf(PF.per[v]) > -1 ? PF.per[v] : keys[keys.length - 1], prv = XDK.prev(cur, v), dd = {}; DAYS.forEach(function (d) { dd[d] = 1; });
    function inP(k) { return XDK.pdays(k, v).filter(function (d) { return dd[d]; }); }
    function partOf(k) { var pd = XDK.pdays(k, v), n = pd.filter(function (d) { return dd[d]; }).length; return v !== "day" && n && n < pd.length ? n + " of " + pd.length + " days" : ""; }
    var pa = partOf(cur), avg = v === "day" ? "" : " (avg per day)";
    var h = "<div class='card'><h2>Comparison<span class='mu'>Metro Manila · " + { day: "Day on day", week: "Week on week", month: "Month on month" }[v] + "</span></h2><div class='dk-bar'><div class='dk-f'><span>Compare</span>" + XDK.seg("sp-view", VIEWS, v) + "</div><div class='dk-f'><span>" + { day: "Day", week: "Week", month: "Month" }[v] + "</span>" + XDK.picker("sp-pp", v, keys, cur, partOf) + "</div></div>";
    types().forEach(function (t) {
      var a = agg(inP(cur), t) || {}, b = agg(inP(prv), t), tk = function (k) { return "sp1|" + v + "|" + t + "|" + k; };
      function R(k, lab, u, info, x) { return Object.assign({ k: k, label: lab, u: u, info: info, cur: a[k], prev: b ? b[k] : null }, x || {}); }
      h += "<h3 class='sp-h'>" + esc(TN[t]) + "</h3>" + XDK.table({ id: "sp-t-" + t, view: v, curNote: XDK.plabel(cur, v) + (pa ? " · " + pa : ""), prevNote: XDK.plabel(prv, v) + (b ? "" : " · no data"),
        rows: [
          R("on", "Online Drivers" + avg, "n1", "Drivers with an availability session that day."),
          R("hrs", "Median hours online", "n1", "Each day's median hours online" + (v === "day" ? "." : ", averaged over the " + v + ".")),
          R("pool", "Drivers in matching pool" + avg, "n1", "Candidate Drivers for at least one request. Logged from Oct 15."),
          R("offd", "Drivers offered" + avg, "n1", "Drivers who received at least one offer. Logged from Oct 15."),
          R("sent", "Offers sent", "n", "Driver-offer events, added up."),
          R("accd", "Drivers who accepted" + avg, "n1", "Drivers who accepted at least one offer. Logged from Nov 19."),
          R("ar", "Acceptance rate", "pc", "Offers accepted ÷ (accepted + rejected + ignored). Logging changed on Dec 11, so don't compare across it."),
          R("rpd", "Requests per online Driver", "x2", "Metro Manila " + (t === "car" ? "Car" : "Moto Taxi") + " Ride Requests ÷ Online Drivers.", { lo: 1 })
        ], tkey: tk, skey: function (k) { return tk(k) + "|" + cur; }, onChange: draw });
    });
    if (pa) h += "<ul class='dk-notes'><li>This " + v + " has " + pa + " so far.</li></ul>";
    return h + "</div>";
  }
  function caveats() {
    var l = ["Metro Manila pickups only: the sheet has no supply data for Bataan, Pampanga or other areas.",
      "Online Drivers and hours online exist for every day. Matching pool, offered and offers sent start on Oct 15; accepted counts and the acceptance rate start on Nov 19.",
      "Offer responses are logged differently from Dec 11 (Trip Radar listings added, rejected and ignored not recorded on Dec 12 and 13). Compare acceptance only up to Dec 10.",
      "Oct 15 to Nov 30 and Dec 1 onward come from two extractions, so they're not strictly comparable.",
      "Moto Taxi online counts rise from about 15 to 40 to about 80 to 115 from Nov 27. Verify before reading it as supply growth.",
      "Online Drivers is a session status whose exact meaning isn't confirmed. Hours online are capped at 12 per session."];
    if (PART) l.push(XDK.dlab(PART, 1) + " (today) is left out until the next 07:00 run completes it.");
    return "<div class='card sp-cav'><h2>Read this before using the numbers</h2><ul class='dk-notes'>" + l.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";
  }

  function pickTo(key) { return function (x) { if (PF[key] === x) return; PF[key] = x; savePF(); draw(); }; }
  XDK.onPick("sp-ty", pickTo("ty"));
  XDK.onPick("sp-am", pickTo("am"));
  XDK.onPick("sp-view", pickTo("view"));
  XDK.onPick("sp-pp", function (x) { if (PF.per[PF.view] === x) return; PF.per[PF.view] = x; savePF(); draw(); });
  var RZ = 0, RW = innerWidth; addEventListener("resize", function () { clearTimeout(RZ); RZ = setTimeout(function () { if (innerWidth !== RW) { RW = innerWidth; activeDraw(false); } }, 150); });

  function draw() {
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>"; else m.classList.add("dk-calm");
    var st = busy ? "Loading the Daily Performance Report…" : D && DAYS.length ? "Metro Manila · " + XDK.dlab(DAYS[0], 1) + " to " + XDK.dlab(DAYS[DAYS.length - 1], 1) + " · refreshed " + stamp(D.at) : "Press Refresh to load the Daily Performance Report.";
    var id = (XPM.app() || {}).reportSheet;
    var h = "<div class='top'><div><h1>Driver Supply</h1><p class='sub'>" + esc(st) + "</p></div><div class='btns dk-xbar'>" + (D ? XDK.pdfBtn("sp-pdf") : "") +
      (id ? "<a class='btn' href='https://docs.google.com/spreadsheets/d/" + esc(id) + "/edit' target='_blank' rel='noopener'>Open sheet ↗</a>" : "") +
      "<button class='btn pri' id='sp-rf'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh") + "</button></div></div>";
    if (err) h += "<p class='dx-err'>" + esc(err) + (/Integrations/.test(err) && XPM.admin() ? " <a href='index.html#integrations'>Open Integrations</a>" : "") + "</p>";
    if (D && DAYS.length) h += top() + activeCard() + tables() + caveats();
    else if (!busy && !err) h += "<div class='card'><div class='empty'>No supply data loaded yet. Press Refresh.</div></div>";
    var R0 = D && DAYS.length ? rRange() : null, sig = R0 ? [PF.ty, PF.am, R0.a, R0.b, D.at].join("|") : "", go = !!sig && sig !== SIG;
    if (sig) SIG = sig;
    $("#dxv").classList.toggle("sp-go", go && motion());
    $("#dxv").innerHTML = h;
    $("#sp-rf").onclick = sync;
    XDK.rangeWire("sp", PF, savePF, draw, rRange); activeDraw(go);
    if (go && motion()) countUp($("#dxv"));
    XDK.exportable($("#dxv"), "Driver Supply");
    if ($("#sp-pdf")) $("#sp-pdf").onclick = function () { XDK.pagePdf($("#dxv"), "Driver Supply", this); };
  }
  XPM.reentrant = true;
  XPM.onLock(function () { D = null; err = ""; busy = false; });
  XPM.ready(function () { load(); draw(); sync(); });
})();
