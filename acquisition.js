/* Xpress Marketing: Acquisition (Data group). Standalone page; sign-in and sidebar come from shell.js, the table from datakit.js.
 * Sources (Code.gs):
 *   ?source=af_acqui              "AF Acqui": every install, sign-up (signup_completed) and first ride (ride_completed), all channels
 *   ?source=google_af / meta_af   "Google AF" / "Meta AF": the same AppsFlyer counts for the paid channels. Paid = these added up.
 *   ?source=google / meta / tiktok / pokkt   ad spend for Blended CAC (Pokkt is converted from USD with the sheet's FX rate)
 * Organic = AF Acqui minus Paid, day by day. The table compares a week (Monday to Sunday) with the one before. */
(function () {
  "use strict";
  var KEY = "xpm_acq", PKEY = "xpm_acq_prefs", D = null, busy = false, err = "";
  var SRC = { google_af: "Google AF", meta_af: "Meta AF", google: "Google Ads", meta: "Meta Ads", tiktok: "TikTok Ads", pokkt: "Pokkt" };
  var FILTERS = [["all", "All"], ["organic", "Organic"], ["paid", "Paid"]];
  var PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.f = PF.f || "all";
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }

  function $(s) { return document.querySelector(s); }
  var esc = XDK.esc, N = XDK.N;
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } if (D && !D.paid) D = null; /* cache from the earlier version */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} }

  /* ---------- loading ---------- */
  /* AF Acqui comes from the main sheet (Code.gs); ad channels and their AppsFlyer tabs from the Ads sheet (Ads.gs) */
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
    var errs = {}, paid = {}, spend = {}, acq = null, fx = 0;
    function pd(d) { return paid[d] || (paid[d] = { installs: 0, signups: 0, rides: 0 }); }
    var jobs = [
      feed("af_acqui").then(function (j) { acq = j.rows || []; }),
      Promise.all(["google_af", "meta_af"].map(function (s) {
        return feed(s, 1).then(function (j) { (j.rows || []).filter(tot).forEach(function (r) { var o = pd(r.day); o.installs += r.installs || 0; o.signups += r.registrations || 0; o.rides += r.rides || 0; }); }, function (e) { errs[s] = e.message; });
      })),
      Promise.all(["google", "meta", "tiktok", "pokkt"].map(function (s) {
        return feed(s, 1).then(function (j) {
          var rate = s === "pokkt" ? +j.fx || 0 : 1; if (s === "pokkt") { fx = rate; if (!rate) errs.pokkt = "USD to PHP rate unavailable, Pokkt spend left out"; }
          (j.rows || []).filter(tot).forEach(function (r) { var v = s === "pokkt" ? (r.spendUsd || 0) * rate : r.spend || 0; spend[r.day] = (spend[r.day] || 0) + v; });
        }, function (e) { errs[s] = e.message; });
      }))
    ];
    Promise.all(jobs).then(function () {
      D = { at: Date.now(), rows: acq, paid: paid, spend: spend, errs: errs, fx: fx }; save();
    }, function (e) { err = "Could not load AF Acqui (" + e.message + ")."; }).then(function () { busy = false; draw(); });
  }

  /* ---------- numbers for a week ---------- */
  function week(k) {
    var o = { installs: 0, signups: 0, rides: 0, pi: 0, ps: 0, pr: 0, spend: 0, days: 0 }; if (!k || !D) return null;
    var set = {}; XDK.pdays(k, "week").forEach(function (d) { set[d] = 1; });
    D.rows.forEach(function (r) { if (!set[r.day]) return; o.days++; o.installs += r.installs; o.signups += r.signups; o.rides += r.rides; });
    Object.keys(set).forEach(function (d) { var p = D.paid[d]; if (p) { o.pi += p.installs; o.ps += p.signups; o.pr += p.rides; } o.spend += D.spend[d] || 0; });
    if (!o.days) return null;
    var f = PF.f, pick = function (t, p) { return f === "paid" ? p : f === "organic" ? t - p : t; };
    o.i = pick(o.installs, o.pi); o.s = pick(o.signups, o.ps); o.r = pick(o.rides, o.pr);
    o.conv = o.i ? o.s / o.i * 100 : null;
    o.cac = f === "organic" ? null : o.r ? o.spend / o.r : null;
    return o;
  }

  /* ---------- page ---------- */
  function dash() {
    if (!D || !D.rows.length) return "<div class='card'><h2>Acquisition</h2><div class='empty'>" + (busy ? "Loading…" : "No rows in AF Acqui yet. Press Refresh.") + "</div></div>";
    var ks = {}; D.rows.forEach(function (r) { ks[XDK.pkey(r.day, "week")] = 1; }); ks = Object.keys(ks).sort();
    var cur = ks.indexOf(PF.week) > -1 ? PF.week : ks[ks.length - 1], prv = XDK.prev(cur, "week"), a = week(cur), b = week(prv), f = PF.f;
    var dd = {}; D.rows.forEach(function (r) { dd[r.day] = 1; });
    function partOf(k) { var n = XDK.pdays(k, "week").filter(function (d) { return dd[d]; }).length; return n < 7 ? n + " of 7 days" : ""; }
    var tk = function (k) { return "acq|" + f + "|" + k; }, pa = partOf(cur), pb = b ? partOf(prv) : "";
    var orgNA = f === "organic" ? "No ad spend is attributed to organic users" : "";
    var h = "<div class='card'><h2>Acquisition<span class='mu'>AppsFlyer · " + (f === "all" ? "all users" : f === "paid" ? "paid (Google AF + Meta AF)" : "organic (total minus paid)") + "</span></h2><div class='dk-bar'>" +
      "<div class='dk-f'><span>Week</span>" + XDK.picker("acq-pp", "week", ks, cur, partOf) + "</div>" +
      "<div class='dk-f'><span>Users</span>" + XDK.seg("acq-f", FILTERS, f) + "</div></div>";
    h += XDK.table({
      id: "acq-t", view: "week", curNote: XDK.plabel(cur, "week") + (pa ? " · " + pa : ""), prevNote: XDK.plabel(prv, "week") + (b ? (pb ? " · " + pb : "") : " · no data"),
      rows: [
        { k: "installs", label: "Installs", u: "n", cur: a.i, prev: b ? b.i : null, info: "AppsFlyer installs." },
        { k: "signups", label: "Sign-ups", u: "n", cur: a.s, prev: b ? b.s : null, info: "Unique users with signup_completed (AppsFlyer)." },
        { k: "rides", label: "First Ride", u: "n", cur: a.r, prev: b ? b.r : null, info: "Unique users with ride_completed (AppsFlyer)." },
        { k: "conv", label: "Conversion Rate", u: "pc", cur: a.conv, prev: b ? b.conv : null, info: "Sign-up to registration conversion rate: Sign-ups ÷ Installs." },
        { k: "cac", label: "Blended CAC", u: "p2", lo: 1, cur: a.cac, prev: b ? b.cac : null, na: orgNA, info: f === "paid" ? "Ad spend across all ad channels ÷ paid First Rides." : "Ad spend across all ad channels (Google Ads, Meta Ads, TikTok Ads, Pokkt) ÷ First Rides." }
      ],
      tkey: tk, skey: function (k) { return tk(k) + "|" + cur; }, onChange: draw
    });
    var ne = Object.keys(D.errs || {});
    h += "<ul class='dk-notes'>" + (pa ? "<li>This week has AF Acqui data for " + pa + ", so it isn't complete yet; the change compares it with the full week before.</li>" : "") +
      "<li>Paid adds up the Google AF and Meta AF tabs. Organic is AF Acqui minus Paid, so it also includes any other paid channel without an AppsFlyer tab yet.</li>" +
      "<li>Ad spend this week: <b>" + XDK.fv("p2", a.spend) + "</b>" + (D.fx ? " (Pokkt at ₱" + D.fx.toFixed(2) + " per $1)" : "") + ". Apple Ads and AppLovin aren't connected yet, so their spend isn't included.</li>" +
      (ne.length ? "<li class='dx-err' style='margin:0'>Missing: " + ne.map(function (s) { return esc(SRC[s] || s) + " (" + esc(D.errs[s]) + ")"; }).join("; ") + ".</li>" : "") +
      "<li>Targets apply to the users filter (All, Organic or Paid). Statuses are set per week. Both are saved in this browser.</li></ul></div>";
    return h;
  }
  XDK.onPick("acq-pp", function (x) { PF.week = x; savePF(); draw(); });
  XDK.onPick("acq-f", function (x) { PF.f = x; savePF(); draw(); });

  function draw() {
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>"; /* the page fades in once, not on every redraw */
    var rows = D ? D.rows : [], last = rows[rows.length - 1];
    var st = busy ? "Loading AppsFlyer and ad spend…" : err || (D ? "AF Acqui: " + (rows.length ? XDK.dlab(rows[0].day, 1) + " to " + XDK.dlab(last.day, 1) + " · " : "") + "refreshed " + stamp(D.at) : "Press Refresh to load the AF Acqui tab.");
    var h = "<div class='top'><div><h1>Acquisition</h1><p class='sub" + (err && !busy ? " err" : "") + "'>" + esc(st) + "</p></div><div class='btns'><button class='btn pri' id='rf'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh") + "</button></div></div>";
    h += dash();
    if (rows.length) {
      var open = $("#dxv details.dk-raw") && $("#dxv details.dk-raw").open;
      h += "<div class='card'><details class='dk-raw'" + (open ? " open" : "") + "><summary>Raw rows in AF Acqui (" + N(rows.length) + " days)</summary><div class='wrap rw'><table><tr><th>Date</th><th class='n'>Installs</th><th class='n'>Sign-ups</th><th class='n'>First rides</th><th class='n'>Bookings created</th><th class='n'>Paid installs</th><th class='n'>Ad spend</th></tr>" +
        rows.slice().reverse().map(function (r) { var p = D.paid[r.day] || {}; return "<tr><td>" + XDK.dlab(r.day, 1) + "</td><td class='n'>" + N(r.installs) + "</td><td class='n'>" + N(r.signups) + "</td><td class='n'>" + N(r.rides) + "</td><td class='n'>" + N(r.bookings) + "</td><td class='n'>" + N(p.installs) + "</td><td class='n'>" + XDK.fv("p2", D.spend[r.day] || 0) + "</td></tr>"; }).join("") + "</table></div></details></div>";
    }
    $("#dxv").innerHTML = h;
    $("#rf").onclick = sync;
  }

  XPM.reentrant = true;
  XPM.onLock(function () { D = null; err = ""; busy = false; });
  XPM.ready(function () { load(); draw(); sync(); });
})();
