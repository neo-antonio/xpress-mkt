/* Xpress Marketing: Home (index.html#home). app.js hands over the ad-channel data and calls XHOME.mount(el, ctx).
   Sections (each redraws on its own; its title and icon link to its page):
     Calendar & Deliverables  posts scheduled today, missed posts this month, active asset requests
     Passenger Acquisition    Overview / Total / Paid / Organic; conversion rates (line chart), scorecards; Paid lists the media sources
     Request Fulfilment        requests, passengers, rides, fulfilment, frequency, drivers; a New customers switch
     Paid Ads Optimization    spend / installs / registrations / activations by ad channel (pie), the daily line, each channel's table
     Data Freshness           each data tab: latest day and status (thresholds set by the admin), import, report link, pause
   Each data section has its own dates and comparison (previous period or custom dates), and icon switches:
     Charts (sparklines), Compare (the change against the comparison), Forecast (fills missing and future days; dashed in charts, ⤴ after numbers).
   Sources: AppsFlyer = the AF Acqui tab (Code.gs, source=af_acqui); Databricks = the Daily Performance Report (source=dpr).
   Paid / organic: AppsFlyer attributes users to media sources, Databricks counts everyone, so organic = Databricks − AppsFlyer paid (floored at 0).
   On days without an AppsFlyer import, installs come from the report (its installs are AppsFlyer's total) and paid from the Meta AF / Google AF tabs. */
(function () {
  "use strict";
  var KEY = "xpm_home2", PKEY = "xpm_home_prefs3";
  function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function $(s, r) { return (r || document).querySelector(s); }
  var esc = XDK.esc, N = XDK.N, addD = XDK.addD;
  function p2(n) { return n < 10 ? "0" + n : "" + n; }
  function today() { var d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function yday() { return addD(today(), -1); }
  function pesoK(v) { if (v == null || !isFinite(v)) return "—"; var a = Math.abs(v); return "₱" + (a >= 1e6 ? (v / 1e6).toFixed(2) + "M" : a >= 1e4 ? (v / 1e3).toFixed(1) + "k" : Math.round(v).toLocaleString("en-US")); }
  function peso(v) { return v == null || !isFinite(v) ? "—" : "₱" + Math.round(v).toLocaleString("en-US"); }
  function pct(v, d) { return v == null || !isFinite(v) ? "—" : v.toFixed(d == null ? 1 : d) + "%"; }
  function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }
  function daysBetween(a, b) { var n = 0, d = a; while (d < b && n < 4000) { d = addD(d, 1); n++; } return n; }
  function plural(n, one, many) { return n === 1 ? one : many; }
  function span(a, b) { var o = [], d = a; while (d <= b && o.length < 1500) { o.push(d); d = addD(d, 1); } return o; }
  function rlab(a, b) { return a === b ? XDK.dlab(a, 1) : XDK.dlab(a) + " – " + XDK.dlab(b, 1); }
  function wday(d) { return new Date(d + "T00:00:00Z").getUTCDay(); }
  function dnum(d) { return Math.round(Date.parse(d + "T00:00:00Z") / 864e5); }

  var H = ld(KEY, null), busy = false, ERR = {}, CTX = null, EL = null;
  var PF = Object.assign({ r: {}, c: {}, cmp: {}, cc: {}, cmpOn: {}, ch: {}, fc: {}, af: "overview", nc: 0, dArea: "all", aArea: "all", am: "spend" }, ld(PKEY, {}));
  function savePF() { lset(PKEY, PF); }
  /* a stored choice that no longer exists falls back to the default, so its dropdown always shows */
  function okv(v, list, d) { return list.some(function (x) { return x[0] === v; }) ? v : d; }
  function on(map, k, def) { return map[k] == null ? def : !!map[k]; }

  /* ---------- loading ---------- */
  function feed(q) {
    return fetch(XPM.feed("source=" + q + "&t=" + Date.now())).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source && j.source !== q) throw new Error("redeploy Code.gs as a new version");
      return j;
    });
  }
  function arFeed() {
    var u = XPM.assetUrl ? XPM.assetUrl() : ""; if (!u) return Promise.reject(new Error("add the Asset Requests web app URL in Integrations"));
    return fetch(u + (u.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now() + "&token=" + encodeURIComponent(XPM.token())).then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error"); return j; });
  }
  function load() {
    if (busy) return Promise.resolve(); busy = true; ERR = {}; head();
    var o = H ? JSON.parse(JSON.stringify(H)) : {};
    function keep(k, p, f) { return p.then(function (j) { o[k] = f(j); }, function (e) { ERR[k] = e.message; }); }
    return Promise.all([
      keep("af", feed("af_acqui"), function (j) { return { rows: j.rows || [], cfg: j.cfg || {}, hasRev: !!j.hasRev, hasPot: !!j.hasPot }; }),
      keep("coh", feed("af_cohort"), function (j) { var l = ""; (j.rows || []).forEach(function (r) { if (r.day > l) l = r.day; }); return { last: l }; }),
      keep("dpr", feed("dpr"), function (j) { return { orders: j.orders || [], pax: j.pax || [], supply: j.supply || [], acq: j.acq || [], latest: j.latest || "" }; }),
      keep("cal", feed("calendar"), function (j) { return { posts: (j.posts || []).map(function (p) { return { date: p.date, status: p.status || "" }; }) }; }),
      keep("ar", arFeed(), function (j) { return { rows: (j.rows || []).map(function (r) { return { status: r.status || "" }; }) }; })
    ]).then(function () { o.at = Date.now(); H = o; lset(KEY, H); index(); }).then(function () { busy = false; draw(); if (CTX && CTX.loaded) CTX.loaded(); });
  }

  /* ---------- model ---------- */
  var AF = {}, AFDAYS = [], DB = {}, DBDAYS = [], ORD = {}, PX = {}, SUP = {};
  function index() {
    AF = {}; DB = {}; ORD = {}; PX = {}; SUP = {}; AQ = {};
    if (H && H.af) H.af.rows.forEach(function (r) { (AF[r.day] || (AF[r.day] = [])).push(r); });
    AFDAYS = Object.keys(AF).sort();
    if (H && H.dpr) {
      H.dpr.acq.forEach(function (r) { if (r[2] != null) DB[r[0]] = { i: r[1], s: r[2] || 0, bx: r[3] || 0, rx: r[5] || 0, d0: r[4], d1: r[6], d7: r[7] }; });
      H.dpr.orders.forEach(function (r) { (ORD[r[0]] || (ORD[r[0]] = [])).push(r); });
      (H.dpr.pax || []).forEach(function (r) { PX[r[0]] = r; });
      H.dpr.supply.forEach(function (r) { SUP[r.day] = r; });
    }
    DBDAYS = Object.keys(DB).sort();
  }
  /* the AppsFlyer channel tabs (Meta AF, Google AF) from app.js: a media source linked to one (gear icon on Passenger Acquisition) uses its numbers */
  function chanDay(link, day) {
    var c = { google_af: "google", meta_af: "meta" }[link]; if (!c || !CTX) return null;
    var o = null; CTX.afrows().forEach(function (r) { if (r.c === c && r.d === day && !r.x) { o = o || { i: 0, s: 0, b: 0, r: 0 }; o.i += r.afi || 0; o.s += r.afr || 0; o.b += r.afb || 0; o.r += r.afs || 0; } });
    return o;
  }
  function cfg(n) { return (H && H.af && H.af.cfg[n]) || {}; }
  function typeOf(n) { var c = cfg(n); return c.t ? c.t : /organic/i.test(n) ? "organic" : "paid"; }
  /* one AppsFlyer day split into media sources (the same rules as Passenger Acquisition) */
  function parts(day) {
    var rows = AF[day] || [], out = [];
    if (rows.some(function (r) { return r.src; })) {
      rows.forEach(function (r) {
        var n = r.src || "(no media source)", ch = cfg(n).link ? chanDay(cfg(n).link, day) : null;
        var p = ch || { i: r.installs || 0, s: r.signups || 0, b: r.bookings || 0, r: r.rides || 0 };
        out.push({ name: n, t: typeOf(n), i: p.i, s: p.s, b: p.b, r: p.r, rev: r.rev || 0, prev: r.prev || 0 });
      });
      return out;
    }
    var t = { i: 0, s: 0, b: 0, r: 0, rev: 0, prev: 0 }, paid = { i: 0, s: 0, b: 0, r: 0 };
    rows.forEach(function (r) { t.i += r.installs || 0; t.s += r.signups || 0; t.b += r.bookings || 0; t.r += r.rides || 0; t.rev += r.rev || 0; t.prev += r.prev || 0; });
    [["google_af", "Google AF"], ["meta_af", "Meta AF"]].forEach(function (c) { var ch = chanDay(c[0], day); if (ch) { ["i", "s", "b", "r"].forEach(function (k) { paid[k] += ch[k]; }); out.push({ name: c[1], t: "paid", i: ch.i, s: ch.s, b: ch.b, r: ch.r, rev: 0, prev: 0 }); } });
    out.push({ name: "Organic & other", t: "organic", i: t.i - paid.i, s: t.s - paid.s, b: t.b - paid.b, r: t.r - paid.r, rev: t.rev, prev: t.prev });
    return out;
  }
  /* paid media sources of a day: AppsFlyer's, or the channel tabs on days without an import */
  function paidParts(d) {
    if (AF[d]) return parts(d).filter(function (p) { return p.t === "paid"; });
    var o = []; [["google_af", "Google AF"], ["meta_af", "Meta AF"]].forEach(function (c) { var x = chanDay(c[0], d); if (x) o.push({ name: c[1], i: x.i, s: x.s, b: x.b, r: x.r, prev: 0, rev: 0 }); });
    return o;
  }
  /* one day of acquisition: for each metric t (total), p (paid), o (organic); null where the source has no data that day */
  var AQ = {};
  function aqDay(d) {
    if (AQ[d]) return AQ[d];
    var af = AF[d] ? parts(d) : null, db = DB[d], o = {};
    function sum(k, t) { var v = 0; af.forEach(function (p) { if (!t || p.t === t) v += p[k] || 0; }); return v; }
    var ch = null; if (!af && db) ["google_af", "meta_af"].forEach(function (c) { var x = chanDay(c, d); if (x) { ch = ch || { i: 0, s: 0, b: 0, r: 0 }; ["i", "s", "b", "r"].forEach(function (k) { ch[k] += x[k]; }); } });
    /* installs: the report (Databricks) first, AppsFlyer on days the report doesn't have yet */
    var dbi = db && db.i != null ? db.i : null, afi = af ? sum("i") : null, pi = af ? sum("i", "paid") : ch ? ch.i : null;
    o.fb = dbi == null && afi != null;
    o.i = dbi != null ? { t: dbi, p: pi, o: pi != null ? Math.max(0, dbi - pi) : null } : af ? { t: afi, p: pi, o: sum("i", "organic") } : { t: null, p: pi, o: null };
    /* AppsFlyer's own counts, for the cards switched to AppsFlyer */
    o.A = {}; ["i", "s", "b", "r"].forEach(function (k) { o.A[k] = af ? { t: sum(k), p: sum(k, "paid"), o: sum(k, "organic") } : { t: null, p: ch ? ch[k] : null, o: null }; });
    o.prev = af ? { t: sum("prev"), p: sum("prev", "paid"), o: sum("prev", "organic") } : { t: null, p: null, o: null };
    o.rev = af ? { t: sum("rev"), p: sum("rev", "paid"), o: sum("rev", "organic") } : { t: null, p: null, o: null };
    [["s", "s"], ["b", "bx"], ["r", "rx"]].forEach(function (m) {
      var t = db ? db[m[1]] : null, p = af ? sum(m[0], "paid") : ch ? ch[m[0]] : null;
      o[m[0]] = { t: t, p: p, o: t != null && p != null ? Math.max(0, t - p) : null };
    });
    ["d0", "d1", "d7"].forEach(function (k) { o[k] = db && db[k] != null ? { n: db[k], d: db.s } : null; });
    return (AQ[d] = o);
  }

  /* ---------- dates: each section has its own range and comparison ----------
     R: a, b (the whole period), all (every day of it), days (those up to yesterday), fdays (the future ones), pdays (the comparison),
        sdays (chart days: the period, or the 14 days up to its end when it's shorter than a week), fc (forecast on) */
  var RANGES = [["yday", "Yesterday"], ["last7", "Last 7 days"], ["last14", "Last 14 days"], ["last30", "Last 30 days"], ["tweek", "This week"], ["tmonth", "This month"], ["lmonth", "Last month"], ["custom", "Custom dates"]];
  var CMPS = [["prev", "Previous period"], ["custom", "Custom dates"]];
  function monthStart(d) { return d.slice(0, 8) + "01"; }
  function monthEnd(d) { var t = new Date(+d.slice(0, 4), +d.slice(5, 7), 0); return t.getFullYear() + "-" + p2(t.getMonth() + 1) + "-" + p2(t.getDate()); }
  function weekStart(d) { var w = (wday(d) + 6) % 7; return addD(d, -w); } /* Monday */
  function range(sec) {
    var k = PF.r[sec] || "yday", c = PF.c[sec] || {}, y = yday(), t = today(), a, b = y, fc = on(PF.fc, sec, false);
    if (k === "last7") a = addD(y, -6); else if (k === "last14") a = addD(y, -13); else if (k === "last30") a = addD(y, -29);
    else if (k === "tweek") { a = weekStart(t); b = addD(a, 6); }
    else if (k === "tmonth") { a = monthStart(t); b = monthEnd(t); }
    else if (k === "lmonth") { b = addD(monthStart(t), -1); a = monthStart(b); }
    else if (k === "custom" && c.from && c.to) { a = c.from <= c.to ? c.from : c.to; b = c.from <= c.to ? c.to : c.from; }
    else a = y;
    var all = span(a, b), days = all.filter(function (d) { return d <= y; }), fdays = all.filter(function (d) { return d > y; });
    /* comparison: custom dates, or the period just before; like for like (the same number of days) unless the forecast fills the period */
    var pdays, cc = PF.cc[sec] || {}, custom = PF.cmp[sec] === "custom" && cc.from && cc.to;
    if (custom) pdays = span(cc.from <= cc.to ? cc.from : cc.to, cc.from <= cc.to ? cc.to : cc.from);
    else {
      var n = fc ? all.length : days.length, pa;
      if (k === "tmonth") pa = monthStart(addD(a, -1)); else if (k === "tweek") pa = addD(a, -7); else pa = addD(a, -all.length);
      pdays = n ? span(pa, addD(pa, n - 1)) : [];
    }
    var cdays = fc ? all : days, sdays = cdays;
    if (cdays.length < 7) { var e = cdays.length ? cdays[cdays.length - 1] : y; sdays = span(addD(e, -13), e); }
    return { k: k, a: a, b: b, all: all, days: days, fdays: fdays, pdays: pdays, sdays: sdays, fc: fc, cmpLab: custom ? rlab(pdays[0], pdays[pdays.length - 1]) : "previous" };
  }
  /* a short range for a dropdown button: "Dec 1–14", "Nov 28–Dec 4" */
  var MS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function slab(a, b) {
    if (!a || !b) return "Custom dates";
    var ma = MS[+a.slice(5, 7) - 1], mb = MS[+b.slice(5, 7) - 1], da = +a.slice(8), db = +b.slice(8);
    if (a === b) return ma + " " + da;
    return a.slice(0, 7) === b.slice(0, 7) ? ma + " " + da + "–" + db : ma + " " + da + "–" + mb + " " + db;
  }
  /* custom dates live in the dropdown itself: picking "Custom dates" opens a small popup, and the button then shows the dates */
  function dateCtl(sec, R) {
    var cmpOn = on(PF.cmpOn, sec, true), cust = PF.cmp[sec] === "custom" && R.cmpLab !== "previous";
    var rg = RANGES.map(function (o) { return o[0] === "custom" && R.k === "custom" ? [o[0], o[1], "", slab(R.a, R.b)] : o; });
    var cp = CMPS.map(function (o) { return o[0] === "custom" && cust ? [o[0], o[1], "", slab(R.pdays[0], R.pdays[R.pdays.length - 1])] : o; });
    var h = "<div class='hm-rg'>" + XDK.dd("hm-rg-" + sec, rg, R.k, "hm-rgd");
    if (cmpOn) h += "<span class='hm-cpw'><span class='hm-vs'>vs</span>" + XDK.dd("hm-cp-" + sec, cp, cust ? "custom" : "prev", "hm-cpd") + "</span>";
    return h + "</div>";
  }
  /* a small date popover: From, To, Apply */
  function datePop(btn, sec, which) {
    if (!sec) { var p = btn.getAttribute("data-pop").split("|"); sec = p[0]; which = p[1]; }
    var store = which === "c" ? PF.cc : PF.c, cur = store[sec] || {}, R = range(sec);
    closePops();
    var f = cur.from || (which === "c" ? R.pdays[0] : R.a), t = cur.to || (which === "c" ? R.pdays[R.pdays.length - 1] : R.b);
    var d = document.createElement("div"); d.className = "hm-pop"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", which === "c" ? "Compare with" : "Dates");
    d.innerHTML = "<b>" + (which === "c" ? "Compare with" : "Dates") + "</b><label>From<input type='date' value='" + esc(f || "") + "'></label><label>To<input type='date' value='" + esc(t || "") + "'></label>" +
      "<div class='hm-popb'><button type='button' class='btn'>Cancel</button><button type='button' class='btn pri'>Apply</button></div>";
    document.body.appendChild(d);
    var r = btn.getBoundingClientRect(); d.style.top = (r.bottom + scrollY + 6) + "px"; d.style.left = Math.max(8, Math.min(r.left + scrollX, scrollX + innerWidth - d.offsetWidth - 8)) + "px";
    var ins = d.querySelectorAll("input"); ins[0].focus();
    d.querySelector(".btn").onclick = closePops;
    d.querySelector(".btn.pri").onclick = function () { if (!ins[0].value || !ins[1].value) return; store[sec] = { from: ins[0].value, to: ins[1].value }; if (which === "c") PF.cmp[sec] = "custom"; else PF.r[sec] = "custom"; savePF(); closePops(); drawSec(sec, "diff"); };
    d.addEventListener("keydown", function (e) { if (e.key === "Enter") d.querySelector(".btn.pri").click(); if (e.key === "Escape") { closePops(); btn.focus(); } });
  }
  function closePops() { document.querySelectorAll(".hm-pop").forEach(function (x) { x.remove(); }); }

  /* ---------- forecast ----------
     Fills days without data (missing or still to come). Weekly views (up to 14 days): the average of the same weekday over the last 4 weeks.
     Monthly views: a straight-line trend over the last 8 weeks, times each weekday's usual share. History is the data up to yesterday. */
  var FCM = { weekday: "average of the same weekday over the last 4 weeks", trend: "8-week trend, adjusted for the day of the week" };
  function fcModel(R) { return R.all.length > 14 ? "trend" : "weekday"; }
  function forecast(get, targets, model) {
    var out = {}; if (!targets.length) return out;
    var y = yday(), hist = []; span(addD(y, -55), y).forEach(function (d) { var v = get(d); if (v != null && isFinite(v)) hist.push([d, v]); });
    if (hist.length < 3) return out;
    if (model === "weekday") {
      targets.forEach(function (d) { var w = wday(d), same = hist.filter(function (h) { return wday(h[0]) === w; }).slice(-4), base = same.length ? same : hist.slice(-7); out[d] = base.reduce(function (s, h) { return s + h[1]; }, 0) / base.length; });
      return out;
    }
    var n = hist.length, sx = 0, sy = 0, sxx = 0, sxy = 0; hist.forEach(function (h) { var x = dnum(h[0]); sx += x; sy += h[1]; sxx += x * x; sxy += x * h[1]; });
    var den = n * sxx - sx * sx, sl = den ? (n * sxy - sx * sy) / den : 0, ic = (sy - sl * sx) / n, fit = function (d) { return ic + sl * dnum(d); };
    var fac = {}, cnt = {}; hist.forEach(function (h) { var f = fit(h[0]); if (f > 0) { var w = wday(h[0]); fac[w] = (fac[w] || 0) + h[1] / f; cnt[w] = (cnt[w] || 0) + 1; } });
    targets.forEach(function (d) { var w = wday(d), f = fit(d) * (cnt[w] ? fac[w] / cnt[w] : 1); out[d] = Math.max(0, f); });
    return out;
  }
  /* a metric over some days: actual sum, plus the forecast for the days without data when the forecast is on */
  function msum(get, days, R) {
    var s = 0, n = 0, miss = [];
    days.forEach(function (d) { var v = get(d); if (v != null && isFinite(v)) { s += v; n++; } else miss.push(d); });
    var o = { v: n ? s : null, n: n, miss: miss, fn: 0 };
    if (R && R.fc && days === R.days) {
      var tg = miss.concat(R.fdays), f = forecast(get, tg, fcModel(R)), fs = 0, fn = 0;
      tg.forEach(function (d) { if (f[d] != null) { fs += f[d]; fn++; } });
      if (fn) { o.v = (o.v || 0) + fs; o.fn = fn; o.fdays = tg.filter(function (d) { return f[d] != null; }); o.fmap = f; }
    }
    return o;
  }
  /* the comparison, day for day: the n-th day of the period against the n-th of the comparison, on the days both have
     (forecast days count when the forecast is on). Returns { a: this period, b: the comparison, n, L } */
  function cmpOf(get, R, m) {
    var cur = R.fc ? R.all : R.days, L = Math.min(cur.length, R.pdays.length), a = 0, b = 0, n = 0;
    if (cur.length !== R.pdays.length) {
      /* periods of different lengths (custom comparison): average per day on each side */
      var sa = 0, na = 0, sb = 0, nb = 0;
      cur.forEach(function (d) { var v = get(d); if ((v == null || !isFinite(v)) && m && m.fmap) v = m.fmap[d]; if (v != null && isFinite(v)) { sa += v; na++; } });
      R.pdays.forEach(function (d) { var v = get(d); if (v != null && isFinite(v)) { sb += v; nb++; } });
      return na && nb ? { a: sa / na, b: sb / nb, n: L, L: L, avg: true } : null;
    }
    for (var i = 0; i < L; i++) {
      var d = cur[i], v = get(d); if ((v == null || !isFinite(v)) && m && m.fmap) v = m.fmap[d];
      var p = get(R.pdays[i]); if (v != null && isFinite(v) && p != null && isFinite(p)) { a += v; b += p; n++; }
    }
    return n ? { a: a, b: b, n: n, L: L } : null;
  }
  function cmpNote(cp) { return cp && cp.avg ? "The periods differ in length, so they're compared as averages per day." : cp && cp.n < cp.L ? "Compared on the " + cp.n + " of " + cp.L + " days both periods have." : ""; }
  /* a ratio compared the same way (both parts on the same days) */
  function cmpRatio(gn, gd, R, mn, md, mul) {
    var cur = R.fc ? R.all : R.days, L = Math.min(cur.length, R.pdays.length), a = 0, b = 0, c = 0, e = 0, n = 0;
    if (cur.length !== R.pdays.length) { /* different lengths: a ratio of each side's own sums */
      cur.forEach(function (d) { var x = val(gn, mn, d), y = val(gd, md, d); if (x != null && isFinite(x) && y != null && isFinite(y)) { a += x; b += y; } });
      R.pdays.forEach(function (d) { var p = gn(d), q = gd(d); if (p != null && isFinite(p) && q != null && isFinite(q)) { c += p; e += q; } });
      return b && e ? { a: a / b * mul, b: c / e * mul, n: L, L: L } : null;
    }
    function val(g, m, d) { var v = g(d); if ((v == null || !isFinite(v)) && m && m.fmap) v = m.fmap[d]; return v; }
    for (var i = 0; i < L; i++) {
      var d = cur[i], x = val(gn, mn, d), y = val(gd, md, d), p = gn(R.pdays[i]), q = gd(R.pdays[i]);
      if ([x, y, p, q].every(function (z) { return z != null && isFinite(z); })) { a += x; b += y; c += p; e += q; n++; }
    }
    return n && b && e ? { a: a / b * mul, b: c / e * mul, n: n, L: L } : null;
  }
  /* a daily line with the forecast in its own flags (dashed in the charts) */
  function mline(get, R) {
    var vals = R.sdays.map(get), fcv = R.sdays.map(function () { return false; });
    if (R.fc) {
      var tg = R.sdays.filter(function (d, i) { return vals[i] == null && (R.all.indexOf(d) > -1); }), f = forecast(get, tg, fcModel(R));
      R.sdays.forEach(function (d, i) { if (vals[i] == null && f[d] != null) { vals[i] = f[d]; fcv[i] = true; } });
    }
    return { vals: vals, fc: fcv };
  }

  /* ---------- icons ---------- */
  function ico(p, s) { return "<svg width='" + (s || 16) + "' height='" + (s || 16) + "' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + p + "</svg>"; }
  var I = {
    ads: "<path d='m3 11 18-5v12L3 14v-3z'/><path d='M11.6 16.8a3 3 0 1 1-5.8-1.6'/>",
    leaf: "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'/><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'/>",
    box: "<path d='M21 8 12 3 3 8v8l9 5 9-5z'/><path d='m3 8 9 5 9-5M12 13v8'/>",
    send: "<path d='m22 2-7 20-4-9-9-4z'/><path d='M22 2 11 13'/>",
    warn: "<path d='M12 9v4M12 17h.01'/><path d='M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'/>",
    ok: "<circle cx='12' cy='12' r='9'/><path d='m8 12 3 3 5-6'/>",
    cal: "<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M16 3v4M8 3v4M3 10h18'/>",
    trend: "<path d='m22 7-8.5 8.5-5-5L2 17'/><path d='M16 7h6v6'/>",
    spark: "<path d='M3 3v18h18'/><path d='m7 15 4-5 3 3 5-6'/>",
    cmp: "<path d='M8 3 4 7l4 4'/><path d='M4 7h16'/><path d='m16 21 4-4-4-4'/><path d='M20 17H4'/>",
    users: "<circle cx='9' cy='8' r='4'/><path d='M2 21a7 7 0 0 1 14 0'/><path d='M19 8v6M22 11h-6'/>",
    arrow: "<path d='M5 12h14M13 6l6 6-6 6'/>",
    ext: "<path d='M14 4h6v6M20 4l-9 9'/><path d='M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5'/>",
    up: "<path d='M12 19V5M5 12l7-7 7 7'/>",
    pause: "<rect x='6' y='5' width='4' height='14' rx='1'/><rect x='14' y='5' width='4' height='14' rx='1'/>",
    play: "<path d='M7 5v14l11-7z'/>",
    gear: "<circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'/>",
    dots: "<circle cx='12' cy='5' r='1.3'/><circle cx='12' cy='12' r='1.3'/><circle cx='12' cy='19' r='1.3'/>",
    flag: "<path d='M5 21V4M5 4h11l-2 4 2 4H5'/>",
    eye: "<path d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'/><circle cx='12' cy='12' r='3'/>",
    eyeoff: "<path d='M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.6M6.6 6.6A17.4 17.4 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6'/><path d='M9.9 9.9a3 3 0 0 0 4.2 4.2'/><path d='m2 2 20 20'/>",
    moto: "<circle cx='19.64' cy='16.75' r='2.86'/><circle cx='4.36' cy='16.75' r='2.86'/><path d='M17.73 7.2h-.84a4.89 4.89 0 0 0-3.46 1.44A4.9 4.9 0 0 1 10 10.07H1.5'/><path d='M22.5 11.98l-3.82-.96'/><path d='M19.64 16.75 16.77 3.39h-2.86'/><path d='M11.05 16.75H7.23'/><path d='M4.36 10.07a5 5 0 0 1 4.29 2.48l2.4 4.2h2.86l.18-.92a6.19 6.19 0 0 1 4.33-4.73l.26-.08'/>",
    link: "<path d='M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7'/><path d='M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'/>"
  };
  function navIco(k) { var p = XPM.icon ? XPM.icon(k) : ""; return p ? ico(p, 18) : ""; }
  /* a section: its title and icon link to its page (no underline) */
  /* rowA: the dates and the comparison; rowB: filters on the left, switches on the right. Fixed rows, so hiding a control never wraps the rest */
  function section(id, icon, title, rowA, rowB, body, href, cls) {
    var t = "<span class='hm-si'>" + icon + "</span><span>" + title + "</span>";
    return "<section class='hm-sec" + (cls ? " " + cls : "") + "' id='" + id + "'><div class='hm-sh'><h2>" + (href ? "<a href='" + href + "' title='Open " + title.replace(/&amp;/g, "&") + "'>" + t + "</a>" : t) + "</h2>" + (rowA ? "<div class='hm-ra'>" + rowA + "</div>" : "") + "</div>" +
      (rowB ? "<div class='hm-rb'>" + rowB + "</div>" : "") + body + "</section>";
  }
  /* icon switches: Charts, Compare, Forecast, New customers */
  function tog(sec, kind, onv, icon, label) {
    return "<button type='button' class='hm-tg2" + (onv ? " on" : "") + "' data-tog='" + sec + "|" + kind + "' aria-pressed='" + onv + "' title='" + esc(label) + (onv ? ": on" : ": off") + "' aria-label='" + esc(label) + "'>" + ico(icon, 17) + "</button>";
  }
  function togs(sec, extra) {
    return "<div class='hm-tgs'>" + (extra || "") + (sec === "ads" ? "" : tog(sec, "ch", on(PF.ch, sec, false), I.spark, "Charts under the scorecards")) + tog(sec, "cmp", on(PF.cmpOn, sec, true), I.cmp, "Compare") +
      (sec === "ads" ? "" : tog(sec, "fc", on(PF.fc, sec, false), I.trend, "Forecast: fills days without data and the rest of the week or month" + (sec === "acq" ? ", and D7 for sign-up days that haven't reached day 7" : "") + ". Up to 14 days: the average of the same weekday over the last 4 weeks. Longer: an 8-week trend, adjusted for the day of the week")) + "</div>";
  }

  /* ---------- scorecards ----------
     c: { k, label, src (long hover), val, prev, u ("n" | "pc" | "peso" | "x2" | "n1"), lo, noun ("rides"…), cmp (show the change), cmpLab,
          fc: {n, days, model} when the number includes a forecast, warn: [lines] for the ⚠, sub: [html], spark: {days, series: [{name, color, vals, fc}], fmt}, dim } */
  var SPK = {};
  function fmtU(u, v) { return v == null || !isFinite(v) ? "—" : u === "pc" ? pct(v, 2) : u === "peso" ? pesoK(v) : u === "x2" ? v.toFixed(2) + "×" : u === "n1" ? (+v.toFixed(1)).toLocaleString("en-US") : N(v); }
  function card(c) {
    var base = c.cur != null ? c.cur : c.val;
    var d = base != null && c.prev != null && c.prev !== 0 ? (c.u === "pc" ? base - c.prev : (base - c.prev) / Math.abs(c.prev) * 100) : null, good = d == null ? null : c.lo ? d <= 0 : d >= 0;
    var w = (c.warn || []).filter(Boolean);
    var wi = w.length ? "<span class='hm-wi' tabindex='0' role='button' aria-label='About this number'>" + ico(I.warn, 15) + "<span class='hm-wt' role='tooltip'>" + w.map(esc).join("<br>") + "</span></span>" : "";
    var fi = c.fc && c.fc.n ? "<span class='hm-wi hm-fi' tabindex='0' role='button' aria-label='Includes a forecast'>" + ico(I.trend, 15) + "<span class='hm-wt' role='tooltip'>Includes a forecast for " + c.fc.n + " " + plural(c.fc.n, "day", "days") + " (" + esc(rlab(c.fc.days[0], c.fc.days[c.fc.days.length - 1])) + "): " + esc(FCM[c.fc.model]) + ".</span></span>" : "";
    var h = "<div class='hm-kc" + (c.dim ? " dim" : "") + "' data-k='" + c.k.replace(/^dn|^dx/, "d") + "'><span class='hm-kl' title='" + esc(c.src) + "'>" + (c.ico || "") + esc(c.label) + "</span>" + (c.btn || "") + "<div class='hm-kv'><b>" + fmtU(c.u, c.val) + "</b>" + fi + wi + "</div>";
    if (c.cmp) h += d != null ? "<div class='hm-kd " + (good ? "good" : "bad") + "'>" + (d >= 0 ? "▲ " : "▼ ") + (c.u === "pc" ? Math.abs(d).toFixed(2) + " pts" : Math.abs(d).toFixed(1) + "%") + " <span>vs " + esc(c.cmpLab || "previous") + " " + esc(c.avg ? fmtU(c.u === "n" ? "n1" : c.u, c.prev) : fmtU(c.u, c.prev)) + (c.noun ? " " + esc(c.noun) : "") + (c.avg ? " a day" : "") + "</span></div>" : "<div class='hm-kd'><span>No comparison</span></div>";
    h += (c.sub || []).filter(Boolean).map(function (s) { return "<div class='hm-ks'>" + s + "</div>"; }).join("");
    if (c.spark && SHOWSP) { SPK[c.k] = c.spark; h += "<div class='hm-sp' data-spk='" + c.k + "'></div>"; }
    return h + "</div>";
  }
  var SHOWSP = true; /* SHOWSP: the section's Charts switch, while its cards are built; SPANIM: the section whose charts were just turned on */
  function sparkDraw(el) {
    var s = SPK[el.getAttribute("data-spk")]; if (!s) return;
    var W = 240, Hh = 44, all = []; s.series.forEach(function (x) { x.vals.forEach(function (v) { if (v != null && isFinite(v)) all.push(v); }); });
    if (!all.length) { el.innerHTML = "<div class='hm-spn'>No data for these days</div>"; return; }
    var mn = Math.min.apply(null, all), mx = Math.max.apply(null, all); if (s.zero !== false) mn = Math.min(0, mn); if (mx === mn) mx = mn + 1;
    var n = s.days.length, X = function (i) { return n > 1 ? i / (n - 1) * W : W / 2; }, Y = function (v) { return Hh - 3 - (v - mn) / (mx - mn) * (Hh - 6); };
    function pl(p, col, dash) { return p.length > 1 ? "<polyline points='" + p.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + "' fill='none' stroke='" + col + "' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round' vector-effect='non-scaling-stroke'" + (dash ? " stroke-dasharray='3 3'" : "") + "/>" : p.length ? "<circle cx='" + p[0][0] + "' cy='" + p[0][1] + "' r='2' fill='" + col + "'/>" : ""; }
    var g = s.series.map(function (x) {
      /* solid for data, dashed for the forecast (joined to the point before it); the target line is dashed too */
      var out = "", seg = [], fseg = [], prev = null, area = [];
      x.vals.forEach(function (v, i) {
        var f = x.fc && x.fc[i];
        if (v == null || !isFinite(v)) { out += pl(seg, x.color, x.dash) + pl(fseg, x.color, 1); seg = []; fseg = []; prev = null; return; }
        var pt = [X(i), Y(v)];
        if (f) { if (!fseg.length && prev && !prev.f) fseg.push(prev.p); fseg.push(pt); if (seg.length) { out += pl(seg, x.color, x.dash); seg = []; } }
        else { if (fseg.length) { out += pl(fseg, x.color, 1); fseg = []; } seg.push(pt); if (!x.dash) area.push(pt); }
        prev = { p: pt, f: f };
      });
      out += pl(seg, x.color, x.dash) + pl(fseg, x.color, 1);
      if (s.series.length === 1 && area.length > 1) out = "<polygon points='" + area[0][0].toFixed(1) + "," + Hh + " " + area.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + " " + area[area.length - 1][0].toFixed(1) + "," + Hh + "' fill='" + x.color + "' opacity='.12'/>" + out;
      return out;
    }).join("");
    el.innerHTML = "<svg viewBox='0 0 " + W + " " + Hh + "' preserveAspectRatio='none' aria-hidden='true'>" + g + "<line class='hm-spx' x1='0' x2='0' y1='0' y2='" + Hh + "' visibility='hidden'/></svg>" +
      "<div class='hm-spl'><span>" + esc(XDK.dlab(s.days[0])) + "</span><span>" + esc(XDK.dlab(s.days[n - 1])) + "</span></div><div class='hm-spt' hidden></div>";
    var svg = el.querySelector("svg"), ln = el.querySelector(".hm-spx"), tip = el.querySelector(".hm-spt");
    svg.addEventListener("mousemove", function (e) {
      var r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (n - 1))));
      ln.setAttribute("x1", X(i)); ln.setAttribute("x2", X(i)); ln.setAttribute("visibility", "visible");
      tip.hidden = false; tip.innerHTML = "<b>" + esc(XDK.dlab(s.days[i], 1)) + "</b>" + s.series.map(function (x) { var v = x.vals[i]; return "<span><i style='background:" + x.color + "'></i>" + esc(x.name) + ": " + (v == null || !isFinite(v) ? "—" : esc(s.fmt(v)) + (x.fc && x.fc[i] ? " (forecast)" : "")) + "</span>"; }).join("");
      var left = (e.clientX - r.left) / r.width * 100; tip.style.left = Math.max(0, Math.min(100, left)) + "%"; tip.style.transform = "translateX(" + (left > 60 ? "-100%" : "0") + ")";
    });
    svg.addEventListener("mouseleave", function () { ln.setAttribute("visibility", "hidden"); tip.hidden = true; });
  }
  function missLine(m, R, why) { if (!m.miss.length || (R.fc && m.fn)) return ""; return (m.n ? "Data is incomplete: " + m.n + " of " + R.days.length + " days have data (" + rlab(R.days[0], R.days[R.days.length - 1]) + ")." : "No data for " + rlab(R.days[0], R.days[R.days.length - 1]) + ".") + (why ? " " + why + "." : ""); }
  function PAL() { return dark() ? { t: "#5fb0e0", p: "#338ced", o: "#00a888", a: "#e76624", d: "#e24d8b", c3: "#9887ef" } : { t: "#0b4060", p: "#257de0", o: "#00b894", a: "#f47230", d: "#ee7fac", c3: "#6a4ce2" }; }

  /* ---------- Calendar & Deliverables: about today and this month ---------- */
  function arGroup(st) { st = String(st || "").trim().toLowerCase(); return /for posting/.test(st) ? "ready" : /^(posted|done)$/.test(st) ? "posted" : /hold|archiv|cancel/.test(st) ? "cancelled" : "todo"; }
  function calSec() {
    var t = today(), ym = t.slice(0, 7), l = [];
    if (H && H.cal) {
      var posts = H.cal.posts, tod = posts.filter(function (p) { return p.date === t && arGroup(p.status) !== "cancelled"; }).length;
      var miss = posts.filter(function (p) { var g = arGroup(p.status); return p.date.slice(0, 7) === ym && p.date < t && (g === "todo" || g === "ready"); }).length;
      l.push(["cal", tod ? "" : "mu", tod ? "There " + plural(tod, "is <b>1</b> post", "are <b>" + tod + "</b> posts") + " scheduled today." : "There are no posts scheduled today.", "content-calendar.html"]);
      l.push([miss ? "warn" : "ok", miss ? "bad" : "ok", miss ? "There " + plural(miss, "is <b>1</b> missed calendar post", "are <b>" + miss + "</b> missed calendar posts") + " this month." : "There are no missed calendar posts this month.", "content-calendar.html"]);
    } else l.push(["cal", "mu", "The Content Calendar couldn't load" + (ERR.cal ? " (" + esc(ERR.cal) + ")" : "") + ".", "content-calendar.html"]);
    if (H && H.ar) {
      var st = H.ar.rows.map(function (r) { return String(r.status).trim().toLowerCase(); });
      var act = st.filter(function (s) { return !/hold|archiv|cancel/.test(s) && !/^(done|posted)$/.test(s) && !/for posting/.test(s); }).length, fp = st.filter(function (s) { return /for posting/.test(s); }).length;
      l.push(["box", act ? "" : "ok", "There " + (act ? plural(act, "is <b>1</b> active asset request", "are <b>" + N(act) + "</b> active asset requests") : "are no active asset requests") + ".", "asset-requests.html"]);
      if (fp) l.push(["send", "", "<b>" + fp + "</b> " + plural(fp, "asset needs", "assets need") + " to be scheduled or posted.", "asset-requests.html"]);
    } else l.push(["box", "mu", "Asset requests couldn't load" + (ERR.ar ? " (" + esc(ERR.ar) + ")" : "") + ".", "asset-requests.html"]);
    var body = "<div class='card hm-cal'><ul>" + l.map(function (x) { return "<li class='" + x[1] + "'><a href='" + x[3] + "'>" + ico(I[x[0]], 17) + "<span>" + x[2] + "</span>" + ico(I.arrow, 14) + "</a></li>"; }).join("") + "</ul></div>";
    return section("hm-cal", navIco("calendar"), "Calendar &amp; Deliverables", "", "", body, "content-calendar.html");
  }

  /* ---------- Passenger Acquisition ---------- */
  var AFILT = [["overview", "Overview"], ["total", "Total"], ["paid", "Paid"], ["organic", "Organic"]];
  function acqSec() {
    PF.af = okv(PF.af, AFILT, "overview");
    var sec = "acq", R = range(sec), P = PAL(), f = PF.af, seg = f === "paid" ? "p" : f === "organic" ? "o" : "t", cmp = on(PF.cmpOn, sec, true);
    SHOWSP = on(PF.ch, sec, false);
    function g(k, part) { return function (d) { return k === "i" || k === "s" || k === "b" || k === "r" ? aqv(d, k, part || seg) : aqDay(d)[k][part || seg]; }; }
    var fbn = acqAf("i") ? 0 : R.days.filter(function (d) { return aqDay(d).fb; }).length;
    function notes(k, m) {
      var w = [missLine(m, R, seg === "t" ? (k === "prev" || acqAf(k) ? "AppsFlyer (the AF Acqui import) has no row for the other days" : k === "i" ? "Neither the report nor AppsFlyer has the other days" : "The Daily Performance Report has no row for the other days") : "The paid side needs AppsFlyer, or the Meta AF and Google AF tabs, for the day")];
      if (fbn && (k === "i")) w.push(fbn + " " + plural(fbn, "day comes", "days come") + " from AppsFlyer: not in the report yet.");
      if (f === "total") { var nt = R.days.filter(function (d) { return g(k, "t")(d) != null; }).length, ns = R.days.filter(function (d) { return g(k, "o")(d) != null; }).length; if (ns < nt) w.push("Paid and organic cover " + ns + " of " + nt + " days: no paid data for the rest."); }
      return w;
    }
    function lines(k, name) {
      if (f === "total") { var a = mline(g(k, "p"), R), b = mline(g(k, "o"), R); return [{ name: "Paid", color: P.p, vals: a.vals, fc: a.fc }, { name: "Organic", color: P.o, vals: b.vals, fc: b.fc }]; }
      var m = mline(g(k), R); return [{ name: name, color: seg === "p" ? P.p : seg === "o" ? P.o : P.t, vals: m.vals, fc: m.fc }];
    }
    function split(k, fm) {
      if (f === "overview") return "";
      if (f !== "total") { var t = msum(g(k, "t"), R.days).v, v = msum(g(k), R.days).v; return t && v != null ? (v / t * 100).toFixed(1) + "% of all" : ""; }
      var p = msum(g(k, "p"), R.days).v, o = msum(g(k, "o"), R.days).v;
      return "<span class='hm-dot' style='--c:" + P.p + "'></span>Paid " + (p == null ? "—" : fm(p)) + " · <span class='hm-dot' style='--c:" + P.o + "'></span>Organic " + (o == null ? "—" : fm(o));
    }
    function mcard(k, label, src, noun) {
      var m = msum(g(k), R.days, R), cp = cmpOf(g(k), R, m), af = acqAf(k);
      src = af ? "AppsFlyer (AF Acqui)" : src;
      var btn = "<button type='button' class='hm-afb hm-afk" + (af ? " on" : "") + "' data-acs='" + k + "' aria-pressed='" + af + "' title='" + (af ? "Showing AppsFlyer's " + noun + ". Click for Databricks" : "Showing Databricks. Click for AppsFlyer's " + noun) + (seg === "p" ? " (paid is always AppsFlyer)" : "") + "'>" + AFIMG + "</button>";
      return card({ k: "a" + k, label: label, src: src, btn: btn, u: "n", noun: noun, val: m.v, cur: cp && cp.a, prev: cp && cp.b, avg: cp && cp.avg, cmp: cmp, cmpLab: R.cmpLab,
        fc: m.fn ? { n: m.fn, days: m.fdays, model: fcModel(R) } : null, warn: notes(k, m).concat(cmp ? [cmpNote(cp)] : []), sub: [split(k, N)], spark: { days: R.sdays, series: lines(k, label), fmt: N } });
    }
    /* Retention, day 0, 1 or 7 (the switch on the card): the sign-up days in the range that have reached that day; when none
       have, the latest that has (said in the ⚠). Day 0 = sign-ups who requested a ride on their sign-up day (the report's
       "first booking request, same day"); day 1 and 7 = the report's retained D1 and D7. */
    var RK = okv(PF.ret, [["d0"], ["d1"], ["d7"]], "d7"), RN = { d0: "D0", d1: "D1", d7: "D7" }[RK], RD = { d0: "day 0", d1: "day 1", d7: "day 7" }[RK];
    function d7Of(days) { var n = 0, s = 0, c = 0; days.forEach(function (d) { var x = aqDay(d)[RK]; if (x) { n += x.n; s += x.d; c++; } }); return s ? { v: n / s * 100, n: c } : null; }
    var d7 = d7Of(R.days), lastD7 = DBDAYS.filter(function (d) { return DB[d][RK] != null; }).pop(), d7w = [];
    var d7fb = false;
    if (!d7 && lastD7) { d7 = d7Of([lastD7]); d7fb = true; d7w.push("No sign-up day in these dates has reached " + RD + " yet; showing the latest complete day, " + XDK.dlab(lastD7, 1) + "."); }
    else if (d7 && d7.n < R.days.length) d7w.push("Covers " + d7.n + " of " + R.days.length + " sign-up days: the newer ones haven't reached " + RD + ".");
    if (RK === "d0") d7w.push("Day 0: sign-ups who requested a ride on the day they signed up.");
    if (f !== "overview" && f !== "total") d7w.push(RN + " has no paid or organic split: this is every user.");
    var gR = function (d) { var x = aqDay(d)[RK]; return x && x.d ? x.n / x.d * 100 : null; }, gS = function (d) { return DB[d] ? DB[d].s : null; }, d7fc = null;
    if (R.fc) {
      var tg7 = R.days.filter(function (d) { return gR(d) == null; }).concat(R.fdays), fr = forecast(gR, tg7, fcModel(R)), fsg = forecast(gS, tg7.filter(function (d) { return gS(d) == null; }), fcModel(R));
      var nn = 0, ss = 0, fd = []; R.days.forEach(function (d) { var x = aqDay(d)[RK]; if (x && x.d) { nn += x.n; ss += x.d; } });
      tg7.forEach(function (d) { var sg = gS(d) != null ? gS(d) : fsg[d]; if (fr[d] != null && sg) { nn += fr[d] / 100 * sg; ss += sg; fd.push(d); } });
      if (ss && fd.length) { d7 = { v: nn / ss * 100, n: R.days.length }; d7fb = false; d7w = d7w.filter(function (x) { return !/latest complete|newer ones/.test(x); }); d7fc = { n: fd.length, days: fd, model: fcModel(R) }; }
    }
    var t7 = XDK.tget("ret|p" + RK), tg = t7 == null || t7 === "" || isNaN(+t7) ? null : +t7, pd7 = d7Of(R.pdays);
    var rsw = "<span class='hm-rsw' role='group' aria-label='Retention day'>" + ["d0", "d1", "d7"].map(function (k) { return "<button type='button' data-ret='" + k + "' class='" + (k === RK ? "on" : "") + "' aria-pressed='" + (k === RK) + "' title='" + { d0: "Day 0: requested a ride on their sign-up day", d1: "Day 1 retention", d7: "Day 7 retention" }[k] + "'>" + k.toUpperCase() + "</button>"; }).join("") + "</span>";
    var rv = msum(g("prev"), R.days, R), prv = cmpOf(g("prev"), R, rv), act = H && H.af && H.af.hasRev ? msum(g("rev"), R.days).v : null;
    var d7l = mline(gR, R), d7s = d7l.vals;
    var cards = [
      mcard("i", "Installs", "Databricks (AppsFlyer on days the report doesn't have yet)" + (seg === "p" ? "; paid: AppsFlyer" : ""), "installs"),
      mcard("s", "Registrations", "Databricks" + (seg === "p" ? " (paid: AppsFlyer)" : ""), "registrations"),
      mcard("b", "Activation", "Databricks" + (seg === "p" ? " (paid: AppsFlyer)" : ""), "activations"),
      mcard("r", "First Ride", "Databricks" + (seg === "p" ? " (paid: AppsFlyer)" : ""), "first rides"),
      card({ k: "ad7", label: RN + " Retention", src: "Databricks", btn: rsw, u: "pc", val: d7 ? d7.v : null, prev: d7fb ? null : pd7 ? pd7.v : null, cmp: cmp, cmpLab: R.cmpLab, warn: d7w, fc: d7fc,
        sub: [tg != null ? "<span class='hm-tg " + (d7 && d7.v >= tg ? "ok" : "no") + "'>Target " + (+tg.toFixed(2)) + "%</span>" : ""],
        spark: { days: R.sdays, series: [{ name: RN, color: P.d, vals: d7s, fc: d7l.fc }].concat(tg != null ? [{ name: "Target", color: P.d, dash: 1, vals: R.sdays.map(function () { return tg; }) }] : []), fmt: function (v) { return v.toFixed(2) + "%"; } } }),
      card({ k: "arev", label: "Revenue", src: "AppsFlyer", u: "peso", val: rv.v, cur: prv && prv.a, prev: prv && prv.b, avg: prv && prv.avg, cmp: cmp, cmpLab: R.cmpLab, noun: "potential revenue",
        fc: rv.fn ? { n: rv.fn, days: rv.fdays, model: fcModel(R) } : null, warn: notes("prev", rv).concat(cmp ? [cmpNote(prv)] : []),
        sub: ["Potential · Actual <b>" + (act == null ? "not in the import" : pesoK(act)) + "</b>", split("prev", pesoK)], spark: { days: R.sdays, series: lines("prev", "Potential"), fmt: pesoK } })
    ];
    var area = "<span class='hm-fake' title='No area here: AppsFlyer&#39;s AF Acqui export and the report&#39;s Acquisition tab count every area together. It needs an Area column in one of them.'>All areas<i>▾</i></span>";
    var rowA = "", rowB = "<div class='hm-fl'>" + dateCtl(sec, R) + XDK.dd("hm-af", AFILT, f, "hm-vd") + "</div>" + togs(sec);
    var body = "<div class='card hm-cv'><div class='hm-cvh'><h3 class='hm-h3'>Conversion rates</h3>" + tog("cv", "cmp", !!PF.cvCmp, I.cmp, "Compare: lighter lines for the comparison dates") + "</div><div id='hm-cvc'></div><div class='hm-cvl' id='hm-cvl'></div></div><div class='hm-kg hm-k3'>" + cards.join("") + "</div>" + (f === "paid" ? srcTable(R) : "");
    SHOWSP = true;
    return section("hm-acq", navIco("acquisition"), "Passenger Acquisition", rowA, rowB, body, "acquisition.html", on(PF.ch, sec, false) ? "hm-chon" : "");
  }
  /* conversion between the stages, by day (rates from the day's counts; forecast days dashed) */
  var CVSIG = "", CV = [["i", "s", "Install → Registration", "Install → Reg."], ["s", "b", "Registration → Activation", "Reg. → Activation"], ["b", "r", "Activation → First Ride", "Activation → Ride"]];
  /* each acquisition card reads Databricks unless its AppsFlyer button is on */
  function acqAf(k) { return !!(PF.acqSrc || {})[k]; }
  function aqv(d, k, part) { var q = aqDay(d); return (acqAf(k) && q.A[k] ? q.A[k] : q[k])[part]; }
  function cvDraw() {
    var el = $("#hm-cvc"), lg = $("#hm-cvl"); if (!el) return;
    var R = range("acq"), f = PF.af, seg = f === "paid" ? "p" : f === "organic" ? "o" : "t", P = PAL(), cols = [P.p, P.o, P.c3];
    function g(k) { return function (d) { return aqv(d, k, seg); }; }
    var series = [], sums = [], cmpOn = !!PF.cvCmp, off = R.pdays.length ? dnum(R.days[0] || R.a) - dnum(R.pdays[0]) : 0;
    CV.forEach(function (c, i) {
      var a = mline(g(c[0]), R), b = mline(g(c[1]), R), vals = [], fv = [], nt = [];
      R.sdays.forEach(function (d, j) { var x = a.vals[j], y = b.vals[j], ok = x != null && y != null && x > 0; var v = ok ? y / x * 100 : null; if (a.fc[j] || b.fc[j]) { vals.push(null); fv.push(v); } else { vals.push(v); fv.push(null); } nt.push(false); });
      /* join the forecast to the last real point; that point's hover belongs to the real line */
      for (var j = 1; j < fv.length; j++) if (fv[j] != null && fv[j - 1] == null && vals[j - 1] != null) { fv[j - 1] = vals[j - 1]; nt[j - 1] = true; }
      /* comparison: the same rate on the matching day of the comparison dates, lighter */
      if (cmpOn) series.push({ name: c[2] + " · " + (R.cmpLab === "previous" ? "previous period" : R.cmpLab), color: cols[i] + "55", vals: R.sdays.map(function (d) { var pd = addD(d, -off), x = g(c[0])(pd), y = g(c[1])(pd); return x != null && y != null && x > 0 ? y / x * 100 : null; }), tips: R.sdays.map(function (d) { return null; }) });
      series.push({ name: c[2], color: cols[i], vals: vals });
      if (fv.some(function (v) { return v != null; })) series.push({ name: c[2] + " (forecast)", color: cols[i], dash: 1, vals: fv, notip: nt });
      var na = msum(g(c[0]), R.days, R).v, nb = msum(g(c[1]), R.days, R).v; sums.push(na && nb != null ? nb / na * 100 : null);
    });
    lg.innerHTML = CV.map(function (c, i) { return "<span title='" + esc(c[2]) + "'><i style='background:" + cols[i] + "'></i>" + esc(c[3]) + "<b>" + pct(sums[i]) + "</b></span>"; }).join("") +
      (cmpOn ? "<span class='hm-cvc2'><i></i>Lighter: " + esc(R.cmpLab === "previous" ? "previous period" : R.cmpLab) + (R.pdays.length ? " (" + esc(rlab(R.pdays[0], R.pdays[R.pdays.length - 1])) + ")" : "") + "</span>" : "");
    if (!series.some(function (s) { return s.vals.some(function (v) { return v != null; }); })) { el.innerHTML = "<div class='empty'>No day here has every stage" + (seg === "t" ? "" : " for " + (seg === "p" ? "paid" : "organic")) + ".</div>"; return; }
    CVSIG = JSON.stringify([R.sdays[0], R.sdays.length, series.map(function (x) { return x.vals; })]);
    XDK.line(el, { labels: R.sdays, xl: function (d) { return XDK.dlab(d); }, tl: function (d) { return XDK.dlab(d, 1); }, series: series, height: 200, nolegend: 1, skipNull: 1, fmt: function (v) { return v.toFixed(1) + "%"; }, yfmt: function (v) { return (+v.toFixed(0)) + "%"; }, label: "Daily conversion rates" });
  }
  /* Paid: the media sources behind it, for the section's dates */
  function srcTable(R) {
    var by = {}; R.days.forEach(function (d) { paidParts(d).forEach(function (p) { var o = by[p.name] || (by[p.name] = { i: 0, s: 0, b: 0, r: 0, prev: 0 }); ["i", "s", "b", "r", "prev"].forEach(function (k) { o[k] += p[k] || 0; }); }); });
    var names = Object.keys(by).sort(function (x, y) { return by[y].i - by[x].i; }), tot = { i: 0, s: 0, b: 0, r: 0, prev: 0 };
    names.forEach(function (k) { Object.keys(tot).forEach(function (f) { tot[f] += by[k][f]; }); });
    if (!names.length) return "<div class='card hm-w'><h3 class='hm-h3'>Paid media sources</h3><div class='empty'>No paid media-source data in these dates." + (AFDAYS.length ? " The AppsFlyer import ends " + esc(XDK.dlab(AFDAYS[AFDAYS.length - 1], 1)) + "." : "") + "</div></div>";
    return "<div class='card hm-w'><h3 class='hm-h3'>Paid media sources</h3><div class='hm-tw'><table class='hm-t'><thead><tr><th>Media source</th><th class='n'>Installs</th><th class='n'>Registrations</th><th class='n'>Activation</th><th class='n'>First Ride</th><th class='n'>Potential Revenue</th><th class='n'>Share of paid installs</th></tr></thead><tbody>" +
      names.map(function (k) { var o = by[k]; return "<tr><td>" + esc(k) + "</td><td class='n'>" + N(o.i) + "</td><td class='n'>" + N(o.s) + "</td><td class='n'>" + N(o.b) + "</td><td class='n'>" + N(o.r) + "</td><td class='n'>" + peso(o.prev) + "</td><td class='n'>" + (tot.i ? (o.i / tot.i * 100).toFixed(1) + "%" : "—") + "</td></tr>"; }).join("") +
      "<tr class='hm-tot'><td>Paid total</td><td class='n'>" + N(tot.i) + "</td><td class='n'>" + N(tot.s) + "</td><td class='n'>" + N(tot.b) + "</td><td class='n'>" + N(tot.r) + "</td><td class='n'>" + peso(tot.prev) + "</td><td class='n'>100%</td></tr></tbody></table></div>" +
      "<p class='hm-ft'>AppsFlyer media sources marked Paid (gear icon on Passenger Acquisition). Days without an import use the Meta AF and Google AF tabs.</p></div>";
  }

  /* ---------- Request Fulfilment (orders by area; drivers: Metro Manila) ---------- */
  var DAREAS = [["all", "All areas"], ["metro", "Metro Manila"], ["bataan", "Bataan"], ["pampanga", "Pampanga"], ["other", "Other areas"]], PAXCOL = { all: 1, metro: 2, bataan: 3, pampanga: 4, other: 5 };
  function dmDay(d, area) {
    var rows = ORD[d]; if (!rows) return null;
    var o = { req: 0, comp: 0, uq: 0 };
    rows.forEach(function (r) { if (area !== "all" && r[1] !== area) return; o.req += r[3] || 0; o.comp += r[5] || 0; });
    var p = PX[d], v = p ? p[PAXCOL[area]] : null; if (v != null) o.uq = v; else rows.forEach(function (r) { if (area === "all" || r[1] === area) o.uq += r[4] || 0; });
    return o;
  }
  function demSec() {
    PF.dArea = okv(PF.dArea, DAREAS, "all");
    var sec = "dem", R = range(sec), A = PF.dArea, P = PAL(), cmp = on(PF.cmpOn, sec, true), nc = !!PF.nc;
    SHOWSP = on(PF.ch, sec, false);
    function gd(k) { return function (d) { var x = dmDay(d, A); return x ? x[k] : null; }; }
    function gq(k, part) { return function (d) { return A === "all" ? aqDay(d)[k][part] : null; }; }
    var why = "The Daily Performance Report has no orders for the other days";
    function sc(k, label, noun, get, o) {
      var m = msum(get, R.days, R), cp = cmpOf(get, R, m), ln = mline(get, R);
      return card(Object.assign({ k: "d" + k, label: label, src: "Databricks", u: "n", noun: noun, val: m.v, cur: cp && cp.a, prev: cp && cp.b, avg: cp && cp.avg, cmp: cmp, cmpLab: R.cmpLab,
        fc: m.fn ? { n: m.fn, days: m.fdays, model: fcModel(R) } : null, warn: [missLine(m, R, why), cmp ? cmpNote(cp) : ""], spark: { days: R.sdays, series: [{ name: label, color: P.t, vals: ln.vals, fc: ln.fc }], fmt: N } }, o || {}));
    }
    /* a ratio of two sums (forecast parts included) */
    function rc(k, label, u, gn, gdn, mul, o) {
      var a = msum(gn, R.days, R), b = msum(gdn, R.days, R), v = a.v != null && b.v ? a.v / b.v * mul : null, cp = cmpRatio(gn, gdn, R, a, b, mul);
      var la = mline(gn, R), lb = mline(gdn, R), vals = R.sdays.map(function (d, i) { return la.vals[i] != null && lb.vals[i] ? la.vals[i] / lb.vals[i] * mul : null; }), fcv = R.sdays.map(function (d, i) { return la.fc[i] || lb.fc[i]; });
      return card(Object.assign({ k: "d" + k, label: label, src: "Databricks", u: u, val: v, cur: cp && cp.a, prev: cp && cp.b, avg: cp && cp.avg, cmp: cmp, cmpLab: R.cmpLab, fc: a.fn ? { n: a.fn, days: a.fdays, model: fcModel(R) } : null, warn: [missLine(a, R, why), cmp ? cmpNote(cp) : ""],
        spark: { days: R.sdays, series: [{ name: label, color: u === "pc" ? P.o : P.a, vals: vals, fc: fcv }], fmt: function (x) { return u === "pc" ? x.toFixed(2) + "%" : x.toFixed(2) + "×"; }, zero: false } }, o || {}));
    }
    function splitNC(k) {
      var p = msum(gq(k, "p"), R.days).v, o = msum(gq(k, "o"), R.days).v;
      return "<span class='hm-dot' style='--c:" + P.p + "'></span>Paid " + (p == null ? "—" : N(p)) + " · <span class='hm-dot' style='--c:" + P.o + "'></span>Organic " + (o == null ? "—" : N(o));
    }
    var cards;
    if (!nc) {
      var ncB = A === "all" ? msum(gq("b", "t"), R.days).v : null, ncR = A === "all" ? msum(gq("r", "t"), R.days).v : null, comp = msum(gd("comp"), R.days).v;
      cards = [
        sc("req", "Ride Requests", "requests", gd("req")),
        sc("uq", "Unique Passengers", "passengers", gd("uq"), { sub: [A === "all" ? "New customers <b>" + (ncB == null ? "—" : N(ncB)) + "</b>" : ""] }),
        sc("comp", "Ride Completed", "rides", gd("comp"), { sub: [A === "all" ? "New customers <b>" + (ncR == null ? "—" : N(ncR)) + "</b>" + (ncR != null && comp ? " (" + (ncR / comp * 100).toFixed(1) + "%)" : "") : ""] }),
        rc("ful", "Fulfilment Rate", "pc", gd("comp"), gd("req"), 100),
        rc("bf", "Booking Frequency", "x2", gd("req"), gd("uq"), 1)
      ];
    } else {
      /* new customers only: sign-ups in these dates (Databricks, by sign-up day); requests and frequency aren't split by new and returning passengers */
      var na = A !== "all", nw = na ? "New customers come from the report's Acquisition tab, which has no area: choose All areas." : "";
      function ncc(k, label, noun) {
        var get = gq(k, "t"), m = msum(get, R.days, R), cp = cmpOf(get, R, m);
        return card({ k: "dn" + k, label: label, src: "Databricks (paid: AppsFlyer)", u: "n", noun: noun, val: m.v, cur: cp && cp.a, prev: cp && cp.b, avg: cp && cp.avg, cmp: cmp, cmpLab: R.cmpLab,
          fc: m.fn ? { n: m.fn, days: m.fdays, model: fcModel(R) } : null, warn: [nw || missLine(m, R, "The report's Acquisition tab has no row for the other days"), "By sign-up day: people who signed up in these dates.", cmp ? cmpNote(cp) : "", (function () { var nt = R.days.filter(function (d) { return aqDay(d)[k].t != null; }).length, ns = R.days.filter(function (d) { return aqDay(d)[k].o != null; }).length; return !na && ns < nt ? "Paid and organic cover " + ns + " of " + nt + " days: no paid data for the rest." : ""; })()], sub: [na ? "" : splitNC(k)],
          spark: { days: R.sdays, series: [{ name: "Paid", color: P.p, vals: mline(gq(k, "p"), R).vals, fc: mline(gq(k, "p"), R).fc }, { name: "Organic", color: P.o, vals: mline(gq(k, "o"), R).vals, fc: mline(gq(k, "o"), R).fc }], fmt: N } });
      }
      var off = function (k, label) { return card({ k: "dx" + k, label: label, src: "Databricks", u: "n", val: null, dim: 1, warn: ["The report doesn't split this by new and returning passengers."], sub: ["Not available for new customers"] }); };
      cards = [off("req", "Ride Requests"), ncc("b", "Unique Passengers", "new customers"), ncc("r", "Ride Completed", "first trips"),
        rc("nful", "Fulfilment Rate", "pc", gq("r", "t"), gq("b", "t"), 100, { src: "Databricks: first completed trip ÷ first booking request", warn: [nw, "New customers: first completed trip ÷ first booking request."] }), off("bf", "Booking Frequency")];
    }
    /* drivers (averages per day; no forecast) */
    function drv(days, t) { var on2 = 0, hr = 0, n = 0, nh = 0; days.forEach(function (d) { var r = SUP[d] && SUP[d][t]; if (!r) return; if (r.on != null) { on2 += r.on; n++; } if (r.hrs != null) { hr += r.hrs; nh++; } }); return { on: n ? on2 / n : null, hrs: nh ? hr / nh : null, n: n }; }
    var c = drv(R.days, "car"), m = drv(R.days, "moto"), hasS = function (d) { return !!SUP[d]; };
    /* compared day for day on the days both periods have */
    var pr = []; for (var i = 0; i < Math.min(R.days.length, R.pdays.length); i++) if (hasS(R.days[i]) && hasS(R.pdays[i])) pr.push(i);
    var fs = pr.length > 0, dc = pr.map(function (i) { return R.days[i]; }), dp = pr.map(function (i) { return R.pdays[i]; });
    var cc2 = fs ? drv(dc, "car") : {}, cm2 = fs ? drv(dc, "moto") : {}, pc = fs ? drv(dp, "car") : {}, pm = fs ? drv(dp, "moto") : {}, dnote = fs && pr.length < Math.min(R.days.length, R.pdays.length) ? "Compared on the " + pr.length + " days both periods have." : "";
    var sN = R.days.filter(hasS).length, sw = sN < R.days.length ? (sN ? "Data is incomplete: " + sN + " of " + R.days.length + " days have data." : "No data for " + rlab(R.days[0] || R.a, R.days[R.days.length - 1] || R.b) + ".") + " The report's Supply tab has no row for the other days." : "";
    var one1 = R.days.length === 1, u = one1 ? "n" : "n1", aw = A !== "all" && A !== "metro" ? "The Supply tab is Metro Manila only." : "";
    function tot(x, y) { return x == null && y == null ? null : (x || 0) + (y || 0); }
    function sl(t, k) { return R.sdays.map(function (d) { return SUP[d] && SUP[d][t] ? SUP[d][t][k] : null; }); }
    cards = cards.concat([
      card({ k: "don", label: "Drivers online", src: "Databricks (Supply tab), Metro Manila", u: u, noun: "drivers", val: tot(c.on, m.on), cur: fs ? tot(cc2.on, cm2.on) : null, prev: fs ? tot(pc.on, pm.on) : null, cmp: cmp, cmpLab: R.cmpLab, warn: [sw, aw, one1 ? "" : "Average per day.", cmp ? dnote : ""],
        sub: ["<span class='hm-dot' style='--c:" + P.p + "'></span>Car " + XDK.fv(u, c.on) + " · <span class='hm-dot' style='--c:" + P.a + "'></span>Moto taxi " + XDK.fv(u, m.on)],
        spark: { days: R.sdays, series: [{ name: "Car", color: P.p, vals: sl("car", "on") }, { name: "Moto", color: P.a, vals: sl("moto", "on") }], fmt: N } }),
      card({ k: "dhc", label: "Mean Hours Online (Car)", ico: ico(XPM.icon ? XPM.icon("supply") : "", 15), src: "Databricks (Supply tab), Metro Manila: the day's median hours online per driver, averaged over the days", u: "n1", noun: "hours", val: c.hrs, cur: fs ? cc2.hrs : null, prev: fs ? pc.hrs : null, cmp: cmp, cmpLab: R.cmpLab, warn: [sw, aw, cmp ? dnote : ""], spark: { days: R.sdays, series: [{ name: "Car", color: P.p, vals: sl("car", "hrs") }], fmt: function (v) { return v.toFixed(1) + " h"; }, zero: false } }),
      card({ k: "dhm", label: "Mean Hours Online (Moto)", ico: ico(I.moto, 15), src: "Databricks (Supply tab), Metro Manila: the day's median hours online per driver, averaged over the days", u: "n1", noun: "hours", val: m.hrs, cur: fs ? cm2.hrs : null, prev: fs ? pm.hrs : null, cmp: cmp, cmpLab: R.cmpLab, warn: [sw, aw, cmp ? dnote : ""], spark: { days: R.sdays, series: [{ name: "Moto", color: P.a, vals: sl("moto", "hrs") }], fmt: function (v) { return v.toFixed(1) + " h"; }, zero: false } })
    ]);
    var rowA = "", rowB = "<div class='hm-fl'>" + dateCtl(sec, R) + XDK.dd("hm-da", DAREAS, A, "hm-area") + "</div>" + togs(sec, tog(sec, "nc", nc, I.users, "New customers only"));
    var chon = SHOWSP; SHOWSP = true;
    return section("hm-dem", navIco("fulfil"), "Request Fulfilment", rowA, rowB, "<div class='hm-kg hm-k4'>" + cards.join("") + "</div>", "request-fulfilment.html", chon ? "hm-chon" : "");
  }

  /* ---------- Paid Ads Optimization ----------
     Each channel as its ad platform reports it, or as AppsFlyer does (the AppsFlyer switch; per channel in the table) for the channels
     with an AppsFlyer tab. The eye on each row hides the channel from the pie and the line. */
  var CHS = [["google", "Google Ads"], ["meta", "Meta Ads"], ["tiktok", "TikTok Ads"], ["pokkt", "Pokkt"], ["apple", "Apple Ads"], ["applovin", "AppLovin"]];
  var CHC = { google: "#1e9e4a", meta: "#0866ff", tiktok: "#111111", pokkt: "#f47230", apple: "#8e8e93", applovin: "#7b61ff" }, CHCD = { google: "#3cc46a", tiktok: "#e9eef2", meta: "#4d8dff" };
  var AFCH = ["google", "meta"], AFIMG = "<img class='afi l' src='icon/appsflyer-light.png' alt=''><img class='afi d' src='icon/appsflyer-dark.png' alt=''>";
  var AM = [["spend", "Spend"], ["installs", "Installs"], ["regs", "Registrations"], ["acts", "Activations"]];
  var AAREAS = [["all", "All areas"], ["metro", "Metro Manila"], ["pampanga", "Pampanga"], ["bataan", "Bataan"], ["boracay", "Boracay"]];
  function areaOk(r, a) { return a === "all" ? !r.x : (r.a || "metro") === a; }
  function afOn(c) { return AFCH.indexOf(c) > -1 && !!(PF.adsAf || {})[c]; }
  function afState() { var n = AFCH.filter(afOn).length; return n === 0 ? "off" : n === AFCH.length ? "on" : "part"; }
  function hidden(c) { return !!(PF.adsHide || {})[c]; }
  function adsSec() {
    if (!CTX) return "";
    PF.aArea = okv(PF.aArea, AAREAS, "all"); PF.am = okv(PF.am, AM, "spend");
    var sec = "ads", R = range(sec), A = PF.aArea, m = PF.am, cmp = on(PF.cmpOn, sec, true), set = {}, pset = {}; R.days.forEach(function (d) { set[d] = 1; }); R.pdays.forEach(function (d) { pset[d] = 1; });
    var t = today(), ym = t.slice(0, 7), dim = new Date(+t.slice(0, 4), +t.slice(5, 7), 0).getDate(), pace = +t.slice(8) / dim;
    var by = {}, daily = {}, last = {};
    CHS.forEach(function (c) { by[c[0]] = { c: c[0], n: c[1], spend: 0, installs: 0, regs: 0, acts: 0, p: { spend: 0, installs: 0, regs: 0, acts: 0 }, month: 0, any: 0, af: afOn(c[0]) }; });
    function add(o, r, src) {
      /* spend always from the platform; results from the platform or from AppsFlyer */
      var v = src === "af" ? { installs: r.afi || 0, regs: r.afr || 0, acts: r.afb || 0 } : { spend: r.spend || 0, installs: r.installs || 0, regs: r.regs || 0, acts: r.acts || 0 };
      if (set[r.d]) { Object.keys(v).forEach(function (k) { o[k] += v[k]; }); o.any = 1; }
      if (pset[r.d]) Object.keys(v).forEach(function (k) { o.p[k] += v[k]; });
      if (v[m] != null) { var dd = daily[r.d] || (daily[r.d] = {}); dd[r.c] = (dd[r.c] || 0) + v[m]; }
    }
    CTX.rows().forEach(function (r) {
      var o = by[r.c]; if (!o) return;
      if (!r.x && r.d.slice(0, 7) === ym) o.month += r.spend || 0;
      if (!areaOk(r, A)) return;
      if (!last[r.c] || r.d > last[r.c]) last[r.c] = r.d;
      if (o.af) { /* spend only */ if (set[r.d]) { o.spend += r.spend || 0; o.any = 1; } if (pset[r.d]) o.p.spend += r.spend || 0; if (m === "spend") { var dd = daily[r.d] || (daily[r.d] = {}); dd[r.c] = (dd[r.c] || 0) + (r.spend || 0); } }
      else add(o, r, "pf");
    });
    CTX.afrows().forEach(function (r) { var o = by[r.c]; if (!o || !o.af || !areaOk(r, A)) return; if (m === "spend") { if (set[r.d]) { o.installs += r.afi || 0; o.regs += r.afr || 0; o.acts += r.afb || 0; } if (pset[r.d]) { o.p.installs += r.afi || 0; o.p.regs += r.afr || 0; o.p.acts += r.afb || 0; } } else add(o, r, "af"); });
    var list = CHS.map(function (c) { return by[c[0]]; }).filter(function (o) { return o.any || o.month || o.p.spend; }), shown = list.filter(function (o) { return !hidden(o.c); });
    var dk = dark(), col = function (c) { return dk && CHCD[c] ? CHCD[c] : CHC[c]; }, fm = m === "spend" ? pesoK : N, mName = (AM.filter(function (x) { return x[0] === m; })[0] || [])[1];
    var tot = shown.reduce(function (s, o) { return s + o[m]; }, 0), ptot = shown.reduce(function (s, o) { return s + o.p[m]; }, 0);
    var pie = "", a0 = -Math.PI / 2, C = 60, Rr = 54, ri = 32;
    shown.filter(function (o) { return o[m] > 0; }).forEach(function (o) {
      var f = o[m] / tot, a1 = a0 + f * Math.PI * 2, big = f > .5 ? 1 : 0;
      if (f >= .9999) pie += "<circle cx='" + C + "' cy='" + C + "' r='" + ((Rr + ri) / 2) + "' fill='none' stroke='" + col(o.c) + "' stroke-width='" + (Rr - ri) + "'/>";
      else pie += "<path d='M" + (C + Rr * Math.cos(a0)).toFixed(2) + " " + (C + Rr * Math.sin(a0)).toFixed(2) + "A" + Rr + " " + Rr + " 0 " + big + " 1 " + (C + Rr * Math.cos(a1)).toFixed(2) + " " + (C + Rr * Math.sin(a1)).toFixed(2) +
        "L" + (C + ri * Math.cos(a1)).toFixed(2) + " " + (C + ri * Math.sin(a1)).toFixed(2) + "A" + ri + " " + ri + " 0 " + big + " 0 " + (C + ri * Math.cos(a0)).toFixed(2) + " " + (C + ri * Math.sin(a0)).toFixed(2) + "Z' fill='" + col(o.c) + "' stroke='var(--card)' stroke-width='2'><title>" + esc(o.n + ": " + fm(o[m]) + " (" + (f * 100).toFixed(1) + "%)") + "</title></path>";
      a0 = a1;
    });
    var lg = shown.map(function (o) { return "<li data-k='l-" + o.c + "'><i style='background:" + col(o.c) + "'></i><span>" + esc(o.n) + (o.af && m !== "spend" ? " <small class='hm-afm'>AF</small>" : "") + "</span><b>" + fm(o[m]) + "</b><small>" + (tot ? (o[m] / tot * 100).toFixed(1) + "%" : "—") + "</small></li>"; }).join("");
    var d = tot && ptot ? (tot - ptot) / ptot * 100 : null;
    SPK.ads = { days: R.sdays, series: shown.filter(function (o) { return R.sdays.some(function (x) { return daily[x] && daily[x][o.c]; }); }).map(function (o) { return { name: o.n, color: col(o.c), vals: R.sdays.map(function (x) { return daily[x] ? daily[x][o.c] || 0 : null; }) }; }), fmt: fm };
    if (!SPK.ads.series.length) SPK.ads.series = [{ name: "Total", color: PAL().t, vals: R.sdays.map(function () { return null; }) }];
    var stale = shown.filter(function (o) { return last[o.c] && last[o.c] < (R.days[R.days.length - 1] || R.b); }).map(function (o) { return o.n + " (to " + XDK.dlab(last[o.c]) + ")"; });
    var top = "<div class='card hm-pxt'><div class='hm-pxp'><div class='hm-pw'><svg viewBox='0 0 120 120' class='hm-pie' role='img' aria-label='Share by ad channel'>" + (pie || "<circle cx='60' cy='60' r='43' fill='none' stroke='var(--line)' stroke-width='22'/>") +
      "<text x='60' y='60' text-anchor='middle' dominant-baseline='central' class='hm-pt' style='font-size:" + Math.min(17, 54 / (Math.max(3, fm(tot).length) * .62)).toFixed(1) + "px'>" + esc(fm(tot)) + "</text></svg>" + "<span class='hm-pl'>" + esc(mName) + "</span></div><ul class='hm-plg'>" + (lg || "<li class='mu'>No channel to show.</li>") + "</ul></div>" +
      "<div class='hm-pxl'>" + (cmp ? "<div class='hm-kd " + (d == null || m === "spend" ? "" : d >= 0 ? "good" : "bad") + "'>" + (d == null ? "<span>No comparison</span>" : (d >= 0 ? "▲ " : "▼ ") + Math.abs(d).toFixed(1) + "% <span>vs " + esc(R.cmpLab) + " " + esc(fm(ptot)) + (m === "spend" ? " spend" : " " + mName.toLowerCase()) + "</span>") +
        (stale.length ? " <span class='hm-wi' tabindex='0' role='button' aria-label='Data is incomplete'>" + ico(I.warn, 14) + "<span class='hm-wt' role='tooltip'>Data is incomplete: " + esc(stale.join(", ")) + ".</span></span>" : "") + "</div>" : "") + "<div class='hm-sp hm-spb' data-spk='ads'></div></div></div>";
    function vs(v, tg) { if (v == null || tg == null) return ""; var ok = v <= tg; return " <small class='hm-chip " + (ok ? "ok" : "no") + "' title='Target ₱" + tg.toFixed(2) + "'>" + (ok ? "On target" : "+" + ((v / tg - 1) * 100).toFixed(0) + "%") + "</small>"; }
    function cost(sp, n) { return n ? "₱" + (sp / n).toFixed(2) : "—"; }
    var tb = "<div class='card hm-w'><div class='hm-tw'><table class='hm-t hm-tads'><colgroup><col class='c-ch'><col class='c-sp'><col class='c-n'><col class='c-n'><col class='c-n'><col class='c-c'><col class='c-c'><col class='c-c'><col class='c-bud'><col class='c-ey'></colgroup><thead><tr><th>Channel</th><th class='n'>Spend</th><th class='n'>Installs</th><th class='n'>Registrations</th><th class='n'>Activations</th><th class='n'>CPI</th><th class='n'>CPR</th><th class='n'>CPA</th><th class='bud'>Budget this month</th><th class='ey'><span class='sr'>Show in the chart</span></th></tr></thead><tbody>" +
      (list.length ? list.map(function (o) {
        var T = CTX.chT(o.c) || {}, b = +T.budget > 0 ? +T.budget : 0, cpi = o.installs ? o.spend / o.installs : null, cpr = o.regs ? o.spend / o.regs : null, cpa = o.acts ? o.spend / o.acts : null;
        var pc = b ? o.month / b * 100 : 0, st = !b ? "nb" : o.month > b ? "over" : o.month > b * pace * 1.1 ? "ahead" : "", hid = hidden(o.c), can = AFCH.indexOf(o.c) > -1;
        var afb = can ? "<button type='button' class='hm-afb" + (o.af ? " on" : "") + "' data-afc='" + o.c + "' aria-pressed='" + o.af + "' title='" + (o.af ? "Showing AppsFlyer's installs, registrations and activations. Click for " + esc(o.n) + "'s own" : "Click to show AppsFlyer's installs, registrations and activations") + "'>" + AFIMG + "</button>" : "";
        return "<tr data-k='r-" + o.c + "' class='" + (hid ? "hid" : "") + (o.af ? " af" : "") + "'><td><span class='hm-chn'><i class='hm-cd' style='background:" + col(o.c) + "'></i><a href='index.html#ch-" + o.c + "'>" + esc(o.n) + "</a>" + afb + "</span></td><td class='n'>" + peso(o.spend) + "</td><td class='n'>" + (o.installs ? N(o.installs) : "—") + "</td><td class='n'>" + (o.regs ? N(o.regs) : "—") + "</td><td class='n'>" + (o.acts ? N(o.acts) : "—") + "</td>" +
          "<td class='n'>" + (cpi == null ? "—" : "₱" + cpi.toFixed(2)) + vs(cpi, +T.cpi > 0 ? +T.cpi : null) + "</td><td class='n'>" + (cpr == null ? "—" : "₱" + cpr.toFixed(2)) + vs(cpr, +T.cpr > 0 ? +T.cpr : null) + "</td><td class='n'>" + (cpa == null ? "—" : "₱" + cpa.toFixed(2)) + vs(cpa, +T.cpa > 0 ? +T.cpa : null) + "</td>" +
          "<td class='bud'><div class='hm-bud' title='" + (b ? peso(o.month) + " of " + peso(b) + " (" + Math.round(pc) + "%). The marker is an even pace for today." : "No budget set: Targets") + "'><div class='bbt'><div class='bbf " + st + "' style='width:" + (b ? Math.min(100, pc) : 0) + "%'></div>" + (b ? "<u style='left:" + (pace * 100) + "%'></u>" : "") + "</div><small>" + (b ? Math.round(pc) + "%" : "No budget") + "</small></div></td>" +
          "<td class='ey'><button type='button' class='hm-ic' data-eye='" + o.c + "' aria-pressed='" + !hid + "' title='" + (hid ? "Show " : "Hide ") + esc(o.n) + (hid ? " in" : " from") + " the chart' aria-label='" + (hid ? "Show " : "Hide ") + esc(o.n) + " in the chart'>" + ico(hid ? I.eyeoff : I.eye, 16) + "</button></td></tr>";
      }).join("") : "<tr><td colspan='10' class='mu'>No ad channel data yet. Press Refresh all.</td></tr>") + "</tbody>";
    if (list.length) {
      /* Total (Paid): the channels shown (the eye hides one from it too). Total (Mixed): the same spend over every install, registration and activation, organic included */
      var P = { spend: 0, installs: 0, regs: 0, acts: 0, month: 0, bud: 0 };
      shown.forEach(function (o) { var T = CTX.chT(o.c) || {}; P.spend += o.spend; P.installs += o.installs; P.regs += o.regs; P.acts += o.acts; P.month += o.month; if (+T.budget > 0) P.bud += +T.budget; });
      /* installs: Databricks (the Daily Performance Report), or AppsFlyer's total once the AppsFlyer switch is on; registrations and activations: Databricks */
      var mAf = afState() !== "off", M = { i: 0, s: 0, b: 0, n: 0 };
      if (A === "all") R.days.forEach(function (x) { var q = aqDay(x), di = mAf ? q.A.i.t : DB[x] && DB[x].i != null ? DB[x].i : null; if (di != null) { M.i += di; M.n++; } if (q.s.t != null) M.s += q.s.t; if (q.b.t != null) M.b += q.b.t; });
      var mSrc = "Installs: " + (mAf ? "AppsFlyer (all media sources)" : "Databricks") + ". Registrations and activations: Databricks. Spend: every channel shown.";
      var mOk = A === "all" && M.n > 0, mTip = A === "all" ? (M.n < R.days.length ? mSrc + " Installs cover " + M.n + " of " + R.days.length + " days." : mSrc) : "Mixed totals are for all areas only.";
      var ppc = P.bud ? P.month / P.bud * 100 : 0, pst = !P.bud ? "nb" : P.month > P.bud ? "over" : P.month > P.bud * pace * 1.1 ? "ahead" : "";
      var nm = function (v) { return v ? N(v) : "—"; };
      tb += "<tfoot><tr class='hm-tot' data-k='r-tp'><td><b>Total (Paid)</b></td><td class='n'>" + peso(P.spend) + "</td><td class='n'>" + nm(P.installs) + "</td><td class='n'>" + nm(P.regs) + "</td><td class='n'>" + nm(P.acts) + "</td><td class='n'>" + cost(P.spend, P.installs) + "</td><td class='n'>" + cost(P.spend, P.regs) + "</td><td class='n'>" + cost(P.spend, P.acts) + "</td>" +
        "<td class='bud'>" + (P.bud ? "<div class='hm-bud' title='" + peso(P.month) + " of " + peso(P.bud) + " (" + Math.round(ppc) + "%)'><div class='bbt'><div class='bbf " + pst + "' style='width:" + Math.min(100, ppc) + "%'></div><u style='left:" + (pace * 100) + "%'></u></div><small>" + Math.round(ppc) + "%</small></div>" : "") + "</td><td></td></tr>" +
        "<tr class='hm-tot mx' data-k='r-tm' title='" + esc(mTip) + "'><td><b>Total (Mixed)</b></td><td class='n'>" + peso(P.spend) + "</td><td class='n'>" + (mOk ? nm(M.i) : "—") + "</td><td class='n'>" + (mOk ? nm(M.s) : "—") + "</td><td class='n'>" + (mOk ? nm(M.b) : "—") + "</td>" +
        "<td class='n'>" + (mOk ? cost(P.spend, M.i) : "—") + "</td><td class='n'>" + (mOk ? cost(P.spend, M.s) : "—") + "</td><td class='n'>" + (mOk ? cost(P.spend, M.b) : "—") + "</td><td></td><td></td></tr></tfoot>";
    }
    tb += "</table></div></div>";
    var st = afState();
    var afSw = "<button type='button' class='hm-afs " + st + "' id='hm-afs' aria-pressed='" + (st !== "off") + "' title='AppsFlyer numbers for Google Ads and Meta Ads (installs, registrations, activations)'>" + AFIMG + "<span>AppsFlyer</span><em>" + (st === "on" ? "On" : st === "part" ? "Partial" : "Off") + "</em></button>";
    var rowA = dateCtl(sec, R), rowB = "<div class='hm-fl'>" + XDK.dd("hm-aa", AAREAS, A, "hm-area") + XDK.seg("hm-am", AM, m) + afSw + "</div><div class='hm-rbr'>" + togs(sec) + "<button type='button' class='btn hm-tbtn' data-tgt='1'>" + ico(I.flag, 15) + "<span>Targets</span></button></div>";
    return section("hm-ads", ico(I.ads, 18), "Paid Ads Optimization", rowA, rowB, top + tb, "index.html#ch-appsflyer");
  }

  /* ---------- Data Freshness ---------- */
  var AFLTV1 = "https://hq1.appsflyer.com/unified-ltv/dashboard#appIds=com.xpress.everydayapp,id6478495661&v=NzgwNTA2";
  var AFLTV2 = "https://hq1.appsflyer.com/unified-ltv/dashboard#appIds=com.xpress.everydayapp,id6478495661&v=NzczMDIx";
  function freshList() {
    var SY = CTX ? CTX.sy : function () { return {}; };
    function L(k) { return (SY(k) || {}).last || ""; }
    /* key, name, latest day, import ("acq" | "ads" | ""), default report link, page, automatic */
    return [
      ["af_acqui", "AF Acqui", AFDAYS[AFDAYS.length - 1] || "", "acq", AFLTV1, "acquisition.html"],
      ["af_cohort", "AF Cohort", H && H.coh ? H.coh.last : "", "acq", AFLTV1, "acquisition.html"],
      ["meta", "Meta Ads", L("meta"), "ads", "https://adsmanager.facebook.com/adsmanager/reporting/manage?act=353129667172173&business_id=713323297355158&ads_manager_write_regions=true", "index.html#ch-meta"],
      ["meta_af", "Meta AF", L("meta_af"), "ads", AFLTV2, "index.html#ch-appsflyer"],
      ["google_af", "Google AF", L("google_af"), "ads", AFLTV2, "index.html#ch-appsflyer"],
      ["tiktok", "TikTok Ads", L("tiktok"), "ads", "https://ads.tiktok.com/i18n/reporting/pivot/table/edit?reportId=7711239007351013396&aadvid=7330434937952387074", "index.html#ch-tiktok"],
      ["pokkt", "Pokkt", L("pokkt"), "", "", "index.html#ch-pokkt"],
      ["google", "Google Ads", L("google"), "", "", "index.html#ch-google", 1],
      ["dpr", "Daily Performance Report", DBDAYS[DBDAYS.length - 1] || (H && H.dpr ? H.dpr.latest : ""), "", "", "request-fulfilment.html", 1]
    ];
  }
  /* Paused, report links and thresholds: shared through Code.gs (Settings tab), kept in this browser too so a change shows at once */
  var FX = ld("xpm_fresh", { paused: {}, links: {}, thr: null });
  function appFx(k) { var a = XPM.app ? XPM.app() : {}; return a[k] || null; }
  function paused() { return appFx("freshPaused") || FX.paused || {}; }
  function links() { return appFx("freshLinks") || FX.links || {}; }
  function thr() { var t = appFx("freshThr") || FX.thr || {}; var y = +t.y || 1, o = Math.max(y, +t.o || 3), r = Math.max(o, +t.r || 7); return { y: y, o: o, r: r }; }
  function fxSave(body, msg) {
    lset("xpm_fresh", FX); drawSec("fresh");
    var m = $("#hm-fmsg"); if (m && msg) { m.className = "hm-ft"; m.textContent = "Saving for everyone…"; }
    CTX.acPost(Object.assign({ action: "settings_save" }, body)).then(function (j) {
      var a = j.app || {}; if (!a.hasOwnProperty("freshPaused")) throw new Error("redeploy Code.gs as a new version");
      XPM.setApp(a); drawSec("fresh"); var mm = $("#hm-fmsg"); if (mm && msg) { mm.className = "hm-ft ok"; mm.textContent = msg; }
    }).catch(function (e) { var mm = $("#hm-fmsg"); if (mm) { mm.className = "hm-ft err"; mm.textContent = "Saved in this browser only (" + e.message + ")."; } });
  }
  function freshSec() {
    var y = yday(), PZ = paused(), LK = links(), T = thr(), adm = XPM.admin && XPM.admin(), imp = XPM.canImport && XPM.canImport();
    var l = freshList().map(function (x) {
      var last = x[2], lag = last ? daysBetween(last, y) : null, pz = !!PZ[x[0]];
      var st = pz ? "pz" : lag == null ? "red" : lag <= 0 ? "ok" : lag >= T.r ? "red" : lag >= T.o ? "orange" : lag >= T.y ? "yellow" : "ok";
      return { x: x, last: last, lag: lag, pz: pz, st: st, link: LK[x[0]] || x[4], rank: pz ? -1 : lag == null ? 9999 : lag };
    });
    l.sort(function (a, b) { return (a.pz ? 1 : 0) - (b.pz ? 1 : 0) || b.rank - a.rank; }); /* most behind first, paused last */
    var cards = l.map(function (o) {
      var x = o.x, lab = o.pz ? "Paused" : o.lag == null ? "No data loaded" : o.lag <= 0 ? "Up to date" : o.lag + " " + plural(o.lag, "day", "days") + " behind";
      var menu = adm ? "<div class='hm-mn'><button type='button' class='hm-ic hm-mb' data-mn='" + x[0] + "' aria-label='More for " + esc(x[1]) + "' aria-haspopup='menu' aria-expanded='false' title='More'>" + ico(I.dots, 16) + "</button>" +
        "<div class='hm-mnl' role='menu' hidden><button type='button' role='menuitem' data-pz='" + x[0] + "'>" + ico(o.pz ? I.play : I.pause, 15) + (o.pz ? "Resume" : "Pause") + "</button>" +
        "<button type='button' role='menuitem' data-lk='" + x[0] + "'>" + ico(I.link, 15) + "Change report link</button></div></div>" : "";
      return "<div class='hm-fc" + (o.pz ? " pz" : "") + "'><div class='hm-fch'><a href='" + x[5] + "'>" + esc(x[1]) + "</a>" + menu + "</div>" +
        "<div class='hm-fcs'><span class='hm-st " + o.st + "'>" + lab + "</span>" + (x[6] ? "<span class='hm-tag'>Automatic</span>" : "") + "</div>" +
        "<div class='hm-fcf'><span class='hm-fcd'>Latest day <b>" + (o.last ? esc(XDK.dlab(o.last, 1)) : "—") + "</b></span><span class='hm-fca'>" +
        (x[3] && imp ? "<label class='hm-ic' title='Import CSV into " + esc(x[1]) + "'>" + ico(I.up, 16) + "<input type='file' accept='.csv,text/csv' data-imp='" + x[3] + "|" + x[0] + "' aria-label='Import CSV into " + esc(x[1]) + "'></label>" : "") +
        (o.link ? "<a class='hm-ic' href='" + esc(o.link) + "' target='_blank' rel='noopener' title='Open the report' aria-label='Open the " + esc(x[1]) + " report'>" + ico(I.ext, 16) + "</a>" : "") + "</span></div></div>";
    }).join("");
    var tools = "<span class='hm-tag hm-thr'><i class='y'></i>" + T.y + "+ <i class='o'></i>" + T.o + "+ <i class='r'></i>" + T.r + "+ days behind</span>" + (adm ? "<button type='button' class='hm-tg2' id='hm-thr' title='Thresholds: days behind before a card turns yellow, orange and red' aria-label='Change the thresholds'>" + ico(I.gear, 17) + "</button>" : "");
    return section("hm-fresh", ico(I.leaf, 18), "Data Freshness", tools, "", "<div class='hm-fg'>" + cards + "</div><p class='hm-ft' id='hm-fmsg'></p>");
  }
  function thrPop(btn) {
    closePops(); var T = thr();
    var d = document.createElement("div"); d.className = "hm-pop"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Freshness thresholds");
    d.innerHTML = "<b>Days behind before a card turns</b>" + [["y", "Yellow", T.y], ["o", "Orange", T.o], ["r", "Red", T.r]].map(function (x) { return "<label><span class='hm-thd " + x[0] + "'></span>" + x[1] + "<input type='number' min='1' max='90' step='1' data-k='" + x[0] + "' value='" + x[2] + "'></label>"; }).join("") +
      "<div class='hm-popb'><button type='button' class='btn'>Cancel</button><button type='button' class='btn pri'>Save</button></div>";
    document.body.appendChild(d);
    var r = btn.getBoundingClientRect(); d.style.top = (r.bottom + scrollY + 6) + "px"; d.style.left = Math.max(8, r.right + scrollX - d.offsetWidth) + "px";
    d.querySelector("input").focus();
    d.querySelector(".btn").onclick = closePops;
    d.querySelector(".btn.pri").onclick = function () {
      var v = {}; d.querySelectorAll("input").forEach(function (i) { v[i.dataset.k] = Math.max(1, Math.round(+i.value || 1)); });
      if (!(v.y <= v.o && v.o <= v.r)) { alert("Yellow, orange and red need to go up: for example 1, 3 and 7."); return; }
      closePops(); FX.thr = v; fxSave({ freshThr: v }, "Thresholds saved for everyone.");
    };
    d.addEventListener("keydown", function (e) { if (e.key === "Escape") { closePops(); btn.focus(); } });
  }
  function savePaused(k) { var o = Object.assign({}, paused()); if (o[k]) delete o[k]; else o[k] = true; FX.paused = o; fxSave({ freshPaused: o }, ""); }
  function changeLink(k) {
    var x = freshList().filter(function (r) { return r[0] === k; })[0], cur = links()[k] || x[4] || "";
    var v = prompt("Report link for " + x[1] + " (leave empty to use the default):", cur); if (v == null) return;
    v = v.trim(); if (v && !/^https:\/\//i.test(v)) { alert("The link must start with https://"); return; }
    var o = Object.assign({}, links()); if (v && v !== x[4]) o[k] = v; else delete o[k];
    FX.links = o; fxSave({ freshLinks: o }, "Report link saved for everyone.");
  }
  function importFile(kind, f) {
    var m = $("#hm-fmsg");
    if (kind === "ads") { CTX.importAds(f); return; }
    if (!window.XACQIMP) { if (m) m.textContent = "The AppsFlyer import didn't load. Use Import CSV on Passenger Acquisition."; return; }
    XACQIMP.pick(f, function (r) { var mm = $("#hm-fmsg"); if (mm) { mm.textContent = r.err || r.msg || ""; mm.className = "hm-ft" + (r.err ? " err" : " ok"); } load(); });
  }

  /* ---------- the page: each section draws and wires on its own ---------- */
  var SECS = { cal: calSec, acq: acqSec, dem: demSec, ads: adsSec, fresh: freshSec };
  function header() {
    var errs = Object.keys(ERR).filter(function (k) { return k !== "ar" && k !== "cal"; });
    var d = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    return "<div class='top' id='hm-top'><div><h1 class='greet'>" + esc(MODE === "fresh" ? "Integrations" : CTX ? CTX.greet() : "Home") + "</h1><p class='sub" + (errs.length ? " err" : "") + "'>" + esc(busy ? d + " · Loading…" : errs.length ? d + " · Some data couldn't load: " + errs.map(function (k) { return k + " (" + ERR[k] + ")"; }).join(", ") : d) + "</p></div>" +
      "<div class='btns hm-hb'>" + (MODE === "fresh" ? "" : "<button type='button' class='btn' data-tgt='1'>" + ico("<path d='M5 21V4M5 4h11l-2 4 2 4H5'/>", 15) + "Targets</button>") + "<button type='button' class='btn pri' id='hm-ref'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh all") + "</button></div></div>";
  }
  function head() { var t = EL && $("#hm-top", EL); if (!t) return; var w = document.createElement("div"); w.innerHTML = header(); t.replaceWith(w.firstChild); wire($("#hm-top", EL)); }
  var MODE = "home";
  function draw() {
    if (!EL || !document.body.contains(EL)) return;
    AQ = {}; SPK = {}; closePops();
    EL.innerHTML = MODE === "fresh" ? header() + freshSec() : header() + calSec() + "<div class='hm-pair'>" + acqSec() + demSec() + "</div>" + adsSec();
    wire(EL); after(EL);
  }
  /* redraw one section (a switch, a filter or its dates changed): the rest of the page stays as it is */
  /* anim: "swap" (new values fade in), "ch" (charts open and draw), "cmp" (the comparison lines open) */
  function REDUCE() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }
  /* the pieces that can change, compared before and after a redraw: only the ones whose text or data changed fade in */
  var DIFF = ".hm-tot,.hm-kv b, .hm-kd, .hm-ks, .hm-kc.dim, .hm-t tbody tr, .hm-plg li, .hm-cvl span, .hm-pt, .hm-pl, .hm-spn";
  /* each piece is keyed by its card, row or legend entry (data-k) and its order inside it, so one card growing a line doesn't mark the rest */
  function keys(root) {
    var n = {}, out = [];
    root.querySelectorAll(DIFF).forEach(function (e) { var c = e.closest("[data-k]"), base = (c ? c.getAttribute("data-k") : "-") + "|" + e.tagName + (e.classList.contains("hm-kd") ? "kd" : e.classList.contains("hm-ks") ? "ks" : ""); n[base] = (n[base] || 0) + 1; out.push([e, base + "|" + n[base]]); });
    return out;
  }
  function texts(root) { var o = {}; keys(root).forEach(function (p) { o[p[1]] = p[0].textContent + "#" + (p[0].getAttribute("class") || "").replace(/\s*\bhm-chg\b/g, "").trim(); }); return o; }
  function tnodes(el) { var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), l = [], n; while ((n = w.nextNode())) l.push(n); return l; }
  function tvals(root) { var o = {}; keys(root).forEach(function (p) { o[p[1]] = { v: tnodes(p[0]).map(function (n) { return n.nodeValue; }), c: (p[0].getAttribute("class") || "").replace(/\s*\bhm-chg\b/g, "").trim() }; }); return o; }
  var NUMRE = /\d[\d,]*(?:\.\d+)?/g, MONRE = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/;
  function skel(t) { return t.replace(NUMRE, "#"); }
  /* the numbers in a piece roll from their old value to the new one; the words around them don't move */
  function roll(el, olds) {
    var ns = tnodes(el); if (ns.length !== olds.length) return false;
    var jobs = [];
    for (var i = 0; i < ns.length; i++) {
      var a = olds[i], b = ns[i].nodeValue;
      if (a === b) continue;
      if (skel(a) !== skel(b) || MONRE.test(b)) return false;
      var na = a.match(NUMRE), nb = b.match(NUMRE);
      jobs.push({ n: ns[i], fin: b, parts: b.split(NUMRE), from: na.map(function (x) { return +x.replace(/,/g, ""); }), to: nb.map(function (x) { return { v: +x.replace(/,/g, ""), d: (x.split(".")[1] || "").length, c: x.indexOf(",") > -1 || +x.replace(/,/g, "") >= 1e4 && /,/.test(a) }; }) });
    }
    if (!jobs.length) return true;
    var t0 = performance.now(), D = 520;
    function fmt(v, t) { var s2 = Math.abs(v).toFixed(t.d); if (t.c) { var p = s2.split("."); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ","); s2 = p.join("."); } return (v < 0 ? "-" : "") + s2; }
    function tick(now) {
      var k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3), live = false;
      jobs.forEach(function (j) {
        if (!j.n.isConnected) return; live = true;
        if (k >= 1) { j.n.nodeValue = j.fin; return; }
        var out = j.parts[0]; j.to.forEach(function (t, m) { out += fmt(j.from[m] + (t.v - j.from[m]) * e, t) + j.parts[m + 1]; }); j.n.nodeValue = out;
      });
      if (k < 1 && live) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    el.classList.add("hm-roll");
    return true;
  }
  function drawSec(k, anim) {
    var old = EL && $("#hm-" + k, EL); if (!old) return draw();
    closePops();
    var before = texts(old), bvals = tvals(old), sp0 = {}; old.querySelectorAll("[data-spk]").forEach(function (e) { var key = e.getAttribute("data-spk"); sp0[key] = JSON.stringify(SPK[key] || null); });
    var pie0 = old.querySelector(".hm-pie") ? old.querySelector(".hm-pie").innerHTML : "", cv0 = CVSIG;
    var w = document.createElement("div"); w.innerHTML = SECS[k](); var n = w.firstChild; n.classList.add("hm-still");
    var a = anim || "diff"; if (a === "ch") n.classList.add("hm-spanim"); else if (a === "cmp") n.classList.add("hm-cmpin");
    old.replaceWith(n); wire(n); after(n);
    if (a === "diff" && !REDUCE()) {
      var aft = texts(n); keys(n).forEach(function (p) { if (before[p[1]] === aft[p[1]]) return; var b0 = bvals[p[1]], c1 = (p[0].getAttribute("class") || "").trim(); if (!(b0 && b0.c === c1 && roll(p[0], b0.v))) p[0].classList.add("hm-chg"); });
      n.querySelectorAll("[data-spk]").forEach(function (e) { var key = e.getAttribute("data-spk"); if (sp0[key] !== JSON.stringify(SPK[key] || null)) e.classList.add("hm-chg"); });
      var pe = n.querySelector(".hm-pie"); if (pe && pe.innerHTML !== pie0) pe.classList.add("hm-chg");
      var cv = n.querySelector("#hm-cvc"); if (cv && CVSIG !== cv0) cv.classList.add("hm-chg");
    }
  }
  function after(root) {
    root.querySelectorAll("[data-spk]").forEach(sparkDraw);
    if (root === EL || root.id === "hm-acq") cvDraw();
  }
  function wire(root) {
    function all(s, f) { root.querySelectorAll(s).forEach(f); }
    var rf = $("#hm-ref", root); if (rf) rf.onclick = function () { var p = [load()]; if (CTX) p.push(CTX.syncAll()); Promise.all(p).then(draw); };
    all("[data-tgt]", function (b) { b.onclick = function () { if (CTX) CTX.targets(); }; });
    all("[data-pop]", function (b) { b.onclick = function (e) { e.stopPropagation(); datePop(b); }; });
    all("[data-tog]", function (b) { b.onclick = function () {
      var p = b.getAttribute("data-tog").split("|"), s = p[0], k = p[1], sec = $("#hm-" + s);
      var map = k === "nc" ? null : { ch: PF.ch, cmp: PF.cmpOn, fc: PF.fc }[k], def = k === "cmp", was = k === "nc" ? !!PF.nc : on(map, s, def);
      if (s === "cv") { PF.cvCmp = PF.cvCmp ? 0 : 1; savePF(); cvDraw(); var cb = $("[data-tog='cv|cmp']"); if (cb) { cb.classList.toggle("on", !!PF.cvCmp); cb.setAttribute("aria-pressed", !!PF.cvCmp); cb.title = "Compare: lighter lines for the comparison dates" + (PF.cvCmp ? ": on" : ": off"); cb.classList.remove("hm-just"); void cb.offsetWidth; cb.classList.add("hm-just"); var cc = $("#hm-cvc"); if (cc) { cc.classList.remove("hm-chg"); void cc.offsetWidth; cc.classList.add("hm-chg"); } } return; }
      if (k === "nc") PF.nc = PF.nc ? 0 : 1; else map[s] = !was;
      savePF();
      function go(anim) { drawSec(s, anim); var nb = $("#hm-" + s + " [data-tog='" + s + "|" + k + "']"); if (nb) { nb.classList.add("hm-just"); nb.focus(); } }
      /* charts and the comparison line fold away before the section redraws; everything else fades to its new values */
      var out = was && (k === "ch" || k === "cmp") ? (k === "ch" ? ".hm-sp" : ".hm-kd") : "";
      if (out && sec && !REDUCE()) { sec.querySelectorAll(out).forEach(function (x) { x.classList.add("hm-out"); }); setTimeout(function () { go("none"); }, 230); }
      else go(!was && k === "ch" ? "ch" : !was && k === "cmp" ? "cmp" : "diff");
    }; });
    all("[data-imp]", function (i) { i.onchange = function () { var f = i.files && i.files[0], k = i.getAttribute("data-imp").split("|")[0]; i.value = ""; if (f) importFile(k, f); }; });
    all("[data-pz]", function (b) { b.onclick = function () { closeMenus(); savePaused(b.getAttribute("data-pz")); }; });
    all("[data-lk]", function (b) { b.onclick = function () { closeMenus(); changeLink(b.getAttribute("data-lk")); }; });
    all("[data-mn]", function (b) { b.onclick = function (e) { e.stopPropagation(); var l = b.nextElementSibling, o = l.hidden; closeMenus(); l.hidden = !o; b.setAttribute("aria-expanded", o); if (o) { var f = l.querySelector("button"); if (f) f.focus(); } }; });
    all(".hm-wi", function (w) { w.onclick = function (e) { e.stopPropagation(); var o = w.classList.contains("open"); document.querySelectorAll(".hm-wi.open").forEach(function (x) { x.classList.remove("open"); }); if (!o) w.classList.add("open"); }; });
    all("[data-ret]", function (b) { b.onclick = function (e) { e.stopPropagation(); if (PF.ret === b.getAttribute("data-ret")) return; PF.ret = b.getAttribute("data-ret"); savePF(); drawSec("acq", "diff"); }; });
    all("[data-acs]", function (b) { b.onclick = function (e) { e.stopPropagation(); var k = b.getAttribute("data-acs"); PF.acqSrc = PF.acqSrc || {}; PF.acqSrc[k] = PF.acqSrc[k] ? 0 : 1; savePF(); drawSec("acq", "diff"); }; });
    all("[data-afc]", function (b) { b.onclick = function () { var c = b.getAttribute("data-afc"); PF.adsAf = PF.adsAf || {}; PF.adsAf[c] = PF.adsAf[c] ? 0 : 1; savePF(); drawSec("ads", "diff"); }; });
    var afs = $("#hm-afs", root); if (afs) afs.onclick = function () { var all2 = afState() === "on"; PF.adsAf = {}; AFCH.forEach(function (c) { PF.adsAf[c] = all2 ? 0 : 1; }); savePF(); drawSec("ads", "diff"); };
    all("[data-eye]", function (b) { b.onclick = function () { var c = b.getAttribute("data-eye"); PF.adsHide = PF.adsHide || {}; PF.adsHide[c] = PF.adsHide[c] ? 0 : 1; savePF(); drawSec("ads", "diff"); var nb = $("#hm-ads [data-eye='" + c + "']"); if (nb) nb.focus(); }; });
    var th = $("#hm-thr", root); if (th) th.onclick = function (e) { e.stopPropagation(); thrPop(th); };
  }
  function closeMenus() { document.querySelectorAll(".hm-mnl").forEach(function (l) { l.hidden = true; }); document.querySelectorAll("[data-mn]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); }); }
  document.addEventListener("click", function (e) {
    document.querySelectorAll(".hm-wi.open").forEach(function (x) { x.classList.remove("open"); });
    if (!e.target.closest(".hm-mn")) closeMenus();
    if (!e.target.closest(".hm-pop") && !e.target.closest("[data-pop]") && !e.target.closest("#hm-thr")) closePops();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenus(); });
  ["acq", "dem", "ads"].forEach(function (s) {
    /* "Custom dates" (also when it's already chosen) opens the popup; the period only changes on Apply */
    XDK.onPick("hm-rg-" + s, function (v) { if (v === "custom") { setTimeout(function () { var b = $("#hm-rg-" + s); if (b) datePop(b, s, "r"); }, 0); return; } PF.r[s] = v; savePF(); drawSec(s, "diff"); });
    XDK.onPick("hm-cp-" + s, function (v) { if (v === "custom") { setTimeout(function () { var b = $("#hm-cp-" + s); if (b) datePop(b, s, "c"); }, 0); return; } PF.cmp[s] = v; savePF(); drawSec(s, "diff"); });
  });
  XDK.onPick("hm-af", function (v) { PF.af = v; savePF(); drawSec("acq"); });
  XDK.onPick("hm-da", function (v) { PF.dArea = v; savePF(); drawSec("dem"); });
  XDK.onPick("hm-aa", function (v) { PF.aArea = v; savePF(); drawSec("ads"); });
  XDK.onPick("hm-am", function (v) { PF.am = v; savePF(); drawSec("ads"); });

  window.XHOME = {
    /* ctx from app.js: { rows(), afrows(), sy(key), chT(channel), greet(), syncAll(), targets(), importAds(file), acPost(body) } */
    mount: function (el, ctx, page) {
      CTX = ctx; EL = el; MODE = page === "fresh" ? "fresh" : "home"; index(); draw();
      if (!H || Date.now() - (H.at || 0) > 15 * 60e3) load(); /* reload when the saved copy is older than 15 minutes */
    },
    redraw: function () { if (EL && document.body.contains(EL)) draw(); },
    /* one month, for Targets: actuals to yesterday, the month-end forecast for volumes, and how many days have data */
    month: function (ym) {
      if (!H) return null;
      var y = yday(), a = ym + "-01", b = monthEnd(a), all = span(a, b), days = all.filter(function (d) { return d <= y; }), rest = all.filter(function (d) { return d > y; });
      function vol(get) {
        var m = msum(get, days), miss = m.miss.concat(rest), f = forecast(get, miss, "weekday"), fs = 0, fn = 0; miss.forEach(function (d) { if (f[d] != null) { fs += f[d]; fn++; } });
        return { v: m.v, n: m.n, proj: m.v == null && !fn ? null : (m.v || 0) + fs };
      }
      function q(k) { return function (d) { return aqDay(d)[k].t; }; }
      function dm(k) { return function (d) { var x = dmDay(d, "all"); return x ? x[k] : null; }; }
      var I = vol(q("i")), S = vol(q("s")), B = vol(q("b")), Rr = vol(q("r")), REQ = vol(dm("req")), UQ = vol(dm("uq")), CMP = vol(dm("comp"));
      var d7 = 0, d7d = 0; days.forEach(function (d) { var x = aqDay(d).d7; if (x) { d7 += x.n; d7d += x.d; } });
      var sp = 0, spn = 0; if (CTX) CTX.rows().forEach(function (r) { if (!r.x && r.d >= a && r.d <= y && r.d <= b) { sp += r.spend || 0; spn = 1; } });
      function drv(t, k) { var s2 = 0, n = 0; days.forEach(function (d) { var r = SUP[d] && SUP[d][t]; if (r && r[k] != null) { s2 += r[k]; n++; } }); return n ? s2 / n : null; }
      var con = drv("car", "on"), mon = drv("moto", "on");
      function rt(x, z, m) { return x != null && z ? x / z * (m || 1) : null; }
      return { ym: ym, days: days.length, dim: all.length, rest: rest.length,
        acq: { installs: I, regs: S, acts: B, rides: Rr, regr: rt(S.v, I.v, 100), actr: rt(B.v, S.v, 100), conv: rt(B.v, I.v, 100), d7: d7d ? d7 / d7d * 100 : null, cac: spn && Rr.v ? sp / Rr.v : null, spend: spn ? sp : null },
        dem: { req: REQ, uq: UQ, comp: CMP, ful: rt(CMP.v, REQ.v, 100), bf: rt(REQ.v, UQ.v), don: con == null && mon == null ? null : (con || 0) + (mon || 0), hcar: drv("car", "hrs"), hmoto: drv("moto", "hrs") } };
    },
    load: load
  };
  var RZ = 0, RW = 0;
  function redrawCharts() { clearTimeout(RZ); RZ = setTimeout(function () { if (EL && document.body.contains(EL)) { EL.querySelectorAll("[data-spk]").forEach(sparkDraw); cvDraw(); } }, 120); }
  addEventListener("resize", redrawCharts);
  /* the sidebar folding or opening changes the page's width without resizing the window */
  if (window.ResizeObserver) new ResizeObserver(function (en) { var w = Math.round(en[0].contentRect.width); if (RW && Math.abs(w - RW) > 2) redrawCharts(); RW = w; }).observe(document.querySelector("#main") || document.body);
})();
