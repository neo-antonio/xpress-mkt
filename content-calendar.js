/* Xpress Marketing: Content Calendar (standalone page, shares styles.css only). Blank for now. */
(function () {
  "use strict";
  function $(s) { return document.querySelector(s); }
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }

  /* ---------- page shell: sign-in check and sidebar ---------- */
  var P = ls("xpm_prefs", {}), rem = false, sess = false;
  try { rem = +localStorage.getItem("xpm_rem") > Date.now(); } catch (e) {}
  try { sess = !!sessionStorage.getItem("xpm_sess"); } catch (e) {}
  try { if (Date.now() - (+localStorage.getItem("xpm_seen") || 0) < 1800000) sess = true; } catch (e) {}
  if (!(P.metaUrl && P.metaToken && (rem || sess))) { location.replace("index.html"); return; }
  document.body.classList.remove("locked");
  function seen() { try { localStorage.setItem("xpm_seen", String(Date.now())); } catch (e) {} } seen(); setInterval(seen, 30000); addEventListener("pagehide", seen);
  var CHN = [["google", "Google Ads"], ["meta", "Meta Ads"], ["tiktok", "TikTok Ads"], ["pokkt", "Pokkt"], ["applovin", "AppLovin"], ["apple", "Apple Ads"]], HERE = "content-calendar";
  function item(href, label, id) { return "<a class='nav" + (id === HERE ? " on" : "") + "' href='" + href + "'>" + label + "</a>"; }
  var nv = item("index.html#home", "Home") + item("index.html#targets", "Targets") + item("content-calendar.html", "Content Calendar", "content-calendar") + "<div class='grp'>Data</div>" + item("demand-heatmap.html", "Demand Heatmap", "demand-heatmap") + "<div class='grp'>Ad Channels</div>";
  CHN.forEach(function (c) { nv += item("index.html#ch-" + c[0], c[1]); });
  nv += "<div class='grp'>Tools</div>" + item("ad-structure-editor.html", "Ad Structure Editor", "ad-structure-editor");
  $("#nav").innerHTML = nv;
  $("#sbf").innerHTML = item("index.html#integrations", "Integrations") + item("index.html#settings", "Settings") + "<button class='nav so' id='so' type='button'>Sign out</button>";
  $("#so").onclick = function () {
    P.metaToken = ""; try { localStorage.setItem("xpm_prefs", JSON.stringify(P)); ["xpm_rows", "xpm_afrows", "xpm_sync", "xpm_amp", "xpm_rem", "xpm_seen"].forEach(function (k) { localStorage.removeItem(k); }); sessionStorage.removeItem("xpm_sess"); } catch (e) {}
    location.href = "index.html";
  };
  function closeSb() { $("#sb").classList.remove("open"); $("#scrim").classList.remove("open"); }
  function setCol(v) { document.body.classList.toggle("col", v); try { localStorage.setItem("xpm_col", v ? "1" : ""); } catch (e) {} }
  $("#burger").onclick = function () { if (innerWidth > 860) setCol(false); else { $("#sb").classList.add("open"); $("#scrim").classList.add("open"); } };
  $("#col").onclick = function () { if (innerWidth > 860) setCol(true); else closeSb(); };
  $("#scrim").onclick = closeSb;
  try { if (localStorage.getItem("xpm_col")) document.body.classList.add("col"); } catch (e) {}

  /* ---------- page ---------- */
  $("#main").innerHTML = "<div class='view'><div class='top'><div><h1>Content Calendar</h1></div></div></div>";
})();
