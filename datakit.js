/* Xpress Marketing: shared pieces for the Data dashboards (Acquisition, Request Fulfilment). Load after shell.js, before the page script.
 *   XDK.dd(id, options, value)          dropdown (same look as the main app's); XDK.onPick(id, fn) gets the picked value
 *   XDK.seg(id, options, value)         segmented buttons;                     XDK.onPick(id, fn) as well
 *   XDK.picker(id, view, keys, cur)     period picker: ‹ [period ▾] ›, listing only periods that have data
 *   XDK.table(o)                        KPI table: Metric | This … | Last … | Change (%) | Target | Status
 *   XDK.period helpers                  XDK.pkey(day, view), XDK.plabel(key, view), XDK.pdays(key, view), XDK.prev(key, view)
 * Targets and statuses are set by hand in the table and kept in this browser (localStorage "xpm_dtargets"). */
(function () {
  "use strict";
  var SKEY = "xpm_dtargets", picks = {};
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function N(n) { return Math.round(n || 0).toLocaleString("en-US"); }
  function fv(u, v) {
    if (v == null || !isFinite(v)) return "—";
    if (u === "pc") return v.toFixed(1) + "%";
    if (u === "x2") return v.toFixed(2) + "×"; // a ratio, e.g. requests per user
    if (u === "n1") return v.toLocaleString("en-US", { maximumFractionDigits: 1 }); // an average, e.g. Drivers per day
    if (u === "p2") return "₱" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return N(v);
  }
  function has(v) { return v != null && v !== "" && isFinite(v); }

  /* ---------- dates and periods (keys: day "2026-12-03", week = its Monday "2026-11-30", month "2026-12") ---------- */
  function ms(s) { var a = s.split("-"); return Date.UTC(+a[0], +a[1] - 1, +(a[2] || 1)); }
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function addD(s, n) { return iso(ms(s) + n * 864e5); }
  function pkey(d, v) { if (v === "month") return d.slice(0, 7); if (v === "week") return addD(d, -((new Date(ms(d)).getUTCDay() + 6) % 7)); return d; }
  function pdays(k, v) {
    if (v === "day") return [k];
    var out = [], s = v === "week" ? k : k + "-01", n = v === "week" ? 7 : new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
    for (var i = 0; i < n; i++) out.push(addD(s, i));
    return out;
  }
  function prev(k, v) { if (v === "day") return addD(k, -1); if (v === "week") return addD(k, -7); var t = new Date(ms(k)); return iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1)).slice(0, 7); }
  function dlab(s, y) { return new Date(ms(s)).toLocaleDateString("en-US", y ? { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" }); }
  function plabel(k, v) {
    if (v === "day") return new Date(ms(k)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    if (v === "week") { var e = addD(k, 6); return dlab(k, k.slice(0, 4) !== e.slice(0, 4)) + " – " + dlab(e, 1); }
    return new Date(ms(k)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  }
  var VW = { day: ["This Day", "Previous Day", "DoD"], week: ["This Week", "Last Week", "WoW"], month: ["This Month", "Last Month", "MoM"] };

  /* ---------- storage for targets and statuses ---------- */
  function db() { try { var o = JSON.parse(localStorage.getItem(SKEY)) || {}; o.t = o.t || {}; o.s = o.s || {}; return o; } catch (e) { return { t: {}, s: {} }; } }
  function dbSet(kind, key, v) { var o = db(); if (v == null || v === "") delete o[kind][key]; else o[kind][key] = v; try { localStorage.setItem(SKEY, JSON.stringify(o)); } catch (e) {} }

  /* ---------- dropdowns, segmented buttons, period picker ---------- */
  function dd(id, opts, val, cls) {
    var c = opts.filter(function (o) { return o[0] === val; })[0] || opts[0];
    return "<div class='dd dkd" + (cls ? " " + cls : "") + "' id='" + id + "' data-val='" + esc(c[0]) + "'><button type='button' class='ddb' title='" + esc(c[1]) + "'><span>" + esc(c[3] || c[1]) + "</span><i>▾</i></button><div class='ddl'>" +
      opts.map(function (o) { return "<button type='button' class='ddo" + (o[0] === c[0] ? " on" : "") + "' data-v='" + esc(o[0]) + "'>" + esc(o[1]) + (o[2] ? " <small>" + esc(o[2]) + "</small>" : "") + "</button>"; }).join("") + "</div></div>";
  }
  function seg(id, opts, val) {
    return "<span class='seg dk-seg' id='" + id + "'>" + opts.map(function (o) { return "<button type='button' data-sv='" + esc(o[0]) + "' class='" + (o[0] === val ? "on" : "") + "'>" + esc(o[1]) + "</button>"; }).join("") + "</span>";
  }
  /* keys: periods with data, oldest first; part(key) → text such as "4 of 7 days" for a period that isn't complete */
  function picker(id, view, keys, cur, part) {
    var i = keys.indexOf(cur), opts = keys.slice().reverse().map(function (k) { return [k, plabel(k, view), part ? part(k) : ""]; });
    return "<div class='dk-pp' id='" + id + "'><button type='button' class='btn dk-ar' data-pp='-1'" + (i <= 0 ? " disabled" : "") + " aria-label='Previous'>‹</button>" +
      dd(id + "-dd", opts.length ? opts : [["", "No data"]], cur, "dk-ppd") +
      "<button type='button' class='btn dk-ar' data-pp='1'" + (i < 0 || i >= keys.length - 1 ? " disabled" : "") + " aria-label='Next'>›</button></div>";
  }
  function onPick(id, fn) { picks[id] = fn; }
  document.addEventListener("click", function (e) {
    /* only this kit's dropdowns (.dkd): app.js runs its own on the same page */
    var b = e.target.closest(".dkd > .ddb"), o = e.target.closest(".dkd .ddo"), sv = e.target.closest(".dk-seg button"), pp = e.target.closest("[data-pp]");
    document.querySelectorAll(".dd.dkd.open").forEach(function (d) { if (!b || d !== b.parentNode) d.classList.remove("open"); });
    if (!e.target.closest(".dk-sm")) document.querySelectorAll(".dk-sm").forEach(function (m) { if (!e.target.closest(".dk-st") || m.parentNode !== e.target.closest(".dk-st").parentNode) m.remove(); });
    if (!e.target.closest(".dk-i")) document.querySelectorAll(".dk-i.open").forEach(function (x) { x.classList.remove("open"); });
    if (b) { b.parentNode.classList.toggle("open"); return; }
    if (o) {
      var d = o.closest(".dd"); d.classList.remove("open");
      var id = d.id.replace(/-dd$/, ""); if (picks[id]) picks[id](o.dataset.v); else if (picks[d.id]) picks[d.id](o.dataset.v);
      return;
    }
    if (sv) { var s = sv.parentNode; if (picks[s.id]) picks[s.id](sv.dataset.sv); return; }
    if (pp && !pp.disabled) {
      var w = pp.closest(".dk-pp"), list = Array.prototype.map.call(w.querySelectorAll(".ddo"), function (x) { return x.dataset.v; }).reverse(), cur = w.querySelector(".dd").dataset.val, j = list.indexOf(cur) + +pp.dataset.pp;
      if (j >= 0 && j < list.length && picks[w.id]) picks[w.id](list[j]);
      return;
    }
    var inf = e.target.closest(".dk-i"); if (inf) inf.classList.toggle("open");
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { document.querySelectorAll(".dd.open").forEach(function (d) { d.classList.remove("open"); }); document.querySelectorAll(".dk-sm").forEach(function (m) { m.remove(); }); } });

  /* ---------- KPI table ----------
     o = { id, view, cur, prev, rows: [{ k, label, info, u ("n" | "pc" | "p2"), cur, prev, lo (lower is better), na (text when it doesn't apply) }],
           tkey(k) → storage key of that row's target, skey(k) → storage key of its status, curNote, prevNote, onChange } */
  var ST = { ok: ["✓", "On Track"], risk: ["!", "At Risk"], blocked: ["✕", "Blocked"] }, TABLES = {};
  function chg(r) {
    if (r.na || r.cur == null || r.prev == null || !isFinite(r.cur) || !isFinite(r.prev)) return "<span class='dk-mu'>—</span>";
    if (!r.prev) return r.cur ? "<span class='dk-mu'>new</span>" : "<span class='dk-mu'>0.0%</span>";
    var d = (r.cur - r.prev) / Math.abs(r.prev) * 100, good = r.lo ? d < 0 : d > 0, flat = Math.abs(d) < 0.05;
    return "<span class='dk-ch " + (flat ? "" : good ? "good" : "bad") + "'>" + (flat ? "–" : d > 0 ? "▲" : "▼") + " " + Math.abs(d).toFixed(1) + "%</span>";
  }
  function table(o) {
    TABLES[o.id] = o;
    var t = db(), c = VW[o.view] || VW.week;
    var h = "<div class='wrap'><table class='dk-t' id='" + o.id + "'><thead><tr><th>Metric</th><th class='n'>" + c[0] + (o.curNote ? "<small>" + esc(o.curNote) + "</small>" : "") + "</th><th class='n'>" + c[1] + (o.prevNote ? "<small>" + esc(o.prevNote) + "</small>" : "") + "</th><th class='n'>" + c[2] + " Change (%)</th><th class='n'>Target</th><th>Status</th></tr></thead><tbody>";
    /* sub rows (r.sub) sit under the row above them, always open */
    var fold = folds(), par = null, kids = {};
    o.rows.forEach(function (r) { if (r.sub && par) kids[par] = 1; else if (!r.sub) par = r.k; });
    par = null;
    o.rows.forEach(function (r) {
      var tv = t.t[o.tkey(r.k)], sv = t.s[o.skey(r.k)], s = ST[sv];
      if (!r.sub) par = r.k;
      var shut = false, tog = false; /* sub rows are always shown under their metric (no fold toggle) */
      h += "<tr data-k='" + esc(r.k) + "'" + (r.sub ? " class='dk-sub" + (shut ? " dk-shut" : "") + "' data-pk='" + esc(par) + "'" : "") + "><td class='dk-m'>" +
        esc(r.label) + (tog ? "<button type='button' class='dk-fold' data-fk='" + esc(o.id + "|" + r.k) + "' aria-expanded='" + (fold[o.id + "|" + r.k] ? "false" : "true") + "' aria-label='Show or hide the metrics under " + esc(r.label) + "' title='Show or hide the metrics under this one'>" + CHEV + "</button>" : "") +
          (tog ? "<span class='dk-cnt'>" + o.rows.filter(function (x, j) { return x.sub && j > o.rows.indexOf(r) && o.rows.slice(o.rows.indexOf(r) + 1, j).every(function (y) { return y.sub; }); }).length + "</span>" : "") + (r.info ? " <span class='dk-i' tabindex='0' role='button' aria-label='About " + esc(r.label) + "'>" + INFO + "<span class='dk-tip' role='tooltip'>" + esc(r.info) + "</span></span>" : "") + "</td>" +
        "<td class='n dk-v'>" + (r.na ? "<span class='dk-mu' title='" + esc(r.na) + "'>—</span>" : fv(r.u, r.cur)) + "</td><td class='n'>" + (r.na ? "<span class='dk-mu'>—</span>" : fv(r.u, r.prev)) + "</td><td class='n'>" + chg(r) + "</td>" +
        "<td class='n dk-tc'><button type='button' class='dk-tb" + (has(tv) ? "" : " empty") + "' data-tg='" + esc(r.k) + "' data-u='" + r.u + "' title='Set target'>" + (has(tv) ? (r.lo ? "≤ " : "") + fv(r.u, +tv) : "Set target") + "</button></td>" +
        "<td class='dk-sc'><button type='button' class='dk-st " + (s ? sv : "none") + "' data-sg='" + esc(r.k) + "' aria-haspopup='menu'>" + (s ? "<b>" + s[0] + "</b>" + s[1] : "Set status") + "</button></td></tr>";
    });
    return h + "</tbody></table></div>";
  }
  var FKEY = "xpm_dk_fold";
  /* icons: an info "i" in a circle, and the chevron that folds sub rows (both drawn in currentColor) */
  var INFO = "<svg viewBox='0 0 16 16' width='15' height='15' aria-hidden='true'><circle class='bg' cx='8' cy='8' r='7'/><circle cx='8' cy='8' r='6.6' fill='none' stroke='currentColor' stroke-width='1.3'/><circle cx='8' cy='4.9' r='.95' fill='currentColor'/><path d='M8 7.2v4.3' stroke='currentColor' stroke-width='1.5' stroke-linecap='round'/></svg>";
  var CHEV = "<svg viewBox='0 0 16 16' width='14' height='14' aria-hidden='true'><path d='M4.25 6.25 8 10l3.75-3.75' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'/></svg>";
  function folds() { try { return JSON.parse(localStorage.getItem(FKEY)) || {}; } catch (e) { return {}; } }
  /* table interactions: folding sub rows, pencil-free target editing and the status menu (one listener for every table) */
  document.addEventListener("click", function (e) {
    var fb = e.target.closest(".dk-fold");
    if (fb) {
      var f = folds(), k = fb.dataset.fk, shut = !f[k], tr0 = fb.closest("tr");
      if (shut) f[k] = 1; else delete f[k];
      try { localStorage.setItem(FKEY, JSON.stringify(f)); } catch (x) {}
      fb.setAttribute("aria-expanded", shut ? "false" : "true");
      tr0.closest("tbody").querySelectorAll("tr.dk-sub[data-pk='" + tr0.dataset.k + "']").forEach(function (x) { x.classList.toggle("dk-shut", shut); });
      return;
    }
    var tb = e.target.closest(".dk-tb"), sb = e.target.closest(".dk-st"), mi = e.target.closest(".dk-sm button");
    if (mi) {
      var tr = mi.closest("tr"), o = TABLES[mi.closest("table").id]; if (!o) return;
      dbSet("s", o.skey(tr.dataset.k), mi.dataset.s || null); if (o.onChange) o.onChange(); return;
    }
    if (sb) {
      var open = sb.parentNode.querySelector(".dk-sm"); if (open) { open.remove(); return; }
      var m = document.createElement("div"); m.className = "dk-sm"; m.setAttribute("role", "menu");
      m.innerHTML = Object.keys(ST).map(function (k) { return "<button type='button' role='menuitem' data-s='" + k + "'><span class='dk-st " + k + "'><b>" + ST[k][0] + "</b>" + ST[k][1] + "</span></button>"; }).join("") + "<button type='button' role='menuitem' data-s='' class='clr'>Clear status</button>";
      sb.parentNode.appendChild(m); return;
    }
    if (tb) editTarget(tb);
  });
  function editTarget(btn) {
    var tr = btn.closest("tr"), o = TABLES[btn.closest("table").id]; if (!o) return;
    var key = o.tkey(tr.dataset.k), cur = db().t[key], u = btn.dataset.u, cell = btn.parentNode;
    cell.innerHTML = "<span class='dk-tin'>" + (u === "p2" ? "<i>₱</i>" : "") + "<input type='number' step='any' min='0' inputmode='decimal' value='" + (has(cur) ? cur : "") + "' placeholder='No target' aria-label='Target'>" + (u === "pc" ? "<i>%</i>" : "") + "</span>";
    var i = cell.querySelector("input"), done = 0; i.focus(); i.select();
    function end(save) {
      if (done) return; done = 1;
      if (save) { var v = i.value.trim(); dbSet("t", key, v === "" || isNaN(+v) ? null : Math.max(0, +v)); }
      if (o.onChange) o.onChange();
    }
    i.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); end(1); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(0); } };
    i.onblur = function () { end(1); };
  }


  /* ---------- date range filter, scorecards and a line chart (Acquisition, Request Fulfilment) ---------- */
  var RANGES = [["7", "Last 7 days"], ["14", "Last 14 days"], ["30", "Last 30 days"], ["tm", "This month"], ["lm", "Last month"], ["all", "All time"], ["c", "Custom"]];
  function span(a, b) { var out = []; if (!a || !b || a > b) return out; for (var d = a; d <= b && out.length < 3000; d = addD(d, 1)) out.push(d); return out; }
  function mStart(d) { return d.slice(0, 8) + "01"; }
  function mEnd(d) { var y = +d.slice(0, 4), m = +d.slice(5, 7); return d.slice(0, 8) + ("0" + new Date(Date.UTC(y, m, 0)).getUTCDate()).slice(-2); }
  /* days: every day with data, oldest first; p: { rng, from, to }. Returns the range and the period just before it. */
  function range(days, p) {
    var last = days[days.length - 1], first = days[0], r = p.rng || "30", a, b, pa, pb;
    if (!last) return null;
    if (/^\d+$/.test(r)) { b = last; a = addD(last, 1 - +r); }
    else if (r === "tm") { b = last; a = mStart(last); }
    else if (r === "lm") { b = addD(mStart(last), -1); a = mStart(b); }
    else if (r === "c") { a = p.from || addD(last, -29); b = p.to || last; if (a > b) { var t = a; a = b; b = t; } }
    else { a = first; b = last; }
    var len = span(a, b).length;
    if (r === "tm") { pa = prev(a.slice(0, 7), "month") + "-01"; pb = addD(pa, len - 1); if (pb > mEnd(pa)) pb = mEnd(pa); }
    else if (r === "lm") { pa = prev(a.slice(0, 7), "month") + "-01"; pb = mEnd(pa); }
    else if (r !== "all") { pb = addD(a, -1); pa = addD(a, -len); }
    return { a: a, b: b, pa: pa, pb: pb, days: span(a, b), pdays: pa ? span(pa, pb) : [] };
  }
  function rlab(a, b) { return a === b ? dlab(a, 1) : dlab(a, a.slice(0, 4) !== b.slice(0, 4)) + " – " + dlab(b, 1); }
  /* the filter row: Dates (with From/To for Custom), anything extra, and the range label on the right */
  function rangeBar(id, p, R, extra) {
    return "<div class='dk-bar acq-fb'><div class='dk-f'><span>Dates</span>" + dd(id + "-rg", RANGES, p.rng || "30") + "</div>" +
      (p.rng === "c" ? "<div class='dk-f'><span>From</span><input type='date' id='" + id + "-from' value='" + esc(R.a) + "'></div><div class='dk-f'><span>To</span><input type='date' id='" + id + "-to' value='" + esc(R.b) + "'></div>" : "") +
      (extra || "") + "<p class='acq-rl'>" + esc(rlab(R.a, R.b)) + (R.pdays.length ? " <small>vs " + esc(rlab(R.pa, R.pb)) + "</small>" : "") + "</p></div>";
  }
  /* wires the Dates dropdown and From/To boxes; p is saved by save() and the page redrawn by redraw() */
  function rangeWire(id, p, save, redraw, cur) {
    onPick(id + "-rg", function (x) { if (x === p.rng) return; p.rng = x; if (x === "c" && !p.from) { var r = cur(); p.from = r ? r.a : ""; p.to = r ? r.b : ""; } save(); redraw(); });
    ["from", "to"].forEach(function (k) { var i = document.getElementById(id + "-" + k); if (i) i.onchange = function () { if (/^\d{4}-\d\d-\d\d$/.test(i.value) && p[k] !== i.value) { p[k] = i.value; save(); redraw(); } }; });
  }
  function money(v) { if (v == null || !isFinite(v)) return "—"; var a = Math.abs(v); return "₱" + (a >= 1e6 ? (v / 1e6).toFixed(1) + "M" : a >= 1e4 ? (v / 1e3).toFixed(1) + "k" : Math.round(v).toLocaleString("en-US")); }
  /* multi-select buttons (same look as seg): every value in sel is on; XDK.onPick(id, fn) gets the value clicked */
  /* several-at-once chips; colors (optional) = { key: "#hex" } gives each chip a dot in its line's colour */
  function multi(id, opts, sel, colors) {
    return "<span class='seg dk-seg dk-multi' id='" + id + "' role='group'>" + opts.map(function (o) { var on = sel.indexOf(o[0]) > -1, c = colors && colors[o[0]]; return "<button type='button' data-sv='" + esc(o[0]) + "' class='" + (on ? "on" : "") + "' aria-pressed='" + on + "'" + (c ? " style='--mc:" + c + "'" : "") + "><i aria-hidden='true'></i>" + esc(o[1]) + "</button>"; }).join("") + "</span>";
  }
  /* toggles v in list, never leaving it empty */
  function toggle(list, v) { var i = list.indexOf(v); if (i < 0) return list.concat([v]); return list.length > 1 ? list.filter(function (x) { return x !== v; }) : list; }
  function kpi(label, u, cur, pv, lo, info, sub) {
    var v = u === "p2" ? money(cur) : fv(u, cur), dl;
    if (pv != null && cur != null && isFinite(pv) && isFinite(cur)) {
      if (!pv) dl = cur ? "<em class='dl'>new vs previous period</em>" : "<em class='dl'>no change</em>";
      else { var d = (cur - pv) / Math.abs(pv) * 100, good = lo ? d < 0 : d > 0, flat = Math.abs(d) < 0.05; dl = "<em class='dl " + (flat ? "" : good ? "good" : "bad") + "'>" + (flat ? "–" : d > 0 ? "▲" : "▼") + " " + Math.abs(d).toFixed(1) + "% vs previous</em>"; }
    } else dl = "<em class='dl'>&nbsp;</em>";
    return "<div class='kpi' title='" + esc((info || "") + (u === "p2" && cur != null && isFinite(cur) ? " (" + fv("p2", cur) + ")" : "")) + "'><span>" + esc(label) + "</span><b>" + v + (sub ? " <small class='dk-ks'>" + esc(sub) + "</small>" : "") + "</b>" + dl + "</div>";
  }
  /* a row of scorecards, as many columns as cards */
  function kpis(list, cols) { list = list.filter(Boolean); return "<div class='grid cmp dk-kr' style='grid-template-columns:repeat(" + (cols || list.length) + ",minmax(0,1fr))'>" + list.join("") + "</div>"; }

  /* line chart drawn into el at its current width. o = { labels: [x…], xl(label) → short text, series: [{ name, color, vals: [..], dash }],
     fmt(v) → value text, yfmt(v) → axis text, height }. Hover (or touch) shows a crosshair and every series' value. */
  function line(el, o) {
    if (!el) return;
    var W = Math.max(280, el.clientWidth || 600), H = o.height || 240, L = 46, R = 14, T = 12, B = 26, n = o.labels.length;
    var mx = 0; o.series.forEach(function (s) { s.vals.forEach(function (v) { if (v != null && isFinite(v) && v > mx) mx = v; }); });
    if (!n || !mx) { el.innerHTML = "<div class='empty'>Nothing to show for this range.</div>"; return; }
    var st = Math.pow(10, Math.floor(Math.log10(mx / 4))), nice = [1, 2, 2.5, 5, 10].map(function (k) { return k * st; }).filter(function (k) { return mx / k <= 5; })[0] || st * 10, top = Math.ceil(mx / nice) * nice;
    function x(i) { return L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)); }
    function y(v) { return T + (H - T - B) * (1 - v / top); }
    var svg = "<svg width='" + W + "' height='" + H + "' class='dk-ln' role='img' aria-label='" + esc(o.label || "Line chart") + "'>";
    for (var g = 0; g <= top + 1e-9; g += nice) svg += "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + y(g).toFixed(1) + "' y2='" + y(g).toFixed(1) + "' class='gr'/><text x='" + (L - 6) + "' y='" + (y(g) + 4).toFixed(1) + "' text-anchor='end'>" + esc((o.yfmt || o.fmt)(g)) + "</text>";
    var every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L - R) / 64))));
    o.labels.forEach(function (lb, i) { if (i % every === 0 || i === n - 1 && n - 1 - Math.floor((n - 1) / every) * every > every / 2) svg += "<text x='" + x(i).toFixed(1) + "' y='" + (H - 8) + "' text-anchor='middle'>" + esc(o.xl ? o.xl(lb) : lb) + "</text>"; });
    o.series.forEach(function (s) {
      var d = "", pen = false;
      s.vals.forEach(function (v, i) { if (v == null || !isFinite(v)) { pen = false; return; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); pen = true; });
      svg += "<path d='" + d + "' fill='none' stroke='" + s.color + "' stroke-width='2' stroke-linejoin='round' stroke-linecap='round'" + (s.dash ? " stroke-dasharray='5 4'" : "") + "/>";
    });
    svg += "<line class='xh' y1='" + T + "' y2='" + (H - B) + "' x1='-9' x2='-9'/></svg>";
    var lg = o.series.length > 1 && !o.nolegend ? "<div class='dk-lg'>" + o.series.map(function (s) { return "<span><i style='background:" + s.color + "'></i>" + esc(s.name) + "</span>"; }).join("") + "</div>" : "";
    el.innerHTML = lg + "<div class='dk-lw'>" + svg + "<div class='dk-tt' hidden></div></div>";
    var sv = el.querySelector("svg"), tt = el.querySelector(".dk-tt"), xh = el.querySelector(".xh");
    function at(ev) {
      var r = sv.getBoundingClientRect(), px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      var i = n === 1 ? 0 : Math.round((px - L) / ((W - L - R) / (n - 1))); i = Math.max(0, Math.min(n - 1, i));
      xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.style.visibility = "visible";
      tt.innerHTML = "<b>" + esc(o.tl ? o.tl(o.labels[i]) : o.labels[i]) + "</b>" + o.series.filter(function (s) { /* skipNull: leave out lines with no value here (e.g. real vs forecast); notip[i]: a joining point that belongs to another line */
        var v = s.vals[i]; return !(o.skipNull && (v == null || !isFinite(v))) && !(s.notip && s.notip[i]); }).map(function (s) { var v = s.vals[i]; return "<span><i style='background:" + s.color + "'></i>" + esc(s.name) + "<em>" + (v == null || !isFinite(v) ? "–" : esc(s.tips && s.tips[i] != null ? s.tips[i] : o.fmt(v))) + "</em></span>"; }).join("");
      tt.hidden = false; var tw = tt.offsetWidth; tt.style.left = Math.min(W - tw - 4, Math.max(4, x(i) + 12 + tw > W ? x(i) - tw - 12 : x(i) + 12)) + "px";
    }
    sv.addEventListener("mousemove", at); sv.addEventListener("touchstart", at, { passive: true }); sv.addEventListener("touchmove", at, { passive: true });
    sv.addEventListener("mouseleave", function () { tt.hidden = true; xh.style.visibility = ""; xh.setAttribute("x1", -9); xh.setAttribute("x2", -9); });
  }

  /* ---------- export: any card as a PNG, the whole page as a PDF ----------
     html-to-image draws the page through the browser itself (so every CSS colour and font comes out as on screen); jsPDF builds the PDF.
     Both load from a CDN the first time they're used. */
  var XLIB = { img: ["https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js", function () { return window.htmlToImage; }],
    pdf: ["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", function () { return window.jspdf; }] }, XP = {};
  function xlib(k) {
    if (XLIB[k][1]()) return Promise.resolve();
    return XP[k] || (XP[k] = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = XLIB[k][0]; s.onload = function () { XLIB[k][1]() ? ok() : no(new Error("library missing")); };
      s.onerror = function () { delete XP[k]; no(new Error("Couldn't load the " + (k === "pdf" ? "PDF" : "image") + " library. Check your connection.")); }; document.head.appendChild(s);
    }));
  }
  var XICO = "<svg viewBox='0 0 24 24' width='15' height='15' aria-hidden='true' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M12 4v11M7 10l5 5 5-5M5 20h14'/></svg>";
  function fname(t) { return String(t || "export").replace(/[^\w\s.-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "export"; }
  function bg() { return getComputedStyle(document.body).backgroundColor || "#ffffff"; }
  function keep(n) { return !(n.classList && (n.classList.contains("dk-xb") || n.classList.contains("dk-tt") || n.classList.contains("dk-xbar"))); }
  function snap(el, o) {
    o = o || {};
    var opt = { pixelRatio: o.ratio || 2, backgroundColor: o.bg || getComputedStyle(el).backgroundColor || bg(), filter: keep, cacheBust: true };
    if (o.width) { opt.width = o.width; opt.style = { width: o.width + "px" }; }
    return xlib("img").then(function () { return window.htmlToImage.toCanvas(el, opt); })
      .catch(function (e) { if (/library/.test(e.message)) throw e; opt.skipFonts = true; return window.htmlToImage.toCanvas(el, opt); }); /* fonts that can't be read: draw without embedding them */
  }
  function save(blob, name) { var a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
  function cardName(c, page) { var h = c.querySelector("h2,h3"); return fname(page + " - " + (h ? h.childNodes[0] ? h.childNodes[0].textContent : h.textContent : "card")); }
  /* adds a PNG button to every card in root (call after each redraw); page = name used in file names */
  function exportable(root, page) {
    if (!root) return;
    root.classList.add("dk-exp");
    root.querySelectorAll(".card,.chart-card").forEach(function (c) {
      if (c.querySelector(":scope > .dk-xb") || c.closest(".chart-card,.card") !== c || c.parentNode.closest(".card,.chart-card")) return;
      if (!c.textContent.trim()) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "dk-xb"; b.title = "Download this card as a PNG"; b.setAttribute("aria-label", "Download this card as a PNG"); b.innerHTML = XICO;
      b.onclick = function (e) {
        e.stopPropagation(); if (b.disabled) return; b.disabled = true; b.classList.add("busy");
        snap(c).then(function (cv) { return new Promise(function (ok) { cv.toBlob(ok, "image/png"); }); }).then(function (bl) { save(bl, cardName(c, page) + ".png"); })
          .catch(function (x) { alert("Couldn't make the PNG: " + x.message); }).then(function () { b.disabled = false; b.classList.remove("busy"); });
      };
      c.appendChild(b);
    });
  }
  /* the whole view as an A4 PDF: each block (header, cards, chart rows) is drawn on its own and laid onto the pages,
     so pages only break between cards; a block taller than a page is split across pages */
  function pagePdf(el, page, btn) {
    if (btn) { btn.disabled = true; btn.classList.add("busy"); }
    var kids = [].filter.call(el.children, function (k) { return k.offsetHeight && keep(k); }), col = bg();
    var shots = [], chain = xlib("pdf");
    kids.forEach(function (k) { chain = chain.then(function () { return snap(k, { bg: col, ratio: 1.6 }); }).then(function (cv) { shots.push({ cv: cv, w: k.offsetWidth }); }); });
    return chain.then(function () {
      var pdf = new window.jspdf.jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true }), pw = 210, ph = 297, m = 8, iw = pw - 2 * m, gap = 4, y = m;
      function paint() { pdf.setFillColor(col); pdf.rect(0, 0, pw, ph, "F"); }
      paint();
      shots.forEach(function (s, n) {
        var mmPerPx = iw / s.w, k = s.cv.width / s.w, hmm = s.cv.height / k * mmPerPx;
        if (y > m && y + hmm > ph - m && hmm <= ph - 2 * m) { pdf.addPage(); paint(); y = m; }
        var done = 0;
        while (done < hmm - 0.01) {
          var room = ph - m - y; if (room < 10) { pdf.addPage(); paint(); y = m; room = ph - 2 * m; }
          var part = Math.min(room, hmm - done), sy = Math.floor(done / mmPerPx * k), sh = Math.max(1, Math.round(part / mmPerPx * k));
          var c = document.createElement("canvas"); c.width = s.cv.width; c.height = sh;
          var g = c.getContext("2d"); g.fillStyle = col; g.fillRect(0, 0, c.width, sh); g.drawImage(s.cv, 0, sy, s.cv.width, sh, 0, 0, s.cv.width, sh);
          pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", m, y, iw, part);
          done += part; y += part; if (done < hmm - 0.01) { pdf.addPage(); paint(); y = m; }
        }
        y += gap;
      });
      pdf.save(fname(page + " " + new Date().toISOString().slice(0, 10)) + ".pdf");
    }).catch(function (x) { alert("Couldn't make the PDF: " + x.message); }).then(function () { if (btn) { btn.disabled = false; btn.classList.remove("busy"); } });
  }
  var PDFICO = "<svg viewBox='0 0 24 24' width='16' height='16' aria-hidden='true' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'><path d='M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z'/><path d='M14 3v5h5M12 11v6M9 14l3 3 3-3'/></svg>";
  function pdfBtn(id) { return "<button class='btn dk-pdf' id='" + id + "' type='button' title='Save this whole view as a PDF'>" + PDFICO + "<span>PDF</span></button>"; }
  window.XDK = { tget: function (k) { return db().t[k]; }, tset: function (k, v) { dbSet("t", k, v); }, multi: multi, toggle: toggle, exportable: exportable, pagePdf: pagePdf, pdfBtn: pdfBtn, RANGES: RANGES, range: range, rlab: rlab, rangeBar: rangeBar, rangeWire: rangeWire, money: money, kpi: kpi, kpis: kpis, line: line, span: span, esc: esc, N: N, fv: fv, has: has, addD: addD, pkey: pkey, pdays: pdays, prev: prev, plabel: plabel, dlab: dlab, VW: VW, dd: dd, seg: seg, picker: picker, onPick: onPick, table: table, db: db };
})();
