/* Xpress Marketing: Asset Requests (standalone page; sign-in and sidebar come from shell.js).
   Reads and edits the "Active" tab of the Asset Requests sheet through its own Apps Script web app (AssetRequests.gs).
   The Content Calendar sends posts here as "Socials" requests; anything else can be added here or in the sheet.
   Archive moves finished requests (picked by posting date and status, then reviewed one by one) to the sheet's "Archived" tab.
   The app never shows archived requests; to bring one back, move its row to the Active tab in the Google Sheet. */
(function () {
  "use strict";
  function $(s) { return document.querySelector(s); }
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

  /* ---------- styles (built on the tool's own variables) ---------- */
  var css = [
    ".ar .top{margin-bottom:4px}.ar .sub.err{color:var(--red)}",
    /* filter bar: one search field and compact filter chips (a native select laid over each chip keeps it keyboard and screen-reader friendly) */
    ".ar-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 12px}",
    ".ar-q{position:relative;flex:1 1 300px;max-width:460px}",
    ".ar-q svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--mut);pointer-events:none}",
    ".ar-q input{width:100%;box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px 64px 10px 38px;font:inherit;font-size:13.5px;transition:border-color .2s,box-shadow .2s}",
    ".ar-q input::-webkit-search-cancel-button{display:none}",
    ".ar-q input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}",
    ".ar-q kbd{position:absolute;right:10px;top:50%;transform:translateY(-50%);font:600 11px Inter,system-ui,sans-serif;color:var(--mut);border:1px solid var(--line);border-radius:5px;padding:1px 6px;background:var(--soft)}",
    ".ar-q button{position:absolute;right:8px;top:50%;transform:translateY(-50%);border:0;background:var(--soft);color:var(--mut);width:22px;height:22px;border-radius:50%;cursor:pointer;display:none;place-items:center;padding:0}",
    ".ar-q.has button{display:grid}.ar-q.has kbd{display:none}.ar-q button:hover{color:var(--ink)}",
    ".ar-fc{position:relative;display:inline-flex;align-items:center;gap:6px;height:38px;box-sizing:border-box;padding:0 30px 0 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-size:13px;color:var(--mut);white-space:nowrap;transition:border-color .2s,background .2s,box-shadow .2s}",
    ".ar-fc b{color:var(--ink);font-weight:600;max-width:190px;overflow:hidden;text-overflow:ellipsis}",
    ".ar-fc::after{content:'';position:absolute;right:12px;top:50%;width:6px;height:6px;border:solid var(--mut);border-width:0 1.6px 1.6px 0;transform:translateY(-70%) rotate(45deg);pointer-events:none}",
    ".ar-fc select{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;font:inherit}",
    ".ar-fc:hover{border-color:color-mix(in srgb,var(--line) 50%,var(--mut))}.ar-fc:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}",
    ".ar-fc.set{background:color-mix(in srgb,var(--accent) 8%,var(--card));border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}.ar-fc.set b{color:var(--accent)}",
    ".ar-fc i{width:10px;height:10px;border-radius:50%;background:var(--sc);box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}",
    ".ar-clr{border:0;background:none;color:var(--accent);font:inherit;font-size:13px;font-weight:600;cursor:pointer;padding:6px 4px}.ar-clr[hidden]{display:none}",
    ".ar-cnt{margin-left:auto;font-size:12.5px;color:var(--mut)}",
    ".ar-sum{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}",
    ".ar-pill{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);border-radius:20px;padding:4px 11px 4px 6px;font:inherit;font-size:12.5px;font-weight:600;color:var(--ink);cursor:pointer;transition:border-color .2s,box-shadow .2s,transform .15s}.ar-pill:hover{transform:translateY(-1px)}",
    ".ar-pill i{width:12px;height:12px;border-radius:50%;background:var(--sc);box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.ar-pill b{color:var(--mut);font-weight:600}.ar-pill.on{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 25%,transparent)}",
    ".ar-tw{overflow:auto;border:1px solid var(--line);border-radius:12px;background:var(--card)}",
    ".ar-t{width:100%;border-collapse:collapse;font-size:13px;min-width:980px}",
    ".ar-t th{position:sticky;top:0;z-index:1;background:var(--soft);color:var(--mut);font-size:11.5px;font-weight:700;text-align:left;padding:9px 10px;white-space:nowrap}",
    ".ar-t td{padding:8px 10px;border-top:1px solid var(--line);vertical-align:middle;transition:background .18s}.ar-t tr:hover td{background:color-mix(in srgb,var(--soft) 55%,transparent)}",
    /* smoother motion: rows ease in after a filter or refresh, saved rows glow briefly, dialogs fade out as they close */
    "@keyframes arIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}",
    ".ar-t tbody tr{animation:arIn .28s cubic-bezier(.2,.7,.2,1) both}.ar-t.still tbody tr{animation:none}",
    "@keyframes arGlow{0%{background:color-mix(in srgb,var(--good) 18%,transparent)}100%{background:transparent}}.ar-t tr.ar-saved td{animation:arGlow 1.2s ease-out}",
    "@keyframes arOut{to{opacity:0}}@keyframes arDown{to{opacity:0;transform:translateY(8px) scale(.98)}}",
    "#ar-modal .modal.closing{animation:arOut .16s ease-in forwards}#ar-modal .modal.closing form{animation:arDown .16s ease-in forwards}",
    ".ar-busy{opacity:.55;pointer-events:none;transition:opacity .2s}",
    "@media (prefers-reduced-motion:reduce){.ar-t tbody tr,.ar-t tr.ar-saved td,#ar-modal .modal.closing,#ar-modal .modal.closing form{animation:none}}",
    /* title opens the read-only details; edit button */
    ".ar-n .ar-open{border:0;background:none;padding:0;font:inherit;font-weight:600;color:var(--ink);text-align:left;cursor:pointer;line-height:1.35}.ar-n .ar-open:hover{color:var(--accent);text-decoration:underline;text-underline-offset:2px}",
    ".ar-t .ar-eb{display:inline-flex;align-items:center;gap:6px}.ar-t .ar-eb svg{flex:none}",
    ".ar-chip{display:inline-block;border-radius:20px;padding:4px 11px;font-size:12.5px;font-weight:700;background:var(--sc);color:var(--so);white-space:nowrap}",
    /* details popup */
    "#ar-modal .modal form.ar-dv{max-width:680px;gap:14px}",
    ".ar-dvh{display:flex;align-items:flex-start;gap:12px}.ar-dvh h2{margin:0;flex:1;font-size:19px;line-height:1.3}",
    ".ar-dvx{border:0;background:var(--soft);width:30px;height:30px;border-radius:50%;cursor:pointer;color:var(--mut);display:grid;place-items:center;flex:none;transition:background .2s,color .2s}.ar-dvx:hover{color:var(--ink);background:var(--line)}",
    ".ar-dvm{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font-size:12.5px;color:var(--mut)}.ar-dvm b{color:var(--ink);font-weight:600}",
    ".ar-dvs h3{margin:0 0 6px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--mut)}",
    ".ar-dvs .tx{white-space:pre-wrap;font-size:14px;line-height:1.55;color:var(--ink);overflow-wrap:anywhere}.ar-dvs .tx.mu{color:var(--mut)}",
    ".ar-dvp{display:flex;gap:8px;flex-wrap:wrap}.ar-dvp .ar-pv{width:150px;height:112px}",
    ".ar-dvq{border-top:1px solid var(--line);padding-top:12px}.ar-dvqr{display:grid;grid-template-columns:minmax(0,200px) minmax(0,1fr);gap:10px}.ar-dvqr label{display:grid;gap:4px;font-size:12px;font-weight:600;color:var(--mut)}",
    ".ar-dvqr input{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}.ar-dvqr .ar-st{width:100%;padding:8px 26px 8px 12px}",
    ".ar-n{font-weight:600;max-width:340px}.ar-n small{display:block;font-weight:500;color:var(--mut);font-size:11.5px;margin-top:2px}",
    ".ar-src.ar-orph{color:var(--red);background:var(--badbg)}",
    ".ar-src{display:inline-block;margin-left:6px;font-size:10.5px;font-weight:700;color:var(--accent);background:var(--soft);border-radius:10px;padding:1px 7px;vertical-align:1px}",
    ".ar-st{appearance:none;-webkit-appearance:none;border:0;border-radius:20px;padding:5px 26px 5px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;background:var(--sc) url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23555' stroke-width='1.6'/%3E%3C/svg%3E\") no-repeat right 10px center;color:var(--so)}",
    ".ar-st.dk{background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23fff' stroke-width='1.6'/%3E%3C/svg%3E\")}",
    ".ar-as{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 8px;font:inherit;font-size:12.5px;max-width:170px}",
    ".ar-d{white-space:nowrap}.ar-d small{display:block;color:var(--mut);font-size:11.5px}.ar-d.late{color:var(--red);font-weight:600}",
    ".ar-o a{color:var(--accent);font-weight:600;text-decoration:none}.ar-o a:hover{text-decoration:underline}.ar-o span{color:var(--mut)}",
    ".ar-t .btn{padding:5px 11px;font-size:12.5px}",
    ".ar-empty{padding:40px 16px;text-align:center;color:var(--mut)}",
    "#ar-modal .modal form{max-width:640px;grid-template-columns:minmax(0,1fr)}#ar-modal .modal form>*,#ar-modal .modal label{min-width:0}#ar-modal .modal .two{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}",
    "#ar-modal input,#ar-modal select,#ar-modal textarea{max-width:100%;min-width:0}#ar-modal .note{overflow-wrap:anywhere}",
    "@media(max-width:560px){#ar-modal .modal .two{grid-template-columns:minmax(0,1fr)}}",
    "#ar-modal textarea{width:100%;box-sizing:border-box;min-height:84px;resize:vertical;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;line-height:1.5}",
    "#ar-modal select{width:100%;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}",
    ".ar-links{display:flex;flex-direction:column;gap:2px;font-size:12px;margin-top:-2px;min-width:0}.ar-links a{display:block;max-width:100%;color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    /* sortable headers, title link to the output */
    ".ar-t th button{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:4px}.ar-t th button:hover{color:var(--ink)}.ar-t th button i{font-style:normal;font-size:10px;opacity:.35}.ar-t th button.on{color:var(--ink)}.ar-t th button.on i{opacity:1}",
    ".ar-n a.ar-go{color:var(--ink);text-decoration:none}.ar-n a.ar-go:hover{color:var(--accent);text-decoration:underline}.ar-n a.ar-go::after{content:' ↗';font-size:11px;color:var(--accent)}",
    ".ar-err{color:var(--red);font-size:13px;min-height:1em;margin:0}",
    ".ar-up{display:flex;gap:8px}.ar-up input{flex:1;min-width:0}.ar-up .btn,.ar-upr .btn{padding:7px 12px;flex:none}",
    ".ar-upr{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:-4px}.ar-upm{font-size:12px;color:var(--mut)}.ar-upm:empty{display:none}",
    ".ar-pvs{display:flex;gap:6px;flex-wrap:wrap}.ar-pvs:empty{display:none}",
    ".ar-pv{position:relative;display:block;width:96px;height:72px;border-radius:8px;overflow:hidden;background:var(--soft);border:1px solid var(--line);flex:none}.ar-pv img,.ar-pv video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    ".ar-pv i{position:absolute;right:4px;bottom:4px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,.65);color:#fff;font-size:9px;font-style:normal;display:grid;place-items:center}.ar-pv.nf{display:none}",
    ".ar-pv.sm{width:40px;height:40px;border-radius:6px}.ar-ow{display:flex;align-items:center;gap:8px}",
    /* archive dialog */
    "#ar-modal .modal form.ar-axf{max-width:760px}",
    ".ar-axs{display:flex;flex-wrap:wrap;gap:6px}.ar-axs label{display:inline-flex!important;align-items:center;gap:7px;border:1px solid var(--line);border-radius:20px;padding:4px 11px 4px 8px;cursor:pointer;color:var(--ink)!important;font-size:12.5px}",
    ".ar-axs input{width:15px;height:15px;margin:0;accent-color:var(--red)}.ar-axs i{width:11px;height:11px;border-radius:50%;background:var(--sc);box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.ar-axs b{color:var(--mut);font-weight:600}",
    ".ar-axd{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end}.ar-axd label:not(.ar-chk){min-width:150px}",
    ".ar-chk{display:inline-flex!important;align-items:center;gap:7px;color:var(--ink)!important;font-weight:500!important;font-size:13px!important;cursor:pointer;padding-bottom:8px}.ar-chk input{width:16px;height:16px;margin:0;accent-color:var(--red)}",
    ".ar-axh{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--mut)}.ar-axh b{color:var(--ink)}.ar-axh button{border:0;background:none;color:var(--accent);font:inherit;font-weight:600;cursor:pointer;padding:0 0 0 10px}",
    ".ar-axl{display:flex;flex-direction:column;gap:5px;max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px;background:var(--soft)}",
    ".ar-axl label{display:grid!important;grid-template-columns:18px minmax(0,1fr) auto;gap:10px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:7px 10px;cursor:pointer;color:var(--ink)!important;font-weight:500!important}",
    ".ar-axl input{width:16px;height:16px;margin:0;accent-color:var(--red)}.ar-axl .nm{min-width:0}.ar-axl .nm b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ar-axl .nm small{color:var(--mut);font-size:11.5px}",
    ".ar-axl .st{border-radius:20px;padding:3px 10px;font-size:11.5px;font-weight:700;background:var(--sc);color:var(--so);white-space:nowrap}",
    ".ar-axl .none{padding:24px;text-align:center;color:var(--mut);font-size:13px}",
    ".ar-axn{margin:0;padding:9px 12px;border-left:3px solid #f2a65a;background:var(--soft);border-radius:0 8px 8px 0;font-size:12.5px;color:var(--mut)}.ar-axn a{color:var(--accent);font-weight:600}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* ---------- data ---------- */
  /* dropdown colours from the sheet; anything else is grey */
  var SC = { "requested": "#e3e3e3", "awaiting approval": "#bfe1f6", "assigned": "#ffe5a0", "doing": "#ffe5a0", "revising": "#ffe5a0", "for posting": "#d4edbc", "posted": "#11734b", "done": "#11734b", "on hold": "#ffcfc9", "archived": "#b10202" };
  var CLOSED = ["posted", "done", "archived"];
  /* the Archived tab, until the script reports its own link */
  var ARCH_URL = "https://docs.google.com/spreadsheets/d/1WhVB-xavWWd6nNBX5xrbtL4yPoZcrE6IIKIKWprCmNw/edit?gid=166975228#gid=166975228";
  function archUrl() { return D.archiveUrl || ARCH_URL; }
  var D = ls("xpm_ar_rows", { rows: [], statuses: [], assignees: [], types: [], purposes: [], sheetUrl: "" }), F = Object.assign({ q: "", st: "open", as: "", ty: "", pu: "", ln: "", sort: "date", dir: 1 }, ls("xpm_ar_f", {}));
  /* calendar post IDs (Content Calendar feed): a request sent from a calendar whose ID matches no post is orphaned (its post was deleted) */
  var PIDS = ls("xpm_ar_pids", null);
  function isCal(r) { return /calendar/i.test(String(r.source || "")); }
  function calLab(r) { var m = /\b(PAX|DAX|COM)\s+Calendar\b/i.exec(String(r.source || "")); return m ? m[1].toUpperCase() + " Calendar" : "PAX Calendar"; } /* older rows say “Content Calendar”: those are all PAX */
  function orphan(r) { return isCal(r) && PIDS && !PIDS[r.id]; }
  function loadPids() {
    return fetch(XPM.feed("source=calendar")).then(function (x) { return x.json(); }).then(function (j) {
      if (!j || !j.ok) return; var o = {}; (j.posts || []).forEach(function (p) { o[p.id] = 1; }); PIDS = o; lset("xpm_ar_pids", o);
    }).catch(function () {});
  }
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
  /* a picture for an image or video link (Drive, YouTube, or a direct file), or "" when there is none to show */
  function thumbOf(u) {
    var x; u = String(u || "");
    if ((x = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]+)/.exec(u))) return "https://drive.google.com/thumbnail?id=" + x[1] + "&sz=w400";
    if ((x = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u))) return "https://i.ytimg.com/vi/" + x[1] + "/hqdefault.jpg";
    return /\.(jpe?g|png|gif|webp|avif)(\?|#|$)/i.test(u) ? u : "";
  }
  function isVid(u) { return /youtu\.?be|vimeo\.com|\/file\/d\/|\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(u || ""); }
  function prev(u, cls) {
    var t = thumbOf(u), raw = !t && /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u);
    if (!t && !raw) return "";
    return "<a class='" + (cls || "ar-pv") + "' href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + (t ? "<img src='" + esc(t) + "' alt='' loading='lazy' referrerpolicy='no-referrer' onerror=\"this.parentNode.classList.add('nf');this.remove()\">" : "<video src='" + esc(u) + "#t=0.5' muted preload='metadata'></video>") + (isVid(u) ? "<i>▶</i>" : "") + "</a>";
  }
  /* uploads go to the shared Drive folder through Code.gs (the main web app): photos shrink to 2000px JPEG, videos up to 35 MB */
  function readUpload(file) {
    return new Promise(function (res, rej) {
      var vid = /^video\//.test(file.type);
      if (!vid && !/^image\//.test(file.type)) return rej(new Error(file.name + " isn't an image or video"));
      if (vid && file.size > 35 * 1024 * 1024) return rej(new Error(file.name + " is over 35 MB. Put it in the Drive folder and paste its link."));
      var fr = new FileReader(); fr.onerror = function () { rej(new Error("Couldn't read " + file.name)); };
      fr.onload = function () {
        var src = String(fr.result);
        if (vid || file.type === "image/gif") return res({ name: file.name, mime: file.type, data: src.split(",")[1] });
        var im = new Image(); im.onerror = function () { rej(new Error(file.name + " can't be read as an image")); };
        im.onload = function () {
          var k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"), g;
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          res({ name: file.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.88).split(",")[1] });
        };
        im.src = src;
      };
      fr.readAsDataURL(file);
    });
  }
  function upload(file) {
    return readUpload(file).then(function (u) {
      return fetch(XPM.url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: XPM.token(), action: "calendar_upload", name: u.name, mime: u.mime, data: u.data }) })
        .then(function (r) { return r.json(); }).then(function (r) { if (!r.ok) throw new Error(r.error || "Upload failed"); return r.url; });
    });
  }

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
      D = { rows: (r.rows || []).map(function (x) { x.purpose = x.purpose || ""; x.type = x.type || ""; return x; }), statuses: r.statuses || [], assignees: r.assignees || [], types: r.types || [], purposes: r.purposes || [], sheetUrl: r.sheetUrl || "", archiveUrl: r.archiveUrl || "" }; lset("xpm_ar_rows", D);
      setMsg(D.rows.length + (D.rows.length === 1 ? " request" : " requests")); render(); openFromHash();
      loadPids().then(function () { if ($("#ar-body")) render(); });
    }).catch(function (e) { setMsg("Couldn't load the sheet (" + e.message + "). Showing the last saved copy.", true); render(); });
  }

  /* ---------- page ---------- */
  function canEdit() { return XPM.can ? XPM.can("assets") : true; }
  var ICON_SEARCH = "<svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' aria-hidden='true'><circle cx='11' cy='11' r='7'/><path d='m20 20-3.5-3.5'/></svg>";
  var ICON_X = "<svg viewBox='0 0 24 24' width='12' height='12' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' aria-hidden='true'><path d='M6 6l12 12M18 6 6 18'/></svg>";
  var ICON_PEN = "<svg viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z'/><path d='m13.5 6.5 4 4'/></svg>";
  function filtered() {
    var q = F.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (F.st === "open" && isClosed(r.status)) return false;
      if (F.st !== "open" && F.st !== "all" && r.status !== F.st) return false;
      if (F.as === "-" ? r.assigned.trim() : F.as && r.assigned !== F.as) return false;
      if (F.ty && r.type !== F.ty) return false;
      if (F.pu && r.purpose !== F.pu) return false;
      if (F.ln === "orphan" && !orphan(r)) return false;
      if (F.ln === "cal" && !(isCal(r) && !orphan(r))) return false;
      if (/^(PAX|DAX|COM)$/.test(F.ln) && !(isCal(r) && calLab(r).indexOf(F.ln) === 0)) return false;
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
    var ed = canEdit();
    return "<div class='view ar'><div class='top'><div><h1>Asset Requests</h1><p class='sub" + (msgErr ? " err" : "") + "' id='ar-st'>" + esc(msg) + "</p></div>" +
      "<div class='btns'><button type='button' class='btn' data-a='refresh'>Refresh</button><a class='btn' id='ar-open' target='_blank' rel='noopener' hidden>Open sheet</a>" +
      (ed ? "<button type='button' class='btn' data-a='archive'>Archive</button><button type='button' class='btn pri' data-a='new'>New request</button>" : "") + "</div></div>" +
      (ed ? "" : XPM.viewBar("Open any request to read it. You can change its status and output link there, but not edit, add or archive requests.")) +
      "<div class='ar-bar'><div class='ar-q' id='ar-qw'>" + ICON_SEARCH + "<input type='search' id='ar-q' placeholder='Search deliverables, instructions, captions, people…' aria-label='Search requests' autocomplete='off'><kbd>/</kbd><button type='button' id='ar-qx' aria-label='Clear search'>" + ICON_X + "</button></div>" +
      "<label class='ar-fc' id='fc-st'><span>Status</span><b></b><select id='ar-fst' aria-label='Status'></select></label>" +
      "<label class='ar-fc' id='fc-as'><span>Assigned</span><b></b><select id='ar-fas' aria-label='Assigned'></select></label>" +
      "<label class='ar-fc' id='fc-pu'><span>Purpose</span><b></b><select id='ar-fpu' aria-label='Purpose'></select></label>" +
      "<label class='ar-fc' id='fc-ty'><span>Type</span><b></b><select id='ar-fty' aria-label='Asset type'></select></label>" +
      "<label class='ar-fc' id='fc-ln'><span>Calendar</span><b></b><select id='ar-fln' aria-label='Calendar link'></select></label>" +
      "<button type='button' class='ar-clr' id='ar-clr' hidden>Clear filters</button><span class='ar-cnt' id='ar-cnt'></span></div>" +
      "<div class='ar-sum' id='ar-sum'></div><div id='ar-body'></div></div>";
  }
  /* each filter chip shows its current choice; chips that narrow the list are tinted */
  function chips() {
    [["st", "#ar-fst", "open"], ["as", "#ar-fas", ""], ["pu", "#ar-fpu", ""], ["ty", "#ar-fty", ""], ["ln", "#ar-fln", ""]].forEach(function (x) {
      var sel = $(x[1]), w = sel.parentNode, o = sel.options[sel.selectedIndex];
      w.querySelector("b").textContent = o ? o.textContent.replace(/ \(.*\)$/, "") : "";
      w.classList.toggle("set", F[x[0]] !== x[2]);
      var dot = w.querySelector("i"); if (x[0] === "st" && F.st !== "open" && F.st !== "all") { if (!dot) { dot = document.createElement("i"); w.insertBefore(dot, w.querySelector("b")); } w.setAttribute("style", stStyle(F.st)); } else if (dot) { dot.remove(); w.removeAttribute("style"); }
    });
    var any = F.q || F.st !== "open" || F.as || F.pu || F.ty || F.ln; $("#ar-clr").hidden = !any;
    $("#ar-qw").classList.toggle("has", !!F.q);
  }
  function render() {
    if (!$("#ar-body")) {
      $("#main").innerHTML = frame();
      $("#ar-q").value = F.q;
      var qt; $("#ar-q").addEventListener("input", function () { F.q = this.value; lset("xpm_ar_f", F); chips(); clearTimeout(qt); qt = setTimeout(body, 120); });
      $("#ar-qx").onclick = function () { F.q = ""; $("#ar-q").value = ""; lset("xpm_ar_f", F); chips(); body(); $("#ar-q").focus(); };
      $("#ar-clr").onclick = function () { F.q = ""; F.st = "open"; F.as = F.pu = F.ty = F.ln = ""; lset("xpm_ar_f", F); render(); };
      [["#ar-fst", "st"], ["#ar-fas", "as"], ["#ar-fty", "ty"], ["#ar-fpu", "pu"], ["#ar-fln", "ln"]].forEach(function (x) { $(x[0]).addEventListener("change", function () { F[x[1]] = this.value; lset("xpm_ar_f", F); chips(); body(); }); });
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
    var no = D.rows.filter(orphan).length;
    $("#ar-fln").innerHTML = "<option value=''>All requests</option><option value='cal'>Linked to a calendar post</option>" + ["PAX", "DAX", "COM"].map(function (k) { return "<option value='" + k + "'>" + k + " Calendar</option>"; }).join("") +
      "<option value='orphan'" + (PIDS ? "" : " disabled") + ">Orphaned: post deleted" + (PIDS ? " (" + no + ")" : " (checking…)") + "</option>";
    $("#ar-fln").value = F.ln; if ($("#ar-fln").value !== F.ln) { F.ln = ""; $("#ar-fln").value = ""; }
    chips(); body();
  }
  function body() {
    var cnt = {}; D.rows.forEach(function (r) { cnt[r.status] = (cnt[r.status] || 0) + 1; });
    $("#ar-sum").innerHTML = statuses().filter(function (s) { return cnt[s]; }).map(function (s) { return "<button type='button' class='ar-pill" + (F.st === s ? " on" : "") + "' data-pill='" + esc(s) + "' style='" + stStyle(s) + "'><i></i>" + esc(s) + " <b>" + cnt[s] + "</b></button>"; }).join("");
    if (!base()) { $("#ar-body").innerHTML = "<div class='card ar-empty'><b>Connect the Asset Requests sheet</b><br>Deploy AssetRequests.gs from that sheet as a web app, then paste its /exec link in <a href='index.html#integrations'>Integrations</a>.</div>"; return; }
    var rs = filtered(), t = today();
    $("#ar-cnt").textContent = rs.length + " of " + D.rows.length + (D.rows.length === 1 ? " request" : " requests");
    if (!rs.length) { $("#ar-body").innerHTML = "<div class='card ar-empty'>" + (D.rows.length ? "No requests match these filters." : "No requests yet. Send posts from the Content Calendar, or press New request.") + "</div>"; return; }
    var stl = statuses(), asl = assignees(), ed = canEdit();
    var HD = [["deliverables", "Deliverables"], ["purpose", "Purpose"], ["type", "Asset type"], ["status", "Status"], ["assigned", "Assigned"], ["date", "Posting date"], ["output", "Output"]];
    $("#ar-body").innerHTML = "<div class='ar-tw'><table class='ar-t" + (QUIET ? " still" : "") + "'><thead><tr>" + HD.map(function (h) {
      var on = F.sort === h[0], tip = h[0] === "date" ? (on && F.dir > 0 ? "Newest first" : "Oldest first") : (on && F.dir > 0 ? "Z to A" : "A to Z");
      return "<th><button type='button' data-sort='" + h[0] + "' class='" + (on ? "on" : "") + "' title='Sort: " + tip + "'>" + h[1] + "<i>" + (on ? (F.dir > 0 ? "▲" : "▼") : "▲▼") + "</i></button></th>";
    }).join("") + "<th></th></tr></thead><tbody>" + rs.map(function (r) {
      var late = r.date && r.date < t && !isClosed(r.status);
      return "<tr data-id='" + esc(r.id) + "'" + (r.id === SAVED ? " class='ar-saved'" : "") + "><td class='ar-n'><button type='button' class='ar-open' data-a='view' title='Show the full request'>" + esc(r.deliverables || "Untitled") + "</button>" + (isCal(r) ? "<span class='ar-src' title='Sent from the Content Calendar (" + esc(calLab(r)) + ")'>" + esc(calLab(r)) + "</span>" + (orphan(r) ? "<span class='ar-src ar-orph' title='Its calendar post was deleted. Connect it to a post from the Content Calendar, or archive it.'>Post deleted</span>" : "") : /ad structure/i.test(r.source) ? "<span class='ar-src' title='Sent from the Ad Structure Editor'>Ad plan</span>" : "") + (r.instructions ? "<small>" + esc(r.instructions.length > 90 ? r.instructions.slice(0, 89) + "…" : r.instructions) + "</small>" : "") + "</td>" +
        "<td>" + esc(r.purpose || "—") + "</td><td>" + esc(r.type || "—") + "</td>" +
        (ed ? "<td><select class='ar-st" + (onCol(col(r.status)) === "#fff" ? " dk" : "") + "' data-f='status' style='" + stStyle(r.status) + "' aria-label='Status'>" + opts(stl, r.status, r.status ? "" : "<option value='' selected>Not set</option>") + "</select></td>" +
        "<td><select class='ar-as' data-f='assigned' aria-label='Assigned'>" + opts(asl, r.assigned, "<option value=''" + (r.assigned ? "" : " selected") + ">Unassigned</option>") + "</select></td>"
          : "<td><span class='ar-chip' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span></td><td>" + esc(r.assigned || "Unassigned") + "</td>") +
        "<td class='ar-d" + (late ? " late" : "") + "'" + (late ? " title='Posting date has passed'" : "") + ">" + (r.date ? esc(nice(r.date).replace(/, \d{4}$/, "")) + "<small>" + r.date.slice(0, 4) + "</small>" : "<span style='color:var(--mut)'>—</span>") + "</td>" +
        "<td class='ar-o'>" + (links(r.output).length ? "<div class='ar-ow'>" + (prev(links(r.output)[0], "ar-pv sm") || "") + links(r.output).map(function (u, i) { return "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>Open" + (links(r.output).length > 1 ? " " + (i + 1) : "") + " ↗</a>"; }).join(" ") + "</div>" : r.output ? esc(r.output) : "<span>Not yet</span>") + "</td>" +
        "<td>" + (ed ? "<button type='button' class='btn ar-eb' data-a='edit' aria-label='Edit " + esc(r.deliverables || "request") + "'>" + ICON_PEN + "Edit</button>" : "") + "</td></tr>";
    }).join("") + "</tbody></table></div>";
  }
  var SAVED = "", QUIET = false; /* QUIET: redraw after a save without easing every row in again */
  function byId(id) { for (var i = 0; i < D.rows.length; i++) if (D.rows[i].id === id) return D.rows[i]; return null; }
  function update(r, fields, el) {
    var old = {}; Object.keys(fields).forEach(function (k) { old[k] = r[k]; r[k] = fields[k]; });
    if (el) el.classList.add("ar-busy");
    return apiPost({ action: "update", id: r.id, fields: fields }).then(function (x) {
      if (!x.ok) throw new Error(x.error || "Unknown error");
      lset("xpm_ar_rows", D); setMsg("Saved to the sheet"); SAVED = r.id; QUIET = true; render(); SAVED = ""; QUIET = false;
    }).catch(function (e) { Object.keys(old).forEach(function (k) { r[k] = old[k]; }); render(); alert("Couldn't save: " + e.message); });
  }

  /* ---------- details / new request ---------- */
  var md = document.createElement("div"); md.id = "ar-modal"; document.body.appendChild(md);
  function closeForm() { /* fade out, then clear */
    var m = md.querySelector(".modal"); if (!m || m.classList.contains("closing")) { if (!m) md.innerHTML = ""; return; }
    m.classList.add("closing"); setTimeout(function () { if (m.parentNode === md) md.innerHTML = ""; }, 170);
  }
  /* read-only details: everything about a request, with previews of the references and the output */
  function openView(r) {
    function sec(t, inner) { return "<div class='ar-dvs'><h3>" + t + "</h3>" + inner + "</div>"; }
    function txt(v, empty) { return v && String(v).trim() ? "<div class='tx'>" + esc(v) + "</div>" : "<div class='tx mu'>" + empty + "</div>"; }
    var refs = links(r.refs), outs = links(r.output), refPv = refs.map(function (u) { return prev(u); }).join("");
    var refTxt = String(r.refs || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(function (l) { return l && !/^https?:\/\//i.test(l); }).join("\n");
    md.innerHTML = "<div class='modal' id='ar-back'><form class='ar-dv' id='ardv' onsubmit='return false'>" +
      "<div class='ar-dvh'><h2>" + esc(r.deliverables || "Untitled") + "</h2><button type='button' class='ar-dvx' id='a-x' aria-label='Close'>" + ICON_X + "</button></div>" +
      "<div class='ar-dvm'><span class='ar-chip' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span>" +
      (r.purpose ? "<span>Purpose <b>" + esc(r.purpose) + "</b></span>" : "") + (r.type ? "<span>Type <b>" + esc(r.type) + "</b></span>" : "") +
      "<span>Assigned <b>" + esc(r.assigned || "Unassigned") + "</b></span>" + (r.date ? "<span>Posting <b>" + esc(nice(r.date)) + "</b></span>" : "") + "</div>" +
      sec("Instructions", txt(r.instructions, "No instructions.")) +
      sec("References", (refPv ? "<div class='ar-dvp'>" + refPv + "</div>" : "") + (refs.length ? "<div class='ar-links' style='margin-top:6px'>" + refs.map(function (u) { return "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + esc(u) + "</a>"; }).join("") + "</div>" : "") + (refTxt ? txt(refTxt) : "") + (!refs.length && !refTxt ? txt("", "No references.") : "")) +
      (r.captions ? sec("Captions", txt(r.captions)) : "") +
      sec("Output", outs.length ? "<div class='ar-dvp'>" + outs.map(function (u) { return prev(u); }).join("") + "</div><div class='ar-links' style='margin-top:6px'>" + outs.map(function (u) { return "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + esc(u) + "</a>"; }).join("") + "</div>" : txt(r.output, "Not delivered yet.")) +
      /* view-only accounts can still move a request along: its status and output link */
      (canEdit() ? "" : "<div class='ar-dvs ar-dvq'><h3>Update</h3><div class='ar-dvqr'><label>Status<select id='dv-st' class='ar-st' style='" + stStyle(r.status) + "'>" + opts(statuses(), r.status, r.status ? "" : "<option value='' selected>Not set</option>") + "</select></label>" +
        "<label>Output link<input type='text' id='dv-out' value='" + esc(r.output || "") + "' placeholder='Link to the finished asset'></label></div><p class='ar-err' id='dv-err'></p><div class='btns'><button type='button' class='btn pri' id='dv-save'>Save</button></div></div>") +
      "</form></div>";
    $("#a-x").onclick = closeForm; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(); };
    if ($("#dv-st")) {
      $("#dv-st").onchange = function () { this.setAttribute("style", stStyle(this.value)); };
      $("#dv-save").onclick = function () {
        var f = {}, st = $("#dv-st").value, out = $("#dv-out").value.trim(), b = this;
        if (st !== (r.status || "")) f.status = st; if (out !== String(r.output || "").trim()) f.output = out;
        if (out && !/^https?:\/\//i.test(out.split(/\s+/)[0])) { $("#dv-err").textContent = "The output link must start with http:// or https://"; return; }
        if (!Object.keys(f).length) { closeForm(); return; }
        b.disabled = true; b.textContent = "Saving…";
        apiPost({ action: "update", id: r.id, fields: f }).then(function (x) {
          if (!x.ok) throw new Error(x.error || "Unknown error");
          Object.keys(f).forEach(function (k) { r[k] = f[k]; }); lset("xpm_ar_rows", D); setMsg("Saved to the sheet"); closeForm(); SAVED = r.id; QUIET = true; render(); SAVED = ""; QUIET = false;
        }).catch(function (e) { b.disabled = false; b.textContent = "Save"; $("#dv-err").textContent = "Couldn't save: " + e.message; });
      };
    }
    $("#a-x").focus();
  }
  /* asset-requests.html#req=<id> (from the Ad Structure and the calendar) opens that request: the editor for editors, details for others */
  function openFromHash() {
    var m = /[#&]req=([^&]+)/.exec(location.hash); if (!m || !D) return;
    var r = byId(decodeURIComponent(m[1])); if (!r) return;
    history.replaceState(null, "", location.pathname + location.search);
    if (canEdit()) openForm(r); else openView(r);
  }
  function openForm(r) {
    var v = r || { deliverables: "", purpose: purposes()[0] || "Socials", type: "", status: statuses()[0] || "Requested", assigned: "", date: "", output: "", instructions: "", refs: "", captions: "" };
    function ta(id, lb, val, ph) { return "<label>" + lb + "<textarea id='" + id + "' placeholder='" + (ph || "") + "'>" + esc(val) + "</textarea></label>"; }
    md.innerHTML = "<div class='modal' id='ar-back'><form id='arf'><h2>" + (r ? "Request details" : "New request") + "</h2>" +
      (r && orphan(r) ? "<p class='note' style='margin:-6px 0 0;color:var(--red)'>Orphaned: its " + esc(calLab(r)) + " post was deleted. In the Content Calendar, open a post and choose Request asset (or pick it when adding a new post) to connect it again.</p>" : "") +
      (r && /calendar/i.test(r.source) ? "<p class='note' style='margin:-6px 0 0'>Sent from the " + esc(calLab(r)) + ". Sending the post again updates the deliverable, asset type, date, instructions, references and captions; assigned and output stay as you set them here.</p>" : "") +
      "<label>Deliverables<input type='text' id='a-del' value='" + esc(v.deliverables) + "' placeholder='What needs to be made?'></label>" +
      "<div class='two'><label>Purpose<input type='text' id='a-pu' list='a-pul' value='" + esc(v.purpose) + "'><datalist id='a-pul'>" + purposes().map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("") + "</datalist></label>" +
      "<label>Asset type<select id='a-ty'>" + opts(types(), v.type, "<option value=''" + (v.type ? "" : " selected") + ">Not set</option>") + "</select></label></div>" +
      "<div class='two'><label>Posting date<input type='date' id='a-date' value='" + esc(v.date) + "'></label><span></span></div>" +
      "<div class='two'><label>Status<select id='a-st'>" + opts(statuses(), v.status) + "</select></label><label>Assigned<select id='a-as'>" + opts(assignees(), v.assigned, "<option value=''>Unassigned</option>") + "</select></label></div>" +
      "<label>Output<span class='ar-up'><input type='text' id='a-out' value='" + esc(v.output) + "' placeholder='Link to the finished image or video'><button type='button' class='btn' data-up='out'>Upload</button></span></label><input type='file' id='a-fout' accept='image/*,video/mp4,video/quicktime,video/webm' hidden><div class='ar-pvs' id='a-outp'></div><span class='ar-upm' id='a-upm-out'></span>" +
      ta("a-ins", "Instructions", v.instructions, "Shot list, look and feel, what to avoid…") +
      ta("a-ref", "References", v.refs, "One link per line") + "<div class='ar-upr'><button type='button' class='btn' data-up='ref'>Upload image or video</button><span class='ar-upm' id='a-upm-ref'>Saved to the shared Drive folder. Pick several at once if you like.</span></div><input type='file' id='a-fref' accept='image/*,video/mp4,video/quicktime,video/webm' multiple hidden><div class='ar-links' id='a-refl'></div>" +
      ta("a-cap", "Captions", v.captions) +
      "<p class='ar-err' id='a-err'></p><div class='btns'><button class='btn pri' type='submit'>" + (r ? "Save" : "Add request") + "</button><button class='btn' type='button' id='a-x'>Cancel</button>" + (r ? "<button class='btn dang' type='button' id='a-del-r' style='margin-left:auto'>Delete</button>" : D.sheetUrl ? "<a class='btn' href='" + esc(D.sheetUrl) + "' target='_blank' rel='noopener' style='margin-left:auto'>Open sheet</a>" : "") + "</div></form></div>";
    function refl() {
      var ls = links($("#a-ref").value);
      $("#a-refl").innerHTML = (ls.some(thumbOf) ? "<div class='ar-pvs'>" + ls.map(function (u) { return prev(u); }).join("") + "</div>" : "") + ls.map(function (u) { return "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + esc(u) + "</a>"; }).join("");
    }
    function outp() { var u = links($("#a-out").value)[0]; $("#a-outp").innerHTML = u ? prev(u) : ""; }
    refl(); outp(); $("#a-ref").addEventListener("input", refl); $("#a-out").addEventListener("input", outp);
    var busy = 0;
    function up(kind, files) {
      var m = $("#a-upm-" + kind), done = 0, chain = Promise.resolve(), fail = "";
      busy++; m.style.color = "";
      files.forEach(function (f, i) {
        chain = chain.then(function () {
          m.textContent = "Uploading " + (i + 1) + " of " + files.length + "…";
          return upload(f).then(function (url) {
            done++;
            if (kind === "out") { $("#a-out").value = url; outp(); }
            else { var t = $("#a-ref"); t.value = (t.value.trim() ? t.value.trim() + "\n" : "") + url; refl(); }
          });
        }).catch(function (e) { fail = e.message; });
      });
      chain.then(function () { busy--; m.textContent = fail ? (done ? done + " uploaded, " : "") + "failed: " + fail : "Uploaded. Save to keep it."; m.style.color = fail ? "var(--red)" : ""; });
    }
    md.querySelectorAll("[data-up]").forEach(function (b) { b.onclick = function () { $(b.getAttribute("data-up") === "out" ? "#a-fout" : "#a-fref").click(); }; });
    $("#a-fout").onchange = function () { var f = [].slice.call(this.files || []).slice(0, 1); this.value = ""; if (f.length) up("out", f); };
    $("#a-fref").onchange = function () { var f = [].slice.call(this.files || []); this.value = ""; if (f.length) up("ref", f); };
    $("#a-x").onclick = closeForm; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(); };
    if ($("#a-del-r")) $("#a-del-r").onclick = function () {
      if (!confirm("Delete “" + (r.deliverables || "this request") + "”?\n\nIt's removed from the Active tab of the Google Sheet for good. To keep a copy, use Archive instead." + (/calendar|ad structure/i.test(r.source) ? "\n\nIt was sent from the " + (/calendar/i.test(r.source) ? "Content Calendar" : "Ad Structure Editor") + "; sending it from there again would add it back." : ""))) return;
      var b = this; b.disabled = true; b.textContent = "Deleting…";
      apiPost({ action: "delete", id: r.id }).then(function (x) {
        if (!x.ok) throw new Error(x.error === "Unknown action" ? "The Asset Requests script needs redeploying as a new version first." : x.error || "Unknown error");
        D.rows = D.rows.filter(function (y) { return y.id !== r.id; }); lset("xpm_ar_rows", D); closeForm(); setMsg("Deleted “" + (r.deliverables || "request") + "” from the sheet."); render();
      }).catch(function (e) { b.disabled = false; b.textContent = "Delete"; $("#a-err").textContent = "Couldn't delete: " + e.message; });
    };
    $("#arf").onsubmit = function (e) {
      e.preventDefault();
      var f = { deliverables: $("#a-del").value.trim(), purpose: $("#a-pu").value.trim(), type: $("#a-ty").value, status: $("#a-st").value, assigned: $("#a-as").value, date: $("#a-date").value, output: $("#a-out").value.trim(), instructions: $("#a-ins").value, refs: $("#a-ref").value.trim(), captions: $("#a-cap").value };
      if (busy) { $("#a-err").textContent = "Wait for the upload to finish."; return; }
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
  addEventListener("keydown", function (e) {
    if (e.key === "Escape" && md.innerHTML) closeForm();
    else if (e.key === "/" && !md.innerHTML && $("#ar-q") && !/^(input|textarea|select)$/i.test((document.activeElement || {}).tagName || "")) { e.preventDefault(); $("#ar-q").focus(); }
  });

  /* ---------- archive: pick by posting date and status, review the list, confirm, then the rows move to the Archived tab ---------- */
  var AX = null;
  function openArchive() {
    if (!base()) { alert("Connect the Asset Requests sheet first."); return; }
    var have = {}; D.rows.forEach(function (r) { have[r.status] = 1; });
    var st = {}; statuses().forEach(function (s) { if (isClosed(s) && have[s]) st[s] = 1; });
    AX = { from: "", to: today(), nodate: false, st: st, skip: {}, busy: false };
    axRender();
  }
  function axMatch() {
    return D.rows.filter(function (r) {
      if (!AX.st[r.status]) return false;
      if (!r.date) return AX.nodate;
      return (!AX.from || r.date >= AX.from) && (!AX.to || r.date <= AX.to);
    }).sort(function (a, b) { return (a.date || "0").localeCompare(b.date || "0") || a.deliverables.localeCompare(b.deliverables); });
  }
  function axRender() {
    var cnt = {}; D.rows.forEach(function (r) { cnt[r.status] = (cnt[r.status] || 0) + 1; });
    md.innerHTML = "<div class='modal' id='ar-back'><form class='ar-axf' id='axf'><h2>Archive requests</h2>" +
      "<p class='note' style='margin:-6px 0 0'>Pick the posting dates and statuses, check the list, then archive. The rows move to the <b>Archived</b> tab of the Google Sheet and no longer show here.</p>" +
      "<div class='ar-axd'><label>Posting date from<input type='date' id='ax-from' value='" + esc(AX.from) + "'></label><label>to<input type='date' id='ax-to' value='" + esc(AX.to) + "'></label>" +
      "<label class='ar-chk'><input type='checkbox' id='ax-nd'" + (AX.nodate ? " checked" : "") + "> Include requests with no posting date</label></div>" +
      "<label>Status</label><div class='ar-axs'>" + statuses().filter(function (s) { return cnt[s]; }).map(function (s) { return "<label style='" + stStyle(s) + "'><input type='checkbox' data-axs='" + esc(s) + "'" + (AX.st[s] ? " checked" : "") + "><i></i>" + esc(s) + " <b>" + cnt[s] + "</b></label>"; }).join("") + "</div>" +
      "<div class='ar-axh' id='ax-h'></div><div class='ar-axl' id='ax-l'></div>" +
      "<p class='ar-axn'>Unarchiving isn't done in the app: to bring a request back, move its row from the Archived tab to the Active tab in the Google Sheet. <a href='" + esc(archUrl()) + "' target='_blank' rel='noopener'>Open the Archived tab ↗</a></p>" +
      "<p class='ar-err' id='ax-err'></p><div class='btns'><button class='btn pri' type='submit' id='ax-go'>Archive</button><button class='btn' type='button' id='a-x'>Cancel</button></div></form></div>";
    axList();
    $("#a-x").onclick = closeForm; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back" && !AX.busy) closeForm(); };
    $("#ax-from").onchange = function () { AX.from = this.value; axList(); };
    $("#ax-to").onchange = function () { AX.to = this.value; axList(); };
    $("#ax-nd").onchange = function () { AX.nodate = this.checked; axList(); };
    md.querySelectorAll("[data-axs]").forEach(function (c) { c.onchange = function () { if (c.checked) AX.st[c.getAttribute("data-axs")] = 1; else delete AX.st[c.getAttribute("data-axs")]; axList(); }; });
    $("#axf").onsubmit = function (e) { e.preventDefault(); axGo(); };
  }
  function axSel() { return axMatch().filter(function (r) { return !AX.skip[r.id]; }); }
  function axList() {
    var m = axMatch(), sel = axSel(), t = today();
    $("#ax-h").innerHTML = "<span><b>" + sel.length + "</b> of " + m.length + (m.length === 1 ? " matching request" : " matching requests") + " selected</span>" + (m.length ? "<span><button type='button' data-axa='1'>Select all</button><button type='button' data-axa='0'>Select none</button></span>" : "");
    $("#ax-l").innerHTML = m.length ? m.map(function (r) {
      return "<label><input type='checkbox' data-axi='" + esc(r.id) + "'" + (AX.skip[r.id] ? "" : " checked") + "><span class='nm'><b>" + esc(r.deliverables || "Untitled") + "</b><small>" + esc([r.date ? nice(r.date) : "No posting date", r.purpose, r.type, r.assigned || "Unassigned"].filter(Boolean).join(" · ")) + "</small></span><span class='st' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span></label>";
    }).join("") : "<div class='none'>No requests match these dates and statuses.</div>";
    md.querySelectorAll("[data-axi]").forEach(function (c) { c.onchange = function () { var id = c.getAttribute("data-axi"); if (c.checked) delete AX.skip[id]; else AX.skip[id] = 1; axList(); }; });
    md.querySelectorAll("[data-axa]").forEach(function (b) { b.onclick = function () { var on = b.getAttribute("data-axa") === "1"; m.forEach(function (r) { if (on) delete AX.skip[r.id]; else AX.skip[r.id] = 1; }); axList(); }; });
    var go = $("#ax-go"); go.disabled = !sel.length || AX.busy; go.textContent = AX.busy ? "Archiving…" : "Archive " + sel.length + (sel.length === 1 ? " request" : " requests");
  }
  function axGo() {
    var sel = axSel(), n = sel.length; if (!n || AX.busy) return;
    if (!confirm("Are you sure you want to archive " + n + (n === 1 ? " request" : " requests") + "?\n\n" + (n === 1 ? "It moves" : "They move") + " from the Active tab to the Archived tab of the Google Sheet and will no longer show in the app.\n\nUnarchiving can't be done here: it needs a manual transfer of the row back to the Active tab in the Google Sheet.")) return;
    AX.busy = true; $("#ax-err").textContent = ""; axList();
    apiPost({ action: "archive", ids: sel.map(function (r) { return r.id; }) }).then(function (x) {
      if (!x.ok) throw new Error(x.error === "Unknown action" ? "The Asset Requests script needs redeploying as a new version first." : x.error || "Unknown error");
      var gone = {}; sel.forEach(function (r) { gone[r.id] = 1; });
      D.rows = D.rows.filter(function (r) { return !gone[r.id]; }); if (x.archiveUrl) D.archiveUrl = x.archiveUrl; lset("xpm_ar_rows", D);
      AX = null; closeForm();
      setMsg("Archived " + x.archived + (x.archived === 1 ? " request" : " requests") + " to the Archived tab" + (x.missing ? " (" + x.missing + " were no longer in the Active tab)" : "") + "."); render();
    }).catch(function (e) { AX.busy = false; axList(); $("#ax-err").textContent = "Couldn't archive: " + e.message; });
  }

  /* ---------- events ---------- */
  $("#main").addEventListener("click", function (e) {
    var a = e.target.closest("[data-a]"), p = e.target.closest("[data-pill]"), so = e.target.closest("[data-sort]");
    if (so) { var k0 = so.getAttribute("data-sort"); if (F.sort === k0) F.dir = -F.dir; else { F.sort = k0; F.dir = 1; } lset("xpm_ar_f", F); body(); return; }
    if (p) { var s = p.getAttribute("data-pill"); F.st = F.st === s ? "open" : s; lset("xpm_ar_f", F); render(); return; }
    if (!a) return;
    var k = a.getAttribute("data-a");
    if (k === "refresh") load();
    else if (k === "new" && canEdit()) openForm(null);
    else if (k === "archive" && canEdit()) openArchive();
    else if (k === "edit" && canEdit()) { var r = byId(a.closest("tr").getAttribute("data-id")); if (r) openForm(r); }
    else if (k === "view") { var r2 = byId(a.closest("tr").getAttribute("data-id")); if (r2) openView(r2); }
  });
  $("#main").addEventListener("change", function (e) {
    var el = e.target, f = el.getAttribute && el.getAttribute("data-f"); if (!f) return;
    var r = byId(el.closest("tr").getAttribute("data-id")); if (!r || !canEdit()) return;
    var o = {}; o[f] = el.value; update(r, o, el.closest("tr"));
  });

  /* ---------- start ---------- */
  XPM.reentrant = true;
  XPM.onLock(function () { D = { rows: [], statuses: [], assignees: [], types: [], sheetUrl: "" }; closeForm(); $("#main").innerHTML = ""; });
  XPM.ready(function () { D = ls("xpm_ar_rows", D); render(); load(); });
})();
