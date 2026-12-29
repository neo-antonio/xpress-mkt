/* Xpress Marketing: one view of ad channels. Demand Heatmap and Ad Structure Editor are separate pages (own html + js, shared styles.css).
   Meta Ads data comes from a Google Sheet through the Apps Script in Code.gs (Integrations).
   Other channels use manual daily entry until their connections are built. */
(function () {
"use strict";

/* ---------- config ---------- */
var CH = [["google","Google Ads"],["meta","Meta Ads"],["tiktok","TikTok Ads"],["pokkt","Pokkt"],["applovin","AppLovin"],["apple","Apple Ads"]];
var DT = [["appsflyer","AppsFlyer"],["amplitude","Amplitude"],["databricks","Databricks"],["segment","Segment"]];
var NAME = {}; CH.concat(DT).forEach(function (x) { NAME[x[0]] = x[1]; }); NAME.webengage = "WebEngage"; NAME.calendar = "Content Calendar";
/* Targets. Each month has a main goal for every account combined (a conversion: installs, registrations or activations, a monthly volume and a cost per conversion),
   per-channel targets (the KR rows; the current month's are also used on each channel's own page) and future-KPI targets. Stored in TGT, see below. */
var CONV = [["installs","Installs","CPI","Cost per Install"],["regs","Registrations","CPR","Cost per Registration"],["acts","Activations","CPA","Cost per Activated Passenger"]];
var KR = [
  ["budget","Budget","Monthly budget: spend this month against it","p0","budget"],
  ["cpi","CPI","Cost per Install","p2","lo"],
  ["cpr","CPR","Cost per Registration","p2","lo"],
  ["cpa","CPA","Cost per Activated Passenger","p2","lo"],
  ["installs","Installs","App installs this month","n","vol"],
  ["regs","Registrations","Account registrations this month","n","vol"],
  ["acts","Activations","Activated passengers this month","n","vol"],
  ["c2","I2R %","Install to Register rate","pc","hi"],
  ["c3","R2A %","Register to Activation rate","pc","hi"]
];
var MXCH = ["google","meta","tiktok","pokkt","apple","applovin"];
var FUT = [["drv","Cost per activated Driver",["appsflyer","databricks"],"p2","lo"],["d7","D7 retention",["amplitude"],"pc","hi"],["roas","ROAS / payback",["databricks"],"x","hi"],["fraud","Fraud rate (flagged installs)",["appsflyer"],"pc","lo"],["tests","Test velocity (tests read out a month)",[],"n","hi"],["content","Content output vs calendar",["calendar"],"pc","hi"]];
var RANGES = [["last7","Last 7 days"],["last14","Last 14 days"],["last30","Last 30 days"],["last90","Last 90 days"],["thisMonth","This month"],["lastMonth","Last month"],["all","All time"],["custom","Custom"]];
var CMPS = [["off","No comparison"],["prev","Previous period"],["wow","Week over week"],["mom","Month over month"],["custom","Custom period"]];
var ORDER = ["spend","impressions","reach","freq","cpm","clicks","installs","regs","acts","value","cpc","cpi","cpr","cpa","roas","ctr","c1","c2","c3","cvr"];
var ADD = ["cpi","cpr","cpa","cpm","cpc","ctr","freq","roas","c1","c2","c3","cvr"];
var BASE = {spend:"bar",impressions:"bar",reach:"line",freq:"line",cpm:"line",clicks:"bar",installs:"bar",regs:"bar",acts:"bar",value:"bar",cpc:"line",cpi:"line",cpr:"line",cpa:"line",roas:"line",ctr:"line",c1:"line",c2:"line",c3:"line",cvr:"line"};
var CHDEF = [
  {id:"spend", title:"Spending & Conversions", m:["spend","acts","cpa"], def:["spend","acts"], max:2},
  {id:"traffic", title:"Traffic Performance", m:["impressions","reach","cpm"], def:["impressions","cpm"], max:2},
  {id:"click", title:"Click Performance", m:["clicks","ctr","cpc"], def:["clicks","ctr"], max:2},
  {id:"revenue", title:"Revenue", m:["acts","value","roas"], def:["value","roas"], max:2},
  {id:"conv", title:"Conversion Rate", fun:1}
];
var PAL = ["#5b8def","#f2a65a","#5fc4a1"];
var OBJS = [["all","All objectives"],["awareness","Awareness"],["acquisition","Acquisition"]];
var OBJC = {awareness:"aw", acquisition:"ac"};
var CHOBJ = {meta:["ac","aw"], google:["ac"], tiktok:["aw"], pokkt:["ac"]}; /* used until a channel's first sync; after that the Ads sheet says which objectives have data ("avail") */
/* Area: the main tab (Meta AC, Google AC, …) is the total of every area. Its "… Regions" tab holds Pampanga, Bataan, Boracay, …
   and Metro Manila is the total minus those regions (worked out in Ads.gs). "All areas" is the total. A main-tab row with an Area
   value (Google AC custom targeting) is its own area, never Metro Manila: "World" is part of "All areas", any other name is standalone (x) and isn't. */
var AREAS = [["all","All areas"],["metro","Metro Manila"],["pampanga","Pampanga"],["bataan","Bataan"],["boracay","Boracay"]];
var AFCH = ["google","meta"]; /* channels with an AppsFlyer tab (Google AF, Meta AF) */

/* ---------- storage ---------- */
function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
var rows = ld("xpm_rows", []).filter(function (r) { return !r.s; }); /* drops any sample rows saved earlier */
var acc = ld("xpm_access", {google:1, meta:1, appsflyer:1});
var T0 = ld("xpm_targets", {}); /* older single list of targets: its registrations goal and CPR seed the main target */
/* Targets are kept per month: TGT["2026-12"] = {main:{conv, vol, cost}, ch:{google:{budget, cpi, …}}, fut:{drv, …}}.
   A month with nothing saved shows the latest earlier month's targets until one of them is edited. The older single sets of targets
   (xpm_main, xpm_chtargets, xpm_ftargets, xpm_targets) seed the current month the first time this version runs. */
var TGT = ld("xpm_mtargets", null);
var theme = ld("xpm_theme", "system");
var S = Object.assign({metaUrl:"", adsUrl:"", metaToken:"", range:"last30", cmp:"prev", obj:"all", area:"all", afSel:["google","meta"], fx:0, darkMap:true, rs:"", re:"", cs:"", ce:"", afc:{}}, ld("xpm_prefs", {}));
if (!S.areaV) { S.area = "all"; S.areaV = 2; } /* area filtering is live now: start everyone on the full total */
delete S.aud;
window.XPM_PREF = function (k) { return S[k]; };
var SY = ld("xpm_sync", {});
var AFROWS = ld("xpm_afrows", []);
if ("at" in SY) SY = {meta: SY};
function sy(c) { return SY[c] || (SY[c] = {at:0, n:0, err:""}); }
if (!TGT) {
  TGT = {};
  TGT[new Date().getFullYear() + "-" + ("0" + (new Date().getMonth() + 1)).slice(-2)] = {
    main: Object.assign({conv:"regs", vol: has(T0.regs) ? +T0.regs : 50000, cost: has(T0.cpr) ? +T0.cpr : 70}, ld("xpm_main", {})),
    ch: ld("xpm_chtargets", {}), fut: ld("xpm_ftargets", {})
  };
}
var CS = Object.assign({types:{}, ct:{}, sel:{}, view:{}, custom:[]}, ld("xpm_charts", {}));
/* the starter "Custom chart" (spend + installs) that older versions added by default is dropped, unless it was renamed or changed */
CS.custom = (CS.custom || []).filter(function (c) { return !(c.id === "k1" && c.title === "Custom chart" && String(c.sel) === "spend,installs"); });
/* the sign-in fields belong to shell.js (who is signed in, their access, the token): keep whatever it last saved */
var SHELL_KEYS = ["me", "app", "metaToken", "remember", "lastUser"];
function prefsOut() { var cur = ld("xpm_prefs", {}), o = Object.assign({}, S); SHELL_KEYS.forEach(function (k) { if (k in cur) o[k] = cur[k]; else delete o[k]; }); S.metaToken = o.metaToken || S.metaToken; return o; }
function sv() { try { localStorage.setItem("xpm_rows", JSON.stringify(rows)); localStorage.setItem("xpm_access", JSON.stringify(acc)); localStorage.setItem("xpm_mtargets", JSON.stringify(TGT)); localStorage.setItem("xpm_theme", JSON.stringify(theme)); localStorage.setItem("xpm_prefs", JSON.stringify(prefsOut())); localStorage.setItem("xpm_sync", JSON.stringify(SY)); localStorage.setItem("xpm_charts", JSON.stringify(CS)); localStorage.setItem("xpm_afrows", JSON.stringify(AFROWS)); } catch (e) {} }

/* ---------- helpers ---------- */
function $(s) { return document.querySelector(s); }
function on(sel, fn) { document.querySelectorAll(sel).forEach(fn); }
function pad(n) { return n < 10 ? "0" + n : "" + n; }
function N(n) { return Math.round(n).toLocaleString("en-US"); }
function P(n) { return "₱" + N(n); }
function has(v) { return v != null && v !== "" && !isNaN(v); }
function short(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + "M" : n >= 1e3 ? (n / 1e3).toFixed(n % 1e3 ? 1 : 0) + "K" : "" + n; }
function convOf(k) { return CONV.filter(function (x) { return x[0] === k; })[0] || CONV[1]; }

/* dates (all as UTC midnight ms so time zones never shift a day) */
var DAYMS = 864e5, now = new Date();
var TODAY = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
var YM = TODAY.slice(0, 7), DAY = now.getDate(), DIM = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
var TYM = YM; /* the month shown on the Targets page */
function ymShift(ym, n) { var a = ym.split("-"), d = new Date(+a[0], +a[1] - 1 + n, 1); return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
function ymName(ym) { var a = ym.split("-"); return new Date(+a[0], +a[1] - 1, 1).toLocaleString("en-US", {month:"long", year:"numeric"}); }
/* the targets that apply to a month: its own, else the latest earlier month's (from = that month, or null when there are none) */
function tgMonth(ym, make) {
  if (TGT[ym]) return {t: TGT[ym], from: ym};
  var ks = Object.keys(TGT).filter(function (k) { return k < ym; }).sort(), src = ks.length ? ks[ks.length - 1] : null;
  var base = src ? TGT[src] : {main: {conv: "regs"}, ch: {}, fut: {}};
  if (make) { TGT[ym] = JSON.parse(JSON.stringify(base)); return {t: TGT[ym], from: ym}; }
  return {t: base, from: src};
}
function chT(c, ym) { return (tgMonth(ym || YM).t.ch || {})[c] || {}; }
function pd(s) { var a = s.split("-"); return Date.UTC(+a[0], +a[1] - 1, +a[2]); }
function fd(ms) { return new Date(ms).toISOString().slice(0, 10); }
function addM(ms, n) { var d = new Date(ms), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return Date.UTC(y, m, Math.min(d.getUTCDate(), dim)); }
function lab(key, g) { return new Date(pd(key)).toLocaleDateString("en-US", g === "month" ? {month:"short", year:"2-digit", timeZone:"UTC"} : {month:"short", day:"numeric", timeZone:"UTC"}); }
function fr(s, e) { var o = {month:"short", day:"numeric", timeZone:"UTC"}; return new Date(s).toLocaleDateString("en-US", o) + " – " + new Date(e).toLocaleDateString("en-US", Object.assign({year:"numeric"}, o)); }
function mtd(l) { return l.filter(function (r) { return r.d.slice(0, 7) === YM; }); }

/* selected range and comparison, shared by every channel */
function rng(list) {
  var t = pd(TODAY), s, e = t, k = S.range;
  if (k === "last7") s = t - 6 * DAYMS; else if (k === "last14") s = t - 13 * DAYMS; else if (k === "last90") s = t - 89 * DAYMS;
  else if (k === "thisMonth") s = pd(YM + "-01");
  else if (k === "lastMonth") { s = addM(pd(YM + "-01"), -1); e = pd(YM + "-01") - DAYMS; }
  else if (k === "all") { var ds = list.map(function (r) { return r.d; }).sort(); s = ds.length ? pd(ds[0]) : t - 29 * DAYMS; }
  else if (k === "custom" && S.rs && S.re) { s = pd(S.rs); e = pd(S.re); }
  else s = t - 29 * DAYMS;
  if (s > e) { var x = s; s = e; e = x; }
  return [s, e];
}
function cmpRng(s, e) {
  var len = (e - s) / DAYMS + 1;
  if (S.cmp === "prev") return [s - len * DAYMS, s - DAYMS];
  if (S.cmp === "wow") return [s - 7 * DAYMS, e - 7 * DAYMS];
  if (S.cmp === "mom") return [addM(s, -1), addM(e, -1)];
  if (S.cmp === "custom" && S.cs && S.ce) { var a = pd(S.cs), b = pd(S.ce); return a <= b ? [a, b] : [b, a]; }
  return null;
}
/* granularity is automatic: daily, weekly or monthly depending on how long the range is */
function gran(s, e) { var n = (e - s) / DAYMS + 1; return n <= 62 ? "day" : n <= 200 ? "week" : "month"; }
function bkey(ms, g) { if (g === "day") return fd(ms); if (g === "week") return fd(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAYMS); return fd(ms).slice(0, 7) + "-01"; }
function Z() { return {spend:0, impressions:0, reach:0, clicks:0, installs:0, regs:0, acts:0, value:0, afi:0, afr:0, afb:0, afs:0, afv:0, ina:0, ins:0, rga:0, rgs:0, aca:0, acs:0, vaa:0, vas:0}; }
function add(a, r) { for (var k in a) a[k] += r[k] || 0; return a; }
function series(list, s, e, g) {
  var keys = [], seen = {}, map = {}, ms, a = fd(s), b = fd(e);
  for (ms = s; ms <= e; ms += DAYMS) { var k = bkey(ms, g); if (!seen[k]) { seen[k] = 1; keys.push(k); map[k] = Z(); } }
  list.forEach(function (r) { if (r.d >= a && r.d <= b) add(map[bkey(pd(r.d), g)], r); });
  return {keys: keys, aggs: keys.map(function (k) { return map[k]; })};
}
function total(aggs) { var t = Z(); aggs.forEach(function (a) { add(t, a); }); return t; }

/* ---------- AppsFlyer (SSOT 7 day) ----------
   AF rows live in AFROWS: afi installs, afr signup_completed, afb booking_created, afs ride_completed, afv revenue, afa total attributions.
   Activation = booking created (AppsFlyer booking_created). Completed Ride = rides actually completed. Failed = created minus completed. */
var AFK = ["installs","regs","acts","value","cpi","cpr","cpa","roas","c1","c2","c3","cvr"];
function afCan(ch) { return ch === "google" || ch === "meta"; }
function shCan(ch) { return ch === "google" || ch === "meta" || ch === "tiktok" || ch === "pokkt"; }
/* TikTok: app = Android, SKAN = iOS. Totals are app + SKAN; the split sits next to the number. */
var SPL = {installs:["ina","ins"], regs:["rga","rgs"], acts:["aca","acs"], value:["vaa","vas"]};
var AND = "<svg class='pi' viewBox='0 0 24 24' aria-hidden='true'><path fill='currentColor' d='M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.64.64 0 0 0-.83.22l-1.88 3.24a11.46 11.46 0 0 0-8.94 0L5.65 5.67a.64.64 0 0 0-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z'/></svg>";
var IOS = "<svg class='pi' viewBox='0 0 24 24' aria-hidden='true'><path fill='currentColor' d='M12.15 6.9c-.95 0-2.42-1.08-3.96-1.04-2.04.03-3.91 1.18-4.96 3.01-2.12 3.68-.55 9.1 1.52 12.09 1.01 1.45 2.21 3.09 3.79 3.04 1.52-.07 2.09-.99 3.94-.99 1.83 0 2.35.99 3.96.95 1.64-.03 2.68-1.48 3.68-2.95 1.16-1.69 1.64-3.33 1.66-3.42-.04-.01-3.18-1.22-3.22-4.86-.03-3.04 2.48-4.49 2.6-4.56-1.43-2.09-3.62-2.32-4.39-2.38-2-.16-3.68 1.09-4.61 1.09zM15.53 3.83c.84-1.01 1.4-2.43 1.25-3.83-1.21.05-2.66.81-3.53 1.82-.78.9-1.45 2.34-1.27 3.71 1.34.1 2.72-.69 3.55-1.7z'/></svg>";
function splOn(k) { return CHN() === "tiktok" && !!SPL[k]; }
function splHtml(a, k, u) { var s = SPL[k]; return "<small class='spl'><span title='Android (app)'>" + AND + fm(u, a[s[0]] || 0) + "</span><span title='iOS (SKAN)'>" + IOS + fm(u, a[s[1]] || 0) + "</span></small>"; }
function afOn(k) { var c = CHN(); return !!(c && afCan(c) && AFK.indexOf(k) > -1 && (S.afc[c] || {})[k]); }
function afView(a) { return {spend:a.spend, impressions:a.impressions, reach:a.reach, clicks:a.clicks, installs:a.afi, regs:a.afr, acts:a.afb, value:a.afv, rides:a.afs}; }
function mv(k, a) { var f = MT[k].f; return afOn(k) ? f(afView(a)) : f(a); }
/* Metrics a channel does not report. Pokkt only sends clicks, installs and registrations (PO). */
var NAK = {appsflyer:["reach","freq"], google:["reach","freq"], pokkt:["impressions","reach","freq","cpm","ctr","acts","value","roas","cpa","c3","cvr"]};
function na(k) { var l = NAK[CHN()]; return !!l && l.indexOf(k) > -1; }
function naT() { return "Not available for " + (NAME[CHN()] || "this channel"); }
function afState(ch) { var o = S.afc[ch] || {}, n = AFK.filter(function (k) { return o[k]; }).length; return !afCan(ch) || !n ? "off" : n === AFK.length ? "on" : "part"; }
function swBtn(attr, st, dis, tip) { return "<button type='button' class='swt " + st + "' " + attr + " role='switch' aria-checked='" + (st !== "off") + "'" + (dis ? " disabled title='" + tip + "'" : "") + "><span class='trk'><i></i></span><span class='st'>" + (st === "on" ? "On" : st === "part" ? "Partial" : "Off") + "</span></button>"; }
function swSet(b, st) { b.className = "swt " + st; b.setAttribute("aria-checked", st !== "off"); b.querySelector(".st").textContent = st === "on" ? "On" : st === "part" ? "Partial" : "Off"; }
function afBtn(ch) { return swBtn("data-afm='1'", afState(ch), !afCan(ch), "No AppsFlyer tab for this channel yet"); }
var AFI = "<img class='afi' src='icon/appsflyer-dark.png' alt='AppsFlyer'>";
var AFB = "<img class='afi l' src='icon/appsflyer-light.png' alt=''><img class='afi d' src='icon/appsflyer-dark.png' alt=''>";
function aflogo(id) { return "<span class='afl' id='afl-" + id + "' title='Showing AppsFlyer data' hidden>" + AFB + "</span>"; }
function fmFull(u, v) {
  if (v == null) return "—";
  var s = v.toLocaleString("en-US", u === "p2" ? {minimumFractionDigits:2, maximumFractionDigits:2} : u === "pc" || u === "x" ? {maximumFractionDigits:4} : {maximumFractionDigits:2});
  return u === "p0" || u === "p2" ? "₱" + s : u === "pc" ? s + "%" : u === "x" ? s + "x" : s;
}
function afSet(ch, fn) { var o = S.afc[ch] = S.afc[ch] || {}; fn(o); sv(); afRefresh(ch); }
function afRefresh(ch) {
  var s = afState(ch), m = $("[data-afm]");
  if (m) swSet(m, s);
  STILL = 1; dirty.acct = 1; paintTab(); STILL = 0; note();
}
function cardClick(e) { var b = e.target.closest("[data-afk]"), c = CHN(); if (!b || !afCan(c)) return; afSet(c, function (o) { o[b.dataset.afk] = o[b.dataset.afk] ? 0 : 1; }); }


/* ---------- metrics ---------- */
function div(a, b, m) { return b ? a / b * (m || 1) : null; }
var MT = {
  spend:{l:"Spend", f:function (a) { return a.spend; }, u:"p0"},
  installs:{l:"Installs", f:function (a) { return a.installs; }, u:"n"},
  regs:{l:"Registrations", f:function (a) { return a.regs; }, u:"n"},
  acts:{l:"Activations", f:function (a) { return a.acts; }, u:"n"},
  cpi:{l:"CPI", f:function (a) { return div(a.spend, a.installs); }, u:"p2", lo:1, t:"cpi"},
  cpr:{l:"CPR", f:function (a) { return div(a.spend, a.regs); }, u:"p2", lo:1, t:"cpr"},
  cpa:{l:"CPA (cost per activation)", f:function (a) { return div(a.spend, a.acts); }, u:"p2", lo:1, t:"cpa"},
  impressions:{l:"Impressions", f:function (a) { return a.impressions; }, u:"n"},
  reach:{l:"Reach", f:function (a) { return a.reach; }, u:"n"},
  freq:{l:"Frequency", f:function (a) { return div(a.impressions, a.reach); }, u:"x", lo:1},
  cpm:{l:"CPM", f:function (a) { return div(a.spend, a.impressions, 1000); }, u:"p2", lo:1},
  clicks:{l:"Clicks", f:function (a) { return a.clicks; }, u:"n"},
  ctr:{l:"CTR", f:function (a) { return div(a.clicks, a.impressions, 100); }, u:"pc"},
  cpc:{l:"CPC", f:function (a) { return div(a.spend, a.clicks); }, u:"p2", lo:1},
  c1:{l:"Click to install", f:function (a) { return div(a.installs, a.clicks, 100); }, u:"pc", t:"c1"},
  c2:{l:"Install to registration", f:function (a) { return div(a.regs, a.installs, 100); }, u:"pc", t:"c2"},
  c3:{l:"Registration to activation", f:function (a) { return div(a.acts, a.regs, 100); }, u:"pc", t:"c3"},
  rides:{l:"Completed Ride", f:function (a) { return a.afs; }, u:"n"},
  value:{l:"Conversion value", f:function (a) { return a.value; }, u:"p0"},
  roas:{l:"ROAS", f:function (a) { return div(a.value, a.spend); }, u:"x", t:"roas"},
  cvr:{l:"Overall conversion", f:function (a) { return div(a.acts, a.installs, 100); }, u:"pc", t:"cvr"}
};
function fm(u, v) {
  if (v == null) return "—";
  if (Math.abs(v) >= 1e6 && (u === "p0" || u === "n")) return (u === "p0" ? "₱" : "") + (v / 1e6).toFixed(2) + "M";
  if (u === "p0") return P(v);
  if (u === "p2") return "₱" + v.toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  if (u === "pc") return v.toFixed(2) + "%";
  if (u === "x" || u === "x2") return v.toFixed(2) + "x";
  if (u === "n1") return v.toLocaleString("en-US", {maximumFractionDigits:1});
  if (u === "h") return v.toFixed(1) + " h";
  return N(v);
}
function tk(u, v) { var s = v >= 1e6 ? +(v / 1e6).toFixed(1) + "M" : v >= 1e3 ? +(v / 1e3).toFixed(1) + "K" : +v.toFixed(2); return u === "p0" || u === "p2" ? "₱" + s : u === "pc" ? s + "%" : s; }

function CHN() { return route.indexOf("ch-") === 0 ? route.slice(3) : null; }
function tgt(k) { /* the channel's own target, else the main cost-per-conversion goal for its matching cost metric */
  var c = CHN(), o = c ? chT(c) : {}, m = tgMonth(YM).t.main || {}; if (has(o[k])) return +o[k];
  return k === convOf(m.conv)[2].toLowerCase() && has(m.cost) ? +m.cost : null;
}
function card(k, cur, prev) {
  var m = MT[k], c = CHN();
  if (na(k)) return "<div class='kpi na'><span>" + m.l + "</span><b title='" + naT() + "'>—</b><em class='dl'>" + naT() + "</em><div class='bm'><small>" + naT() + "</small></div></div>";
  var on = afOn(k), sp = splOn(k), mix = k === "acts" && (on || c === "appsflyer"), okb = cur.afs || 0, miss = Math.max(0, (cur.afb || 0) - okb), v = mv(k, cur), p = prev ? mv(k, prev) : null, t = tgt(k), can = m.t || ADD.indexOf(k) > -1, hasAf = afCan(c) && AFK.indexOf(k) > -1;
  var h = "<div class='kpi" + (on ? " af" : "") + (hasAf ? " hasaf" : "") + "'>" + (hasAf ? "<button type='button' class='afb' data-afk='" + k + "' aria-pressed='" + on + "' title='" + (on ? "AppsFlyer data. Click to show " + NAME[c] + " data" : "Click to show AppsFlyer data") + "'>" + (on ? AFI : AFB) + "</button>" : "") + "<span>" + m.l + "</span>" + "<b" + (mix || sp ? " class='mix'" : "") + " title='" + fmFull(m.u, v) + (mix ? " (success " + fmFull("n", okb) + ", failed " + fmFull("n", miss) + ")" : "") + "'>" + (mix ? "<span class='n'>" + fm(m.u, v) + "</span> <small>(success " + N(okb) + ", failed " + N(miss) + ")</small>" : sp ? "<span class='n'>" + fm(m.u, v) + "</span> " + splHtml(cur, k, m.u) : fm(m.u, v)) + "</b>";
  if (prev && v != null && p) {
    var d = (v - p) / p * 100, good = m.lo ? d <= 0 : d >= 0;
    h += "<em class='dl " + (Math.abs(d) < 0.05 ? "" : good ? "good" : "bad") + "'>" + (d > 0 ? "▲" : d < 0 ? "▼" : "–") + " " + Math.abs(d).toFixed(1) + "% · was " + fm(m.u, p) + "</em>";
  } else h += "<em class='dl'>" + (prev ? "No comparison data" : "") + "</em>";
  h += "<div class='bm'>";
  if (can) {
    if (t == null) h += "<small>No target set</small>";
    else if (v == null) h += "<small>Target " + fm(m.u, t) + "</small>";
    else {
      var mx = Math.max(v, t) * 1.2, ok = m.lo ? v <= t : v >= t;
      h += "<div class='bt'><i class='" + (ok ? "" : "no") + "' style='width:" + (v / mx * 100) + "%'></i><u style='left:" + (t / mx * 100) + "%'></u></div><small>Target " + fm(m.u, t) + " · " + (m.lo ? (ok ? "under by " : "over by ") : (ok ? "above by " : "below by ")) + fm(m.u, Math.abs(v - t)) + "</small>";
    }
  } else h += "<small>No target for this metric</small>";
  return h + "</div></div>";
}
function cardsHtml(cur, prev) { return ORDER.map(function (k) { return card(k, cur, prev); }).join(""); }
function countUp(el) {
  var txt = el.textContent, m = txt.match(/\d[\d,]*\.?\d*/);
  if (!m) return;
  var raw = m[0], end = parseFloat(raw.replace(/,/g, ""));
  if (!isFinite(end) || end === 0) return;
  var dec = (raw.split(".")[1] || "").length, comma = raw.indexOf(",") > -1, pre = txt.slice(0, m.index), post = txt.slice(m.index + raw.length);
  function f(v) { var s = v.toFixed(dec); if (comma) { var q = s.split("."); s = q[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (q[1] ? "." + q[1] : ""); } return pre + s + post; }
  var start = performance.now();
  (function tick(now) { var k = Math.min(1, (now - start) / 900), e = 1 - Math.pow(1 - k, 4); el.textContent = k < 1 ? f(end * e) : txt; if (k < 1) requestAnimationFrame(tick); })(start);
}

/* ---------- charts (Chart.js, styled like the Rapide dashboard) ---------- */
var charts = {}, LAST = null, RED = "#ec1f27", CMP = "#8a9bab", ACC = "#0b4060", GRID = "#dde3e9", TXT = "#5b6b7a";
var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
function cdef() {
  if (!window.Chart) return;
  var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
  GRID = g("--line"); TXT = g("--mut"); ACC = g("--accent"); CMP = g("--mut");
  var D = Chart.defaults;
  D.font.family = "Inter, system-ui, sans-serif"; D.font.size = 12; D.color = TXT; D.borderColor = GRID;
  D.maintainAspectRatio = false; D.animation.duration = reduce ? 0 : 900; D.animation.easing = "easeOutQuart";
  D.elements.line.cubicInterpolationMode = "monotone"; D.elements.line.tension = 0.4; D.elements.line.borderCapStyle = "round";
  D.elements.point.radius = 0; D.elements.point.hoverRadius = 5; D.elements.point.hitRadius = 14; D.elements.point.borderWidth = 2;
  var t = D.plugins.tooltip; t.backgroundColor = "#02111d"; t.titleColor = "#fff"; t.bodyColor = "#dbe6ee"; t.padding = 12; t.cornerRadius = 10; t.boxPadding = 5; t.usePointStyle = true; t.caretSize = 0;
  D.plugins.legend.labels.usePointStyle = true; D.plugins.legend.labels.boxWidth = 8;
}
function killCharts() { Object.keys(charts).forEach(function (k) { charts[k].destroy(); }); charts = {}; LAST = null; }
function lineChart(id, labels, sets, m, leg, mode) {
  var cv = $("#" + id); if (!cv || !window.Chart) return;
  var ch = charts[id];
  if (ch) {
    ch._h.m = m; ch.options.plugins.legend.display = !!leg; ch.data.labels = labels;
    if (ch.data.datasets.length === sets.length) sets.forEach(function (s, i) { Object.assign(ch.data.datasets[i], s); }); else ch.data.datasets = sets;
    ch.update(mode); return;
  }
  var h = {m: m};
  ch = new Chart(cv, {type:"line", data:{labels:labels, datasets:sets}, options:{
    responsive:true, interaction:{mode:"index", intersect:false},
    plugins:{legend:{display:!!leg}, tooltip:{callbacks:{label:function (c) { var d = c.dataset, extra = d._l ? " (" + d._l[c.dataIndex] + ")" : ""; return d.label + extra + ": " + fm(h.m.u, c.parsed.y); }}}},
    scales:{x:{grid:{display:false}, ticks:{maxTicksLimit:7, maxRotation:0}}, y:{beginAtZero:true, grid:{color:GRID}, border:{display:false}, ticks:{maxTicksLimit:5, callback:function (v) { return tk(h.m.u, v); }}}}
  }});
  ch._h = h; charts[id] = ch;
}
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }
function cat(u) { return u === "p0" || u === "p2" ? "p" : u; }
function selOf(d, cust) { return cust ? d.sel : (CS.sel[d.id] || d.def); }
var LV = ["day","week","month"], LNAME = {day:"Daily", week:"Weekly", month:"Monthly"};
var GEARSVG = "<svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'/></svg>";
function cl(k) { return k === "cpa" ? "CPA" : MT[k].l; }
function typeOf(d, k) { return (CS.ct[d.id] || {})[k] || BASE[k]; }
/* ---------- filters ----------
   Every figure (spend and conversions alike) is summed from the same filtered rows, so cost per X always divides the spend and
   the conversions of exactly the selected dates, area and objective. */
/* What the Ads sheet says has data for a channel (its own feed plus its AppsFlyer feed). Before the first sync, the defaults above. */
function avl(c) {
  var l = c === "appsflyer" ? afSel() : [c], o = {}, a = {}, any = 0, lab = {};
  l.forEach(function (ch) { [ch, ch + "_af"].forEach(function (k) { var v = SY[k] && SY[k].avail; if (!v) return; any = 1; v.objs.forEach(function (x) { o[x] = 1; }); v.areas.forEach(function (x) { a[x] = 1; }); var L = SY[k].areas || {}; Object.keys(L).forEach(function (x) { lab[x] = L[x]; }); }); });
  if (!any) { (CHOBJ[c] || ["ac", "aw"]).forEach(function (x) { o[x] = 1; }); AREAS.forEach(function (x) { if (x[0] !== "all") a[x[0]] = 1; }); }
  return {objs: o, areas: a, lab: lab, synced: any};
}
/* Area choices: the four standard areas plus any new area the sheet sends (a custom-targeting area, a new region). Areas without data are greyed. */
function areaOpts(c) {
  var v = avl(c), out = AREAS.map(function (x) { return x[0] === "all" || v.areas[x[0]] ? x : [x[0], x[1], 1]; });
  Object.keys(v.lab).concat(Object.keys(v.areas)).forEach(function (k) { if (!out.some(function (x) { return x[0] === k; })) out.push(v.areas[k] ? [k, v.lab[k] || k] : [k, v.lab[k] || k, 1]); });
  return out;
}
function areaLab(k) { var l = (AREAS.filter(function (x) { return x[0] === k; })[0] || [])[1]; Object.keys(SY).forEach(function (q) { if (!l && SY[q] && SY[q].areas && SY[q].areas[k]) l = SY[q].areas[k]; }); return l || k; }
function objOpts(c) { var v = avl(c); return OBJS.map(function (o) { return o[0] === "all" || v.objs[OBJC[o[0]]] ? o : [o[0], o[1], 1]; }); }
/* the area actually used on a page: a chosen area with no data on this channel falls back to All areas */
function areaFor(c) { return S.area === "all" || (c && !avl(c).areas[S.area]) ? "all" : S.area; }
function areaOk(r, a) { a = a || S.area; return a === "all" ? !r.x : (r.a || "metro") === a; } /* All areas = the total; standalone areas (x) only when picked */
function objFor(c) { var k = OBJC[S.obj]; return k && avl(c).objs[k] ? k : ""; } /* "" = every objective */
function objOk(r, k) { return !k || !r.o || r.o === k; }
function afSel() { var l = (S.afSel || []).filter(function (c) { return AFCH.indexOf(c) > -1; }); return l.length ? l : AFCH.slice(); }
function chRows(c) { var k = objFor(c), a = areaFor(c); return rows.filter(function (r) { return r.c === c && areaOk(r, a) && objOk(r, k); }); }
/* AppsFlyer page: AppsFlyer conversions of the chosen channels, plus those channels' spend, impressions and clicks */
function afList() {
  var sel = afSel(), out = [], a = areaFor("appsflyer");
  AFROWS.forEach(function (r) { if (sel.indexOf(r.c) > -1 && areaOk(r, a)) out.push({c:"appsflyer", d:r.d, installs:r.afi || 0, regs:r.afr || 0, acts:r.afb || 0, afb:r.afb || 0, afs:r.afs || 0, value:r.afv || 0}); });
  rows.forEach(function (r) { if (sel.indexOf(r.c) > -1 && areaOk(r, a)) out.push({c:"appsflyer", d:r.d, spend:r.spend || 0, impressions:r.impressions || 0, clicks:r.clicks || 0}); });
  return out;
}
function chList() { var c = CHN(); if (c === "appsflyer") return afList(); var k = objFor(c), a = areaFor(c); return chRows(c).concat(AFROWS.filter(function (r) { return r.c === c && areaOk(r, a) && objOk(r, k); })); }
function curLv(d) { var v = CS.view[d.id] || "auto"; if (v !== "auto") return v; var R = rng(chList()); return gran(R[0], R[1]); }
function drillHtml(d) {
  var v = CS.view[d.id] || "auto", lv = curLv(d), i = LV.indexOf(lv);
  return "<button type='button' class='dlab' data-cd='" + d.id + "|auto' title='" + (v === "auto" ? "Automatic detail for the date range" : "Back to automatic detail") + "'>" + (v === "auto" ? "Auto" : LNAME[lv]) + "</button>" +
    "<button type='button' data-cd='" + d.id + "|up' title='Drill up (" + (i < 2 ? LNAME[LV[i + 1]] : "") + ")'" + (i >= 2 ? " disabled" : "") + ">▲</button>" +
    "<button type='button' data-cd='" + d.id + "|down' title='Drill down (" + (i > 0 ? LNAME[LV[i - 1]] : "") + ")'" + (i <= 0 ? " disabled" : "") + ">▼</button>";
}
function chipsInner(d) { var sel = selOf(d, 0); return d.m.map(function (k) { if (na(k)) return "<button type='button' class='chip na' disabled data-cm='" + d.id + "|" + k + "' title='" + naT() + "'>" + cl(k) + " —</button>"; return "<button type='button' class='chip" + (sel.indexOf(k) > -1 ? " on" : "") + "' data-cm='" + d.id + "|" + k + "'>" + cl(k) + "</button>"; }).join(""); }
function ccHtml(d, cust) {
  var h = "<div class='chart-card' id='cc-" + d.id + "'><div class='chart-head'><h3>" + esc(d.title) + "</h3>" + aflogo(d.id);
  if (d.fun) return h + "</div><div class='fn' id='fn-conv'></div></div>";
  h += "<button type='button' class='gear' data-cg='" + d.id + "' aria-label='Chart settings' title='Chart settings'>" + GEARSVG + "</button></div>";
  if (cust) h += "<div class='chart-row'><span class='note'>X axis: days</span><button type='button' class='chip' data-cx='" + d.id + "'>Remove chart</button></div>";
  else h += "<div class='chart-row'><div class='chips'>" + chipsInner(d) + "</div><div class='drill' id='dr-" + d.id + "'>" + drillHtml(d) + "</div></div>";
  return h + "<div class='legend' id='lg-" + d.id + "'></div><div class='chart-body'><canvas id='cv-" + d.id + "'></canvas></div></div>";
}
function chartsHtml() {
  return CHDEF.map(function (d) { return ccHtml(d, 0); }).join("") + CS.custom.map(function (c) { return ccHtml(c, 1); }).join("") +
    "<div class='chart-card soon'><button type='button' class='btn' data-cadd='1'>+ Add custom chart</button><p class='note'>Pick any metrics. The x axis is always days.</p></div>";
}
function drawAllCharts() { CHDEF.forEach(function (d) { if (d.fun) drawFunnel(); else drawChart(d, 0); }); CS.custom.forEach(function (c) { drawChart(c, 1); }); }

/* Conversion funnel: clicks > installs > registrations > activations */
var FUN = [["clicks","Clicks"],["installs","Installs"],["regs","Registrations"],["acts","Activations"],["rides","Completed Ride"]];
var FCOL = ["#5b8def","#4aa3d8","#3fb8b0","#6cc59a","#8ccf7e"];
var FRATE = ["Click to install","Install to registration","Registration to activation","Activation to completed ride (AppsFlyer)"];
function sumR(list, s, e) { var a = fd(s), b = fd(e), t = Z(); list.forEach(function (r) { if (r.d >= a && r.d <= b) add(t, r); }); return t; }
function drawFunnel() {
  var el = $("#fn-conv"); if (!el) return;
  var fun = FUN.filter(function (f) { return f[0] !== "rides" || afCan(CHN()) || CHN() === "appsflyer"; });
  var lg0 = $("#afl-conv"); if (lg0) lg0.hidden = !fun.some(function (f) { return afOn(f[0]); });
  var list = chList(), R = rng(list), C = cmpRng(R[0], R[1]), cur = sumR(list, R[0], R[1]), pv = C ? sumR(list, C[0], C[1]) : null, mx = 0, h = "";
  fun.forEach(function (f) { mx = Math.max(mx, mv(f[0], cur), pv ? mv(f[0], pv) : 0); });
  function w(v) { return mx ? Math.max(6, v / mx * 100) : 6; }
  fun.forEach(function (f, i) {
    var v = mv(f[0], cur);
    if (i) {
      var q = fun[i - 1][0], rd = f[0] === "rides", r = div(v, rd ? cur.afb : mv(q, cur), 100), pr = pv ? div(mv(f[0], pv), rd ? pv.afb : mv(q, pv), 100) : null;
      h += "<div class='fn-step'><b>" + (r == null ? "—" : r.toFixed(2) + "%") + "</b> " + FRATE[i - 1] + (pv && r != null && pr != null ? " <em class='" + (r >= pr ? "good" : "bad") + "'>" + (r >= pr ? "▲ " : "▼ ") + Math.abs(r - pr).toFixed(2) + " pts · was " + pr.toFixed(2) + "%</em>" : "") + "</div>";
    }
    h += "<div class='fn-row'><span>" + f[1] + "</span><div class='fn-track'><div class='fn-bar' style='width:" + w(v) + "%;background:" + FCOL[i] + "'></div>" + (pv ? "<div class='fn-bar ghost' style='width:" + w(mv(f[0], pv)) + "%'></div>" : "") + "</div><b>" + fm("n", v) + "</b></div>";
  });
  var ov = mv("cvr", cur), op = pv ? mv("cvr", pv) : null;
  h += "<div class='fn-foot'>Overall conversion (install to activation): <b>" + (ov == null ? "—" : ov.toFixed(2) + "%") + "</b>" + (op != null && ov != null ? " · was " + op.toFixed(2) + "%" : "") + (pv ? "<br>Grey bars show the comparison period" : "") + "</div>";
  el.innerHTML = h;
}

function drawChart(d, cust) {
  var cv = $("#cv-" + d.id); if (!cv || !window.Chart) return;
  var key = "ch_" + d.id; if (charts[key]) { charts[key].destroy(); delete charts[key]; }
  var sel = selOf(d, cust).filter(function (k) { return !na(k); }), list = chList(), view = cust ? "day" : (CS.view[d.id] || "auto"), R, g, C, note = "";
  if (!sel.length) sel = [cust ? "spend" : d.def[0]];
  var lg0 = $("#afl-" + d.id); if (lg0) lg0.hidden = !sel.some(afOn);
  R = rng(list); C = cmpRng(R[0], R[1]); g = view === "auto" ? gran(R[0], R[1]) : view;
  var cur = series(list, R[0], R[1], g), cp = C ? series(list, C[0], C[1], g) : null, sets = [], first = null, lg = "";
  sel.forEach(function (k, i) {
    var m = MT[k], bar = typeOf(d, k) === "bar", col = PAL[i % 3], one = sel.length === 1;
    if (first == null) first = m.u;
    var ax = cat(m.u) === cat(first) ? "y" : "y1";
    var o = {type: bar ? "bar" : "line", label: cl(k), data: cur.aggs.map(function (a) { return mv(k, a); }), yAxisID: ax, order: bar ? 2 + i : i, borderColor: col, backgroundColor: bar ? rgba(col, .88) : (one ? rgba(col, .14) : col), borderWidth: bar ? 0 : 2.5, borderCapStyle: "round", pointRadius: 0, pointHoverRadius: 5, tension: .4, cubicInterpolationMode: "monotone", fill: !bar && one ? "origin" : false, _u: m.u};
    if (bar) { o.borderRadius = 5; o.borderSkipped = false; o.barPercentage = .85; o.categoryPercentage = .8; o.maxBarThickness = 30; }
    sets.push(o);
    lg += "<span><i class='" + (bar ? "bar" : "") + "' style='background:" + col + "'></i>" + cl(k) + "</span>";
    if (cp) {
      var gh = {type: o.type, label: cl(k) + " (comparison)", data: cur.keys.map(function (_, j) { return cp.aggs[j] ? mv(k, cp.aggs[j]) : null; }), yAxisID: ax, order: 10 + o.order, borderColor: rgba(col, .45), backgroundColor: rgba(col, .3), borderWidth: bar ? 0 : 1.75, borderDash: bar ? [] : [5, 4], pointRadius: 0, pointHoverRadius: 3, tension: .4, cubicInterpolationMode: "monotone", fill: false, _u: m.u};
      if (bar) { gh.borderRadius = 5; gh.borderSkipped = false; gh.barPercentage = .85; gh.categoryPercentage = .8; gh.maxBarThickness = 30; }
      sets.push(gh);
    }
  });
  if (cp) lg += "<span><i class='ghost' style='background:" + CMP + "'></i>Comparison period</span>";
  if (note) lg += "<span>" + note + "</span>";
  var lgEl = $("#lg-" + d.id); if (lgEl) lgEl.innerHTML = lg;
  var axes = {}; sets.forEach(function (s) { if (!axes[s.yAxisID]) axes[s.yAxisID] = s._u; });
  var scales = {x: {grid: {display: false}, ticks: {maxTicksLimit: 7, maxRotation: 0}}};
  Object.keys(axes).forEach(function (a) { scales[a] = {position: a === "y1" ? "right" : "left", beginAtZero: true, grid: {color: GRID, drawOnChartArea: a === "y"}, border: {display: false}, ticks: {maxTicksLimit: 5, callback: function (v) { return tk(axes[a], v); }}}; });
  function ttl(keys, i) { return keys[i] == null ? "" : (g === "week" ? "Week of " : "") + lab(keys[i], g); }
  charts[key] = new Chart(cv, {data: {labels: cur.keys.map(function (x) { return lab(x, g); }), datasets: sets}, options: {
    responsive: true, interaction: {mode: "index", intersect: false},
    animation: reduce ? false : {duration: 900, easing: "easeOutQuart"},
    plugins: {legend: {display: false}, tooltip: {callbacks: {
      title: function (it) { return it.length ? ttl(cur.keys, it[0].dataIndex) : ""; },
      afterTitle: function (it) { return cp && it.length ? "Comparison: " + (ttl(cp.keys, it[0].dataIndex) || "no matching period") : ""; },
      label: function (c) { return c.dataset.label + ": " + fm(c.dataset._u, c.parsed.y); }}}},
    scales: scales}});
}
function chartClick(e) {
  var b = e.target.closest("button"); if (!b || b.disabled) return;
  var p, def;
  if (b.dataset.cm) {
    p = b.dataset.cm.split("|"); def = CHDEF.filter(function (x) { return x.id === p[0]; })[0];
    var sel = selOf(def).filter(function (x) { return !na(x); }), i = sel.indexOf(p[1]);
    if (i > -1) { if (sel.length > 1) sel.splice(i, 1); } else { sel.push(p[1]); if (sel.length > def.max) sel.shift(); }
    CS.sel[def.id] = sel; sv();
    b.parentNode.querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("on", sel.indexOf(x.dataset.cm.split("|")[1]) > -1); });
    drawChart(def, 0);
  } else if (b.dataset.cd) {
    p = b.dataset.cd.split("|"); def = CHDEF.filter(function (x) { return x.id === p[0]; })[0];
    if (p[1] === "auto") delete CS.view[p[0]];
    else CS.view[p[0]] = LV[Math.max(0, Math.min(2, LV.indexOf(curLv(def)) + (p[1] === "up" ? 1 : -1)))];
    sv(); $("#dr-" + p[0]).innerHTML = drillHtml(def); drawChart(def, 0);
  } else if (b.dataset.cg) chartForm(b.dataset.cg);
  else if (b.dataset.cadd) chartForm(null);
  else if (b.dataset.cx) { CS.custom = CS.custom.filter(function (x) { return x.id !== b.dataset.cx; }); sv(); rebuildCharts(); }
}
function rebuildCharts() { killCharts(); var c = $("#charts"); if (c) { c.innerHTML = chartsHtml(); drawAllCharts(); } }

/* Per-chart settings: which metric each series shows, and whether it is a bar or a line */
function chartForm(id) {
  var c = CS.custom.filter(function (x) { return x.id === id; })[0], b = CHDEF.filter(function (x) { return x.id === id; })[0], cust = !b, isNew = !c && !b;
  var d = b || c || {id: "k" + Date.now(), title: "Custom chart " + (CS.custom.length + 1), sel: ["clicks"]};
  var n = cust ? 3 : b.max, opts = (cust ? ORDER : b.m).filter(function (x) { return !na(x); }), sel = selOf(d, cust).filter(function (x) { return !na(x); }), h = "";
  for (var i = 0; i < n; i++) {
    var k = sel[i] || null, list = opts.map(function (x) { return [x, cl(x)]; });
    if (i) list.unshift(["none", "None"]);
    var t = k ? typeOf(d, k) : "line";
    h += "<div class='srow'><span class='note'>Series " + (i + 1) + "</span>" + dd("sm" + i, list, k || "none") + "<span class='seg' data-i='" + i + "'><button type='button' data-ty='bar' class='" + (t === "bar" ? "on" : "") + "'>Bar</button><button type='button' data-ty='line' class='" + (t === "line" ? "on" : "") + "'>Line</button></span></div>";
  }
  $("#modal").innerHTML = "<div class='modal'><form id='cf'><h2>" + (cust ? "Custom chart" : esc(d.title)) + "</h2>" + (cust ? "<label>Name<input type='text' id='cn' value='" + esc(d.title) + "'></label>" : "") + "<p class='note'>Choose what each series shows and whether it is drawn as a bar or a line. Two bars sit side by side." + (cust ? " The x axis is always days." : "") + "</p>" + h + "<div class='btns'><button class='btn pri' type='submit'>Save</button><button class='btn' type='button' id='x'>Cancel</button></div></form></div>";
  $("#x").onclick = function () { $("#modal").innerHTML = ""; };
  $("#cf").onclick = function (e) { var bt = e.target.closest(".seg button"); if (!bt) return; bt.parentNode.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === bt); }); };
  $("#cf").onsubmit = function (e) {
    e.preventDefault();
    var ks = [], ty = {};
    for (var j = 0; j < n; j++) {
      var kk = $("#sm" + j).dataset.val; if (kk === "none" || ks.indexOf(kk) > -1) continue;
      ks.push(kk); var bt = document.querySelector(".seg[data-i='" + j + "'] button.on"); ty[kk] = bt ? bt.dataset.ty : BASE[kk];
    }
    if (!ks.length) return;
    if (cust) { d.title = $("#cn").value.trim() || "Custom chart"; d.sel = ks; if (isNew) CS.custom.push(d); } else CS.sel[d.id] = ks;
    CS.ct[d.id] = ty; sv(); $("#modal").innerHTML = "";
    if (cust) rebuildCharts(); else { var ch = $("#cc-" + d.id + " .chips"); if (ch) ch.innerHTML = chipsInner(d); drawChart(d, 0); }
  };
}

/* ---------- dropdown ---------- */
function dd(id, opts, val) {
  var c = opts.filter(function (o) { return o[0] === val; })[0] || opts[0];
  return "<div class='dd' id='" + id + "' data-val='" + c[0] + "'><button type='button' class='ddb'><span>" + c[1] + "</span><i>▾</i></button><div class='ddl'>" + opts.map(function (o) { return "<button type='button' class='ddo" + (o[0] === c[0] ? " on" : "") + "' data-v='" + o[0] + "'" + (o[2] ? " disabled title='No data in the sheet for this yet'" : "") + ">" + o[1] + (o[2] ? "<small>No data</small>" : "") + "</button>"; }).join("") + "</div></div>";
}
document.addEventListener("click", function (e) {
  if (e.target.closest(".dd.ck .ddl")) return; /* ticking boxes in a checklist dropdown keeps it open */
  if (e.target.closest(".dkd")) return; /* datakit.js runs its own dropdowns (Home) */
  var b = e.target.closest(".ddb"), o = e.target.closest(".ddo");
  document.querySelectorAll(".dd.open:not(.dkd)").forEach(function (d) { if (!b || d !== b.parentNode) d.classList.remove("open"); });
  if (b) { b.parentNode.classList.toggle("open"); return; }
  if (!o || o.disabled) return;
  var d = o.closest(".dd"), v = o.dataset.v;
  d.dataset.val = v; d.querySelector(".ddb span").textContent = o.textContent;
  d.querySelectorAll(".ddo").forEach(function (x) { x.classList.toggle("on", x === o); }); d.classList.remove("open");
  if (d.id === "fArea") { S.area = v; sv(); paint();
  } else if (d.id === "fObj") { S.obj = v; sv(); paint();
  } else if (d.id === "fRange") {
    S.range = v; if (v === "custom" && !S.rs) { S.rs = fd(pd(TODAY) - 29 * DAYMS); S.re = TODAY; setDates(); }
    $("#rc").hidden = v !== "custom"; sv(); paint();
  } else if (d.id === "fCmp") {
    S.cmp = v; if (v === "custom" && !S.cs) { var r = rng(rows.filter(function (x) { return x.c === route.slice(3); })), c = cmpRng.call(null, r[0], r[1]); S.cmp = "prev"; c = cmpRng(r[0], r[1]); S.cmp = "custom"; S.cs = fd(c[0]); S.ce = fd(c[1]); setDates(); }
    $("#cc").hidden = v !== "custom"; sv(); paint();
  }
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") document.querySelectorAll(".dd.open").forEach(function (d) { d.classList.remove("open"); }); });
/* hover tooltips for [data-tip]: abbreviations show their full meaning. Drawn in a fixed layer so scrolling tables never clip them */
var tipEl = null;
function tipHide() { if (tipEl) tipEl.hidden = true; }
document.addEventListener("mouseover", function (e) {
  var t = e.target.closest && e.target.closest("[data-tip]");
  if (!t) { tipHide(); return; }
  if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "xtip"; tipEl.setAttribute("role", "tooltip"); document.body.appendChild(tipEl); }
  tipEl.textContent = t.dataset.tip; tipEl.hidden = false;
  var r = t.getBoundingClientRect(), w = tipEl.offsetWidth, hgt = tipEl.offsetHeight, top = r.bottom + 8;
  if (top + hgt > innerHeight - 8) top = r.top - hgt - 8;
  tipEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tipEl.style.top = top + "px";
});
addEventListener("scroll", tipHide, true);
function setDates() { on("[data-f]", function (i) { i.value = S[i.dataset.f] || ""; }); }

/* ---------- sidebar: built by shell.js ---------- */
var route = "home", tab = "acct", sk = "d", sd = -1;
function nav() { XPM.nav(); }

/* ---------- pages ---------- */
function tools(ch) {
  var all = ch == null, can = all || shCan(ch) || ch === "appsflyer";
  var imp = (ch === "meta" || ch === "google" || ch === "tiktok" || ch === "appsflyer") && XPM.canImport(); /* Meta Ads, TikTok Ads and AppsFlyer CSV import into the Ads sheet (hidden when the admin locks imports) */
  return "<div class='btns'><button class='btn pri' data-a='refresh' data-ch='" + (all ? "all" : ch) + "'" + (can ? "" : " disabled title='Not connected yet'") + ">" + (all ? "Refresh all" : "Refresh") + "</button>" +
    (imp ? "<label class='btn dx-file'>Import CSV<input type='file' id='adsimp' accept='.csv,text/csv'></label>" : "") + "<button class='btn' data-a='csv'>Export CSV</button></div>";
}
/* Syncing several channels redraws the page once, at the end, and only when the numbers actually changed, so the page
   doesn't flicker and replay its animations as each channel comes back. */
var BATCH = 0, PEND = false;
/* a fingerprint of the numbers that ignores row order (channels come back in any order) */
function dataSig() {
  var sum = 0, n = 0;
  [rows, AFROWS].forEach(function (l) { l.forEach(function (r) { var t = JSON.stringify(r), h = 5381; for (var i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; sum = (sum + h) >>> 0; n++; }); });
  return sum + ":" + n;
}
var SIG = "";
function redraw() { if (BATCH) { PEND = true; return; } var g = dataSig(); if (g === SIG && $("#main .view")) return; SIG = g; render(); }
function syncAll() {
  BATCH++; PEND = false;
  return Promise.all(["meta", "google", "tiktok", "pokkt"].map(function (c) { return sync(c); })).then(function () { BATCH--; if (!BATCH && PEND) { PEND = false; redraw(); } }, function () { BATCH--; if (!BATCH) redraw(); });
}
function busy(b, txt, fn) {
  if (b.disabled) return; var o = b.textContent; b.disabled = true; b.textContent = txt;
  Promise.resolve().then(fn).then(null, function () {}).then(function () { b.disabled = false; b.textContent = o; });
}

/* ---------- Home ---------- */
function greet() { /* a plain greeting by time of day, with the person's first name when they have one */
  var hr = new Date().getHours(), m = XPM.me && XPM.me(), nm = m ? (m.admin ? "Neo" : String(m.name || "").trim().split(/\s+/)[0]) : "";
  return (hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening") + (nm ? ", " + nm : "");
}
function budgetOf(c) { var b = chT(c).budget; return has(b) && +b > 0 ? +b : 0; }
/* Home is built by home.js (widgets per section); this page hands it the ad-channel data. */
function home() { return "<div id='hm' class='hm'></div>"; }
function homeCtx() {
  return { rows: function () { return rows; }, afrows: function () { return AFROWS; }, sy: function (k) { return SY[k]; }, chT: function (c) { return chT(c); }, greet: greet, syncAll: syncAll,
    targets: function () { TPOP = true; tpDraw(); }, importAds: impPick, acPost: acPost,
    loaded: function () { if (TPOP && $("#tpop") && (TPT === "acq" || TPT === "dem")) tpDraw(); } };
}

/* ---------- Targets ---------- */
var PEN = "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z'/><path d='M13.5 6.5l4 4'/></svg>";
var GEAR_S = "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='3'/><path d='M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1'/></svg>";
/* a month's figures: days elapsed so far (all of them for a past month, none for a future one) */
function mInfo(ym) { var a = ym.split("-"), dim = new Date(+a[0], +a[1], 0).getDate(); return {ym: ym, dim: dim, day: ym === YM ? DAY : ym < YM ? dim : 0}; }
function monRows(ym) { return rows.filter(function (r) { return r.d.slice(0, 7) === ym && !r.x; }); } /* totals only: standalone areas are already inside them */
function monBy(c, ym) { var t = Z(); monRows(ym).forEach(function (r) { if (!c || r.c === c) add(t, r); }); return t; }
function paceIn(v, mi) { return mi.day ? v / mi.day * mi.dim : null; }
function krVal(k, a) { return k === "budget" ? a.spend : MT[k].f(a); }
function krState(rule, v, t, mi) {
  if (v == null || !has(t)) return ""; t = +t;
  if (rule === "lo") return v <= t ? "good" : "bad";
  if (rule === "hi") return v >= t ? "good" : "bad";
  if (rule === "vol") { var p = paceIn(v, mi); return p == null ? "" : p >= t ? "good" : "bad"; }
  if (rule === "budget") return v <= t ? "good" : "bad";
  return "";
}
function naFor(c, k) { var l = NAK[c]; return !!l && l.indexOf(k) > -1; }
function teHtml(scope, k, u, txt) { return "<span class='te'><span class='tt'>" + txt + "</span><button type='button' class='tpen' data-te='" + scope + "|" + k + "|" + u + "' aria-label='Edit target' title='Edit target'>" + PEN + "</button></span>"; }
function tget(sc, k) {
  var t = tgMonth(TYM).t;
  if (sc === "acq" || sc === "dem") { var v = (t[sc] || {})[k]; if (v == null && sc === "acq" && k === "d7" && window.XDK) { var x = XDK.tget("ret|pd7"); v = x == null || x === "" || isNaN(+x) ? undefined : +x; } return v; }
  return sc === "main" ? (t.main || {})[k] : sc === "fut" ? (t.fut || {})[k] : ((t.ch || {})[sc] || {})[k];
}
function tset(sc, k, v) { /* editing a carried-over month saves a copy for this month first */
  var t = tgMonth(TYM, true).t; t.main = t.main || {}; t.fut = t.fut || {}; t.ch = t.ch || {};
  if (sc === "main") { if (v == null) delete t.main[k]; else t.main[k] = v; }
  else if (sc === "fut") { if (v == null) delete t.fut[k]; else t.fut[k] = v; }
  else if (sc === "acq" || sc === "dem") { t[sc] = t[sc] || {}; if (v == null) delete t[sc][k]; else t[sc][k] = v; if (sc === "acq" && k === "d7" && TYM === YM && window.XDK && XDK.tset) XDK.tset("ret|pd7", v == null ? "" : v); /* Home and Passenger Acquisition read this one */ }
  else { t.ch[sc] = t.ch[sc] || {}; if (v == null) delete t.ch[sc][k]; else t.ch[sc][k] = v; }
  sv();
}
/* pencil: swaps the target text for a number box. Enter or clicking away saves, Escape cancels, an empty box clears the target */
function editT(btn) {
  var p = btn.dataset.te.split("|"), sc = p[0], k = p[1], u = p[2], box = btn.closest(".te"), cur = tget(sc, k);
  if (!box || box.classList.contains("ed")) return;
  box.classList.add("ed"); if (box.closest("td")) box.closest("td").classList.add("editing");
  box.innerHTML = "<span class='tin'>" + (u === "p0" || u === "p2" ? "<i>₱</i>" : "") + "<input type='number' step='any' min='0' inputmode='decimal' value='" + (has(cur) ? cur : "") + "' placeholder='No target' aria-label='Target'>" + (u === "pc" ? "<i>%</i>" : u === "x" || u === "x2" ? "<i>x</i>" : u === "h" ? "<i>h</i>" : "") + "</span>";
  var i = box.querySelector("input"), done = 0; i.focus(); i.select();
  function end(save) {
    if (done) return; done = 1;
    if (save) { var v = i.value.trim(), nv = v === "" || isNaN(+v) ? null : Math.max(0, +v); if (nv !== (has(cur) ? +cur : null)) { tset(sc, k, nv); render(); return; } }
    refreshT(sc);
  }
  i.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); end(1); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(0); } };
  i.onblur = function () { end(1); };
}
function refreshT(sc) {
  if (route !== "targets") return;
  if (sc === "main") { render(); return; }
  var m = $(sc === "fut" ? "#t-fut" : "#t-mx"); if (m) m.innerHTML = sc === "fut" ? futHtml() : mxHtml();
}
function mxHtml() {
  var mi = mInfo(TYM), all = monRows(TYM), tc = tgMonth(TYM).t.ch || {}, h = "<table class='mx'><thead><tr><th>KPI</th>" + MXCH.map(function (c) { return "<th>" + NAME[c] + (shCan(c) ? "" : "<small>Not connected</small>") + "</th>"; }).join("") + "</tr></thead><tbody>";
  var agg = {}, got = {};
  MXCH.forEach(function (c) { agg[c] = monBy(c, TYM); got[c] = all.some(function (r) { return r.c === c; }); });
  KR.forEach(function (r) {
    h += "<tr><td class='kr'><span class='tip' data-tip='" + r[2] + "'>" + r[1] + "</span></td>";
    MXCH.forEach(function (c) {
      if (naFor(c, r[0])) { h += "<td class='tc na'><div class='tv' data-tip='" + NAME[c] + " does not report this'>—</div><small class='tx'>Not reported</small></td>"; return; }
      var v = got[c] ? krVal(r[0], agg[c]) : null, t = (tc[c] || {})[r[0]], st = krState(r[4], v, t, mi), x = "";
      if (v != null && has(t)) { if (r[4] === "vol" && mi.day && mi.day < mi.dim) x = "Pace " + fm("n", paceIn(v, mi)); else if (r[4] === "budget" && +t > 0) x = Math.round(v / t * 100) + "% used"; }
      h += "<td class='tc " + st + "'" + (st ? " data-tip='" + (st === "good" ? "On target" : "Against target") + "'" : "") + "><div class='tv'>" + (v == null ? "—" : fm(r[3], v)) + "</div>" + (x ? "<small class='tx'>" + x + "</small>" : "") + teHtml(c, r[0], r[3], has(t) ? "Target " + fm(r[3], +t) : "No target") + "</td>";
    });
    h += "</tr>";
  });
  return h + "</tbody></table>";
}
/* the Content Calendar keeps its own monthly post target (gear icon on that page); this only reads it */
function ccTarget(ym) {
  var all = ld("xpm_cc_target", {}), ks = Object.keys(all).filter(function (k) { return k <= ym && all[k] && has(all[k].total); }).sort();
  return ks.length ? +all[ks[ks.length - 1]].total : null;
}
function ccCount(ym) { return ld("xpm_cc_posts", []).filter(function (p) { return String(p.date || "").slice(0, 7) === ym; }).length; }
function futHtml() {
  var ft = tgMonth(TYM).t.fut || {};
  return "<table><tr><th>KPI</th><th>Source</th><th>Target</th><th>" + (TYM === YM ? "Month to date" : "Month") + "</th><th>Status</th></tr>" + FUT.map(function (f) {
    var src = f[2].length ? f[2].map(function (s) { var ok = s === "calendar" || acc[s]; return "<i class='" + (ok ? "ok" : "no") + "'>" + (ok ? "●" : "○") + " " + NAME[s] + "</i>"; }).join("") : "<i class='no'>Manual tracker</i>";
    if (f[0] === "content") {
      var ct = ccTarget(TYM), n = ccCount(TYM);
      return "<tr><td>" + f[1] + "</td><td class='src'>" + src + "</td><td class='ft'><span class='te'><span class='tt'>" + (ct ? N(ct) + " posts" : "To be decided") + "</span><a class='tpen on' href='content-calendar.html' aria-label='Set in Content Calendar' data-tip='Set in the Content Calendar (gear icon)'>" + GEAR_S + "</a></span></td><td>" + N(n) + (ct ? " of " + N(ct) + " posts (" + Math.round(n / ct * 100) + "%)" : " posts scheduled") + "</td><td><span class='chip" + (ct ? (n >= ct ? " good" : " bad") : "") + "'>" + (ct ? (n >= ct ? "On target" : "Below target") : "Target TBD") + "</span></td></tr>";
    }
    var t = ft[f[0]];
    return "<tr><td>" + f[1] + "</td><td class='src'>" + src + "</td><td class='ft'>" + teHtml("fut", f[0], f[3], has(t) ? (f[4] === "lo" ? "≤ " : "≥ ") + fm(f[3], +t) : "To be decided") + "</td><td>—</td><td><span class='chip'>" + (has(t) ? "Target set" : "Target TBD") + "</span></td></tr>";
  }).join("") + "</table>";
}
/* main target settings (gear on the hero card): conversion, monthly goal and cost per conversion, for the month on screen */
function mainForm() {
  var M = tgMonth(TYM).t.main || {}, cv = convOf(M.conv);
  $("#modal").innerHTML = "<div class='modal' id='mfw'><form id='mf'><h2>Main target</h2><p class='note' style='margin:-4px 0 4px'>" + ymName(TYM) + ". The goal for every account combined.</p>" +
    "<label>Target conversion<select id='gConv'>" + CONV.map(function (x) { return "<option value='" + x[0] + "'" + (x[0] === cv[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
    "<label>Monthly goal<input type='number' id='gVol' min='0' step='1' inputmode='numeric' value='" + (has(M.vol) ? M.vol : "") + "' placeholder='e.g. 50000'></label>" +
    "<label><span><span id='gCostL'>" + cv[2] + "</span> goal (₱, at or under)</span><input type='number' id='gCost' min='0' step='any' inputmode='decimal' value='" + (has(M.cost) ? M.cost : "") + "' placeholder='e.g. 70'></label>" +
    "<div class='btns' style='margin-top:6px'><button class='btn pri' type='submit'>Save</button><button class='btn' type='button' id='x'>Cancel</button></div></form></div>";
  function close() { $("#modal").innerHTML = ""; }
  $("#x").onclick = close;
  $("#gConv").onchange = function () { $("#gCostL").textContent = convOf(this.value)[2]; };
  $("#mfw").onclick = function (e) { if (e.target.id === "mfw") close(); };
  $("#mf").onsubmit = function (e) {
    e.preventDefault();
    var t = tgMonth(TYM, true).t, v = $("#gVol").value.trim(), c = $("#gCost").value.trim();
    t.main = {conv: $("#gConv").value};
    if (v !== "" && +v > 0) t.main.vol = Math.round(+v);
    if (c !== "" && +c > 0) t.main.cost = +c;
    sv(); close(); render();
  };
  var f = $("#gVol"); if (f) f.focus();
}
function targets() {
  var mi = mInfo(TYM), tm = tgMonth(TYM), M = tm.t.main || {}, cv = convOf(M.conv), k = cv[0], lc = cv[1].toLowerCase(), l = monRows(TYM), a = monBy(null, TYM), hv = l.length > 0, isCur = TYM === YM;
  var G = has(M.vol) && +M.vol > 0 ? +M.vol : 0, got = a[k] || 0, pct = G ? Math.min(100, got / G * 100) : 0, left = Math.max(0, G - got), dleft = Math.max(1, mi.dim - mi.day + 1);
  var cost = div(a.spend, got), cT = has(M.cost) && +M.cost > 0 ? +M.cost : null, proj = hv ? paceIn(got, mi) : null;
  var period = isCur ? "month to date" : TYM < YM ? "full month" : "not started yet";
  var h = "<div class='top tp-top'><div><h1>Targets</h1><p class='sub'>" + (isCur ? "Day " + DAY + " of " + DIM + ", month to date." : TYM < YM ? "Past month, full-month results." : "Upcoming month. Set targets ahead of time.") + "</p></div>" + tools() + "</div>";
  h += "<div class='tp-bar'><div class='tabs tp-tabs' role='tablist'>" + TPTABS.map(function (x) { return "<button type='button' role='tab' data-tpt='" + x[0] + "' aria-selected='" + (TPT === x[0]) + "' class='" + (TPT === x[0] ? "on" : "") + "'>" + x[1] + "</button>"; }).join("") + "</div>" +
    "<div class='mnav tp-mnav'><button type='button' class='btn' data-tm='-1' aria-label='Previous month'>‹</button><b>" + ymName(TYM) + "</b><button type='button' class='btn' data-tm='1' aria-label='Next month'>›</button>" + (isCur ? "" : "<button type='button' class='btn' data-tm='0'>This month</button>") + "</div></div>";
  if (tm.from !== TYM) h += "<p class='mnote'>" + (tm.from ? "No targets saved for " + ymName(TYM) + " yet, so " + ymName(tm.from) + "'s are shown. Editing any target saves a copy for " + ymName(TYM) + "." : "No targets set for " + ymName(TYM) + ".") + "</p>";
  if (TPT === "acq" || TPT === "dem") return h + tgArea(TPT, period);
  if (TPT === "fut") {
  h += "<div class='card tp-card'><h2>Future KPIs<span class='mu'>waiting on data access</span></h2><div class='wrap' id='t-fut'>" + futHtml() + "</div><p class='note'>● access ready, ○ waiting on access. Change access in Settings. The content target is set in the Content Calendar with its gear icon.</p></div>";
    return h;
  }
  h += "<div class='card hero lite'><button type='button' class='hgear' data-hcfg='1' aria-label='Main target settings' data-tip='Main target: conversion, monthly goal and cost goal'>" + GEARSVG + "</button><div><small>" + cv[1] + ", all channels, " + period + "</small><div class='big'>" + N(got) + " <small style='font-size:18px;font-weight:600'>/ " + (G ? N(G) : "—") + "</small></div><div class='track'><div class='fill' style='width:" + pct + "%'></div></div><small>" + (!G ? "Set a monthly goal with the gear icon" : pct.toFixed(1) + "% of goal" + (isCur ? " · " + N(left) + " to go · needs " + N(left / dleft) + " a day from today" : TYM < YM ? (got >= G ? " · goal reached" : " · missed by " + N(left)) : "")) + "</small></div>";
  h += "<div class='side'><small><span class='tip' data-tip='" + cv[3] + "'>" + cv[2] + "</span> goal " + (cT != null ? "≤ " + fm("p2", cT) : "not set") + "</small><div class='big'>" + (cost ? fm("p2", cost) : "—") + "</div><small>" + (cost ? (cT == null ? "No target set" : cost <= cT ? "On target" : "Over target by " + fm("p2", cost - cT)) : "Add spend and " + lc + " to see it") + (isCur ? "<br>Month-end pace: " + (proj != null && hv ? N(proj) + " " + lc : "—") : "") + (cT && G ? "<br>Full goal budget: about ₱" + short(Math.round(G * cT)) + " (" + short(G) + " × ₱" + cT + ")" : "") + "</small></div></div>";
  h += "<div class='card tp-card'><h2>By channel<span class='mu'>" + period + " · hover a cell and press the pencil to set its target</span></h2><div class='wrap' id='t-mx'>" + mxHtml() + "</div><p class='note'>Green is on target, red is against it. Costs are on target at or under, rates at or over. Installs, Registrations and Activations are judged on their month-end pace, and Budget turns red once spend goes past it. Each channel's page uses the current month's targets.</p></div>";
  return h;
}

/* ---------- Targets: Passenger Acquisition and Request Fulfilment (monthly, saved with the month's other targets) ----------
   [key, name, unit, kind ("vol": a monthly total judged on its month-end forecast, "hi": at or over, "lo": at or under), what it is] */
var TPTABS = [["ads", "Paid Ads"], ["acq", "Passenger Acquisition"], ["dem", "Request Fulfilment"], ["fut", "Future KPIs"]];
var TPT = (function () { try { var v = localStorage.getItem("xpm_tp_tab"); return TPTABS.some(function (x) { return x[0] === v; }) ? v : "ads"; } catch (e) { return "ads"; } })();
var TG = {
  acq: [["installs", "Installs", "n", "vol", "Every install, paid and organic: Databricks, or AppsFlyer on days the report doesn't have yet."],
    ["regs", "Registrations", "n", "vol", "Completed sign-ups (Databricks)."],
    ["acts", "Activations", "n", "vol", "First booking request, ever (Databricks)."],
    ["rides", "First Rides", "n", "vol", "First completed trip, ever (Databricks)."],
    ["regr", "Registration Rate", "pc", "hi", "Registrations ÷ Installs."],
    ["actr", "Activation Rate", "pc", "hi", "Activations ÷ Registrations."],
    ["conv", "Install to Activation", "pc", "hi", "Activations ÷ Installs."],
    ["d7", "D7 Retention", "pc", "hi", "Share of each day's sign-ups still active 7 days later (Databricks). Also used by Home and Passenger Acquisition."],
    ["cac", "Blended CAC", "p2", "lo", "Ad spend across every channel ÷ First Rides, organic included."]],
  dem: [["req", "Ride Requests", "n", "vol", "Every ride request (Databricks), all areas."],
    ["uq", "Unique Passengers", "n", "vol", "Distinct passengers who requested, counted per day and added up."],
    ["comp", "Rides Completed", "n", "vol", "Every completed ride (Databricks), all areas."],
    ["ful", "Fulfilment Rate", "pc", "hi", "Rides Completed ÷ Ride Requests."],
    ["bf", "Booking Frequency", "x2", "hi", "Ride Requests ÷ Unique Passengers."],
    ["don", "Drivers Online", "n1", "hi", "Car and moto taxi drivers online, average per day (Supply tab, Metro Manila)."],
    ["hcar", "Mean Hours Online (Car)", "h", "hi", "The day's median hours online per car driver, averaged over the month (Metro Manila)."],
    ["hmoto", "Mean Hours Online (Moto)", "h", "hi", "The day's median hours online per moto taxi driver, averaged over the month (Metro Manila)."]]
};
function tgArea(sc, period) {
  var M = window.XHOME && XHOME.month ? XHOME.month(TYM) : null, isCur = TYM === YM, fut = TYM > YM, d = M ? M[sc] : {};
  var n = { ok: 0, warn: 0, bad: 0, none: 0, set: 0 };
  var cards = TG[sc].map(function (r) {
    var k = r[0], u = r[2], kind = r[3], t = tget(sc, k), ht = has(t) && +t > 0, x = d[k], vol = kind === "vol", v = vol ? (x ? x.v : null) : x;
    var st = "none", lab = "No target", foot = "", bar = "";
    if (ht) {
      n.set++; t = +t;
      if (fut) { st = "idle"; lab = "Not started"; }
      else if (v == null) { st = "idle"; lab = "No data yet"; }
      else if (vol) {
        var pr = isCur ? (x.proj != null ? x.proj : v) : v, q = pr / t;
        st = q >= 1 ? "ok" : q >= .9 ? "warn" : "bad"; lab = isCur ? (q >= 1 ? "On pace" : q >= .9 ? "Slightly behind" : "Behind") : (q >= 1 ? "Hit" : "Missed");
        var need = isCur && M.rest ? Math.max(0, t - v) / M.rest : 0;
        foot = isCur ? "Month-end forecast <b>" + fm(u, pr) + "</b> (" + Math.round(q * 100) + "%)" + (need && q < 1 ? " · needs " + fm(u, need) + " a day" : "") : Math.round(v / t * 100) + "% of the target";
      } else {
        var good = kind === "lo" ? v <= t : v >= t, gap = v - t;
        st = good ? "ok" : (kind === "lo" ? v <= t * 1.1 : v >= t * .9) ? "warn" : "bad"; lab = good ? "On target" : kind === "lo" ? "Above target" : "Below target";
        foot = (u === "pc" ? (gap >= 0 ? "+" : "−") + Math.abs(gap).toFixed(2) + " pts" : (gap >= 0 ? "+" : "−") + fm(u, Math.abs(gap))) + " against the target";
      }
      if (st === "ok" || st === "warn" || st === "bad") n[st]++;
    } else { n.none++; if (vol && isCur && x && x.proj != null) foot = "Month-end forecast <b>" + fm(u, x.proj) + "</b>"; }
    if (vol) { var pc = ht && v != null ? Math.min(100, v / t * 100) : 0; bar = "<div class='tg-bar'><i class='" + st + "' style='width:" + pc + "%'></i>" + (isCur && ht ? "<u style='left:" + (M ? M.days / M.dim * 100 : 0) + "%' title='Where an even pace would be today'></u>" : "") + "</div>"; }
    var tt = ht ? (vol ? fm(u, t) : (kind === "lo" ? "≤ " : "≥ ") + fm(u, t)) : "Set target";
    return "<div class='tg-c " + st + "'><div class='tg-h'><span class='tip' data-tip='" + esc(r[4]) + "'>" + r[1] + "</span><span class='tg-s " + st + "'>" + lab + "</span></div>" +
      "<div class='tg-v'><b>" + (fut ? "—" : fm(u, v)) + "</b><span class='tg-t'>" + (vol ? "of " : "target ") + teHtml(sc, k, u, tt) + "</span></div>" + bar + "<div class='tg-f'>" + (foot || (fut ? "Set it ahead of time." : "&nbsp;")) + "</div></div>";
  }).join("");
  var sum = !M ? "<p class='mnote'>Loading this month's numbers…</p>" : "<div class='tg-sum'><span><b>" + n.ok + "</b> on track</span><span class='w'><b>" + n.warn + "</b> close</span><span class='b'><b>" + n.bad + "</b> off track</span><span class='m'><b>" + n.none + "</b> without a target</span>" +
    "<small>" + (fut ? "Upcoming month" : M.days + " of " + M.dim + " days have data") + " · " + period + "</small></div>";
  return "<div class='card tp-card'><h2>" + (sc === "acq" ? "Passenger Acquisition" : "Request Fulfilment") + "<span class='mu'>" + (sc === "acq" ? "all users, all channels" : "all areas") + " · hover a target and press the pencil to change it</span></h2>" + sum + "<div class='tg-g'>" + cards + "</div>" +
    "<p class='note'>Totals are judged on their month-end forecast (same weekday average for the days left); rates and averages on the month so far. Green is on track, amber within 10%, red further off.</p></div>";
}

/* Ad channel page */
var SEP = " \u00a0·\u00a0 ";
function stamp(ms) { return new Date(ms).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}).replace(/[\s\u202f]+(AM|PM)/i, "$1"); }
function dayLab(s) { return s ? new Date(pd(s)).toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric", timeZone:"UTC"}) : "—"; }
function maxDay(l) { var m = ""; l.forEach(function (r) { if (r.d > m) m = r.d; }); return m; }
function afText(ch) { if (!afCan(ch) || !S.adsUrl) return ""; var s = sy(ch + "_af"); return s.err ? SEP + "AppsFlyer: " + s.err : s.at ? SEP + "AppsFlyer: " + dayLab(s.last || maxDay(AFROWS.filter(function (r) { return r.c === ch; }))) : ""; }
function syText(ch) { return syBase(ch) + afText(ch); }
function syBase(ch) {
  ch = ch || "meta"; var st = sy(ch);
  if (!S.adsUrl) return "Not connected. Add the Ads web app URL (Ads.gs) in Integrations to pull the Ads sheet.";
  if (st.err) return st.err;
  return st.at ? "Last refresh: " + stamp(st.at) + SEP + "Latest available data: " + dayLab(st.last || maxDay(rows.filter(function (r) { return r.c === ch; }))) : "Connected. Press Refresh to load data.";
}
function afckHtml() {
  var sel = afSel();
  return "<div class='dd ck' id='fAfc'><button type='button' class='ddb'><span id='afcl'>" + afckLabel(sel) + "</span><i>▾</i></button><div class='ddl'>" +
    AFCH.map(function (c) { return "<label class='ckr'><input type='checkbox' data-afc='" + c + "'" + (sel.indexOf(c) > -1 ? " checked" : "") + "> " + NAME[c] + "</label>"; }).join("") +
    "<small class='ckn'>More channels appear here once they have an AppsFlyer tab.</small></div></div>";
}
function afckLabel(sel) { return sel.length === AFCH.length ? "All channels (" + sel.length + ")" : sel.map(function (c) { return NAME[c]; }).join(", "); }
function chan(id) {
  if (tab !== "acct" && tab !== "raw") tab = "acct";
  var afp = id === "appsflyer";
  var h = "<div class='top'><div><h1>" + NAME[id] + "</h1><p class='sub" + (!afp && sy(id).err ? " err" : "") + "' id='sy-" + id + "'>" + (afp ? afAllText() : shCan(id) ? syText(id) : "Not connected yet.") + "</p></div>" + tools(id) + "</div>";
  h += "<div class='tabs'>" + [["acct","Performance"],["raw","Raw"]].map(function (t) { return "<button data-t='" + t[0] + "' class='" + (tab === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; }).join("") + "</div>";
  h += "<div class='filters'><div class='f'><span>Date range</span>" + dd("fRange", RANGES, S.range) + "<div class='dates' id='rc'" + (S.range === "custom" ? "" : " hidden") + "><input type='date' data-f='rs' value='" + (S.rs || "") + "' aria-label='Range start'><input type='date' data-f='re' value='" + (S.re || "") + "' aria-label='Range end'></div></div>";
  h += "<div class='fx' data-only='acct'" + (tab === "acct" ? "" : " hidden") + "><div class='f'><span>Compare to</span>" + dd("fCmp", CMPS, S.cmp) + "<div class='dates' id='cc'" + (S.cmp === "custom" ? "" : " hidden") + "><input type='date' data-f='cs' value='" + (S.cs || "") + "' aria-label='Comparison start'><input type='date' data-f='ce' value='" + (S.ce || "") + "' aria-label='Comparison end'></div></div>";
  h += "</div><div class='f'><span>Area</span>" + dd("fArea", areaOpts(id), areaFor(id)) + "</div>";
  if (afp) h += "<div class='f'><span>Channels</span>" + afckHtml() + "</div>";
  else {
    h += "<div class='f'><span>Objective</span>" + dd("fObj", objOpts(id), objFor(id) ? S.obj : "all") + "</div>";
    h += "<div class='fx' data-only='acct'" + (tab === "acct" ? "" : " hidden") + "><div class='f'><span>Targets</span>" + swBtn("data-vt='1'", S.vt ? "on" : "off") + "</div><div class='f'><span>AppsFlyer data</span>" + afBtn(id) + "</div></div>";
  }
  h += "</div>";
  h += "<p class='rnote' id='note'></p>";
  h += "<div data-p='acct'" + (tab === "acct" ? "" : " hidden") + "><div id='cards' class='grid g5'></div><div class='charts' id='charts'>" + chartsHtml() + "</div><p class='note'>" + (afp ? "Spend, impressions and clicks come from the chosen channels' own sheets; installs, registrations, activations (bookings created) and completed rides come from their AppsFlyer tabs. " : "Reach is added up across days, so frequency is an estimate on ranges longer than one day. ") + "Area: All areas is the channel's total. Pampanga, Bataan and Boracay come from the Regions tabs, and Metro Manila is the total minus those regions. An area set straight in the main tab (custom targeting) is its own choice, never Metro Manila: World counts in All areas, any other name only shows when picked. Greyed choices have no data in the sheet yet." + (id === "tiktok" ? " TikTok totals combine app and SKAN: the Android figure is app events and the iOS figure is SKAN." : "") + "</p></div>";
  h += "<div data-p='raw'" + (tab === "raw" ? "" : " hidden") + "><div class='card' id='raw'></div></div>";
  h += "<p class='note chnote'>AppsFlyer uses classic attribution.</p>";
  return h;
}
/* Tabs only swap panes, so nothing re-renders or replays when switching */
var dirty = {}, STILL = 0;
function setTab(t) {
  tab = t;
  on("[data-t]", function (x) { x.classList.toggle("on", x.dataset.t === t); });
  on("[data-p]", function (p) { p.hidden = p.dataset.p !== t; });
  on("[data-only]", function (f) { f.hidden = f.dataset.only !== t; });
  note(); paintTab();
}
function note() {
  var n = $("#note"); if (!n || route.indexOf("ch-") !== 0) return;
  var R = rng(chList()), C = tab === "acct" ? cmpRng(R[0], R[1]) : null;
  n.textContent = fr(R[0], R[1]) + (C ? " vs " + fr(C[0], C[1]) : "");
  var cc = route.slice(3), ao = S.afc[cc] || {};
  if (afCan(cc) && Object.keys(ao).some(function (k) { return ao[k]; }) && !AFROWS.some(function (r) { return r.c === cc; })) n.textContent += " · No AppsFlyer rows yet. Press Refresh.";
  if (S.area !== "all" && areaFor(cc) === "all") n.textContent += " · No " + areaLab(S.area) + " data here, showing All areas.";
  if (cc === "pokkt") n.textContent += fxRate() ? " · Pokkt is in USD, shown in pesos at ₱" + fxRate().toFixed(2) + " per $1." : " · USD to PHP rate unavailable. Press Refresh, or check the FX tab in the sheet.";
}
function paint() { if (route.indexOf("ch-") !== 0) return; dirty = {acct: 1, raw: 1}; note(); paintTab(); }
function paintTab() {
  if (route.indexOf("ch-") !== 0 || !dirty[tab]) return;
  dirty[tab] = 0;
  if (tab === "raw") { drawRaw(); return; }
  if (tab !== "acct") return;
  var list = chList(), R = rng(list), g = gran(R[0], R[1]), C = cmpRng(R[0], R[1]);
  var cur = series(list, R[0], R[1], g), cp = C ? series(list, C[0], C[1], g) : null, c = $("#cards");
  c.classList.toggle("cmp", !!cp); c.classList.toggle("vt", !!S.vt && CHN() !== "appsflyer"); c.classList.toggle("still", !!STILL);
  c.innerHTML = cardsHtml(total(cur.aggs), cp ? total(cp.aggs) : null);
  if (!reduce && !STILL) c.querySelectorAll(".kpi b").forEach(function (b) { countUp(b.querySelector(".n") || b); });
  drawAllCharts();
}
/* Raw tab: one row per day inside the selected date range (areas and objectives that pass the filters are added together).
   Click a header to sort. */
var RC = [["d","Day"],["spend","Amount spent"],["impressions","Impressions"],["reach","Reach"],["clicks","Link clicks"],["installs","App installs"],["regs","Registrations"],["acts","Activations"],["value","Activation value"]];
var RCA = [["d","Day"],["spend","Amount spent"],["impressions","Impressions"],["clicks","Link clicks"],["installs","Installs"],["regs","Registrations"],["acts","Bookings created"],["afs","Completed rides"],["value","Revenue"]];
var RCP = [["d","Day"],["clicks","Clicks"],["installs","Installs"],["rsucc","Registrations"],["poU","PO per conversion"],["spend","Spend"]];
function byDay(list) {
  var m = {};
  list.forEach(function (r) {
    var o = m[r.d] || (m[r.d] = {d: r.d});
    for (var k in r) { var v = r[k]; if (typeof v !== "number" || k === "sh") continue; if (k === "poU") { if (v) o.poU = v; } else o[k] = (o[k] || 0) + v; }
  });
  return Object.keys(m).map(function (k) { return m[k]; });
}
function drawRaw() {
  var id = CHN(), pkk = id === "pokkt", afp = id === "appsflyer", cols = pkk ? RCP : afp ? RCA : RC;
  function rc(r, k, u, t) { return id === "tiktok" && SPL[k] ? t + " " + splHtml(r, k, u) : t; }
  function cell(r, k) {
    if (k === "d") return r.d;
    if (k === "spend") return pkk ? fm("p2", r.spend || 0) : P(r.spend || 0);
    if (k === "poU") return fm("p2", (r.poU || 0) * fxRate());
    if (k === "value") return rc(r, "value", "p0", has(r.value) ? P(r.value) : "—");
    return rc(r, k, "n", N(r[k] || 0));
  }
  var list = afp ? afList() : chRows(id), R = rng(list), a = fd(R[0]), b = fd(R[1]);
  var ls = byDay(list.filter(function (r) { return r.d >= a && r.d <= b; })).sort(function (x, y) {
    var p = x[sk], q = y[sk]; if (sk !== "d") { p = p || 0; q = q || 0; } return (p < q ? -1 : p > q ? 1 : 0) * sd;
  });
  $("#raw").innerHTML = "<h2>Raw data<span class='mu'>" + ls.length + " days in range</span></h2>" + (ls.length ? "<div class='wrap rw'><table><tr>" + cols.map(function (c) { return "<th><button type='button' class='sort' data-sk='" + c[0] + "'>" + c[1] + (sk === c[0] ? (sd < 0 ? " ▼" : " ▲") : "") + "</button></th>"; }).join("") + "</tr>" + ls.map(function (r) {
    return "<tr>" + cols.map(function (c) { return "<td>" + cell(r, c[0]) + "</td>"; }).join("") + "</tr>";
  }).join("") + "</table></div>" : "<div class='empty'>No data in this range. " + (shCan(id) || afp ? "Change the date range or filters, or press Refresh." : "This channel is not connected yet.") + "</div>");
  on("[data-sk]", function (x) { x.onclick = function () { var k = x.dataset.sk; if (sk === k) sd = -sd; else { sk = k; sd = k === "d" ? 1 : -1; } drawRaw(); }; });
}

/* ---------- Settings: accounts (Code.gs account_ actions) ---------- */
var USERS = null, USERR = "", AREAS3 = [["cal", "Content Calendar"], ["ads", "Ad Structure"], ["assets", "Asset Requests"]];
function acPost(body) {
  body.token = XPM.token();
  return fetch(XPM.url(), { method: "POST", body: JSON.stringify(body) }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Code.gs as a new version first" : (j && j.error) || "The script returned an error");
    return j;
  });
}
function accChip(v) { return "<span class='acc " + (v === "edit" ? "ed" : "vw") + "'>" + (v === "edit" ? "Edit" : "View") + "</span>"; }
function usersHTML() {
  if (USERR) return "<p class='dx-err' style='margin:0'>" + esc(USERR) + "</p>";
  if (!USERS) return "<p class='note' style='margin:0'>Loading users…</p>";
  if (!USERS.length) return "<div class='empty' style='padding:18px'>No users yet. Add your colleagues so they can sign in with their own username and password.</div>";
  return "<div class='wrap'><table class='ut'><tr><th>User</th>" + AREAS3.map(function (a) { return "<th>" + a[1] + "</th>"; }).join("") + "<th></th></tr>" + USERS.map(function (u) {
    return "<tr><td><b>" + esc(u.name || u.u) + "</b><small>" + esc(u.u) + "</small></td>" + AREAS3.map(function (a) { return "<td>" + accChip(u[a[0]]) + "</td>"; }).join("") +
      "<td class='n'><button type='button' class='btn' data-ue='" + esc(u.u) + "'>Edit</button></td></tr>";
  }).join("") + "</table></div>";
}
function loadUsers() {
  USERR = ""; return acPost({ action: "user_list" }).then(function (j) { USERS = j.users || []; if (j.app) XPM.setApp(j.app); }).catch(function (e) { USERR = "Couldn't load users (" + e.message + ")."; })
    .then(function () { var b = $("#usr"); if (b) { b.innerHTML = usersHTML(); wireUsers(); } });
}
function wireUsers() { on("[data-ue]", function (b) { b.onclick = function () { var u = (USERS || []).filter(function (x) { return x.u === b.dataset.ue; })[0]; if (u) userForm(u); }; }); }
/* add or edit a user: username (fixed once made), name, password (required for a new user, optional to reset), Edit / View per tool */
function userForm(u) {
  var isNew = !u, v = u || { u: "", name: "", cal: "view", ads: "view", assets: "view" }, md = $("#modal");
  md.innerHTML = "<div class='modal' id='uw'><form id='uf' autocomplete='off'><h2>" + (isNew ? "Add user" : "Edit " + esc(v.name || v.u)) + "</h2>" +
    "<div class='two'><label>Username<input type='text' id='uu' value='" + esc(v.u) + "'" + (isNew ? "" : " disabled") + " autocapitalize='off' spellcheck='false' placeholder='e.g. maria.santos'></label>" +
    "<label>Name<input type='text' id='un' value='" + esc(v.name) + "' placeholder='Shown in the menu'></label></div>" +
    "<label>" + (isNew ? "Password" : "New password <span class='note' style='font-weight:500'>(leave blank to keep the current one)</span>") + "<span class='pw'><input type='password' id='upw' autocomplete='new-password' placeholder='At least 8 characters'><button type='button' id='ups'>Show</button></span></label>" +
    "<fieldset class='ua'><legend>Access</legend>" + AREAS3.map(function (a) {
      return "<div class='uar'><span>" + a[1] + "</span><div class='seg' role='radiogroup'>" + [["view", "View"], ["edit", "Edit"]].map(function (o) { return "<button type='button' data-ua='" + a[0] + "' data-v='" + o[0] + "' class='" + (v[a[0]] === o[0] ? "on" : "") + "' role='radio' aria-checked='" + (v[a[0]] === o[0]) + "'>" + o[1] + "</button>"; }).join("") + "</div></div>";
    }).join("") + "<p class='note' style='margin:2px 0 0'>View can look but not change anything. Data pages and ad channels are open to everyone; CSV import follows the switch in Settings.</p></fieldset>" +
    "<p class='dx-err' id='ue' style='margin:0;min-height:1em'></p>" +
    "<div class='btns'><button class='btn pri' type='submit'>" + (isNew ? "Add user" : "Save") + "</button><button class='btn' type='button' id='ux'>Cancel</button>" + (isNew ? "" : "<button class='btn dang' type='button' id='ud' style='margin-left:auto'>Delete user</button>") + "</div></form></div>";
  var acc = { cal: v.cal, ads: v.ads, assets: v.assets };
  function close() { md.innerHTML = ""; }
  $("#ux").onclick = close; $("#uw").onclick = function (e) { if (e.target.id === "uw") close(); };
  $("#ups").onclick = function () { var t = $("#upw"), sh = t.type === "password"; t.type = sh ? "text" : "password"; this.textContent = sh ? "Hide" : "Show"; };
  md.querySelectorAll("[data-ua]").forEach(function (b) { b.onclick = function () { acc[b.dataset.ua] = b.dataset.v; md.querySelectorAll("[data-ua='" + b.dataset.ua + "']").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); }; });
  if ($("#ud")) $("#ud").onclick = function () {
    if (!confirm("Delete " + (v.name || v.u) + "? They won't be able to sign in any more. This can't be undone.")) return;
    var b = this; b.disabled = true; b.textContent = "Deleting…";
    acPost({ action: "user_delete", u: v.u }).then(function () { USERS = USERS.filter(function (x) { return x.u !== v.u; }); close(); var el = $("#usr"); if (el) { el.innerHTML = usersHTML(); wireUsers(); } })
      .catch(function (e) { $("#ue").textContent = e.message; b.disabled = false; b.textContent = "Delete user"; });
  };
  $("#uf").onsubmit = function (e) {
    e.preventDefault();
    var x = { u: $("#uu").value.trim(), name: $("#un").value.trim(), password: $("#upw").value, cal: acc.cal, ads: acc.ads, assets: acc.assets }, er = $("#ue");
    if (!/^[a-z0-9._-]{3,40}$/i.test(x.u)) { er.textContent = "Usernames are 3 to 40 letters, numbers, dots, dashes or underscores."; return; }
    if ((isNew || x.password) && x.password.length < 8) { er.textContent = "Passwords need at least 8 characters."; return; }
    if (!x.password) delete x.password;
    var b = this.querySelector("[type=submit]"); b.disabled = true; b.textContent = "Saving…"; er.textContent = "";
    acPost({ action: "user_save", user: x, isNew: isNew }).then(function (j) {
      USERS = (USERS || []).filter(function (y) { return y.u.toLowerCase() !== j.user.u.toLowerCase(); }).concat([j.user]).sort(function (a, c) { return a.u.localeCompare(c.u); });
      close(); var el = $("#usr"); if (el) { el.innerHTML = usersHTML(); wireUsers(); }
    }).catch(function (e2) { er.textContent = e2.message; b.disabled = false; b.textContent = isNew ? "Add user" : "Save"; });
  };
  (isNew ? $("#uu") : $("#un")).focus();
}
/* a person's own password (not the admin, whose password lives in the scripts) */
function pwCard() {
  var m = XPM.me() || {};
  return "<div class='card'><h2>Your account<span class='mu'>" + esc(m.u || "") + "</span></h2><div class='uacc'>" + AREAS3.map(function (a) { return "<span>" + a[1] + " " + accChip(m[a[0]]) + "</span>"; }).join("") + "</div>" +
    "<form id='pwf' class='pwf' autocomplete='on'><input type='text' name='username' value='" + esc(m.u || "") + "' autocomplete='username' hidden>" +
    "<label>Current password<input type='password' id='pw0' autocomplete='current-password'></label><label>New password<input type='password' id='pw1' autocomplete='new-password' placeholder='At least 8 characters'></label><label>Repeat new password<input type='password' id='pw2' autocomplete='new-password'></label>" +
    "<div class='btns'><button class='btn pri' type='submit'>Change password</button><span class='note' id='pwm'></span></div></form></div>";
}
function wirePw() {
  var f = $("#pwf"); if (!f) return;
  f.onsubmit = function (e) {
    e.preventDefault();
    var o = $("#pw0").value, n = $("#pw1").value, n2 = $("#pw2").value, m = $("#pwm"), b = f.querySelector("[type=submit]");
    m.style.color = "var(--red)";
    if (n.length < 8) { m.textContent = "Use at least 8 characters."; return; }
    if (n !== n2) { m.textContent = "The new passwords don't match."; return; }
    b.disabled = true; b.textContent = "Saving…"; m.textContent = "";
    acPost({ action: "password_change", old: o, password: n }).then(function () {
      var u = (XPM.me() || {}).u || ""; XPM.setToken(u.toLowerCase() + ":" + n); /* this device stays signed in with the new password */
      f.reset(); m.style.color = "var(--good)"; m.textContent = "Password changed. Use it next time you sign in.";
    }).catch(function (e2) { m.textContent = e2.message; }).then(function () { b.disabled = false; b.textContent = "Change password"; });
  };
}
function importCard() {
  var lockd = XPM.app().importLock;
  return "<div class='card'><h2>Data imports</h2><div class='sel'><span>Let users import CSV files<span class='note' style='display:block'>Off locks Import CSV on Passenger Acquisition, Request Fulfilment, Demand Heatmap and the ad channels to the admin.</span></span>" + swBtn("data-ilock='1'", lockd ? "off" : "on") + "</div></div>";
}

/* Settings > Calendar and Asset Requests: when an asset is due, and when posts get a request automatically */
function syncCard() {
  var a = XPM.app() || {}, lead = a.assetLead == null ? 2 : a.assetLead, q = a.autoReq || { mode: "off", days: 7, cals: ["pax", "dax", "com"] }, cals = q.cals || [];
  var mode = function (v, t, d) { return "<label class='sy-m'><input type='radio' name='sy-mode' value='" + v + "'" + (q.mode === v ? " checked" : "") + "><span><b>" + t + "</b><small>" + d + "</small></span></label>"; };
  return "<div class='card'><h2>Calendar and Asset Requests<span class='mu'>both pages keep one status per post</span></h2>" +
    "<div class='sel'><span>Asset due before posting<span class='note' style='display:block'>The asset request is due this many days before the post goes out. Calendar chips turn amber 2 days before it's due, and red once it's missed.</span></span>" +
      "<span class='sy-n'><input type='number' id='sy-lead' min='0' max='30' step='1' value='" + lead + "' aria-label='Days before posting'> days</span></div>" +
    "<div class='sy-blk'><b>Request assets automatically</b><div class='sy-ms'>" + mode("off", "Off", "Request assets yourself, from a post or a whole month.") +
      mode("save", "When a post is saved", "Every new post that needs an asset gets a request straight away.") +
      mode("before", "Some days before posting", "The request is created <input type='number' id='sy-days' min='1' max='90' step='1' value='" + (q.days || 7) + "' aria-label='Days before posting'> days before the posting date, so the design board only holds work that's coming up.") + "</div>" +
      "<div class='sy-cals'><span class='note'>For these calendars:</span>" + [["pax", "PAX"], ["dax", "DAX"], ["com", "COM"]].map(function (c) { return "<label class='sy-c'><input type='checkbox' name='sy-cal' value='" + c[0] + "'" + (cals.indexOf(c[0]) > -1 ? " checked" : "") + "> " + c[1] + " Calendar</label>"; }).join("") + "</div></div>" +
    "<p class='note'>The Asset Requests script checks the calendar every 15 minutes once installSyncTrigger has been run in it, and whenever either page opens.</p>" +
    "<div class='btns'><button type='button' class='btn pri' id='sy-save'>Save</button><button type='button' class='btn' id='sy-now'>Sync now</button><span class='note' id='sy-msg' aria-live='polite'></span></div></div>";
}
/* Settings */
function settings() {
  var adm = XPM.admin();
  var h = "<div class='top'><div><h1>Settings</h1><p class='sub'>" + (adm ? "Users and app-wide switches are saved in the Google Sheet; appearance is saved in this browser." : "Appearance is saved in this browser.") + "</p></div><div class='btns'><button class='btn pri' data-a='syncall'>Sync all</button></div></div>";
  if (adm) h += "<div class='card'><h2>Users<span class='mu'>colleagues who sign in with their own password</span></h2><div id='usr'>" + usersHTML() + "</div><div class='btns' style='margin-top:12px'><button class='btn pri' type='button' id='uadd'>Add user</button></div></div>" + importCard() + syncCard();
  else h += pwCard();
  h += "<div class='card'><h2>Appearance</h2><div class='tabs' style='margin:0'>" + [["system","System"],["light","Light"],["dark","Dark"]].map(function (t) { return "<button data-th='" + t[0] + "' class='" + (theme === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; }).join("") + "</div><div class='sel' style='margin-top:14px'><span>Dark map in Demand Heatmap<span class='note' style='display:block'>Keeps the heatmap map dark in any theme. Off follows the theme above.</span></span>" + swBtn("data-dm='1'", S.darkMap === false ? "off" : "on") + "</div></div>";
  return h;
}
function lamp(c, t) { return "<span class='lamp " + c + "'><i></i>" + t + "</span>"; }
function afAllText() {
  if (!S.adsUrl) return "Not connected. Add the Ads web app URL above.";
  return ["google", "meta"].map(function (c) { var q = sy(c + "_af"); return NAME[c] + ": " + (q.err ? q.err : q.at ? q.n + " days, synced " + new Date(q.at).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}) : "not synced yet"); }).join(" · ");
}
function afSy() { var a = $("#sy-appsflyer"); if (a) { a.textContent = afAllText(); var c = a.closest(".sync"); if (c) c.classList.toggle("err", !!(sy("google_af").err || sy("meta_af").err)); } }
/* Integrations: Data Freshness (drawn by home.js into #hm), then the connections (admin) */
function inIco(d, sz) { return "<svg width='" + (sz || 18) + "' height='" + (sz || 18) + "' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + d + "</svg>"; }
var INI = {
  sync: "<path d='M21 12a9 9 0 0 1-15.5 6.2L3 16'/><path d='M3 21v-5h5'/><path d='M3 12a9 9 0 0 1 15.5-6.2L21 8'/><path d='M21 3v5h-5'/>",
  link: "<path d='M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7'/><path d='M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'/>",
  sheet: "<rect x='4' y='3' width='16' height='18' rx='2'/><path d='M4 9h16M4 15h16M10 9v12'/>",
  coin: "<circle cx='12' cy='12' r='9'/><path d='M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6.5v11'/>",
  code: "<path d='m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14'/>",
  ext: "<path d='M14 4h6v6M20 4l-9 9'/><path d='M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5'/>",
  report: "<path d='M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z'/><path d='M14 3v6h6M8 17v-3M12 17v-6M16 17v-2'/>"
};
function inSec(id, ico, title, tools, body, cls) {
  return "<section class='hm-sec in-sec" + (cls ? " " + cls : "") + "' id='" + id + "'><div class='hm-sh'><h2><span class='hm-si'>" + inIco(ico) + "</span><span>" + title + "</span></h2>" + (tools ? "<div class='hm-ra'>" + tools + "</div>" : "") + "</div>" + body + "</section>";
}
function integrations() {
  var h = "<div id='hm' class='hm'></div>";
  if (!XPM.admin()) return h + "<p class='note in-adm'>Connection settings are managed by the admin.</p>";
  var brand = function (k) { return XPM.svg ? XPM.svg(k, 30) : ""; };
  /* 1. sources you can sync */
  var src = [["google", "Google Ads", 1], ["meta", "Meta Ads", 0], ["tiktok", "TikTok Ads", 0], ["pokkt", "Pokkt", 0]].map(function (c) {
    return "<div class='in-t sync" + (sy(c[0]).err ? " err" : "") + "'><div class='in-th'>" + brand(c[0]) + "<b>" + c[1] + "</b><span class='in-md " + (c[2] ? "auto" : "man") + "'>" + (c[2] ? "Automatic" : "Manual") + "</span></div>" +
      "<p class='in-st' id='sy-" + c[0] + "'>" + esc(syText(c[0])) + "</p><button type='button' class='btn in-sb' data-a='sync' data-ch='" + c[0] + "'>" + inIco(INI.sync, 15) + "Sync now</button></div>";
  }).join("");
  src += "<div class='in-t sync" + (sy("google_af").err || sy("meta_af").err ? " err" : "") + "'><div class='in-th'>" + brand("appsflyer") + "<b>AppsFlyer</b><span class='in-md man'>Manual</span></div>" +
    "<p class='in-st' id='sy-appsflyer'>" + esc(afAllText()) + "</p><button type='button' class='btn in-sb' data-a='sync' data-ch='appsflyer'>" + inIco(INI.sync, 15) + "Sync now</button></div>";
  src += CH.filter(function (c) { return !shCan(c[0]); }).map(function (c) {
    return "<div class='in-t off'><div class='in-th'>" + brand(c[0]) + "<b>" + c[1] + "</b><span class='in-md'>Not connected</span></div><p class='in-st'>No sheet or API set up yet.</p></div>";
  }).join("");
  var auto = S.autoSync !== false;
  h += inSec("in-src", INI.sync, "Sources", "<span class='in-lb'>Sync when the app opens</span>" + swBtn("data-auto='1'", auto ? "on" : "off") + "<button type='button' class='btn pri' data-a='syncall'>" + inIco(INI.sync, 15) + "Sync all</button>", "<div class='in-g'>" + src + "</div>");
  /* 2. connections: one web app per sheet, plus the report sheet */
  var rows = [["metaUrl", "Main web app", "Code.gs", "Calendar, events, heatmap and Amplitude data requests."], ["adsUrl", "Ads web app", "Ads.gs", "Ad channels and their AppsFlyer tabs."], ["assetUrl", "Asset Requests web app", "AssetRequests.gs", "Active and archived asset requests."]].map(function (r) {
    var v = S[r[0]] || "";
    return "<div class='in-r'><div class='in-rl'><b>" + r[1] + "<code>" + r[2] + "</code></b><small>" + r[3] + "</small></div>" +
      "<div class='in-rf'><span class='in-dot" + (v ? " set" : "") + "' title='" + (v ? "Set" : "Not set") + "'></span><input type='text' data-s='" + r[0] + "' value='" + esc(v) + "' placeholder='https://script.google.com/macros/s/.../exec' autocomplete='off' aria-label='" + r[1] + " URL'></div></div>";
  }).join("");
  var rs = XPM.app().reportSheet;
  rows += "<div class='in-r'><div class='in-rl'><b>Daily Performance Report<code>Sheet</code></b><small>Request Fulfilment, Supply and Home read it. Updated every 07:00 by another account; Code.gs only needs view access.</small></div>" +
    "<div class='in-rf'><span class='in-dot" + (rs ? " set" : "") + "'></span><input type='text' id='dpr-in' placeholder='Paste the Google Sheets link' value='" + esc(rs ? "https://docs.google.com/spreadsheets/d/" + rs + "/edit" : "") + "' aria-label='Daily Performance Report link'><button class='btn pri' type='button' id='dpr-sv'>Save</button>" +
    (rs ? "<a class='btn in-ic' target='_blank' rel='noopener' title='Open Sheet' aria-label='Open Sheet' href='https://docs.google.com/spreadsheets/d/" + esc(rs) + "/edit'>" + inIco(INI.ext, 16) + "</a>" : "") + "</div><p class='note in-msg' id='dpr-st'></p></div>";
  h += inSec("in-con", INI.link, "Connections", "<span class='hm-tag'>One web app per sheet</span>", "<div class='card in-rows'>" + rows + "</div>");
  /* 3. the sheets themselves | currency and APIs */
  var sheets = [["Data Backend", "Calendar, events, heatmap and Amplitude requests.", "https://docs.google.com/spreadsheets/d/1i6OFzP9b07wlZ4hY-e7AvkS8XM4WeY7h_Sv_YBBz3jo/edit?usp=sharing"],
    ["Asset Requests", "Active and archived requests.", arSheet()],
    ["Ads", "Meta, Google, TikTok, Pokkt and their AppsFlyer and Regions tabs.", "https://docs.google.com/spreadsheets/d/1yDX6qUPdn1uYujFMRUOOKVx1qi4Z4Q6dlh47r6QiCRk/edit"]].map(function (x) {
    return "<a class='in-l' href='" + x[2] + "' target='_blank' rel='noopener'><span class='in-li'>" + inIco(INI.sheet, 18) + "</span><span class='in-lt'><b>" + x[0] + "</b><small>" + x[1] + "</small></span><span class='in-lo'>Open Sheet" + inIco(INI.ext, 14) + "</span></a>";
  }).join("");
  h += "<div class='hm-pair in-pair'>" + inSec("in-sh", INI.sheet, "Google Sheets", "", "<div class='card in-ls'>" + sheets + "</div>") +
    inSec("in-fx", INI.coin, "Currency &amp; APIs", "", "<div class='card in-c'><div class='in-cr'><span class='in-li'>" + inIco(INI.coin, 18) + "</span><span class='in-lt'><b>Pokkt currency</b><small id='fxn'>" + esc(fxText()) + "</small></span></div>" +
      "<div class='in-cr dim'><span class='in-li'>" + inIco(INI.code, 18) + "</span><span class='in-lt'><b>Direct APIs</b><small>AppsFlyer Pull API and others. Coming soon.</small></span><span class='in-md'>Soon</span></div></div>") + "</div>";
  return h;
}

/* the Asset Requests sheet: the link its script last reported (cached by the Asset Requests page), else the known sheet */
function arSheet() { try { var d = JSON.parse(localStorage.getItem("xpm_ar_rows")) || {}; if (d.sheetUrl) return String(d.sheetUrl).replace(/'/g, "%27"); } catch (e) {} return "https://docs.google.com/spreadsheets/d/1WhVB-xavWWd6nNBX5xrbtL4yPoZcrE6IIKIKWprCmNw/edit"; }

/* ---------- render ---------- */
/* ---------- CSV import into the Ads sheet (Ads.gs doPost) ----------
   Meta Ads "Campaign Performance" export → Meta AC / Meta AW, or their Regions tabs.
   AppsFlyer "my_dashboards_export…" → Meta AC AF / Meta AW AF / Google AF (and Regions).
   Nothing is written until the person has picked the objective and where the rows go, reviewed which dates get replaced, and confirmed.
   Dates in the file replace that tab's rows for the same dates and Area; the tab is rewritten newest date first. */
var IMP = null;
function parseCSVText(t) {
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
function impDay(v) {
  v = String(v || "").trim(); var m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return m[3] + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2);
  return "";
}
var IMPF = {
  main: [["day", [/^day$/, /^date$/, /reporting starts/]], ["spend", [/amount spent/, /spen[dt]/]], ["impressions", [/impression/]], ["reach", [/^reach$/]], ["clicks", [/link clicks/, /click/]],
    ["installs", [/app install/, /install/]], ["registrations", [/registration/]], ["purchases", [/^purchases$/]], ["purchasesValue", [/conversion value/, /purchase.*value/]]],
  af: [["day", [/^date$/, /^day$/]], ["installs", [/^installs/]], ["registrations", [/signup_completed/, /sign.?up|registr/]], ["requests", [/booking_created/, /ride_requested/]],
    ["rides", [/ride_completed/]], ["revenue", [/revenue/]], ["attributions", [/attribution/]]],
  /* TikTok Ads daily report: "app" = Android, "SKAN" = iOS */
  tiktok: [["day", [/^by day$/, /^day$/, /^date$/]], ["spend", [/^spend$/, /^cost$/]], ["impressions", [/^impressions$/]], ["reach", [/^reach$/]], ["clicks", [/^clicks/]],
    ["installsApp", [/^app installs$/]], ["installsSkan", [/^app installs \(skan\)$/]], ["registrationsApp", [/^registrations \(app\)$/]], ["registrationsSkan", [/^registrations \(skan\)$/]],
    ["purchasesApp", [/^purchases \(app\)$/]], ["purchasesSkan", [/^purchases \(skan\)$/]], ["purchasesValueApp", [/^purchase value \(app\)$/]], ["purchasesValueSkan", [/^purchase value \(skan\)$/]]]
};
var IMPL = { day: "Date", spend: "Spend", impressions: "Impr.", reach: "Reach", clicks: "Clicks", installs: "Installs", registrations: "Sign-ups", purchases: "Purchases", purchasesValue: "Value",
  requests: "Bookings created", rides: "Rides completed", revenue: "Revenue", attributions: "Attributions",
  installsApp: "Installs (Android)", installsSkan: "Installs (iOS)", registrationsApp: "Sign-ups (Android)", registrationsSkan: "Sign-ups (iOS)",
  purchasesApp: "Purchases (Android)", purchasesSkan: "Purchases (iOS)", purchasesValueApp: "Value (Android)", purchasesValueSkan: "Value (iOS)" };
function parseAdsCsv(text, name) {
  var rows = parseCSVText(text); if (rows.length < 2) throw new Error("The file has no data rows.");
  var h = rows[0].map(function (x) { return String(x).trim().toLowerCase(); }), j = h.join("|");
  var kind = /appsflyer/.test(j) ? "af" : /amount spent/.test(j) ? "main" : /\(skan\)/.test(j) || (/^by day\|/.test(j) && /\|spend\|/.test(j)) ? "tiktok" : "";
  if (!kind) throw new Error("This isn't a Meta Ads export (no \"Amount spent\" column), a TikTok Ads daily report (no \"By Day\" and SKAN columns) or an AppsFlyer export (no \"appsflyer\" columns).");
  var cc = h.indexOf("currency"), cur = {};
  var map = IMPF[kind].map(function (f) { var ix = -1; f[1].some(function (re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) { ix = i; return true; } return false; }); return [f[0], ix]; });
  if (map[0][1] < 0) throw new Error("No Date / Day column was found.");
  var by = {}, dup = 0, bad = 0;
  rows.slice(1).forEach(function (r) {
    if (/^total of/i.test(String(r[0] || "").trim())) return; /* TikTok's summary row */
    if (cc >= 0 && String(r[cc] || "").trim()) cur[String(r[cc]).trim().toUpperCase()] = 1;
    var d = impDay(r[map[0][1]]); if (!d) { bad++; return; }
    if (by[d]) dup++;
    by[d] = map.map(function (m, k) { if (k === 0) return d; var v = m[1] < 0 ? "" : String(r[m[1]] == null ? "" : r[m[1]]).trim().replace(/,/g, ""); return v === "" || !isFinite(+v) ? "" : +v; });
  });
  var dates = Object.keys(by).sort().reverse(); if (!dates.length) throw new Error("No rows with a valid date.");
  return { name: name, kind: kind, fields: map.map(function (m) { return m[0]; }), missing: map.filter(function (m) { return m[1] < 0; }).map(function (m) { return IMPL[m[0]]; }),
    dates: dates, rows: dates.map(function (d) { return by[d]; }), dup: dup, bad: bad, cur: Object.keys(cur), ch: kind === "main" ? "meta" : kind === "tiktok" ? "tiktok" : route === "ch-google" ? "google" : route === "ch-meta" ? "meta" : "", obj: "", where: "", region: "", other: "", custom: "", chk: null, busy: "", err: "" };
}
function impArea() { var I = IMP; return I.where === "region" ? (I.region === "other" ? I.other.trim() : I.region) : I.where === "custom" ? I.custom.trim() : ""; }
function impSrc() { return IMP.kind === "main" ? "meta" : IMP.kind === "tiktok" ? "tiktok" : IMP.ch + "_af"; }
function impReady() { var I = IMP; return I.obj && I.where && (I.kind !== "af" || I.ch) && (I.where === "total" || impArea()); }
function impPost(action) {
  var I = IMP, b = { token: S.metaToken, action: action, src: impSrc(), obj: I.obj, regions: I.where === "region", area: impArea() };
  if (action === "ads_import") { b.dates = I.dates; b.rows = I.rows; }
  return fetch(S.adsUrl, { method: "POST", body: JSON.stringify(b) }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) throw new Error(j && j.error === "Unknown action" ? "Redeploy Ads.gs as a new version so it can import" : (j && j.error) || "The script returned an error");
    return j;
  });
}
function impModal() {
  var md = $("#modal"), I = IMP; if (!I) { md.innerHTML = ""; return; }
  var meta = I.kind !== "af", tt = I.kind === "tiktok", a = I.dates[I.dates.length - 1], z = I.dates[0], go = I.busy; /* meta: a channel's own export (Meta or TikTok), no channel to choose */
  function radio(nm, v, lab, sub) { return "<label class='imr'><input type='radio' name='" + nm + "' value='" + v + "'" + (I[nm] === v ? " checked" : "") + (go ? " disabled" : "") + "><span><b>" + lab + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</span></label>"; }
  var obj = I.obj === "ac" ? "AC" : I.obj === "aw" ? "AW" : "…", chn = tt ? "TikTok" : meta ? "Meta" : I.ch === "google" ? "Google" : I.ch === "meta" ? "Meta" : "…";
  var tabGuess = chn + " " + obj + (meta ? "" : " AF") + (I.where === "region" ? " Regions" : "");
  var prev = I.rows.slice(0, 6).map(function (r) { return "<tr>" + r.map(function (v, k) { return "<td" + (k ? " class='n'" : "") + ">" + (v === "" ? "<span class='dk-mu'>–</span>" : k ? esc(v.toLocaleString("en-US")) : esc(v)) + "</td>"; }).join("") + "</tr>"; }).join("");
  var h = "<div class='modal imw' id='imw'><form id='imf'><h2>Import " + (tt ? "TikTok Ads" : meta ? "Meta Ads" : "AppsFlyer") + " CSV</h2>" +
    "<div class='dx-sum'><div><span>File</span><b>" + esc(I.name) + "</b></div><div><span>Dates</span><b>" + fmtD(a) + " to " + fmtD(z) + " (" + I.dates.length + " day" + (I.dates.length === 1 ? "" : "s") + "), sorted newest first</b></div>" +
    (I.missing.length ? "<div><span>Not in the file</span><b>" + esc(I.missing.join(", ")) + " (left blank)</b></div>" : "") + "</div>" +
    (I.cur && I.cur.length && (I.cur.length > 1 || I.cur[0] !== "PHP") ? "<p class='dx-warn'>The file's currency is " + esc(I.cur.join(", ")) + ", not PHP. Spend is imported as written, so the app will treat it as pesos.</p>" : "") +
    (tt ? "<p class='note' style='margin:0'>TikTok splits results into app (Android) and SKAN (iOS); the app adds them together and keeps both in the tab.</p>" : "") +
    (I.dup ? "<p class='dx-warn'>" + I.dup + " date" + (I.dup === 1 ? " appears" : "s appear") + " more than once in the file; the last row of each is used.</p>" : "") +
    "<div class='wrap'><table class='imt'><tr>" + I.fields.map(function (f, k) { return "<th" + (k ? " class='n'" : "") + ">" + IMPL[f] + "</th>"; }).join("") + "</tr>" + prev + "</table></div>" +
    (I.rows.length > 6 ? "<p class='note' style='margin:2px 0 0'>Newest 6 of " + I.rows.length + " days shown.</p>" : "") +
    (meta ? "" : "<fieldset><legend>Channel</legend>" + radio("ch", "meta", "Meta") + radio("ch", "google", "Google") + "</fieldset>") +
    "<fieldset><legend>Objective</legend>" + radio("obj", "ac", "Acquisition (AC)") + radio("obj", "aw", "Awareness (AW)") + "</fieldset>" +
    "<fieldset><legend>Which area is this file?</legend>" +
    radio("where", "total", "All areas (the total)", "Main tab, Area blank. Metro Manila is worked out as this minus the regions.") +
    radio("where", "region", "One region", "Goes into the Regions tab with the region in Area.") +
    (I.where === "region" ? "<div class='imsub'><select id='imreg'" + (go ? " disabled" : "") + "><option value=''>Choose the region…</option>" + ["Pampanga", "Bataan", "Boracay"].map(function (x) { return "<option" + (I.region === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "<option value='other'" + (I.region === "other" ? " selected" : "") + ">Another region…</option></select>" +
      (I.region === "other" ? "<input type='text' id='imoth' placeholder='Region name' value='" + esc(I.other) + "'>" : "") + "</div>" : "") +
    radio("where", "custom", "A custom-targeting area", "Main tab with its own Area (e.g. World). Not subtracted from anything.") +
    (I.where === "custom" ? "<div class='imsub'><input type='text' id='imcus' placeholder='e.g. World' value='" + esc(I.custom) + "'></div>" : "") + "</fieldset>";
  if (I.chk) {
    var have = {}, n = 0; I.chk.have.forEach(function (d) { have[d] = 1; }); I.dates.forEach(function (d) { if (have[d]) n++; });
    var ar = impArea();
    h += "<div class='imok'><b>Goes into \"" + esc(I.chk.tab) + "\"" + (ar ? ", Area \"" + esc(ar) + "\"" : ", Area blank (total)") + ".</b> " + (I.chk.exists ? "" : "That tab doesn't exist yet and will be created. ") +
      (n ? "<b>" + n + " of " + I.dates.length + " dates already have rows" + (ar ? " for " + esc(ar) : "") + "</b> and will be replaced by this file; " + (I.dates.length - n) + " are new." : "None of these dates are there yet, so every row is added.") +
      " Other dates" + (I.where === "total" ? "" : " and areas") + " are left alone. The tab is re-sorted newest date first.</div>";
  }
  if (I.err) h += "<p class='dx-err'>" + esc(I.err) + "</p>";
  var ready = impReady();
  h += "<div class='btns'>" + (I.chk ? "<button class='btn pri' type='submit'" + (go ? " disabled" : "") + ">" + (go === "import" ? "Importing…" : "Confirm: import into " + esc(I.chk.tab)) + "</button>" :
    "<button class='btn pri' type='submit'" + (!ready || go ? " disabled" : "") + " title='" + (ready ? "" : "Choose " + (meta || I.ch ? "" : "the channel, ") + "the objective and the area first") + "'>" + (go === "check" ? "Checking…" : ready ? "Review: " + esc(tabGuess) : "Choose where it goes") + "</button>") +
    "<button class='btn' type='button' id='imx'" + (go ? " disabled" : "") + ">Cancel</button></div></form></div>";
  md.innerHTML = h;
  function close() { if (IMP && IMP.busy) return; IMP = null; md.innerHTML = ""; }
  $("#imx").onclick = close;
  $("#imw").onclick = function (e) { if (e.target.id === "imw") close(); };
  md.querySelectorAll("input[type=radio]").forEach(function (x) { x.onchange = function () { I[x.name] = x.value; I.chk = null; I.err = ""; impModal(); }; });
  if ($("#imreg")) $("#imreg").onchange = function () { I.region = this.value; I.chk = null; impModal(); };
  [["#imoth", "other"], ["#imcus", "custom"]].forEach(function (p) { var el = $(p[0]); if (el) { el.oninput = function () { I[p[1]] = el.value; if (I.chk) { I.chk = null; impModal(); var e2 = $(p[0]); e2.focus(); e2.setSelectionRange(e2.value.length, e2.value.length); } else { var b = $("#imf .btn.pri"); if (b) { b.disabled = !impReady(); b.textContent = impReady() ? "Review" : "Choose where it goes"; } } }; } });
  $("#imf").onsubmit = function (e) {
    e.preventDefault(); if (I.busy || !impReady()) return;
    if (!S.adsUrl) { I.err = NOADS; impModal(); return; }
    I.busy = I.chk ? "import" : "check"; I.err = ""; impModal();
    if (I.busy === "check") impPost("ads_check").then(function (j) { I.chk = j; }).catch(function (x) { I.err = x.message; }).then(function () { I.busy = ""; impModal(); });
    else impPost("ads_import").then(function (j) {
      var ch = IMP.kind === "main" ? "meta" : IMP.kind === "tiktok" ? "tiktok" : IMP.ch;
      IMP = null; md.innerHTML = "";
      var m = "Imported " + j.dates + " day" + (j.dates === 1 ? "" : "s") + " into " + j.tab + (j.area ? " (" + j.area + ")" : "") + ": " + j.newDates + " new, " + j.replacedDates + " replaced. The tab now has " + j.total + " rows, newest first.";
      flash(m);
      return Promise.resolve(j.tab.indexOf(" AF") > -1 ? syncAf(ch) : sync(ch)).then(function () { if (!$("#main .dx-ok")) flash(m); }); /* the refresh redraws the page */
    }).catch(function (x) { I.busy = ""; I.err = "Import failed (" + x.message + "). Nothing was changed if the sheet couldn't be reached."; impModal(); });
  };
}
function fmtD(d) { var a = d.split("-"); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
function flash(t) { var v = $("#main .view"); if (!v) return; var p = document.createElement("p"); p.className = "dx-ok"; p.textContent = t; var top = v.querySelector(".top"); if (top) top.insertAdjacentElement("afterend", p); else v.prepend(p); }
function impPick(file) {
  if (!file) return;
  var rd = new FileReader();
  rd.onload = function () { try { IMP = parseAdsCsv(String(rd.result || ""), file.name); impModal(); } catch (e) { IMP = null; flashErr(file.name + ": " + e.message); } };
  rd.onerror = function () { flashErr("Could not read " + file.name + "."); };
  rd.readAsText(file);
}
function flashErr(t) { flash(t); var p = $("#main .dx-ok"); if (p) p.className = "dx-err"; }

/* Targets opens as a popup over Home (the Targets button, or any #targets link); it's the same view as the old page */
var TPOP = false;
function tpClose() { TPOP = false; var o = $("#tpop"); if (o) o.remove(); document.body.classList.remove("tp-lock"); }
function tpDraw() {
  var o = $("#tpop");
  if (!o) {
    o = document.createElement("div"); o.id = "tpop"; o.className = "tp-ov"; document.body.appendChild(o);
    o.addEventListener("click", function (e) {
      if (e.target === o || e.target.closest(".tp-x")) { tpClose(); return; }
      var m = e.target.closest("[data-tm]"); if (m) { var n = +m.dataset.tm; TYM = n ? ymShift(TYM, n) : YM; tpDraw(); return; }
      var tb = e.target.closest("[data-tpt]"); if (tb) { TPT = tb.dataset.tpt; try { localStorage.setItem("xpm_tp_tab", TPT); } catch (x) {} tpDraw(); return; }
      if (e.target.closest("[data-hcfg]")) { mainForm(); return; }
      var b = e.target.closest("button.tpen"); if (b) { e.preventDefault(); editT(b); }
    });
  }
  var bx = o.querySelector(".tp-box"), st = bx ? bx.scrollTop : 0;
  o.innerHTML = "<div class='tp-box' role='dialog' aria-modal='true' aria-label='Targets'><button type='button' class='btn tp-x' aria-label='Close targets' title='Close (Esc)'><svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' aria-hidden='true'><path d='M6 6l12 12M18 6 6 18'/></svg></button><div class='view'>" + targets() + "</div></div>";
  o.querySelector(".tp-box").scrollTop = st; document.body.classList.add("tp-lock");
  wire();
}
addEventListener("keydown", function (e) { if (e.key === "Escape" && TPOP && !$("#modal .modal")) tpClose(); });
function render() {
  route = (location.hash || "#home").slice(1); if (route === "d-amplitude") { location.replace("demand-heatmap.html"); return; } if (route.indexOf("d-") === 0) route = "home";
  if (route === "freshness") { route = "integrations"; try { history.replaceState(null, "", "#integrations"); } catch (e) {} }
  if (route === "targets") { route = "home"; TPOP = true; try { history.replaceState(null, "", "#home"); } catch (e) {} }
  killCharts(); cdef();
  var v = route.indexOf("ch-") === 0 ? chan(route.slice(3)) : route === "settings" ? settings() : route === "integrations" ? integrations() : route === "targets" ? targets() : home();
  $("#main").innerHTML = "<div class='view'>" + v + "</div>"; nav(); wire(); SIG = dataSig(); /* what's on screen now */
  if (route === "settings") { if (XPM.admin()) { var ua = $("#uadd"); if (ua) ua.onclick = function () { userForm(null); }; wireUsers(); if (!USERS) loadUsers(); } else wirePw(); }
  if ((route === "home" || route === "integrations") && window.XHOME) XHOME.mount($("#hm"), homeCtx(), route === "integrations" ? "fresh" : "home");
  if (TPOP) { if (route === "home") tpDraw(); else tpClose(); }
  paint();
}
function wire() {
  on("[data-a]", function (b) { b.onclick = function () {
    var a = b.dataset.a;
    if (a === "refresh") busy(b, "Refreshing…", function () { var c = b.dataset.ch; return c === "all" ? syncAll() : c === "appsflyer" ? Promise.all(afSel().map(sync)) : sync(c); }); else if (a === "syncall") busy(b, "Syncing…", syncAll);
    else if (a === "csv") csv(); else if (a === "sync") sync(b.dataset.ch || "meta");
  }; });
  var ai = $("#adsimp"); if (ai) ai.onchange = function () { var f = this.files && this.files[0]; this.value = ""; impPick(f); };
  on("[data-t]", function (b) { b.onclick = function () { setTab(b.dataset.t); }; });
  on("[data-th]", function (b) { b.onclick = function () { theme = b.dataset.th; applyTheme(); sv(); render(); }; });
  on("[data-acc]", function (b) { b.onclick = function () { var k = b.dataset.acc; acc[k] = acc[k] ? 0 : 1; sv(); b.className = "chip " + (acc[k] ? "good" : ""); b.textContent = NAME[k] + ": " + (acc[k] ? "ready" : "waiting"); }; });
  on("[data-s]", function (i) { i.oninput = function () { S[i.dataset.s] = i.value.trim(); sv(); var dt = i.parentNode.querySelector(".in-dot"); if (dt) dt.classList.toggle("set", !!S[i.dataset.s]); ["meta", "google", "tiktok", "pokkt"].forEach(setSy); }; });
  on("[data-ilock]", function (b) { b.onclick = function () { /* the switch is "users may import": on = unlocked */
    var lockd = !XPM.app().importLock; b.disabled = true;
    acPost({ action: "settings_save", importLock: lockd }).then(function (j) { XPM.setApp(j.app); swSet(b, lockd ? "off" : "on"); }).catch(function (e) { alert("Couldn't save: " + e.message); }).then(function () { b.disabled = false; });
  }; });
  var sys = $("#sy-save"); if (sys) sys.onclick = function () {
    var m = $("#sy-msg"), md = (document.querySelector("input[name=sy-mode]:checked") || {}).value || "off", cals = [].map.call(document.querySelectorAll("input[name=sy-cal]:checked"), function (x) { return x.value; });
    var lead = Math.round(+$("#sy-lead").value), days = Math.round(+$("#sy-days").value);
    if (!(lead >= 0 && lead <= 30)) { m.textContent = "Asset due: 0 to 30 days."; m.style.color = "var(--red)"; return; }
    if (md === "before" && !(days >= 1 && days <= 90)) { m.textContent = "Days before posting: 1 to 90."; m.style.color = "var(--red)"; return; }
    if (md !== "off" && !cals.length) { m.textContent = "Tick at least one calendar."; m.style.color = "var(--red)"; return; }
    sys.disabled = true; m.style.color = ""; m.textContent = "Saving…";
    acPost({ action: "settings_save", assetLead: lead, autoReq: { mode: md, days: days || 7, cals: cals } }).then(function (j) { XPM.setApp(j.app); m.textContent = "Saved."; })
      .catch(function (e) { m.textContent = "Couldn't save: " + e.message; m.style.color = "var(--red)"; }).then(function () { sys.disabled = false; });
  };
  var syn = $("#sy-now"); if (syn) syn.onclick = function () {
    var m = $("#sy-msg"), u = XPM.assetUrl ? XPM.assetUrl() : "";
    if (!u) { m.textContent = "Connect Asset Requests in Integrations first."; m.style.color = "var(--red)"; return; }
    syn.disabled = true; m.style.color = ""; m.textContent = "Checking the calendar…";
    fetch(u, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: XPM.token(), action: "sync" }) }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) throw new Error(r.error === "Unknown action" ? "Redeploy AssetRequests.gs as a new version first." : r.error || "Unknown error");
      m.textContent = "Done: " + r.created + (r.created === 1 ? " new request" : " new requests") + ", " + r.toCalendar + (r.toCalendar === 1 ? " post" : " posts") + " and " + r.toRequests + (r.toRequests === 1 ? " request" : " requests") + " brought up to date.";
    }).catch(function (e) { m.textContent = "Couldn't sync: " + e.message; m.style.color = "var(--red)"; }).then(function () { syn.disabled = false; });
  };
  var dps = $("#dpr-sv"); if (dps) dps.onclick = function () { /* the Daily Performance Report sheet link (admin) */
    var v = $("#dpr-in").value.trim(), st = $("#dpr-st"); dps.disabled = true; st.textContent = "Checking the sheet…"; st.style.color = "";
    acPost({ action: "settings_save", reportSheet: v }).then(function (j) { XPM.setApp(j.app); st.textContent = v ? "Saved. Request Fulfilment and Supply now read this sheet." : "Removed."; })
      .catch(function (e) { st.textContent = e.message; st.style.color = "var(--red)"; }).then(function () { dps.disabled = false; });
  };
  on("[data-dm]", function (b) { b.onclick = function () { S.darkMap = S.darkMap === false; sv(); swSet(b, S.darkMap === false ? "off" : "on"); }; });
  on("[data-vt]", function (b) { b.onclick = function () { S.vt = !S.vt; sv(); swSet(b, S.vt ? "on" : "off"); var c = $("#cards"); if (c) c.classList.toggle("vt", !!S.vt); }; });
  on("[data-bt]", function (b) { b.onclick = function () { var p = b.dataset.bt.split("|"); CS.types[p[0]] = p[1]; sv(); b.parentNode.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); }); }; });
  var chs = $("#charts"); if (chs) chs.onclick = chartClick;
  $("#main").onclick = function (e) {
    var m = e.target.closest("[data-tm]"); if (m) { var n = +m.dataset.tm; TYM = n ? ymShift(TYM, n) : YM; render(); return; }
    if (e.target.closest("[data-hcfg]")) { mainForm(); return; }
    var b = e.target.closest("button.tpen"); if (b) { e.preventDefault(); editT(b); }
  };
  var cds = $("#cards"); if (cds) cds.onclick = cardClick;
  on("[data-afc]", function (i) { i.onchange = function () {
    var sel = []; on("[data-afc]", function (x) { if (x.checked) sel.push(x.dataset.afc); });
    if (!sel.length) { i.checked = true; return; } /* keep at least one channel */
    S.afSel = sel; sv(); var l = $("#afcl"); if (l) l.textContent = afckLabel(sel); paint();
  }; });
  on("[data-afm]", function (b) { b.onclick = function () { var c = CHN(); if (!afCan(c)) return; afSet(c, function (o) { var all = afState(c) === "on"; AFK.forEach(function (k) { o[k] = all ? 0 : 1; }); }); }; });
  on("[data-auto]", function (b) { b.onclick = function () { S.autoSync = S.autoSync === false; sv(); swSet(b, S.autoSync !== false ? "on" : "off"); }; });
  on("[data-f]", function (i) { i.onchange = function () { S[i.dataset.f] = i.value; sv(); paint(); }; });
}
function applyTheme() { var h = document.documentElement; if (theme === "system") h.removeAttribute("data-theme"); else h.setAttribute("data-theme", theme); }

/* ---------- data: entry form, CSV, Google Sheet ---------- */
function csv() {
  var t = "channel,date,spend,impressions,reach,clicks,installs,registrations,activations\n" + rows.map(function (r) { return [r.c, r.d, r.spend, r.impressions || 0, r.reach || 0, r.clicks || 0, r.installs, r.regs, r.acts].join(","); }).join("\n");
  var a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(t); a.download = "xpress-marketing-data.csv"; a.click();
}
function fxRate() { return has(S.fx) && +S.fx > 0 ? +S.fx : 0; }
function fxText() { return fxRate() ? "USD to PHP: ₱" + fxRate().toFixed(4) + ". Read from Google Sheets (GOOGLEFINANCE) at the last Pokkt refresh." : "The USD to PHP rate loads on the next Pokkt refresh."; }
/* Pokkt reports in USD: usd = spend, poU = PO price per conversion. Both are shown in pesos at the sheet's current rate. */
function pk(x, fx) { var u = x.spendUsd || 0; return {c:"pokkt", sh:1, d:x.day, a:x.area || "metro", o:x.obj || "", clicks:x.clicks, installs:x.installs, regs:x.registrationSuccess, rsucc:x.registrationSuccess, poU:x.po || 0, usd:u, spend:u * fx}; }
function adsQ(src) { return S.adsUrl + (S.adsUrl.indexOf("?") > -1 ? "&" : "?") + "source=" + src + "&t=" + Date.now() + (S.metaToken ? "&token=" + encodeURIComponent(S.metaToken) : ""); }
var NOADS = "Add the Ads web app URL (Ads.gs) in Integrations first.";
function syncAf(ch) {
  var k = ch + "_af";
  if (!S.adsUrl) { sy(k).err = NOADS; sv(); setSy(ch); return Promise.resolve(); }
  var u = adsQ(k);
  return fetch(u).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
    if (j.source !== k) throw new Error("Redeploy Ads.gs as a new version so it can read the AF tabs");
    AFROWS = AFROWS.filter(function (r) { return r.c !== ch; });
    /* afb = booking_created (shown as activations), afa = total attributions */
    j.rows.forEach(function (x) { var o = {c: ch, d: x.day, a: x.area || "metro", o: x.obj || "", afi: x.installs, afr: x.registrations, afb: x.requests, afs: x.rides, afv: x.revenue, afa: x.attributions}; if (x.alone) o.x = 1; AFROWS.push(o); });
    SY[k] = {at: Date.now(), n: j.rows.length, last: j.rows.length ? j.rows[j.rows.length - 1].day : "", err: "", avail: j.avail, areas: j.areas}; sv(); setSy(ch); if (route === "ch-" + ch || route === "ch-appsflyer") redraw(); /* re-draws the dropdowns with what has data */
  }).catch(function (e) { sy(k).err = e.message; sv(); setSy(ch); });
}
function sync(ch) {
  if (ch === "appsflyer") { var as = $("#sy-appsflyer"); if (as) as.textContent = "Syncing…"; return Promise.all([syncAf("google"), syncAf("meta")]); }
  ch = ch || "meta";
  if (!shCan(ch)) return Promise.resolve();
  var afp = afCan(ch) ? syncAf(ch) : Promise.resolve();
  if (!S.adsUrl) { sy(ch).err = NOADS; sv(); setSy(ch); return afp; }
  var s = $("#sy-" + ch); if (s) s.textContent = "Syncing…";
  var u = adsQ(ch);
  var p = fetch(u).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) throw new Error((j && j.error) || "The script returned an error");
    if (j.source !== ch) throw new Error("Redeploy Ads.gs as a new version so it can read the " + NAME[ch] + " tabs");
    var fx = 0; if (ch === "pokkt") { if (j.fx > 0) S.fx = j.fx; fx = fxRate(); }
    rows = rows.filter(function (r) { return !(r.c === ch && r.sh); });
    j.rows.forEach(function (x) { var o; if (ch === "pokkt") o = pk(x, fx); else o = {c:ch, sh:1, d:x.day, a:x.area || "metro", o:x.obj || "", spend:x.spend, impressions:x.impressions, reach:x.reach, clicks:x.clicks, installs:x.installs, regs:x.registrations, acts:x.purchases, value:x.purchasesValue, ina:x.installsApp, ins:x.installsSkan, rga:x.registrationsApp, rgs:x.registrationsSkan, aca:x.purchasesApp, acs:x.purchasesSkan, vaa:x.purchasesValueApp, vas:x.purchasesValueSkan}; if (x.alone) o.x = 1; rows.push(o); });
    SY[ch] = {at:Date.now(), n:j.rows.length, last:j.rows.length ? j.rows[j.rows.length - 1].day : "", err:"", avail:j.avail, areas:j.areas}; sv();
    if (route === "targets" || route === "home") redraw(); else if (route === "integrations") { setSy(ch); if (window.XHOME) XHOME.redraw(); } else { setSy(ch); if (route === "ch-" + ch || route === "ch-appsflyer") redraw(); }
  }).catch(function (e) { sy(ch).err = "Could not load the sheet (" + e.message + "). In Apps Script (Ads.gs), deploy as a web app with access set to Anyone, and paste the /exec URL in Integrations."; sv(); setSy(ch); });
  return Promise.all([afp, p]);
}
function setSy(ch) { afSy(); var s = $("#sy-" + ch); if (s) { s.textContent = syText(ch); if (s.classList.contains("sub")) s.classList.toggle("err", !!sy(ch).err); var fn = $("#fxn"); if (fn) fn.textContent = fxText(); var c = s.closest(".sync"); if (c) c.classList.toggle("err", !!sy(ch).err); } }

/* ---------- start ---------- */
/* ---------- sign-in: handled by shell.js ----------
   The shell shows the login, keeps the session and draws the sidebar. This page only starts when the shell says the person is signed in,
   and clears its own data when they sign out. */
var locked = true;
XPM.reentrant = true;
XPM.onLock(function (o) {
  locked = true; S.metaToken = "";
  if (o && o.wipe) { rows = []; AFROWS = []; SY = {}; }
  sv(); killCharts(); $("#main").innerHTML = ""; $("#modal").innerHTML = "";
});
addEventListener("hashchange", function () { if (!locked) { render(); scrollTo(0, 0); } });
applyTheme();
XPM.ready(function () {
  locked = false; S.metaUrl = XPM.url(); S.assetUrl = XPM.assetUrl(); S.adsUrl = XPM.adsUrl ? XPM.adsUrl() : S.adsUrl || ""; S.metaToken = XPM.token(); S.remember = XPM.remember();
  render();
  if (S.adsUrl && S.autoSync !== false) syncAll();
});
})();
