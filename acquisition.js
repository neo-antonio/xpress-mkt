/* Xpress Marketing: Acquisition (Data group). Standalone page; sign-in and sidebar come from shell.js, the table from datakit.js.
 * Sources (Code.gs):
 *   ?source=af_acqui              "AF Acqui": every install, sign-up (signup_completed), activation (booking_created) and first ride
 *                                 (ride_completed), all channels. Import CSV (AppsFlyer export) writes it through Code.gs (POST acq_import).
 *   ?source=google_af / meta_af   "Google AF" / "Meta AF": the same AppsFlyer counts for the paid channels. Paid = these added up.
 *   ?source=google / meta / tiktok / pokkt   ad spend for Blended CAC (Pokkt is converted from USD with the sheet's FX rate)
 * Organic = AF Acqui minus Paid, day by day. The table compares a week (Monday to Sunday) with the one before. */
(function () {
  "use strict";
  var KEY = "xpm_acq", PKEY = "xpm_acq_prefs", D = null, busy = false, err = "", msg = "", P = null;
  var SRC = { google_af: "Google AF", meta_af: "Meta AF", google: "Google Ads", meta: "Meta Ads", tiktok: "TikTok Ads", pokkt: "Pokkt" };
  var FILTERS = [["all", "All"], ["organic", "Organic"], ["paid", "Paid"]];
  var PF = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();
  PF.f = PF.f || "all";
  function savePF() { try { localStorage.setItem(PKEY, JSON.stringify(PF)); } catch (e) {} }

  function $(s) { return document.querySelector(s); }
  var esc = XDK.esc, N = XDK.N;
  function stamp(ms) { return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function load() { try { D = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { D = null; } if (D && !D.v2) D = null; /* cache from an earlier version */ }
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
    function pd(d) { return paid[d] || (paid[d] = { installs: 0, signups: 0, bookings: 0, rides: 0 }); }
    var jobs = [
      feed("af_acqui").then(function (j) { acq = j.rows || []; }),
      Promise.all(["google_af", "meta_af"].map(function (s) {
<<<<<<< HEAD
        return feed(s, 1).then(function (j) { (j.rows || []).filter(tot).forEach(function (r) { var o = pd(r.day); o.installs += r.installs || 0; o.signups += r.registrations || 0; o.bookings += r.requests || 0; o.rides += r.rides || 0; }); }, function (e) { errs[s] = e.message; });
=======
        return feed(s, 1).then(function (j) { (j.rows || []).filter(tot).forEach(function (r) { var o = pd(r.day); o.installs += r.installs || 0; o.signups += r.registrations || 0; o.rides += r.rides || 0; }); }, function (e) { errs[s] = e.message; });
>>>>>>> 5be2fdff3c01a0d613429d40726d29065e70e758
      })),
      Promise.all(["google", "meta", "tiktok", "pokkt"].map(function (s) {
        return feed(s, 1).then(function (j) {
          var rate = s === "pokkt" ? +j.fx || 0 : 1; if (s === "pokkt") { fx = rate; if (!rate) errs.pokkt = "USD to PHP rate unavailable, Pokkt spend left out"; }
          (j.rows || []).filter(tot).forEach(function (r) { var v = s === "pokkt" ? (r.spendUsd || 0) * rate : r.spend || 0; spend[r.day] = (spend[r.day] || 0) + v; });
        }, function (e) { errs[s] = e.message; });
      }))
    ];
    Promise.all(jobs).then(function () {
      D = { v2: 1, at: Date.now(), rows: acq, paid: paid, spend: spend, errs: errs, fx: fx }; save();
    }, function (e) { err = "Could not load AF Acqui (" + e.message + ")."; }).then(function () { busy = false; draw(); });
  }

  /* ---------- numbers for a week ---------- */
  function week(k) {
    var o = { installs: 0, signups: 0, bookings: 0, rides: 0, pi: 0, ps: 0, pb: 0, pr: 0, spend: 0, days: 0 }; if (!k || !D) return null;
    var set = {}; XDK.pdays(k, "week").forEach(function (d) { set[d] = 1; });
    D.rows.forEach(function (r) { if (!set[r.day]) return; o.days++; o.installs += r.installs; o.signups += r.signups; o.bookings += r.bookings || 0; o.rides += r.rides; });
    Object.keys(set).forEach(function (d) { var p = D.paid[d]; if (p) { o.pi += p.installs; o.ps += p.signups; o.pb += p.bookings || 0; o.pr += p.rides; } o.spend += D.spend[d] || 0; });
    if (!o.days) return null;
    var f = PF.f, pick = function (t, p) { return f === "paid" ? p : f === "organic" ? t - p : t; };
    function rate(a, b) { return b ? a / b * 100 : null; }
    o.i = pick(o.installs, o.pi); o.s = pick(o.signups, o.ps); o.b = pick(o.bookings, o.pb); o.r = pick(o.rides, o.pr);
    o.conv = rate(o.b, o.i);  // Install to Ride Conversion Rate: booking_created ÷ installs
    o.reg = rate(o.s, o.i);   // Registration Rate: sign-ups ÷ installs
    o.act = rate(o.b, o.s);   // Activation Rate: booking_created ÷ sign-ups
    o.ful = rate(o.r, o.b);   // Fulfilment Rate: ride_completed ÷ booking_created
    o.sact = rate(o.r, o.i);  // Successful Activation Rate: ride_completed ÷ installs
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
    var h = "<div class='card'><h2>Acquisition<span class='mu'>AppsFlyer · " + (f === "all" ? "all users" : f === "paid" ? "paid (Google AF + Meta AF)" : "organic (total minus paid)") + "</span></h2><div class='dk-bar'>" +
      "<div class='dk-f'><span>Week</span>" + XDK.picker("acq-pp", "week", ks, cur, partOf) + "</div>" +
      "<div class='dk-f'><span>Users</span>" + XDK.seg("acq-f", FILTERS, f) + "</div></div>";
    h += XDK.table({
      id: "acq-t", view: "week", curNote: XDK.plabel(cur, "week") + (pa ? " · " + pa : ""), prevNote: XDK.plabel(prv, "week") + (b ? (pb ? " · " + pb : "") : " · no data"),
      rows: [
        { k: "installs", label: "Installs", u: "n", cur: a.i, prev: b ? b.i : null, info: "AppsFlyer installs." },
        { k: "signups", label: "Sign-ups", u: "n", cur: a.s, prev: b ? b.s : null, info: "Unique users with signup_completed (AppsFlyer)." },
        { k: "bookings", label: "Activation", u: "n", cur: a.b, prev: b ? b.b : null, info: "Unique users with booking_created (AppsFlyer): their first ride attempt." },
        { k: "rides", label: "First Ride", u: "n", cur: a.r, prev: b ? b.r : null, info: "Unique users with ride_completed (AppsFlyer)." },
        { k: "conv", label: "Install to Ride Conversion Rate", u: "pc", cur: a.conv, prev: b ? b.conv : null, info: "Activation (booking_created) ÷ Installs." },
        { k: "reg", label: "Registration Rate", u: "pc", sub: 1, cur: a.reg, prev: b ? b.reg : null, info: "Install to registration: Sign-ups ÷ Installs." },
        { k: "act", label: "Activation Rate", u: "pc", sub: 1, cur: a.act, prev: b ? b.act : null, info: "Sign-up to first ride attempt: Activation (booking_created) ÷ Sign-ups." },
        { k: "ful", label: "Fulfilment Rate", u: "pc", sub: 1, cur: a.ful, prev: b ? b.ful : null, info: "First Ride (ride_completed) ÷ Activation (booking_created)." },
        { k: "sact", label: "Successful Activation Rate", u: "pc", sub: 1, cur: a.sact, prev: b ? b.sact : null, info: "Install to completed ride: First Ride (ride_completed) ÷ Installs." }
      ].concat(f === "organic" ? [] : [
        { k: "cac", label: f === "paid" ? "CAC" : "Blended CAC", u: "p2", lo: 1, cur: a.cac, prev: b ? b.cac : null, info: f === "paid" ? "Ad spend across all ad channels ÷ paid First Rides (Google AF + Meta AF)." : "Ad spend across all ad channels (Google Ads, Meta Ads, TikTok Ads, Pokkt) ÷ all First Rides, organic included." }
      ]),
      tkey: tk, skey: function (k) { return tk(k) + "|" + cur; }, onChange: draw
    });
    var ne = Object.keys(D.errs || {});
    h += "<ul class='dk-notes'>" + (pa ? "<li>This week has AF Acqui data for " + pa + ", so it isn't complete yet; the change compares it with the full week before.</li>" : "") +
      "<li>Paid adds up the Google AF and Meta AF tabs. Organic is AF Acqui minus Paid, so it also includes any other paid channel without an AppsFlyer tab yet.</li>" +
      (f === "organic" ? "<li>CAC is hidden for organic users: no ad spend is attributed to them.</li>" : "<li>Ad spend this week: <b>" + XDK.fv("p2", a.spend) + "</b>" + (D.fx ? " (Pokkt at ₱" + D.fx.toFixed(2) + " per $1)" : "") + ". Apple Ads and AppLovin aren't connected yet, so their spend isn't included.</li>") +
      (ne.length ? "<li class='dx-err' style='margin:0'>Missing: " + ne.map(function (s) { return esc(SRC[s] || s) + " (" + esc(D.errs[s]) + ")"; }).join("; ") + ".</li>" : "") +
      "<li>Targets apply to the users filter (All, Organic or Paid). Statuses are set per week. Both are saved in this browser.</li></ul></div>";
    return h;
  }
  XDK.onPick("acq-pp", function (x) { PF.week = x; savePF(); draw(); });
  XDK.onPick("acq-f", function (x) { PF.f = x; savePF(); draw(); });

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
  /* columns by header: Date, Installs, signup_completed, booking_created, ride_completed (any order; others ignored) */
  var COLS = [["Installs", [/^installs/]], ["Sign-ups", [/signup_completed/, /sign.?up|registr/]], ["Activation", [/booking_created/, /ride_requested/]], ["First Ride", [/ride_completed/]]];
  function parseAf(text, name) {
    var rows = parseCSV(text); if (rows.length < 2) throw new Error("The file has no data rows.");
    var h = rows[0].map(function (x) { return String(x).trim().toLowerCase(); }), dc = h.indexOf("date");
    if (dc < 0 || !h.some(function (x) { return /appsflyer/.test(x); })) throw new Error("This isn't an AppsFlyer export: it needs a Date column and AppsFlyer columns.");
    var ix = COLS.map(function (c) { var k = -1; c[1].some(function (re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) { k = i; return true; } return false; }); return k; });
    var by = {}, dup = 0;
    rows.slice(1).forEach(function (r) {
      var d = ymd(r[dc]); if (!d) return; if (by[d]) dup++;
      by[d] = [d].concat(ix.map(function (i) { var v = i < 0 ? "" : String(r[i] == null ? "" : r[i]).trim().replace(/,/g, ""); return v === "" || !isFinite(+v) ? "" : +v; }));
    });
    var dates = Object.keys(by).sort().reverse(); if (!dates.length) throw new Error("No rows with a valid date.");
    return { name: name, dates: dates, rows: dates.map(function (d) { return by[d]; }), dup: dup, missing: COLS.filter(function (c, i) { return ix[i] < 0; }).map(function (c) { return c[0]; }), busy: false, err: "" };
  }
  function pick(file) {
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () { try { P = parseAf(String(rd.result || ""), file.name); msg = ""; modal(); } catch (e) { P = null; err = file.name + ": " + e.message; draw(); } };
    rd.onerror = function () { err = "Could not read " + file.name + "."; draw(); };
    rd.readAsText(file);
  }
  function modal() {
    var md = $("#modal"); if (!P) { md.innerHTML = ""; return; }
    var have = {}, n = 0; (D ? D.rows : []).forEach(function (r) { have[r.day] = 1; }); P.dates.forEach(function (d) { if (have[d]) n++; });
    var a = P.dates[P.dates.length - 1], z = P.dates[0];
    md.innerHTML = "<div class='modal imw' id='imw'><form id='imf'><h2>Import into AF Acqui</h2>" +
      "<div class='dx-sum'><div><span>File</span><b>" + esc(P.name) + "</b></div><div><span>Dates</span><b>" + XDK.dlab(a, 1) + " to " + XDK.dlab(z, 1) + " (" + P.dates.length + " day" + (P.dates.length === 1 ? "" : "s") + "), sorted newest first</b></div>" +
      (P.missing.length ? "<div><span>Not in the file</span><b>" + esc(P.missing.join(", ")) + " (left blank)</b></div>" : "") + "</div>" +
      "<div class='wrap'><table class='imt'><tr><th>Date</th>" + COLS.map(function (c) { return "<th class='n'>" + c[0] + "</th>"; }).join("") + "</tr>" +
      P.rows.slice(0, 8).map(function (r) { return "<tr>" + r.map(function (v, k) { return "<td" + (k ? " class='n'" : "") + ">" + (v === "" ? "<span class='dk-mu'>–</span>" : k ? N(v) : esc(v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div>" +
      (P.dup ? "<p class='dx-warn'>" + P.dup + " date" + (P.dup === 1 ? " appears" : "s appear") + " more than once in the file; the last row of each is used.</p>" : "") +
      "<div class='imok'>" + (D ? (n ? "<b>" + n + " of these " + P.dates.length + " dates are already in AF Acqui</b> and will be replaced by this file; " + (P.dates.length - n) + " are new." : "None of these dates are in AF Acqui yet, so every row is added.") : "Any of these dates already in AF Acqui will be replaced by this file.") +
      " Other dates are left alone, and the tab is re-sorted newest date first.</div>" +
      (P.err ? "<p class='dx-err'>" + esc(P.err) + "</p>" : "") +
      "<div class='btns'><button class='btn pri' type='submit'" + (P.busy ? " disabled" : "") + ">" + (P.busy ? "Importing…" : "Confirm: import into AF Acqui") + "</button><button class='btn' type='button' id='imx'" + (P.busy ? " disabled" : "") + ">Cancel</button></div></form></div>";
    function close() { if (P && P.busy) return; P = null; md.innerHTML = ""; }
    $("#imx").onclick = close;
    $("#imw").onclick = function (e) { if (e.target.id === "imw") close(); };
    $("#imf").onsubmit = function (e) {
      e.preventDefault(); if (P.busy) return; P.busy = true; P.err = ""; modal();
      fetch(XPM.url(), { method: "POST", body: JSON.stringify({ token: XPM.token(), action: "acq_import", dates: P.dates, rows: P.rows }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version so it can import into AF Acqui" : (j && j.error) || "The script returned an error");
        msg = "Imported " + j.dates + " day" + (j.dates === 1 ? "" : "s") + " into AF Acqui: " + j.newDates + " new, " + j.replacedDates + " replaced. The tab now has " + N(j.total) + " rows, newest first.";
        P = null; md.innerHTML = ""; sync();
      }).catch(function (x) { P.busy = false; P.err = "Import failed (" + x.message + "). Nothing was changed if the sheet couldn't be reached."; modal(); });
    };
  }

  function draw() {
    var m = $("#main"); if (!m || XPM.locked) return;
    if (!$("#dxv")) m.innerHTML = "<div class='view' id='dxv'></div>"; /* the page fades in once, not on every redraw */
    var rows = D ? D.rows : [], last = rows[rows.length - 1];
    var st = busy ? "Loading AppsFlyer and ad spend…" : err || (D ? "AF Acqui: " + (rows.length ? XDK.dlab(rows[0].day, 1) + " to " + XDK.dlab(last.day, 1) + " · " : "") + "refreshed " + stamp(D.at) : "Press Refresh to load the AF Acqui tab.");
    var h = "<div class='top'><div><h1>Acquisition</h1><p class='sub" + (err && !busy ? " err" : "") + "'>" + esc(st) + "</p></div><div class='btns'>" + (XPM.canImport() ? "<label class='btn dx-file'>Import CSV<input type='file' id='imp' accept='.csv,text/csv'" + (busy ? " disabled" : "") + "></label>" : "") + "<button class='btn pri' id='rf'" + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Refresh") + "</button></div></div>";
    if (msg) h += "<p class='dx-ok'>" + esc(msg) + "</p>";
    h += dash();
    if (rows.length) {
      var open = $("#dxv details.dk-raw") && $("#dxv details.dk-raw").open;
      h += "<div class='card'><details class='dk-raw'" + (open ? " open" : "") + "><summary>Raw rows in AF Acqui (" + N(rows.length) + " days)</summary><div class='wrap rw'><table><tr><th>Date</th><th class='n'>Installs</th><th class='n'>Sign-ups</th><th class='n'>First rides</th><th class='n'>Bookings created</th><th class='n'>Paid installs</th><th class='n'>Ad spend</th></tr>" +
        rows.slice().reverse().map(function (r) { var p = D.paid[r.day] || {}; return "<tr><td>" + XDK.dlab(r.day, 1) + "</td><td class='n'>" + N(r.installs) + "</td><td class='n'>" + N(r.signups) + "</td><td class='n'>" + N(r.rides) + "</td><td class='n'>" + N(r.bookings) + "</td><td class='n'>" + N(p.installs) + "</td><td class='n'>" + XDK.fv("p2", D.spend[r.day] || 0) + "</td></tr>"; }).join("") + "</table></div></details></div>";
    }
    $("#dxv").innerHTML = h;
    $("#rf").onclick = sync;
    if ($("#imp")) $("#imp").onchange = function () { var f = this.files && this.files[0]; this.value = ""; err = ""; pick(f); };
  }

  XPM.reentrant = true;
  XPM.onLock(function () { D = null; P = null; err = msg = ""; busy = false; });
  XPM.ready(function () { load(); draw(); sync(); });
})();
