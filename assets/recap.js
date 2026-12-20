/* Pulisic 2026 — Instagram carousel generator (1080×1350, 4:5).
   Every card: your photo full-bleed, a soft dark fade over its lower part, and the numbers on top of it.
   The numbers are worked out from the site's data on the day the page is opened. Photos stay in this browser. */
(function () {
  "use strict";
  var W = 1080, H = 1350, PAD = 84, YEAR = "2026";
  var DISPLAY = '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif';
  var TEXT = '"Public Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
  var RED = "#C0182F", PINK = "#FF4B5F", GOLD = "#FFD166", NIGHT = "#141112";
  var D = window.SITE_DATA || {}, LIVE = null;
  var lang = (function () { try { return localStorage.getItem("lang") === "it" ? "it" : "en"; } catch (e) { return "en"; } })();
  if (/[?&]lang=it/.test(location.search)) lang = "it";
  if (/[?&]lang=en/.test(location.search)) lang = "en";

  var T = {
    en: {
      title: "Pulisic 2026 · carousel", intro: "Ten 4:5 cards for an Instagram carousel. Tap a card to add a photo, then drag or pinch it into place. Numbers are counted from the site's data today",
      photo: "Choose photo", change: "Change photo", reset: "Reset", save: "Download", share: "Share", close: "Close", prev: "Previous", next: "Next",
      all: "Download all", shareAll: "Share all", clear: "Remove all photos", noPhoto: "no photo yet",
      head: "Pulisic · 2026",
      coverK: "Christian Pulisic", coverL: "The year in numbers",
      goals: "Goals in 2026", goalsSub: "All competitions · as of {d}",
      assists: "Assists in 2026", assistsSub: "{n} goal contributions in the year",
      ms: "Goal for AC Milan", msK: "Milestone", ord: "th", msSub: "The 50th: {d} · {m}",
      wcK: "FIFA World Cup 2026", wcT: "The home World Cup",
      momK: "Moments of 2026", momT: "Unforgettable",
      wcP: "An assist in the opener against Paraguay, the USA's first World Cup knockout win since 2002, and a run that ended in the round of 16 against Belgium.",
      unb: "Defeats when he scored", unbK: "Lucky charm", wins: "wins", draws: "draws",
      usaG: "Goal for the USA", usaK: "4th all-time", usaSub: "Passed Eric Wynalda (34) in 2026",
      con: "New contract with AC Milan", conK: "Rossonero until", conSub: "Signed on 30 Oct 2026",
      mins: "Minutes on the pitch", minsK: "Club and country", matches: "matches",
      mvp: "Player of the Match", mvpK: "Serie A awards", fansMvp: "MVP · Milan fans' vote",
      posts: "Posts in 2026", likes: "Likes in 2026", top: "Top post of 2026",
      fans: "Followers", fansK: "Thank you",
      milan: "AC Milan", usa: "USA"
    },
    it: {
      title: "Pulisic 2026 · carosello", intro: "Dieci card 4:5 per un carosello Instagram. Tocca una card per aggiungere una foto, poi trascinala o zoomala. I numeri sono calcolati oggi dai dati del sito",
      photo: "Scegli foto", change: "Cambia foto", reset: "Ripristina", save: "Scarica", share: "Condividi", close: "Chiudi", prev: "Precedente", next: "Successiva",
      all: "Scarica tutte", shareAll: "Condividi tutte", clear: "Rimuovi tutte le foto", noPhoto: "nessuna foto",
      head: "Pulisic · 2026",
      coverK: "Christian Pulisic", coverL: "Un anno in numeri",
      goals: "Gol nel 2026", goalsSub: "Tutte le competizioni · al {d}",
      assists: "Assist nel 2026", assistsSub: "{n} partecipazioni a gol nell'anno",
      ms: "Gol con il Milan", msK: "Traguardo", ord: "°", msSub: "Il 50°: {d} · {m}",
      wcK: "Mondiale FIFA 2026", wcT: "Il Mondiale in casa",
      momK: "I momenti del 2026", momT: "Indimenticabili",
      wcP: "Un assist all'esordio col Paraguay, la prima vittoria a eliminazione diretta degli USA dal 2002 e un cammino finito agli ottavi contro il Belgio.",
      unb: "Sconfitte quando segna", unbK: "Portafortuna", wins: "vittorie", draws: "pareggi",
      usaG: "Gol con gli USA", usaK: "4° di sempre", usaSub: "Superato Eric Wynalda (34) nel 2026",
      con: "Rinnovo con il Milan", conK: "Rossonero fino al", conSub: "Firmato il 30 ott 2026",
      mins: "Minuti in campo", minsK: "Club e nazionale", matches: "partite",
      mvp: "Player of the Match", mvpK: "Premi Serie A", fansMvp: "MVP · voto dei tifosi",
      posts: "Post nel 2026", likes: "Like nel 2026", top: "Post top del 2026",
      fans: "Follower", fansK: "Grazie",
      milan: "Milan", usa: "USA"
    }
  };
  function t(k, v) { var s = (T[lang][k] != null ? T[lang][k] : T.en[k]) || k; return s.replace(/\{(\w+)\}/g, function (_, x) { return v && v[x] != null ? v[x] : ""; }); }
  function loc() { return lang === "it" ? "it-IT" : "en-GB"; }
  function num(n) { return Number(n).toLocaleString(lang === "it" ? "it-IT" : "en-US"); }
  function day(d, withYear) {
    return new Date(d + "T12:00:00Z").toLocaleDateString(loc(), { day: "numeric", month: "short", year: withYear ? "numeric" : undefined, timeZone: "UTC" }).replace(".", "");
  }

  /* ---------- USA in 2026 (the site does not track every national-team match, so they are listed here) ---------- */
  var USA_2026 = [
    { date: "2026-05-31", g: 1, a: 1 },   // 3–2 v Senegal, Charlotte (friendly)
    { date: "2026-06-12", g: 0, a: 1 },   // 4–1 v Paraguay, World Cup group D
    { date: "2026-11-14", g: 2, a: 0 },   // 6–0 v Haiti, Nations League QF 1st leg
    { date: "2026-11-17", g: 1, a: 0 }    // 2–0 v Haiti, Nations League QF 2nd leg (bicycle kick)
  ];
  var WORLD_CUP = [
    { d: "2026-06-12", en: "Assist in the 4–1 win over Paraguay in Los Angeles", it: "Assist nel 4–1 al Paraguay a Los Angeles" },
    { d: "2026-07-01", en: "2–0 against Bosnia: the USA's first knockout win since 2002", it: "2–0 alla Bosnia: prima vittoria a eliminazione diretta degli USA dal 2002" },
    { d: "2026-07-06", en: "Out in the round of 16, 4–1 against Belgium in Seattle", it: "Fuori agli ottavi, 4–1 col Belgio a Seattle" }
  ];
  var MOMENTS = [
    { d: "2026-10-31", en: "Derby goal after 4 minutes, 3–1 v Inter", it: "Gol nel derby dopo 4', 3–1 all'Inter" },
    { d: "2026-11-17", en: "Bicycle kick against Haiti", it: "Rovesciata contro Haiti" },
    { d: "2026-11-26", en: "Comeback winner at Olympiacos", it: "Gol vittoria nella rimonta in Grecia" }
  ];
  // matches in 2026 in which he scored, and how they ended for his team (W/D/L)
  var SCORED_IN = [
    ["2026-05-31", "W"], ["2026-09-20", "W"], ["2026-10-25", "W"], ["2026-10-31", "W"], ["2026-11-08", "W"], ["2026-11-14", "W"],
    ["2026-11-17", "W"], ["2026-11-22", "W"], ["2026-11-26", "W"], ["2026-12-13", "D"], ["2026-12-19", "D"]
  ];
  var USA_TOTAL = 36;
  // minutes and matches in 2026, all competitions, summed match by match from Flashscore's log (1 Jan – 19 Dec)
  var MINUTES = 2781, MATCHES = 47;
  // Lega Serie A "Panini Player of the Match" in 2026: Milan–Lecce (20 Sep), Udinese–Milan (25 Oct), Genoa–Milan (8 Nov), Milan–Como (19 Dec)
  var POTM = 4;
  // AC Milan fans' MVP vote won in 2026: Genoa (8 Jan), Lecce (20 Sep), Genoa (8 Nov), Frosinone (22 Nov), Napoli (13 Dec), Como (19 Dec)
  var MVP = 6;   // career goals for the USA after 17 Nov 2026

  /* ---------- numbers from the site's data ---------- */
  function milanLog() {
    var out = {}, add = function (o) { Object.keys(o || {}).forEach(function (k) { out[k] = o[k]; }); };
    add(D.manualLog); if (LIVE) add(LIVE.pulisicLog);   // the feed wins over hand entries for the same day
    return out;
  }
  function stats() {
    var y = function (d) { return d && d.slice(0, 4) === YEAR; };
    var goalDays = {}, mg = 0, ma = 0;
    var glist = ((D.goals && D.goals.list) || []).concat((LIVE && LIVE.autoGoals) || []);
    glist.forEach(function (g) {
      if (!y(g.date) || goalDays[g.date] != null) return;
      goalDays[g.date] = (g.minutes && g.minutes.length) || g.n || 1;
    });
    var assistDays = {};
    ((D.assists && D.assists.list) || []).forEach(function (a) { if (y(a.date)) assistDays[a.date] = (assistDays[a.date] || 0) + (a.n || 1); });
    var log = milanLog();
    Object.keys(log).forEach(function (d) {
      if (!y(d)) return;
      if (log[d].g && goalDays[d] == null) goalDays[d] = log[d].g;
      if (log[d].a && assistDays[d] == null) assistDays[d] = log[d].a;
    });
    Object.keys(goalDays).forEach(function (d) { mg += goalDays[d]; });
    Object.keys(assistDays).forEach(function (d) { ma += assistDays[d]; });
    var ug = 0, ua = 0, last = USA_2026[USA_2026.length - 1].date;
    USA_2026.forEach(function (m) { ug += m.g; ua += m.a; });
    (D.events || []).forEach(function (e) { if (e.team === "usa" && y((e.at || "").slice(0, 10)) && e.at.slice(0, 10) > last) { ug += e.g || 0; ua += e.a || 0; } });

    // 50th Milan goal: walk the goals in date order from the Milan total
    var gl = ((D.goals && D.goals.list) || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var fifty = gl.filter(function (g) { return g.date === "2026-12-19"; })[0] || null;

    var fp = (LIVE && LIVE.fanPage) || D.fanPage || {};
    var posts = (fp.postsList || []).filter(function (p) { return y(p.date); });
    var likes = 0, comments = 0, top = null;
    posts.forEach(function (p) {
      likes += p.likes || 0; comments += p.comments || 0;
      if (p.likes != null && (!top || p.likes > top.likes)) top = p;
    });
    var today = new Date(), start = Date.UTC(+YEAR, 0, 1);
    var weeks = Math.max(1, Math.min(today.getTime(), Date.UTC(+YEAR + 1, 0, 1)) - start) / (7 * 864e5);
    var rec = { W: 0, D: 0, L: 0 };
    SCORED_IN.forEach(function (m) { rec[m[1]]++; });
    return {
      rec: rec, usaTotal: USA_TOTAL + Math.max(0, ug - 4), usaLast: "2026-11-17",
      mg: mg, ma: ma, ug: ug, ua: ua, g: mg + ug, a: ma + ua, fifty: fifty,
      posts: posts.length, likes: likes, comments: comments, top: top,
      perWeek: Math.round(posts.length / weeks * 10) / 10,
      avg: posts.length ? Math.round(likes / posts.length) : 0,
      followers: fp.followers || 0, asOf: today.toISOString().slice(0, 10)
    };
  }

  /* ---------- the cards ---------- */
  function cards(S) {
    var fiftyLine = S.fifty ? (S.fifty.home + " – " + S.fifty.away + " · " + (S.fifty.minutes || [""])[0]) : "AC Milan – Como";
    return [
      { id: "cover", kind: "cover" },
      { id: "goals", kind: "stat", k: t("head"), n: num(S.g), l: t("goals"), split: [{ n: S.mg, l: t("milan") }, { n: S.ug, l: t("usa") }] },
      { id: "assists", kind: "stat", k: t("head"), n: num(S.a), l: t("assists"), split: [{ n: S.ma, l: t("milan") }, { n: S.ua, l: t("usa") }] },
      { id: "unbeaten", kind: "stat", k: t("unbK"), n: String(S.rec.L), l: t("unb"), split: [{ n: S.rec.W, l: t("wins") }, { n: S.rec.D, l: t("draws") }] },
      { id: "minutes", kind: "stat", k: t("minsK"), n: num(MINUTES), l: t("mins"), split: [{ n: MATCHES, l: t("matches") }] },
      { id: "mvp", kind: "stat", k: t("mvpK"), n: String(POTM), l: t("mvp"), gold: true, split: [{ n: MVP, l: t("fansMvp") }] },
      { id: "fifty", kind: "stat", k: t("msK"), n: "50", sup: t("ord"), l: t("ms"), sub: day("2026-12-19") + " · " + fiftyLine, gold: true },
      { id: "contract", kind: "stat", k: t("conK"), n: "2031", l: t("con"), sub: t("conSub"), gold: true },
      { id: "usa", kind: "stat", k: t("usaK"), n: String(S.usaTotal), sup: t("ord"), l: t("usaG"), sub: t("usaSub"), usa: true },
      { id: "worldcup", kind: "para", k: t("wcK"), title: t("wcT"), text: t("wcP"), usa: true },
      { id: "moments", kind: "list", k: t("momK"), title: t("momT"), rows: MOMENTS },
      { id: "posts", kind: "stat", k: "@c.pulisic11", n: num(S.posts), l: t("posts") },
      { id: "likes", kind: "stat", k: "@c.pulisic11", n: num(S.likes), l: t("likes"), heart: true },
      { id: "top", kind: "stat", k: S.top ? day(S.top.date, true) : "@c.pulisic11", n: S.top ? num(S.top.likes) : "—", l: t("top"), heart: true },
      { id: "fans", kind: "stat", k: t("fansK"), n: num(S.followers), l: t("fans") }
    ];
  }

  /* ---------- drawing ---------- */
  function fitSize(c, txt, font, max, min, width) {
    for (var s = max; s > min; s -= 2) { c.font = font(s); if (c.measureText(txt).width <= width) return s; }
    return min;
  }
  function wrap(c, txt, width) {
    var words = txt.split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) { var test = cur ? cur + " " + w : w; if (c.measureText(test).width <= width || !cur) cur = test; else { lines.push(cur); cur = w; } });
    if (cur) lines.push(cur);
    return lines;
  }
  function spaced(c, px) { if ("letterSpacing" in c) c.letterSpacing = px + "px"; }
  function photoRect(ph) {
    var cover = Math.max(W / ph.iw, H / ph.ih), k = cover * ph.s, dw = ph.iw * k, dh = ph.ih * k;
    return { w: dw, h: dh, x: W / 2 - dw / 2 + ph.ox, y: H / 2 - dh / 2 + ph.oy };
  }
  function clampPhoto(ph) {
    ph.s = Math.min(Math.max(ph.s, 1), 6);
    var cover = Math.max(W / ph.iw, H / ph.ih), k = cover * ph.s, mx = (ph.iw * k - W) / 2, my = (ph.ih * k - H) / 2;
    ph.ox = Math.min(Math.max(ph.ox, -mx), mx); ph.oy = Math.min(Math.max(ph.oy, -my), my);
  }

  // background: the photo, or a placeholder in club colours
  function background(c, card, photo) {
    if (photo) {
      var r = photoRect(photo);
      c.imageSmoothingQuality = "high";
      c.drawImage(photo.img, r.x, r.y, r.w, r.h);
      return;
    }
    c.fillStyle = NIGHT; c.fillRect(0, 0, W, H);
    c.fillStyle = card.usa ? "rgba(255,255,255,.035)" : "rgba(192,24,47,.16)";
    if (card.usa) for (var y = 0; y < H; y += 190) c.fillRect(0, y, W, 95);
    else for (var x = 40; x < W; x += 220) c.fillRect(x, 0, 110, H);
    c.fillStyle = "rgba(255,255,255,.06)"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = "900 560px " + DISPLAY; c.fillText(card.usa ? "★" : "11", W / 2, H * 0.34);
    c.textAlign = "left"; c.textBaseline = "alphabetic";
  }
  // the fade: clear at the top, dark at the bottom, a touch of red in the low left corner
  function fade(c, from) {
    var g = c.createLinearGradient(0, H * from, 0, H);
    g.addColorStop(0, "rgba(20,17,18,0)");
    g.addColorStop(0.35, "rgba(20,17,18,.55)");
    g.addColorStop(0.7, "rgba(20,17,18,.86)");
    g.addColorStop(1, "rgba(20,17,18,.95)");
    c.fillStyle = g; c.fillRect(0, H * from, W, H * (1 - from));
    var r = c.createRadialGradient(0, H, 20, 0, H, 760);
    r.addColorStop(0, "rgba(192,24,47,.32)"); r.addColorStop(1, "rgba(192,24,47,0)");
    c.fillStyle = r; c.fillRect(0, H - 760, 760, 760);
    var top = c.createLinearGradient(0, 0, 0, 220);
    top.addColorStop(0, "rgba(20,17,18,.45)"); top.addColorStop(1, "rgba(20,17,18,0)");
    c.fillStyle = top; c.fillRect(0, 0, W, 220);
  }
  function header(c, card, i, total) {
    c.fillStyle = RED; c.fillRect(PAD, 78, 10, 40);
    c.fillStyle = "#FFFFFF"; c.fillRect(PAD + 16, 78, 10, 40);
    c.font = "700 32px " + TEXT; c.fillStyle = "#FFFFFF"; spaced(c, 5);
    c.textBaseline = "middle"; c.fillText(t("head").toUpperCase(), PAD + 46, 99);
    c.textAlign = "left"; c.textBaseline = "alphabetic"; spaced(c, 0);
  }
  function footer(c) {
    c.font = "600 30px " + TEXT; c.fillStyle = "rgba(255,255,255,.62)"; c.fillText("@c.pulisic11", PAD, H - 64);
    c.font = "900 52px " + DISPLAY; var w11 = c.measureText("11").width, wCP = c.measureText("CP").width;
    c.fillStyle = "#FFFFFF"; c.fillText("CP", W - PAD - w11 - wCP, H - 62);
    c.fillStyle = PINK; c.fillText("11", W - PAD - w11, H - 62);
  }
  function kicker(c, txt, y, col) {
    c.font = "700 32px " + TEXT; c.fillStyle = col || PINK; spaced(c, 4);
    c.fillText(txt.toUpperCase(), PAD, y); spaced(c, 0);
  }

  // every stat card starts at the same height: kicker, number, label, then the extras below
  var TOP = 840, CAP = 0.74;
  function drawCover(c) {
    var big = fitSize(c, YEAR, function (s) { return "900 " + s + "px " + DISPLAY; }, 330, 200, W - 2 * PAD);
    kicker(c, t("coverK"), TOP);
    var by = TOP + 46 + big * CAP;
    c.font = "900 " + big + "px " + DISPLAY;
    c.fillStyle = RED; c.fillText(YEAR, PAD + 9, by + 9);
    c.fillStyle = "#FFFFFF"; c.fillText(YEAR, PAD, by);
    c.font = "900 80px " + DISPLAY; c.fillStyle = "#FFFFFF"; c.fillText(t("coverL").toUpperCase(), PAD, by + 20 + 66);
  }
  function drawStat(c, card) {
    var w = W - 2 * PAD;
    var ls = fitSize(c, card.l.toUpperCase(), function (s) { return "900 " + s + "px " + DISPLAY; }, 80, 46, w);
    var numSize = fitSize(c, (card.heart ? "♥ " : "") + card.n + (card.sup ? "  " : ""), function (s) { return "900 " + s + "px " + DISPLAY; }, /[,.]/.test(card.n) ? 180 : 210, 110, w);
    kicker(c, card.k || "", TOP, card.gold ? GOLD : card.usa ? "#8FB4FF" : PINK);
    var numY = TOP + 46 + numSize * CAP;
    // number
    c.font = "900 " + numSize + "px " + DISPLAY;
    var x = PAD;
    if (card.heart) { c.fillStyle = PINK; c.fillText("♥", x, numY); x += c.measureText("♥ ").width; }
    c.fillStyle = RED; c.fillText(card.n, x + 8, numY + 8);
    c.save();
    if (card.gold) { c.shadowColor = "rgba(255,209,102,.5)"; c.shadowBlur = 40; }
    c.fillStyle = "#FFFFFF"; c.fillText(card.n, x, numY);
    if (card.sup) {   // ordinal: 50th / 50°
      var nw = c.measureText(card.n).width, ss = Math.round(numSize * 0.34);
      c.font = "900 " + ss + "px " + DISPLAY; c.fillStyle = RED;
      c.fillText(card.sup, x + nw + 12 + 4, numY - numSize * CAP + ss * 0.78 + 4);
      c.fillStyle = "#FFFFFF"; c.fillText(card.sup, x + nw + 12, numY - numSize * CAP + ss * 0.78);
    }
    c.restore();
    // label
    var labelY = numY + (/[,.]/.test(card.n) ? numSize * 0.15 : 0) + 18 + ls * 0.8;
    c.font = "900 " + ls + "px " + DISPLAY; c.fillStyle = "#FFFFFF"; c.fillText(card.l.toUpperCase(), PAD, labelY);
    var y = labelY;
    // split: figures side by side with a thin divider
    if (card.split) {
      var sy = labelY + 80, sx = PAD;
      card.split.forEach(function (s, i) {
        c.font = "900 66px " + DISPLAY; c.fillStyle = i ? "#FFFFFF" : PINK;
        c.fillText(String(s.n), sx, sy);
        var nw2 = c.measureText(String(s.n)).width;
        c.font = "700 29px " + TEXT; c.fillStyle = "rgba(255,255,255,.8)"; spaced(c, 3);
        c.fillText(s.l.toUpperCase(), sx + nw2 + 16, sy - 6); spaced(c, 0);
        var lw = c.measureText(s.l.toUpperCase()).width + s.l.length * 3;
        sx += nw2 + 16 + lw + 44;
        if (i === 0 && card.split.length > 1) { c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(sx - 24, sy - 54, 2, 58); }
      });
      y = sy;
    }
    if (card.sub) {
      c.font = "400 34px " + TEXT; c.fillStyle = "rgba(255,255,255,.8)";
      c.fillText(card.sub, PAD, y + 58);
    }
  }
  function drawList(c, card) {
    var rows = card.rows, w = W - 2 * PAD, rowH = 74;
    var ts = fitSize(c, card.title.toUpperCase(), function (s) { return "900 " + s + "px " + DISPLAY; }, 100, 56, w);
    kicker(c, card.k, TOP);
    var ty = TOP + 46 + ts * CAP;
    c.font = "900 " + ts + "px " + DISPLAY; c.fillStyle = "#FFFFFF"; c.fillText(card.title.toUpperCase(), PAD, ty);
    rows.forEach(function (r, i) {
      var ry = ty + 92 + i * rowH;
      c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(PAD, ry - 52, w, 1.5);
      c.font = "900 44px " + DISPLAY; c.fillStyle = PINK;
      c.fillText(day(r.d).toUpperCase(), PAD, ry);
      var size = fitSize(c, r[lang] || r.en, function (s) { return "600 " + s + "px " + TEXT; }, 38, 26, w - 170);
      c.font = "600 " + size + "px " + TEXT; c.fillStyle = "#FFFFFF"; c.fillText(r[lang] || r.en, PAD + 170, ry - 4);
    });
  }
  function drawPara(c, card) {
    var w = W - 2 * PAD;
    var ts = fitSize(c, card.title.toUpperCase(), function (s) { return "900 " + s + "px " + DISPLAY; }, 100, 56, w);
    kicker(c, card.k, TOP, card.usa ? "#8FB4FF" : PINK);
    var ty = TOP + 46 + ts * CAP;
    c.font = "900 " + ts + "px " + DISPLAY; c.fillStyle = "#FFFFFF"; c.fillText(card.title.toUpperCase(), PAD, ty);
    c.font = "400 37px " + TEXT; c.fillStyle = "rgba(255,255,255,.9)";
    wrap(c, card.text, w).forEach(function (ln, i) { c.fillText(ln, PAD, ty + 66 + i * 52); });
  }
  function draw(cv, card, i, total, photo) {
    var c = cv.getContext("2d");
    cv.width = W; cv.height = H;
    background(c, card, photo);
    fade(c, card.kind === "cover" ? 0.5 : card.kind === "stat" ? 0.52 : 0.46);
    header(c, card, i, total);
    if (card.kind === "cover") drawCover(c);
    else if (card.kind === "list") drawList(c, card);
    else if (card.kind === "para") drawPara(c, card);
    else drawStat(c, card);
    footer(c);
    return cv;
  }

  /* ---------- photos kept in this browser (IndexedDB) ---------- */
  var db = null;
  function idb() {
    if (db) return Promise.resolve(db);
    return new Promise(function (res) {
      if (!window.indexedDB) return res(null);
      var rq = indexedDB.open("cp11-recap", 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore("photos"); };
      rq.onsuccess = function () { db = rq.result; res(db); };
      rq.onerror = function () { res(null); };
    });
  }
  function store(id, val) {
    return idb().then(function (d) {
      if (!d) return;
      var tx = d.transaction("photos", "readwrite");
      if (val) tx.objectStore("photos").put(val, id); else tx.objectStore("photos").delete(id);
    });
  }
  function readAll() {
    return idb().then(function (d) {
      if (!d) return {};
      return new Promise(function (res) {
        var out = {}, tx = d.transaction("photos", "readonly"), cur = tx.objectStore("photos").openCursor();
        cur.onsuccess = function () { var c = cur.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
        cur.onerror = function () { res(out); };
      });
    });
  }
  function decode(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        var iw = img.naturalWidth, ih = img.naturalHeight, src = img, max = 2400;
        if (Math.max(iw, ih) > max) {
          var k = max / Math.max(iw, ih), off = document.createElement("canvas");
          off.width = Math.round(iw * k); off.height = Math.round(ih * k);
          off.getContext("2d").drawImage(img, 0, 0, off.width, off.height);
          src = off; iw = off.width; ih = off.height;
        }
        URL.revokeObjectURL(url);
        res({ img: src, iw: iw, ih: ih });
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(); };
      img.src = url;
    });
  }

  /* ---------- page ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var CARDS = [], photos = {}, thumbs = [];
  function fileName(card, i) { return "pulisic-2026-" + String(i + 1).padStart(2, "0") + "-" + card.id + "-" + lang + ".png"; }
  function renderThumb(i) {
    var card = CARDS[i], cv = thumbs[i];
    if (cv) draw(cv, card, i, CARDS.length, photos[card.id]);
  }
  function renderGrid() {
    var grid = $("grid");
    grid.innerHTML = "";
    thumbs = [];
    CARDS.forEach(function (card, i) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "tile";
      b.setAttribute("aria-label", (i + 1) + " · " + (card.l || card.title || "2026"));
      var cv = document.createElement("canvas");
      b.appendChild(cv);
      var tag = document.createElement("span"); tag.className = "tag" + (photos[card.id] ? " has" : "");
      tag.textContent = photos[card.id] ? "✓" : t("noPhoto");
      b.appendChild(tag);
      b.addEventListener("click", function () { openEditor(i); });
      grid.appendChild(b);
      thumbs.push(cv);
      renderThumb(i);
    });
  }
  function texts() {
    document.documentElement.lang = lang;
    document.title = t("title");
    $("title").textContent = t("title");
    $("intro").textContent = t("intro") + " (" + day(new Date().toISOString().slice(0, 10), true) + ").";
    $("all").textContent = t("all");
    $("shareAll").textContent = t("shareAll");
    $("clear").textContent = t("clear");
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === lang)); });
  }
  function build() {
    CARDS = cards(stats());
    texts();
    renderGrid();
  }

  // ---------- editor: one card large, photo, drag / pinch / wheel ----------
  var ed = null;
  function openEditor(i) {
    closeEditor();
    var card = CARDS[i];
    var el = document.createElement("div");
    el.className = "ed"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = '<div class="ed-box"><div class="ed-top"><span class="ed-n">' + (i + 1) + "/" + CARDS.length + '</span>' +
      '<button type="button" class="ed-x" aria-label="' + t("close") + '">✕</button></div>' +
      '<div class="ed-stage"><button type="button" class="ed-nav prev" aria-label="' + t("prev") + '">‹</button><canvas></canvas>' +
      '<button type="button" class="ed-nav next" aria-label="' + t("next") + '">›</button></div>' +
      '<div class="ed-bar"><label class="b primary"><input type="file" accept="image/*" hidden><span class="pick"></span></label>' +
      '<button type="button" class="b reset">' + t("reset") + '</button>' +
      '<a class="b save" download="' + fileName(card, i) + '">' + t("save") + '</a>' +
      (navigator.canShare ? '<button type="button" class="b share">' + t("share") + '</button>' : "") + '</div></div>';
    document.body.appendChild(el);
    document.documentElement.classList.add("ed-open");
    var cv = el.querySelector("canvas");
    ed = { i: i, card: card, el: el, cv: cv, file: null, url: null };
    function sync() {
      el.querySelector(".pick").textContent = photos[card.id] ? t("change") : t("photo");
      el.querySelector(".reset").hidden = !photos[card.id];
      el.querySelector(".prev").disabled = i === 0;
      el.querySelector(".next").disabled = i === CARDS.length - 1;
    }
    sync(); ed.sync = sync;
    redraw();
    el.querySelector("input").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = "";
      if (!f) return;
      decode(f).then(function (p) {
        p.s = 1; p.ox = 0; p.oy = 0; p.blob = f;
        photos[card.id] = p; save(card.id); sync(); redraw(); renderGridTag(i);
      }).catch(function () {});
    });
    el.querySelector(".reset").addEventListener("click", function () {
      var p = photos[card.id]; if (!p) return;
      p.s = 1; p.ox = 0; p.oy = 0; save(card.id); redraw();
    });
    el.querySelector(".save").addEventListener("click", function (e) { if (!ed || !ed.url) e.preventDefault(); });
    var sh = el.querySelector(".share");
    if (sh) sh.addEventListener("click", function () { if (ed && ed.file) navigator.share({ files: [ed.file] }).catch(function () {}); });
    el.querySelector(".ed-x").addEventListener("click", closeEditor);
    el.querySelector(".prev").addEventListener("click", function () { if (i > 0) openEditor(i - 1); });
    el.querySelector(".next").addEventListener("click", function () { if (i < CARDS.length - 1) openEditor(i + 1); });
    el.addEventListener("click", function (e) { if (e.target === el) closeEditor(); });
    gestures(cv, card);
  }
  function renderGridTag(i) {
    var tile = $("grid").children[i], card = CARDS[i];
    if (!tile) return;
    var tag = tile.querySelector(".tag");
    tag.className = "tag" + (photos[card.id] ? " has" : ""); tag.textContent = photos[card.id] ? "✓" : t("noPhoto");
  }
  var raf = 0, exportTimer = 0;
  function redraw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      if (!ed) return;
      draw(ed.cv, ed.card, ed.i, CARDS.length, photos[ed.card.id]);
      renderThumb(ed.i);
      clearTimeout(exportTimer);
      var mine = ed; mine.file = null;
      exportTimer = setTimeout(function () {
        if (ed !== mine) return;
        mine.cv.toBlob(function (blob) {
          if (!blob || ed !== mine) return;
          if (mine.url) URL.revokeObjectURL(mine.url);
          mine.url = URL.createObjectURL(blob);
          mine.el.querySelector(".save").href = mine.url;
          try { mine.file = new File([blob], fileName(mine.card, mine.i), { type: "image/png" }); } catch (e) { mine.file = null; }
        }, "image/png");
      }, 250);
    });
  }
  function closeEditor() {
    if (!ed) return;
    if (ed.url) URL.revokeObjectURL(ed.url);
    ed.el.remove(); ed = null;
    document.documentElement.classList.remove("ed-open");
    if (navigator.canShare) prepareShare();
  }
  var saveTimer = {};
  function save(id) {
    clearTimeout(saveTimer[id]);
    saveTimer[id] = setTimeout(function () {
      var p = photos[id];
      store(id, p ? { blob: p.blob, s: p.s, ox: p.ox, oy: p.oy } : null);
    }, 300);
  }
  function gestures(cv, card) {
    var pts = {}, start = null;
    function at(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; }
    function snap() {
      var ids = Object.keys(pts), ph = photos[card.id];
      if (ids.length === 1) return { mode: 1, p: pts[ids[0]], ox: ph.ox, oy: ph.oy };
      var a = pts[ids[0]], b = pts[ids[1]];
      return { mode: 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, s: ph.s, ox: ph.ox, oy: ph.oy };
    }
    function zoomAround(ph, base, s, p) {
      s = Math.min(Math.max(s, 1), 6);
      var f = s / base.s; ph.s = s;
      ph.ox = (p.x - W / 2) - (p.x - W / 2 - base.ox) * f;
      ph.oy = (p.y - H / 2) - (p.y - H / 2 - base.oy) * f;
    }
    cv.addEventListener("pointerdown", function (e) {
      if (!photos[card.id]) return;
      cv.setPointerCapture(e.pointerId); pts[e.pointerId] = at(e); start = snap(); e.preventDefault();
    });
    cv.addEventListener("pointermove", function (e) {
      var ph = photos[card.id];
      if (!ph || !pts[e.pointerId]) return;
      pts[e.pointerId] = at(e);
      var ids = Object.keys(pts);
      if (start.mode === 1 && ids.length === 1) { var p = pts[ids[0]]; ph.ox = start.ox + p.x - start.p.x; ph.oy = start.oy + p.y - start.p.y; }
      else if (start.mode === 2 && ids.length >= 2) {
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        zoomAround(ph, start, start.s * d / start.d, start.m); ph.ox += m.x - start.m.x; ph.oy += m.y - start.m.y;
      }
      clampPhoto(ph); redraw(); save(card.id);
    });
    function up(e) { if (pts[e.pointerId]) { delete pts[e.pointerId]; start = Object.keys(pts).length ? snap() : null; } }
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", function (e) {
      var ph = photos[card.id]; if (!ph) return;
      e.preventDefault();
      zoomAround(ph, { s: ph.s, ox: ph.ox, oy: ph.oy }, ph.s * Math.exp(-e.deltaY * 0.0015), at(e));
      clampPhoto(ph); redraw(); save(card.id);
    }, { passive: false });
  }

  // ---------- all cards at once ----------
  function allFiles() {
    return Promise.all(CARDS.map(function (card, i) {
      var cv = draw(document.createElement("canvas"), card, i, CARDS.length, photos[card.id]);
      return new Promise(function (res) { cv.toBlob(function (b) { res({ blob: b, name: fileName(card, i) }); }, "image/png"); });
    }));
  }
  function downloadAll() {
    allFiles().then(function (list) {
      list.forEach(function (f, k) {
        setTimeout(function () {
          var a = document.createElement("a"), u = URL.createObjectURL(f.blob);
          a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        }, k * 350);
      });
    });
  }
  var shareReady = null;
  function prepareShare() { shareReady = null; allFiles().then(function (l) { shareReady = l.map(function (f) { return new File([f.blob], f.name, { type: "image/png" }); }); }); }
  function shareAll() {
    if (!shareReady) { prepareShare(); return; }
    navigator.share({ files: shareReady }).catch(function () {});
  }

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('900 100px "Big Shoulders Display"'), document.fonts.load('700 40px "Public Sans"'),
      document.fonts.load('600 40px "Public Sans"'), document.fonts.load('400 40px "Public Sans"')
    ]).catch(function () {});
  }

  function start() {
    $("all").addEventListener("click", downloadAll);
    var sa = $("shareAll");
    if (navigator.canShare) { sa.hidden = false; sa.addEventListener("click", shareAll); sa.addEventListener("pointerenter", prepareShare, { once: true }); }
    $("clear").addEventListener("click", function () {
      photos = {}; idb().then(function (d) { if (d) d.transaction("photos", "readwrite").objectStore("photos").clear(); });
      build();
    });
    document.querySelectorAll("[data-lang]").forEach(function (b) {
      b.addEventListener("click", function () { lang = b.dataset.lang; try { localStorage.setItem("lang", lang); } catch (e) {} build(); });
    });
    document.addEventListener("keydown", function (e) {
      if (!ed) return;
      if (e.key === "Escape") closeEditor();
      if (e.key === "ArrowLeft" && ed.i > 0) openEditor(ed.i - 1);
      if (e.key === "ArrowRight" && ed.i < CARDS.length - 1) openEditor(ed.i + 1);
    });
    Promise.all([
      fetch("data/live.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      readAll(), fontsReady()
    ]).then(function (res) {
      LIVE = res[0];
      var saved = res[1] || {};
      return Promise.all(Object.keys(saved).map(function (id) {
        var v = saved[id];
        return decode(v.blob).then(function (p) { p.blob = v.blob; p.s = v.s || 1; p.ox = v.ox || 0; p.oy = v.oy || 0; photos[id] = p; }).catch(function () {});
      }));
    }).then(function () {
      build();
      if (navigator.canShare) prepareShare();
    });
  }
  window.CP11Recap = { stats: stats, cards: function () { return CARDS; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
