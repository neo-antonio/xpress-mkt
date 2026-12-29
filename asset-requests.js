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
    ".ar-q>svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--mut);pointer-events:none}",
    ".ar-q input{width:100%;box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px 36px 10px 38px;font:inherit;font-size:13.5px;transition:border-color .2s,box-shadow .2s}",
    ".ar-q input::-webkit-search-cancel-button{display:none}",
    /* search suggestions */
    ".ar-qs{position:absolute;left:0;top:calc(100% + 6px);z-index:60;width:max(100%,560px);max-width:calc(100vw - 32px);max-height:420px;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 16px 40px rgba(3,24,38,.2);padding:6px;animation:arPop .14s ease-out}",
    ".ar-qs[hidden]{display:none}",
    ".ar-qsh{display:flex;justify-content:space-between;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--mut);padding:8px 10px 4px}.ar-qsh span{text-transform:none;letter-spacing:0;font-weight:600}",
    ".ar-q .ar-qs .ar-qsi{position:static;transform:none;display:flex;align-items:center;gap:10px;width:100%;height:auto;border:0;border-radius:8px;background:none;padding:8px 10px;font:inherit;color:var(--ink);text-align:left;cursor:pointer}",
    ".ar-q .ar-qs .ar-qsi.on{background:color-mix(in srgb,var(--accent) 9%,var(--card))}.ar-q .ar-qsi:hover{color:var(--ink)}",
    ".ar-qsi .nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.ar-qsi .nm b{font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ar-qsi .mt{font-size:11.5px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".ar-qsi mark{background:color-mix(in srgb,#f0a020 32%,transparent);color:inherit;border-radius:3px;padding:0 1px}",
    ".ar-qsi .go{display:inline-flex;align-items:center;gap:2px;font-size:12px;font-weight:600;color:var(--accent)}.ar-qsi .go svg{width:14px;height:14px}",
    ".ar-qse{padding:16px 10px;color:var(--mut);font-size:13px}",
    ".ar-qsf{display:flex;align-items:center;gap:5px;padding:8px 10px 4px;margin-top:4px;border-top:1px solid var(--line);font-size:11.5px;color:var(--mut)}.ar-qsf kbd{font:600 10.5px Inter,system-ui,sans-serif;border:1px solid var(--line);border-radius:4px;padding:1px 5px;background:var(--soft);color:var(--ink)}.ar-qsf kbd:nth-of-type(2){margin-left:10px}",
    ".ar-q input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}",
    ".ar-q button{position:absolute;right:8px;top:50%;transform:translateY(-50%);border:0;background:var(--soft);color:var(--mut);width:22px;height:22px;border-radius:50%;cursor:pointer;display:none;place-items:center;padding:0}",
    ".ar-q.has button{display:grid}.ar-q button:hover{color:var(--ink)}",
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
    "#ar-modal select:not(.ar-st){width:100%;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}",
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
    ".ar-axn{margin:0;padding:9px 12px;border-left:3px solid #f2a65a;background:var(--soft);border-radius:0 8px 8px 0;font-size:12.5px;color:var(--mut)}.ar-axn a{color:var(--accent);font-weight:600}",
    /* ---------- greeting ---------- */
    ".ar .top h1{font-size:30px}.ar-lead{font-size:15px;margin:4px 0 0}.ar-lead b{color:var(--ink)}.ar-sync{margin:4px 0 0;font-size:12px;color:var(--mut)}.ar-sync.err{color:var(--red)}",
    /* ---------- the two panels ---------- */
    ".ar-top{display:grid;grid-template-columns:minmax(0,2.2fr) minmax(300px,1fr);gap:16px;margin:4px 0 18px}",
    "@media(max-width:1100px){.ar-top{grid-template-columns:1fr}}",
    ".ar-pn{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 18px 18px;min-width:0;box-shadow:0 1px 2px rgba(3,24,38,.04);height:360px;box-sizing:border-box;display:flex;flex-direction:column}",
    "@media(max-width:1100px){.ar-pn{height:auto;min-height:200px}.ar-fl{max-height:320px}}",
    ".ar-pnh{display:flex;align-items:center;gap:10px;margin:0 0 12px}.ar-pnh h2{margin:0;font-size:16px}",
    ".ar-pni{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:9px;background:color-mix(in srgb,var(--accent) 12%,var(--card));color:var(--accent);flex:none}.ar-pni.fp{background:color-mix(in srgb,#1e9e4a 14%,var(--card));color:#1a8a41}",
    ".ar-pnc{font-size:12px;font-weight:700;color:var(--mut);background:var(--soft);border-radius:999px;padding:2px 9px}",
    ".ar-lnk{border:0;background:none;color:var(--accent);font:inherit;font-size:13px;font-weight:600;cursor:pointer;padding:4px}",
    /* Unassigned: a sliding strip of cards, --n at a time, --i is the first one shown */
    ".ar-uw{overflow:hidden;margin:0 -4px;padding:2px 4px 4px;flex:1;min-height:0}",
    ".ar-ug{--n:5;--i:0;display:flex;gap:10px;height:100%;transition:transform .4s cubic-bezier(.2,.7,.2,1);transform:translateX(calc(var(--i) * -1 * (100% + 10px) / var(--n)))}",
    ".ar-ug>.ar-uc{flex:0 0 calc((100% - (var(--n) - 1) * 10px) / var(--n));cursor:pointer}",
    ".ar-pna{margin-left:auto;display:flex;align-items:center;gap:6px}",
    ".ar-ar{width:30px;height:30px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--ink);display:grid;place-items:center;cursor:pointer;transition:background .2s,opacity .2s}.ar-ar:hover:not(:disabled){background:var(--soft)}.ar-ar:disabled{opacity:.35;cursor:default}",
    ".ar-uc{display:flex;flex-direction:column;gap:8px;padding:12px;box-sizing:border-box;overflow:hidden;border:1px solid var(--line);border-radius:12px;background:color-mix(in srgb,var(--soft) 45%,var(--card));min-width:0;transition:border-color .2s,box-shadow .2s}.ar-uc:hover{border-color:color-mix(in srgb,var(--accent) 40%,var(--line));box-shadow:0 4px 14px rgba(3,24,38,.08)}",
    ".ar-uc.late{border-color:color-mix(in srgb,var(--red) 45%,var(--line))}",
    ".ar-ucv{height:70px;flex:none;margin:-12px -12px 0;border-radius:11px 11px 0 0;overflow:hidden;background:var(--soft)}.ar-ucv img{width:100%;height:100%;object-fit:cover;display:block}",
    ".ar-ut{font-size:14px;font-weight:700;color:var(--ink);line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.ar-uc:hover .ar-ut{color:var(--accent)}.ar-uc:focus-visible{outline:2px solid var(--accent);outline-offset:1px}",
    ".ar-take{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:100%;padding:8px 8px;font-size:12.5px;white-space:nowrap;margin-top:auto}.ar-take.sm{width:auto;padding:5px 10px;font-size:12.5px}",
    ".ar-none{display:flex;align-items:center;gap:8px;padding:22px 6px;color:var(--mut);font-size:13.5px}.ar-none svg{color:#1a8a41}",
    ".ar-fpl{margin:-4px 0 10px;font-size:14px;color:var(--mut)}.ar-fpl b{color:var(--ink)}.ar-fpl .late{color:var(--red);font-weight:600}",
    ".ar-fl{display:flex;flex-direction:column;gap:6px;flex:1;min-height:0;overflow:auto;padding-right:2px}",
    ".ar-fr{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:9px 11px;cursor:pointer;font:inherit;color:var(--ink);transition:border-color .2s,background .2s}.ar-fr:hover{border-color:color-mix(in srgb,var(--accent) 40%,var(--line))}",
    ".ar-fr.now{border-left:3px solid #1e9e4a}.ar-fr.late{border-left:3px solid var(--red)}",
    ".ar-fr .nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.ar-fr .nm b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    /* ---------- tags, due dates ---------- */
    ".ar-tgs{display:flex;flex-wrap:wrap;gap:4px}",
    ".ar-tg{font-size:10.5px;font-weight:700;letter-spacing:.01em;border-radius:5px;padding:2px 7px;background:var(--soft);color:var(--mut);white-space:nowrap}",
    ".ar-tg.cal{background:color-mix(in srgb,var(--accent) 13%,var(--card));color:var(--accent)}.ar-tg.plan{background:color-mix(in srgb,#8e5bd8 15%,var(--card));color:#7a48c4}.ar-tg.orph{background:var(--badbg);color:var(--red)}",
    ".ar-tg.pu{background:color-mix(in srgb,#f59f1b 17%,var(--card));color:#a8620a}.ar-tg.ty{background:color-mix(in srgb,#0aa5a5 15%,var(--card));color:#087f7f}",
    ".ar-due{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:var(--mut);border-radius:6px;padding:2px 7px 2px 5px;width:max-content;background:var(--soft);white-space:nowrap}",
    ".ar-due.late{background:var(--red);color:#fff}.ar-due.now{background:color-mix(in srgb,#f0a020 22%,var(--card));color:#a26507}.ar-due.ok{background:color-mix(in srgb,#1e9e4a 15%,var(--card));color:#1a8a41}.ar-due.none{background:none;padding-left:0}",
    /* ---------- boards ---------- */
    ".ar-boards{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 10px;align-items:flex-start;scrollbar-width:none;user-select:none}.ar-boards::-webkit-scrollbar{display:none}.ar-boards.panning,.ar-boards.panning *{cursor:default!important}",
    ".ar-boards .ar-bt,.ar-boards .ar-ch b{user-select:text}",
    ".ar-col{flex:0 0 280px;background:color-mix(in srgb,var(--line) 32%,transparent);border:1px solid var(--line);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;transition:background .2s,box-shadow .2s}",
    ".ar-col.me{background:color-mix(in srgb,var(--accent) 8%,transparent);border-color:color-mix(in srgb,var(--accent) 30%,var(--line))}",
    ".ar-col.over{box-shadow:0 0 0 2px var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}.ar-col.flash{animation:arFlash 1.3s ease-out}",
    "@keyframes arFlash{0%,40%{box-shadow:0 0 0 3px var(--accent)}100%{box-shadow:0 0 0 0 transparent}}",
    ".ar-ch{display:flex;align-items:center;gap:8px;padding:2px 2px 4px}.ar-ch b{font-size:14px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ar-ch b small{font-weight:500;color:var(--mut)}",
    ".ar-lt{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;font-weight:700;color:var(--red)}",
    ".ar-av{display:inline-grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;color:#fff;font-size:12px;font-weight:700;letter-spacing:.02em}.ar-av.un{background:var(--line);color:var(--mut);width:26px;height:26px}",
    ".ar-cards{display:flex;flex-direction:column;gap:8px;min-height:40px;max-height:min(880px,calc(100vh - 150px));overflow-y:auto;padding:1px 1px 2px;scrollbar-width:none;overscroll-behavior:contain;--ft:0px;--fb:0px;-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 var(--ft),#000 calc(100% - var(--fb)),transparent 100%);mask-image:linear-gradient(to bottom,transparent 0,#000 var(--ft),#000 calc(100% - var(--fb)),transparent 100%)}",
    ".ar-cards::-webkit-scrollbar{display:none}.ar-cards.fb{--fb:56px}.ar-cards.ft{--ft:36px}",
    ".ar-ce{padding:16px 8px;text-align:center;font-size:12.5px;color:var(--mut);border:1.5px dashed var(--line);border-radius:10px}",
    ".ar-bc{display:flex;flex-direction:column;gap:7px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 11px;cursor:pointer;box-shadow:0 1px 2px rgba(3,24,38,.06);transition:box-shadow .2s,border-color .2s,transform .15s,opacity .2s;animation:arIn .28s cubic-bezier(.2,.7,.2,1) both}",
    ".ar-boards.still .ar-bc{animation:none}.ar-bc:hover{border-color:color-mix(in srgb,var(--accent) 45%,var(--line));box-shadow:0 4px 12px rgba(3,24,38,.1)}.ar-bc:focus-visible{outline:2px solid var(--accent);outline-offset:1px}",
    ".ar-bc.late{border-left:3px solid var(--red)}.ar-bc.drag{opacity:.4;transform:rotate(1.5deg)}.ar-bc.ar-saved{animation:arGlowB 1.2s ease-out}",
    "@keyframes arGlowB{0%{box-shadow:0 0 0 3px color-mix(in srgb,var(--good) 45%,transparent)}100%{box-shadow:0 1px 2px rgba(3,24,38,.06)}}",
    ".ar-bcv{margin:-10px -11px 0;height:110px;border-radius:9px 9px 0 0;overflow:hidden;background:var(--soft)}.ar-bcv img{width:100%;height:100%;object-fit:cover;display:block}",
    ".ar-bt{font-size:13.5px;font-weight:600;line-height:1.35;color:var(--ink);overflow-wrap:anywhere}",
    ".ar-bf{display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
    ".ar-chip.sm{padding:2px 8px;font-size:11px}",
    ".ar-cc{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;color:var(--mut);margin-left:auto}",
    /* ---------- the card ---------- */
    "#ar-modal .modal.ar-cmw{align-items:center;padding:24px}",
    ".ar-cm{width:min(1120px,100%);max-height:calc(100vh - 48px);background:var(--card);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.35);animation:arPop .2s cubic-bezier(.2,.7,.2,1)}",
    ".ar-cmw.still .ar-cm{animation:none}@keyframes arPop{from{opacity:0;transform:translateY(10px) scale(.985)}}",
    "#ar-modal .modal.ar-cmw.closing .ar-cm{animation:arDown .16s ease-in forwards}",
    ".ar-cvr{position:relative;height:200px;flex:none;background:color-mix(in srgb,var(--line) 70%,#d8c9b8);display:flex;justify-content:center;overflow:hidden}.ar-cvr img{height:100%;max-width:100%;object-fit:contain}",
    ".ar-cvr.none{height:64px;background:color-mix(in srgb,var(--accent) 10%,var(--soft))}",
    ".ar-cvl{position:absolute;left:18px;top:16px;font-size:13px;font-weight:700;border-radius:6px;padding:4px 10px;background:var(--sc);color:var(--so);box-shadow:0 1px 3px rgba(0,0,0,.15)}",
    ".ar-cvb{position:absolute;right:14px;top:12px;display:flex;gap:8px}",
    ".ar-cvx{width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.92);color:#1d2a33;display:grid;place-items:center;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.18);transition:background .2s}.ar-cvx:hover{background:#fff}.ar-cvx.ok{background:#d4edbc}",
    ".ar-cb{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(300px,1fr);min-height:0;flex:1}",
    "@media(max-width:820px){.ar-cb{grid-template-columns:1fr;overflow:auto}.ar-cl,.ar-cr{overflow:visible!important}}",
    ".ar-cl{overflow:auto;padding:20px 26px 26px;display:flex;flex-direction:column;gap:16px}",
    ".ar-ctt{display:flex;align-items:flex-start;gap:12px}.ar-ctt svg{flex:none;margin-top:3px;color:var(--mut)}.ar-ctt h2{margin:0;font-size:20px;line-height:1.3}",
    ".ar-cmeta{display:flex;flex-wrap:wrap;gap:14px 26px}.ar-cmeta>div{display:flex;flex-direction:column;gap:6px}.ar-cmeta>div>span.lb{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--mut)}",
    ".ar-cmeta>div:nth-child(2){flex-direction:row;flex-wrap:wrap;align-items:center}.ar-cmeta>div:nth-child(2)>span.lb{width:100%}",
    ".ar-cmeta .ar-pd{font-size:13px;font-weight:600;padding:5px 2px}.ar-cmeta .ar-due{font-size:13px;padding:5px 10px}#ar-modal .ar-cmeta select.ar-as{width:auto;min-width:160px;padding:6px 10px}#ar-modal .ar-cmeta .ar-st{padding:6px 28px 6px 12px;font-size:13px}#ar-modal select.ar-st{width:auto;background-color:var(--sc);color:var(--so);border:0;border-radius:20px;font-weight:700}",
    ".ar-who{display:inline-flex;align-items:center;gap:7px;font-weight:600}.ar-who.mu{color:var(--mut);font-weight:500}",
    ".ar-outr{display:flex;gap:8px;margin-top:8px}.ar-outr input{flex:1;min-width:0;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}",
    ".ar-cr{background:color-mix(in srgb,var(--soft) 80%,var(--card));border-left:1px solid var(--line);overflow:auto;padding:18px 20px;display:flex;flex-direction:column;gap:14px}",
    ".ar-crh{display:flex;align-items:center;gap:10px}.ar-crh svg{color:var(--mut)}.ar-crh b{flex:1;font-size:15px}.btn.sm{padding:6px 12px;font-size:13px}",
    ".ar-cin{display:flex;gap:10px}.ar-cin>div{flex:1;min-width:0}.ar-cin textarea{width:100%;box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 11px;font:inherit;font-size:13.5px;resize:vertical;min-height:42px;box-shadow:0 1px 2px rgba(3,24,38,.05)}",
    ".ar-cin textarea:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}.ar-cinb{display:flex;align-items:center;gap:10px;margin-top:6px}.ar-cinb .ar-err:empty{display:none}",
    ".ar-acts{display:flex;flex-direction:column;gap:14px}",
    ".ar-act{display:flex;gap:10px;font-size:13.5px;line-height:1.45;color:var(--ink)}.ar-act>div{min-width:0;flex:1}",
    ".ar-ah{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.ar-act time{font-size:12px;color:var(--accent)}.ar-act.ac time{display:block}",
    /* comments: the box with its attachments, and pictures in comments */
    ".ar-cbox{border:1px solid var(--line);border-radius:10px;background:var(--card);box-shadow:0 1px 2px rgba(3,24,38,.05);transition:border-color .2s,box-shadow .2s}",
    ".ar-cbox:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}.ar-cbox.drop{border-color:var(--accent);border-style:dashed;background:color-mix(in srgb,var(--accent) 6%,var(--card))}",
    ".ar-cin .ar-cbox textarea{border:0!important;box-shadow:none!important;background:none;border-radius:10px}",
    ".ar-catt{display:none;flex-wrap:wrap;gap:6px;padding:0 9px 9px}.ar-cbox.has .ar-catt{display:flex}",
    ".ar-ca{position:relative;display:inline-block}.ar-ca .ar-pv.sm{width:56px;height:56px}.ar-ca button{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:0;background:#1d2a33;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}.ar-ca button svg{width:10px;height:10px}",
    ".ar-ca.up{width:56px;height:56px;border-radius:6px;background:var(--soft);display:grid;place-items:center}.ar-ca.up i{width:18px;height:18px;border-radius:50%;border:2.5px solid var(--line);border-top-color:var(--accent);animation:arSpin .8s linear infinite}",
    "@keyframes arSpin{to{transform:rotate(360deg)}}",
    ".ar-cat{display:inline-flex;align-items:center;gap:5px;border:0;background:none;color:var(--mut);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;padding:5px 6px;border-radius:6px}.ar-cat:hover{background:var(--soft);color:var(--ink)}",
    ".ar-cms{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px}.ar-cms.one{grid-template-columns:minmax(0,1fr)}",
    ".ar-cms .ar-cpv{width:100%;height:150px;border-radius:10px}.ar-cms.one .ar-cpv{height:auto;aspect-ratio:auto;min-height:120px;max-height:260px}.ar-cms.one .ar-cpv img{position:static;width:100%;height:auto;max-height:260px;object-fit:contain;background:var(--soft)}",
    ".ar-bub a{color:var(--accent);overflow-wrap:anywhere}",
    ".ar-bub{margin-top:5px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 12px;box-shadow:0 1px 2px rgba(3,24,38,.06);white-space:pre-wrap;overflow-wrap:anywhere}",
    ".ar-nocm{margin:0;color:var(--mut);font-size:13px}.ar-nocm.only{display:none}.ar-acts.noact .ar-nocm.only{display:block}",
    ".ar-acts.noact .ar-act.ac{display:none}",
    /* click-to-change fields: they look the same as when reading, with a soft highlight on hover */
    "[data-ed]{cursor:text;border-radius:7px;transition:background .15s,box-shadow .15s}",
    ".ar-cl [data-ed]:hover:not(.editing){background:color-mix(in srgb,var(--soft) 85%,transparent);box-shadow:0 0 0 4px color-mix(in srgb,var(--soft) 85%,transparent)}",
    "[data-ed]:focus-visible{outline:2px solid var(--accent);outline-offset:3px}",
    ".ar-tge,.ar-tg[data-ed],.ar-dw{cursor:pointer;display:inline-flex}.ar-tg.add{background:none;border:1px dashed var(--line);color:var(--mut)}",
    ".ar-ie{width:100%;box-sizing:border-box;font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--accent);border-radius:7px;padding:6px 9px;box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent);outline:none;line-height:1.55}",
    ".ar-ie.h{font-size:20px;font-weight:700;padding:2px 8px;line-height:1.3}.ar-ie.ta{resize:vertical;font-size:14px}.ar-ie.sel{width:auto;font-size:12px;font-weight:600;padding:3px 6px}",
    "h2[data-ed].editing{flex:1}.ar-dw.editing .ar-ie{width:auto}",
    ".ar-dvs h3{display:flex;align-items:center;gap:8px}",
    ".ar-up2{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:6px;padding:2px 8px;font:inherit;font-size:11px;font-weight:600;letter-spacing:0;text-transform:none;cursor:pointer}.ar-up2:hover{background:var(--soft)}.ar-up2.dng{color:var(--red)}.ar-up2 svg{width:11px;height:11px}",
    ".ar-up2:first-of-type{margin-left:auto}",
    ".ar-links span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--accent);font-size:12.5px}",
    ".ar-cft{margin-top:auto;padding-top:8px;border-top:1px solid var(--line)}.ar-lnk.dng{color:var(--red);padding:4px 0}",
    /* list popup */
    "#ar-modal .modal.ar-lmw{align-items:center;padding:24px}",
    ".ar-lm{width:min(820px,100%);max-height:calc(100vh - 48px);background:var(--card);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.35);animation:arPop .2s cubic-bezier(.2,.7,.2,1)}",
    "#ar-modal .modal.ar-lmw.closing .ar-lm{animation:arDown .16s ease-in forwards}",
    ".ar-lmh{display:flex;align-items:flex-start;gap:12px;padding:18px 20px;border-bottom:1px solid var(--line)}.ar-lmh>div{flex:1}.ar-lmh h2{margin:0;font-size:18px;display:flex;align-items:center;gap:8px}.ar-lmh p{margin:2px 0 0;color:var(--mut);font-size:13px}",
    ".ar-pni.hold{background:color-mix(in srgb,#e2457a 13%,var(--card));color:#c23465}",
    ".ar-lml{overflow:auto;padding:10px;display:flex;flex-direction:column;gap:6px}",
    ".ar-li{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;cursor:pointer;transition:border-color .2s,background .2s}.ar-li:hover{border-color:color-mix(in srgb,var(--accent) 40%,var(--line));background:color-mix(in srgb,var(--soft) 40%,var(--card))}",
    ".ar-li .nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.ar-li .nm b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ar-li .ar-take.sm{width:auto}",
    ".ar-lb{display:inline-flex;align-items:center;gap:6px}.ar-lb .ar-pnc[hidden]{display:none}",
    /* boards: a menu per person, the linked account, Show all, Add person */
    ".ar-cmb{width:28px;height:28px;border:0;border-radius:7px;background:none;color:var(--mut);display:grid;place-items:center;cursor:pointer;flex:none}.ar-cmb:hover{background:color-mix(in srgb,var(--line) 70%,transparent);color:var(--ink)}",
    ".ar-pmh{display:flex;flex-direction:column;gap:3px;padding:8px 10px 9px;margin-bottom:4px;border-bottom:1px solid var(--line)}.ar-pmh b{font-size:13px}.ar-pmh span{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--mut)}.ar-pmh small{opacity:.8}",
    /* moving a board: a short hold on its header lifts it */
    ".ar-ch{touch-action:pan-y}.ar-col.arm .ar-ch{opacity:.75;transition:opacity .28s}",
    ".ar-col.lift{transform:rotate(-1.2deg) scale(1.015);box-shadow:0 18px 40px rgba(3,24,38,.22);border-color:var(--accent);z-index:3;position:relative;transition:transform .15s,box-shadow .15s}",
    ".ar-boards.moving{user-select:none}.ar-boards.moving .ar-col:not(.lift){transition:transform .2s}",
    ".ar-more{border:1px dashed var(--line);background:color-mix(in srgb,var(--card) 60%,transparent);border-radius:10px;padding:8px;font:inherit;font-size:12.5px;font-weight:600;color:var(--accent);cursor:pointer}.ar-more:hover{background:var(--card)}",
    ".ar-addp{flex:0 0 200px;align-self:flex-start;display:flex;align-items:center;justify-content:center;gap:6px;border:1.5px dashed var(--line);border-radius:14px;background:none;padding:14px;font:inherit;font-size:13px;font-weight:600;color:var(--mut);cursor:pointer}.ar-addp:hover{color:var(--accent);border-color:var(--accent)}",
    ".ar-pm{position:absolute;z-index:90;min-width:190px;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 30px rgba(3,24,38,.2);padding:4px;display:flex;flex-direction:column;animation:arPop .14s ease-out}",
    ".ar-pm button{display:flex;align-items:center;gap:9px;border:0;background:none;padding:8px 10px;border-radius:7px;font:inherit;font-size:13px;color:var(--ink);cursor:pointer;text-align:left}.ar-pm button:hover:not(:disabled),.ar-pm button:focus-visible{background:var(--soft);outline:none}",
    ".ar-pm button svg{color:var(--mut)}.ar-pm button.dng{color:var(--red)}.ar-pm button.dng svg{color:var(--red)}.ar-pm button:disabled{opacity:.45;cursor:not-allowed}.ar-pm small{margin-left:auto;font-size:11px;color:var(--mut)}",
    "#ar-modal .modal form.ar-pf{max-width:420px}",
    /* several outputs */
    ".ar-ols{display:flex;flex-direction:column;gap:4px;margin:6px 0 4px}",
    ".ar-ol{display:flex;align-items:center;gap:6px;padding:5px 6px 5px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card)}.ar-ol a{flex:1;min-width:0;font-size:12.5px;color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".ar-olx{width:24px;height:24px;border:0;border-radius:6px;background:none;color:var(--mut);display:grid;place-items:center;cursor:pointer;flex:none}.ar-olx:hover{background:var(--badbg);color:var(--red)}",
    ".ar-oadd{font-size:12.5px}"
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
  function setMsg(t, err) { msg = err ? t : ""; msgErr = !!err; var el = $("#ar-st"); if (el) { el.textContent = msg; el.className = "ar-sync" + (err ? " err" : ""); el.hidden = !msg; } }
  function load() {
    if (!base()) { render(); return; }
    setMsg("Syncing with the Asset Requests sheet…");
    apiGet().then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      D = { rows: (r.rows || []).map(function (x) { x.purpose = x.purpose || ""; x.type = x.type || ""; return x; }), statuses: r.statuses || [], assignees: r.assignees || [], types: r.types || [], purposes: r.purposes || [], sheetUrl: r.sheetUrl || "", archiveUrl: r.archiveUrl || "", comments: r.comments || {}, me: r.me || null, links: r.links || {}, users: r.users || [] }; lset("xpm_ar_rows", D);
      setMsg("Synced " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })); render(); if (CARD && byId(CARD)) cardDraw(byId(CARD)); openFromHash();
      loadPids().then(function () { if ($("#ar-body")) render(); });
    }).catch(function (e) { setMsg("Couldn't load the sheet (" + e.message + "). Showing the last saved copy.", true); render(); });
  }

  /* ---------- page ---------- */
  function canEdit() { return XPM.can ? XPM.can("assets") : true; }
  var ICON_SEARCH = "<svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' aria-hidden='true'><circle cx='11' cy='11' r='7'/><path d='m20 20-3.5-3.5'/></svg>";
  var ICON_X = "<svg viewBox='0 0 24 24' width='12' height='12' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' aria-hidden='true'><path d='M6 6l12 12M18 6 6 18'/></svg>";
  var ICON_PEN = "<svg viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z'/><path d='m13.5 6.5 4 4'/></svg>";
  /* ---------- page: greeting, up for grabs (max 5, Take), For Posting today, then a board per assignee ---------- */
  var DELIV = /^(for posting|posted|done|archived)$/i; /* the asset is ready: a passed posting date isn't "missed" */
  function delivered(s) { return DELIV.test(String(s || "").trim()); }
  function meName() { var m = D.me && D.me.name || (XPM.me && XPM.me() || {}).name || ""; return m; }
  function first(n) { return String(n || "").trim().split(/\s+/)[0] || "there"; }
  function initials(n) { var p = String(n || "?").trim().split(/\s+/); return ((p[0] || "?")[0] + (p.length > 1 ? p[p.length - 1][0] : (p[0] || "")[1] || "")).toUpperCase(); }
  var AVC = ["#f59f1b", "#2f7de1", "#1e9e4a", "#8e5bd8", "#e2457a", "#0aa5a5", "#d4622b", "#5a6b7d"];
  function avCol(n) { var h = 0; String(n || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return AVC[h % AVC.length]; }
  function av(n, sz) { return "<span class='ar-av' style='background:" + avCol(n) + (sz ? ";width:" + sz + "px;height:" + sz + "px;font-size:" + Math.round(sz * .4) + "px" : "") + "' aria-hidden='true'>" + esc(initials(n)) + "</span>"; }
  function srcTag(r) {
    if (isCal(r)) return "<span class='ar-tg cal' title='Sent from the Content Calendar'>" + esc(calLab(r)) + "</span>" + (orphan(r) ? "<span class='ar-tg orph' title='Its calendar post was deleted'>Post deleted</span>" : "");
    if (/ad structure/i.test(r.source)) return "<span class='ar-tg plan' title='Sent from the Ad Structure Editor'>Ad plan</span>";
    return "<span class='ar-tg man' title='Added on this page or in the sheet'>Request</span>";
  }
  function tags(r) { return "<div class='ar-tgs'>" + srcTag(r) + (r.purpose ? "<span class='ar-tg pu'>" + esc(r.purpose) + "</span>" : "") + (r.type ? "<span class='ar-tg ty'>" + esc(r.type) + "</span>" : "") + "</div>"; }
  /* the asset is due on its posting date */
  function leadDays() { return 0; }
  function dueDay(r) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.date || ""); if (!m) return ""; var d = new Date(+m[1], +m[2] - 1, +m[3] - leadDays()); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function dueCls(r) { var t = today(), d = dueDay(r); if (!d) return "none"; if (delivered(r.status)) return "ok"; return d < t ? "late" : d === t ? "now" : ""; }
  function due(r, long) {
    var c = dueCls(r), d = dueDay(r);
    if (!r.date) return "<span class='ar-due none'>" + IC.cal + "No date</span>";
    var lab = long ? nice(d) : nice(d).replace(/^\w+, /, "").replace(/, \d{4}$/, d.slice(0, 4) === today().slice(0, 4) ? "" : ", " + d.slice(0, 4));
    var post = "Posting and asset due " + nice(d);
    return "<span class='ar-due " + c + "' title='" + (c === "late" ? "Missed: " + post : c === "now" ? "Posting and asset due today" : c === "ok" ? "Delivered · posting " + nice(d) : post) + "'>" + (c === "ok" ? IC.ok : c === "late" ? IC.warn : IC.cal) + esc(lab) + (c === "late" ? " (missed)" : c === "now" ? " (today)" : "") + "</span>";
  }
  function cover(r) { var u = links(r.output).concat(links(r.refs)).filter(thumbOf)[0]; return u ? thumbOf(u) : ""; }
  function ccount(r) { return (D.comments && D.comments[r.id] || []).filter(function (c) { return c.kind === "comment"; }).length; }
  var IC = {
    img: "<svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='16' rx='2.5'/><circle cx='9' cy='9.5' r='1.8'/><path d='m21 16-5.2-5.2L6 20'/></svg>",
    dots: "<svg viewBox='0 0 24 24' width='16' height='16' fill='currentColor' aria-hidden='true'><circle cx='12' cy='5' r='1.8'/><circle cx='12' cy='12' r='1.8'/><circle cx='12' cy='19' r='1.8'/></svg>",
    user: "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/></svg>",
    pen: "<svg viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z'/></svg>",
    trash: "<svg viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9.5 7V4.5h5V7'/></svg>",
    q: "<svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3'/><path d='M12 17h.01'/><circle cx='12' cy='12' r='9.5'/></svg>",
    left: "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m15 5-7 7 7 7'/></svg>",
    right: "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m9 5 7 7-7 7'/></svg>",
    up: "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 19V6M6.5 11.5 12 6l5.5 5.5'/></svg>",
    hold: "<svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' aria-hidden='true'><circle cx='12' cy='12' r='9.5'/><path d='M10 9v6M14 9v6'/></svg>",
    cal: "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' aria-hidden='true'><rect x='4' y='5' width='16' height='15' rx='2'/><path d='M4 10h16M9 3v4M15 3v4'/></svg>",
    ok: "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m5 12.5 4.5 4.5L19 7'/></svg>",
    warn: "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' aria-hidden='true'><circle cx='12' cy='12' r='9'/><path d='M12 7v6M12 16.5v.5'/></svg>",
    msg: "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 3V6a1 1 0 0 1 1-1z'/></svg>",
    hand: "<svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 5v14M5 12h14'/></svg>",
    card: "<svg viewBox='0 0 24 24' width='20' height='20' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='16' rx='2'/><path d='M3 15h18M8 18h3'/></svg>",
    chat: "<svg viewBox='0 0 24 24' width='20' height='20' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 5h16v11H9l-5 4z'/><path d='M8 9h8M8 12h5'/></svg>",
    link: "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='18' cy='5' r='2.5'/><circle cx='6' cy='12' r='2.5'/><circle cx='18' cy='19' r='2.5'/><path d='m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4'/></svg>",
    post: "<svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20.5 3.5 10 14M20.5 3.5l-6.5 17-4-6.5-6.5-4z'/></svg>",
    grab: "<svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 3v4M12 17v4M3 12h4M17 12h4'/><circle cx='12' cy='12' r='4'/></svg>"
  };
  function filtered() {
    var q = F.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (F.st === "open" && isClosed(r.status)) return false;
      if (F.st !== "open" && F.st !== "all" && r.status !== F.st) return false;
      if (F.ty && r.type !== F.ty) return false;
      if (F.pu && r.purpose !== F.pu) return false;
      if (F.ln === "orphan" && !orphan(r)) return false;
      if (F.ln === "cal" && !(isCal(r) && !orphan(r))) return false;
      if (/^(PAX|DAX|COM)$/.test(F.ln) && !(isCal(r) && calLab(r).indexOf(F.ln) === 0)) return false;
      return !q || [r.deliverables, r.instructions, r.captions, r.assigned, r.type, r.purpose, r.status, calLab(r)].join(" ").toLowerCase().indexOf(q) > -1;
    }).sort(byDue);
  }
  function byDue(a, b) { return (a.date || "9999").localeCompare(b.date || "9999") || String(a.deliverables).localeCompare(String(b.deliverables)); }
  function opts(list, cur, first) { var l = list.slice(); if (cur && l.indexOf(cur) < 0) l.push(cur); return (first || "") + l.map(function (x) { return "<option" + (x === cur ? " selected" : "") + ">" + esc(x) + "</option>"; }).join(""); }
  function uniq(k) { var o = []; D.rows.forEach(function (r) { var v = String(r[k] || "").trim(); if (v && o.indexOf(v) < 0) o.push(v); }); return o.sort(); }
  function statuses() { var l = D.statuses.slice(); D.rows.forEach(function (r) { if (r.status && l.indexOf(r.status) < 0) l.push(r.status); }); return l; }
  function assignees() { var l = D.assignees.slice(); uniq("assigned").forEach(function (a) { if (l.indexOf(a) < 0) l.push(a); }); return l; }
  function types() { var l = D.types.length ? D.types.slice() : ["Image", "Video", "Carousel"]; uniq("type").forEach(function (a) { if (l.indexOf(a) < 0) l.push(a); }); return l; }
  function purposes() { var l = D.purposes.length ? D.purposes.slice() : ["Socials", "Ad"]; uniq("purpose").forEach(function (a) { if (l.indexOf(a) < 0) l.push(a); }); return l; }

  var LISTS = { backlog: ["Backlogs", /^on hold$/i, "Requests on hold."], done: ["Done", /^done$/i, "Finished requests."], posted: ["Posted", /^posted$/i, "Requests already posted."] };
  function frame() {
    var ed = canEdit();
    return "<div class='view ar'><div class='top'><div><h1 id='ar-hi'></h1><p class='sub ar-lead' id='ar-lead'></p><p class='ar-sync err' id='ar-st'" + (msg ? "" : " hidden") + ">" + esc(msg) + "</p></div>" +
      "<div class='btns'><button type='button' class='btn' data-a='refresh'>Refresh</button><a class='btn' id='ar-open' target='_blank' rel='noopener' hidden>Open sheet</a>" +
      ["backlog", "done", "posted"].map(function (k) { return "<button type='button' class='btn ar-lb' data-a='list' data-k='" + k + "'>" + LISTS[k][0] + "<span class='ar-pnc' id='ar-n-" + k + "'></span></button>"; }).join("") +
      (ed ? "<button type='button' class='btn' data-a='archive'>Archive</button><button type='button' class='btn pri' data-a='new'>New request</button>" : "") + "</div></div>" +
      (ed ? "" : XPM.viewBar("Open any request to read and comment on it. You can take unassigned requests, and change a request's status and output.")) +
      "<div class='ar-bar'><div class='ar-q' id='ar-qw'>" + ICON_SEARCH + "<input type='search' id='ar-q' placeholder='Search requests' aria-label='Search requests' autocomplete='off' role='combobox' aria-expanded='false' aria-controls='ar-qs' aria-autocomplete='list'><div class='ar-qs' id='ar-qs' role='listbox' hidden></div><button type='button' id='ar-qx' aria-label='Clear search'>" + ICON_X + "</button></div>" +
      "<label class='ar-fc' id='fc-st'><span>Status</span><b></b><select id='ar-fst' aria-label='Status'></select></label>" +
      "<label class='ar-fc' id='fc-pu'><span>Purpose</span><b></b><select id='ar-fpu' aria-label='Purpose'></select></label>" +
      "<label class='ar-fc' id='fc-ty'><span>Type</span><b></b><select id='ar-fty' aria-label='Asset type'></select></label>" +
      "<label class='ar-fc' id='fc-ln'><span>Calendar</span><b></b><select id='ar-fln' aria-label='Calendar link'></select></label>" +
      "<button type='button' class='ar-clr' id='ar-clr' hidden>Clear filters</button></div>" +
      "<div class='ar-top' id='ar-top'></div><div id='ar-body'></div></div>";
  }
  /* search suggestions: matching requests (any status, so finished ones can be found too) and people; Enter opens the highlighted one */
  var SG = { i: -1, items: [] };
  function applyQ(v) { F.q = String(v || "").trim(); lset("xpm_ar_f", F); chips(); body(); }
  function suggClose() { var b = $("#ar-qs"); if (b) { b.hidden = true; b.innerHTML = ""; } var q = $("#ar-q"); if (q) q.setAttribute("aria-expanded", "false"); SG = { i: -1, items: [] }; }
  function hl(t, ws) { var h = esc(t); ws.forEach(function (w) { if (w.length > 1) h = h.replace(new RegExp("(" + esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>"); }); return h; }
  function sugg() {
    var box = $("#ar-qs"), q = $("#ar-q").value.trim().toLowerCase(); if (!box) return;
    if (!q) { suggClose(); return; }
    var ws = q.split(/\s+/).filter(Boolean);
    function hay(r) { return [r.deliverables, r.instructions, r.captions, r.assigned, r.type, r.purpose, r.status, calLab(r), r.source].join(" ").toLowerCase(); }
    var rs = D.rows.filter(function (r) { var h = hay(r); return ws.every(function (w) { return h.indexOf(w) > -1; }); })
      .map(function (r) { var t = String(r.deliverables || "").toLowerCase(); return { r: r, s: (t.indexOf(q) === 0 ? 0 : t.indexOf(q) > -1 ? 1 : 2) + (working(r) ? 0 : .5) }; })
      .sort(function (a, b) { return a.s - b.s || byDue(a.r, b.r); }).slice(0, 7).map(function (x) { return x.r; });
    var ps = assignees().filter(function (p) { return p.toLowerCase().indexOf(q) > -1; }).slice(0, 3);
    SG.items = rs.map(function (r) { return { k: "r", r: r }; }).concat(ps.map(function (p) { return { k: "p", p: p }; })); SG.i = -1; /* nothing picked until ↓: Enter filters the boards */
    var n = D.rows.filter(function (r) { var h = hay(r); return ws.every(function (w) { return h.indexOf(w) > -1; }); }).length;
    box.innerHTML = (rs.length ? "<div class='ar-qsh'>Requests<span>" + n + (n === 1 ? " match" : " matches") + "</span></div>" : "") + rs.map(function (r, i) {
      var a = String(r.assigned || "").trim();
      return "<button type='button' class='ar-qsi' role='option' data-sg='" + i + "' tabindex='-1'><span class='nm'><b>" + hl(r.deliverables || "Untitled", ws) + "</b><span class='mt'>" + esc([isCal(r) ? calLab(r) : /ad structure/i.test(r.source) ? "Ad plan" : "Request", r.purpose, r.type].filter(Boolean).join(" · ")) + "</span></span>" + due(r) +
        (a ? av(a, 22) : "<span class='ar-av un' style='width:22px;height:22px;font-size:10px'>?</span>") + "<span class='ar-chip sm' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span></button>";
    }).join("") +
      (ps.length ? "<div class='ar-qsh'>People</div>" + ps.map(function (p, j) { var c = D.rows.filter(function (r) { return working(r) && String(r.assigned || "").trim().toLowerCase() === p.toLowerCase(); }).length; return "<button type='button' class='ar-qsi p' role='option' data-sg='" + (rs.length + j) + "' tabindex='-1'>" + av(p, 26) + "<span class='nm'><b>" + hl(p, ws) + "</b><span class='mt'>" + c + (c === 1 ? " request" : " requests") + " in progress</span></span><span class='go'>Go to board " + IC.right + "</span></button>"; }).join("") : "") +
      (!rs.length && !ps.length ? "<div class='ar-qse'>No requests match “" + esc($("#ar-q").value.trim()) + "”.</div>" : "<div class='ar-qsf'><kbd>Enter</kbd> filter the boards <kbd>↑</kbd><kbd>↓</kbd> pick a suggestion</div>");
    box.hidden = false; $("#ar-q").setAttribute("aria-expanded", "true"); suggMark();
    box.querySelectorAll("[data-sg]").forEach(function (b) {
      b.onmousedown = function (e) { e.preventDefault(); };
      b.onclick = function () { suggGo(+b.getAttribute("data-sg")); };
      b.onmouseenter = function () { SG.i = +b.getAttribute("data-sg"); suggMark(); };
    });
  }
  function suggMark() { var box = $("#ar-qs"); if (!box) return; box.querySelectorAll("[data-sg]").forEach(function (b) { var on = +b.getAttribute("data-sg") === SG.i; b.classList.toggle("on", on); if (on) b.scrollIntoView({ block: "nearest" }); }); }
  function suggGo(i) {
    var it = SG.items[i]; if (!it) return;
    suggClose(); $("#ar-q").blur();
    if (it.k === "r") { openCard(it.r); return; }
    var col = document.querySelector(".ar-col[data-col='" + it.p.replace(/'/g, "\\'") + "']");
    if (!col) { F.q = ""; $("#ar-q").value = ""; lset("xpm_ar_f", F); chips(); body(); col = document.querySelector(".ar-col[data-col='" + it.p.replace(/'/g, "\\'") + "']"); }
    if (col) { col.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); col.classList.add("flash"); setTimeout(function () { col.classList.remove("flash"); }, 1400); }
  }
  function suggKey(e) {
    var box = $("#ar-qs"); if (!box || box.hidden) { if (e.key === "ArrowDown") sugg(); else if (e.key === "Enter") { e.preventDefault(); applyQ($("#ar-q").value); } return; }
    if (e.key === "ArrowDown") { e.preventDefault(); SG.i = Math.min(SG.items.length - 1, SG.i + 1); suggMark(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); SG.i = Math.max(0, SG.i - 1); suggMark(); }
    else if (e.key === "Enter") { e.preventDefault(); if (SG.i > -1) suggGo(SG.i); else { applyQ($("#ar-q").value); suggClose(); } }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); suggClose(); }
  }
  function chips() {
    [["st", "#ar-fst", "open"], ["pu", "#ar-fpu", ""], ["ty", "#ar-fty", ""], ["ln", "#ar-fln", ""]].forEach(function (x) {
      var sel = $(x[1]), w = sel.parentNode, o = sel.options[sel.selectedIndex];
      w.querySelector("b").textContent = o ? o.textContent.replace(/ \(.*\)$/, "") : "";
      w.classList.toggle("set", F[x[0]] !== x[2]);
    });
    var any = F.q || F.st !== "open" || F.pu || F.ty || F.ln; $("#ar-clr").hidden = !any;
    $("#ar-qw").classList.toggle("has", !!($("#ar-q") && $("#ar-q").value || F.q));
  }
  function render() {
    if (!$("#ar-body")) {
      $("#main").innerHTML = frame();
      $("#ar-q").value = F.q;
      $("#ar-q").addEventListener("input", function () { $("#ar-qw").classList.toggle("has", !!this.value); if (!this.value.trim() && F.q) applyQ(""); sugg(); });
      $("#ar-q").addEventListener("focus", sugg);
      $("#ar-q").addEventListener("keydown", suggKey);
      $("#ar-q").addEventListener("blur", function () { setTimeout(function () { if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest("#ar-qw")) suggClose(); }, 150); });
      $("#ar-qx").onclick = function () { F.q = ""; $("#ar-q").value = ""; lset("xpm_ar_f", F); chips(); body(); suggClose(); $("#ar-q").focus(); };
      $("#ar-clr").onclick = function () { F.q = ""; F.st = "open"; F.pu = F.ty = F.ln = ""; lset("xpm_ar_f", F); render(); };
      [["#ar-fst", "st"], ["#ar-fty", "ty"], ["#ar-fpu", "pu"], ["#ar-fln", "ln"]].forEach(function (x) { $(x[0]).addEventListener("change", function () { F[x[1]] = this.value; lset("xpm_ar_f", F); chips(); body(); }); });
    }
    var o = $("#ar-open"); if (D.sheetUrl) { o.href = D.sheetUrl; o.hidden = false; }
    $("#ar-fst").innerHTML = "<option value='open'>Open (hides Posted, Done, Archived)</option><option value='all'>All statuses</option>" + statuses().map(function (s) { return "<option" + (F.st === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    $("#ar-fst").value = F.st; if ($("#ar-fst").value !== F.st) { F.st = "open"; $("#ar-fst").value = "open"; }
    $("#ar-fty").innerHTML = "<option value=''>All types</option>" + types().map(function (s) { return "<option>" + esc(s) + "</option>"; }).join(""); $("#ar-fty").value = F.ty;
    $("#ar-fpu").innerHTML = "<option value=''>All purposes</option>" + purposes().map(function (s) { return "<option>" + esc(s) + "</option>"; }).join(""); $("#ar-fpu").value = F.pu;
    var no = D.rows.filter(orphan).length;
    $("#ar-fln").innerHTML = "<option value=''>All requests</option><option value='cal'>Linked to a calendar post</option>" + ["PAX", "DAX", "COM"].map(function (k) { return "<option value='" + k + "'>" + k + " Calendar</option>"; }).join("") +
      "<option value='orphan'" + (PIDS ? "" : " disabled") + ">Orphaned: post deleted" + (PIDS ? " (" + no + ")" : " (checking…)") + "</option>";
    $("#ar-fln").value = F.ln; if ($("#ar-fln").value !== F.ln) { F.ln = ""; $("#ar-fln").value = ""; }
    chips(); body();
  }
  /* the two panels on top: Unassigned (five at a time, arrows to browse) and For Posting, the same size */
  var UNI = 0;
  var OFFBOARD = /^(for posting|done|posted|on hold|archived)$/i; /* ready to post, finished or on hold: not on anyone's board */
  function working(r) { return !OFFBOARD.test(String(r.status || "").trim()); }
  function unList() { return filtered().filter(function (r) { return working(r) && !String(r.assigned || "").trim(); }); }
  function unCard(r) {
    var c = cover(r);
    return "<div class='ar-uc " + dueCls(r) + "' data-id='" + esc(r.id) + "' data-a='card' role='button' tabindex='0'>" + (c ? "<div class='ar-ucv'><img src='" + esc(c) + "' alt='' loading='lazy' referrerpolicy='no-referrer' onerror=\"this.parentNode.remove()\"></div>" : "") + tags(r) +
      "<div class='ar-ut'>" + esc(r.deliverables || "Untitled") + "</div>" + due(r) +
      "<button type='button' class='btn pri ar-take' data-a='take' title='Assign it to yourself'>" + IC.hand + "Take request</button></div>";
  }
  function topHtml() {
    var t = today(), un = unList(), per = innerWidth > 1400 ? 5 : innerWidth > 700 ? 3 : 1;
    UNI = Math.max(0, Math.min(UNI, un.length - per));
    var fp = D.rows.filter(function (r) { return /^for posting$/i.test(String(r.status || "").trim()); }).sort(byDue);
    var fpT = fp.filter(function (r) { return r.date === t; }), fpL = fp.filter(function (r) { return r.date && r.date < t; }), fpN = fp.filter(function (r) { return !r.date || r.date > t; });
    var left = "<section class='ar-pn ar-un'><div class='ar-pnh'><span class='ar-pni'>" + IC.q + "</span><h2>Unassigned</h2><span class='ar-pnc'>" + un.length + "</span>" +
      "<span class='ar-pna'>" + (un.length > per ? "<button type='button' class='ar-ar' data-a='unp' aria-label='Previous requests'" + (UNI <= 0 ? " disabled" : "") + ">" + IC.left + "</button><button type='button' class='ar-ar' data-a='unn' aria-label='Next requests'" + (UNI >= un.length - per ? " disabled" : "") + ">" + IC.right + "</button>" : "") +
      (un.length ? "<button type='button' class='ar-lnk' data-a='seeun'>See all " + un.length + "</button>" : "") + "</span></div>" +
      (un.length ? "<div class='ar-uw'><div class='ar-ug' id='ar-ug' style='--n:" + per + ";--i:" + UNI + "'>" + un.map(unCard).join("") + "</div></div>" : "<div class='ar-none'>" + IC.ok + "Every open request has someone on it.</div>") + "</section>";
    function fpRow(r, k) { return "<button type='button' class='ar-fr " + k + "' data-id='" + esc(r.id) + "' data-a='card'><span class='nm'><b>" + esc(r.deliverables || "Untitled") + "</b>" + tags(r) + "</span>" + due(r) + "</button>"; }
    var right = "<section class='ar-pn ar-fp'><div class='ar-pnh'><span class='ar-pni fp'>" + IC.post + "</span><h2>For Posting</h2><span class='ar-pnc'>" + fp.length + "</span></div>" +
      "<p class='ar-fpl'>" + (fpT.length ? "There " + (fpT.length === 1 ? "is <b>1 post</b>" : "are <b>" + fpT.length + " posts</b>") + " to do today." : "No posts to schedule today.") + (fpL.length ? " <span class='late'>" + fpL.length + " overdue.</span>" : "") + "</p>" +
      "<div class='ar-fl'>" + (fpT.map(function (r) { return fpRow(r, "now"); }).join("") + fpL.map(function (r) { return fpRow(r, "late"); }).join("") + fpN.map(function (r) { return fpRow(r, ""); }).join("") || "<div class='ar-none'>Nothing is ready to post yet.</div>") + "</div></section>";
    return left + right;
  }
  function body() {
    var nm = meName(), un = D.rows.filter(function (r) { return working(r) && !String(r.assigned || "").trim(); }).length;
    $("#ar-hi").textContent = "Hello, " + first(nm);
    $("#ar-lead").innerHTML = un ? "There " + (un === 1 ? "is <b>1 asset</b>" : "are <b>" + un + " assets</b>") + " yet to be assigned." : "Every asset has someone on it.";
    Object.keys(LISTS).forEach(function (k) { var n = D.rows.filter(function (r) { return LISTS[k][1].test(String(r.status || "").trim()); }).length, e = $("#ar-n-" + k); if (e) { e.textContent = n; e.hidden = !n; } });
    if (!base()) { $("#ar-top").innerHTML = ""; $("#ar-body").innerHTML = "<div class='card ar-empty'><b>Connect the Asset Requests sheet</b><br>Deploy AssetRequests.gs from that sheet as a web app, then paste its /exec link in <a href='index.html#integrations'>Integrations</a>.</div>"; return; }
    $("#ar-top").innerHTML = topHtml();
    var rs = filtered().filter(function (r) { return working(r) && String(r.assigned || "").trim(); }), ed = canEdit();
    /* a board per person (unassigned requests live in the panel above): you first, then the Assigned dropdown's people, then anyone else */
    var cols = assignees().slice(), by = {}; cols.forEach(function (c) { by[c] = []; });
    rs.forEach(function (r) { var a = String(r.assigned).trim(); if (!by[a]) { by[a] = []; cols.push(a); } by[a].push(r); });
    var me = nm.toLowerCase(), ord = ls("xpm_ar_order", []).map(function (x) { return String(x).toLowerCase(); });
    cols.sort(function (a, b) { /* your saved order first; people not in it after, yourself leading */
      var ia = ord.indexOf(a.toLowerCase()), ib = ord.indexOf(b.toLowerCase());
      if (ia > -1 || ib > -1) return (ia < 0 ? 1e4 : ia) - (ib < 0 ? 1e4 : ib);
      return (b.toLowerCase() === me) - (a.toLowerCase() === me);
    });
    var sl = $(".ar-boards") ? $(".ar-boards").scrollLeft : 0;
    $("#ar-body").innerHTML = "<div class='ar-boards" + (QUIET ? " still" : "") + "' id='ar-boards'>" + (cols.map(function (c) {
      var l = by[c], lt = l.filter(function (r) { return dueCls(r) === "late"; }).length;
      var lu = linkOf(c), un2 = lu ? userName(lu) : "";
      return "<section class='ar-col" + (c.toLowerCase() === me ? " me" : "") + "' data-col='" + esc(c) + "'><div class='ar-ch'>" + av(c, 26) + "<b>" + esc(c) + (c.toLowerCase() === me ? " <small>(you)</small>" : "") + "</b><span class='ar-pnc'>" + l.length + "</span>" + (lt ? "<span class='ar-lt' title='Missed posting dates'>" + IC.warn + lt + "</span>" : "") +
        (ed ? "<button type='button' class='ar-cmb' data-a='pmenu' aria-label='More for " + esc(c) + "' aria-haspopup='menu'>" + IC.dots + "</button>" : "") + "</div>" +
        "<div class='ar-cards'>" + (l.map(function (r) { return cardHtml(r, ed); }).join("") || "<div class='ar-ce'>" + (ed ? "Drop a request here" : "Nothing here") + "</div>") + "</div></section>";
    }).join("") || "<div class='card ar-empty'>No assigned requests match.</div>") + (ed ? "<button type='button' class='ar-addp' data-a='padd'>" + IC.hand + "Add person</button>" : "") + "</div>";
    $("#ar-boards").scrollLeft = sl; document.querySelectorAll(".ar-cards").forEach(fade);
  }
  /* each board scrolls on its own once it's full; a fade at the top or bottom shows there's more */
  function fade(el) { var more = el.scrollHeight - el.clientHeight > 2; el.classList.toggle("fb", more && el.scrollTop + el.clientHeight < el.scrollHeight - 2); el.classList.toggle("ft", more && el.scrollTop > 2); }
  function linkOf(name) { var l = D.links || {}, k = Object.keys(l).filter(function (x) { return x.toLowerCase() === String(name).toLowerCase(); })[0]; return k ? l[k] : ""; }
  function userName(u) { var x = (D.users || []).filter(function (y) { return String(y.u).toLowerCase() === String(u).toLowerCase(); })[0]; return x ? x.name || x.u : u; }
  /* ---------- people: rename, link an account, delete (only with no requests), add ---------- */
  function pMenu(btn, name) {
    closePMenu();
    var n = D.rows.filter(function (r) { return String(r.assigned || "").trim().toLowerCase() === name.toLowerCase(); }).length;
    var m = document.createElement("div"); m.className = "ar-pm"; m.setAttribute("role", "menu");
    var lu = linkOf(name);
    m.innerHTML = "<div class='ar-pmh'><b>" + esc(name) + "</b><span>" + IC.user + (lu ? esc(userName(lu)) + " <small>(" + esc(lu) + ")</small>" : "No account linked") + "</span></div>" +
      "<button type='button' role='menuitem' data-pm='edit'>" + IC.pen + "Rename</button><button type='button' role='menuitem' data-pm='link'>" + IC.user + (lu ? "Change linked account" : "Link an account") + "</button>" +
      "<button type='button' role='menuitem' data-pm='del' class='dng'" + (n ? " disabled title='" + name + " has " + n + (n === 1 ? " request" : " requests") + ". Reassign them first.'" : "") + ">" + IC.trash + "Delete" + (n ? "<small>" + n + (n === 1 ? " request" : " requests") + "</small>" : "") + "</button>";
    document.body.appendChild(m);
    var r = btn.getBoundingClientRect(); m.style.top = (r.bottom + scrollY + 4) + "px"; m.style.left = Math.max(8, r.right + scrollX - m.offsetWidth) + "px";
    m.addEventListener("click", function (e) { var b = e.target.closest("[data-pm]"); if (!b || b.disabled) return; closePMenu(); var k = b.getAttribute("data-pm"); if (k === "del") pDelete(name); else pForm(name, k); });
    setTimeout(function () { m.querySelector("button").focus(); }, 0);
  }
  function closePMenu() { document.querySelectorAll(".ar-pm").forEach(function (x) { x.remove(); }); }
  document.addEventListener("click", function (e) { if (!e.target.closest(".ar-pm") && !e.target.closest("[data-a=pmenu]")) closePMenu(); });
  function pPost(body) { return apiPost(body).then(function (x) { if (!x.ok) throw new Error(x.error === "Unknown action" ? "The Asset Requests script needs redeploying as a new version first." : x.error || "Unknown error"); return x; }); }
  /* one small dialog for a person: their name and the account that is them */
  function pForm(name, focus) {
    var add = !name, lu = name ? linkOf(name) : "";
    md.innerHTML = "<div class='modal' id='ar-back'><form id='pf' class='ar-pf'><h2>" + (add ? "Add a person" : "Edit " + esc(name)) + "</h2>" +
      "<label>Name<input type='text' id='pf-n' value='" + esc(name || "") + "' placeholder='As it shows on the board' autocomplete='off'></label>" +
      "<label>Account<select id='pf-u'><option value=''>No account</option>" + (D.users || []).map(function (u) { return "<option value='" + esc(u.u) + "'" + (String(u.u).toLowerCase() === String(lu).toLowerCase() ? " selected" : "") + ">" + esc(u.name || u.u) + " (" + esc(u.u) + ")</option>"; }).join("") + "</select></label>" +
      "<p class='note' style='margin:-4px 0 0'>The account that is this person: their requests show as theirs, and Take request assigns to this name.</p>" +
      "<p class='ar-err' id='pf-err'></p><div class='btns'><button class='btn pri' type='submit'>" + (add ? "Add" : "Save") + "</button><button class='btn' type='button' id='a-x'>Cancel</button></div></form></div>";
    $("#a-x").onclick = function () { closeForm(true); }; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(true); };
    (focus === "link" ? $("#pf-u") : $("#pf-n")).focus();
    $("#pf").onsubmit = function (e) {
      e.preventDefault();
      var nn = $("#pf-n").value.trim(), uu = $("#pf-u").value, b = this.querySelector("[type=submit]"), err = $("#pf-err"), chain = Promise.resolve();
      if (!nn) { err.textContent = "Type a name."; return; }
      if ((add || nn.toLowerCase() !== name.toLowerCase()) && assignees().some(function (x) { return x.toLowerCase() === nn.toLowerCase(); })) { err.textContent = nn + " is already on the board."; return; }
      b.disabled = true; b.textContent = "Saving…";
      if (add) chain = chain.then(function () { return pPost({ action: "assignee_add", name: nn }); });
      else if (nn !== name) chain = chain.then(function () { return pPost({ action: "assignee_rename", from: name, to: nn }); });
      if (uu !== (add ? "" : lu)) chain = chain.then(function () { return pPost({ action: "assignee_link", name: nn, user: uu }); });
      chain.then(function () {
        if (add) { if (D.assignees.indexOf(nn) < 0) D.assignees.push(nn); }
        else if (nn !== name) {
          D.assignees = D.assignees.map(function (x) { return x.toLowerCase() === name.toLowerCase() ? nn : x; }); if (D.assignees.indexOf(nn) < 0) D.assignees.push(nn);
          D.rows.forEach(function (r) { if (String(r.assigned || "").trim().toLowerCase() === name.toLowerCase()) r.assigned = nn; });
          if (D.me && D.me.name && D.me.name.toLowerCase() === name.toLowerCase()) D.me.name = nn;
          lset("xpm_ar_order", ls("xpm_ar_order", []).map(function (x) { return String(x).toLowerCase() === name.toLowerCase() ? nn : x; }));
        }
        D.links = D.links || {}; Object.keys(D.links).forEach(function (k) { if (k.toLowerCase() === (name || nn).toLowerCase() || (uu && D.links[k].toLowerCase() === uu.toLowerCase())) delete D.links[k]; });
        if (uu) D.links[nn] = uu;
        var mu = (XPM.me && XPM.me() || {}).u || ""; if (uu && mu && uu.toLowerCase() === mu.toLowerCase()) D.me = { u: mu, name: nn };
        lset("xpm_ar_rows", D); closeForm(true); render();
      }).catch(function (x) { b.disabled = false; b.textContent = add ? "Add" : "Save"; err.textContent = "Couldn't save: " + x.message; });
    };
  }
  function pDelete(name) {
    if (!confirm("Remove " + name + " from the Assigned list?")) return;
    pPost({ action: "assignee_delete", name: name }).then(function () {
      D.assignees = D.assignees.filter(function (x) { return x.toLowerCase() !== name.toLowerCase(); });
      Object.keys(D.links || {}).forEach(function (k) { if (k.toLowerCase() === name.toLowerCase()) delete D.links[k]; });
      lset("xpm_ar_rows", D); render();
    }).catch(function (e) { alert("Couldn't delete: " + e.message); });
  }
  /* the boards scroll sideways: drag on any empty space, or the bar at the bottom of the screen */
  addEventListener("resize", function () { document.querySelectorAll(".ar-cards").forEach(fade); var g = $("#ar-ug"); if (g) { var per = innerWidth > 1400 ? 5 : innerWidth > 700 ? 3 : 1; g.style.setProperty("--n", per); } });
  document.addEventListener("scroll", function (e) { if (e.target && e.target.classList && e.target.classList.contains("ar-cards")) fade(e.target); }, true);
  /* drag on empty space to scroll sideways; press and hold a board's header, then drag, to move the board */
  var PAN = null, MOV = null, HOLD = 0;
  document.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    var b = $("#ar-boards"); if (!b) return;
    var inB = e.target.closest && e.target.closest("#ar-boards");
    if (!inB || e.target.closest(".ar-bc, button, a, input, select, textarea")) return;
    PAN = { x: e.clientX, sl: b.scrollLeft, moved: false };
    var hd = e.target.closest(".ar-ch");
    if (hd) {
      var col = hd.closest(".ar-col"); clearTimeout(HOLD);
      col.classList.add("arm");
      HOLD = setTimeout(function () { /* held still: pick the board up */
        if (!PAN || PAN.moved) { col.classList.remove("arm"); return; }
        PAN = null; MOV = { col: col, x: e.clientX, sl: b.scrollLeft };
        col.classList.remove("arm"); col.classList.add("lift"); b.classList.add("moving");
      }, 280);
    }
  });
  function move(e) {
    var b = $("#ar-boards"); if (!b) return;
    if (MOV) {
      var cols = [].slice.call(b.querySelectorAll(".ar-col")), c = MOV.col;
      cols.forEach(function (o) {
        if (o === c) return; var r = o.getBoundingClientRect(), mid = r.left + r.width / 2, rc = c.getBoundingClientRect();
        if (e.clientX > mid && rc.left < r.left) o.after(c); else if (e.clientX < mid && rc.left > r.left) o.before(c);
      });
      var br = b.getBoundingClientRect(); /* near an edge: scroll that way */
      if (e.clientX > br.right - 60) b.scrollLeft += 14; else if (e.clientX < br.left + 60) b.scrollLeft -= 14;
      return;
    }
    if (!PAN) return;
    var dx = e.clientX - PAN.x; if (!PAN.moved && Math.abs(dx) < 4) return;
    if (!PAN.moved) { clearTimeout(HOLD); document.querySelectorAll(".ar-col.arm").forEach(function (x) { x.classList.remove("arm"); }); }
    PAN.moved = true; b.classList.add("panning"); b.scrollLeft = PAN.sl - dx;
  }
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", function () {
    clearTimeout(HOLD); document.querySelectorAll(".ar-col.arm").forEach(function (x) { x.classList.remove("arm"); });
    var b = $("#ar-boards");
    if (MOV) {
      MOV.col.classList.remove("lift"); if (b) b.classList.remove("moving");
      if (b) lset("xpm_ar_order", [].map.call(b.querySelectorAll(".ar-col"), function (x) { return x.getAttribute("data-col"); }));
      MOV = null; return;
    }
    if (!PAN) return; if (b) b.classList.remove("panning"); PAN = null;
  });
  document.addEventListener("pointercancel", function () { clearTimeout(HOLD); if (MOV) { MOV.col.classList.remove("lift"); MOV = null; } PAN = null; });
  function cardHtml(r, ed) {
    var c = cover(r), n = ccount(r);
    return "<article class='ar-bc " + dueCls(r) + (r.id === SAVED ? " ar-saved" : "") + "' data-id='" + esc(r.id) + "' data-a='card' tabindex='0' role='button' aria-label='" + esc(r.deliverables || "Untitled") + "'" + (ed ? " draggable='true'" : "") + ">" +
      (c ? "<div class='ar-bcv'><img src='" + esc(c) + "' alt='' loading='lazy' referrerpolicy='no-referrer' onerror=\"this.parentNode.remove()\"></div>" : "") +
      tags(r) + "<div class='ar-bt'>" + esc(r.deliverables || "Untitled") + "</div>" +
      "<div class='ar-bf'>" + due(r) + "<span class='ar-chip sm' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span>" + (n ? "<span class='ar-cc' title='" + n + " comment" + (n === 1 ? "" : "s") + "'>" + IC.msg + n + "</span>" : "") + "</div></article>";
  }
  var SAVED = "", QUIET = false;
  function byId(id) { for (var i = 0; i < D.rows.length; i++) if (D.rows[i].id === id) return D.rows[i]; return null; }
  function addItems(id, items) { if (!items) return; D.comments = D.comments || {}; var l = D.comments[id] = D.comments[id] || []; (Array.isArray(items) ? items : [items]).forEach(function (x) { if (x) l.push(x); }); }
  function update(r, fields, el) {
    var old = {}; Object.keys(fields).forEach(function (k) { old[k] = r[k]; r[k] = fields[k]; });
    if (el) el.classList.add("ar-busy");
    if (CARD === r.id) { try { cardDraw(r); } catch (e0) { setTimeout(function () { if (CARD === r.id) cardDraw(r); }, 0); } }
    return apiPost({ action: "update", id: r.id, fields: fields }).then(function (x) {
      if (!x.ok) throw new Error(x.error || "Unknown error");
      addItems(r.id, x.items); lset("xpm_ar_rows", D); setMsg("Saved to the sheet");
      /* saved: a problem redrawing the page from here on is not a failed save */
      try { SAVED = r.id; QUIET = true; render(); SAVED = ""; QUIET = false; if (CARD === r.id) cardDraw(r); } catch (e2) { SAVED = ""; QUIET = false; setTimeout(function () { try { render(); if (CARD === r.id) cardDraw(r); } catch (e3) {} }, 0); }
      return x;
    }).catch(function (e) { Object.keys(old).forEach(function (k) { r[k] = old[k]; }); render(); if (CARD === r.id) cardDraw(r); alert("Couldn't save: " + e.message); });
  }
  function take(r, btn, then) {
    if (!r || String(r.assigned || "").trim()) return;
    if (btn) { btn.disabled = true; btn.textContent = "Taking…"; }
    apiPost({ action: "take", id: r.id }).then(function (x) {
      if (!x.ok) throw new Error(x.error === "Unknown action" ? "The Asset Requests script needs redeploying as a new version first." : x.error || "Unknown error");
      r.assigned = x.assigned; if (x.status) r.status = x.status; addItems(r.id, x.item); lset("xpm_ar_rows", D);
      SAVED = r.id; render(); SAVED = ""; if (then) then(); else if (CARD === r.id) cardDraw(r);
    }).catch(function (e) { if (btn) { btn.disabled = false; btn.innerHTML = IC.hand + "Take request"; } alert("Couldn't take it: " + e.message); });
  }

  /* ---------- the card: everything about a request, comments and activity beside it ----------
     Click any field to change it in place (Enter or clicking away saves, Escape cancels). Editors can change everything;
     everyone can change the status and the output. */
  var md = document.createElement("div"); md.id = "ar-modal"; document.body.appendChild(md);
  var CARD = "", BACK = null, SHOWACT = ls("xpm_ar_act", true);
  function closeForm(force) {
    CARD = "";
    if (BACK && force !== true) { var f = BACK; BACK = null; f(); return; } /* a card opened from a list goes back to the list */
    BACK = null;
    var m = md.querySelector(".modal"); if (!m || m.classList.contains("closing")) { if (!m) md.innerHTML = ""; return; }
    m.classList.add("closing"); setTimeout(function () { if (m.parentNode === md) md.innerHTML = ""; }, 170);
  }
  var CATT = {}; /* attachments waiting to be sent, per request */
  /* a comment: its words with links made clickable; image and video links show as pictures under them */
  function cmtHtml(t) {
    var lines = String(t || "").split("\n"), media = [], words = [];
    lines.forEach(function (l) { var u = l.trim(); if (/^https?:\/\/\S+$/i.test(u) && (thumbOf(u) || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u))) media.push(u); else words.push(l); });
    var txt = words.join("\n").trim(), h = "";
    if (txt) h += "<div class='ar-bub'>" + esc(txt).replace(/https?:\/\/[^\s<]+/g, function (u) { return "<a href='" + u + "' target='_blank' rel='noopener noreferrer'>" + u + "</a>"; }) + "</div>";
    if (media.length) h += "<div class='ar-cms" + (media.length === 1 ? " one" : "") + "'>" + media.map(function (u) { return prev(u, "ar-pv ar-cpv"); }).join("") + "</div>";
    return h;
  }
  function when(at) { var d = new Date(at); return isNaN(d) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); }
  function openCard(r, back) { CARD = r.id; BACK = back || null; cardDraw(r, true); }
  var SRCS = [["PAX Calendar", "PAX Calendar"], ["DAX Calendar", "DAX Calendar"], ["COM Calendar", "COM Calendar"], ["Ad Structure Editor", "Ad plan"], ["Asset Requests", "Request"]];
  function srcVal(r) { return isCal(r) ? calLab(r) : /ad structure/i.test(r.source) ? "Ad Structure Editor" : "Asset Requests"; }
  function cardDraw(r, first) {
    var scr = md.querySelector(".ar-cl"), sc = scr ? scr.scrollTop : 0, draft = $("#cm-in") ? $("#cm-in").value : "";
    var ed = canEdit(), refs = links(r.refs), outs = links(r.output), c = cover(r);
    var refTxt = String(r.refs || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(function (l) { return l && !/^https?:\/\//i.test(l); }).join("\n");
    var acts = (D.comments && D.comments[r.id] || []).slice().reverse(), ncm = acts.filter(function (x) { return x.kind === "comment"; }).length;
    var asn = String(r.assigned || "").trim(), E = function (f) { return ed ? " data-ed='" + f + "' tabindex='0' role='button' title='Click to change'" : ""; };
    function sec(t, inner, f, ok) { return "<div class='ar-dvs'><h3>" + t + "</h3><div class='ar-edw'" + (ok ? " data-ed='" + f + "' tabindex='0' role='button' title='Click to change'" : "") + ">" + inner + "</div></div>"; }
    function txt(v, empty) { return v && String(v).trim() ? "<div class='tx'>" + esc(v) + "</div>" : "<div class='tx mu'>" + empty + "</div>"; }
    var who = asn ? "<span class='ar-who'>" + av(asn, 22) + esc(asn) + "</span>" : "<span class='ar-who mu'>Unassigned</span>";
    var tg = "<div class='ar-tgs'><span class='ar-tge'" + E("source") + ">" + srcTag(r) + "</span>" +
      (r.purpose || ed ? "<span class='ar-tg pu" + (r.purpose ? "" : " add") + "'" + E("purpose") + ">" + esc(r.purpose || "+ Purpose") + "</span>" : "") +
      (r.type || ed ? "<span class='ar-tg ty" + (r.type ? "" : " add") + "'" + E("type") + ">" + esc(r.type || "+ Asset type") + "</span>" : "") + "</div>";
    md.innerHTML = "<div class='modal ar-cmw" + (first ? "" : " still") + "' id='ar-back'><div class='ar-cm' role='dialog' aria-modal='true' aria-label='" + esc(r.deliverables || "Request") + "'>" +
      "<div class='ar-cvr" + (c ? "" : " none") + "'>" + (c ? "<img src='" + esc(c) + "' alt='' referrerpolicy='no-referrer' onerror=\"this.parentNode.classList.add('none');this.remove()\">" : "") +
        "<span class='ar-cvl' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span>" +
        "<div class='ar-cvb'>" + (BACK ? "<button type='button' class='ar-cvx' id='cm-back' title='Back to the list' aria-label='Back to the list'>" + IC.left + "</button>" : "") + "<button type='button' class='ar-cvx' id='cm-link' title='Copy a link to this request' aria-label='Copy a link to this request'>" + IC.link + "</button><button type='button' class='ar-cvx' id='a-x' title='Close (Esc)' aria-label='Close'>" + ICON_X + "</button></div></div>" +
      "<div class='ar-cb'><div class='ar-cl'><div class='ar-ctt'>" + IC.card + "<h2" + E("deliverables") + ">" + esc(r.deliverables || "Untitled") + "</h2></div>" + tg +
        "<div class='ar-cmeta'>" +
          "<div><span class='lb'>Status</span><select id='cm-st' class='ar-st" + (onCol(col(r.status)) === "#fff" ? " dk" : "") + "' style='" + stStyle(r.status) + "' aria-label='Status'>" + opts(statuses(), r.status, r.status ? "" : "<option value='' selected>Not set</option>") + "</select></div>" +
          "<div><span class='lb'>Assigned</span>" + (ed ? "<select id='cm-as' class='ar-as' aria-label='Assigned'>" + opts(assignees(), r.assigned, "<option value=''" + (asn ? "" : " selected") + ">Unassigned</option>") + "</select>" : who) + (!asn ? " <button type='button' class='btn pri ar-take sm' id='cm-take'>" + IC.hand + "Take it</button>" : "") + "</div>" +
          "<div><span class='lb'>Posting date</span><span class='ar-dw ar-pd'" + E("date") + ">" + due(r, true) + "</span></div></div>" +
        sec("Instructions", txt(r.instructions, ed ? "Add instructions…" : "No instructions."), "instructions", ed) +
        "<div class='ar-dvs'><h3>References" + (ed ? "<button type='button' class='ar-up2' data-upl='refs'>" + IC.up + "Upload</button>" : "") + "</h3>" + (refs.length ? "<div class='ar-dvp'>" + refs.map(function (u) { return prev(u); }).join("") + "</div>" : "") +
          "<div class='ar-edw'" + (ed ? " data-ed='refs' tabindex='0' role='button' title='Click to change'" : "") + ">" + (refs.length ? "<div class='ar-links'>" + refs.map(function (u) { return "<span>" + esc(u) + "</span>"; }).join("") + "</div>" : "") + (refTxt ? txt(refTxt) : "") + (!refs.length && !refTxt ? txt("", ed ? "Add reference links, one per line…" : "No references.") : "") + "</div></div>" +
        "<div class='ar-dvs'><h3>Output<button type='button' class='ar-up2' data-upl='output'>" + IC.up + "Upload</button>" + (outs.length > 1 ? "<button type='button' class='ar-up2 dng' id='cm-odel' title='Remove every output link'>" + ICON_X + "Delete all</button>" : "") + "</h3>" +
          (outs.length ? "<div class='ar-dvp'>" + outs.map(function (u) { return prev(u); }).join("") + "</div>" : "") +
          (outs.length ? "<div class='ar-ols'>" + outs.map(function (u, i) { return "<div class='ar-ol'><a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + esc(u) + "</a><button type='button' class='ar-olx' data-odel='" + i + "' title='Remove this output' aria-label='Remove this output'>" + ICON_X + "</button></div>"; }).join("") + "</div>" : "") +
          "<div class='ar-edw' data-ed='output' tabindex='0' role='button' title='Click to change'>" + (outs.length ? "<div class='tx mu ar-oadd'>+ Add or edit output links</div>" : txt(r.output, "Add links to the finished images or videos, one per line…")) + "</div>" +
          "<p class='ar-err' id='cm-err'></p></div>" +
        (r.captions || ed ? sec("Captions", txt(r.captions, "Add captions…"), "captions", ed) : "") +
        (ed ? "<div class='ar-cft'><button type='button' class='ar-lnk dng' id='cm-del'>Delete request</button></div>" : "") +
        "<input type='file' id='cm-file' accept='image/*,video/mp4,video/quicktime,video/webm' multiple hidden>" +
      "</div><aside class='ar-cr'><div class='ar-crh'>" + IC.chat + "<b>Comments and activity</b><button type='button' class='btn sm' id='cm-det'>" + (SHOWACT ? "Hide activity" : "Show activity") + "</button></div>" +
        "<div class='ar-cin'>" + av(meName(), 30) + "<div><div class='ar-cbox' id='cm-box'><textarea id='cm-in' rows='2' placeholder='Write a comment…' aria-label='Write a comment'></textarea><div class='ar-catt' id='cm-att'></div></div>" +
          "<div class='ar-cinb'><button type='button' class='btn pri sm' id='cm-send'>Comment</button><button type='button' class='ar-cat' id='cm-pick' title='Attach images or videos. You can also paste or drop them in the box.' aria-label='Attach images or videos'>" + IC.img + "Attach</button><span class='ar-err' id='cm-cerr'></span></div>" +
          "<input type='file' id='cm-cf' accept='image/*,video/mp4,video/quicktime,video/webm' multiple hidden></div></div>" +
        "<div class='ar-acts" + (SHOWACT ? "" : " noact") + "' id='cm-acts'>" + (acts.map(function (x) {
          return x.kind === "comment" ? "<div class='ar-act cm'>" + av(x.name || x.u, 30) + "<div><div class='ar-ah'><b>" + esc(x.name || x.u) + "</b><time>" + esc(when(x.at)) + "</time></div>" + cmtHtml(x.text) + "</div></div>"
            : "<div class='ar-act ac'>" + av(x.name || x.u, 30) + "<div><div><b>" + esc(x.name || x.u) + "</b> " + esc(x.text) + "</div><time>" + esc(when(x.at)) + "</time></div></div>";
        }).join("") + (!acts.length ? "<p class='ar-nocm'>No comments or activity yet.</p>" : !ncm ? "<p class='ar-nocm only'>No comments yet.</p>" : "")) + "</div></aside></div></div></div>";
    var nl = md.querySelector(".ar-cl"); if (nl) nl.scrollTop = sc;
    if (draft) $("#cm-in").value = draft;
    $("#a-x").onclick = function () { closeForm(true); }; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(true); };
    if ($("#cm-back")) $("#cm-back").onclick = function () { closeForm(); };
    $("#cm-st").onchange = function () { update(r, { status: this.value }); };
    if ($("#cm-as")) $("#cm-as").onchange = function () { update(r, { assigned: this.value }); };
    if ($("#cm-take")) $("#cm-take").onclick = function () { take(r, this); };
    $("#cm-link").onclick = function () { var u = location.href.split("#")[0] + "#req=" + encodeURIComponent(r.id), b = this; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.classList.add("ok"); b.title = "Link copied"; setTimeout(function () { b.classList.remove("ok"); }, 1200); }, function () { prompt("Copy this link:", u); }); };
    if ($("#cm-odel")) $("#cm-odel").onclick = function () { if (confirm("Remove every output link from this request?")) update(r, { output: "" }); };
    md.querySelectorAll("[data-odel]").forEach(function (b) { b.onclick = function () { var l = links(r.output), i = +b.getAttribute("data-odel"); if (!confirm("Remove this output?\n\n" + l[i])) return; l.splice(i, 1); update(r, { output: l.join("\n") }); }; });
    if ($("#cm-del")) $("#cm-del").onclick = function () { delReq(r, this); };
    /* uploads go to the shared Drive folder, then into References or Output */
    var upTo = "";
    md.querySelectorAll("[data-upl]").forEach(function (b) { b.onclick = function () { upTo = b.getAttribute("data-upl"); var f = $("#cm-file"); f.multiple = true; f.click(); }; });
    $("#cm-file").onchange = function () {
      var fs = [].slice.call(this.files || []), err = $("#cm-err"), urls = [], chain = Promise.resolve(); this.value = ""; if (!fs.length) return;
      err.style.color = "var(--mut)";
      fs.forEach(function (f, i) { chain = chain.then(function () { err.textContent = "Uploading " + (i + 1) + " of " + fs.length + "…"; return upload(f).then(function (u) { urls.push(u); }); }); });
      chain.then(function () {
        err.textContent = ""; err.style.color = "";
        var k2 = upTo === "output" ? "output" : "refs", o = {}; o[k2] = (String(r[k2] || "").trim() ? String(r[k2]).trim() + "\n" : "") + urls.join("\n"); update(r, o);
      }).catch(function (e) { err.style.color = ""; err.textContent = "Couldn't upload: " + e.message; });
    };
    $("#cm-det").onclick = function () { SHOWACT = !SHOWACT; lset("xpm_ar_act", SHOWACT); $("#cm-acts").classList.toggle("noact", !SHOWACT); this.textContent = SHOWACT ? "Hide activity" : "Show activity"; };
    /* attachments: uploaded to the shared Drive folder, then sent as links (shown as pictures) with the comment */
    var ATT = CATT[r.id] = CATT[r.id] || [], ups = 0;
    function attDraw() {
      $("#cm-att").innerHTML = ATT.map(function (u, i) { return "<span class='ar-ca'>" + (prev(u, "ar-pv sm") || "<a href='" + esc(u) + "' target='_blank' rel='noopener'>" + IC.img + "</a>") + "<button type='button' data-catx='" + i + "' aria-label='Remove this attachment'>" + ICON_X + "</button></span>"; }).join("") + (ups ? "<span class='ar-ca up'><i></i></span>" : "");
      $("#cm-box").classList.toggle("has", !!(ATT.length || ups));
      $("#cm-att").querySelectorAll("[data-catx]").forEach(function (x) { x.onclick = function () { ATT.splice(+x.getAttribute("data-catx"), 1); attDraw(); }; });
      $("#cm-send").disabled = !!ups; $("#cm-send").textContent = ups ? "Uploading…" : "Comment";
    }
    function attach(files) {
      files = [].slice.call(files || []).filter(function (f) { return /^(image|video)\//.test(f.type); }); if (!files.length) return;
      $("#cm-cerr").textContent = "";
      files.forEach(function (f) {
        ups++; attDraw();
        upload(f).then(function (u) { ATT.push(u); }, function (e) { $("#cm-cerr").textContent = "Couldn't upload " + f.name + ": " + e.message; }).then(function () { ups--; if (CARD === r.id && $("#cm-att")) attDraw(); });
      });
    }
    attDraw();
    $("#cm-pick").onclick = function () { $("#cm-cf").click(); };
    $("#cm-cf").onchange = function () { var f = this.files; attach(f); this.value = ""; };
    $("#cm-in").addEventListener("paste", function (e) { var f = e.clipboardData && e.clipboardData.files; if (f && f.length) { e.preventDefault(); attach(f); } });
    var bx = $("#cm-box");
    bx.addEventListener("dragover", function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], "Files") > -1) { e.preventDefault(); bx.classList.add("drop"); } });
    bx.addEventListener("dragleave", function () { bx.classList.remove("drop"); });
    bx.addEventListener("drop", function (e) { bx.classList.remove("drop"); if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); attach(e.dataTransfer.files); } });
    function send() {
      if (ups) return;
      var t = ($("#cm-in").value.trim() + (ATT.length ? "\n" + ATT.join("\n") : "")).trim(), b = $("#cm-send"); if (!t) return;
      b.disabled = true; b.textContent = "Saving…";
      apiPost({ action: "comment", id: r.id, text: t }).then(function (x) {
        if (!x.ok) throw new Error(x.error === "Unknown action" ? "The Asset Requests script needs redeploying as a new version first." : x.error || "Unknown error");
        addItems(r.id, x.item); lset("xpm_ar_rows", D); $("#cm-in").value = ""; ATT.length = 0; QUIET = true; body(); QUIET = false; if (CARD === r.id) cardDraw(r);
      }).catch(function (e) { b.disabled = false; b.textContent = "Comment"; $("#cm-cerr").textContent = "Couldn't save: " + e.message; });
    }
    $("#cm-send").onclick = send;
    $("#cm-in").addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
    md.querySelectorAll("[data-ed]").forEach(function (el) {
      el.addEventListener("click", function (e) { if (e.target.closest("a")) return; inline(r, el); });
      el.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); inline(r, el); } });
    });
    if (first) $("#a-x").focus();
  }
  /* a field turns into its editor in place, keeping the same look */
  function inline(r, el) {
    if (el.classList.contains("editing")) return;
    var f = el.getAttribute("data-ed"), cur = f === "source" ? srcVal(r) : String(r[f] || ""), ctl;
    el.classList.add("editing");
    if (f === "source" || f === "purpose" || f === "type") {
      var l = f === "source" ? SRCS : (f === "purpose" ? purposes() : types()).map(function (x) { return [x, x]; });
      ctl = document.createElement("select"); ctl.className = "ar-ie sel";
      ctl.innerHTML = (f === "source" ? "" : "<option value=''>None</option>") + l.map(function (x) { return "<option value='" + esc(x[0]) + "'" + (x[0] === cur ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("");
    } else if (f === "date") { ctl = document.createElement("input"); ctl.type = "date"; ctl.className = "ar-ie"; ctl.value = cur; }
    else if (f === "deliverables") { ctl = document.createElement("input"); ctl.type = "text"; ctl.className = "ar-ie h"; ctl.value = cur; }
    else { ctl = document.createElement("textarea"); ctl.className = "ar-ie ta"; ctl.value = cur; ctl.rows = Math.min(14, Math.max(3, cur.split("\n").length + 1)); if (f === "refs" || f === "output") ctl.placeholder = "One link per line"; }
    var keep = el.innerHTML; el.innerHTML = ""; el.appendChild(ctl); ctl.focus(); if (ctl.select && ctl.tagName !== "SELECT" && f !== "deliverables") { try { ctl.setSelectionRange(ctl.value.length, ctl.value.length); } catch (x) {} }
    var done = false;
    function end(save) {
      if (done) return; done = true; el.classList.remove("editing");
      var v = ctl.value; if (f !== "instructions" && f !== "captions" && f !== "refs" && f !== "output") v = v.trim(); else v = v.replace(/\s+$/, "");
      if (!save || v === cur) { el.innerHTML = keep; return; }
      if (f === "deliverables" && !v) { el.innerHTML = keep; return; }
      if (f === "output") { v = v.split(/\s+/).filter(Boolean).join("\n"); if (v === cur.trim()) { el.innerHTML = keep; return; } if (v.split("\n").some(function (u) { return !/^https?:\/\//i.test(u); })) { el.innerHTML = keep; $("#cm-err").textContent = "Each output link must start with http:// or https://"; return; } }
      var o = {}; o[f] = v; update(r, o);
    }
    ctl.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); }
      else if (e.key === "Enter" && (ctl.tagName !== "TEXTAREA" || e.ctrlKey || e.metaKey)) { e.preventDefault(); end(true); }
    });
    /* the editor can lose focus because the card is being redrawn (another field saved): finish after that redraw, not in the middle of it */
    ctl.addEventListener("blur", function () { setTimeout(function () { end(true); }, 0); });
    if (ctl.tagName === "SELECT") { ctl.addEventListener("change", function () { end(true); }); try { ctl.showPicker && ctl.showPicker(); } catch (x) {} }
  }
  function delReq(r, b) {
    if (!confirm("Delete “" + (r.deliverables || "this request") + "”?\n\nIt's removed from the Active tab of the Google Sheet for good. To keep a copy, use Archive instead.")) return;
    b.disabled = true; b.textContent = "Deleting…";
    apiPost({ action: "delete", id: r.id }).then(function (x) {
      if (!x.ok) throw new Error(x.error || "Unknown error");
      D.rows = D.rows.filter(function (y) { return y.id !== r.id; }); lset("xpm_ar_rows", D); closeForm(true); render();
    }).catch(function (e) { b.disabled = false; b.textContent = "Delete request"; alert("Couldn't delete: " + e.message); });
  }
  /* a list in a popup: every unassigned request, the backlog (On Hold), Done or Posted */
  function openList(kind, who) {
    var un = kind === "un", ps = kind === "as", L = LISTS[kind] || [];
    var rows = un ? unList() : ps ? filtered().filter(function (r) { return working(r) && String(r.assigned || "").trim().toLowerCase() === String(who).toLowerCase(); }) : D.rows.filter(function (r) { return L[1].test(String(r.status || "").trim()); }).sort(function (a, b) { return kind === "backlog" ? byDue(a, b) : byDue(b, a); });
    var title = un ? "Unassigned" : ps ? esc(who) : L[0], sub = un ? "Open requests nobody has taken yet, soonest first." : ps ? "Everything on " + esc(who) + "'s board, soonest first." : L[2];
    CARD = ""; BACK = null;
    md.innerHTML = "<div class='modal ar-lmw' id='ar-back'><div class='ar-lm' role='dialog' aria-modal='true' aria-label='" + title + "'><div class='ar-lmh'>" + (ps ? av(who, 34) : "<span class='ar-pni" + (un ? "" : kind === "backlog" ? " hold" : " fp") + "'>" + (un ? IC.q : kind === "backlog" ? IC.hold : IC.ok) + "</span>") + "<div><h2>" + title + " <span class='ar-pnc'>" + rows.length + "</span></h2><p>" + sub + "</p></div><button type='button' class='ar-dvx' id='a-x' aria-label='Close'>" + ICON_X + "</button></div>" +
      "<div class='ar-lml'>" + (rows.map(function (r) {
        var a = String(r.assigned || "").trim();
        return "<div class='ar-li' data-id='" + esc(r.id) + "' data-lo='1' role='button' tabindex='0'><div class='nm'><b>" + esc(r.deliverables || "Untitled") + "</b>" + tags(r) + "</div>" + due(r) +
          (a ? "<span class='ar-who' title='" + esc(a) + "'>" + av(a, 24) + "</span>" : "") + "<span class='ar-chip sm' style='" + stStyle(r.status) + "'>" + esc(r.status || "Not set") + "</span>" +
          (un ? "<button type='button' class='btn pri ar-take sm' data-lt='1'>" + IC.hand + "Take</button>" : "") + "</div>";
      }).join("") || "<div class='ar-none'>Nothing here.</div>") + "</div></div></div>";
    $("#a-x").onclick = function () { closeForm(true); }; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(true); };
    md.querySelectorAll("[data-lo]").forEach(function (row) {
      function go() { var r = byId(row.getAttribute("data-id")); if (r) openCard(r, function () { openList(kind, who); }); }
      row.addEventListener("click", function (e) { var t = e.target.closest("[data-lt]"); if (t) { e.stopPropagation(); take(byId(row.getAttribute("data-id")), t, function () { openList(kind, who); }); return; } go(); });
      row.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target === row) go(); });
    });
  }
  /* asset-requests.html#req=<id> (from the Ad Structure, the calendar or a copied link) opens that request */
  function openFromHash() {
    var m = /[#&]req=([^&]+)/.exec(location.hash); if (!m || !D) return;
    var r = byId(decodeURIComponent(m[1])); if (!r) return;
    history.replaceState(null, "", location.pathname + location.search);
    openCard(r);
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
    $("#a-x").onclick = function () { if (r) openCard(r); else closeForm(); }; $("#ar-back").onclick = function (e) { if (e.target.id === "ar-back") closeForm(); };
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
      if (r) { var ch = {}; Object.keys(f).forEach(function (k) { if (f[k] !== r[k]) ch[k] = f[k]; }); if (!Object.keys(ch).length) { openCard(r); return; } CARD = r.id; update(r, ch); return; }
      apiPost({ action: "add", req: f }).then(function (x) {
        if (!x.ok) throw new Error(x.error || "Unknown error");
        D.rows.push(Object.assign({ id: x.id, source: "Asset Requests", synced: "" }, f)); lset("xpm_ar_rows", D); closeForm(); setMsg("Added to the sheet"); render();
      }).catch(function (er) { $("#a-err").textContent = "Couldn't save: " + er.message; b.disabled = false; b.textContent = "Add request"; });
    };
    $("#a-del").focus();
  }
  addEventListener("keydown", function (e) {
    if (e.key === "Escape" && md.innerHTML && !(e.target.classList && e.target.classList.contains("ar-ie"))) closeForm();
    else if ((e.key === "Enter" || e.key === " ") && e.target.classList && (e.target.classList.contains("ar-bc") || e.target.classList.contains("ar-uc"))) { e.preventDefault(); var r = byId(e.target.getAttribute("data-id")); if (r) openCard(r); }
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
    var a = e.target.closest("[data-a]"); if (!a) return;
    var k = a.getAttribute("data-a"), h = a.closest("[data-id]"), r = h ? byId(h.getAttribute("data-id")) : null;
    if (k === "refresh") load();
    else if (k === "new" && canEdit()) openForm(null);
    else if (k === "archive" && canEdit()) openArchive();
    else if (k === "take") { e.stopPropagation(); take(r, a); }
    else if (k === "seeun") openList("un");
    else if (k === "pmenu") { var cn = a.closest(".ar-col").getAttribute("data-col"); if (document.querySelector(".ar-pm")) closePMenu(); else pMenu(a, cn); }
    else if (k === "padd") pForm("", "edit");
    else if (k === "list") openList(a.getAttribute("data-k"));
    else if (k === "unp" || k === "unn") { var g = $("#ar-ug"), n = unList().length, per = +getComputedStyle(g).getPropertyValue("--n") || 5; UNI = Math.max(0, Math.min(n - per, UNI + (k === "unn" ? per : -per))); g.style.setProperty("--i", UNI); var ar = a.parentNode.querySelectorAll(".ar-ar"); ar[0].disabled = UNI <= 0; ar[1].disabled = UNI >= n - per; }
    else if (k === "card" && r) openCard(r);
  });
  /* drag a card to another person's board (editors) */
  var DRAGID = "";
  $("#main").addEventListener("dragstart", function (e) { var c = e.target.closest && e.target.closest(".ar-bc"); if (!c || !canEdit()) return; DRAGID = c.getAttribute("data-id"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", DRAGID); } catch (x) {} c.classList.add("drag"); });
  $("#main").addEventListener("dragend", function () { DRAGID = ""; document.querySelectorAll(".ar-bc.drag,.ar-col.over").forEach(function (x) { x.classList.remove("drag", "over"); }); });
  $("#main").addEventListener("dragover", function (e) { var col2 = DRAGID && e.target.closest && e.target.closest(".ar-col"); if (!col2) return; e.preventDefault(); document.querySelectorAll(".ar-col.over").forEach(function (x) { if (x !== col2) x.classList.remove("over"); }); col2.classList.add("over"); });
  $("#main").addEventListener("drop", function (e) {
    var col2 = DRAGID && e.target.closest && e.target.closest(".ar-col"); if (!col2) return; e.preventDefault();
    var r = byId(DRAGID), to = col2.getAttribute("data-col"); DRAGID = "";
    if (r && String(r.assigned || "").trim() !== to) update(r, { assigned: to });
  });

  /* ---------- start ---------- */
  XPM.reentrant = true;
  XPM.onLock(function () { D = { rows: [], statuses: [], assignees: [], types: [], sheetUrl: "" }; closeForm(); $("#main").innerHTML = ""; });
  XPM.ready(function () { D = ls("xpm_ar_rows", D); render(); load(); });
})();
