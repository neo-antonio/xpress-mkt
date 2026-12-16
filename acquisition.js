/* Xpress Marketing: Acquisition (Data group). Standalone page; sign-in and sidebar come from shell.js, the KPI table from datakit.js.
 * Sources:
 *   ?source=af_acqui              (Code.gs) "AF Acqui": installs, sign-ups (signup_completed), activation (booking_created),
 *                                 first rides (ride_completed), Revenue and Potential Revenue, per date and media source.
 *                                 Also the shared media source settings (cfg): paid / organic, and an ad channel that stands in for a source.
 *                                 Import CSV (AppsFlyer export) writes the tab through Code.gs (POST acq_import); the gear saves the
 *                                 media source settings (POST acq_sources).
 *   ?source=google_af / meta_af   (Ads.gs) "Google AF" / "Meta AF": AppsFlyer counts for the ad channels. A media source linked to one
 *                                 of them uses that tab's numbers instead of its own row, so the totals follow the channel tab.
 *   ?source=google / meta / tiktok / pokkt   ad spend for CAC and ROAS (Pokkt is converted from USD with the sheet's FX rate)
 * Days imported before the media source breakdown (no Media Source) fall back to: Paid = Google AF + Meta AF, Organic = the rest. */
(function () {
  "use strict";
  /* Home loads this file "headless" (window.XACQ_HEADLESS) only for its CSV import: nothing is drawn, XACQIMP.pick(file, done) opens the
     same import dialogs, and done({msg, err}) runs when the import (and the reload after it) has finished. */
  var HEADLESS = !!window.XACQ_HEADLESS, ONDONE = null;
  var KEY = "xpm_acq", PKEY = "xpm_acq_prefs", D = null, busy = false, err = "", msg = "", P = null, G = null, RAWN = 200;
  var SRC = { af_acqui: "AF Acqui", af_cohort: "AF Cohort", google_af: "Google AF", meta_af: "Meta AF", google: "Google Ads", meta: "Meta Ads", tiktok: "TikTok Ads", pokkt: "Pokkt", dpr: "Daily Performance Report (Databricks)" };
  var CHAN = [["google_af", "Google AF"], ["meta_af", "Meta AF"]], CHN = { google_af: "Google AF", meta_af: "Meta AF" };
  var FILTERS = [["all", "All"], ["organic", "Organic"], ["paid", "Paid"]];
  var RANGES = [["7", "Last 7 days"], ["14", "Last 14 days"], ["30", "Last 30 days"], ["tm", "This month"], ["lm", "Last month"], ["all", "All time"], ["c", "Custom"]];
  var PIEM = [["i", "Installs"], ["s", "Sign-ups"], ["b", "Activation"], ["r", "First Ride"]];
  /* categorical colours in fixed order (validated for colour-blind separation on both themes); a source keeps its colour on every chart */
  var PAL = { l: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"], d: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"] }, OTHER = "#94a3b0";
  var PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.f = PF.f || "all"; PF.tab = PF.tab || "ov"; PF.rng = PF.rng || "30"; PF.pm = PF.pm || "i"; PF.cv = PF.cv || "week"; PF.dms = Array.isArray(PF.dms) && PF.dms.length ? PF.dms : [PF.dm || "i"]; PF.db = PF.db || "tot"; PF.cm = PF.cm || "booking"; PF.css = Array.isArray(PF.css) && PF.css.length ? PF.css : [PF.cs || "pc"];
  PF.dbx = PF.dbx || {}; PF.ret = PF.ret || { rng: "30" }; PF.rms = Array.isArray(PF.rms) && PF.rms.length ? PF.rms : ["d1", "d7"]; PF.rcv = PF.rcv || "week";
  if (PF.week && !PF.ck_week) PF.ck_week = PF.week;
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }

  function $(s) { return document.querySelector(s); }
  var esc = XDK.esc, N = XDK.N, fv = XDK.fv;
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } if (D && !D.v3) D = null; if (D) index(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} }
  function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }
  function money(v) { if (v == null || !isFinite(v)) return "—"; var a = Math.abs(v); return "₱" + (a >= 1e6 ? (v / 1e6).toFixed(1) + "M" : a >= 1e4 ? (v / 1e3).toFixed(1) + "k" : Math.round(v).toLocaleString("en-US")); }

  /* ---------- loading ---------- */
  function feed(src, ads) {
    var u = ads ? (XPM.adsFeed ? XPM.adsFeed("source=" + src + "&t=" + Date.now()) : "") : XPM.feed("source=" + src + "&t=" + Date.now());
    if (!u) return Promise.reject(new Error("add the Ads web app URL in Integrations"));
    return fetch(u).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
      if (j.source !== src) throw new Error("Redeploy " + (ads ? "Ads.gs" : "Code.gs") + " as a new version");
      return j;
    });
  }
  function tot(r) { return !r.alone; } /* totals only: standalone (custom-targeting) areas are already inside them */
  function sync() {
    if (busy) return; busy = true; err = ""; draw();
    var errs = {}, chan = {}, spend = {}, acq = null, fx = 0, coh = [], dbx = [];
    var jobs = [
      feed("af_acqui").then(function (j) { if (j.v !== 2) throw new Error("Redeploy Code.gs as a new version so it can read media sources"); acq = j; }),
      feed("dpr").then(function (j) { if (!j.acq) errs.dpr = "redeploy Code.gs as a new version so it can read the report's Acquisition tab"; else { dbx = j.acq; if (!j.acq.length) errs.dpr = "the report has no Acquisition tab"; } }, function (e) { errs.dpr = /Redeploy|Unknown/.test(e.message) ? "redeploy Code.gs as a new version" : e.message; }),
      feed("af_cohort").then(function (j) { coh = j.rows || []; }, function (e) { errs.af_cohort = /Redeploy|Unknown/.test(e.message) ? "redeploy Code.gs as a new version" : e.message; }),
      Promise.all(CHAN.map(function (c) {
        var s = c[0], m = chan[s] = {};
        return feed(s, 1).then(function (j) { (j.rows || []).filter(tot).forEach(function (r) { var o = m[r.day] || (m[r.day] = { i: 0, s: 0, b: 0, r: 0 }); o.i += r.installs || 0; o.s += r.registrations || 0; o.b += r.requests || 0; o.r += r.rides || 0; }); }, function (e) { errs[s] = e.message; });
      })),
      Promise.all(["google", "meta", "tiktok", "pokkt"].map(function (s) {
        return feed(s, 1).then(function (j) {
          var rate = s === "pokkt" ? +j.fx || 0 : 1; if (s === "pokkt") { fx = rate; if (!rate) errs.pokkt = "USD to PHP rate unavailable, Pokkt spend left out"; }
          (j.rows || []).filter(tot).forEach(function (r) { var v = s === "pokkt" ? (r.spendUsd || 0) * rate : r.spend || 0; spend[r.day] = (spend[r.day] || 0) + v; });
        }, function (e) { errs[s] = e.message; });
      }))
    ];
    Promise.all(jobs).then(function () {
      D = { v3: 1, at: Date.now(), coh: coh, rows: acq.rows || [], src: acq.src || [], cfg: acq.cfg || {}, hasRev: !!acq.hasRev, hasPot: !!acq.hasPot, chan: chan, spend: spend, errs: errs, fx: fx, dbx: dbx }; index(); save();
    }, function (e) { err = "Could not load AF Acqui (" + e.message + ")."; }).then(function () { busy = false; draw(); });
  }

  /* ---------- the model: each day split into media sources ---------- */
  var BYDAY = {}, DAYS = [], NAMES = [], COLOR = {}, DBX = {}, DBDAYS = [], FB = {}, AFLAST = "";
  function index() {
    BYDAY = {}; var tot = {};
    D.src.forEach(function (r) { (BYDAY[r.day] || (BYDAY[r.day] = [])).push(r); if (r.src) tot[r.src] = (tot[r.src] || 0) + (r.installs || 0); });
    DAYS = Object.keys(BYDAY).sort();
    D.hasRev = D.src.some(function (r) { return r.rev; }); D.hasPot = D.src.some(function (r) { return r.prev; }); /* columns with numbers in them */
    NAMES = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a] || (a < b ? -1 : 1); }); /* all-time size order: fixes each source's colour */
    /* Databricks (report's Acquisition tab), by sign-up day: i installs (AppsFlyer), s sign-ups, bx first booking request ever, b0 first request same day,
       rx first completed trip ever, d1 / d7 retained (null = pending) */
    DBX = {}; (D.dbx || []).forEach(function (r) { if (r[2] != null) DBX[r[0]] = { i: r[1], s: r[2] || 0, bx: r[3] || 0, b0: r[4] || 0, rx: r[5] || 0, d1: r[6], d7: r[7] }; });
    DBDAYS = Object.keys(DBX).sort();
    /* days the AppsFlyer import doesn't have yet: the report's numbers instead (its installs are AppsFlyer's total), with no media-source
       breakdown, so they split like an import without media sources: paid = the Meta AF and Google AF tabs, the rest organic */
    AFLAST = DAYS[DAYS.length - 1] || ""; FB = {};
    DBDAYS.forEach(function (d) { var q = DBX[d]; if (BYDAY[d] || q.i == null) return; FB[d] = 1; BYDAY[d] = [{ day: d, src: "", installs: q.i, signups: q.s, bookings: q.bx, rides: q.rx, rev: 0, prev: 0, fb: 1 }]; });
    DAYS = Object.keys(BYDAY).sort();
    paint();
  }
  /* colours go to the biggest sources of all time (legacy "Organic & other" and channel parts included), so a source keeps
     its colour whatever the filters show; past the seventh, sources are grey like "Other" */
  function paint() {
    COLOR = {}; var p = dark() ? PAL.d : PAL.l, n = 0, a = DAYS.length ? agg(DAYS, "all") : null;
    var all = a ? Object.keys(a.by).sort(function (x, y) { return a.by[y].i - a.by[x].i || (x < y ? -1 : 1); }) : NAMES;
    all.forEach(function (x) { if (!COLOR[x]) COLOR[x] = n < p.length ? p[n++] : OTHER; });
  }
  function typeOf(name) { var c = D.cfg[name]; return c && c.t ? c.t : /organic/i.test(name) ? "organic" : "paid"; }
  function linkOf(name) { var c = D.cfg[name]; return c && CHN[c.link] ? c.link : ""; }
  function z() { return { i: 0, s: 0, b: 0, r: 0, rev: 0, prev: 0 }; }
  /* Databricks overlay: Sign-ups, Activation and First Ride can show the report's numbers (Databricks, by sign-up day) instead of AppsFlyer's.
     Only for All users: Databricks has no media-source split. */
  /* conv = the conversion rates (Install to Activation and the four under it): installs from AppsFlyer, the rest from Databricks */
  var DBK = ["s", "b", "r", "conv"], DBLAB = { s: "Completed sign-ups (Databricks)", b: "First booking request, ever (Databricks)", r: "First completed trip, ever (Databricks)" };
  function dbCan() { return DBDAYS.length > 0 && PF.f === "all"; }
  function dbOn(k) { return dbCan() && DBK.indexOf(k) > -1 && !!PF.dbx[k]; }
  function dbState() { var n = DBK.filter(function (k) { return PF.dbx[k]; }).length; return !dbCan() || !n ? "off" : n === DBK.length ? "on" : "part"; }
  var DBI = "<img class='dbi' src='icon/databricks.png' alt=''>";
  function add(o, x) { o.i += x.i; o.s += x.s; o.b += x.b; o.r += x.r; o.rev += x.rev || 0; o.prev += x.prev || 0; return o; }
  /* parts of one day: [{ name, t, i, s, b, r, rev, prev, via, af }] */
  function parts(day) {
    var rows = BYDAY[day] || [], out = [];
    if (rows.some(function (r) { return r.src; })) {
      var used = {};
      rows.forEach(function (r) {
        var name = r.src || "(no media source)", c = linkOf(name), ch = c && D.chan[c] && D.chan[c][day];
        var af = { i: r.installs || 0, s: r.signups || 0, b: r.bookings || 0, r: r.rides || 0 };
        var p = ch ? { i: ch.i, s: ch.s, b: ch.b, r: ch.r } : af;
        if (ch) used[c] = 1;
        out.push({ name: name, t: typeOf(name), i: p.i, s: p.s, b: p.b, r: p.r, rev: r.rev || 0, prev: r.prev || 0, via: ch ? c : "", af: ch ? af : null, miss: c && !ch ? c : "" });
      });
      NAMES.forEach(function (name) { /* a linked source with no AppsFlyer row that day still gets its channel's numbers */
        var c = linkOf(name), ch = c && !used[c] && D.chan[c] && D.chan[c][day];
        if (ch && !rows.some(function (r) { return r.src === name; })) { used[c] = 1; out.push({ name: name, t: typeOf(name), i: ch.i, s: ch.s, b: ch.b, r: ch.r, rev: 0, prev: 0, via: c, af: z() }); }
      });
      return out;
    }
    /* before the media source breakdown: Paid = the channel tabs, the rest is organic & other */
    var t = rows.reduce(function (o, r) { return add(o, { i: r.installs || 0, s: r.signups || 0, b: r.bookings || 0, r: r.rides || 0, rev: r.rev, prev: r.prev }); }, z()), paid = z();
    CHAN.forEach(function (c) { var ch = D.chan[c[0]] && D.chan[c[0]][day], nm = NAMES.filter(function (x) { return linkOf(x) === c[0]; })[0] || c[1]; if (ch) { add(paid, ch); out.push({ name: nm, t: "paid", i: ch.i, s: ch.s, b: ch.b, r: ch.r, rev: 0, prev: 0, via: c[0], legacy: 1 }); } });
    out.push({ name: "Organic & other", t: "organic", i: t.i - paid.i, s: t.s - paid.s, b: t.b - paid.b, r: t.r - paid.r, rev: t.rev, prev: t.prev, legacy: 1 });
    return out;
  }
  /* add up a list of days for the users filter: totals, per source, spend, and where a linked channel disagrees with AppsFlyer */
  function agg(days, f) {
    var o = z(), by = {}, disc = {}, n = 0, legacy = 0, spend = 0;
    f = f || PF.f;
    days.forEach(function (d) {
      spend += D.spend[d] || 0; if (!BYDAY[d]) return; n++;
      parts(d).forEach(function (p) {
        if (p.legacy) legacy = 1;
        if (f !== "all" && p.t !== f) return;
        add(o, p); add(by[p.name] || (by[p.name] = z()), p);
        if (p.af) { var q = disc[p.name] || (disc[p.name] = { via: p.via, af: z(), ch: z() }); add(q.af, p.af); add(q.ch, p); }
      });
    });
    if (!n) return null;
    function rate(a, b) { return b ? a / b * 100 : null; }
    /* the report's numbers for the same days (Databricks) */
    var x = { s: 0, b: 0, r: 0, b0: 0, n: 0 };
    days.forEach(function (d) { var q = DBX[d]; if (q && BYDAY[d]) { x.s += q.s; x.b += q.bx; x.r += q.rx; x.b0 += q.b0; x.n++; } });
    o.af = { s: o.s, b: o.b, r: o.r }; o.dbx = x;
    if (f === "all") ["s", "b", "r"].forEach(function (k) { if (dbOn(k)) o[k] = x[k]; });
    var q = f === "all" && dbOn("conv") ? x : o.af; /* the rates follow their own Databricks button, not the count cards' */
    o.days = n; o.legacy = legacy; o.by = by; o.disc = disc; o.spend = spend;
    o.conv = rate(q.b, o.i); o.reg = rate(q.s, o.i); o.act = rate(q.b, q.s); o.ful = rate(q.r, q.b); o.sact = rate(q.r, o.i);
    o.sactCard = rate(o.r, o.i); /* under First Ride: matches that card's own source */
    o.cac = f === "organic" ? null : o.r ? spend / o.r : null;
    o.roas = f === "organic" ? null : spend ? o.prev / spend : null;
    o.fare = o.b ? o.prev / o.b : null; /* average fare per passenger: potential revenue ÷ activation */
    return o;
  }

  /* ---------- date range for the scorecards and charts ---------- */
  function range() { return XDK.range(DAYS, PF); }
  function rlab(a, b) { return XDK.rlab(a, b); }

  /* ---------- scorecards ---------- */
  var kpi = XDK.kpi;
  /* a scorecard that can flip to Databricks: a small logo button in its corner; filled navy when it shows Databricks */
  function dkpi(k, html) {
    if (!DBDAYS.length) return html;
    var can = dbCan(), on = dbOn(k);
    return html.replace("<div class='kpi'", "<div class='kpi hasdb" + (on ? " dbx" : "") + "'").replace("<span>", "<button type='button' class='dbb' data-dbk='" + k + "' aria-pressed='" + on + "'" + (can ? "" : " disabled") +
      " title='" + (can ? (on ? "Databricks data. Click to show AppsFlyer data" : "Click to show Databricks data (the report)") : "Databricks has no media-source split: choose All users") + "'>" + DBI + "</button><span>");
  }
  function dbSwitch() {
    if (!DBDAYS.length) return "";
    var st = dbState(), can = dbCan();
    return "<div class='dk-f'><span>Databricks</span><button type='button' class='swt acq-dbm " + st + "' role='switch' aria-checked='" + (st !== "off") + "'" + (can ? " title='Sign-ups, Activation and First Ride from the Daily Performance Report (Databricks)'" : " disabled title='Databricks has no media-source split: choose All users'") + "><span class='trk'><i></i></span><span class='st'>" + (st === "on" ? "On" : st === "part" ? "Partial" : "Off") + "</span></button></div>";
  }
  function cards(R) {
    var a = agg(R.days), b = R.pdays.length ? agg(R.pdays) : null, f = PF.f, org = f === "organic";
    if (!a) return "<div class='empty'>No AF Acqui data in " + esc(rlab(R.a, R.b)) + ".</div>";
    function p(k) { return b ? b[k] : null; }
    return XDK.kpis([
      kpi("Installs", "n", a.i, p("i"), 0, "AppsFlyer installs"),
      dkpi("s", kpi("Sign-ups", "n", a.s, p("s"), 0, dbOn("s") ? DBLAB.s + ": new Passenger accounts created that day" : "AppsFlyer signup_completed")),
      dkpi("b", kpi("Activation", "n", a.b, p("b"), 0, dbOn("b") ? DBLAB.b + ", by sign-up day. The small figure is Day 0: first request on the sign-up day" : "AppsFlyer booking_created: first ride attempt", dbOn("b") ? N(a.dbx.b0) + " on day 0" : "")),
      dkpi("r", kpi("First Ride", "n", a.r, p("r"), 0, (dbOn("r") ? DBLAB.r + ", by sign-up day" : "AppsFlyer ride_completed") + ". The small figure is the Successful Activation Rate: First Ride ÷ Installs", a.sactCard == null ? "" : a.sactCard.toFixed(1) + "% of installs")),
      dkpi("conv", kpi("Install to Activation Conv.", "pc", a.conv, p("conv"), 0, dbOn("conv") ? "First booking request, ever (Databricks) ÷ Installs (AppsFlyer). The rates in the Comparison table follow this too" : "Activation (AppsFlyer booking_created) ÷ Installs"))
    ], 5) + XDK.kpis([
      org ? "" : kpi("Spend", "p2", a.spend, p("spend"), 0, "Ad spend across all ad channels"),
      org ? "" : kpi(f === "paid" ? "CAC" : "Blended CAC", "p2", a.cac, p("cac"), 1, "Ad spend ÷ First Rides"),
      kpi("Potential Revenue", "p2", a.prev, p("prev"), 0, "Revenue including booking attempts that weren't fulfilled"),
      org ? "" : kpi(f === "paid" ? "ROAS" : "Blended ROAS", "x2", a.roas, p("roas"), 0, "Potential Revenue ÷ ad spend"),
      kpi("Average fare per passenger", "p2", a.fare, p("fare"), 0, "Potential Revenue ÷ Activation")
    ], 5);
  }

  /* ---------- charts ---------- */
  /* biggest first; past n, or below `min` of the total, sources fold into Other */
  function top(by, key, n, min) {
    var l = Object.keys(by).map(function (k) { return { name: k, v: by[k][key] || 0 }; }).filter(function (x) { return x.v > 0; }).sort(function (x, y) { return y.v - x.v; });
    var sum = l.reduce(function (s, x) { return s + x.v; }, 0), keep = [], rest = [];
    l.forEach(function (x, i) { (i < n - 1 && (!min || x.v / sum >= min) ? keep : rest).push(x); });
    if (rest.length === 1 && keep.length < n) keep.push(rest.pop());
    if (rest.length) keep.push({ name: "Other", v: rest.reduce(function (s, x) { return s + x.v; }, 0), other: rest.length, items: rest });
    return keep;
  }
  function col(name) { return name === "Other" ? OTHER : COLOR[name] || OTHER; }
  var OCHEV = "<svg class='chev' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m6 9 6 6 6-6'/></svg>";
  /* yesterday in Manila: the last full day any feed could have */
  function yday() { return XDK.addD(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), -1); }
  function lagDays() { var l = DAYS[DAYS.length - 1]; if (!l) return 0; var n = 0, d = l; while (d < yday() && n < 400) { d = XDK.addD(d, 1); n++; } return n; }
  /* small print under the media-source charts: where the numbers come from and how far the import reaches */
  function afFoot(a, k) {
    if (!a) return "";
    var last = AFLAST, lag = last ? (function () { var n = 0, d = last; while (d < yday() && n < 400) { d = XDK.addD(d, 1); n++; } return n; })() : 0, via = {}, R = range(), l = [];
    Object.keys(a.by).forEach(function (n) { R.days.forEach(function (d) { if (BYDAY[d]) parts(d).forEach(function (p) { if (p.name === n && p.via) via[CHN[p.via]] = 1; }); }); });
    l.push("From your AppsFlyer import (AF Acqui), up to " + XDK.dlab(last, 1) + (lag > 1 ? ", " + lag + " days behind" : "") + ".");
    if (Object.keys(via).length) l.push(Object.keys(via).join(" and ") + " use" + (Object.keys(via).length > 1 ? "" : "s") + " the channel tab's numbers (gear icon).");
    if (a.legacy) l.push("Days without a media source (older imports, or days filled from the report) show as Organic & other: the total minus the channel tabs.");
    if (k === "prev" || k === "rev") {
      var have = R.days.filter(function (d) { return (BYDAY[d] || []).some(function (r) { return r[k]; }); }).length, all = R.days.filter(function (d) { return BYDAY[d]; }).length;
      if (have < all) l.push((all - have) + " of " + all + " days have no " + (k === "rev" ? "Revenue" : "Potential Revenue") + " in the import and count as ₱0.");
    }
    if (dbOn(k)) l.push("Databricks is on for this metric above, but it has no media-source split, so this chart stays on AppsFlyer.");
    return "<p class='acq-ft'>" + esc(l.join(" ")) + "</p>";
  }
  function pie(a) {
    var lab = PIEM.filter(function (m) { return m[0] === PF.pm; })[0][1];
    var h = "<div class='chart-card acq-pie'><div class='chart-head'><h3>" + esc(lab) + " by media source</h3>" + XDK.seg("acq-pm", PIEM, PF.pm) + "</div>";
    var l = a ? top(a.by, PF.pm, 7, 0.02) : [], sum = l.reduce(function (s, x) { return s + x.v; }, 0);
    if (!sum) return h + "<div class='empty'>Nothing to show for this range.</div></div>";
    var R = 74, C = 80, ang = -Math.PI / 2, svg = "<svg viewBox='0 0 160 160' class='acq-pies' role='img' aria-label='" + esc(lab) + " by media source'>";
    l.forEach(function (x) {
      var f = x.v / sum, t = esc(x.name + ": " + N(x.v) + " (" + (f * 100).toFixed(1) + "%)");
      if (f >= 0.9999) { svg += "<circle cx='" + C + "' cy='" + C + "' r='" + R + "' fill='" + col(x.name) + "'><title>" + t + "</title></circle>"; return; }
      var e = ang + f * 2 * Math.PI, big = f > 0.5 ? 1 : 0;
      svg += "<path d='M" + C + " " + C + "L" + (C + R * Math.cos(ang)).toFixed(2) + " " + (C + R * Math.sin(ang)).toFixed(2) + "A" + R + " " + R + " 0 " + big + " 1 " + (C + R * Math.cos(e)).toFixed(2) + " " + (C + R * Math.sin(e)).toFixed(2) + "Z' fill='" + col(x.name) + "'><title>" + t + "</title></path>";
      ang = e;
    });
    svg += "</svg>";
    var lg = "<ul class='acq-lg'>" + l.map(function (x) {
      if (!x.other) return "<li><i style='background:" + col(x.name) + "'></i><span title='" + esc(x.name) + "'>" + esc(x.name) + "</span><b>" + N(x.v) + "</b><small>" + (x.v / sum * 100).toFixed(1) + "%</small></li>";
      return "<li class='acq-oth'><button type='button' id='acq-oth' aria-expanded='" + !!PF.otho + "' title='Show the media sources inside Other'><i style='background:" + OTHER + "'></i><span>Other <small>(" + x.other + " sources)</small>" + OCHEV + "</span><b>" + N(x.v) + "</b><small>" + (x.v / sum * 100).toFixed(1) + "%</small></button>" +
        (PF.otho ? "<ul class='acq-ol'>" + x.items.map(function (y) { return "<li><span title='" + esc(y.name) + "'>" + esc(y.name) + "</span><b>" + N(y.v) + "</b><small>" + (y.v / sum * 100).toFixed(1) + "%</small></li>"; }).join("") + "</ul>" : "") + "</li>";
    }).join("") + "</ul>";
    return h + "<div class='acq-pw'>" + svg + lg + "</div>" + afFoot(a, PF.pm) + "</div>";
  }
  function bars(a) {
    var opts = [["rev", "Revenue"], ["prev", "Potential Revenue"]], both = D.hasRev && D.hasPot, k = both ? PF.bm || "prev" : D.hasRev ? "rev" : "prev";
    var h = "<div class='chart-card acq-bar'><div class='chart-head'><h3>" + (k === "rev" ? "Revenue" : "Potential Revenue") + " by media source</h3>" + (both ? XDK.seg("acq-bm", opts, k) : "") + "</div>";
    var l = a ? top(a.by, k, 10) : [], mx = l.length ? Math.max.apply(null, l.map(function (x) { return x.v; })) : 0;
    if (!mx) return h + "<div class='empty'>" + (D[k === "rev" ? "hasRev" : "hasPot"] ? "No " + (k === "rev" ? "revenue" : "potential revenue") + " in this range." : "AF Acqui has no " + (k === "rev" ? "Revenue" : "Potential Revenue") + " column yet. Import an AppsFlyer export that includes it.") + "</div></div>";
    return h + "<div class='acq-bars' role='img' aria-label='Media sources by " + (k === "rev" ? "revenue" : "potential revenue") + ", highest first'>" + l.map(function (x) {
      return "<div class='acq-bc' title='" + esc(x.name + ": " + fv("p2", x.v) + (x.items ? "\n" + x.items.map(function (y) { return y.name + ": " + fv("p2", y.v); }).join("\n") : "")) + "'><small>" + money(x.v) + "</small><div class='acq-bt'><i style='height:" + Math.max(1.5, x.v / mx * 100).toFixed(1) + "%;background:" + col(x.name) + "'></i></div><span>" + esc(x.name) + "</span></div>";
    }).join("") + "</div>" + afFoot(a, k) + "</div>";
  }
  /* daily totals: one line, or the top 3 media sources of the range plus everything else as Other */
  var DM = [["i", "Installs"], ["s", "Sign-ups"], ["b", "Activation"], ["r", "First Ride"]], DMC = { i: 0, s: 1, b: 2, r: 3 };
  function dmName(k) { return DM.filter(function (m) { return m[0] === k; })[0][1]; }
  /* the daily chart sits in the scorecard card: pick one or more metrics, or one metric split into its top 3 media sources */
  function dailyCard() {
    var ms = PF.dms, top3 = PF.db === "top";
    var t = top3 ? "Daily " + dmName(ms[0]).toLowerCase() + " by media source" : "Daily " + ms.map(function (k) { return dmName(k).toLowerCase(); }).join(", ").replace(/, ([^,]*)$/, " and $1");
    return "<div class='dk-daily'><div class='dk-dh'><h3>" + esc(t) + "</h3><div>" + (top3 ? XDK.seg("acq-dm1", DM, ms[0]) : XDK.multi("acq-dms", DM, ms, (function () { var pal = dark() ? PAL.d : PAL.l, o = {}; DM.forEach(function (m) { o[m[0]] = pal[DMC[m[0]]]; }); return o; })())) + XDK.seg("acq-db", [["tot", "Totals"], ["top", "Top 3 media sources"]], PF.db) + "</div></div><div id='acq-dl'></div></div>";
  }
  function dailyDraw() {
    var el = $("#acq-dl"); if (!el || !D) return;
    var R = range(); if (!R) return;
    var k = PF.dms[0], f = PF.f, days = R.days, pal = dark() ? PAL.d : PAL.l;
    function per(m) { return days.map(function (d) { var o = {}; if (BYDAY[d]) parts(d).forEach(function (p) { if (f === "all" || p.t === f) o[p.name] = (o[p.name] || 0) + p[m]; }); return BYDAY[d] ? o : null; }); }
    function total(o) { return o ? Object.keys(o).reduce(function (s, n) { return s + o[n]; }, 0) : null; }
    var series;
    if (PF.db === "top") {
      per = per(k);
      var tot = {}; per.forEach(function (o) { if (o) Object.keys(o).forEach(function (n) { tot[n] = (tot[n] || 0) + o[n]; }); });
      var names = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }), t3 = names.slice(0, 3), rest = names.length > 3;
      series = t3.map(function (n) { return { name: n, color: col(n), vals: per.map(function (o) { return o ? o[n] || 0 : null; }) }; });
      if (rest) series.push({ name: "Other", color: OTHER, vals: per.map(function (o) { return o ? Object.keys(o).filter(function (n) { return t3.indexOf(n) < 0; }).reduce(function (s, n) { return s + o[n]; }, 0) : null; }) });
    } else series = DM.filter(function (m) { return PF.dms.indexOf(m[0]) > -1; }).map(function (m) {
      var k = m[0], X = { s: "s", b: "bx", r: "rx" }[k];
      if (dbOn(k)) return { name: m[1] + " (Databricks)", color: pal[DMC[k]], vals: days.map(function (d) { return BYDAY[d] ? (DBX[d] ? DBX[d][X] : null) : null; }) };
      return { name: m[1], color: pal[DMC[k]], vals: per(k).map(total) };
    });
    XDK.line(el, { labels: days, xl: function (d) { return XDK.dlab(d); }, tl: function (d) { return XDK.plabel(d, "day"); }, series: series, nolegend: PF.db !== "top", height: 220, fmt: function (v) { return N(v); }, label: "Daily acquisition" });
  }

  /* ---------- the comparison table: day, week or month ---------- */
  var VIEWS = [["day", "DoD"], ["week", "WoW"], ["month", "MoM"]];
  function table() {
    var v = PF.cv, ks = {}; DAYS.forEach(function (d) { ks[XDK.pkey(d, v)] = 1; }); ks = Object.keys(ks).sort();
    var sel = PF["ck_" + v], cur = ks.indexOf(sel) > -1 ? sel : ks[ks.length - 1], prv = XDK.prev(cur, v), a = agg(XDK.pdays(cur, v)), b = agg(XDK.pdays(prv, v)), f = PF.f;
    var dd = {}; DAYS.forEach(function (d) { dd[d] = 1; });
    function partOf(k) { if (v === "day") return ""; var all = XDK.pdays(k, v), n = all.filter(function (d) { return dd[d]; }).length; return n < all.length ? n + " of " + all.length + " days" : ""; }
    var tk = function (k) { return "acq|" + (v === "week" ? "" : v + "|") + f + "|" + k; }, pa = partOf(cur), pb = b ? partOf(prv) : "";
    function row(k, label, u, info, x) { return Object.assign({ k: k, label: label, u: u, cur: a ? a[k] : null, prev: b ? b[k] : null, info: info }, x || {}); }
    var unit = { day: "Day", week: "Week", month: "Month" }[v];
    var h = "<div class='card'><h2>Comparison<span class='mu'>" + (f === "all" ? "all users" : f + " media sources") + "</span></h2><div class='dk-bar'><div class='dk-f'><span>Compare</span>" + XDK.seg("acq-cv", VIEWS, v) + "</div><div class='dk-f'><span>" + unit + "</span>" + XDK.picker("acq-pp", v, ks, cur, partOf) + "</div>" + dbSwitch() + "</div>";
    h += XDK.table({
      id: "acq-t", view: v, curNote: XDK.plabel(cur, v) + (pa ? " · " + pa : ""), prevNote: XDK.plabel(prv, v) + (b ? (pb ? " · " + pb : "") : " · no data"),
      rows: [
        row("i", "Installs", "n", "AppsFlyer installs."),
        row("s", "Sign-ups" + (dbOn("s") ? " · Databricks" : ""), "n", dbOn("s") ? DBLAB.s + "." : "Unique users with signup_completed (AppsFlyer)."),
        row("b", "Activation" + (dbOn("b") ? " · Databricks" : ""), "n", dbOn("b") ? DBLAB.b + ", by sign-up day." : "Unique users with booking_created (AppsFlyer): their first ride attempt."),
        row("r", "First Ride" + (dbOn("r") ? " · Databricks" : ""), "n", dbOn("r") ? DBLAB.r + ", by sign-up day." : "Unique users with ride_completed (AppsFlyer)."),
        row("conv", "Install to Activation Conversion Rate" + (dbOn("conv") ? " · Databricks" : ""), "pc", dbOn("conv") ? "First booking request, ever (Databricks) ÷ Installs (AppsFlyer)." : "Activation (booking_created) ÷ Installs."),
        row("reg", "Registration Rate" + (dbOn("conv") ? " · Databricks" : ""), "pc", dbOn("conv") ? "Completed sign-ups (Databricks) ÷ Installs (AppsFlyer)." : "Install to registration: Sign-ups ÷ Installs.", { sub: 1 }),
        row("act", "Activation Rate" + (dbOn("conv") ? " · Databricks" : ""), "pc", dbOn("conv") ? "First booking request, ever ÷ Completed sign-ups (both Databricks)." : "Sign-up to first ride attempt: Activation (booking_created) ÷ Sign-ups.", { sub: 1 }),
        row("ful", "Fulfilment Rate" + (dbOn("conv") ? " · Databricks" : ""), "pc", dbOn("conv") ? "First completed trip, ever ÷ First booking request, ever (both Databricks)." : "First Ride (ride_completed) ÷ Activation (booking_created).", { sub: 1 }),
        row("sact", "Successful Activation Rate" + (dbOn("conv") ? " · Databricks" : ""), "pc", dbOn("conv") ? "First completed trip, ever (Databricks) ÷ Installs (AppsFlyer)." : "Install to completed ride: First Ride (ride_completed) ÷ Installs.", { sub: 1 })
      ].concat(f === "organic" ? [] : [
        row("spend", "Spend", "p2", "Ad spend across all ad channels (Google Ads, Meta Ads, TikTok Ads, Pokkt)."),
        row("cac", f === "paid" ? "CAC" : "Blended CAC", "p2", (f === "paid" ? "Ad spend across all ad channels ÷ First Rides from paid media sources." : "Ad spend across all ad channels ÷ all First Rides, organic included."), { lo: 1 })
      ]).concat([row("prev", "Potential Revenue", "p2", "AppsFlyer revenue including booking attempts that weren't fulfilled.")])
        .concat(f === "organic" ? [] : [row("roas", f === "paid" ? "ROAS" : "Blended ROAS", "x2", "Potential Revenue ÷ ad spend across all ad channels.")])
        .concat([row("fare", "Average fare per passenger", "p2", "Potential Revenue ÷ Activation (booking_created).")]),
      tkey: tk, skey: function (k) { return tk(k) + "|" + cur; }, onChange: draw
    });
    if (pa) h += "<ul class='dk-notes'><li>This " + unit.toLowerCase() + " has AF Acqui data for " + pa + ", so it isn't complete yet; the change compares it with the full " + unit.toLowerCase() + " before.</li></ul>";
    return h + "</div>";
  }


  /* ---------- Activation & retention (Databricks: the report's Acquisition tab, by sign-up day) ---------- */
  var RM = [["b0", "Day 0 request"], ["bx", "Request rate, ever"], ["rx", "Completed rate, ever"], ["d1", "D1 retention"], ["d7", "D7 retention"]];
  var RMI = {
    b0: "First booking request on the sign-up day (Day 0) ÷ sign-ups.",
    bx: "First booking request at any time so far ÷ sign-ups. Recent sign-up days have had less time, so they read lower.",
    rx: "First completed trip at any time so far ÷ sign-ups. Recent sign-up days have had less time, so they read lower.",
    d1: "Placed a booking request the day after signing up ÷ sign-ups. Only sign-up days whose day 1 has passed.",
    d7: "Placed a booking request on day 7 after signing up (that day only) ÷ sign-ups. Only sign-up days whose day 7 has passed."
  };
  var RCOL = { l: { b0: "#257de0", bx: "#f47230", rx: "#00b894", d1: "#6a4ce2", d7: "#ee7fac" }, d: { b0: "#338ced", bx: "#e76624", rx: "#00a888", d1: "#9887ef", d7: "#e24d8b" } };
  function rrange() { return XDK.range(DBDAYS, PF.ret); }
  function ragg(days) {
    var o = { s: 0, b0: 0, bx: 0, rx: 0, d1: 0, d7: 0, s1: 0, s7: 0, n: 0, q1: 0, q7: 0 };
    days.forEach(function (d) {
      var q = DBX[d]; if (!q) return; o.n++; o.s += q.s; o.b0 += q.b0; o.bx += q.bx; o.rx += q.rx;
      if (q.d1 != null) { o.d1 += q.d1; o.s1 += q.s; } else o.q1++;
      if (q.d7 != null) { o.d7 += q.d7; o.s7 += q.s; } else o.q7++;
    });
    if (!o.n) return null;
    function r(a, b) { return b ? a / b * 100 : null; }
    o.pb0 = r(o.b0, o.s); o.pbx = r(o.bx, o.s); o.prx = r(o.rx, o.s); o.pd1 = r(o.d1, o.s1); o.pd7 = r(o.d7, o.s7);
    if (!o.s1) o.d1 = null; if (!o.s7) o.d7 = null;
    return o;
  }
  /* rate targets are the same whatever the view (Day, Week or Month); set them in the table */
  function rtgt(k) { var v = XDK.tget("ret|p" + k); return v == null || v === "" || isNaN(+v) ? null : +v; }
  function pct(v) { return v == null ? "—" : (+v.toFixed(2)) + "%"; }
  function rcard(k, a, b) {
    var lab = RM.filter(function (m) { return m[0] === k; })[0][1], v = a["p" + k], t = rtgt(k), base = k === "d1" ? a.s1 : k === "d7" ? a.s7 : a.s;
    var h = kpi(lab, "pc", v, b ? b["p" + k] : null, 0, RMI[k]);
    var foot = "<small class='rt-n'>" + (a[k] == null ? "Pending: the window isn't complete yet" : N(a[k]) + " of " + N(base) + " sign-ups") + "</small>" +
      (t == null ? "<small class='rt-t none'>No target yet: set one in the table below</small>" :
        "<small class='rt-t " + (v == null ? "" : v >= t ? "ok" : "no") + "'>Target " + pct(t) + (v == null ? "" : v >= t ? " · met" : " · " + (+(t - v).toFixed(2)) + " pts below") + "</small>");
    return h.replace(/<\/div>$/, foot + "</div>").replace("<div class='kpi'", "<div class='kpi rtk" + (t != null && v != null ? (v >= t ? " tg-ok" : " tg-no") : "") + "'");
  }
  function retCard() {
    if (!DBDAYS.length) return "";
    var R = rrange(); if (!R) return "";
    var a = ragg(R.days), b = R.pdays.length ? ragg(R.pdays) : null;
    var h = "<div class='card acq-ret'><h2>Activation &amp; Retention <span class='acq-src'>" + DBI + "Databricks</span></h2>" +
      XDK.rangeBar("ret", PF.ret, R, "");
    if (!a) return h + "<div class='empty'>No report rows in " + esc(rlab(R.a, R.b)) + ".</div></div>";
    h += XDK.kpis(RM.map(function (m) { return rcard(m[0], a, b); }), 5);
    var pal = dark() ? RCOL.d : RCOL.l, cols = {}; RM.forEach(function (m) { cols[m[0]] = pal[m[0]]; });
    h += "<div class='dk-daily'><div class='dk-dh'><h3>Daily rates by sign-up day</h3><div>" + XDK.multi("ret-ms", RM, PF.rms, cols) + "</div></div><div id='ret-dl'></div>" +
      "<p class='acq-ft'>Dashed lines are targets. D1 and D7 leave out the latest sign-up days until their window has passed.</p></div>";
    return h + retTable() + "</div>";
  }
  function retDraw() {
    var el = $("#ret-dl"); if (!el) return;
    var R = rrange(); if (!R) return;
    var pal = dark() ? RCOL.d : RCOL.l, series = [];
    RM.forEach(function (m) {
      var k = m[0]; if (PF.rms.indexOf(k) < 0) return;
      series.push({ name: m[1], color: pal[k], vals: R.days.map(function (d) { var q = DBX[d]; return q && q.s && q[k] != null ? q[k] / q.s * 100 : null; }) });
      var t = rtgt(k); if (t != null) series.push({ name: m[1] + " target", color: pal[k], dash: 1, vals: R.days.map(function () { return t; }) });
    });
    XDK.line(el, { labels: R.days, xl: function (d) { return XDK.dlab(d); }, tl: function (d) { return "Signed up " + XDK.plabel(d, "day"); }, series: series, height: 220, nolegend: 1,
      fmt: function (v) { return v.toFixed(2) + "%"; }, yfmt: function (v) { return (+v.toFixed(1)) + "%"; }, label: "Daily activation and retention rates" });
  }
  function retTable() {
    var v = PF.rcv, ks = {}; DBDAYS.forEach(function (d) { ks[XDK.pkey(d, v)] = 1; }); ks = Object.keys(ks).sort();
    var dd = {}; DBDAYS.forEach(function (d) { dd[d] = 1; });
    var full = ks.filter(function (k) { return XDK.pdays(k, v).every(function (d) { return dd[d]; }); }); /* opens on the latest complete period */
    var sel = PF["rck_" + v], cur = ks.indexOf(sel) > -1 ? sel : full.length ? full[full.length - 1] : ks[ks.length - 1], prv = XDK.prev(cur, v), a = ragg(XDK.pdays(cur, v)), b = ragg(XDK.pdays(prv, v));
    function partOf(k) { if (v === "day") return ""; var all = XDK.pdays(k, v), n = all.filter(function (d) { return dd[d]; }).length; return n < all.length ? n + " of " + all.length + " days" : ""; }
    function row(k, label, u, info, x) { return Object.assign({ k: k, label: label, u: u, cur: a ? a[k] : null, prev: b ? b[k] : null, info: info }, x || {}); }
    var pa = partOf(cur), pb = b ? partOf(prv) : "", unit = { day: "Day", week: "Week", month: "Month" }[v];
    var h = "<h3 class='acq-rh'>Comparison</h3><div class='dk-bar'><div class='dk-f'><span>Compare</span>" + XDK.seg("ret-cv", VIEWS, v) + "</div><div class='dk-f'><span>" + unit + "</span>" + XDK.picker("ret-pp", v, ks, cur, partOf) + "</div></div>";
    h += XDK.table({
      id: "ret-t", view: v, curNote: XDK.plabel(cur, v) + (pa ? " · " + pa : ""), prevNote: XDK.plabel(prv, v) + (b ? (pb ? " · " + pb : "") : " · no data"),
      rows: [
        row("s", "Completed sign-ups", "n", "New Passenger accounts created (Databricks)."),
        row("b0", "First request same day (Day 0)", "n", "Sign-ups who placed their first booking request on the sign-up day."),
        row("pb0", "Day 0 request rate", "pc", RMI.b0, { sub: 1 }),
        row("bx", "First booking request, ever", "n", "Sign-ups who have placed a booking request at any time so far."),
        row("pbx", "Request rate, ever", "pc", RMI.bx, { sub: 1 }),
        row("rx", "First completed trip, ever", "n", "Sign-ups who have completed a trip at any time so far."),
        row("prx", "Completed rate, ever", "pc", RMI.rx, { sub: 1 }),
        row("d1", "Retained D1", "n", "Sign-ups who placed a booking request the next day."),
        row("pd1", "D1 retention", "pc", RMI.d1, { sub: 1 }),
        row("d7", "Retained D7", "n", "Sign-ups who placed a booking request on day 7."),
        row("pd7", "D7 retention", "pc", RMI.d7, { sub: 1 })
      ],
      tkey: function (k) { return /^p/.test(k) ? "ret|" + k : "ret|" + v + "|" + k; }, skey: function (k) { return "ret|" + v + "|" + k + "|" + cur; }, onChange: draw
    });
    var nb = [];
    if (pa) nb.push("This " + unit.toLowerCase() + " has report data for " + pa + ", so it isn't complete yet.");
    if (a && (a.q1 || a.q7)) nb.push("Pending in this " + unit.toLowerCase() + ": " + (a.q1 ? a.q1 + " sign-up day" + (a.q1 > 1 ? "s" : "") + " for D1" : "") + (a.q1 && a.q7 ? ", " : "") + (a.q7 ? a.q7 + " for D7" : "") + ". Their rates use only the days whose window has passed.");
    nb.push("Rate targets (the % rows) apply to every view and show on the scorecards and chart; count targets are set per Day, Week or Month. Saved in this browser.");
    return h + "<ul class='dk-notes'>" + nb.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
  }

  /* ---------- cohorts (AF Cohort): users who booked / completed a ride N days after installing ---------- */
  var CM = [["booking", "Booking attempts"], ["ride", "Rides completed"], ["both", "Overlay"]], CS = [["pc", "% of installs"], ["n", "Users"]];
  /* cohorts for the media source filter: "" = every media source added together, else that source only */
  function cohSources() {
    var t = {}; (D.coh || []).forEach(function (r) { if (r.src && r.ev === "booking") t[r.src] = (t[r.src] || 0) + (r.inst || 0); else if (r.src && !(r.src in t)) t[r.src] = 0; });
    return Object.keys(t).sort(function (a, b) { return t[b] - t[a] || (a < b ? -1 : 1); });
  }
  function cohorts() {
    var C = { booking: {}, ride: {} }, last = { booking: "", ride: "" }, sel = PF.csrc || "";
    (D.coh || []).forEach(function (r) {
      if (r.day > last[r.ev]) last[r.ev] = r.day; /* how far each event's data reaches, whatever the filter */
      if (sel && r.src !== sel) return;
      var o = C[r.ev][r.day] || (C[r.ev][r.day] = { day: r.day, inst: 0, d: [] });
      o.inst += r.inst || 0;
      r.d.forEach(function (v, n) { if (v != null) o.d[n] = (o.d[n] || 0) + v; else if (o.d[n] === undefined) o.d[n] = null; });
    });
    return { C: C, last: last };
  }
  function ready(day, n, last) { return last && XDK.addD(day, n) <= last; } /* day N of this cohort has happened */
  /* two cards: the cohort table first, then the cohort curve; both follow the Event, Show and Media source filters */
  function cohortCard() {
    var srcs = cohSources(), sel = PF.csrc && srcs.indexOf(PF.csrc) > -1 ? PF.csrc : "";
    if (PF.csrc && !sel) PF.csrc = "";
    var opts = [["", "All media sources"]].concat(srcs.map(function (x) { return [x, x]; })), who = sel || "all media sources";
    var h = "<div class='card acq-coh'><h2>Cohorts<span class='mu'>unique users N days after install · " + esc(who) + "</span></h2><div class='dk-bar'><div class='dk-f'><span>Event</span>" + XDK.seg("acq-cm", CM, PF.cm) + "</div><div class='dk-f'><span>Show</span>" + XDK.multi("acq-cs", CS, PF.css) + "</div>" +
      (srcs.length ? "<div class='dk-f'><span>Media source</span>" + XDK.dd("acq-csrc", opts, sel) + "</div>" : "") + "</div>";
    if (!(D.coh || []).length) return h + "<div class='empty'>No rows in AF Cohort yet. Import an AppsFlyer cohort export (Unique users N days on-period, booking_created or ride_completed) with Import CSV.</div></div>";
    return h + "<div class='wrap acq-ct' id='acq-ctb'></div></div>" +
      "<div class='card acq-coh'><h2>Cohort curve<span class='mu'>" + (PF.css.indexOf("pc") > -1 ? "% of installs" : "users per cohort") + " by day after install · " + esc(who) + (PF.css.length > 1 ? " · users on hover" : "") + "</span></h2><div id='acq-cl'></div><div id='acq-cn'></div></div>";
  }
  function cohortDraw() {
    var el = $("#acq-cl"); if (!el || !D || !(D.coh || []).length) return;
    var R = range(), K = cohorts(), C = K.C, evs = PF.cm === "both" ? ["booking", "ride"] : [PF.cm], pc = PF.css.indexOf("pc") > -1, us = PF.css.indexOf("n") > -1; /* pc and us can both be on */
    var dset = {}; evs.forEach(function (e) { Object.keys(C[e]).forEach(function (d) { if (!R || (d >= R.a && d <= R.b)) dset[d] = 1; }); });
    var dates = Object.keys(dset).sort().reverse(), N0 = 0;
    evs.forEach(function (e) { dates.forEach(function (d) { var r = C[e][d]; if (r) for (var m = 0; m < r.d.length; m++) if (ready(d, m, K.last[e])) N0 = Math.max(N0, m + 1); }); }); /* only days some cohort has reached */
    if (!dates.length) { el.innerHTML = "<div class='empty'>Nothing to plot.</div>"; $("#acq-ctb").innerHTML = "<div class='empty'>No cohorts in " + esc(R ? rlab(R.a, R.b) : "this range") + (PF.csrc ? " for " + esc(PF.csrc) : "") + ".</div>"; $("#acq-cn").innerHTML = ""; return; }
    var NAME = { booking: "Booking attempts", ride: "Rides completed" }, COL = { booking: dark() ? PAL.d[0] : PAL.l[0], ride: dark() ? PAL.d[1] : PAL.l[1] };
    var labels = []; for (var n = 0; n < N0; n++) labels.push(n);
    /* the curve: for each day N, users ÷ installs over the cohorts that have reached day N */
    var series = evs.map(function (e) {
      var P = [], U = [];
      labels.forEach(function (n) {
        var u = 0, ins = 0, any = 0, k = 0; dates.forEach(function (d) { var r = C[e][d]; if (r && r.d[n] != null && ready(d, n, K.last[e])) { u += r.d[n]; ins += r.inst; any = 1; k++; } });
        P.push(any && ins ? u / ins * 100 : null); U.push(any ? u / k : null);
      });
      /* both on: the line is the % (one axis), the hover adds the users */
      return { name: NAME[e], color: COL[e], vals: pc ? P : U, tips: pc && us ? P.map(function (v, i) { return v == null ? null : v.toFixed(2) + "% · " + U[i].toFixed(1) + " users per cohort"; }) : null };
    });
    XDK.line(el, { labels: labels, xl: function (n) { return "Day " + n; }, tl: function (n) { return "Day " + n + " after install"; }, series: series, height: 220,
      fmt: function (v) { return pc ? v.toFixed(2) + "%" : v.toFixed(1) + " users per cohort"; }, yfmt: function (v) { return pc ? (+v.toFixed(2)) + "%" : N(v); }, label: "Cohort curve" });
    /* overlay: how closely the cohorts' booking and ride rates move together (days every cohort has reached) */
    var note = "";
    if (PF.cm === "both") {
      var both = dates.filter(function (d) { return C.booking[d] && C.ride[d] && C.booking[d].inst; }), k = Infinity;
      both.forEach(function (d) { var m = 0; while (m < N0 && ready(d, m, K.last.booking) && ready(d, m, K.last.ride)) m++; k = Math.min(k, m); });
      if (both.length >= 3 && k >= 1 && k < Infinity) {
        var xs = both.map(function (d) { var s = 0; for (var i = 0; i < k; i++) s += C.booking[d].d[i] || 0; return s / C.booking[d].inst * 100; });
        var ys = both.map(function (d) { var s = 0; for (var i = 0; i < k; i++) s += C.ride[d].d[i] || 0; return s / C.booking[d].inst * 100; });
        var mx = xs.reduce(function (a, b) { return a + b; }, 0) / xs.length, my = ys.reduce(function (a, b) { return a + b; }, 0) / ys.length, sxy = 0, sxx = 0, syy = 0;
        xs.forEach(function (x0, i) { sxy += (x0 - mx) * (ys[i] - my); sxx += (x0 - mx) * (x0 - mx); syy += (ys[i] - my) * (ys[i] - my); });
        var r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : null, sumB = xs.reduce(function (a, b) { return a + b; }, 0), sumR = ys.reduce(function (a, b) { return a + b; }, 0);
        note = "<p class='acq-cr'>" + (r == null ? "Not enough variation to measure the correlation." : "Correlation between cohorts' booking and ride rates (" + (k > 1 ? "days 0–" + (k - 1) : "day 0") + "): <b>r = " + r.toFixed(2) + "</b> across " + both.length + " cohorts, " + (Math.abs(r) >= 0.7 ? "strong" : Math.abs(r) >= 0.4 ? "moderate" : "weak") + (r >= 0 ? "" : " and negative") + ".") +
          (sumB ? " On average " + (sumR / sumB * 100).toFixed(1) + "% of booking attempts in those days ended in a completed ride." : "") + "</p>";
      } else note = "<p class='acq-cr'>Import both booking_created and ride_completed cohorts for at least 3 install dates to see how they correlate.</p>";
    }
    $("#acq-cn").innerHTML = note;
    /* the table: one row per install date, darker cells = more users */
    var mxv = 0; dates.forEach(function (d) { evs.forEach(function (e) { var r = C[e][d]; if (r) r.d.forEach(function (v, n) { if (v != null && ready(d, n, K.last[e])) mxv = Math.max(mxv, pc ? (r.inst ? v / r.inst : 0) : v); }); }); });
    function cell(e, d, n) {
      var r = C[e][d]; if (!r || r.d[n] == null || !ready(d, n, K.last[e])) return null;
      var v = pc ? (r.inst ? r.d[n] / r.inst : 0) : r.d[n]; return { v: v, t: mxv ? v / mxv : 0, s: pc ? (v * 100).toFixed(1) + "%" + (us ? " <span class='acq-cu'>" + N(r.d[n]) + "</span>" : "") : N(v) };
    }
    var dk = dark(), th = "<tr><th>Install date</th><th class='n'>Installs</th>" + labels.map(function (n) { return "<th class='n'>Day " + n + "</th>"; }).join("") + "</tr>";
    var body = dates.map(function (d) {
      var ins = (C[evs[0]][d] || C.booking[d] || C.ride[d] || {}).inst;
      return "<tr><td>" + XDK.dlab(d, 1) + "</td><td class='n'>" + N(ins) + "</td>" + labels.map(function (n) {
        var a = cell(evs[0], d, n), b = evs[1] ? cell(evs[1], d, n) : null;
        if (!a && !b) return "<td class='n acq-cx'></td>";
        var t = a ? a.t : 0, bg = "color-mix(in srgb," + (dk ? PAL.d[0] : PAL.l[0]) + " " + Math.round(8 + t * 72) + "%,var(--card))", fg = t > 0.55 ? (dk ? "#03182a" : "#fff") : "var(--ink)";
        return "<td class='n acq-cc' style='background:" + bg + ";color:" + fg + "'>" + (a ? a.s : "–") + (b ? "<small>" + b.s + "</small>" : "") + "</td>";
      }).join("") + "</tr>";
    }).join("");
    $("#acq-ctb").innerHTML = "<table class='acq-cht'>" + th + body + "</table>" + (PF.cm === "both" ? "<p class='acq-cr'>Each cell: booking attempts, with rides completed underneath. Shading follows booking attempts.</p>" : "") +
      (pc && us ? "<p class='acq-cr'>Each cell shows the % of installs, then the number of users.</p>" : "") +
      "<p class='acq-cr'>Blank cells haven't happened yet. Install dates follow the Dates filter above.</p>";
  }

  /* filters: picking the value that's already on does nothing; anything else redraws without replaying the page's animations */
  function pickTo(key, after) { return function (x) { if (PF[key] === x) return; PF[key] = x; if (after) after(x); savePF(); draw(); }; }
  XDK.onPick("acq-pp", function (x) { if (PF["ck_" + PF.cv] === x) return; PF["ck_" + PF.cv] = x; savePF(); draw(); });
  XDK.onPick("acq-cv", pickTo("cv"));
  XDK.onPick("acq-f", pickTo("f"));
  XDK.onPick("acq-pm", pickTo("pm"));
  XDK.onPick("acq-bm", pickTo("bm"));
  XDK.onPick("ret-ms", function (x) { PF.rms = XDK.toggle(PF.rms, x); savePF(); draw(); });
  XDK.onPick("ret-cv", pickTo("rcv"));
  XDK.onPick("ret-pp", function (x) { if (PF["rck_" + PF.rcv] === x) return; PF["rck_" + PF.rcv] = x; savePF(); draw(); });
  XDK.onPick("acq-dms", function (x) { PF.dms = XDK.toggle(PF.dms, x); savePF(); draw(); });
  XDK.onPick("acq-dm1", function (x) { if (PF.dms[0] === x) return; PF.dms = [x]; savePF(); draw(); });
  XDK.onPick("acq-db", pickTo("db"));
  XDK.onPick("acq-cm", pickTo("cm"));
  XDK.onPick("acq-cs", function (x) { PF.css = XDK.toggle(PF.css, x); savePF(); draw(); });
  XDK.onPick("acq-csrc", pickTo("csrc"));

  function overview() {
    if (!D || !DAYS.length) return "<div class='card'><h2>Passenger Acquisition</h2><div class='empty'>" + (busy ? "Loading…" : "No rows in AF Acqui yet. Import an AppsFlyer CSV or press Refresh.") + "</div></div>";
    var R = range(), a = agg(R.days), f = PF.f;
    var lag = lagDays(), last = DAYS[DAYS.length - 1], dbl = DBDAYS[DBDAYS.length - 1], fbd = R.days.filter(function (d) { return FB[d]; });
    var h = "<div class='card'>" + XDK.rangeBar("acq", PF, R, "<div class='dk-f'><span>Users</span>" + XDK.seg("acq-f", FILTERS, f) + "</div>" + dbSwitch()) +
      (fbd.length ? "<p class='acq-lag'><b>" + (AFLAST ? "AppsFlyer import ends " + esc(XDK.dlab(AFLAST, 1)) : "No AppsFlyer import yet") + ".</b> " + esc(rlab(fbd[0], fbd[fbd.length - 1])) + (fbd.length > 1 ? " use" : " uses") + " the report (Databricks) instead: installs, sign-ups, first booking request and first completed trip, with no media-source breakdown (paid = the Meta AF and Google AF tabs, the rest organic) and no revenue. Import a newer AF Acqui export for the media sources.</p>" : "") +
      (lag > 1 && !fbd.length ? "<p class='acq-lag'><b>" + (last > AFLAST ? "The report ends " : "AppsFlyer import ends ") + esc(XDK.dlab(last, 1)) + "</b> (" + lag + " days behind). Date ranges stop there, so “Last 30 days” means the 30 days up to " + esc(XDK.dlab(last, 1)) + ". Import a newer AF Acqui export to update installs, media sources and revenue." + (dbl && dbl > last ? " The report (Databricks) already runs to " + esc(XDK.dlab(dbl, 1)) + ": see Activation & Retention below." : "") + "</p>" : "") +
      cards(R) + dailyCard() + "</div>";
    h += "<div class='cg acq-cg'>" + pie(a) + bars(a) + "</div>";
    h += retCard() + table() + cohortCard();
    /* notes: linked sources that disagree, older days, spend, missing feeds */
    var ne = Object.keys(D.errs || {}), dl = [];
    if (a) Object.keys(a.disc).forEach(function (k) {
      var q = a.disc[k], dif = ["i", "r"].filter(function (m) { return Math.round(q.af[m]) !== Math.round(q.ch[m]); });
      if (dif.length) dl.push("<li><b>" + esc(k) + "</b> uses " + esc(CHN[q.via]) + ": AppsFlyer's media source row shows " + N(q.af.i) + " installs and " + N(q.af.r) + " first rides, " + esc(CHN[q.via]) + " shows " + N(q.ch.i) + " and " + N(q.ch.r) + ". The totals here use " + esc(CHN[q.via]) + ".</li>");
    });
    h += "<div class='card'><h2>Notes</h2><ul class='dk-notes'>" + dl.join("") +
      (a && a.legacy ? "<li>Some days in this range were imported without a media source. For those, Paid is Google AF + Meta AF and the rest counts as Organic & other.</li>" : "") +
      (f === "organic" ? "<li>Spend, CAC and ROAS are hidden for organic media sources: no ad spend is attributed to them.</li>" : "<li>Spend covers Google Ads, Meta Ads, TikTok Ads and Pokkt" + (D.fx ? " (Pokkt at ₱" + D.fx.toFixed(2) + " per $1)" : "") + ". Apple Ads and AppLovin aren't connected yet, so their spend isn't included.</li>") +
      (DBDAYS.length ? "<li>Databricks (the logo on Sign-ups, Activation, First Ride and Install to Activation Conv., or the switch): shows the Daily Performance Report's numbers instead of AppsFlyer's. They count by sign-up day, not install day, and Activation and First Ride are first request and first completed trip ever, so recent days grow as people use the app. Installs, media sources, revenue and cohorts stay on AppsFlyer, and Databricks is for All users only." + (a && f === "all" && a.dbx.n < a.days ? " The report has no row for " + (a.days - a.dbx.n) + " of the " + a.days + " days in this range." : "") + "</li>" : "") +
      "<li>Paid and organic follow each media source's setting (gear icon). Sources without a setting count as organic if their name says organic, paid otherwise.</li>" +
      (ne.length ? "<li class='dx-err' style='margin:0'>Missing: " + ne.map(function (s) { return esc(SRC[s] || s) + " (" + esc(D.errs[s]) + ")"; }).join("; ") + ".</li>" : "") +
      "<li>Targets apply to the users filter (All, Organic or Paid) and to Day, Week or Month separately. Statuses are set per period. Both are saved in this browser.</li></ul></div>";
    return h;
  }

  /* ---------- raw rows ---------- */
  function raw() {
    if (!D || !D.src.length) return "<div class='card'><div class='empty'>No rows in AF Acqui yet.</div></div>";
    var l = D.src.slice().sort(function (x, y) { return x.day < y.day ? 1 : x.day > y.day ? -1 : x.src < y.src ? -1 : 1; }), more = l.length > RAWN;
    var h = "<div class='card'><h2>AF Acqui<span class='mu'>" + N(l.length) + " rows · " + N(DAYS.length) + " days, newest first</span></h2><div class='wrap rw'><table><tr><th>Date</th><th>Media source</th><th>Type</th><th>Totals use</th><th class='n'>Installs</th><th class='n'>Sign-ups</th><th class='n'>Activation</th><th class='n'>First Ride</th><th class='n'>Revenue</th><th class='n'>Potential Revenue</th></tr>" +
      l.slice(0, RAWN).map(function (r) {
        var nm = r.src || "", c = nm ? linkOf(nm) : "", has = c && D.chan[c] && D.chan[c][r.day];
        return "<tr><td>" + XDK.dlab(r.day, 1) + "</td><td>" + (nm ? esc(nm) : "<span class='dk-mu'>none</span>") + "</td><td>" + (nm ? (typeOf(nm) === "paid" ? "Paid" : "Organic") : "<span class='dk-mu'>–</span>") + "</td><td>" + (c ? (has ? esc(CHN[c]) : esc(CHN[c]) + " <span class='dk-mu'>(no data, AppsFlyer used)</span>") : "<span class='dk-mu'>AppsFlyer</span>") + "</td>" +
          "<td class='n'>" + N(r.installs) + "</td><td class='n'>" + N(r.signups) + "</td><td class='n'>" + N(r.bookings) + "</td><td class='n'>" + N(r.rides) + "</td><td class='n'>" + fv("p2", r.rev || 0) + "</td><td class='n'>" + fv("p2", r.prev || 0) + "</td></tr>";
      }).join("") + "</table></div>" + (more ? "<div class='btns' style='margin-top:10px'><button class='btn' type='button' id='acq-more'>Show " + Math.min(500, l.length - RAWN) + " more</button><span class='dk-mu' style='align-self:center;font-size:12px'>" + N(RAWN) + " of " + N(l.length) + " rows</span></div>" : "") + "</div>";
    var days = {}; DAYS.concat(Object.keys(D.spend)).forEach(function (d) { days[d] = 1; }); CHAN.forEach(function (c) { Object.keys(D.chan[c[0]] || {}).forEach(function (d) { days[d] = 1; }); });
    var dl = Object.keys(days).sort().reverse().slice(0, 120);
    h += "<div class='card'><h2>Ad channels by day<span class='mu'>last " + dl.length + " days with data</span></h2><div class='wrap rw'><table><tr><th>Date</th>" + CHAN.map(function (c) { return "<th class='n'>" + c[1] + " installs</th><th class='n'>" + c[1] + " first rides</th>"; }).join("") + "<th class='n'>Ad spend</th></tr>" +
      dl.map(function (d) { return "<tr><td>" + XDK.dlab(d, 1) + "</td>" + CHAN.map(function (c) { var x = D.chan[c[0]] && D.chan[c[0]][d]; return "<td class='n'>" + (x ? N(x.i) : "<span class='dk-mu'>–</span>") + "</td><td class='n'>" + (x ? N(x.r) : "<span class='dk-mu'>–</span>") + "</td>"; }).join("") + "<td class='n'>" + fv("p2", D.spend[d] || 0) + "</td></tr>"; }).join("") + "</table></div></div>";
    return h;
  }

  /* ---------- media source settings (gear) ---------- */
  function gear() {
    var md = $("#modal"); if (!G) { md.innerHTML = ""; return; }
    var ro = !XPM.canImport(), taken = {};
    Object.keys(G.cfg).forEach(function (k) { if (G.cfg[k].link) taken[G.cfg[k].link] = k; });
    var tot = {}; D.src.forEach(function (r) { if (r.src) tot[r.src] = (tot[r.src] || 0) + (r.installs || 0); });
    md.innerHTML = "<div class='modal imw acq-gm' id='gw'><form id='gf'><h2>Media sources</h2>" +
      "<p class='note' style='margin:0'>Mark each AppsFlyer media source as paid or organic. If an ad channel already tracks a source (for example Facebook Ads in Meta AF), link it: that source then uses the channel's AppsFlyer tab instead of its own row, and the totals are rebuilt with it. Saved for everyone.</p>" +
      (NAMES.length ? "<div class='wrap acq-gs'><table class='imt'><tr><th>Media source</th><th class='n'>Installs (all time)</th><th>Type</th><th>Use data from</th></tr>" + NAMES.map(function (nm, i) {
        var c = G.cfg[nm] || {}, t = c.t || (/organic/i.test(nm) ? "organic" : "paid");
        return "<tr><td><i class='acq-sw' style='background:" + col(nm) + "'></i>" + esc(nm) + "</td><td class='n'>" + N(tot[nm]) + "</td><td><span class='seg'>" + [["paid", "Paid"], ["organic", "Organic"]].map(function (o) { return "<button type='button' data-gi='" + i + "' data-gt='" + o[0] + "' class='" + (t === o[0] ? "on" : "") + "'" + (ro ? " disabled" : "") + ">" + o[1] + "</button>"; }).join("") + "</span></td>" +
          "<td><select data-gl='" + i + "'" + (ro ? " disabled" : "") + "><option value=''>Own AppsFlyer row</option>" + CHAN.map(function (ch) { var by = taken[ch[0]]; return "<option value='" + ch[0] + "'" + (c.link === ch[0] ? " selected" : by && by !== nm ? " disabled" : "") + ">" + ch[1] + (by && by !== nm ? " (used by " + esc(by) + ")" : "") + "</option>"; }).join("") + "</select></td></tr>";
      }).join("") + "</table></div>" : "<div class='empty'>No media sources yet. Import an AppsFlyer export with a Media Source column.</div>") +
      (ro ? "<p class='dx-warn'>CSV import is locked to the admin, so these settings are read-only for you.</p>" : "") +
      (G.err ? "<p class='dx-err'>" + esc(G.err) + "</p>" : "") +
      "<div class='btns'>" + (ro ? "" : "<button class='btn pri' type='submit'" + (G.busy ? " disabled" : "") + ">" + (G.busy ? "Saving…" : "Save for everyone") + "</button>") + "<button class='btn' type='button' id='gx'>" + (ro ? "Close" : "Cancel") + "</button></div></form></div>";
    function close() { if (G && G.busy) return; G = null; md.innerHTML = ""; }
    $("#gx").onclick = close;
    $("#gw").onclick = function (e) { if (e.target.id === "gw") close(); };
    md.querySelectorAll("[data-gt]").forEach(function (b) { b.onclick = function () { var nm = NAMES[+b.dataset.gi]; G.cfg[nm] = Object.assign({}, G.cfg[nm], { t: b.dataset.gt }); gear(); }; });
    md.querySelectorAll("[data-gl]").forEach(function (s) { s.onchange = function () { var nm = NAMES[+s.dataset.gl], c = G.cfg[nm] || {}; G.cfg[nm] = { t: c.t || typeOf(nm), link: s.value }; gear(); }; });
    $("#gf").onsubmit = function (e) {
      e.preventDefault(); if (ro || G.busy) return; G.busy = true; G.err = ""; gear();
      var out = {}; NAMES.forEach(function (nm) { var c = G.cfg[nm] || {}; out[nm] = { t: c.t || typeOf(nm), link: c.link || "" }; });
      fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: "acq_sources", sources: out }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can save media source settings" : (j && j.error) || "The script returned an error");
        D.cfg = j.cfg || out; save(); G = null; md.innerHTML = ""; msg = "Media source settings saved for everyone."; draw();
      }).catch(function (x) { G.busy = false; G.err = "Couldn't save (" + x.message + ")."; gear(); });
    };
  }

  /* ---------- CSV import (AppsFlyer export → AF Acqui) ---------- */
  function parseCSV(t) {
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    var rows = [], r = [], f = "", q = false, i, c;
    for (i = 0; i < t.length; i++) {
      c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ",") { r.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; r.push(f); f = ""; rows.push(r); r = []; }
      else f += c;
    }
    if (f !== "" || r.length) { r.push(f); rows.push(r); }
    return rows.filter(function (x) { return x.some(function (y) { return String(y).trim() !== ""; }); });
  }
  function ymd(v) {
    v = String(v || "").trim(); var m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
    m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? m[3] + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2) : "";
  }
  /* columns by header, any order; the import window lets you change any of them */
  var NOTMONEY = /revenue|cost|ecpi|arpu|roi|roas|spend/;
  var FIELDS = [
    ["m", "Media source", function (h) { return /media.?source/.test(h) ? 2 : /^(source|pid|channel)$/.test(h) ? 1 : 0; }],
    ["i", "Installs", function (h) { return NOTMONEY.test(h) ? 0 : /^installs/.test(h) ? 2 : /install/.test(h) ? 1 : 0; }],
    ["s", "Sign-ups", function (h) { return NOTMONEY.test(h) ? 0 : /signup_completed/.test(h) ? 2 : /sign.?up|registr/.test(h) ? 1 : 0; }],
    ["b", "Activation", function (h) { return NOTMONEY.test(h) ? 0 : /booking_created/.test(h) ? 2 : /ride_requested/.test(h) ? 1 : 0; }],
    ["r", "First Ride", function (h) { return NOTMONEY.test(h) ? 0 : /ride_completed/.test(h) ? 2 : 0; }],
    ["v", "Revenue", function (h) { return !/revenue/.test(h) || /potential|booking|request/.test(h) ? 0 : /ride_completed/.test(h) ? 3 : /^revenue$|total revenue/.test(h) ? 2 : 1; }],
    ["p", "Potential Revenue", function (h) { return /potential/.test(h) ? 3 : /revenue/.test(h) && /booking|request/.test(h) ? 2 : 0; }]
  ];
  function guess(h) {
    var map = {}, used = {};
    FIELDS.forEach(function (f) { var best = -1, sc = 0; h.forEach(function (x, i) { var s = f[2](x); if (s > sc && !used[i]) { sc = s; best = i; } }); map[f[0]] = best; if (best >= 0) used[best] = 1; });
    /* a single revenue column (AppsFlyer's "Revenue activity days") counts every booking, fulfilled or not: Potential Revenue */
    if (map.v >= 0 && map.p < 0 && !/ride_completed/.test(h[map.v])) { map.p = map.v; map.v = -1; }
    return map;
  }
  function parseAf(text, name) {
    var rows = parseCSV(text); if (rows.length < 2) throw new Error("The file has no data rows.");
    var head = rows[0].map(function (x) { return String(x).trim(); }), h = head.map(function (x) { return x.toLowerCase(); }), dc = h.indexOf("date");
    if (dc < 0) dc = h.findIndex(function (x) { return /^date|day$/.test(x); });
    if (dc < 0) throw new Error("This isn't an AppsFlyer export: it needs a Date column.");
    var map = guess(h);
    if (map.i < 0 && map.s < 0 && map.b < 0 && map.r < 0) throw new Error("No AppsFlyer columns found (installs, signup_completed, booking_created or ride_completed).");
    var p = { name: name, head: head, dc: dc, body: rows.slice(1), map: map, one: "", busy: false, err: "" };
    p.scope = map.m >= 0 ? "all" : "src";
    build(p); return p;
  }
  function build(p) {
    var by = {}, comb = 0, M = p.map;
    function num(r, i) { if (i < 0) return ""; var v = String(r[i] == null ? "" : r[i]).trim().replace(/[,₱$\s]/g, ""); return v === "" || !isFinite(+v) ? "" : +v; }
    p.body.forEach(function (r) {
      var d = ymd(r[p.dc]); if (!d) return;
      var src = M.m >= 0 ? String(r[M.m] == null ? "" : r[M.m]).trim() : p.one.trim(), k = d + "\u0001" + src;
      var o = by[k]; if (o) comb++; else o = by[k] = [d, src, "", "", "", "", "", ""];
      ["i", "s", "b", "r", "v", "p"].forEach(function (f, j) { var v = num(r, M[f]); if (v !== "") o[j + 2] = (o[j + 2] === "" ? 0 : o[j + 2]) + v; });
    });
    var l = Object.keys(by).map(function (k) { return by[k]; }).sort(function (x, y) { return x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : x[1] < y[1] ? -1 : 1; });
    var ds = {}, ss = {}; l.forEach(function (r) { ds[r[0]] = 1; if (r[1]) ss[r[1]] = 1; });
    p.rows = l; p.dates = Object.keys(ds).sort().reverse(); p.srcs = Object.keys(ss).sort(); p.comb = comb;
  }
  function pick(file) {
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () { try { var t = String(rd.result || ""); if (/days on-period/i.test(t.split(/\r?\n/)[0])) { P = null; Q = parseCohort(t, file.name); msg = ""; cmodal(); return; } P = parseAf(t, file.name); if (!P.dates.length) throw new Error("No rows with a valid date."); msg = ""; modal(); } catch (e) { P = null; err = file.name + ": " + e.message; draw(); } };
    rd.onerror = function () { err = "Could not read " + file.name + "."; draw(); };
    rd.readAsText(file);
  }
  function modal() {
    var md = $("#modal"); if (!P) { md.innerHTML = ""; return; }
    var have = {}, havePair = {}, n = 0, np = 0;
    (D ? D.src : []).forEach(function (r) { have[r.day] = 1; havePair[r.day + "\u0001" + r.src] = 1; });
    P.dates.forEach(function (d) { if (have[d]) n++; }); P.rows.forEach(function (r) { if (havePair[r[0] + "\u0001" + r[1]]) np++; });
    var a = P.dates[P.dates.length - 1], z = P.dates[0], M = P.map, cols = [["-1", "Not in the file"]].concat(P.head.map(function (x, i) { return [String(i), x.length > 36 ? "…" + x.slice(-34) : x]; }));
    md.innerHTML = "<div class='modal imw' id='imw'><form id='imf'><h2>Import into AF Acqui</h2>" +
      "<div class='dx-sum'><div><span>File</span><b>" + esc(P.name) + "</b></div><div><span>Dates</span><b>" + (P.dates.length ? XDK.dlab(a, 1) + " to " + XDK.dlab(z, 1) + " (" + P.dates.length + " day" + (P.dates.length === 1 ? "" : "s") + "), sorted newest first" : "none") + "</b></div>" +
      "<div><span>Media sources</span><b>" + (P.srcs.length ? P.srcs.length + ": " + esc(P.srcs.slice(0, 8).join(", ")) + (P.srcs.length > 8 ? "…" : "") : "none (no breakdown)") + "</b></div></div>" +
      "<details class='acq-map'" + (M.m < 0 || M.p < 0 ? " open" : "") + "><summary>Columns</summary><div class='acq-mg'>" + FIELDS.map(function (f) {
        return "<label><span>" + f[1] + "</span><select data-fm='" + f[0] + "'>" + cols.map(function (c) { return "<option value='" + c[0] + "'" + (+c[0] === M[f[0]] ? " selected" : "") + ">" + esc(c[1]) + "</option>"; }).join("") + "</select></label>";
      }).join("") +
      (M.m < 0 ? "<label class='acq-one'><span>Media source for every row</span><input type='text' id='imone' list='imsl' value='" + esc(P.one) + "' placeholder='e.g. Facebook Ads (blank = no breakdown)'><datalist id='imsl'>" + NAMES.map(function (x) { return "<option value='" + esc(x) + "'>"; }).join("") + "</datalist></label>" : "") + "</div></details>" +
      "<div class='wrap'><table class='imt'><tr><th>Date</th><th>Media source</th>" + FIELDS.slice(1).map(function (f) { return "<th class='n'>" + f[1] + "</th>"; }).join("") + "</tr>" +
      P.rows.slice(0, 8).map(function (r) { return "<tr>" + r.map(function (v, k) { return "<td" + (k > 1 ? " class='n'" : "") + ">" + (v === "" ? "<span class='dk-mu'>–</span>" : k > 5 ? fv("p2", v) : k > 1 ? N(v) : esc(v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div>" +
      (P.rows.length > 8 ? "<p class='note' style='margin:0'>" + N(P.rows.length) + " rows in all.</p>" : "") +
      (P.comb ? "<p class='dx-warn'>" + N(P.comb) + " row" + (P.comb === 1 ? " shares" : "s share") + " a date and media source with another row (e.g. split by campaign); they're added together.</p>" : "") +
      (P.srcs.length ? "<fieldset><legend>What to replace</legend><label><input type='radio' name='sc' value='all'" + (P.scope === "all" ? " checked" : "") + "> Every media source on these dates <small class='dk-mu'>(a full export)</small></label><label><input type='radio' name='sc' value='src'" + (P.scope === "src" ? " checked" : "") + "> Only " + (P.srcs.length === 1 ? esc(P.srcs[0]) : "these " + P.srcs.length + " media sources") + " on these dates <small class='dk-mu'>(keeps the others)</small></label></fieldset>" : "") +
      "<div class='imok'>" + (P.scope === "src" && P.srcs.length ? (np ? "<b>" + np + " date and media source pair" + (np === 1 ? " is" : "s are") + " already in AF Acqui</b> and will be replaced; the rest are new." : "None of these date and media source pairs are in AF Acqui yet, so every row is added.") :
        n ? "<b>" + n + " of these " + P.dates.length + " dates are already in AF Acqui</b> and every row on them will be replaced by this file; " + (P.dates.length - n) + " are new." : "None of these dates are in AF Acqui yet, so every row is added.") +
      " Other dates are left alone, and the tab is re-sorted newest date first.</div>" +
      (P.err ? "<p class='dx-err'>" + esc(P.err) + "</p>" : "") +
      "<div class='btns'><button class='btn pri' type='submit'" + (P.busy || !P.dates.length ? " disabled" : "") + ">" + (P.busy ? "Importing…" : "Confirm: import into AF Acqui") + "</button><button class='btn' type='button' id='imx'" + (P.busy ? " disabled" : "") + ">Cancel</button></div></form></div>";
    function close() { if (P && P.busy) return; P = null; md.innerHTML = ""; }
    $("#imx").onclick = close;
    $("#imw").onclick = function (e) { if (e.target.id === "imw") close(); };
    md.querySelectorAll("[data-fm]").forEach(function (s) { s.onchange = function () { var k = s.dataset.fm, v = +s.value; Object.keys(P.map).forEach(function (o) { if (o !== k && P.map[o] === v && v >= 0) P.map[o] = -1; }); P.map[k] = v; if (k === "m") P.scope = v >= 0 ? "all" : "src"; build(P); modal(); }; });
    var one = $("#imone"), ot = 0;
    if (one) one.oninput = function () { /* refresh the preview a moment after typing stops, keeping the cursor in the box */
      P.one = one.value; build(P); clearTimeout(ot);
      ot = setTimeout(function () { if (!P || document.activeElement !== one) return; var at = one.selectionStart; modal(); var n = $("#imone"); if (n) { n.focus(); try { n.setSelectionRange(at, at); } catch (e) {} } }, 700);
    };
    md.querySelectorAll("input[name=sc]").forEach(function (r) { r.onchange = function () { P.scope = r.value; modal(); }; });
    $("#imf").onsubmit = function (e) {
      e.preventDefault(); if (P.busy) return; P.busy = true; P.err = ""; modal();
      fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: "acq_import", dates: P.dates, rows: P.rows, scope: P.srcs.length ? P.scope : "all" }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can import into AF Acqui" : (j && j.error) || "The script returned an error");
        msg = "Imported " + N(j.added) + " row" + (j.added === 1 ? "" : "s") + " for " + j.dates + " day" + (j.dates === 1 ? "" : "s") + " into AF Acqui (" + N(j.removed) + " old row" + (j.removed === 1 ? "" : "s") + " replaced). The tab now has " + N(j.total) + " rows, newest first.";
        P = null; md.innerHTML = ""; sync();
      }).catch(function (x) { P.busy = false; P.err = "Import failed (" + x.message + "). Nothing was changed if the sheet couldn't be reached."; modal(); });
    };
  }


  /* ---------- cohort CSV (AppsFlyer "Unique users N days on-period" export → AF Cohort) ---------- */
  var Q = null;
  function parseCohort(text, name) {
    var rows = parseCSV(text); if (rows.length < 2) throw new Error("The file has no data rows.");
    var h = rows[0].map(function (x) { return String(x).trim().toLowerCase(); }), dc = h.indexOf("date"), days = [], ic = -1, mc = h.findIndex(function (x) { return /media.?source/.test(x); });
    if (dc < 0) throw new Error("This cohort export needs a Date column.");
    h.forEach(function (x, i) { var m = x.match(/(\d+)\s*days? on-period/); if (m) days[+m[1]] = i; if (/total attributions|^installs/.test(x) && ic < 0) ic = i; });
    if (!days.length) throw new Error("No \"Unique users N days on-period\" columns found.");
    if (ic < 0) throw new Error("The file needs a Total attributions (installs) column to work out rates.");
    var ev = h.some(function (x) { return /on-period.*ride_completed/.test(x); }) ? "ride" : h.some(function (x) { return /on-period.*booking_created/.test(x); }) ? "booking" : "";
    var num = function (v) { v = String(v == null ? "" : v).trim().replace(/,/g, ""); return v === "" || !isFinite(+v) ? "" : +v; }, by = {};
    var srcs = {};
    rows.slice(1).forEach(function (r) { /* rows with the same date and media source (e.g. split by campaign) are added together */
      var d = ymd(r[dc]); if (!d) return; var src = mc >= 0 ? String(r[mc] == null ? "" : r[mc]).trim() : "", k = d + "\u0001" + src; if (src) srcs[src] = 1;
      var o = by[k] || (by[k] = [d, src, ""].concat(days.map(function () { return ""; })));
      function addv(i, v) { if (v !== "") o[i] = (o[i] === "" ? 0 : o[i]) + v; }
      addv(2, num(r[ic])); for (var n = 0; n < days.length; n++) addv(3 + n, days[n] == null ? "" : num(r[days[n]]));
    });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (x, y) { return x[0] !== y[0] ? (x[0] < y[0] ? 1 : -1) : x[1] < y[1] ? -1 : 1; });
    var ds = {}; list.forEach(function (r) { ds[r[0]] = 1; }); var dates = Object.keys(ds).sort().reverse(); if (!dates.length) throw new Error("No rows with a valid date.");
    return { name: name, ev: ev, n: days.length, dates: dates, rows: list, srcs: Object.keys(srcs), busy: false, err: "" };
  }
  function cmodal() {
    var md = $("#modal"); if (!Q) { md.innerHTML = ""; return; }
    var have = {}, n = 0; (D && D.coh || []).forEach(function (r) { if (r.ev === Q.ev) have[r.day] = 1; }); Q.dates.forEach(function (d) { if (have[d]) n++; });
    var EV = [["booking", "Booking attempts (booking_created)"], ["ride", "Rides completed (ride_completed)"]];
    md.innerHTML = "<div class='modal imw' id='cqw'><form id='cqf'><h2>Import into AF Cohort</h2>" +
      "<div class='dx-sum'><div><span>File</span><b>" + esc(Q.name) + "</b></div><div><span>Install dates</span><b>" + XDK.dlab(Q.dates[Q.dates.length - 1], 1) + " to " + XDK.dlab(Q.dates[0], 1) + " (" + Q.dates.length + " cohort" + (Q.dates.length === 1 ? "" : "s") + "), newest first</b></div><div><span>Days</span><b>Day 0 to Day " + (Q.n - 1) + " after install</b></div><div><span>Media sources</span><b>" + (Q.srcs.length ? Q.srcs.length + ": " + esc(Q.srcs.slice(0, 8).join(", ")) + (Q.srcs.length > 8 ? "…" : "") : "none (totals only)") + "</b></div></div>" +
      "<fieldset><legend>Which event is this?</legend>" + EV.map(function (e) { return "<label><input type='radio' name='cev' value='" + e[0] + "'" + (Q.ev === e[0] ? " checked" : "") + "> " + e[1] + "</label>"; }).join("") + "</fieldset>" +
      "<div class='wrap'><table class='imt'><tr><th>Install date</th><th>Media source</th><th class='n'>Installs</th>" + Array.apply(null, Array(Math.min(Q.n, 8))).map(function (x, i) { return "<th class='n'>Day " + i + "</th>"; }).join("") + "</tr>" +
      Q.rows.slice(0, 7).map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + (r[1] ? esc(r[1]) : "<span class='dk-mu'>–</span>") + "</td>" + r.slice(2, 3 + Math.min(Q.n, 8)).map(function (v) { return "<td class='n'>" + (v === "" ? "<span class='dk-mu'>–</span>" : N(v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div>" +
      (Q.rows.length > 7 ? "<p class='note' style='margin:0'>" + N(Q.rows.length) + " rows in all.</p>" : "") +
      "<div class='imok'>" + (!Q.ev ? "Pick the event above first." : n ? "<b>" + n + " of these " + Q.dates.length + " install dates are already in AF Cohort</b> for this event and every media source on them will be replaced; " + (Q.dates.length - n) + " are new." : "None of these install dates are in AF Cohort for this event yet, so every row is added.") + " The other event and other dates are left alone.</div>" +
      (Q.err ? "<p class='dx-err'>" + esc(Q.err) + "</p>" : "") +
      "<div class='btns'><button class='btn pri' type='submit'" + (Q.busy || !Q.ev ? " disabled" : "") + ">" + (Q.busy ? "Importing…" : "Confirm: import into AF Cohort") + "</button><button class='btn' type='button' id='cqx'" + (Q.busy ? " disabled" : "") + ">Cancel</button></div></form></div>";
    function close() { if (Q && Q.busy) return; Q = null; md.innerHTML = ""; }
    $("#cqx").onclick = close;
    $("#cqw").onclick = function (e) { if (e.target.id === "cqw") close(); };
    md.querySelectorAll("input[name=cev]").forEach(function (r) { r.onchange = function () { Q.ev = r.value; cmodal(); }; });
    $("#cqf").onsubmit = function (e) {
      e.preventDefault(); if (Q.busy || !Q.ev) return; Q.busy = true; Q.err = ""; cmodal();
      fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: "cohort_import", ev: Q.ev, rows: Q.rows }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can import into AF Cohort" : (j && j.error) || "The script returned an error");
        msg = "Imported " + j.added + " " + (Q.ev === "ride" ? "ride completed" : "booking attempt") + " cohort row" + (j.added === 1 ? "" : "s") + " for " + j.dates + " install date" + (j.dates === 1 ? "" : "s") + " into AF Cohort (" + j.removed + " old row" + (j.removed === 1 ? "" : "s") + " replaced).";
        PF.cm = PF.cm === "both" ? "both" : Q.ev; savePF(); Q = null; md.innerHTML = ""; sync();
      }).catch(function (x) { Q.busy = false; Q.err = "Import failed (" + x.message + "). Nothing was changed if the sheet couldn't be reached."; cmodal(); });
    };
  }

  /* ---------- page ---------- */
  var GEAR = "<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'/></svg>";
  function draw() {
    if (HEADLESS) { if (ONDONE && !busy && (err || msg)) { var f = ONDONE; ONDONE = null; f({ msg: msg, err: err }); } return; }
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>"; /* the page fades in once, not on every redraw */
    else m.classList.add("dk-calm"); /* later redraws (filters, refresh) don't replay the cards' and charts' entrance animations */
    if (D) paint();
    var st = busy ? "Loading AppsFlyer and ad spend…" : err || (D ? "AF Acqui: " + (AFLAST ? XDK.dlab(DAYS[0], 1) + " to " + XDK.dlab(AFLAST, 1) + (DAYS[DAYS.length - 1] > AFLAST ? " (report to " + XDK.dlab(DAYS[DAYS.length - 1], 1) + ")" : "") + " · " : "") + "refreshed " + stamp(D.at) : "Press Refresh to load the AF Acqui tab.");
    var h = "<div class='top'><div><h1>Passenger Acquisition</h1><p class='sub" + (err && !busy ? " err" : "") + "'>" + esc(st) + "</p></div><div class='btns dk-xbar'>" + (D ? XDK.pdfBtn("acq-pdf") : "") +
      (D ? "<button class='btn acq-gear' id='gear' type='button' title='Media sources: paid or organic, and linked ad channels' aria-label='Media source settings'>" + GEAR + "</button>" : "") +
      (XPM.canImport() ? "<label class='btn dx-file'>Import CSV<input type='file' id='imp' accept='.csv,text/csv'" + (busy ? " disabled" : "") + "></label>" : "") + "<button class='btn pri' id='rf'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh") + "</button></div></div>";
    if (msg) h += "<p class='dx-ok'>" + esc(msg) + "</p>";
    h += "<div class='tabs dk-xbar'>" + [["ov", "Overview"], ["raw", "Raw rows"]].map(function (t) { return "<button type='button' data-tab='" + t[0] + "' class='" + (PF.tab === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; }).join("") + "</div>";
    h += PF.tab === "raw" ? raw() : overview();
    $("#dxv").innerHTML = h;
    $("#rf").onclick = sync;
    if ($("#gear")) $("#gear").onclick = function () { G = { cfg: JSON.parse(JSON.stringify(D.cfg || {})), busy: false, err: "" }; gear(); };
    if ($("#imp")) $("#imp").onchange = function () { var f = this.files && this.files[0]; this.value = ""; err = ""; pick(f); };
    document.querySelectorAll("#dxv [data-tab]").forEach(function (b) { b.onclick = function () { PF.tab = b.dataset.tab; savePF(); draw(); }; });
    if ($("#acq-more")) $("#acq-more").onclick = function () { RAWN += 500; draw(); };
    XDK.rangeWire("acq", PF, savePF, draw, range);
    if ($("#ret-rg")) XDK.rangeWire("ret", PF.ret, savePF, draw, rrange);
    document.querySelectorAll("#dxv [data-dbk]").forEach(function (b) { b.onclick = function () { var k = b.dataset.dbk; PF.dbx[k] = PF.dbx[k] ? 0 : 1; savePF(); draw(); }; });
    document.querySelectorAll("#dxv .acq-dbm").forEach(function (b) { b.onclick = function () { var all = dbState() === "on"; DBK.forEach(function (k) { PF.dbx[k] = all ? 0 : 1; }); savePF(); draw(); }; });
    if ($("#acq-oth")) $("#acq-oth").onclick = function () { PF.otho = !PF.otho; savePF(); draw(); };
    dailyDraw(); retDraw(); cohortDraw();
    XDK.exportable($("#dxv"), "Passenger Acquisition");
    if ($("#acq-pdf")) $("#acq-pdf").onclick = function () { XDK.pagePdf($("#dxv"), "Passenger Acquisition " + (PF.tab === "raw" ? "raw rows" : "overview"), this); };
  }
  var RZ = 0, RW = innerWidth; addEventListener("resize", function () { clearTimeout(RZ); RZ = setTimeout(function () { if (innerWidth !== RW) { RW = innerWidth; dailyDraw(); retDraw(); cohortDraw(); } }, 150); });
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { if (D) draw(); }); } catch (e) {}

  XPM.reentrant = true;
  XPM.onLock(function () { D = null; P = null; G = null; Q = null; err = msg = ""; busy = false; });
  XPM.ready(function () { load(); if (!HEADLESS) { draw(); sync(); } });
  if (HEADLESS) window.XACQIMP = { pick: function (file, done) { ONDONE = done || null; err = msg = ""; pick(file); } };
})();
