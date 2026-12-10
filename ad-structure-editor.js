/* Xpress Marketing: Ad Structure Editor (standalone page; sign-in and sidebar come from shell.js).
   Plan tree: Total budget > Channel > Campaign > Ad set > Ad. Everything is editable, saved in this browser,
   and can be exported as a standalone HTML, PDF or PNG (without editing controls). */
(function () {
  "use strict";
  function $(s) { return document.querySelector(s); }
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }

  /* ---------- model ---------- */
  var KEY = "xpm_adstruct", LV = ["Total budget", "Channel", "Campaign", "Ad set", "Ad"], CHILD = ["channel", "campaign", "ad set", "ad"];
  var PAL = ["#1f4e79", "#b45f06", "#134f5c", "#404040", "#5b2c83", "#a61c3c", "#38761d", "#7f6000"], FN = { aw: "Awareness", ac: "Acquisition" };
  var S, IDX = new Map(), VT = 0, PICK = null;
  /* VIEW: a view-only account. It sees the one structure the admin shares with everyone (read-only), can open requests and
     fill in their output link, and can export. SHARE = which structure is shared and whether its budgets are hidden. */
  var VIEW = !(XPM.can ? XPM.can("ads") : true), SHARE = (XPM.app && XPM.app().share) || {};
  var HIDEV = ls("xpm_ase_hidev", false); /* "Hide budgets" on screen (anyone) */
  function budHidden() { return HIDEV || (VIEW && SHARE.hideBudget); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function uid() { return "n" + (++S.nid); }
  function mk(name, budget, fields, kids, x) { return Object.assign({ id: uid(), name: name, budget: budget || "", fields: (fields || []).map(function (f) { return { k: f[0], v: f[1] }; }), kids: kids || [] }, x || {}); }
  function pnum(s) {
    var m = /^\s*[₱$]?\s*([\d,]*\.?\d+)\s*([kKmM])?\s*$/.exec(String(s == null ? "" : s).replace(/PHP/i, ""));
    if (!m) return NaN; var v = parseFloat(m[1].replace(/,/g, "")); if (m[2]) v *= /k/i.test(m[2]) ? 1e3 : 1e6; return v;
  }
  function peso(n) { return "₱" + (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  function defaults() {
    S = { nid: 0, title: "Campaign Structure Hierarchy – December 2026", sub: "Channel › Campaign › Ad Set › Ad. Budgets are checked against the level above.", filter: "all", refs: [{ label: "Apple Ads – App Store", url: "https://ads.apple.com/app-store" }] };
    var ad = function (n, cr, ex) { return mk(n, "", [["Creatives", cr]].concat(ex || [])); };
    var AW1 = function () { return ad("Manila Ad", "AW1.1–AW1.5 · 5 creatives"); }, AIR = function () { return ad("Airport Ad", "AW4B.1–AW4C.2 · 4 creatives"); },
      AW2 = function () { return ad("Bataan Ad", "AW2.1–AW2.4 · 4 creatives"); }, AW3 = function () { return ad("Pampanga Ad", "AW3.1–AW3.4 · 4 creatives"); }, AW4 = function () { return ad("Boracay Ad", "AW4A.1–AW4A.2 · 2 creatives"); },
      CBD = function () { return ad("CBD Ad", "AC2.1–AC2.4 · 4 creatives"); }, MNL = function () { return ad("Manila Ad", "AC1.1–AC1.5 · 5 creatives"); },
      BAT = function () { return ad("Bataan Ad (was “Bataan AW”)", "AC6 · 1 creative", [["Offer", "Welcome100 first car ride; code WELCOME50 twice"]]); };
    var awSets = function () { return [mk("Metro Manila", "₱25,000", [], [AW1(), AIR()]), mk("Bataan", "₱7,500", [], [AW2()]), mk("Pampanga", "₱10,000", [], [AW3()]), mk("Boracay", "₱7,500", [], [AW4()])]; };
    var acSets = function () { return [mk("Metro Manila / CBD", "₱100,000", [], [CBD(), MNL()]), mk("Bataan", "₱50,000", [], [BAT()])]; };
    var apple = function (n, a) { return mk(n, "₱37,500", [["Goal", "Maximize Conversions tCPA"], ["Audience", "All genders 25+ Metro Manila"]], [mk("Ad set", "", [], [a])], { f: "ac" }); };
    var root = mk("Total Media Budget", "₱1,000,000", [], [
      mk("Meta Ads", "₱250,000", [], [
        mk("Awareness December", "₱50,000", [["Goal", "Maximize Reach ABO"], ["Audience", "All genders 25+"], ["Location", "Metro Manila, Bataan (Cabog-Cabog +7mi), Pampanga (Angeles–San Fernando +10mi), Boracay"], ["Interests", "Ride hailing, taxi hailing"]], awSets(), { f: "aw" }),
        mk("App Install December (Acqui)", "₱150,000", [["Goal", "Maximize App Installs"], ["Audience", "Lookalike App Installers + Registrations 3%"], ["Location", "Metro Manila, Bataan (Cabog-Cabog +7mi)"], ["Interests", "3% lookalike + page visit/engage 14D"]], acSets(), { f: "ac" }),
        mk("Retarget Campaign (Acqui)", "₱50,000", [["Goal", "Registrations without Booking"], ["Audience", "Signups (organic / paid) without created_booking"]], [mk("All", "₱50,000", [], [ad("Welcome vouchers", "No creative ID assigned yet")])], { f: "ac" })
      ], { c: PAL[0] }),
      mk("Google Ads", "₱300,000", [], [
        mk("UAC Install December", "₱300,000", [["Phase 1 goal", "Install Volume Bid"], ["➜ Phase 2 goal", "Installers most likely to do in-app action (Sign_up) – same budget, ad sets, ads"], ["Phase 2 trigger", "Must reach 10–20 registrations/day consistently for 30D"], ["Audience", "Custom segment: interest + people who also use Grab taxi, inDrive, GreenGSM"]],
          [mk("Metro Manila", "₱250,000", [], [CBD(), MNL()]), mk("Bataan", "₱50,000", [], [BAT()])], { f: "ac" })
      ], { c: PAL[1] }),
      mk("TikTok Ads", "₱50,000", [], [mk("Awareness December", "₱50,000", [["Goal", "Maximize reach"], ["Audience", "All genders 18-44 from Metro Manila, Bataan, Pampanga, Aklan"]], awSets(), { f: "aw" })], { c: PAL[2] }),
      mk("Apple Ads", "₱150,000", [["Ref", "ads.apple.com/app-store"]], [apple("Today Tab", AW1()), apple("Search Tab", AW1()), apple("Search Results", MNL()), apple("Product Pages", AW1())], { c: PAL[3] }),
      mk("Pokkt Ads", "₱250,000", [], [mk("Pokkt Campaign", "₱250,000", [["Details", "TBD – not yet defined"]], [], { f: "ac" })], { c: PAL[4] })
    ]);
    root.kids[3].kids.forEach(function (c) { c.kids[0].fields = []; });
    root.kids[3].kids[2].kids[0].kids[0].name = "AC Manila Ad"; [0, 1, 3].forEach(function (i) { root.kids[3].kids[i].kids[0].kids[0].name = "AW Manila Ad"; });
    S.root = root;
  }
  function reindex() { IDX.clear(); (function w(n, p, d) { IDX.set(n.id, { n: n, p: p, d: d }); n.kids.forEach(function (k) { w(k, n, d + 1); }); })(S.root, null, 0); }
  function colorOf(id) { var x = IDX.get(id); while (x) { if (x.n.c) return x.n.c; x = x.p && IDX.get(x.p.id); } return null; }
  function onColor(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return "#fff"; var v = parseInt(m[1], 16); return (0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) > 150 ? "#111" : "#fff"; }
  function vis(n, d) {
    var ks = n.kids;
    if (S.filter !== "all") { if (d === 1) ks = ks.filter(function (c) { return c.f === S.filter; }); else if (d === 0) ks = ks.filter(function (ch) { return ch.kids.some(function (c) { return c.f === S.filter; }); }); }
    return ks;
  }
  function campaigns(n, d) { return d === 1 ? vis(n, 1) : d === 0 ? [].concat.apply([], vis(n, 0).map(function (ch) { return vis(ch, 1); })) : []; }
  /* campaign budgets by funnel, across every channel (filters ignored) */
  function fsum() { var s = { aw: 0, ac: 0, none: 0 }; S.root.kids.forEach(function (ch) { ch.kids.forEach(function (c) { var v = pnum(c.budget); if (isFinite(v)) s[c.f || "none"] += v; }); }); return s; }
  /* Total budget card while filtered to one funnel: the other funnel and the actual total, in a small field under the amount */
  function rootFilterHTML() {
    var s = fsum(), o = S.filter === "aw" ? "ac" : "aw", tot = pnum(S.root.budget), t = isFinite(tot) ? tot : s.aw + s.ac + s.none;
    return "<i>" + FN[o] + ":</i> " + peso(s[o]) + (s.none ? "<br><i>Funnel not set:</i> " + peso(s.none) : "") + "<br><i>Actual total:</i> " + peso(t) + (isFinite(tot) ? "" : " (sum of campaigns)");
  }
  function calcHTML(n, d) {
    if (d === 0 && S.filter !== "all") return rootFilterHTML();
    var s = { aw: 0, ac: 0 }; campaigns(n, d).forEach(function (c) { var v = pnum(c.budget); if (c.f && isFinite(v)) s[c.f] += v; });
    var parts = ["aw", "ac"].filter(function (f) { return s[f]; }).map(function (f) { return FN[f] + " " + peso(s[f]); }); if (!parts.length) return "";
    return "<i>Split:</i> " + parts.join(d === 0 ? "<br>" : " · ") + (d === 1 && VT ? " · " + Math.round((s.aw + s.ac) / VT * 100) + "% of view" : "");
  }
  function viewTotal() { var t = 0; campaigns(S.root, 0).forEach(function (c) { var v = pnum(c.budget); if (c.f && isFinite(v)) t += v; }); return t; }

  /* ---------- creatives on ads (n.cr) ----------
     Each row is one creative: { id, del (deliverables), refs, ins (instructions), type, media: { url, kind } }.
     A row with a deliverable is a request: "Save & send" puts it in the Asset Requests sheet (Purpose "Ad", matched by its id, so
     sending again updates the row). A row with only an image or video is just a creative shown on the card; no request is made.
     One request can sit on several ads: they share its id, saving it on one ad updates it on the others, and its Placement in the
     sheet lists every ad it is on. Uploads go to the shared Drive folder through Code.gs (same as the Content Calendar). */
  /* the Content Calendar's "image" icon, opening an ad's creatives and requests */
  var EYE = "<svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4.5' width='18' height='15' rx='3'/><circle cx='8.5' cy='9.5' r='1.6'/><path d='M3.5 16.5l4.6-4.4a1.6 1.6 0 0 1 2.2 0l3.2 3.1 2.2-2a1.6 1.6 0 0 1 2.2 0l2.6 2.5'/></svg>";
  var RASTER = false, EMB = {}, CR = null, CTYPES = ["Image", "Video", "Carousel"];
  var AR_COL = { "requested": "#e3e3e3", "awaiting approval": "#bfe1f6", "assigned": "#ffe5a0", "doing": "#ffe5a0", "revising": "#ffe5a0", "for posting": "#d4edbc", "posted": "#11734b", "done": "#11734b", "on hold": "#ffcfc9", "archived": "#b10202" };
  function crid() { return "ad" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function mThumb(u) {
    var x; u = String(u || "");
    if ((x = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]+)/.exec(u))) return "https://drive.google.com/thumbnail?id=" + x[1] + "&sz=w400";
    if ((x = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u))) return "https://i.ytimg.com/vi/" + x[1] + "/hqdefault.jpg";
    if (/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(u)) return u;
    return "";
  }
  function driveId(u) { var x = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]+)/.exec(String(u || "")); return x ? x[1] : ""; }
  /* where a picture leads when clicked: a Drive file opens in Drive's viewer, anything else opens as it is */
  function hrefOf(u) { var id = driveId(u); return id ? "https://drive.google.com/file/d/" + id + "/view" : String(u || ""); }
  function mVid(m) { return m && (m.kind === "video" || /youtu\.?be|vimeo\.com|\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(m.url)); }
  /* a creative is a video when its link says so, or when it is a Drive file on a row whose asset type is Video */
  /* A request's output in Asset Requests (a Drive file or a direct image / video link, not a folder) shows as its picture until
     the plan has its own, so an output added by anyone appears on every card and export. OUT = id → link, LOOK = id → request. */
  var OUT = {}, LOOK = {}, ARST = [], ARLS = { assignees: [], types: [] };
  function arLists(r) { if (r.statuses && r.statuses.length) ARST = r.statuses; if (r.assignees) ARLS.assignees = r.assignees; if (r.types) ARLS.types = r.types; }
  /* Ad Structure view-only locks the structure only. Requests follow the person's Asset Requests access: editors there can
     change every field of a request from here too; everyone else its status and output link. */
  function reqEdit() { return XPM.can ? XPM.can("assets") : true; }
  function mediaOf(c) { if (c && c.media && c.media.url) return c.media; var u = c && OUT[c.id]; return u ? { url: u, kind: "" } : null; }
  function isVid(c) { var m = mediaOf(c); return !!(c && m && (mVid(m) || (c.type === "Video" && driveId(m.url)))); }
  /* the round play badge on video tiles (images get none) */
  var PLAY = "<span class='xc-play' aria-hidden='true'><svg viewBox='0 0 24 24'><path d='M9 6.8v10.4a.9.9 0 0 0 1.37.77l8.2-5.2a.9.9 0 0 0 0-1.54l-8.2-5.2A.9.9 0 0 0 9 6.8z' fill='#fff'/></svg></span>";
  /* c = the creative; key + ix = which list and position the preview popup opens on (an ad's id, or "cr" for the creatives dialog).
     Clicking opens the popup in the editor and in the HTML export alike; PNG / PDF keep a link to the file instead. */
  function mtile(c, more, ex, key, ix) {
    var m = mediaOf(c), t = mThumb(m.url), raw = !t && /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(m.url), h = hrefOf(m.url), v = isVid(c), pic;
    if (RASTER) pic = EMB[m.url] ? "<img src='" + EMB[m.url] + "' alt=''>" : "<span class='xc-ml'>" + (v ? "Video" : "Image") + "</span>"; /* PNG / PDF: pictures fetched beforehand as data: URLs */
    else pic = t ? "<img src='" + esc(t) + "' alt='' loading='lazy' referrerpolicy='no-referrer' onerror=\"this.remove()\">" : raw ? "<video src='" + esc(m.url) + "#t=0.5' muted preload='metadata'></video>" : "<span class='xc-ml'>Link</span>";
    var act = RASTER ? " data-href='" + esc(h) + "'" : more && !ex ? " data-act='eye'" : " data-lb='" + esc(key) + "' data-ix='" + ix + "' title='" + (v ? "Play" : "View larger") + "'";
    return "<a class='xc-mt" + (more ? " more" : "") + (v ? " vid" : "") + "' href='" + esc(h) + "'" + (RASTER ? "" : " target='_blank' rel='noopener noreferrer'") + act + ">" + pic +
      (v && !more ? PLAY : "") + (more ? "<span class='xc-more'>+" + more + "</span>" : "") + "</a>";
  }
  /* the creatives the popup steps through: those with an image or video, in the card's order */
  function lbItems(list) { return (list || []).filter(hasMedia).map(function (c, i) { return { u: mediaOf(c).url, v: isVid(c), t: String(c.del || "").trim() || "Creative " + (i + 1) }; }); }
  /* the Content Calendar's type icons: image, video, carousel */
  var TICO = {
    Image: "<rect x='3' y='4.5' width='18' height='15' rx='3'/><circle cx='8.5' cy='9.5' r='1.6'/><path d='M3.5 16.5l4.6-4.4a1.6 1.6 0 0 1 2.2 0l3.2 3.1 2.2-2a1.6 1.6 0 0 1 2.2 0l2.6 2.5'/>",
    Video: "<rect x='3' y='4.5' width='18' height='15' rx='3'/><path d='M10 9.2v5.6a.6.6 0 0 0 .9.5l4.6-2.8a.6.6 0 0 0 0-1l-4.6-2.8a.6.6 0 0 0-.9.5z' fill='currentColor'/>",
    Carousel: "<rect x='7' y='4.5' width='10' height='15' rx='2.5'/><path d='M3.5 8.5v7M20.5 8.5v7'/>"
  };
  function tico(t, sz) { return "<svg viewBox='0 0 24 24' width='" + (sz || 18) + "' height='" + (sz || 18) + "' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + (TICO[t] || TICO.Image) + "</svg>"; }
  function isReq(c) { return !!String(c.del || "").trim(); }
  function hasMedia(c) { return !!mediaOf(c); }
  /* a request with nothing attached yet: a dashed outline with its type icon; an orange dot until it has been sent to Asset Requests */
  function ptile(c, more, ex, nid) {
    var tip = (c.del || "Request").trim() + " · " + (c.type || "Image") + (c.date ? " · target " + c.date : "") + " · waiting for the asset · " + (c.sent ? "sent to Asset Requests" : "not sent yet");
    var inner = tico(c.type, 18) + (c.sent || more ? "" : "<i class='xc-ns'></i>") + (more ? "<span class='xc-more'>+" + more + "</span>" : "");
    return ex || RASTER ? "<span class='xc-mt xc-pend" + (c.sent ? " sent" : "") + (more ? " more" : "") + "' title='" + esc(tip) + "'>" + inner + "</span>"
      : "<button type='button' class='xc-mt xc-pend" + (c.sent ? " sent" : "") + (more ? " more" : "") + "' data-act='" + (more ? "eye" : "req") + "' data-id='" + nid + "' data-cid='" + esc(c.id) + "' title='" + esc(tip) + "'>" + inner + "</button>";
  }
  /* cards show every creative ("Show all creatives", on by default) or 5 tiles with "+N" on the fifth. This browser only; exports follow it.
     Exports can also leave the creatives out ("Include creatives" in the Export menu) and hide every budget ("Hide budgets"). */
  var ALLCR = ls("xpm_ase_allcr", true), HIDEB = ls("xpm_ase_hidebud", false), INCCR = ls("xpm_ase_inccr", true);
  function crStrip(n, ex) {
    var cr = (n.cr || []).filter(function (c) { return hasMedia(c) || isReq(c); }); if (!cr.length) return "";
    var all = ALLCR || VIEW, lim = all ? cr.length : 5, mi = 0;
    var rq = cr.filter(isReq), pend = rq.filter(function (c) { return !hasMedia(c); }).length, uns = rq.filter(function (c) { return !c.sent; }).length, h = "";
    if (!ex || INCCR) h += "<div class='xc-media' data-id='" + n.id + "'>" + cr.slice(0, lim).map(function (c, i) {
      var more = !all && i === 4 && cr.length > 5 ? cr.length - 4 : 0;
      return hasMedia(c) ? mtile(c, more, ex, n.id, mi++) : ptile(c, more, ex, n.id);
    }).join("") + "</div>";
    if (rq.length) h += "<div class='xc-d'><i>Requests:</i> " + rq.length + (pend ? " · " + pend + " pending" : " · all done") + (uns ? " · <b class='xc-uns'>" + uns + " not sent</b>" : rq.length ? " · sent" : "") + "</div>";
    return h;
  }

  /* every ad (other than skip) that carries the creative with this id */
  function adsWith(id, skip) { var out = []; (function w(n, d) { if (d === 4 && n.id !== skip && (n.cr || []).some(function (c) { return c.id === id; })) out.push(n.id); n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0); return out; }
  /* ---------- creative preview popup ----------
     Self-contained on purpose: the HTML export writes this same function into the page, so the popup works there too.
     getList(key) returns the creatives to step through: [{ u: link, v: is a video, t: title }]. ‹ › and the arrow keys move, Esc closes. */
  function lightbox(doc, getList) {
    var box = doc.createElement("div"), L = [], ix = 0;
    box.className = "xc-lb"; box.hidden = true;
    box.innerHTML = "<div class='xc-lbin' role='dialog' aria-modal='true' aria-label='Creative preview'><button type='button' class='xc-lbx' aria-label='Close'>×</button>" +
      "<button type='button' class='xc-lbn p' aria-label='Previous'>‹</button><div class='xc-lbm'></div><button type='button' class='xc-lbn n' aria-label='Next'>›</button>" +
      "<div class='xc-lbf'><b class='xc-lbt'></b><span class='xc-lbc'></span><a class='xc-lbo' target='_blank' rel='noopener noreferrer'></a></div></div>";
    doc.body.appendChild(box);
    var q = function (s) { return box.querySelector(s); };
    function e(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function did(u) { var x = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]+)/.exec(u); return x ? x[1] : ""; }
    function body(it) {
      var u = it.u, id = did(u), yt = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u), vm = /vimeo\.com\/(?:[^?#]*\/)?(\d+)/.exec(u), fr = " allow='autoplay; encrypted-media; picture-in-picture; fullscreen' allowfullscreen";
      if (yt) return "<iframe src='https://www.youtube.com/embed/" + yt[1] + "?autoplay=1&rel=0'" + fr + " referrerpolicy='strict-origin-when-cross-origin'></iframe>";
      if (vm) return "<iframe src='https://player.vimeo.com/video/" + vm[1] + "?autoplay=1'" + fr + "></iframe>";
      if (id && it.v) return "<iframe src='https://drive.google.com/file/d/" + id + "/preview'" + fr + "></iframe>";
      if (id) return "<img src='https://drive.google.com/thumbnail?id=" + id + "&sz=w1600' alt='' referrerpolicy='no-referrer'>";
      if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u)) return "<video src='" + e(u) + "' controls autoplay playsinline></video>";
      if (/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(u)) return "<img src='" + e(u) + "' alt='' referrerpolicy='no-referrer'>";
      return "<p class='xc-lbe'>This link can't be previewed here. Use the link below.</p>";
    }
    function show() {
      var it = L[ix], id = did(it.u);
      q(".xc-lbm").innerHTML = body(it);
      var im = q(".xc-lbm img"); if (im) im.onerror = function () { q(".xc-lbm").innerHTML = "<p class='xc-lbe'>This file can't be previewed here. Use the link below.</p>"; };
      q(".xc-lbt").textContent = it.t || ""; q(".xc-lbc").textContent = L.length > 1 ? ix + 1 + " / " + L.length : "";
      var o = q(".xc-lbo"); o.href = id ? "https://drive.google.com/file/d/" + id + "/view" : it.u; o.textContent = id ? "Open in Drive ↗" : "Open original ↗";
      q(".xc-lbn.p").hidden = q(".xc-lbn.n").hidden = L.length < 2;
    }
    function open(list, i) { if (!list || !list.length) return; L = list; ix = Math.max(0, Math.min(list.length - 1, i || 0)); box.hidden = false; show(); q(".xc-lbx").focus(); }
    function close() { if (box.hidden) return false; box.hidden = true; q(".xc-lbm").innerHTML = ""; return true; }
    function go(d) { if (L.length < 2) return; ix = (ix + d + L.length) % L.length; show(); }
    box.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t === box || t.closest(".xc-lbx")) close(); else if (t.closest(".xc-lbn.p")) go(-1); else if (t.closest(".xc-lbn.n")) go(1);
    });
    doc.defaultView.addEventListener("keydown", function (ev) { /* capture phase: while open, these keys only drive the popup */
      if (box.hidden) return;
      if (ev.key === "Escape") { close(); ev.stopPropagation(); ev.preventDefault(); }
      else if (ev.key === "ArrowLeft") { go(-1); ev.stopPropagation(); ev.preventDefault(); }
      else if (ev.key === "ArrowRight") { go(1); ev.stopPropagation(); ev.preventDefault(); }
    }, true);
    doc.addEventListener("click", function (ev) {
      var t = ev.target.closest && ev.target.closest("[data-lb]"); if (!t) return;
      ev.preventDefault(); ev.stopPropagation(); open(getList(t.getAttribute("data-lb")), +t.getAttribute("data-ix") || 0);
    }, true);
    return { open: open, close: close };
  }
  var LBX = null;
  function lbList(key) { if (key === "cr") return CR ? lbItems(CR.rows) : []; var x = IDX.get(key); return x ? lbItems(x.n.cr) : []; }

  /* One card per row, all on the same grid so rows line up: handle | preview | details | status */
  function crRow(r, i) {
    var lk = (CR.look || {})[r.id], m = r.media && r.media.url ? r.media : null, also = adsWith(r.id, CR.id), rq = isReq(r), n = CR.rows.length;
    var st = lk && !lk.archived ? stSel(lk.status, "data-crst='" + i + "'") : lk ? "<span class='xc-crs' style='background:" + (AR_COL[String(lk.status).toLowerCase()] || "#e3e3e3") + ";color:" + (/^(posted|done|archived)$/i.test(lk.status) ? "#fff" : "#1d2a33") + "'>" + esc(lk.status || "Not set") + "</span>"
      : rq ? (r.sent ? "<span class='xc-crs'>Sent</span>" : "<span class='xc-crs ns'>Not sent yet</span>") : "<span class='xc-crs'>Creative only</span>";
    var pv = m ? "<div class='xc-crpv'>" + mtile(r, 0, false, "cr", CR.rows.slice(0, i).filter(hasMedia).length) + "</div><div class='xc-crpa'><button type='button' class='xc-lnk' data-cr='up' data-i='" + i + "'>Replace</button><button type='button' class='xc-lnk dng' data-cr='rmm' data-i='" + i + "'>Remove</button></div>"
      : "<button type='button' class='xc-crpv xc-crph' data-cr='up' data-i='" + i + "' title='Upload an image or video'>" + tico(r.type, 28) + "<span>Upload</span></button>" +
        "<input type='text' class='xc-in xc-crurl' data-k='url' placeholder='or paste a link' value='" + esc(r._url || "") + "'>";
    var due = r.date && r.date < new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) && !m;
    return "<div class='xc-crr' data-i='" + i + "'>" +
      "<div class='xc-crg'><button type='button' class='xc-ib xc-grip' data-crg='" + i + "' title='Drag to reorder' aria-label='Drag to reorder'><svg viewBox='0 0 16 16' width='14' height='14' fill='currentColor'>" + ICO.grip + "</svg></button><span class='xc-crn'>" + (i + 1) + "</span>" +
        "<button type='button' class='xc-ib' data-cr='mv' data-d='-1' data-i='" + i + "'" + (i ? "" : " disabled") + " title='Move up' aria-label='Move up'><svg viewBox='0 0 16 16' width='14' height='14' fill='currentColor' stroke='currentColor'>" + ICO.up + "</svg></button>" +
        "<button type='button' class='xc-ib' data-cr='mv' data-d='1' data-i='" + i + "'" + (i < n - 1 ? "" : " disabled") + " title='Move down' aria-label='Move down'><svg viewBox='0 0 16 16' width='14' height='14' fill='currentColor' stroke='currentColor'>" + ICO.down + "</svg></button></div>" +
      "<div class='xc-crm'>" + pv + "<input type='file' accept='image/*,video/mp4,video/quicktime,video/webm' data-file='" + i + "' hidden><span class='xc-upm' data-upm='" + i + "'></span></div>" +
      "<div class='xc-crb'><div class='xc-cr1'><label class='grow'><span>Deliverable</span><input type='text' class='xc-in' data-k='del' value='" + esc(r.del) + "' placeholder='e.g. 1:1 static, 9:16 reel (leave empty for a creative only)'></label>" +
        "<label><span>Target date</span><input type='date' class='xc-in" + (due ? " late" : "") + "' data-k='date' value='" + esc(r.date || "") + "'" + (due ? " title='Target date has passed'" : "") + "></label>" +
        "<label><span>Asset type</span><select class='xc-in' data-k='type'>" + CTYPES.map(function (t) { return "<option" + (r.type === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></label></div>" +
        "<div class='xc-cr2'><label><span>References</span><textarea class='xc-in' data-k='refs' rows='2' placeholder='Links, one per line'>" + esc(r.refs) + "</textarea></label>" +
        "<label><span>Instructions</span><textarea class='xc-in' data-k='ins' rows='2' placeholder='Dimensions, copy, etc.'>" + esc(r.ins) + "</textarea></label></div></div>" +
      "<div class='xc-cra'>" + st + (also.length ? "<span class='xc-shr' title='" + esc("Also on:\n" + also.map(pathOf).join("\n")) + "'>Also on " + also.length + (also.length === 1 ? " ad" : " ads") + "</span>" : "") +
        (lk && lk.output && !m ? "<button type='button' class='xc-lnk' data-cr='useout' data-i='" + i + "'>Use output</button>" : "") +
        "<button type='button' class='xc-lnk dng xc-crrm' data-cr='rm' data-i='" + i + "'>Remove row</button></div></div>";
  }
  /* reorder: ↑ / ↓, or drag a row by its grip */
  function crMove(from, to) {
    if (to < 0 || to >= CR.rows.length || from === to) return;
    crSync(); var r = CR.rows.splice(from, 1)[0]; CR.rows.splice(to, 0, r); crRender();
    var el = document.querySelector(".xc-crr[data-i='" + to + "']"); if (el) { el.classList.remove("xc-flash"); void el.offsetWidth; el.classList.add("xc-flash"); }
  }
  var RD = null;
  function rdStart(e, i) {
    e.preventDefault(); var box = $("#xc-crl"), row = box.querySelector(".xc-crr[data-i='" + i + "']");
    RD = { from: i, to: i, row: row }; row.classList.add("xc-src"); document.body.classList.add("xc-dragging");
  }
  function rdMove(e) {
    if (!RD) return; var rows = [].slice.call(document.querySelectorAll("#xc-crl .xc-crr")), y = e.clientY, to = rows.length;
    rows.forEach(function (r) { r.classList.remove("xc-drop-a", "xc-drop-b"); });
    for (var k = 0; k < rows.length; k++) { var b = rows[k].getBoundingClientRect(); if (y < b.top + b.height / 2) { to = k; break; } }
    RD.to = to; if (to < rows.length) rows[to].classList.add("xc-drop-b"); else rows[rows.length - 1].classList.add("xc-drop-a");
    var box = $("#xc-crl").closest(".xc-crbox"), bb = box.getBoundingClientRect(); if (y < bb.top + 60) box.scrollTop -= 12; else if (y > bb.bottom - 90) box.scrollTop += 12;
  }
  function rdEnd() {
    if (!RD) return; var d = RD; RD = null; document.body.classList.remove("xc-dragging");
    document.querySelectorAll("#xc-crl .xc-crr").forEach(function (r) { r.classList.remove("xc-drop-a", "xc-drop-b", "xc-src"); });
    var to = d.to > d.from ? d.to - 1 : d.to; crMove(d.from, to);
  }
  function crRender() {
    var box = $("#xc-crl"); if (!box || CR.drawing) return;
    CR.drawing = true; var ae = document.activeElement; if (ae && box.contains(ae)) ae.blur(); /* a focused box being removed would fire its change event again */
    try { crDraw(box); } finally { CR.drawing = false; }
  }
  function crDraw(box) {
    box.innerHTML = CR.rows.length ? CR.rows.map(crRow).join("") : "<p class='note' style='margin:6px 0'>No creatives yet. Add a row for each deliverable you need, or just attach an image or video.</p>";
    var n = CR.rows.filter(function (r) { return String(r.del || "").trim(); }).length, o = CR.rows.filter(function (r) { return !String(r.del || "").trim() && r.media && r.media.url; }).length;
    var pd = CR.rows.filter(function (r) { return isReq(r) && !hasMedia(r); }).length, ns = CR.rows.filter(function (r) { return isReq(r) && !r.sent; }).length;
    $("#xc-crsum").textContent = (n ? n + (n === 1 ? " request" : " requests") + (pd ? ", " + pd + " pending" : "") + (ns ? ", " + ns + " not sent" : "") : "No requests") + (o ? " · " + o + (o === 1 ? " creative only" : " creatives only") : "");
  }
  function openCr(id) {
    var x = IDX.get(id); if (!x) return;
    CR = { id: id, rows: JSON.parse(JSON.stringify(x.n.cr || [])), look: {} };
    $("#xc-crt").textContent = x.n.name || "Ad"; $("#xc-crp").textContent = pathOf(id);
    $("#xc-crmodal").hidden = false; $("#xc-pick").hidden = true; crRender();
    var ids = CR.rows.filter(function (r) { return r.sent; }).map(function (r) { return r.id; });
    if (ids.length && XPM.assetUrl && XPM.assetUrl()) arPost({ action: "lookup", ids: ids }).then(function (r) { if (CR && CR.id === id) { CR.look = r.rows || {}; crRender(); } }).catch(function () {});
  }
  function crSync() { /* pasted links become media */
    CR.rows.forEach(function (r) { if (r._url && /^https?:\/\//i.test(r._url.trim())) { r.media = { url: r._url.trim(), kind: mVid({ url: r._url }) ? "video" : "image" }; } delete r._url; });
  }
  var SHARED = ["del", "refs", "ins", "type", "date", "media", "sent"];
  /* a shared request edited on this ad is updated on every other ad it is on */
  function spread(rows, from) {
    var by = {}; rows.forEach(function (r) { by[r.id] = r; });
    (function w(n, d) { if (d === 4 && n.id !== from) (n.cr || []).forEach(function (c) { var r = by[c.id]; if (r) SHARED.forEach(function (k) { c[k] = r[k] && typeof r[k] === "object" ? JSON.parse(JSON.stringify(r[k])) : r[k]; }); }); n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0);
  }
  function placement(id) { var ps = adsWith(id, null).map(pathOf); return ps.length ? "Placement" + (ps.length > 1 ? "s" : "") + ": " + ps.join("; ") : ""; }
  function crSave(send) {
    crSync();
    var x = IDX.get(CR.id); if (!x) return;
    x.n.cr = CR.rows.filter(function (r) { return String(r.del || "").trim() || String(r.refs || "").trim() || String(r.ins || "").trim() || (r.media && r.media.url); });
    var sh = x.n.cr.filter(function (r) { return adsWith(r.id, CR.id).length; }).length;
    spread(x.n.cr, CR.id); commit(); render();
    if (!send) { $("#xc-crmodal").hidden = true; autoPlan("Creatives saved" + (sh ? ", including " + sh + " shared with other ads" : "") + "."); return; }
    var rq = x.n.cr.filter(function (r) { return String(r.del || "").trim(); });
    if (!rq.length) { $("#xc-crmodal").hidden = true; toast("Saved. Nothing to request: no row has a deliverable."); return; }
    if (!XPM.assetUrl || !XPM.assetUrl()) { toast("Saved. Connect Asset Requests in Integrations to send requests."); return; }
    var btn = $("#xc-crsend"); btn.disabled = true; btn.textContent = "Sending…";
    arPost({ action: "lookup", ids: rq.map(function (r) { return r.id; }) }).then(function (lk) {
      var have = lk.rows || {};
      return arPost({ action: "push", items: rq.map(function (r) {
        var m = r.media && r.media.url ? r.media.url : "";
        return { id: r.id, deliverables: r.del.trim(), purpose: "Ad", type: r.type || "Image", source: "Ad Structure Editor", refs: r.refs || "", output: m, date: r.date || "",
          instructions: (stripPlace(r.ins) ? stripPlace(r.ins) + "\n\n" : "") + placement(r.id), status: have[r.id] ? "" : m ? "Done" : "Requested" };
      }) });
    }).then(function (res) {
      rq.forEach(function (r) { r.sent = true; }); spread(rq, CR.id); commit(); render(); refreshOut(); /* the cards' sent / not sent markers update */
      $("#xc-crmodal").hidden = true; autoPlan("Sent to Asset Requests: " + (res.added || 0) + " new, " + (res.updated || 0) + " updated" + (res.archived ? ", " + res.archived + " archived skipped" : "") + ".");
    }).catch(function (e) { toast("Couldn't send to Asset Requests: " + e.message); }).then(function () { btn.disabled = false; btn.textContent = "Save & send requests"; });
  }
  function stripPlace(t) { return String(t || "").replace(/\s*Placements?: [^\n]*\s*$/, "").trim(); }
  /* ---------- add rows from requests already in the Asset Requests sheet (Purpose "Ad") ---------- */
  /* requests already on this ad are left out of the picker; ones on other ads can be added again, so one request serves several ads */
  function usedIds() { var u = {}; CR.rows.forEach(function (r) { u[r.id] = 1; }); return u; }
  function planReqs() { /* requests on other ads of this plan, by id, so unsent ones can be shared too */
    var o = {}; (function w(n, d) { if (d === 4 && n.id !== CR.id) (n.cr || []).forEach(function (c) { if (String(c.del || "").trim() && !o[c.id]) o[c.id] = c; }); n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0); return o;
  }
  function openPick() {
    var box = $("#xc-pick");
    if (!XPM.assetUrl || !XPM.assetUrl()) { toast("Connect Asset Requests in Integrations first."); return; }
    box.hidden = false; box.innerHTML = "<p class='note' style='margin:0'>Loading requests…</p>";
    var u = XPM.assetUrl();
    fetch(u + (u.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now() + "&token=" + encodeURIComponent(XPM.token())).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) throw new Error(r.error || "Unknown error");
      var used = usedIds(), pr = planReqs(), inSheet = {}, list = (r.rows || []).filter(function (x) { inSheet[x.id] = 1; return (/ad/i.test(String(x.purpose || "")) || pr[x.id]) && !used[x.id]; });
      Object.keys(pr).forEach(function (id) { if (!inSheet[id] && !used[id]) { var c = pr[id]; list.push({ id: id, deliverables: c.del, refs: c.refs, instructions: c.ins, type: c.type, output: c.media && c.media.url || "", status: "", local: c }); } });
      CR.pick = list;
      box.innerHTML = "<div class='xc-pkh'><b>Ad requests</b><input type='search' class='xc-in' id='xc-pq' placeholder='Search'><button type='button' class='xc-ib' data-cr='pickx' aria-label='Close'>×</button></div>" +
        (list.length ? "<p class='note' style='margin:0'>Requests with “ad” in Purpose, plus requests already on other ads in this plan. Adding one that is on another ad links the same request to both.</p><div class='xc-pkl'>" + list.map(function (x, i) {
          var on = adsWith(x.id, CR.id).length;
          return "<label class='xc-pki' data-q='" + esc((x.deliverables + " " + x.instructions + " " + x.status).toLowerCase()) + "'><input type='checkbox' data-pk='" + i + "'><span class='nm'><b>" + esc(x.deliverables || "Untitled") + "</b><small>" + esc([x.type, x.date, x.assigned, on ? "on " + on + (on === 1 ? " other ad" : " other ads") : ""].filter(Boolean).join(" · ") || "No details") + "</small></span>" +
            (x.local ? "<span class='xc-crs'>Not sent yet</span>" : "<span class='xc-crs' style='background:" + (AR_COL[String(x.status).toLowerCase()] || "#e3e3e3") + ";color:" + (/^(posted|done|archived)$/i.test(x.status) ? "#fff" : "#1d2a33") + "'>" + esc(x.status || "Not set") + "</span>") + "</label>";
        }).join("") + "</div><div class='xc-pkf'><button type='button' class='btn pri' data-cr='pickadd'>Add selected</button></div>" : "<p class='note' style='margin:6px 0 0'>No other ad requests to add. Requests need “ad” in Purpose in the sheet, or must be on another ad in this plan.</p>");
      var q = $("#xc-pq"); if (q) q.oninput = function () { var v = q.value.trim().toLowerCase(); box.querySelectorAll(".xc-pki").forEach(function (l) { l.hidden = v && l.dataset.q.indexOf(v) < 0; }); };
    }).catch(function (e) { box.innerHTML = "<p class='note' style='margin:0;color:var(--red)'>Couldn't load requests: " + esc(e.message) + "</p>"; });
  }
  function pickAdd() {
    var sel = [].map.call(document.querySelectorAll("#xc-pick [data-pk]:checked"), function (c) { return CR.pick[+c.dataset.pk]; });
    if (!sel.length) { toast("Tick the requests to add."); return; }
    crSync();
    sel.forEach(function (x) {
      if (x.local) { CR.rows.push(JSON.parse(JSON.stringify(x.local))); return; } /* the same request as on the other ad */
      var out = String(x.output || "").split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); })[0], twin = planReqs()[x.id];
      CR.rows.push(twin ? JSON.parse(JSON.stringify(twin)) : { id: x.id, del: x.deliverables || "", refs: x.refs || "", ins: stripPlace(x.instructions), type: CTYPES.indexOf(x.type) > -1 ? x.type : "Image", date: x.date || "", media: out ? { url: out, kind: "" } : null, sent: true });
      CR.look[x.id] = { status: x.status, output: x.output };
    });
    $("#xc-pick").hidden = true; crRender(); toast("Added " + sel.length + (sel.length === 1 ? " request" : " requests") + ". Save to keep " + (sel.length === 1 ? "it" : "them") + " on this ad.");
  }
  function arPost(body) {
    body.token = XPM.token();
    return fetch(XPM.assetUrl(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); })
      .then(function (r) { if (!r.ok) throw new Error(r.error || "Unknown error"); return r; });
  }
  /* upload to the Drive folder through Code.gs: photos shrink to 2000px JPEG first; videos go up as they are (35 MB at most) */
  function readUpload(file) {
    return new Promise(function (res, rej) {
      var vid = /^video\//.test(file.type);
      if (!vid && !/^image\//.test(file.type)) return rej(new Error(file.name + " isn't an image or video"));
      if (vid && file.size > 35 * 1024 * 1024) return rej(new Error("Videos over 35 MB can't be uploaded here. Put it in the Drive folder and paste its link."));
      var fr = new FileReader(); fr.onerror = function () { rej(new Error("Couldn't read " + file.name)); };
      fr.onload = function () {
        var src = String(fr.result);
        if (vid || file.type === "image/gif") return res({ name: file.name, mime: file.type, data: src.split(",")[1], kind: vid ? "video" : "image" });
        var im = new Image(); im.onerror = function () { rej(new Error(file.name + " can't be read as an image")); };
        im.onload = function () {
          var k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"), g;
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          res({ name: file.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.88).split(",")[1], kind: "image" });
        };
        im.src = src;
      };
      fr.readAsDataURL(file);
    });
  }
  function crUpload(i, file) {
    var msg = function (t, bad) { var el = document.querySelector("[data-upm='" + i + "']"); if (el) { el.textContent = t; el.style.color = bad ? "var(--red)" : ""; } };
    msg("Uploading…"); CR.busy = (CR.busy || 0) + 1;
    readUpload(file).then(function (u) {
      return fetch(XPM.url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: XPM.token(), action: "calendar_upload", name: u.name, mime: u.mime, data: u.data }) })
        .then(function (r) { return r.json(); }).then(function (r) { if (!r.ok) throw new Error(r.error || "Upload failed"); return { url: r.url, kind: r.kind || u.kind }; });
    }).then(function (m) { if (CR && CR.rows[i]) { CR.rows[i].media = m; delete CR.rows[i]._url; } crRender(); })
      .catch(function (e) { msg(e.message, true); }).then(function () { if (CR) CR.busy--; });
  }

  /* ---------- rendering ---------- */
  var ICO = {
    grip: "<circle cx='5' cy='4' r='1.3'/><circle cx='11' cy='4' r='1.3'/><circle cx='5' cy='8' r='1.3'/><circle cx='11' cy='8' r='1.3'/><circle cx='5' cy='12' r='1.3'/><circle cx='11' cy='12' r='1.3'/>",
    plus: "<path d='M8 3v10M3 8h10' stroke-width='1.8' stroke-linecap='round' fill='none'/>", del: "<path d='M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.5 8h5l.5-8' stroke-width='1.4' fill='none' stroke-linejoin='round'/>",
    up: "<path d='M4 10l4-4 4 4' stroke-width='1.8' fill='none' stroke-linecap='round' stroke-linejoin='round'/>", down: "<path d='M4 6l4 4 4-4' stroke-width='1.8' fill='none' stroke-linecap='round' stroke-linejoin='round'/>",
    move: "<path d='M2.5 5.5h9M9 3l2.5 2.5L9 8M13.5 10.5h-9M7 8l-2.5 2.5L7 13' stroke-width='1.5' fill='none' stroke-linecap='round' stroke-linejoin='round'/>"
  };
  function ib(act, id, title, extra) { return "<button type='button' class='xc-ib' data-act='" + act + "' data-id='" + id + "' title='" + title + "' aria-label='" + title + "'" + (extra || "") + "><svg viewBox='0 0 16 16' width='14' height='14' fill='currentColor' stroke='currentColor'>" + ICO[act === "add" ? "plus" : act] + "</svg></button>"; }
  function toolbar(n, d) {
    var h = "<div class='xc-tb'>";
    if (d > 0) h += "<button type='button' class='xc-ib xc-grip' data-act='grip' title='Drag to move' aria-label='Drag to move'><svg viewBox='0 0 16 16' width='14' height='14' fill='currentColor'>" + ICO.grip + "</svg></button>";
    if (d > 1) h += ib("move", n.id, "Move to another " + LV[d - 1].toLowerCase());
    if (d > 0) h += ib("up", n.id, "Move earlier") + ib("down", n.id, "Move later");
    if (d < 4) h += ib("add", n.id, "Add " + CHILD[d]);
    if (d > 0) h += "<input type='color' class='xc-col' data-act='color' data-id='" + n.id + "' value='" + (colorOf(n.id) || "#444444") + "' title='Change color' aria-label='Change color'>" + ib("del", n.id, "Delete");
    return h + "</div>";
  }
  function ed(k, ph) { return VIEW ? "" : " contenteditable='true' spellcheck='false' data-e='" + k + "'" + (ph ? " data-ph='" + ph + "'" : ""); }
  function linkify(v) {
    var u = v.trim(), h = /^(https?:\/\/|mailto:)/i.test(u) ? u : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u) ? "https://" + u : "";
    return h ? "<a href='" + esc(h) + "' target='_blank' rel='noopener'>" + esc(v) + "</a>" : esc(v);
  }
  function card(n, d, ex) {
    var ro = ex || VIEW; /* read-only: exports and view-only accounts */
    var h = "<div class='xc-card L" + d + (d === 4 && !ro ? " xc-hasEye" : "") + "' data-id='" + n.id + "' data-d='" + d + "'>";
    if (!ro) h += toolbar(n, d);
    if (!ro && d === 4) h += "<button type='button' class='xc-eye' data-act='eye' data-id='" + n.id + "' title='Creatives and requests' aria-label='Creatives and requests'>" + EYE + ((n.cr || []).length ? "<b>" + n.cr.length + "</b>" : "") + "</button>";
    h += "<b class='xc-name'" + (ex ? "" : ed("name", "Name")) + ">" + esc(n.name) + "</b>";
    var xx = IDX.get(n.id), sole = d >= 3 && xx && xx.p && xx.p.kids.length === 1;
    var hb = ex ? HIDEB || (VIEW && SHARE.hideBudget) : budHidden(); /* "Hide budgets": no amounts, no splits */
    if (hb) { /* nothing */ }
    else if (d === 0 && S.filter !== "all") h += "<span class='xc-bud' data-fb='1' title='" + FN[S.filter] + " campaigns only. Switch to All budgets to edit the total.'>" + peso(fsum()[S.filter]) + "</span><span class='xc-fn'>" + FN[S.filter] + "</span>";
    else if (!ro || n.budget) h += "<span class='xc-bud" + (sole && !ro ? " xc-auto" : "") + "'" + (ro ? "" : sole ? " title='Same as its " + LV[d - 1].toLowerCase() + ", because it is the only " + LV[d].toLowerCase() + ". Add another to set budgets separately.'" : ed("budget", "Budget")) + ">" + esc(n.budget) + "</span>";
    if (d === 2) {
      if (ro) { if (n.f) h += "<div class='xc-d'><i>Funnel:</i> " + FN[n.f] + "</div>"; }
      else h += "<div class='xc-d'><i>Funnel:</i> <select class='xc-sel' data-e='f'><option value=''>Not set</option><option value='aw'" + (n.f === "aw" ? " selected" : "") + ">Awareness</option><option value='ac'" + (n.f === "ac" ? " selected" : "") + ">Acquisition</option></select></div>";
    }
    if (d <= 1 && !hb) { var c = calcHTML(n, d); if (c || !ro) h += "<div class='xc-d' data-calc='" + n.id + "'" + (c ? "" : " hidden") + ">" + c + "</div>"; }
    n.fields.forEach(function (f, i) {
      if (ro) { if (!String(f.k).trim() && !String(f.v).trim()) return; h += "<div class='xc-d'><i>" + esc(f.k) + ":</i> " + linkify(f.v) + "</div>"; }
      else h += "<div class='xc-d xc-f'><i" + ed("k:" + i, "Label") + ">" + esc(f.k) + "</i>: <span" + ed("v:" + i, "Value") + ">" + esc(f.v) + "</span><button type='button' class='xc-fx' data-act='rmf' data-id='" + n.id + "' data-i='" + i + "' title='Remove field' aria-label='Remove field'>×</button></div>";
    });
    if (d === 4) h += crStrip(n, ex);
    if (!ro) h += "<button type='button' class='xc-addf' data-act='addf' data-id='" + n.id + "'>+ field</button><div class='xc-chk' data-chk='" + n.id + "' hidden></div>";
    return h + "</div>";
  }
  function node(n, d, ex) {
    var ks = vis(n, d), st = n.c ? " style='--c:" + n.c + ";--on:" + onColor(n.c) + "'" : "", h = "<div class='xc-n'" + st + ">" + card(n, d, ex);
    if (ks.length) h += "<div class='xc-kids'>" + ks.map(function (k) { return "<div class='xc-kid'>" + node(k, d + 1, ex) + "</div>"; }).join("") + "</div>";
    else if (!ex && !VIEW && d < 4 && !n.kids.length) h += "<div class='xc-kids'><div class='xc-kid'><button type='button' class='xc-plus' data-act='add' data-id='" + n.id + "' title='Add " + CHILD[d] + "' aria-label='Add " + CHILD[d] + "'>+</button></div></div>";
    return h + "</div>";
  }
  var HDR = "<div class='xc-hdr'><div>TOTAL BUDGET</div><div>CHANNEL</div><div>CAMPAIGN</div><div>AD SET</div><div>AD</div></div>";
  function refsExport() {
    var rs = S.refs.filter(function (r) { return String(r.url).trim(); }); if (!rs.length) return "";
    return "<div class='xc-refs'><b>References</b>" + rs.map(function (r) { var t = String(r.label).trim(), l = linkify(r.url); return "<div class='xc-ref'>" + (t ? esc(t) + ": " : "") + l + "</div>"; }).join("") + "</div>";
  }
  function sheetHTML() {
    VT = viewTotal();
    return "<div class='xc-sheet xc-ex'><div class='xc-title'>" + esc(S.title) + "</div>" + (S.sub ? "<div class='xc-sub'>" + esc(S.sub) + "</div>" : "") + "<div class='xc-wrap'>" + HDR + "<div class='xc-chart'>" + node(S.root, 0, true) + "</div></div>" +
      (String(S.note || "").trim() ? "<div class='xc-notes'><b>Note</b><div>" + esc(S.note.trim()).replace(/\n/g, "<br>") + "</div></div>" : "") + refsExport() + "</div>";
  }

  /* ---------- budget split checker ---------- */
  /* status icons drawn like the Content Calendar's: a check, or an exclamation mark, inside a circle */
  var OKI = "<svg class='xc-si' viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='8.5'/><path d='M8.5 12.2l2.4 2.4 4.6-4.8'/></svg>";
  var WRI = "<svg class='xc-si' viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='8.5'/><path d='M12 7.8v5.2M12 16.3v.1'/></svg>";
  var xcOk = false, SPL = ["Channels vs the total budget", "Campaigns vs their channel", "Ad sets vs their campaign", "Ads vs their ad set"];
  function chk(n, d) {
    if (!n.kids.length) return { s: "na" };
    var vals = n.kids.map(function (k) { return pnum(k.budget); }), any = vals.some(isFinite), pb = pnum(n.budget);
    if (!any) return d === 3 ? { s: "na" } : { s: "warn", pb: pb, sum: 0, m: "No child has a budget yet" };
    var sum = vals.reduce(function (a, v) { return a + (isFinite(v) ? v : 0); }, 0), miss = vals.filter(function (v) { return !isFinite(v); }).length;
    if (!isFinite(pb)) return { s: "warn", pb: pb, sum: sum, m: "Add a budget here (children total " + peso(sum) + ")" };
    var diff = sum - pb; if (Math.abs(diff) < 0.5) return { s: "ok", pb: pb, sum: sum, diff: 0, m: "Split matches " + peso(pb) + (miss ? " (" + miss + " without budget)" : "") };
    return { s: "bad", pb: pb, sum: sum, diff: diff, m: "Children total " + peso(sum) + " vs " + peso(pb) + " (" + peso(Math.abs(diff)) + (diff > 0 ? " over" : " short") + ")" };
  }
  function pathOf(id) { var out = [], x = IDX.get(id); while (x) { out.unshift(x.n.name || "Untitled"); x = x.p && IDX.get(x.p.id); } return out.join(" › "); }
  /* An ad set that is the only one in its campaign, or an ad that is the only one in its ad set, takes its parent's budget. */
  function syncSole() {
    var ch = []; (function w(n, d) { if ((d === 2 || d === 3) && n.kids.length === 1 && n.kids[0].budget !== n.budget) { n.kids[0].budget = n.budget; ch.push(n.kids[0].id); } n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0); return ch;
  }
  function patchAuto(ids) { ids.forEach(function (id) { var x = IDX.get(id), el = document.querySelector(".xc-card[data-id='" + id + "'] .xc-bud"); if (x && el) el.textContent = x.n.budget; }); }
  function scaleKids(n) {
    var pb = pnum(n.budget), ks = n.kids, vals = ks.map(function (k) { return pnum(k.budget); }), sum = vals.reduce(function (a, v) { return a + (isFinite(v) ? v : 0); }, 0), last = -1, run = 0;
    if (!isFinite(pb) || !sum) return false; vals.forEach(function (v, i) { if (isFinite(v)) last = i; });
    ks.forEach(function (k, i) { if (!isFinite(vals[i])) return; var v = i === last ? Math.round((pb - run) * 100) / 100 : Math.round(vals[i] * pb / sum); run += v; k.budget = peso(v); }); return true;
  }
  function evenKids(n) { var ks = n.kids, pb = pnum(n.budget), share = Math.floor(pb / ks.length); ks.forEach(function (k, i) { k.budget = peso(i === ks.length - 1 ? pb - share * (ks.length - 1) : share); }); }
  function fixAll() {
    var q = [S.root], fixed = 0; reindex();
    while (q.length) { var n = q.shift(), x = IDX.get(n.id), c = chk(n, x.d); if (c.s === "bad" && scaleKids(n)) { fixed++; syncSole(); } n.kids.forEach(function (k) { q.push(k); }); }
    return fixed;
  }
  function tile(l, v, c) { return "<div class='xc-tile " + (c || "") + "'><span>" + l + "</span><b>" + v + "</b></div>"; }
  function issueHTML(i) {
    var c = i.c, ks = i.n.kids, hasPb = isFinite(c.pb), h = "<div class='xc-iss " + c.s + "'><div class='xc-ih'><b>" + esc(pathOf(i.id)) + "</b><span class='xc-lvl'>" + SPL[i.d] + "</span></div>";
    h += "<div class='xc-nums'><span>Budget <b>" + (hasPb ? peso(c.pb) : "not set") + "</b></span><span>Children <b>" + peso(c.sum || 0) + "</b></span>" + (c.s === "bad" ? "<span class='neg'>" + peso(Math.abs(c.diff)) + (c.diff > 0 ? " over" : " short") + "</span>" : "<span class='neg'>" + esc(c.m) + "</span>") + "</div>";
    h += "<div class='xc-kcs'>" + ks.map(function (k) { var v = pnum(k.budget); return "<span class='xc-kc" + (isFinite(v) ? "" : " none") + "'>" + esc(k.name || "Untitled") + " <b>" + (isFinite(v) ? peso(v) + (c.sum ? " · " + Math.round(v / c.sum * 100) + "%" : "") : "no budget") + "</b></span>"; }).join("") + "</div>";
    h += "<div class='btns'><button class='btn' type='button' data-fix='go' data-id='" + i.id + "'>Show</button>";
    if (c.sum > 0 && (c.s === "bad" || !hasPb)) h += "<button class='btn' type='button' data-fix='sum' data-id='" + i.id + "'>Set budget to " + peso(c.sum) + "</button>";
    if (c.s === "bad" && hasPb && c.sum > 0) h += "<button class='btn' type='button' data-fix='scale' data-id='" + i.id + "' title='Keep the proportions, change the amounts'>Scale children to fit</button>";
    if (hasPb && ks.length > 1) h += "<button class='btn' type='button' data-fix='even' data-id='" + i.id + "'>Split evenly</button>";
    return h + "</div></div>";
  }
  function updateChecks() {
    var items = []; (function w(n, d) { var c = chk(n, d); if (c.s !== "na") items.push({ id: n.id, n: n, d: d, c: c }); n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0);
    document.querySelectorAll("[data-chk]").forEach(function (el) {
      var x = IDX.get(el.dataset.chk); if (!x) return; var c = chk(x.n, x.d);
      el.hidden = c.s === "na"; el.className = "xc-chk " + c.s; el.innerHTML = (c.s === "ok" ? OKI : WRI) + "<span>" + esc(c.m || "") + "</span>";
    });
    VT = viewTotal();
    var fb = document.querySelector("[data-fb]"); if (fb && S.filter !== "all") fb.textContent = peso(fsum()[S.filter]);
    document.querySelectorAll("[data-calc]").forEach(function (el) { var x = IDX.get(el.dataset.calc); if (!x) return; var h = calcHTML(x.n, x.d); el.innerHTML = h; el.hidden = !h; });
    var bad = items.filter(function (i) { return i.c.s === "bad"; }), warn = items.filter(function (i) { return i.c.s === "warn"; }), oks = items.filter(function (i) { return i.c.s === "ok"; });
    $("#xc-status").innerHTML = (bad.length || warn.length ? (bad.length ? WRI : "") : oks.length ? OKI : "") + (bad.length ? bad.length + " mismatch" + (bad.length > 1 ? "es" : "") : warn.length ? "OK, " + warn.length + " to review" : oks.length ? "All " + oks.length + " splits match" : "Nothing to check yet");
    $("#xc-status").className = "chip " + (bad.length ? "bad" : warn.length ? "" : oks.length ? "good" : "");
    $("#xc-chbtn").innerHTML = bad.length ? "<button class='btn pri' type='button' data-fix='all' title='Scale the children of every mismatched card to fit, top down'>Fix all mismatches</button>" : "";
    var total = pnum(S.root.budget), chs = S.root.kids, alloc = 0; chs.forEach(function (c) { var v = pnum(c.budget); if (isFinite(v)) alloc += v; });
    var gap = isFinite(total) ? total - alloc : NaN, base = Math.max(isFinite(total) ? total : 0, alloc), flat = Math.abs(gap) < 0.5;
    var h = "<div class='xc-tiles'>" + tile("Total budget", isFinite(total) ? peso(total) : "Not set") + tile("Allocated to channels", peso(alloc) + (isFinite(total) && total ? " · " + Math.round(alloc / total * 100) + "%" : "")) +
      tile(!isFinite(gap) || flat ? "Allocation" : gap > 0 ? "Unallocated" : "Over by", !isFinite(gap) ? "Set a total" : flat ? "Fully allocated" : peso(Math.abs(gap)), !isFinite(gap) ? "" : flat ? "good" : "bad") +
      tile("Splits that match", oks.length + " of " + items.length, bad.length ? "bad" : items.length && oks.length === items.length ? "good" : "") + "</div>";
    if (base > 0 && alloc > 0) {
      h += "<div class='xc-stack' role='img' aria-label='Budget by channel'>" + chs.filter(function (c) { return isFinite(pnum(c.budget)); }).map(function (c) { return "<i style='width:" + pnum(c.budget) / base * 100 + "%;background:" + (colorOf(c.id) || "#8a96a3") + "' title='" + esc(c.name) + " " + peso(pnum(c.budget)) + "'></i>"; }).join("") + "</div>" +
        "<div class='xc-leg'>" + chs.filter(function (c) { return isFinite(pnum(c.budget)); }).map(function (c) { return "<span><i style='background:" + (colorOf(c.id) || "#8a96a3") + "'></i>" + esc(c.name) + " <b>" + Math.round(pnum(c.budget) / base * 100) + "%</b></span>"; }).join("") + "</div>";
    }
    var fs = { aw: 0, ac: 0, none: 0 }, ft = 0; chs.forEach(function (ch) { ch.kids.forEach(function (c) { var v = pnum(c.budget); if (isFinite(v)) { fs[c.f || "none"] += v; ft += v; } }); });
    if (ft > 0) h += "<p class='xc-fun'>By funnel: " + [["aw", "Awareness"], ["ac", "Acquisition"], ["none", "Not set"]].filter(function (f) { return fs[f[0]]; }).map(function (f) { return f[1] + " <b>" + peso(fs[f[0]]) + "</b> (" + Math.round(fs[f[0]] / ft * 100) + "%)"; }).join(" · ") + "</p>";
    var open = bad.concat(warn);
    h += open.length ? open.map(issueHTML).join("") : "<p class='note xc-allok'>" + (oks.length ? "Every level adds up to the level above it." : "Add budgets to cards and each split is checked against the level above (channels vs total, campaigns vs channel, ad sets vs campaign, ads vs ad set).") + "</p>";
    if (oks.length) h += "<button class='btn xc-okt' type='button' data-fix='okl'>" + (xcOk ? "Hide" : "Show") + " matched splits (" + oks.length + ")</button>" +
      (xcOk ? oks.map(function (i) { return "<div class='xc-okr'><span class='ok'>" + OKI + esc(pathOf(i.id)) + "</span><b>" + peso(i.c.pb) + "</b></div>"; }).join("") : "");
    $("#xc-issues").innerHTML = h;
  }

  /* ---------- history, saving ---------- */
  var H = [], HP = -1, HT = 0;
  function snap() { return JSON.stringify({ title: S.title, sub: S.sub, note: S.note || "", root: S.root, refs: S.refs, nid: S.nid }); }
  function persist(s) { if (VIEW) return; /* a view-only copy never replaces this browser's own draft */ try { localStorage.setItem(KEY, s || snap()); } catch (e) {} }
  function btns() { $("#xc-undo").disabled = HP < 1; $("#xc-redo").disabled = HP >= H.length - 1; }
  function commit() {
    clearTimeout(HT); syncSole(); var s = snap(); if (H[HP] === s) return;
    H = H.slice(0, HP + 1); H.push(s); if (H.length > 80) H.shift(); HP = H.length - 1; persist(s); btns(); planChip();
  }
  function touch() { clearTimeout(HT); HT = setTimeout(commit, 500); }
  function restore(s) { var o = JSON.parse(s); S.title = o.title; S.sub = o.sub; S.note = o.note || ""; S.root = o.root; S.refs = o.refs; S.nid = o.nid; endPick(); render(); persist(s); btns(); planChip(); }
  function undo() { commit(); if (HP > 0) { HP--; restore(H[HP]); } }
  function redo() { if (HP < H.length - 1) { HP++; restore(H[HP]); } }

  /* ---------- page ---------- */
  function render() {
    reindex(); syncSole(); VT = viewTotal();
    if (VIEW && !VLOADED) { $("#xc-chart").innerHTML = "<div class='xc-vempty'>" + esc(VMSG || "Loading the shared ad structure…") + "</div>"; $("#xc-title").textContent = ""; $("#xc-sub").textContent = ""; $("#xc-refs").innerHTML = ""; return; }
    $("#xc-chart").innerHTML = node(S.root, 0, false);
    $("#xc-title").textContent = S.title; $("#xc-sub").textContent = S.sub;
    var nt = $("#xc-notein"); if (nt && nt.value !== (S.note || "")) { nt.value = S.note || ""; noteFit(); }
    document.querySelectorAll("[data-fv]").forEach(function (b) { b.classList.toggle("on", b.dataset.fv === S.filter); });
    refs(); updateChecks();
  }
  function refs() {
    if (VIEW) { $("#xc-refs").outerHTML = "<div class='xc-refs' id='xc-refs'>" + refsExport().replace(/^<div class='xc-refs'>|<\/div>$/g, "") + "</div>"; var nv = $("#xc-notev"); if (nv) { nv.innerHTML = esc(String(S.note || "").trim()).replace(/\n/g, "<br>"); nv.parentNode.hidden = !String(S.note || "").trim(); } return; }
    $("#xc-refs").innerHTML = "<b>References</b>" + S.refs.map(function (r, i) {
      return "<div class='xc-refe'><input type='text' class='xc-in' data-ri='" + i + "' data-rf='label' placeholder='Label (optional)' value='" + esc(r.label) + "'><input type='text' class='xc-in wide' data-ri='" + i + "' data-rf='url' placeholder='https://…' value='" + esc(r.url) + "'><button type='button' class='xc-ib' data-act='rrm' data-i='" + i + "' title='Remove link' aria-label='Remove link'>×</button></div>";
    }).join("") + "<button type='button' class='btn' data-act='radd'>+ Add reference link</button>";
  }
  function flash(id) { var el = document.querySelector(".xc-card[data-id='" + id + "']"); if (!el) return; el.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); el.classList.remove("xc-flash"); void el.offsetWidth; el.classList.add("xc-flash"); }
  function focusName(id) {
    var el = document.querySelector(".xc-card[data-id='" + id + "'] .xc-name"); if (!el) return;
    el.scrollIntoView({ block: "nearest", inline: "nearest" }); el.focus(); var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function toast(msg, undoFn) {
    var t = $("#xc-toast"); t.innerHTML = "<span>" + esc(msg) + "</span>" + (undoFn ? "<button type='button' class='btn' id='xc-tu'>Undo</button>" : ""); t.hidden = false;
    if (undoFn) $("#xc-tu").onclick = function () { undoFn(); t.hidden = true; };
    clearTimeout(t._t); t._t = setTimeout(function () { t.hidden = true; }, 5000);
  }

  /* ---------- structure changes ---------- */
  function addKid(id) {
    var x = IDX.get(id), d = x.d, kid;
    if (d === 0) {
      S.filter = "all"; var used = x.n.kids.map(function (c) { return c.c; }), col = PAL.filter(function (c) { return used.indexOf(c) < 0; })[0] || PAL[x.n.kids.length % PAL.length];
      kid = mk("New channel", "", [], [], { c: col });
    } else { kid = mk("New " + CHILD[d], "", [], [], d === 1 ? { f: S.filter !== "all" ? S.filter : "" } : {}); }
    x.n.kids.push(kid); commit(); render(); focusName(kid.id);
  }
  function delNode(id) {
    var x = IDX.get(id); if (!x || !x.p) return; var nm = x.n.name || "item", cnt = (function c(n) { return n.kids.reduce(function (a, k) { return a + 1 + c(k); }, 0); })(x.n);
    x.p.kids.splice(x.p.kids.indexOf(x.n), 1); commit(); render(); toast("Deleted “" + nm + "”" + (cnt ? " and " + cnt + " below it" : ""), undo);
  }
  function shift(id, dir) {
    var x = IDX.get(id), vs = vis(x.p, x.d - 1), t = vs[vs.indexOf(x.n) + dir]; if (!t) return;
    var a = x.p.kids, i = a.indexOf(x.n), j = a.indexOf(t); a[i] = t; a[j] = x.n; commit(); render(); flash(id);
  }
  function isDesc(a, b) { var x = IDX.get(b); while (x) { if (x.n.id === a) return true; x = x.p && IDX.get(x.p.id); } return false; }
  function moveNode(id, mode, tid) {
    var x = IDX.get(id), t = IDX.get(tid); if (!x || !t || !x.p || isDesc(id, tid)) return;
    var n = x.n, from = x.p; from.kids.splice(from.kids.indexOf(n), 1);
    if (mode === "in") t.n.kids.push(n); else { var a = t.p.kids, i = a.indexOf(t.n); a.splice(mode === "after" ? i + 1 : i, 0, n); }
    commit(); render(); flash(id); toast("Moved “" + (n.name || "item") + "”. Check the budget split if it changed a total.", undo);
  }

  /* ---------- click-to-move ---------- */
  function startPick(id) {
    endPick(); var x = IDX.get(id); PICK = id; var ch = $("#xc-chart"); ch.classList.add("xc-pick");
    ch.querySelectorAll(".xc-card").forEach(function (c) { if (+c.dataset.d === x.d - 1) c.classList.add("xc-ok"); });
    $("#xc-banner").hidden = false; $("#xc-bt").textContent = "Moving “" + (x.n.name || "item") + "”: click the " + LV[x.d - 1].toLowerCase() + " to move it into.";
  }
  function endPick() { PICK = null; var ch = $("#xc-chart"); ch.classList.remove("xc-pick"); ch.querySelectorAll(".xc-ok").forEach(function (c) { c.classList.remove("xc-ok"); }); $("#xc-banner").hidden = true; }

  /* ---------- drag (grip, or press and hold on touch) ---------- */
  var D = null, LP = null;
  function clearMarks() { document.querySelectorAll(".xc-drop-in,.xc-drop-a,.xc-drop-b").forEach(function (c) { c.classList.remove("xc-drop-in", "xc-drop-a", "xc-drop-b"); }); }
  function place(x, y) { D.ghost.style.left = x - D.ox + "px"; D.ghost.style.top = y - D.oy + "px"; D.px = x; D.py = y; }
  function begin(c, x, y) {
    clearTimeout(c.t); var r = c.card.getBoundingClientRect(), g = c.card.cloneNode(true);
    g.removeAttribute("data-id"); g.classList.add("xc-ghost"); g.querySelectorAll(".xc-tb,.xc-chk,.xc-addf").forEach(function (e) { e.remove(); }); g.style.width = r.width + "px"; document.body.appendChild(g);
    D = { id: c.id, d: +c.card.dataset.d, ghost: g, ox: x - r.left, oy: y - r.top, card: c.card, drop: null }; LP = null;
    c.card.classList.add("xc-src"); document.body.classList.add("xc-dragging"); place(x, y);
    D.iv = setInterval(function () {
      var w = $("#xc-wrap").getBoundingClientRect(), dx = 0, dy = 0;
      if (D.px < w.left + 50) dx = -14; else if (D.px > w.right - 50) dx = 14;
      if (D.py < 70) dy = -14; else if (D.py > innerHeight - 70) dy = 14;
      if (dx) $("#xc-wrap").scrollLeft += dx; if (dy) scrollBy(0, dy);
    }, 30);
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
  }
  function dragMove(x, y) {
    place(x, y); clearMarks(); D.drop = null;
    var el = document.elementFromPoint(x, y), tc = el && el.closest(".xc-card[data-id]"); if (!tc || tc === D.card || isDesc(D.id, tc.dataset.id)) return;
    var td = +tc.dataset.d;
    if (td === D.d - 1) { D.drop = { mode: "in", id: tc.dataset.id }; tc.classList.add("xc-drop-in"); }
    else if (td === D.d) { var r = tc.getBoundingClientRect(), after = y > r.top + r.height / 2; D.drop = { mode: after ? "after" : "before", id: tc.dataset.id }; tc.classList.add(after ? "xc-drop-a" : "xc-drop-b"); }
  }
  function endDrag(apply) {
    if (!D) return; clearInterval(D.iv); D.ghost.remove(); D.card.classList.remove("xc-src"); document.body.classList.remove("xc-dragging"); clearMarks();
    var d = D; D = null; if (apply && d.drop) moveNode(d.id, d.drop.mode, d.drop.id);
  }

  /* ---------- export: standalone HTML, PDF, PNG (no editing controls, no add icons, no placeholders) ---------- */
  var LIGHT = "--bg:#f4f6f8;--card:#fff;--ink:#04233c;--mut:#5b6b7a;--blue:#0b4060;--accent:#0b4060;--red:#ec1f27;--line:#dde3e9;--soft:#edf1f4;--good:#16794c;--goodbg:#e3f4ec;--badbg:#fde8e9";
  var DARK = "--bg:#03182a;--card:#072a45;--ink:#f1f6fa;--mut:#9db6c9;--blue:#0b4a72;--accent:#5fb0e0;--red:#ec1f27;--line:#13476a;--soft:#0b3a5c;--good:#5fd39b;--goodbg:#0b3d3a;--badbg:#4a1d2c";
  function fname(ext) { return ((S.title || "ad-structure").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ad-structure") + "." + ext; }
  function dl(name, blob) { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }
  function getCss() { var el = document.getElementById("xc-css"); return Promise.resolve(el ? el.textContent : ""); }
  function htmlDoc(css) {
    return "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" + esc(S.title) + "</title><style>:root{" + LIGHT + ";color-scheme:light}@media (prefers-color-scheme:dark){:root{" + DARK + ";color-scheme:dark}}*{box-sizing:border-box}body{margin:0;padding:20px;background:var(--bg);color:var(--ink);font:12px/1.35 Inter,Arial,Helvetica,sans-serif}a{color:var(--accent)}" + css +
      "@page{size:landscape;margin:10mm}@media print{body{padding:0;background:#fff}.xc-sheet{border:0}.xc-lb{display:none!important}}</style></head><body>" + sheetHTML() + lbScript() + "</body></html>";
  }
  /* the preview popup inside the HTML export: the creatives of every ad, plus the same lightbox() as the editor */
  function lbScript() {
    if (!INCCR) return "";
    var data = {}; (function w(n, d) { if (d === 4) { var l = lbItems(n.cr); if (l.length) data[n.id] = l; } n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0);
    if (!Object.keys(data).length) return "";
    return "<script>(function(){var D=" + JSON.stringify(data).replace(/</g, "\\u003c") + ";(" + lightbox.toString() + ")(document,function(k){return D[k]||[];});})();<\/script>";
  }
  /* PNG / PDF: each picture is fetched first as a data: URL, because an image drawn from the page can't load pictures from other sites.
     Pictures that allow it come straight from their site; uploaded Drive files that don't come through Code.gs (drive_thumbs). */
  function toData(src, ms) {
    var t, job = fetch(src, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
      if (!/^image\//.test(b.type)) throw 0;
      return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result)); }; fr.onerror = rej; fr.readAsDataURL(b); });
    }).catch(function () { return ""; });
    return Promise.race([job, new Promise(function (res) { t = setTimeout(function () { res(""); }, ms || 8000); })]).then(function (v) { clearTimeout(t); return v; });
  }
  function rasterMedia() {
    var urls = []; (function w(n) { (n.cr || []).forEach(function (c) { var m = mediaOf(c); if (m && urls.indexOf(m.url) < 0) urls.push(m.url); }); n.kids.forEach(w); })(S.root);
    var out = {};
    return Promise.all(urls.map(function (u) { var t = mThumb(u); return t ? toData(t) : Promise.resolve(""); })).then(function (arr) {
      urls.forEach(function (u, i) { if (arr[i]) out[u] = arr[i]; });
      var miss = urls.filter(function (u) { return !out[u] && driveId(u); });
      if (!miss.length || !XPM.url()) return out;
      return fetch(XPM.url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: XPM.token(), action: "drive_thumbs", ids: miss.map(driveId) }) })
        .then(function (r) { return r.json(); }).then(function (r) { var th = (r && r.thumbs) || {}; miss.forEach(function (u) { if (th[driveId(u)]) out[u] = th[driveId(u)]; }); return out; }, function () { return out; });
    });
  }
  function toCanvas(css, emb) {
    return new Promise(function (ok, no) {
      var host = document.createElement("div"), base = LIGHT + ";background:#fff;color:#04233c;padding:24px;font:12px/1.35 Arial,Helvetica,sans-serif;box-sizing:border-box";
      host.setAttribute("style", base + ";position:fixed;left:-99999px;top:0;width:max-content");
      RASTER = true; EMB = emb || {}; try { host.innerHTML = "<style>*{box-sizing:border-box}" + css + "</style>" + sheetHTML(); } finally { RASTER = false; EMB = {}; } document.body.appendChild(host);
      var r = host.getBoundingClientRect(), W = Math.ceil(r.width), H = Math.ceil(r.height); host.setAttribute("style", base + ";position:fixed;left:-99999px;top:0;width:" + W + "px;height:" + H + "px");
      var hr = host.getBoundingClientRect(), links = [].map.call(host.querySelectorAll("[data-href]"), function (a) { var b = a.getBoundingClientRect(); return { x: b.left - hr.left, y: b.top - hr.top, w: b.width, h: b.height, url: a.getAttribute("data-href") }; });
      host.setAttribute("style", base + ";width:" + W + "px;height:" + H + "px");
      var xml = new XMLSerializer().serializeToString(host); host.remove();
      var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + W + "' height='" + H + "'><foreignObject width='100%' height='100%'>" + xml + "</foreignObject></svg>", img = new Image(), k = Math.min(2, Math.sqrt(16e6 / (W * H)));
      img.onload = function () { var cv = document.createElement("canvas"); cv.width = Math.round(W * k); cv.height = Math.round(H * k); var x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.scale(k, k); x.drawImage(img, 0, 0); ok({ canvas: cv, w: W, h: H, links: links }); };
      img.onerror = no; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }
  function busy(b, fn) { var o = b.textContent; b.disabled = true; b.textContent = "Preparing…"; Promise.resolve().then(fn).then(null, function () { toast("Export failed in this browser. Try Chrome or Edge, or use Export HTML."); }).then(function () { b.disabled = false; b.textContent = o; }); }
  function exportHTML() { return getCss().then(function (css) { dl(fname("html"), new Blob([htmlDoc(css)], { type: "text/html" })); }); }
  function rasterize() { return getCss().then(function (css) { return rasterMedia().then(function (emb) { return toCanvas(css, emb); }); }); }
  function exportPNG() { return rasterize().then(function (r) { return new Promise(function (ok) { r.canvas.toBlob(function (b) { dl(fname("png"), b); ok(); }, "image/png"); }); }); }
  function loadPdf() {
    if (window.jspdf) return Promise.resolve();
    return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  function exportPDF() {
    return getCss().then(function (css) {
      return rasterMedia().then(function (emb) { return toCanvas(css, emb); }).then(function (r) {
        return loadPdf().then(function () {
          var pdf = new window.jspdf.jsPDF({ orientation: r.w > r.h ? "l" : "p", unit: "px", format: [r.w, r.h], hotfixes: ["px_scaling"], compress: true });
          pdf.addImage(r.canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, r.w, r.h); /* JPEG keeps the file a few MB instead of tens */
          (r.links || []).forEach(function (l) { pdf.link(l.x, l.y, l.w, l.h, { url: l.url }); }); /* each picture opens its file in Drive (or its link) */
          pdf.save(fname("pdf"));
        }, function () { var w = window.open("", "_blank"); if (!w) throw new Error("popup"); w.document.write(htmlDoc(css)); w.document.close(); setTimeout(function () { w.focus(); w.print(); }, 400); toast("PDF library could not load, so the print dialog opened. Choose Save as PDF."); });
      });
    });
  }

  /* ---------- AI helper: instructions file with a prebaked prompt, and import of the reply ---------- */
  function extractJSON(t) {
    var i = t.indexOf("{"); if (i < 0) throw new Error("none");
    for (var d = 0, q = false, esc2 = false, j = i; j < t.length; j++) {
      var c = t[j]; if (q) { if (esc2) esc2 = false; else if (c === "\\") esc2 = true; else if (c === '"') q = false; continue; }
      if (c === '"') q = true; else if (c === "{") d++; else if (c === "}" && --d === 0) return t.slice(i, j + 1);
    } throw new Error("unbalanced");
  }
  function fromAI(o) {
    S = { nid: 0, title: o.title || "Campaign Structure", sub: o.subtitle || "", note: o.note || "", filter: "all", refs: [] };
    (Array.isArray(o.references) ? o.references : []).forEach(function (r) { if (r && (r.url || r.label)) S.refs.push({ label: String(r.label || ""), url: String(r.url || "") }); });
    var bud = function (b) { if (b == null || b === "") return ""; var v = pnum(b); return isFinite(v) ? peso(v) : String(b); }, arr = function (a) { return Array.isArray(a) ? a : []; };
    var fl = function (f) { var out = []; if (Array.isArray(f)) f.forEach(function (x) { if (x) out.push([String(x.label != null ? x.label : x.k != null ? x.k : x.key || ""), String(x.value != null ? x.value : x.v != null ? x.v : "")]); }); else if (f && typeof f === "object") Object.keys(f).forEach(function (k) { out.push([k, String(f[k])]); }); return out; };
    var ad = function (x) { return mk(String(x.name || "Ad"), bud(x.budget), fl(x.fields), []); };
    var aset = function (a) { return mk(String(a.name || "Ad set"), bud(a.budget), fl(a.fields), arr(a.ads).map(ad)); };
    var camp = function (c) { return mk(String(c.name || "Campaign"), bud(c.budget), fl(c.fields), arr(c.adSets).map(aset), { f: /^aw/i.test(c.funnel || "") ? "aw" : /^ac/i.test(c.funnel || "") ? "ac" : "" }); };
    S.root = mk("Total Media Budget", bud(o.totalBudget), [], arr(o.channels).map(function (ch, i) { return mk(String(ch.name || "Channel"), bud(ch.budget), fl(ch.fields), arr(ch.campaigns).map(camp), { c: /^#[0-9a-f]{6}$/i.test(ch.color || "") ? ch.color : PAL[i % PAL.length] }); }));
  }
  function importText(t, label) {
    var o = JSON.parse(extractJSON(t)); if (!((o.root && Array.isArray(o.root.kids)) || Array.isArray(o.channels))) throw new Error("not a plan");
    commit(); if (o.root) adopt(o); else fromAI(o); commit(); render(); toast(label + ". Undo brings the previous plan back.", undo);
  }
  function toAI() {
    var f = function (n) { return n.fields.filter(function (x) { return String(x.k).trim() || String(x.v).trim(); }).map(function (x) { return { label: x.k, value: x.v }; }); };
    return { title: S.title, subtitle: S.sub, note: S.note || "", totalBudget: S.root.budget, references: S.refs.filter(function (r) { return r.url || r.label; }).map(function (r) { return { label: r.label, url: r.url }; }),
      channels: S.root.kids.map(function (ch) { return { name: ch.name, budget: ch.budget, color: ch.c || "", fields: f(ch), campaigns: ch.kids.map(function (c) { return { name: c.name, budget: c.budget, funnel: c.f === "aw" ? "awareness" : c.f === "ac" ? "acquisition" : "", fields: f(c), adSets: c.kids.map(function (a) { return { name: a.name, budget: a.budget, fields: f(a), ads: a.kids.map(function (x) { return { name: x.name, budget: x.budget, fields: f(x) }; }) }; }) }; }) }; }) };
  }
  var AI_SAMPLE = { title: "Campaign Structure – December 2026", subtitle: "", totalBudget: "₱100,000", references: [{ label: "Brief", url: "https://example.com/brief" }],
    channels: [{ name: "Meta Ads", budget: "₱60,000", color: "#1f4e79", fields: [{ label: "Owner", value: "Paid social" }], campaigns: [{ name: "Awareness December", budget: "₱60,000", funnel: "awareness", fields: [{ label: "Goal", value: "Maximize reach" }, { label: "Audience", value: "All genders 25+" }],
      adSets: [{ name: "Metro Manila", budget: "₱40,000", fields: [], ads: [{ name: "Manila Ad", budget: "₱40,000", fields: [{ label: "Creatives", value: "5 creatives" }] }] }, { name: "Bataan", budget: "₱20,000", fields: [], ads: [] }] }] },
      { name: "Google Ads", budget: "₱40,000", color: "", fields: [], campaigns: [] }] };
  function aiPrompt(withPlan) {
    var L = ["You are helping me build an advertising campaign plan for the Ad Structure Editor, a tool that draws a plan as a tree:", "Total budget > Channel > Campaign > Ad set > Ad.", "",
      "YOUR TASK", "Read my structure (I will send it right after this message, or it is attached: plain text, a table, a spreadsheet, a screenshot or an org chart) and convert it into the JSON below, so I can paste your reply straight into the editor.", "",
      "RULES",
      "1. Keep names exactly as I wrote them. Do not invent channels, campaigns, ad sets or ads.",
      "2. Budgets are Philippine pesos (₱) unless I say otherwise. Write them as strings like \"₱50,000\". Use \"\" when I did not give one. Never guess a budget.",
      "3. Budgets must add up: channels = total budget, campaigns = their channel, ad sets = their campaign, ads = their ad set (ads usually have no budget, which is fine).",
      "4. If a campaign has exactly one ad set, or an ad set has exactly one ad, give that child the same budget as its parent.",
      "5. \"funnel\" on a campaign is \"awareness\", \"acquisition\", or \"\" if unclear.",
      "6. Put every other detail (goal, audience, location, interests, creatives, offer, dates, notes) in \"fields\" as label/value pairs on the card it belongs to.",
      "7. Put links in \"references\".",
      "8. Any level can be empty: a campaign with no ad sets, or an ad set with no ads, is fine. Use an empty list.",
      "9. \"color\" on a channel is an optional hex colour such as \"#1f4e79\", or \"\".", "",
      "OUTPUT", "Reply with ONE JSON code block in exactly this shape, containing only JSON. After the code block add a short \"Check\" list: every budget that does not add up (with the numbers), anything you assumed, and anything missing.", "",
      "SHAPE (example)", JSON.stringify(AI_SAMPLE, null, 2), ""];
    if (withPlan) L.push("MY CURRENT STRUCTURE (already in the editor). Apply my changes to it and return the complete updated JSON.", JSON.stringify(toAI(), null, 2));
    else L.push("MY STRUCTURE", "I will send it now. If any part is unreadable or unclear, ask me before guessing.");
    return L.join("\n");
  }
  function aiDoc(withPlan) {
    var p = aiPrompt(withPlan).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>Ad Structure Editor: AI instructions</title><style>:root{color-scheme:light dark;--bg:#f4f6f8;--card:#fff;--ink:#04233c;--mut:#5b6b7a;--line:#dde3e9;--acc:#ec1f27}@media(prefers-color-scheme:dark){:root{--bg:#03182a;--card:#072a45;--ink:#f1f6fa;--mut:#9db6c9;--line:#13476a}}" +
      "body{margin:0;padding:24px;background:var(--bg);color:var(--ink);font:15px/1.55 Inter,system-ui,Arial,sans-serif}main{max-width:860px;margin:0 auto}h1{font-size:24px;margin:0 0 4px}.mut{color:var(--mut);margin:0 0 8px}ol{padding-left:20px;margin:8px 0 0}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:16px 0}.row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}" +
      "pre{white-space:pre-wrap;word-break:break-word;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:14px;margin:0;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;max-height:560px;overflow:auto}button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:9px 16px;background:var(--acc);color:#fff;cursor:pointer}</style></head><body><main><h1>✦ AI instructions</h1>" +
      "<p class=\"mut\">" + (withPlan ? "Includes your current plan, so the AI can update it." : "Turns your structure into a plan you can import.") + "</p><div class=\"card\"><b>How to use</b><ol><li>Press <b>Copy prompt</b> below and paste it into your AI chatbot.</li><li>In the same chat, send your actual structure: type it, paste a table, or attach a spreadsheet or screenshot.</li><li>The AI replies with one JSON block. Copy it.</li><li>In the Ad Structure Editor, open <b>✦ AI › Paste AI result</b> and press Import. Undo brings back your previous plan.</li></ol></div>" +
      "<div class=\"card\"><div class=\"row\"><b>Prompt</b><button id=\"c\" type=\"button\">Copy prompt</button></div><pre id=\"p\">" + p + "</pre></div></main><script>document.getElementById('c').onclick=function(){var t=document.getElementById('p').textContent,b=this;function ok(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy prompt'},1800)}function fb(){var r=document.createRange();r.selectNodeContents(document.getElementById('p'));var s=getSelection();s.removeAllRanges();s.addRange(r);try{document.execCommand('copy');ok()}catch(e){}}if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(ok,fb)}else fb()};<\/script></body></html>";
  }

  /* ---------- plans in Google Drive (through Code.gs; one .json file per plan in the plans folder) ---------- */
  var PL = ls("xpm_adstruct_plan", null), PLS = []; /* the Drive plan the editor is working on: { id, name, at } */
  function hsh(t) { for (var i = 0, h = 5381; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
  function planLink(p) { PL = p; try { if (p) localStorage.setItem("xpm_adstruct_plan", JSON.stringify(p)); else localStorage.removeItem("xpm_adstruct_plan"); } catch (e) {} planChip(); }
  var PLICON = "<svg class='xc-plic' viewBox='0 0 24 24' fill='none' aria-hidden='true'><path d='M12 9.5V15.5M12 15.5L10 13.5M12 15.5L14 13.5M8.4 19C5.41766 19 3 16.6044 3 13.6493C3 11.2001 4.8 8.9375 7.5 8.5C8.34694 6.48637 10.3514 5 12.6893 5C15.684 5 18.1317 7.32251 18.3 10.25C19.8893 10.9449 21 12.6503 21 14.4969C21 16.9839 18.9853 19 16.5 19L8.4 19Z' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>";
  function dirtyPlan() { return !!(PL && PL.h && S && S.root && hsh(snap()) !== PL.h); }
  function planChip() { shallBtn(); var c = $("#xc-plchip"); if (!c) return; var d = dirtyPlan(); c.innerHTML = PLICON + "<span>" + (PL ? esc(PL.name) : "Plans") + "</span>" + (d ? "<i class='xc-dirty' aria-label='Unsaved changes'></i>" : ""); c.title = PL ? (d ? "“" + PL.name + "” has changes not saved to Drive" : "“" + PL.name + "” is saved in Drive") : "Plans saved in Google Drive"; }
  /* creatives changed: the Drive plan that is open is saved too, so its images, videos and requests are never only in this browser */
  function autoPlan(msg) {
    if (!PL) { toast(msg + " Save the plan to Drive to keep them in a plan."); return; }
    toast(msg + " Saving “" + PL.name + "” to Drive…");
    plSave(false, null, msg + " “" + PL.name + "” updated in Drive.");
  }
  /* ---------- the structure loaded for everyone ----------
     The admin picks one plan (button beside the plan chip, or Share in Plans). View-only users always see it. Editors get it
     opened for them the first time it's shared (or asked first if they have unsaved work), and the open copy follows Drive. */
  function shallBtn() {
    var b = $("#xc-shall"); if (!b) return;
    var on = !!(PL && SHARE.id === PL.id);
    b.innerHTML = on ? "<span class='dot'></span>Loaded for everyone" : "Load for everyone";
    b.classList.toggle("on", on); b.disabled = !PL && !on;
    b.title = !PL ? "Save this structure to Drive first (Plans), then load it for everyone" : on ? "Everyone opens “" + PL.name + "”. Click to stop." : "Make “" + PL.name + "” the structure everyone opens, view-only users included";
  }
  function shareSet(id, name, hb) {
    return plPost({ action: "plan_share", id: id, name: name, hideBudget: !!hb }).then(function (r) {
      SHARE = r.app.share; if (XPM.setApp) XPM.setApp(r.app); seenShare(SHARE.id); shallBtn(); return SHARE;
    });
  }
  function seenShare(id) { try { localStorage.setItem("xpm_ase_seenshare", JSON.stringify(id || "")); } catch (e) {} }
  function shareBar(html) { var el = $("#xc-shbar"); if (el) el.innerHTML = html ? "<div class='vo-bar xc-shnote'>" + html + "</div>" : ""; }
  function openShared(p, quiet) {
    return plPost({ action: "plan_load", id: p.id }).then(function (r) {
      var o = JSON.parse(r.data); if (!o.root || !Array.isArray(o.root.kids)) throw new Error("The shared file isn't an ad structure.");
      if (S && S.root) commit(); adopt(o); commit(); planLink({ id: p.id, name: p.name, at: p.updated, h: hsh(snap()) }); seenShare(p.id); shareBar(""); render(); refreshOut();
      if (!quiet) toast("Opened “" + p.name + "”, the structure loaded for everyone." + (H.length > 1 ? " Undo brings back what was on screen." : ""), H.length > 1 ? undo : null);
    });
  }
  /* editors: open the shared structure when it's new to this browser, and keep an untouched copy of it up to date */
  function followShare() {
    return plPost({ action: "plan_list" }).then(function (r) {
      if (r.share) SHARE = r.share; shallBtn();
      var p = (r.plans || []).filter(function (x) { return x.id === SHARE.id; })[0]; if (!p) return;
      var seen = ls("xpm_ase_seenshare", ""), dirty = dirtyPlan();
      if (PL && PL.id === p.id) { if (!dirty && p.updated && PL.at !== p.updated) return openShared(p, true).then(function () { toast("“" + p.name + "” was updated in Drive, so it was reloaded."); }); return; }
      if (seen === p.id) return; /* they chose to work on something else after seeing it */
      if (!dirty) return openShared(p);
      shareBar("<span><b>“" + esc(p.name) + "” is loaded for everyone.</b> You have unsaved changes here, so it wasn't opened.</span><button type='button' class='btn' id='xc-shopen'>Open it</button><button type='button' class='btn' id='xc-shno'>Not now</button>");
      $("#xc-shopen").onclick = function () { if (confirm("Open “" + p.name + "”? It replaces the plan on screen (Undo brings it back).")) openShared(p).catch(function (e) { toast("Couldn't open it: " + e.message); }); };
      $("#xc-shno").onclick = function () { seenShare(p.id); shareBar(""); };
    }).catch(function () {});
  }
  function plPost(body) {
    body.token = XPM.token();
    return fetch(XPM.url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); })
      .then(function (r) { if (!r.ok) throw new Error(/unknown action/i.test(r.error || "") ? "Redeploy Code.gs as a new version to use plans." : r.error || "Unknown error"); return r; });
  }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); }
  function plErr(t) { $("#xc-plerr").textContent = t || ""; }
  function plList() {
    var box = $("#xc-pll");
    box.innerHTML = PLS.length ? PLS.map(function (p) {
      var cur = PL && PL.id === p.id;
      var sh = SHARE.id === p.id, adm = XPM.admin && XPM.admin();
      return "<div class='xc-plr" + (cur ? " cur" : "") + (sh ? " shared" : "") + "' data-id='" + esc(p.id) + "'><span class='nm'><b data-nm>" + esc(p.name) + "</b>" + (cur ? "<em>Open now</em>" : "") + (sh ? "<em class='sh'>Shared with everyone</em>" : "") + "<small>Saved " + esc(when(p.updated)) + "</small>" +
        (sh && adm ? "<label class='xc-shb'><input type='checkbox' data-pl='hideb'" + (SHARE.hideBudget ? " checked" : "") + "> Hide budgets from view-only users</label>" : "") + "</span>" +
        (adm ? "<button type='button' class='btn" + (sh ? " on" : "") + "' data-pl='share' title='" + (sh ? "Stop sharing: view-only users then see nothing" : "Everyone with view access sees this structure") + "'>" + (sh ? "Unshare" : "Share") + "</button>" : "") +
        "<button type='button' class='btn' data-pl='load'>" + (cur ? "Reload" : "Open") + "</button><button type='button' class='btn' data-pl='ren'>Rename</button><button type='button' class='btn xc-dng' data-pl='del'>Delete</button></div>";
    }).join("") : "<p class='note' style='margin:8px 0'>No plans yet. Name this one above and save it.</p>";
  }
  function plRefresh() { $("#xc-pll").innerHTML = "<p class='note' style='margin:8px 0'>Loading plans…</p>"; return plPost({ action: "plan_list" }).then(function (r) { PLS = r.plans || []; if (r.share) SHARE = r.share; if (PL && !PLS.some(function (p) { return p.id === PL.id; })) planLink(null); plList(); }).catch(function (e) { $("#xc-pll").innerHTML = ""; plErr("Couldn't load plans: " + e.message); }); }
  function openPlans() {
    plErr(""); $("#xc-plname").value = PL ? "" : S.title || ""; $("#xc-plover").hidden = !PL; if (PL) $("#xc-plcur").textContent = PL.name;
    $("#xc-plans").hidden = false; plRefresh();
  }
  function plSave(asNew, btn, okMsg) {
    commit();
    var name = asNew ? $("#xc-plname").value.trim() || S.title || "Untitled plan" : PL && PL.name;
    if (!name) return;
    if (asNew && PLS.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); }) && !confirm("A plan called “" + name + "” already exists. Save another plan with the same name?")) return;
    if (btn) { btn.disabled = true; btn.dataset.t = btn.innerHTML; btn.textContent = "Saving…"; }
    var data = snap();
    return plPost({ action: "plan_save", id: asNew ? "" : PL.id, name: name, data: data }).then(function (r) {
      planLink({ id: r.plan.id, name: r.plan.name, at: r.plan.updated, h: hsh(data) }); toast(okMsg || "Saved “" + r.plan.name + "” to Drive.");
      if (!$("#xc-plans").hidden) { $("#xc-plover").hidden = false; $("#xc-plcur").textContent = r.plan.name; $("#xc-plname").value = ""; plRefresh(); }
    }).catch(function (e) { plErr("Couldn't save: " + e.message); toast("Couldn't save to Drive: " + e.message); })
      .then(function () { if (btn) { btn.disabled = false; btn.innerHTML = btn.dataset.t; } });
  }
  function noteFit() { var t = $("#xc-notein"); if (!t) return; t.style.height = "auto"; t.style.height = Math.max(36, t.scrollHeight + 2) + "px"; }
  function plInit() { /* runs once the page markup exists */
  $("#xc-plans").addEventListener("click", function (e) {
    var m = $("#xc-plans"); if (e.target === m) { m.hidden = true; return; }
    var b = e.target.closest("[data-pl]"); if (!b) return;
    var a = b.dataset.pl, row = b.closest(".xc-plr"), id = row && row.dataset.id, p = PLS.filter(function (x) { return x.id === id; })[0];
    plErr("");
    if (a === "close") m.hidden = true;
    else if (a === "saveas") plSave(true, b);
    else if (a === "save") plSave(false, b);
    else if (a === "load" && p) {
      if (!confirm("Open “" + p.name + "”? It replaces the plan on screen (Undo brings it back).")) return;
      b.disabled = true; b.textContent = "Opening…";
      plPost({ action: "plan_load", id: p.id }).then(function (r) {
        var o = JSON.parse(r.data); if (!o.root || !Array.isArray(o.root.kids)) throw new Error("That file isn't an Ad Structure Editor plan.");
        commit(); adopt(o); commit(); planLink({ id: p.id, name: p.name, at: p.updated, h: hsh(snap()) }); render(); m.hidden = true; refreshOut(); toast("Opened “" + p.name + "”. Undo brings back what was on screen.", undo);
      }).catch(function (er) { plErr("Couldn't open: " + er.message); b.disabled = false; b.textContent = "Open"; });
    }
    else if (a === "ren" && p) {
      var nm = row.querySelector("[data-nm]");
      nm.outerHTML = "<span class='xc-plre'><input type='text' class='xc-in' value='" + esc(p.name) + "'><button type='button' class='btn pri' data-pl='rensave'>Save</button><button type='button' class='btn' data-pl='rencancel'>Cancel</button></span>";
      var inp = row.querySelector(".xc-plre input"); inp.focus(); inp.select();
      inp.onkeydown = function (ev) { if (ev.key === "Enter") row.querySelector("[data-pl='rensave']").click(); else if (ev.key === "Escape") { ev.stopPropagation(); plList(); } };
    }
    else if (a === "rencancel") plList();
    else if ((a === "share" || a === "hideb") && p) { /* admin: the structure every view-only user sees, and whether its budgets show */
      var on = a === "share" ? SHARE.id !== p.id : true, hb = a === "hideb" ? b.checked : SHARE.id === p.id && SHARE.hideBudget;
      if (a === "share" && on && SHARE.id && !confirm("Share “" + p.name + "” with everyone instead of “" + (SHARE.name || "the current one") + "”? Only one structure is shared at a time.")) return;
      b.disabled = true;
      shareSet(on ? p.id : "", on ? p.name : "", on && hb).then(function () { plList(); toast(on ? (a === "share" ? "“" + p.name + "” is now shared with everyone." : hb ? "Budgets are hidden from view-only users." : "View-only users see the budgets.") : "Nothing is shared now."); })
        .catch(function (er) { plErr("Couldn't change sharing: " + er.message); b.disabled = false; });
    }
    else if (a === "rensave" && p) {
      var v = row.querySelector(".xc-plre input").value.trim(); if (!v) return;
      b.disabled = true;
      plPost({ action: "plan_rename", id: p.id, name: v }).then(function (r) { p.name = r.plan.name; if (PL && PL.id === p.id) { planLink({ id: p.id, name: p.name, at: PL.at, h: PL.h }); $("#xc-plcur").textContent = p.name; } plList(); })
        .catch(function (er) { plErr("Couldn't rename: " + er.message); b.disabled = false; });
    }
    else if (a === "del" && p) {
      if (!confirm("Delete “" + p.name + "”? It moves to the Drive trash, where it can be restored for 30 days.")) return;
      b.disabled = true;
      plPost({ action: "plan_delete", id: p.id }).then(function () { PLS = PLS.filter(function (x) { return x.id !== p.id; }); if (PL && PL.id === p.id) { planLink(null); $("#xc-plover").hidden = true; } plList(); toast("Deleted “" + p.name + "”."); })
        .catch(function (er) { plErr("Couldn't delete: " + er.message); b.disabled = false; });
    }
  });
  $("#xc-plopen").onclick = openPlans; $("#xc-plchip").onclick = openPlans;
  if ($("#xc-shall")) $("#xc-shall").onclick = function () {
    var b = this;
    if (PL && SHARE.id === PL.id) { if (!confirm("Stop loading “" + PL.name + "” for everyone? View-only users will see nothing until you load another one.")) return; b.disabled = true; shareSet("", "", false).then(function () { toast("Nothing is loaded for everyone now."); }).catch(function (e) { toast("Couldn't change it: " + e.message); shallBtn(); }); return; }
    if (!PL) { openPlans(); return; }
    var go = function () { b.disabled = true; b.textContent = "Loading for everyone…"; return shareSet(PL.id, PL.name, SHARE.id === PL.id && SHARE.hideBudget).then(function () { toast("Everyone now opens “" + PL.name + "”."); }); };
    if (dirtyPlan()) { if (!confirm("“" + PL.name + "” has changes not saved to Drive. Save them and load it for everyone?")) return; b.disabled = true; Promise.resolve(plSave(false, null, "Saved “" + PL.name + "” to Drive.")).then(function () { if (dirtyPlan()) throw new Error("the save didn't go through"); return go(); }).catch(function (e) { toast("Couldn't load it for everyone: " + e.message); shallBtn(); }); return; }
    go().catch(function (e) { toast("Couldn't load it for everyone: " + e.message); shallBtn(); });
  };
  $("#xc-plsave").onclick = function () { if (PL) plSave(false); else openPlans(); };
  planChip();
  /* the note under the chart grows with its text */
  if ($("#xc-notein")) { $("#xc-notein").addEventListener("input", function () { S.note = this.value; noteFit(); touch(); }); $("#xc-notein").addEventListener("blur", commit); }
  }

  /* ---------- requests: status and output from Asset Requests ---------- */
  var AR_DEF = ["Requested", "Awaiting Approval", "Assigned", "Doing", "Revising", "For Posting", "Posted", "Done", "On Hold"];
  function stCol(st) { var c = AR_COL[String(st || "").toLowerCase()] || "#e3e3e3", v = parseInt(c.slice(1), 16); return "background:" + c + ";color:" + ((0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) > 150 ? "#1d2a33" : "#fff"); }
  /* anyone, view-only included, can change a request's status here and it changes in Asset Requests */
  function stSel(cur, attr) {
    var l = (ARST.length ? ARST : AR_DEF).filter(function (x) { return !/^archived$/i.test(x); }); if (cur && l.indexOf(cur) < 0) l = l.concat([cur]);
    return "<select class='xc-stsel' " + attr + " style='" + stCol(cur) + "' aria-label='Status in Asset Requests'>" + l.map(function (x) { return "<option" + (x === cur ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select>";
  }
  function setReqStatus(id, st, el) {
    if (el) { el.disabled = true; el.setAttribute("style", stCol(st)); }
    return arPost({ action: "update", id: id, fields: { status: st } }).then(function () {
      LOOK[id] = Object.assign({}, LOOK[id] || {}, { status: st }); toast("Status set to “" + st + "” in Asset Requests."); render(); return LOOK[id];
    }).catch(function (e) { toast("Couldn't change the status: " + e.message); if (el) el.disabled = false; return null; });
  }
  function outLink(o) { return String(o || "").split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); })[0] || ""; }
  function previewable(u) { return !!(driveId(u) || /\.(jpe?g|png|gif|webp|avif|mp4|mov|webm|m4v)(\?|#|$)/i.test(u)); }
  /* every sent request in the plan: its status, and its output as the picture when it's a Drive file or a direct image / video */
  function refreshOut() {
    if (!XPM.assetUrl || !XPM.assetUrl()) return Promise.resolve();
    var ids = []; (function w(n, d) { if (d === 4) (n.cr || []).forEach(function (c) { if (isReq(c) && c.sent && ids.indexOf(c.id) < 0) ids.push(c.id); }); n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0);
    if (!ids.length) return Promise.resolve();
    return arPost({ action: "lookup", ids: ids }).then(function (r) {
      arLists(r);
      var rows = r.rows || {}, was = JSON.stringify(OUT); OUT = {};
      ids.forEach(function (id) { var x = rows[id]; if (!x) return; LOOK[id] = x; var u = outLink(x.output); if (u && previewable(u)) OUT[id] = u; });
      if (JSON.stringify(OUT) !== was) render();
    }).catch(function () {});
  }
  function crById(cid) { var hit = null; (function w(n, d) { if (d === 4) (n.cr || []).forEach(function (c) { if (!hit && c.id === cid) hit = c; }); if (!hit) n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0); return hit; }
  /* one request, opened from its dashed tile: what it is, the ads it's on, its status and output in Asset Requests */
  var RQ = null;
  function reqView(nid, cid) {
    var c = crById(cid); if (!c) return;
    RQ = { nid: nid, cid: cid }; $("#xc-rq").hidden = false; rqDraw(c, LOOK[cid], !LOOK[cid] && c.sent);
    if (c.sent && XPM.assetUrl && XPM.assetUrl()) arPost({ action: "lookup", ids: [cid] }).then(function (r) {
      arLists(r);
      var x = (r.rows || {})[cid]; if (x) LOOK[cid] = x; else delete LOOK[cid];
      if (RQ && RQ.cid === cid && !$("#xc-rq").hidden) rqDraw(c, LOOK[cid], false);
    }).catch(function (e) { if (RQ && RQ.cid === cid) rqDraw(c, LOOK[cid], false, "Couldn't reach Asset Requests: " + e.message); });
  }
  function rqDraw(c, lk, loading, err) {
    var box = $("#xc-rq .xc-rqbox"), on = adsWith(c.id, null), refs = String(c.refs || "").split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); });
    var out = lk ? outLink(lk.output) : "", ins = stripPlace(c.ins);
    var full = lk && !lk.archived && reqEdit(); /* Asset Requests editors: every field, as the sheet has it */
    if (lk && !lk.archived) { if (lk.instructions != null && String(lk.instructions).trim()) ins = lk.instructions; if (lk.refs != null && String(lk.refs).trim()) c = Object.assign({}, c, { refs: lk.refs }); }
    function sec(t, h) { return "<div class='xc-rqs'><h3>" + t + "</h3>" + h + "</div>"; }
    function thumbs(list) { return list.map(function (u) { var t = mThumb(u); return t ? "<a class='xc-rqt' href='" + esc(hrefOf(u)) + "' target='_blank' rel='noopener noreferrer'><img src='" + esc(t) + "' alt='' referrerpolicy='no-referrer' onerror=\"this.parentNode.remove()\"></a>" : ""; }).join(""); }
    var status = loading ? "<span class='note'>Checking Asset Requests…</span>" : lk ? (lk.archived ? "<span class='xc-crs' style='" + stCol(lk.status) + "'>" + esc(lk.status || "Archived") + "</span><span class='note'>Archived</span>" : stSel(lk.status, "id='xc-rqst'"))
      : c.sent ? "<span class='note'>Not found in Asset Requests</span>" : "<span class='xc-crs ns'>Not sent yet</span>";
    if (full) { rqForm(box, c, lk, on, err); return; }
    box.innerHTML = "<div class='xc-crh'><div><h2>" + tico(c.type, 20) + " " + esc(String((lk && lk.deliverables) || c.del || "").trim() || "Request") + "</h2><p class='note'>" + esc([c.type || "Image", c.date ? "Target " + c.date : "No target date", lk && lk.assigned ? "Assigned to " + lk.assigned : ""].filter(Boolean).join(" · ")) + "</p></div><button type='button' class='xc-ib xc-crclose' data-rq='close' aria-label='Close'>×</button></div>" +
      "<div class='xc-rqst'><span>Status</span>" + status + (lk ? "<a class='xc-rqar' href='asset-requests.html#req=" + encodeURIComponent(c.id) + "' target='_blank' rel='noopener'>Open in Asset Requests ↗</a>" : "") + "</div>" +
      sec("On " + on.length + (on.length === 1 ? " ad" : " ads"), "<ul class='xc-rqon'>" + on.map(function (id) { return "<li" + (id === RQ.nid ? " class='cur'" : "") + ">" + esc(pathOf(id)) + "</li>"; }).join("") + "</ul>") +
      sec("Instructions", ins ? "<div class='xc-rqx'>" + esc(ins) + "</div>" : "<div class='note'>No instructions.</div>") +
      (refs.length || String(c.refs || "").trim() ? sec("References", "<div class='xc-rqth'>" + thumbs(refs) + "</div><div class='xc-rqx'>" + String(c.refs || "").split(/\n+/).map(function (l) { return linkify(l); }).join("<br>") + "</div>") : "") +
      sec("Output", (out ? "<div class='xc-rqth'>" + thumbs([out]) + "</div><a class='xc-rqol' href='" + esc(out) + "' target='_blank' rel='noopener noreferrer'>" + esc(out) + "</a>" : "") +
        (lk && !lk.archived ? "<div class='xc-rqo'><input type='text' class='xc-in' id='xc-rqout' value='" + esc(out) + "' placeholder='Link to the finished image or video'><button type='button' class='btn pri' data-rq='out'>Save link</button></div><p class='note' style='margin:4px 0 0'>A Google Drive <b>file</b> link (not a folder) becomes this asset's picture on the cards and in exports.</p>"
          : !out ? "<div class='note'>" + (c.sent ? "No output yet." : "Send this request from the creatives editor first, then the output link can be added here.") + "</div>" : "")) +
      (err ? "<p class='xc-perr'>" + esc(err) + "</p>" : "") +
      "<div class='xc-crf'>" + (VIEW ? "" : "<button type='button' class='btn' data-rq='edit'>Edit creatives on this ad</button>") + "<span style='flex:1'></span><button type='button' class='btn' data-rq='close'>Close</button></div>";
  }
  /* the whole request, editable (Asset Requests editors), saved to the sheet; with Ad Structure edit the plan's copy follows */
  function rqForm(box, c, lk, on, err) {
    function opt(list, cur, none) { var l = (list || []).slice(); if (cur && l.indexOf(cur) < 0) l.push(cur); return (none ? "<option value=''" + (cur ? "" : " selected") + ">" + none + "</option>" : "") + l.map(function (x) { return "<option" + (x === cur ? " selected" : "") + ">" + esc(x) + "</option>"; }).join(""); }
    var types = ARLS.types.length ? ARLS.types : ["Image", "Video", "Carousel"], out = outLink(lk.output);
    var refs = String(lk.refs || c.refs || ""), rl = refs.split(/\s+/).filter(function (u) { return /^https?:\/\//i.test(u); });
    box.innerHTML = "<div class='xc-crh'><div><h2>" + tico(lk.type || c.type, 20) + " Request</h2><p class='note'>Saved to Asset Requests" + (VIEW ? "" : ", and to this plan's copy") + ".</p></div><button type='button' class='xc-ib xc-crclose' data-rq='close' aria-label='Close'>×</button></div>" +
      "<div class='xc-rqf'><label class='w'>Deliverable<input type='text' class='xc-in' id='rq-del' value='" + esc(lk.deliverables || c.del || "") + "'></label>" +
      "<label>Status" + stSel(lk.status, "id='rq-st'") + "</label>" +
      "<label>Asset type<select class='xc-in' id='rq-type'>" + opt(types, lk.type || c.type) + "</select></label>" +
      "<label>Assigned<select class='xc-in' id='rq-as'>" + opt(ARLS.assignees, lk.assigned, "Unassigned") + "</select></label>" +
      "<label>Posting date<input type='date' class='xc-in' id='rq-date' value='" + esc(lk.date || c.date || "") + "'></label>" +
      "<label class='w'>Instructions<textarea class='xc-in' id='rq-ins' rows='4'>" + esc(lk.instructions != null && String(lk.instructions).trim() ? lk.instructions : stripPlace(c.ins)) + "</textarea></label>" +
      "<label class='w'>References<textarea class='xc-in' id='rq-refs' rows='2' placeholder='Links or notes, one per line'>" + esc(refs) + "</textarea></label>" +
      (rl.length ? "<div class='w xc-rqth'>" + rl.map(function (u) { var t = mThumb(u); return t ? "<a class='xc-rqt' href='" + esc(hrefOf(u)) + "' target='_blank' rel='noopener noreferrer'><img src='" + esc(t) + "' alt='' referrerpolicy='no-referrer' onerror=\"this.parentNode.remove()\"></a>" : ""; }).join("") + "</div>" : "") +
      "<label class='w'>Output link<input type='text' class='xc-in' id='rq-out' value='" + esc(out) + "' placeholder='Link to the finished image or video'><span class='note' style='font-weight:400'>A Google Drive <b>file</b> link (not a folder) becomes this asset's picture on the cards and in exports.</span></label></div>" +
      "<div class='xc-rqs'><h3>On " + on.length + (on.length === 1 ? " ad" : " ads") + "</h3><ul class='xc-rqon'>" + on.map(function (id) { return "<li" + (id === RQ.nid ? " class='cur'" : "") + ">" + esc(pathOf(id)) + "</li>"; }).join("") + "</ul></div>" +
      (err ? "<p class='xc-perr'>" + esc(err) + "</p>" : "") +
      "<div class='xc-crf'><a class='btn' href='asset-requests.html#req=" + encodeURIComponent(c.id) + "' target='_blank' rel='noopener'>Open in Asset Requests ↗</a>" + (VIEW ? "" : "<button type='button' class='btn' data-rq='edit'>Edit creatives on this ad</button>") + "<span style='flex:1'></span><button type='button' class='btn' data-rq='close'>Cancel</button><button type='button' class='btn pri' data-rq='saveall'>Save</button></div>";
    var sel = $("#rq-st"); if (sel) sel.onchange = function () { sel.setAttribute("style", stCol(sel.value)); };
  }
  function rqSaveAll(btn) {
    var cid = RQ.cid, c = crById(cid), lk = LOOK[cid] || {}, v = function (id) { var el = $("#" + id); return el ? el.value.trim() : ""; };
    var now = { deliverables: v("rq-del"), status: v("rq-st"), type: v("rq-type"), assigned: v("rq-as"), date: v("rq-date"), instructions: $("#rq-ins").value.trim(), refs: $("#rq-refs").value.trim(), output: v("rq-out") }, f = {};
    if (!now.deliverables) { toast("Give the request a deliverable name."); return; }
    if (now.output && !/^https?:\/\//i.test(now.output)) { toast("The output link must start with http:// or https://"); return; }
    Object.keys(now).forEach(function (k) { var was = k === "output" ? outLink(lk.output) : String(lk[k] == null ? "" : lk[k]).trim(); if (now[k] !== was) f[k] = now[k]; });
    if (!Object.keys(f).length) { $("#xc-rq").hidden = true; return; }
    btn.disabled = true; btn.textContent = "Saving…";
    arPost({ action: "update", id: cid, fields: f }).then(function () {
      LOOK[cid] = Object.assign({}, lk, f);
      if (f.hasOwnProperty("output")) { if (f.output && previewable(f.output)) OUT[cid] = f.output; else delete OUT[cid]; }
      if (!VIEW) { /* the plan's copy of the request, on every ad that uses it */
        var map = { deliverables: "del", type: "type", date: "date", instructions: "ins", refs: "refs" }, ch = 0;
        (function w(n, d) { if (d === 4) (n.cr || []).forEach(function (x) { if (x.id !== cid) return; Object.keys(map).forEach(function (k) { if (f.hasOwnProperty(k)) { x[map[k]] = f[k]; ch = 1; } }); }); n.kids.forEach(function (k) { w(k, d + 1); }); })(S.root, 0);
        if (ch) { commit(); autoPlan("Request updated."); }
      }
      render(); $("#xc-rq").hidden = true; toast("Saved to Asset Requests.");
    }).catch(function (e) { btn.disabled = false; btn.textContent = "Save"; toast("Couldn't save: " + e.message); });
  }
  /* ---------- load / start ---------- */
  function fixNode(n) { n.kids = Array.isArray(n.kids) ? n.kids : []; n.fields = Array.isArray(n.fields) ? n.fields : []; n.name = n.name == null ? "" : String(n.name); n.budget = n.budget == null ? "" : String(n.budget); n.kids.forEach(fixNode); }
  function maxId(n) { return Math.max(+String(n.id).replace(/\D/g, "") || 0, Math.max.apply(null, [0].concat(n.kids.map(maxId)))); }
  function adopt(o) { fixNode(o.root); S = { nid: Math.max(o.nid || 0, maxId(o.root)), title: o.title || "", sub: o.sub || "", note: o.note || "", filter: "all", refs: Array.isArray(o.refs) ? o.refs : [], root: o.root }; }
  function fresh() { H = []; HP = -1; commit(); render(); }

  /* ---------- page markup ---------- */
  var ICO_DL = "<svg viewBox='0 0 16 16' width='16' height='16' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M8 2v8M4.5 7 8 10.5 11.5 7M3 13h10'/></svg>";
  var ICO_GEAR = "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z'/></svg>";
  function dd(id, label, tip, items) { return "<div class='ase-dd'><button type='button' class='btn ase-ic' data-dd='" + id + "' aria-haspopup='menu' aria-expanded='false' title='" + tip + "' aria-label='" + tip + "'>" + label + "</button><div class='ase-menu' role='menu' hidden>" + items + "</div></div>"; }
  var HIDEBTN = "<button class='btn xc-hbv' type='button' id='xc-hbv' aria-pressed='false'></button>";
  $("#main").innerHTML = "<div class='view ase" + (VIEW ? " ase-view" : "") + "'><div class='top'><div><h1>Ad Structure" + (VIEW ? "" : " Editor") + "</h1><p class='sub'>" + (VIEW ? "The ad structure shared with the team. Click a dashed tile to see its request." : "Plan channels, campaigns, ad sets and ads, check that budgets add up, then export.") + "</p></div></div>" +
    "<div id='xc-shbar'></div>" + (VIEW ? XPM.viewBar("You can't change budgets or the structure, or attach creatives. Open a pending asset (dashed tile) to work on its request" + (XPM.can && XPM.can("assets") ? ": every field can be edited, as in Asset Requests." : ": change its status and add the output link.")) : "") +
    "<div class='card ase-tools'><div class='ase-row'><div class='tabs' style='margin:0'><button type='button' data-fv='all' class='on'>All budgets</button><button type='button' data-fv='aw'>Awareness only</button><button type='button' data-fv='ac'>Acquisition only</button></div>" +
    (VIEW ? "<div class='btns'><span class='xc-shname' id='xc-shname'></span>" + HIDEBTN + "</div><div class='ase-exp'>" + dd("exp", ICO_DL, "Export", "<button type='button' role='menuitem' data-x='html'>HTML (standalone page)</button><button type='button' role='menuitem' data-x='pdf'>PDF</button><button type='button' role='menuitem' data-x='png'>PNG image</button><hr><button type='button' role='menuitemcheckbox' id='xc-xbud'></button><button type='button' role='menuitemcheckbox' id='xc-xcr'></button>") + "<span hidden><button id='xc-plchip'></button><button id='xc-add'></button><button id='xc-undo'></button><button id='xc-redo'></button><button id='xc-plsave'></button><button id='xc-plopen'></button><button id='xc-save'></button><button id='xc-open'></button><button id='xc-allcr'></button><button id='xc-def'></button><button id='xc-blank'></button><button id='xc-paste'></button><input type='file' id='xc-file' hidden></span></div></div></div>" :
    "<div class='btns'><button class='btn pri' type='button' id='xc-add'>+ Add channel</button><button class='btn' type='button' id='xc-undo' disabled>Undo</button><button class='btn' type='button' id='xc-redo' disabled>Redo</button><button class='btn xc-plchip' type='button' id='xc-plchip' title='Plans saved in Google Drive'></button>" + (XPM.admin && XPM.admin() ? "<button class='btn xc-shall' type='button' id='xc-shall'></button>" : "") + HIDEBTN + "</div>" +
    "<div class='ase-exp'>" + dd("ai", "✦ AI", "AI helper", "<button type='button' role='menuitem' data-ai='plain'>Download instructions (.html)</button><button type='button' role='menuitem' data-ai='plan'>Instructions + my current plan</button><hr><button type='button' role='menuitem' id='xc-paste'>Paste AI result…</button>") +
    dd("exp", ICO_DL, "Export", "<button type='button' role='menuitem' data-x='html'>HTML (standalone page)</button><button type='button' role='menuitem' data-x='pdf'>PDF</button><button type='button' role='menuitem' data-x='png'>PNG image</button><hr><button type='button' role='menuitemcheckbox' id='xc-xbud'></button><button type='button' role='menuitemcheckbox' id='xc-xcr'></button>") +
    dd("set", ICO_GEAR, "Plan settings", "<button type='button' role='menuitem' id='xc-plsave'>Save plan to Drive</button><button type='button' role='menuitem' id='xc-plopen'>Plans in Drive…</button><hr><button type='button' role='menuitem' id='xc-save'>Download backup (.json)</button><button type='button' role='menuitem' id='xc-open'>Open backup file</button><hr><button type='button' role='menuitem' id='xc-allcr'></button><hr><button type='button' role='menuitem' id='xc-def'>Load sample</button><button type='button' role='menuitem' id='xc-blank'>Start blank</button>") + "</div></div>" +
    "<input type='file' id='xc-file' accept='.json,application/json' hidden>" +
    "<p class='note' style='margin:0'>Hover a card for its tools. Drag by the grip, or press and hold a card on a phone, to rearrange. Or choose Move on a card, then click where it should go. Click a dashed tile to see that request. Exports leave out the + icons, tools and checker.</p></div>") +
    "<div class='card xc-checker'" + (VIEW ? " hidden" : "") + "><div class='xc-chh'><h2>Budget split checker <span class='chip' id='xc-status'></span></h2><div class='btns' id='xc-chbtn'></div></div><div id='xc-issues'></div></div>" +
    "<div class='xc-sheet' id='xc-sheet'><div class='xc-title' id='xc-title'" + (VIEW ? "" : " contenteditable='true' spellcheck='false' data-ph='Title'") + "></div><div class='xc-sub' id='xc-sub'" + (VIEW ? "" : " contenteditable='true' spellcheck='false' data-ph='Subtitle (optional)'") + "></div>" +
    "<div class='xc-wrap' id='xc-wrap'>" + HDR + "<div class='xc-chart' id='xc-chart'></div></div>" + (VIEW ? "<div class='xc-notes' hidden><b>Note</b><div id='xc-notev'></div></div>" : "<div class='xc-notes xc-notee'><b>Note</b><textarea id='xc-notein' rows='1' spellcheck='true' placeholder='Optional note, shown above the references in exports'></textarea></div>") + "<div class='xc-refs' id='xc-refs'></div></div></div>" +
    /* one request: what it is, where it's used, its status in Asset Requests and its output link */
    "<div class='xc-modal' id='xc-rq' hidden><div class='xc-mbox xc-rqbox' role='dialog' aria-label='Request'></div></div>" +
    "<div class='xc-banner' id='xc-banner' hidden><span id='xc-bt'></span><button class='btn' type='button' id='xc-bc'>Cancel</button></div><div class='xc-toast' id='xc-toast' hidden role='status'></div>" +
    "<div class='xc-modal' id='xc-crmodal' hidden><div class='xc-mbox xc-crbox' role='dialog' aria-label='Creatives and requests'><div class='xc-crh'><div><h2>Creatives &amp; requests · <span id='xc-crt'></span></h2><p class='note' id='xc-crp'></p></div><button type='button' class='xc-ib xc-crclose' data-cr='close' aria-label='Close'>×</button></div>" +
      "<p class='note' style='margin:0'>One row per request. A row with a deliverable is sent to Asset Requests (Purpose: Ad); attach the image or video if it's already done. A row with only an image or video is kept as a creative on this ad, with no request.</p>" +
      "<div id='xc-crl' class='xc-crl'></div><div class='xc-pick' id='xc-pick' hidden></div><div class='xc-crf'><button type='button' class='btn' data-cr='add'>+ Add row</button><button type='button' class='btn' data-cr='exist'>+ From existing request</button><span class='note' id='xc-crsum'></span><span style='flex:1'></span><button type='button' class='btn' data-cr='close'>Cancel</button><button type='button' class='btn' data-cr='save'>Save</button><button type='button' class='btn pri' id='xc-crsend' data-cr='send'>Save &amp; send requests</button></div></div></div>" +
    "<div class='xc-modal' id='xc-plans' hidden><div class='xc-mbox xc-plbox' role='dialog' aria-label='Plans'><div class='xc-crh'><div><h2>Plans</h2><p class='note'>Saved in the shared Google Drive folder, so everyone signed in sees the same plans.</p></div><button type='button' class='xc-ib xc-crclose' data-pl='close' aria-label='Close'>×</button></div>" +
      "<div class='xc-plnew'><input type='text' class='xc-in' id='xc-plname' placeholder='Plan name'><button type='button' class='btn pri' data-pl='saveas'>Save as new plan</button><button type='button' class='btn' data-pl='save' id='xc-plover' hidden>Save changes to “<span id='xc-plcur'></span>”</button></div>" +
      "<p class='xc-perr' id='xc-plerr'></p><div id='xc-pll' class='xc-pll'></div></div></div>" +
    "<div class='xc-modal' id='xc-modal' hidden><div class='xc-mbox' role='dialog' aria-label='Paste AI result'><h2>Paste AI result</h2><p class='note'>Paste the JSON your AI chatbot returned. Code fences and text around it are fine. Undo brings the previous plan back.</p><textarea id='xc-ptext' spellcheck='false' placeholder='{ \"channels\": [ … ] }'></textarea><p class='xc-perr' id='xc-perr'></p><div class='btns'><button class='btn pri' type='button' id='xc-pgo'>Import</button><button class='btn' type='button' id='xc-pno'>Cancel</button></div></div></div>";

  /* ---------- events ---------- */
  var chart = $("#xc-chart");
  chart.addEventListener("click", function (e) {
    if (!PICK) return; e.preventDefault(); e.stopPropagation();
    if (e.target.closest("[data-act='move']")) { endPick(); return; }
    var c = e.target.closest(".xc-card.xc-ok"); if (!c) return;
    var id = PICK; endPick(); if (IDX.get(id).p.id === c.dataset.id) { toast("It is already there."); return; } moveNode(id, "in", c.dataset.id);
  }, true);
  chart.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b || b.dataset.act === "grip" || b.dataset.act === "color") return;
    var a = b.dataset.act, id = b.dataset.id;
    if (a === "req") { e.preventDefault(); reqView(id, b.dataset.cid); return; }
    if (VIEW) return;
    if (a === "add") addKid(id); else if (a === "del") delNode(id); else if (a === "up") shift(id, -1); else if (a === "down") shift(id, 1); else if (a === "move") startPick(id); else if (a === "eye") { e.preventDefault(); openCr(id || b.closest(".xc-media").dataset.id); }
    else if (a === "addf") { var n = IDX.get(id).n; n.fields.push({ k: "Field", v: "" }); commit(); render(); var el = document.querySelector(".xc-card[data-id='" + id + "'] [data-e='v:" + (n.fields.length - 1) + "']"); if (el) el.focus(); }
    else if (a === "rmf") { IDX.get(id).n.fields.splice(+b.dataset.i, 1); commit(); render(); }
  });
  chart.addEventListener("input", function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.act === "color") { IDX.get(el.dataset.id).n.c = el.value; var w = el.closest(".xc-n"); w.style.setProperty("--c", el.value); w.style.setProperty("--on", onColor(el.value)); touch(); return; }
    var f = el.closest && el.closest("[data-e]"); if (!f || f.tagName === "SELECT") return;
    var n = IDX.get(f.closest(".xc-card").dataset.id).n, k = f.dataset.e, t = f.textContent;
    if (k === "name" || k === "budget") n[k] = t; else { var m = /^(k|v):(\d+)$/.exec(k); if (m && n.fields[+m[2]]) n.fields[+m[2]][m[1]] = t; }
    if (k === "budget") patchAuto(syncSole()); touch(); if (k === "budget" || k === "name") updateChecks();
  });
  chart.addEventListener("focusout", function (e) {
    var f = e.target; if (!f.dataset || !f.dataset.e || f.tagName === "SELECT") return;
    if (f.dataset.e === "budget") { var n = IDX.get(f.closest(".xc-card").dataset.id).n, v = pnum(f.textContent); if (isFinite(v)) { n.budget = peso(v); f.textContent = n.budget; } patchAuto(syncSole()); updateChecks(); }
    commit();
  });
  chart.addEventListener("change", function (e) {
    var f = e.target; if (!f.dataset) return;
    if (f.dataset.e === "f") { IDX.get(f.closest(".xc-card").dataset.id).n.f = f.value; commit(); render(); } else if (f.dataset.act === "color") commit();
  });
  chart.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.dataset && e.target.dataset.e) { e.preventDefault(); e.target.blur(); } });
  document.addEventListener("paste", function (e) {
    var f = e.target.closest && e.target.closest("[data-e],#xc-title,#xc-sub"); if (!f) return;
    e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text").replace(/\s*\n\s*/g, " "));
  });
  if (!VIEW) ["title", "sub"].forEach(function (k) {
    var el = $("#xc-" + k); el.addEventListener("input", function () { S[k] = el.textContent; touch(); }); el.addEventListener("blur", commit);
    el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); el.blur(); } });
  });
  $("#xc-refs").addEventListener("input", function (e) { var el = e.target; if (el.dataset && el.dataset.ri != null) { S.refs[+el.dataset.ri][el.dataset.rf] = el.value; touch(); } });
  $("#xc-refs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "radd") { S.refs.push({ label: "", url: "" }); commit(); refs(); var ins = document.querySelectorAll("#xc-refs input[data-rf='label']"); ins[ins.length - 1].focus(); }
    else if (b.dataset.act === "rrm") { S.refs.splice(+b.dataset.i, 1); commit(); refs(); }
  });
  document.querySelector(".xc-checker").addEventListener("click", function (e) {
    var b = e.target.closest("[data-fix]"); if (!b) return; var a = b.dataset.fix;
    if (a === "okl") { xcOk = !xcOk; updateChecks(); return; }
    if (a === "all") { var n = fixAll(); commit(); render(); toast(n ? "Scaled the children of " + n + " card" + (n > 1 ? "s" : "") + " to fit." : "Nothing to scale.", n ? undo : null); return; }
    var id = b.dataset.id, x = IDX.get(id); if (!x) return;
    if (a === "go") { if (!document.querySelector(".xc-card[data-id='" + id + "']")) { S.filter = "all"; render(); } flash(id); return; }
    var c = chk(x.n, x.d);
    if (a === "sum" && c.sum != null) x.n.budget = peso(c.sum); else if (a === "scale") scaleKids(x.n); else if (a === "even") evenKids(x.n);
    commit(); render();
  });
  document.querySelectorAll("[data-fv]").forEach(function (b) { b.onclick = function () { S.filter = b.dataset.fv; endPick(); render(); }; });
  $("#xc-add").onclick = function () { addKid(S.root.id); };
  $("#xc-undo").onclick = undo; $("#xc-redo").onclick = redo; $("#xc-bc").onclick = endPick;
  function closeMenus() { document.querySelectorAll(".ase-menu").forEach(function (m) { m.hidden = true; }); document.querySelectorAll("[data-dd]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); }); }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-dd]"); if (!t) { closeMenus(); return; }
    var m = t.nextElementSibling, was = !m.hidden; closeMenus(); if (!was) { m.hidden = false; t.setAttribute("aria-expanded", "true"); }
  });
  document.querySelectorAll("[data-x]").forEach(function (b) {
    b.onclick = function () {
      var x = b.dataset.x; toast("Preparing " + (x === "png" ? "PNG" : x.toUpperCase()) + "…");
      Promise.resolve().then(x === "html" ? exportHTML : x === "pdf" ? exportPDF : exportPNG).then(function () { $("#xc-toast").hidden = true; }, function () { toast("Export failed in this browser. Try Chrome or Edge, or use HTML."); });
    };
  });
  /* checkbox menu items: a rounded box that fills with a check when on. The menu stays open so several can be switched. */
  var CBX = "<svg viewBox='0 0 16 16' width='12' height='12' aria-hidden='true'><path d='M3.5 8.3l2.9 2.9 6-6.4' fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/></svg>";
  function cbItem(id, on, label) { var b = $(id); b.innerHTML = "<span class='xc-cbx" + (on ? " on" : "") + "'>" + (on ? CBX : "") + "</span>" + label; b.setAttribute("aria-checked", on); }
  function cbLabels() { cbItem("#xc-allcr", ALLCR, "Show all creatives"); cbItem("#xc-xbud", HIDEB, "Hide budgets"); cbItem("#xc-xcr", INCCR, "Include creatives"); }
  function cbToggle(id, key, get, set, msg) {
    $(id).onclick = function (e) { e.stopPropagation(); set(!get()); try { localStorage.setItem(key, JSON.stringify(get())); } catch (x) {} cbLabels(); if (msg) msg(get()); };
  }
  cbLabels();
  cbToggle("#xc-allcr", "xpm_ase_allcr", function () { return ALLCR; }, function (v) { ALLCR = v; }, function (v) { render(); toast(v ? "Cards show every creative. Exports follow this too." : "Cards show up to 5 creatives, with +N for the rest."); });
  cbToggle("#xc-xbud", "xpm_ase_hidebud", function () { return HIDEB; }, function (v) { HIDEB = v; }, function (v) { toast(v ? "Exports leave out every budget and split." : "Exports show budgets again."); });
  cbToggle("#xc-xcr", "xpm_ase_inccr", function () { return INCCR; }, function (v) { INCCR = v; }, function (v) { toast(v ? "Exports include the creatives." : "Exports leave the creatives out."); });
  $("#xc-save").onclick = function () { commit(); dl(fname("json"), new Blob([snap()], { type: "application/json" })); };
  $("#xc-open").onclick = function () { $("#xc-file").click(); };
  $("#xc-file").onchange = function () {
    var f = this.files[0], inp = this; if (!f) return;
    f.text().then(function (t) { importText(t, "Opened " + f.name); }).then(null, function () { toast("That file is not an Ad Structure Editor backup."); }).then(function () { inp.value = ""; });
  };
  $("#xc-def").onclick = function () { if (confirm("Replace the current plan with the sample? Undo brings it back.")) { commit(); defaults(); planLink(null); commit(); render(); } };
  $("#xc-blank").onclick = function () { if (confirm("Start a blank plan? Undo brings the current one back.")) { commit(); S = { nid: 0, title: "Campaign Structure", sub: "", note: "", filter: "all", refs: [] }; S.root = mk("Total Media Budget", "", [], []); planLink(null); commit(); render(); } };
  document.querySelectorAll("[data-ai]").forEach(function (b) { b.onclick = function () { dl("ad-structure-ai-instructions.html", new Blob([aiDoc(b.dataset.ai === "plan")], { type: "text/html" })); toast("Instructions downloaded. Open the file, copy the prompt, paste it into your chatbot, then send your structure."); }; });
  $("#xc-paste").onclick = function () { $("#xc-perr").textContent = ""; $("#xc-modal").hidden = false; $("#xc-ptext").focus(); };
  $("#xc-pno").onclick = function () { $("#xc-modal").hidden = true; };
  var crm = $("#xc-crmodal");
  crm.addEventListener("click", function (e) {
    if (e.target === crm) { crm.hidden = true; return; }
    var b = e.target.closest("[data-cr]"); if (!b) return;
    var a = b.dataset.cr, i = +b.dataset.i;
    if (a === "close") crm.hidden = true;
    else if (a === "add") { crSync(); CR.rows.push({ id: crid(), del: "", refs: "", ins: "", type: "Image", media: null }); crRender(); var r = crm.querySelectorAll("[data-k='del']"); if (r.length) r[r.length - 1].focus(); }
    else if (a === "rm") { crSync(); CR.rows.splice(i, 1); crRender(); }
    else if (a === "mv") crMove(i, i + +b.dataset.d);
    else if (a === "rmm") { crSync(); CR.rows[i].media = null; crRender(); }
    else if (a === "useout") { crSync(); var lk = CR.look[CR.rows[i].id]; if (lk && lk.output) CR.rows[i].media = { url: String(lk.output).split(/\s+/)[0], kind: "" }; crRender(); }
    else if (a === "up") { var f = crm.querySelector("[data-file='" + i + "']"); if (f) f.click(); }
    else if (a === "exist") openPick();
    else if (a === "pickx") $("#xc-pick").hidden = true;
    else if (a === "pickadd") pickAdd();
    else if (a === "save" || a === "send") { if (CR.busy) { toast("Wait for the upload to finish."); return; } crSave(a === "send"); }
  });
  crm.addEventListener("input", function (e) { var el = e.target, row = el.closest && el.closest(".xc-crr"); if (!row || !el.dataset.k) return; var r = CR.rows[+row.dataset.i]; if (el.dataset.k === "url") r._url = el.value; else r[el.dataset.k] = el.value; });
  crm.addEventListener("pointerdown", function (e) { var g = e.target.closest("[data-crg]"); if (g && e.button === 0) rdStart(e, +g.dataset.crg); });
  document.addEventListener("pointermove", rdMove);
  document.addEventListener("pointerup", rdEnd);
  document.addEventListener("pointercancel", function () { if (RD) { RD.to = RD.from; rdEnd(); } });
  crm.addEventListener("change", function (e) {
    var el = e.target, row = el.closest && el.closest(".xc-crr"); if (!row) return; var i = +row.dataset.i;
    if (el.dataset.crst != null) { setReqStatus(CR.rows[i].id, el.value, el).then(function (lk) { if (CR && lk) { CR.look[CR.rows[i].id] = lk; crRender(); } }); return; }
    if (el.dataset.k === "type") CR.rows[i].type = el.value;
    if (el.dataset.k === "date") CR.rows[i].date = el.value;
    if (el.dataset.file != null && el.files && el.files[0]) { crSync(); crUpload(i, el.files[0]); el.value = ""; }
    if (el.dataset.k === "url" && /^https?:\/\//i.test(el.value.trim())) setTimeout(function () { crSync(); crRender(); }, 0);
  });
  $("#xc-modal").addEventListener("click", function (e) { if (e.target === this) this.hidden = true; });
  LBX = lightbox(document, lbList);
  $("#xc-pgo").onclick = function () { try { importText($("#xc-ptext").value, "Imported"); $("#xc-modal").hidden = true; $("#xc-ptext").value = ""; } catch (err) { $("#xc-perr").textContent = "That does not look like the JSON from the instructions. Ask the AI to reply with the JSON block only."; } };

  /* drag: grip with the mouse, press and hold on touch screens */
  chart.addEventListener("pointerdown", function (e) {
    if (VIEW || PICK || D || e.button > 0) return;
    var card = e.target.closest(".xc-card"); if (!card || card.dataset.d === "0") return;
    var grip = !!e.target.closest("[data-act='grip']"); if (!grip && e.target.closest("[data-e],button,input,select,a,.xc-tb")) return;
    var isT = e.pointerType !== "mouse"; LP = { id: card.dataset.id, card: card, x: e.clientX, y: e.clientY, grip: grip || !isT, t: 0 };
    if (!grip && isT) LP.t = setTimeout(function () { if (LP) begin(LP, LP.x, LP.y); }, 380);
  });
  document.addEventListener("pointermove", function (e) {
    if (D) { dragMove(e.clientX, e.clientY); return; } if (!LP) return;
    var m = Math.hypot(e.clientX - LP.x, e.clientY - LP.y); if (LP.grip) { if (m > 4) begin(LP, e.clientX, e.clientY); } else if (m > 8) { clearTimeout(LP.t); LP = null; }
  });
  document.addEventListener("pointerup", function () { if (D) endDrag(true); if (LP) { clearTimeout(LP.t); LP = null; } });
  document.addEventListener("pointercancel", function () { endDrag(false); if (LP) { clearTimeout(LP.t); LP = null; } });
  document.addEventListener("touchmove", function (e) { if (D) e.preventDefault(); }, { passive: false });
  chart.addEventListener("contextmenu", function (e) { if (LP || D) e.preventDefault(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { endDrag(false); endPick(); if (!crm.hidden) crm.hidden = true; if (!$("#xc-plans").hidden) $("#xc-plans").hidden = true; return; }
    if (e.key === "Escape" && !$("#xc-rq").hidden) $("#xc-rq").hidden = true;
    var ae = document.activeElement, typing = ae && (ae.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)); if (VIEW || typing || !(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
  });
  addEventListener("pagehide", function () { commit(); });

  /* the request popup */
  var rqm = $("#xc-rq");
  rqm.addEventListener("click", function (e) {
    if (e.target === rqm) { rqm.hidden = true; return; }
    var b = e.target.closest("[data-rq]"); if (!b || !RQ) return;
    var a = b.dataset.rq, c = crById(RQ.cid);
    if (a === "close") rqm.hidden = true;
    else if (a === "edit") { rqm.hidden = true; openCr(RQ.nid); }
    else if (a === "saveall") rqSaveAll(b);
    else if (a === "out" && c) {
      var v = $("#xc-rqout").value.trim(), cid = RQ.cid;
      if (v && !/^https?:\/\//i.test(v)) { toast("The output link must start with http:// or https://"); return; }
      b.disabled = true; b.textContent = "Saving…";
      arPost({ action: "update", id: cid, fields: { output: v } }).then(function () {
        LOOK[cid] = Object.assign({}, LOOK[cid] || {}, { output: v });
        if (v && previewable(v)) OUT[cid] = v; else delete OUT[cid];
        render(); if (RQ && RQ.cid === cid) rqDraw(c, LOOK[cid], false);
        toast(v ? "Output saved in Asset Requests" + (OUT[cid] ? " and shown as this asset's picture." : ".") : "Output link removed.");
      }).catch(function (er) { b.disabled = false; b.textContent = "Save link"; toast("Couldn't save the output: " + er.message); });
    }
  });
  rqm.addEventListener("change", function (e) { if (e.target.id === "xc-rqst" && RQ && !$("#rq-del")) { var c = crById(RQ.cid), cid = RQ.cid; setReqStatus(cid, e.target.value, e.target).then(function () { if (RQ && RQ.cid === cid && c) rqDraw(c, LOOK[cid], false); }); } });
  /* "Hide budgets" for this screen (exports have their own switch in the Export menu) */
  function hbLabel() { var b = $("#xc-hbv"); if (!b) return; var forced = VIEW && SHARE.hideBudget; b.textContent = forced ? "Budgets hidden by the admin" : HIDEV ? "Show budgets" : "Hide budgets"; b.disabled = forced; b.setAttribute("aria-pressed", budHidden()); b.classList.toggle("on", budHidden()); }
  $("#xc-hbv").onclick = function () { HIDEV = !HIDEV; try { localStorage.setItem("xpm_ase_hidev", JSON.stringify(HIDEV)); } catch (x) {} hbLabel(); render(); };
  hbLabel();

  plInit();

  /* ---------- start ---------- */
  var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (saved && saved.root && Array.isArray(saved.root.kids) && !VIEW) adopt(saved); else defaults();
  var VLOADED = !VIEW, VMSG = "";
  fresh();
  /* view-only: open the structure the admin shares with everyone */
  function viewLoad() {
    VMSG = ""; render();
    plPost({ action: "plan_list" }).then(function (r) {
      if (r.share) SHARE = r.share; hbLabel();
      if (!SHARE.id) { VMSG = "No ad structure is shared yet. Ask the admin to share one."; render(); return; }
      return plPost({ action: "plan_load", id: SHARE.id }).then(function (r2) {
        var o = JSON.parse(r2.data); if (!o.root || !Array.isArray(o.root.kids)) throw new Error("The shared file isn't an ad structure.");
        adopt(o); VLOADED = true; H = []; HP = -1; commit(); render(); var nm = $("#xc-shname"); if (nm) nm.textContent = SHARE.name || "";
        return refreshOut();
      });
    }).catch(function (e) { VMSG = "Couldn't load the shared ad structure: " + e.message; render(); });
  }
  XPM.ready(function () {
    if (VIEW === (XPM.can ? XPM.can("ads") : true)) { location.reload(); return; } /* access changed since the page was built */
    if (VIEW) viewLoad(); else { refreshOut(); followShare(); }
  });
})();
