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
    return "<div class='dd" + (cls ? " " + cls : "") + "' id='" + id + "' data-val='" + esc(c[0]) + "'><button type='button' class='ddb'><span>" + esc(c[1]) + "</span><i>▾</i></button><div class='ddl'>" +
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
    var b = e.target.closest(".ddb"), o = e.target.closest(".ddo"), sv = e.target.closest(".dk-seg button"), pp = e.target.closest("[data-pp]");
    document.querySelectorAll(".dd.open").forEach(function (d) { if (!b || d !== b.parentNode) d.classList.remove("open"); });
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
    /* sub rows (r.sub) fold under the row above them; the open/closed state is remembered per table and row */
    var fold = folds(), par = null, kids = {};
    o.rows.forEach(function (r) { if (r.sub && par) kids[par] = 1; else if (!r.sub) par = r.k; });
    par = null;
    o.rows.forEach(function (r) {
      var tv = t.t[o.tkey(r.k)], sv = t.s[o.skey(r.k)], s = ST[sv];
      if (!r.sub) par = r.k;
      var fk = o.id + "|" + par, shut = r.sub && par && fold[fk], tog = !r.sub && kids[r.k];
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

  window.XDK = { esc: esc, N: N, fv: fv, has: has, addD: addD, pkey: pkey, pdays: pdays, prev: prev, plabel: plabel, dlab: dlab, VW: VW, dd: dd, seg: seg, picker: picker, onPick: onPick, table: table, db: db };
})();
