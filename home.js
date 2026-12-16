/* Xpress Marketing: Home (index.html#home). app.js hands over the ad-channel data and calls XHOME.mount(el, ctx).
   Sections, each with its own icon and its own dates (default: yesterday):
     Calendar & Deliverables  posts scheduled today, missed posts this month, active asset requests (always about today / this month)
     Passenger Acquisition    horizontal funnel, then scorecards with sparklines: Installs, Registrations, Activation, First Ride,
                              D7 Retention, Revenue; each split into paid and organic
     Demand Fulfilment        Ride Requests, Unique Passengers, Ride Completed, Fulfilment Rate, Booking Frequency, and drivers
     Paid Ads Optimization    spend / installs / registrations / activations: share by ad channel (pie), the daily line, and each channel
     Data Freshness           each tab someone updates by hand: latest day, status, Import CSV, the report link; the admin can mark one Paused
   Sources: AppsFlyer = the AF Acqui tab (Code.gs, source=af_acqui); Databricks = the Daily Performance Report (source=dpr).
   Paid / organic: AppsFlyer attributes users to media sources, Databricks counts everyone, so Organic = Databricks − AppsFlyer paid
   (floored at 0). Installs and revenue are AppsFlyer's own, so their organic part is AppsFlyer's organic sources. */
(function () {
  "use strict";
  var KEY = "xpm_home2", PKEY = "xpm_home_prefs2";
  function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function $(s, r) { return (r || document).querySelector(s); }
  var esc = XDK.esc, N = XDK.N, addD = XDK.addD;
  function p2(n) { return n < 10 ? "0" + n : "" + n; }
  function today() { var d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function peso(v) { return v == null || !isFinite(v) ? "—" : "₱" + Math.round(v).toLocaleString("en-US"); }
  function pesoK(v) { if (v == null || !isFinite(v)) return "—"; var a = Math.abs(v); return "₱" + (a >= 1e6 ? (v / 1e6).toFixed(2) + "M" : a >= 1e4 ? (v / 1e3).toFixed(1) + "k" : Math.round(v).toLocaleString("en-US")); }
  function pct(v, d) { return v == null || !isFinite(v) ? "—" : v.toFixed(d == null ? 1 : d) + "%"; }
  function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }
  function daysBetween(a, b) { var n = 0, d = a; while (d < b && n < 4000) { d = addD(d, 1); n++; } return n; }
  function plural(n, one, many) { return n === 1 ? one : many; }

  var H = ld(KEY, null), busy = false, ERR = {}, CTX = null, EL = null;
  var PF = Object.assign({ r: {}, c: {}, af: "all", ch: {}, dArea: "all", aArea: "all", am: "spend" }, ld(PKEY, {}));
  function savePF() { lset(PKEY, PF); }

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
    if (busy) return Promise.resolve(); busy = true; ERR = {}; draw();
    var o = H ? JSON.parse(JSON.stringify(H)) : {};
    function keep(k, p, f) { return p.then(function (j) { o[k] = f(j); }, function (e) { ERR[k] = e.message; }); }
    return Promise.all([
      keep("af", feed("af_acqui"), function (j) { return { rows: j.rows || [], cfg: j.cfg || {}, hasRev: !!j.hasRev, hasPot: !!j.hasPot }; }),
      keep("coh", feed("af_cohort"), function (j) { var l = ""; (j.rows || []).forEach(function (r) { if (r.day > l) l = r.day; }); return { last: l }; }),
      keep("dpr", feed("dpr"), function (j) { return { orders: j.orders || [], pax: j.pax || [], supply: j.supply || [], acq: j.acq || [], latest: j.latest || "" }; }),
      keep("cal", feed("calendar"), function (j) { return { posts: (j.posts || []).map(function (p) { return { date: p.date, status: p.status || "" }; }) }; }),
      keep("ar", arFeed(), function (j) { return { rows: (j.rows || []).map(function (r) { return { status: r.status || "" }; }) }; })
    ]).then(function () { o.at = Date.now(); H = o; lset(KEY, H); index(); }).then(function () { busy = false; draw(); });
  }

  /* ---------- model ---------- */
  var AF = {}, AFDAYS = [], DB = {}, DBDAYS = [], ORD = {}, PX = {}, SUP = {}, ODAYS = [];
  function index() {
    AF = {}; DB = {}; ORD = {}; PX = {}; SUP = {};
    if (H && H.af) H.af.rows.forEach(function (r) { (AF[r.day] || (AF[r.day] = [])).push(r); });
    AFDAYS = Object.keys(AF).sort();
    if (H && H.dpr) {
      H.dpr.acq.forEach(function (r) { if (r[2] != null) DB[r[0]] = { i: r[1], s: r[2] || 0, bx: r[3] || 0, rx: r[5] || 0, d7: r[7] }; });
      H.dpr.orders.forEach(function (r) { (ORD[r[0]] || (ORD[r[0]] = [])).push(r); });
      (H.dpr.pax || []).forEach(function (r) { PX[r[0]] = r; });
      H.dpr.supply.forEach(function (r) { SUP[r.day] = r; });
    }
    DBDAYS = Object.keys(DB).sort(); ODAYS = Object.keys(ORD).sort();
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
  /* one day of acquisition: for each metric t (total), p (paid), o (organic), null where the source has no data that day */
  var AQ = {};
  function aqDay(d) {
    if (AQ[d]) return AQ[d];
    var af = AF[d] ? parts(d) : null, db = DB[d], o = {};
    function sum(k, t) { var v = 0; af.forEach(function (p) { if (!t || p.t === t) v += p[k] || 0; }); return v; }
    /* no AppsFlyer import for the day: the report's numbers (its installs are AppsFlyer's total); paid = the Meta AF and Google AF tabs when they have the day */
    var ch = null; if (!af && db) [["google_af"], ["meta_af"]].forEach(function (c) { var x = chanDay(c[0], d); if (x) { ch = ch || { i: 0, s: 0, b: 0, r: 0 }; ["i", "s", "b", "r"].forEach(function (k) { ch[k] += x[k]; }); } });
    o.fb = !af && !!db;
    if (af) o.i = { t: sum("i"), p: sum("i", "paid"), o: sum("i", "organic") };
    else if (db && db.i != null) o.i = { t: db.i, p: ch ? ch.i : null, o: ch ? Math.max(0, db.i - ch.i) : null };
    else o.i = { t: null, p: null, o: null };
    o.prev = af ? { t: sum("prev"), p: sum("prev", "paid"), o: sum("prev", "organic") } : { t: null, p: null, o: null };
    o.rev = af ? { t: sum("rev"), p: sum("rev", "paid"), o: sum("rev", "organic") } : { t: null, p: null, o: null };
    [["s", "s"], ["b", "bx"], ["r", "rx"]].forEach(function (m) {
      var t = db ? db[m[1]] : null, p = af ? sum(m[0], "paid") : ch ? ch[m[0]] : null;
      o[m[0]] = { t: t, p: p, o: t != null && p != null ? Math.max(0, t - p) : null };
    });
    o.d7 = db && db.d7 != null ? { n: db.d7, d: db.s } : null;
    return (AQ[d] = o);
  }

  /* ---------- dates: each section has its own ---------- */
  var RANGES = [["yday", "Yesterday"], ["last7", "Last 7 days"], ["last14", "Last 14 days"], ["last30", "Last 30 days"], ["month", "This month"], ["lmonth", "Last month"], ["custom", "Custom"]];
  function range(sec) {
    var k = PF.r[sec] || "yday", c = PF.c[sec] || {}, y = addD(today(), -1), a, b = y;
    if (k === "last7") a = addD(y, -6); else if (k === "last14") a = addD(y, -13); else if (k === "last30") a = addD(y, -29);
    else if (k === "month") { a = today().slice(0, 8) + "01"; if (a > y) a = y; }
    else if (k === "lmonth") { var t = new Date(), m = new Date(t.getFullYear(), t.getMonth() - 1, 1); a = m.getFullYear() + "-" + p2(m.getMonth() + 1) + "-01"; b = addD(today().slice(0, 8) + "01", -1); }
    else if (k === "custom" && c.from && c.to) { a = c.from <= c.to ? c.from : c.to; b = c.from <= c.to ? c.to : c.from; }
    else a = y;
    var days = [], d = a; while (d <= b && days.length < 1000) { days.push(d); d = addD(d, 1); }
    var n = days.length, pdays = []; d = addD(a, -n); while (pdays.length < n) { pdays.push(d); d = addD(d, 1); }
    /* sparklines: the range itself, or the 14 days up to its end when it's shorter than a week */
    var sdays = days; if (n < 7) { sdays = []; d = addD(b, -13); while (d <= b) { sdays.push(d); d = addD(d, 1); } }
    return { k: k, a: a, b: b, days: days, pdays: pdays, sdays: sdays };
  }
  function rlab(a, b) { return a === b ? XDK.dlab(a, 1) : XDK.dlab(a) + " – " + XDK.dlab(b, 1); }
  function dateCtl(sec, R) {
    var c = PF.c[sec] || {};
    return "<div class='hm-rg'>" + XDK.dd("hm-rg-" + sec, RANGES, R.k, "hm-rgd") +
      (R.k === "custom" ? "<input type='date' data-hd='" + sec + "|from' value='" + esc(c.from || R.a) + "' aria-label='From'><span class='mu'>to</span><input type='date' data-hd='" + sec + "|to' value='" + esc(c.to || R.b) + "' aria-label='To'>" : "") + "</div>";
  }

  /* ---------- icons ---------- */
  function ico(p, s) { return "<svg width='" + (s || 16) + "' height='" + (s || 16) + "' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + p + "</svg>"; }
  var I = {
    calendar: "<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M16 3v4M8 3v4M3 10h18'/><path d='m9 15 2 2 4-4'/>",
    acq: "<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M19 8v6M22 11h-6'/>",
    demand: "<circle cx='6' cy='19' r='3'/><path d='M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15'/><circle cx='18' cy='5' r='3'/>",
    ads: "<path d='m3 11 18-5v12L3 14v-3z'/><path d='M11.6 16.8a3 3 0 1 1-5.8-1.6'/>",
    leaf: "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'/><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'/>",
    box: "<path d='M21 8 12 3 3 8v8l9 5 9-5z'/><path d='m3 8 9 5 9-5M12 13v8'/>",
    send: "<path d='m22 2-7 20-4-9-9-4z'/><path d='M22 2 11 13'/>",
    warn: "<path d='M12 9v4M12 17h.01'/><path d='M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'/>",
    ok: "<circle cx='12' cy='12' r='9'/><path d='m8 12 3 3 5-6'/>",
    cal: "<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M16 3v4M8 3v4M3 10h18'/>",
    search: "<circle cx='11' cy='11' r='7'/><path d='m20 20-3.5-3.5'/>",
    flag: "<path d='M5 21V4M5 4h11l-2 4 2 4H5'/>",
    arrow: "<path d='M5 12h14M13 6l6 6-6 6'/>",
    ext: "<path d='M14 4h6v6M20 4l-9 9'/><path d='M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5'/>",
    up: "<path d='M12 19V5M5 12l7-7 7 7'/>",
    pause: "<rect x='6' y='5' width='4' height='14' rx='1'/><rect x='14' y='5' width='4' height='14' rx='1'/>",
    play: "<path d='M7 5v14l11-7z'/>",
    x: "<path d='M6 6l12 12M18 6 6 18'/>",
    dots: "<circle cx='12' cy='5' r='1.3'/><circle cx='12' cy='12' r='1.3'/><circle cx='12' cy='19' r='1.3'/>",
    link: "<path d='M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7'/><path d='M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'/>"
  };
  function section(id, icon, title, tools, body, link) {
    return "<section class='hm-sec' id='" + id + "'><div class='hm-sh'><h2><span class='hm-si'>" + ico(I[icon], 18) + "</span>" + title + "</h2><div class='hm-tools'>" + (tools || "") +
      (link ? "<a class='hm-go' href='" + link[0] + "'>" + esc(link[1]) + ico(I.arrow, 14) + "</a>" : "") + "</div></div>" + body + "</section>";
  }

  /* ---------- scorecards with a sparkline ----------
     c: { k, label, src (shown on a long hover), val, prev, u ("n" | "pc" | "peso" | "x2" | "n1"), lo (lower is better), miss: {n, of, a, b} when days are missing,
          sub: [html lines], spark: { days, series: [{name, color, vals}], fmt } } */
  var SPK = {}, SHOWSP = true; /* SHOWSP: the section's Charts switch, while its cards are built */
  function fmtU(u, v) { return v == null || !isFinite(v) ? "—" : u === "pc" ? pct(v, 2) : u === "peso" ? pesoK(v) : u === "x2" ? v.toFixed(2) + "×" : u === "n1" ? (+v.toFixed(1)).toLocaleString("en-US") : N(v); }
  function card(c) {
    var d = c.val != null && c.prev != null && c.prev !== 0 ? (c.u === "pc" ? c.val - c.prev : (c.val - c.prev) / Math.abs(c.prev) * 100) : null, good = d == null ? null : c.lo ? d <= 0 : d >= 0;
    var wi = c.miss ? "<span class='hm-wi' tabindex='0' role='button' aria-label='Data is incomplete'>" + ico(I.warn, 15) + "<span class='hm-wt' role='tooltip'>" + (c.miss.n ? "Data is incomplete: " + c.miss.n + " of " + c.miss.of + " days have data" : "No data") + (c.miss.a ? (c.miss.n ? " (" : " for ") + esc(rlab(c.miss.a, c.miss.b)) + (c.miss.n ? ")" : "") : "") + "." + (c.miss.why ? " " + esc(c.miss.why) + "." : "") + "</span></span>" : "";
    var h = "<div class='hm-kc'><span class='hm-kl' title='" + esc(c.src) + "'>" + esc(c.label) + "</span><div class='hm-kv'><b>" + fmtU(c.u, c.val) + "</b>" + wi + "</div>" +
      (d != null ? "<div class='hm-kd " + (good ? "good" : "bad") + "'>" + (d >= 0 ? "▲ " : "▼ ") + (c.u === "pc" ? Math.abs(d).toFixed(2) + " pts" : Math.abs(d).toFixed(1) + "%") + " <span>vs previous</span></div>" : "<div class='hm-kd'>&nbsp;</div>") +
      (c.sub || []).map(function (s) { return "<div class='hm-ks'>" + s + "</div>"; }).join("");
    if (c.spark && SHOWSP) { SPK[c.k] = c.spark; h += "<div class='hm-sp' data-spk='" + c.k + "'></div>"; }
    return h + "</div>";
  }
  function sparkDraw(el) {
    var s = SPK[el.getAttribute("data-spk")]; if (!s) return;
    var W = 240, Hh = 44, all = []; s.series.forEach(function (x) { x.vals.forEach(function (v) { if (v != null && isFinite(v)) all.push(v); }); });
    if (!all.length) { el.innerHTML = "<div class='hm-spn'>No data for these days</div>"; return; }
    var mn = Math.min.apply(null, all), mx = Math.max.apply(null, all); if (s.zero !== false) mn = Math.min(0, mn); if (mx === mn) mx = mn + 1;
    var n = s.days.length, X = function (i) { return n > 1 ? i / (n - 1) * W : W / 2; }, Y = function (v) { return Hh - 3 - (v - mn) / (mx - mn) * (Hh - 6); };
    var g = s.series.map(function (x, si) {
      var segs = [], cur = [];
      x.vals.forEach(function (v, i) { if (v == null || !isFinite(v)) { if (cur.length) segs.push(cur); cur = []; } else cur.push([X(i), Y(v)]); });
      if (cur.length) segs.push(cur);
      return segs.map(function (p) {
        var line = p.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ");
        return (s.series.length === 1 && p.length > 1 ? "<polygon points='" + p[0][0].toFixed(1) + "," + Hh + " " + line + " " + p[p.length - 1][0].toFixed(1) + "," + Hh + "' fill='" + x.color + "' opacity='.12'/>" : "") +
          (p.length > 1 ? "<polyline points='" + line + "' fill='none' stroke='" + x.color + "' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round' vector-effect='non-scaling-stroke'" + (x.dash ? " stroke-dasharray='3 3'" : "") + "/>" : "<circle cx='" + p[0][0] + "' cy='" + p[0][1] + "' r='2' fill='" + x.color + "'/>");
      }).join("");
    }).join("");
    el.innerHTML = "<svg viewBox='0 0 " + W + " " + Hh + "' preserveAspectRatio='none' aria-hidden='true'>" + g + "<line class='hm-spx' x1='0' x2='0' y1='0' y2='" + Hh + "' visibility='hidden'/></svg>" +
      "<div class='hm-spl'><span>" + esc(XDK.dlab(s.days[0])) + "</span>" + (s.series.length > 1 ? "<span class='hm-spk'>" + s.series.filter(function (x) { return !x.dash; }).map(function (x) { return "<i style='background:" + x.color + "'></i>" + esc(x.name); }).join(" ") + "</span>" : "") + "<span>" + esc(XDK.dlab(s.days[n - 1])) + "</span></div><div class='hm-spt' hidden></div>";
    var svg = el.querySelector("svg"), ln = el.querySelector(".hm-spx"), tip = el.querySelector(".hm-spt");
    svg.addEventListener("mousemove", function (e) {
      var r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (n - 1))));
      ln.setAttribute("x1", X(i)); ln.setAttribute("x2", X(i)); ln.setAttribute("visibility", "visible");
      tip.hidden = false; tip.innerHTML = "<b>" + esc(XDK.dlab(s.days[i], 1)) + "</b>" + s.series.map(function (x) { var v = x.vals[i]; return "<span><i style='background:" + x.color + "'></i>" + esc(x.name) + ": " + (v == null || !isFinite(v) ? "—" : esc(s.fmt(v))) + "</span>"; }).join("");
      var left = (e.clientX - r.left) / r.width * 100; tip.style.left = Math.max(0, Math.min(100, left)) + "%"; tip.style.transform = "translateX(" + (left > 60 ? "-100%" : "0") + ")";
    });
    svg.addEventListener("mouseleave", function () { ln.setAttribute("visibility", "hidden"); tip.hidden = true; });
  }
  function missOf(days, has, why) { var ok = days.filter(has); if (ok.length === days.length) return null; return { n: ok.length, of: days.length, a: days[0], b: days[days.length - 1], why: why }; }
  function full(days, has) { return days.length && days.every(has); }
  function PAL() { return dark() ? { t: "#5fb0e0", p: "#338ced", o: "#00a888", a: "#e76624", d: "#e24d8b" } : { t: "#0b4060", p: "#257de0", o: "#00b894", a: "#f47230", d: "#ee7fac" }; }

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
      /* active = still being worked on: not on hold, archived, done, for posting or posted */
      var act = st.filter(function (s) { return !/hold|archiv|cancel/.test(s) && !/^(done|posted)$/.test(s) && !/for posting/.test(s); }).length, fp = st.filter(function (s) { return /for posting/.test(s); }).length;
      l.push(["box", act ? "" : "ok", "There " + (act ? plural(act, "is <b>1</b> active asset request", "are <b>" + N(act) + "</b> active asset requests") : "are no active asset requests") + ".", "asset-requests.html"]);
      if (fp) l.push(["send", "", "<b>" + fp + "</b> " + plural(fp, "asset needs", "assets need") + " to be scheduled or posted.", "asset-requests.html"]);
    } else l.push(["box", "mu", "Asset requests couldn't load" + (ERR.ar ? " (" + esc(ERR.ar) + ")" : "") + ".", "asset-requests.html"]);
    var body = "<div class='card hm-cal'><ul>" + l.map(function (x) { return "<li class='" + x[1] + "'><a href='" + x[3] + "'>" + ico(I[x[0]], 17) + "<span>" + x[2] + "</span>" + ico(I.arrow, 14) + "</a></li>"; }).join("") + "</ul></div>";
    var d = new Date();
    return section("hm-cal", "calendar", "Calendar &amp; Deliverables", "<span class='hm-tag'>Today · " + d.toLocaleString("en-US", { month: "long" }) + "</span>", body, ["content-calendar.html", "Open"]);
  }

  /* ---------- Passenger Acquisition ---------- */
  function sumM(days, k, part) { var v = 0, n = 0; days.forEach(function (d) { var x = aqDay(d)[k][part]; if (x != null) { v += x; n++; } }); return n ? v : null; }
  function d7Of(days) { var n = 0, s = 0, c = 0; days.forEach(function (d) { var x = aqDay(d).d7; if (x) { n += x.n; s += x.d; c++; } }); return s ? { v: n / s * 100, n: c } : null; }
  var AFILT = [["all", "All"], ["paid", "Paid"], ["organic", "Organic"]];
  function charts(sec) { return !!PF.ch[sec]; }
  function chartSw(sec) { var on = charts(sec); return "<button type='button' class='hm-sw" + (on ? " on" : "") + "' data-chs='" + sec + "' role='switch' aria-checked='" + on + "' title='Show a sparkline under each scorecard'><i></i>Charts</button>"; }
  function acqSec() {
    var R = range("acq"), P = PAL(), f = PF.af, seg = f === "paid" ? "p" : f === "organic" ? "o" : "t", show = charts("acq");
    /* a day "has" a metric when its source has it: installs from AppsFlyer or the report; the paid and organic parts need the paid side too */
    function has(k) { return function (d) { var x = aqDay(d)[k]; return x[seg] != null; }; }
    function why(k) {
      if (seg === "t") return k === "i" || k === "prev" ? "Neither AppsFlyer nor the report has the other days" : "The Daily Performance Report has no row for the other days";
      return k === "prev" ? "Revenue comes only from the AppsFlyer import" : "The paid side needs AppsFlyer, or the Meta AF and Google AF tabs, for the day";
    }
    function lines(k) {
      if (seg !== "t") return [{ name: f === "paid" ? "Paid" : "Organic", color: f === "paid" ? P.p : P.o, vals: R.sdays.map(function (d) { return aqDay(d)[k][seg]; }) }];
      /* All: the line splits into the same paid and organic shown in the card */
      return [{ name: "Paid", color: P.p, vals: R.sdays.map(function (d) { return aqDay(d)[k].p; }) }, { name: "Organic", color: P.o, vals: R.sdays.map(function (d) { return aqDay(d)[k].o; }) }];
    }
    function split(k, fm) {
      var p = sumM(R.days, k, "p"), o = sumM(R.days, k, "o");
      if (seg !== "t") { var t = sumM(R.days, k, "t"), v = seg === "p" ? p : o; return t && v != null ? (v / t * 100).toFixed(1) + "% of all" : ""; }
      /* the split needs paid data for the day; say so when it covers fewer days than the total, so the parts and the total don't look wrong */
      var nt = R.days.filter(function (d) { return aqDay(d)[k].t != null; }).length, ns = R.days.filter(function (d) { return aqDay(d)[k].o != null; }).length;
      return "<span class='hm-dot' style='--c:" + P.p + "'></span>Paid " + (p == null ? "—" : fm(p)) + " · <span class='hm-dot' style='--c:" + P.o + "'></span>Organic " + (o == null ? "—" : fm(o)) +
        (ns < nt ? "<br><span class='hm-kn'>Split covers " + ns + " of " + nt + " days: no paid data for the rest</span>" : "");
    }
    function fbNote(k) { var n = R.days.filter(function (d) { return aqDay(d).fb; }).length; return n && (k === "i" || k === "prev") ? (k === "prev" ? "" : n + " " + plural(n, "day", "days") + " from the report (no AppsFlyer import yet)") : ""; }
    function mcard(k, label, src) {
      var hs = has(k), sub = [split(k, N)], fn = fbNote(k); if (fn) sub.push(fn);
      return card({ k: "a" + k, label: label, src: src, u: "n", val: sumM(R.days, k, seg), prev: full(R.days, hs) && full(R.pdays, hs) ? sumM(R.pdays, k, seg) : null, miss: missOf(R.days, hs, why(k)),
        sub: sub, spark: show ? { days: R.sdays, series: lines(k), fmt: N } : null });
    }
    var d7 = d7Of(R.days), lastD7 = DBDAYS.filter(function (d) { return DB[d].d7 != null; }).pop(), d7Note = "";
    if (!d7 && lastD7) { d7 = d7Of([lastD7]); d7Note = "Latest complete: " + XDK.dlab(lastD7, 1) + " sign-ups"; }
    var t7 = XDK.tget("ret|pd7"), tg = t7 == null || t7 === "" || isNaN(+t7) ? null : +t7, hp = has("prev");
    var cards = [
      mcard("i", "Installs", "AppsFlyer (the report on days without an import)"),
      mcard("s", "Registrations", "Databricks (paid: AppsFlyer)"),
      mcard("b", "Activation", "Databricks: first booking request, ever (paid: AppsFlyer)"),
      mcard("r", "First Ride", "Databricks: first completed trip, ever (paid: AppsFlyer)"),
      card({ k: "ad7", label: "D7 Retention", src: "Databricks", u: "pc", val: d7 ? d7.v : null, prev: d7Note ? null : (d7Of(R.pdays) || {}).v,
        miss: d7 && !d7Note && d7.n < R.days.length ? { n: d7.n, of: R.days.length, a: R.days[0], b: R.days[R.days.length - 1], why: "Newer sign-up days haven't reached day 7" } : null,
        sub: [(d7Note ? esc(d7Note) + " · " : "") + "All users (no paid / organic split)" + (tg != null ? " · <span class='hm-tg " + (d7 && d7.v >= tg ? "ok" : "no") + "'>Target " + (+tg.toFixed(2)) + "%</span>" : "")],
        spark: show ? { days: R.sdays, series: [{ name: "D7", color: P.d, vals: R.sdays.map(function (d) { var x = aqDay(d).d7; return x && x.d ? x.n / x.d * 100 : null; }) }].concat(tg != null ? [{ name: "Target", color: P.d, dash: 1, vals: R.sdays.map(function () { return tg; }) }] : []), fmt: function (v) { return v.toFixed(2) + "%"; } } : null }),
      card({ k: "arev", label: "Revenue", src: "AppsFlyer", u: "peso", val: sumM(R.days, "prev", seg), prev: full(R.days, hp) && full(R.pdays, hp) ? sumM(R.pdays, "prev", seg) : null, miss: missOf(R.days, hp, why("prev")),
        sub: ["Potential revenue · Actual <b>" + (H && H.af && H.af.hasRev ? pesoK(sumM(R.days, "rev", seg)) : "not in the import") + "</b>", split("prev", pesoK)],
        spark: show ? { days: R.sdays, series: lines("prev"), fmt: pesoK } : null })
    ];
    var area = "<span class='hm-fake' title='No area here: AppsFlyer&#39;s AF Acqui export and the report&#39;s Acquisition tab count every area together. It needs an Area column in one of them.'>All areas<i>▾</i></span>";
    var tools = dateCtl("acq", R) + area + XDK.seg("hm-af", AFILT, f) + chartSw("acq") +
      "<button type='button' class='btn hm-ib' id='hm-paid' title='Break down paid by media source (AppsFlyer)' aria-label='Break down paid by media source'>" + ico(I.search, 16) + "</button>";
    var body = funnelHtml(R, seg) + "<div class='hm-kg hm-k3'>" + cards.join("") + "</div>";
    return section("hm-acq", "acq", "Passenger Acquisition", tools, body, ["acquisition.html", "Open"]);
  }
  /* horizontal funnel over the days that have both sources (mixing AppsFlyer and Databricks days would skew the rates) */
  var FS = [["i", "Installs"], ["s", "Registrations"], ["b", "Activation"], ["r", "First Ride"]];
  function funnelHtml(R, seg) {
    /* days where every stage has the chosen part */
    function ok(d) { var x = aqDay(d); return FS.every(function (f) { return x[f[0]][seg] != null; }) && (seg !== "t" || (AF[d] || DB[d])); }
    var P = PAL(), cd = R.days.filter(ok), cp = R.pdays.filter(ok);
    if (!cd.length) return "<div class='card hm-fn hm-fne'>No day in " + esc(rlab(R.a, R.b)) + " has every stage" + (seg === "t" ? "" : " for " + (seg === "p" ? "paid" : "organic")) + ", so there's no funnel." + (AFDAYS.length ? " The AppsFlyer import ends " + esc(XDK.dlab(AFDAYS[AFDAYS.length - 1], 1)) + "." : "") + "</div>";
    var v = FS.map(function (f) { var t = sumM(cd, f[0], seg) || 0; return { t: t, p: seg === "t" ? sumM(cd, f[0], "p") : null, o: seg === "t" ? sumM(cd, f[0], "o") : null }; });
    var pv = cp.length ? FS.map(function (f) { return sumM(cp, f[0], seg) || 0; }) : null, mx = v[0].t || 1, bc = seg === "p" ? P.p : seg === "o" ? P.o : null;
    var h = "<div class='card hm-fn'><div class='hm-fnr'>";
    FS.forEach(function (f, i) {
      if (i) {
        var r = v[i - 1].t ? v[i].t / v[i - 1].t * 100 : null, pr = pv && pv[i - 1] ? pv[i] / pv[i - 1] * 100 : null;
        h += "<div class='hm-fnc'><b>" + pct(r) + "</b>" + (r != null && pr != null ? "<em class='" + (r >= pr ? "good" : "bad") + "'>" + (r >= pr ? "▲ " : "▼ ") + Math.abs(r - pr).toFixed(1) + " pts</em>" : "") + ico(I.arrow, 16) + "</div>";
      }
      var w = Math.max(8, v[i].t / mx * 100);
      var hasP = v[i].p != null && v[i].o != null, fill = bc ? bc : hasP ? "linear-gradient(" + P.p + " 0 " + (v[i].t ? v[i].p / v[i].t * 100 : 0) + "%," + P.o + " 0)" : P.t;
      h += "<div class='hm-fns'><span>" + f[1] + "</span><b>" + N(v[i].t) + "</b><div class='hm-fnb'><i style='height:" + w + "%;background:" + fill + "'></i></div>" +
        (seg === "t" ? "<small>" + (hasP ? "<span class='hm-dot' style='--c:" + P.p + "'></span>" + N(v[i].p) + " · <span class='hm-dot' style='--c:" + P.o + "'></span>" + N(v[i].o) : "No paid split for some days") + "</small>" : "") + "</div>";
    });
    h += "</div><p class='hm-ft'>Install to First Ride: <b>" + pct(v[0].t ? v[3].t / v[0].t * 100 : null, 2) + "</b>." + (seg === "t" ? " Bars split paid (top) and organic." : seg === "p" ? " Paid: AppsFlyer." : " Organic: the total minus AppsFlyer paid.") + " Installs: AppsFlyer (the report on days without an import); the other stages: Databricks." +
      (cd.length < R.days.length ? " Uses the " + cd.length + " of " + R.days.length + " days that have every stage, " + esc(rlab(cd[0], cd[cd.length - 1])) + "." : "") + (pv ? " ▲▼: against the previous period's same check." : "") + "</p></div>";
    return h;
  }

  /* ---------- Demand Fulfilment (orders by area; drivers: Metro Manila) ---------- */
  var DAREAS = [["all", "All areas"], ["metro", "Metro Manila"], ["bataan", "Bataan"], ["pampanga", "Pampanga"], ["other", "Other areas"]], PAXCOL = { all: 1, metro: 2, bataan: 3, pampanga: 4, other: 5 };
  function dmDay(d, area) {
    var rows = ORD[d]; if (!rows) return null;
    var o = { req: 0, comp: 0, uq: 0 };
    rows.forEach(function (r) { if (area !== "all" && r[1] !== area) return; o.req += r[3] || 0; o.comp += r[5] || 0; });
    var p = PX[d], v = p ? p[PAXCOL[area]] : null; if (v != null) o.uq = v; else rows.forEach(function (r) { if (area === "all" || r[1] === area) o.uq += r[4] || 0; });
    return o;
  }
  function dmSum(days, area) { var o = { req: 0, comp: 0, uq: 0, n: 0 }; days.forEach(function (d) { var x = dmDay(d, area); if (x) { o.req += x.req; o.comp += x.comp; o.uq += x.uq; o.n++; } }); if (!o.n) return null; o.ful = o.req ? o.comp / o.req * 100 : null; o.bf = o.uq ? o.req / o.uq : null; return o; }
  function drv(days, t) { var on = 0, hr = 0, n = 0, nh = 0; days.forEach(function (d) { var r = SUP[d] && SUP[d][t]; if (!r) return; if (r.on != null) { on += r.on; n++; } if (r.hrs != null) { hr += r.hrs; nh++; } }); return { on: n ? on / n : null, hrs: nh ? hr / nh : null, n: n }; }
  function demSec() {
    SHOWSP = charts("dem");
    var R = range("dem"), A = PF.dArea, P = PAL(), a = dmSum(R.days, A), hasO = function (d) { return !!ORD[d]; }, fo = full(R.days, hasO) && full(R.pdays, hasO), b = fo ? dmSum(R.pdays, A) : null;
    var mo = missOf(R.days, hasO, "The Daily Performance Report has no orders for the other days");
    function sv(f) { return R.sdays.map(function (d) { var x = dmDay(d, A); return x ? f(x) : null; }); }
    function one(name, color, f) { return [{ name: name, color: color, vals: sv(f) }]; }
    /* new customers: Databricks first booking request / first completed trip by sign-up day; paid from AppsFlyer (no area split) */
    var nc = A === "all" ? { b: sumM(R.days, "b", "t"), bp: sumM(R.days, "b", "p"), bo: sumM(R.days, "b", "o"), r: sumM(R.days, "r", "t") } : null;
    var cards = [
      card({ k: "dreq", label: "Ride Requests", src: "Databricks", u: "n", val: a && a.req, prev: b && b.req, miss: mo, spark: { days: R.sdays, series: one("Requests", P.t, function (x) { return x.req; }), fmt: N } }),
      card({ k: "duq", label: "Unique Passengers", src: "Databricks", u: "n", val: a && a.uq, prev: b && b.uq, miss: mo,
        sub: nc ? ["New customers <b>" + (nc.b == null ? "—" : N(nc.b)) + "</b>", "<span class='hm-dot' style='--c:" + P.p + "'></span>Paid " + (nc.bp == null ? "—" : N(nc.bp)) + " · <span class='hm-dot' style='--c:" + P.o + "'></span>Organic " + (nc.bo == null ? "—" : N(nc.bo))] : ["New customers: All areas only"],
        spark: { days: R.sdays, series: one("Passengers", P.t, function (x) { return x.uq; }), fmt: N } }),
      card({ k: "dcomp", label: "Ride Completed", src: "Databricks", u: "n", val: a && a.comp, prev: b && b.comp, miss: mo,
        sub: [nc ? "New customers <b>" + (nc.r == null ? "—" : N(nc.r)) + "</b>" + (nc.r != null && a && a.comp ? " (" + (nc.r / a.comp * 100).toFixed(1) + "%)" : "") : "New customers: All areas only"],
        spark: { days: R.sdays, series: one("Completed", P.t, function (x) { return x.comp; }), fmt: N } }),
      card({ k: "dful", label: "Fulfilment Rate", src: "Databricks", u: "pc", val: a && a.ful, prev: b && b.ful, miss: mo, sub: ["Ride Completed ÷ Ride Requests"], spark: { days: R.sdays, series: one("Fulfilment", P.o, function (x) { return x.req ? x.comp / x.req * 100 : null; }), fmt: function (v) { return v.toFixed(2) + "%"; }, zero: false } }),
      card({ k: "dbf", label: "Booking Frequency", src: "Databricks", u: "x2", val: a && a.bf, prev: b && b.bf, miss: mo, sub: ["Ride Requests ÷ Unique Passengers"], spark: { days: R.sdays, series: one("Frequency", P.a, function (x) { return x.uq ? x.req / x.uq : null; }), fmt: function (v) { return v.toFixed(2) + "×"; }, zero: false } })
    ];
    /* drivers */
    var c = drv(R.days, "car"), m = drv(R.days, "moto"), hasS = function (d) { return !!SUP[d]; }, fs = full(R.days, hasS) && full(R.pdays, hasS), pc = fs ? drv(R.pdays, "car") : {}, pm = fs ? drv(R.pdays, "moto") : {};
    var ms = missOf(R.days, hasS, "The report's Supply tab has no row for the other days"), one1 = R.days.length === 1, u = one1 ? "n" : "n1";
    function tot(x, y) { return x == null && y == null ? null : (x || 0) + (y || 0); }
    var dc = [
      card({ k: "don", label: "Drivers online", src: "Databricks (Supply tab)", u: u, val: tot(c.on, m.on), prev: fs ? tot(pc.on, pm.on) : null, miss: ms,
        sub: ["<span class='hm-dot' style='--c:" + P.p + "'></span>Car " + XDK.fv(u, c.on) + " · <span class='hm-dot' style='--c:" + P.a + "'></span>Moto taxi " + XDK.fv(u, m.on), "Metro Manila" + (one1 ? "" : " · average per day")],
        spark: { days: R.sdays, series: [{ name: "Car", color: P.p, vals: R.sdays.map(function (d) { return SUP[d] && SUP[d].car ? SUP[d].car.on : null; }) }, { name: "Moto", color: P.a, vals: R.sdays.map(function (d) { return SUP[d] && SUP[d].moto ? SUP[d].moto.on : null; }) }], fmt: N } }),
      card({ k: "dhc", label: "Hours online · car", src: "Databricks (Supply tab)", u: "n1", val: c.hrs, prev: fs ? pc.hrs : null, miss: ms, sub: ["Median hours per car driver", "Metro Manila"], spark: { days: R.sdays, series: [{ name: "Car", color: P.p, vals: R.sdays.map(function (d) { return SUP[d] && SUP[d].car ? SUP[d].car.hrs : null; }) }], fmt: function (v) { return v.toFixed(1) + " h"; }, zero: false } }),
      card({ k: "dhm", label: "Hours online · moto taxi", src: "Databricks (Supply tab)", u: "n1", val: m.hrs, prev: fs ? pm.hrs : null, miss: ms, sub: ["Median hours per moto taxi driver", "Metro Manila"], spark: { days: R.sdays, series: [{ name: "Moto", color: P.a, vals: R.sdays.map(function (d) { return SUP[d] && SUP[d].moto ? SUP[d].moto.hrs : null; }) }], fmt: function (v) { return v.toFixed(1) + " h"; }, zero: false } })
    ];
    SHOWSP = true;
    var tools = dateCtl("dem", R) + XDK.dd("hm-da", DAREAS, A, "hm-ad") + chartSw("dem");
    var body = "<div class='hm-kg hm-k4'>" + cards.concat(dc).join("") + "</div>" +
      "<p class='hm-ft'>" + (A !== "all" && A !== "metro" ? "Drivers are Metro Manila only: the report's Supply tab has no other area. " : "") + "New customers: sign-ups in these dates who have placed a first booking request (Unique Passengers) or completed a first trip (Ride Completed), from Databricks, by sign-up day; paid from AppsFlyer, organic = the rest.</p>";
    return section("hm-dem", "demand", "Demand Fulfilment", tools, body, ["request-fulfilment.html", "Open"]);
  }

  /* ---------- Paid Ads Optimization ---------- */
  var CHS = [["google", "Google Ads"], ["meta", "Meta Ads"], ["tiktok", "TikTok Ads"], ["pokkt", "Pokkt"], ["apple", "Apple Ads"], ["applovin", "AppLovin"]];
  var CHC = { google: "#4285f4", meta: "#0866ff", tiktok: "#111111", pokkt: "#f47230", apple: "#8e8e93", applovin: "#00b894" }, CHCD = { tiktok: "#e9eef2" };
  var AM = [["spend", "Spend"], ["installs", "Installs"], ["regs", "Registrations"], ["acts", "Activations"]];
  var AAREAS = [["all", "All areas"], ["metro", "Metro Manila"], ["pampanga", "Pampanga"], ["bataan", "Bataan"], ["boracay", "Boracay"]];
  function areaOk(r, a) { return a === "all" ? !r.x : (r.a || "metro") === a; }
  function adsSec() {
    if (!CTX) return "";
    var R = range("ads"), A = PF.aArea, m = PF.am, set = {}, pset = {}; R.days.forEach(function (d) { set[d] = 1; }); R.pdays.forEach(function (d) { pset[d] = 1; });
    var t = today(), ym = t.slice(0, 7), day = +t.slice(8), dim = new Date(+t.slice(0, 4), +t.slice(5, 7), 0).getDate(), pace = day / dim;
    var by = {}, daily = {}, last = {};
    CHS.forEach(function (c) { by[c[0]] = { c: c[0], n: c[1], spend: 0, installs: 0, regs: 0, acts: 0, p: { spend: 0, installs: 0, regs: 0, acts: 0 }, month: 0, any: 0 }; });
    CTX.rows().forEach(function (r) {
      var o = by[r.c]; if (!o) return;
      if (!r.x && r.d.slice(0, 7) === ym) o.month += r.spend || 0;
      if (!areaOk(r, A)) return;
      if (!last[r.c] || r.d > last[r.c]) last[r.c] = r.d;
      if (set[r.d]) { AM.forEach(function (x) { o[x[0]] += r[x[0]] || 0; }); o.any = 1; }
      if (pset[r.d]) AM.forEach(function (x) { o.p[x[0]] += r[x[0]] || 0; });
      var dd = daily[r.d] || (daily[r.d] = {}); dd[r.c] = (dd[r.c] || 0) + (r[m] || 0);
    });
    var list = CHS.map(function (c) { return by[c[0]]; }).filter(function (o) { return o.any || o.month || o.p.spend; });
    var dk = dark(), col = function (c) { return dk && CHCD[c] ? CHCD[c] : CHC[c]; }, fm = m === "spend" ? pesoK : N;
    var tot = list.reduce(function (s, o) { return s + o[m]; }, 0), ptot = list.reduce(function (s, o) { return s + o.p[m]; }, 0);
    /* pie: share of the metric by ad channel */
    var pie = "", lg = "", a0 = -Math.PI / 2, C = 60, Rr = 54, ri = 32;
    list.filter(function (o) { return o[m] > 0; }).forEach(function (o) {
      var f = o[m] / tot, a1 = a0 + f * Math.PI * 2, big = f > .5 ? 1 : 0;
      if (f >= .9999) pie += "<circle cx='" + C + "' cy='" + C + "' r='" + ((Rr + ri) / 2) + "' fill='none' stroke='" + col(o.c) + "' stroke-width='" + (Rr - ri) + "'/>";
      else pie += "<path d='M" + (C + Rr * Math.cos(a0)).toFixed(2) + " " + (C + Rr * Math.sin(a0)).toFixed(2) + "A" + Rr + " " + Rr + " 0 " + big + " 1 " + (C + Rr * Math.cos(a1)).toFixed(2) + " " + (C + Rr * Math.sin(a1)).toFixed(2) +
        "L" + (C + ri * Math.cos(a1)).toFixed(2) + " " + (C + ri * Math.sin(a1)).toFixed(2) + "A" + ri + " " + ri + " 0 " + big + " 0 " + (C + ri * Math.cos(a0)).toFixed(2) + " " + (C + ri * Math.sin(a0)).toFixed(2) + "Z' fill='" + col(o.c) + "' stroke='var(--card)' stroke-width='2'><title>" + esc(o.n + ": " + fm(o[m]) + " (" + (f * 100).toFixed(1) + "%)") + "</title></path>";
      a0 = a1;
    });
    lg = list.map(function (o) { return "<li><i style='background:" + col(o.c) + "'></i><span>" + esc(o.n) + "</span><b>" + fm(o[m]) + "</b><small>" + (tot ? (o[m] / tot * 100).toFixed(1) + "%" : "—") + "</small></li>"; }).join("");
    var d = tot && ptot ? (tot - ptot) / ptot * 100 : null;
    SPK.ads = { days: R.sdays, series: list.filter(function (o) { return R.sdays.some(function (x) { return daily[x] && daily[x][o.c]; }); }).map(function (o) { return { name: o.n, color: col(o.c), vals: R.sdays.map(function (x) { return daily[x] ? daily[x][o.c] || 0 : null; }) }; }), fmt: fm };
    if (!SPK.ads.series.length) SPK.ads.series = [{ name: "Total", color: PAL().t, vals: R.sdays.map(function () { return null; }) }];
    var stale = list.filter(function (o) { return last[o.c] && last[o.c] < R.b; }).map(function (o) { return o.n + " (to " + XDK.dlab(last[o.c]) + ")"; });
    var top = "<div class='card hm-adt'><div class='hm-adp'><svg viewBox='0 0 120 120' class='hm-pie' role='img' aria-label='Share by ad channel'>" + (pie || "<circle cx='60' cy='60' r='43' fill='none' stroke='var(--line)' stroke-width='22'/>") +
      "<text x='60' y='57' text-anchor='middle' class='hm-pt'>" + esc(fm(tot)) + "</text><text x='60' y='72' text-anchor='middle' class='hm-ps'>" + esc((AM.filter(function (x) { return x[0] === m; })[0] || [])[1]) + "</text></svg><ul class='hm-plg'>" + (lg || "<li class='mu'>No ad data in these dates.</li>") + "</ul></div>" +
      "<div class='hm-adl'><div class='hm-kd " + (d == null ? "" : (m === "spend" ? "" : d >= 0 ? "good" : "bad")) + "'>" + (d == null ? "&nbsp;" : (d >= 0 ? "▲ " : "▼ ") + Math.abs(d).toFixed(1) + "% <span>vs previous</span>" + (stale.length ? " <span class='hm-wi' tabindex='0' role='button' aria-label='Data is incomplete'>" + ico(I.warn, 14) + "<span class='hm-wt' role='tooltip'>Data is incomplete: " + esc(stale.join(", ")) + ".</span></span>" : "")) + "</div><div class='hm-sp hm-spb' data-spk='ads'></div></div></div>";
    function vs(v, tg) { if (v == null || tg == null) return ""; var ok = v <= tg; return " <small class='hm-chip " + (ok ? "ok" : "no") + "' title='Target ₱" + tg.toFixed(2) + "'>" + (ok ? "On target" : "+" + ((v / tg - 1) * 100).toFixed(0) + "%") + "</small>"; }
    var tb = "<div class='card hm-w'><div class='hm-tw'><table class='hm-t'><thead><tr><th>Channel</th><th class='n'>Spend</th><th class='n'>Installs</th><th class='n'>CPI</th><th class='n'>Registrations</th><th class='n'>CPR</th><th class='n'>Activations</th><th class='n'>CPA</th><th class='bud'>Budget this month</th></tr></thead><tbody>" +
      (list.length ? list.map(function (o) {
        var T = CTX.chT(o.c) || {}, b = +T.budget > 0 ? +T.budget : 0, cpi = o.installs ? o.spend / o.installs : null, cpr = o.regs ? o.spend / o.regs : null, cpa = o.acts ? o.spend / o.acts : null;
        var pc = b ? o.month / b * 100 : 0, st = !b ? "nb" : o.month > b ? "over" : o.month > b * pace * 1.1 ? "ahead" : "";
        return "<tr><td><i class='hm-cd' style='background:" + col(o.c) + "'></i><a href='index.html#ch-" + o.c + "'>" + esc(o.n) + "</a></td><td class='n'>" + peso(o.spend) + "</td><td class='n'>" + (o.installs ? N(o.installs) : "—") + "</td><td class='n'>" + (cpi == null ? "—" : "₱" + cpi.toFixed(2)) + vs(cpi, +T.cpi > 0 ? +T.cpi : null) + "</td><td class='n'>" + (o.regs ? N(o.regs) : "—") + "</td><td class='n'>" + (cpr == null ? "—" : "₱" + cpr.toFixed(2)) + vs(cpr, +T.cpr > 0 ? +T.cpr : null) + "</td><td class='n'>" + (o.acts ? N(o.acts) : "—") + "</td><td class='n'>" + (cpa == null ? "—" : "₱" + cpa.toFixed(2)) + vs(cpa, +T.cpa > 0 ? +T.cpa : null) + "</td>" +
          "<td class='bud'><div class='hm-bud' title='" + (b ? peso(o.month) + " of " + peso(b) + " (" + Math.round(pc) + "%). The marker is an even pace for today." : "No budget set: Targets") + "'><div class='bbt'><div class='bbf " + st + "' style='width:" + (b ? Math.min(100, pc) : 0) + "%'></div>" + (b ? "<u style='left:" + (pace * 100) + "%'></u>" : "") + "</div><small>" + (b ? Math.round(pc) + "%" : "No budget") + "</small></div></td></tr>";
      }).join("") : "<tr><td colspan='9' class='mu'>No ad channel data yet. Press Refresh all.</td></tr>") + "</tbody></table></div>" +
      "<p class='hm-ft'>As each ad platform reports them. Cost per result is compared with this month's targets; budget pace (all areas): orange is ahead of an even pace, red is over budget.</p></div>";
    var tools = dateCtl("ads", R) + XDK.dd("hm-aa", AAREAS, A, "hm-ad") + XDK.seg("hm-am", AM, m) + "<button type='button' class='btn' data-tgt='1'>" + ico(I.flag, 15) + "Targets</button>";
    return section("hm-ads", "ads", "Paid Ads Optimization", tools, top + tb);
  }

  /* ---------- Data Freshness: cards; import, report link, Paused ---------- */
  var AFLTV1 = "https://hq1.appsflyer.com/unified-ltv/dashboard#appIds=com.xpress.everydayapp,id6478495661&v=NzgwNTA2";
  var AFLTV2 = "https://hq1.appsflyer.com/unified-ltv/dashboard#appIds=com.xpress.everydayapp,id6478495661&v=NzczMDIx";
  function freshList() {
    var SY = CTX ? CTX.sy : function () { return {}; };
    function L(k) { return (SY(k) || {}).last || ""; }
    /* key, name, latest day, import ("acq" | "ads" | ""), report link, page, automatic */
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
  /* Paused cards and report links: shared through Code.gs (Settings tab: fresh_paused, fresh_links), kept in this browser too so a change shows at once */
  var FX = ld("xpm_fresh", { paused: {}, links: {} });
  function appFx(k) { var a = XPM.app ? XPM.app() : {}; return a[k] || null; }
  function paused() { return appFx("freshPaused") || FX.paused || {}; }
  function links() { return appFx("freshLinks") || FX.links || {}; }
  function fxSave(body, msg) {
    lset("xpm_fresh", FX); draw();
    var m = $("#hm-fmsg"); if (m) { m.className = "hm-ft"; m.textContent = "Saving for everyone…"; }
    CTX.acPost(Object.assign({ action: "settings_save" }, body)).then(function (j) {
      var a = j.app || {}; if (!a.hasOwnProperty("freshPaused")) throw new Error("redeploy Code.gs as a new version");
      XPM.setApp(a); draw(); var mm = $("#hm-fmsg"); if (mm) { mm.className = "hm-ft ok"; mm.textContent = msg; }
    }).catch(function (e) { var mm = $("#hm-fmsg"); if (mm) { mm.className = "hm-ft err"; mm.textContent = "Saved in this browser only (" + e.message + ")."; } });
  }
  function freshSec() {
    var y = addD(today(), -1), PZ = paused(), LK = links(), adm = XPM.admin && XPM.admin(), imp = XPM.canImport && XPM.canImport();
    /* a server copy wins once it exists; until then this browser's */
    var l = freshList().map(function (x) {
      var last = x[2], lag = last ? daysBetween(last, y) : null, pz = !!PZ[x[0]], st = pz ? "pz" : lag == null ? "no" : lag <= 0 ? "ok" : lag <= 2 ? "warn" : "no";
      return { x: x, last: last, lag: lag, pz: pz, st: st, link: LK[x[0]] || x[4], rank: pz ? -1 : lag == null ? 9999 : lag };
    });
    l.sort(function (a, b) { return (a.x[6] ? 1 : 0) - (b.x[6] ? 1 : 0) || b.rank - a.rank; });
    var cards = l.map(function (o) {
      var x = o.x, lab = o.pz ? "Paused" : o.lag == null ? "No data loaded" : o.lag <= 0 ? "Up to date" : o.lag + " " + plural(o.lag, "day", "days") + " behind";
      var menu = adm && !x[6] ? "<div class='hm-mn'><button type='button' class='hm-ic hm-mb' data-mn='" + x[0] + "' aria-label='More for " + esc(x[1]) + "' aria-haspopup='menu' title='More'>" + ico(I.dots, 16) + "</button>" +
        "<div class='hm-mnl' role='menu' hidden><button type='button' role='menuitem' data-pz='" + x[0] + "'>" + ico(o.pz ? I.play : I.pause, 15) + (o.pz ? "Resume" : "Pause: no active campaigns") + "</button>" +
        "<button type='button' role='menuitem' data-lk='" + x[0] + "'>" + ico(I.link, 15) + "Change report link</button></div></div>" : "";
      return "<div class='hm-fc" + (o.pz ? " pz" : "") + "'><div class='hm-fch'><a href='" + x[5] + "'>" + esc(x[1]) + "</a>" + menu + "</div>" +
        "<div class='hm-fcs'><span class='hm-st " + o.st + "'>" + lab + "</span>" + (x[6] ? "<span class='hm-tag'>Automatic</span>" : "") + "</div>" +
        "<div class='hm-fcf'><span class='hm-fcd'>" + (o.pz ? "Latest day " + (o.last ? esc(XDK.dlab(o.last, 1)) : "—") : "Latest day <b>" + (o.last ? esc(XDK.dlab(o.last, 1)) : "—") + "</b>") + "</span><span class='hm-fca'>" +
        (x[3] && imp ? "<label class='hm-ic' title='Import CSV into " + esc(x[1]) + "'>" + ico(I.up, 16) + "<input type='file' accept='.csv,text/csv' data-imp='" + x[3] + "|" + x[0] + "' aria-label='Import CSV into " + esc(x[1]) + "'></label>" : "") +
        (o.link ? "<a class='hm-ic' href='" + esc(o.link) + "' target='_blank' rel='noopener' title='Open the report' aria-label='Open the " + esc(x[1]) + " report'>" + ico(I.ext, 16) + "</a>" : "") + "</span></div></div>";
    }).join("");
    return section("hm-fresh", "leaf", "Data Freshness", "<span class='hm-tag'>Up to date = has yesterday, " + esc(XDK.dlab(y)) + "</span>", "<div class='hm-fg'>" + cards + "</div><p class='hm-ft' id='hm-fmsg'></p>");
  }
  function savePaused(k) {
    var o = Object.assign({}, paused()); if (o[k]) delete o[k]; else o[k] = true;
    FX.paused = o; fxSave({ freshPaused: o }, o[k] ? "Marked Paused for everyone." : "Resumed for everyone.");
  }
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

  /* ---------- the page ---------- */
  function header() {
    var errs = Object.keys(ERR).filter(function (k) { return k !== "ar" && k !== "cal"; });
    var d = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    return "<div class='top'><div><h1 class='greet'>" + esc(CTX ? CTX.greet() : "Home") + "</h1><p class='sub" + (errs.length ? " err" : "") + "'>" + esc(busy ? d + " · Loading…" : errs.length ? d + " · Some data couldn't load: " + errs.map(function (k) { return k + " (" + ERR[k] + ")"; }).join(", ") : d) + "</p></div>" +
      "<div class='btns hm-hb'><button type='button' class='btn' data-tgt='1'>" + ico(I.flag, 15) + "Targets</button><button type='button' class='btn pri' id='hm-ref'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh all") + "</button></div></div>";
  }
  function draw() {
    if (!EL || !document.body.contains(EL)) return;
    AQ = {}; SPK = {};
    EL.innerHTML = header() + calSec() + acqSec() + demSec() + adsSec() + freshSec();
    $("#hm-ref", EL).onclick = function () { var p = [load()]; if (CTX) p.push(CTX.syncAll()); Promise.all(p).then(draw); };
    EL.querySelectorAll("[data-tgt]").forEach(function (b) { b.onclick = function () { if (CTX) CTX.targets(); }; });
    EL.querySelectorAll("[data-hd]").forEach(function (i) { i.onchange = function () { var p = i.getAttribute("data-hd").split("|"); PF.c[p[0]] = PF.c[p[0]] || {}; PF.c[p[0]][p[1]] = i.value; savePF(); draw(); }; });
    EL.querySelectorAll("[data-imp]").forEach(function (i) { i.onchange = function () { var f = i.files && i.files[0], k = i.getAttribute("data-imp").split("|")[0]; i.value = ""; if (f) importFile(k, f); }; });
    EL.querySelectorAll("[data-pz]").forEach(function (b) { b.onclick = function () { savePaused(b.getAttribute("data-pz")); }; });
    EL.querySelectorAll("[data-lk]").forEach(function (b) { b.onclick = function () { closeMenus(); changeLink(b.getAttribute("data-lk")); }; });
    EL.querySelectorAll("[data-mn]").forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); var l = b.nextElementSibling, o = l.hidden; closeMenus(); l.hidden = !o; b.setAttribute("aria-expanded", o); if (o) { var f = l.querySelector("button"); if (f) f.focus(); } }; });
    EL.querySelectorAll("[data-chs]").forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-chs"); PF.ch[k] = PF.ch[k] ? 0 : 1; savePF(); draw(); }; });
    EL.querySelectorAll(".hm-wi").forEach(function (w) { w.onclick = function (e) { e.stopPropagation(); var o = w.classList.contains("open"); EL.querySelectorAll(".hm-wi.open").forEach(function (x) { x.classList.remove("open"); }); if (!o) w.classList.add("open"); }; });
    var pb = $("#hm-paid", EL); if (pb) pb.onclick = paidModal;
    EL.querySelectorAll("[data-spk]").forEach(sparkDraw);
  }
  function closeMenus() { document.querySelectorAll(".hm-mnl").forEach(function (l) { l.hidden = true; }); document.querySelectorAll("[data-mn]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); }); }
  document.addEventListener("click", function (e) { document.querySelectorAll(".hm-wi.open").forEach(function (x) { x.classList.remove("open"); }); if (!e.target.closest(".hm-mn")) closeMenus(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenus(); });
  ["acq", "dem", "ads"].forEach(function (s) {
    XDK.onPick("hm-rg-" + s, function (v) { PF.r[s] = v; if (v === "custom" && !(PF.c[s] && PF.c[s].from)) { var R = range(s); PF.c[s] = { from: addD(R.b, -6), to: R.b }; } savePF(); draw(); });
  });
  XDK.onPick("hm-af", function (v) { PF.af = v; savePF(); draw(); });
  XDK.onPick("hm-da", function (v) { PF.dArea = v; savePF(); draw(); });
  XDK.onPick("hm-aa", function (v) { PF.aArea = v; savePF(); draw(); });
  XDK.onPick("hm-am", function (v) { PF.am = v; savePF(); draw(); });

  /* the paid media sources behind the Paid numbers (AppsFlyer), for Passenger Acquisition's dates */
  function paidModal() {
    var R = range("acq"), by = {}, n = 0;
    R.days.forEach(function (d) { if (!AF[d]) return; n++; parts(d).forEach(function (p) { if (p.t !== "paid") return; var o = by[p.name] || (by[p.name] = { i: 0, s: 0, b: 0, r: 0, prev: 0 }); ["i", "s", "b", "r", "prev"].forEach(function (k) { o[k] += p[k] || 0; }); }); });
    var names = Object.keys(by).sort(function (x, y) { return by[y].i - by[x].i; }), tot = { i: 0, s: 0, b: 0, r: 0, prev: 0 };
    names.forEach(function (k) { Object.keys(tot).forEach(function (f) { tot[f] += by[k][f]; }); });
    var body = names.length ? "<div class='hm-tw'><table class='hm-t'><thead><tr><th>Media source</th><th class='n'>Installs</th><th class='n'>Registrations</th><th class='n'>Activation</th><th class='n'>First Ride</th><th class='n'>Potential Revenue</th><th class='n'>Share of paid installs</th></tr></thead><tbody>" +
      names.map(function (k) { var o = by[k]; return "<tr><td>" + esc(k) + "</td><td class='n'>" + N(o.i) + "</td><td class='n'>" + N(o.s) + "</td><td class='n'>" + N(o.b) + "</td><td class='n'>" + N(o.r) + "</td><td class='n'>" + peso(o.prev) + "</td><td class='n'>" + (tot.i ? (o.i / tot.i * 100).toFixed(1) + "%" : "—") + "</td></tr>"; }).join("") +
      "<tr class='hm-tot'><td>Paid total</td><td class='n'>" + N(tot.i) + "</td><td class='n'>" + N(tot.s) + "</td><td class='n'>" + N(tot.b) + "</td><td class='n'>" + N(tot.r) + "</td><td class='n'>" + peso(tot.prev) + "</td><td class='n'>100%</td></tr></tbody></table></div>"
      : "<div class='empty'>No AppsFlyer data for paid media sources in " + esc(rlab(R.a, R.b)) + "." + (AFDAYS.length ? " The import ends " + esc(XDK.dlab(AFDAYS[AFDAYS.length - 1], 1)) + "." : "") + "</div>";
    var m = document.createElement("div"); m.className = "hm-mod"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Paid media sources");
    m.innerHTML = "<div class='hm-box'><div class='hm-mh'><div><h2>Paid media sources</h2><p class='mu'>AppsFlyer · " + esc(rlab(R.a, R.b)) + (n < R.days.length ? " · AppsFlyer has " + n + " of " + R.days.length + " days" : "") + "</p></div><button type='button' class='btn hm-ib' aria-label='Close'>" + ico(I.x, 16) + "</button></div>" + body +
      "<p class='hm-ft'>Sources marked Paid in Passenger Acquisition's gear settings; linked sources use their channel tab (Meta AF, Google AF).</p></div>";
    function close() { m.remove(); removeEventListener("keydown", key); }
    function key(e) { if (e.key === "Escape") close(); }
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest(".hm-mh .btn")) close(); });
    addEventListener("keydown", key);
    document.body.appendChild(m); $(".hm-mh .btn", m).focus();
  }

  window.XHOME = {
    /* ctx from app.js: { rows(), afrows(), sy(key), chT(channel), greet(), syncAll(), targets(), importAds(file), acPost(body) } */
    mount: function (el, ctx) {
      CTX = ctx; EL = el; index(); draw();
      if (!H || Date.now() - (H.at || 0) > 15 * 60e3) load(); /* reload when the saved copy is older than 15 minutes */
    },
    redraw: function () { if (EL && document.body.contains(EL)) draw(); },
    load: load
  };
  var RZ = 0; addEventListener("resize", function () { clearTimeout(RZ); RZ = setTimeout(function () { if (EL && document.body.contains(EL)) EL.querySelectorAll("[data-spk]").forEach(sparkDraw); }, 150); });
})();
