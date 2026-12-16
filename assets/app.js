(function () {
  "use strict";

  var D = window.SITE_DATA;
  var I = window.I18N;
  var COLORS = { goals: "#C0182F", assists: "#3A62A8", line: "#C0182F", milan: "#C0182F", usa: "#3A62A8" };
  var ZONE_COLORS = { cl: "#3A62A8", el: "#E07A1F", ecl: "#1F8A70", rel: "#C0182F", r16: "#1F8A70", po: "#E07A1F", out: "#9A9591" };

  /* ---------- language ---------- */
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var params = new URLSearchParams(location.search);
  var lang = params.get("lang") || store("lang") || ((navigator.language || "").toLowerCase().indexOf("it") === 0 ? "it" : "en");
  if (!I[lang]) lang = "en";

  function t(key, vars) {
    var s = (I[lang] && I[lang][key]) || I.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split("{" + k + "}").join(vars[k]); });
    return s;
  }
  function loc(v) { return v && typeof v === "object" && !Array.isArray(v) ? (v[lang] || v.en) : v; }
  function locale() { return lang === "it" ? "it-IT" : "en-GB"; }
  function num(n) { return new Intl.NumberFormat(locale()).format(n); }
  function compact(n) { return new Intl.NumberFormat(locale(), { notation: "compact", maximumFractionDigits: 2 }).format(n); }
  function dateStr(iso, opts) { return new Intl.DateTimeFormat(locale(), opts || { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function compLabel(c) {
    c = loc(c) || "";
    if (lang !== "it") return c;
    return c.replace(/MD (\d+)/, "$1ª giornata").replace("QF 1st leg", "quarti, andata").replace("QF 2nd leg", "quarti, ritorno");
  }

  /* ---------- live data merge (optional data/live.json) ---------- */
  function merge(live) {
    if (!live) return;
    ["fanPage", "athlete"].forEach(function (key) {
      var L = live[key], P = D[key];
      if (!L) return;
      ["followers", "following", "posts", "name", "bio", "source", "avatar", "fetchedAt", "prevFetchedAt"].forEach(function (k) { if (L[k] != null) P[k] = L[k]; });
      if (L.followers != null) P.followersApprox = false;
      if (L.history && L.history.length) {
        var byDate = {};
        (P.history || []).concat(L.history).forEach(function (h) { byDate[h.date] = h; });
        P.history = Object.keys(byDate).sort().map(function (d) { return byDate[d]; });
      }
      if (L.postsList && L.postsList.length) P.postsList = L.postsList;
    });
    if (live.fixtures && live.fixtures.length) {
      // live fixtures win over snapshot fixtures for the same team on the same day
      function key(f) { return f.team + "|" + String(f.date).slice(0, 10); }
      var seen = {};
      live.fixtures.forEach(function (f) { seen[key(f)] = true; });
      D.fixtures = D.fixtures.filter(function (f) { return !seen[key(f)]; }).concat(live.fixtures);
    }
    if (live.recentResults && live.recentResults.length) {
      // keep hand-written Pulisic notes (assets/data.js) for matches the feed has no note for
      var notes = {};
      D.recentResults.forEach(function (r) { if (r.pulisic) notes[r.date] = r.pulisic; });
      var fromFeed = live.recentResults.map(function (r) {
        return r.pulisic || !notes[r.date] ? r : Object.assign({}, r, { pulisic: notes[r.date] });
      });
      // the feed only has Serie A: keep hand-written cup / European results, newest first, same length as the feed
      var feedDates = {};
      fromFeed.forEach(function (r) { feedDates[r.date] = true; });
      var extra = D.recentResults.filter(function (r) { return !/serie a/i.test(r.comp || "") && !feedDates[r.date]; });
      D.recentResults = fromFeed.concat(extra).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; })
        .slice(0, Math.max(fromFeed.length, 5));
    }
    if (live.standings) Object.keys(live.standings).forEach(function (k) { D.standings[k] = live.standings[k]; });
    if (live.clubStats && live.clubStats.currentSeason) {
      var cur = D.clubStats.currentSeason, L2 = live.clubStats.currentSeason;
      ["asOf", "apps", "starts", "goals", "assists", "shots", "shotsOnTarget"].forEach(function (k) { if (L2[k] != null) cur[k] = L2[k]; });
      // fields the feed does not provide are hidden instead of showing stale numbers
      if (L2.apps == null) cur.apps = null;
      if (L2.starts == null) cur.starts = null;
      if (L2.shots == null) cur.shots = null;
      D.clubStats.seasons.forEach(function (x) { if (x.live) { x.apps = cur.apps; x.goals = cur.goals; x.assists = cur.assists; } });
    }
    if (live.clubStats && live.clubStats.milanTotals) D.clubStats.milanTotals = live.clubStats.milanTotals;
    if (live.intl && live.intl.caps) { D.player.caps = live.intl.caps; D.player.intlGoals = live.intl.goals; D.player.intlAsOf = live.intl.asOf; }
    if (live.pulisicLog) D.pulisicLog = live.pulisicLog;
    if (live.events) D.events = (D.events || []).concat(live.events);
    if (live.goals && live.goals.list && live.goals.list.length) {
      // the hand-checked archive in data.js is authoritative; the feed only adds matches played after it
      // (and fills in a minute when the archive has none for that match)
      var base = (D.goals && D.goals.list) || [], cut = (D.goals && D.goals.asOf) || "", byDay = {};
      base.forEach(function (g) { byDay[g.date] = g; });
      live.goals.list.forEach(function (g) {
        var cur = byDay[g.date];
        if (cur) { if (!(cur.minutes || []).length && (g.minutes || []).length) byDay[g.date] = Object.assign({}, cur, { minutes: g.minutes }); return; }
        if (g.date > cut) byDay[g.date] = g;
      });
      D.goals = { list: Object.keys(byDay).map(function (k) { return byDay[k]; }), asOf: live.goals.asOf || (D.goals && D.goals.asOf) };
    }
    if (live.updated && live.updated > D.updated) D.updated = live.updated;
  }

  /* ---------- static text ---------- */
  function applyStatic() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    document.querySelectorAll(".lang button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === lang)); });
    document.querySelectorAll("[data-toggle-table]").forEach(function (b) {
      b.textContent = $(b.dataset.toggleTable).hidden ? t("common.showTable") : t("common.hideTable");
    });
  }

  /* ---------- hero ---------- */
  function age(born) {
    var b = new Date(born), n = new Date(), a = n.getFullYear() - b.getFullYear();
    if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
    return a;
  }
  function renderHero() {
    var p = D.player;
    var facts = [
      [t("fact.age"), age(p.born)],
      [t("fact.club"), p.club],
      [t("fact.position"), loc(p.position)],
      [t("fact.contract"), dateStr(p.contractUntil, { month: "short", year: "numeric" })],
      [t("fact.coach"), p.clubCoach],
    ];
    $("heroFacts").innerHTML = facts.map(function (f) { return "<div><dt>" + esc(f[0]) + "</dt><dd>" + esc(f[1]) + "</dd></div>"; }).join("");
  }

  /* ---------- fixtures ---------- */
  function upcoming() {
    var now = Date.now() - 2 * 3600e3; // keep a match listed until ~2h after kick-off
    return D.fixtures.filter(function (f) { return new Date(f.date).getTime() > now; })
      .sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
  }
  function teamsHtml(f) {
    function nm(n) { return /milan|usa/i.test(n) && !/inter/i.test(n) ? '<span class="us">' + esc(n) + "</span>" : esc(n); }
    return nm(f.home) + " – " + nm(f.away);
  }
  var countdownTimer;
  function renderNext() {
    var box = $("nextMatch");
    var f = upcoming()[0];
    var head = '<h2 id="nextTitle" class="w-title">' + esc(t("next.title")) + "</h2>";
    clearInterval(countdownTimer);
    if (!f) { box.innerHTML = head + "<p>" + esc(t("next.none")) + "</p>"; return; }
    box.innerHTML = head +
      '<div class="next-teams">' + esc(f.home) + '<span class="vs">v</span>' + esc(f.away) + "</div>" +
      '<div class="countdown" id="countdown" aria-label="' + esc(t("next.kickoff")) + '"></div>' +
      '<p class="next-meta">' + esc(compLabel(f.comp)) + "<br>" + esc(dateStr(f.date, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })) +
      (f.timeTbc ? " (" + esc(t("matches.tbc")) + ")" : "") + (f.venue ? "<br>" + esc(f.venue) : "") + "</p>";
    function tick() {
      var ms = Math.max(0, new Date(f.date) - Date.now());
      if (Date.now() - new Date(f.date) > 2 * 3600e3) { renderNext(); renderFixtures(); renderMiniFixtures(); return; }
      if (ms === 0) { var el0 = $("countdown"); if (el0) el0.innerHTML = '<span class="live-now">' + esc(t("next.live")) + "</span>"; return; }
      var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
      var el = $("countdown");
      if (el) el.innerHTML = d + "<small>" + t("next.days") + "</small> " + h + "<small>" + t("next.hours") + "</small> " + m + "<small>" + t("next.min") + "</small>";
    }
    tick();
    countdownTimer = setInterval(tick, 30000);
  }

  var filter = "all";
  var fixturesOpen = false;
  function renderFixtures() {
    var all = upcoming().filter(function (f) { return filter === "all" || f.team === filter; });
    var list = fixturesOpen ? all : all.slice(0, 5);
    var more = $("fixturesMore");
    if (more) { more.hidden = all.length <= 5; more.textContent = fixturesOpen ? t("common.showLess") : t("common.showAll", { n: all.length }); }
    $("fixtures").innerHTML = list.length ? list.map(function (f) {
      return '<li class="fixture">' +
        '<div class="fx-date">' + esc(dateStr(f.date, { weekday: "short", day: "numeric", month: "short" })) +
        "<small>" + (f.timeTbc ? esc(t("matches.tbc")) : esc(dateStr(f.date, { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }))) + "</small></div>" +
        '<div class="fx-teams">' + teamsHtml(f) + '<span class="fx-comp">' + esc(compLabel(f.comp)) + (f.venue ? " · " + esc(f.venue) : "") + "</span></div>" +
        '<span class="badge ' + f.team + '">' + (f.team === "usa" ? "USA" : "Milan") + "</span></li>";
    }).join("") : '<li class="empty fixture">' + esc(t("matches.empty")) + "</li>";

    $("results").innerHTML = D.recentResults.map(function (r) {
      return '<li class="result"><span class="when">' + esc(dateStr(r.date, { day: "numeric", month: "short" })) + " · " + esc(compLabel(r.comp)) + "</span>" +
        "<span>" + esc(r.home) + " – " + esc(r.away) + (r.pulisic ? '<span class="cp">Pulisic: ' + esc(loc(r.pulisic)) + "</span>" : "") + "</span>" +
        '<span class="score">' + esc(r.score) + "</span></li>";
    }).join("");
  }

  /* ---------- standings ---------- */
  var comp = "serieA";
  function zoneOf(pos, zones) {
    for (var z in zones) if (pos >= zones[z][0] && pos <= zones[z][1]) return z;
    return null;
  }
  function renderStandings() {
    var s = D.standings[comp];
    if (!s) { $("standings").innerHTML = ""; return; }
    var rows = s.rows.map(function (r, i) { return r.length === 7 ? r : [i + 1].concat(r); });
    var html = '<div class="standings-wrap"><table><caption>' + esc(s.label) + " — " + esc(loc(s.note) || "") + ". " + esc(t("tables.asOf", { date: dateStr(s.asOf) })) + "</caption>" +
      "<thead><tr><th>#</th><th>" + t("tables.team") + '</th><th title="Played">' + t("tables.p") + "</th><th>" + t("tables.w") + "</th><th>" + t("tables.d") + "</th><th>" + t("tables.l") + "</th><th>" + t("tables.pts") + "</th></tr></thead><tbody>";
    var prev = 0;
    rows.forEach(function (r) {
      if (r[0] - prev > 1 && prev) html += '<tr class="gap"><td colspan="7">⋯</td></tr>';
      prev = r[0];
      var z = zoneOf(r[0], s.zones);
      html += '<tr class="' + (/milan/i.test(r[1]) && !/inter/i.test(r[1]) ? "is-milan" : "") + '">' +
        '<td style="--zone:' + (z ? ZONE_COLORS[z] : "transparent") + '">' + r[0] + "</td><td>" + esc(r[1]) + "</td><td>" + r[2] + "</td><td>" + r[3] + "</td><td>" + r[4] + "</td><td>" + r[5] + '</td><td class="pts">' + r[6] + "</td></tr>";
    });
    html += "</tbody></table></div><div class=\"zones\">" + Object.keys(s.zones).map(function (z) {
      return '<span><i style="background:' + ZONE_COLORS[z] + '"></i>' + esc(t("zone." + z)) + "</span>";
    }).join("") + "</div>";
    $("standings").innerHTML = html;
  }

  /* ---------- tooltip ---------- */
  var tip = $("tooltip");
  function showTip(html, x, y) {
    tip.innerHTML = html; tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var left = Math.min(window.innerWidth - w - 8, x + 14), top = y - h - 12;
    if (top < 8) top = y + 16;
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  function hideTip() { tip.hidden = true; }

  /* ---------- shared SVG helpers ---------- */
  function svgEl(name, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  function niceTicks(min, max, n) {
    var span = max - min || Math.abs(max) || 1, step = Math.pow(10, Math.floor(Math.log10(span / n)));
    var err = span / n / step;
    step *= err >= 7.5 ? 10 : err >= 3 ? 5 : err >= 1.5 ? 2 : 1;
    var lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (var v = lo; v <= hi + step / 2; v += step) out.push(v);
    return out;
  }
  function sortedHistory(p) { return (p.history || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }

  /* followers gained or lost since yesterday's last update (one history point is kept per day) */
  var PEOPLE_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-7 1.7-7 4.5V20h14v-2.5C16 14.7 12.3 13 9 13zm7.5-2.2a3.3 3.3 0 1 0-1.1-6.4A5.9 5.9 0 0 1 16.5 9a5.9 5.9 0 0 1-1.1 3.6 3.3 3.3 0 0 0 1.1-1.8zM17.6 13.1A5.9 5.9 0 0 1 18 15v5h4v-2.5c0-2.2-2.2-3.7-4.4-4.4z"/></svg>';
  function followerDelta(p) {
    if (p.followers == null) return "";
    var today = (p.fetchedAt ? String(p.fetchedAt) : new Date().toISOString()).slice(0, 10);
    var prev = sortedHistory(p).filter(function (h) { return h.date < today && h.followers != null; }).pop();
    if (!prev) return "";
    var diff = p.followers - prev.followers;
    var y = new Date(Date.parse(today + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
    var when = prev.date === y ? t("ig.sinceYesterday") : t("ig.change", { d: "", date: dateStr(prev.date) }).trim();
    var cls = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
    var val = diff > 0 ? "+" + num(diff) : diff < 0 ? "−" + num(-diff) : "±0";
    return '<li class="ig-delta ' + cls + '" title="' + esc(t("fan.followers")) + '">' + PEOPLE_ICON +
      '<b>' + val + "</b><span>" + esc(when) + "</span></li>";
  }

  /* ---------- followers line chart (reused for any profile) ---------- */
  function lineChart(hostId, tableId, noteId, hist) {
    var host = $(hostId);
    host.innerHTML = "";
    var W = 640, H = 230, m = { t: 16, r: 18, b: 28, l: 56 };
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
    host.appendChild(svg);
    host.setAttribute("aria-label", hist.map(function (h) { return dateStr(h.date) + " " + num(h.followers); }).join("; "));
    if (!hist.length) return;
    var xs = hist.map(function (h) { return new Date(h.date).getTime(); }), ys = hist.map(function (h) { return h.followers; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    if (x0 === x1) { x0 -= 864e5 * 15; x1 += 864e5 * 15; }
    var yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys), pad = Math.max((yMax - yMin) * 0.25, yMax * 0.01);
    var ticks = niceTicks(yMin - pad, yMax + pad, 4), y0 = ticks[0], y1 = ticks[ticks.length - 1];
    function X(v) { return m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r); }
    function Y(v) { return H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b); }
    var g = svgEl("g", { class: "grid" }), ax = svgEl("g", { class: "axis" });
    ticks.forEach(function (v) {
      g.appendChild(svgEl("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
      var tx = svgEl("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }); tx.textContent = compact(v); ax.appendChild(tx);
    });
    var labelIdx = hist.length <= 6 ? hist.map(function (_, i) { return i; }) : [0, Math.floor(hist.length / 2), hist.length - 1];
    labelIdx.forEach(function (i) {
      var anchor = hist.length === 1 ? "middle" : i === 0 ? "start" : i === hist.length - 1 ? "end" : "middle";
      var tx = svgEl("text", { x: X(xs[i]), y: H - 8, "text-anchor": anchor });
      tx.textContent = dateStr(hist[i].date, { day: "numeric", month: "short" }); ax.appendChild(tx);
    });
    svg.appendChild(g); svg.appendChild(ax);
    var d = hist.map(function (h, i) { return (i ? "L" : "M") + X(xs[i]).toFixed(1) + " " + Y(h.followers).toFixed(1); }).join(" ");
    svg.appendChild(svgEl("path", { d: d, fill: "none", stroke: COLORS.line, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    hist.forEach(function (h, i) {
      svg.appendChild(svgEl("circle", { cx: X(xs[i]), cy: Y(h.followers), r: 4.5, fill: h.estimated ? "#fff" : COLORS.line, stroke: h.estimated ? COLORS.line : "#fff", "stroke-width": 2 }));
    });
    var last = hist[hist.length - 1];
    var lbl = svgEl("text", { class: "lbl", x: X(xs[xs.length - 1]) + (hist.length === 1 ? 0 : -8), y: Y(last.followers) - 12, "text-anchor": hist.length === 1 ? "middle" : "end" });
    lbl.textContent = num(last.followers); svg.appendChild(lbl);
    var cross = svgEl("line", { y1: m.t, y2: H - m.b, stroke: "#9A9591", "stroke-width": 1, visibility: "hidden" });
    svg.appendChild(cross);
    var hit = svgEl("rect", { x: m.l, y: 0, width: W - m.l - m.r, height: H, fill: "transparent" });
    svg.appendChild(hit);
    hit.addEventListener("pointermove", function (ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W, best = 0;
      xs.forEach(function (v, i) { if (Math.abs(X(v) - px) < Math.abs(X(xs[best]) - px)) best = i; });
      cross.setAttribute("x1", X(xs[best])); cross.setAttribute("x2", X(xs[best])); cross.setAttribute("visibility", "visible");
      var h = hist[best];
      showTip(esc(dateStr(h.date)) + "<br><b>" + num(h.followers) + "</b> " + esc(t("ig.followers")) + (h.estimated ? " (" + esc(t("ig.est")) + ")" : ""), ev.clientX, ev.clientY);
    });
    hit.addEventListener("pointerleave", function () { cross.setAttribute("visibility", "hidden"); hideTip(); });
    $(tableId).innerHTML = "<table><thead><tr><th>" + t("chart.date") + "</th><th>" + t("chart.followers") + "</th></tr></thead><tbody>" +
      hist.map(function (h) { return "<tr><td>" + esc(dateStr(h.date)) + (h.estimated ? " (" + esc(t("ig.est")) + ")" : "") + "</td><td>" + num(h.followers) + "</td></tr>"; }).join("") + "</tbody></table>";
    if ($(noteId)) $(noteId).textContent = "";
  }

  /* ---------- Instagram embeds ---------- */
  var embedLoaded = false;
  function loadEmbed() {
    if (window.instgrm) { window.instgrm.Embeds.process(); return; }
    if (embedLoaded) return;
    embedLoaded = true;
    var s = document.createElement("script"); s.async = true; s.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(s);
  }
  function profileUrl(h) { return "https://www.instagram.com/" + h + "/"; }
  function profileFallback(h, height) {
    return '<div class="ig-frame"><iframe src="' + profileUrl(h) + 'embed/" title="@' + esc(h) + '" loading="lazy" style="height:' + height + 'px"></iframe></div>' +
      '<p class="chart-note">' + esc(t("fan.embedFallback")) + ' <a href="' + profileUrl(h) + '" target="_blank" rel="noopener">' + esc(t("fan.open", { h: h })) + "</a></p>";
  }
  function bioHtml(line) {
    return esc(line).replace(/@([A-Za-z0-9._]+)/g, function (_, u) { return '<a href="' + profileUrl(u) + '" target="_blank" rel="noopener">@' + u + "</a>"; });
  }

  /* one post: image tile when an image URL is known, else an official embed */
  function tileHtml(p, big, tr) {
    var meta = '<span class="tile-meta">' +
      (p.likes != null ? "<span>♥ " + compact(p.likes) + "</span>" : "") +
      (p.comments != null ? "<span>💬 " + compact(p.comments) + "</span>" : "") + "</span>";
    var kind = p.type === "VIDEO" ? '<span class="tile-kind">▶ ' + esc(t("fan.video")) + "</span>" : "";
    var alt = (p.caption || "").slice(0, 120);
    var media = p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(alt) + '" loading="lazy" referrerpolicy="no-referrer">' : '<span class="tile-noimg">' + esc(alt || dateStr(p.date)) + "</span>";
    var trend = "";
    if (tr) {
      trend = '<span class="tile-trend' + (tr.rank <= 3 ? " lead" : "") + '">' + (tr.rank <= 3 ? '<b>#' + tr.rank + "</b>" : "") +
        "+" + num(tr.gain) + " ♥" + (tr.isNew ? " · " + esc(t("trend.new")) : "") + "</span>";
    }
    return '<a class="tile' + (big ? " big" : "") + (tr && tr.rank <= 3 ? " is-lead" : "") + '" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + media + kind + trend +
      '<span class="tile-foot"><span class="tile-date">' + esc(dateStr(p.date, { day: "numeric", month: "short" })) + "</span>" + meta + "</span></a>";
  }
  function embedHtml(p) {
    return '<div class="embed-cell"><blockquote class="instagram-media" data-instgrm-permalink="' + esc(p.url) + '" data-instgrm-version="14"><a href="' + esc(p.url) + '">' + esc(p.url) + "</a></blockquote>" +
      (p.likes != null ? '<p class="embed-meta">♥ ' + num(p.likes) + (p.comments != null ? " · 💬 " + num(p.comments) : "") + "</p>" : "") + "</div>";
  }

  /* ---------- FAN PAGE (main section) ---------- */
  var FEED_FIRST = 13, feedSort = "date", feedShown = FEED_FIRST; // 13 = one 2x2 tile + 12 tiles fills a 4-column grid
  function fanPosts() { return (D.fanPage.postsList || []).slice(); }

  function renderFanHead() {
    var f = D.fanPage, h = f.handle, url = profileUrl(h);
    $("fanTitle").textContent = "@" + h;
    $("fanAvatarLink").href = url; $("fanFollow").href = url;
    renderAvatars(f);
    $("fanName").textContent = f.name + " — " + loc(f.category);
    var counts = [
      [num(f.posts), t("fan.posts")],
      [(f.followersApprox ? "≈ " : "") + num(f.followers), t("fan.followers")],
      [num(f.following), t("fan.following")],
    ];
    var delta = followerDelta(f);
    $("fanCounts").innerHTML = counts.map(function (c) { return "<li><strong>" + esc(c[0]) + "</strong> " + esc(c[1]) + "</li>"; }).join("") + delta;
    var bio = (f.bio || []).filter(function (l) { return /@[A-Za-z0-9._]+/.test(l); });
    if (!bio.length && f.bio && f.bio.length) bio = [f.bio[0]];
    $("fanBio").innerHTML = bio.map(function (l) { return "<p>" + bioHtml(l) + "</p>"; }).join("");
  }

  /* coin avatar: striped "11" flips over to the real profile picture once it has loaded */
  var coinShown = null;
  function renderAvatars(f) {
    var coin = $("fanCoin"), back = $("fanCoinBack");
    if (!coin || !f.avatar) return;
    if (coinShown === f.avatar) return; // already loaded; keep state across language switches
    var i = new Image();
    i.alt = "@" + f.handle; i.referrerPolicy = "no-referrer"; i.decoding = "async";
    i.onload = function () {
      back.innerHTML = ""; back.appendChild(i); coinShown = f.avatar;
      setTimeout(function () { coin.classList.add("flipped"); }, 700);
    };
    i.src = f.avatar;
  }

  /* hero photo card: the fan page's most-liked post of the last 7 days (else the latest with an image) */
  function renderHeroCard() {
    var card = $("heroCard");
    if (!card) return;
    var posts = fanPosts().filter(function (p) { return p.image; });
    if (!posts.length) { card.hidden = true; return; }
    var newest = posts.reduce(function (m, p) { return p.date > m ? p.date : m; }, "");
    var weekAgo = new Date(new Date(newest) - 7 * 864e5).toISOString().slice(0, 10);
    var week = posts.filter(function (p) { return p.date >= weekAgo && p.likes != null; });
    var pick, label;
    if (week.length) { pick = week.sort(function (a, b) { return b.likes - a.likes; })[0]; label = t("hero.cardLabel"); }
    else { pick = posts.sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0]; label = t("hero.cardLatest"); }
    var img = new Image();
    img.alt = (pick.caption || "").slice(0, 120); img.referrerPolicy = "no-referrer"; img.decoding = "async";
    img.onload = function () { card.hidden = false; };
    img.onerror = function () { card.hidden = true; };
    $("heroCardImg").innerHTML = ""; $("heroCardImg").appendChild(img);
    img.src = pick.image;
    card.href = pick.url;
    $("heroCardLabel").textContent = label;
    $("heroCardLikes").textContent = pick.likes != null ? "♥ " + num(pick.likes) : "";
  }

  /* banner for a goal or assist in the last 48 hours (Milan from the Serie A feed, USA from Wikipedia's goal count) */
  /* Where the goal banner and the "On this day" tile go:
     ≥1280px  the slot next to the 11 holds the goal tile if there is one, otherwise "On this day";
     901–1279 the goal banner sits above the top-post card and "On this day" is left out (no room);
     ≤900     the goal banner is a strip at the top and "On this day" takes the empty space beside the 11. */
  var MQ_WIDE = window.matchMedia ? window.matchMedia("(min-width: 1080px)") : null;
  var MQ_MOBILE = window.matchMedia ? window.matchMedia("(max-width: 900px)") : null;
  function placeHeroSlots() {
    var ev = $("heroEvent"), otd = $("heroOtd"), num = document.querySelector(".hero-num-col"), col = document.querySelector(".hero-cardcol");
    if (!ev || !num || !col) return;
    var wide = MQ_WIDE && MQ_WIDE.matches, mobile = MQ_MOBILE && MQ_MOBILE.matches, hasEv = !ev.hidden;
    // 1080px and up: fresh goal and "On this day" share the space beside the 11 (goal on top);
    // narrower screens: the goal pill sits above the top post
    if (wide) { if (ev.parentNode !== num || ev.nextElementSibling !== otd) num.insertBefore(ev, otd || num.firstChild); }
    else if (ev.parentNode !== col) col.insertBefore(ev, col.firstChild);
    if (otd) otd.classList.toggle("otd-off", !otdItems.length);
    var showOtd = otd && !otd.hidden && otdItems.length;
    num.classList.toggle("side-two", wide && hasEv && !!showOtd);
    if (showOtd) fitOtdText();
  }
  [MQ_WIDE, MQ_MOBILE].forEach(function (mq) {
    if (mq) (mq.addEventListener ? mq.addEventListener("change", placeHeroSlots) : mq.addListener(placeHeroSlots));
  });

  /* "On this day": curated milestones + every Milan goal, matched on today's month and day */
  var otdItems = [], otdIdx = 0, otdTimer = null;
  // the minute only matters when it is a story: very early (≤5'), late (85'+) or a penalty
  function goalFact(n, opp, mins) {
    var info = mins.map(function (x) {
      var base = parseInt(x, 10), clean = String(x).replace(/\s*\(pen\.?\)/i, "");
      return { base: base, min: clean, pen: /pen/i.test(x), early: base <= 5, late: base >= 85 };
    });
    if (n === 1 && info.length === 1) {
      var g = info[0];
      if (g.pen && g.late) return t("otd.goalLatePen", { opp: opp, min: g.min });
      if (g.pen) return t("otd.goalPen", { opp: opp });
      if (g.early) return t("otd.goalEarly", { opp: opp, m: g.base });
      if (g.late) return t("otd.goalLate", { opp: opp, min: g.min });
      return t("otd.goal", { opp: opp });
    }
    var text = t(n >= 3 ? "otd.hat" : n === 2 ? "otd.brace" : "otd.goal", { opp: opp });
    if (info.some(function (x) { return x.pen; })) text += t("otd.withPen");
    var notable = info.filter(function (x) { return x.early || x.late; }).map(function (x) { return x.min; });
    if (notable.length) text += " (" + notable.join(", ") + ")";
    return text;
  }
  function otdPool() {
    var pool = (D.history || []).map(function (h) { return { d: h.d, t: h.t, text: h[lang] || h.en }; });
    var seen = {};
    pool.forEach(function (h) { seen[h.d] = true; });
    var ast = {};
    ((D.assists && D.assists.list) || []).forEach(function (a) { ast[a.date] = a; });
    ((D.goals && D.goals.list) || []).forEach(function (g) {
      if (seen[g.date]) return;
      var n = goalCount(g), opp = /milan/i.test(g.home) ? g.away : g.home, a = ast[g.date];
      var text = goalFact(n, opp, g.minutes || []);
      if (a) text += t(a.n > 1 ? "otd.andAst2" : "otd.andAst");
      seen[g.date] = true;
      pool.push({ d: g.date, t: "milan", text: text });
    });
    Object.keys(ast).forEach(function (d) {
      if (seen[d]) return;
      var a = ast[d];
      pool.push({ d: d, t: "milan", text: t(a.n > 1 ? "otd.assist2" : "otd.assist", { opp: a.opp }) });
    });
    return pool;
  }
  function renderOtd() {
    var el = $("heroOtd");
    if (!el) return;
    var now = new Date(), y = now.getFullYear(), pool = otdPool();
    function md(dt) { return (dt.getMonth() + 1) * 100 + dt.getDate(); }
    var today = md(now), week = false;
    var items = pool.filter(function (h) { return +h.d.slice(0, 4) < y && +h.d.slice(5, 7) * 100 + +h.d.slice(8, 10) === today; });
    if (!items.length) {
      // nothing on this exact day: the closest date within three days either side
      for (var k = 1; k <= 3 && !items.length; k++) {
        [-k, k].forEach(function (off) {
          if (items.length) return;
          var dd = new Date(now.getTime() + off * 864e5), m = md(dd);
          items = pool.filter(function (h) { return +h.d.slice(0, 4) < y && +h.d.slice(5, 7) * 100 + +h.d.slice(8, 10) === m; });
        });
      }
      week = items.length > 0;
    }
    items.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    otdItems = items; otdIdx = 0;
    if (otdTimer) { clearTimeout(otdTimer); otdTimer = null; }
    if (!items.length) { el.hidden = true; placeHeroSlots(); return; }
    $("otdLabel").textContent = week ? t("otd.week") : t("otd.today");
    el.dataset.week = week ? "1" : "";
    $("otdDots").innerHTML = items.length > 1 ? items.map(function () { return "<i></i>"; }).join("") : "";
    showOtd(0, false);
    el.hidden = false;
    placeHeroSlots();
    if (items.length > 1) scheduleOtd();
  }
  var otdPaused = false;
  window.CP11 = {
    t: function (k, v) { return t(k, v); },
    lang: function () { return lang; },
    locale: function () { return locale(); },
    otd: function () {
      var h = otdItems[otdIdx], el = $("heroOtd");
      if (!h || !el || el.hidden) return null;
      return { d: h.d, type: h.t, text: h.text, week: !!el.dataset.week, label: $("otdLabel").textContent };
    },
    pauseOtd: function (on) { otdPaused = !!on; },
    milestone: function () { var ms = milestoneInfo(); return msActive(ms) ? msStoryItem(ms) : null; }
  };
  function scheduleOtd() {
    if (otdTimer) clearTimeout(otdTimer);
    otdTimer = setTimeout(function () {
      if (otdPaused) { scheduleOtd(); return; }
      showOtd((otdIdx + 1) % otdItems.length, true);
      setTimeout(scheduleOtd, 720);                       // after the flip, when the new text has been measured
    }, Math.max(6000, otdScrollMs + 400));
  }
  function fillOtd(i) {
    var h = otdItems[i], yrs = new Date().getFullYear() - +h.d.slice(0, 4);
    var el = $("heroOtd");
    el.className = el.className.replace(/\botd-t-\w+/g, "").trim() + " otd-t-" + h.t;
    $("otdYear").textContent = $("heroOtd").dataset.week ? dateStr(h.d) : h.d.slice(0, 4);
    $("otdAgo").textContent = yrs === 1 ? t("otd.ago1") : t("otd.ago", { n: yrs });
    $("otdText").innerHTML = "<span>" + esc(h.text) + "</span>"; $("heroOtd").title = h.text;
    [].forEach.call($("otdDots").children, function (d, k) { d.className = k === i ? "on" : ""; });
    fitOtdText();
  }
  // as many lines of text as the tile has room for (the tile's height is set by the 11, not by its text)
  // the tile's height is set by the 11, not by its text: the text gets as many whole lines as fit,
  // and if it is longer it scrolls slowly up (like a news ticker) and back down, never cut off
  var otdScrollMs = 0;
  function fitOtdText() {
    var tx = $("otdText"), face = $("otdFace"), inner = tx && tx.firstElementChild;
    otdScrollMs = 0;
    if (!tx || !face || !inner) return;
    tx.style.height = ""; tx.style.overflowY = ""; tx.classList.remove("otd-roll", "otd-fit"); inner.style.animation = "";
    var tile = $("heroOtd");
    if (!tx.offsetParent || getComputedStyle(tile).contain.indexOf("strict") < 0 && !/side-two/.test((tile.parentNode || {}).className || "")) return;
    tx.classList.add("otd-fit");
    var lh = parseFloat(getComputedStyle(tx).lineHeight) || 14;
    var room = face.offsetTop + face.offsetHeight - tx.offsetTop;   // offsets ignore the flip transform
    var lines = Math.max(1, Math.floor((room + 1) / lh)), h = lines * lh;
    tx.style.height = h + "px";
    var dist = inner.scrollHeight - h;
    if (dist < 2) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { tx.style.overflowY = "auto"; return; }
    var move = Math.max(1600, dist / 16 * 1000);          // ~16 px per second
    otdScrollMs = 1400 + move + 1600;                      // pause on top, roll, pause at the end
    tx.style.setProperty("--roll", -Math.ceil(dist + 2) + "px");
    tx.classList.add("otd-roll");
    var single = otdItems.length < 2;
    inner.style.animation = "otdRoll " + Math.round(otdScrollMs + (single ? 900 : 0)) + "ms linear " + (single ? "infinite" : "1 forwards");
  }
  window.addEventListener("resize", function () { if (otdItems.length) fitOtdText(); });
  if (document.fonts) {
    var refitOtd = function () { if (otdItems.length) fitOtdText(); };
    if (document.fonts.ready) document.fonts.ready.then(refitOtd);
    if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", refitOtd);
  }
  // and whenever the tile itself changes size (images loading, the column settling, rotating the phone)
  if (window.ResizeObserver && $("heroOtd")) {
    var otdRaf = 0, otdSize = "";
    new ResizeObserver(function (en) {
      var r = en[0].contentRect, k = Math.round(r.width) + "x" + Math.round(r.height);
      if (k === otdSize) return; otdSize = k;
      cancelAnimationFrame(otdRaf); otdRaf = requestAnimationFrame(function () { if (otdItems.length) fitOtdText(); });
    }).observe($("heroOtd"));
  }
  function showOtd(i, animate) {
    otdIdx = i;
    var face = $("otdFace"), reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduce) { fillOtd(i); return; }
    // flip: the face turns away, the next event is written on its back, it turns back in
    face.classList.add("flip-out");
    setTimeout(function () { fillOtd(i); face.classList.remove("flip-out"); face.classList.add("flip-in");
      setTimeout(function () { face.classList.remove("flip-in"); }, 360); }, 340);
  }

  function renderHeroEvent() {
    var el = $("heroEvent");
    if (!el) return;
    // a club event counts from its match day, not from when the feed noticed it (scorers can arrive days late)
    function evRef(e) { return e.date ? Date.parse(e.date + "T12:00:00Z") : Date.parse(e.at); }
    var ev = (D.events || []).filter(function (e) { return Date.now() >= Date.parse(e.at) && Date.now() - evRef(e) < 2 * 864e5; })
      .sort(function (a, b) { return evRef(b) - evRef(a) || Date.parse(b.at) - Date.parse(a.at); })[0];
    if (!ev) { el.hidden = true; placeHeroSlots(); return; }
    var who = t(ev.team === "usa" ? "ev.usa" : "ev.milan"), parts = [], meta = [];
    function short(d) { return new Date(d + "T12:00:00Z").toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); }
    if (ev.g) parts.push(ev.g >= 3 ? t("ev.hat") : ev.g === 2 ? t("ev.brace") : t("ev.goal"));
    if (ev.a) parts.push(ev.a > 1 ? t("ev.assists", { n: ev.a }) : t("ev.assist"));
    if (!parts.length) { el.hidden = true; return; }
    var title = parts.join(" + ") + " " + t("ev.for", { team: who });
    if (ev.team === "usa") {
      var at = Date.parse(ev.at), fx = D.fixtures.filter(function (f) {
        var k = Date.parse(f.date); return f.team === "usa" && k <= at && k > at - 4 * 864e5;
      }).sort(function (a, b) { return Date.parse(b.date) - Date.parse(a.date); })[0];
      if (fx) meta.push(short(fx.date.slice(0, 10)), t("ev.vs", { opp: /usa/i.test(fx.home) ? fx.away : fx.home }));
      else meta.push(short(ev.at.slice(0, 10)));
      if (ev.total) meta.push(t("ev.usTotal", { n: ev.total }));
    } else {
      meta.push(short(ev.date), ev.home + " – " + ev.away + (ev.score ? " " + ev.score : ""));
    }
    // "fresh" for the first 6 hours: the mark ripples like a ball hitting the net
    el.className = "hero-event " + (ev.team === "usa" ? "usa" : "milan") + (Date.now() - Date.parse(ev.at) < 6 * 3600e3 ? " fresh" : "");
    $("heroEventTitle").textContent = title;
    $("heroEventMeta").textContent = meta.join(" · ");
    el.href = ev.team === "usa" ? "#profile" : "#goals";
    el.hidden = false;
    placeHeroSlots();
  }

  /* "new post" ribbon: shown while the fan page's newest post is under 24h old */
  function postTime(p) { return Date.parse(p.ts || (p.date + "T12:00:00Z")); }
  function agoStr(ms) {
    var h = Math.floor(ms / 3600e3);
    if (h < 1) return t("new.justNow");
    return t("new.hoursAgo", { n: h });
  }
  function renderHeroNew() {
    var el = $("heroNew");
    if (!el) return;
    var posts = fanPosts();
    if (!posts.length) { el.hidden = true; return; }
    var p = posts.sort(function (a, b) { return postTime(b) - postTime(a); })[0];
    var age = Date.now() - postTime(p);
    if (!(age < 864e5) || age < -36e5) { el.hidden = true; return; }
    el.href = p.url;
    $("heroNewLabel").textContent = p.type === "VIDEO" ? t("new.reel") : t("new.post");
    $("heroNewAgo").textContent = p.ts ? agoStr(Math.max(0, age)) : t("new.today");
    var box = $("heroNewImg"); box.innerHTML = "";
    if (p.image) {
      var img = new Image(); img.alt = ""; img.referrerPolicy = "no-referrer"; img.decoding = "async";
      img.onerror = function () { box.innerHTML = ""; };
      box.appendChild(img); img.src = p.image;
    }
    el.hidden = false;
  }

  /* achievements badge: goals and assists for Milan, with the next round milestone */
  // matches outside Serie A (cups, Europe) are logged by hand in data.js; the automatic log wins on the same date
  function withManualLog() {
    var log = {}, auto = D.pulisicLog || {}, man = D.manualLog || {};
    Object.keys(man).forEach(function (d) { log[d] = man[d]; });
    Object.keys(auto).forEach(function (d) { log[d] = auto[d]; });
    return log;
  }
  function milanKnownGoals() {
    var tot = D.clubStats.milanTotals || {}, g = tot.goals || 0, log = withManualLog();
    Object.keys(log).forEach(function (d) { if (!tot.asOf || d > tot.asOf) g += log[d].g || 0; });
    return g;
  }
  function milanCareer() {
    var tot = D.clubStats.milanTotals || {}, g = tot.goals || 0, a = tot.assists || 0;
    var log = withManualLog();
    Object.keys(log).forEach(function (d) { if (!tot.asOf || d > tot.asOf) { g += log[d].g || 0; a += log[d].a || 0; } });
    var G = D.goals;
    if (G && !G.partial && G.list) {
      var lt = G.list.reduce(function (n, x) { return n + goalCount(x); }, 0);
      if (lt > g) g = lt;
    }
    return { goals: g, assists: a };
  }
  /* the big numbers count up from zero the first time the badge is shown */
  var counted = false;
  function countUp(root) {
    if (counted || !root.querySelector(".ach-n")) return;
    counted = true;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !window.requestAnimationFrame) return;
    var start = null, dur = 1400;
    function step(ts) {
      if (start === null) start = ts;
      var k = Math.min(1, (ts - start) / dur), e = 1 - Math.pow(1 - k, 3);
      // re-query each frame: the badge may be re-rendered when live data arrives mid-animation
      [].forEach.call(root.querySelectorAll(".ach-n"), function (n) { n.textContent = Math.round((+n.getAttribute("data-to") || 0) * e); });
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  /* ---------- round-number milestone (every 50 goals for Milan) ----------
     Shown for two days from the match day: a celebration over the badge for a few seconds,
     a small chip in the badge to replay it, and a story card (assets/story.js).
     Preview any time with ?milestone in the address. */
  var MS_STEP = 50, msCel = null, msTimer = null, msPlayed = false;
  function msPreview() { return /[?&#]milestone\b/.test(location.search + location.hash); }
  function milestoneInfo() {
    var tot = D.clubStats.milanTotals || {}, g = tot.goals || 0, log = withManualLog(), hit = null, last = null;
    Object.keys(log).filter(function (d) { return !tot.asOf || d > tot.asOf; }).sort().forEach(function (d) {
      var add = log[d].g || 0;
      if (!add) return;
      var before = g; g += add; last = { date: d, before: before, after: g };
      var m = Math.floor(g / MS_STEP) * MS_STEP;
      if (m > before && m > 0) hit = { n: m, date: d, before: before };
    });
    if (!hit && msPreview() && last) hit = { n: (Math.floor(last.before / MS_STEP) + 1) * MS_STEP, date: last.date, before: last.after - 1, preview: true };
    if (!hit) return null;
    var gl = ((D.goals && D.goals.list) || []).filter(function (x) { return x.date === hit.date; })[0];
    var rr = (D.recentResults || []).filter(function (x) { return x.date === hit.date; })[0];
    var m0 = gl || rr || {};
    hit.home = m0.home || ""; hit.away = m0.away || ""; hit.score = m0.score || ""; hit.comp = m0.comp || "";
    var mins = (gl && gl.minutes) || [];
    hit.minute = mins[Math.max(0, hit.n - hit.before - 1)] || mins[0] || "";
    return hit;
  }
  function msActive(ms) {
    if (!ms) return false;
    if (ms.preview) return true;
    var now = Date.now(), day = Date.parse(ms.date + "T00:00:00Z");
    return now >= day - 3 * 3600e3 && now - Date.parse(ms.date + "T12:00:00Z") < 2 * 864e5;
  }
  function msMatchLine(ms, withDate) {
    var parts = [];
    if (withDate) parts.push(new Date(ms.date + "T12:00:00Z").toLocaleDateString(locale(), { day: "numeric", month: "short", timeZone: "UTC" }));
    if (ms.home) parts.push(ms.home + " – " + ms.away + (ms.score && withDate !== "short" ? " " + ms.score : ""));
    if (ms.minute) parts.push(ms.minute);
    return parts.join(" · ");
  }
  function msStoryItem(ms) {
    return { kind: "milestone", n: ms.n, d: ms.date, text: t("ms.text", { n: ms.n }),
      match: [ms.home ? ms.home + " – " + ms.away + (ms.score ? " " + ms.score : "") : "", ms.minute, ms.comp].filter(Boolean).join(" · ") };
  }
  function msDecorate(el) {
    var ms = milestoneInfo();
    if (!msActive(ms)) return;
    var head = el.querySelector(".ach-head");
    if (head && !head.querySelector(".ach-ms")) {
      var chip = document.createElement("button");
      chip.type = "button"; chip.className = "ach-ms"; chip.title = t("ms.replay");
      chip.innerHTML = '<span aria-hidden="true">★</span> ' + ms.n;
      head.appendChild(chip);
    }
    if (msCel) el.appendChild(msCel);
  }
  function msConfetti(cv) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !cv.getContext || !window.requestAnimationFrame) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    var c = cv.getContext("2d"); c.scale(dpr, dpr);
    var cols = ["#FF4B5F", "#C0182F", "#FFFFFF", "#FFD166", "#FF4B5F"], ps = [], t0 = null;
    function burst(x, y, n, dir) {
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + dir * (0.15 + Math.random() * 0.65), v = 4 + Math.random() * 5.5;
        ps.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - .5) * .35,
          w: 4 + Math.random() * 5, h: 7 + Math.random() * 6, col: cols[i % cols.length], life: 1 });
      }
    }
    burst(0, h, 55, 1); burst(w, h, 55, -1);
    setTimeout(function () { if (msCel) burst(w / 2, h, 50, Math.random() < .5 ? 1 : -1); }, 900);
    function step(ts) {
      if (t0 !== null && !cv.isConnected) return;
      if (t0 === null) t0 = ts;
      c.clearRect(0, 0, w, h);
      ps.forEach(function (p) {
        p.vy += 0.16; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > h + 20) p.life = 0;
        if (!p.life) return;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.cos(p.r * 2));
        c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
      });
      ps = ps.filter(function (p) { return p.life; });
      if (ts - t0 < 7000) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function msHide() {
    clearTimeout(msTimer);
    if (!msCel) return;
    var c = msCel; msCel = null;
    c.classList.add("out");
    setTimeout(function () { c.remove(); }, 600);
  }
  function msCelebrate() {
    var el = $("heroAch"), ms = milestoneInfo();
    if (!el || el.hidden || !msActive(ms)) return;
    msHide();
    var cel = document.createElement("span");
    cel.className = "ach-cel"; cel.setAttribute("role", "status");
    cel.innerHTML = '<canvas class="cel-fx" aria-hidden="true"></canvas>' +
      '<span class="cel-in"><b class="cel-n">' + ms.n + '</b><span class="cel-txt">' +
      '<span class="cel-k">' + esc(t("ms.kicker")) + '</span>' +
      '<span class="cel-l">' + esc(t("ms.goals")) + '</span>' +
      '<span class="cel-m">' + esc(msMatchLine(ms, "short")) + '</span></span></span>' +
      '<button type="button" class="cel-story">' + esc(t("ms.story")) + ' <span aria-hidden="true">↗</span></button>';
    msCel = cel; el.appendChild(cel);
    msConfetti(cel.querySelector("canvas"));
    msTimer = setTimeout(msHide, 8000);
  }
  function msOnce() {
    if (msPlayed) return;
    var ms = milestoneInfo();
    if (!msActive(ms)) return;
    msPlayed = true;
    setTimeout(msCelebrate, 900);              // after the count-up has started
  }
  // clicks inside the badge (it is a link to the goals list): chip replays, story button opens the card, tap closes
  document.addEventListener("click", function (e) {
    var chip = e.target.closest && e.target.closest(".ach-ms"), story = e.target.closest && e.target.closest(".cel-story"),
      cel = e.target.closest && e.target.closest(".ach-cel");
    if (!chip && !story && !cel) return;
    e.preventDefault(); e.stopPropagation();
    if (story) {
      var ms = milestoneInfo();
      if (ms && window.CP11Story) { msHide(); window.CP11Story.open(msStoryItem(ms)); }
    } else if (chip) msCelebrate();
    else msHide();
  }, true);

  function renderHeroAch() {
    var el = $("heroAch");
    if (!el) return;
    var c = milanCareer();
    if (!c.goals && !c.assists) { el.hidden = true; return; }
    function cell(n, label, step, key) {
      var next = (Math.floor(n / step) + 1) * step, pct = Math.round(((n % step) / step) * 100);
      var hit = n > 0 && n % step === 0;
      return '<span class="ach-cell' + (hit ? " hit" : "") + '"><b class="ach-n" data-to="' + n + '">' + n + '</b><span class="ach-l">' + esc(label) + "</span>" +
        '<span class="ach-bar" aria-hidden="true"><i style="width:' + (hit ? 100 : pct) + '%"></i></span>' +
        '<span class="ach-next">' + esc(hit ? t("ach.reached", { n: n }) : t("ach.toGo", { k: next - n, n: next })) + "</span></span>";
    }
    // this season, all competitions: hand-checked base + Serie A goals/assists the updater credited after it
    var st = D.clubStats.seasonTotals, season = "";
    if (st) {
      var sg = st.goals || 0, sa = st.assists || 0, slog = withManualLog();
      Object.keys(slog).forEach(function (d) { if (!st.asOf || d > st.asOf) { sg += slog[d].g || 0; sa += slog[d].a || 0; } });
      season = '<span class="ach-season"><span class="ach-s-label">' + esc(st.label || t("ach.season")) + '</span><span class="ach-s-val"><b>' +
        sg + "</b> " + esc(t("ach.g")) + ' <i aria-hidden="true">·</i> <b>' + sa + "</b> " + esc(t("ach.a")) + "</span></span>";
    }
    // trophies won with Milan (from the honours list) shown in the badge header
    var cups = (D.honours || []).filter(function (h) { return /milan/i.test(h.team); }), trophy = "";
    if (cups.length) {
      var TROPHY = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 2h10v2h4v3a5 5 0 0 1-4.6 5A5 5 0 0 1 13 15.9V18h3v2H8v-2h3v-2.1A5 5 0 0 1 7.6 12 5 5 0 0 1 3 7V4h4V2zm0 4H5v1a3 3 0 0 0 2 2.8V6zm10 0v3.8A3 3 0 0 0 19 7V6h-2z"/></svg>';
      trophy = '<span class="ach-cup" title="' + esc(cups.map(function (h) { return h.title + " " + h.year; }).join(", ")) + '">' + TROPHY +
        (cups.length === 1 ? esc(cups[0].title.replace(/ Italiana$/, "")) + '<span class="cup-yr">&nbsp;' + esc(cups[0].year.replace(/^20(\d\d)\/(\d\d)$/, "$1/$2")) + "</span>" : "×" + cups.length) + "</span>";
    }
    el.innerHTML = '<span class="ach-head"><span>' + esc(t("ach.title")) + "</span>" + trophy + "</span>" +
      '<span class="ach-row">' + cell(c.goals, t("stats.goals"), 10, "g") + cell(c.assists, t("stats.assists"), 10, "a") + "</span>" + season;
    countUp(el);
    msDecorate(el);
    el.setAttribute("aria-label", t("ach.title") + ": " + c.goals + " " + t("stats.goals") + ", " + c.assists + " " + t("stats.assists"));
    el.hidden = false;
  }

  /* trending: likes gained since the previous update */
  function trendInfo() {
    var f = D.fanPage;
    if (!f.prevFetchedAt) return null;
    var prevDay = String(f.prevFetchedAt).slice(0, 10);
    var list = fanPosts().filter(function (p) { return p.likes != null; }).map(function (p) {
      var isNew = p.likesPrev == null && p.date >= prevDay;
      var gain = p.likesPrev != null ? p.likes - p.likesPrev : (isNew ? p.likes : null);
      return { post: p, gain: gain, isNew: isNew };
    }).filter(function (x) { return x.gain != null; });
    if (!list.length) return null;
    list.sort(function (a, b) { return b.gain - a.gain; });
    return list;
  }

  var KPI_LATEST = 50, kpiScope = store("kpiScope") === "all" ? "all" : "50";
  function renderFanKpis() {
    var f = D.fanPage, all = fanPosts().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var scoped = kpiScope === "all" ? all : all.slice(0, KPI_LATEST);
    var posts = scoped.filter(function (p) { return p.likes != null; });
    var box = $("fanKpis"), sw = $("kpiScope");
    sw.hidden = all.length <= KPI_LATEST;
    sw.querySelectorAll("[data-scope]").forEach(function (x) { x.setAttribute("aria-selected", String(x.dataset.scope === kpiScope)); });
    if (!posts.length) { box.hidden = true; return; }
    box.hidden = false;
    var now = Date.now(), last30 = fanPosts().filter(function (p) { return now - new Date(p.date) < 30 * 864e5; }).length;
    var avgL = posts.reduce(function (s, p) { return s + p.likes; }, 0) / posts.length;
    var withC = posts.filter(function (p) { return p.comments != null; });
    var avgC = withC.length ? withC.reduce(function (s, p) { return s + p.comments; }, 0) / withC.length : 0;
    var er = f.followers ? (avgL + avgC) / f.followers * 100 : 0;
    var byDay = [0, 0, 0, 0, 0, 0, 0].map(function () { return { s: 0, n: 0 }; });
    posts.forEach(function (p) { var d = new Date(p.date).getDay(); byDay[d].s += p.likes; byDay[d].n++; });
    var best = -1, bestAvg = -1;
    byDay.forEach(function (b, i) { if (b.n && b.s / b.n > bestAvg) { bestAvg = b.s / b.n; best = i; } });
    var top = posts.slice().sort(function (a, b) { return b.likes - a.likes; })[0];
    var items = [
      [t("fan.kpi30"), last30],
      [t("fan.kpiLikes"), num(Math.round(avgL))],
      [t("fan.kpiComments"), num(Math.round(avgC))],
      [t("fan.kpiEr"), er.toFixed(1) + "%"],
      [t("fan.kpiDay"), best >= 0 ? t("days").split(",")[best] : "—"],
      [t("fan.kpiTop"), '<a href="' + esc(top.url) + '" target="_blank" rel="noopener">♥ ' + num(top.likes) + "</a>"],
    ];
    box.innerHTML = items.map(function (i) { return "<li><span>" + esc(i[0]) + "</span><strong>" + i[1] + "</strong></li>"; }).join("") +
      '<li class="kpi-basis">' + esc(t(kpiScope === "all" && f.posts && all.length >= f.posts ? "fan.kpiBasisAll" : "fan.kpiBasis", { n: scoped.length })) + "</li>";
  }

  function renderFanFeed() {
    var f = D.fanPage, posts = fanPosts(), more = $("feedMore");
    if (!posts.length) {
      $("fanFeed").innerHTML = profileFallback(f.handle, 720);
      more.hidden = true;
      document.querySelector(".feed-bar .tabs").hidden = true;
      return;
    }
    document.querySelector(".feed-bar .tabs").hidden = false;
    var note = $("trendNote"), trendMap = null;
    note.hidden = true;
    if (feedSort === "trend") {
      var tl = trendInfo();
      note.hidden = false;
      if (tl) {
        trendMap = {};
        tl.forEach(function (x, i) { trendMap[x.post.url] = { gain: x.gain, isNew: x.isNew, rank: i + 1 }; });
        posts = tl.map(function (x) { return x.post; });
        note.textContent = t("trend.note", { date: dateStr(D.fanPage.prevFetchedAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) });
      } else {
        note.textContent = t("trend.wait");
        posts.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      }
    } else {
      posts.sort(function (a, b) {
        if (feedSort === "date") return a.date < b.date ? 1 : -1;
        return (b[feedSort] || 0) - (a[feedSort] || 0);
      });
    }
    var shown = posts.slice(0, feedShown), allImages = shown.every(function (p) { return p.image; });
    if (allImages) {
      $("fanFeed").innerHTML = '<div class="grid-feed">' + shown.map(function (p, i) { return tileHtml(p, i === 0, trendMap && trendMap[p.url]); }).join("") + "</div>";
    } else {
      $("fanFeed").innerHTML = '<div class="embed-feed">' + shown.map(function (p) { return p.image ? tileHtml(p) : embedHtml(p); }).join("") + "</div>";
      loadEmbed();
    }
    more.hidden = posts.length <= feedShown;
  }

  function renderLikesChart() {
    var host = $("likesChart"), posts = fanPosts().filter(function (p) { return p.likes != null; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(-20);
    host.innerHTML = "";
    host.closest(".chart-card").hidden = !posts.length;
    if (!posts.length) { $("likesTable").innerHTML = ""; return; }
    var W = 640, H = 230, m = { t: 22, r: 8, b: 28, l: 48 };
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
    host.appendChild(svg);
    host.setAttribute("aria-label", posts.map(function (p) { return dateStr(p.date) + " " + num(p.likes); }).join("; "));
    var max = Math.max.apply(null, posts.map(function (p) { return p.likes; })), ticks = niceTicks(0, max, 4), y1 = ticks[ticks.length - 1];
    function Y(v) { return H - m.b - v / y1 * (H - m.t - m.b); }
    var g = svgEl("g", { class: "grid" }), ax = svgEl("g", { class: "axis" });
    ticks.forEach(function (v) {
      g.appendChild(svgEl("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
      var tx = svgEl("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }); tx.textContent = compact(v); ax.appendChild(tx);
    });
    svg.appendChild(g); svg.appendChild(ax);
    var band = (W - m.l - m.r) / posts.length, bw = Math.max(4, Math.min(26, band - 2));
    var bestIdx = 0; posts.forEach(function (p, i) { if (p.likes > posts[bestIdx].likes) bestIdx = i; });
    posts.forEach(function (p, i) {
      var x = m.l + band * i + (band - bw) / 2, y = Y(p.likes), h = H - m.b - y, r = Math.min(4, h, bw / 2);
      var d = "M" + x + " " + (H - m.b) + " V" + (y + r) + " Q" + x + " " + y + " " + (x + r) + " " + y + " H" + (x + bw - r) + " Q" + (x + bw) + " " + y + " " + (x + bw) + " " + (y + r) + " V" + (H - m.b) + " Z";
      svg.appendChild(svgEl("path", { d: h > 0 ? d : "", fill: i === bestIdx ? "#8E0F22" : COLORS.line }));
      if (i === bestIdx || i === posts.length - 1) {
        var lb = svgEl("text", { class: "lbl", x: x + bw / 2, y: y - 6, "text-anchor": "middle" }); lb.textContent = compact(p.likes); svg.appendChild(lb);
      }
      if (i === 0 || i === posts.length - 1) {
        var tx = svgEl("text", { x: x + bw / 2, y: H - 8, "text-anchor": i === 0 ? "start" : "end" }); tx.textContent = dateStr(p.date, { day: "numeric", month: "short" }); ax.appendChild(tx);
      }
      var hit = svgEl("rect", { x: m.l + band * i, y: m.t, width: band, height: H - m.t - m.b, fill: "transparent", style: "cursor:pointer" });
      hit.addEventListener("pointermove", function (ev) {
        showTip(esc(dateStr(p.date)) + "<br>♥ <b>" + num(p.likes) + "</b>" + (p.comments != null ? " · 💬 <b>" + num(p.comments) + "</b>" : "") + (p.caption ? "<br>" + esc(p.caption.slice(0, 80)) : ""), ev.clientX, ev.clientY);
      });
      hit.addEventListener("pointerleave", hideTip);
      hit.addEventListener("click", function () { window.open(p.url, "_blank", "noopener"); });
      svg.appendChild(hit);
    });
    $("likesNote").textContent = "";
    $("likesTable").innerHTML = "<table><thead><tr><th>" + t("chart.date") + "</th><th>" + t("ig.likes") + "</th><th>" + t("ig.comments") + "</th></tr></thead><tbody>" +
      posts.map(function (p) { return '<tr><td><a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(dateStr(p.date)) + "</a></td><td>" + num(p.likes) + "</td><td>" + (p.comments != null ? num(p.comments) : "—") + "</td></tr>"; }).join("") + "</tbody></table>";
  }

  function renderFan() {
    renderFanHead(); renderFanKpis(); renderFanFeed(); renderLikesChart(); renderHeroCard(); renderHeroEvent(); renderHeroNew(); renderOtd();
    lineChart("fanFollowersChart", "fanFollowersTable", "fanFollowersNote", sortedHistory(D.fanPage));
  }

  /* ---------- ATHLETE widget ---------- */
  function renderAthlete() {
    var a = D.athlete, h = a.handle, posts = (a.postsList || []).slice().sort(function (x, y) { return x.date < y.date ? 1 : -1; }).slice(0, 6);
    var av = $("athAvatar");
    if (av && a.avatar) {
      var im = new Image(); im.alt = ""; im.referrerPolicy = "no-referrer"; im.decoding = "async";
      im.onload = function () { av.hidden = false; };
      im.onerror = function () { av.hidden = true; };
      av.innerHTML = ""; av.appendChild(im); im.src = a.avatar; av.href = profileUrl(h);
    }
    $("athSub").innerHTML = esc(t(posts.length ? "ath.sub" : "ath.subNoPosts", { h: h })) + ' <a href="' + profileUrl(h) + '" target="_blank" rel="noopener">instagram.com/' + esc(h) + "</a>";
    var delta = followerDelta(a);
    $("athCounts").innerHTML = "<li><strong>" + compact(a.followers) + "</strong> " + esc(t("fan.followers")) + "</li><li><strong>" + num(a.posts) + "</strong> " + esc(t("fan.posts")) + "</li>" + delta;
    if (!posts.length) { $("athFeed").innerHTML = profileFallback(h, 420); return; }
    if (posts.every(function (p) { return p.image; })) {
      $("athFeed").innerHTML = '<div class="strip">' + posts.map(function (p) {
        // posts from the last 24 hours get a red frame and a NEW label (he posts rarely, so it stands out)
        var age = p.ts ? Date.now() - Date.parse(p.ts) : NaN, html = tileHtml(p);
        if (age >= -36e5 && age < 864e5) {
          html = html.replace('class="tile', 'class="tile is-new').replace("</a>", '<span class="tile-new">' + esc(t("ath.new")) + "</span></a>");
        }
        return html;
      }).join("") + "</div>";
    } else {
      $("athFeed").innerHTML = '<div class="embed-feed">' + posts.slice(0, 3).map(embedHtml).join("") + "</div>";
      loadEmbed();
    }
  }

  /* ---------- club stats ---------- */
  function renderStats() {
    var cs = D.clubStats, c = cs.currentSeason;
    $("statsSub").textContent = t("stats.sub", { date: dateStr(c.asOf) });
    var items = [
      [t("stats.apps"), c.apps, ""], [t("stats.starts"), c.starts, ""],
      [t("stats.goals"), c.goals, "hl"], [t("stats.assists"), c.assists, ""],
      [t("stats.shots"), c.shots == null ? null : c.shots + " <small>(" + c.shotsOnTarget + ")</small>", ""],
      [t("stats.ga90"), c.apps ? ((c.goals + c.assists) / c.apps).toFixed(2) : null, ""],
    ].filter(function (i) { return i[1] != null; });
    $("seasonStats").innerHTML = '<div style="grid-column:1/-1;border-bottom:0;padding-bottom:0"><dt>' + esc(c.label) + "</dt></div>" +
      items.map(function (i) { return '<div class="' + i[2] + '"><dt>' + esc(i[0]) + "</dt><dd>" + i[1] + "</dd></div>"; }).join("");
    var tot = cs.milanTotals;
    $("milanTotals").textContent = t("stats.totals", { a: tot.apps, g: tot.goals, as: tot.assists, date: dateStr(tot.asOf) });
    renderSeasonsChart();
  }

  function renderSeasonsChart() {
    var seasons = D.clubStats.seasons, host = $("seasonsChart");
    host.innerHTML = "";
    $("seasonsLegend").innerHTML = '<span><i style="background:' + COLORS.goals + '"></i>' + esc(t("stats.goals")) + '</span><span><i style="background:' + COLORS.assists + '"></i>' + esc(t("stats.assists")) + "</span>";
    var W = 640, H = 250, m = { t: 20, r: 8, b: 40, l: 32 };
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
    host.appendChild(svg);
    host.setAttribute("aria-label", t("stats.chartTitle") + ": " + seasons.map(function (s) { return s.season + " " + s.goals + "/" + s.assists; }).join("; "));
    var max = Math.max.apply(null, seasons.map(function (s) { return Math.max(s.goals, s.assists); }));
    var ticks = niceTicks(0, max, 4), y1 = ticks[ticks.length - 1];
    function Y(v) { return H - m.b - v / y1 * (H - m.t - m.b); }
    var g = svgEl("g", { class: "grid" }), ax = svgEl("g", { class: "axis" });
    ticks.forEach(function (v) {
      g.appendChild(svgEl("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
      var tx = svgEl("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }); tx.textContent = v; ax.appendChild(tx);
    });
    svg.appendChild(g); svg.appendChild(ax);
    var band = (W - m.l - m.r) / seasons.length, bw = Math.min(34, band * 0.28);
    seasons.forEach(function (s, i) {
      var cx = m.l + band * i + band / 2;
      [["goals", -1], ["assists", 1]].forEach(function (k) {
        var v = s[k[0]], x = cx + (k[1] < 0 ? -bw - 1 : 1), y = Y(v), h = H - m.b - y;
        var r = Math.min(4, h);
        var path = "M" + x + " " + (H - m.b) + " V" + (y + r) + " Q" + x + " " + y + " " + (x + r) + " " + y + " H" + (x + bw - r) + " Q" + (x + bw) + " " + y + " " + (x + bw) + " " + (y + r) + " V" + (H - m.b) + " Z";
        var bar = svgEl("path", { d: h > 0 ? path : "", fill: COLORS[k[0]], opacity: s.live ? 0.55 : 1 });
        svg.appendChild(bar);
        var lb = svgEl("text", { class: "lbl", x: x + bw / 2, y: y - 6, "text-anchor": "middle" }); lb.textContent = v; svg.appendChild(lb);
        var hit = svgEl("rect", { x: x - 4, y: m.t, width: bw + 8, height: H - m.t - m.b, fill: "transparent" });
        hit.addEventListener("pointermove", function (ev) {
          showTip("<b>" + esc(s.season) + "</b>" + (s.live ? " (" + esc(t("stats.inProgress")) + ")" : "") + "<br>" + esc(t("stats.goals")) + ": <b>" + s.goals + "</b><br>" + esc(t("stats.assists")) + ": <b>" + s.assists + "</b><br>" + esc(t("stats.apps")) + ": <b>" + (s.apps == null ? "—" : s.apps) + "</b>", ev.clientX, ev.clientY);
        });
        hit.addEventListener("pointerleave", hideTip);
        svg.appendChild(hit);
      });
      var tx = svgEl("text", { x: cx, y: H - m.b + 18, "text-anchor": "middle" }); tx.textContent = s.season; ax.appendChild(tx);
      if (s.live) { var t2 = svgEl("text", { x: cx, y: H - m.b + 32, "text-anchor": "middle" }); t2.textContent = t("stats.inProgress"); ax.appendChild(t2); }
    });
    $("seasonsTable").innerHTML = "<table><thead><tr><th>" + t("stats.season") + "</th><th>" + t("stats.apps") + "</th><th>" + t("stats.goals") + "</th><th>" + t("stats.assists") + "</th></tr></thead><tbody>" +
      seasons.map(function (s) { return "<tr><td>" + esc(s.season) + "</td><td>" + (s.apps == null ? "—" : s.apps) + "</td><td>" + s.goals + "</td><td>" + s.assists + "</td></tr>"; }).join("") + "</tbody></table>";
  }

  /* ---------- profile ---------- */
  function renderProfile() {
    $("career").innerHTML = D.career.map(function (c, i) {
      return '<li class="' + (i === D.career.length - 1 ? "now" : "") + '"><span class="yrs">' + esc(c.years) + '</span><span class="club">' + esc(c.club) + "</span></li>";
    }).join("");
    var p = D.player;
    $("intl").textContent = t("profile.intl", { caps: p.caps, goals: p.intlGoals, date: dateStr(p.intlAsOf), coach: p.nationalCoach });
    // Milan trophies first and highlighted: the site is about him as a Milan player
    var hon = D.honours.slice().sort(function (a, b) { return (/milan/i.test(b.team) ? 1 : 0) - (/milan/i.test(a.team) ? 1 : 0); });
    $("honours").innerHTML = hon.map(function (h) {
      return '<li' + (/milan/i.test(h.team) ? ' class="milan"' : "") + '><span class="t">' + esc(h.title) + '</span><span class="y">' + esc(h.year) + '</span><span class="tm">' + esc(h.team) + "</span></li>";
    }).join("");
    $("updated").textContent = t("foot.updated", { date: dateStr(D.updated) });
    $("sources").innerHTML = D.sources.map(function (s) { return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + "</a></li>"; }).join("");
  }

  /* ---------- sidebar mini widgets ---------- */
  function renderMiniFixtures() {
    var list = upcoming().slice(1, 5);
    $("miniFixtures").innerHTML = list.map(function (f) {
      return '<li><span class="mf-date">' + esc(dateStr(f.date, { day: "numeric", month: "short" })) + '</span><span class="mf-teams">' + teamsHtml(f) +
        '<span class="mf-comp">' + esc(compLabel(f.comp)) + '</span></span><span class="dot ' + f.team + '" aria-label="' + (f.team === "usa" ? "USA" : "Milan") + '"></span></li>';
    }).join("") || '<li class="empty">' + esc(t("matches.empty")) + "</li>";
  }
  function renderMiniTable() {
    var s = D.standings.serieA;
    if (!s) return;
    var rows = s.rows.map(function (r, i) { return r.length === 7 ? r : [i + 1].concat(r); });
    var top = rows.slice(0, 5), mil = rows.filter(function (r) { return /milan/i.test(r[1]) && !/inter/i.test(r[1]); })[0];
    if (mil && mil[0] > 5) top.push(mil);
    $("miniTableNote").textContent = loc(s.note) || "";
    $("miniTable").innerHTML = "<thead><tr><th>#</th><th>" + t("tables.team") + "</th><th>" + t("tables.p") + "</th><th>" + t("tables.pts") + "</th></tr></thead><tbody>" +
      top.map(function (r) {
        var z = zoneOf(r[0], s.zones);
        return '<tr class="' + (r === mil ? "is-milan" : "") + '"><td style="--zone:' + (z ? ZONE_COLORS[z] : "transparent") + '">' + r[0] + "</td><td>" + esc(r[1]) + "</td><td>" + r[2] + '</td><td class="pts">' + r[6] + "</td></tr>";
      }).join("") + "</tbody>";
  }
  function renderMiniStats() {
    var c = D.clubStats.currentSeason;
    $("miniStatsNote").textContent = c.label;
    var items = [[t("stats.apps"), c.apps, ""], [t("stats.goals"), c.goals, "hl"], [t("stats.assists"), c.assists, ""]]
      .filter(function (i) { return i[1] != null; });
    $("miniStats").innerHTML = items.map(function (i) { return '<div class="' + i[2] + '"><dt>' + esc(i[0]) + "</dt><dd>" + i[1] + "</dd></div>"; }).join("");
  }

  /* ---------- goals for Milan ---------- */
  var goalSeason = "all", goalComp = "all", goalsShown = 5;
  function compGroup(c) { return /serie a/i.test(c) ? "sa" : /league/i.test(c) ? "eu" : "cup"; }
  var GROUP_LABEL = { sa: "Serie A", eu: "UEFA", cup: "Coppa Italia / Supercoppa" };
  function goalCount(g) { return Math.max(g.count || 1, (g.minutes || []).length); }
  function isMilan(n) { return /milan/i.test(n) && !/inter/i.test(n); }

  function nthLabel(end, count) {
    return count > 1 ? t("goals.nthMany", { a: end - count + 1, b: end }) : t("goals.nth", { n: end });
  }
  function renderGoals() {
    var G = D.goals;
    if (!G || !G.list) return;
    var list = G.list.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var total = list.reduce(function (n, g) { return n + goalCount(g); }, 0);

    // the list counts as complete only when it adds up to his known total for Milan
    var known = milanKnownGoals();
    G.partial = total < known;
    $("goalsSub").textContent = G.partial ? t("goals.subPartial", { n: total, total: known }) : t("goals.sub");
    var by = { sa: 0, eu: 0, cup: 0 };
    list.forEach(function (g) { by[compGroup(g.comp)] += goalCount(g); });
    $("goalsSummary").innerHTML = "<strong>" + esc(t("goals.summary", { n: total, m: list.length })) + "</strong>" +
      Object.keys(by).filter(function (k) { return by[k]; }).map(function (k) { return '<span class="gs-item"><i class="gdot ' + k + '"></i>' + esc(GROUP_LABEL[k]) + " " + by[k] + "</span>"; }).join("");

    var seasons = [];
    list.forEach(function (g) { if (seasons.indexOf(g.season) < 0) seasons.push(g.season); });
    if (seasons.length < 2) goalSeason = "all";
    $("goalSeasons").innerHTML = seasons.length < 2 ? "" : [["all", t("goals.all")]].concat(seasons.map(function (x) { return [x, x]; })).map(function (o) {
      return '<button role="tab" type="button" data-gseason="' + esc(o[0]) + '" aria-selected="' + (goalSeason === o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("");
    var groups = Object.keys(by).filter(function (k) { return by[k]; });
    if (groups.length < 2) goalComp = "all";
    $("goalComps").innerHTML = groups.length < 2 ? "" : [["all", t("goals.allComps")]].concat(groups.map(function (k) { return [k, GROUP_LABEL[k]]; })).map(function (o) {
      return '<button role="tab" type="button" data-gcomp="' + o[0] + '" aria-selected="' + (goalComp === o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("");

    var asc = list.slice().reverse(), running = 0, nth = {};
    asc.forEach(function (g) { running += goalCount(g); nth[g.date + g.minutes.join()] = running; });
    var shown = list.filter(function (g) { return (goalSeason === "all" || g.season === goalSeason) && (goalComp === "all" || compGroup(g.comp) === goalComp); });
    $("goalList").innerHTML = shown.length ? shown.slice(0, goalsShown).map(function (g) {
      var n = goalCount(g), tag = n === 2 ? t("goals.brace") : n >= 3 ? t("goals.hat") : "";
      var team = function (x) { return isMilan(x) ? '<span class="us">' + esc(x) + "</span>" : esc(x); };
      var mins = g.minutes.length ? g.minutes.map(function (m) { return '<span class="gmin">' + esc(m.replace("(pen.)", "(" + t("goals.pen") + ")")) + "</span>"; }).join("") : '<span class="gmin muted">' + new Array(goalCount(g) + 1).join("⚽") + '</span>';
      return '<li class="goal"><span class="g-date">' + esc(dateStr(g.date, { day: "numeric", month: "short" })) + "<small>" + esc(String(g.date).slice(0, 4)) + "</small></span>" +
        '<span class="g-match">' + team(g.home) + " – " + team(g.away) + (g.score ? ' <b class="g-score">' + esc(g.score) + "</b>" : "") +
        '<span class="g-comp"><i class="gdot ' + compGroup(g.comp) + '"></i>' + esc(g.comp) + (tag ? " · " + esc(tag) : "") + (G.partial ? "" : " · " + esc(nthLabel(nth[g.date + g.minutes.join()], n))) + "</span></span>" +
        '<span class="g-mins">' + mins + "</span></li>";
    }).join("") : '<li class="empty">' + esc(t("goals.empty")) + "</li>";
    $("goalsMore").hidden = shown.length <= 5;
    $("goalsMore").textContent = goalsShown >= shown.length ? t("common.showLess") : t("common.showAll", { n: shown.length });

    var last = list[0], w = $("wGoal");
    if (!last) { w.hidden = true; return; }
    w.hidden = false;
    var opp = isMilan(last.home) ? last.away : last.home;
    $("lastGoal").innerHTML = '<p class="lg-opp">⚽ ' + esc(opp) + (last.minutes.length ? ' <span class="lg-min">' + esc(last.minutes.join(", ")) + "</span>" : "") + "</p>" +
      '<p class="w-sub">' + esc(last.home + " – " + last.away + (last.score ? " " + last.score : "")) + "<br>" + esc(last.comp) + ", " + esc(dateStr(last.date)) + "</p>" +
      (G.partial ? "" : '<p class="lg-nth">' + esc(nthLabel(total, goalCount(last))) + "</p>");
  }

  /* shrink the nickname until both words fit between the surname and the end of "Christian" */
  function fitNick() {
    var el = document.querySelector(".hero-nick"), h1 = document.querySelector(".hero-name");
    if (!el || !h1) return;
    var base = parseFloat(getComputedStyle(h1).fontSize);
    function tryFit(minEm) {
      var em = 0.15;
      el.style.fontSize = base * em + "px";
      while (el.scrollWidth > el.clientWidth + 1 && em > minEm) { em -= 0.005; el.style.fontSize = base * em + "px"; }
      return el.scrollWidth <= el.clientWidth + 1;
    }
    el.classList.remove("no-stars");
    if (!tryFit(0.11)) { el.classList.add("no-stars"); tryFit(0.07); }
  }
  window.addEventListener("resize", fitNick);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitNick);

  function renderAll() {
    applyStatic(); renderHero(); renderNext(); renderFan(); renderAthlete();
    renderFixtures(); renderStandings(); renderStats(); renderProfile();
    renderMiniFixtures(); renderMiniTable(); renderMiniStats(); renderGoals(); renderHeroAch(); fitNick();
  }

  /* ---------- events ---------- */
  document.querySelectorAll(".lang button").forEach(function (b) {
    b.addEventListener("click", function () {
      lang = b.dataset.lang; store("lang", lang);
      var u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u);
      renderAll();
    });
  });
  document.querySelectorAll("[data-filter]").forEach(function (b) {
    b.addEventListener("click", function () {
      filter = b.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      renderFixtures();
    });
  });
  document.querySelectorAll("[data-comp]").forEach(function (b) {
    b.addEventListener("click", function () {
      comp = b.dataset.comp;
      document.querySelectorAll("[data-comp]").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      renderStandings();
    });
  });
  document.querySelectorAll("[data-toggle-table]").forEach(function (b) {
    b.addEventListener("click", function () {
      var el = $(b.dataset.toggleTable); el.hidden = !el.hidden;
      b.textContent = el.hidden ? t("common.showTable") : t("common.hideTable");
    });
  });

  document.querySelectorAll("[data-sort]").forEach(function (b) {
    b.addEventListener("click", function () {
      feedSort = b.dataset.sort; feedShown = FEED_FIRST;
      document.querySelectorAll("[data-sort]").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      renderFanFeed();
    });
  });
  document.querySelectorAll("[data-scope]").forEach(function (b) {
    b.addEventListener("click", function () { kpiScope = b.dataset.scope; store("kpiScope", kpiScope); renderFanKpis(); });
  });
  $("feedMore").addEventListener("click", function () { feedShown += 12; renderFanFeed(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-gseason],[data-gcomp]");
    if (!b) return;
    if (b.dataset.gseason) goalSeason = b.dataset.gseason; else goalComp = b.dataset.gcomp;
    goalsShown = 5; renderGoals();
  });
  $("goalsMore").addEventListener("click", function () {
    var open = goalsShown < 1000; goalsShown = open ? 1000 : 5; renderGoals();
    if (!open) $("goals").scrollIntoView({ block: "start" });
  });
  if ($("fixturesMore")) $("fixturesMore").addEventListener("click", function () {
    fixturesOpen = !fixturesOpen; renderFixtures();
    if (!fixturesOpen) $("matches").scrollIntoView({ block: "start" });
  });

  renderAll();

  if (location.protocol !== "file:") {
    fetch("data/live.json", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (live) { if (live) { merge(live); renderAll(); } msOnce(); })
      .catch(function () { /* snapshot only */ msOnce(); });
  } else msOnce();
})();
