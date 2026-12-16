// Daily updater: writes data/live.json, which the page merges over assets/data.js.
// Runs in GitHub Actions (Node 20+, no dependencies). Every part is optional:
//   FOOTBALL_DATA_TOKEN  -> Serie A table + Milan fixtures/results (football-data.org, free tier)
//   API_FOOTBALL_KEY     -> Europa League table, USA fixtures, Pulisic's full stats (api-sports.io, free tier)
//   IG_USER_ID + IG_ACCESS_TOKEN -> Instagram public counts via the official Graph API
//                                   "Business Discovery" endpoint (needs your own IG Business/Creator
//                                   account linked to a Facebook Page — see README)
//   FAN_HANDLE / ATHLETE_HANDLE -> usernames (defaults: c.pulisic11 / cmpulisic)
import { readFile, writeFile, mkdir } from "node:fs/promises";

const OUT = new URL("../data/live.json", import.meta.url);
const today = new Date().toISOString().slice(0, 10);
const MILAN_ID = 98; // AC Milan on football-data.org

let live = {};
try { live = JSON.parse(await readFile(OUT, "utf8")); } catch { /* first run */ }
live.updated = today;

const IG_TOKEN_FOR_MASK = process.env.IG_ACCESS_TOKEN || "";
async function getJSON(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) }); // 30 s per request
  if (!r.ok) {
    // add the API's own explanation (Graph API: error.message / code), never the URL query (it holds the token)
    let why = "";
    try { const b = await r.json(); const e = b.error || b; why = [e.message, e.code != null ? `code ${e.code}` : "", e.error_subcode ? `subcode ${e.error_subcode}` : ""].filter(Boolean).join(", "); } catch { /* not JSON */ }
    if (IG_TOKEN_FOR_MASK) why = why.split(IG_TOKEN_FOR_MASK).join("***");
    throw new Error(`${r.status} ${r.statusText} for ${url.split("?")[0]}${why ? " — " + why.slice(0, 300) : ""}`);
  }
  return r.json();
}

/* ---------- football-data.org ---------- */
const FD = process.env.FOOTBALL_DATA_TOKEN;
if (FD) {
  const h = { "X-Auth-Token": FD };
  const base = "https://api.football-data.org/v4";
  const compName = (m) => {
    const n = m.competition?.name || "";
    const md = m.matchday ? ` · MD ${m.matchday}` : "";
    return n + md;
  };
  const name = (t) => (t.id === MILAN_ID ? "AC Milan" : t.shortName || t.name);

  try {
    const st = await getJSON(`${base}/competitions/SA/standings`, h);
    const table = st.standings.find((s) => s.type === "TOTAL").table;
    live.standings = live.standings || {};
    live.standings.serieA = {
      label: `Serie A ${st.season.startDate.slice(0, 4)}/${String(+st.season.startDate.slice(0, 4) + 1).slice(2)}`,
      asOf: today,
      note: { en: `After matchday ${st.season.currentMatchday}`, it: `Dopo la ${st.season.currentMatchday}ª giornata` },
      zones: { cl: [1, 4], el: [5, 5], ecl: [6, 6], rel: [18, 20] },
      rows: table.map((r) => [name(r.team), r.playedGames, r.won, r.draw, r.lost, r.points]),
    };
    console.log("Serie A table: ok");
  } catch (e) { console.warn("Serie A table skipped:", e.message); }

  try {
    // no "limit" here: with it the API returned matches months ahead instead of the next ones
    const up = await getJSON(`${base}/teams/${MILAN_ID}/matches?status=SCHEDULED,TIMED`, h);
    live.fd = live.fd || {};
    live.fd.fixtures = up.matches.sort((a, b) => Date.parse(a.utcDate) - Date.parse(b.utcDate)).slice(0, 8).map((m) => ({
      team: "milan", comp: compName(m), home: name(m.homeTeam), away: name(m.awayTeam), date: m.utcDate, venue: m.venue || "",
    }));
    const done = await getJSON(`${base}/teams/${MILAN_ID}/matches?status=FINISHED&limit=40`, h);
    live.fd.results = done.matches.slice(-5).reverse().map((m) => ({
      comp: m.competition?.name || "", home: name(m.homeTeam), away: name(m.awayTeam),
      score: `${m.score.fullTime.home}–${m.score.fullTime.away}`, date: m.utcDate.slice(0, 10), id: m.id,
    }));
    // a Milan match being played right now: its goals already count in the scorers list, but it is not "finished" yet
    const now = await getJSON(`${base}/teams/${MILAN_ID}/matches?status=IN_PLAY,PAUSED,LIVE`, h);
    live.fd.playing = (now.matches || []).length > 0;
    console.log(`Milan Serie A fixtures: ${live.fd.fixtures.length}, results: ${live.fd.results.length}${live.fd.playing ? " (match in progress)" : ""}`);
  } catch (e) { console.warn("Milan fixtures skipped:", e.message); }

  try {
    // Pulisic's Serie A numbers from the league scorers list (he appears once he has scored)
    const sc = await getJSON(`${base}/competitions/SA/scorers?limit=200`, h);
    const me = sc.scorers.find((x) => /pulisic/i.test(x.player?.name || ""));
    if (me) {
      // playedMatches in this feed counts the team's matches, not his appearances, so it is not used
      live.fd = live.fd || {};
      live.fd.stats = { asOf: today, goals: me.goals ?? 0, assists: me.assists ?? 0 };
      console.log(`Pulisic: ${me.goals} goals, ${me.assists ?? 0} assists`);
    } else {
      console.log("Pulisic not in the scorers list yet — stats left as is.");
    }
  } catch (e) { console.warn("Scorers skipped:", e.message); }
} else {
  console.log("FOOTBALL_DATA_TOKEN not set — football data left as is.");
}

/* ---------- API-Football (api-sports.io), free plan: 100 requests/day ----------
   Runs about once a day (and on every manual run) and costs ~12 requests:
   Europa League table, all Milan and USA fixtures/results, Pulisic's appearances,
   starts and shots, and his all-competition Milan totals. */
const AFK = process.env.API_FOOTBALL_KEY;
const AF_EVERY = 20 * 3600e3;
const manual = process.env.GITHUB_EVENT_NAME && process.env.GITHUB_EVENT_NAME !== "schedule";
if (AFK && (manual || !live.af?.at || Date.now() - Date.parse(live.af.at) > AF_EVERY)) {
  const base = "https://v3.football.api-sports.io";
  let used = 0;
  async function af(path) {
    used++;
    const j = await getJSON(base + path, { "x-apisports-key": AFK });
    const errs = j.errors && (Array.isArray(j.errors) ? j.errors : Object.values(j.errors));
    if (errs && errs.length) throw new Error(errs.join("; "));
    return j.response;
  }
  const A = live.af || {};
  A.ids = A.ids || {};
  const seasonNow = (() => { const d = new Date(); return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; })();
  const round = (r) => (r || "").replace(/^(Regular Season|League Stage|League phase)\s*-\s*/i, "MD ");
  const nm = (t) => (t.id === A.ids.milan ? "AC Milan" : t.id === A.ids.usa ? "USA" : t.name);
  const fx = (m, team) => ({
    team, comp: `${m.league.name}${m.league.round ? " · " + round(m.league.round) : ""}`,
    home: nm(m.teams.home), away: nm(m.teams.away), date: m.fixture.date,
    venue: [m.fixture.venue?.name, m.fixture.venue?.city].filter(Boolean).join(", "),
    timeTbc: m.fixture.status?.short === "TBD" || undefined,
  });
  try {
    if (!A.ids.milan) A.ids.milan = (await af("/teams?name=AC%20Milan"))[0]?.team.id;
    if (!A.ids.usa) A.ids.usa = (await af("/teams?name=USA")).find((x) => x.team.national)?.team.id;
    if (!A.ids.el) A.ids.el = (await af("/leagues?id=3"))[0]?.league.id;
    console.log("API-Football ids:", JSON.stringify(A.ids));

    try {
      const st = await af(`/standings?league=${A.ids.el}&season=${seasonNow}`);
      const tbl = st[0]?.league.standings[0] || [];
      if (tbl.length) {
        A.europaLeague = {
          label: `UEFA Europa League ${seasonNow}/${String(seasonNow + 1).slice(2)}`,
          asOf: today,
          note: { en: `League phase, after matchday ${tbl[0].all.played}`, it: `Fase campionato, dopo la ${tbl[0].all.played}ª giornata` },
          zones: { r16: [1, 8], po: [9, 24], out: [25, 36] },
          rows: tbl.map((r) => [r.rank, nm(r.team), r.all.played, r.all.win, r.all.draw, r.all.lose, r.points]),
        };
        console.log(`Europa League table: ${tbl.length} rows`);
      }
    } catch (e) { console.warn("Europa League table skipped:", e.message); }

    try {
      const next = await af(`/fixtures?team=${A.ids.milan}&next=10`);
      const last = await af(`/fixtures?team=${A.ids.milan}&last=5`);
      A.milanFixtures = next.map((m) => fx(m, "milan"));
      A.milanResults = last.map((m) => ({
        comp: m.league.name, home: nm(m.teams.home), away: nm(m.teams.away),
        score: `${m.goals.home}–${m.goals.away}`, date: m.fixture.date.slice(0, 10),
      }));
      console.log(`Milan fixtures (all competitions): ${A.milanFixtures.length}, results: ${A.milanResults.length}`);
    } catch (e) { console.warn("Milan fixtures (API-Football) skipped:", e.message); }

    try {
      const nextUsa = await af(`/fixtures?team=${A.ids.usa}&next=5`);
      A.usaFixtures = nextUsa.map((m) => fx(m, "usa"));
      console.log(`USA fixtures: ${A.usaFixtures.length}`);
    } catch (e) { console.warn("USA fixtures skipped:", e.message); }

    try {
      if (!A.ids.pulisic) {
        const found = await af(`/players?team=${A.ids.milan}&season=${seasonNow}&search=pulisic`);
        A.ids.pulisic = found[0]?.player.id;
      }
      const milanStats = async (season) => {
        const r = await af(`/players?id=${A.ids.pulisic}&season=${season}`);
        return (r[0]?.statistics || []).filter((x) => x.team.id === A.ids.milan);
      };
      const cur = await milanStats(seasonNow);
      const sa = cur.find((x) => /serie a/i.test(x.league.name));
      if (sa) {
        A.serieA = {
          asOf: today, apps: sa.games.appearences ?? 0, starts: sa.games.lineups ?? 0,
          goals: sa.goals.total ?? 0, assists: sa.goals.assists ?? 0,
          shots: sa.shots.total ?? 0, shotsOnTarget: sa.shots.on ?? 0,
        };
        console.log(`Pulisic Serie A: ${A.serieA.apps} apps (${A.serieA.starts} starts), ${A.serieA.goals} G, ${A.serieA.assists} A`);
      }
      // all-competition Milan totals since he joined (2023/24)
      let apps = 0, goals = 0, assists = 0;
      for (let y = 2023; y <= seasonNow; y++) {
        const list = y === seasonNow ? cur : await milanStats(y);
        list.forEach((x) => { apps += x.games.appearences || 0; goals += x.goals.total || 0; assists += x.goals.assists || 0; });
      }
      if (apps) { A.milanTotals = { apps, goals, assists, asOf: today }; console.log(`Milan totals: ${apps} apps, ${goals} G, ${assists} A`); }
    } catch (e) { console.warn("Pulisic stats (API-Football) skipped:", e.message); }

    A.at = new Date().toISOString();
  } catch (e) { console.warn("API-Football skipped:", e.message); }
  live.af = A;
  console.log(`API-Football requests used this run: ${used}`);
} else if (AFK) {
  console.log("API-Football: already updated in the last 20 h — skipped to save the daily quota.");
} else {
  console.log("API_FOOTBALL_KEY not set — Europa League, USA and full stats left as is.");
}

/* ---------- Wikipedia (official MediaWiki API, free, no key) ----------
   Europa League league-phase table and Pulisic's USA caps/goals.
   Checked every 6 hours. If a page changes its layout and can't be read,
   the previous values are kept and the run continues. */
const WIKI_EVERY = 6 * 3600e3;
if (!live.wiki?.at || manual || Date.now() - Date.parse(live.wiki.at) > WIKI_EVERY) {
  const W = live.wiki || {};
  const UA = { "User-Agent": "pulisic11-fan-site/1.0 (https://github.com/klseier/pulisic11; GitHub Actions)" };
  const wiki = async (page) => {
    const url = `https://en.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=text%7Cwikitext&page=${encodeURIComponent(page)}`;
    const j = await getJSON(url, UA);
    if (j.error) throw new Error(`${page}: ${j.error.info}`);
    return j.parse;
  };
  const strip = (h) => h.replace(/<sup[\s\S]*?<\/sup>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, "")
    .replace(/&#160;|&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–").replace(/&#8722;|&minus;|−/g, "-")
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\[[^\]]{1,3}\]/g, "").replace(/\s+/g, " ").trim();

  // 1) Europa League league-phase table: first wikitable with Pos/Team/Pld/W/D/L/Pts headers and 30+ rows
  try {
    const y = (() => { const d = new Date(); return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; })();
    const yy = String((y + 1) % 100).padStart(2, "0");
    let html = "";
    for (const title of [`${y}–${yy} UEFA Europa League league phase`, `${y}–${yy} UEFA Europa League`]) {
      try { html = (await wiki(title)).text; break; } catch (e) { console.warn("Wikipedia:", e.message); }
    }
    let rows = null;
    for (const t of html.match(/<table[^>]*wikitable[\s\S]*?<\/table>/gi) || []) {
      const trs = (t.match(/<tr[\s\S]*?<\/tr>/gi) || []).map((tr) => (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map(strip));
      const hi = trs.findIndex((c) => c.includes("Pld") && c.includes("Pts") && c.some((x) => /^Pos/.test(x)));
      if (hi < 0) continue;
      const head = trs[hi], col = (k) => head.findIndex((x) => x === k || x.startsWith(k));
      const iPos = col("Pos"), iTeam = col("Team"), iP = col("Pld"), iW = col("W"), iD = col("D"), iL = col("L"), iPts = col("Pts");
      const data = trs.slice(hi + 1).filter((c) => /^\d+$/.test(c[iPos] || "") && /^\d+$/.test(c[iPts] || ""));
      if (data.length >= 30) {
        rows = data.map((c) => [+c[iPos], c[iTeam].replace(/\s*\((H|X|E|C)\)$/, "").replace(/^Milan$/, "AC Milan"), +c[iP], +c[iW], +c[iD], +c[iL], +c[iPts]]);
        break;
      }
    }
    if (rows) {
      W.europaLeague = {
        label: `UEFA Europa League ${y}/${yy}`, asOf: today,
        note: { en: `League phase, after matchday ${Math.max(...rows.map((r) => r[2]))} (Wikipedia)`, it: `Fase campionato, dopo la ${Math.max(...rows.map((r) => r[2]))}ª giornata (Wikipedia)` },
        zones: { r16: [1, 8], po: [9, 24], out: [25, 36] },
        rows,
      };
      console.log(`Europa League table (Wikipedia): ${rows.length} rows, Milan ${JSON.stringify(rows.find((r) => /milan/i.test(r[1])))}`);
    } else console.warn("Europa League table (Wikipedia): table not found — previous values kept.");
  } catch (e) { console.warn("Europa League table (Wikipedia) skipped:", e.message); }

  // 2) Pulisic's senior USA caps and goals from his infobox
  try {
    const pg = await wiki("Christian Pulisic");
    const wt = pg.wikitext || "", html = pg.text || "";
    const param = (name) => { const m = wt.match(new RegExp("\\|\\s*" + name + "\\s*=\\s*([^\\n]*)")); return m ? m[1].split(/\n\s*\|/)[0].trim() : null; };
    const youth = /under|U-?\s?\d{2}\b|olympic/i;
    let caps = NaN, goals = NaN, asOf = today;

    // a) infobox parameters in the wikitext (nationalteamN / nationalcapsN / nationalgoalsN)
    for (let i = 1; i <= 12; i++) {
      const team = param("nationalteam" + i);
      if (team && /United States/i.test(team) && !youth.test(team)) {
        caps = parseInt(param("nationalcaps" + i), 10); goals = parseInt(param("nationalgoals" + i), 10);
      }
    }
    // b) fallback: the rendered infobox, row "United States  90 (33)" (senior team is the last such row)
    if (isNaN(caps)) {
      const box = (html.match(/<table[^>]*infobox[\s\S]*?<\/table>/i) || [""])[0];
      const rows = (box.match(/<tr[\s\S]*?<\/tr>/gi) || []).map((r) => strip(r.replace(/<\/t[hd]>/gi, " ")));
      const hits = rows.filter((r) => /United States/i.test(r) && !youth.test(r) && /\d+\s*\(\s*\d+\s*\)/.test(r));
      if (hits.length) {
        const m = hits[hits.length - 1].match(/(\d+)\s*\(\s*(\d+)\s*\)\s*$/) || hits[hits.length - 1].match(/(\d+)\s*\(\s*(\d+)\s*\)/);
        caps = parseInt(m[1], 10); goals = parseInt(m[2], 10);
      }
      const upd = rows.find((r) => /National team caps and goals correct as of/i.test(r)) ||
                  (strip(html).match(/National team caps and goals correct as of ([^.]+?\d{4})/i) || [])[0];
      const dm = upd && upd.match(/(\d{1,2} [A-Z][a-z]+ \d{4})/);
      if (dm) { const d = Date.parse(dm[1] + " UTC"); if (!isNaN(d)) asOf = new Date(d).toISOString().slice(0, 10); }
    } else {
      const upd = (param("nationalteam-update") || "").replace(/\{\{[^|}]*\|/, "").replace(/[{}]/g, "").replace(/\|/g, " ").trim();
      const d = Date.parse(upd + " UTC");
      if (!isNaN(d)) asOf = new Date(d).toISOString().slice(0, 10);
    }

    if (!isNaN(caps) && !isNaN(goals) && caps > 0) {
      W.usa = { caps, goals, asOf };
      console.log(`USA (Wikipedia): ${caps} caps, ${goals} goals, as of ${asOf}`);
    } else {
      console.warn("USA caps (Wikipedia): senior team row not found — previous values kept. Debug lines below:");
      wt.split("\n").filter((l) => /national|caps|United States/i.test(l)).slice(0, 15).forEach((l) => console.warn("  wt> " + l.slice(0, 160)));
      const box = (html.match(/<table[^>]*infobox[\s\S]*?<\/table>/i) || [""])[0];
      (box.match(/<tr[\s\S]*?<\/tr>/gi) || []).map(strip).filter((r) => /United States|International/i.test(r)).slice(0, 10)
        .forEach((r) => console.warn("  box> " + r.slice(0, 160)));
    }
  } catch (e) { console.warn("USA caps (Wikipedia) skipped:", e.message); }

  // 3) Pulisic's goals for Milan from the "<season> AC Milan season" articles (match boxes list scorers + minutes)
  try {
    const y0 = 2023;
    const yNow = (() => { const d = new Date(); return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; })();
    const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
    const compOf = (h) => /supercoppa|super cup/i.test(h) ? "Supercoppa Italiana" : /coppa italia/i.test(h) ? "Coppa Italia"
      : /champions league/i.test(h) ? "Champions League" : /europa league/i.test(h) ? "Europa League"
      : /conference league/i.test(h) ? "Conference League" : /serie a/i.test(h) ? "Serie A"
      : /friendl|pre-season|preseason|club friendl|trofeo/i.test(h) ? "friendly" : null;
    const all = [];
    for (let y = y0; y <= yNow; y++) {
      const title = `${y}–${String((y + 1) % 100).padStart(2, "0")} AC Milan season`;
      let html;
      try { html = (await wiki(title)).text; } catch (e) { console.warn("Goals (Wikipedia):", e.message); continue; }
      // walk headings and match boxes in page order; the nearest heading tells the competition
      const re = /<h[2-5][^>]*>([\s\S]*?)<\/h[2-5]>|<div[^>]*class="[^"]*footballbox[^"]*"[\s\S]*?<div[^>]*class="[^"]*fright[^"]*"|<table[^>]*class="[^"]*vevent[^"]*"[\s\S]*?<\/table>/gi;
      let m, comp = null, found = 0, boxes = 0, firstBox = "";
      while ((m = re.exec(html))) {
        if (m[1] !== undefined) { const c = compOf(strip(m[1])); if (c) comp = c; continue; }
        boxes++;
        const block = m[0];
        const text = strip(block.replace(/<\/(td|th|li|div|tr)>|<br\s*\/?>/gi, " | "));
        if (!firstBox) firstBox = text.slice(0, 220);
        const roundComp = compOf((block.match(/class="[^"]*frnd[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "");
        const c = roundComp || comp;
        if (c === "friendly") continue;
        const pm = text.match(/Pulisic\s*((?:\d{1,3}(?:\+\d{1,2})?\s*['′’]\s*(?:\((?:pen|p)\.?\)\s*)?,?\s*)+)/i);
        if (!pm) continue;
        const minutes = [...pm[1].matchAll(/(\d{1,3}(?:\+\d{1,2})?)\s*['′’]\s*(\((?:pen|p)\.?\))?/gi)].map((x) => x[1] + "'" + (x[2] ? " (pen.)" : ""));
        const iso = (block.match(/datetime="(\d{4}-\d{2}-\d{2})/) || [])[1];
        const dm = text.match(new RegExp("(\\d{1,2}) (" + MONTHS + ") (\\d{4})"));
        const date = iso || (dm ? new Date(Date.parse(`${dm[1]} ${dm[2]} ${dm[3]} UTC`)).toISOString().slice(0, 10) : null);
        const teams = [...block.matchAll(/class="[^"]*(?:fhome|faway|fn org)[^"]*"[^>]*>([\s\S]*?)<\/(?:th|span|td)>/gi)].map((x) => strip(x[1])).filter(Boolean);
        const score = (text.match(/\b(\d{1,2})\s*[–-]\s*(\d{1,2})\b/) || [])[0];
        if (!date || !minutes.length) continue;
        all.push({ date, comp: c || "Other", home: (teams[0] || "").replace(/^Milan$/, "AC Milan"), away: (teams[1] || "").replace(/^Milan$/, "AC Milan"),
          score: score ? score.replace(/\s*[–-]\s*/, "–") : "", minutes, season: `${y}/${String((y + 1) % 100).padStart(2, "0")}` });
        found++;
      }
      console.log(`Goals (Wikipedia) ${title}: ${boxes} match boxes, ${found} with Pulisic goals`);
      if (!boxes) console.warn("  debug: no match boxes recognised on this page");
      else if (!found && y === yNow) console.warn("  debug first box> " + firstBox);
    }
    const seen = new Set();
    const goals = all.filter((g) => { const k = g.date + g.minutes.join(); if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    const total = goals.reduce((n, g) => n + g.minutes.length, 0);
    if (total) { W.goals = { list: goals, total, asOf: today }; console.log(`Goals (Wikipedia): ${total} goals in ${goals.length} matches`); }
    else console.warn("Goals (Wikipedia): none found — previous list kept.");
  } catch (e) { console.warn("Goals (Wikipedia) skipped:", e.message); }

  W.at = new Date().toISOString();
  live.wiki = W;
} else {
  console.log("Wikipedia: checked in the last 6 h — skipped.");
}

/* ---------- combine both football sources into what the page reads ---------- */
{
  const A = live.af || {}, F = live.fd || {};
  const byDay = new Map();
  const add = (f) => { const k = f.team + "|" + String(f.date).slice(0, 10); if (!byDay.has(k)) byDay.set(k, f); };
  (F.fixtures || []).forEach(add);           // hourly, Serie A
  (A.milanFixtures || []).forEach(add);      // daily, all competitions
  (A.usaFixtures || []).forEach(add);
  if (byDay.size) live.fixtures = [...byDay.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  // Pulisic's goals/assists per match: when the hourly Serie A totals go up, credit the latest finished match
  live.pulisicLog = live.pulisicLog || {};
  // while Milan are playing, wait: crediting now would give a goal from the live match to the previous one
  if (F.stats && F.playing) console.log("Pulisic log: Milan match in progress — waiting until it is finished.");
  if (F.stats && !F.playing) {
    const prev = live.pulisicPrev;
    if (prev) {
      const dg = F.stats.goals - prev.goals, da = F.stats.assists - prev.assists;
      const lastMatch = (F.results || []).filter((r) => r.date <= today && /serie a/i.test(r.comp)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      if ((dg > 0 || da > 0) && lastMatch) {
        const e = live.pulisicLog[lastMatch.date] || { g: 0, a: 0 };
        e.g += Math.max(0, dg); e.a += Math.max(0, da);
        live.pulisicLog[lastMatch.date] = e;
        console.log(`Pulisic +${Math.max(0, dg)} G, +${Math.max(0, da)} A credited to ${lastMatch.home}–${lastMatch.away} (${lastMatch.date})`);
        live.events = (live.events || []).concat([{ team: "milan", g: Math.max(0, dg), a: Math.max(0, da), date: lastMatch.date,
          home: lastMatch.home, away: lastMatch.away, score: lastMatch.score, at: new Date().toISOString() }]);
        if (dg > 0) {
          // new goal(s): add the match to the goals list; minutes from the match details if the feed provides them
          let minutes = [];
          try {
            if (lastMatch.id && FD) {
              const md = await getJSON(`https://api.football-data.org/v4/matches/${lastMatch.id}`, { "X-Auth-Token": FD });
              minutes = (md.goals || []).filter((g) => /pulisic/i.test(g.scorer?.name || "") && g.type !== "OWN")
                .map((g) => `${g.minute}${g.injuryTime ? "+" + g.injuryTime : ""}'` + (g.type === "PENALTY" ? " (pen.)" : ""));
            }
          } catch (e) { console.warn("Goal minutes not available:", e.message); }
          const y = Number(lastMatch.date.slice(0, 4)), mo = Number(lastMatch.date.slice(5, 7));
          const sy = mo >= 7 ? y : y - 1;
          live.autoGoals = (live.autoGoals || []).filter((g) => g.date !== lastMatch.date);
          live.autoGoals.push({ date: lastMatch.date, comp: "Serie A", home: lastMatch.home, away: lastMatch.away, score: lastMatch.score,
            minutes, count: e.g, season: `${sy}/${String((sy + 1) % 100).padStart(2, "0")}` });
          console.log(`Goals list: added ${lastMatch.home}–${lastMatch.away}${minutes.length ? " " + minutes.join(", ") : " (minute not in feed)"}`);
        }
      }
    }
    live.pulisicPrev = { goals: F.stats.goals, assists: F.stats.assists };
  }
  const note = (e) => {
    const en = [], it = [];
    if (e.g) { en.push(e.g === 1 ? "Goal" : `${e.g} goals`); it.push(e.g === 1 ? "Gol" : `${e.g} gol`); }
    if (e.a) { en.push(e.a === 1 ? "Assist" : `${e.a} assists`); it.push(e.a === 1 ? "Assist" : `${e.a} assist`); }
    return en.length ? { en: en.join(" + "), it: it.join(" + ") } : undefined;
  };

  const res = new Map();
  [...(F.results || []), ...(A.milanResults || [])].forEach((r) => { if (!res.has(r.date)) res.set(r.date, r); });
  if (res.size) live.recentResults = [...res.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5)
    .map((r) => (live.pulisicLog[r.date] ? { ...r, pulisic: note(live.pulisicLog[r.date]) } : r));

  const elTable = A.europaLeague || live.wiki?.europaLeague;
  if (elTable) { live.standings = live.standings || {}; live.standings.europaLeague = elTable; }
  if (live.wiki?.usa) {
    // goals for the USA went up since the last Wikipedia read: remember it as an event for the hero banner
    const before = live.intl?.goals, after = live.wiki.usa.goals, d = after - before;
    if (before != null && d >= 1 && d <= 5) {
      live.events = (live.events || []).concat([{ team: "usa", g: d, a: 0, total: after, at: new Date().toISOString() }]);
      console.log(`USA: +${d} goal(s) for Pulisic (now ${after}) — banner shown for 48 h`);
    }
    live.intl = live.wiki.usa;
  }
  live.events = (live.events || []).filter((e) => Date.now() - Date.parse(e.at) < 7 * 864e5);
  delete live.news;
  const goalList = [...(live.wiki?.goals?.list || []), ...(live.autoGoals || [])];
  if (goalList.length) live.goals = { list: goalList, asOf: today };

  const cs = A.serieA ? { ...A.serieA } : {};
  if (F.stats) {
    // football-data refreshes goals/assists hourly; keep the higher (newer) count
    cs.goals = Math.max(cs.goals ?? 0, F.stats.goals); cs.assists = Math.max(cs.assists ?? 0, F.stats.assists);
    cs.asOf = A.serieA && A.serieA.asOf > F.stats.asOf ? A.serieA.asOf : F.stats.asOf;
  }
  if (Object.keys(cs).length || A.milanTotals) {
    live.clubStats = {};
    if (Object.keys(cs).length) live.clubStats.currentSeason = cs;
    if (A.milanTotals) live.clubStats.milanTotals = A.milanTotals;
  }
}

/* ---------- Instagram Graph API: Business Discovery ---------- */
// Reads public data of other Business/Creator accounts: counts + recent media
// with images, like and comment counts. The fan page is the main subject.
const { IG_USER_ID, IG_ACCESS_TOKEN } = process.env;
const PROFILES = [
  { key: "fanPage", handle: process.env.FAN_HANDLE || "c.pulisic11", limit: 50, all: true }, // every post, page by page
  { key: "athlete", handle: process.env.ATHLETE_HANDLE || "cmpulisic", limit: 12 },
];

async function discover(handle, limit, withThumb, after) {
  const mediaFields = ["caption", "media_type", "media_url", "permalink", "timestamp", "like_count", "comments_count"]
    .concat(withThumb ? ["thumbnail_url"] : []).join(",");
  const fields = `business_discovery.username(${handle}){name,biography,profile_picture_url,followers_count,follows_count,media_count,` +
    `media${after ? `.after(${after})` : ""}.limit(${limit}){${mediaFields}}}`;
  const url = `https://graph.facebook.com/v26.0/${IG_USER_ID}?fields=${encodeURIComponent(fields)}&access_token=${IG_ACCESS_TOKEN}`;
  return (await getJSON(url)).business_discovery;
}

// all posts: follow the "after" cursor until the account's whole media list is read
// (a page that fails keeps what was read so far, so the site still gets the newest posts)
async function discoverAll(handle, limit, withThumb) {
  const bd = await discover(handle, limit, withThumb);
  const data = (bd.media?.data || []).slice();
  let after = bd.media?.paging?.cursors?.after || null, pages = 1;
  if (!after) console.log(`@${handle}: no paging cursor in the reply (${JSON.stringify(bd.media?.paging || null).slice(0, 120)})`);
  while (after && pages < 30 && data.length < (bd.media_count || Infinity)) {
    try {
      const more = await discover(handle, limit, withThumb, after);
      const got = more.media?.data || [];
      if (!got.length) break;
      data.push(...got); pages++;
      const nx = more.media?.paging?.cursors?.after || null;
      after = nx && nx !== after ? nx : null;
    } catch (e) { console.warn(`@${handle}: stopped after ${data.length} posts:`, e.message); break; }
  }
  bd.media = { data };
  return bd;
}

/* Hourly like snapshots (data/snapshots.json, not loaded by the page).
   "Trending" compares current likes with the snapshot taken about 24 hours ago. */
const SNAP = new URL("../data/snapshots.json", import.meta.url);
let snaps = {};
try { snaps = JSON.parse(await readFile(SNAP, "utf8")); } catch { /* first run */ }
const DAY = 24 * 3600e3;
const shortcode = (url) => (url.match(/\/(?:p|reel|tv)\/([^/?#]+)/) || [])[1] || url;

function dailyBaseline(list, now) {
  // the snapshot taken closest to 24 h ago (runs are not exactly hourly), at least 20 h old;
  // while the history is shorter than that, the oldest one
  const old = list.filter((x) => now - Date.parse(x.at) >= 20 * 3600e3);
  if (!old.length) return list[0] || null;
  return old.reduce((best, x) => Math.abs(now - Date.parse(x.at) - DAY) < Math.abs(now - Date.parse(best.at) - DAY) ? x : best);
}

let igFailed = false;
if (IG_USER_ID && IG_ACCESS_TOKEN) {
  for (const { key, handle, limit, all } of PROFILES) {
    try {
      let bd;
      const read = all ? discoverAll : discover;
      try { bd = await read(handle, limit, true); } catch { bd = await read(handle, limit, false); }
      const media = bd.media?.data || [];
      const p = live[key] || {};
      const now = Date.now();
      const list = (snaps[key] || []).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const base = dailyBaseline(list, now);
      p.handle = handle;
      if (bd.name) p.name = bd.name;
      if (bd.profile_picture_url) p.avatar = bd.profile_picture_url;
      if (bd.biography) p.bio = bd.biography.split("\n").filter(Boolean);
      p.followers = bd.followers_count;
      p.following = bd.follows_count;
      p.posts = bd.media_count;
      p.source = `Instagram Graph API, ${today}`;
      p.prevFetchedAt = base ? base.at : null; // start of the trending window
      p.fetchedAt = new Date(now).toISOString();
      p.history = (p.history || []).filter((h) => h.date !== today).concat({ date: today, followers: bd.followers_count });
      p.postsList = media.map((m) => ({
        url: m.permalink,
        date: m.timestamp.slice(0, 10),
        ts: m.timestamp,
        type: m.media_type,
        image: m.media_type === "VIDEO" ? (m.thumbnail_url || null) : (m.media_url || null),
        caption: (m.caption || "").slice(0, 300),
        likes: m.like_count ?? null,
        comments: m.comments_count ?? null,
        likesPrev: base ? (base.likes[shortcode(m.permalink)] ?? null) : null,
      }));
      // store this run and drop snapshots that are no longer needed (keep the last ~day plus the baseline)
      const likes = {};
      media.forEach((m) => { if (typeof m.like_count === "number") likes[shortcode(m.permalink)] = m.like_count; });
      list.push({ at: p.fetchedAt, likes });
      const keepFrom = now - DAY - 8 * 3600e3;
      snaps[key] = list.filter((x) => Date.parse(x.at) >= keepFrom || x === dailyBaseline(list, now));
      live[key] = p;
      console.log(`@${handle}: ${bd.followers_count} followers, ${media.length} posts read`);
    } catch (e) { console.warn(`@${handle} skipped:`, e.message); igFailed = true; }
  }
} else {
  console.log("IG_USER_ID / IG_ACCESS_TOKEN not set — Instagram left as is.");
}

await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify(live, null, 2) + "\n");
await writeFile(SNAP, JSON.stringify(snaps) + "\n");
console.log("Wrote data/live.json");
// Fail the run (GitHub then e-mails you) when Instagram could not be read, e.g. an expired token.
if (igFailed) {
  console.error("Instagram request failed. If the message mentions the token, generate a new one (see README).");
  process.exitCode = 1;
}
