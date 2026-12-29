/* Xpress Marketing: Content Calendar (standalone page; sign-in and sidebar come from shell.js, calendar-only rules are injected below).
   Reads and writes the "Calendar" tab of the Google Sheet through the same Apps Script web app as the ad feeds. */
(function () {
  "use strict";
  function $(s) { return document.querySelector(s); }
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- styles: built on the tool's own variables (--card, --ink, --mut, --line, --soft, --accent, --red, --good) ---------- */
  var css = [
    ".cc,#cc-modal{--c-fb:#1877f2;--c-ig:#d62976;--c-li:#0a66c2}",
    ".cc-as{flex:none;display:inline-flex;align-items:center;gap:3px;padding:1px 3px 1px 4px;border-radius:999px;font-size:10px;line-height:1;margin-left:2px}",
    ".cc-as .ico{width:12px;height:12px}",
    ".cc-av{width:15px;height:15px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:8px;font-weight:700;color:#fff;letter-spacing:0;line-height:1;box-sizing:border-box}",
    ".cc-av.q{background:transparent;border:1px dashed currentColor;color:inherit;font-size:9px;padding:0}",
    ".cc-as.s-none{color:var(--mut);border:1px dashed color-mix(in srgb,var(--mut) 60%,transparent);padding:1px 3px;cursor:pointer}.cc-as.s-none:hover{color:var(--accent);border-color:var(--accent)}",
    ".cc-as.s-req{background:var(--card);color:var(--mut)}",
    ".cc-as.s-prog{background:#e6f1fb;color:#0c447c}",
    ".cc-as.s-ready{background:#eaf3de;color:#27500a}",
    ".cc-as.s-risk{background:#faeeda;color:#633806}",
    ".cc-as.s-miss{background:#e24b4a;color:#fff}",
    ".cc-as.s-done{color:var(--mut);padding:1px 2px}",
    ".cc-as.s-hold{background:var(--soft);color:var(--mut)}",
    ".cc-month.nodots .cc-dots{display:none}",
    /* search */
    ".cc-q{position:relative;display:flex;align-items:center}.cc-q>.ico{position:absolute;left:10px;color:var(--mut);pointer-events:none}",
    ".cc-q input{width:200px;height:38px;box-sizing:border-box;padding:0 30px 0 32px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit;font-size:13px;transition:width .2s,border-color .2s}",
    ".cc-q input:focus{outline:none;border-color:var(--accent);width:240px}.cc-q input::-webkit-search-cancel-button{display:none}",
    ".cc-qx{position:absolute;right:4px;width:26px;height:26px;border:0;border-radius:6px;background:none;color:var(--mut);font-size:17px;line-height:1;cursor:pointer}.cc-qx:hover{background:var(--soft);color:var(--ink)}.cc-qx[hidden]{display:none}",
    ".cc-qr{position:absolute;top:calc(100% + 6px);left:0;width:340px;max-width:calc(100vw - 24px);max-height:380px;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 32px rgba(4,35,60,.22);z-index:70;padding:6px}",
    ".cc-qr[hidden]{display:none}.cc-qh{font-size:11.5px;font-weight:700;color:var(--mut);padding:6px 8px 4px;text-transform:uppercase;letter-spacing:.03em}",
    ".cc-qi{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--ink);text-align:left;padding:8px;border-radius:8px;cursor:pointer;font:inherit}.cc-qi:hover,.cc-qi:focus-visible{background:var(--soft);outline:none}",
    ".cc-qi .qd{flex:none;width:46px;text-align:center;font-size:11px;font-weight:700;color:var(--mut);line-height:1.15}.cc-qi .qd b{display:block;font-size:16px;color:var(--ink)}",
    ".cc-qi .qt{flex:1;min-width:0;display:flex;flex-direction:column}.cc-qi .qt b{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cc-qi .qt small{font-size:11.5px;color:var(--mut)}",
    ".cc-qi .qs{flex:none;width:6px;align-self:stretch;border-radius:3px;background:var(--cf)}",
    ".cc-qe{padding:14px 10px;color:var(--mut);font-size:13px}.cc-qm{font-size:12px;color:var(--mut);padding:6px 8px}",
    ".cc-hit{box-shadow:0 0 0 2px var(--accent)!important}",
    /* +N more: the whole day in a popup */
    ".cc-dpop{position:fixed;z-index:80;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 36px rgba(4,35,60,.25);padding:10px;display:flex;flex-direction:column;gap:4px;max-height:60vh;overflow:auto;animation:ccpop .14s ease-out}",
    ".cc-dpop .cc-dph{display:flex;align-items:baseline;gap:8px;font-size:12px;font-weight:700;color:var(--mut);padding:0 2px 6px;border-bottom:1px solid var(--line);margin-bottom:4px}.cc-dpop .cc-dph b{font-size:20px;color:var(--ink)}",
    ".cc-dpop .cc-chip{width:100%}",
    "@keyframes ccpop{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}",
    ".cc-dl .ddl .cc-dlh{font-size:11px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:.03em;padding:8px 10px 2px}.cc-dl .ddl .cc-dlh+.ddo{margin-top:0}.cc-dl .ddl hr{border:0;border-top:1px solid var(--line);margin:4px 2px}",
    ".cc-dl .ddo.dng .ico{color:var(--red)}",
    ".cc-dl .ddl{max-height:none}",
    ".t-image{--tc:var(--accent)}.t-video{--tc:var(--red)}.t-carousel{--tc:var(--good)}",
    ".view.cc{display:flex;flex-direction:column;min-height:calc(100dvh - 90px)}",
    ".cc .tabs{margin-bottom:0}.cc-tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center}",
    ".cc-nav{display:inline-flex;gap:6px}.cc-nav .btn{padding:8px 12px}",
    ".cc .sub.err{color:var(--red)}",
    ".cc-title{font-size:18px;font-weight:700;margin:20px 0 12px;letter-spacing:-.01em}",
    /* month */
    "#cc-body{flex:1;display:flex;flex-direction:column;min-height:0}",
    /* each week is a 7-column grid: day backgrounds span every row, then the date row, one row per event lane, and the posts */
    ".cc-grid{flex:1;display:flex;flex-direction:column;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--card)}",
    ".cc-dows{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}",
    ".cc-dow{padding:9px 10px;font-size:12px;font-weight:600;color:var(--mut);background:var(--soft);border-bottom:1px solid var(--line)}",
    ".cc-wk{flex:1 0 auto;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));min-height:118px}",
    ".cc-day{border-right:1px solid var(--line);border-bottom:1px solid var(--line);cursor:pointer;min-width:0;transition:background .2s}",
    ".cc-day.c7{border-right:0}.cc-wk:last-child .cc-day{border-bottom:0}.cc-day:hover{background:var(--soft)}.cc-day.today{background:var(--soft)}",
    ".cc-dh,.cc-dp{position:relative;z-index:1;min-width:0;pointer-events:none}.cc-dh>*,.cc-dp>*{pointer-events:auto}",
    ".cc-dh{padding:6px 6px 3px}.cc-dp{padding:3px 6px 6px;display:flex;flex-direction:column;gap:4px}",
    ".cc-dh.out,.cc-dp.out{opacity:.55}",
    ".cc-n{font-size:12px;font-weight:600;color:var(--mut);align-self:flex-start;min-width:22px;height:22px;line-height:22px;text-align:center;border-radius:11px;padding:0 4px}",
    ".cc-dh.today .cc-n{background:var(--red);color:#fff;font-weight:700}",
    ".cc-chip{color:var(--ink);display:flex;align-items:center;gap:5px;width:100%;border:0;border-left:3px solid var(--tc);background:var(--soft);border-radius:5px;padding:3px 6px;cursor:pointer;text-align:left;font-size:12px;line-height:1.3;min-width:0}",
    ".cc-dp.today .cc-chip,.cc-dp.out .cc-chip{background:var(--card)}.cc-chip:hover{box-shadow:0 1px 6px rgba(4,35,60,.2)}",
    /* post status: to do (clock), ready (document with check), posted (circle with check) */
    ".s-todo{--sc:var(--mut)}.s-ready{--sc:#d0841a}.s-posted{--sc:var(--good)}.s-cancelled{--sc:var(--red)}",
    ".cc-chip .si{flex:none;display:inline-flex;color:var(--sc)}",
    ".cc-stt{margin-left:auto;display:inline-flex;align-items:center;gap:4px;color:var(--sc);font-weight:600}",
    /* statuses: the Asset Requests list, coloured like the sheet's dropdown */
    ".cc-sts{display:flex;flex-wrap:wrap;gap:6px}",
    ".cc-sts button{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);background:var(--card);border-radius:20px;padding:5px 12px 5px 9px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;color:var(--ink);transition:background .2s,border-color .2s,transform .15s}",
    ".cc-sts button i{width:10px;height:10px;border-radius:50%;background:var(--sc);box-shadow:inset 0 0 0 1px rgba(0,0,0,.14)}.cc-sts button:hover{transform:translateY(-1px);border-color:var(--sc)}",
    ".cc-sts button.on{background:var(--sc);color:var(--so);border-color:var(--sc)}.cc-sts button.on i{background:var(--so);opacity:.85}",
    ".cc-stc{display:inline-flex;align-items:center;gap:6px;border-radius:20px;padding:4px 11px;font-size:12.5px;font-weight:700;background:var(--sc);color:var(--so)}",
    /* status prompt over the post dialog */
    ".cc-dlg{position:relative}.cc-pop{position:absolute;inset:0;z-index:5;display:grid;place-items:center;padding:16px;background:color-mix(in srgb,var(--card) 55%,transparent);backdrop-filter:blur(2px);border-radius:inherit;animation:ccFade .18s ease-out}",
    ".cc-popc{width:100%;max-width:440px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;box-shadow:0 18px 50px rgba(3,24,38,.28);display:grid;gap:12px;animation:ccPop .24s cubic-bezier(.2,.7,.2,1)}",
    ".cc-popc h3{margin:0;font-size:16px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cc-popc .cc-mf{padding:0;border:0;margin:0}",
    ".cc-popq{display:grid;gap:4px;font-size:13.5px}.cc-popq small{color:var(--mut);font-size:12.5px}",
    ".cc-yn{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.cc-yn label{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:10px;padding:7px 12px;cursor:pointer;font-size:13px;font-weight:600;transition:border-color .2s,background .2s}",
    ".cc-yn label:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--card))}.cc-yn input{margin:0;accent-color:var(--accent)}",
    "@keyframes ccFade{from{opacity:0}}@keyframes ccPop{from{opacity:0;transform:translateY(6px) scale(.98)}}",
    /* calendar settings (gear) */
    ".cc-cfgw{position:relative}.cc-cfgp{position:absolute;right:0;top:calc(100% + 6px);z-index:30;width:250px;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 40px rgba(3,24,38,.2);padding:8px;display:grid;gap:2px;opacity:0;transform:translateY(-4px);pointer-events:none;transition:opacity .16s,transform .16s}",
    ".cc-cfgw.open .cc-cfgp{opacity:1;transform:none;pointer-events:auto}.cc-cfgw.open .cc-gear{border-color:var(--accent);color:var(--accent)}",
    ".cc-chip.ccf,.cc-dp .cc-chip.ccf,.cc-card.ccf{background:var(--cf)}",
    ":root[data-theme=dark] .cc-calc,:root[data-theme=dark] .cc-calbd{background:color-mix(in srgb,var(--cf) 22%,var(--card))!important;color:var(--ink)!important}",
    "@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .cc-calc,:root:not([data-theme=light]) .cc-calbd{background:color-mix(in srgb,var(--cf) 22%,var(--card))!important;color:var(--ink)!important}}",
    ":root[data-theme=dark] .cc-chip.ccf,:root[data-theme=dark] .cc-dp .cc-chip.ccf,:root[data-theme=dark] .cc-card.ccf{background:color-mix(in srgb,var(--cf) 15%,var(--card))}",
    "@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .cc-chip.ccf,:root:not([data-theme=light]) .cc-dp .cc-chip.ccf,:root:not([data-theme=light]) .cc-card.ccf{background:color-mix(in srgb,var(--cf) 15%,var(--card))}}",
    ".cc-calw .cc-gear{position:relative}.cc-calb{position:absolute;top:5px;right:5px;width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--card)}",
    ".cc-cal span{display:inline-flex;align-items:center;gap:7px}.cc-cal b{font-weight:700}.cc-csw{width:12px;height:12px;border-radius:4px;border:1px solid color-mix(in srgb,var(--ink) 22%,transparent);display:inline-block}",
    ".cc-ccl{display:grid;gap:5px;padding:5px 8px;font-size:13px;color:var(--ink)}.cc-ccl b{font-weight:700}.cc-ccs{display:flex;gap:5px;align-items:center}",
    ".cc-sws{width:22px;height:22px;border-radius:6px;border:1px solid color-mix(in srgb,var(--ink) 20%,transparent);cursor:pointer;padding:0}.cc-sws.on{box-shadow:0 0 0 2px var(--card),0 0 0 4px var(--accent)}.cc-sws:disabled{cursor:default}",
    ".cc-ccs input[type=color]{width:26px;height:24px;padding:0;border:1px solid var(--line);border-radius:6px;background:none;cursor:pointer}",
    ".cc-cch{font-size:11.5px;color:var(--mut);margin:2px 8px 4px}.cc-cch.err{color:var(--red)}",
    ".cc-br{flex:none;display:inline-block;vertical-align:-3px}.cc,#cc-modal{--cb-facebook:var(--c-fb);--cb-instagram:var(--c-ig);--cb-tiktok:var(--ink);--cb-linkedin:var(--c-li)}",
    ".cc-calbd{background:var(--cf)!important;color:#1d2a33!important;font-weight:700}.cc-calsel{gap:6px}.cc-calc{background:var(--cf);color:#1d2a33}.cc-calc b{font-weight:800}.cc-calc:has(input:checked){box-shadow:0 0 0 2px var(--accent);border-color:var(--accent)}",
    ".cc-chk .cc-br{margin-left:-2px}.cc-badge .cc-br{margin-right:2px}.cc-opt{font-weight:500;color:var(--mut)}",
    ".cc-dl .ddo.dng b{color:var(--red)}",
    ".cc-lgd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px;padding:14px 2px 4px}.cc-lgd .xs-l{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--mut)}.cc-lgd .xs-l svg{color:var(--tc)}.cc-lgd .s-todo svg,.cc-lgd .s-ready svg,.cc-lgd .s-posted svg,.cc-lgd .s-cancelled svg{color:var(--sc)}",
    ".cc-lsw{width:14px;height:14px;border-radius:4px;border:1px solid color-mix(in srgb,var(--ink) 18%,transparent);display:inline-block}",
    ".cc-orph{display:inline-block;font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:10px;background:var(--badbg);color:var(--red);vertical-align:1px;margin-left:4px}.cc-orph.lk{background:var(--line);color:var(--mut)}",
    ".ar-pkh .btn{margin-left:auto}",
    ".cc-wks{display:grid;grid-template-columns:1fr 1fr;gap:3px;margin:2px 8px 4px;padding:3px;border-radius:9px;background:var(--soft)}",
    ".cc-wks button{border:0;background:none;border-radius:7px;padding:6px 4px;font:inherit;font-size:12.5px;font-weight:600;color:var(--mut);cursor:pointer}",
    ".cc-wks button:hover{color:var(--ink)}.cc-wks button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.12)}",
    ".cc-cfgh{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--mut);padding:6px 8px 4px}",
    ".cc-sw{display:flex;align-items:center;justify-content:space-between;gap:10px;border:0;background:none;border-radius:8px;padding:8px;cursor:pointer;font:inherit;font-size:13.5px;font-weight:600;color:var(--ink);text-align:left}.cc-sw:hover{background:var(--soft)}",
    ".cc-sw .trk{position:relative;width:32px;height:18px;border-radius:10px;background:var(--line);flex:none;transition:background .2s}.cc-sw .trk b{position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .2s}",
    ".cc-sw.on .trk{background:var(--accent)}.cc-sw.on .trk b{transform:translateX(14px)}",
    /* drag a post to another day */
    ".cc-dragging{opacity:.4}",
    ".cc-dnd .cc-day.cc-drop,.cc-dnd .cc-cb.cc-drop{background:color-mix(in srgb,var(--accent) 12%,var(--card));box-shadow:inset 0 0 0 2px var(--accent)}",
    ".cc-dnd .cc-cb.cc-drop{border-radius:10px}",
    ".cc-seg{display:inline-flex;gap:4px;background:var(--soft);border-radius:10px;padding:3px;flex-wrap:wrap}",
    ".cc-seg button{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:6px 12px;border-radius:8px;cursor:pointer;font:inherit;font-weight:600;font-size:13px;color:var(--mut)}",
    ".cc-seg button .ico{color:var(--sc)}.cc-seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.2)}.cc-seg button[disabled]{opacity:.6;cursor:default}",
    ".cc-chip .ti{flex:none;display:inline-flex;color:var(--tc)}.cc-chip .tm{flex:none;color:var(--mut);font-variant-numeric:tabular-nums}.cc-chip .tt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}",
    ".ico{flex:none;display:inline-block;vertical-align:-2px}",
    ".cc-dots{flex:none;display:inline-flex;gap:3px;margin-left:auto}.cc-dot{width:8px;height:8px;border-radius:50%}.cc-dot.facebook{background:var(--c-fb)}.cc-dot.instagram{background:var(--c-ig)}.cc-dot.tiktok{background:var(--ink)}.cc-dot.linkedin{background:var(--c-li);border-radius:2px}",
    ".cc-more{border:0;background:none;color:var(--accent);font-size:12px;font-weight:600;cursor:pointer;text-align:left;padding:1px 4px}",
    /* events, holidays and the Show toggles */
    ".cc-show{display:inline-flex;align-items:center;gap:4px;background:var(--soft);border-radius:10px;padding:3px}.cc-show>span{font-size:12px;font-weight:600;color:var(--mut);padding:0 6px 0 8px}",
    ".cc-tg{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:6px 10px;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px;color:var(--mut);transition:background .2s,color .2s}",
    ".cc-tg i{width:9px;height:9px;border-radius:3px;border:1.5px solid currentColor;flex:none}.cc-tg.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.2)}.cc-tg.on i{background:var(--k);border-color:var(--k)}",
    ".cc-tg[data-k=posts]{--k:var(--accent)}.cc-tg[data-k=events]{--k:#7c3aed}.cc-tg[data-k=holidays]{--k:var(--red)}",
    ".cc-dh{display:flex;align-items:center;gap:4px}",
    ".cc-hol{flex:1;min-width:0;border:0;background:none;padding:0 2px;cursor:pointer;font-size:11px;font-weight:600;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--red)}.cc-hol+.cc-hol{flex:none;max-width:40%}",
    ".cc-hol.h-special{color:#d07a12}.cc-hol.h-working{color:var(--mut)}.cc-hol:hover span{text-decoration:underline}",
    ".cc-day.hd{background:rgba(236,31,39,.05)}.cc-day.hd:hover{background:rgba(236,31,39,.09)}",
    /* events: one translucent bar that runs across the days it covers; square ends where it carries on into the previous or next week */
    ".cc-ev{position:relative;z-index:2;display:flex;align-items:center;gap:5px;border:0;border-left:3px solid #7c3aed;border-radius:5px;padding:3px 7px;margin:1px 6px;cursor:pointer;text-align:left;font-size:12px;line-height:1.3;font-weight:600;min-width:0;background:color-mix(in srgb,color-mix(in srgb,#7c3aed 16%,var(--card)) 90%,transparent);color:#5b21b6;transition:background .15s}",
    ".cc-ev:hover{background:color-mix(in srgb,color-mix(in srgb,#7c3aed 26%,var(--card)) 92%,transparent)}.cc-ev .tt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".cc-ev.cl{margin-left:0;border-left:0;border-top-left-radius:0;border-bottom-left-radius:0;padding-left:9px}.cc-ev.cr{margin-right:0;border-top-right-radius:0;border-bottom-right-radius:0}",
    ".cc-ev.cl .tt::before{content:'‹ ';opacity:.6}.cc-ev.cr .tt::after{content:' ›';opacity:.6}",
    ":root[data-theme=dark] .cc-ev{color:#ddd0ff;background:color-mix(in srgb,color-mix(in srgb,#9b6bff 30%,var(--card)) 90%,transparent)}",
    "@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .cc-ev{color:#ddd0ff;background:color-mix(in srgb,color-mix(in srgb,#9b6bff 30%,var(--card)) 90%,transparent)}}",
    ".cc-week .cc-ev{margin:3px 8px}.cc-week .cc-ev.cl{margin-left:0}.cc-week .cc-ev.cr{margin-right:0}.cc-week.nar .cc-ev{margin:0}",
    ".cc-evs{display:flex;flex-direction:column;gap:5px}.cc-evs .cc-hol{flex:none;max-width:none;display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:5px;background:rgba(236,31,39,.08);font-size:12px;white-space:normal}",
    ".cc-evs .cc-hol.h-special{background:rgba(242,166,90,.16)}.cc-evs .cc-hol.h-working{background:var(--soft)}",
    ".cc-badge.ev{background:rgba(124,58,237,.16);color:#7c3aed}.cc-badge.h-regular{background:rgba(236,31,39,.12);color:var(--red)}.cc-badge.h-special{background:rgba(242,166,90,.2);color:#c06d0c}.cc-badge.h-working{color:var(--mut)}",
    ".cc-hl{display:flex;flex-direction:column;gap:12px}.cc-hl>div{border:1px solid var(--line);border-radius:10px;padding:12px 14px}.cc-hl b{display:block;font-size:15px;margin:6px 0 2px}",
    /* content target (gear) */
    ".cc-gear{display:inline-grid;place-items:center;width:38px;height:38px;padding:0}",
    ".cc-th2{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin:20px 0 12px}.cc-th2 .cc-title{margin:0}",
    ".cc-goal{display:inline-flex;align-items:center;gap:10px;border:1px solid var(--line);background:var(--card);border-radius:20px;padding:4px 12px 4px 10px;cursor:pointer;font-size:12.5px;font-weight:600;color:var(--ink)}.cc-goal:hover{border-color:var(--accent)}",
    ".cc-goal .gb{width:70px;height:6px;border-radius:4px;background:var(--soft);overflow:hidden;display:block}.cc-goal .gb i{display:block;height:100%;background:var(--red);border-radius:4px}.cc-goal.ok .gb i{background:var(--good)}",
    ".cc-goal small{color:var(--mut);font-weight:500}.cc-goal.none{color:var(--mut);border-style:dashed}",
    ".cc-tgt{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}",
    "#cc-modal input[type=number]{width:100%;box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}",
    "@media(max-width:640px){.cc-tgt{grid-template-columns:1fr}}",
    /* week */
    /* week: same layering, the column cards are backgrounds so an event bar can run across them */
    ".cc-week{flex:1;display:grid;grid-template-columns:repeat(7,minmax(168px,1fr));gap:0 10px;overflow-x:auto;padding-bottom:4px}",
    ".cc-col{border:1px solid var(--line);border-radius:12px;background:var(--card);min-width:0;min-height:420px}",
    ".cc-col.today{border-color:var(--red)}",
    ".cc-week.nar .cc-col{display:flex;flex-direction:column;min-height:0}",
    ".cc-ch{position:relative;z-index:1;margin:1px 1px 4px;display:flex;justify-content:space-between;align-items:center;padding:9px 11px;border-bottom:1px solid var(--line);font-weight:700;font-size:13px;min-width:0}",
    ".cc-ch span{color:var(--mut);font-weight:500;margin-left:6px}.cc-ch.today span{color:var(--red);font-weight:700}",
    ".cc-week:not(.nar) .cc-cb{position:relative;z-index:1;margin:0 1px 1px}",
    ".cc-ch button{border:0;background:none;cursor:pointer;font-size:20px;line-height:1;color:var(--mut);padding:0 6px;border-radius:6px}.cc-ch button:hover{background:var(--soft);color:var(--ink)}",
    ".cc-cb{padding:8px;display:flex;flex-direction:column;gap:10px;flex:1;cursor:pointer}",
    ".cc-card{color:var(--ink);border:1px solid color-mix(in srgb,var(--tc) 28%,var(--line));border-radius:10px;cursor:pointer;background:color-mix(in srgb,var(--tc) 11%,var(--card));text-align:left;width:100%;aspect-ratio:1;display:flex;flex-direction:column;gap:6px;overflow:hidden;padding:8px;transition:box-shadow .2s,transform .15s}",
    ".cc-card:hover{box-shadow:0 2px 10px rgba(4,35,60,.2);transform:translateY(-1px)}",
    ".cc-cm{flex:none;display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--tc)}.cc-cm .ico{margin-top:1px}",
    ".cc-nm{flex:none;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".cc-th{position:relative;flex:1;min-height:0;border-radius:6px;overflow:hidden;background:var(--soft)}",
    ".cc-th img,.cc-th video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}",
    ".cc-ph{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--mut);font-size:11px;font-weight:600;text-align:center;padding:8px;background:repeating-linear-gradient(135deg,transparent 0 10px,rgba(127,147,165,.08) 10px 20px)}",
    ".cc-ph .ico{color:var(--tc)}",
    ".cc-bc{position:absolute;right:5px;bottom:5px;display:flex;gap:4px}",
    ".cc-bi{width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #fff}.cc-bi.facebook{background:var(--c-fb)}.cc-bi.instagram{background:#fff;overflow:hidden}.cc-bi.instagram .cc-br{width:100%;height:100%;display:block}.cc-bi.tiktok{background:#000}.cc-bi.linkedin{background:var(--c-li)}.cc-bi.instagram{background:none;box-shadow:none}.cc-bi.instagram .cc-br{width:100%;height:100%}",
    ".cc-pl{position:absolute;left:5px;bottom:5px;width:24px;height:24px;border-radius:50%;background:rgba(4,35,60,.78);color:#fff;display:flex;align-items:center;justify-content:center}",
    ".cc-ct{position:absolute;right:5px;top:5px;background:rgba(4,35,60,.78);color:#fff;border-radius:20px;padding:2px 7px;font-size:11px;font-weight:700}",
    ".cc-empty{font-size:12px;color:var(--mut);padding:6px 4px}",
    /* dialog */
    "#cc-modal{display:none;position:fixed;inset:0;z-index:50;align-items:center;justify-content:center;padding:16px}#cc-modal.on{display:flex}",
    ".cc-back{position:absolute;inset:0;background:rgba(3,24,38,.6);animation:fade .2s}",
    ".cc-dlg{position:relative;background:var(--card);color:var(--ink);width:min(660px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.4);animation:pop .28s cubic-bezier(.2,.7,.2,1)}",
    ".cc-mh{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;padding:20px 22px 12px}.cc-mh h2{margin:0;font-size:19px;line-height:1.3;overflow-wrap:anywhere}",
    ".cc-x{border:0;background:none;cursor:pointer;font-size:24px;line-height:1;color:var(--mut);padding:0 4px;border-radius:6px}.cc-x:hover{color:var(--ink)}",
    ".cc-mb{padding:0 22px 8px;display:flex;flex-direction:column;gap:16px}",
    ".cc-mf{display:flex;gap:10px;justify-content:flex-end;padding:14px 22px 18px;border-top:1px solid var(--line);margin-top:10px;position:sticky;bottom:0;background:var(--card)}.cc-mf .sp{margin-right:auto}",
    ".btn.dng{color:var(--red)}.btn[disabled]{opacity:.6;cursor:default;transform:none;box-shadow:none}",
    ".cc-badge{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;border-radius:20px;padding:3px 11px;background:var(--soft);color:var(--ink)}",
    ".cc-badge.ty{color:var(--tc)}",
    ".cc-f{display:flex;flex-direction:column;gap:6px}.cc-f>label,.cc-f>.lb{font-size:12px;font-weight:600;color:var(--mut)}",
    ".cc-f .v{font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}",
    ".cc-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}",
    ".cc-igf{position:absolute;left:0;top:0;width:400px;height:760px;border:0;transform-origin:0 0;pointer-events:none;background:#fff}",
    ".cc-fbf{position:absolute;left:0;top:0;width:500px;height:560px;border:0;transform-origin:0 0;pointer-events:none;background:#fff}",
    ".cc-emb{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--soft)}",
    ".cc-emb iframe,.cc-emb video{display:block;width:100%;border:0}.cc-emb img{display:block;max-width:100%;max-height:440px;margin:0 auto}",
    ".cc-yt{position:relative;display:block;aspect-ratio:16/9;background:#000;overflow:hidden}.cc-emb.tall .cc-yt{aspect-ratio:9/16;max-height:600px}",
    ".cc-yt img{position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:cover;opacity:.92;transition:opacity .2s}.cc-yt:hover img{opacity:1}",
    ".cc-ytp{position:absolute;left:50%;top:50%;width:68px;height:48px;margin:-24px 0 0 -34px;border-radius:14px;background:#e62117;display:grid;place-items:center;box-shadow:0 4px 14px rgba(0,0,0,.35);transition:transform .15s}.cc-yt:hover .cc-ytp{transform:scale(1.08)}",
    ".cc-emb.fb{max-width:500px}.cc-emb.fb iframe{height:560px}.cc-emb.tall{max-width:340px}.cc-emb.tall iframe{height:600px}.cc-emb.wide iframe{aspect-ratio:16/9}",
    ".cc-slides{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}.cc-slide{flex:0 0 min(88%,360px);scroll-snap-align:start}.cc-sn{font-size:12px;color:var(--mut);margin-bottom:4px;font-weight:600}",
    ".cc-lnk{font-size:12px;margin-top:3px}.cc-lnk a{color:var(--accent);font-weight:600;overflow-wrap:anywhere}",
    ".cc-none{border:1px dashed var(--line);border-radius:10px;padding:14px;font-size:13px;color:var(--mut);background:var(--soft)}",
    ".cc-ins{border-left:3px solid var(--red);background:var(--soft);border-radius:0 10px 10px 0;padding:12px 14px}",
    "#cc-modal input[type=text],#cc-modal input[type=url],#cc-modal input[type=date],#cc-modal input[type=time],#cc-modal select,#cc-modal textarea{width:100%;box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;transition:border-color .2s,box-shadow .2s}",
    "#cc-modal textarea{min-height:92px;resize:vertical;line-height:1.5}#cc-modal textarea.sm{min-height:60px}",
    "#cc-modal input:focus,#cc-modal select:focus,#cc-modal textarea:focus{border-color:var(--red);outline:0;box-shadow:0 0 0 3px rgba(236,31,39,.2)}",
    ".cc-2{display:grid;grid-template-columns:1fr 1fr;gap:12px}.cc-chk{display:inline-flex;align-items:center;gap:7px;font-size:14px;cursor:pointer;padding:7px 12px;border:1px solid var(--line);border-radius:8px;color:var(--ink)}",
    ".cc-chk input{width:16px;height:16px;margin:0;accent-color:var(--red)}",
    ".cc-rq{display:inline-flex;align-items:center;gap:7px}",
    ".cc-ib{display:inline-flex;align-items:center;justify-content:center;width:40px;padding-left:0;padding-right:0}.cc-ib .ico{margin:0}",
    ".cc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
    ".cc-dl .ddb.cc-ib{width:40px;justify-content:center}.cc-dl .ddb.busy .ico{opacity:0}.cc-dl .ddb.busy{position:relative}.cc-dl .ddb.busy::after{content:'';position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-9px 0 0 -9px;border:2px solid var(--line);border-top-color:var(--accent);border-radius:50%;animation:ccspin .8s linear infinite}",
    ".cc-st{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;min-height:26px}.cc-cnt{font-size:12px;padding:3px 10px;cursor:default}",
    ".cc-spin{width:14px;height:14px;border:2px solid var(--line);border-top-color:var(--accent);border-radius:50%;animation:ccspin .8s linear infinite;margin-left:2px}@keyframes ccspin{to{transform:rotate(360deg)}}",
    ".cc-note{font-size:12.5px;color:var(--mut);animation:fade .3s}.cc-note.err{color:var(--red);font-weight:600}",
    ".ar-cl{display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto}",
    ".ar-ci{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:10px;padding:8px 12px}.ar-ci input{width:16px;height:16px;accent-color:var(--red);flex:none}",
    ".ar-ci .nm{flex:1;min-width:0;display:flex;flex-direction:column}.ar-ci .nm b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ar-ci small{color:var(--mut);font-size:11.5px}",
    ".ar-vs{display:flex;flex-direction:column;align-items:flex-start;gap:2px;flex:none}",
    ".ar-ops{display:flex;flex-direction:column;gap:8px}.ar-opt{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:10px 14px;cursor:pointer;font:inherit}",
    ".ar-opt b{font-size:14px}.ar-opt small{color:var(--mut);font-size:12.5px}.ar-opt:hover{border-color:var(--accent);background:var(--soft)}",
    "@media(max-width:640px){.ar-ci{flex-wrap:wrap}.cc-tools .cc-rq{font-size:0;gap:0}.cc-tools .cc-rq .ico{width:17px;height:17px}}",
    ".ar-pkh{display:flex;align-items:center;gap:8px;margin:2px 0 6px}.ar-pkh input{flex:1;font:inherit;font-size:13px;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:8px;padding:6px 9px}",
    "button.ar-ci{width:100%;background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer}button.ar-ci:hover{border-color:var(--accent);background:var(--soft)}.ar-ci[hidden]{display:none}",
    ".cc-arl .ar-ci{margin-bottom:8px}.cc-arl a{color:var(--accent)}",
    ".cc-dlg.cc-wide{width:min(1120px,100%)}",
    ".cc-fg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:16px 24px;align-items:stretch}.cc-fg>.cc-err{grid-column:1 / -1}",
    ".cc-fc{display:flex;flex-direction:column;gap:16px;min-width:0}.cc-fr .cc-grow{flex:1;display:flex;flex-direction:column}",
    "#cc-modal .cc-fr textarea{flex:1;min-height:180px}#cc-modal .cc-fr #f-notes{min-height:240px}",
    "@media(max-width:860px){.cc-fg{grid-template-columns:minmax(0,1fr)}#cc-modal .cc-fr textarea,#cc-modal .cc-fr #f-notes{min-height:110px}}",
    ".cc-dot.ring{background:none!important;border:1.7px solid;box-sizing:border-box}.cc-dot.ring.facebook{border-color:var(--c-fb)}.cc-dot.ring.instagram{border-color:var(--c-ig)}",
    ".cc-stw{display:inline-flex;gap:8px;flex-wrap:wrap}.cc-stw[hidden]{display:none}.cc-ring .cc-dot.ring{width:11px;height:11px}",
    ".cc-bi.ring{background:rgba(255,255,255,.85)!important;border:2.5px solid;box-sizing:border-box}.cc-bi.ring.facebook{border-color:var(--c-fb)}.cc-bi.ring.instagram{border-color:var(--c-ig)}",
    ".cc-refs{display:flex;flex-direction:column;gap:6px}.cc-refs:empty{display:none}",
    ".cc-ref{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:10px;padding:6px 6px 6px 6px;background:var(--card);min-width:0}.cc-ref.bad{border-color:var(--red)}",
    ".cc-ref .th{position:relative;flex:none;width:44px;height:44px;border-radius:7px;background:var(--soft);display:grid;place-items:center;color:var(--mut);overflow:hidden}.cc-ref .th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    ".cc-ref .nm{flex:1;min-width:0;display:flex;flex-direction:column;font-size:12.5px}.cc-ref .nm a,.cc-ref .nm small{color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}.cc-ref .nm a:hover{color:var(--accent)}",
    ".cc-rx{flex:none;width:30px;height:30px;border:0;border-radius:8px;background:none;color:var(--mut);font-size:20px;line-height:1;cursor:pointer}.cc-rx:hover{background:var(--badbg,#fde8e9);color:var(--red)}",
    ".cc-pv img{display:block;max-width:100%;max-height:120px;border-radius:8px;border:1px solid var(--line);margin-top:2px}",
    ".cc-err{color:var(--red);font-size:13px}.cc-hint{font-size:12px;color:var(--mut)}",
    /* download menu (built on the shared .dd dropdown) */
    ".cc-dl{min-width:0}.cc-dlt{display:inline-flex;align-items:center;gap:8px}.cc-dl .ddl{left:auto;right:0;min-width:250px}.cc-dl .ddb[disabled]{opacity:.6;cursor:default}",
    ".cc-dl .ddo{display:flex;align-items:center;gap:12px;padding:9px 10px}.cc-dl .ddo .ico{color:var(--accent)}.cc-dl .ddo span{display:flex;flex-direction:column;line-height:1.3}.cc-dl .ddo small{color:var(--mut);font-size:12px;font-weight:400}",
    "@media(max-width:860px){.view.cc{min-height:calc(100dvh - 130px)}}",
    "@media(max-width:640px){.cc-week{grid-template-columns:1fr;row-gap:10px;overflow:visible}.cc-col{min-height:0}.cc-card{max-width:320px}.cc-wk{min-height:74px}",
    ".cc-dh{padding:4px 3px 2px}.cc-dp{padding:2px 3px 4px;flex-direction:row;flex-wrap:wrap;align-content:flex-start;gap:3px}.cc-n{width:auto}.cc-dow{padding:7px 2px;text-align:center;font-size:11px}",
    ".cc-month .cc-hol span{display:none}.cc-month .cc-hol::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor}.cc-month .cc-hol .ico{display:none}",
    ".cc-month .cc-ev{margin:1px 2px;padding:1px 4px;font-size:10px}.cc-month .cc-ev.cl{margin-left:0}.cc-month .cc-ev.cr{margin-right:0}",
    ".cc-chip .tm,.cc-chip .tt,.cc-chip .cc-dots{display:none}.cc-chip{width:auto;padding:2px 4px;display:inline-flex}.cc-show>span{display:none}.cc-2{grid-template-columns:1fr}}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* ---------- data ---------- */
  var TYPES = { image: ["Image"], video: ["Video"], carousel: ["Carousel"] };
  var CHS = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", linkedin: "LinkedIn" };
  /* calendars: every post belongs to one; older posts are PAX. Which ones show is per browser; their fill colours are shared */
  var CALS = { pax: ["PAX", "Passenger"], dax: ["DAX", "Driver"], com: ["COM", "Community"] }, CALK = ["pax", "dax", "com"];
  var CAL_DEF = { pax: "#e4effd", dax: "#fdf0db", com: "#e1f5e8" };
  var calCol = ls("xpm_cc_calcol", {}), calOn = Object.assign({ pax: 1, dax: 1, com: 1 }, ls("xpm_cc_cals", {}));
  function calOf(p) { return CALS[p && p.cal] ? p.cal : "pax"; }
  function cfill(k) { return /^#[0-9a-f]{6}$/i.test(calCol[k] || "") ? calCol[k] : CAL_DEF[k]; }
  function calName(k) { return CALS[k][0] + " · " + CALS[k][1]; }
  function calSrc(p) { return CALS[calOf(p)][0] + " Calendar"; } /* the Source written in Asset Requests */
  /* custom icons: 24px grid, drawn with currentColor so they follow the theme */
  var ICO = {
    aplus: "<path d='M12 7v10M7 12h10'/>",
    aclock: "<circle cx='12' cy='12' r='8'/><path d='M12 8v4.5l3 1.8'/>",
    aprog: "<circle cx='12' cy='12' r='8'/><path d='M12 4a8 8 0 0 1 0 16z' fill='currentColor' stroke='none'/>",
    acheck: "<path d='m5.5 12.5 4 4 9-9'/>",
    arisk: "<circle cx='12' cy='12' r='8'/><path d='M12 8v4.5M12 15.8v.2'/>",
    amiss: "<path d='M12 4.5 3.5 19h17z'/><path d='M12 10v4M12 16.8v.2'/>",
    adone: "<path d='m3.5 12.5 3.5 3.5 7.5-7.5M12.5 15l1 1 7.5-7.5'/>",
    ahold: "<circle cx='12' cy='12' r='8'/><path d='M10 9v6M14 9v6'/>",
    search: "<circle cx='11' cy='11' r='6.5'/><path d='M20 20l-4.2-4.2'/>",
    image: "<rect x='3' y='4.5' width='18' height='15' rx='3'/><circle cx='8.5' cy='9.5' r='1.6'/><path d='M3.5 16.5l4.6-4.4a1.6 1.6 0 0 1 2.2 0l3.2 3.1 2.2-2a1.6 1.6 0 0 1 2.2 0l2.6 2.5'/>",
    video: "<rect x='3' y='4.5' width='18' height='15' rx='3'/><path d='M10 9.2v5.6a.6.6 0 0 0 .9.5l4.6-2.8a.6.6 0 0 0 0-1l-4.6-2.8a.6.6 0 0 0-.9.5z' fill='currentColor'/>",
    carousel: "<rect x='7' y='4.5' width='10' height='15' rx='2.5'/><path d='M3.5 8.5v7M20.5 8.5v7'/>",
    dl: "<path d='M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14'/>",
    code: "<path d='M8 8l-4.5 4L8 16M16 8l4.5 4L16 16M13.5 5.5l-3 13'/>",
    doc: "<path d='M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z'/><path d='M14 3v5h5M8.5 13h7M8.5 16.5h5'/>",
    todo: "<circle cx='12' cy='12' r='8.5'/><path d='M12 7.5V12l3 2'/>",
    ready: "<path d='M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z'/><path d='M14 3v5h5M9 14.5l2 2 4-4'/>",
    posted: "<circle cx='12' cy='12' r='8.5'/><path d='M8.5 12.2l2.4 2.4 4.6-4.8'/>",
    cancelled: "<circle cx='12' cy='12' r='8.5'/><path d='M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6'/>",
    send: "<path d='M20.5 3.5L10 14M20.5 3.5l-6.5 17-4-6.5-6.5-4z'/>",
    flag: "<path d='M5 21V4M5 4h11l-2 4 2 4H5'/>",
    story: "<circle cx='12' cy='12' r='8.5' stroke-dasharray='3.2 2.4'/><path d='M12 8.5v7M8.5 12h7'/>",
    users: "<path d='M5 21C5 17.134 8.13401 14 12 14C15.866 14 19 17.134 19 21M16 7C16 9.20914 14.2091 11 12 11C9.79086 11 8 9.20914 8 7C8 4.79086 9.79086 3 12 3C14.2091 3 16 4.79086 16 7Z'/>",
    json: "<path d='M8.5 4C6.5 4 6 5 6 7v2.5c0 1.4-.8 2.2-2 2.5 1.2.3 2 1.1 2 2.5V17c0 2 .5 3 2.5 3M15.5 4c2 0 2.5 1 2.5 3v2.5c0 1.4.8 2.2 2 2.5-1.2.3-2 1.1-2 2.5V17c0 2-.5 3-2.5 3'/>",
    up: "<path d='M12 20V9M7.5 13.5L12 9l4.5 4.5M5 4.5h14'/>",
    trash: "<path d='M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9.5 7V4.5h5V7'/>",
    gear: "<circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'/>"
  };
  function ico(t, sz) { sz = sz || 14; return "<svg class='ico' width='" + sz + "' height='" + sz + "' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + ICO[t] + "</svg>"; }
  var PLAY = "<svg width='14' height='14' viewBox='0 0 24 24' fill='currentColor' aria-hidden='true'><path d='M8 5.6v12.8a1 1 0 0 0 1.5.9l10.4-6.4a1 1 0 0 0 0-1.8L9.5 4.7A1 1 0 0 0 8 5.6z'/></svg>";
  /* first day of the week: 1 = Monday (default), 0 = Sunday. Chosen in the gear menu, saved in this browser. */
  var WEEK_START = (function () { try { return localStorage.getItem("xpm_cc_wk") === "0" ? 0 : 1; } catch (e) { return 1; } })();
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  /* events that are not posts (synced to the "Events" tab) and the holiday preset (Philippine holidays) */
  /* Statuses are the Asset Requests sheet's own (Requested, Doing, For Posting, Posted…), read from its Status dropdown, so a
     post and its request always speak the same language. Each falls in one of four stages, which picks its icon and colour.
     Posts saved before this change (to do, ready, posted, cancelled) read as Requested, For Posting, Posted and On Hold. */
  var STAT = { todo: "In progress", ready: "For Posting", posted: "Posted / Done", cancelled: "On Hold" }; /* the stages, for the export legend */
  var ST_DEF = ["Requested", "Awaiting Approval", "Assigned", "Doing", "Revising", "For Posting", "Posted", "Done", "On Hold"];
  var ST_OLD = { todo: "Requested", ready: "For Posting", posted: "Posted", cancelled: "On Hold" };
  var arSt = ls("xpm_cc_arst", null);
  function stList() { var l = (arSt && arSt.length ? arSt : ST_DEF).filter(function (x) { return !/^archived$/i.test(x); }); posts.forEach(function (p) { var n = stName(p); if (l.indexOf(n) < 0) l = l.concat([n]); }); return l; }
  function stName(p) { var s = String((p && p.status) || "").trim(); return ST_OLD[s] || s || (arSt && arSt[0]) || ST_DEF[0]; }
  function stOf(p) { return arGroup(stName(p)); }
  var HKIND = { regular: "Regular holiday", special: "Special non-working day", working: "Special working day" };
  var events = ls("xpm_cc_events", []), evSync = true, show = Object.assign({ posts: 1, events: 1, holidays: 1, time: 0, held: 0, legend: 0, nodots: 0 }, ls("xpm_cc_show", {})), editingEv = null;
  function canEdit() { return XPM.can ? XPM.can("cal") : true; }
  /* content target per month (gear icon): {"2026-12": {total, facebook, instagram, tiktok}}. A month with none uses the latest earlier month's.
     The Targets page reads it for "Content output vs calendar". */
  var CT = ls("xpm_cc_target", {});
  var posts = ls("xpm_cc_posts", []), TH = ls("xpm_cc_th", {}), tried = {}, view = ls("xpm_cc_view", "month"), cur = new Date(), status = "", statusErr = false, editing = null;
  if (view !== "week") view = "month";
  cur.setHours(0, 0, 0, 0);

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function weekStart(d) { return addDays(d, -((d.getDay() - WEEK_START + 7) % 7)); }
  function fmtTime(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); if (!m) return ""; var h = +m[1]; return (h % 12 || 12) + ":" + m[2] + " " + (h < 12 ? "AM" : "PM"); }
  function hourOnly(t) { var m = /^(\d{1,2}):/.exec(t || ""); if (!m) return ""; var h = +m[1]; return (h % 12 || 12) + (h < 12 ? "AM" : "PM"); }
  function longDate(s) { var d = parse(s); return d ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear() : ""; }
  function newId() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function byId(id) { for (var i = 0; i < posts.length; i++) if (posts[i].id === id) return posts[i]; return null; }
  function onDay(s) { return !show.posts ? [] : posts.filter(function (p) { return p.date === s && calOn[calOf(p)] && (show.held || stOf(p) !== "cancelled") && (!Q || exporting || qPost(p)); }).sort(function (a, b) { return (a.time || "99:99").localeCompare(b.time || "99:99"); }); }
  var STCH = ["facebook", "instagram"]; /* channels that take stories */
  function storiesOf(p) { return Array.isArray(p.stories) ? p.stories.filter(function (c) { return STCH.indexOf(c) > -1; }) : p.story ? STCH.slice() : []; }
  /* one marker per channel: solid for a post, an outline circle in the same colour when it goes up as a story */
  function chOf(p) { var so = storiesOf(p); return Object.keys(CHS).filter(function (c) { return (p.channels || []).indexOf(c) > -1 || so.indexOf(c) > -1; }).map(function (c) { return { c: c, story: so.indexOf(c) > -1 }; }); }
  function dots(p) { return "<span class='cc-dots'>" + chOf(p).map(function (x) { return "<span class='cc-dot " + (x.story ? "ring " : "") + x.c + "' title='" + CHS[x.c] + (x.story ? " story" : "") + "'></span>"; }).join("") + "</span>"; }
  function refsOf(s) { return String(s || "").split(/\s+/).filter(Boolean); } /* one link per slide for carousels: separate with a new line or space */

  /* ---------- Philippine holidays ----------
     2026 and 2027 follow the official proclamations (Proc. 1006 s.2025 with the Eid'l Fitr and Eid'l Adha (Proc. 1264) declarations, and Proc. 1427 s.2026).
     Any other year is worked out from the usual rules and marked "expected" until its proclamation is out; Eid dates are only shown once proclaimed. */
  var PH = {
    2026: "01-01 r New Year's Day|02-17 s Chinese New Year|02-25 w EDSA People Power Revolution Anniversary|03-20 r Eid'l Fitr|04-02 r Maundy Thursday|04-03 r Good Friday|04-04 s Black Saturday|04-09 r Araw ng Kagitingan|05-01 r Labor Day|05-27 r Eid'l Adha|06-12 r Independence Day|08-21 s Ninoy Aquino Day|08-31 r National Heroes Day|11-01 s All Saints' Day|11-02 s All Souls' Day|11-30 r Bonifacio Day|12-08 s Feast of the Immaculate Conception|12-24 s Christmas Eve|12-25 r Christmas Day|12-30 r Rizal Day|12-31 s Last Day of the Year",
    2027: "01-01 r New Year's Day|02-06 s Chinese New Year|02-25 w EDSA People Power Revolution Anniversary|03-25 r Maundy Thursday|03-26 r Good Friday|03-27 s Black Saturday|04-09 r Araw ng Kagitingan|05-01 r Labor Day|06-12 r Independence Day|08-21 s Ninoy Aquino Day|08-30 r National Heroes Day|11-01 s All Saints' Day|11-02 s All Souls' Day|11-30 r Bonifacio Day|12-08 s Feast of the Immaculate Conception|12-24 s Christmas Eve|12-25 r Christmas Day|12-30 r Rizal Day|12-31 s Last Day of the Year"
  };
  var CNY = { 2024: "02-10", 2025: "01-29", 2028: "01-26", 2029: "02-13", 2030: "02-03", 2031: "01-23", 2032: "02-11" };
  var holCache = {};
  function easter(y) { var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31); return new Date(y, mo - 1, ((h + l - 7 * m + 114) % 31) + 1); }
  function holidays(y) {
    if (holCache[y]) return holCache[y];
    var out = {}, K = { r: "regular", s: "special", w: "working" };
    function put(d, k, n, exp) { (out[d] = out[d] || []).push({ name: n, kind: k, expected: !!exp }); }
    if (PH[y]) PH[y].split("|").forEach(function (x) { var m = /^(\d\d-\d\d) (\w) (.+)$/.exec(x); put(y + "-" + m[1], K[m[2]], m[3]); });
    else {
      var E = easter(y), lastMon = new Date(y, 8, 0); lastMon = addDays(lastMon, -((lastMon.getDay() + 6) % 7));
      [["01-01", "r", "New Year's Day"], ["04-09", "r", "Araw ng Kagitingan"], ["05-01", "r", "Labor Day"], ["06-12", "r", "Independence Day"], ["11-30", "r", "Bonifacio Day"], ["12-25", "r", "Christmas Day"], ["12-30", "r", "Rizal Day"],
        ["08-21", "s", "Ninoy Aquino Day"], ["11-01", "s", "All Saints' Day"], ["11-02", "s", "All Souls' Day"], ["12-08", "s", "Feast of the Immaculate Conception"], ["12-24", "s", "Christmas Eve"], ["12-31", "s", "Last Day of the Year"]]
        .forEach(function (x) { put(y + "-" + x[0], K[x[1]], x[2], 1); });
      put(ymd(addDays(E, -3)), "regular", "Maundy Thursday", 1); put(ymd(addDays(E, -2)), "regular", "Good Friday", 1); put(ymd(addDays(E, -1)), "special", "Black Saturday", 1);
      put(ymd(lastMon), "regular", "National Heroes Day", 1);
      if (CNY[y]) put(y + "-" + CNY[y], "special", "Chinese New Year", 1);
    }
    return (holCache[y] = out);
  }
  function holsOn(s) { return show.holidays ? (holidays(+s.slice(0, 4))[s] || []) : []; }

  /* an event's dates: one day, a range (End date), and/or every year from its first date */
  function span(e) { var a = parse(e.date), b = parse(e.end); return b && b > a ? Math.round((b - a) / 864e5) : 0; }
  function occ(e, s) { /* the start date of the occurrence that covers day s, or "" */
    var d = parse(s), n = span(e), a = parse(e.date); if (!a || !d) return "";
    if (!e.yearly) return d >= a && d <= addDays(a, n) ? e.date : "";
    for (var y = d.getFullYear() - 1; y <= d.getFullYear(); y++) {
      if (y < a.getFullYear()) continue;
      var st = new Date(y, a.getMonth(), a.getDate()); if (d >= st && d <= addDays(st, n)) return ymd(st);
    }
    return "";
  }
  function evsOn(s) { return show.events ? events.filter(function (e) { return occ(e, s) && (!Q || exporting || qEv(e)); }).sort(function (a, b) { return a.title.localeCompare(b.title); }) : []; }
  function ordinal(n) { var v = n % 100, x = ["th", "st", "nd", "rd"]; return n + (x[(v - 20) % 10] || x[v] || x[0]); }
  function evLabel(e, s) { var t = e.title || "Untitled event", o = s ? occ(e, s) : ""; if (e.yearly && /anniv/i.test(t) && o) { var k = +o.slice(0, 4) - +e.date.slice(0, 4); if (k > 0) t += " · " + ordinal(k); } return t; }
  function evById(id) { for (var i = 0; i < events.length; i++) if (events[i].id === id) return events[i]; return null; }
  function holChip(h, s) { return "<button type='button' class='cc-hol h-" + h.kind + "' data-act='hol' data-day='" + s + "' title='" + esc(h.name + " · " + HKIND[h.kind] + (h.expected ? " (expected)" : "")) + "'>" + ico("flag", 12) + "<span>" + esc(h.name) + "</span></button>"; }
  function evEnd(e, o) { return ymd(addDays(parse(o), span(e))); }
  function evTip(e, o) { return evLabel(e, o) + " · " + (span(e) ? longDate(o) + " to " + longDate(evEnd(e, o)) : longDate(o)); }
  function evChip(e, s) { var o = occ(e, s); return "<button type='button' class='cc-ev' data-act='ev' data-id='" + esc(e.id) + "' title='" + esc(evTip(e, o)) + "'><span class='tt'>" + esc(evLabel(e, s)) + "</span></button>"; }
  /* the bars for 7 consecutive days: each event becomes one piece per run of days, stacked into lanes so pieces never overlap */
  function segs(days) {
    var out = [], lanes = [];
    if (show.events) events.forEach(function (e) {
      for (var i = 0; i < days.length;) {
        var o = occ(e, days[i]); if (!o) { i++; continue; }
        var j = i; while (j + 1 < days.length && occ(e, days[j + 1]) === o) j++;
        out.push({ e: e, a: i, b: j, o: o, cl: days[i] !== o, cr: evEnd(e, o) !== days[j] }); i = j + 1;
      }
    });
    out.sort(function (x, y) { return x.a - y.a || (y.b - y.a) - (x.b - x.a) || x.e.title.localeCompare(y.e.title); });
    var top = [0, 0, 0, 0, 0, 0, 0];
    out.forEach(function (g) {
      var L = 0; while (lanes[L] && lanes[L].some(function (t) { return !(t.b < g.a || t.a > g.b); })) L++; (lanes[L] = lanes[L] || []).push(g); g.L = L;
      for (var c = g.a; c <= g.b; c++) top[c] = Math.max(top[c], L + 1);
    });
    return { list: out, n: lanes.length, top: top }; /* top[c] = lanes used on day c, so its posts can sit straight under them */
  }
  function barHtml(g, row) { return "<button type='button' class='cc-ev" + (g.cl ? " cl" : "") + (g.cr ? " cr" : "") + "' data-act='ev' data-id='" + esc(g.e.id) + "' style='grid-column:" + (g.a + 1) + " / " + (g.b + 2) + ";grid-row:" + row + "' title='" + esc(evTip(g.e, g.o)) + "'><span class='tt'>" + esc(evLabel(g.e, g.o)) + "</span></button>"; }

  /* ---------- Google Sheet ---------- */
  function apiGet() { return fetch(XPM.feed("source=calendar")).then(function (r) { return r.json(); }); }
  function apiPost(body) { /* text/plain keeps this a simple request, so the browser skips the CORS preflight Apps Script cannot answer */
    body.token = XPM.token();
    return fetch(XPM.url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  function count() { return posts.length + (posts.length === 1 ? " post" : " posts") + (events.length ? ", " + events.length + (events.length === 1 ? " event" : " events") : ""); }
  function load() {
    setStatus("Syncing…");
    apiGet().then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      posts = r.posts || []; lset("xpm_cc_posts", posts);
      if (r.calColors && typeof r.calColors === "object") { calCol = r.calColors; lset("xpm_cc_calcol", calCol); }
      evSync = Array.isArray(r.events); if (evSync) { events = r.events; lset("xpm_cc_events", events); }
      setStatus(evSync ? "" : "Events need Code.gs redeployed as a new version.", !evSync);
      render();
    }).catch(function (e) {
      setStatus("Couldn't load the Calendar tab (" + e.message + "). Showing the last saved copy. Redeploy Code.gs as a new version if you haven't yet.", true);
    });
  }
  /* status line: post and event counts as chips; a spinner while something is syncing or saving (messages ending in "…");
     errors stay in red, other notes (sent to Asset Requests, exports…) fade after a few seconds */
  var stTimer = 0;
  function stHtml() {
    var busy = /…$/.test(status), n = function (k, one, many) { return "<span class='chip cc-cnt'>" + k + " " + (k === 1 ? one : many) + "</span>"; };
    return n(posts.length, "post", "posts") + n(events.length, "event", "events") +
      (busy ? "<span class='cc-spin' role='status' aria-label='" + esc(status) + "' title='" + esc(status) + "'></span>" : status ? "<span class='cc-note" + (statusErr ? " err" : "") + "'>" + esc(status) + "</span>" : "");
  }
  function setStatus(t, err) {
    status = t; statusErr = !!err; clearTimeout(stTimer);
    var el = $("#cc-st"); if (el) el.innerHTML = stHtml();
    if (t && !err && !/…$/.test(t)) stTimer = setTimeout(function () { if (status === t) setStatus(""); }, 6000);
  }

  /* ---------- previews ---------- */
  function platform(u) {
    return /tiktok\.com/i.test(u) ? "TikTok" : /instagram\.com/i.test(u) ? "Instagram" : /facebook\.com|fb\.watch/i.test(u) ? "Facebook" : /youtube\.com|youtu\.be/i.test(u) ? "YouTube" : /vimeo\.com/i.test(u) ? "Vimeo" : /drive\.google\.com/i.test(u) ? "Google Drive" : "";
  }
  /* A picture the browser can load straight from the link, or "" when the platform doesn't give one out. */
  function thumbSrc(u) {
    var m;
    if (/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(u)) return { k: "img", s: u };
    if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u)) return { k: "vid", s: u + (u.indexOf("#") > -1 ? "" : "#t=0.5") };
    if ((m = u.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) return { k: "img", s: "https://img.youtube.com/vi/" + m[1] + "/hqdefault.jpg" };
    if ((m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]+)/))) return { k: "img", s: "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w640" };
    if ((m = u.match(/vimeo\.com\/(?:[^?#]*\/)?(\d+)/))) return { k: "img", s: "https://vumbnail.com/" + m[1] + ".jpg" };
    if (/facebook\.com/i.test(u) && !/\/(?:reels?|videos?|watch)\b/i.test(u) && (m = u.match(/[?&]fbid=(\d+)|\/photos?\/(?:[^?#]*\/)?(\d{6,})/))) return { k: "img", s: "https://graph.facebook.com/" + (m[1] || m[2]) + "/picture?type=normal", fb: 1 };
    if (/facebook\.com|fb\.watch/i.test(u)) return { k: "fb" };
    if (/instagram\.com\/(?:p|reels?|tv)\/[\w-]+/i.test(u)) return { k: "ig" };
    if (/tiktok\.com/i.test(u)) { /* TikTok's public oEmbed hands out a cover picture; asked once per link and remembered */
      if (TH[u]) return { k: "img", s: TH[u] };
      if (!tried[u] && TH[u] === undefined) {
        tried[u] = 1;
        fetch("https://www.tiktok.com/oembed?url=" + encodeURIComponent(u)).then(function (r) { return r.json(); }).then(function (j) {
          TH[u] = j && j.thumbnail_url ? j.thumbnail_url : ""; lset("xpm_cc_th", TH); if (TH[u] && view === "week") render();
        }).catch(function () { TH[u] = ""; lset("xpm_cc_th", TH); });
      }
    }
    return null;
  }
  /* Facebook gives out no cover pictures, so the thumbnail is the post itself in a small, non-clickable frame, scaled down to fit the tile */
  function fbThumb(u) {
    var vid = /fb\.watch|facebook\.com\/(?:[^?#]*\/)?(?:reels?|videos?|watch)\b|\/share\/[rv]\//i.test(u);
    return "<iframe class='cc-fbf' tabindex='-1' scrolling='no' aria-hidden='true' loading='lazy' src='" + esc("https://www.facebook.com/plugins/" + (vid ? "video" : "post") + ".php?show_text=false&width=500&href=" + encodeURIComponent(u)) + "'></iframe>";
  }
  /* Instagram gives out no cover pictures either: its public embed, scaled down, with the profile header pushed out of view */
  function igThumb(u) {
    var m = /instagram\.com\/(p|reels?|tv)\/([\w-]+)/i.exec(u); if (!m) return "";
    return "<iframe class='cc-igf' tabindex='-1' scrolling='no' aria-hidden='true' loading='lazy' src='" + esc("https://www.instagram.com/" + (/^reel/i.test(m[1]) ? "reel" : m[1]) + "/" + m[2] + "/embed/") + "'></iframe>";
  }
  function fitFb() {
    [].forEach.call(document.querySelectorAll(".cc-fbf"), function (f) { var w = f.parentNode.clientWidth || 150; f.style.transform = "scale(" + (w / 500) + ")"; });
    [].forEach.call(document.querySelectorAll(".cc-igf"), function (f) { var k = (f.parentNode.clientWidth || 150) / 400; f.style.transform = "translateY(" + (-56 * k) + "px) scale(" + k + ")"; });
  }
  addEventListener("resize", fitFb);
  function phHtml(ty, label) { return "<div class='cc-ph'>" + ico(ty, 30) + "<span>" + esc(label) + "</span></div>"; }
  /* channel icons (the brand SVGs): BRAND in the brand colour for forms and details, BG in white on the brand-coloured badges */
  var SVGP = {
    facebook: ["0 0 32 32", "<path d='M6,2h20c2.2,0,4,1.8,4,4v20c0,2.2-1.8,4-4,4H6c-2.2,0-4-1.8-4-4V6C2,3.8,3.8,2,6,2z' fill='currentColor'/><path fill='var(--fbf,#fff)' fill-rule='evenodd' d='M13.2,16.1v9.7c0,0.1,0.1,0.3,0.3,0.3h3.9c0.2,0,0.3-0.1,0.3-0.3v-9.8h2.8c0.1,0,0.3-0.1,0.3-0.2l0.3-3c0-0.2-0.1-0.3-0.3-0.3h-3.1v-2.1c0-0.5,0.4-0.9,1-0.9h2.2c0.2,0,0.3-0.1,0.3-0.3V6.3C21,6.1,20.9,6,20.7,6h-3.6c-2.1,0-3.9,1.6-3.9,3.6v2.9h-1.9c-0.2,0-0.3,0.1-0.3,0.3v3c0,0.1,0.1,0.3,0.3,0.3h1.9V16.1z'/>"],
    instagram: ["0 0 24 24", "<path fill='currentColor' d='M12,9.52A2.48,2.48,0,1,0,14.48,12,2.48,2.48,0,0,0,12,9.52Zm9.93-2.45a6.53,6.53,0,0,0-.42-2.26,4,4,0,0,0-2.32-2.32,6.53,6.53,0,0,0-2.26-.42C15.64,2,15.26,2,12,2s-3.64,0-4.93.07a6.53,6.53,0,0,0-2.26.42A4,4,0,0,0,2.49,4.81a6.53,6.53,0,0,0-.42,2.26C2,8.36,2,8.74,2,12s0,3.64.07,4.93a6.86,6.86,0,0,0,.42,2.27,3.94,3.94,0,0,0,.91,1.4,3.89,3.89,0,0,0,1.41.91,6.53,6.53,0,0,0,2.26.42C8.36,22,8.74,22,12,22s3.64,0,4.93-.07a6.53,6.53,0,0,0,2.26-.42,3.89,3.89,0,0,0,1.41-.91,3.94,3.94,0,0,0,.91-1.4,6.6,6.6,0,0,0,.42-2.27C22,15.64,22,15.26,22,12S22,8.36,21.93,7.07Zm-2.54,8A5.73,5.73,0,0,1,19,16.87,3.86,3.86,0,0,1,16.87,19a5.73,5.73,0,0,1-1.81.35c-.79,0-1,0-3.06,0s-2.27,0-3.06,0A5.73,5.73,0,0,1,7.13,19a3.51,3.51,0,0,1-1.31-.86A3.51,3.51,0,0,1,5,16.87a5.49,5.49,0,0,1-.34-1.81c0-.79,0-1,0-3.06s0-2.27,0-3.06A5.49,5.49,0,0,1,5,7.13a3.51,3.51,0,0,1,.86-1.31A3.59,3.59,0,0,1,7.13,5a5.73,5.73,0,0,1,1.81-.35h0c.79,0,1,0,3.06,0s2.27,0,3.06,0A5.73,5.73,0,0,1,16.87,5a3.51,3.51,0,0,1,1.31.86A3.51,3.51,0,0,1,19,7.13a5.73,5.73,0,0,1,.35,1.81c0,.79,0,1,0,3.06S19.42,14.27,19.39,15.06Zm-1.6-7.44a2.38,2.38,0,0,0-1.41-1.41A4,4,0,0,0,15,6c-.78,0-1,0-3,0s-2.22,0-3,0a4,4,0,0,0-1.38.26A2.38,2.38,0,0,0,6.21,7.62,4.27,4.27,0,0,0,6,9c0,.78,0,1,0,3s0,2.22,0,3a4.27,4.27,0,0,0,.26,1.38,2.38,2.38,0,0,0,1.41,1.41A4.27,4.27,0,0,0,9,18.05H9c.78,0,1,0,3,0s2.22,0,3,0a4,4,0,0,0,1.38-.26,2.38,2.38,0,0,0,1.41-1.41A4,4,0,0,0,18.05,15c0-.78,0-1,0-3s0-2.22,0-3A3.78,3.78,0,0,0,17.79,7.62ZM12,15.82A3.81,3.81,0,0,1,8.19,12h0A3.82,3.82,0,1,1,12,15.82Zm4-6.89a.9.9,0,0,1,0-1.79h0a.9.9,0,0,1,0,1.79Z'/>"],
    tiktok: ["0 0 24 24", "<path fill='currentColor' d='M21,2H3A1,1,0,0,0,2,3V21a1,1,0,0,0,1,1H21a1,1,0,0,0,1-1V3A1,1,0,0,0,21,2Zm-3.281,8.725h0c-.109.011-.219.016-.328.017A3.571,3.571,0,0,1,14.4,9.129v5.493a4.061,4.061,0,1,1-4.06-4.06c.085,0,.167.008.251.013v2a2.067,2.067,0,1,0-.251,4.119A2.123,2.123,0,0,0,12.5,14.649l.02-9.331h1.914A3.564,3.564,0,0,0,17.719,8.5Z'/>"],
    linkedin: ["0 0 16 16", "<path fill='currentColor' d='M12.225 12.225h-1.778V9.44c0-.664-.012-1.519-.925-1.519-.926 0-1.068.724-1.068 1.47v2.834H6.676V6.498h1.707v.783h.024c.348-.594.996-.95 1.684-.925 1.802 0 2.135 1.185 2.135 2.728l-.001 3.14zM4.67 5.715a1.037 1.037 0 01-1.032-1.031c0-.566.466-1.032 1.032-1.032.566 0 1.031.466 1.032 1.032 0 .566-.466 1.032-1.032 1.032zm.889 6.51h-1.78V6.498h1.78v5.727zM13.11 2H2.885A.88.88 0 002 2.866v10.268a.88.88 0 00.885.866h10.226a.882.882 0 00.889-.866V2.865a.88.88 0 00-.889-.864z'/>"]
  };
  var IGN = 0;
  function igSvg(sz) { /* the full-colour Instagram icon */
    var n = "ig" + (++IGN), a = n + "a", c = n + "c", b = n + "b";
    return "<svg class='cc-br' width='" + sz + "' height='" + sz + "' viewBox='0 0 512 512' aria-hidden='true'><defs><radialGradient id='" + a + "' cx='.4' cy='1' r='1'><stop offset='.1' stop-color='#fd5'/><stop offset='.5' stop-color='#ff543e'/><stop offset='1' stop-color='#c837ab'/></radialGradient>" +
      "<linearGradient id='" + c + "' x2='.2' y2='1'><stop offset='.1' stop-color='#3771c8'/><stop offset='.5' stop-color='#60f' stop-opacity='0'/></linearGradient></defs>" +
      "<rect width='512' height='512' rx='77' fill='url(#" + a + ")'/><rect width='512' height='512' rx='77' fill='url(#" + c + ")'/>" +
      "<g fill='none' stroke='#fff' stroke-width='30'><rect width='308' height='308' x='102' y='102' rx='81'/><circle cx='256' cy='256' r='72'/><circle cx='347' cy='165' r='6'/></g></svg>";
  }
  function brand(c, sz, col, extra) {
    if (c === "instagram") return igSvg(sz);
    var v = SVGP[c]; return v ? "<svg class='cc-br' width='" + sz + "' height='" + sz + "' viewBox='" + v[0] + "' style='color:" + (col || "var(--cb-" + c + ")") + (extra ? ";" + extra : "") + "' aria-hidden='true'>" + v[1] + "</svg>" : "";
  }
  /* on the brand-coloured badges: Facebook is a white square with a blue f; Instagram keeps its own colours */
  var BG = { facebook: brand("facebook", 12, "#fff", "--fbf:var(--c-fb)"), tiktok: brand("tiktok", 12, "#fff"), linkedin: brand("linkedin", 11, "#fff") };
  function bgIcon(c) { return c === "instagram" ? igSvg(18) : BG[c] || ""; }
  function badges(p) { return "<span class='cc-bc'>" + chOf(p).map(function (x) { return x.story ? "<span class='cc-bi ring " + x.c + "' title='" + CHS[x.c] + " story'></span>" : "<span class='cc-bi " + x.c + "' title='" + CHS[x.c] + "'>" + bgIcon(x.c) + "</span>"; }).join("") + "</span>"; }
  function thumbOf(p) { /* a cover image, when the post has one, is the thumbnail; otherwise the first reference */
    var cv = /^https?:\/\//i.test(p.cover || "") ? p.cover : "", rs = refsOf(p.ref).filter(function (u) { return /^https?:\/\//i.test(u); });
    return cv ? (thumbSrc(cv) || { k: "img", s: cv }) : rs.length ? thumbSrc(rs[0]) : null;
  }
  function thumbHtml(p, emb, nb) {
    var rs = refsOf(p.ref).filter(function (u) { return /^https?:\/\//i.test(u); }), ty = p.type, t = thumbOf(p), media = "";
    var label = !rs.length ? "No reference yet" : (platform(rs[0]) || "Preview unavailable") + (platform(rs[0]) ? " · open to view" : "");
    if (emb) { var dd = t && t.k === "img" && emb[t.s]; media = dd ? "<div class='cc-bg' style=\"background-image:url('" + dd + "')\"></div>" : phHtml(ty, rs.length ? (platform(rs[0]) ? platform(rs[0]) + " · preview unavailable" : "Preview unavailable") : "No reference yet"); }
    else if (t && t.k === "fb") media = fbThumb(rs[0]);
    else if (t && t.k === "ig") media = igThumb(rs[0]);
    else if (t && t.k === "img") media = "<img class='cc-img' loading='lazy' referrerpolicy='no-referrer' src='" + esc(t.s) + "' alt='' " + (t.fb ? "data-fb='" + esc(rs[0]) + "' " : "") + "data-ty='" + ty + "' data-lb='" + esc(platform(rs[0]) || "Preview unavailable") + "'>";
    else if (t && t.k === "vid") media = "<video class='cc-img' src='" + esc(t.s) + "' muted playsinline preload='metadata' data-ty='" + ty + "' data-lb='Preview unavailable'></video>";
    else media = phHtml(ty, label);
    return "<div class='cc-th'>" + media +
      (ty === "carousel" && rs.length > 1 ? "<span class='cc-ct'>1/" + rs.length + "</span>" : "") +
      (ty === "video" && media.indexOf("cc-ph") < 0 ? "<span class='cc-pl'>" + PLAY + "</span>" : "") + (nb ? "" : badges(p)) + "</div>";
  }
  addEventListener("error", function (e) { /* a preview that fails to load falls back to the placeholder tile */
    var t = e.target;
    if (t && t.classList && t.classList.contains("cc-img")) { var th = t.parentNode; if (t.getAttribute("data-fb")) { t.outerHTML = fbThumb(t.getAttribute("data-fb")); fitFb(); return; } var ty = t.getAttribute("data-ty") || "image", lb = t.getAttribute("data-lb") || "Preview unavailable"; t.outerHTML = phHtml(ty, lb); th.classList.remove("stack"); }
  }, true);

  /* ---------- embeds (full size, in the post dialog) ---------- */
  function frame(src, cls) { return "<div class='cc-emb " + cls + "'><iframe src='" + esc(src) + "' loading='lazy' allowfullscreen allow='autoplay; encrypted-media; picture-in-picture; clipboard-write' referrerpolicy='strict-origin-when-cross-origin'></iframe></div>"; }
  /* Facebook: reels play in a tall video frame, videos in a wide one, and photos / posts / share links go through the post plugin (works for public content only) */
  function fbEmbed(url) {
    var u = encodeURIComponent(url);
    if (/facebook\.com\/(?:[^?#]*\/)?reels?\/|facebook\.com\/share\/r\//i.test(url)) return frame("https://www.facebook.com/plugins/video.php?show_text=false&width=340&height=600&href=" + u, "tall");
    if (/fb\.watch|facebook\.com\/(?:[^?#]*\/)?videos?\/|facebook\.com\/watch|facebook\.com\/share\/v\//i.test(url)) return frame("https://www.facebook.com/plugins/video.php?show_text=false&href=" + u, "wide");
    return frame("https://www.facebook.com/plugins/post.php?show_text=true&width=500&href=" + u, "fb");
  }
  /* YouTube: a thumbnail with a play button instead of an embedded player. YouTube's player shows "Error 153" unless the page has a
     web address to identify itself with, which a page opened from your computer (file://), such as an exported calendar, doesn't.
     On a hosted page the click swaps in the real player; otherwise the link opens the video on YouTube in a new tab. */
  var PLAYBIG = "<svg width='26' height='26' viewBox='0 0 24 24' fill='#fff' aria-hidden='true'><path d='M8 5.6v12.8a1 1 0 0 0 1.5.9l10.4-6.4a1 1 0 0 0 0-1.8L9.5 4.7A1 1 0 0 0 8 5.6z'/></svg>";
  function ytCard(id, tall) {
    return "<div class='cc-emb " + (tall ? "tall" : "wide") + "'><a class='cc-yt' href='https://www.youtube.com/" + (tall ? "shorts/" : "watch?v=") + id + "' target='_blank' rel='noopener noreferrer' data-yt='" + id + "' title='Play'>" +
      "<img src='https://i.ytimg.com/vi/" + id + "/hqdefault.jpg' alt='' loading='lazy' onerror=\"this.style.display='none'\"><span class='cc-ytp'>" + PLAYBIG + "</span></a></div>";
  }
  function ytPlay(a) { /* hosted page only: put the real player in place of the thumbnail */
    if (!/^https?:$/.test(location.protocol)) return false;
    var f = document.createElement("iframe");
    f.src = "https://www.youtube.com/embed/" + a.getAttribute("data-yt") + "?autoplay=1&rel=0";
    f.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; clipboard-write; fullscreen"); f.setAttribute("allowfullscreen", "");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin"); f.title = "YouTube video";
    a.parentNode.replaceChild(f, a); return true;
  }
  function embed(url) {
    url = (url || "").trim();
    if (!url) return "";
    if (!/^https?:\/\//i.test(url)) return "<div class='cc-none'>" + esc(url) + "</div>";
    var m, h = "";
    if ((m = url.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) h = ytCard(m[1], /shorts/.test(url));
    else if ((m = url.match(/vimeo\.com\/(?:[^?#]*\/)?(\d+)/))) h = frame("https://player.vimeo.com/video/" + m[1], "wide");
    else if ((m = url.match(/tiktok\.com\/[^?#]*video\/(\d+)/))) h = frame("https://www.tiktok.com/embed/v2/" + m[1], "tall");
    else if ((m = url.match(/instagram\.com\/(p|reel|reels|tv)\/([\w-]+)/))) h = frame("https://www.instagram.com/" + (m[1] === "reels" ? "reel" : m[1]) + "/" + m[2] + "/embed", "tall");
    else if (/facebook\.com|fb\.watch/i.test(url)) h = fbEmbed(url);
    else if (/drive\.google\.com\/uc\?(?:[^#]*&)?export=view/i.test(url) && (m = url.match(/[?&]id=([\w-]+)/))) h = "<div class='cc-emb'><img src='" + esc("https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w1600") + "' alt='Uploaded image' referrerpolicy='no-referrer'></div>";
    else if ((m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]+)/))) h = frame("https://drive.google.com/file/d/" + m[1] + "/preview", "wide");
    else if (/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(url)) h = "<div class='cc-emb'><img src='" + esc(url) + "' alt='Reference image'></div>";
    else if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url)) h = "<div class='cc-emb'><video src='" + esc(url) + "' controls playsinline preload='metadata'></video></div>";
    else h = "<div class='cc-none'>This link can't be previewed here. Use the link below to open it.</div>";
    return h + "<div class='cc-lnk'><a href='" + esc(url) + "' target='_blank' rel='noopener noreferrer'>Open original ↗</a></div>";
  }
  function embedAll(p) {
    var rs = refsOf(p.ref);
    if (rs.length < 2) return embed(rs[0]);
    return "<div class='cc-slides'>" + rs.map(function (u, i) { return "<div class='cc-slide'><div class='cc-sn'>" + (p.type === "carousel" ? "Slide " : "Reference ") + (i + 1) + " of " + rs.length + "</div>" + embed(u) + "</div>"; }).join("") + "</div>";
  }

  /* ---------- calendar views ---------- */
  function chip(p) {
    var st = stOf(p), A = asState(p);
    return "<button type='button' class='cc-chip ccf t-" + p.type + "' style='--cf:" + cfill(calOf(p)) + "' data-act='post' data-id='" + esc(p.id) + "'" + (DRAG ? " draggable='true'" : "") + " title='" + esc((p.title || "Untitled post") + " · " + CALS[calOf(p)][0] + " · " + stName(p) + (A ? "\n" + A.t : "")) + "'><span class='ti'>" + ico(p.type, 13) + "</span>" + (A ? "" : "<span class='si s-" + st + "'>" + ico(st, 13) + "</span>") +
      (p.time && show.time ? "<span class='tm'>" + hourOnly(p.time) + "</span>" : "") + "<span class='tt'>" + esc(p.title || "Untitled post") + "</span>" + dots(p) + asBadge(p, A) + "</button>";
  }
  /* ---------- the asset behind each post: its request's status, who has it, and whether it's on time ----------
     Due = the posting date. At risk: due within 2 days and not ready. Missed: past due, not ready. */
  var ARX = ls("xpm_cc_arx", null), AVC = ["#f59f1b", "#2f7de1", "#1e9e4a", "#8e5bd8", "#e2457a", "#0aa5a5", "#d4622b", "#5a6b7d"];
  function lead() { return 0; }
  function initials(n) { var q = String(n || "?").trim().split(/\s+/); return ((q[0] || "?")[0] + (q.length > 1 ? q[q.length - 1][0] : (q[0] || "")[1] || "")).toUpperCase(); }
  function avCol(n) { var h = 0; String(n || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return AVC[h % AVC.length]; }
  function asState(p) {
    if (!ARX || exporting || !arUrl() || !parse(p.date)) return null;
    var x = ARX[p.id], g = arGroup(stName(p));
    var due = addDays(parse(p.date), -lead()), dd = Math.round((due - parse(ymd(new Date()))) / 864e5);
    var dl = MONTHS[due.getMonth()].slice(0, 3) + " " + due.getDate(), when = dd < 0 ? "was due " + dl : dd === 0 ? "due today" : "due " + dl + (dd <= 7 ? " (in " + dd + (dd === 1 ? " day)" : " days)") : "");
    if (!x) return g !== "todo" || p.date < ymd(new Date()) ? null : { k: "none", t: "Asset: no request yet" + (canEdit() ? " (click the + to request it)" : "") + " · " + when };
    var s = String(x.s || "").trim() || "Requested", lo = s.toLowerCase(), a = String(x.a || "").trim(), who = a ? " · " + a : "", cm = x.n ? " · " + x.n + (x.n === 1 ? " comment" : " comments") : "";
    if (/^(posted|done)$/.test(lo)) return { k: "done", t: "Asset: " + s + who + cm };
    if (!a) who = "";
    if (lo === "for posting") return { k: "ready", t: "Asset: ready (For Posting)" + who + cm, a: a };
    if (/hold|archiv/.test(lo)) return { k: "hold", t: "Asset: " + s + who + cm, a: a };
    var k = a ? "prog" : "req", lab = a ? "in progress (" + s + ")" : "requested, unassigned";
    if (dd < 0) return { k: "miss", t: "Asset: missed, " + lab + who + " · " + when + cm, a: a };
    if (dd <= 2) return { k: "risk", t: "Asset: at risk, " + lab + who + " · " + when + cm, a: a };
    return { k: k, t: "Asset: " + lab + who + " · " + when + cm, a: a };
  }
  var AIC = { none: "aplus", req: "aclock", prog: "aprog", ready: "acheck", risk: "arisk", miss: "amiss", done: "adone", hold: "ahold" };
  function asBadge(p, A) {
    if (!A) return "";
    var av = A.k === "req" ? "<span class='cc-av q'>?</span>" : A.a ? "<span class='cc-av' style='background:" + avCol(A.a) + "'>" + esc(initials(A.a)) + "</span>" : "";
    return "<span class='cc-as s-" + A.k + "'" + (A.k === "none" && canEdit() ? " data-act='areq' data-id='" + esc(p.id) + "'" : "") + " title='" + esc(A.t) + "' aria-label='" + esc(A.t) + "'>" + ico(AIC[A.k], 12) + av + "</span>";
  }
  function arLoad() {
    var u = arUrl(); if (!u) return;
    fetch(u + (u.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now() + "&token=" + encodeURIComponent(XPM.token())).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || !r.ok) return;
      var o = {}, cm = r.comments || {};
      (r.rows || []).forEach(function (x) { o[x.id] = { s: x.status, a: x.assigned, d: x.date, n: (cm[x.id] || []).filter(function (c) { return c.kind === "comment"; }).length }; });
      ARX = o; lset("xpm_cc_arx", o);
      if (r.sync && (r.sync.toCalendar || r.sync.created)) load(); else render(); /* the server's check moved some posts: read the calendar again */
    }).catch(function () {});
  }
  /* a saved post's details go to its request at once: title, date, caption, notes, references and cover, type */
  function detOf(p) { return { title: p.title || "", date: p.date || "", caption: p.caption || "", notes: p.notes || "", refs: refsOf(p.ref).join("\n") + "|" + (p.cover || ""), type: p.type || "" }; }
  function postSync(old, p) {
    if (!arUrl()) return;
    var a = old ? detOf(old) : null, b = detOf(p), ch = Object.keys(b).filter(function (k) { return !a || a[k] !== b[k]; });
    if (!ch.length) return;
    arPost({ action: "post_sync", id: p.id, post: { title: p.title, date: p.date, caption: p.caption, notes: p.notes, ref: refsOf(p.ref).join("\n"), cover: p.cover || "", type: p.type }, changed: ch })
      .then(function (r) { if (r.linked && r.changed && r.changed.length) { setStatus("Its asset request was updated too."); if (ARX && ARX[p.id] && r.changed.indexOf("date") > -1) ARX[p.id].d = p.date; } })
      .catch(function (e) { if (!/Unknown action/.test(e.message)) setStatus("Saved, but its asset request wasn't updated (" + e.message + ").", true); });
  }
  function arItem(p, status) {
    return { id: p.id, deliverables: p.title || "Untitled post", purpose: "Socials", type: TYPES[p.type] ? TYPES[p.type][0] : "", source: calSrc(p), date: p.date, instructions: p.notes || "", captions: p.caption || "",
      refs: refsOf(p.ref).concat(/^https?:\/\//i.test(p.cover || "") ? ["Cover: " + p.cover] : []).join("\n"), status: status };
  }
  /* every saved post that needs an asset and has no request gets one straight away */
  function autoReq(p) {
    if (!arUrl()) return;
    if (ARX && ARX[p.id]) return; var g = arGroup(stName(p)); if (g !== "todo" || p.date < ymd(new Date())) return;
    arPost({ action: "push", items: [arItem(p, stName(p) || "Requested")] }).then(function (r) { if (r.added) { setStatus("Asset requested for “" + (p.title || "Untitled post") + "”."); arLoad(); } }).catch(function () {});
  }
  function monthHtml(o) {
    o = o || {};
    var first = new Date(cur.getFullYear(), cur.getMonth(), 1), start = weekStart(first), last = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    var weeks = Math.ceil(((last - start) / 864e5 + 1) / 7), today = o.st ? "" : ymd(new Date()), h = "<div class='cc-grid cc-month" + (show.nodots ? " nodots" : "") + "'><div class='cc-dows'>";
    for (var i = 0; i < 7; i++) h += "<div class='cc-dow'>" + DOW[(WEEK_START + i) % 7] + "</div>";
    h += "</div>";
    for (var w = 0; w < weeks; w++) {
      var days = []; for (i = 0; i < 7; i++) days.push(ymd(addDays(start, w * 7 + i)));
      var sg = segs(days), bg = "", fg = "";
      days.forEach(function (s, c) {
        var d = parse(s), ps = onDay(s), hs = holsOn(s), out = d.getMonth() !== cur.getMonth(), tc = (out ? " out" : "") + (s === today ? " today" : "");
        bg += "<div class='cc-day" + tc + (c === 6 ? " c7" : "") + (hs.some(function (x) { return x.kind !== "working"; }) ? " hd" : "") + "' style='grid-column:" + (c + 1) + ";grid-row:1 / -1' data-dd='" + s + "'" + (o.st || !canEdit() ? "" : " data-act='day' data-day='" + s + "' role='button' tabindex='0' aria-label='Add a post on " + longDate(s) + "'") + "></div>";
        fg += "<div class='cc-dh" + tc + "' data-dd='" + s + "' style='grid-column:" + (c + 1) + ";grid-row:1'><div class='cc-n'>" + d.getDate() + "</div>" + hs.map(function (x) { return holChip(x, s); }).join("") + "</div>";
        fg += "<div class='cc-dp" + tc + "' data-dd='" + s + "' style='grid-column:" + (c + 1) + ";grid-row:" + (sg.top[c] + 2) + " / -1'>";
        ps.slice(0, o.st ? ps.length : 3).forEach(function (p) { fg += chip(p); });
        if (ps.length > 3 && !o.st) fg += "<button type='button' class='cc-more' data-act='more' data-day='" + s + "'>+" + (ps.length - 3) + " more</button>";
        fg += "</div>";
      });
      sg.list.forEach(function (g) { fg += barHtml(g, g.L + 2); });
      h += "<div class='cc-wk' style='grid-template-rows:auto" + (sg.n ? " repeat(" + sg.n + ",auto)" : "") + " 1fr'>" + bg + fg + "</div>";
    }
    return h + "</div>";
  }
  var narrow = window.matchMedia ? matchMedia("(max-width:640px)") : { matches: false };
  if (narrow.addEventListener) narrow.addEventListener("change", function () { if ($("#cc-body") && view === "week") render(); });
  function cardHtml(p, o) {
    var st = stOf(p);
    return "<button type='button' class='cc-card ccf t-" + p.type + "' style='--cf:" + cfill(calOf(p)) + "' data-act='post' data-id='" + esc(p.id) + "'" + (DRAG && !o.st ? " draggable='true'" : "") + " title='" + esc(p.title + " · " + CALS[calOf(p)][0]) + "'><div class='cc-cm'>" + ico(p.type, 14) + "<span>" + (show.time ? fmtTime(p.time) || "No time" : "") + "</span><span class='cc-stt s-" + st + "' title='" + esc(stName(p)) + "'>" + ico(st, 14) + "</span>" + (o.st ? badges(p) : "") + "</div>" + thumbHtml(p, o.emb, o.st) + "<div class='cc-nm'>" + esc(o.st ? clip(p.title || "Untitled post", 56) : (p.title || "Untitled post")) + "</div></button>";
  }
  function weekHtml(o) {
    o = o || {};
    var start = weekStart(cur), today = o.st ? "" : ymd(new Date()), days = [], i;
    for (i = 0; i < 7; i++) days.push(ymd(addDays(start, i)));
    function head(s) { var d = parse(s); return "<div>" + DOW[d.getDay()] + "<span>" + MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate() + "</span></div>" + (o.st || !canEdit() ? "" : "<button type='button' data-act='day' data-day='" + s + "' aria-label='Add a post on " + longDate(s) + "'>+</button>"); }
    function body(s, withEv) {
      var ps = onDay(s), hs = holsOn(s), es = withEv ? evsOn(s) : [], h = "";
      if (hs.length || es.length) h += "<div class='cc-evs'>" + hs.map(function (x) { return holChip(x, s); }).join("") + es.map(function (e) { return evChip(e, s); }).join("") + "</div>";
      if (!ps.length && !hs.length && !(withEv ? es.length : evsOn(s).length)) h += "<div class='cc-empty'>Nothing scheduled</div>";
      ps.forEach(function (p) { h += cardHtml(p, o); });
      return h;
    }
    if (narrow.matches && !o.st) { /* phones: one column per day, so each day lists its own events */
      var h = "<div class='cc-week nar'>";
      days.forEach(function (s) { h += "<div class='cc-col" + (s === today ? " today" : "") + "'><div class='cc-ch" + (s === today ? " today" : "") + "'>" + head(s) + "</div><div class='cc-cb' data-dd='" + s + "'" + (canEdit() ? " data-act='day' data-day='" + s + "'" : "") + ">" + body(s, true) + "</div></div>"; });
      return h + "</div>";
    }
    var sg = segs(days), bg = "", fg = "";
    days.forEach(function (s, c) {
      var t = s === today ? " today" : "";
      bg += "<div class='cc-col" + t + "' style='grid-column:" + (c + 1) + ";grid-row:1 / -1'></div>";
      fg += "<div class='cc-ch" + t + "' style='grid-column:" + (c + 1) + ";grid-row:1'>" + head(s) + "</div>";
      fg += "<div class='cc-cb' data-dd='" + s + "' style='grid-column:" + (c + 1) + ";grid-row:" + (sg.top[c] + 2) + " / -1'" + (o.st || !canEdit() ? "" : " data-act='day' data-day='" + s + "'") + ">" + body(s, false) + "</div>";
    });
    sg.list.forEach(function (g) { fg += barHtml(g, g.L + 2); });
    return "<div class='cc-week' style='grid-template-rows:auto" + (sg.n ? " repeat(" + sg.n + ",auto)" : "") + " 1fr'>" + bg + fg + "</div>";
  }
  function heading() {
    if (view === "month") return MONTHS[cur.getMonth()] + " " + cur.getFullYear();
    var a = weekStart(cur), b = addDays(a, 6);
    return MONTHS[a.getMonth()].slice(0, 3) + " " + a.getDate() + (a.getFullYear() !== b.getFullYear() ? ", " + a.getFullYear() : "") + " – " + (a.getMonth() !== b.getMonth() ? MONTHS[b.getMonth()].slice(0, 3) + " " : "") + b.getDate() + ", " + b.getFullYear();
  }
  function dlHtml() {
    var it = [["html", "code", "HTML", "Web page you can open or share"], ["pdf", "doc", "PDF", "Print-ready document"], ["png", "image", "PNG", "Picture of the calendar"]];
    return "<div class='dd cc-dl' id='cc-dl'><button type='button' class='ddb btn cc-ib' id='cc-dlb' data-act='dl' aria-haspopup='menu' aria-expanded='false' title='Download, import or export'><span class='cc-dlt'>" + ico("dl", 18) + "<span class='cc-sr' id='cc-dll'>Download</span></span></button><div class='ddl' role='menu'>" +
      "<div class='cc-dlh'>Download</div>" + it.map(function (x) { return "<button type='button' class='ddo' role='menuitem' data-act='xp' data-fmt='" + x[0] + "'>" + ico(x[1], 18) + "<span><b>" + x[2] + "</b><small>" + x[3] + "</small></span></button>"; }).join("") +
      "<hr><div class='cc-dlh'>Import &amp; export</div>" + jsItems() + "</div><input type='file' id='cc-jsf' accept='.json,application/json' hidden></div>";
  }
  function jsItems() {
    var it = [["jx", "dl", "Export month", "This month's posts as a .json file"]].concat(canEdit() ? [["ji", "up", "Import posts", "Add posts from a .json file"], ["jc", "trash", "Clear month", "Delete this month's posts"]] : []);
    return it.map(function (x) { return "<button type='button' class='ddo" + (x[0] === "jc" ? " dng" : "") + "' role='menuitem' data-act='" + x[0] + "'>" + ico(x[1], 18) + "<span><b>" + x[2] + "</b><small>" + x[3] + "</small></span></button>"; }).join("");
  }
  /* the legend: post types, channels, stages, stories, calendars shown, events and holidays (on the page and in exports) */
  function legendHtml() {
    var cs = CALK.filter(function (k) { return calOn[k]; });
    return (show.posts ? cs.map(function (k) { return "<span class='xs-l xl-p'><span class='cc-lsw' style='background:" + cfill(k) + "'></span>" + esc(calName(k)) + "</span>"; }).join("") : "") +
      (show.posts ? Object.keys(TYPES).map(function (k) { return "<span class='xs-l xl-p t-" + k + "'>" + ico(k, 15) + TYPES[k][0] + "</span>"; }).join("") +
      Object.keys(CHS).map(function (k) { return "<span class='xs-l xl-p'><span class='cc-dot " + k + "'></span>" + CHS[k] + "</span>"; }).join("") : "") +
      (show.posts ? Object.keys(STAT).map(function (k) { return "<span class='xs-l xl-p s-" + k + "' style='color:var(--sc)'>" + ico(k, 15) + "<span style='color:var(--mut)'>" + STAT[k] + "</span></span>"; }).join("") : "") +
      (show.posts ? STCH.map(function (c) { return "<span class='xs-l xl-p'><span class='cc-dot ring " + c + "'></span>w/ " + CHS[c] + " Story</span>"; }).join("") : "") +
      (show.events ? "<span class='xs-l xl-e'><span class='cc-ev' style='margin:0;padding:1px 10px'>&nbsp;</span>Event</span>" : "") +
      (show.holidays ? "<span class='xs-l xl-h' style='color:var(--red)'>" + ico("flag", 15) + "<span style='color:var(--mut)'>Regular holiday</span></span><span class='xs-l xl-h' style='color:#d07a12'>" + ico("flag", 15) + "<span style='color:var(--mut)'>Special non-working day</span></span>" : "");
  }
  /* month as JSON: export the posts of the month on screen, import posts from a .json file, clear the month */
  function jsHtml() {
    var it = [["jx", "dl", "Export month", "This month's posts as a .json file"]].concat(canEdit() ? [["ji", "up", "Import posts", "Add posts from a .json file"], ["jc", "trash", "Clear month", "Delete this month's posts"]] : []);
    return "<div class='dd cc-dl cc-js' id='cc-js'><button type='button' class='ddb btn cc-ib' id='cc-jsb' data-act='js' aria-haspopup='menu' aria-expanded='false' title='Import or export the month as JSON'>" + ico("json", 18) + "<span class='cc-sr'>JSON</span></button><div class='ddl' role='menu'>" +
      it.map(function (x) { return "<button type='button' class='ddo" + (x[0] === "jc" ? " dng" : "") + "' role='menuitem' data-act='" + x[0] + "'>" + ico(x[1], 18) + "<span><b>" + x[2] + "</b><small>" + x[3] + "</small></span></button>"; }).join("") +
      "</div><input type='file' id='cc-jsf' accept='.json,application/json' hidden></div>";
  }
  /* The page frame (title, toolbar) is built once. Switching month or week, Month/Week and the Show filters only redraw the calendar body,
     so nothing else reloads or replays its animation. */
  function frameHtml() {
    return "<div class='view cc'><div class='top'><div><h1>Content Calendar</h1><div class='cc-st' id='cc-st'>" + stHtml() + "</div></div>" +
      "<div class='cc-tools'><div class='cc-q' id='cc-qw'>" + ico("search", 16) + "<input type='search' id='cc-q' placeholder='Search' aria-label='Search posts and events' autocomplete='off'><button type='button' class='cc-qx' id='cc-qx' aria-label='Clear the search' hidden>×</button><div class='cc-qr' id='cc-qr' role='listbox' hidden></div></div>" +
      "<div class='tabs' role='group' aria-label='Calendar view'><button type='button' data-act='vm'>Month</button><button type='button' data-act='vw'>Week</button></div>" +
      "<div class='cc-nav'><button type='button' class='btn' data-act='prev' aria-label='Previous'>‹</button><button type='button' class='btn' data-act='today'>Today</button><button type='button' class='btn' data-act='next' aria-label='Next'>›</button></div>" +
      /* which calendars to show (PAX, DAX, COM): ticked per browser */
      "<div class='cc-cfgw cc-calw' id='cc-calw'><button type='button' class='btn cc-gear' data-act='cals' aria-label='Calendars to show' aria-haspopup='dialog' aria-expanded='false' title='Calendars to show'>" + ico("users", 17) + "<i class='cc-calb' id='cc-calb' hidden></i></button>" +
      "<div class='cc-cfgp' role='dialog' aria-label='Calendars to show'><div class='cc-cfgh'>Calendars</div>" +
      CALK.map(function (k) { return "<button type='button' class='cc-sw cc-cal' data-act='calon' data-k='" + k + "' role='switch'><span><i class='cc-csw' data-csw='" + k + "'></i><b>" + CALS[k][0] + "</b> " + CALS[k][1] + "</span><i class='trk'><b></b></i></button>"; }).join("") + "</div></div>" +
      "<div class='cc-cfgw' id='cc-cfgw'><button type='button' class='btn cc-gear' data-act='cfg' aria-label='Calendar settings' aria-haspopup='dialog' aria-expanded='false' title='Calendar settings'>" + ico("gear", 17) + "</button>" +
      "<div class='cc-cfgp' id='cc-cfgp' role='dialog' aria-label='Calendar settings'><div class='cc-cfgh'>Show on the calendar</div>" +
      [["posts", "Posts"], ["held", "On hold and cancelled posts"], ["events", "Events"], ["holidays", "Holidays"], ["time", "Time of each post"], ["nodots", "Hide channel dots in month view"], ["legend", "Legend"]].map(function (x) { return "<button type='button' class='cc-sw' data-act='show' data-k='" + x[0] + "' role='switch'><span>" + x[1] + "</span><i class='trk'><b></b></i></button>"; }).join("") +
      "<div class='cc-cfgh' style='margin-top:6px'>Week</div><div class='cc-wks' role='radiogroup' aria-label='Week format'>" +
      [[1, "Mon – Sun"], [0, "Sun – Sat"]].map(function (x) { return "<button type='button' data-act='wkst' data-k='" + x[0] + "' role='radio'>" + x[1] + "</button>"; }).join("") + "</div>" +
      /* calendar fill colours: the same for everyone, changed by calendar editors */
      "<div class='cc-cfgh' style='margin-top:6px'>Calendar colours</div>" + CALK.map(function (k) {
        return "<label class='cc-ccl'><span><b>" + CALS[k][0] + "</b> " + CALS[k][1] + "</span><span class='cc-ccs'>" + ["#e4effd", "#fdf0db", "#e1f5e8", "#f3e8fd", "#fde4ea", "#eceff2"].map(function (c) { return "<button type='button' class='cc-sws' data-act='calc' data-k='" + k + "' data-c='" + c + "' style='background:" + c + "' title='" + c + "'" + (canEdit() ? "" : " disabled") + "></button>"; }).join("") +
          "<input type='color' data-calc='" + k + "' value='" + cfill(k) + "' title='Pick any colour'" + (canEdit() ? "" : " disabled") + "></span></label>";
      }).join("") + "<p class='cc-cch' id='cc-cch'>" + (canEdit() ? "Light colours read best. Saved for everyone." : "Only calendar editors can change these.") + "</p></div></div>" +
      dlHtml() + (canEdit() ? "<button type='button' class='btn cc-ib' data-act='reqm' title='Request month: send every post of the month on screen to Asset Requests' aria-label='Request month'>" + ico("send", 17) + "</button><button type='button' class='btn' data-act='newev'>New event</button><button type='button' class='btn pri' data-act='new'>New post</button>" : "") + "</div></div>" +
      (canEdit() ? "" : XPM.viewBar("You can browse the calendar and open posts, but not add, move or change them.")) +
      "<div class='cc-th2'><div class='cc-title' id='cc-ttl'></div></div><div id='cc-body'></div><div class='xs-lg cc-lgd' id='cc-lgd' aria-label='Legend'></div></div>";
  }
  var DRAG = false; /* posts can be dragged to another day (editors only, not in exports) */
  function render() {
    DRAG = canEdit();
    if (!$("#cc-body")) $("#main").innerHTML = frameHtml();
    [].forEach.call(document.querySelectorAll("[data-act=vm],[data-act=vw]"), function (b) { b.className = (b.getAttribute("data-act") === "vm") === (view === "month") ? "on" : ""; });
    [].forEach.call(document.querySelectorAll("[data-act=wkst]"), function (b) { var on = +b.getAttribute("data-k") === WEEK_START; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    [].forEach.call(document.querySelectorAll(".cc-sw[data-act=show]"), function (b) { var on = !!show[b.getAttribute("data-k")]; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    calUi();
    $("#cc-ttl").textContent = heading();
    $("#cc-body").innerHTML = view === "month" ? monthHtml() : weekHtml();
    $("#cc-lgd").innerHTML = show.legend ? legendHtml() : ""; $("#cc-lgd").hidden = !show.legend;
    fitFb();
  }
  function step(dir) { cur = view === "month" ? new Date(cur.getFullYear(), cur.getMonth() + dir, 1) : addDays(cur, 7 * dir); }
  function setView(v) { view = v; lset("xpm_cc_view", v); render(); }

  /* ---------- search: filters the calendar on screen and lists every match, any month ---------- */
  var Q = "", QT = null;
  function norm(t) { return String(t || "").toLowerCase(); }
  function qWords() { return norm(Q).split(/\s+/).filter(Boolean); }
  function qText(p) { return norm([p.title, p.caption, p.notes, (TYPES[p.type] || [])[0], CALS[calOf(p)] ? CALS[calOf(p)].join(" ") : "", stName(p), chOf(p).map(function (x) { return CHS[x.c]; }).join(" ")].join(" ")); }
  function qPost(p) { var t = qText(p); return qWords().every(function (w) { return t.indexOf(w) > -1; }); }
  function qEv(e) { var t = norm([e.title, e.notes, e.place].join(" ")); return qWords().every(function (w) { return t.indexOf(w) > -1; }); }
  function qList() {
    var ps = posts.filter(function (p) { return calOn[calOf(p)] && (show.held || stOf(p) !== "cancelled") && qPost(p); }).map(function (p) { return { k: "post", d: p.date, t: (p.time || ""), o: p }; });
    var es = events.filter(qEv).map(function (e) { return { k: "ev", d: e.date, t: "", o: e }; });
    var today = ymd(new Date());
    /* coming up first (soonest first), then the past (most recent first) */
    return ps.concat(es).sort(function (a, b) { var fa = a.d >= today, fb = b.d >= today; if (fa !== fb) return fa ? -1 : 1; return fa ? (a.d + a.t).localeCompare(b.d + b.t) : (b.d + b.t).localeCompare(a.d + a.t); });
  }
  function qDraw() {
    var r = $("#cc-qr"), x = $("#cc-qx"); if (!r) return;
    x.hidden = !Q;
    if (!Q) { r.hidden = true; r.innerHTML = ""; return; }
    var l = qList(), np = l.filter(function (i) { return i.k === "post"; }).length, ne = l.length - np;
    var h = "<div class='cc-qh'>" + (l.length ? np + (np === 1 ? " post" : " posts") + (ne ? ", " + ne + (ne === 1 ? " event" : " events") : "") : "No matches") + "</div>";
    if (!l.length) h += "<div class='cc-qe'>Nothing matches \u201c" + esc(Q) + "\u201d in the calendars shown.</div>";
    h += l.slice(0, 40).map(function (i) {
      var d = parse(i.d), o = i.o, cf = i.k === "post" ? cfill(calOf(o)) : "var(--line)";
      var sub = i.k === "post" ? CALS[calOf(o)][0] + " · " + (TYPES[o.type] || [""])[0] + (o.time ? " · " + fmtTime(o.time) : "") + " · " + stName(o) : "Event";
      return "<button type='button' class='cc-qi' role='option' data-act='qhit' data-k='" + i.k + "' data-id='" + esc(o.id) + "' data-day='" + i.d + "'><span class='qs' style='--cf:" + cf + "'></span><span class='qd'>" + MONTHS[d.getMonth()].slice(0, 3) + "<b>" + d.getDate() + "</b>" + (d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() : "") + "</span><span class='qt'><b>" + esc((i.k === "post" ? o.title || "Untitled post" : o.title || "Untitled event")) + "</b><small>" + esc(sub) + "</small></span></button>";
    }).join("") + (l.length > 40 ? "<div class='cc-qm'>Showing 40 of " + l.length + ". Add a word to narrow it down.</div>" : "");
    r.innerHTML = h; r.hidden = false;
  }
  function qSet(v) { Q = v.trim(); qDraw(); render(); }
  function qGo(k, id, day) {
    var r = $("#cc-qr"); if (r) r.hidden = true;
    cur = parse(day); render();
    var el = document.querySelector((k === "post" ? ".cc-chip[data-id='" : "[data-act=ev][data-id='") + id + "'], .cc-card[data-id='" + id + "']");
    if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.add("cc-hit"); setTimeout(function () { el.classList.remove("cc-hit"); }, 1800); }
    if (k === "post") openPost(id); else openEvent(id);
  }
  document.addEventListener("input", function (e) { if (e.target.id === "cc-q") { var v = e.target.value; clearTimeout(QT); QT = setTimeout(function () { qSet(v); }, 120); } });
  document.addEventListener("focusin", function (e) { if (e.target.id === "cc-q" && Q) qDraw(); });
  document.addEventListener("keydown", function (e) {
    if (e.target.id === "cc-q") {
      if (e.key === "Escape") { if (Q) { e.target.value = ""; qSet(""); } else e.target.blur(); }
      if (e.key === "ArrowDown") { var f = document.querySelector("#cc-qr .cc-qi"); if (f) { e.preventDefault(); f.focus(); } }
      if (e.key === "Enter") { var g = document.querySelector("#cc-qr .cc-qi"); if (g) g.click(); }
    } else if (e.target.closest && e.target.closest("#cc-qr")) {
      var it = [].slice.call(document.querySelectorAll("#cc-qr .cc-qi")), i = it.indexOf(e.target);
      if (e.key === "ArrowDown" && it[i + 1]) { e.preventDefault(); it[i + 1].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); (it[i - 1] || $("#cc-q")).focus(); }
      if (e.key === "Escape") $("#cc-q").focus();
    }
    if (e.key === "Escape") dayPopClose();
  });
  document.addEventListener("click", function (e) {
    if (e.target.id === "cc-qx") { var q = $("#cc-q"); q.value = ""; qSet(""); q.focus(); return; }
    if (!e.target.closest || !e.target.closest("#cc-qw")) { var r = $("#cc-qr"); if (r) r.hidden = true; }
    if (DPOP && (!e.target.closest || (!e.target.closest(".cc-dpop") && !e.target.closest(".cc-more")))) dayPopClose();
  });

  /* ---------- +N more: every post of that day in a popup over the day; it closes when the pointer leaves it ---------- */
  var DPOP = null;
  function dayPopClose() { if (!DPOP) return; clearTimeout(DPOP.t); DPOP.el.remove(); DPOP = null; }
  function dayPop(btn) {
    dayPopClose();
    var day = btn.getAttribute("data-day"), cell = btn.closest(".cc-dp") || btn, d = parse(day), ps = onDay(day);
    var el = document.createElement("div"); el.className = "cc-dpop"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Posts on " + longDate(day));
    el.innerHTML = "<div class='cc-dph'><b>" + d.getDate() + "</b>" + DOW[d.getDay()] + ", " + MONTHS[d.getMonth()] + " · " + ps.length + " posts</div>" + ps.map(chip).join("");
    $("#main").appendChild(el);
    var r = cell.getBoundingClientRect(), w = Math.max(r.width + 40, 230);
    el.style.width = w + "px";
    var left = Math.max(8, Math.min(r.left - 20, innerWidth - w - 8)), top = Math.max(8, r.top - 36);
    if (top + el.offsetHeight > innerHeight - 8) top = Math.max(8, innerHeight - el.offsetHeight - 8);
    el.style.left = left + "px"; el.style.top = top + "px";
    DPOP = { el: el, day: day, btn: btn, t: null };
    function stay() { if (DPOP) clearTimeout(DPOP.t); }
    function leave() { if (DPOP) { clearTimeout(DPOP.t); DPOP.t = setTimeout(dayPopClose, 220); } }
    el.addEventListener("mouseenter", stay); el.addEventListener("mouseleave", leave);
    btn.addEventListener("mouseleave", leave); btn.addEventListener("mouseenter", stay);
    el.addEventListener("click", function (e) { if (e.target.closest("[data-act=post]")) setTimeout(dayPopClose, 0); });
  }
  addEventListener("scroll", function () { dayPopClose(); }, true);
  /* hovering the link opens it too (mouse only; a tap or a click opens it as well) */
  document.addEventListener("mouseover", function (e) { var b = e.target.closest && e.target.closest(".cc-more"); if (b && (!DPOP || DPOP.day !== b.getAttribute("data-day"))) dayPop(b); });

  $("#main").addEventListener("click", function (e) {
    var el = e.target.closest("[data-act]"); if (!el) return;
    var a = el.getAttribute("data-act");
    if (a === "prev") { step(-1); render(); }
    else if (a === "next") { step(1); render(); }
    else if (a === "today") { cur = new Date(); cur.setHours(0, 0, 0, 0); render(); }
    else if (a === "vm") setView("month");
    else if (a === "vw") setView("week");
    else if (a === "new" && canEdit()) openForm(null, ymd(view === "week" ? weekStart(cur) : new Date()));
    else if (a === "day" && canEdit()) openForm(null, el.getAttribute("data-day"));
    else if (a === "more") { if (DPOP && DPOP.day === el.getAttribute("data-day")) dayPopClose(); else dayPop(el); }
    else if (a === "areq") { var rp = byId(el.getAttribute("data-id")); if (rp && canEdit()) requestPosts([rp], rp.title || "Untitled post"); }
    else if (a === "post") openPost(el.getAttribute("data-id"));
    else if (a === "ev") openEvent(el.getAttribute("data-id"));
    else if (a === "hol") openHoliday(el.getAttribute("data-day"));
    else if (a === "cfg") toggleCfg();
    else if (a === "cals") toggleCfg(undefined, "#cc-calw");
    else if (a === "calon") { var ck = el.getAttribute("data-k"), on2 = CALK.filter(function (k) { return calOn[k]; }); if (calOn[ck] && on2.length === 1) return; calOn[ck] = calOn[ck] ? 0 : 1; lset("xpm_cc_cals", calOn); render(); }
    else if (a === "calc" && canEdit()) setCalCol(el.getAttribute("data-k"), el.getAttribute("data-c"));
    else if (a === "reqm" && canEdit()) requestMonth();
    else if (a === "newev" && canEdit()) openEventForm(null, ymd(view === "week" ? weekStart(cur) : new Date()));
    else if (a === "wkst") { WEEK_START = +el.getAttribute("data-k") ? 1 : 0; try { localStorage.setItem("xpm_cc_wk", String(WEEK_START)); } catch (x) {} render(); }
    else if (a === "show") { var k = el.getAttribute("data-k"); show[k] = show[k] ? 0 : 1; lset("xpm_cc_show", show); render(); }
    else if (a === "dl") toggleDl();
    else if (a === "js") toggleJs();
    else if (a === "jx") { closeDl(); exportMonth(); }
    else if (a === "ji" && canEdit()) { closeDl(); $("#cc-jsf").click(); }
    else if (a === "jc" && canEdit()) { closeDl(); clearMonth(); }
    else if (a === "qhit") { qGo(el.getAttribute("data-k"), el.getAttribute("data-id"), el.getAttribute("data-day")); }
    else if (a === "xp") { closeDl(); exportAs(el.getAttribute("data-fmt")); }
  });
  $("#main").addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && canEdit() && e.target.getAttribute && e.target.getAttribute("data-act") === "day" && e.target.tagName === "DIV") { e.preventDefault(); openForm(null, e.target.getAttribute("data-day")); }
  });

  /* ---------- post dialog ---------- */
  var modal = document.createElement("div"); modal.id = "cc-modal"; document.body.appendChild(modal);
  modal.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest(".cc-yt"); if (a && ytPlay(a)) e.preventDefault(); });
  function openModal(html, cls) { modal.innerHTML = "<div class='cc-back' data-m='close'></div><div class='cc-dlg" + (cls ? " " + cls : "") + "' role='dialog' aria-modal='true'>" + html + "</div>"; modal.className = "on"; document.body.style.overflow = "hidden"; var f = modal.querySelector("input[type=text],.cc-x"); if (f) f.focus(); }
  function closeModal() { discardUploads(); modal.className = ""; modal.innerHTML = ""; document.body.style.overflow = ""; editing = null; editingEv = null; fromEv = null; }
  addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.className === "on") closeModal(); });

  /* the details of a post: used by the dialog here and, read-only, by the HTML export (x = true) */
  function postBody(p, x) {
    var ty = TYPES[p.type], when = longDate(p.date) + (p.time ? " at " + fmtTime(p.time) : ""), hasRef = refsOf(p.ref).length > 0, st = stOf(p);
    var chs = chOf(p).map(function (x) { var feed = (p.channels || []).indexOf(x.c) > -1; return "<span class='cc-badge'>" + brand(x.c, 14) + CHS[x.c] + (x.story ? (feed ? " &amp; Story" : " Story") : "") + "</span>"; }).join("") || "<span class='cc-badge'>No channel set</span>";
    var ck = calOf(p), soc = /^https?:\/\//i.test(p.social || "") ? p.social : "";
    return "<div class='cc-mh'><div><div class='cc-row' style='margin-bottom:8px'><span class='cc-badge ty t-" + p.type + "'>" + ico(p.type, 14) + " " + ty[0] + "</span><span class='cc-badge cc-calbd' style='--cf:" + cfill(ck) + "'>" + esc(calName(ck)) + "</span></div><h2>" + esc(p.title || "Untitled post") + "</h2></div><button type='button' class='cc-x' data-" + (x ? "x" : "m") + "='close' aria-label='Close'>×</button></div><div class='cc-mb'>" +
      "<div class='cc-f'><span class='lb'>Status</span>" + (x || !canEdit() ? "<div class='cc-row'>" + stChip(stName(p)) + "</div>" : segHtml(stName(p))) + "</div>" +
      "<div class='cc-f'><span class='lb'>Scheduled to post</span><div class='v'>" + esc(when) + (p.time ? "" : " (no time set)") + "</div></div>" +
      "<div class='cc-f'><span class='lb'>Channels</span><div class='cc-row'>" + chs + "</div></div>" +
      "<div class='cc-f'><span class='lb'>Reference " + (p.type === "video" ? "video" : p.type === "carousel" ? "slides" : "image") + "</span>" +
      (hasRef ? embedAll(p) : "<div class='cc-none'>No reference yet. Follow the instructions below.</div>") + "</div>" +
      (/^https?:\/\//i.test(p.cover || "") ? "<div class='cc-f'><span class='lb'>Cover image</span>" + embed(p.cover) + "</div>" : "") +
      (soc ? "<div class='cc-f'><span class='lb'>Social media post</span><div class='v'><a href='" + esc(soc) + "' target='_blank' rel='noopener'>" + esc(platform(soc) ? "Open on " + platform(soc) : /linkedin\.com/i.test(soc) ? "Open on LinkedIn" : soc) + " ↗</a></div>" + (platform(soc) && platform(soc) !== "Google Drive" ? embed(soc) : "") + "</div>" : "") +
      "<div class='cc-f'><span class='lb'>Caption</span>" + (p.caption ? "<div class='v'>" + esc(p.caption) + "</div><div><button type='button' class='btn' " + (x ? "data-copy='1'" : "data-m='copy'") + ">Copy caption</button></div>" : "<div class='cc-empty' style='padding:0'>No caption yet</div>") + "</div>" +
      (p.notes || !hasRef ? "<div class='cc-f cc-ins'><span class='lb'>" + (hasRef ? "Notes" : "Instructions") + "</span>" + (p.notes ? "<div class='v'>" + esc(p.notes) + "</div>" : "<div class='cc-empty' style='padding:0'>No instructions added yet." + (x ? "" : " Edit the post to add them.") + "</div>") + "</div>" : "") +
      "</div>";
  }
  function openPost(id) {
    var p = byId(id); if (!p) return;
    editing = p;
    var h = postBody(p) + "<div class='cc-mf'>" + (canEdit() ? "<button type='button' class='btn dng sp' data-m='del'>Delete</button><button type='button' class='btn' data-m='to-ev' title='Turn this post into an event'>Make it an event</button><button type='button' class='btn cc-rq' data-m='req' title='Send this post to Asset Requests'>" + ico("send", 15) + "Request asset</button><button type='button' class='btn' data-m='close'>Close</button><button type='button' class='btn pri' data-m='edit'>Edit post</button>" : "<button type='button' class='btn' data-m='close'>Close</button>") + "</div>";
    openModal(h);
    var f = modal.querySelector(".cc-mb .cc-f");
    if (f) { f.insertAdjacentHTML("afterend", "<div class='cc-f cc-arl'><span class='lb'>Asset request</span><div id='cc-arv'></div><div id='cc-arpk' hidden></div></div>"); arShow(p); }
  }

  /* a status as the sheet colours it */
  function stCol(n) { return AR_COL[String(n || "").trim().toLowerCase()] || "#e3e3e3"; }
  function onCol(c) { var v = parseInt(c.slice(1), 16); return (0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) > 150 ? "#1d2a33" : "#fff"; }
  function stChip(n) { var c = stCol(n); return "<span class='cc-stc' style='--sc:" + c + ";--so:" + onCol(c) + "'>" + ico(arGroup(n), 13) + esc(n) + "</span>"; }
  function segHtml(cur) { return "<div class='cc-sts' role='group' aria-label='Status'>" + stList().map(function (n) { var c = stCol(n), on = n === cur; return "<button type='button' class='" + (on ? "on" : "") + "' style='--sc:" + c + ";--so:" + onCol(c) + "' data-m='st' data-st='" + esc(n) + "' aria-pressed='" + on + "'><i></i>" + esc(n) + "</button>"; }).join("") + "</div>"; }
  /* picking a status asks first: move the linked asset request too? and, once the asset is done, where is the output? */
  function setPostStatus(btn) { var p = editing, st = btn.getAttribute("data-st"); if (!p || stName(p) === st || !canEdit()) return; statusPrompt(p, st, false); }
  function driveFile(u) { /* a Google Drive file (not a folder) link → its file ID */
    u = String(u || ""); if (/\/folders\//.test(u)) return "";
    var m = /(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?(?:[^#]*&)?id=)([\w-]{10,})/.exec(u); return m ? m[1] : "";
  }
  function needsOut(n) { var g = arGroup(n); return g === "ready" || g === "posted"; }
  function statusPrompt(p, st, saved) {
    var dlg = modal.querySelector(".cc-dlg"); if (!dlg) return;
    var old = dlg.querySelector(".cc-pop"); if (old) old.remove();
    var pop = document.createElement("div"); pop.className = "cc-pop"; dlg.appendChild(pop);
    function draw(x, err) {
      var linked = x && !x.archived, out = String((x && x.output) || "").split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); })[0] || "";
      pop.innerHTML = "<div class='cc-popc' role='dialog' aria-modal='true' aria-label='Change status'><h3>" + (saved ? "Status changed to " : "Change status to ") + stChip(st) + "</h3>" +
        (x === undefined ? "<p class='cc-hint'>Checking the Asset Requests sheet…</p>" :
          linked ? "<p class='cc-hint' style='margin:0'>Its asset request, “" + esc(x.deliverables || "Untitled request") + "”, moves to “" + esc(st) + "” in Asset Requests too (it's " + esc(x.status || "not set") + " there now).</p>"
          : "<p class='cc-hint' style='margin:0'>" + (x && x.archived ? "Its asset request is archived, so only the calendar changes." : "This post isn't linked to an asset request, so only the calendar changes.") + "</p>") +
        (needsOut(st) && x !== undefined ? "<div class='cc-f'><label for='pq-out'>Output link</label><input type='text' id='pq-out' value='" + esc(out) + "' placeholder='Link to the finished image or video'><span class='cc-hint'>A Google Drive <b>file</b> link (not a folder) also becomes this post's preview.</span></div>" : "") +
        (arGroup(st) === "posted" && x !== undefined ? "<div class='cc-f'><label for='pq-soc'>Social media link <span class='cc-opt'>(optional)</span></label><input type='text' id='pq-soc' value='" + esc(p.social || "") + "' placeholder='Link to the published post'></div>" : "") +
        "<div class='cc-err' role='alert'>" + esc(err || "") + "</div><div class='cc-mf'><button type='button' class='btn' data-pq='no'>" + (saved ? "Done" : "Cancel") + "</button>" + (x === undefined ? "" : "<button type='button' class='btn pri' data-pq='ok'>" + (saved ? "Save" : "Change status") + "</button>") + "</div></div>";
      var f = pop.querySelector("#pq-out") || pop.querySelector("[data-pq=ok]"); if (f) f.focus();
      pop.onclick = function (e) {
        var b = e.target.closest("[data-pq]"); if (!b) return;
        if (b.getAttribute("data-pq") === "no") { pop.remove(); return; }
        var ar = linked; /* calendar and Asset Requests keep one status */
        var o = pop.querySelector("#pq-out"), nout = o ? o.value.trim() : "";
        if (nout && !/^https?:\/\//i.test(nout)) { draw(x, "The output link must start with http:// or https://"); return; }
        var so = pop.querySelector("#pq-soc"), nsoc = so ? so.value.trim() : p.social || "";
        if (nsoc && !/^https?:\/\//i.test(nsoc)) { draw(x, "The social media link must start with http:// or https://"); return; }
        var fid = driveFile(nout), q = Object.assign({}, p, { status: st, social: nsoc }); if (fid) q.cover = "https://drive.google.com/uc?export=view&id=" + fid;
        [].forEach.call(pop.querySelectorAll("button"), function (y) { y.disabled = true; }); b.textContent = "Saving…";
        var step = saved && !fid && nsoc === (p.social || "") ? Promise.resolve() : apiPost({ action: "calendar_save", post: q }).then(function (r) {
          if (!r.ok) throw new Error(r.error || "Unknown error");
          var i = posts.indexOf(byId(p.id)); if (i > -1) posts[i] = q; else posts.push(q); lset("xpm_cc_posts", posts);
        });
        step.then(function () {
          var f2 = {}; if (ar) f2.status = st; if (linked && nout && nout !== out) f2.output = nout;
          if (!Object.keys(f2).length) return;
          return arPost({ action: "update", id: p.id, fields: f2 }).then(function () { ARL[p.id] = Object.assign({}, x, f2); if (ARX && ARX[p.id] && f2.status) ARX[p.id].s = f2.status; });
        }).then(function () {
          setStatus("");
          render(); if (modal.className === "on") openPost(p.id);
        }).catch(function (e2) { draw(x, "Couldn't save: " + e2.message); });
      };
    }
    if (ARL.hasOwnProperty(p.id) || !arUrl()) draw(arUrl() ? ARL[p.id] : null);
    else { draw(undefined); arPost({ action: "lookup", ids: [p.id] }).then(function (r) { ARL[p.id] = (r.rows || {})[p.id] || null; draw(ARL[p.id]); }).catch(function () { draw(null); }); }
  }
  var fromEv = null; /* the event a new post is being made from: deleted once the post saves */
  function openForm(p, date, pre) {
    editing = p; fromEv = pre && pre.ev || null;
    var vis = CALK.filter(function (k) { return calOn[k]; });
    var v = p || { date: date || ymd(new Date()), time: "09:00", title: "", type: "image", channels: ["facebook"], ref: "", cover: "", caption: "", notes: "", status: stList()[0], cal: vis.length === 1 ? vis[0] : "pax", social: "" };
    if (!p && pre) { v.title = pre.title || ""; v.notes = pre.notes || ""; }
    var calSeg = "<div class='cc-row cc-calsel' role='radiogroup' aria-label='Calendar'>" + CALK.map(function (k) { return "<label class='cc-chk cc-calc' style='--cf:" + cfill(k) + "'><input type='radio' name='cal' value='" + k + "'" + (calOf(v) === k ? " checked" : "") + "><b>" + CALS[k][0] + "</b> " + CALS[k][1] + "</label>"; }).join("") + "</div>";
    var stOpts = stList().map(function (n) { return "<option" + (stName(v) === n ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
    var opts = Object.keys(TYPES).map(function (k) { return "<option value='" + k + "'" + (v.type === k ? " selected" : "") + ">" + TYPES[k][0] + "</option>"; }).join("");
    var chk = Object.keys(CHS).map(function (k) { return "<label class='cc-chk'><input type='checkbox' name='ch' value='" + k + "'" + ((v.channels || []).indexOf(k) > -1 ? " checked" : "") + "> " + brand(k, 15) + CHS[k] + "</label>"; }).join("") +
      "<label class='cc-chk cc-story'><input type='checkbox' id='f-story'" + (storiesOf(v).length ? " checked" : "") + "> Also post as a story</label>" +
      "<span class='cc-stw' id='f-stw'" + (storiesOf(v).length ? "" : " hidden") + ">" + STCH.map(function (c) { return "<label class='cc-chk cc-ring'><input type='checkbox' name='st' value='" + c + "'" + (!storiesOf(v).length || storiesOf(v).indexOf(c) > -1 ? " checked" : "") + "><span class='cc-dot ring " + c + "'></span>" + CHS[c] + " story</label>"; }).join("") + "</span>";
    var h = "<div class='cc-mh'><h2>" + (p ? "Edit post" : "New post") + "</h2><button type='button' class='cc-x' data-m='close' aria-label='Close'>×</button></div><div class='cc-mb cc-fg'><div class='cc-fc'>" +
      "<div class='cc-f'><span class='lb'>Calendar</span>" + calSeg + "</div>" +
      "<div class='cc-f'><label for='f-title'>Title</label><input type='text' id='f-title' value='" + esc(v.title) + "' placeholder='What is this post about?'></div>" +
      "<div class='cc-2'><div class='cc-f'><label for='f-date'>Date to post</label><input type='date' id='f-date' value='" + esc(v.date) + "'></div><div class='cc-f'><label for='f-time'>Time to post</label><input type='time' id='f-time' value='" + esc(v.time) + "'></div></div>" +
      "<div class='cc-2'><div class='cc-f'><label for='f-type'>Type</label><select id='f-type'>" + opts + "</select></div><div class='cc-f'><label for='f-status'>Status</label><select id='f-status'>" + stOpts + "</select></div></div>" +
      "<div class='cc-f'><span class='lb'>Channels</span><div class='cc-row'>" + chk + "</div></div>" +
      "<div class='cc-f'><label for='f-ref'>Reference link</label><textarea id='f-ref' class='sm' placeholder='YouTube, TikTok, Instagram, Facebook (photo, post, video or reel), Google Drive, or a direct image or video URL'>" + esc(v.ref) + "</textarea><div class='cc-row'><button type='button' class='btn' data-m='up-ref'>Upload image</button><span class='cc-hint' id='f-up-ref'>Saved to the shared Drive folder. Pick several for a carousel.</span></div><input type='file' id='f-file-ref' class='cc-file' accept='image/*' multiple hidden><div class='cc-refs' id='f-refs'></div><span class='cc-hint'>Paste one link per line (one per slide for a carousel). Remove any of them with ×.</span></div>" +
      "<div class='cc-f' id='f-covw' style='display:none'><label for='f-cover'>Cover image (optional)</label><input type='text' id='f-cover' value='" + esc(v.cover) + "' placeholder='Image link, or upload one'><div class='cc-row'><button type='button' class='btn' data-m='up-cover'>Upload cover</button><span class='cc-hint' id='f-up-cover'>Used as the thumbnail for this post in the calendar.</span></div><input type='file' id='f-file-cover' class='cc-file' accept='image/*' hidden><div class='cc-pv' id='f-cov-pv'></div></div>" +
      "</div><div class='cc-fc cc-fr'>" +
      "<div class='cc-f cc-grow'><label for='f-notes'>Notes or instructions</label><textarea id='f-notes' placeholder='Shot list, look and feel, what to avoid…'>" + esc(v.notes) + "</textarea></div>" +
      "<div class='cc-f cc-grow'><label for='f-cap'>Caption</label><textarea id='f-cap'>" + esc(v.caption) + "</textarea></div>" +
      "<div class='cc-f'><label for='f-social'>Social media link</label><input type='text' id='f-social' value='" + esc(v.social || "") + "' placeholder='Link to the published post (optional)'></div>" +
      (p ? "" : "<div class='cc-f' id='f-arw'><span class='lb'>Asset request</span><select id='f-ar'><option value=''>Start a new request when it's requested</option></select><span class='cc-hint' id='f-arh'>Or connect this post to a request already in the sheet.</span></div>") +
      "</div><div class='cc-err' id='f-err' role='alert'></div></div>" +
      "<div class='cc-mf'>" + (p ? "<button type='button' class='btn dng sp' data-m='del'>Delete</button>" : "") + "<button type='button' class='btn' data-m='" + (p ? "back" : "close") + "'>Cancel</button><button type='button' class='btn pri' data-m='save'>Save post</button></div>";
    upNew = []; openModal(h, "cc-wide"); fbVis(); covPv(); refList();
    if (!p) arCandsInto($("#f-ar"), $("#f-arh"));
  }
  /* ---------- references in the form: one row per link or uploaded image, each with × to remove it ---------- */
  var upNew = []; /* Drive files uploaded while this form is open */
  function upId(u) { var m = /drive\.google\.com\/uc\?export=view&id=([\w-]+)/.exec(u || ""); return m ? m[1] : ""; }
  function host(u) { var m = /^https?:\/\/(?:www\.)?([^\/?#]+)/i.exec(u); return m ? m[1] : u; }
  function refList() {
    var el = modal.querySelector("#f-refs"), ta = modal.querySelector("#f-ref"); if (!el || !ta) return;
    var rs = refsOf(ta.value), ty = (modal.querySelector("#f-type") || {}).value || "image";
    el.innerHTML = rs.map(function (u, i) {
      var ok = /^https?:\/\//i.test(u), t = ok ? thumbSrc(u) : null, up = !!upId(u);
      var th = t && t.k === "img" ? "<img src='" + esc(t.s) + "' alt='' referrerpolicy='no-referrer' onerror=\"this.replaceWith(document.createTextNode(''))\">" : "";
      return "<div class='cc-ref" + (ok ? "" : " bad") + "'><span class='th'>" + ico(ty === "video" ? "video" : "image", 18) + th + "</span><span class='nm'><b>" + (rs.length > 1 ? (ty === "carousel" ? "Slide " : "Reference ") + (i + 1) + " · " : "") + esc(!ok ? "Not a link" : up ? "Uploaded image" : platform(u) || host(u)) + "</b>" +
        (ok ? "<a href='" + esc(u) + "' target='_blank' rel='noopener noreferrer'>" + esc(u) + "</a>" : "<small>Links must start with http:// or https://</small>") + "</span>" +
        "<button type='button' class='cc-rx' data-m='ref-rm' data-i='" + i + "' aria-label='Remove this reference' title='Remove" + (up ? " (moved to Drive trash when you save)" : "") + "'>×</button></div>";
    }).join("");
  }
  function refRemove(i) {
    var ta = modal.querySelector("#f-ref"), rs = refsOf(ta.value); rs.splice(i, 1);
    ta.value = rs.join("\n"); refList(); fbVis();
  }
  /* uploaded images no post uses any more go to the Drive trash (Apps Script only trashes files in the upload folder) */
  function trashUnused(ids, keepId) {
    var used = {}; posts.forEach(function (p) { if (p.id === keepId) return; refsOf(p.ref).concat([p.cover || ""]).forEach(function (u) { var d = upId(u); if (d) used[d] = 1; }); });
    ids = ids.filter(function (d, i) { return d && !used[d] && ids.indexOf(d) === i; });
    if (ids.length) apiPost({ action: "calendar_trash", ids: ids }).then(null, function () {});
    return ids.length;
  }
  function idsOf(p) { return p ? refsOf(p.ref).concat([p.cover || ""]).map(upId).filter(Boolean) : []; }
  function discardUploads() { if (upNew.length) { var l = upNew; upNew = []; trashUnused(l.filter(function (d) { return idsOf(editing).indexOf(d) < 0; }), null); } }

  /* Facebook, Instagram and TikTok links get an optional cover image (used as the thumbnail): shown for those references, or when a cover is already set */
  function fbVis() {
    var w = modal.querySelector("#f-covw"), r = modal.querySelector("#f-ref"), c = modal.querySelector("#f-cover"); if (!w || !r) return;
    w.style.display = /facebook\.com|fb\.watch|instagram\.com|tiktok\.com/i.test(r.value) || (c && c.value.trim()) ? "" : "none";
  }
  function covPv() {
    var c = modal.querySelector("#f-cover"), el = modal.querySelector("#f-cov-pv"); if (!c || !el) return;
    var u = c.value.trim(), t = /^https?:\/\//i.test(u) ? (thumbSrc(u) || { k: "img", s: u }) : null;
    el.innerHTML = t && t.k === "img" ? "<img src='" + esc(t.s) + "' alt='Cover preview' referrerpolicy='no-referrer'>" : "";
  }
  modal.addEventListener("input", function (e) { var id = e.target && e.target.id; if (id === "f-ref" || id === "f-cover") { fbVis(); if (id === "f-cover") covPv(); if (id === "f-ref") refList(); } });
  modal.addEventListener("change", function (e) {
    var t = e.target; if (!t) return;
    if (t.id === "f-type") refList();
    if (t.id === "f-story") { var w = modal.querySelector("#f-stw"); w.hidden = !t.checked; if (t.checked) [].forEach.call(w.querySelectorAll("input"), function (i) { i.checked = true; }); }
    if (t.name === "st" && !modal.querySelector("input[name=st]:checked")) { modal.querySelector("#f-story").checked = false; modal.querySelector("#f-stw").hidden = true; }
  });

  /* ---------- content target ---------- */
  function curYm() { return ymd(cur).slice(0, 7); }
  function ymLabel(ym) { var a = ym.split("-"); return MONTHS[+a[1] - 1] + " " + a[0]; }
  function tgtFor(ym) {
    if (CT[ym]) return { t: CT[ym], from: ym };
    var ks = Object.keys(CT).filter(function (k) { return k < ym; }).sort();
    return ks.length ? { t: CT[ks[ks.length - 1]], from: ks[ks.length - 1] } : { t: null, from: null };
  }
  function monthPosts(ym) { return posts.filter(function (p) { return String(p.date || "").slice(0, 7) === ym; }); }
  function goalHtml() {
    var ym = curYm(), g = tgtFor(ym).t, ps = monthPosts(ym);
    if (!g || !g.total) return "<button type='button' class='cc-goal none' data-act='cfg'>" + ico("gear", 13) + "Set a content target for " + MONTHS[+ym.slice(5) - 1] + "</button>";
    var pct = ps.length / g.total * 100, chs = Object.keys(CHS).filter(function (c) { return g[c]; }).map(function (c) { return CHS[c] + " " + ps.filter(function (p) { return (p.channels || []).indexOf(c) > -1; }).length + "/" + g[c]; });
    return "<button type='button' class='cc-goal" + (pct >= 100 ? " ok" : "") + "' data-act='cfg' title='Content target for " + ymLabel(ym) + ". Click to change.'><span>" + ps.length + " / " + g.total + " posts</span><span class='gb'><i style='width:" + Math.min(100, pct) + "%'></i></span><small>" + Math.round(pct) + "%" + (chs.length ? " · " + chs.join(" · ") : "") + "</small></button>";
  }
  function openCfg() {
    var ym = curYm(), tf = tgtFor(ym), g = tf.t || {};
    function inp(id, lb, v) { return "<div class='cc-f'><label for='" + id + "'>" + lb + "</label><input type='number' min='0' step='1' inputmode='numeric' id='" + id + "' value='" + (v ? v : "") + "' placeholder='No target'></div>"; }
    var h = "<div class='cc-mh'><div><h2>Content target</h2><div class='cc-hint' style='margin-top:4px'>" + ymLabel(ym) + "</div></div><button type='button' class='cc-x' data-m='close' aria-label='Close'>×</button></div><div class='cc-mb'>" +
      (tf.from && tf.from !== ym ? "<div class='cc-none'>Nothing saved for " + ymLabel(ym) + " yet, so " + ymLabel(tf.from) + "'s target is shown. Saving keeps it for " + ymLabel(ym) + ".</div>" : "") +
      inp("t-total", "Posts this month (all channels)", g.total) +
      "<div class='cc-f'><span class='lb'>By channel (optional)</span><div class='cc-tgt'>" + Object.keys(CHS).map(function (c) { return inp("t-" + c, CHS[c], g[c]); }).join("") + "</div><span class='cc-hint'>A post on two channels counts toward both.</span></div>" +
      "<p class='cc-hint' style='margin:0'>Counts every post scheduled in the month. The Targets page shows it as \"Content output vs calendar\". Months without their own target use the last one set.</p>" +
      "<div class='cc-err' id='t-err' role='alert'></div></div><div class='cc-mf'>" + (CT[ym] ? "<button type='button' class='btn dng sp' data-m='cfg-clear'>Clear " + MONTHS[+ym.slice(5) - 1] + "</button>" : "") + "<button type='button' class='btn' data-m='close'>Cancel</button><button type='button' class='btn pri' data-m='cfg-save'>Save target</button></div>";
    openModal(h);
    var f = modal.querySelector("#t-total"); if (f) f.focus();
  }
  function saveCfg() {
    var ym = curYm(), o = {}, any = false;
    ["total"].concat(Object.keys(CHS)).forEach(function (k) { var v = modal.querySelector("#t-" + k).value.trim(); if (v !== "" && +v > 0) { o[k] = Math.round(+v); any = true; } });
    if (any && !o.total) { modal.querySelector("#t-err").textContent = "Add the total number of posts for the month."; return; }
    if (any) CT[ym] = o; else delete CT[ym];
    lset("xpm_cc_target", CT); closeModal(); render();
  }

  /* ---------- events and holidays ---------- */
  function evWhen(e) {
    var a = longDate(e.date), n = span(e);
    return (n ? a + " to " + longDate(e.end) + " (" + (n + 1) + " days)" : a) + (e.yearly ? " · repeats every year" : "");
  }
  function eventBody(e, x) {
    return "<div class='cc-mh'><div><div class='cc-row' style='margin-bottom:8px'><span class='cc-badge ev'>Event</span></div><h2>" + esc(e.title || "Untitled event") + "</h2></div><button type='button' class='cc-x' data-" + (x ? "x" : "m") + "='close' aria-label='Close'>×</button></div><div class='cc-mb'>" +
      "<div class='cc-f'><span class='lb'>When</span><div class='v'>" + esc(evWhen(e)) + "</div></div>" +
      "<div class='cc-f'><span class='lb'>Notes</span>" + (e.notes ? "<div class='v'>" + esc(e.notes) + "</div>" : "<div class='cc-empty' style='padding:0'>No notes</div>") + "</div>" +
      "<p class='cc-hint' style='margin:0'>Events are dates to plan around. They are not posts, so they are not published anywhere.</p></div>";
  }
  function openEvent(id) {
    var e = evById(id); if (!e) return;
    editingEv = e;
    var h = eventBody(e) + "<div class='cc-mf'>" + (canEdit() ? "<button type='button' class='btn dng sp' data-m='ev-del'>Delete</button><button type='button' class='btn' data-m='to-post' title='Turn this event into a post'>Make it a post</button><button type='button' class='btn' data-m='close'>Close</button><button type='button' class='btn pri' data-m='ev-edit'>Edit event</button>" : "<button type='button' class='btn' data-m='close'>Close</button>") + "</div>";
    openModal(h);
  }
  function openEventForm(e, date) {
    editingEv = e;
    var v = e || { date: date || ymd(new Date()), end: "", title: "", yearly: false, notes: "" };
    var h = "<div class='cc-mh'><h2>" + (e ? "Edit event" : "New event") + "</h2><button type='button' class='cc-x' data-m='close' aria-label='Close'>×</button></div><div class='cc-mb'>" +
      "<div class='cc-f'><label for='e-title'>Title</label><input type='text' id='e-title' value='" + esc(v.title) + "' placeholder='e.g. Xpress app 2.0 launch, Company anniversary'></div>" +
      "<div class='cc-2'><div class='cc-f'><label for='e-date'>Date</label><input type='date' id='e-date' value='" + esc(v.date) + "'></div><div class='cc-f'><label for='e-end'>End date (optional)</label><input type='date' id='e-end' value='" + esc(v.end || "") + "'></div></div>" +
      "<div class='cc-row'><label class='cc-chk'><input type='checkbox' id='e-yearly'" + (v.yearly ? " checked" : "") + "> Repeats every year</label></div>" +
      "<div class='cc-f'><label for='e-notes'>Notes</label><textarea id='e-notes' placeholder='What it is, who owns it, content to prepare…'>" + esc(v.notes) + "</textarea></div>" +
      "<div class='cc-err' id='e-err' role='alert'></div></div>" +
      "<div class='cc-mf'>" + (e ? "<button type='button' class='btn dng sp' data-m='ev-del'>Delete</button>" : "") + "<button type='button' class='btn' data-m='" + (e ? "ev-back" : "close") + "'>Cancel</button><button type='button' class='btn pri' data-m='ev-save'>Save event</button></div>";
    openModal(h);
  }

  function evFail(m) { return /unknown action/i.test(m) ? "The Apps Script doesn't know about events yet. Redeploy Code.gs as a new version." : m; }
  function saveEvent(btn) {
    var err = modal.querySelector("#e-err"), date = val("#e-date"), end = val("#e-end");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err.textContent = "Pick the date of the event."; return; }
    if (end && end < date) { err.textContent = "The end date is before the start date."; return; }
    var e = { id: editingEv ? editingEv.id : "e" + newId().slice(1), date: date, end: end > date ? end : "", title: val("#e-title").trim() || "Untitled event", yearly: modal.querySelector("#e-yearly").checked, notes: val("#e-notes") };
    err.textContent = ""; btn.disabled = true; btn.textContent = "Saving…";
    apiPost({ action: "event_save", event: e }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      var i = events.indexOf(evById(e.id)); if (i > -1) events[i] = e; else events.push(e);
      lset("xpm_cc_events", events); cur = parse(e.date) || cur;
      if (!show.events) { show.events = 1; lset("xpm_cc_show", show); }
      setStatus("");
      closeModal(); render();
    }).catch(function (x) { err.textContent = "Couldn't save to the Google Sheet: " + evFail(x.message); btn.disabled = false; btn.textContent = "Save event"; });
  }
  function delEvent(btn) {
    if (!editingEv || !confirm("Delete the event \"" + (editingEv.title || "Untitled event") + "\"? This removes its row from the Events tab.")) return;
    var id = editingEv.id; btn.disabled = true; btn.textContent = "Deleting…";
    apiPost({ action: "event_delete", id: id }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      events = events.filter(function (e) { return e.id !== id; }); lset("xpm_cc_events", events);
      setStatus("");
      closeModal(); render();
    }).catch(function (x) { btn.disabled = false; btn.textContent = "Delete"; alert("Couldn't delete: " + evFail(x.message)); });
  }
  /* a post becomes an event: same date, title and text; channels, references and status are dropped */
  function postToEvent(btn) {
    var p = editing; if (!p) return;
    if (!confirm("Make \"" + (p.title || "Untitled post") + "\" an event?\n\nThe event keeps the date, title, caption and notes. The post itself, with its channels, references and status, is removed from the Calendar tab.")) return;
    var txt = [p.caption, p.notes].filter(function (z) { return z && String(z).trim(); }).join("\n\n");
    var e = { id: "e" + newId().slice(1), date: p.date, end: "", title: p.title || "Untitled event", yearly: false, notes: txt };
    btn.disabled = true; btn.textContent = "Converting…";
    apiPost({ action: "event_save", event: e }).then(function (r) {
      if (!r.ok) throw new Error(evFail(r.error || "Unknown error"));
      events.push(e); lset("xpm_cc_events", events);
      if (!show.events) { show.events = 1; lset("xpm_cc_show", show); }
      return apiPost({ action: "calendar_delete", id: p.id }).then(function (r2) {
        if (!r2.ok) throw new Error("The event was made, but the post couldn't be removed (" + (r2.error || "Unknown error") + "). Delete the post by hand.");
        posts = posts.filter(function (z) { return z.id !== p.id; }); lset("xpm_cc_posts", posts);
        setStatus("“" + e.title + "” is now an event.");
      });
    }).then(function () { closeModal(); render(); openEvent(e.id); })
      .catch(function (x) { closeModal(); render(); alert(x.message); });
  }
  /* an event becomes a post: the new-post form opens with its date, title and notes; the event is removed once the post saves */
  function eventToPost() {
    var e = editingEv; if (!e) return;
    openForm(null, e.date, { title: e.title, notes: e.notes, ev: e });
    var hd = modal.querySelector(".cc-mh h2"); if (hd) hd.outerHTML = "<div><h2>Make it a post</h2><p class='cc-hint' style='margin:4px 0 0'>Choose the channels and fill in the rest. The event “" + esc(e.title || "Untitled event") + "” is removed once the post saves." + (e.yearly ? " It repeats every year, so later years are removed too." : "") + "</p></div>";
  }
  function openHoliday(s) {
    var hs = holidays(+s.slice(0, 4))[s] || []; if (!hs.length) return;
    var h = holidayBody(s, hs) +
      "<div class='cc-mf'><button type='button' class='btn' data-m='close'>Close</button>" + (canEdit() ? "<button type='button' class='btn pri' data-m='hol-post' data-day='" + s + "'>Plan a post</button>" : "") + "</div>";
    openModal(h);
  }
  function holidayBody(s, hs, x) {
    var exp = hs.some(function (y) { return y.expected; });
    return "<div class='cc-mh'><div><h2>" + esc(longDate(s)) + "</h2></div><button type='button' class='cc-x' data-" + (x ? "x" : "m") + "='close' aria-label='Close'>×</button></div><div class='cc-mb'><div class='cc-hl'>" +
      hs.map(function (x) { return "<div><span class='cc-badge h-" + x.kind + "'>" + ico("flag", 13) + " " + HKIND[x.kind] + "</span><b>" + esc(x.name) + "</b><span class='cc-hint'>" + (x.kind === "working" ? "Commemorated, but a normal working day." : x.kind === "regular" ? "Nationwide regular holiday. Expect lower office-hour traffic and holiday travel." : "Nationwide special non-working day.") + "</span></div>"; }).join("") +
      "</div><p class='cc-hint' style='margin:0'>" + (exp ? "Expected date, worked out from the usual rules. Check it against the official proclamation for " + s.slice(0, 4) + ", which can move or add days. Eid'l Fitr and Eid'l Adha are added once proclaimed." : "From the official Malacañang proclamation for " + s.slice(0, 4) + ". Local holidays and Eid dates proclaimed later may not be listed.") + "</p></div>";
  }

  /* ---------- Asset Requests: send posts to the Asset Requests sheet (its own Apps Script, AssetRequests.gs) ----------
     Each post is one row, matched by the post's ID (column J), so sending again updates the row. Status in the sheet ↔ calendar:
       Requested, Awaiting Approval, Assigned, Doing, Revising → To do · For Posting → Ready · Posted, Done → Posted · On Hold, Archived → Cancelled
     When someone changed a status in the sheet (column C no longer equals Synced Status, column L) and it no longer matches the calendar,
     you choose: overwrite them all, overwrite some, or keep the sheet's status (copied back into the calendar). */
  var AR_CANON = { todo: "Requested", ready: "For Posting", posted: "Posted", cancelled: "Archived" };
  var AR_COL = { "requested": "#e3e3e3", "awaiting approval": "#bfe1f6", "assigned": "#ffe5a0", "doing": "#ffe5a0", "revising": "#ffe5a0", "for posting": "#d4edbc", "posted": "#11734b", "done": "#11734b", "on hold": "#ffcfc9", "archived": "#b10202" };
  var AR = null;
  function arGroup(st) { st = String(st || "").trim().toLowerCase(); return /for posting/.test(st) ? "ready" : /^(posted|done)$/.test(st) ? "posted" : /hold|archiv|cancel/.test(st) ? "cancelled" : "todo"; }
  function arUrl() { return XPM.assetUrl ? XPM.assetUrl() : ""; }
  function arPost(body) {
    body.token = XPM.token();
    return fetch(arUrl(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); })
      .then(function (r) { if (!r.ok) throw new Error(r.error || "Unknown error"); return r; });
  }
  function sheetChip(st) { var c = AR_COL[String(st || "").trim().toLowerCase()] || "#e3e3e3", v = parseInt(c.slice(1), 16), dk = (0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) <= 150; return "<span class='cc-badge' style='background:" + c + ";color:" + (dk ? "#fff" : "#1d2a33") + "'>" + esc(st || "Not set") + "</span>"; }
  function requestMonth() {
    var ym = ymd(cur).slice(0, 7), list = posts.filter(function (p) { return String(p.date).slice(0, 7) === ym; }).sort(function (a, b) { return (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")); });
    var label = MONTHS[+ym.slice(5) - 1] + " " + ym.slice(0, 4);
    if (!list.length) { alert("There are no posts in " + label + " to request."); return; }
    if (!confirm("Send all " + list.length + (list.length === 1 ? " post" : " posts") + " in " + label + " to Asset Requests?")) return;
    requestPosts(list, label + " · " + list.length + (list.length === 1 ? " post" : " posts"));
  }
  function requestPosts(list, label) {
    if (!arUrl()) { alert("Connect the Asset Requests sheet first: deploy AssetRequests.gs and paste its web app link in Integrations."); return; }
    setStatus("Checking the Asset Requests sheet…");
    arPost({ action: "lookup", ids: list.map(function (p) { return p.id; }) }).then(function (r) {
      var rows = r.rows || {}, conf = [];
      list.forEach(function (p) { var x = rows[p.id]; if (x && !x.archived && x.status !== x.synced && x.status !== stName(p)) conf.push({ p: p, x: x }); });
      AR = { list: list, rows: rows, conf: conf, label: label };
      if (conf.length) arDialog(false); else arSend({});
    }).catch(function (e) { setStatus("Couldn't reach the Asset Requests sheet (" + e.message + ").", true); alert("Couldn't reach the Asset Requests sheet: " + e.message); });
  }
  function arAll() { var o = {}; AR.conf.forEach(function (c) { o[c.p.id] = 1; }); return o; }
  function arDialog(pick) {
    var c = AR.conf, n = c.length, others = AR.list.length - n;
    function opt(m, t, d) { return "<button type='button' class='ar-opt' data-m='" + m + "'><b>" + t + "</b><small>" + d + "</small></button>"; }
    var h = "<div class='cc-mh'><div><h2>" + n + (n === 1 ? " post has" : " posts have") + " already changed status in the sheet</h2><div class='cc-hint' style='margin-top:4px'>" + esc(AR.label) + "</div></div><button type='button' class='cc-x' data-m='close' aria-label='Close'>×</button></div><div class='cc-mb'>" +
      "<p class='cc-hint' style='margin:0'>Someone changed " + (n === 1 ? "its status" : "their status") + " in the Asset Requests sheet after the calendar last sent " + (n === 1 ? "it" : "them") + "." + (others ? " The other " + others + (others === 1 ? " post is" : " posts are") + " sent as usual." : "") + "</p>" +
      "<div class='ar-cl'>" + c.map(function (o, i) {
        return "<label class='ar-ci'>" + (pick ? "<input type='checkbox' data-ci='" + i + "' checked>" : "") + "<span class='nm'><b>" + esc(o.p.title || "Untitled post") + "</b><small>" + esc(longDate(o.p.date)) + "</small></span>" +
          "<span class='ar-vs'><small>Calendar</small>" + stChip(stName(o.p)) + "</span>" +
          "<span class='ar-vs'><small>Sheet</small>" + sheetChip(o.x.status) + "</span></label>";
      }).join("") + "</div>" +
      (pick ? "<p class='cc-hint' style='margin:0'>Ticked requests get the calendar's status. Unticked ones keep the sheet's status, which is copied into the calendar.</p>" :
        "<div class='ar-ops'>" + opt("ar-over", "Overwrite their status", "Set " + (n === 1 ? "it" : "all " + n) + " back to the calendar's status in the sheet.") +
        opt("ar-pick", "Overwrite specific requests only", "Choose which ones get the calendar's status; the rest keep the sheet's.") +
        opt("ar-keep", "Update details, keep the sheet's status", "Sends titles, dates, instructions, references and captions, and copies the sheet's status into the calendar.") + "</div>") +
      "</div><div class='cc-mf'><button type='button' class='btn' data-m='close'>Cancel</button>" + (pick ? "<button type='button' class='btn' data-m='ar-back'>Back</button><button type='button' class='btn pri' data-m='ar-send'>Send, overwriting ticked</button>" : "") + "</div>";
    openModal(h);
  }
  /* over = { postId: 1 } for changed requests whose status is overwritten; every other changed one keeps the sheet's status */
  function arSend(over) {
    var items = [], keep = [], skipped = 0, arch = 0, isConf = {};
    AR.conf.forEach(function (c) { isConf[c.p.id] = 1; });
    AR.list.forEach(function (p) {
      var x = AR.rows[p.id], n = stName(p), status;
      if (x && x.archived) { arch++; return; } /* archived in the sheet: only brought back by hand */
      if (!x) { if (stOf(p) === "cancelled") { skipped++; return; } status = n; } /* a new row; posts on hold are not requested */
      else if (isConf[p.id] && !over[p.id]) { status = ""; if (x.status !== n) keep.push({ p: p, g: x.status }); }
      else status = x.status === n ? "" : n;
      items.push({ id: p.id, deliverables: p.title || "Untitled post", purpose: "Socials", type: TYPES[p.type] ? TYPES[p.type][0] : "", source: calSrc(p), date: p.date, instructions: p.notes || "", captions: p.caption || "",
        refs: refsOf(p.ref).concat(/^https?:\/\//i.test(p.cover || "") ? ["Cover: " + p.cover] : []).join("\n"), status: status });
    });
    closeModal();
    if (!items.length) { setStatus("Nothing sent" + (arch ? ": " + arch + (arch === 1 ? " request is" : " requests are") + " archived" + (skipped ? " and cancelled posts aren't requested" : "") : ": cancelled posts aren't requested") + "."); return; }
    setStatus("Sending " + items.length + (items.length === 1 ? " post" : " posts") + " to Asset Requests…");
    arPost({ action: "push", items: items }).then(function (r) {
      /* the sheet's status wins for the ones kept: copy it into the calendar */
      return keep.reduce(function (ch, k) {
        return ch.then(function () {
          var q = Object.assign({}, k.p, { status: k.g });
          return apiPost({ action: "calendar_save", post: q }).then(function (x) { if (!x.ok) throw new Error(x.error || "Unknown error"); var i = posts.indexOf(k.p); if (i > -1) posts[i] = q; });
        });
      }, Promise.resolve()).then(function () {
        lset("xpm_cc_posts", posts); render(); arLoad();
        setStatus("Sent to Asset Requests: " + (r.added || 0) + " new, " + (r.updated || 0) + " updated" + (keep.length ? ", " + keep.length + (keep.length === 1 ? " calendar status" : " calendar statuses") + " updated from the sheet" : "") + (skipped ? ", " + skipped + " cancelled skipped" : "") + (arch ? ", " + arch + " archived skipped" : "") + ".");
      });
    }).catch(function (e) { setStatus("Couldn't send to Asset Requests (" + e.message + ").", true); alert("Couldn't send to Asset Requests: " + e.message); });
  }

  /* ---------- link one post to a request already in the sheet (any Purpose that mentions "social") ----------
     The request's Request ID becomes the post's ID, so "Request asset" then updates that row instead of adding a new one. */
  var ARL = {}; /* post id → its linked request, as last looked up */
  function arHere(p) { return modal.className === "on" && editing && editing.id === p.id && $("#cc-arv"); }
  function arShow(p) {
    var v = $("#cc-arv"); if (!v) return;
    var pk = $("#cc-arpk"); if (pk) { pk.hidden = true; pk.innerHTML = ""; }
    if (!arUrl()) { v.innerHTML = "<div class='cc-empty' style='padding:0'>Connect Asset Requests in Integrations to link this post to a request.</div>"; return; }
    v.innerHTML = "<div class='cc-hint'>Checking the Asset Requests sheet…</div>";
    arPost({ action: "lookup", ids: [p.id] }).then(function (r) {
      var x = (r.rows || {})[p.id]; ARL[p.id] = x || null; if (!arHere(p)) return;
      var out = String(x && x.output || "").split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); })[0];
      v.innerHTML = x && x.archived ? "<div class='ar-ci'><span class='nm'><b>" + esc(x.deliverables || "Untitled request") + "</b><small>Archived in the Asset Requests sheet. Move its row back to the Active tab to work on it again.</small></span>" + sheetChip(x.status) + "</div>"
        : x ? "<div class='ar-ci'><span class='nm'><b>" + esc(x.deliverables || "Untitled request") + "</b><small>" + [x.assigned ? "Assigned to " + esc(x.assigned) : "Not assigned", out ? "<a href='" + esc(out) + "' target='_blank' rel='noopener'>Open output</a>" : ""].filter(Boolean).join(" · ") + "</small></span>" + sheetChip(x.status) + "</div>" +
          "<div class='cc-row'><button type='button' class='btn' data-m='ar-pick1'>Change request</button><button type='button' class='btn' data-m='ar-unlink'>Unlink</button></div>"
        : "<div class='cc-row'><span class='cc-hint' style='margin-right:auto'>Not linked to a request yet.</span><button type='button' class='btn' data-m='ar-pick1'>Link to existing request</button></div>";
    }).catch(function (e) { if (arHere(p)) v.innerHTML = "<div class='cc-hint' style='color:var(--red)'>Couldn't reach the Asset Requests sheet: " + esc(e.message) + "</div>"; });
  }
  /* requests a post could be connected to: “social” in Purpose. Orphaned ones (sent from a calendar whose post was deleted)
     come first, then unlinked ones, then ones linked to another post (an old or posted one, say, or a request brought back
     from the Archived tab, which keeps its old post's ID): picking one of those moves it to this post. */
  function candsOf(rows, selfId) {
    var by = {}; posts.forEach(function (q) { by[q.id] = q; });
    function rank(x) { return x.orphan ? 0 : x.linked ? 2 : 1; }
    return (rows || []).filter(function (x) { return /social/i.test(String(x.purpose || "")) && x.id !== selfId; })
      .map(function (x) {
        var q = by[x.id]; x.linked = q ? "“" + (q.title || "Untitled post") + "”" + (q.date ? ", " + longDate(q.date) : "") : "";
        x.orphan = !q && /calendar/i.test(String(x.source || ""));
        if (x.orphan) { var m = /\b(PAX|DAX|COM)\s+Calendar\b/i.exec(x.source); x.source = m ? m[1].toUpperCase() + " Calendar" : "PAX Calendar"; }
        return x;
      })
      .sort(function (a, b) { return rank(a) - rank(b) || String(b.date || "").localeCompare(String(a.date || "")); });
  }
  function candTag(x) { return x.orphan ? " <span class='cc-orph'>Post deleted</span>" : x.linked ? " <span class='cc-orph lk' title='Linked to " + esc(x.linked) + "'>On another post</span>" : ""; }
  function moveOk(x) { return !x.linked || confirm("“" + (x.deliverables || "Untitled request") + "” is linked to the post " + x.linked + ". Move it to this post?\n\nThat post will no longer have an asset request."); }
  function arCands(selfId) {
    var u = arUrl(); if (!u) return Promise.resolve([]);
    return fetch(u + (u.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now() + "&token=" + encodeURIComponent(XPM.token())).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      return candsOf(r.rows, selfId);
    });
  }
  function candLabel(x) { return (x.deliverables || "Untitled") + (x.orphan ? " · post deleted" : "") + (x.date ? " · " + x.date : "") + (x.status ? " · " + x.status : "") + (x.linked ? " · moves from " + x.linked : ""); }
  /* the new-post form: fill the “Asset request” dropdown */
  function arCandsInto(sel, hint) {
    if (!sel) return;
    if (!arUrl()) { var w = $("#f-arw"); if (w) w.remove(); return; }
    sel.disabled = true; if (hint) hint.textContent = "Loading requests…";
    arCands().then(function (l) {
      if (!sel.isConnected) return;
      sel.innerHTML = "<option value=''>Start a new request when it's requested</option>" + l.map(function (x) { return "<option value='" + esc(x.id) + "'>" + esc(candLabel(x)) + "</option>"; }).join("");
      sel.disabled = !l.length;
      if (hint) hint.textContent = l.length ? "Or connect it to one of " + l.length + " request" + (l.length === 1 ? "" : "s") + " with “social” in Purpose" + (l.some(function (x) { return x.orphan; }) ? " (orphaned ones, whose post was deleted, are listed first)." : ".") : "No requests with “social” in Purpose to connect to.";
    }).catch(function (e) { if (hint) hint.textContent = "Couldn't load requests: " + e.message; });
  }
  /* Request asset on one post: if it has no request yet and unlinked social requests exist, offer to connect one first */
  function arReq(p) {
    if (!arUrl()) { requestPosts([p], p.title || "Untitled post"); return; }
    setStatus("Checking the Asset Requests sheet…");
    arPost({ action: "lookup", ids: [p.id] }).then(function (r) {
      if ((r.rows || {})[p.id]) { requestPosts([p], p.title || "Untitled post"); return; }
      return arCands(p.id).then(function (l) {
        setStatus("");
        if (!l.length) { requestPosts([p], p.title || "Untitled post"); return; }
        AR1 = l;
        var box = $("#cc-arpk"); if (!box || !arHere(p)) { requestPosts([p], p.title || "Untitled post"); return; }
        box.hidden = false;
        box.innerHTML = "<div class='ar-pkh'><b>Connect to an existing request?</b><button type='button' class='btn pri' data-m='ar-new'>No, start a new request</button></div>" +
          "<p class='cc-hint' style='margin:0 0 6px'>These requests have “social” in Purpose. Unlinked ones come first; picking one linked to another post moves it here." + (l.some(function (x) { return x.orphan; }) ? " Orphaned ones, whose calendar post was deleted, come first." : "") + " Picking one connects it and sends this post's details to it.</p>" +
          "<div class='ar-cl'>" + l.map(function (x, i) {
            return "<button type='button' class='ar-ci' data-m='ar-pkr' data-i='" + i + "'><span class='nm'><b>" + esc(x.deliverables || "Untitled") + candTag(x) + "</b><small>" + esc([x.source, x.type, x.date ? longDate(x.date) : "", x.assigned].filter(Boolean).join(" · ")) + "</small></span>" + sheetChip(x.status) + "</button>";
          }).join("") + "</div>";
        box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    }).catch(function (e) { setStatus("Couldn't reach the Asset Requests sheet (" + e.message + ").", true); });
  }
  function arPick1() {
    var p = editing, box = $("#cc-arpk"); if (!p || !box) return;
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false; box.innerHTML = "<div class='cc-hint'>Loading requests…</div>";
    var u = arUrl();
    fetch(u + (u.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now() + "&token=" + encodeURIComponent(XPM.token())).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      if (!arHere(p)) return;
      var list = candsOf(r.rows, p.id);
      AR1 = list;
      box.innerHTML = "<div class='ar-pkh'><b>Requests with “social” in Purpose</b><input type='search' id='cc-arq' placeholder='Search'></div>" +
        (list.length ? "<div class='ar-cl'>" + list.map(function (x, i) {
          return "<button type='button' class='ar-ci' data-m='ar-pk' data-i='" + i + "' data-q='" + esc((x.deliverables + " " + x.instructions + " " + x.status + " " + x.assigned).toLowerCase()) + "'><span class='nm'><b>" + esc(x.deliverables || "Untitled") + candTag(x) + "</b><small>" + esc([x.purpose, x.type, x.date ? longDate(x.date) : "", x.assigned].filter(Boolean).join(" · ")) + "</small></span>" + sheetChip(x.status) + "</button>";
        }).join("") + "</div>" : "<div class='cc-empty' style='padding:0'>No other requests with “social” in Purpose. Add it to Purpose in the sheet or on the Asset Requests page.</div>");
      var q = $("#cc-arq"); if (q) { q.focus(); q.oninput = function () { var t = q.value.trim().toLowerCase(); [].forEach.call(box.querySelectorAll(".ar-ci"), function (b) { b.hidden = !!t && b.getAttribute("data-q").indexOf(t) < 0; }); }; }
    }).catch(function (e) { if (arHere(p)) box.innerHTML = "<div class='cc-hint' style='color:var(--red)'>Couldn't load requests: " + esc(e.message) + "</div>"; });
  }
  var AR1 = [];
  function arLink(x, btn) {
    var p = editing; if (!p || !x) return;
    var was = ARL[p.id];
    if (!moveOk(x)) return;
    if (was && !confirm("This post is linked to “" + (was.deliverables || "Untitled request") + "”. Link it to “" + (x.deliverables || "Untitled request") + "” instead? The old request stays in the sheet, just no longer linked.")) return;
    if (btn) btn.disabled = true;
    arPost({ action: "link", id: x.id, post: p.id }).then(function (r) {
      arLoad(); var g = r.row.status;
      if (g && g !== stName(p) && confirm("The request is “" + g + "” in the sheet, but this post is " + stName(p) + ". Change the post to " + g + "?\n\nChoose Cancel to keep " + stName(p) + "; you'll be asked again next time you request this asset.")) {
        var q = Object.assign({}, p, { status: g });
        return apiPost({ action: "calendar_save", post: q }).then(function (k) {
          if (!k.ok) throw new Error(k.error || "Unknown error");
          var i = posts.indexOf(p); if (i > -1) posts[i] = q; lset("xpm_cc_posts", posts); render();
          if (editing === p) openPost(q.id);
        });
      }
      if (arHere(p)) arShow(p);
    }).then(function () { setStatus("Linked “" + (p.title || "Untitled post") + "” to “" + (x.deliverables || "Untitled request") + "”."); })
      .catch(function (e) { if (btn) btn.disabled = false; alert("Couldn't link the request: " + e.message); });
  }
  function arUnlink(btn) {
    var p = editing, x = p && ARL[p.id]; if (!p) return;
    if (!confirm("Unlink “" + ((x && x.deliverables) || "this request") + "” from this post? The request stays in the Asset Requests sheet.")) return;
    btn.disabled = true;
    arPost({ action: "unlink", post: p.id }).then(function () { ARL[p.id] = null; if (arHere(p)) arShow(p); setStatus("Unlinked the request from “" + (p.title || "Untitled post") + "”."); })
      .catch(function (e) { btn.disabled = false; alert("Couldn't unlink: " + e.message); });
  }

  /* ---------- image upload to the Drive folder (through Apps Script) ---------- */
  var uploading = 0;
  function fileToUpload(file) { /* big photos are shrunk to 2000px JPEG first, so the upload stays small and quick; GIFs go up as they are */
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error("Couldn't read " + file.name)); };
      fr.onload = function () {
        var src = String(fr.result);
        if (file.type === "image/gif") { res({ name: file.name, mime: "image/gif", data: src.split(",")[1] }); return; }
        var im = new Image();
        im.onerror = function () { rej(new Error(file.name + " can't be read as an image (use JPG, PNG or WebP)")); };
        im.onload = function () {
          var k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"), x;
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
          res({ name: file.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.88).split(",")[1] });
        };
        im.src = src;
      };
      fr.readAsDataURL(file);
    });
  }
  function uploadFiles(files, kind) {
    var n = 0, fails = 0, lastErr = "", chain = Promise.resolve(), sel = kind === "cover" ? "#f-cover" : "#f-ref";
    function msg(t, bad) { var el = modal.querySelector("#f-up-" + kind); if (el) { el.textContent = t; el.style.color = bad ? "var(--red)" : ""; } }
    uploading++;
    files.forEach(function (f, i) {
      chain = chain.then(function () {
        if (!/^image\//.test(f.type)) throw new Error(f.name + " isn't an image");
        if (f.size > 25e6) throw new Error(f.name + " is too large");
        msg("Uploading " + (i + 1) + " of " + files.length + "…");
        return fileToUpload(f).then(function (u) { return apiPost({ action: "calendar_upload", name: u.name, mime: u.mime, data: u.data }); }).then(function (r) {
          if (!r.ok) throw new Error(r.error || "Unknown error");
          var el = modal.querySelector(sel); if (!el) return;
          el.value = kind === "cover" ? r.url : (el.value.trim() ? el.value.trim() + "\n" : "") + r.url;
          if (r.id) upNew.push(r.id); refList();
          n++; if (r.warn) lastErr = r.warn;
          if (kind === "cover") covPv(); fbVis();
        });
      }).catch(function (e) { fails++; lastErr = e && e.message || "unknown error"; });
    });
    chain.then(function () {
      uploading--;
      msg(n ? "Uploaded " + n + (n === 1 ? " image" : " images") + (fails ? ", " + fails + " failed (" + lastErr + ")" : lastErr ? ". " + lastErr : ". Save the post to keep it.") : "Upload failed: " + lastErr, fails > 0 || (!n));
    });
  }
  modal.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.classList || !t.classList.contains("cc-file")) return;
    var files = [].slice.call(t.files || []), kind = t.id.replace("f-file-", ""); t.value = "";
    if (files.length) uploadFiles(files, kind);
  });

  function val(id) { return modal.querySelector(id).value; }
  function save(btn) {
    var err = modal.querySelector("#f-err"), date = val("#f-date");
    if (uploading) { err.textContent = "An image is still uploading. Save once it finishes."; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err.textContent = "Pick the date this post goes live."; return; }
    var rs = refsOf(val("#f-ref"));
    if (rs.some(function (u) { return !/^https?:\/\//i.test(u); })) { err.textContent = "Reference links must start with http:// or https://"; return; }
    var cv = val("#f-cover").trim();
    if (cv && !/^https?:\/\//i.test(cv)) { err.textContent = "The cover image link must start with http:// or https://"; return; }
    var chs = [].slice.call(modal.querySelectorAll("input[name=ch]:checked")).map(function (i) { return i.value; });
    if (!chs.length) { err.textContent = "Choose at least one channel: Facebook, Instagram, TikTok or LinkedIn."; return; }
    var soc = val("#f-social").trim();
    if (soc && !/^https?:\/\//i.test(soc)) { err.textContent = "The social media link must start with http:// or https://"; return; }
    var calR = modal.querySelector("input[name=cal]:checked"), arPick = modal.querySelector("#f-ar") ? val("#f-ar") : "";
    var old = editing, p = { id: editing ? editing.id : newId(), date: date, time: val("#f-time"), title: val("#f-title").trim() || "Untitled post", type: val("#f-type"), channels: chs, ref: rs.join("\n"), cover: cv, caption: val("#f-cap"), notes: val("#f-notes"), status: val("#f-status"), cal: calR ? calR.value : calOf(editing), social: soc, stories: modal.querySelector("#f-story").checked ? [].slice.call(modal.querySelectorAll("input[name=st]:checked")).map(function (i) { return i.value; }) : [] };
    p.story = p.stories.length > 0;
    err.textContent = ""; btn.disabled = true; btn.textContent = "Saving…";
    apiPost({ action: "calendar_save", post: p }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      var i = posts.indexOf(byId(p.id)); if (i > -1) posts[i] = p; else posts.push(p);
      lset("xpm_cc_posts", posts); cur = parse(p.date) || cur;
      var keep = idsOf(p), gone = idsOf(old).concat(upNew).filter(function (d) { return keep.indexOf(d) < 0; }); upNew = [];
      var nt = trashUnused(gone, p.id);
      setStatus("");
      var moved = old && stName(old) !== stName(p);
      if (fromEv) { var fe = fromEv; fromEv = null; apiPost({ action: "event_delete", id: fe.id }).then(function (r2) { if (!r2.ok) throw new Error(r2.error || "Unknown error"); events = events.filter(function (z) { return z.id !== fe.id; }); lset("xpm_cc_events", events); render(); setStatus("“" + (fe.title || "Untitled event") + "” is now a post."); }).catch(function (e2) { setStatus("The post was saved, but the event couldn't be removed (" + evFail(e2.message) + "). Delete it by hand.", true); }); }
      if (!calOn[calOf(p)]) { calOn[calOf(p)] = 1; lset("xpm_cc_cals", calOn); } /* a post saved to a hidden calendar: show that calendar again */
      closeModal(); render();
      if (arPick) arPost({ action: "link", id: arPick, post: p.id }).then(function () { ARL[p.id] = undefined; delete ARL[p.id]; arLoad(); setStatus("Connected “" + (p.title || "Untitled post") + "” to its asset request."); }).catch(function (e) { setStatus("Saved, but couldn't connect the asset request (" + e.message + ").", true); });
      if (moved && arUrl()) { openPost(p.id); statusPrompt(p, stName(p), true); } /* the status changed in the form: the request follows */
      else if (!arPick) autoReq(p);
      if (old && !arPick) postSync(old, p);
    }).catch(function (e) {
      err.textContent = "Couldn't save to the Google Sheet: " + e.message; btn.disabled = false; btn.textContent = "Save post";
    });
  }
  function del(btn) {
    if (!editing || !confirm("Delete \"" + (editing.title || "Untitled post") + "\"? This removes its row from the Calendar tab.")) return;
    var id = editing.id; btn.disabled = true; btn.textContent = "Deleting…";
    apiPost({ action: "calendar_delete", id: id }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      posts = posts.filter(function (p) { return p.id !== id; }); lset("xpm_cc_posts", posts);
      setStatus("");
      closeModal(); render();
    }).catch(function (e) { btn.disabled = false; btn.textContent = "Delete"; alert("Couldn't delete: " + e.message); });
  }
  modal.addEventListener("click", function (e) {
    var el = e.target.closest("[data-m]"); if (!el) return;
    var a = el.getAttribute("data-m");
    if (a === "close") closeModal();
    else if (a === "edit") openForm(editing);
    else if (a === "back") { discardUploads(); openPost(editing.id); }
    else if (a === "ref-rm") refRemove(+el.getAttribute("data-i"));
    else if (a === "up-ref" || a === "up-cover") { var fi = modal.querySelector("#f-file-" + a.slice(3)); if (fi) fi.click(); }
    else if (a === "save") save(el);
    else if (a === "ev-save") saveEvent(el);
    else if (a === "st") setPostStatus(el);
    else if (a === "ar-pick1") arPick1();
    else if (a === "ar-pk") arLink(AR1[+el.getAttribute("data-i")], el);
    else if (a === "ar-unlink") arUnlink(el);
    else if (a === "req") { if (editing) arReq(editing); }
    else if (a === "ar-new") { if (editing) requestPosts([editing], editing.title || "Untitled post"); }
    else if (a === "ar-pkr") { var xr = AR1[+el.getAttribute("data-i")], pr = editing; if (xr && pr && moveOk(xr)) { el.disabled = true; arPost({ action: "link", id: xr.id, post: pr.id }).then(function () { delete ARL[pr.id]; requestPosts([pr], pr.title || "Untitled post"); }).catch(function (e2) { el.disabled = false; alert("Couldn't connect the request: " + e2.message); }); } }
    else if (a === "ar-over") { var n = AR.conf.length; if (confirm("Are you sure? The status of " + n + (n === 1 ? " request" : " requests") + " in the Asset Requests sheet will be replaced with the calendar's status.")) arSend(arAll()); }
    else if (a === "ar-pick") arDialog(true);
    else if (a === "ar-back") arDialog(false);
    else if (a === "ar-keep") arSend({});
    else if (a === "ar-send") { var o = {}; [].forEach.call(modal.querySelectorAll("[data-ci]:checked"), function (c) { o[AR.conf[+c.getAttribute("data-ci")].p.id] = 1; }); arSend(o); }
    else if (a === "cfg-save") saveCfg();
    else if (a === "cfg-clear") { delete CT[curYm()]; lset("xpm_cc_target", CT); closeModal(); render(); }
    else if (a === "ev-del") delEvent(el);
    else if (a === "ev-edit") openEventForm(editingEv);
    else if (a === "ev-back") openEvent(editingEv.id);
    else if (a === "hol-post") openForm(null, el.getAttribute("data-day"));
    else if (a === "del") del(el);
    else if (a === "to-ev") postToEvent(el);
    else if (a === "to-post") eventToPost();
    else if (a === "ji-go") jiGo();
    else if (a === "copy") {
      var t = editing && editing.caption || "", done = function () { el.textContent = "Copied"; setTimeout(function () { el.textContent = "Copy caption"; }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () {});
    }
  });

  /* ---------- download: HTML, PDF or PNG of the month or week on screen ----------
     The calendar is rebuilt as a clean, light, print-friendly sheet (every post shown, no buttons) and either saved as a standalone page
     or drawn into an off-screen frame and rasterised. PNG and PDF load html2canvas / jsPDF from cdnjs the first time they are used. */
  var LIBS = { html2canvas: "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", jspdf: "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" };
  var LIBOK = { html2canvas: function () { return window.html2canvas; }, jspdf: function () { return window.jspdf; } }, libP = {};
  var exporting = false, LOGO = "icon/xpress-logo.png", SHEET_W = 1400;
  var FONTS = "<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link href=\"https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap\" rel=\"stylesheet\">";

  function mix(a, b, t) { function h(x, i) { return parseInt(x.substr(1 + 2 * i, 2), 16); } var o = "#"; for (var i = 0; i < 3; i++) { var v = Math.round(h(a, i) * t + h(b, i) * (1 - t)); o += (v < 16 ? "0" : "") + v.toString(16); } return o; }
  /* html2canvas can't read color-mix(), so the sheet gets the same tints as plain hex colours */
  var TCOL = { image: "#0b4060", video: "#ec1f27", carousel: "#16794c" };
  var XCSS = css + "\n" + [
    "html,body{margin:0;background:#fff}",
    ".xsheet,.xsheet *{box-sizing:border-box}",
    ".xsheet{--bg:#fff;--card:#fff;--ink:#04233c;--mut:#5b6b7a;--blue:#0b4060;--accent:#0b4060;--red:#ec1f27;--line:#dde3e9;--soft:#edf1f4;--good:#16794c;width:" + SHEET_W + "px;padding:32px 32px 26px;background:#fff;color:var(--ink);font:400 14px/1.5 Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}",
    ".xs-h{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:14px}",
    ".xs-h h1{margin:0;font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.02em}",
    ".xs-s{margin-top:4px;font-size:15px;font-weight:500;color:var(--mut)}",
    ".xs-logo{height:30px;width:auto;display:block}",
    ".xs-lg{display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px;padding-bottom:14px}",
    ".xs-l{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--mut)}.xs-l svg{color:var(--tc)}",
    ".xs-f{margin-top:14px;font-size:12px;color:var(--mut)}",
    ".xsheet *{cursor:default!important}.xsheet .cc-card,.xsheet .cc-day,.xsheet .cc-chip{transition:none;transform:none!important;box-shadow:none!important}",
    ".xsheet .cc-grid{flex:none}.xsheet .cc-week{flex:none;overflow:visible}.xsheet .cc-col{min-height:260px}",
    ".xsheet .cc-cm .cc-bc{position:static;display:inline-flex;gap:3px}.xsheet .cc-cm .cc-bi{width:17px;height:17px;box-shadow:none}.xsheet .cc-cm .cc-bi svg{width:10px;height:10px}",
    ".xsheet .cc-ev{background:#ede6fd}.xsheet .cc-dp.today .cc-chip{background:var(--soft)}",
    ".xsheet .cc-nm{line-height:1.3}.xsheet .cc-ph{background:var(--soft)}.xsheet .cc-bg{position:absolute;inset:0;background-size:cover;background-position:center;background-repeat:no-repeat}",
    Object.keys(TCOL).map(function (k) { return ".xsheet .cc-card.t-" + k + "{background:" + mix(TCOL[k], "#ffffff", .11) + ";border-color:" + mix(TCOL[k], "#dde3e9", .28) + "}"; }).join(""),
    "@media print{html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:landscape;margin:8mm}.xsheet{width:auto!important;padding:0!important}}"
  ].join("\n");
  /* PNG and PDF can't be clicked, so their titles wrap in full; the HTML page cuts them off like the app does */
  var XCSS_RASTER = ".xsheet .cc-chip{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:7px;row-gap:3px;align-items:start;justify-items:center;line-height:1.35;padding:4px 6px}" +
    ".xsheet .cc-chip .ti{grid-column:1;grid-row:1}.xsheet .cc-chip .si{grid-column:1;grid-row:2}.xsheet .cc-chip .tm{grid-column:1;grid-row:3;font-size:10px;line-height:1.2}" +
    ".xsheet .cc-chip .cc-dots{grid-column:2;grid-row:1;justify-self:end;align-self:start;margin:1px 0 0;gap:3px}" +
    ".xsheet .cc-chip .tt{grid-column:2;grid-row:2 / span 3;justify-self:stretch;align-self:start}" +
    ".xsheet .cc-chip .tt,.xsheet .cc-nm{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}" +
    ".xsheet .cc-hol,.xsheet .cc-ev .tt{white-space:normal;overflow:visible}.xsheet .cc-hol{display:flex;gap:4px;align-items:flex-start}.xsheet .cc-dh{align-items:flex-start}";
  var XCSS_PAGE = ".xs-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:0 0 14px}" +
    ".xs-tabs{display:inline-flex;background:var(--soft);border-radius:10px;padding:3px}.xs-tabs button{border:0;background:none;padding:7px 14px;border-radius:8px;font:inherit;font-weight:600;color:var(--mut)}.xs-tabs button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.2)}" +
    ".xs-wn{display:inline-flex;align-items:center;gap:8px}.xs-wn[hidden],.xs-v[hidden]{display:none!important}.xs-wn .btn{padding:6px 12px}.xs-wn b{font-size:16px;min-width:190px;text-align:center}.xs-wn .btn[disabled]{opacity:.4}" +
    ".xs-show{margin-left:auto}" +
    ".hide-posts .cc-chip,.hide-posts .cc-card,.hide-posts .xl-p,.hide-posts .xc-p,.hide-events .cc-ev,.hide-events .xl-e,.hide-events .xc-e,.hide-holidays .cc-hol,.hide-holidays .xl-h,.hide-holidays .cc-week .cc-evs{display:none!important}.hide-holidays .cc-day.hd{background:none}" +
    ".xs-v{display:flex;flex-direction:column}.xsheet .cc-week{grid-template-columns:repeat(7,minmax(150px,1fr))!important;row-gap:0!important}" +
    "@media screen{.xsheet{width:auto;max-width:" + SHEET_W + "px;margin:0 auto}.xsheet .cc-week{overflow-x:auto}}" +
    ".xsheet [data-open],.xsheet #cc-modal button,.xsheet #cc-modal a,.xsheet .xs-bar button{cursor:pointer!important}.xsheet [data-open]:hover{filter:brightness(.96)}.xsheet .cc-card[data-open]:hover{box-shadow:0 2px 10px rgba(4,35,60,.2)!important}" +
    "#xm{display:contents}@media print{#cc-modal{display:none!important}}" +
    ".xsheet .btn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:8px 14px;font:inherit;font-weight:600;transition:box-shadow .2s}.xsheet .btn:hover{box-shadow:0 2px 8px rgba(4,35,60,.18)}" +
    ".xsheet .cc-lnk a{color:var(--accent)}@keyframes fade{from{opacity:0}}@keyframes pop{from{opacity:0;transform:scale(.96) translateY(6px)}}";

  function clip(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; }
  function rangeDays() {
    if (view === "month") return [ymd(new Date(cur.getFullYear(), cur.getMonth(), 1)), ymd(new Date(cur.getFullYear(), cur.getMonth() + 1, 0))];
    var a = weekStart(cur); return [ymd(a), ymd(addDays(a, 6))];
  }
  function rangePosts() { var r = rangeDays(); return !show.posts ? [] : posts.filter(function (p) { return p.date >= r[0] && p.date <= r[1]; }); }
  function fileBase() { return "content-calendar-" + (view === "month" ? cur.getFullYear() + "-" + p2(cur.getMonth() + 1) : "week-" + ymd(weekStart(cur))); }
  function thumbUrls(all) {
    var out = []; if ((!all && view !== "week") || !show.posts) return out;
    var wk = monthWeeks(), a = ymd(wk[0]), b = ymd(addDays(wk[wk.length - 1], 6));
    (all ? posts.filter(function (p) { return p.date >= a && p.date <= b; }) : rangePosts()).forEach(function (p) {
      var t = thumbOf(p);
      if (t && t.k === "img" && out.indexOf(t.s) < 0) out.push(t.s);
    });
    return out;
  }

  /* a picture as a data: URI, or "" when the site doesn't allow it (that post then shows the placeholder tile) */
  function toData(src, ms) {
    var t, job = fetch(src, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
      if (!/^image\//.test(b.type)) throw 0;
      return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result)); }; fr.onerror = rej; fr.readAsDataURL(b); });
    }).catch(function () { return ""; });
    var to = new Promise(function (res) { t = setTimeout(function () { res(""); }, ms || 8000); });
    return Promise.race([job, to]).then(function (v) { clearTimeout(t); return v; });
  }

  /* HTML export only: each post, event and holiday on the sheet opens the same details as here (previews, links, caption, notes),
     from <template>s that a few lines of script show in a dialog. PNG and PDF get the plain sheet. */
  var XSCRIPT = "(function(){var m=document.getElementById('cc-modal'),slot=document.getElementById('xm');" +
    "function open(k){var t=null,ts=document.querySelectorAll('template[data-k]');for(var i=0;i<ts.length;i++)if(ts[i].getAttribute('data-k')===k)t=ts[i];if(!t)return;slot.innerHTML='';slot.appendChild(t.content.cloneNode(true));m.className='on';document.body.style.overflow='hidden';var f=slot.querySelector('.cc-x');if(f)f.focus();}" +
    "function close(){m.className='';slot.innerHTML='';document.body.style.overflow='';}" +
    "document.addEventListener('click',function(e){var o=e.target.closest('[data-open]');if(o){open(o.getAttribute('data-open'));return;}if(e.target.closest('[data-x=close]')){close();return;}" +
    "var y=e.target.closest('.cc-yt');if(y&&/^https?:$/.test(location.protocol)){e.preventDefault();var f=document.createElement('iframe');f.src='https://www.youtube.com/embed/'+y.getAttribute('data-yt')+'?autoplay=1&rel=0';f.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen');f.setAttribute('allowfullscreen','');f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');y.parentNode.replaceChild(f,y);return;}" +
    "var c=e.target.closest('[data-copy]');if(c&&navigator.clipboard){navigator.clipboard.writeText(c.parentNode.previousElementSibling.textContent).then(function(){c.textContent='Copied';setTimeout(function(){c.textContent='Copy caption';},1500);});}});" +
    "document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});" +
    "var ws=document.querySelectorAll('.xs-v[data-w]'),wi=+(document.body.getAttribute('data-wi')||0),wl=document.getElementById('xs-wl'),wn=document.getElementById('xs-wn'),mv=document.querySelector('.xs-v[data-m]');" +
    "function show(v){[].forEach.call(document.querySelectorAll('.xs-tabs button'),function(b){b.className=b.getAttribute('data-v')===v?'on':'';});mv.hidden=v!=='month';wn.hidden=v!=='week';[].forEach.call(ws,function(w,i){w.hidden=v!=='week'||i!==wi;});" +
    "if(v==='week'){wl.textContent=ws[wi].getAttribute('data-l');wn.querySelector('[data-d=\"-1\"]').disabled=wi===0;wn.querySelector('[data-d=\"1\"]').disabled=wi===ws.length-1;}}" +
    "document.addEventListener('click',function(e){var g=e.target.closest('.xs-show .cc-tg');if(g){var k=g.getAttribute('data-k'),on=!g.classList.contains('on');g.classList.toggle('on',on);g.setAttribute('aria-pressed',on);document.body.classList.toggle('hide-'+k,!on);return;}var t=e.target.closest('.xs-tabs button');if(t){show(t.getAttribute('data-v'));return;}var d=e.target.closest('#xs-wn [data-d]');if(d){wi=Math.max(0,Math.min(ws.length-1,wi+ +d.getAttribute('data-d')));show('week');}});" +
    "show(document.body.getAttribute('data-v')||'month');})();";
  function detailTemplates(body) {
    var keys = [], re = / data-open='([^']*)'/g, m;
    while ((m = re.exec(body))) if (keys.indexOf(m[1]) < 0) keys.push(m[1]);
    return keys.map(function (k) {
      var id = k.slice(2), h = "";
      if (k[0] === "p") { var p = byId(id); if (p) h = postBody(p, 1); }
      else if (k[0] === "e") { var e = evById(id); if (e) h = eventBody(e, 1); }
      else { var hs = holidays(+id.slice(0, 4))[id] || []; if (hs.length) h = holidayBody(id, hs, 1); }
      return h ? "<template data-k='" + esc(k) + "'><div class='cc-dlg' role='dialog' aria-modal='true'>" + h + "<div class='cc-mf'><button type='button' class='btn' data-x='close'>Close</button></div></div></template>" : "";
    }).join("");
  }
  function monthWeeks() { /* week starts covering the month on screen */
    var first = new Date(cur.getFullYear(), cur.getMonth(), 1), last = new Date(cur.getFullYear(), cur.getMonth() + 1, 0), out = [];
    for (var w = weekStart(first); w <= last; w = addDays(w, 7)) out.push(w);
    return out;
  }
  function asView(v, c, fn) { var sv = view, sc = cur; view = v; cur = c; try { return fn(); } finally { view = sv; cur = sc; } }
  function cleanBody(h) {
    return h.replace(/ data-act='(post|ev)' data-id='([^']*)'/g, function (_, a, id) { return " data-open='" + (a === "post" ? "p" : "e") + ":" + id + "'"; })
      .replace(/ data-act='hol' data-day='([^']*)'/g, " data-open='h:$1'")
      .replace(/ draggable='true'/g, "").replace(/ data-(?:act|day|id|dd)='[^']*'/g, "").replace(/ role='button' tabindex='0' aria-label='[^']*'/g, "");
  }
  function docHtml(emb, logo, page, vis) {
    var st = { st: 1, emb: emb }, body, bar = "", wi = 0, v0 = view;
    vis = vis || show;
    if (page) { /* the whole month, plus each of its weeks, switched with Month / Week like the app */
      var c = cur, wks = monthWeeks(), cw = ymd(weekStart(cur));
      body = "<div class='xs-v' data-m='1'>" + cleanBody(asView("month", c, function () { return monthHtml(st); })) + "</div>" +
        wks.map(function (w, i) { if (ymd(w) === cw) wi = i; return "<div class='xs-v' data-w='" + i + "' data-l='" + esc(asView("week", w, heading)) + "' hidden>" + cleanBody(asView("week", w, function () { return weekHtml(st); })) + "</div>"; }).join("");
      bar = "<div class='xs-bar'><div class='xs-tabs'><button type='button' data-v='month'>Month</button><button type='button' data-v='week'>Week</button></div>" +
        "<div class='xs-wn' id='xs-wn' hidden><button type='button' class='btn' data-d='-1' aria-label='Previous week'>‹</button><b id='xs-wl'></b><button type='button' class='btn' data-d='1' aria-label='Next week'>›</button></div>" +
        "<div class='cc-show xs-show' role='group' aria-label='Show'><span>Show</span>" + [["posts", "Posts"], ["events", "Events"], ["holidays", "Holidays"]].map(function (x) { return "<button type='button' class='cc-tg" + (vis[x[0]] ? " on" : "") + "' data-k='" + x[0] + "' aria-pressed='" + !!vis[x[0]] + "'><i></i>" + x[1] + "</button>"; }).join("") + "</div></div>";
      view = "month"; /* the heading and counts describe the whole month */
    } else body = cleanBody(view === "month" ? monthHtml(st) : weekHtml(st));
    var n = rangePosts().length;
    var tpl = page ? detailTemplates(body) : "";
    if (!page) body = body.replace(/ data-open='([^']*)'/g, function (_, k) { /* PNG / PDF: a post keeps its first reference link, made clickable in the PDF */
      var p = k[0] === "p" ? byId(k.slice(2)) : null, u = p ? refsOf(p.ref).filter(function (x) { return /^https?:\/\//i.test(x); })[0] || (/^https?:\/\//i.test(p.cover || "") ? p.cover : "") : "";
      return u ? " data-href='" + esc(u) + "'" : "";
    }).replace(/<button type='button'/g, "<div").replace(/<\/button>/g, "</div>");
    var legend = legendHtml();
    var r0 = rangeDays(), ne = 0; if (show.events) for (var dd = parse(r0[0]); ymd(dd) <= r0[1]; dd = addDays(dd, 1)) ne += evsOn(ymd(dd)).filter(function (e) { return occ(e, ymd(dd)) === ymd(dd); }).length;
    var sheet = "<div class='xsheet cc'><div class='xs-h'><div><h1>Content Calendar</h1><div class='xs-s'>" + esc(heading()) + "<span class='xc-p'>" + esc(", " + n + (n === 1 ? " post" : " posts")) + "</span>" + (ne ? "<span class='xc-e'>" + esc(", " + ne + (ne === 1 ? " event" : " events")) + "</span>" : "") + "</div></div>" +
      (logo ? "<img class='xs-logo' src='" + logo + "' alt='Xpress Marketing'>" : "") + "</div>" + bar + "<div class='xs-lg'>" + legend + "</div>" + body +
      "<div class='xs-f'>Exported from Xpress Marketing on " + esc(longDate(ymd(new Date()))) + (page ? ". Click any post, event or holiday for its details." : "") + "</div>" +
      (page ? tpl + "<div id='cc-modal'><div class='cc-back' data-x='close'></div><div id='xm'></div></div>" : "") + "</div>";
    return "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" + esc("Content Calendar · " + heading()) + "</title>" + FONTS +
      "<style>" + XCSS + "\n" + (page ? XCSS_PAGE : XCSS_RASTER) + "</style></head><body" + (page ? " data-v='" + v0 + "' data-wi='" + wi + "' class='" + ["posts", "events", "holidays"].filter(function (k) { return !vis[k]; }).map(function (k) { return "hide-" + k; }).join(" ") + "'" : "") + ">" + sheet + (page ? "<script>" + XSCRIPT + "<\/script>" : "") + "</body></html>";
  }

  function lib(k) {
    if (LIBOK[k]()) return Promise.resolve();
    return libP[k] || (libP[k] = new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = LIBS[k]; s.onload = res;
      s.onerror = function () { delete libP[k]; rej(new Error("Couldn't load the " + (k === "jspdf" ? "PDF" : "image") + " library. Check your connection.")); };
      document.head.appendChild(s);
    }));
  }
  /* html2canvas only reads rgb()/hex colours. The browser hands back newer forms (color(srgb …), oklch(), and what color-mix()
     works out to), which make it stop with "unsupported color function". Each one is turned into rgba() first, by painting it
     on a 1×1 canvas and reading the pixel back. */
  var MODERN = /\b(?:color|color-mix|oklch|oklab|lab|lch|hwb)\((?:[^()]|\([^()]*\))*\)/g;
  function plainColors(d, w, root) {
    var cv = d.createElement("canvas"); cv.width = cv.height = 1; var cx = cv.getContext("2d", { willReadFrequently: true }), memo = {};
    function rgba(c) {
      if (memo[c]) return memo[c];
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
      var px = cx.getImageData(0, 0, 1, 1).data;
      return (memo[c] = "rgba(" + px[0] + "," + px[1] + "," + px[2] + "," + Math.round(px[3] / 255 * 1000) / 1000 + ")");
    }
    function fix(v) { return v && v.indexOf("(") > -1 && MODERN.test(v) ? v.replace(MODERN, rgba) : null; }
    var P = ["color", "background-color", "background-image", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "outline-color", "text-decoration-color", "box-shadow", "text-shadow", "fill", "stroke", "caret-color", "column-rule-color"];
    var extra = [], n = 0;
    [root].concat([].slice.call(root.querySelectorAll("*"))).forEach(function (el) {
      var cs = w.getComputedStyle(el);
      P.forEach(function (k) { MODERN.lastIndex = 0; var v = fix(cs.getPropertyValue(k)); if (v != null) el.style.setProperty(k, v, "important"); });
      ["::before", "::after"].forEach(function (ps) { /* pseudo-elements can't take inline styles: they get a rule of their own */
        var pc = w.getComputedStyle(el, ps); if (!pc || pc.content === "none" || pc.content === "normal") return;
        var rule = []; P.forEach(function (k) { MODERN.lastIndex = 0; var v = fix(pc.getPropertyValue(k)); if (v != null) rule.push(k + ":" + v + " !important"); });
        if (rule.length) { var id = el.getAttribute("data-xc") || ("x" + (++n)); el.setAttribute("data-xc", id); extra.push("[data-xc='" + id + "']" + ps + "{" + rule.join(";") + "}"); }
      });
    });
    if (extra.length) { var st = d.createElement("style"); st.textContent = extra.join("\n"); d.head.appendChild(st); }
  }
  function raster(html) { /* the sheet is laid out in an off-screen frame exactly 1400px wide, so the picture never depends on the window size or theme */
    return lib("html2canvas").then(function () {
      return new Promise(function (res, rej) {
        var f = document.createElement("iframe"); f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
        f.style.cssText = "position:fixed;left:-20000px;top:0;width:" + SHEET_W + "px;height:1000px;border:0;opacity:0;pointer-events:none";
        function done(fn, v) { if (f.parentNode) f.parentNode.removeChild(f); fn(v); }
        f.onload = function () {
          var d = f.contentDocument, w = f.contentWindow, links = [];
          (d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve()).then(function () { return new Promise(function (r) { setTimeout(r, 150); }); }).then(function () {
            var sheet = d.querySelector(".xsheet");
            [].forEach.call(d.querySelectorAll("svg"), function (s) { s.style.color = w.getComputedStyle(s).color; }); /* currentColor does not survive being drawn as an image */
            plainColors(d, w, sheet);
            var H = Math.ceil(sheet.getBoundingClientRect().height); f.style.height = H + "px";
            var sr = sheet.getBoundingClientRect(); links = [].map.call(d.querySelectorAll("[data-href]"), function (el) { var r = el.getBoundingClientRect(); return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height, url: el.getAttribute("data-href") }; });
            return window.html2canvas(sheet, { scale: Math.min(2, Math.sqrt(16e6 / (SHEET_W * H))), backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: SHEET_W, windowHeight: H });
          }).then(function (c) { var sr = f.contentDocument.querySelector(".xsheet").getBoundingClientRect(); c._links = links; c._cssW = sr.width; done(res, c); }, function (e) { done(rej, e); });
        };
        f.srcdoc = html; document.body.appendChild(f);
      });
    });
  }
  function saveFile(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function toPdf(canvas, name) { /* one page: A4 landscape wide, growing taller when the sheet needs it, so no post is ever cut across two pages */
    return lib("jspdf").then(function () {
      var W = 297, h = W * canvas.height / canvas.width, ph = Math.max(210, h);
      var pdf = new window.jspdf.jsPDF({ orientation: W >= ph ? "l" : "p", unit: "mm", format: [W, ph], compress: true });
      pdf.setProperties({ title: "Content Calendar · " + heading() });
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, W, h);
      var k = W / (canvas._cssW || SHEET_W); /* the picture can't hold links, so each post gets a link area over it that opens its reference */
      (canvas._links || []).forEach(function (l) { pdf.link(l.x * k, l.y * k, l.w * k, l.h * k, { url: l.url }); });
      pdf.save(name + ".pdf");
    });
  }
  function setBusy(t) { var b = $("#cc-dlb"), l = $("#cc-dll"); if (b) { b.disabled = !!t; b.classList.toggle("busy", !!t); b.title = t || "Download"; } if (l) l.textContent = t || "Download"; }
  function exportAs(fmt) {
    if (exporting || ["html", "pdf", "png"].indexOf(fmt) < 0) return;
    var real = show, html = fmt === "html", ALL = { posts: 1, events: 1, holidays: 1 };
    exporting = true; var v0 = view, c0 = cur, name = fileBase(), up = fmt.toUpperCase(), urls;
    if (html) show = ALL; try { urls = thumbUrls(html); } finally { show = real; }
    setBusy("Preparing " + up + "…");
    Promise.all(urls.map(function (u) { return toData(u); })).then(function (arr) {
      var emb = {}; urls.forEach(function (u, i) { if (arr[i]) emb[u] = arr[i]; });
      return toData(LOGO, 4000).then(function (logo) {
        var sv = view, sc = cur; view = v0; cur = c0; /* build the sheet for the view that was on screen when Download was clicked */
        if (html) show = ALL;
        try { return docHtml(emb, logo, html, real); } finally { view = sv; cur = sc; show = real; }
      });
    }).then(function (html) {
      if (fmt === "html") { saveFile(new Blob([html], { type: "text/html;charset=utf-8" }), name + ".html"); return; }
      return raster(html).then(function (canvas) {
        if (fmt === "pdf") return toPdf(canvas, name);
        return new Promise(function (res, rej) { canvas.toBlob(function (b) { b ? res(b) : rej(new Error("The image was too large to create.")); }, "image/png"); }).then(function (b) { saveFile(b, name + ".png"); });
      });
    }).then(function () { setStatus("Saved " + name + "." + fmt); }, function (e) { setStatus("Couldn't export " + up + " (" + (e && e.message || "unknown error") + ").", true); })
      .then(function () { exporting = false; setBusy(""); });
  }
  /* calendar settings (gear): what shows on the calendar, time included */
  function toggleCfg(force, sel) {
    sel = sel || "#cc-cfgw";
    var w = $(sel); if (!w) return;
    var on = force === undefined ? !w.classList.contains("open") : force;
    if (on) [].forEach.call(document.querySelectorAll(".cc-cfgw.open"), function (o) { if (o !== w) { o.classList.remove("open"); o.querySelector(".cc-gear").setAttribute("aria-expanded", "false"); } });
    w.classList.toggle("open", on); w.querySelector(".cc-gear").setAttribute("aria-expanded", on ? "true" : "false");
  }
  addEventListener("click", function (e) { var w = e.target.closest && e.target.closest(".cc-cfgw"); [].forEach.call(document.querySelectorAll(".cc-cfgw.open"), function (o) { if (o !== w) { o.classList.remove("open"); o.querySelector(".cc-gear").setAttribute("aria-expanded", "false"); } }); });
  addEventListener("keydown", function (e) { if (e.key === "Escape") { toggleCfg(false); toggleCfg(false, "#cc-calw"); } });
  /* calendars: switches, colour swatches and the dot on the filter button when some calendars are hidden */
  function calUi() {
    [].forEach.call(document.querySelectorAll(".cc-cal"), function (b) { var on = !!calOn[b.getAttribute("data-k")]; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    [].forEach.call(document.querySelectorAll("[data-csw]"), function (i) { i.style.background = cfill(i.getAttribute("data-csw")); });
    [].forEach.call(document.querySelectorAll("[data-calc]"), function (i) { if (document.activeElement !== i) i.value = cfill(i.getAttribute("data-calc")); });
    [].forEach.call(document.querySelectorAll(".cc-sws"), function (b) { b.classList.toggle("on", cfill(b.getAttribute("data-k")) === b.getAttribute("data-c")); });
    var hid = CALK.filter(function (k) { return !calOn[k]; }), bd = $("#cc-calb"); if (bd) bd.hidden = !hid.length;
    var cb = document.querySelector("[data-act=cals]"); if (cb) cb.title = hid.length ? "Showing " + CALK.filter(function (k) { return calOn[k]; }).map(function (k) { return CALS[k][0]; }).join(" and ") : "Calendars to show";
  }
  var ccT = 0;
  function setCalCol(k, c) {
    if (!/^#[0-9a-f]{6}$/i.test(c || "")) return;
    calCol = Object.assign({}, calCol); calCol[k] = c.toLowerCase(); lset("xpm_cc_calcol", calCol); render();
    var h = $("#cc-cch"); clearTimeout(ccT);
    ccT = setTimeout(function () {
      if (h) h.textContent = "Saving…";
      apiPost({ action: "cal_colors", colors: calCol }).then(function (r) {
        if (!r.ok) throw new Error(r.error === "Unknown action" ? "redeploy Code.gs as a new version" : r.error || "Unknown error");
        var h2 = $("#cc-cch"); if (h2) h2.textContent = "Saved for everyone.";
      }).catch(function (e) { var h2 = $("#cc-cch"); if (h2) { h2.textContent = "Couldn't save: " + e.message; h2.classList.add("err"); } });
    }, 500);
  }
  document.addEventListener("change", function (e) { var k = e.target.getAttribute && e.target.getAttribute("data-calc"); if (k && canEdit()) setCalCol(k, e.target.value); });

  /* ---------- drag a post to another day ---------- */
  var DG = null;
  function dropMark(day) { [].forEach.call(document.querySelectorAll(".cc-drop"), function (x) { if (x.getAttribute("data-dd") !== day) x.classList.remove("cc-drop"); }); if (day) [].forEach.call(document.querySelectorAll("[data-dd='" + day + "']"), function (x) { x.classList.add("cc-drop"); }); }
  function dragDone() { DG = null; dropMark(""); document.body.classList.remove("cc-dnd"); [].forEach.call(document.querySelectorAll(".cc-dragging"), function (x) { x.classList.remove("cc-dragging"); }); }
  $("#main").addEventListener("dragstart", function (e) {
    var c = e.target.closest && e.target.closest("[draggable][data-id]"); if (!c || !canEdit()) return;
    DG = c.getAttribute("data-id"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", DG); } catch (x) {}
    setTimeout(function () { c.classList.add("cc-dragging"); document.body.classList.add("cc-dnd"); }, 0);
  });
  $("#main").addEventListener("dragover", function (e) { if (!DG) return; var t = e.target.closest && e.target.closest("[data-dd]"); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; dropMark(t.getAttribute("data-dd")); });
  $("#main").addEventListener("drop", function (e) { if (!DG) return; var t = e.target.closest && e.target.closest("[data-dd]"), id = DG; dragDone(); if (!t) return; e.preventDefault(); movePost(id, t.getAttribute("data-dd")); });
  $("#main").addEventListener("dragend", dragDone);
  function movePost(id, day) {
    var p = byId(id); if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(day) || p.date === day) return;
    var q = Object.assign({}, p, { date: day }), i = posts.indexOf(p);
    posts[i] = q; render(); setStatus("Moving “" + (p.title || "Untitled post") + "” to " + longDate(day) + "…");
    apiPost({ action: "calendar_save", post: q }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      lset("xpm_cc_posts", posts); setStatus("");
      if (arUrl() && ARL[id] !== null) { postSync(p, q); if (ARL[id]) ARL[id].date = day; } /* its asset request follows, when there is one */
    }).catch(function (e) { var j = posts.indexOf(q); if (j > -1) posts[j] = p; render(); setStatus("Couldn't move the post (" + e.message + ").", true); alert("Couldn't move the post: " + e.message); });
  }

  function toggleDl() { var d = $("#cc-dl"); if (!d || exporting) return; var on = d.classList.toggle("open"); $("#cc-dlb").setAttribute("aria-expanded", on ? "true" : "false"); }
  function closeDl() { var d = $("#cc-dl"); if (d) { d.classList.remove("open"); $("#cc-dlb").setAttribute("aria-expanded", "false"); } }
  addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest("#cc-dl")) closeDl(); if (!e.target.closest || !e.target.closest("#cc-js")) closeJs(); });
  function toggleJs() { var d = $("#cc-js"); if (!d) return; var on = d.classList.toggle("open"); $("#cc-jsb").setAttribute("aria-expanded", on ? "true" : "false"); }
  function closeJs() { var d = $("#cc-js"); if (d) { d.classList.remove("open"); $("#cc-jsb").setAttribute("aria-expanded", "false"); } }
  document.addEventListener("change", function (e) { if (e.target.id === "cc-jsf") { var f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) importFile(f); } });
  addEventListener("keydown", function (e) { if (e.key === "Escape") closeJs(); });

  /* ---------- month JSON: export, import, clear ----------
     File: { app: "Xpress MKT Content Calendar", version: 1, month: "2026-12", calendars: ["pax", …], posts: [{ date, time, title, type,
       channels[], stories[], cal, status, ref, cover, caption, notes, social }] }. IDs aren't kept: imported posts always get new ones. */
  var JKEYS = ["date", "time", "title", "type", "channels", "stories", "cal", "status", "ref", "cover", "caption", "notes", "social"];
  function shownCals() { return CALK.filter(function (k) { return calOn[k]; }); }
  function monthShown() { var ym = curYm(); return posts.filter(function (p) { return String(p.date).slice(0, 7) === ym && calOn[calOf(p)]; }).sort(function (a, b) { return (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")); }); }
  function exportMonth() {
    var ym = curYm(), list = monthShown(), cs = shownCals();
    if (!list.length) { alert("There are no posts in " + ymLabel(ym) + (cs.length < 3 ? " in " + cs.map(function (k) { return CALS[k][0]; }).join(" or ") : "") + " to export."); return; }
    var out = { app: "Xpress MKT Content Calendar", version: 1, month: ym, calendars: cs, exported: new Date().toISOString(),
      posts: list.map(function (p) { var o = {}; JKEYS.forEach(function (k) { o[k] = k === "cal" ? calOf(p) : k === "status" ? stName(p) : p[k] == null ? (k === "channels" || k === "stories" ? [] : "") : p[k]; }); return o; }) };
    var blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }), a = document.createElement("a"), u = URL.createObjectURL(blob);
    a.href = u; a.download = "Content Calendar " + ym + (cs.length < 3 ? " " + cs.map(function (k) { return CALS[k][0]; }).join(" ") : "") + ".json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    setStatus("Exported " + list.length + (list.length === 1 ? " post" : " posts") + " from " + ymLabel(ym) + ".");
  }
  function normPost(x) {
    if (!x || typeof x !== "object") return null;
    var d = String(x.date || "").trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !parse(d)) return null;
    var chs = (Array.isArray(x.channels) ? x.channels : String(x.channels || "").split(/[,\s]+/)).map(function (c) { return String(c).toLowerCase().trim(); }).filter(function (c) { return CHS[c]; });
    var sts = (Array.isArray(x.stories) ? x.stories : []).map(function (c) { return String(c).toLowerCase(); }).filter(function (c) { return STCH.indexOf(c) > -1; });
    var ty = String(x.type || "").toLowerCase(); ty = /video|reel/.test(ty) ? "video" : /carousel|album|slide/.test(ty) ? "carousel" : "image";
    var t = String(x.time || "").trim(), cal = String(x.cal || "").toLowerCase();
    return { date: d, time: /^\d{1,2}:\d{2}$/.test(t) ? t : "", title: String(x.title || "").trim().slice(0, 300) || "Untitled post", type: ty, channels: chs.length ? chs : ["facebook"], stories: sts, story: sts.length > 0,
      cal: CALS[cal] ? cal : /driver|dax/.test(cal) ? "dax" : /community|com/.test(cal) ? "com" : "pax", status: String(x.status || "").trim() || stList()[0],
      ref: String(x.ref || ""), cover: /^https?:\/\//i.test(String(x.cover || "")) ? String(x.cover) : "", caption: String(x.caption || ""), notes: String(x.notes || ""), social: /^https?:\/\//i.test(String(x.social || "")) ? String(x.social) : "" };
  }
  var JI = null;
  function importFile(file) {
    var rd = new FileReader();
    rd.onload = function () {
      var j; try { j = JSON.parse(String(rd.result || "")); } catch (e) { alert(file.name + " isn't valid JSON."); return; }
      var raw = Array.isArray(j) ? j : j && Array.isArray(j.posts) ? j.posts : null;
      if (!raw) { alert(file.name + " has no posts. It needs a \"posts\" list, like the file Export month makes."); return; }
      var list = raw.map(normPost).filter(Boolean), bad = raw.length - list.length;
      if (!list.length) { alert("None of the posts in " + file.name + " have a valid date (yyyy-mm-dd)."); return; }
      JI = { name: file.name, list: list, bad: bad, cal: "", mode: "add", busy: false, err: "" }; jiDraw();
    };
    rd.readAsText(file);
  }
  function jiTarget() { return JI.list.map(function (p) { return Object.assign({}, p, { cal: JI.cal || p.cal }); }); }
  function jiDraw() {
    var l = jiTarget(), ms = {}, cs = {}; l.forEach(function (p) { ms[p.date.slice(0, 7)] = 1; cs[p.cal] = (cs[p.cal] || 0) + 1; });
    var months = Object.keys(ms).sort(), old = posts.filter(function (p) { return ms[String(p.date).slice(0, 7)] && cs[calOf(p)]; });
    var h = "<div class='cc-mh'><div><h2>Import posts</h2><div class='cc-hint' style='margin-top:4px'>" + esc(JI.name) + "</div></div><button type='button' class='cc-x' data-m='close' aria-label='Close'>×</button></div><div class='cc-mb'>" +
      "<div class='cc-f'><span class='lb'>In the file</span><div class='v'>" + l.length + (l.length === 1 ? " post" : " posts") + " in " + months.map(ymLabel).join(", ") + (JI.bad ? " · " + JI.bad + " skipped (no valid date)" : "") + "</div></div>" +
      "<div class='cc-f'><span class='lb'>Calendar</span><div class='cc-row cc-calsel'>" + [["", "As in the file"]].concat(CALK.map(function (k) { return [k, calName(k)]; })).map(function (o) { return "<label class='cc-chk" + (o[0] ? " cc-calc' style='--cf:" + cfill(o[0]) : "") + "'><input type='radio' name='jic' value='" + o[0] + "'" + (JI.cal === o[0] ? " checked" : "") + "> " + esc(o[1]) + "</label>"; }).join("") + "</div>" +
        "<span class='cc-hint'>" + CALK.filter(function (k) { return cs[k]; }).map(function (k) { return cs[k] + " to " + CALS[k][0]; }).join(", ") + "</span></div>" +
      "<div class='cc-f'><span class='lb'>Posts already there</span><div class='cc-yn'><label><input type='radio' name='jim' value='add'" + (JI.mode === "add" ? " checked" : "") + "> Keep them, add these alongside</label><label><input type='radio' name='jim' value='replace'" + (JI.mode === "replace" ? " checked" : "") + "> Replace them</label></div>" +
        "<span class='cc-hint'>" + (old.length ? old.length + (old.length === 1 ? " post is" : " posts are") + " already in " + months.map(ymLabel).join(", ") + " for " + CALK.filter(function (k) { return cs[k]; }).map(function (k) { return CALS[k][0]; }).join(" and ") + "." + (JI.mode === "replace" ? " They'll be deleted; any asset requests linked to them stay in the sheet." : "") : "No posts there yet for these calendars.") + "</span></div>" +
      "<div class='cc-err' role='alert'>" + esc(JI.err) + "</div></div><div class='cc-mf'><button type='button' class='btn' data-m='close'>Cancel</button><button type='button' class='btn pri' data-m='ji-go'" + (JI.busy ? " disabled" : "") + ">" + (JI.busy ? "Importing…" : "Import " + l.length + (l.length === 1 ? " post" : " posts")) + "</button></div>";
    openModal(h);
    [].forEach.call(modal.querySelectorAll("input[name=jic]"), function (i) { i.onchange = function () { JI.cal = i.value; jiDraw(); }; });
    [].forEach.call(modal.querySelectorAll("input[name=jim]"), function (i) { i.onchange = function () { JI.mode = i.value; jiDraw(); }; });
  }
  function jiGo() {
    if (!JI || JI.busy) return;
    var l = jiTarget().map(function (p) { return Object.assign(p, { id: newId() }); }), ms = {}, cs = {};
    l.forEach(function (p) { ms[p.date.slice(0, 7)] = 1; cs[p.cal] = 1; });
    var del = JI.mode === "replace" ? posts.filter(function (p) { return ms[String(p.date).slice(0, 7)] && cs[calOf(p)]; }).map(function (p) { return p.id; }) : [];
    if (del.length && !confirm("Delete " + del.length + (del.length === 1 ? " post" : " posts") + " and import " + l.length + " in their place?")) return;
    JI.busy = true; JI.err = ""; jiDraw(); setStatus("Importing…");
    apiPost({ action: "calendar_bulk", del: del, save: l }).then(function (r) {
      if (!r.ok) throw new Error(r.error === "Unknown action" ? "redeploy Code.gs as a new version" : r.error || "Unknown error");
      var gone = {}; del.forEach(function (x) { gone[x] = 1; });
      posts = posts.filter(function (p) { return !gone[p.id]; }).concat(l); lset("xpm_cc_posts", posts);
      l.forEach(function (p) { if (!calOn[p.cal]) calOn[p.cal] = 1; }); lset("xpm_cc_cals", calOn);
      cur = parse(l[0].date) || cur; cur = new Date(cur.getFullYear(), cur.getMonth(), 1);
      JI = null; closeModal(); render(); setStatus("Imported " + r.saved + (r.saved === 1 ? " post" : " posts") + (r.deleted ? ", replaced " + r.deleted : "") + ".");
    }).catch(function (e) { JI.busy = false; JI.err = "Couldn't import: " + e.message; jiDraw(); setStatus(""); });
  }
  function clearMonth() {
    var ym = curYm(), list = monthShown(), cs = shownCals();
    if (!list.length) { alert("There are no posts to clear in " + ymLabel(ym) + "."); return; }
    var which = cs.length < 3 ? " in " + cs.map(function (k) { return CALS[k][0]; }).join(" and ") : "";
    if (!confirm("Delete all " + list.length + (list.length === 1 ? " post" : " posts") + which + " in " + ymLabel(ym) + "?\n\nThey're removed from the Calendar tab. Hidden calendars aren't touched. Linked asset requests stay in the Asset Requests sheet. Export the month first if you want a copy.")) return;
    setStatus("Clearing…");
    var ids = list.map(function (p) { return p.id; });
    apiPost({ action: "calendar_bulk", del: ids, save: [] }).then(function (r) {
      if (!r.ok) throw new Error(r.error === "Unknown action" ? "redeploy Code.gs as a new version" : r.error || "Unknown error");
      var gone = {}; ids.forEach(function (x) { gone[x] = 1; }); posts = posts.filter(function (p) { return !gone[p.id]; }); lset("xpm_cc_posts", posts);
      render(); setStatus("Cleared " + r.deleted + (r.deleted === 1 ? " post" : " posts") + " from " + ymLabel(ym) + ".");
    }).catch(function (e) { setStatus("Couldn't clear the month (" + e.message + ").", true); });
  }
  addEventListener("keydown", function (e) { if (e.key === "Escape") closeDl(); });

  /* ---------- start ---------- */
  XPM.reentrant = true;
  XPM.wipeOnSignOut(["xpm_cc_events"]);
  XPM.onLock(function () { posts = []; events = []; closeModal(); $("#main").innerHTML = ""; });
  /* the Asset Requests Status dropdown, so the calendar offers the same statuses */
  function loadStatuses() {
    if (!arUrl()) return;
    arPost({ action: "lookup", ids: [] }).then(function (r) {
      if (!r.statuses || !r.statuses.length || JSON.stringify(r.statuses) === JSON.stringify(arSt)) return;
      arSt = r.statuses; lset("xpm_cc_arst", arSt); render();
    }).catch(function () {});
  }
  XPM.ready(function () { posts = ls("xpm_cc_posts", []); events = ls("xpm_cc_events", []); render(); load(); loadStatuses(); arLoad(); });
})();
