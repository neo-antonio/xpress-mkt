/* Xpress Marketing: Asset Requests (standalone page; sign-in and sidebar come from shell.js).
   Reads and edits the "Active" tab of the Asset Requests sheet through its own Apps Script web app (AssetRequests.gs).
   The Content Calendar sends posts here as "Socials" requests; anything else can be added here or in the sheet. */
(function () {
  "use strict";
  function $(s) { return document.querySelector(s); }
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

  /* ---------- styles (built on the tool's own variables) ---------- */
  var css = [
    ".ar .top{margin-bottom:4px}.ar .sub.err{color:var(--red)}",
    ".ar-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:6px 0 12px}",
    ".ar-f{display:grid;gap:4px;font-size:12px;font-weight:600;color:var(--mut)}",
    ".ar-f select,.ar-f input{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;font-weight:500;min-width:170px}",
    ".ar-f input{min-width:230px}",
    ".ar-sum{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}",
    ".ar-pill{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);border-radius:20px;padding:4px 11px 4px 6px;font:inherit;font-size:12.5px;font-weight:600;color:var(--ink);cursor:pointer}",
    ".ar-pill i{width:12px;height:12px;border-radius:50%;background:var(--sc);box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.ar-pill b{color:var(--mut);font-weight:600}.ar-pill.on{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 25%,transparent)}",
    ".ar-tw{overflow:auto;border:1px solid var(--line);border-radius:12px;background:var(--card)}",
    ".ar-t{width:100%;border-collapse:collapse;font-size:13px;min-width:980px}",
    ".ar-t th{position:sticky;top:0;z-index:1;background:var(--soft);color:var(--mut);font-size:11.5px;font-weight:700;text-align:left;padding:9px 10px;white-space:nowrap}",
    ".ar-t td{padding:8px 10px;border-top:1px solid var(--line);vertical-align:middle}.ar-t tr:hover td{background:color-mix(in srgb,var(--soft) 55%,transparent)}",
    ".ar-n{font-weight:600;max-width:340px}.ar-n small{display:block;font-weight:500;color:var(--mut);font-size:11.5px;margin-top:2px}",
    ".ar-src{display:inline-block;margin-left:6px;font-size:10.5px;font-weight:700;color:var(--accent);background:var(--soft);border-radius:10px;padding:1px 7px;vertical-align:1px}",
    ".ar-st{appearance:none;-webkit-appearance:none;border:0;border-radius:20px;padding:5px 26px 5px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;background:var(--sc) url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23555' stroke-width='1.6'/%3E%3C/svg%3E\") no-repeat right 10px center;color:var(--so)}",
    ".ar-st.dk{background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23fff' stroke-width='1.6'/%3E%3C/svg%3E\")}",
    ".ar-as{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 8px;font:inherit;font-size:12.5px;max-width:170px}",
    ".ar-d{white-space:nowrap}.ar-d small{display:block;color:var(--mut);font-size:11.5px}.ar-d.late{color:var(--red);font-weight:600}",
    ".ar-o a{color:var(--accent);font-weight:600;text-decoration:none}.ar-o a:hover{text-decoration:underline}.ar-o span{color:var(--mut)}",
    ".ar-t .btn{padding:5px 11px;font-size:12.5px}",
    ".ar-empty{padding:40px 16px;text-align:center;color:var(--mut)}",
    ".ar-busy{opacity:.55;pointer-events:none}",
    "#ar-modal .modal form{max-width:640px;grid-template-columns:minmax(0,1fr)}#ar-modal .modal form>*,#ar-modal .modal label{min-width:0}#ar-modal .modal .two{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}",
    "#ar-modal input,#ar-modal select,#ar-modal textarea{max-width:100%;min-width:0}#ar-modal .note{overflow-wrap:anywhere}",
    "@media(max-width:560px){#ar-modal .modal .two{grid-template-columns:minmax(0,1fr)}}",
    "#ar-modal textarea{width:100%;box-sizing:border-box;min-height:84px;resize:vertical;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;line-height:1.5}",
    "#ar-modal select{width:100%;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}",
    ".ar-links{display:flex;flex-direction:column;gap:2px;font-size:12px;margin-top:-2px;min-width:0}.ar-links a{display:block;max-width:100%;color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    /* sortable headers, title link to the output */
    ".ar-t th button{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:4px}.ar-t th button:hover{color:var(--ink)}.ar-t th button i{font-style:normal;font-size:10px;opacity:.35}.ar-t th button.on{color:var(--ink)}.ar-t th button.on i{opacity:1}",
    ".ar-n a.ar-go{color:var(--ink);text-decoration:none}.ar-n a.ar-go:hover{color:var(--accent);text-decoration:underline}.ar-n a.ar-go::after{content:' ↗';font-size:11px;color:var(--accent)}",
    ".ar-err{color:var(--red);font-size:13px;min-height:1em;margin:0}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* ---------- data ---------- */
  /* dropdown colours from the sheet; anything else is grey */
  var SC = { "requested": "#e3e3e3", "awaiting approval": "#bfe1f6", "assigned": "#ffe5a0", "doing": "#ffe5a0", "revising": "#ffe5a0", "for posting": "#d4edbc", "posted": "#11734b", "done": "#11734b", "on hold": "#ffcfc9", "archived": "#b10202" };
  var CLOSED = ["posted", "done", "archived"];
  var D = ls("xpm_ar_rows", { rows: [], statuses: [], assignees: [], types: [], purposes: [], sheetUrl: "" }), F = Object.assign({ q: "", st: "open", as: "", ty: "", pu: "", sort: "date", dir: 1 }, ls("xpm_ar_f", {}));
  D.rows.forEach(function (r) { r.purpose = r.purpose || ""; r.type = r.type || ""; });
  var msg = "", msgErr = false;
  function col(s) { return SC[String(s || "").trim().toLowerCase()] || "#e3e3e3"; }
  function onCol(hex) { var v = parseInt(hex.slice(1), 16); return (0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) > 150 ? "#1d2a33" : "#fff"; }
  function stStyle(s) { var c = col(s); return "--sc:" + c + ";--so:" + onCol(c); }
  function isClosed(s) { return CLOSED.indexOf(String(s || "").trim().toLowerCase()) > -1; }
  function MON(i) { return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i]; }
  function nice(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); if (!m) return ""; var x = new Date(+m[1], +m[2] - 1, +m[3]); return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][x.getDay()] + ", " + MON(x.getMonth()) + " " + x.getDate() + ", " + x.getFullYear(); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function links(s) { return String(s || "").split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); }); }

  /* ---------- Apps Script ---------- */
  function base() { return XPM.assetUrl(); }
  function apiGet() { var u = base(); return fetch(u + (u.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now() + "&token=" + encodeURIComponent(XPM.token())).then(function (r) { return r.json(); }); }
  function apiPost(body) { body.token = XPM.token(); return fetch(base(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }); }
  function setMsg(t, err) { msg = t; msgErr = !!err; var el = $("#ar-st"); if (el) { el.textContent = t; el.className = "sub" + (err ? " err" : ""); } }
  function load() {
    if (!base()) { render(); return; }
    setMsg("Syncing with the Asset Requests sheet…");
    apiGet().then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      D = { rows: (r.rows || []).map(function (x) { x.purpose = x.purpose || ""; x.type = x.type || ""; return x; }), statuses: r.statuses || [], assignees: r.assignees || [], types: r.types || [], purposes: r.purposes || [], sheetUrl: r.sheetUrl || "" }; lset("xpm_ar_rows", D);
      setMsg(D.rows.length + (D.rows.length === 1 ? " request" : " requests") + " · synced with the Active tab"); render();
    }).catch(function (e) { setMsg("Couldn't load the sheet (" + e.message + "). Showing the last saved copy.", true); render(); });
  }

  /* ---------- page ---------- */
  function filtered() {
    var q = F.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (F.st === "open" && isClosed(r.status)) return false;
      if (F.st !== "open" && F.st !== "all" && r.status !== F.st) return false;
      if (F.as === "-" ? r.assigned.trim() : F.as && r.assigned !== F.as) return false;
      if (F.ty && r.type !== F.ty) return false;
      if (F.pu && r.purpose !== F.pu) return false;
      return !q || [r.deliverables, r.instructions, r.captions, r.assigned, r.type, r.purpose].join(" ").toLowerCase().indexOf(q) > -1;
    }).sort(function (a, b) {
      var k = F.sort, x = String(a[k] || "").toLowerCase(), y = String(b[k] || "").toLowerCase();
      if (!x !== !y) return x ? -1 : 1; /* blanks always last */
      return (x < y ? -1 : x > y ? 1 : 0) * F.dir || (a.date || "9999").localeCompare(b.date || "9999") || a.deliverables.localeCompare(b.deliverables);
    });
  }
  function opts(list, cur, first) { var l = list.slice(); if (cur && l.indexOf(cur) < 0) l.push(cur); return (first || "") + l.map(function (x) { return "<option" + (x === cur ? " selected" : "") + ">" + esc(x) + "</option>"; }).join(""); }
  function uniq(k) { var o = []; D.rows.forEach(function (r) { var v = r[k].trim(); if (v && o.indexOf(v) < 0) o.push(v); }); return o.sort(); }
  function statuses() { var l = D.statuses.slice(); D.rows.forEach(function (r) { if (r.status && l.indexOf(r.status) < 0) l.push(r.status); }); return l; }
  function assignees() { var l = D.assignees.slice(); uniq("assigned").forEach(function (a) { if (l.indexOf(a) < 0) l.push(a); }); return l; }
  function types() { var l = D.types.length ? D.types.slice() : ["Image", "Video", "Carousel"]; uniq("type").forEach(function (a) { if (l.indexOf(a) < 0) l.push(a); }); return l; }
  function purposes() { var l = D.purposes.length ? D.purposes.slice() : ["Socials", "Ad"]; uniq("purpose").forEach(function (a) { if (l.indexOf(a) < 0) l.push(a); }); return l; }

  function frame() {
    return "<div class='view ar'><div class='top'><div><h1>Asset Requests</h1><p class='sub" + (msgErr ? " err" : "") + "' id='ar-st'>" + esc(msg) + "</p></div>" +
      "<div class='btns'><button type='button' class='btn' data-a='refresh'>Refresh</button><a class='btn' id='ar-open' target='_blank' rel='noopener' hidden>Open sheet</a><button type='button' class='btn pri' data-a='new'>New request</button></div></div>" +
      "<div class='ar-bar'><label class='ar-f'>Search<input type='search' id='ar-q' placeholder='Deliverable, instructions, caption…'></label>" +
      "<label class='ar-f'>Status<select id='ar-fst'></select></label><label class='ar-f'>Assigned<select id='ar-fas'></select></label><label class='ar-f'>Purpose<select id='ar-fpu'></select></label><label class='ar-f'>Asset type<select id='ar-fty'></select></label></div>" +
      "<div class='ar-sum' id='ar-sum'></div><div id='ar-body'></div></div>";
  }
  function render() {
    if (!$("#ar-body")) {
      $("#main").innerHTML = frame();
      $("#ar-q").value = F.q;
      $("#ar-q").addEventListener("input", function () { F.q = this.value; lset("xpm_ar_f", F); body(); });
      [["#ar-fst", "st"], ["#ar-fas", "as"], ["#ar-fty", "ty"], ["#ar-fpu", "pu"]].forEach(function (x) { $(x[0]).addEventListener("change", function () { F[x[1]] = this.value; lset("xpm_ar_f", F); body(); }); });
    }
    var o = $("#ar-open"); if (D.sheetUrl) { o.href = D.sheetUrl; o.hidden = false; }
    $("#ar-fst").innerHTML = "<option value='open'>Open (hides Posted, Done, Archived)</option><option value='all'>All statuses</option>" + statuses().map(function (s) { return "<option" + (F.st === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    $("#ar-fst").value = F.st; if ($("#ar-fst").value !== F.st) { F.st = "open"; $("#ar-fst").value = "open"; }
    $("#ar-fas").innerHTML = "<option value=''>Everyone</option><option value='-'>Unassigned</option>" + assignees().map(function (s) { return "<option" + (F.as === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    $("#ar-fas").value = F.as;
    $("#ar-fty").innerHTML = "<option value=''>All types</option>" + types().map(function (s) { return "<option" + (F.ty === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    $("#ar-fty").value = F.ty;
    $("#ar-fpu").innerHTML = "<option value=''>All purposes</option>" + purposes().map(function (s) { return "<option" + (F.pu === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    $("#ar-fpu").value = F.pu;
    body();
  }
  function body() {
    var cnt = {}; D.rows.forEach(function (r) { cnt[r.status] = (cnt[r.status] || 0) + 1; });
    $("#ar-sum").innerHTML = statuses().filter(function (s) { return cnt[s]; }).map(function (s) { return "<button type='button' class='ar-pill" + (F.st === s ? " on" : "") + "' data-pill='" + esc(s) + "' style='" + stStyle(s) + "'><i></i>" + esc(s) + " <b>" + cnt[s] + "</b></button>"; }).join("");
    if (!base()) { $("#ar-body").innerHTML = "<div class='card ar-empty'><b>Connect the Asset Requests sheet</b><br>Deploy AssetRequests.gs from that sheet as a web app, then paste its /exec link in <a href='index.html#integrations'>Integrations</a>.</div>"; return; }
    var rs = filtered(), t = today();
    if (!rs.length) { $("#ar-body").innerHTML = "<div class='card ar-empty'>" + (D.rows.length ? "No requests match these filters." : "No requests yet. Send posts from the Content Calendar, or press New request.") + "</div>"; return; }
    var stl = statuses(), asl = assignees();
    var HD = [["deliverables", "Deliverables"], ["purpose", "Purpose"], ["type", "Asset type"], ["status", "Status"], ["assigned", "Assigned"], ["date", "Posting date"], ["output", "Output"]];
    $("#ar-body").innerHTML = "<div class='ar-tw'><table class='ar-t'><thead><tr>" + HD.map(function (h) {
      var on = F.sort === h[0], tip = h[0] === "date" ? (on && F.dir > 0 ? "Newest first" : "Oldest first") : (on && F.dir > 0 ? "Z to A" : "A to Z");
      return "<th><button type='button' data-sort='" + h[0] + "' class='" + (on ? "on" : "") + "' title='Sort: " + tip + "'>" + h[1] + "<i>" + (on ? (F.dir > 0 ? "▲" : "▼") : "▲▼") + "</i></button></th>";
    }).join("") + "<th></th></tr></thead><tbody>" + rs.map(function (r) {
      var late = r.date && r.date < t && !isClosed(r.status), out = links(r.output)[0];
      return "<tr data-id='" + esc(r.id) + "'><td class='ar-n'>" + (out ? "<a class='ar-go' href='" + esc(out) + "' target='_blank' rel='noopener noreferrer' title='Open the output'>" + esc(r.deliverables || "Untitled") + "</a>" : esc(r.deliverables || "Untitled")) + (/calendar/i.test(r.source) ? "<span class='ar-src' title='Sent from the Content Calendar'>Calendar</span>" : /ad structure/i.test(r.source) ? "<span class='ar-src' title='Sent from the Ad Structure Editor'>Ad plan</span>" : "") + (r.instructions ? "<small>" + esc(r.instructions.length > 90 ? r.instructions.slice(0, 89) + "…" : r.instructions) + "</small>" : "") + "</td>" +
        "<td>" + esc(r.purpose || "—") + "</td><td>" + esc(r.type || "—") + "</td>" +
        "<td><select class='ar-st" + (onCol(col(r.status)) === "#fff" ? " dk" : "") + "' data-f='status' style='" + stStyle(r.status) + "' aria-label='Status'>" + opts(stl, r.status, r.status ? "" : "<option value='' selected>Not set</option>") + "</select></td>" +
        "<td><select class='ar-as' data-f='assigned' aria-label='Assigned'>" + opts(asl, r.assigned, "<option value=''" + (r.assigned ? "" : " selected") + ">Unassigned</option>") + "</select></td>" +
        "<td class='ar-d" + (late ? " late" : "") + "'" + (late ? " title='Posting date has passed'" : "") + ">" + (r.date ? esc(nice(r.date).replace(/, \d{4}$/, "")) + "<small>" + r.date.slice(0, 4) + "</small>" : "<span style='color:var(--mut)'>—</span>") + "</td>" +
        "<td class='ar-o'>" + (links(r.output).length ? links(r.output).map(function (u, i) { return "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>Open" + (links(r.output).length > 1 ? " " + (i + 1) : "") + " ↗</a>"; }).join(" ") : r.output ? esc(r.output) : "<span>Not yet</span>") + "</td>" +
        "<td><button type='button' class='btn' data-a='edit'>Details</button></td></tr>";
    }).join("") + "</tbody></table></div>";
  }
  function byId(id) { for (var i = 0; i < D.rows.length; i++) if (D.rows[i].id === id) return D.rows[i]; return null; }
  function update(r, fields, el) {
    var old = {}; Object.keys(fields).forEach(function (k) { old[k] = r[k]; r[k] = fields[k]; });
    if (el) el.classList.add("ar-busy");
    return apiPost({ action: "update", id: r.id, fields: fields }).then(function (x) {
      if (!x.ok) throw new Error(x.error || "Unknown error");
      lset("xpm_ar_rows", D); setMsg("Saved to the sheet"); render();
    }).catch(function (e) { Object.keys(old).forEach(function (k) { r[k] = old[k]; }); render(); alert("Couldn't save: " + e.message); });
  }

  /* ---------- details / new request ---------- */
  var md = document.createElement("div"); md.id = "ar-modal"; document.body.appendChild(md);
  function closeForm() { md.innerHTML = ""; }
  function openForm(r) {
    var v = r || { deliverables: "", purpose: purposes()[0] || "Socials", type: "", status: statuses()[0] || "Requested", assigned: "", date: "", output: "", instructions: "", refs: "", captions: "" };
    function ta(id, lb, val, ph) { return "<label>" + lb + "<textarea id='" + id + "' placeholder='" + (ph || "") + "'>" + esc(val) + "</textarea></label>"; }
    md.innerHTML = "<div class='modal' id='ar-back'><form id='arf'><h2>" + (r ? "Request details" : "New request") + "</h2>" +
      (r && /calendar/i.test(r.source) ? "<p class='note' style='margin:-6px 0 0'>Sent from the Content Calendar. Sending the post again updates the deliverable, asset type, date, instructions, references and captions; assigned and output stay as you set them here.</p>" : "") +
      "<label>Deliverables<input type='text' id='a-del' value='" + esc(v.deliverables) + "' placeholder='What needs to be made?'></label>" +
      "<div class='two'><label>Purpose<input type='text' id='a-pu' list='a-pul' value='" + esc(v.purpose) + "'><datalist id='a-pul'>" + purposes().map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("") + "</datalist></label>" +
      "<label>Asset type<select id='a-ty'>" + opts(types(), v.type, "<option value=''" + (v.type ? "" : " selected") + ">Not set</option>") + "</select></label></div>" +
      "<div class='two'><label>Posting date<input type='date' id='a-date' value='" + esc(v.date) + "'></label><span></span></div>" +
      "<div class='two'><label>Status<select id='a-st'>" + opts(statuses(), v.status) + "</select></label><label>Assigned<select id='a-as'>" + opts(assignees(), v.assigned, "<option value=''>Unassigned</option>") + "</select></label></div>" +
      "<label>Output link<input type='text' id='a-out' value='" + esc(v.output) + "' placeholder='Link to the finished asset'></label>" +
      ta("a-ins", "Instructions", v.instructions, "Shot list, look and feel, what to avoid…") +
      ta("a-ref", "References", v.refs, "One link per line") + "<div class='ar-links' id='a-refl'></div>" +
      ta("a-cap", "Captions", v.captions) +
      "<p class='ar-err' id='a-err'></p><div class='btns'><button class='btn pri' type='submit'>" + (r ? "Save" : "Add request") + "</button><button class='btn' type='button' id='a-x'>Cancel</button>" + (D.sheetUrl ? "<a class='btn' href='" + esc(D.sheetUrl) + "' target='_blank' rel='noopener' style='margin-left:auto'>Open sheet</a>" : "") + "</div></form></div>";
    function refl() { $("#a-refl").innerHTML = links($("#a-ref").value).map(function (u) { return "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + esc(u) + "</a>"; }).join(""); }
    refl(); $("#a-ref").addEventListener("input", refl);
    $("#a-x").onclick = closeForm; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(); };
    $("#arf").onsubmit = function (e) {
      e.preventDefault();
      var f = { deliverables: $("#a-del").value.trim(), purpose: $("#a-pu").value.trim(), type: $("#a-ty").value, status: $("#a-st").value, assigned: $("#a-as").value, date: $("#a-date").value, output: $("#a-out").value.trim(), instructions: $("#a-ins").value, refs: $("#a-ref").value.trim(), captions: $("#a-cap").value };
      if (!f.deliverables) { $("#a-err").textContent = "Add the deliverable."; return; }
      var b = this.querySelector("[type=submit]"); b.disabled = true; b.textContent = "Saving…";
      if (r) { var ch = {}; Object.keys(f).forEach(function (k) { if (f[k] !== r[k]) ch[k] = f[k]; }); if (!Object.keys(ch).length) { closeForm(); return; } closeForm(); update(r, ch); return; }
      apiPost({ action: "add", req: f }).then(function (x) {
        if (!x.ok) throw new Error(x.error || "Unknown error");
        D.rows.push(Object.assign({ id: x.id, source: "Asset Requests", synced: "" }, f)); lset("xpm_ar_rows", D); closeForm(); setMsg("Added to the sheet"); render();
      }).catch(function (er) { $("#a-err").textContent = "Couldn't save: " + er.message; b.disabled = false; b.textContent = "Add request"; });
    };
    $("#a-del").focus();
  }
  addEventListener("keydown", function (e) { if (e.key === "Escape" && md.innerHTML) closeForm(); });

  /* ---------- events ---------- */
  $("#main").addEventListener("click", function (e) {
    var a = e.target.closest("[data-a]"), p = e.target.closest("[data-pill]"), so = e.target.closest("[data-sort]");
    if (so) { var k0 = so.getAttribute("data-sort"); if (F.sort === k0) F.dir = -F.dir; else { F.sort = k0; F.dir = 1; } lset("xpm_ar_f", F); body(); return; }
    if (p) { var s = p.getAttribute("data-pill"); F.st = F.st === s ? "open" : s; lset("xpm_ar_f", F); render(); return; }
    if (!a) return;
    var k = a.getAttribute("data-a");
    if (k === "refresh") load();
    else if (k === "new") openForm(null);
    else if (k === "edit") { var r = byId(a.closest("tr").getAttribute("data-id")); if (r) openForm(r); }
  });
  $("#main").addEventListener("change", function (e) {
    var el = e.target, f = el.getAttribute && el.getAttribute("data-f"); if (!f) return;
    var r = byId(el.closest("tr").getAttribute("data-id")); if (!r) return;
    var o = {}; o[f] = el.value; update(r, o, el.closest("tr"));
  });

  /* ---------- start ---------- */
  XPM.reentrant = true;
  XPM.onLock(function () { D = { rows: [], statuses: [], assignees: [], types: [], sheetUrl: "" }; closeForm(); $("#main").innerHTML = ""; });
  XPM.ready(function () { D = ls("xpm_ar_rows", D); render(); load(); });
})();
