/* Xpress Marketing: shared shell. One file for the sign-in gate, the sidebar and the saved theme, used by every page.
   Load it first thing inside <body>, before the page's own script:  <script src="shell.js"></script>
   A page needs only <div class="page"><div id="main"></div></div> and then talks to the shell through window.XPM:
     XPM.ready(fn)       run fn once the person is signed in (straight away if they already are, again after a later sign-in)
     XPM.onLock(fn)      run fn when the person signs out or the token is rejected; fn({wipe: true|false})
     XPM.reentrant       set true when the page can run its ready callback again after signing back in (otherwise the page reloads)
     XPM.url() / XPM.token() / XPM.feed("source=calendar")   the saved Apps Script connection
     XPM.assetUrl()      the Asset Requests web app (a separate Apps Script, AssetRequests.gs)
     XPM.adsUrl() / XPM.adsFeed("source=meta")   the Ads web app (Ads.gs, the ad channel sheet)
     XPM.nav()           re-mark the active sidebar item (the shell also does this on every hash change)
     XPM.wipeOnSignOut(["key"])   localStorage keys to clear when signing out
     XPM.signOut()
     XPM.me()            who is signed in: { u, name, admin, cal, ads, assets } (cal / ads / assets = "edit" or "view")
     XPM.admin() / XPM.can("cal" | "ads" | "assets")   the admin can do everything; others by their Edit / View access
     XPM.app()           app-wide switches from the admin: { importLock, share: { id, name, hideBudget } }
     XPM.canImport()     false when the admin has locked CSV import (always true for the admin)
     XPM.setApp(app) / XPM.setToken("user:password")   after Settings changes a switch or the person's own password
   To change the menu, edit CHANNELS and NAV below. That is the only place the sidebar is defined. */
(function () {
  "use strict";
  var DAYMS = 864e5, REM = 7 * DAYMS, IDLE = 30 * 60 * 1000;

  /* ---------- sidebar contents ----------
     Each entry is [href, label, icon]. Icon names are the keys of ICONS below. */
  var CHANNELS = [["appsflyer", "AppsFlyer"], ["google", "Google Ads"], ["meta", "Meta Ads"], ["tiktok", "TikTok Ads"], ["pokkt", "Pokkt"], ["apple", "Apple Ads"], ["applovin", "AppLovin"]];
  var NAV = [["index.html#home", "Home", "home"], ["index.html#integrations", "Integrations", "plug"], "Tools", ["content-calendar.html", "Content Calendar", "calendar"], ["asset-requests.html", "Asset Requests", "assets"], ["ad-structure-editor.html", "Ad Structure Editor", "structure"],
    "Data", ["acquisition.html", "Passenger Acquisition", "acquisition"], ["request-fulfilment.html", "Request Fulfilment", "fulfil"], ["supply.html", "Driver Supply", "supply"], ["demand-heatmap.html", "Demand Heatmap", "heatmap"]]; /* Ad Channels follow: see adNav() */
  var FOOT = [["index.html#settings", "Settings", "gear"]];

  /* ---------- icons: one 24px grid, 2px round stroke, drawn with currentColor so they follow the theme and the active (blue) state ---------- */
  var ICONS = {
    leaf: "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'/><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'/>",
    home: "<path d='M5.217 20.017v-7.4H2.75L12 3.983l9.25 8.633h-2.467v7.4H13.85v-5.55H10.15v5.55z'/>",
    targets: "<path d='M5 21V3.90002C5 3.90002 5.875 3 8.5 3C11.125 3 12.875 4.8 15.5 4.8C18.125 4.8 19 3.9 19 3.9V14.7C19 14.7 18.125 15.6 15.5 15.6C12.875 15.6 11.125 13.8 8.5 13.8C5.875 13.8 5 14.7 5 14.7'/>",
    /* ad channels are drawn from BRANDS below (rounded-square brand tiles) */
    assets: "<rect x='5' y='4' width='14' height='17' rx='2.500'/><path d='M9 4V2.800h6V4M8.500 10.500l2 2 4-4M8.500 16.500h7'/>",
    calendar: "<rect x='3.500' y='4.500' width='17' height='16' rx='3'/><path d='M3.500 9.500h17M8 2.500v4M16 2.500v4'/>",
    structure: "<rect x='9' y='3' width='6' height='5' rx='1.500'/><rect x='3' y='16' width='6' height='5' rx='1.500'/><rect x='15' y='16' width='6' height='5' rx='1.500'/><path d='M12 8v4M6 16v-2.500a1.500 1.500 0 0 1 1.500-1.500h9a1.500 1.500 0 0 1 1.500 1.500V16'/>",
    acquisition: "<circle cx='9.500' cy='8' r='3.500'/><path d='M3 20.500a6.500 6.500 0 0 1 13 0M19 8v6M16 11h6'/>",
    supply: "<path d='M8 17H16M8 17C8 18.1046 7.10457 19 6 19C4.89543 19 4 18.1046 4 17M8 17C8 15.8954 7.10457 15 6 15C4.89543 15 4 15.8954 4 17M16 17C16 18.1046 16.8954 19 18 19C19.1046 19 20 18.1046 20 17M16 17C16 15.8954 16.8954 15 18 15C19.1046 15 20 15.8954 20 17M10 5V11M4 11L4.33152 9.01088C4.56901 7.58593 4.68776 6.87345 5.0433 6.3388C5.35671 5.8675 5.79705 5.49447 6.31346 5.26281C6.8993 5 7.6216 5 9.06621 5H12.4311C13.3703 5 13.8399 5 14.2662 5.12945C14.6436 5.24406 14.9946 5.43194 15.2993 5.68236C15.6435 5.96523 15.904 6.35597 16.425 7.13744L19 11M4 17H3.6C3.03995 17 2.75992 17 2.54601 16.891C2.35785 16.7951 2.20487 16.6422 2.10899 16.454C2 16.2401 2 15.9601 2 15.4V14.2C2 13.0799 2 12.5198 2.21799 12.092C2.40973 11.7157 2.71569 11.4097 3.09202 11.218C3.51984 11 4.0799 11 5.2 11H17.2C17.9432 11 18.3148 11 18.6257 11.0492C20.3373 11.3203 21.6797 12.6627 21.9508 14.3743C22 14.6852 22 15.0568 22 15.8C22 15.9858 22 16.0787 21.9877 16.1564C21.9199 16.5843 21.5843 16.9199 21.1564 16.9877C21.0787 17 20.9858 17 20.8 17H20'/>",
    fulfil: "<circle cx='5' cy='5.500' r='2'/><path d='M7 5.500h7.500a3.500 3.500 0 0 1 0 7h-5a3.500 3.500 0 0 0 0 7H12'/><path d='M15.500 19l2 2 4-4.500'/>",
    heatmap: "<path d='M5.7 15C4.03377 15.6353 3 16.5205 3 17.4997C3 19.4329 7.02944 21 12 21C16.9706 21 21 19.4329 21 17.4997C21 16.5205 19.9662 15.6353 18.3 15M12 9H12.01M18 9C18 13.0637 13.5 15 12 18C10.5 15 6 13.0637 6 9C6 5.68629 8.68629 3 12 3C15.3137 3 18 5.68629 18 9ZM13 9C13 9.55228 12.5523 10 12 10C11.4477 10 11 9.55228 11 9C11 8.44772 11.4477 8 12 8C12.5523 8 13 8.44772 13 9Z'/>",
    plug: "<path d='M9 3v4M15 3v4'/><path d='M6 7h12v3.500a6 6 0 0 1-12 0z'/><path d='M12 16.500V21'/>",
    gear: "<circle cx='12' cy='12' r='3'/><path d='M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z'/>",
    signout: "<path d='M9.500 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h2.500'/><path d='M15 8l4 4-4 4M19 12H9.500'/>",
    menu: "<path d='M4 7h16M4 12h16M4 17h10'/>",
    collapse: "<rect x='3.500' y='4.500' width='17' height='15' rx='3'/><path d='M9.500 4.500v15M16 9.500l-2.500 2.500 2.500 2.500'/>"
  };
  /* ---------- ad channel icons: single-colour glyphs (black in light mode, white in dark mode and when active) on a rounded square: light gray in light mode, dark gray in dark mode, translucent white when active.
     Meta, TikTok and Apple use the Simple Icons glyphs (simpleicons.org, CC0); Google Ads and AppLovin are your supplied SVGs; Pokkt is redrawn as a vector;
     AppsFlyer uses icon/appsflyer-light.png / icon/appsflyer-dark.png next to this file, turned black or white with a CSS filter. ---------- */
  var BRANDS = {
    appsflyer: { g: "<image class='xi l' href='icon/appsflyer-light.png' x='2' y='2' width='20' height='20' preserveAspectRatio='xMidYMid meet'/><image class='xi d' href='icon/appsflyer-dark.png' x='2' y='2' width='20' height='20' preserveAspectRatio='xMidYMid meet'/>" },
    google: { g: "<g transform='translate(2.500 3.500) scale(.0745)'><defs><mask id='xgm' maskUnits='userSpaceOnUse' x='-20' y='-20' width='300' height='300'><rect x='-20' y='-20' width='300' height='300' fill='#fff'/><path fill='#000' stroke='#000' stroke-width='16' d='M250.084224,166.401789 L165.092224,20.9055131 C153.210293,1.13172 127.619121,-6.05393517 106.600638,5.62496138 C85.582155,17.3038579 79.182155,42.4624786 91.0640861,63.1190303 L176.056086,208.632961 C187.938017,228.397927 213.52919,235.583582 234.547672,223.904686 C254.648086,212.225789 261.966155,186.175582 250.084224,166.419444 L250.084224,166.401789 Z'/></mask></defs><g mask='url(#xgm)'><path fill='currentColor' d='M5.888,166.405103 L90.88,20.9 C101.676138,27.2558621 156.115862,57.3844138 164.908138,63.1135172 L79.9161379,208.627448 C70.6206897,220.906621 -5.888,185.040138 5.888,166.396276 L5.888,166.405103 Z'/><ellipse fill='currentColor' cx='42.6637241' cy='187.924414' rx='42.6637241' ry='41.6044138'/></g><path fill='currentColor' d='M250.084224,166.401789 L165.092224,20.9055131 C153.210293,1.13172 127.619121,-6.05393517 106.600638,5.62496138 C85.582155,17.3038579 79.182155,42.4624786 91.0640861,63.1190303 L176.056086,208.632961 C187.938017,228.397927 213.52919,235.583582 234.547672,223.904686 C254.648086,212.225789 261.966155,186.175582 250.084224,166.419444 L250.084224,166.401789 Z'/></g>" },
    meta: { s: 0.88, d: "M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" },
    tiktok: { s: 0.8, d: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" },
    pokkt: { g: "<path d='M3 12.500v-2.500a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v.5M21 11.500V14a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-.5' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'/><path d='M10 9.300v5.400l4.600-2.700z' fill='currentColor'/>" },
    apple: { s: 0.82, d: "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" },
    applovin: { g: "<path fill='currentColor' fill-rule='evenodd' transform='scale(.046875)' d='M256 82.3C282.648 82.3 304.25 103.902 304.25 130.55C304.25 143.46 299.169 155.176 290.911 163.835L389.055 334.632C392.8 333.7 396.717 333.2 400.75 333.2C427.398 333.2 449 354.802 449 381.45C449 408.098 427.398 429.7 400.75 429.7C374.102 429.7 352.5 408.098 352.5 381.45C352.5 376.224 353.338 371.194 354.875 366.48C350.856 365.206 345.876 363.761 339.948 362.32C321.155 357.75 292.826 353.08 255.538 353.08C218.253 353.08 189.929 357.75 171.138 362.32C165.608 363.665 160.902 365.013 157.031 366.221C158.623 371.009 159.5 376.127 159.5 381.45C159.5 408.098 137.898 429.7 111.25 429.7C84.6022 429.7 63 408.098 63 381.45C63 354.802 84.6022 333.2 111.25 333.2C114.97 333.2 118.59 333.633 122.068 334.43L220.797 163.533C212.71 154.905 207.75 143.31 207.75 130.55C207.75 103.902 229.352 82.3 256 82.3ZM111.25 362.15C100.591 362.15 91.95 370.791 91.95 381.45C91.95 392.109 100.591 400.75 111.25 400.75C121.909 400.75 130.55 392.109 130.55 381.45C130.55 370.791 121.909 362.15 111.25 362.15ZM400.75 362.15C390.091 362.15 381.45 370.791 381.45 381.45C381.45 392.109 390.091 400.75 400.75 400.75C411.409 400.75 420.05 392.109 420.05 381.45C420.05 370.791 411.409 362.15 400.75 362.15ZM154.086 336.875C157.179 335.994 160.585 335.093 164.297 334.189C185.192 329.109 215.812 324.13 255.538 324.13C295.266 324.13 325.893 329.109 346.789 334.189C350.477 335.086 353.861 335.985 356.939 336.861L265.565 177.848C262.473 178.47 259.275 178.8 256 178.8C252.577 178.8 249.238 178.436 246.016 177.758L154.086 336.875ZM256 111.25C245.341 111.25 236.7 119.891 236.7 130.55C236.7 141.209 245.341 149.85 256 149.85C266.659 149.85 275.3 141.209 275.3 130.55C275.3 119.891 266.659 111.25 256 111.25Z'/>" }
  };
  var css = document.createElement("style");
  css.textContent = ".nav svg.xb{width:22px;height:22px;margin:-3px}.xt{fill:#e3e5e9}:root[data-theme=dark] .xt{fill:#2b2e35}@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .xt{fill:#2b2e35}}.nav.on .xt{fill:rgba(255,255,255,.22)!important}.xi{filter:brightness(0)}:root[data-theme=dark] .xi{filter:brightness(0) invert(1)}@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .xi{filter:brightness(0) invert(1)}}.nav.on .xi{filter:brightness(0) invert(1)!important}.xi.d{display:none}:root[data-theme=dark] .xi.l{display:none}:root[data-theme=dark] .xi.d{display:inline}@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .xi.l{display:none}:root:not([data-theme=light]) .xi.d{display:inline}}";
  document.head.appendChild(css);
  function brandIcon(b, sz, center) {
    var inner = b.g || "<path fill='currentColor' transform='translate(" + (12 - 12 * b.s).toFixed(2) + " " + (12 - 12 * b.s).toFixed(2) + ") scale(" + b.s + ")' d='" + b.d + "'/>";
    return "<svg class='xb'" + (center ? " style='display:block;margin:auto'" : "") + " width='" + sz + "' height='" + sz + "' viewBox='0 0 24 24' aria-hidden='true' focusable='false'><rect class='xt' x='.5' y='.5' width='23' height='23' rx='6'/><g transform='translate(12 12) scale(.74) translate(-12 -12)'>" + inner + "</g></svg>";
  }
  function icon(k, sz, center) {
    sz = sz || 18;
    if (BRANDS[k]) return brandIcon(BRANDS[k], sz, center);
    return "<svg" + (center ? " style='display:block;margin:auto'" : "") + " width='" + sz + "' height='" + sz + "' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'>" + (ICONS[k] || "") + "</svg>"; }

  /* ---------- helpers ---------- */
  function $(s) { return document.querySelector(s); }
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function prefs() { return ls("xpm_prefs", {}); }
  function setPrefs(o) { var p = prefs(); Object.keys(o).forEach(function (k) { p[k] = o[k]; }); try { localStorage.setItem("xpm_prefs", JSON.stringify(p)); } catch (e) {} }
  /* The Apps Script web app this tool talks to. Paste your deployment's /exec link between the quotes and the sign-in screen
     stops asking for it (Integrations can still point a device somewhere else). */
  var DEFAULT_URL = "https://script.google.com/macros/s/AKfycbxxLGUxFgzBK4r_6DdqSe9ZCD9GqUIt8nESuC33rp8ozmBtoAPwbiljJGLNUkiNNqZJ/exec";
  /* The Asset Requests sheet has its own Apps Script web app (AssetRequests.gs). Paste its /exec link here once it is deployed. */
  var DEFAULT_ASSET_URL = "https://script.google.com/macros/s/AKfycbyGMB_WYORsmB29DcJyFVZ4nTCiz1jUpgfqSylpLNnPkxTtm62JjPyk1pZMwWnYAOX-rQ/exec";
  /* The Ads sheet has its own Apps Script web app (Ads.gs). Paste its /exec link here once it is deployed. */
  var DEFAULT_ADS_URL = "https://script.google.com/macros/s/AKfycbzMpf6ivwVU2Y5-c45yN0twRVrZVV8K7dTzYjq_HI_MWBBKA9KN2BUeDcpDOBJEsJuR/exec";
  function url() { return prefs().metaUrl || DEFAULT_URL; }
  function adsUrl() { return prefs().adsUrl || DEFAULT_ADS_URL; }
  function assetUrl() { return prefs().assetUrl || DEFAULT_ASSET_URL; }
  function token() { return prefs().metaToken || ""; }

  /* the saved theme, before the first paint ("system" leaves the attribute off) */
  try { var th = JSON.parse(localStorage.getItem("xpm_theme")); if (th === "light" || th === "dark") document.documentElement.setAttribute("data-theme", th); } catch (e) {}

  /* ---------- public API ---------- */
  var readyFns = [], lockFns = [], wipeKeys = ["xpm_rows", "xpm_afrows", "xpm_sync", "xpm_amp", "xpm_cc_posts", "xpm_cc_th", "xpm_cc_events", "xpm_ar_rows", "xpm_acq", "xpm_ampreq", "xpm_map"], booted = false;
  var XPM = window.XPM = {
    icon: function (k) { return ICONS[k] || ""; },
    svg: function (k, sz) { return icon(k, sz); }, /* a sidebar icon as a whole <svg>, brand logos included */ /* a sidebar icon's SVG paths (24×24, stroke), for pages that reuse them */
    locked: true,
    reentrant: false,
    url: url,
    assetUrl: assetUrl,
    adsUrl: adsUrl,
    adsFeed: function (q) { var u = adsUrl(), t = token(); return u ? u + (u.indexOf("?") > -1 ? "&" : "?") + q + (t ? "&token=" + encodeURIComponent(t) : "") : ""; },
    token: token,
    remember: function () { return prefs().remember; },
    feed: function (q) { var u = url(), t = token(); return u + (u.indexOf("?") > -1 ? "&" : "?") + q + (t ? "&token=" + encodeURIComponent(t) : ""); },
    ready: function (fn) { readyFns.push(fn); if (!XPM.locked) fn(); },
    onLock: function (fn) { lockFns.push(fn); },
    wipeOnSignOut: function (keys) { wipeKeys = wipeKeys.concat(keys || []); },
    nav: markActive,
    signOut: signOut,
    me: function () { return prefs().me || null; },
    admin: function () { var m = prefs().me; return !!(m && m.admin); },
    can: function (area) { var m = prefs().me; return !!m && (m.admin || m[area] === "edit"); },
    app: function () { return prefs().app || { importLock: false, share: {} }; },
    canImport: function () { return XPM.admin() || !XPM.app().importLock; },
    setApp: function (a) { setPrefs({ app: a }); },
    setToken: function (t) { setPrefs({ metaToken: t }); },
    /* the strip a tool shows when the person can only view it */
    viewBar: function (t) { return "<div class='vo-bar' role='note'><svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z'/><circle cx='12' cy='12' r='3'/></svg><span><b>View only.</b> " + t + "</span></div>"; }
  };

  /* ---------- session: Remember me keeps a sign-in for 7 days, otherwise it lasts until the tab closes.
     A sign-in also counts for 30 minutes after the tool was last seen, so moving between pages or apps on a phone does not ask again. ---------- */
  function remOk() { try { return +localStorage.getItem("xpm_rem") > Date.now(); } catch (e) { return false; } }
  function seenOk() { try { return Date.now() - (+localStorage.getItem("xpm_seen") || 0) < IDLE; } catch (e) { return false; } }
  function touchSeen() { try { localStorage.setItem("xpm_seen", String(Date.now())); } catch (e) {} }
  function sessOk() { try { return !!sessionStorage.getItem("xpm_sess"); } catch (e) { return false; } }
  function setRem(on) { try { if (on) localStorage.setItem("xpm_rem", String(Date.now() + REM)); else localStorage.removeItem("xpm_rem"); sessionStorage.setItem("xpm_sess", "1"); } catch (e) {} }

  function verify(u, t) {
    var q = u + (u.indexOf("?") > -1 ? "&" : "?") + "action=ping&source=meta&t=" + Date.now() + "&token=" + encodeURIComponent(t);
    return fetch(q).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error(j && /token|password|user/i.test(j.error || "") ? "Incorrect username or password." : ((j && j.error) || "The script returned an error."));
      return { me: j.me || { u: t.split(":")[0], name: "Neo", admin: true, cal: "edit", ads: "edit", assets: "edit" }, app: j.app || { importLock: false, share: {} } }; /* an older Code.gs only knows the admin */
    }, function () { throw new Error("Could not reach the server. Check the web app URL and your connection."); });
  }

  function unlock() {
    XPM.locked = false; touchSeen(); document.body.classList.remove("locked"); $("#login").innerHTML = ""; drawFoot(); markActive(); navBack();
    if (booted && !XPM.reentrant) { location.reload(); return; } /* a page that can't restart itself starts fresh after a later sign-in */
    booted = true;
    readyFns.slice().forEach(function (fn) { fn(); });
  }
  function lock(msg, wipe) {
    XPM.locked = true;
    lockFns.forEach(function (fn) { try { fn({ wipe: !!wipe }); } catch (e) {} });
    var m = $("#main"), md = $("#modal"); if (m) m.innerHTML = ""; if (md) md.innerHTML = "";
    document.body.classList.add("locked"); showLogin(msg || "");
  }
  function signOut() {
    setPrefs({ metaToken: "", me: null, app: null });
    try { wipeKeys.concat(["xpm_rem", "xpm_seen"]).forEach(function (k) { localStorage.removeItem(k); }); sessionStorage.removeItem("xpm_sess"); } catch (e) {}
    lock("", true);
  }

  /* ---------- sign-in screen ---------- */
  var fails = 0, lockUntil = 0;
  function showLogin(msg, busy) {
    var p = prefs(), needUrl = !url();
    $("#login").innerHTML = "<form class='lg' id='lgf'><img class='logo l' src='icon/xpress-logo.png' alt='Xpress'><img class='logo d' src='icon/xpress-logo-dark.png' alt='Xpress'><h1>Xpress Marketing</h1><p>" + (busy ? "Checking access…" : "Sign in to continue.") + "</p>" +
      (needUrl ? "<label>Apps Script web app URL<input type='text' id='lgu' placeholder='https://script.google.com/macros/s/.../exec' autocapitalize='off' spellcheck='false'></label>" : "") +
      "<label>Username<input type='text' id='lgn' name='username' autocomplete='username' autocapitalize='off' spellcheck='false' value='" + esc(p.lastUser || "") + "'" + (busy ? " disabled" : "") + "></label>" +
      "<label>Password<span class='pw'><input type='password' id='lgt' name='password' autocomplete='current-password' autocapitalize='off' spellcheck='false'" + (busy ? " disabled" : "") + "><button type='button' id='lgs'>Show</button></span></label>" +
      "<label class='rm'><input type='checkbox' id='lgr'" + (p.remember === false ? "" : " checked") + (busy ? " disabled" : "") + "> Remember me for 7 days</label>" +
      "<div class='err' id='lge' role='alert'>" + esc(msg || "") + "</div><button class='btn pri' type='submit' id='lgb'" + (busy ? " disabled" : "") + ">" + (busy ? "Checking…" : "Sign in") + "</button>" +
      (needUrl ? "<p class='fine'>Saved on this device after you sign in.</p>" : "") + "</form>";
    var t = $("#lgt"), un = $("#lgn"); if (!busy) (un.value ? t : un).focus();
    $("#lgs").onclick = function () { var show = t.type === "password"; t.type = show ? "text" : "password"; this.textContent = show ? "Hide" : "Show"; };
    $("#lgf").onsubmit = function (e) {
      e.preventDefault();
      var wait = Math.ceil((lockUntil - Date.now()) / 1000), u = needUrl ? $("#lgu").value.trim() : url(), user = un.value.trim(), pw = t.value, er = $("#lge"), btn = $("#lgb");
      var tok = user.toLowerCase() + ":" + pw; /* sent to Code.gs as the access token on every request */
      if (wait > 0) { er.textContent = "Too many attempts. Try again in " + wait + "s."; return; }
      if (needUrl && !/^https:\/\//.test(u)) { er.textContent = "Enter the https:// web app URL from Apps Script."; return; }
      if (!user) { er.textContent = "Enter your username."; un.focus(); return; }
      if (!pw) { er.textContent = "Enter your password."; t.focus(); return; }
      btn.disabled = true; btn.textContent = "Checking…"; er.textContent = "";
      verify(u, tok).then(function (w) {
        fails = 0; var rm = $("#lgr").checked; setPrefs({ remember: rm, metaUrl: u, metaToken: tok, lastUser: user, me: w.me, app: w.app }); setRem(rm); unlock();
      }, function (err) {
        if (err.message === "Incorrect username or password." && ++fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; err = new Error("Too many attempts. Try again in 30s."); }
        btn.disabled = false; btn.textContent = "Sign in"; er.textContent = err.message; t.value = ""; t.focus();
      });
    };
  }

  /* ---------- sidebar ---------- */
  function link(href, label, ic) { return "<a class='nav' href='" + href + "'>" + (ic ? icon(ic) : "") + "<span>" + label + "</span></a>"; }
  function activeHref() { var f = location.pathname.split("/").pop() || "index.html"; return f === "index.html" ? "index.html" + (location.hash || "#home") : f; }
  function markActive() {
    var a = activeHref();
    [].forEach.call(document.querySelectorAll("#sb a.nav"), function (el) { el.classList.toggle("on", el.getAttribute("href") === a); });
  }
  /* Ad Channels: the group folds away; pinned channels stay in view (on top) when it's folded, and so does the channel you're on.
     Saved in this browser as xpm_adnav = { open, pins: [key…] }. */
  var AD = (function () { try { var o = JSON.parse(localStorage.getItem("xpm_adnav")); if (o && o.pins) return o; } catch (e) {} return { open: true, pins: [] }; })();
  var PINI = "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 17v5M9 3h6l-1 6 3 3v2H7v-2l3-3z'/></svg>";
  function adNav() {
    var el = $("#adn"); if (!el) return;
    var a = activeHref(), pinned = CHANNELS.filter(function (c) { return AD.pins.indexOf(c[0]) > -1; }), rest = CHANNELS.filter(function (c) { return AD.pins.indexOf(c[0]) < 0; });
    var shown = AD.open ? pinned.concat(rest) : pinned.concat(rest.filter(function (c) { return a === "index.html#ch-" + c[0]; }));
    var hid = CHANNELS.length - shown.length;
    el.innerHTML = "<button type='button' class='grp grpb' id='adg' aria-expanded='" + AD.open + "'><span>Ad Channels</span>" + (!AD.open && hid ? "<small>" + hid + " more</small>" : "") +
      "<svg class='chev' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m6 9 6 6 6-6'/></svg></button>" +
      shown.map(function (c) { var on = AD.pins.indexOf(c[0]) > -1; return "<div class='nvp" + (on ? " pinned" : "") + "'>" + link("index.html#ch-" + c[0], c[1], "") +
        "<button type='button' class='pin' data-pin='" + c[0] + "' aria-pressed='" + on + "' aria-label='" + (on ? "Unpin " : "Pin ") + esc(c[1]) + "' title='" + (on ? "Unpin" : "Pin: keep it in view when Ad Channels is folded") + "'>" + PINI + "</button></div>"; }).join("") +
      (!AD.open && !pinned.length ? "<p class='adh'>Pin a channel to keep it here.</p>" : "");
    markActive();
  }
  /* footer: Integrations is for the admin only; the signed-in name sits above Sign out */
  var FOOTSIG = "";
  function drawFoot() {
    var m = prefs().me, adm = !!(m && m.admin), sig = JSON.stringify(m || null);
    if (sig === FOOTSIG && $("#so")) { markActive(); return; } /* nothing changed: leave the footer alone (no flicker) */
    FOOTSIG = sig;
    $("#sbf").innerHTML = FOOT.filter(function (n) { return n[3] !== "admin" || adm; }).map(function (n) { return link(n[0], n[1], n[2]); }).join("") +
      (m ? "<div class='who' title='" + esc(m.u) + "'><span>" + esc(adm ? "Neo" : m.name || m.u) + "</span><small>" + (adm ? "Full access" : ["cal", "ads", "assets"].some(function (k) { return m[k] === "edit"; }) ? "Can edit some tools" : "View only") + "</small></div>" : "") +
      "<button class='nav so' id='so' type='button'>" + icon("signout") + "<span>Sign out</span></button>" +
      "<div class='cred'>Xpress MKT v1.38<br>Developed by Neo Antonio<br><a href='mailto:neo.a@xpress.com.ph'>neo.a@xpress.com.ph</a></div>";
    $("#so").onclick = signOut; markActive();
  }
  var navBack = function () {}; /* puts the menu back where it was scrolled to (set in start) */
  function closeSb() { $("#sb").classList.remove("open"); $("#scrim").classList.remove("open"); }
  function setCol(v) { document.body.classList.toggle("col", v); try { localStorage.setItem("xpm_col", v ? "1" : ""); } catch (e) {} }

  function start() {
    var b = document.body;
    b.classList.add("locked");
    b.insertAdjacentHTML("afterbegin",
      "<div id='login' role='dialog' aria-label='Sign in'></div>" +
      "<div class='bar'><button class='ic' id='burger' type='button' aria-label='Open menu'>" + icon("menu", 20, true) + "</button><span class='brand'><img class='mark' src='icon/xpress-icon.png' alt='Xpress'><span>Marketing</span></span></div>" +
      "<aside class='sb' id='sb' aria-label='Main menu'><div class='sbh'><a class='brand' href='index.html#home'><img class='logo l' src='icon/xpress-logo.png' alt='Xpress'><img class='logo d' src='icon/xpress-logo-dark.png' alt='Xpress'><span>Marketing</span></a><button class='ic' id='col' type='button' aria-label='Collapse sidebar'>" + icon("collapse", 20, true) + "</button></div><nav id='nav'></nav><div class='sbf' id='sbf'></div></aside>" +
      "<div class='scrim' id='scrim'></div>");
    $("#nav").innerHTML = NAV.map(function (n) { return typeof n === "string" ? "<div class='grp'>" + n + "</div>" : link(n[0], n[1], n[2]); }).join("") + "<div id='adn'></div>";
    adNav();
    $("#adn").addEventListener("click", function (e) {
      var t = e.target.closest("[data-pin],#adg"); if (!t) return;
      e.preventDefault();
      if (t.id === "adg") { AD.open = !AD.open; } else { var k = t.getAttribute("data-pin"), i = AD.pins.indexOf(k); if (i > -1) AD.pins.splice(i, 1); else AD.pins.push(k); }
      try { localStorage.setItem("xpm_adnav", JSON.stringify(AD)); } catch (x) {}
      adNav(); if (t.id !== "adg") { var nb = $("#adn [data-pin='" + t.getAttribute("data-pin") + "']"); if (nb) nb.focus(); }
    });
    /* the menu keeps its scroll position from page to page */
    var nv = $("#nav"), saveNav = function () { try { sessionStorage.setItem("xpm_navy", String(nv.scrollTop)); } catch (e) {} };
    navBack = function () { try { var y = +sessionStorage.getItem("xpm_navy") || 0; if (y && nv.scrollTop !== y) nv.scrollTop = y; } catch (e) {} };
    navBack(); requestAnimationFrame(navBack);
    nv.addEventListener("scroll", saveNav, { passive: true }); addEventListener("pagehide", saveNav);
    drawFoot();
    $("#sb").addEventListener("click", function (e) { if (e.target.closest("a.nav")) { saveNav(); if (innerWidth <= 860) closeSb(); } });
    $("#burger").onclick = function () { if (innerWidth > 860) setCol(false); else { $("#sb").classList.add("open"); $("#scrim").classList.add("open"); } };
    $("#col").onclick = function () { if (innerWidth > 860) setCol(true); else closeSb(); };
    $("#scrim").onclick = closeSb;
    try { if (localStorage.getItem("xpm_col")) b.classList.add("col"); } catch (e) {}
    addEventListener("hashchange", function () { if (AD.open) markActive(); else adNav(); });
    markActive();

    setInterval(function () { if (!XPM.locked) touchSeen(); }, 30000);
    addEventListener("pagehide", function () { if (!XPM.locked) touchSeen(); });
    if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(function () {});

    /* decide: open straight away, or ask for the token */
    var p = prefs();
    var u0 = url();
    if (p.metaToken && p.metaToken.indexOf(":") < 0) { setPrefs({ metaToken: "" }); p.metaToken = ""; } /* old single access token: sign in again with username and password */
    if (u0 && p.metaToken && p.remember === undefined) setRem(true);
    if (u0 && p.metaToken && !remOk() && !sessOk() && !seenOk()) { setPrefs({ metaToken: "" }); showLogin(""); }
    else if (u0 && p.metaToken) {
      unlock(); /* the token is re-checked quietly; only a rejected token goes back to sign-in */
      verify(u0, p.metaToken).then(function (w) { /* access or switches changed since last time: save them and start the page again */
        var was = JSON.stringify([prefs().me, prefs().app]); setPrefs({ me: w.me, app: w.app }); drawFoot();
        if (was !== JSON.stringify([w.me, w.app])) { /* at most one reload a minute, so nothing can ever loop */
          var last = 0; try { last = +sessionStorage.getItem("xpm_rl") || 0; sessionStorage.setItem("xpm_rl", String(Date.now())); } catch (x) {}
          if (Date.now() - last > 60000) location.reload();
        }
      }, function (err) { if (err.message === "Incorrect username or password.") { setPrefs({ metaToken: "" }); lock(err.message, false); } });
    } else showLogin("");
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
