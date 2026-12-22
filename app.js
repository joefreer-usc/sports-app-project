"use strict";

// Each sport is a tab.
//  - "league" tabs show scores (scores file) plus standings or rankings (extra file).
//  - the F1 tab has its own layout.
const SPORTS = [
  { id: "nfl", label: "NFL", kind: "league", espn: "football/nfl", scores: "data/nfl.json", extra: "data/nfl_standings.json", extraType: "standings" },
  { id: "nba", label: "NBA", kind: "league", espn: "basketball/nba", scores: "data/nba.json", extra: "data/nba_standings.json", extraType: "standings" },
  { id: "mlb", label: "MLB", kind: "league", espn: "baseball/mlb", scores: "data/mlb.json", extra: "data/mlb_standings.json", extraType: "standings" },
  { id: "cfb", label: "CFB", kind: "league", espn: "football/college-football", scores: "data/cfb.json", extra: "data/cfb_rankings.json", extraType: "rankings" },
  // Men's and women's college basketball share one tab with a switch at the top.
  { id: "cbb", label: "CBB", kind: "league", espn: "basketball/mens-college-basketball", scores: "data/cbb.json", extra: "data/cbb_rankings.json", extraType: "rankings", group: "cbb", side: "Men's" },
  { id: "wcbb", label: "CBB", kind: "league", espn: "basketball/womens-college-basketball", scores: "data/wcbb.json", extra: "data/wcbb_rankings.json", extraType: "rankings", group: "cbb", side: "Women's", hidden: true },
  // Premier League and Champions League share one tab with a switch at the top.
  { id: "epl", label: "FC", kind: "league", espn: "soccer/eng.1", scores: "data/epl.json", extra: "data/epl_table.json", extraType: "table", group: "fc", side: "Premier League" },
  { id: "ucl", label: "FC", kind: "league", espn: "soccer/uefa.champions", scores: "data/ucl.json", extra: "data/ucl_table.json", extraType: "table", group: "fc", side: "Champions League", hidden: true },
  { id: "laliga", label: "FC", kind: "league", espn: "soccer/esp.1", scores: "data/laliga.json", extra: "data/laliga_table.json", extraType: "table", group: "fc", side: "LaLiga", hidden: true },
  { id: "golf", label: "Golf", kind: "golf", file: "data/golf.json" },
  { id: "f1", label: "F1", kind: "f1", file: "data/f1.json" }
];

const LEAGUE_TILES = [
  { id: "nfl", name: "NFL", desc: "Pro football", logo: "assets/logos/nfl.png", color: "rgba(1, 51, 105, .28)" },
  { id: "nba", name: "NBA", desc: "Pro basketball", logo: "assets/logos/nba.png", color: "rgba(200, 16, 46, .22)" },
  { id: "mlb", name: "MLB", desc: "Pro baseball", logo: "assets/logos/mlb.png", color: "rgba(0, 45, 98, .3)" },
  { id: "cfb", name: "College Football", desc: "Scores & rankings", logo: "assets/logos/cfp.png", color: "rgba(248, 88, 0, .2)" },
  { id: "cbb", name: "College Basketball", desc: "Men's & women's", logo: "assets/logos/ncaa.png", color: "rgba(76, 194, 255, .18)" },
  { id: "golf", name: "Golf", desc: "PGA leaderboard", logo: "assets/logos/pga.png", color: "rgba(42, 166, 74, .22)" },
  { id: "epl", name: "Football Club", desc: "Premier League, La Liga & UCL", logo: "assets/logos/premier-league.png", color: "rgba(0, 255, 133, .16)" },
  { id: "f1", name: "Formula 1", desc: "Races, drivers & laps", logo: "assets/logos/f1.png", color: "rgba(225, 6, 0, .22)" }
];

// How each league asks ESPN for live scores straight from the phone.
//  - query: one request with this query string
//  - days:  one request per day (offsets from today), plus an optional extra query
const LIVE = {
  nfl:  { query: "" },
  cfb:  { query: "?groups=80&limit=200" },
  nba:  { days: [-1, 0] },
  mlb:  { days: [-1, 0] },
  cbb:  { days: [-1, 0], extra: "&groups=50&limit=400" },
  wcbb: { days: [-1, 0], extra: "&groups=50&limit=400" },
  epl:  { days: [-1, 0] },
  ucl:  { days: [-1, 0] },
  laliga: { days: [-1, 0] }
};

const view = document.getElementById("view");
const pageMenu = document.getElementById("pageMenu");
const brandHome = document.getElementById("brandHome");
const updatedEl = document.getElementById("updated");

let current = loadTab();

// Games from the most recent scores render, so a tapped game can be looked up by id.
let gamesById = {};
// When set, the page shows one game's box score instead of the tab's usual content.
let detail = null; // { sportId, id, game }

const FAVORITES_KEY = "sports-hub-favorites-v1";
// ---- helpers ----------------------------------------------------------------

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadTab() {
  let saved = null;
  try { saved = localStorage.getItem("sports-hub-tab"); } catch (e) { /* ignore */ }
  const wanted = (location.hash || "").replace("#", "") || saved;
  if (wanted === "live") return "today";
  return SPORTS.some((s) => s.id === wanted) || ["home", "today", "favorites", "nfl/leaders", "nba/leaders"].includes(wanted) ||
    /^(epl|laliga|ucl)\/(overview|table|fixtures|stats)$/.test(wanted) ? wanted : "home";
}

function saveTab(id) {
  try { localStorage.setItem("sports-hub-tab", id); } catch (e) { /* ignore */ }
}

function syncPageMenu() {
  pageMenu.value = ["home", "today", "favorites"].includes(current) ? current : "";
  document.body.dataset.editionPage = !detail && ["home", "today"].includes(current) ? current : "";
  document.body.dataset.editionTheme = "sunday";
  document.body.classList.toggle("f1-edition", (detail?.sportId || current) === "f1");
}

function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    // Ignore favorites from leagues removed since this browser saved them.
    return Object.fromEntries(Object.entries(saved).filter(([, team]) =>
      team && SPORTS.some((sport) => sport.kind === "league" && sport.id === team.sportId)));
  } catch (e) { return {}; }
}

function favoriteKey(sportId, abbr) {
  return String(sportId || "").toLowerCase() + ":" + String(abbr || "").toUpperCase();
}

function isFavorite(sportId, abbr) {
  return !!loadFavorites()[favoriteKey(sportId, abbr)];
}

function favoriteButton(sportId, team, extraClass) {
  if (!sportId || !team || !team.abbr) return "";
  const active = isFavorite(sportId, team.abbr);
  const label = (active ? "Remove " : "Add ") + (team.name || team.abbr) + (active ? " from favorites" : " to favorites");
  return '<button type="button" class="favorite-button' + (active ? ' active' : '') + (extraClass ? ' ' + esc(extraClass) : '') + '"' +
    ' data-favorite-sport="' + esc(sportId) + '" data-favorite-abbr="' + esc(team.abbr) + '"' +
    ' data-favorite-name="' + esc(team.name || team.abbr) + '" data-favorite-logo="' + esc(team.logo || "") + '"' +
    ' data-favorite-id="' + esc(team.id || "") + '"' +
    ' aria-pressed="' + (active ? "true" : "false") + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
    '<span aria-hidden="true">' + (active ? "★" : "☆") + '</span></button>';
}

function toggleFavorite(button) {
  const sportId = button.getAttribute("data-favorite-sport");
  const abbr = button.getAttribute("data-favorite-abbr");
  if (!sportId || !abbr) return;
  const key = favoriteKey(sportId, abbr);
  const favorites = loadFavorites();
  if (favorites[key]) delete favorites[key];
  else favorites[key] = {
    sportId: sportId,
    abbr: abbr,
    id: button.getAttribute("data-favorite-id") || "",
    name: button.getAttribute("data-favorite-name") || abbr,
    logo: button.getAttribute("data-favorite-logo") || ""
  };
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch (e) { /* ignore */ }
  if (current === "favorites") renderFavorites();
  else show();
}

const EDITION_LEAGUES = SPORTS.filter((sport) => sport.kind === "league");
const editionSaved = new Map();
const editionScores = new Map();
const editionRequests = new Map();
let slateOffset = 0;
let slateState = "all";
let slateLeague = "all";
let editionRender = 0;
let homeGamesOpen = true;

function editionDate(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date;
}

function editionLabel(sport) {
  return sport.group === "cbb" ? sport.side + " CBB" : (sport.side || sport.label);
}

function editionCrests(sportId, team, supplied) {
  return [...new Set([team.logo, supplied, ...teamCrestFallbacks(sportId, team)].filter(Boolean))];
}

function crestMark(urls, abbr) {
  return '<span class="edition-crest" aria-hidden="true"><span class="edition-crest-text"' + (urls.length ? ' hidden' : '') + '>' + esc(abbr || "—") + '</span>' +
    (urls.length ? '<img alt="" loading="lazy" data-crest="' + esc(JSON.stringify(urls.slice(1))) + '" src="' + esc(urls[0]) + '">' : '') + '</span>';
}

function editionTeams(game, sport) {
  return [game.away || {}, game.home || {}].map((team) => {
    const urls = editionCrests(sport.id, team);
    return { team, mark: crestMark(urls, team.abbr) };
  });
}

function editionStatus(game) {
  if (game.state === "in") return ["Live", game.detail || "In progress"];
  if (/postponed|canceled|cancelled|suspended|delayed/i.test(game.detail || "")) return [game.detail, ""];
  if (game.state === "post") return ["Final", /^(final|ft)$/i.test(game.detail || "") ? "" : game.detail || ""];
  const start = new Date(game.date);
  return ["Upcoming", !Number.isNaN(+start) ? start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "TBD"];
}

function editionGame(item, featured = false) {
  const { sport, game } = item;
  const [status, detailText] = editionStatus(game);
  const teams = editionTeams(game, sport).map(({team, mark}) => '<span class="edition-team' + (team.winner ? ' won' : '') + '">' +
    mark + '<span class="edition-team-name">' + esc(team.name || team.abbr || "TBD") + '</span>' +
    (game.state !== "pre" && team.score !== "" && team.score != null ? '<b>' + esc(team.score) + '</b>' : '') + '</span>').join("");
  const statusBlock = '<span class="edition-status ' + (game.state === "in" ? 'is-live' : '') + '"><strong>' + esc(status) + '</strong>' +
    (detailText ? '<small>' + esc(detailText) + '</small>' : '') + '</span>';
  gamesById[sport.id + ":" + game.id] = game;
  return '<button type="button" class="' + (featured ? 'edition-feature' : 'edition-score') + '" data-edition-game="' +
    esc(game.id) + '" data-sport="' + esc(sport.id) + '">' +
    (featured ? '<span class="edition-feature-label">Featured matchup <span>·</span> ' : '<span class="edition-row-league">') +
    esc(editionLabel(sport)) + '</span><span class="edition-match-teams">' + teams + '</span>' + statusBlock +
    (featured ? '<span class="edition-feature-link">Game Center <span aria-hidden="true">↗</span></span>' : '') + '</button>';
}

function editionShortcuts() {
  return '<section class="edition-leagues" aria-label="Explore leagues"><h2>Explore leagues</h2><div>' +
    LEAGUE_TILES.map((l) => '<button type="button" data-league="' + esc(l.id) + '" aria-label="' + esc(l.name) + '">' +
      crestMark([l.logo], l.id.toUpperCase()) + '<span>' + esc(({cfb:"CFB", cbb:"CBB", epl:"FC", f1:"F1", golf:"PGA"})[l.id] || l.name) + '</span></button>').join("") +
    '</div></section>';
}

function editionGames(offset, includeWindow = false) {
  const date = editionDate(offset);
  const key = dayKey(+date);
  const games = [];
  for (const sport of EDITION_LEAGUES) {
    const map = new Map();
    const saved = editionSaved.get(sport.id) || [];
    const fresh = editionScores.get(key + ":" + sport.id);
    for (const game of saved) {
      const when = Date.parse(game.date);
      if (game.id && (includeWindow || dayKey(when) === key || (offset === 0 && game.state === "in" && Math.abs(Date.now() - when) < 12 * 3600000))) map.set(String(game.id), game);
    }
    if (fresh) for (const game of fresh) {
      const when = Date.parse(game.date);
      if (dayKey(when) === key || (offset === 0 && game.state === "in" && Math.abs(Date.now() - when) < 12 * 3600000)) map.set(game.id, game);
    }
    for (const game of map.values()) games.push({sport, game});
  }
  const priority = {in: 0, pre: 1, post: 2};
  return games.sort((a,b) => (priority[a.game.state] ?? 3) - (priority[b.game.state] ?? 3) ||
    (a.game.state === "post" ? -1 : 1) * (Date.parse(a.game.date) - Date.parse(b.game.date)));
}

function followsGame({sport, game}, favorites) {
  return [game.away, game.home].some((team) => team && favorites[favoriteKey(sport.id, team.abbr)]);
}

async function readEditionSaved() {
  await Promise.all(EDITION_LEAGUES.map(async (sport) => {
    if (editionSaved.has(sport.id)) return;
    try { editionSaved.set(sport.id, (await getJson(sport.scores)).data.games || []); } catch (_) { /* direct feed can fill in */ }
  }));
}

async function fetchEditionScores(offset) {
  const date = editionDate(offset);
  const key = dayKey(+date);
  if (editionRequests.has(key)) return editionRequests.get(key);
  const reqDate = date.getFullYear() + String(date.getMonth() + 1).padStart(2,"0") + String(date.getDate()).padStart(2,"0");
  const request = Promise.all(EDITION_LEAGUES.map(async (sport) => {
    const cfg = LIVE[sport.id] || {};
    const extra = (cfg.extra || (cfg.query ? cfg.query.replace(/^\?/, "&") : ""));
    try {
      const payload = await espnGet("/apis/site/v2/sports/" + sport.espn + "/scoreboard?dates=" + reqDate + extra, {signal: AbortSignal.timeout(7000)});
      if (Array.isArray(payload.events) || Array.isArray(payload.leagues?.[0]?.events)) {
        editionScores.set(key + ":" + sport.id, parseEspnScoreboard(payload));
      }
    } catch (_) { /* keep the last available scoreboard */ }
  }));
  editionRequests.set(key, request);
  try { await request; } finally { editionRequests.delete(key); }
}

function homeEditionMarkup(loading = false) {
  const favorites = loadFavorites();
  const entries = Object.values(favorites);
  const today = editionGames(0);
  const own = editionGames(0, true).filter((item) => followsGame(item, favorites));
  const featured = today.find((item) => item.game.state === "in" && followsGame(item, favorites)) ||
    today.find((item) => item.game.state === "in") || today.find((item) => followsGame(item, favorites)) || today[0] ||
    own.find((item) => item.game.state === "pre" && Date.parse(item.game.date) >= Date.now());
  const quick = today.filter((item) => item !== featured).slice(0, 3);
  const teamChips = entries.map((saved) => '<button type="button" class="edition-chip" ' +
    (canOpenTeamProfile(saved.sportId, saved) ? teamProfileAttrs(saved.sportId, saved) :
      'data-league="' + esc(saved.sportId) + '"') + '>' + crestMark(editionCrests(saved.sportId, saved), saved.abbr) + esc(saved.name || saved.abbr) + '</button>').join("");
  return '<section class="edition-title"><h2>Home</h2><span>Your personal sports hub</span><time>' +
    esc(new Date().toLocaleDateString([], {weekday:"long",month:"short",day:"numeric"})) + '</time></section>' +
    '<section class="edition-following"><h2>My Favorites</h2><div>' + (teamChips || '<span>Star a team to see its games here.</span>') +
    '</div><button type="button" class="edition-text-button" data-open-favorites>' + (entries.length ? 'Manage' : 'Favorites') + ' <span aria-hidden="true">↗</span></button></section>' +
    '<div class="edition-front"><div>' + (featured ? editionGame(featured, true) :
    '<div class="edition-feature edition-feature-empty"><span class="edition-feature-label">Sports Hub</span><strong>It’s game day.</strong><button type="button" data-open-today class="edition-feature-link">Open the scoreboard ↗</button></div>') +
    '</div><section class="edition-preview"><div class="edition-section-head"><h2>Today’s Games</h2><button type="button" class="edition-text-button" data-open-today>Full slate ↗</button></div>' +
    (quick.length ? quick.map((item) => editionGame(item)).join("") : today.length ?
      '<p class="edition-note">One matchup on today’s slate, featured here.</p>' :
      '<p class="edition-note">' + (loading ? 'Loading the scoreboard…' : 'Open the scoreboard to browse game dates and results.') + '</p>') + '</section></div>' +
    '<details id="edition-your-games" class="edition-your-games"' + (homeGamesOpen ? ' open' : '') + '><summary>Your Games</summary>' +
    (own.length ? '<div class="edition-own-list">' + own.slice(0,4).map((item) => editionGame(item)).join("") + '</div>' :
      '<p class="edition-note">' + (entries.length ? 'No favorites are playing in the current schedule window.' : 'Your favorite teams’ live, upcoming and recent games appear here.') + '</p>') +
    '</details>' + editionShortcuts();
}

async function renderHome() {
  const token = ++editionRender;
  updatedEl.textContent = "";
  gamesById = {};
  view.innerHTML = homeEditionMarkup(!editionSaved.size);
  const draw = () => {
    if (current !== "home" || token !== editionRender) return;
    homeGamesOpen = view.querySelector("#edition-your-games")?.open ?? homeGamesOpen;
    // Keep the first interactive render stable if it already has game cards in focus.
    if (view.contains(document.activeElement)) return;
    gamesById = {};
    view.innerHTML = homeEditionMarkup(false);
  };
  await Promise.all([readEditionSaved().then(draw), fetchEditionScores(0).then(draw)]);
}

function todayControls() {
  const options = [[-1,"Yesterday"],[0,"Today"],[1,"Tomorrow"],[2,editionDate(2).toLocaleDateString([], {weekday:"short",day:"numeric"})]];
  return '<div class="edition-toolbar"><div class="edition-date-tabs" role="group" aria-label="Game day">' +
    options.map(([offset,label]) => '<button type="button" data-edition-day="' + offset + '" aria-pressed="' + (offset === slateOffset) + '">' + esc(label) + '</button>').join("") +
    '</div><div class="edition-filter-line"><div class="edition-filters" role="group" aria-label="Game status">' +
    [["all","All"],["in","Live"],["pre","Upcoming"],["post","Final"]].map(([state,label]) => '<button type="button" data-edition-state="' +
      state + '" aria-pressed="' + (state === slateState) + '">' + label + '</button>').join("") +
    '</div><label class="sr-only" for="edition-league">League</label><select id="edition-league"><option value="all">All leagues</option>' +
    EDITION_LEAGUES.map((sport) => '<option value="' + esc(sport.id) + '"' + (sport.id === slateLeague ? ' selected' : '') + '>' +
      esc(editionLabel(sport)) + '</option>').join("") + '</select></div></div>';
}

function paintToday(loading = false) {
  const board = document.getElementById("edition-results");
  if (!board) return;
  const games = editionGames(slateOffset).filter(({sport,game}) => (slateLeague === "all" || slateLeague === sport.id) &&
    (slateState === "all" || (slateState === game.state && !/postponed|cancell?ed|suspended/i.test(game.detail || ""))));
  gamesById = {};
  const groups = new Map();
  games.forEach((item) => {
    const label = editionLabel(item.sport);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(item);
  });
  const key = dayKey(+editionDate(slateOffset));
  const coverage = EDITION_LEAGUES.some((sport) => (slateLeague === "all" || sport.id === slateLeague) && editionScores.has(key + ":" + sport.id));
  const count = document.getElementById("edition-count");
  if (count) count.textContent = games.length ? games.length + (games.length === 1 ? " game" : " games") : "";
  board.innerHTML = groups.size ? Array.from(groups, ([label, items]) => '<section class="edition-lane"><h3>' + esc(label) +
    '<small>' + items.length + '</small></h3>' + items.map((item) => editionGame(item)).join("") + '</section>').join("") :
    '<p class="edition-note">' + (loading ? 'Loading games…' : !coverage ? 'No matching games in the saved scoreboard. Live schedule data is unavailable right now.' : 'No games match this day and filter.') + '</p>';
}

async function refreshToday() {
  const offset = slateOffset;
  await fetchEditionScores(offset);
  if (current !== "today" || offset !== slateOffset || document.getElementById("edition-results")?.contains(document.activeElement)) return;
  paintToday();
}

async function renderToday() {
  const token = ++editionRender;
  updatedEl.textContent = "";
  view.innerHTML = '<section class="edition-title"><h2>Today’s Games</h2><span>Scores & schedules</span><time id="edition-slate-date">' +
    esc(editionDate(slateOffset).toLocaleDateString([], {weekday:"long",month:"short",day:"numeric"})) + '</time></section>' +
    todayControls() + '<p id="edition-count" class="edition-count" role="status"></p><div id="edition-results" class="edition-results"></div>';
  paintToday(true);
  await Promise.all([readEditionSaved().then(() => {
    if (current === "today" && token === editionRender && !document.getElementById("edition-results")?.contains(document.activeElement)) paintToday(true);
  }), fetchEditionScores(slateOffset)]);
  if (current === "today" && token === editionRender && !document.getElementById("edition-results")?.contains(document.activeElement)) paintToday();
}

async function renderFavorites() {
  updatedEl.textContent = "";
  const favorites = Object.values(loadFavorites());
  if (!favorites.length) {
    view.innerHTML = '<section class="empty-state favorites-empty"><div class="empty-star" aria-hidden="true">☆</div>' +
      '<h2>Build your favorites feed</h2><p>Tap the star beside a team on any scores page. Its games will appear here automatically.</p>' +
      '<button type="button" data-go-home>Find a team</button></section>';
    return;
  }

  view.innerHTML = '<div class="message">Loading your teams&hellip;</div>';
  const leagues = SPORTS.filter((sport) => sport.kind === "league");
  const results = await Promise.allSettled(leagues.map((sport) => getJson(sport.scores)));
  if (current !== "favorites") return;
  const favoriteMap = loadFavorites();
  const games = [];
  results.forEach((result, index) => {
    if (result.status !== "fulfilled") return;
    const sport = leagues[index];
    ((result.value.data && result.value.data.games) || []).forEach((game) => {
      const teams = [game.away || {}, game.home || {}];
      if (teams.some((team) => favoriteMap[favoriteKey(sport.id, team.abbr)])) games.push({ sport: sport, game: game });
    });
  });
  games.sort((a, b) => Date.parse(a.game.date) - Date.parse(b.game.date));
  gamesById = {};
  games.forEach((item) => { gamesById[item.sport.id + ":" + item.game.id] = item.game; });

  const teamCards = Object.values(favoriteMap).map((team) => {
    const sport = SPORTS.find((item) => item.id === team.sportId) || {};
    const canOpen = canOpenTeamProfile(team.sportId, team);
    return '<article class="favorite-team-card">' +
      '<button type="button" class="favorite-team-main" ' + (canOpen
        ? teamProfileAttrs(team.sportId, team)
        : 'data-league="' + esc(team.sportId) + '"') + '>' +
      (team.logo ? '<img src="' + esc(team.logo) + '" alt="" loading="lazy">' : '<span class="favorite-team-fallback">' + esc(team.abbr) + '</span>') +
      '<span><strong>' + esc(team.name) + '</strong><small>' + esc(sport.side || sport.label || team.sportId.toUpperCase()) + '</small></span></button>' +
      favoriteButton(team.sportId, team, "favorite-remove") + '</article>';
  }).join("");

  const gameCards = games.length
    ? games.map((item) => '<article class="favorite-game-card"><div class="league-tag">' + esc(item.sport.side || item.sport.label) + '</div>' +
      gameCard(item.game, !!item.game.id && (item.game.state !== "pre" || item.sport.id === "nfl"), item.sport.id) + '</article>').join("")
    : '<section class="card favorites-no-games"><h2>No games in the current window</h2><p>Your teams are saved. Their games will show here when the schedule data includes them.</p></section>';

  view.innerHTML = '<div class="section-title favorites-title"><div><p class="eyebrow">YOUR TEAMS</p><h2>My Favorites</h2></div>' +
    '<span class="live-count">' + Object.keys(favoriteMap).length + ' saved</span></div>' +
    '<section class="favorite-team-grid" aria-label="Favorite teams">' + teamCards + '</section>' +
    '<div class="favorites-games-heading"><h2>Games</h2><span>Live, upcoming and recent</span></div>' +
    '<section class="favorites-game-grid">' + gameCards + '</section>';
}

function timeAgo(iso) {
  const ms = Date.parse(iso);
  if (isNaN(ms)) return "";
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return mins + " min ago";
  const hours = Math.round(mins / 60);
  if (hours < 48) return hours + " hr ago";
  return Math.round(hours / 24) + " days ago";
}

function table(headers, rows) {
  const head = headers
    .map((h) => '<th class="' + (h.num ? "num" : "") + '">' + esc(h.label) + "</th>")
    .join("");
  return "<table><thead><tr>" + head + "</tr></thead><tbody>" + rows.join("") + "</tbody></table>";
}

async function getJson(path) {
  const res = await fetch(path + "?t=" + Date.now(), { cache: "no-store" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

// ---- F1 ---------------------------------------------------------------------

function raceStartMs(race) {
  return Date.parse(race.date + "T" + (race.time || "00:00:00Z"));
}

function fmtRaceWhen(race) {
  const ms = raceStartMs(race);
  if (isNaN(ms)) return race.date || "";
  const opts = race.time
    ? { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { weekday: "short", month: "short", day: "numeric" };
  return new Date(ms).toLocaleString([], opts);
}

function fmtShortDate(race) {
  const ms = raceStartMs(race);
  if (isNaN(ms)) return race.date || "";
  return new Date(ms).toLocaleDateString([], { month: "short", day: "numeric" });
}

function driverFlag(driver, large) {
  if (!driver || !driver.flagCode) return "";
  return '<img class="driver-flag' + (large ? ' large' : '') + '" src="https://flagcdn.com/w40/' +
    esc(String(driver.flagCode).toLowerCase()) + '.png" alt="' + esc(driver.nationality || "Country") + ' flag" loading="lazy">';
}

function driverName(driver) {
  const name = esc(driver.name || driver.code || "Driver");
  if (!driver.driverId) return driverFlag(driver, false) + name;
  return '<button type="button" class="driver-link" data-driver="' + esc(driver.driverId) + '">' +
    driverFlag(driver, false) + '<span>' + name + '</span></button>';
}

// Editorial art is tied to the circuit, not the season or round number.
// Keep venue aliases separate from event labels: a GP can move circuits.
const F1_VENUES = [
  ["bahrain", /\b(?:bahrain(?: international circuit)?|sakhir)\b/, /\bbahrain\b/, "Asia/Bahrain"],
  ["jeddah", /\b(?:jeddah|jiddah)\b/, /\bsaudi arabia(?:n)?\b/, "Asia/Riyadh"],
  ["albert_park", /\b(?:albert park|melbourne)\b/, /\baustralia(?:n)?\b/, "Australia/Melbourne"],
  ["suzuka", /\bsuzuka\b/, /\b(?:japan|japanese)\b/, "Asia/Tokyo"],
  ["shanghai", /\bshanghai\b/, /\b(?:china|chinese)\b/, "Asia/Shanghai"],
  ["miami", /\bmiami\b/, /\bmiami\b/, "America/New_York"],
  ["villeneuve", /\b(?:villeneuve|montreal)\b/, /\bcanad(?:a|ian)\b/, "America/Toronto"],
  ["monaco", /\b(?:monaco|monte carlo|montecarlo)\b/, /\bmonaco\b/, "Europe/Monaco"],
  ["portimao", /\b(?:portimao|(?:autodromo internacional (?:do )?)?algarve|parkalgar)\b/, /\b(?:portugal|portuguese)\b/, "Europe/Lisbon"],
  ["silverstone", /\bsilverstone\b/, /\b(?:great britain|british)\b/, "Europe/London"],
  ["red_bull_ring", /\b(?:red bull ring|redbullring|spielberg|osterreichring|a1 ring)\b/, /\baustria(?:n)?\b/, "Europe/Vienna"],
  ["spa", /\b(?:spa|francorchamps)\b/, /\bbelgi(?:um|an)\b/, "Europe/Brussels"],
  ["hungaroring", /\b(?:hungaroring|mogyorod|budapest)\b/, /\bhungar(?:y|ian)\b/, "Europe/Budapest"],
  ["monza", /\bmonza\b/, /\b(?:italy|italian|d italia)\b/, "Europe/Rome"],
  ["madring", /\b(?:madring|madrid|ifema)\b/, /\b(?:spain|spanish|de espana)\b/, "Europe/Madrid"],
  ["baku", /\bbaku\b/, /\bazerbaijan\b/, "Asia/Baku"],
  ["istanbul", /\b(?:istanbul|istanbulpark|tuzla)\b/, /\b(?:turkey|turkiye|turkish)\b/, "Europe/Istanbul"],
  ["marina_bay", /\b(?:marina bay|marinabay|singapore)\b/, /\bsingapore\b/, "Asia/Singapore"],
  ["americas", /\b(?:americas|cota|austin)\b/, /\b(?:united states|austin)\b/, "America/Chicago"],
  ["rodriguez", /\b(?:rodriguez|mexico city|ciudad de mexico)\b/, /\b(?:mexico|mexican)\b/, "America/Mexico_City"],
  ["interlagos", /\b(?:interlagos|jose carlos pace|sao paulo)\b/, /\b(?:brazil(?:ian)?|sao paulo)\b/, "America/Sao_Paulo"],
  ["vegas", /\b(?:vegas|lasvegas)\b/, /\blas vegas\b/, "America/Los_Angeles"],
  ["losail", /\b(?:losail|lusail)\b/, /\bqatar\b/, "Asia/Qatar"],
  ["yas_marina", /\b(?:yas marina|yasmarina|abu dhabi)\b/, /\babu dhabi\b/, "Asia/Dubai"],
  // No editorial art for these older venues; track maps still work.
  ["catalunya", /\b(?:barcelona|catalunya|cataluna|montmelo)\b/, /\bbarcelona\b/, "Europe/Madrid", false],
  ["zandvoort", /\bzandvoort\b/, /\b(?:dutch|netherlands)\b/, "Europe/Amsterdam", false],
  ["sepang", /\b(?:sepang|kuala lumpur)\b/, /\bmalaysia\b/, "Asia/Kuala_Lumpur", false],
  ["estoril", /\bestoril\b/, null, "Europe/Lisbon", false],
  ["imola", /\bimola\b/, null, "Europe/Rome", false]
];

function f1Venue(race = {}) {
  const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const [id, circuit, location, event] = [race.circuitId, race.circuit, race.location, race.name].map(normalize);
  const byCircuit = (value) => F1_VENUES.find(([, pattern]) => pattern.test(value));
  return byCircuit(id) || byCircuit(circuit) || byCircuit(location) ||
    ((!id && !circuit) ? byCircuit(event) || F1_VENUES.find(([, , pattern]) => pattern?.test(event)) : null);
}

function f1HeroArt(race, thumbnail = false) {
  const venue = f1Venue(race);
  return venue && venue[4] !== false ?
    '<img class="f1-editorial-art" src="assets/f1-heroes/' + venue[0] + '.webp" alt="" decoding="async" ' +
    (thumbnail ? 'loading="lazy"' : 'fetchpriority="high"') + '>' : "";
}

function f1RaceMillis(race) {
  return Date.parse(race.date + (race.time ? "T" + race.time : "T23:59:59Z"));
}

function f1Countdown(race) {
  const start = race.time && raceStartMs(race);
  if (!(start > Date.now())) return '';
  return '<div class="f1-start-clock" role="timer" aria-live="off" aria-label="Time to race" data-f1-countdown="' + start + '">' +
    '<small>TIME TO RACE</small><div class="f1-start-lights" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
    '<div class="f1-clock-digits">' + ["Days", "Hrs", "Min", "Sec"].map((label) =>
      '<span><b>00</b><small>' + label + '</small></span>').join("") + '</div></div>';
}

function tickF1Countdown() {
  const el = view.querySelector("[data-f1-countdown]");
  if (!el) return;
  const seconds = Math.max(0, Math.ceil((Number(el.dataset.f1Countdown) - Date.now()) / 1000));
  const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  el.querySelectorAll("b").forEach((digit, index) => { digit.textContent = String(values[index]).padStart(2, "0"); });
  if (!seconds) el.querySelector("small").textContent = "Scheduled start";
}

function f1ScheduleRows(race, zone = "") {
  const sessions = [...(race.sessions || []), {name: "Race", date: race.date, time: race.time}]
    .filter((s) => s.date).sort((a,b) => f1RaceMillis(a) - f1RaceMillis(b));
  const next = sessions.find((s) => s.time && raceStartMs(s) > Date.now());
  return sessions.map((s) => {
    const when = s.time ? new Date(raceStartMs(s)).toLocaleString([], {
      weekday:"short", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short",
      ...(zone ? {timeZone:zone} : {})
    }) : s.date + " · Time TBA";
    return '<li><time>' + esc(when) + '</time><strong>' + esc(s.name) + '</strong>' +
      (s === next ? '<small>UP NEXT</small>' : '') + '</li>';
  }).join("");
}

function f1Zone(race) {
  return f1Venue(race)?.[3] || "";
}

function f1Championship(rows, constructors = false) {
  if (!rows.length) return '<p class="muted">Standings have not been posted for this season.</p>';
  const max = Number(rows[0].points) || 0;
  const top = constructors ? "" : '<div class="f1-title-fight">' + rows.slice(0,2).map((driver) =>
    '<article>' + (driver.headshot ? '<img loading="lazy" src="' + esc(driver.headshot) + '" alt="">' : '') +
    '<div><small>P' + esc(driver.position) + ' · ' + esc(driver.team) + '</small><h3>' + driverName(driver) + '</h3><strong>' + esc(driver.points) + ' <small>PTS</small></strong></div></article>').join("") +
    (rows.length > 1 ? '<p>' + esc(max - Number(rows[1].points)) + ' points separate the top two</p>' : '') + '</div>';
  return top + '<div class="scroll">' + table([{label:"#"}, {label: constructors ? "Team" : "Driver"}, {label:"Wins",num:true},
    {label:"Points",num:true},{label:"Behind",num:true}], rows.map((r) =>
      '<tr><td>' + esc(r.position) + '</td><td>' + (constructors ? esc(r.name) : driverName(r) + '<span class="sub">' + esc(r.team) + '</span>') +
      '</td><td class="num">' + esc(r.wins) + '</td><td class="num"><b>' + esc(r.points) + '</b></td><td class="num">' +
      (r === rows[0] ? '—' : esc(max - Number(r.points))) + '</td></tr>')) + '</div>';
}

function renderF1(payload) {
  const data = payload.data || {};
  const schedule = (data.schedule || []).slice().sort((a,b) => f1RaceMillis(a) - f1RaceMillis(b));
  const next = schedule.find((race) => f1RaceMillis(race) > Date.now());
  const last = data.lastRace || {};
  const featured = next || schedule.find((r) => Number(r.round) === Number(last.round));
  const drivers = data.drivers || [];
  const calendar = schedule.length ? '<div class="f1-calendar-rail">' + schedule.map((race) =>
    '<button type="button" data-round="' + esc(race.round) + '"' + (race === next ? ' class="f1-calendar-next"' : '') + '>' +
    f1HeroArt(race, true) + '<small>ROUND ' + esc(race.round) + ' · ' + esc(race.date) + '</small><strong>' + esc(race.name) + '</strong><span>' + esc(race.circuit) + '</span></button>').join("") + '</div>' :
    '<p class="muted">The calendar has not been published in the feed.</p>';
  const nextSection = next ? '<section class="f1-hub-surface"><h2>Weekend schedule</h2><div class="f1-schedule-grid"><div>' +
    '<label>Time zone <select id="f1-schedule-zone"><option value="">My time</option>' +
    (f1Zone(next) ? '<option value="' + esc(f1Zone(next)) + '">Track time</option>' : '') +
    '<option value="UTC">UTC</option></select></label><ul id="f1-schedule-rows" data-schedule="' +
    esc(JSON.stringify(next)) + '">' + f1ScheduleRows(next) +
    '</ul></div><div class="f1-track-panel">' + renderF1TrackSvg(null,next) + '</div></div></section>' : '';
  const snapshot = (title, rows, standings) => '<section class="f1-hub-surface"><h2>' + esc(title) + '</h2>' +
    (rows.length ? '<ol>' + rows.slice(0,3).map((r) => '<li>' + driverName(r) + '<b>' + esc(standings ? r.points + " pts" : r.result || "—") + '</b></li>').join("") +
      '</ol>' : '<p class="muted">Not posted yet.</p>') + '</section>';
  return '<div class="f1-editorial"><section class="f1-editorial-hero">' + f1HeroArt(featured) +
    '<div><span class="eyebrow">SPORTS HUB / FORMULA 1 · ' + esc(data.season || "") + '</span><h2>' +
    esc(next ? next.name : "Season recap") + '</h2><p>' + esc(next ? (next.time ? fmtRaceWhen(next) : next.date + " · Time TBA") + " · " + next.circuit :
      "The next race isn’t available in the schedule yet.") + '</p><div class="f1-hero-actions">' +
    (featured ? '<button type="button" data-round="' + esc(featured.round) + '">' + (next ? "Race weekend" : "Last race") + '</button>' : '') +
    '<a href="#f1-calendar" data-f1-jump="f1-calendar">Calendar</a><a href="#f1-championship" data-f1-jump="f1-championship">Standings</a></div></div>' +
    (next ? f1Countdown(next) : '') + '</section>' + nextSection +
    '<section class="f1-hub-surface" id="f1-calendar" tabindex="-1"><h2>' + esc(data.season || "Season") + ' calendar</h2>' + calendar + '</section>' +
    '<div class="f1-snapshot-grid">' + snapshot(last.name || "Last race", last.results || [], false) + snapshot("Championship leaders", drivers, true) + '</div>' +
    '<section class="f1-hub-surface" id="f1-championship" tabindex="-1"><h2>Championship standings</h2><div class="f1-standings-choice" role="group" aria-label="Standings type">' +
    '<button type="button" data-f1-standing="drivers" aria-pressed="true">Drivers</button><button type="button" data-f1-standing="teams" aria-pressed="false">Constructors</button></div>' +
    '<div data-f1-board="drivers">' + f1Championship(drivers) + '</div><div data-f1-board="teams" hidden>' + f1Championship(data.constructors || [], true) +
    '</div></section></div>';
}

function driverAge(dateOfBirth) {
  const born = new Date(dateOfBirth);
  if (isNaN(born.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) age--;
  return age;
}

function renderDriverProfile(driver, results, season) {
  const finishes = results.map((r) => Number(r.position)).filter((x) => x > 0);
  const podiums = finishes.filter((x) => x <= 3).length;
  const best = finishes.length ? Math.min.apply(null, finishes) : "—";
  const average = finishes.length ? (finishes.reduce((a, b) => a + b, 0) / finishes.length).toFixed(1) : "—";
  const age = driverAge(driver.dateOfBirth);
  const born = driver.dateOfBirth ? new Date(driver.dateOfBirth).toLocaleDateString([], {
    year: "numeric", month: "long", day: "numeric"
  }) : "";
  const facts = [
    ["Championship", driver.position ? "P" + driver.position : "—"],
    ["Points", driver.points != null ? driver.points : "—"],
    ["Wins", driver.wins != null ? driver.wins : "—"],
    ["Podiums", podiums],
    ["Best finish", best === "—" ? best : "P" + best],
    ["Average finish", average]
  ];
  const color = String(driver.teamColor || "e10600").replace(/[^0-9a-f]/gi, "").slice(0, 6) || "e10600";
  const portrait = driver.headshot
    ? '<img class="driver-photo" src="' + esc(driver.headshot) + '" alt="' + esc(driver.name) + '" loading="eager" onerror="this.style.display=\'none\'">'
    : '';
  let html = backButton() + '<section class="driver-hero" style="--driver-color:#' + esc(color) + '">' +
    '<div class="driver-portrait">' + portrait + '<span class="driver-number">' + esc(driver.number || driver.code || "F1") +
    '</span></div><div class="driver-bio">' +
    '<div class="eyebrow">FORMULA 1 DRIVER</div><h2>' + esc(driver.name) + '</h2><p>' +
    driverFlag(driver, false) + esc([driver.nationality, driver.team, driver.number ? "Car " + driver.number : ""].filter(Boolean).join(" · ")) +
    '</p>' + (born ? '<small>Born ' + esc(born) + (age !== "" ? " · Age " + esc(age) : "") + '</small>' : '') + '</div></section>';
  html += '<section class="card"><h2>' + esc(season) + ' season</h2><div class="driver-stat-grid">' +
    facts.map((x) => '<div><span>' + esc(x[0]) + '</span><strong>' + esc(x[1]) + '</strong></div>').join("") + '</div></section>';
  html += '<section class="card"><details open><summary>Season results</summary>' +
    (results.length ? table(
      [{ label: "Rd" }, { label: "Race" }, { label: "Grid", num: true }, { label: "Finish", num: true }, { label: "Pts", num: true }],
      results.map((r) => '<tr><td class="pos">' + esc(r.round) + '</td><td>' + esc(r.race) +
        '<span class="sub">' + esc(r.date || "") + '</span></td><td class="num">' + esc(r.grid) +
        '</td><td class="num"><b>P' + esc(r.position) + '</b><span class="sub">' + esc(r.result) +
        '</span></td><td class="num">' + esc(r.points) + '</td></tr>')
    ) : '<div class="muted">No race results yet.</div>') + '</details></section>';
  if (driver.profileUrl) html += '<p class="muted small driver-source"><a href="' + esc(driver.profileUrl) +
    '" target="_blank" rel="noopener">Driver biography</a></p>';
  return html;
}

async function showF1Driver() {
  const d = detail;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading driver&hellip;</div>';
  try {
    const payload = await getJson("data/f1.json");
    if (detail !== d) return;
    const data = payload.data || {};
    const driver = (data.drivers || []).find((x) => x.driverId === d.driverId);
    if (!driver) throw new Error("Driver unavailable");
    const results = ((data.driverResults && data.driverResults[d.driverId]) || []).slice()
      .sort((a, b) => Number(a.round) - Number(b.round));
    view.innerHTML = renderDriverProfile(driver, results, data.season || "Current");
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message">Driver information is not available yet. Run the sports-data workflow once, then refresh.</div>';
  }
}

function openF1Driver(driverId) {
  detail = { sportId: "f1", kind: "driver", driverId: driverId, returnTo: current };
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

// ---- F1 race detail (tap a race) --------------------------------------------

let raceData = null; // results and lap times for the race being viewed

function sessionStartMs(s) {
  return Date.parse(s.date + "T" + (s.time || "00:00:00Z"));
}

function fmtSession(s) {
  const ms = sessionStartMs(s);
  if (isNaN(ms)) return s.date || "";
  const opts = s.time
    ? { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { weekday: "short", month: "short", day: "numeric" };
  return new Date(ms).toLocaleString([], opts);
}

function renderSessions(race) {
  const list = (race.sessions || [])
    .concat([{ name: "Race", date: race.date, time: race.time }])
    .filter((s) => s.date)
    .sort((a, b) => sessionStartMs(a) - sessionStartMs(b));
  const now = Date.now();
  let tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* ignore */ }

  const rows = list.map((s) =>
    '<tr class="' + (sessionStartMs(s) + 2 * 3600 * 1000 < now ? "past" : "") + '"><td>' + esc(s.name) +
    '</td><td class="num">' + esc(fmtSession(s)) + "</td></tr>"
  );
  return '<section class="card"><h2>Session times</h2>' +
    table([{ label: "Session" }, { label: "When", num: true }], rows) +
    '<p class="muted small">Shown in your local time' + (tz ? " (" + esc(tz) + ")" : "") + ".</p></section>";
}

function f1Seconds(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return "";
  const mins = Math.floor(seconds / 60);
  return mins ? mins + ":" + (seconds % 60).toFixed(3).padStart(6, "0") : seconds.toFixed(3);
}

function f1SessionValue(value) {
  if (Array.isArray(value)) {
    const available = value.filter((x) => Number.isFinite(Number(x)));
    return available.length ? f1Seconds(available[available.length - 1]) : "—";
  }
  return f1Seconds(value) || "—";
}

function f1WeekendDrivers(weekend) {
  const out = {};
  (weekend.drivers || []).forEach((driver) => { out[String(driver.number)] = driver; });
  return out;
}

function f1SessionRows(session, weekend, limit) {
  const drivers = f1WeekendDrivers(weekend);
  const unclassified = (row) => row.dnf || row.dns || row.dsq || !(Number(row.position) > 0);
  return (session.results || []).slice().sort((a, b) => Number(Boolean(unclassified(a))) - Number(Boolean(unclassified(b))) || Number(a.position) - Number(b.position))
    .slice(0, limit || 100).map((result) => {
      const driver = drivers[String(result.driver_number)] || {};
      const gapRaw = Array.isArray(result.gap_to_leader)
        ? result.gap_to_leader.filter((x) => x != null).slice(-1)[0] : result.gap_to_leader;
      const gap = Number(result.position) === 1 ? "LEADER" : (gapRaw != null && gapRaw !== "" && Number.isFinite(Number(gapRaw)) ? "+" + Number(gapRaw).toFixed(3) : "");
      const status = result.dsq ? "DSQ" : result.dns ? "DNS" : result.dnf ? "DNF" : "";
      return { result: result, driver: driver, gap: status || gap, time: f1SessionValue(result.duration) };
    });
}

const F1_SECTOR_MAPS = new Set([
  "albert_park", "americas", "baku", "catalunya", "hungaroring", "interlagos", "losail", "madring",
  "marina_bay", "miami", "monaco", "monza", "red_bull_ring", "rodriguez", "sepang", "shanghai",
  "silverstone", "spa", "suzuka", "vegas", "villeneuve", "yas_marina", "zandvoort"
]);

function f1TrackAsset(race) {
  const id = f1Venue(race)?.[0];
  return F1_SECTOR_MAPS.has(id) ? id : "";
}

function renderF1TrackSvg(track, race) {
  const id = f1TrackAsset(race);
  if (id) {
    const fallback = race.image ? " onerror=\"this.onerror=null;this.src='" + esc(race.image) + "'\"" : "";
    return '<img class="f1-owned-track-img" src="assets/tracks/' + esc(id) + '.svg" alt="' +
      esc(race.circuit) + ' sector map" loading="eager"' + fallback + '>';
  }
  return race.image ? '<img src="' + esc(race.image) + '" alt="' + esc(race.circuit) + ' layout">' : '<div class="f1-track-placeholder">TRACK MAP</div>';
}

function renderF1WeekendControl(race, weekend, track) {
  const sessions = (weekend && weekend.sessions || []).slice().sort((a, b) => Date.parse(a.dateStart) - Date.parse(b.dateStart));
  const completed = sessions.filter((s) => (s.results || []).length);
  const active = completed.length ? completed[completed.length - 1] : null;
  const timing = active ? f1SessionRows(active, weekend, 10) : [];
  const tower = timing.length ? timing.map((row) => {
    const color = String(row.driver.teamColor || "66788d").replace(/[^0-9a-f]/gi, "").slice(0, 6) || "66788d";
    return '<div class="f1-timing-row" style="--f1-team:#' + esc(color) + '"><b>' + esc(row.result.position) +
      '</b><span class="f1-driver-code">' + esc(row.driver.code || row.result.driver_number) + '</span><span class="f1-driver-team">' +
      esc(row.driver.team || "") + '</span><strong>' + esc(row.gap || row.time) + '</strong></div>';
  }).join("") : '<div class="f1-control-empty">Timing appears after the first completed session.</div>';
  const trackArt = renderF1TrackSvg(track, race);
  const cards = sessions.length ? sessions.map((session) => {
    const hasResults = (session.results || []).length > 0;
    const start = Date.parse(session.dateStart);
    const when = isNaN(start) ? "" : new Date(start).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
    return '<button type="button" class="f1-session-link' + (hasResults ? ' complete' : '') + '"' + (hasResults ? '' : ' disabled') + ' data-f1-session="' +
      esc(session.sessionKey) + '" data-f1-round="' + esc(race.round) + '"><span>' + esc(session.name) + '</span><small>' +
      esc(hasResults ? "View results" : when || "Scheduled") + '</small><i>&rsaquo;</i></button>';
  }).join("") : "";
  return '<section class="f1-control"><div class="f1-control-head">' + f1HeroArt(race) + '<div><span class="f1-control-kicker">WEEKEND CONTROL</span><h2>' +
    esc(race.name) + '</h2><p>' + esc(race.circuit) + ' · Round ' + esc(race.round) + '</p></div><div class="f1-control-state"><i></i>' +
    esc(active ? "LATEST: " + active.name : "UPCOMING") + '</div></div><div class="f1-control-grid"><div class="f1-timing-tower"><div class="f1-timing-head"><span>POS</span><span>DRIVER</span><span>TEAM</span><span>GAP / TIME</span></div>' +
    tower + '</div><div class="f1-track-panel">' + trackArt + '<div><span>' + esc(race.location) + '</span><strong>' +
    esc(active ? active.name : fmtRaceWhen(race)) + '</strong></div></div></div>' +
    (cards ? '<div class="f1-session-links">' + cards + '</div>' : '') + '</section>';
}

function renderF1SessionPage(race, weekend, session) {
  const rows = f1SessionRows(session, weekend);
  const drivers = f1WeekendDrivers(weekend);
  const start = Date.parse(session.dateStart);
  const subtitle = [race.name, isNaN(start) ? "" : new Date(start).toLocaleString([], {
    weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
  })].filter(Boolean).join(" · ");
  return backButton() + '<section class="f1-session-hero"><span>SESSION RESULTS</span><h2>' + esc(session.name) +
    '</h2><p>' + esc(subtitle) + '</p></section><section class="card f1-session-results">' +
    (rows.length ? '<div class="scroll">' + table([{ label: "Pos" }, { label: "Driver" }, { label: "Team" }, { label: "Best / Time", num: true },
      { label: "Gap", num: true }, { label: "Laps", num: true }], rows.map((row) => {
        const driver = drivers[String(row.result.driver_number)] || row.driver;
        return '<tr><td class="pos"><b>' + esc(row.result.position) + '</b></td><td><span class="f1-result-driver"><i style="--f1-team:#' +
          esc(String(driver.teamColor || "66788d").replace(/[^0-9a-f]/gi, "")) + '"></i><strong>' + esc(driver.name || driver.code || row.result.driver_number) +
          '</strong></span></td><td>' + esc(driver.team || "") + '</td><td class="num">' + esc(row.time) + '</td><td class="num">' +
          esc(row.gap) + '</td><td class="num">' + esc(row.result.number_of_laps == null ? "" : row.result.number_of_laps) + '</td></tr>';
      })) + '</div>' : '<div class="muted">Results will appear after this session is complete and the data workflow runs.</div>') + '</section>';
}

function renderTrack(race) {
  if (!race.image && !race.circuitUrl) return "";
  let html = '<section class="card"><h2>Track layout</h2>';
  if (race.image) {
    html += '<div class="track"><img class="trackimg" src="' + esc(race.image) + '" alt="' +
      esc(race.circuit) + ' layout" loading="lazy"></div>';
  }
  html += '<p class="muted small">' + esc(race.circuit);
  if (race.circuitUrl) {
    html += ' &middot; <a href="' + esc(race.circuitUrl) + '" target="_blank" rel="noopener">Circuit on Wikipedia</a>';
  }
  return html + "</p></section>";
}

function lapMs(t) {
  if (!t) return NaN;
  const parts = String(t).split(":");
  if (parts.length === 2) return parseInt(parts[0], 10) * 60000 + parseFloat(parts[1]) * 1000;
  return parseFloat(parts[0]) * 1000;
}

function bestLap(driver) {
  let best = { ms: Infinity, lap: 0 };
  (driver.times || []).forEach((t, i) => {
    const ms = lapMs(t);
    if (!isNaN(ms) && ms < best.ms) best = { ms: ms, lap: i + 1 };
  });
  return best.ms === Infinity ? null : best;
}

function renderRaceResults(rd) {
  const results = rd.results || [];
  if (!results.length) return "";
  return '<section class="card"><h2>Results</h2>' + table(
    [{ label: "#" }, { label: "Driver" }, { label: "Grid", num: true }, { label: "Result", num: true }, { label: "Pts", num: true }],
    results.map((r) =>
      '<tr class="tap"><td class="pos">' + esc(r.position) + "</td><td>" + driverName(r) +
      '<span class="sub">' + esc(r.team) + "</span></td>" +
      '<td class="num">' + esc(r.grid) + '</td><td class="num">' + esc(r.result) +
      '</td><td class="num">' + esc(r.points) + "</td></tr>"
    )
  ) + "</section>";
}

function renderLapTable(rd, driverId) {
  const drivers = rd.laps || [];
  const drv = drivers.find((x) => x.driverId === driverId) || drivers[0];
  if (!drv) return "";
  const best = bestLap(drv);

  let overall = Infinity;
  drivers.forEach((x) => { const b = bestLap(x); if (b && b.ms < overall) overall = b.ms; });

  const rows = (drv.times || []).map((t, i) => {
    const ms = lapMs(t);
    const isBest = best && best.lap === i + 1;
    const delta = best && !isNaN(ms) ? (ms === best.ms ? "best" : "+" + ((ms - best.ms) / 1000).toFixed(3)) : "";
    const pos = drv.positions && drv.positions[i] ? drv.positions[i] : "";
    const cls = (isBest ? "best" : "") + (isBest && best.ms === overall ? " fastest" : "");
    return '<tr class="' + cls + '"><td class="pos">' + (i + 1) + '</td><td class="num">' + esc(t) +
      '</td><td class="num">' + esc(pos) + '</td><td class="num">' + esc(delta) + "</td></tr>";
  });

  return table(
    [{ label: "Lap" }, { label: "Time", num: true }, { label: "Pos", num: true }, { label: "vs best", num: true }],
    rows
  );
}

function renderLapSection(rd) {
  const drivers = rd.laps || [];
  if (!drivers.length) {
    return '<section class="card"><h2>Lap times</h2><div class="muted">Lap times aren\'t available for this race.</div></section>';
  }

  // Fastest lap per driver, quickest first.
  const ranked = drivers
    .map((x) => ({ x: x, b: bestLap(x) }))
    .filter((e) => e.b)
    .sort((a, b) => a.b.ms - b.b.ms);
  const fastest = ranked.length ? ranked[0].b.ms : 0;

  const bestRows = ranked.map((e, i) =>
    '<tr><td class="pos">' + (i + 1) + "</td><td>" + esc(e.x.name) + '</td><td class="num">' +
    esc(e.x.times[e.b.lap - 1]) + '</td><td class="num">' + e.b.lap + '</td><td class="num">' +
    (i === 0 ? "" : "+" + ((e.b.ms - fastest) / 1000).toFixed(3)) + "</td></tr>"
  );

  const options = drivers.map((x) =>
    '<option value="' + esc(x.driverId) + '">' + esc(x.name) + "</option>"
  ).join("");

  return '<section class="card"><details open><summary>Fastest laps</summary>' +
    table([{ label: "#" }, { label: "Driver" }, { label: "Best", num: true }, { label: "Lap", num: true }, { label: "Gap", num: true }], bestRows) +
    "</details></section>" +
    '<section class="card"><h2>Lap by lap</h2>' +
    '<label class="sel">Driver <select id="lapDriver">' + options + "</select></label>" +
    '<div id="lapTable">' + renderLapTable(rd, drivers[0].driverId) + "</div></section>";
}

function f1LapComparison(rd, first, second) {
  const a = (rd.laps || []).find((d) => d.driverId === first);
  const b = (rd.laps || []).find((d) => d.driverId === second);
  if (!a || !b || first === second) return '<p class="muted">Choose two different drivers.</p>';
  const length = Math.max((a.times || []).length, (b.times || []).length);
  const rows = Array.from({length}, (_, i) => {
    const ta = a.times?.[i], tb = b.times?.[i];
    if (!ta && !tb) return "";
    const delta = (lapMs(ta) - lapMs(tb)) / 1000;
    const text = !Number.isFinite(delta) ? "—" : (delta > 0 ? "+" : "") + delta.toFixed(3) + " s";
    return '<tr><td>' + (i + 1) + '</td><td class="num">' + esc(ta || "—") + '</td><td class="num">' +
      esc(tb || "—") + '</td><td class="num">' + esc(text) + '</td></tr>';
  });
  return table([{label:"Lap"},{label:a.name,num:true},{label:b.name,num:true},{label:"A − B",num:true}], rows);
}

function renderF1LapLab(rd) {
  const drivers = (rd.laps || []).filter((d) => (d.times || []).some(Boolean));
  if (drivers.length < 2) return "";
  const select = (id, label, index) => '<label>' + label + ' <select id="' + id + '" data-f1-lap-pick>' +
    drivers.map((d,i) => '<option value="' + esc(d.driverId) + '"' + (index === i ? ' selected' : '') + '>' +
      esc(d.name) + '</option>').join("") + '</select></label>';
  return '<section class="f1-hub-surface f1-lap-lab"><span class="eyebrow">ARCHIVED TIMING</span><h2>Lap Lab</h2>' +
    '<div class="f1-lab-picks">' + select("f1-lap-a","Driver A",0) + select("f1-lap-b","Driver B",1) + '</div>' +
    '<p class="muted">Compare the same race lap. Negative delta means Driver A was faster.</p>' +
    '<div id="f1-lap-comparison" class="scroll">' + f1LapComparison(rd,drivers[0].driverId,drivers[1].driverId) + '</div></section>';
}

function wireTrackImage() {
  if (!view.querySelectorAll) return;
  view.querySelectorAll("img.trackimg").forEach((img) => {
    img.addEventListener("error", () => { img.parentNode.style.display = "none"; });
  });
}

async function showRace() {
  const d = detail;
  const key = "f1:" + d.round;
  // Already showing this race: leave it alone so your scroll and driver choice stay put.
  if (view.getAttribute("data-detail") === key) return;

  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading&hellip;</div>';
  view.setAttribute("data-detail", key);

  let f1;
  try {
    f1 = await getJson("data/f1.json");
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + NO_DATA;
    return;
  }
  if (detail !== d) return;

  const data = f1.data || {};
  const race = (data.schedule || []).find((r) => Number(r.round) === Number(d.round));
  if (!race) {
    view.innerHTML = backButton() + '<div class="message">Couldn\'t find that race.</div>';
    return;
  }

  let weekend = null;
  try {
    weekend = (await getJson("data/f1_weekend_" + (data.season || "") + "_" + String(race.round).padStart(2, "0") + ".json")).data || null;
  } catch (err) { /* The workflow may not have created this weekend yet. */ }
  if (detail !== d) return;

  let html = backButton() + renderF1WeekendControl(race, weekend || {}, null);
  if (!weekend) html += renderSessions(race);

  const finished = (weekend?.sessions || []).some((s) => s.name === "Race" && s.results?.length) ||
    f1RaceMillis(race) + 3 * 3600 * 1000 < Date.now();
  if (finished) {
    const file = "data/f1_race_" + (data.season || "") + "_" + String(race.round).padStart(2, "0") + ".json";
    try {
      const rd = (await getJson(file)).data || {};
      if (detail !== d) return;
      const driverMeta = {};
      (data.drivers || []).forEach((x) => { driverMeta[x.driverId] = x; });
      rd.results = (rd.results || []).map((r) => Object.assign({}, driverMeta[r.driverId] || {}, r));
      raceData = rd;
      html += renderRaceResults(rd) + renderF1LapLab(rd) + renderLapSection(rd);
    } catch (err) {
      if (detail !== d) return;
      html += '<section class="card"><h2>Results and lap times</h2><div class="muted">' +
        "Not saved yet. The data updater adds finished races a few at a time, so check back after the next update.</div></section>";
    }
  } else {
    html += '<section class="card"><div class="muted">Results and lap times show up here after the race.</div></section>';
  }

  if (detail !== d) return;
  view.innerHTML = html;
  wireTrackImage();
}

async function showF1Session() {
  const d = detail;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading session results&hellip;</div>';
  try {
    const f1 = await getJson("data/f1.json");
    const data = f1.data || {};
    const race = (data.schedule || []).find((item) => Number(item.round) === Number(d.round));
    if (!race) throw new Error("Race missing");
    const weekend = (await getJson("data/f1_weekend_" + (data.season || "") + "_" + String(d.round).padStart(2, "0") + ".json")).data || {};
    const session = (weekend.sessions || []).find((item) => String(item.sessionKey) === String(d.sessionKey));
    if (!session) throw new Error("Session missing");
    if (detail !== d) return;
    view.innerHTML = renderF1SessionPage(race, weekend, session);
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message">These session results have not been downloaded yet. Run the data workflow once, then refresh.</div>';
  }
}

function openF1Session(round, sessionKey) {
  detail = { sportId: "f1", kind: "f1-session", round: Number(round), sessionKey: String(sessionKey), returnTo: "f1" };
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function openRace(round) {
  detail = { sportId: "f1", kind: "race", round: round };
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

// ---- NFL / NBA / MLB / CFB --------------------------------------------------

function dayKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}

function dayLabel(ms) {
  const key = dayKey(ms);
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.now();
  if (key === dayKey(now)) return "Today";
  if (key === dayKey(now - DAY)) return "Yesterday";
  if (key === dayKey(now + DAY)) return "Tomorrow";
  return new Date(ms).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function teamRow(t, state, isWinner, sportId) {
  const rank = t.rank > 0 ? '<span class="rank">' + esc(t.rank) + "</span> " : "";
  const rec = t.record ? "<small>" + esc(t.record) + "</small>" : "";
  const score = state === "pre" ? "" : esc(t.score);
  const mark = crestMark(editionCrests(sportId, t), t.abbr);
  const name = '<span class="team-name">' + esc(t.name || t.abbr) + '</span>';
  const linkedName = canOpenTeamProfile(sportId, t)
    ? '<button type="button" class="team-link" ' + teamProfileAttrs(sportId, t) + ' aria-label="View ' +
      esc(t.name || t.abbr) + '">' + name + '</button>'
    : name;
  return '<div class="team' + (isWinner ? " win" : "") + '">' +
    '<span class="team-mark">' + mark + '</span>' +
    '<span class="tname">' + rank + linkedName + rec + "</span>" +
    favoriteButton(sportId, t, "game-favorite") +
    '<span class="score">' + score + "</span></div>";
}

function gameCard(g, tappable, sportId) {
  const away = g.away || {};
  const home = g.home || {};
  let awayWin = !!away.winner;
  let homeWin = !!home.winner;
  if (g.state === "post" && !awayWin && !homeWin) {
    const a = parseInt(away.score, 10);
    const h = parseInt(home.score, 10);
    if (!isNaN(a) && !isNaN(h) && a !== h) { awayWin = a > h; homeWin = h > a; }
  }

  let status = esc(g.detail);
  if (g.state === "pre") {
    const ms = Date.parse(g.date);
    if (!isNaN(ms)) {
      status = esc(new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    }
  }

  const attrs = tappable
    ? ' class="game tap" role="button" tabindex="0" data-id="' + esc(g.id) + '"' +
      (sportId ? ' data-sport="' + esc(sportId) + '"' : '')
    : ' class="game"';

  return "<div" + attrs + ">" +
    '<div class="game-status"><span class="status ' + esc(g.state) + '">' + status + '</span></div>' +
    '<div class="teams">' + teamRow(away, g.state, awayWin, sportId) + teamRow(home, g.state, homeWin, sportId) + "</div>" +
    (tappable ? '<div class="view-game">View game <span aria-hidden="true">&rarr;</span></div>' : '') + '</div>';
}

function renderGames(games, sport) {
  if (!games.length) {
    return '<section class="card"><h2>Scores</h2>' +
      '<div class="muted">No games to show right now.</div></section>';
  }

  gamesById = {};
  games.forEach((g) => { gamesById[g.id] = g; });

  const sorted = games.slice().sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const groups = [];
  const byKey = {};
  sorted.forEach((g) => {
    const ms = Date.parse(g.date);
    const key = isNaN(ms) ? "tbd" : dayKey(ms);
    if (!byKey[key]) {
      byKey[key] = { label: isNaN(ms) ? "Date TBD" : dayLabel(ms), games: [] };
      groups.push(byKey[key]);
    }
    byKey[key].games.push(g);
  });

  return groups.map((grp, index) => {
    const hasLive = grp.games.some((g) => g.state === "in");
    const open = grp.label === "Today" || hasLive || (index === 0 && !groups.some((x) => x.label === "Today"));
    return '<section class="card game-day"><details' + (open ? " open" : "") + '><summary><span>' + esc(grp.label) +
      '</span><small>' + grp.games.length + ' game' + (grp.games.length === 1 ? "" : "s") + '</small></summary><div class="game-day-list">' +
      grp.games.map((g) => gameCard(g, !!g.id, sport && sport.id)).join("") +
      "</div></details></section>";
  }).join("");
}

function teamCrestFallbacks(sportId, team) {
  const abbr = String(team.abbr || "").toLowerCase();
  const pro = ["nfl", "nba", "mlb"].includes(sportId);
  const college = ["cfb", "cbb", "wcbb"].includes(sportId);
  const soccer = ["epl", "ucl", "laliga"].includes(sportId);
  const id = /^\d+$/.test(String(team.id || "")) ? team.id : "";
  const folder = pro ? sportId : college ? "ncaa" : soccer ? "soccer" : "";
  const key = pro ? (/^[a-z0-9]+$/.test(abbr) ? abbr : "") : id;
  return folder && key ? ["https://a.espncdn.com/i/teamlogos/" + folder + "/500/" + key + ".png"] : [];
}

function renderStandings(data, sportId, scoreLogos, alwaysVisible = false) {
  const groups = (data && data.groups) || [];
  if (!groups.length) return "";
  const season = data.season ? " &middot; " + esc(data.season) : "";

  const body = groups.map((grp) => {
    const teams = grp.teams || [];
    const hasGb = teams.some((t) => t.gb && t.gb !== "-" && t.gb !== "0");
    const hasStreak = teams.some((t) => t.streak);
    const hasLastTen = teams.some((t) => t.lastTen);

    const headers = [{ label: "#" }, { label: "Team" }, { label: "Record", num: true }];
    if (hasGb) headers.push({ label: "GB", num: true });
    if (hasLastTen) headers.push({ label: "L10", num: true });
    if (hasStreak) headers.push({ label: "Strk", num: true });

    const rows = teams.map((t, index) => {
      const crests = editionCrests(sportId, t, scoreLogos?.[String(t.abbr || "").toUpperCase()]);
      const displayTeam = Object.assign({}, t, { logo: crests[0] || "" });
      const name = '<span class="standings-team-name">' + esc(t.name || t.abbr) + '</span>';
      const linked = ["nfl", "nba"].includes(sportId) && t.abbr
        ? '<button type="button" class="team-link" data-team="' + esc(t.abbr) + '" data-team-sport="' + esc(sportId) + '">' + name + '</button>' : name;
      let cells = '<td class="pos">' + (index + 1) + '</td><td><span class="standings-team">' +
        crestMark(crests, t.abbr) +
        '<span>' + linked + (t.note ? '<small>' + esc(t.note) + '</small>' : '') + '</span>' + favoriteButton(sportId, displayTeam, "standings-favorite") +
        '</span></td><td class="num">' + esc(t.record) + "</td>";
      if (hasGb) cells += '<td class="num">' + esc(t.gb) + "</td>";
      if (hasLastTen) cells += '<td class="num standings-form">' + esc(t.lastTen) + "</td>";
      if (hasStreak) cells += '<td class="num">' + esc(t.streak) + "</td>";
      return '<tr class="standings-row">' + cells + "</tr>";
    });

    return (grp.name ? '<h3 class="standings-group-title">' + esc(grp.name) + "</h3>" : "") +
      '<div class="standings-scroll">' + table(headers, rows).replace('<table>', '<table class="standings-table">') + '</div>';
  }).join("");

  if (alwaysVisible) return body;
  const open = window.matchMedia && window.matchMedia("(min-width: 721px)").matches ? " open" : "";
  return '<section class="card"><details' + open + '><summary>Standings' + season + "</summary>" + body + "</details></section>";
}

function nflLeaderCandidates(node, path, out) {
  if (!node || typeof node !== "object") return out;
  const nextPath = path + " " + (node.name || node.displayName || node.label || "");
  if (node.athlete && (node.displayValue != null || node.value != null)) {
    const athlete = node.athlete || {};
    const raw = node.value != null ? Number(node.value) : Number(String(node.displayValue).replace(/[^0-9.-]/g, ""));
    out.push({ athlete: athlete, value: Number.isFinite(raw) ? raw : 0,
      displayValue: node.displayValue != null ? node.displayValue : node.value, path: nextPath });
  }
  Object.keys(node).forEach((key) => {
    const value = node[key];
    if (value && typeof value === "object") nflLeaderCandidates(value, nextPath + " " + key, out);
  });
  return out;
}

function nflTeamPlayerLeader(entry, pattern) {
  const candidates = nflLeaderCandidates((entry && entry.leaders) || {}, "", [])
    .filter((item) => pattern.test(item.path));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.value - a.value);
  return candidates[0];
}

const nflPlayerMetrics = [
  ["passingYards", "Passing yards"], ["passingTouchdowns", "Passing TDs"],
  ["rushingYards", "Rushing yards"], ["rushingTouchdowns", "Rushing TDs"],
  ["receivingYards", "Receiving yards"], ["receptions", "Receptions"], ["receivingTouchdowns", "Receiving TDs"]
];

function nflTeamLeaderRows(cache) {
  return Object.entries(cache?.data?.teams || {}).map(([abbr, entry]) => {
    const team = entry.team || {};
    const categories = entry.stats?.splits?.categories || [];
    const get = (group, name) => {
      const raw = categories.find((category) => category.name === group)?.stats?.find((stat) => stat.name === name)?.value;
      return raw == null || raw === "" || !Number.isFinite(Number(raw)) ? null : Number(raw);
    };
    const schedule = {events: (entry.schedule?.events || []).filter((event) =>
      Number(event.seasonType?.type ?? event.seasonType?.id ?? entry.schedule?.season?.type) === 2 &&
      (!event.season?.year || Number(event.season.year) === Number(cache.data.season)))};
    const played = completedScheduleStats(schedule, team.id);
    const games = get("passing", "teamGamesPlayed");
    const perGame = (stat) => games > 0 && stat != null ? stat / games : null;
    return {abbr, team, values:{
      points: get("scoring", "totalPointsPerGame") ?? (played.games ? played.pointsFor / played.games : null),
      total: get("passing", "netYardsPerGame"),
      pass: get("passing", "netPassingYardsPerGame"),
      rush: get("rushing", "rushingYardsPerGame"),
      third: get("miscellaneous", "thirdDownAttempts") > 0 ? get("miscellaneous", "thirdDownConvPct") : null,
      giveaways: perGame(get("miscellaneous", "totalGiveaways")),
      allowed: played.games ? played.pointsAgainst / played.games : null,
      sacks: perGame(get("defensive", "sacks")),
      takeaways: perGame(get("miscellaneous", "totalTakeaways"))
    }};
  });
}

function nbaTeamLeaderRows(cache) {
  return Object.entries(cache?.data?.teams || {}).map(([abbr, entry]) => {
    const team = entry.team || {};
    const stats = flattenTeamStats(entry.stats || {}, "", []);
    const get = (...names) => findTeamNumber(stats, names);
    const schedule = {events: (entry.schedule?.events || []).filter((event) =>
      Number(event.seasonType?.type ?? event.seasonType?.id ?? entry.schedule?.season?.type) === 2 &&
      (!event.season?.year || Number(event.season.year) === Number(cache.data.season)))};
    const played = completedScheduleStats(schedule, team.id);
    const accuracy = (made, attempts) => made != null && attempts > 0 ? (made / attempts) * 100 : null;
    return {abbr, team, values:{
      points:get("avgPoints") ?? (played.games ? played.pointsFor / played.games : null),
      fg:accuracy(get("fieldGoalsMade"),get("fieldGoalsAttempted")),
      three:accuracy(get("threePointFieldGoalsMade"),get("threePointFieldGoalsAttempted")),
      efg:get("effectiveFGPct"), turnovers:get("avgTotalTurnovers","avgTurnovers"),
      allowed:played.games ? played.pointsAgainst / played.games : null,
      margin:played.games ? (played.pointsFor - played.pointsAgainst) / played.games : null,
      steals:get("avgSteals"), blocks:get("avgBlocks"), rebounds:get("avgDefensiveRebounds")
    }};
  });
}

function renderProLeaders(teams, players, id) {
  const nba = id === "nba";
  const board = proBoard(id);
  const teamRows = nba ? nbaTeamLeaderRows(teams) : nflTeamLeaderRows(teams);
  const playerMetrics = nba ? [
    ["points","Points / game"], ["rebounds","Rebounds / game"], ["assists","Assists / game"],
    ["threes","3-pointers made / game"], ["steals","Steals / game"], ["blocks","Blocks / game"]
  ] : nflPlayerMetrics;
  const boards = {
    players: playerMetrics.map(([key, name]) => ({key, name, unit:nba ? "Season average" : "Season total", rows:
      (players?.data?.categories?.[key] || []).filter((row) => row.value != null && row.value !== "" && Number.isFinite(Number(row.value)))
        .slice().sort((a,b) => b.value - a.value).slice(0,5).map((row) => ({
          value:Number(row.value), name:row.name, abbr:row.abbr, id:row.id, headshot:row.headshot
        }))})),
    offense: nba ? [["points","Points / game"],["fg","Field goal %",false,"%"],["three","3-point %",false,"%"],
      ["efg","Effective FG%",false,"%"],["turnovers","Turnovers / game",true]] : [
      ["points", "Points scored / game"], ["total", "Net yards / game"],
      ["pass", "Net passing yards / game"], ["rush", "Rushing yards / game"],
      ["third", "Third-down conversion", false, "%"], ["giveaways", "Giveaways / game", true]
    ],
    defense: nba ? [["allowed","Points allowed / game",true],["margin","Point differential / game"],
      ["steals","Steals / game"],["blocks","Blocks / game"],["rebounds","Defensive rebounds / game"]] : [
      ["allowed", "Points allowed / game", true], ["sacks", "Sacks / game"], ["takeaways", "Takeaways / game"]
    ]
  };
  const teamBoards = (metrics) => metrics.map(([key, name, low, suffix]) => ({
    key, name, suffix, unit:low ? "Lowest first" : "Highest first", team:true,
    rows:teamRows.filter((row) => Number.isFinite(row.values[key]))
      .sort((a,b) => (low ? a.values[key] - b.values[key] : b.values[key] - a.values[key]) || a.abbr.localeCompare(b.abbr))
      .slice(0,5).map((row) => ({...row, name:row.team.shortDisplayName || row.team.name || row.abbr, value:row.values[key]}))
  }));
  const renderBoard = (metric) => '<section class="nfl-stat-card"><header><h3>' + esc(metric.name) +
    '</h3><span>' + esc(metric.unit) + '</span></header>' + (metric.rows.length ? '<ol>' +
    metric.rows.map((row) => {
      const crest = metric.team ? crestMark(editionCrests(id, {abbr:row.abbr, logo:teamLogo(row.team)}), row.abbr) :
        (row.headshot ? '<img loading="lazy" alt="" data-leader-photo src="' + esc(row.headshot) + '">' : '');
      const name = metric.team ? '<button type="button" class="team-link" data-team="' + esc(row.abbr) + '" data-team-sport="' + id + '">' + esc(row.name) + '</button>' :
        row.id ? '<button type="button" class="' + id + '-player-link" data-' + id + '-player="' + esc(row.id) + '" data-player-team="' + esc(row.abbr) + '">' + esc(row.name) + '</button>' : esc(row.name);
      const precision = /^(sacks|takeaways|giveaways)$/.test(metric.key) ? 2 : 1;
      const value = row.value.toLocaleString([], metric.team || nba ? {minimumFractionDigits:precision, maximumFractionDigits:precision} : {});
      const rank = metric.rows.findIndex((item) => item.value === row.value) + 1;
      return '<li><span class="nfl-stat-rank">' + rank + '</span><span class="nfl-stat-portrait">' + crest +
        '</span><span>' + name + (!metric.team && row.abbr ? '<small>' + esc(row.abbr) + '</small>' : '') +
        '</span><strong>' + esc(value + (metric.suffix || "")) + '</strong></li>';
    }).join("") + '</ol>' : '<p>Not available from the feed yet.</p>') + '</section>';
  const filters = {players:"Players", offense:"Team offense", defense:"Team defense"};
  const year = Number(players?.data?.season || teams?.data?.season);
  const season = year ? (nba ? (year - 1) + "–" + String(year).slice(-2) : String(year)) + " " : "";
  return '<article class="nfl-board nfl-leaders-page">' + nflNav(true, id) +
    '<div class="nfl-leaders-intro"><h3>Season leaders</h3><p>' +
    esc(season + "Regular season · ESPN data") +
    '</p></div><div class="nfl-board-filters" role="group" aria-label="Leaderboard category">' +
    Object.entries(filters).map(([key,name]) => '<button type="button" data-nfl-leader-group="' + key +
      '" aria-pressed="' + (key === board.group) + '">' + name + '</button>').join("") + '</div>' +
    Object.keys(filters).map((key) => '<section class="nfl-stat-grid" data-nfl-stat-panel="' + key + '"' +
      (key === board.group ? '' : ' hidden') + '><p class="nfl-leaders-note">' +
      (key === "players" ? (players?.updated ? 'Player leader data changed ' + esc(timeAgo(players.updated)) + '.' : 'Player leader data has not been published yet.') :
        (teams?.updated ? 'Team data refreshed ' + esc(timeAgo(teams.updated)) + '. ' : '') +
        (key === "defense" ? 'Points allowed uses completed regular-season games.' :
          nba ? 'Effective field goal percentage gives extra weight to made threes.' : 'Net passing yards accounts for sack yardage.')) +
      '</p>' + (key === "players" ? boards.players : teamBoards(boards[key])).map(renderBoard).join("") + '</section>').join("") + '</article>';
}

function renderRankings(data, sportId, scoreLogos) {
  const teams = (data && data.teams) || [];
  if (!teams.length) return "";

  const rows = teams.map((t) => {
    let trend = "";
    if (t.previous > 0 && t.previous !== t.rank) {
      trend = t.rank < t.previous
        ? '<span class="up">&#9650;' + (t.previous - t.rank) + "</span>"
        : '<span class="down">&#9660;' + (t.rank - t.previous) + "</span>";
    }
    const mark = '<span class="table-team">' +
      crestMark(editionCrests(sportId, t, scoreLogos?.[String(t.abbr || "").toUpperCase()]), t.abbr) + '<span>' + esc(t.name || t.abbr) + '</span></span>';
    const name = isCollegeHoops(sportId) && canOpenTeamProfile(sportId, t) ?
      '<button type="button" class="team-link" ' + teamProfileAttrs(sportId, t) + '>' + mark + '</button>' : mark;
    return '<tr><td class="pos">' + esc(t.rank) + '</td><td>' + name +
      (t.record ? '<span class="sub">' + esc(t.record) + "</span>" : "") + "</td>" +
      '<td class="num">' + trend + "</td></tr>";
  });

  const open = window.matchMedia && window.matchMedia("(min-width: 721px)").matches ? " open" : "";
  return '<section class="card"><details' + open + '><summary>' + esc(data.name || "Top 25") + "</summary>" +
    table([{ label: "#" }, { label: "Team" }, { label: "", num: true }], rows) +
    "</details></section>";
}

function sideSwitch(sport) {
  if (!sport.group) return "";
  return '<div class="switch">' + SPORTS.filter((s) => s.group === sport.group).map((s) =>
    '<button type="button" data-switch="' + esc(s.id) + '" class="' + (s.id === sport.id ? "active" : "") + '">' +
    esc(s.side) + "</button>"
  ).join("") + "</div>";
}

// ---- Golf ---------------------------------------------------------------------

function fmtRange(startIso, endIso) {
  const a = Date.parse(startIso);
  const b = Date.parse(endIso);
  if (isNaN(a)) return "";
  const opts = { month: "short", day: "numeric" };
  const s = new Date(a).toLocaleDateString([], opts);
  // ESPN's end time is early on the day after the last round, so back it up an hour.
  const e = isNaN(b) ? "" : new Date(b - 3600 * 1000).toLocaleDateString([], opts);
  return e && e !== s ? s + " – " + e : s;
}

function golfHeadshot(player, profile) {
  const image = (profile && profile.headshot) || player.headshot || "";
  if (typeof image === "string") return image;
  return image.href || "";
}

function golfStatEntries(summary) {
  const found = [];
  const visit = (node, path) => {
    if (!node || typeof node !== "object") return;
    if (node.name && (node.displayValue != null || node.value != null)) {
      found.push({ name: node.name, label: node.displayName || node.label || node.name,
        value: node.displayValue != null ? node.displayValue : node.value, path: path });
    }
    Object.keys(node).forEach((key) => {
      if (node[key] && typeof node[key] === "object") visit(node[key], path + " " + key);
    });
  };
  visit({ stats: summary.stats || [], rounds: summary.rounds || [] }, "");
  return found;
}

function golfStat(stats, names) {
  const clean = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = names.map(clean);
  const hit = stats.find((x) => wanted.includes(clean(x.name)) || wanted.includes(clean(x.label))) ||
    stats.find((x) => wanted.some((name) => name.length > 6 && (clean(x.name).includes(name) || clean(x.label).includes(name))));
  return hit ? hit.value : "Not available";
}

function renderGolfPerformance(summary) {
  const stats = golfStatEntries(summary || {});
  const requested = [
    ["SG: Total", ["strokesGainedTotal", "strokesGained", "sgTotal"]],
    ["Scoring average", ["scoringAverage", "scoreAverage", "avgScore"]],
    ["SG: Off-the-Tee", ["strokesGainedOffTheTee", "strokesGainedTee", "sgOffTheTee"]],
    ["SG: Approach", ["strokesGainedApproach", "strokesGainedApproachTheGreen", "sgApproach"]],
    ["SG: Around-the-Green", ["strokesGainedAroundTheGreen", "strokesGainedAroundGreen", "sgAroundTheGreen"]],
    ["SG: Putting", ["strokesGainedPutting", "sgPutting"]]
  ];
  return '<section class="card team-section"><h2>Performance</h2><div class="golf-stat-grid">' +
    requested.map((item) => statTile(item[0], golfStat(stats, item[1]))).join("") + '</div>' +
    '<p class="muted small">Tournament statistics from ESPN. Strokes-gained data is not published for every course or event.</p></section>';
}

function golfScoreTypeClass(hole) {
  const name = String((hole.scoreType || {}).name || "").toLowerCase();
  if (/eagle|albatross/.test(name)) return "eagle";
  if (/birdie/.test(name)) return "birdie";
  if (/double|triple|worse/.test(name)) return "double";
  if (/bogey/.test(name)) return "bogey";
  return "";
}

function renderGolfScorecards(summary, player) {
  const rounds = (summary.rounds || []).slice().sort((a, b) => Number(a.period) - Number(b.period));
  if (!rounds.length) {
    const fallback = (player.rounds || []).map((score, index) =>
      '<details class="golf-round"' + (index === 0 ? " open" : "") + '><summary>Round ' + (index + 1) + '<strong>' + esc(score) +
      '</strong></summary><div class="muted golf-round-note">Hole-by-hole scores are not available yet.</div></details>').join("");
    return '<section class="card team-section"><h2>Scorecard</h2>' + (fallback || '<div class="muted">No rounds posted yet.</div>') + '</section>';
  }
  const html = rounds.map((round, index) => {
    const holes = round.linescores || [];
    const rows = holes.map((hole) => '<tr><td class="pos">' + esc(hole.period) + '</td><td class="num">' + esc(hole.par) +
      '</td><td class="num"><span class="golf-hole-score ' + golfScoreTypeClass(hole) + '">' + esc(hole.displayValue || hole.value) +
      '</span></td><td>' + esc((hole.scoreType || {}).displayName || "") + '</td></tr>');
    const total = round.displayValue || round.value || "";
    const split = [round.outScore != null ? "Out " + round.outScore : "", round.inScore != null ? "In " + round.inScore : ""].filter(Boolean).join(" · ");
    return '<details class="golf-round"' + (index === rounds.length - 1 ? " open" : "") + '><summary>Round ' +
      esc(round.period || index + 1) + '<span>' + esc(split) + '</span><strong>' + esc(total) + '</strong></summary>' +
      (rows.length ? '<div class="scroll">' + table([{ label: "Hole" }, { label: "Par", num: true }, { label: "Score", num: true }, { label: "Result" }], rows) + '</div>' :
        '<div class="muted golf-round-note">Hole-by-hole scores are not available yet.</div>') + '</details>';
  }).join("");
  return '<section class="card team-section"><h2>Scorecard</h2>' + html + '</section>';
}

async function showGolfPlayer() {
  const d = detail;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading golfer profile&hellip;</div>';
  try {
    const golf = await getJson("data/golf.json");
    const data = golf.data || {};
    const player = (data.players || []).find((x) => String(x.id) === String(d.playerId));
    if (!player) throw new Error("Player not found");
    let summary = {};
    try {
      const event = data.event || {};
      const url = "https://site.web.api.espn.com/apis/site/v2/sports/golf/pga/leaderboard/" +
        encodeURIComponent(event.id) + "/playersummary?season=" + encodeURIComponent(event.season || new Date().getFullYear()) +
        "&player=" + encodeURIComponent(player.id);
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) summary = await response.json();
    } catch (err) { /* leaderboard data still supplies a useful fallback profile */ }
    if (detail !== d) return;
    const profile = summary.profile || {};
    const photo = golfHeadshot(player, profile) || (player.id ? "https://a.espncdn.com/i/headshots/golf/players/full/" + encodeURIComponent(player.id) + ".png" : "");
    const bio = [profile.age ? "Age " + profile.age : "", profile.college || "", profile.hand ? profile.hand + "-handed" : "", player.country || ""].filter(Boolean);
    view.innerHTML = backButton() + '<section class="golfer-hero">' +
      (photo ? '<img src="' + esc(photo) + '" alt="' + esc(player.name) + '" onerror="this.style.display=\'none\'">' : '') +
      '<div><div class="eyebrow">PGA TOUR PLAYER</div><h2>' + esc(profile.displayName || player.name) + '</h2><p>' + esc(bio.join(" · ")) +
      '</p><div class="golfer-current"><b>' + esc(player.pos) + '</b><span>' + esc(player.toPar) + '</span><small>' + esc(player.thru) + '</small></div></div></section>' +
      renderGolfPerformance(summary) + renderGolfScorecards(summary, player);
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message">Couldn\'t load this golfer right now. Try again after the next data update.</div>';
  }
}

function openGolfPlayer(playerId) {
  detail = { sportId: "golf", kind: "golfer", playerId: playerId, returnTo: current };
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function renderGolfLeaderboard(payload) {
  const d = payload.data || {};
  const ev = d.event;
  const players = d.players || [];
  let html = "";

  if (ev) {
    const live = ev.state === "in";
    html += '<p class="pga-feed-label"><strong>' + esc(ev.name) + '</strong>' +
      (ev.detail ? ' <span class="' + (live ? "livetag" : "") + '">' + esc(ev.detail) + '</span>' : "") + '</p>';

    if (players.length) {
      if (ev.round >= 2 && ev.cutLine) {
        html += '<div class="golf-cut-line"><span>' + (ev.cutOfficial ? "CUT LINE" : "PROJECTED CUT") + '</span><strong>' + esc(ev.cutLine) + '</strong></div>';
      }
      const maxRounds = Math.min(4, Math.max.apply(null, players.map((p) => (p.rounds || []).length).concat([0])));
      const heads = [{ label: "Pos" }, { label: "Player" }, { label: "Score", num: true }, { label: "Thru", num: true }];
      for (let i = 1; i <= maxRounds; i++) heads.push({ label: "R" + i, num: true });

      const rows = players.map((p) => {
        let cells = '<td class="pos">' + esc(p.pos) + '</td><td><button type="button" class="golfer-link" data-golfer="' + esc(p.id) + '">' + esc(p.name) + '</button>' +
          (p.country ? '<span class="sub">' + esc(p.country) + "</span>" : "") + "</td>" +
          '<td class="num"><b>' + esc(p.toPar) + "</b></td>" +
          '<td class="num">' + esc(p.thru) + "</td>";
        for (let i = 0; i < maxRounds; i++) cells += '<td class="num">' + esc((p.rounds || [])[i] || "") + "</td>";
        return "<tr>" + cells + "</tr>";
      });
      html += '<section class="card"><h2>Leaderboard<small>' + players.length + ' players</small></h2>' +
        '<div class="scroll"><table class="box">' +
        "<thead><tr>" + heads.map((h) => '<th class="' + (h.num ? "num" : "") + '">' + esc(h.label) + "</th>").join("") + "</tr></thead>" +
        "<tbody>" + rows.join("") + "</tbody></table></div></section>";
    } else {
      html += '<section class="card"><div class="muted">The leaderboard shows up here once the field is posted ' +
        "and play starts. It refreshes every few minutes.</div></section>";
    }
  } else {
    html += '<section class="card"><div class="muted">No tournament on the schedule right now.</div></section>';
  }

  return html;
}

let pgaPayload = {};
const pgaView = {tab:"overview", event:"", filter:"All", course:0, hole:0, center:"board"};

function pgaDateRange(start, end) {
  const option = {month:"short", day:"numeric", timeZone:"UTC"};
  const a = new Date(start + "T00:00:00Z");
  const b = new Date(end + "T00:00:00Z");
  return a.toLocaleDateString([],option) + "–" + (start.slice(0,7) === end.slice(0,7) ? b.getUTCDate() : b.toLocaleDateString([],option));
}

function pgaLocalDay(now = new Date()) {
  return new Date(+now - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
}

function pgaEventButton(event, text, kind = "pga-button") {
  return '<button class="' + kind + '" type="button" data-pga-event="' + esc(event.key) + '">' + text + '</button>';
}

function pgaCenter(payload) {
  const data = payload.data || {};
  const feed = data.event;
  const players = data.players || [];
  const tabs = {board:"Leaderboard", tee:"Tee times", field:"Field"};
  const choose = Object.entries(tabs).map(([key,label]) => '<button type="button" data-pga-center="' + key +
    '" aria-pressed="' + (pgaView.center === key) + '">' + label + '</button>').join("");
  let html;
  if (pgaView.center === "board") html = renderGolfLeaderboard(payload);
  else {
    const times = players.filter((player) => /^\d{4}-\d{2}-\d{2}T/.test(player.thru || "") && Number.isFinite(Date.parse(player.thru)))
      .sort((a,b) => Date.parse(a.thru) - Date.parse(b.thru));
    const list = pgaView.center === "tee" ? times : players;
    html = (feed ? '<p class="pga-feed-label"><strong>' + esc(feed.name) + '</strong></p>' : '') +
      (list.length ? '<div class="pga-field">' + list.map((player) =>
        '<button type="button" class="golfer-link" data-golfer="' + esc(player.id) + '">' + esc(player.name) +
        (pgaView.center === "tee" ? '<small>' + esc(new Date(player.thru).toLocaleString([],{
          weekday:"short", hour:"numeric", minute:"2-digit", timeZoneName:"short"
        })) + '</small>' : '') + '</button>').join("") + '</div>' :
        '<p>' + (pgaView.center === "tee" ? 'No scheduled tee times in the current feed.' : 'The current field hasn’t been posted yet.') + '</p>');
  }
  return '<section class="pga-card pga-leaderboard" id="pga-leaderboard" tabindex="-1"><h3>Tournament Center</h3>' +
    '<div class="pga-controls" role="group" aria-label="Tournament Center view">' + choose + '</div>' + html + '</section>';
}

function pgaLogo(name) {
  const course = PGA_COURSE_DETAILS[name];
  return course?.logo ? '<img class="pga-course-logo" data-pga-logo src="' + esc(course.logo) + '" alt="' +
    esc(course.logoName + " logo") + '" loading="lazy">' : "";
}

function pgaOfficialLink(url, label) {
  return url ? '<a class="pga-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' +
    esc(label) + ' <span aria-hidden="true">↗</span></a>' : "";
}

function pgaWeekLabel(event) {
  return pgaDateRange(event.start,event.end) + " · Tournament week";
}

function pgaComingUp(today) {
  return PGA_2027_EVENTS.filter((event) => event.end >= today && event.courses.length);
}

function pgaActiveEvent(payload, today) {
  const feed = payload.data?.event;
  if (!feed || !["in","post"].includes(feed.state) || !feed.end || feed.end.slice(0,10) < today) return null;
  const normalize = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]/g,"");
  const alias = {"theplayerschampionship":"playerschampionship","theamericanexpress":"americanexpress","thesentry":"sentry"};
  const key = (name) => { const id = normalize(name); return alias[id] || id; };
  return PGA_2027_EVENTS.find((event) => feed.start?.slice(0,10) >= event.start && feed.start?.slice(0,10) <= event.end &&
    key(feed.name) === key(event.name)) || null;
}

function pgaSchedule() {
  const selected = PGA_2027_EVENTS.filter((event) => pgaView.filter === "All" || pgaView.filter === event.category);
  const months = new Map();
  for (const event of selected) {
    const month = new Date(event.start + "T12:00:00Z").toLocaleDateString([], {month:"long",timeZone:"UTC"});
    if (!months.has(month)) months.set(month,[]);
    months.get(month).push(event);
  }
  return '<section class="pga-card pga-schedule"><h3>2027 Tour Calendar</h3><p>January through the TOUR Championship. Dates are tournament weeks unless a competition range is shown. FedExCup Fall is not included.</p>' +
    '<div class="pga-controls" role="group" aria-label="Tournament category">' + ["All","Signature","Major","Playoffs"].map((category) =>
      '<button type="button" data-pga-filter="' + category + '" aria-pressed="' + (pgaView.filter === category) + '">' + category +
      (category === "Major" ? "s" : "") + '</button>').join("") + '</div>' +
    [...months].map(([month, events]) => '<section><h4>' + esc(month) + '</h4>' + events.map((event) =>
      pgaEventButton(event, '<span class="pga-date">' + esc(pgaDateRange(event.start, event.end)) + '</span>' +
        '<span><strong>' + esc(event.name) + '</strong><small>' + esc(event.courses.join(" / ") || "Course TBD") +
        '</small></span><span aria-hidden="true">→</span>',"pga-schedule-row")).join("") + '</section>').join("") +
    pgaOfficialLink(PGA_2027_SOURCE,"Official PGA TOUR announcement") + '</section>';
}

function pgaYardageBook(event) {
  const name = event.courses[pgaView.course];
  const course = PGA_COURSE_DETAILS[name];
  const hole = pgaView.hole || course?.feature || 1;
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const mapPage = course?.firstHolePage ? course.firstHolePage + (hole - 1) * 2 : 0;
  const history = course?.history?.[hole];
  return '<section class="pga-card pga-yardage"><p class="pga-kicker">Yardage Book</p><h3>' + esc(event.name) + '</h3><p>' +
    esc(event.location + " · " + (event.playStart ? pgaDateRange(event.playStart,event.end) + " · Competition" : pgaWeekLabel(event))) + '</p>' +
    (event.courses.length > 1 ? '<div class="pga-controls" role="group" aria-label="Host course">' + event.courses.map((courseName,i) =>
      '<button type="button" data-pga-course="' + i + '" aria-pressed="' + (i === pgaView.course) + '">' + esc(courseName) + '</button>').join("") + '</div>' : '') +
    '<div class="pga-course-heading">' + pgaLogo(name) + '<h4>' + esc(name || "Course to be announced") + '</h4></div>' +
    (course?.pars ? '<div class="pga-book-grid"><div><p class="pga-kicker">Choose a hole</p><div class="pga-holes" role="group" aria-label="Hole">' +
      course.pars.map((_,i) => '<button type="button" data-pga-hole="' + (i+1) + '" aria-pressed="' + (hole === i+1) + '" aria-label="Hole ' + (i+1) + '">' + (i+1) + '</button>').join("") +
      '</div><div class="pga-official">' +
      (course.routing ? pgaOfficialLink(course.guide + "#page=" + course.routing[0], "Front nine map") +
        pgaOfficialLink(course.guide + "#page=" + course.routing[1], "Back nine map") :
        pgaOfficialLink(course.guide, "Course map and scorecard")) + '</div></div>' +
      '<div class="pga-hole-detail" aria-live="polite"><p class="pga-kicker">Hole ' + hole + '</p><h4>' +
      (event.key === "players" && hole === 17 ? "Island Green" : "Par " + course.pars[hole-1]) + '</h4><p>' +
      (event.key === "players" && hole === 17 ? "Par 3 · " : "") + course.yards[hole-1] + ' yards · ' + esc(course.tees) +
      '</p>' + (history ? '<p>' + history.year + ' scoring average: <strong>' + history.average + '</strong></p>' : '') +
      (mapPage ? pgaOfficialLink(course.guide + "#page=" + mapPage,"Official hole diagram") : '') +
      '</div></div><p><strong>Course card:</strong> Par ' + sum(course.pars) + ' · ' + sum(course.yards).toLocaleString() +
      ' yards (' + esc(course.tees) + '). Published scorecard yardage; tournament setup can differ.</p>' :
      '<p>' + (name ? 'Verified hole-by-hole stats and routing are not available here for this course yet.' : 'The TOUR has not announced a venue for this event.') + '</p>') +
    '<div class="pga-official">' + (!course?.pars ? pgaOfficialLink(course?.guide,"Official course guide") : '') +
    pgaOfficialLink(course?.website,"Course website") +
    (course?.scorecard && course.scorecard !== course.guide ? pgaOfficialLink(course.scorecard,"Official scorecard") : '') +
    pgaOfficialLink(event.website,"Tournament details") + '</div></section>';
}

function renderGolf(payload = {}) {
  const today = pgaLocalDay();
  const coming = pgaComingUp(today);
  const active = pgaActiveEvent(payload,today);
  const featured = active || coming[0] || PGA_2027_EVENTS.at(-1);
  const selected = PGA_2027_EVENTS.find((event) => event.key === pgaView.event) || featured;
  const course = featured.courses[0];
  const feed = payload.data?.event;
  const tabs = {overview:"Overview", schedule:"2027 Schedule", courses:"Courses"};
  const showBoard = feed && ((payload.data?.players || []).length || feed.state === "in");
  const boardLink = '<button type="button" class="pga-button" data-pga-leaderboard>View leaderboard ↓</button>';
  return '<article class="pga-edition"><div class="pga-mast"><h2>PGA TOUR</h2><div class="pga-controls" role="group" aria-label="PGA TOUR page">' +
    Object.entries(tabs).map(([tab,label]) => '<button type="button" data-pga-tab="' + tab + '" aria-pressed="' + (pgaView.tab === tab) + '">' + label + '</button>').join("") +
    '</div></div><div id="pga-content">' +
    (pgaView.tab === "schedule" ? pgaSchedule() : pgaView.tab === "courses" ?
      '<div class="pga-course-pick"><label for="pga-tournament">Choose a tournament</label><select id="pga-tournament" data-pga-select>' +
      PGA_2027_EVENTS.map((event) => '<option value="' + event.key + '"' + (event === selected ? ' selected' : '') + '>' + esc(event.name) + '</option>').join("") +
      '</select></div>' + pgaYardageBook(selected) :
      '<header class="pga-cover"><div><p class="pga-kicker">Sunday at the Course</p><h3>' + esc(featured.name) + '</h3>' +
      '<div class="pga-cover-course">' + pgaLogo(course) + '<span><strong>' + esc(course || "Course TBD") +
      '</strong><br>' + esc(featured.location) + '</span></div><p>' +
      esc(featured.playStart ? pgaDateRange(featured.playStart,featured.end) + " · Competition" : pgaWeekLabel(featured)) + '</p>' +
      pgaEventButton(featured,"Open Yardage Book →") + '</div><small>Course illustration</small></header>' +
      '<div class="pga-front"><section class="pga-card"><p class="pga-kicker">Yardage Book</p><h3>The Course</h3><p>' +
      esc(featured.courses.join(" / ") || "Venue not yet announced") + '</p>' + pgaEventButton(featured,"Explore host courses →") +
      '</section><section class="pga-card"><p class="pga-kicker">Tournament Center</p><h3>' +
      esc(showBoard ? "Leaderboard" : "Waiting for first tee") + '</h3><p>' +
      esc(showBoard ? feed.name : "Scores and player scorecards appear as the feed posts them.") + '</p>' +
      (showBoard ? boardLink : pgaOfficialLink(featured.website,"Official event page")) +
      '</section><section class="pga-card"><p class="pga-kicker">2027 season</p><h3>Coming up</h3>' +
      (coming.filter((event) => event !== featured).slice(0,3).map((event) =>
        pgaEventButton(event, '<strong>' + esc(event.name) + '</strong><small>' + esc(pgaDateRange(event.start,event.end)) + '</small>',"pga-next")).join("") ||
        '<p>No more events on the published calendar.</p>') + '</section></div>' +
      pgaCenter(payload)) + '</div></article>';
}

function repaintGolf(selector) {
  view.innerHTML = renderGolf(pgaPayload);
  if (selector) view.querySelector(selector)?.focus({preventScroll:true});
}

function selectPgaEvent(key) {
  if (!PGA_2027_EVENTS.some((event) => event.key === key)) return;
  Object.assign(pgaView,{tab:"courses",event:key,course:0,hole:0});
  repaintGolf("[data-pga-select]");
  view.querySelector("[data-pga-select]")?.scrollIntoView({block:"nearest"});
}

// League table for soccer: position, team, played, won, drawn, lost, goal difference, points.
function renderSoccerTable(data, sportId, scoreLogos) {
  const groups = (data && data.groups) || [];
  if (!groups.length) return "";
  const season = data.season ? ' <small class="muted">' + esc(data.season) + "</small>" : "";

  const body = groups.map((grp) => {
    const teams = grp.teams || [];
    const heads = [
      { label: "#" }, { label: "Team" }, { label: "P", num: true }, { label: "W", num: true },
      { label: "D", num: true }, { label: "L", num: true }, { label: "GD", num: true }, { label: "Pts", num: true }
    ];
    const rows = teams.map((t) => {
      const logo = Array.isArray(t.logo) ? t.logo[0]?.href : typeof t.logo === "string" ? t.logo : t.logo?.href;
      const crests = editionCrests(sportId, {...t,logo}, scoreLogos?.[String(t.abbr || "").toUpperCase()]);
      const noteClass = /relegat/i.test(t.note || "") ? " relegation-zone" : (/champion|qualif|play.?off/i.test(t.note || "") ? " qualification-zone" : "");
      return (
      '<tr class="soccer-standing-row' + noteClass + '"><td class="pos">' + esc(t.rank || "") + '</td><td><span class="table-team">' +
      crestMark(crests, t.abbr) + '<span>' + esc(t.name || t.abbr) + '</span></span>' +
      (t.note ? '<span class="sub">' + esc(t.note) + "</span>" : "") + "</td>" +
      '<td class="num">' + esc(t.played) + '</td><td class="num">' + esc(t.won) +
      '</td><td class="num">' + esc(t.drawn) + '</td><td class="num">' + esc(t.lost) +
      '</td><td class="num">' + esc(t.gd) + '</td><td class="num"><b>' + esc(t.pts) + "</b></td></tr>"
      );
    });
    return (groups.length > 1 && grp.name ? "<h3>" + esc(grp.name) + "</h3>" : "") +
      '<div class="scroll">' + table(heads, rows) + "</div>";
  }).join("");

  const open = window.matchMedia && window.matchMedia("(min-width: 721px)").matches ? " open" : "";
  return '<section class="card"><details' + open + '><summary>League table' + season + "</summary>" + body + "</details></section>";
}

const fcLeagues = SPORTS.filter((sport) => sport.group === "fc");
const isFC = (id) => fcLeagues.some((sport) => sport.id === id);
const fcLabels = {epl:"Premier League", laliga:"La Liga", ucl:"Champions League"};
let fcOffset = 0;
let fcMobileLeague = ["epl","laliga","ucl"].includes(current) ? current : "epl";
let fcEpoch = 0;
let fcSnapshots = {};
const fcFresh = new Map();

function renderFCLanes(route, loading = false) {
  const date = editionDate(fcOffset);
  const key = dayKey(+date);
  const dateLabel = fcOffset === 0 ? "Today" : date.toLocaleDateString([], {weekday:"short",month:"short",day:"numeric"});
  const lanes = fcLeagues.map((sport) => {
    const snapshot = fcSnapshots[sport.id] || {};
    const fresh = fcFresh.get(key + ":" + sport.id);
    const cached = snapshot.scores?.data?.games || [];
    const games = [...new Map([...cached,...(fresh || [])].filter(g=>dayKey(Date.parse(g.date))===key).map(g=>[g.id,g])).values()];
    return {sport, snapshot, games:games.slice().sort((a,b) => Date.parse(a.date)-Date.parse(b.date))};
  });
  gamesById = Object.fromEntries(lanes.flatMap(({sport,games}) => games.filter(g=>g.id).map(g=>[sport.id+":"+g.id,g])));
  return '<article class="fc-page"><header class="fc-lanes-head"><div><p class="eyebrow">Football Club</p><h2>League Lanes</h2>' +
    '<p>One slate. Three competitions.</p></div><div class="fc-date-controls" aria-label="Matchday"><button type="button" data-fc-day="-1" aria-label="Previous day"' +
    (fcOffset <= -3 ? ' disabled' : '') + '>‹</button><strong>' + esc(dateLabel) + '</strong><button type="button" data-fc-day="1" aria-label="Next day"' +
    (fcOffset >= 4 ? ' disabled' : '') + '>›</button></div></header><div class="fc-mobile-tabs" aria-label="Competition">' +
    lanes.map(({sport}) => '<button type="button" data-fc-lane="' + sport.id + '" aria-pressed="' + (fcMobileLeague === sport.id) + '">' + fcLabels[sport.id] + '</button>').join("") +
    '</div><div class="fc-lanes">' + lanes.map(({sport,snapshot,games}) =>
      '<section class="fc-lane fc-' + sport.id + (fcMobileLeague === sport.id ? ' fc-lane-selected' : '') + '"><header><h3>' +
      '<a href="#'+sport.id+'/overview">'+fcLabels[sport.id]+' <span aria-hidden="true">↗</span></a></h3><span>' + games.length + ' ' + (games.length === 1 ? 'match' : 'matches') + '</span></header>' +
      (games.length ? games.map((g)=>fcFixtureRow(sport,g)).join("") : '<p class="fc-empty">' +
      (loading ? 'Checking fixtures…' : !snapshot.scores && !fcFresh.has(key+":"+sport.id) ? 'Fixtures unavailable.' : 'No fixtures for this date.') + '</p>') +
      (snapshot.extra ? renderSoccerTable(snapshot.extra.data,sport.id,Object.fromEntries(games.flatMap(g=>[g.home,g.away].filter(t=>t?.abbr&&t?.logo).map(t=>[t.abbr.toUpperCase(),t.logo])))) : '') +
      '</section>').join("") + '</div></article>';
}

function fcFixtureRow(sport,game) {
  const label = game.state === "in" ? (game.detail || "Live") : game.state === "pre" ?
    (Number.isFinite(Date.parse(game.date)) ? new Date(game.date).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}) : "TBD") : (game.detail || (game.state === "post" ? "FT" : "Status pending"));
  const tag = game.id ? 'button' : 'div';
  return '<' + tag + ' class="fc-match-row"' + (game.id ? ' type="button" data-edition-game="' + esc(game.id) + '" data-sport="' + sport.id + '"' : '') +
    '><span class="fc-match-teams">' + [game.home || {},game.away || {}].map(team=>'<span class="fc-match-team">'+
    crestMark(editionCrests(sport.id,team),team.abbr)+'<b>'+esc(team.name || team.abbr || "TBD")+'</b><strong>'+
    (game.state === "pre" ? "" : esc(team.score))+'</strong></span>').join("")+'</span><span class="fc-match-status'+
    (game.state === "in" ? ' fc-in-play' : '')+'">'+esc(label)+'</span></'+tag+'>';
}

let fcFixtureOffset = 0;
let fcFixtureLeague = "";
const fcLeagueCache = new Map();
const fcStatGroups = [
  ["Goals scored","gf"],["Goals conceded","ga",true],["Goal difference","gd"],["Wins","won"]
];
function fcLeagueStats(data,sport) {
  const groups = data?.groups || [];
  return groups.length ? groups.map(group=>{
    const cards = fcStatGroups.flatMap(([title,key,low])=>{
      const ranked = (group.teams || []).filter(team=>Number(team.played)>0 && String(team[key]??'').trim() && Number.isFinite(Number(team[key])))
        .slice().sort((a,b)=>(low?1:-1)*(Number(a[key])-Number(b[key]))).slice(0,5);
      return ranked.length ? ['<section class="fc-league-stat"><h3>'+title+'</h3><ol>'+ranked.map(team=>{
        const logo = Array.isArray(team.logo) ? team.logo[0]?.href : typeof team.logo==="string" ? team.logo : team.logo?.href;
        return '<li>'+crestMark(editionCrests(sport.id,{...team,logo}),team.abbr)+'<span>'+esc(team.name)+'</span><b>'+esc(team[key])+'</b></li>';
      }).join("")+'</ol></section>'] : [];
    });
    return (groups.length>1 && group.name ? '<h3>'+esc(group.name)+'</h3>' : '') +
      (cards.length?'<div class="fc-league-stat-grid">'+cards.join("")+'</div>':'<p class="muted">No team statistics available.</p>');
  }).join("") : '<p class="muted">Team stats are unavailable.</p>';
}
function fcWeek(offset) {
  const start = editionDate(offset*7);
  start.setHours(0,0,0,0);
  start.setDate(start.getDate()-(start.getDay()+6)%7);
  const end = new Date(+start); end.setDate(start.getDate()+7);
  const last = new Date(+end); last.setDate(end.getDate()-1);
  const fmt = d=>d.toLocaleDateString([], {month:"short",day:"numeric"});
  return {start,end,label:fmt(start)+" – "+fmt(last)};
}
function renderFCLeague(sport,tab,snapshot,loading=false) {
  const all = snapshot.games || [];
  const games = all.filter(g=>{
    const week=fcWeek(fcFixtureOffset);
    const n=Date.parse(g.date); return n>=+week.start && n<+week.end;
  }).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  gamesById = Object.fromEntries(games.filter(g=>g.id).map(g=>[sport.id+":"+g.id,g]));
  const days = new Map();
  for(const game of (tab==="overview"?games.slice(0,6):games)){
    const day=new Date(game.date).toLocaleDateString([], {weekday:"short",month:"short",day:"numeric"});
    if(!days.has(day))days.set(day,[]);
    days.get(day).push(game);
  }
  const fixtures = '<section class="fc-detail-card fc-hub-fixtures"><div class="fc-hub-section-head"><h2>Fixtures</h2>'+
    '<div class="fc-date-controls"><button type="button" data-fc-week="-1" aria-label="Previous week"'+(fcFixtureOffset<=-12?' disabled':'')+'>‹</button>'+
    '<strong>'+esc(fcWeek(fcFixtureOffset).label)+'</strong><button type="button" data-fc-week="1" aria-label="Next week"'+(fcFixtureOffset>=12?' disabled':'')+'>›</button></div></div>'+
    (days.size?[...days].map(([day,rows])=>'<h3>'+esc(day)+'</h3>'+rows.map(g=>fcFixtureRow(sport,g)).join("")).join("") :
      '<p class="muted">'+(loading?'Checking fixtures…':snapshot.fixturesFailed?'Couldn’t load the full week. Try an adjacent week or refresh.':'No fixtures in this week.')+'</p>')+
    (tab==="overview"?'<a class="fc-hub-more" href="#'+sport.id+'/fixtures">All fixtures →</a>':'')+'</section>';
  const data=snapshot.extra?.data;
  const tableData=tab==="overview" && data?.groups?.length ? {...data,groups:[{...data.groups[0],teams:(data.groups[0].teams || []).slice(0,8)}]} : data;
  const tableMarkup = '<section class="fc-hub-table">'+(renderSoccerTable(tableData,sport.id,null) ||
    '<div class="fc-detail-card"><h2>League table</h2><p class="muted">'+(loading?'Loading standings…':'Standings unavailable.')+'</p></div>')+
    (tab==="overview" && tableData?.groups?.length ? '<a class="fc-hub-more" href="#'+sport.id+'/table">Full table →</a>' : '')+'</section>';
  const stats = '<section class="fc-detail-card fc-hub-stats"><h2>Team stats</h2><p class="muted">Derived from the competition table.</p>'+
    fcLeagueStats(data,sport)+'</section>';
  const href = '#'+sport.id+'/';
  return '<article class="fc-page fc-league-hub" data-fc-hub="'+sport.id+'/'+tab+'" data-fc-offset="'+fcFixtureOffset+'"><a class="fc-hub-more" href="#epl">‹ League Lanes</a><header class="fc-hub-heading"><p class="eyebrow">Football Club</p><h2>'+
    fcLabels[sport.id]+'</h2>'+(data?.season?'<p class="muted">'+esc(data.season)+'</p>':'')+'</header><nav class="fc-hub-tabs" aria-label="League sections">'+
    ["overview","table","fixtures","stats"].map(key=>'<a href="'+href+key+'"'+(key===tab?' aria-current="page"':'')+'>'+cap(key)+'</a>').join("")+
    '</nav>'+(tab==="overview"?'<div class="fc-hub-grid"><div>'+tableMarkup+stats+'</div>'+fixtures+'</div>':
      tab==="table"?tableMarkup:tab==="fixtures"?fixtures:stats)+'</article>';
}

async function showFCLeague(sport,route) {
  const tab=route.split("/")[1];
  if(fcFixtureLeague!==sport.id){fcFixtureLeague=sport.id;fcFixtureOffset=0;}
  const request=++fcEpoch;
  const offset=fcFixtureOffset;
  const active=()=>current===route && !detail && request===fcEpoch;
  const key=sport.id+":"+dayKey(+fcWeek(offset).start);
  const previous=fcLeagueCache.get(key);
  const base=fcSnapshots[sport.id] || {};
  const paint=(snapshot,loading)=>{
    const old=view.querySelector("[data-fc-week]:focus")?.dataset.fcWeek;
    view.innerHTML=renderFCLeague(sport,tab,snapshot,loading);
    const details=view.querySelector(".fc-hub-table details");if(details)details.open=true;
    if(old)view.querySelector('[data-fc-week="'+old+'"]')?.focus({preventScroll:true});
  };
  const rendered=view.querySelector(".fc-league-hub");
  if (!previous || rendered?.dataset.fcHub!==route || rendered?.dataset.fcOffset!==String(offset))
    paint(previous || {extra:base.extra,games:base.scores?.data?.games},!previous);
  if(previous && Date.now()-previous.checked < 2*60000)return;
  const week=fcWeek(offset);
  const dateParam=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(v=>String(v).padStart(2,"0")).join("");
  const first=new Date(+week.start);first.setDate(first.getDate()-1);
  const needGames=tab==="overview" || tab==="fixtures";
  const [extra,scores,remote]=await Promise.all([
    getJson(sport.extra).catch(()=>base.extra),
    needGames?getJson(sport.scores).catch(()=>base.scores):Promise.resolve(base.scores),
    needGames?espnGet("/apis/site/v2/sports/"+sport.espn+"/scoreboard?dates="+dateParam(first)+"-"+dateParam(week.end)+"&limit=100",{signal:AbortSignal.timeout(6500)})
      .then(payload=>Array.isArray(payload?.events)||Array.isArray(payload?.leagues?.[0]?.events)?parseEspnScoreboard(payload):null).catch(()=>null):Promise.resolve(null)
  ]);
  if(!active())return;
  const games=[...new Map([...(scores?.data?.games||[]),...(previous?.games||[]),...(remote||[])].filter(g=>g.id).map(g=>[g.id,g])).values()];
  const snapshot={extra:extra || previous?.extra,games,fixturesFailed:needGames && remote===null,checked:needGames && remote!==null?Date.now():0};
  fcLeagueCache.set(key,snapshot);
  paint(snapshot,false);
}

function paintFCLanes(route, loading) {
  const old = view.querySelectorAll(".fc-lane details");
  const open = new Set([...old].filter(d=>d.open).map(d=>d.closest(".fc-lane").classList[1]));
  const focused = document.activeElement;
  const control = focused?.closest?.("[data-fc-day], [data-fc-lane]");
  const entries = control && Object.entries(control.dataset);
  view.innerHTML = renderFCLanes(route,loading);
  view.querySelectorAll(".fc-lane details").forEach(d=>{ d.open = open.has(d.closest(".fc-lane").classList[1]); });
  if (entries?.length) {
    const [field, value] = entries[0];
    [...view.querySelectorAll("[data-fc-day], [data-fc-lane]")].find(el=>el.dataset[field]===value)?.focus({preventScroll:true});
  }
}

async function showFCLanes(route, localOnly = false) {
  const token = ++fcEpoch;
  const date = editionDate(fcOffset);
  const key = dayKey(+date);
  const isCurrent = () => token === fcEpoch && current === route && !detail;
  if (!localOnly && !view.querySelector(".fc-page")) paintFCLanes(route,true);
  const dateParam = (d) => [d.getFullYear(),d.getMonth()+1,d.getDate()].map((n)=>String(n).padStart(2,"0")).join("");
  // ESPN's calendar boundary can differ from the user's. Query adjacent dates,
  // then keep only fixtures on the selected local calendar day.
  const dateRange = dateParam(editionDate(fcOffset-1)) + "-" + dateParam(editionDate(fcOffset+1));
  const local = localOnly ? Promise.resolve() : Promise.all(fcLeagues.map(async (sport) => {
    const [scores,extra] = await Promise.all([sport.scores,sport.extra].map(path=>getJson(path).catch(()=>null)));
    if (!isCurrent()) return;
    const last = fcSnapshots[sport.id] || {};
    fcSnapshots[sport.id] = {scores:scores || last.scores, extra:extra || last.extra};
  })).then(()=>{ if (isCurrent() && !view.querySelector(".fc-lane details[open]") && !view.contains(document.activeElement)) paintFCLanes(route,true); });
  const remote = Promise.all(fcLeagues.map(async (sport) => {
    try {
      const endpoint = "/apis/site/v2/sports/" + sport.espn + "/scoreboard?dates=";
      let payload;
      try { payload = await espnGet(endpoint + dateRange + "&limit=100", {signal:AbortSignal.timeout(5000)}); }
      catch (_) { payload = await espnGet(endpoint + dateParam(date), {signal:AbortSignal.timeout(5000)}); }
      if (isCurrent() && (Array.isArray(payload.events) || Array.isArray(payload.leagues?.[0]?.events))) {
        const matches = parseEspnScoreboard(payload).filter(g=>dayKey(Date.parse(g.date))===key);
        const k = key+":"+sport.id;
        const existing = fcFresh.get(k) || [];
        fcFresh.set(k,[...new Map([...existing,...matches].map(g=>[g.id,g])).values()]);
      }
    } catch (_) { /* saved fixtures remain available */ }
  }));
  await Promise.all([local,remote]);
  if (isCurrent() && (!view.contains(document.activeElement) || document.activeElement?.matches?.("[data-fc-day], [data-fc-lane]"))) paintFCLanes(route,false);
}

const nflBoard = { filter: "all", division: 0, group: "players" };
const nbaBoard = { filter: "all", division: 0, group: "players" };
const proBoard = (id) => id === "nba" ? nbaBoard : nflBoard;
const isProBoard = (id) => id === "nfl" || id === "nba";

function nflNav(leaders = false, id = "nfl") {
  const label = id.toUpperCase();
  return '<header class="nfl-board-head"><div><img src="assets/logos/' + id + '.png" alt=""><h2>' + label + '</h2></div>' +
    '<nav aria-label="' + label + ' section"><a href="#' + id + '"' + (!leaders ? ' aria-current="page"' : '') + '>Scoreboard</a>' +
    '<a href="#' + id + '/leaders"' + (leaders ? ' aria-current="page"' : '') + '>Leaders</a></nav></header>';
}

function nflScore(value) {
  if (value == null || !String(value).trim() || !Number.isFinite(Number(value))) return "—";
  return esc(value);
}

function nflScoreRow(game, id) {
  const away = game.away || {};
  const home = game.home || {};
  const started = ["in", "post"].includes(game.state);
  const end = game.state === "post";
  const periods = started ? Math.max(away.periods?.length || 0, home.periods?.length || 0) : 0;
  const labels = Array.from({length: Math.min(periods, 6)}, (_, i) => i < 4 ? String(i + 1) : i === 4 ? "OT" : "2OT");
  const teamRow = (team, other) => {
    const won = end && (team.winner || (!other.winner && nflScore(team.score) !== "—" && nflScore(other.score) !== "—" && Number(team.score) > Number(other.score)));
    const name = esc(team.shortName || team.name || team.abbr || "TBD");
    return '<tr' + (won ? ' class="nfl-winner"' : '') + '><th scope="row"><div class="nfl-row-team">' +
      crestMark(editionCrests(id, team), team.abbr) + '<span>' +
      (team.abbr ? '<button class="team-link" type="button" data-team="' + esc(team.abbr) + '" data-team-sport="' + id + '">' + name + '</button>' : name) +
      (team.record ? '<small>' + esc(team.record) + '</small>' : '') + '</span></div></th>' +
      labels.map((_, i) => '<td class="nfl-period">' + nflScore(team.periods?.[i]) + '</td>').join("") +
      (started ? '<td class="nfl-total">' + nflScore(team.score) + '</td>' : '') + '</tr>';
  };
  const when = new Date(game.date);
  const clock = Number.isFinite(+when) ? when.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) : "Time TBD";
  const status = game.state === "in" ? "Live · " + (game.detail || "In progress") :
    end ? game.detail || "Final" : game.state === "pre" ? clock : game.detail || clock;
  const info = [game.venue, game.city].filter(Boolean);
  const odds = game.state === "pre" ? [game.spread, game.total != null && game.total !== "" ? "O/U " + game.total : ""].filter(Boolean) : [];
  return '<article class="nfl-score-row"><div class="nfl-score-main"><span class="nfl-score-status' + (game.state === "in" ? ' is-live' : '') + '">' +
    esc(status) + '</span><table><thead><tr><th scope="col"><span class="sr-only">Team</span></th>' +
    labels.map((label) => '<th class="nfl-period" scope="col">' + label + '</th>').join("") +
    (started ? '<th scope="col">T</th>' : '') + '</tr></thead><tbody>' + teamRow(away, home) + teamRow(home, away) +
    '</tbody></table></div><div class="nfl-score-meta">' +
    (info.length ? '<p>' + esc(info.join(" · ")) + '</p>' : '') +
    (odds.length ? '<span class="nfl-market">' + esc(odds.join(" · ")) + '</span>' : '') +
    '</div><div class="nfl-score-actions">' + (game.id ?
      '<button type="button" data-edition-game="' + esc(game.id) + '" data-sport="' + id + '">Game Center <span aria-hidden="true">→</span></button>' +
      (started ? '<button type="button" data-edition-game="' + esc(game.id) + '" data-sport="' + id + '" data-entry-tab="boxscore">Box Score</button>' : '') : '') +
    '</div></article>';
}

function renderProScoreboard(games, id) {
  const board = proBoard(id);
  const sorted = games.slice().sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  gamesById = Object.fromEntries(games.filter((game) => game.id).map((game) => [game.id, game]));
  const filters = {all:"All games", in:"Live", pre:"Upcoming", post:"Final"};
  const groups = new Map();
  sorted.filter((game) => board.filter === "all" || game.state === board.filter).forEach((game) => {
    const stamp = Date.parse(game.date);
    const key = Number.isFinite(stamp) ? dayKey(stamp) : "tbd";
    if (!groups.has(key)) groups.set(key, {
      label: key === "tbd" ? "Date TBD" : new Date(stamp).toLocaleDateString([], { weekday:"long", month:"long", day:"numeric", year:"numeric" }),
      games: []
    });
    groups.get(key).games.push(game);
  });
  return '<div class="nfl-board-filters" role="group" aria-label="Filter ' + id.toUpperCase() + ' games">' + Object.entries(filters).map(([key, name]) =>
    '<button type="button" data-nfl-filter="' + key + '" aria-pressed="' + (key === board.filter) + '">' + name +
    (key === "in" && games.some((g) => g.state === "in") ? ' <span class="nfl-live-dot" aria-hidden="true"></span>' : '') + '</button>').join("") +
    '</div>' + ([...groups.values()].map((day) =>
      '<section class="nfl-score-day"><h3>' + esc(day.label) + '</h3>' + day.games.map((game) => nflScoreRow(game, id)).join("") + '</section>').join("") ||
      '<p class="nfl-board-empty">' + (games.length ? "No " + (board.filter === "post" ? "completed" : filters[board.filter].toLowerCase()) + " games in this slate." : "No " + id.toUpperCase() + " games in the current feed.") + '</p>');
}

function renderProBoard(scores, extra, id) {
  const board = proBoard(id);
  const groupLabel = id === "nba" ? "Conference" : "Division";
  const games = scores?.data?.games || [];
  const groups = extra?.data?.groups || [];
  if (!groups[board.division]) board.division = 0;
  return '<article class="nfl-board">' + nflNav(false, id) +
    '<div class="nfl-board-layout"><div id="games">' + renderProScoreboard(games, id) + '</div>' +
    '<aside class="nfl-board-standings"><div class="nfl-standings-title"><h3>Standings</h3>' +
    (groups.length ? '<label class="sr-only" for="nfl-division">' + groupLabel + '</label><select id="nfl-division">' +
      groups.map((group, i) => '<option value="' + i + '"' + (i === board.division ? ' selected' : '') + '>' +
      esc(group.name || "Group " + (i + 1)) + '</option>').join("") + '</select></div>' +
      (extra.updated ? '<p class="muted small">Data changed ' + esc(timeAgo(extra.updated)) + '</p>' : '') +
      groups.map((group, i) => '<div data-nfl-division="' + i + '"' + (i === board.division ? '' : ' hidden') + '>' +
      renderStandings({...extra.data, groups:[{...group, name:""}]}, id, null, true) + '</div>').join("") :
      '</div><p class="muted small">Standings aren’t available yet.</p>') + '</aside></div></article>';
}

function renderLeague(sport, scores, extra) {
  if (isProBoard(sport.id)) return renderProBoard(scores, extra, sport.id);
  let html = sideSwitch(sport);
  if (isCollegeHoops(sport.id)) html += '<div class="college-league-bar"><span>Campus Hoops</span>' +
    '<button type="button" class="edition-text-button" data-college-directory>Browse teams <span aria-hidden="true">→</span></button></div>';
  html += '<div class="league-layout"><div class="league-primary">';
  if (scores) {
    // The games sit in their own box so live updates can swap them without
    // collapsing the standings dropdown below.
    html += '<div id="games">' + renderGames((scores.data && scores.data.games) || [], sport) + "</div>";
  } else {
    html += '<section class="card"><h2>Scores</h2><div class="muted">No scores yet.</div></section>';
  }
  html += '</div><aside class="league-sidebar">';
  if (extra) {
    const scoreLogos = {};
    (((scores || {}).data || {}).games || []).forEach((game) => [game.away || {}, game.home || {}].forEach((team) => {
      if (team.abbr && team.logo) scoreLogos[String(team.abbr).toUpperCase()] = team.logo;
    }));
    if (sport.extraType === "rankings") html += renderRankings(extra.data, sport.id, scoreLogos);
    else if (sport.extraType === "table") html += renderSoccerTable(extra.data, sport.id, scoreLogos);
    else html += renderStandings(extra.data, sport.id, scoreLogos);
  }
  html += '</aside></div>';
  return html;
}

// ---- box score (tap a game) -------------------------------------------------

// Asks ESPN directly from the browser (box scores and live scores both use this).
async function espnGet(path, options = {}) {
  const urls = ["https://site.api.espn.com" + path, "https://site.web.api.espn.com" + path];
  let lastErr = new Error("no response");
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store", ...options });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

// The box score is requested straight from ESPN when you tap a game.
function getSummary(espnPath, id) {
  return espnGet("/apis/site/v2/sports/" + espnPath + "/summary?event=" + encodeURIComponent(id));
}

function cap(s) {
  const t = String(s || "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// One group of players (e.g. NFL passing, MLB batting, NBA players) as a table.
function playerTable(group, sportId, teamAbbr) {
  const labels = group.labels || [];
  const rows = [];
  (group.athletes || []).forEach((a) => {
    const stats = a.stats || [];
    if (!stats.length) return; // did not play
    const ath = a.athlete || {};
    const name = ath.shortName || ath.displayName || "";
    const pos = ath.position && ath.position.abbreviation
      ? '<span class="sub">' + esc(ath.position.abbreviation) + "</span>" : "";
    let linkedName = esc(name);
    if (ath.id && sportId === "nfl") {
      linkedName = '<button type="button" class="nfl-player-link" data-nfl-player="' + esc(ath.id) + '" data-player-team="' + esc(teamAbbr || "") + '">' + esc(name) + '</button>';
    } else if (ath.id && sportId === "nba") {
      linkedName = '<button type="button" class="nba-player-link" data-nba-player="' + esc(ath.id) + '" data-player-team="' + esc(teamAbbr || "") + '">' + esc(name) + '</button>';
    }
    rows.push(
      "<tr><td>" + linkedName + pos + "</td>" +
      labels.map((_, i) => '<td class="num">' + esc(stats[i]) + "</td>").join("") + "</tr>"
    );
  });
  if (!rows.length) return "";

  if (group.totals && group.totals.length) {
    rows.push(
      '<tr class="tot"><td>Total</td>' +
      labels.map((_, i) => '<td class="num">' + esc(group.totals[i]) + "</td>").join("") + "</tr>"
    );
  }

  const head = "<th>Player</th>" + labels.map((l) => '<th class="num">' + esc(l) + "</th>").join("");
  return '<div class="scroll"><table class="box"><thead><tr>' + head + "</tr></thead><tbody>" +
    rows.join("") + "</tbody></table></div>";
}

function flatStats(team) {
  const out = [];
  ((team && team.statistics) || []).forEach((item) => {
    if (item && Array.isArray(item.stats)) item.stats.forEach((s) => out.push(s));
    else if (item) out.push(item);
  });
  return out;
}

function statLabel(s) { return s.label || s.displayName || s.shortDisplayName || s.name || ""; }
function statValue(s) { return s.displayValue != null ? s.displayValue : (s.value != null ? s.value : ""); }

function renderTeamStats(data) {
  const teams = (data.boxscore && data.boxscore.teams) || [];
  if (teams.length !== 2) return "";
  const a = flatStats(teams[0]);
  const b = flatStats(teams[1]);
  if (!a.length || a.length !== b.length) return "";

  const nameOf = (t) => (t.team && (t.team.abbreviation || t.team.displayName)) || "";
  const rows = [];
  a.forEach((s, i) => {
    const label = statLabel(s);
    if (!label) return;
    rows.push("<tr><td>" + esc(label) + '</td><td class="num">' + esc(statValue(s)) +
      '</td><td class="num">' + esc(statValue(b[i])) + "</td></tr>");
  });
  if (!rows.length) return "";

  return '<section class="card"><details><summary>Team stats</summary>' +
    table([{ label: "Stat" }, { label: nameOf(teams[0]), num: true }, { label: nameOf(teams[1]), num: true }], rows) +
    "</details></section>";
}

function renderLinescore(data) {
  const comp = data.header && data.header.competitions && data.header.competitions[0];
  const comps = (comp && comp.competitors) || [];
  if (comps.length !== 2 || !comps.every((c) => Array.isArray(c.linescores) && c.linescores.length)) return "";

  const ordered = comps.slice().sort(
    (x, y) => (x.homeAway === "away" ? 0 : 1) - (y.homeAway === "away" ? 0 : 1)
  );
  const n = Math.max(ordered[0].linescores.length, ordered[1].linescores.length);
  const head = "<th></th>" +
    Array.from({ length: n }, (_, i) => '<th class="num">' + (i + 1) + "</th>").join("") +
    '<th class="num">T</th>';
  const rows = ordered.map((c) => {
    const nm = (c.team && (c.team.abbreviation || c.team.displayName)) || "";
    const cells = Array.from({ length: n }, (_, i) => {
      const ls = c.linescores[i];
      return '<td class="num">' + esc(ls ? (ls.displayValue != null ? ls.displayValue : ls.value) : "") + "</td>";
    }).join("");
    return "<tr><td>" + esc(nm) + "</td>" + cells + '<td class="num"><b>' + esc(c.score) + "</b></td></tr>";
  });

  return '<section class="card"><h2>Line score</h2><div class="scroll"><table class="box"><thead><tr>' +
    head + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div></section>";
}

function playList(data) {
  const out = [];
  if (Array.isArray(data.plays)) out.push.apply(out, data.plays);
  const drives = data.drives || {};
  const previous = Array.isArray(drives.previous) ? drives.previous : (Array.isArray(drives) ? drives : []);
  previous.forEach((drive) => { if (Array.isArray(drive.plays)) out.push.apply(out, drive.plays); });
  if (drives.current && Array.isArray(drives.current.plays)) out.push.apply(out, drives.current.plays);
  const seen = {};
  return out.filter((p) => {
    const key = p.id || [p.period && (p.period.number || p.period), p.clock && p.clock.displayValue, p.text].join("|");
    if (seen[key]) return false;
    seen[key] = true;
    return !!(p.text || p.shortText);
  });
}

function playTeam(play, data) {
  const id = play.team && play.team.id;
  const comp = data.header && data.header.competitions && data.header.competitions[0];
  const teams = (comp && comp.competitors) || [];
  const found = teams.find((x) => String((x.team && x.team.id) || x.id) === String(id));
  return (found && found.team) || play.team || {};
}

function playLogo(team) {
  const logos = team.logos || [];
  const src = team.logo || (logos[0] && logos[0].href) || "";
  return src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '<span></span>';
}

function playPeriodLabel(play, sportId) {
  const raw = play.period;
  const number = Number(raw && typeof raw === "object" ? raw.number : raw);
  const display = raw && typeof raw === "object" ? (raw.displayValue || raw.shortDisplayName || raw.name) : "";
  if (display) return display;
  if (!Number.isFinite(number)) return "";
  if (sportId === "cbb") return number > 2 ? "OT" : "Half " + number;
  if (["nfl", "nba", "wcbb"].includes(sportId)) return number > 4 ? "OT" : "Q" + number;
  if (sportId === "mlb") return "Inn " + number;
  return number === 1 ? "1st" : number === 2 ? "2nd" : String(number);
}

function renderPlayByPlay(data, sportId, controls) {
  const all = playList(data);
  const isScore = (play) => play.scoringPlay || (play.shootingPlay && Number(play.scoreValue) > 0);
  const periods = [...new Set(all.map((play) => playPeriodLabel(play, sportId)).filter(Boolean))];
  const period = periods.includes(controls?.period) ? controls.period : "";
  const plays = (controls ? all.filter((play) => (!period || playPeriodLabel(play, sportId) === period) &&
    (!controls.scoring || isScore(play))) : all.slice(-50)).slice().reverse();
  if (controls && all.length) return '<section class="live-stage live-playbook"><div class="live-stage-heading"><h2>Play-by-play</h2>' +
    '<div class="live-controls"><label>Period <select data-live-control="period"><option value="">All periods</option>' +
    periods.map((name) => '<option' + (name === period ? ' selected' : '') + '>' + esc(name) + '</option>').join("") +
    '</select></label><label><input type="checkbox" data-live-control="scoring"' + (controls.scoring ? ' checked' : '') +
    '> Scoring only</label></div></div>' + (plays.length ? '<div class="play-feed">' + plays.map(renderPlayRow).join("") +
    '</div>' : '<p class="muted pulse-empty">No plays match these filters.</p>') + '</section>';
  if (!plays.length) return '<section class="card play-card"><h2>Play-by-play</h2><div class="muted">Play-by-play is not available yet.</div></section>';
  function renderPlayRow(play) {
    const team = playTeam(play, data);
    const clock = play.clock && play.clock.displayValue ? play.clock.displayValue : "";
    const periodText = playPeriodLabel(play, sportId);
    const score = play.awayScore != null && play.homeScore != null ? play.awayScore + "–" + play.homeScore : "";
    const scoring = isScore(play);
    return '<div class="play-row' + (scoring ? ' scoring' : '') + '"><div class="play-time"><strong>' +
      esc([periodText, clock].filter(Boolean).join(" ")) + '</strong><span>' + esc(score) + '</span></div>' +
      '<div class="play-mark">' + playLogo(team) + '</div><div class="play-copy"><strong>' +
      esc(play.text || play.shortText || "Play") + '</strong>' +
      (scoring ? '<span class="score-tag">Scoring play</span>' : '') + '</div></div>';
  }
  const rows = plays.map(renderPlayRow).join("");
  return '<section class="card play-card"><details open><summary>Play-by-play <small>Latest first</small></summary>' +
    '<div class="play-feed">' + rows + '</div></details></section>';
}

function liveNumber(value) {
  return typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
}

function fieldsidePosition(spot, teams, offense) {
  if (!spot) return null;
  const axis = (team, yard) => team === teams.away ? yard : 100 - yard;
  const text = String(spot.yardLineText || spot.text || "").trim();
  const match = text.match(/^([a-z0-9]+)\s+(\d{1,2})$/i);
  const side = match && [teams.away, teams.home].find((team) => team.abbr && team.abbr.toUpperCase() === match[1].toUpperCase());
  const distance = liveNumber(spot.yardsToEndzone);
  if (text === "50") return 50;
  if (side && Number(match[2]) <= 50) return axis(side, Number(match[2]));
  if (offense && Number.isFinite(distance) && distance >= 0 && distance <= 100) return axis(offense, 100 - distance);
  return null;
}

function liveMoment(text, clock, label) {
  return '<div class="live-moment"><div><span class="eyebrow">' + esc(label) + '</span><small>' +
    esc(clock) + '</small></div><p>' + esc(text) + '</p></div>';
}

function renderFieldside(data, game) {
  const teams = gameCenterTeams(data, game);
  const situation = data.situation || data.header?.competitions?.[0]?.situation || {};
  const drive = data.drives?.current;
  const plays = drive?.plays || [];
  const latest = situation.lastPlay || playList(data).at(-1) || {};
  const possession = String(situation.possession?.id || situation.possession || drive?.team?.id || "");
  const offense = [teams.away, teams.home].find((team) => team.id && team.id === possession);
  const driveTeam = String(drive?.team?.id || "");
  const sameDrive = !!drive && (!driveTeam || !possession || driveTeam === possession);
  const spot = fieldsidePosition(situation, teams, offense) ??
    (sameDrive ? fieldsidePosition(plays.at(-1)?.end, teams, offense) ?? fieldsidePosition(drive.end, teams, offense) : null);
  const first = liveNumber(situation.distance);
  const target = spot !== null && offense && first > 0 && Number.isFinite(first)
    ? spot + (offense === teams.away ? first : -first) : null;
  const down = situation.shortDownDistanceText || situation.downDistanceText || "";
  // 100 yards of playing surface, plus two 10-yard end zones.
  const x = (yard) => ((yard + 10) / 1.2).toFixed(2);
  const points = sameDrive && offense ? [fieldsidePosition(drive.start, teams, offense),
    ...plays.filter((play) => !play.team?.id || String(play.team.id) === possession).map((play) => fieldsidePosition(play.end, teams, offense))]
    .filter((point) => point !== null) : [];
  if (spot !== null) points.push(spot);
  const trace = points.length >= 2 ? '<svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">' +
    '<polyline vector-effect="non-scaling-stroke" points="' + points.map((point, i) => x(point) + "," + (21 - 9 * i / (points.length - 1))).join(" ") + '"/></svg>' : "";
  const ticks = Array.from({length: 11}, (_, i) => '<span style="--yard:' + x(i * 10) + '%">' +
    (i === 0 || i === 10 ? "" : Math.min(i, 10 - i) * 10) + '</span>').join("");
  return '<section class="live-stage fieldside"><div class="live-stage-heading"><div><span class="eyebrow">FIELDSIDE</span><h2>On the field</h2></div>' +
    '<strong>' + esc(down) + '</strong></div><div class="fieldside-turf" role="img" aria-label="' +
    esc(spot === null ? "Ball position not available" : [offense?.abbr, down || situation.yardLineText || "Reported ball position"].filter(Boolean).join(" · ")) +
    '"><div class="fieldside-ticks">' + ticks + '</div><b class="fieldside-end away">' + esc(teams.away.abbr) +
    '</b><b class="fieldside-end home">' + esc(teams.home.abbr) + '</b>' + trace +
    (target !== null && target >= 0 && target <= 100 ? '<i class="fieldside-first" style="--yard:' + x(target) + '%"></i>' : "") +
    (spot !== null ? '<i class="fieldside-ball" style="--yard:' + x(spot) + '%"></i>' :
      '<span class="fieldside-wait">Ball position not available</span>') + '</div>' +
    '<div class="fieldside-key"><span>' + (spot !== null ? '● Ball spot' : '') + '</span>' +
    (target !== null && target >= 0 && target <= 100 ? '<span>│ First-down line</span>' : '') + '</div>' +
    '<div class="live-bottom"><div class="live-moment drive"><span class="eyebrow">CURRENT DRIVE</span><p>' +
    esc([offense?.abbr, sameDrive && (drive.description || drive.displayResult)].filter(Boolean).join(" · ") || "Drive details not available") +
    '</p></div>' + liveMoment(latest.text || latest.shortText || "Waiting for play-by-play.", latest.clock?.displayValue || "", "LATEST PLAY") + '</div></section>';
}

function pulseSnapshots(data) {
  return playList(data).map((play, order) => {
    const p = liveNumber(play.period?.number ?? play.period);
    const clock = String(play.clock?.displayValue || "").match(/^(?:(\d+):)?(\d{1,2}(?:\.\d+)?)$/);
    const away = liveNumber(play.awayScore), home = liveNumber(play.homeScore);
    const length = p > 4 ? 300 : 720;
    const remaining = liveNumber(play.clock?.value);
    const seconds = clock ? Number(clock[1] || 0) * 60 + Number(clock[2]) : remaining;
    if (!Number.isInteger(p) || p < 1 || !Number.isFinite(seconds) || seconds < 0 || seconds > length ||
        ![away, home].every((score) => Number.isInteger(score) && score >= 0)) return null;
    return {play, away, home, order, elapsed: p > 4 ? 2880 + (p - 5) * 300 + length - seconds : (p - 1) * 720 + length - seconds};
  }).filter(Boolean).sort((a, b) => a.elapsed - b.elapsed || a.order - b.order);
}

function renderGamePulse(data, game) {
  const teams = gameCenterTeams(data, game);
  const names = [teams.away.abbr || "Away", teams.home.abbr || "Home"];
  const points = pulseSnapshots(data);
  const latest = points.at(-1);
  const headerScore = [liveNumber(teams.away.score), liveNumber(teams.home.score)];
  const score = headerScore.every(Number.isFinite) || !latest ? headerScore : [latest.away, latest.home];
  const margin = score[0] - score[1];
  const status = !Number.isFinite(margin) ? "Score progression" : margin === 0 ? "Tie game" : names[margin > 0 ? 0 : 1] + " leads by " + Math.abs(margin);
  const latestScore = points.filter(({play}, i) => play.scoringPlay === true || (play.shootingPlay === true && Number(play.scoreValue) > 0) ||
    (i > 0 && (points[i].away > points[i - 1].away || points[i].home > points[i - 1].home))).at(-1)?.play;
  let graph = '<p class="muted pulse-empty">Score progression will appear as timed plays arrive.</p>';
  if (points.length >= 2 && latest.elapsed > points[0].elapsed) {
    const end = Math.max(2880, 2880 + Math.ceil((latest.elapsed - 2880) / 300) * 300);
    const top = Math.max(10, Math.ceil(points.reduce((m, p) => Math.max(m, p.away, p.home), 0) / 10) * 10);
    const x = (elapsed) => (elapsed / end * 100).toFixed(3);
    const y = (score) => (35 - score / top * 34).toFixed(3);
    const path = (side) => points.map((point, i) => (i ? "H" + x(point.elapsed) + "V" + y(point[side]) : "M" + x(point.elapsed) + " " + y(point[side]))).join("");
    graph = '<div class="pulse-graph"><div class="pulse-axis"><span>' + top + '</span><span>0</span></div><div>' +
      '<svg viewBox="0 0 100 36" preserveAspectRatio="none" role="img" aria-label="' +
      esc(names[0] + " " + latest.away + ", " + names[1] + " " + latest.home + ". Cumulative points by game time.") + '">' +
      [0, 720, 1440, 2160, 2880].filter((t) => t <= end).map((t) => '<line class="pulse-gridline" x1="' + x(t) + '" x2="' + x(t) + '" y1="0" y2="36"/>').join("") +
      '<path class="pulse-away" d="' + path("away") + '"/><path class="pulse-home" d="' + path("home") + '"/>' +
      '<line class="pulse-now" x1="' + x(latest.elapsed) + '" x2="' + x(latest.elapsed) + '" y1="0" y2="36"/></svg>' +
      '<div class="pulse-periods">' +
      Array.from({length: 4 + Math.ceil((end - 2880) / 300)}, (_, i) => '<span style="flex:' + (i < 4 ? 720 : 300) + '">' +
        (i < 4 ? "Q" + (i + 1) : "OT" + (i === 4 ? "" : i - 3)) + '</span>').join("") + '</div></div></div>';
  }
  return '<section class="live-stage game-pulse"><div class="live-stage-heading"><div><span class="eyebrow">GAME PULSE</span><h2>' +
    esc(status) + '</h2></div><div class="pulse-key">' + names.map((name, i) => '<span class="' + (i ? "home" : "away") +
      '">' + esc(name) + (Number.isFinite(score[i]) ? ' <b>' + score[i] + '</b>' : '') + '</span>').join("") + '</div></div>' +
    graph + liveMoment(latestScore?.text || latestScore?.shortText || "Waiting for a scoring play.", latestScore ?
      [playPeriodLabel(latestScore, "nba"), latestScore.clock?.displayValue].filter(Boolean).join(" · ") : "", "LATEST SCORE") + '</section>';
}

function renderBoxscore(data, sportId) {
  let html = renderLinescore(data);

  ((data.boxscore && data.boxscore.players) || []).forEach((tp) => {
    const teamName = tp.team ? (tp.team.displayName || tp.team.name || "") : "";
    (tp.statistics || []).forEach((group) => {
      const t = playerTable(group, sportId, tp.team && tp.team.abbreviation);
      if (!t) return;
      const title = cap(group.text || group.displayName || group.name || group.type || "Players");
      html += '<section class="card"><h2>' + esc(teamName) + "<small>" + esc(title) + "</small></h2>" + t + "</section>";
    });
  });

  html += renderTeamStats(data);

  if (!html) html = '<div class="message">No box score is available for this game yet.</div>';
  return html;
}

function renderLiveBoxscore(data, sportId, controls) {
  const groups = ((data.boxscore && data.boxscore.players) || []).flatMap((entry, index) => {
    const team = entry.team || {};
    const stats = (entry.statistics || []).map((group, i) => ({
      id: String(group.name || group.type || group.text || i),
      title: group.displayName || group.text || cap(group.name || group.type || "Players"),
      html: playerTable(group, sportId, team.abbreviation)
    })).filter((group) => group.html);
    return stats.length ? [{key: String(team.id || team.abbreviation || index),
      name: team.abbreviation || team.displayName || "Team " + (index + 1), stats}] : [];
  });
  const team = groups.find((entry) => entry.key === controls.team) || groups[0];
  const group = team?.stats.find((entry) => entry.id === controls.stat) || team?.stats[0];
  const choice = (value, label, selected) => '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>';
  return '<div class="live-box">' + renderLinescore(data) +
    (team && group ? '<section class="live-stage"><div class="live-stage-heading"><h2>Player stats</h2><div class="live-controls">' +
      '<label>Team <select data-live-control="team">' + groups.map((entry) => choice(entry.key, entry.name, team.key)).join("") + '</select></label>' +
      '<label>Stats <select data-live-control="stat">' + team.stats.map((entry) => choice(entry.id, entry.title, group.id)).join("") +
      '</select></label></div></div>' + group.html + '</section>' : '<p class="muted pulse-empty">Player stats will appear as they’re reported.</p>') +
    renderTeamStats(data) + '</div>';
}

// ---- NFL pregame matchup ---------------------------------------------------

function renderPregameInfo(data, game) {
  const info = data.gameInfo || {};
  const venue = info.venue || {};
  const weather = info.weather || {};
  const broadcasts = ((data.header && data.header.competitions && data.header.competitions[0] &&
    data.header.competitions[0].broadcasts) || [])
    .flatMap((b) => b.names || []).filter(Boolean);
  const rows = [];
  const start = Date.parse(game.date);
  if (!isNaN(start)) rows.push(["Start", new Date(start).toLocaleString([], {
    weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
  })]);
  const place = [venue.fullName, venue.address && venue.address.city, venue.address && venue.address.state]
    .filter(Boolean).join(" · ");
  if (place) rows.push(["Venue", place]);
  const forecast = [weather.displayValue, weather.temperature != null ? weather.temperature + "°" : ""]
    .filter(Boolean).join(" · ");
  if (forecast) rows.push(["Weather", forecast]);
  if (broadcasts.length) rows.push(["Watch", broadcasts.join(", ")]);
  if (!rows.length) return "";
  return '<section class="card pregame-card"><h2>Game information</h2><div class="pregame-list">' +
    rows.map((r) => '<div><span>' + esc(r[0]) + '</span><strong>' + esc(r[1]) + '</strong></div>').join("") +
    "</div></section>";
}

function leaderGroups(data, sportId) {
  const bySport = {
    nfl: [{ test: /pass/i, label: "QB" }, { test: /rush/i, label: "RB" }, { test: /receiv/i, label: "WR" }, { test: /sack|tackle|interception/i, label: "DEF" }],
    cfb: [{ test: /pass/i, label: "QB" }, { test: /rush/i, label: "RB" }, { test: /receiv/i, label: "WR" }],
    nba: [{ test: /point|scor/i, label: "PTS" }, { test: /rebound/i, label: "REB" }, { test: /assist/i, label: "AST" }],
    cbb: [{ test: /point|scor/i, label: "PTS" }, { test: /rebound/i, label: "REB" }, { test: /assist/i, label: "AST" }],
    wcbb: [{ test: /point|scor/i, label: "PTS" }, { test: /rebound/i, label: "REB" }, { test: /assist/i, label: "AST" }],
    mlb: [{ test: /hit/i, label: "H" }, { test: /home.?run/i, label: "HR" }, { test: /run.?batted|rbi/i, label: "RBI" }, { test: /earned.?run|era/i, label: "ERA" }],
    epl: [{ test: /goal|scor/i, label: "G" }, { test: /assist/i, label: "A" }],
    ucl: [{ test: /goal|scor/i, label: "G" }, { test: /assist/i, label: "A" }],
    laliga: [{ test: /goal|scor/i, label: "G" }, { test: /assist/i, label: "A" }]
  };
  const wanted = bySport[sportId] || [];
  return ((data.leaders || [])).map((teamBlock) => {
    const team = teamBlock.team || {};
    const groups = teamBlock.leaders || [];
    const picked = wanted.map((w) => {
      const group = groups.find((g) => w.test.test(g.name || g.displayName || ""));
      const lead = group && group.leaders && group.leaders[0];
      if (!lead) return null;
      const athlete = lead.athlete || {};
      return { label: w.label, id: athlete.id || "", name: athlete.shortName || athlete.displayName || "", value: lead.displayValue || "" };
    }).filter(Boolean);
    return { name: team.displayName || team.name || team.abbreviation || "Team", abbr: team.abbreviation || "", groups: picked };
  }).filter((x) => x.groups.length);
}

function renderPregameLeaders(data, sportId) {
  const teams = leaderGroups(data, sportId);
  if (!teams.length) {
    return '<section class="card pregame-card"><h2>Key-player comparison</h2>' +
      '<div class="muted">Season leaders will appear when ESPN posts the matchup preview.</div></section>';
  }
  return '<section class="card pregame-card"><h2>Key-player comparison</h2><div class="comparison-grid">' +
    teams.map((t) => '<div class="comparison-team"><h3>' + esc(t.name) + '</h3>' + t.groups.map((g) =>
      '<div class="leader-row"><span class="position-pill">' + esc(g.label) + '</span><div><strong>' +
      (g.id && sportId === "nfl" ? '<button type="button" class="nfl-player-link" data-nfl-player="' + esc(g.id) + '" data-player-team="' + esc(t.abbr) + '">' + esc(g.name) + '</button>' :
        (g.id && sportId === "nba" ? '<button type="button" class="nba-player-link" data-nba-player="' + esc(g.id) + '" data-player-team="' + esc(t.abbr) + '">' + esc(g.name) + '</button>' : esc(g.name))) +
      '</strong><small>' + esc(g.value) + '</small></div></div>').join("") + '</div>').join("") + '</div></section>';
}

function injuryReturnText(injury) {
  const details = injury.details || {};
  const value = details.returnDate || details.estimatedReturnDate || details.expectedReturnDate ||
    injury.returnDate || injury.estimatedReturnDate || injury.expectedReturnDate;
  if (!value) return "Estimated return: Not announced";
  const ms = Date.parse(value);
  if (isNaN(ms)) return "Estimated return: " + String(value);
  return "Estimated return: " + new Date(ms).toLocaleDateString([], {
    month: "short", day: "numeric", year: "numeric"
  });
}

function renderPregameInjuries(data, sportId) {
  const teams = data.injuries || [];
  if (!teams.length) {
    return '<section class="card pregame-card"><h2>Injury report</h2><div class="muted">No injury report is available yet.</div></section>';
  }
  return '<section class="card pregame-card"><h2>Injury report</h2><div class="injury-grid">' + teams.map((t) => {
    const team = t.team || {};
    const list = (t.injuries || []).slice(0, 8);
    return '<div><h3>' + esc(team.displayName || team.name || team.abbreviation || "Team") + '</h3>' +
      (list.length ? list.map((inj) => {
        const athlete = inj.athlete || {};
        const detail = inj.details || {};
        const note = detail.detail || detail.type || inj.status || "Listed";
        const playerName = athlete.shortName || athlete.displayName || "Player";
        const linkedPlayer = athlete.id && sportId === "nfl"
          ? '<button type="button" class="nfl-player-link" data-nfl-player="' + esc(athlete.id) + '" data-player-team="' + esc(team.abbreviation || "") + '">' + esc(playerName) + '</button>'
          : (athlete.id && sportId === "nba" ? '<button type="button" class="nba-player-link" data-nba-player="' + esc(athlete.id) + '" data-player-team="' + esc(team.abbreviation || "") + '">' + esc(playerName) + '</button>' : esc(playerName));
        return '<div class="injury-row"><strong>' + linkedPlayer +
          '</strong><span>' + esc(note) + '</span><span class="injury-return">' +
          esc(injuryReturnText(inj)) + '</span></div>';
      }).join("") : '<div class="muted small">No players listed.</div>') + '</div>';
  }).join("") + '</div></section>';
}

function renderPregame(data, game, sportId) {
  let html = '<div class="pregame-label">MATCHUP PREVIEW</div>';
  html += renderPregameInfo(data, game);
  html += renderPregameLeaders(data, sportId);
  const teamStats = renderTeamStats(data);
  if (teamStats) html += teamStats.replace("Team stats", "Team comparison");
  html += renderPregameInjuries(data, sportId);
  return html;
}

function matchupStatPreferences(sportId) {
  const common = {
    nfl: [[/points.?per.?game|avgpoints|pointsfor/i, "PPG", false], [/total.?yards|yards.?per.?game/i, "Yards", false], [/turnover/i, "Turnovers", true], [/sacks/i, "Sacks", false]],
    cfb: [[/points.?per.?game|avgpoints|pointsfor/i, "PPG", false], [/total.?yards|yards.?per.?game/i, "Yards", false], [/turnover/i, "Turnovers", true], [/third.?down/i, "3rd down", false]],
    nba: [[/points.?per.?game|avgpoints/i, "PPG", false], [/field.?goal.?pct|fieldgoalpercentage/i, "FG%", false], [/three.?point.*pct|threepointpercentage/i, "3PT%", false], [/turnover/i, "Turnovers", true]],
    cbb: [[/points.?per.?game|avgpoints/i, "PPG", false], [/field.?goal.?pct|fieldgoalpercentage/i, "FG%", false], [/rebound/i, "Rebounds", false], [/turnover/i, "Turnovers", true]],
    wcbb: [[/points.?per.?game|avgpoints/i, "PPG", false], [/field.?goal.?pct|fieldgoalpercentage/i, "FG%", false], [/rebound/i, "Rebounds", false], [/turnover/i, "Turnovers", true]],
    mlb: [[/runs.?per.?game|runs/i, "Runs", false], [/batting.?average|avg/i, "AVG", false], [/on.?base/i, "OBP", false], [/earned.?run|era/i, "ERA", true]],
    epl: [[/goals/i, "Goals", false], [/shots.?on.?target|shots/i, "Shots", false], [/possession/i, "Possession", false], [/goals.?against/i, "Goals allowed", true]],
    ucl: [[/goals/i, "Goals", false], [/shots.?on.?target|shots/i, "Shots", false], [/possession/i, "Possession", false], [/goals.?against/i, "Goals allowed", true]],
    laliga: [[/goals/i, "Goals", false], [/shots.?on.?target|shots/i, "Shots", false], [/possession/i, "Possession", false], [/goals.?against/i, "Goals allowed", true]]
  };
  return common[sportId] || [];
}

function matchupMetrics(data, sportId) {
  const teams = (data.boxscore && data.boxscore.teams) || [];
  if (teams.length !== 2) return [];
  const stats = teams.map((team) => flatStats(team));
  const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const used = {};
  return matchupStatPreferences(sportId).map((pref) => {
    const pattern = pref[0];
    const found = stats.map((list) => list.find((stat) => pattern.test(normalize(stat.name) + " " + normalize(statLabel(stat)))));
    if (!found[0] || !found[1]) return null;
    const key = normalize(statLabel(found[0]));
    if (used[key]) return null;
    used[key] = true;
    const values = found.map((stat) => chartNumber(statValue(stat)));
    if (!values.every(Number.isFinite)) return null;
    let edge = values[0] === values[1] ? -1 : (pref[2] ? (values[0] < values[1] ? 0 : 1) : (values[0] > values[1] ? 0 : 1));
    return { label: pref[1], displays: found.map(statValue), edge: edge };
  }).filter(Boolean).slice(0, 4);
}

function matchupInfo(data, game) {
  const info = data.gameInfo || {};
  const venue = info.venue || {};
  const broadcasts = ((data.header && data.header.competitions && data.header.competitions[0] &&
    data.header.competitions[0].broadcasts) || []).flatMap((item) => item.names || []).filter(Boolean);
  const start = Date.parse(game.date);
  const items = [];
  if (!isNaN(start)) items.push(["Start", new Date(start).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })]);
  if (venue.fullName) items.push(["Venue", venue.fullName]);
  if (broadcasts.length) items.push(["Watch", broadcasts.join(", ")]);
  return items.slice(0, 3);
}

function renderMatchupIntelligence(data, game, sportId) {
  const teams = gameCenterTeams(data, game);
  const metrics = matchupMetrics(data, sportId);
  const leaders = leaderGroups(data, sportId);
  const injuries = data.injuries || [];
  const info = matchupInfo(data, game);
  const teamNames = [teams.away.abbr || teams.away.name, teams.home.abbr || teams.home.name];
  const records = [teams.away.record || "—", teams.home.record || "—"];

  const edgeRows = metrics.length ? metrics.map((metric) => '<div class="matchup-edge-row"><strong class="' + (metric.edge === 0 ? "has-edge" : "") + '">' +
    esc(metric.displays[0]) + '</strong><span>' + esc(metric.label) + '</span><strong class="' + (metric.edge === 1 ? "has-edge" : "") + '">' +
    esc(metric.displays[1]) + '</strong></div>').join("") :
    '<div class="matchup-edge-row"><strong>' + esc(records[0]) + '</strong><span>Record</span><strong>' + esc(records[1]) + '</strong></div>';

  const leaderHtml = leaders.length ? '<div class="intel-section"><h3>Players to watch</h3><div class="intel-player-teams">' + leaders.slice(0, 2).map((team) =>
    '<div><b>' + esc(team.abbr || team.name) + '</b>' + team.groups.slice(0, 2).map((player) => '<span><i>' + esc(player.label) + '</i><strong>' +
      esc(player.name) + '</strong><small>' + esc(player.value) + '</small></span>').join("") + '</div>').join("") + '</div></div>' : "";

  const injuryHtml = injuries.length ? '<div class="intel-section intel-injuries"><h3>Availability</h3><div>' + injuries.slice(0, 2).map((group) => {
    const team = group.team || {};
    const list = group.injuries || [];
    const notable = list.slice(0, 2).map((injury) => (injury.athlete && (injury.athlete.shortName || injury.athlete.displayName)) || "Player").join(", ");
    return '<span><b>' + esc(team.abbreviation || team.shortDisplayName || team.displayName || "Team") + '</b><strong>' + list.length + ' listed</strong>' +
      (notable ? '<small>' + esc(notable) + (list.length > 2 ? " +" + (list.length - 2) : "") + '</small>' : '') + '</span>';
  }).join("") + '</div></div>' : "";

  return '<section class="matchup-intelligence"><div class="intel-head"><div><p class="eyebrow">PREGAME</p><h2>Matchup Intelligence</h2></div><span>Quick read</span></div>' +
    '<div class="intel-team-head"><strong>' + esc(teamNames[0]) + '</strong><span>vs</span><strong>' + esc(teamNames[1]) + '</strong></div>' +
    '<div class="matchup-edge-grid">' + edgeRows + '</div>' +
    leaderHtml + injuryHtml +
    (info.length ? '<details class="intel-details"><summary>Game details</summary><div>' + info.map((item) => '<span><small>' + esc(item[0]) + '</small><strong>' + esc(item[1]) + '</strong></span>').join("") + '</div></details>' : '') +
    '<p class="intel-note">Edges summarize available season data; they are not a prediction.</p></section>';
}

function chartNumber(value) {
  const match = String(value == null ? "" : value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : NaN;
}

function renderScoringChart(data) {
  const comp = data.header && data.header.competitions && data.header.competitions[0];
  const teams = ((comp && comp.competitors) || []).slice().sort(
    (a, b) => (a.homeAway === "away" ? 0 : 1) - (b.homeAway === "away" ? 0 : 1)
  );
  if (teams.length !== 2 || !teams.some((team) => (team.linescores || []).length)) return '<div class="chart-empty">Scoring data will appear after play begins.</div>';
  const periods = Math.max.apply(null, teams.map((team) => (team.linescores || []).length));
  const values = [];
  teams.forEach((team) => (team.linescores || []).forEach((line) => {
    const value = chartNumber(line.displayValue != null ? line.displayValue : line.value);
    if (Number.isFinite(value)) values.push(value);
  }));
  const max = Math.max(1, ...values);
  const colors = ["var(--accent)", "var(--chart-secondary, #ff7b83)"];
  return '<div class="scoring-chart" style="--periods:' + periods + '">' + Array.from({ length: periods }, (_, index) => {
    const bars = teams.map((team, teamIndex) => {
      const line = (team.linescores || [])[index] || {};
      const value = chartNumber(line.displayValue != null ? line.displayValue : line.value);
      const shown = Number.isFinite(value) ? value : 0;
      const name = (team.team && (team.team.abbreviation || team.team.displayName)) || "Team";
      return '<span class="chart-bar" style="--bar-height:' + Math.max(4, shown / max * 100) + '%;--bar-color:' + colors[teamIndex] + '" title="' + esc(name + ': ' + shown) + '"><i></i><b>' + esc(shown) + '</b></span>';
    }).join("");
    return '<div class="chart-period"><div class="chart-bars">' + bars + '</div><small>' + (index + 1) + '</small></div>';
  }).join("") + '</div><div class="chart-legend">' + teams.map((team, index) => '<span><i style="--legend:' + colors[index] + '"></i>' +
    esc((team.team && (team.team.abbreviation || team.team.displayName)) || "Team") + '</span>').join("") + '</div>';
}

function renderComparisonChart(data) {
  const teams = (data.boxscore && data.boxscore.teams) || [];
  if (teams.length !== 2) return '<div class="chart-empty">Team comparison data is not available yet.</div>';
  const a = flatStats(teams[0]);
  const b = flatStats(teams[1]);
  const rows = [];
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const av = chartNumber(statValue(a[index]));
    const bv = chartNumber(statValue(b[index]));
    const label = statLabel(a[index]);
    if (!label || !Number.isFinite(av) || !Number.isFinite(bv) || (av === 0 && bv === 0)) continue;
    rows.push({ label: label, a: av, b: bv, ad: statValue(a[index]), bd: statValue(b[index]) });
    if (rows.length === 8) break;
  }
  if (!rows.length) return '<div class="chart-empty">Team comparison data is not available yet.</div>';
  const names = teams.map((team) => (team.team && (team.team.abbreviation || team.team.displayName)) || "Team");
  return '<div class="comparison-chart-head"><span>' + esc(names[0]) + '</span><span>' + esc(names[1]) + '</span></div><div class="comparison-chart">' + rows.map((row) => {
    const total = Math.abs(row.a) + Math.abs(row.b) || 1;
    return '<div class="comparison-chart-row"><div class="comparison-values"><b>' + esc(row.ad) + '</b><span>' + esc(row.label) + '</span><b>' + esc(row.bd) + '</b></div>' +
      '<div class="comparison-bars"><i style="width:' + (Math.abs(row.a) / total * 100) + '%"></i><i style="width:' + (Math.abs(row.b) / total * 100) + '%"></i></div></div>';
  }).join("") + '</div>';
}

function renderInteractiveCharts(data, game) {
  if (game.state === "pre") return "";
  return '<section class="card game-charts"><div class="game-chart-heading"><h2>Game charts</h2><div class="chart-switch" role="group" aria-label="Choose chart">' +
    '<button type="button" class="active" data-chart-view="scoring">Scoring</button><button type="button" data-chart-view="comparison">Comparison</button></div></div>' +
    '<div class="chart-panel active" data-chart-panel="scoring">' + renderScoringChart(data) + '</div>' +
    '<div class="chart-panel" data-chart-panel="comparison">' + renderComparisonChart(data) + '</div></section>';
}

function soccerLineupGroups(data) {
  const raw = [data.rosters,data.lineups].find(group=>Array.isArray(group) && group.length) || [];
  return raw.map((group) => {
    const team = group.team || {};
    const entries = [group.roster,group.athletes,group.players].find(Array.isArray) || [];
    const players = entries.map((entry) => {
      const athlete = entry.athlete || entry.player || entry;
      const pos = (athlete.position && (athlete.position.abbreviation || athlete.position.name)) ||
        (entry.position && (entry.position.abbreviation || entry.position.name)) || "";
      return {
        name: athlete.shortName || athlete.displayName || athlete.fullName || entry.name || "",
        jersey: athlete.jersey || entry.jersey || "",
        position: String(pos).toUpperCase(),
        starter: entry.starter === true || entry.isStarter === true ||
          (entry.starter == null && entry.isStarter == null && entry.substitute === false),
        slot: Number(entry.formationPlace || entry.formationPosition || 0)
      };
    });
    const formation = typeof group.formation === "string" ? group.formation : group.formation?.name || group.formationName || "";
    return { team, homeAway:group.homeAway, formation, players:players.filter(p=>p.name) };
  }).filter((group) => group.players.length);
}

function lineupCoordinates(players, formation) {
  const chosen = players.filter(player=>player.starter);
  const counts = /^\d(?:[-–]\d){1,4}$/.test(formation) ? formation.split(/[-–]/).map(Number) : [];
  if (chosen.length === 11 && counts.reduce((a,b)=>a+b,0) === 10 &&
      chosen.every(player=>player.slot > 0) && new Set(chosen.map(p=>p.slot)).size === 11) {
    const sorted = chosen.slice().sort((a,b)=>a.slot-b.slot);
    const keeper = sorted.findIndex(p=>/GK|GOAL/.test(p.position));
    if (keeper > 0) sorted.unshift(sorted.splice(keeper,1)[0]);
    const bands = [1,...counts];
    return bands.flatMap((count,i)=>sorted.splice(0,count).map((p,j)=>({...p,
      x:100*(j+1)/(count+1), y:90-72*i/(bands.length-1)})));
  }
  const bands = { GK: [], DEF: [], MID: [], FWD: [] };
  chosen.forEach((player) => {
    const pos = player.position;
    const band = /GK|GOAL/.test(pos) || pos === "G" ? "GK" : /CB|LB|RB|WB|DEF/.test(pos) || pos === "D" ? "DEF" : /FW|^ST$|CF|LW|RW|ATT/.test(pos) || pos === "F" ? "FWD" : "MID";
    bands[band].push(player);
  });
  const y = { GK: 91, DEF: 70, MID: 44, FWD: 18 };
  return Object.keys(bands).flatMap((band) => bands[band].map((player, index, list) => Object.assign({}, player, {
    x: (index + 1) * 100 / (list.length + 1), y: y[band]
  })));
}

function renderSoccerLineups(data, sportId) {
  if (!["epl", "ucl", "laliga"].includes(sportId)) return "";
  const home = data.header?.competitions?.[0]?.competitors?.find(c=>c.homeAway==="home")?.team;
  const groups = soccerLineupGroups(data).sort((a,b)=>Number(b.homeAway==="home" || (home?.id && b.team.id===home.id))-
    Number(a.homeAway==="home" || (home?.id && a.team.id===home.id)));
  const lineup = groups.map(group=>({...group,starters:lineupCoordinates(group.players,group.formation)}));
  if (!lineup.some(group=>group.starters.length)) return '<section class="fc-detail-card"><h2>Starting lineups</h2><p class="muted">ESPN hasn’t published starting lineups for this match yet.</p></section>';
  const sides = lineup.map((group,i)=>{
    const label = group.team.displayName || group.team.name || group.team.abbreviation || "Team " + (i+1);
    return '<section class="fc-pitch-half"><h3>'+esc(label)+(group.formation?' <small>'+esc(group.formation)+'</small>':'')+'</h3>'+
      '<div class="fc-pitch-grass">'+(group.starters.length ? group.starters.map(p=>{
        const x = i ? (100-p.y)*.94+3 : p.y*.94+3;
        // Home defends on the left; mirror the two attacking directions.
        return '<span class="fc-pitch-player" style="--px:'+(100-x)+'%;--py:'+(8+p.x*.80)+'%"><b>'+
          esc(p.jersey || p.position || "•")+'</b><small>'+esc(p.name)+'</small></span>';
      }).join("") : '<p>Starting XI not available.</p>')+'</div></section>';
  }).join("");
  return '<section class="fc-detail-card"><h2>Starting lineups</h2><div class="fc-pitch-pair">'+sides+'</div><p class="muted">Positions are schematic, not player tracking.</p></section>';
}

function gameCenterTeams(data, game) {
  const comp = data.header && data.header.competitions && data.header.competitions[0];
  const competitors = (comp && comp.competitors) || [];
  const get = (homeAway) => {
    const raw = competitors.find((item) => item.homeAway === homeAway) || {};
    const team = raw.team || {};
    const fallback = game[homeAway] || {};
    const records = raw.records || [];
    return {
      id: String(team.id || raw.id || fallback.id || ""),
      name: team.displayName || team.shortDisplayName || fallback.name || fallback.abbr || "Team",
      abbr: team.abbreviation || fallback.abbr || "",
      logo: team.logo || (team.logos && team.logos[0] && team.logos[0].href) || fallback.logo || "",
      score: raw.score != null ? String(raw.score) : String(fallback.score || ""),
      record: (records[0] && records[0].summary) || fallback.record || ""
    };
  };
  return { away: get("away"), home: get("home") };
}

function renderGameCenterHeader(data, game, sport, compact, finalNFL = false) {
  const teams = gameCenterTeams(data, game);
  const comp = data.header && data.header.competitions && data.header.competitions[0];
  const status = (comp && comp.status && comp.status.type) || {};
  const statusText = status.shortDetail || status.detail || game.detail || "Game";
  const live = game.state === "in" || status.state === "in";
  const start = Date.parse(game.date);
  const date = isNaN(start) ? "" : new Date(start).toLocaleString([], {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
  });
  const team = (item, side) => {
    const linked = canOpenTeamProfile(sport.id, item)
      ? '<button type="button" class="game-center-team-link" ' + teamProfileAttrs(sport.id, item) + '>' + esc(item.name) + '</button>'
      : '<strong>' + esc(item.name) + '</strong>';
    return '<div class="game-center-team ' + side + '">' +
      '<div class="game-center-logo">' + crestMark(editionCrests(sport.id, item), item.abbr) + '</div>' +
      '<div class="game-center-team-copy">' + linked + (item.record ? '<small>' + esc(item.record) + '</small>' : '') + '</div>' +
      favoriteButton(sport.id, item, "game-center-favorite") +
      (game.state === "pre" ? '' : '<b class="game-center-score">' + esc(item.score) + '</b>') + '</div>';
  };
  return '<section class="game-center-hero' + (compact ? ' live-scoreboard' : '') + (finalNFL ? ' nfl-final-header' : '') + '"><div class="game-center-kicker"><span>' + esc(sport.side || sport.label) + '</span>' +
    (live ? '<b><i></i> LIVE</b>' : '') + '</div><div class="game-center-matchup">' + team(teams.away, "away") +
    '<div class="game-center-status"><strong>' + esc(statusText) + '</strong>' + (compact ? '' : '<span>' + esc(date) + '</span>') + '</div>' +
    team(teams.home, "home") + '</div>' + (finalNFL ? renderLinescore(data) : '') + '</section>';
}

function nflStandouts(data, game) {
  const groups = [
    {key:"passing", label:"Passing", short:"Pass yds", secondary:["TD","PASSINGTOUCHDOWNS"]},
    {key:"rushing", label:"Rushing", short:"Rush yds", secondary:["CAR","RUSHINGATTEMPTS"]},
    {key:"receiving", label:"Receiving", short:"Rec yds", secondary:["REC","RECEPTIONS"]}
  ];
  const matchup = gameCenterTeams(data, game);
  return groups.flatMap((category) => {
    const players = (data.boxscore?.players || []).flatMap((entry) =>
      (entry.statistics || []).filter((g) => String(g.name || g.type || "").toLowerCase() === category.key).flatMap((g) => {
        const columns = (g.labels?.length ? g.labels : g.keys || []).map((label) => String(label).toUpperCase());
        const index = columns.findIndex((label) => /^(YDS|YARDS|PASSINGYARDS|RUSHINGYARDS|RECEIVINGYARDS)$/.test(label));
        if (index < 0) return [];
        return (g.athletes || []).flatMap(({athlete, stats}) => {
          const name = athlete?.displayName || athlete?.shortName;
          const yards = chartNumber(stats?.[index]);
          if (!name || !Number.isFinite(yards)) return [];
          const team = entry.team?.abbreviation || Object.values(matchup).find((t) => t.id && t.id === String(entry.team?.id))?.abbr || "";
          const values = columns.map((label,i) => ({label, value:stats[i]})).filter((s) => s.value != null && s.value !== "");
          return [{athlete, name, yards, team, values, home:!!team && team === matchup.home.abbr}];
        });
      }));
    const pick = players.sort((a,b) => b.yards - a.yards)[0];
    if (!pick) return [];
    const {athlete, name, yards, team, values, home} = pick;
    const jersey = athlete.jersey ? "#" + athlete.jersey : team;
    const second = values.find((s) => category.secondary.includes(s.label));
    const profile = /^\d+$/.test(String(athlete.id || "")) ?
      '<button type="button" class="nfl-final-profile" data-nfl-player="' + esc(athlete.id) + '" data-player-team="' + esc(team) +
      '" aria-label="View profile for ' + esc(name) + '">View profile →</button>' : '';
    return ['<article class="nfl-final-player' + (home ? ' home' : '') + '"><div class="nfl-final-player-top"><span>' +
      esc([category.label, team].filter(Boolean).join(" · ")) + '</span><strong>' + esc(jersey) + '</strong></div><h3>' + esc(name) +
      '</h3><div class="nfl-final-metrics"><span><b>' + esc(yards) + '</b><small>' + category.short + '</small></span>' +
      (second ? '<span><b>' + esc(second.value) + '</b><small>' + esc(second.label) + '</small></span>' : '') + '</div>' +
      '<div class="nfl-final-actions"><details><summary>Game stats</summary><dl>' +
      values.map((stat) => '<div><dt>' + esc(stat.label) + '</dt><dd>' + esc(stat.value) + '</dd></div>').join("") +
      '</dl></details>' + profile + '</div></article>'];
  });
}

function nflFinalProgression(data) {
  const teams = (data.header?.competitions?.[0]?.competitors || []).slice().sort((a,b) => Number(a.homeAway === "home") - Number(b.homeAway === "home"));
  const n = teams[0]?.linescores?.length;
  if (teams.length !== 2 || !n || teams[1]?.linescores?.length !== n) return '<div class="chart-empty">Quarter scoring is not available.</div>';
  const rows = teams.map((team) => {
    const totals = [0];
    for (const line of team.linescores) totals.push(totals.at(-1) + chartNumber(line?.displayValue ?? line?.value));
    return totals;
  });
  if (rows.flat().some((v) => !Number.isFinite(v))) return '<div class="chart-empty">Quarter scoring is not available.</div>';
  const labels = ["Kickoff", ...Array.from({length:n}, (_,i) => i < 4 ? "Q" + (i+1) : "OT" + (i > 4 ? i-3 : ""))];
  const names = teams.map((t) => t.team?.abbreviation || "Team");
  const top = Math.max(10, Math.ceil(Math.max(...rows.flat()) / 10) * 10);
  const x = (i) => 34 + 346 * i / n;
  const y = (v) => 125 - v / top * 110;
  const grid = Array.from({length:5},(_,i) => {
    const value = top * i / 4;
    return '<line x1="34" x2="380" y1="' + y(value) + '" y2="' + y(value) + '"/>';
  }).join("");
  return '<svg class="nfl-final-plot" viewBox="0 0 400 153" role="img" aria-label="' +
    esc(names.map((name,i) => name + ' cumulative points: ' + rows[i].slice(1).join(", ")).join("; ")) + '"><g class="nfl-final-gridlines">' + grid +
    '</g>' + rows.map((row,i) => '<g class="nfl-final-series series-' + i + '"><polyline points="' +
      row.map((value,j) => x(j) + ',' + y(value)).join(" ") + '"/>' +
      row.slice(1).map((value,j) => '<circle cx="' + x(j+1) + '" cy="' + y(value) + '" r="3"><title>' +
        esc(names[i] + ' ' + labels[j+1] + ': ' + value) + '</title></circle>').join("") + '</g>').join("") +
    labels.map((label,i) => '<text x="' + x(i) + '" y="146" text-anchor="middle">' + label + '</text>').join("") +
    '</svg><div class="nfl-final-legend">' + names.map((name,i) => '<span class="series-' + i + '">' + esc(name) + '</span>').join("") + '</div>';
}

function renderNFLFinal(data, game) {
  const cards = nflStandouts(data, game);
  return '<div class="nfl-final-overview"><section class="card nfl-final-standouts"><h2>Standout players</h2>' +
    '<p class="muted">Game leaders by passing, rushing and receiving yards.</p>' +
    (cards.length ? '<div class="nfl-final-cards">' + cards.join("") + '</div>' :
      '<div class="chart-empty">Player game stats are not available.</div>') + '</section>' +
    '<div class="nfl-final-sidebar"><section class="card"><h2>Scoring progression</h2><p class="muted">Quarter-end totals</p>' +
    nflFinalProgression(data) + '</section><section class="card"><h2>Team comparison</h2>' +
    nflFinalComparison(data, game) + '</section></div></div>';
}

function nflFinalComparison(data, game) {
  const matchup = gameCenterTeams(data, game);
  const sides = [matchup.away, matchup.home];
  const teams = sides.map((side) => (data.boxscore?.teams || []).find((entry) =>
    (side.id && side.id === String(entry.team?.id)) || (side.abbr && side.abbr === entry.team?.abbreviation)));
  const rows = [["Total yards",["totalYards"]],["Third down",["thirdDownEff","thirdDownEfficiency"]],
    ["Red-zone TDs",["redZoneAttempts","redZoneEfficiency","redZoneEff"]]].flatMap(([label,keys]) => {
    const values = teams.map((t) => statValue(flatStats(t).find((stat) => keys.includes(stat.name)) || {}));
    const read = (value) => {
      if (!String(value).trim()) return NaN;
      if (!/[/-]/.test(String(value))) return chartNumber(value);
      const [made, tries] = String(value).split(/[/-]/).map(chartNumber);
      return tries > 0 ? made / tries : NaN;
    };
    const [a,b] = values.map(read);
    if (![a,b].every(Number.isFinite)) return [];
    const max = Math.max(a,b,Number.EPSILON);
    return ['<div class="nfl-final-compare-row"><b>' + esc(values[0]) + '</b><span>' + label + '</span><b>' + esc(values[1]) +
      '</b><div><i style="--share:' + (a/max*100) + '%"></i></div><div><i style="--share:' + (b/max*100) + '%"></i></div></div>'];
  });
  return rows.length ? '<div class="comparison-chart-head">' + sides.map((s) => '<b>' + esc(s.abbr) + '</b>').join("") +
    '</div>' + rows.join("") : '<div class="chart-empty">Team comparison data is not available.</div>';
}

function renderGameCenter(data, game, sport, controls = {}) {
  if (isFC(sport.id)) return renderFCMatch(data,game,sport,controls);
  const isPregame = game.state === "pre";
  const redesigned = game.state === "in" && ["nfl", "nba"].includes(sport.id);
  const finalNFL = sport.id === "nfl" && game.state === "post";
  const defaultTab = controls.tab || (isPregame || redesigned || finalNFL ? "overview" : "boxscore");
  let overview = finalNFL ? renderNFLFinal(data, game) : redesigned ? (sport.id === "nfl" ? renderFieldside(data, game) : renderGamePulse(data, game)) :
    isPregame ? renderMatchupIntelligence(data, game, sport.id) : renderInteractiveCharts(data, game);
  overview += renderSoccerLineups(data, sport.id);
  const boxscore = redesigned ? renderLiveBoxscore(data, sport.id, controls) : renderBoxscore(data, sport.id);
  const plays = renderPlayByPlay(data, sport.id, redesigned ? controls : null);
  const tab = (id, name) => '<button type="button" data-game-tab="' + id + '" aria-pressed="' + (id === defaultTab) +
    '" class="' + (id === defaultTab ? 'active' : '') + '">' + name + '</button>';
  return renderGameCenterHeader(data, game, sport, redesigned, finalNFL) +
    '<nav class="game-center-tabs" aria-label="Game center sections">' +
    tab("overview", "Overview") + tab("boxscore", "Box Score") + tab("plays", "Plays") + '</nav>' +
    '<div class="game-center-panel' + (defaultTab === "overview" ? " active" : "") + '" data-game-panel="overview">' + overview + '</div>' +
    '<div class="game-center-panel' + (defaultTab === "boxscore" ? " active" : "") + '" data-game-panel="boxscore">' + boxscore + '</div>' +
    '<div class="game-center-panel' + (defaultTab === "plays" ? " active" : "") + '" data-game-panel="plays">' + plays + '</div>';
}

function fcKeyEvents(data) {
  const comp = data.header?.competitions?.[0] || {};
  const events = [data.keyEvents, comp.details, data.plays].find(list=>Array.isArray(list) && list.length) || [];
  return events.map((event,index) => {
    const kind = event.type?.text || event.type?.name || event.type?.description || "";
    const clock = event.clock?.displayValue || event.time?.displayValue || "";
    const name = event.athletesInvolved?.[0]?.displayName || event.participants?.[0]?.athlete?.displayName;
    const label = /yellow|red card|substitut|goal|penalty miss/i.test(kind) ? kind : event.scoringPlay || event.scoring ? "Goal" : "";
    const description = event.shortText || event.text || name;
        if (!label || !description) return null;
    const team = playTeam(event,data);
    const [minute,added] = String(clock).split("+").map(segment=>Number(segment.match(/\d+/)?.[0] || 0));
    const timestamp = minute + (added || 0)/100;
    return {label,clock,description,team,index,timestamp};
  }).filter(Boolean).sort((a,b)=>a.timestamp-b.timestamp || a.index-b.index);
}

function fcTopStats(data,game,full = false) {
  const {home,away} = gameCenterTeams(data,game);
  const teams = [home,away].map(side=>(data.boxscore?.teams || []).find(row=>(side.id && String(row.team?.id)===side.id) || (side.abbr && row.team?.abbreviation===side.abbr)));
  const list = [
    ["Possession",["possession","ballpossession","possessionpct"]],
    ["Expected goals (xG)",["expectedgoals","xg"]],
    ["Total shots",["totalshots","shots","totalshotsattempted"]],
    ["Shots on target",["shotsontarget","shotsongoal","ontargetscoringattempt","shotsongoalnumber"]],
    ["Corners",["corners","woncorner","cornerkicks"]],
    ["Saves",["saves","totalsaves"]]
  ];
  if (full) list.push(["Accurate passes",["accuratepasses","passescompleted","accuratepass"]],
    ["Passing accuracy",["passaccuracy","passcompletionpct","passsuccesspercentage"]],
    ["Fouls",["fouls","foulscommitted"]],["Yellow cards",["yellowcards"]],["Red cards",["redcards"]]);
  const stats = teams.map(team=>flatStats(team));
  const norm = (x)=>String(x || "").toLowerCase().replace(/[^a-z0-9]/g,"");
  const rows = list.flatMap(([label,keys])=>{
    const values = stats.map(group=>statValue(group.find(s=>keys.includes(norm(s.name)) || keys.includes(norm(statLabel(s)))) || {}));
    const nums = values.map(chartNumber);
    if (!nums.every(n=>Number.isFinite(n) && n>=0)) return [];
    const sum = nums[0]+nums[1];
    return ['<div class="fc-stat"><div><b>'+esc(values[0])+'</b><span>'+esc(label)+'</span><b>'+esc(values[1])+
      '</b></div><div class="fc-stat-track"><i style="width:'+(sum?nums[0]/sum*100:0)+'%"></i><i style="width:'+
      (sum?nums[1]/sum*100:0)+'%"></i></div></div>'];
  });
  return '<section class="fc-detail-card"><h2>Top stats</h2>'+(rows.length?'<div class="fc-stat-teams"><b>'+esc(home.abbr)+'</b><b>'+esc(away.abbr)+'</b></div>'+rows.join("") :
    '<p class="muted">Match stats haven’t been published by the feed.</p>')+'</section>';
}

function fcGoalTimeline(events,home,away) {
  const goals = events.filter(e=>/goal/i.test(e.label) && !/disallow|cancel|overturn|no goal|shoot.?out/i.test(e.label+" "+e.description) && e.timestamp>0);
  if (!goals.length) return "";
  const max = Math.max(90,...goals.map(g=>Math.floor(g.timestamp)));
  return '<section class="fc-detail-card fc-goal-timeline"><h2>Match timeline</h2><p class="muted">Goals reported by ESPN</p>'+
    '<div class="fc-goal-axis">'+goals.map((g,i)=>{
      const isAway = (away.id && String(g.team.id)===away.id) || (away.abbr && g.team.abbreviation===away.abbr);
      return '<span class="'+(isAway?'away':'home')+'" style="--minute:'+Math.min(98,Math.max(2,g.timestamp/max*100))+
        '%;--tier:'+(i%2)+'" aria-label="'+esc(g.clock+" "+g.description)+'" title="'+esc(g.clock+" "+g.description)+'"><i></i><b>'+esc(g.clock)+'</b></span>';
    }).join("")+'</div><div class="fc-timeline-labels"><span>0′</span><span>'+max+'′</span></div>'+
    '<div class="fc-stat-teams"><b>'+esc(home.abbr)+'</b><b>'+esc(away.abbr)+'</b></div></section>';
}

function renderFCMatch(data,game,sport,controls) {
  const events = fcKeyEvents(data);
  const info = data.gameInfo || {};
  const pre = game.state === "pre";
  const {home,away} = gameCenterTeams(data,game);
  const side = (team) => '<div class="fc-score-team">'+crestMark(editionCrests(sport.id,team),team.abbr)+'<strong>'+esc(team.name)+'</strong>'+
    favoriteButton(sport.id,team,"fc-score-fav")+'</div>';
  const timeline = '<section class="fc-detail-card"><h2>Key events</h2>'+(events.length?'<ol class="fc-event-list">'+events.slice(-12).map(event=>
    '<li><b>'+esc(event.clock || '—')+'</b>'+crestMark(editionCrests(sport.id,{id:event.team.id,abbr:event.team.abbreviation,logo:event.team.logo}),event.team.abbreviation)+
    '<span><small>'+esc(event.label)+'</small>'+esc(event.description)+'</span></li>').join("")+'</ol>' :
    '<p class="muted">'+(pre?'Goals, cards and substitutions appear after kickoff when available.':'The feed hasn’t supplied key events for this match.')+'</p>')+'</section>';
  const panels = {
    overview: '<div class="fc-detail-grid"><div class="fc-overview-main">'+fcGoalTimeline(events,home,away)+timeline+'</div>'+fcTopStats(data,game)+'</div>',
    lineups: renderSoccerLineups(data,sport.id),
    boxscore: '<div class="fc-stats-full">'+fcTopStats(data,game,true)+'</div>',
    plays: renderPlayByPlay(data,sport.id,null)
  };
  const labels = {overview:"Overview",lineups:"Lineups",boxscore:"Stats",plays:"Play-by-play"};
  const active = Object.hasOwn(labels,controls.tab) ? controls.tab : "overview";
  const date = new Date(game.date);
  const score = pre ? "vs" : [home.score,away.score].map(s=>s===""?'–':s).join(" – ");
  return '<article class="fc-match-center"><header class="fc-detail-score"><p class="eyebrow">'+fcLabels[sport.id]+'</p><div>'+
    side(home)+'<div class="fc-score-value"><strong>'+esc(score)+'</strong><span>'+esc(game.detail || (!pre?'Match status':'Upcoming'))+'</span></div>'+side(away)+
    '</div><p class="muted">'+esc([Number.isFinite(+date)?date.toLocaleString([], {weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"",info.venue?.fullName].filter(Boolean).join(" · "))+
    '</p></header><nav class="game-center-tabs" aria-label="Match sections">'+Object.entries(labels).map(([key,label])=>
      '<button type="button" data-game-tab="'+key+'" class="'+(key===active?'active':'')+'" aria-pressed="'+(key===active)+'">'+label+'</button>').join("")+
    '</nav>'+Object.entries(panels).map(([key,html])=>'<div class="game-center-panel'+(key===active?' active':'')+'" data-game-panel="'+key+'">'+html+'</div>').join("")+'</article>';
}

function backButton() {
  return '<button type="button" class="back" id="back">&lsaquo; ' +
    (detail?.programParent ? 'Back to team' : detail?.collegeParent?.kind === "college-directory" ? 'Back to teams' :
      detail?.collegeParent?.game || detail?.gameParent ? 'Back to game' : detail?.returnTo?.endsWith("/leaders") ? 'Back to leaders' : 'Back to scores') + '</button>';
}

async function showDetail() {
  const d = detail; // keep a reference so we can tell if you moved on while loading
  if (d.loading) return;
  d.loading = true;
  const sport = SPORTS.find((s) => s.id === d.sportId);
  const key = d.sportId + ":" + d.id;
  updatedEl.textContent = "";

  // Only show the loading note the first time, so a background refresh doesn't flicker.
  if (view.getAttribute("data-detail") !== key) {
    view.innerHTML = backButton() + '<section class="card">' + gameCard(d.game, false) + "</section>" +
      '<div class="message">Loading box score&hellip;</div>';
    view.setAttribute("data-detail", key);
  }

  const results = await Promise.allSettled([d.summary ? null : getJson(sport.scores), getSummary(sport.espn, d.id)]);
  d.loading = false;
  if (detail !== d) return;

  // Use the freshest score and status we have for the header.
  if (results[0].status === "fulfilled" && results[0].value) {
    const games = (results[0].value.data && results[0].value.data.games) || [];
    const fresh = games.find((x) => x.id === d.id);
    if (fresh && !d.summary && d.game.state !== "in" && (d.returnTo !== "today" && d.returnTo !== "home")) d.game = fresh;
  }
  const standardHeader = '<section class="card">' + gameCard(d.game, false) + "</section>";

  if (results[1].status === "fulfilled") {
    const summary = results[1].value;
    const status = summary.header?.competitions?.[0]?.status?.type;
    if (["pre", "in", "post"].includes(status?.state)) {
      d.game = { ...d.game, state: status.state, detail: status.shortDetail || status.detail || d.game.detail };
    }
    d.summary = summary;
    paintGameDetail(d, sport);
  } else if (d.summary) {
    updatedEl.textContent = "Showing last available game update";
    paintGameDetail(d, sport);
  } else if (isFC(sport.id)) {
    view.innerHTML = backButton() + renderFCMatch({}, d.game, sport, d.controls || {}) +
      '<p class="fc-empty">Showing the saved score. Match details couldn’t be loaded.</p>';
  } else {
    view.innerHTML = backButton() + standardHeader +
      '<div class="message">Couldn\'t load the box score. It may not be available yet, or ESPN may be ' +
      "blocking requests from the browser. Try again in a minute.</div>";
  }
  view.setAttribute("data-detail", key);
}

function paintGameDetail(gameDetail, sport) {
  const focused = document.activeElement;
  const key = focused?.closest?.("[data-game-tab], [data-live-control]");
  const attr = key?.hasAttribute("data-game-tab") ? "data-game-tab" : "data-live-control";
  const value = key?.getAttribute(attr);
  const scroll = view.querySelector(".game-center-panel.active .live-box .scroll:last-child");
  const left = scroll?.scrollLeft;
  view.innerHTML = backButton() + renderGameCenter(gameDetail.summary, gameDetail.game, sport, gameDetail.controls);
  if (left) {
    const next = view.querySelector(".game-center-panel.active .live-box .scroll:last-child");
    if (next) next.scrollLeft = left;
  }
  if (value) [...view.querySelectorAll("[" + attr + "]")].find((el) => el.getAttribute(attr) === value)?.focus({preventScroll: true});
}

// ---- NFL team page ---------------------------------------------------------

async function coreGet(path) {
  const res = await fetch("https://sports.core.api.espn.com" + path, { cache: "no-store" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

function nflSeasonYear() {
  const now = new Date();
  return now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();
}

function teamLogo(team) {
  if (team.logo) return team.logo;
  const logos = team.logos || [];
  const normal = logos.find((x) => (x.rel || []).includes("default"));
  return (normal || logos[0] || {}).href || "";
}

function recordStat(team, name) {
  const total = (((team.record || {}).items || []).find((x) => x.type === "total") || {}).stats || [];
  const stat = total.find((x) => x.name === name);
  return stat && stat.value != null ? stat.value : null;
}

function flattenTeamStats(node, path, out) {
  if (!node || typeof node !== "object") return out;
  if (node.name && (node.displayValue != null || node.value != null)) {
    out.push({ name: node.name, label: node.displayName || node.label || node.name,
      value: node.displayValue != null ? node.displayValue : String(node.value), rawValue: node.value, path: path });
  }
  Object.keys(node).forEach((key) => {
    const value = node[key];
    if (value && typeof value === "object") flattenTeamStats(value, path + " " + key + " " + (node.name || ""), out);
  });
  return out;
}

function findTeamStat(stats, names, pathTest) {
  const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = names.map(normalize);
  const matches = (x) => wanted.includes(normalize(x.name)) || wanted.includes(normalize(x.label));
  let hit = stats.find((x) => matches(x) && (!pathTest || pathTest.test(x.path)));
  if (!hit) hit = stats.find(matches);
  if (!hit) hit = stats.find((x) => wanted.some((name) => name.length > 7 &&
    (normalize(x.name).includes(name) || name.includes(normalize(x.name)) || normalize(x.label).includes(name))));
  return hit ? hit.value : "Not available";
}

function findTeamNumber(stats, names, pathTest) {
  const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = names.map(normalize);
  const matches = (x) => wanted.includes(normalize(x.name)) || wanted.includes(normalize(x.label));
  let hit = stats.find((x) => matches(x) && (!pathTest || pathTest.test(x.path)));
  if (!hit) hit = stats.find(matches);
  if (!hit) return null;
  const number = Number(hit.rawValue != null ? hit.rawValue : String(hit.value).replace(/[%,$]/g, ""));
  return Number.isFinite(number) ? number : null;
}

function completedScheduleStats(schedule, teamId) {
  const total = { games: 0, pointsFor: 0, pointsAgainst: 0 };
  (schedule && schedule.events || []).forEach((event) => {
    const comp = (event.competitions || [])[0] || {};
    const state = ((comp.status || event.status || {}).type || {}).state;
    if (state !== "post" || /canceled|cancelled|postponed|no.contest/i.test((comp.status || event.status)?.type?.name || "")) return;
    const sides = comp.competitors || [];
    const mine = sides.find((x) => String(x.id || (x.team && x.team.id)) === String(teamId));
    const opp = sides.find((x) => x !== mine);
    const a = scoreValue(mine);
    const b = scoreValue(opp);
    if (!mine || !opp || !Number.isFinite(a) || !Number.isFinite(b)) return;
    total.games += 1;
    total.pointsFor += a;
    total.pointsAgainst += b;
  });
  return total;
}

function perGameFromStats(stats, perGameNames, totalNames, games, pathTest) {
  const direct = findTeamStat(stats, perGameNames, pathTest);
  if (direct !== "Not available") return direct;
  const total = findTeamNumber(stats, totalNames, pathTest);
  return total != null && games ? (total / games).toFixed(1) : "Not available";
}

function derivedPercent(stats, pctNames, madeNames, attemptNames, pathTest) {
  const direct = findTeamStat(stats, pctNames, pathTest);
  if (direct !== "Not available") return direct;
  const made = findTeamNumber(stats, madeNames, pathTest);
  const attempts = findTeamNumber(stats, attemptNames, pathTest);
  return made != null && attempts ? (made / attempts * 100).toFixed(1) + "%" : "Not available";
}

function statTile(label, value) {
  return '<div class="team-stat"><span>' + esc(label) + '</span><strong>' + esc(value == null ? "Not available" : value) + '</strong></div>';
}

function renderNFLStats(team, data, schedule) {
  const stats = flattenTeamStats(data || {}, "", []);
  const played = completedScheduleStats(schedule, team.id);
  const avgFor = recordStat(team, "avgPointsFor");
  const avgAgainst = recordStat(team, "avgPointsAgainst");
  const fmt = (x) => x == null ? null : Number(x).toFixed(1);
  const offense = [
    ["Points/game", fmt(avgFor) || (played.games ? (played.pointsFor / played.games).toFixed(1) : null) || findTeamStat(stats, ["pointsPerGame", "totalPointsPerGame"])],
    ["Pass yards/game", perGameFromStats(stats, ["passingYardsPerGame", "netPassingYardsPerGame"], ["passingYards", "netPassingYards"], played.games, /offen|team|pass/i)],
    ["Rush yards/game", perGameFromStats(stats, ["rushingYardsPerGame"], ["rushingYards", "totalRushingYards"], played.games, /offen|team|rush/i)],
    ["Touchdowns", findTeamStat(stats, ["totalTouchdowns", "offensiveTouchdowns"], /offen/i)],
    ["Points/drive", (() => {
      const published = findTeamStat(stats, ["pointsPerDrive", "offensivePointsPerDrive"]);
      if (published !== "Not available") return published;
      const drives = findTeamNumber(stats, ["totalDrives", "offensiveDrives", "drives"], /offen|team/i);
      return drives && played.games ? (played.pointsFor / drives).toFixed(2) : "Not available";
    })()],
    ["Sacks allowed", findTeamStat(stats, ["sacksAllowed", "timesSacked", "sacksTaken"], /pass|offen/i)]
  ];
  const defense = [
    ["Points allowed/game", fmt(avgAgainst) || (played.games ? (played.pointsAgainst / played.games).toFixed(1) : null) || findTeamStat(stats, ["pointsAllowedPerGame", "opponentPointsPerGame"])],
    ["Pass yards allowed/game", perGameFromStats(stats, ["passingYardsAllowedPerGame", "opponentPassingYardsPerGame"], ["passingYardsAllowed", "opponentPassingYards"], played.games, /defen|opponent/i)],
    ["Rush yards allowed/game", perGameFromStats(stats, ["rushingYardsAllowedPerGame", "opponentRushingYardsPerGame"], ["rushingYardsAllowed", "opponentRushingYards"], played.games, /defen|opponent/i)],
    ["Touchdowns allowed", findTeamStat(stats, ["touchdownsAllowed", "totalTouchdownsAllowed"])],
    ["Sacks", findTeamStat(stats, ["sacks", "totalSacks"], /defen/i)],
    ["Takeaways", findTeamStat(stats, ["takeaways", "totalTakeaways"]) ]
  ];
  return '<section class="card team-section"><h2>Team stats</h2><div class="team-stats-columns">' +
    '<div><h3>Offense</h3><div class="team-stat-grid">' + offense.map((x) => statTile(x[0], x[1])).join("") + '</div></div>' +
    '<div><h3>Defense</h3><div class="team-stat-grid">' + defense.map((x) => statTile(x[0], x[1])).join("") + '</div></div></div>' +
    '<p class="muted small">Missing averages are calculated from completed games or season totals when the required inputs are available.</p></section>';
}


function scoreValue(side) {
  const score = side && side.score;
  const raw = score && typeof score === "object" ? score.value ?? score.displayValue : score;
  return raw == null || String(raw).trim() === "" ? NaN : Number(raw);
}

function renderNBAStats(team, data, schedule) {
  const stats = flattenTeamStats(data || {}, "", []);
  const played = completedScheduleStats(schedule, team.id);
  const avgFor = recordStat(team, "avgPointsFor");
  const avgAgainst = recordStat(team, "avgPointsAgainst");
  const fmt = (x) => x == null ? null : Number(x).toFixed(1);
  const pick = (names, pathTest) => findTeamStat(stats, names, pathTest);
  const offense = [
    ["Points/game", fmt(avgFor) || (played.games ? (played.pointsFor / played.games).toFixed(1) : null) || pick(["avgPoints", "pointsPerGame", "averagePoints"])],
    ["Field goal %", derivedPercent(stats, ["fieldGoalPct", "fieldGoalPercentage", "avgFieldGoalPct"], ["fieldGoalsMade", "totalFieldGoalsMade"], ["fieldGoalsAttempted", "totalFieldGoalsAttempted"], /offen|team|general/i)],
    ["3-point %", derivedPercent(stats, ["threePointFieldGoalPct", "threePointPct", "threePointFieldGoalPercentage"], ["threePointFieldGoalsMade", "threePointersMade"], ["threePointFieldGoalsAttempted", "threePointersAttempted"], /offen|team|general/i)],
    ["Turnovers/game", perGameFromStats(stats, ["turnoversPerGame", "avgTurnovers"], ["turnovers", "totalTurnovers"], played.games, /offen|team|general/i)],
    ["Effective FG%", pick(["effectiveFieldGoalPct", "effectiveFieldGoalPercentage", "eFGPct"])],
    ["Free throw %", pick(["freeThrowPct", "freeThrowPercentage", "avgFreeThrowPct"], /offen|team|general/i)],
    ["Assists/game", perGameFromStats(stats, ["assistsPerGame", "avgAssists"], ["assists", "totalAssists"], played.games, /offen|team|general/i)],
    ["Off. rebounds/game", perGameFromStats(stats, ["offensiveReboundsPerGame", "avgOffensiveRebounds"], ["offensiveRebounds", "totalOffensiveRebounds"], played.games, /offen|team|general/i)],
    ["Assist/turnover ratio", pick(["assistTurnoverRatio", "assistToTurnoverRatio"])],
    ["Pace", pick(["pace", "possessionsPerGame", "estimatedPossessionsPerGame"])]
  ];
  const defense = [
    ["Opponent points/game", fmt(avgAgainst) || (played.games ? (played.pointsAgainst / played.games).toFixed(1) : null) || pick(["opponentPointsPerGame", "pointsAllowedPerGame", "avgPointsAgainst"])],
    ["Opponent FG%", derivedPercent(stats, ["opponentFieldGoalPct", "defensiveFieldGoalPct", "fieldGoalPctAgainst"], ["opponentFieldGoalsMade", "fieldGoalsMadeAgainst"], ["opponentFieldGoalsAttempted", "fieldGoalsAttemptedAgainst"], /defen|opponent/i)],
    ["Opponent 3-point %", derivedPercent(stats, ["opponentThreePointFieldGoalPct", "defensiveThreePointPct", "threePointPctAgainst"], ["opponentThreePointFieldGoalsMade", "threePointFieldGoalsMadeAgainst"], ["opponentThreePointFieldGoalsAttempted", "threePointFieldGoalsAttemptedAgainst"], /defen|opponent/i)],
    ["Steals/game", perGameFromStats(stats, ["stealsPerGame", "avgSteals"], ["steals", "totalSteals"], played.games, /defen|team|general/i)],
    ["Blocks/game", perGameFromStats(stats, ["blocksPerGame", "avgBlocks"], ["blocks", "totalBlocks"], played.games, /defen|team|general/i)],
    ["Def. rebounds/game", perGameFromStats(stats, ["defensiveReboundsPerGame", "avgDefensiveRebounds"], ["defensiveRebounds", "totalDefensiveRebounds"], played.games, /defen|team|general/i)],
    ["Turnovers forced/game", pick(["opponentTurnoversPerGame", "turnoversForcedPerGame", "avgTurnoversForced"])],
    ["Opponent eFG%", pick(["opponentEffectiveFieldGoalPct", "defensiveEffectiveFieldGoalPct"])],
    ["Personal fouls/game", pick(["foulsPerGame", "avgFouls", "personalFoulsPerGame"])],
    ["Point differential", played.games ? ((played.pointsFor - played.pointsAgainst) / played.games).toFixed(1) : pick(["pointDifferential", "avgPointDifferential", "averagePointDifferential"])]
  ];
  return '<section class="card team-section"><h2>Team stats</h2><p class="muted small">Season averages and efficiency indicators.</p><div class="team-stats-columns">' +
    '<div><h3>Offense</h3><div class="team-stat-grid">' + offense.map((x) => statTile(x[0], x[1])).join("") + '</div></div>' +
    '<div><h3>Defense</h3><div class="team-stat-grid">' + defense.map((x) => statTile(x[0], x[1])).join("") + '</div></div></div>' +
    '<p class="muted small">Missing averages and percentages are calculated from completed games or season totals when the required inputs are available.</p></section>';
}


function nbaPlayerStatSet(statsPayload) {
  const stats = flattenTeamStats(statsPayload || {}, "", []);
  const pick = (label, names) => [label, findTeamStat(stats, names)];
  return [
    pick("Games", ["gamesPlayed", "games"]), pick("Games started", ["gamesStarted", "starts"]),
    pick("Minutes/game", ["avgMinutes", "minutesPerGame", "averageMinutes"]),
    pick("Points/game", ["avgPoints", "pointsPerGame", "averagePoints"]),
    pick("Rebounds/game", ["avgRebounds", "reboundsPerGame", "averageRebounds"]),
    pick("Assists/game", ["avgAssists", "assistsPerGame", "averageAssists"]),
    pick("Field goal %", ["fieldGoalPct", "fieldGoalPercentage"]),
    pick("3-point %", ["threePointFieldGoalPct", "threePointPct", "threePointFieldGoalPercentage"]),
    pick("Free throw %", ["freeThrowPct", "freeThrowPercentage"]),
    pick("Steals/game", ["avgSteals", "stealsPerGame", "averageSteals"]),
    pick("Blocks/game", ["avgBlocks", "blocksPerGame", "averageBlocks"]),
    pick("Turnovers/game", ["avgTurnovers", "turnoversPerGame", "averageTurnovers"]),
    pick("Off. rebounds/game", ["avgOffensiveRebounds", "offensiveReboundsPerGame"]),
    pick("Def. rebounds/game", ["avgDefensiveRebounds", "defensiveReboundsPerGame"]),
    pick("Assist/turnover", ["assistTurnoverRatio", "assistToTurnoverRatio"]),
    pick("Double-doubles", ["doubleDouble", "doubleDoubles"])
  ].filter((item) => item[1] !== "Not available");
}

function renderNBAPlayerProfile(player, overview, statsPayload, team) {
  const source = (overview && (overview.athlete || overview.player)) || overview || {};
  const merged = Object.assign({}, player || {}, source || {});
  const name = merged.displayName || merged.fullName || merged.shortName || "NBA player";
  const position = nflPlayerPosition(merged) || nflPlayerPosition(player);
  const photo = nflPlayerImage(merged) || nflPlayerImage(player) ||
    (merged.id ? "https://a.espncdn.com/i/headshots/nba/players/full/" + encodeURIComponent(merged.id) + ".png" : "");
  const number = merged.jersey || merged.number || "";
  const height = merged.displayHeight || merged.heightDisplay || "";
  const weight = merged.displayWeight || (merged.weight ? merged.weight + " lbs" : "");
  const experience = merged.experience && (merged.experience.displayValue || (merged.experience.years != null ? merged.experience.years + " years" : ""));
  const college = merged.college && (merged.college.name || merged.college.displayName || merged.college);
  const birth = merged.dateOfBirth ? new Date(merged.dateOfBirth).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" }) : "";
  const details = [height, weight, experience, college, birth ? "Born " + birth : ""].filter(Boolean);
  const stats = nbaPlayerStatSet(statsPayload);
  const logo = teamLogo(team);
  const color = String(team.color || "263444").replace(/[^0-9a-f]/gi, "").slice(0, 6) || "263444";
  return backButton() + '<section class="nfl-player-hero nba-player-hero" style="--player-color:#' + esc(color) + '">' +
    '<div class="nfl-player-photo">' + (photo ? '<img src="' + esc(photo) + '" alt="' + esc(name) + '" onerror="this.style.display=\'none\'">' : '') +
    (number ? '<span>' + esc(number) + '</span>' : '') + '</div><div class="nfl-player-bio"><div class="eyebrow">NBA PLAYER</div><h2>' + esc(name) +
    '</h2><p>' + esc([team.displayName || team.name, position, number ? "#" + number : ""].filter(Boolean).join(" · ")) +
    '</p><small>' + esc(details.join(" · ")) + '</small></div>' +
    (logo ? '<img class="nfl-player-team-logo" src="' + esc(logo) + '" alt="">' : '') + '</section>' +
    '<section class="card team-section"><h2>Season stats</h2>' + (stats.length
      ? '<div class="nfl-player-stats nba-player-stats">' + stats.map((item) => statTile(item[0], item[1])).join("") + '</div>'
      : '<div class="muted">Season statistics are not available for this player yet.</div>') +
    '<p class="muted small">Current NBA regular-season averages and totals.</p></section>';
}

async function showNBAPlayer() {
  const d = detail;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading player profile&hellip;</div>';
  try {
    const cache = await getJson("data/nba_teams.json");
    const teams = cache && cache.data && cache.data.teams || {};
    let entry = teams[String(d.teamAbbr || "").toUpperCase()];
    if (!entry) {
      entry = Object.keys(teams).map((key) => teams[key]).find((candidate) =>
        !!rosterAthletes(candidate.roster || {})[String(d.playerId)]);
    }
    if (!entry || !entry.team) throw new Error("Team unavailable");
    const player = rosterAthletes(entry.roster || {})[String(d.playerId)] || { id: d.playerId };
    const base = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/" + encodeURIComponent(d.playerId);
    const results = await Promise.allSettled([
      fetch(base + "/overview", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      fetch(base + "/stats", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    ]);
    const overview = results[0].status === "fulfilled" ? results[0].value : {};
    const stats = results[1].status === "fulfilled" ? results[1].value : overview;
    if (detail !== d) return;
    view.innerHTML = renderNBAPlayerProfile(player, overview, stats, entry.team);
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message">Couldn\'t load this NBA player right now. Run the data workflow once, then refresh.</div>';
  }
}

function openNBAPlayer(playerId, teamAbbr) {
  const programParent = detail?.program?.sport === "nba" ? detail : null;
  detail = { sportId: "nba", kind: "nba-player", playerId: playerId, teamAbbr: teamAbbr, returnTo: current, programParent };
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

const TEAM_PROGRAM_TABS = {overview: "Overview", schedule: "Schedule", roster: "Roster", stats: "Stats"};

function isCollegeHoops(sport) { return sport === "cbb" || sport === "wcbb"; }

function collegeTeamId(team) {
  const id = String(team.id || team.teamId || "");
  if (/^\d+$/.test(id)) return id;
  return String(team.logo || "").match(/\/teamlogos\/ncaa\/(?:[^/]+\/)*(\d+)(?:_[a-z]+)?\.[a-z]+(?:\?|$)/i)?.[1] || "";
}

function canOpenTeamProfile(sport, team) {
  return (isCollegeHoops(sport) && !!collegeTeamId(team)) || (["nfl", "nba", "cbb", "wcbb"].includes(sport) && !!team.abbr);
}

function teamProfileAttrs(sport, team) {
  return 'data-team="' + esc(team.abbr || "") + '" data-team-sport="' + esc(sport) + '"' +
    (isCollegeHoops(sport) ? ' data-college-id="' + esc(collegeTeamId(team)) + '" data-college-name="' +
      esc(team.name || team.displayName || "") + '" data-college-logo="' + esc(team.logo || "") + '"' : "");
}

const collegeCatalogRequests = new Map();
const collegeProfileRequests = new Map();

function collegeCatalog(sport) {
  const old = collegeCatalogRequests.get(sport);
  if (old && Date.now() < old.until) return old.promise;
  const entry = {until: Date.now() + 15 * 60000};
  entry.promise = getJson("data/" + sport + "_teams.json").then((result) =>
    Array.isArray(result?.data?.teams) ? result.data.teams : []).catch(() => { entry.until = Date.now() + 60000; return []; });
  collegeCatalogRequests.set(sport, entry);
  return entry.promise;
}

function collegeTeamsFromScores(scores) {
  return (scores?.data?.games || []).flatMap((game) => [game.away, game.home]).filter(Boolean);
}

function collegeDirectoryEntries(catalog, scores, rankings) {
  const teams = new Map();
  const byAbbr = new Map();
  const withId = [...catalog, ...collegeTeamsFromScores(scores)];
  for (const team of withId) {
    const id = collegeTeamId(team);
    if (!id) continue;
    const first = teams.get(id);
    teams.set(id, first ? {...team, ...first, record: team.record || first.record} : {...team, id});
    const key = String(team.abbr || "").toUpperCase();
    if (key) {
      const ids = byAbbr.get(key) || new Set();
      ids.add(id);
      byAbbr.set(key, ids);
    }
  }
  for (const team of rankings?.data?.teams || []) {
    const ids = byAbbr.get(String(team.abbr || "").toUpperCase());
    const id = collegeTeamId(team) || (ids?.size === 1 ? [...ids][0] : "");
    if (id) teams.set(id, {...team, ...teams.get(id), id, rank: team.rank});
    // Keep the poll link available on the scores page, but don't add an
    // unresolved school to the directory's navigable results.
  }
  return [...teams.values()].filter((team) => team.name).sort((a, b) => a.name.localeCompare(b.name));
}

function collegeDirectoryList(d) {
  const query = d.query.trim().toLowerCase();
  const matching = d.teams.filter((team) => [team.name, team.shortName, team.abbr].some((value) =>
    String(value || "").toLowerCase().includes(query)));
  const limit = d.limit || 48;
  return '<p class="muted" role="status">' + matching.length + (matching.length === 1 ? ' team' : ' teams') +
    (matching.length > limit ? ' · showing ' + limit : '') + '</p><div class="college-team-list">' +
    matching.slice(0, limit).map((team) => '<button type="button" ' + teamProfileAttrs(d.sportId, team) + '>' +
      crestMark(editionCrests(d.sportId, team), team.abbr) + '<span><strong>' + esc(team.name) + '</strong>' +
      (Number(team.rank) > 0 ? '<small>Ranked #' + esc(team.rank) + '</small>' : '') +
      '</span><span aria-hidden="true">→</span></button>').join("") + '</div>' +
    (!matching.length ? '<p class="muted">No teams match that search.</p>' : '') +
    (matching.length > limit ? '<button type="button" class="edition-text-button" data-more-college-teams>Show more teams</button>' : '');
}

async function showCollegeDirectory(d) {
  if (!d.teams) {
    view.innerHTML = backButton() + '<div class="message">Loading college teams…</div>';
    const sport = SPORTS.find((s) => s.id === d.sportId);
    const [catalog, scores, rankings] = await Promise.all([
      collegeCatalog(d.sportId),
      loaded[d.sportId]?.scores || getJson(sport.scores).catch(() => null),
      loaded[d.sportId]?.extra || getJson(sport.extra).catch(() => null)
    ]);
    if (detail !== d) return;
    d.teams = collegeDirectoryEntries(catalog, scores, rankings);
    d.full = catalog.length > 0;
  }
  view.innerHTML = backButton() + '<section class="college-directory program-card"><span class="program-kicker">Campus Hoops</span><h2>' +
    (d.sportId === "wcbb" ? "Women’s" : "Men’s") + ' College Basketball Teams</h2>' +
    '<p class="muted">' + (d.full ? 'Find a Division I team.' :
      'Showing teams from the available scores and rankings. Run the Update sports data workflow to load the full directory.') +
    '</p><label for="college-team-search">Search by school, nickname, or abbreviation</label>' +
    '<input id="college-team-search" type="search" value="' + esc(d.query) + '" autocomplete="off">' +
    '<div id="college-team-results">' + collegeDirectoryList(d) + '</div></section>';
}

function openCollegeDirectory(sportId) {
  detail = {kind: "college-directory", sportId, returnTo: current, query: ""};
  history.pushState({detail: true}, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function openCollegeTeam(sportId, seed) {
  const parent = detail?.sportId === sportId && (detail.game || detail.kind === "college-directory") ? detail : null;
  detail = {kind:"college-team", sportId, seed, returnTo:current, collegeParent: parent};
  current = sportId;
  history.pushState({detail: true}, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function collegeTeamProfile(sport, id) {
  const key = sport.id + ":" + id;
  const old = collegeProfileRequests.get(key);
  if (old && Date.now() < old.until) return old.promise;
  const entry = {until: Date.now() + 5 * 60000};
  const base = "/apis/site/v2/sports/" + sport.espn + "/teams/" + encodeURIComponent(id);
  entry.promise = Promise.all(["schedule", "roster"].map((endpoint) => espnGet(base + "/" + endpoint,
    {signal: AbortSignal.timeout(9000)}).catch(() => null))).then(([schedule, roster]) => {
      if (!schedule || !roster) entry.until = Date.now() + 15000;
      return {schedule, roster};
    });
  collegeProfileRequests.set(key, entry);
  return entry.promise;
}

function collegeScoreFallback(scores, identity) {
  const events = (scores?.data?.games || []).filter((game) => [game.away, game.home].some((side) => {
    const id = side && collegeTeamId(side);
    return id ? id === identity.id : !!side?.abbr && side.abbr === identity.abbr;
  })).map((game) => ({
    id: game.id, date: game.date,
    competitions: [{status: {type:{state: game.state, shortDetail: game.detail}},
      competitors: ["away", "home"].map((homeAway) => {
        const side = game[homeAway] || {};
        return {homeAway, winner: side.winner, score: side.score,
          team: {id: collegeTeamId(side) || (side.abbr === identity.abbr ? identity.id : ""), displayName: side.name,
            abbreviation: side.abbr, logo: side.logo}};
      })}]
  }));
    return {events, partial: true};
}

async function showCollegeTeam(d, force = false) {
  if (d.data && !force) {
    const {team, schedule, roster} = d.data;
    paintTeamProgram(d, team.abbreviation, team, schedule, null, {}, roster);
    return;
  }
  const sport = SPORTS.find((s) => s.id === d.sportId);
  if (force) collegeProfileRequests.delete(sport.id + ":" + (d.data?.team.id || collegeTeamId(d.seed)));
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message" role="status">Loading campus program…</div>';
  const seedId = collegeTeamId(d.seed);
  const pending = seedId ? collegeTeamProfile(sport, seedId) : null;
  const [catalog, scores, rankings] = await Promise.all([
    collegeCatalog(sport.id),
    loaded[sport.id]?.scores || getJson(sport.scores).catch(() => null),
    loaded[sport.id]?.extra || getJson(sport.extra).catch(() => null)
  ]);
  if (detail !== d) return;
  const teams = collegeDirectoryEntries(catalog, scores, rankings);
  const matches = teams.filter((team) => team.abbr && team.abbr.toUpperCase() === String(d.seed.abbr || "").toUpperCase() && collegeTeamId(team));
  const entry = seedId ? teams.find((team) => collegeTeamId(team) === seedId) :
    matches.find((team) => team.name.toLowerCase() === String(d.seed.name || "").toLowerCase()) ||
    (matches.length === 1 ? matches[0] : null);
  const id = seedId || collegeTeamId(entry || {});
  if (!id) {
    view.innerHTML = backButton() + '<div class="message">This school could not be matched to the team feed. Try its score card or run the Update sports data workflow for the team directory.</div>';
    return;
  }
  const {schedule, roster} = await (pending || collegeTeamProfile(sport, id));
  if (detail !== d) return;
  const meta = schedule?.team || roster?.team || {};
  const identity = {...d.seed, ...entry, id};
  const team = {...meta, id,
    abbreviation: meta.abbreviation || identity.abbr || "",
    displayName: meta.displayName || identity.name || "College Basketball",
    color: meta.color || identity.color,
    alternateColor: meta.alternateColor || identity.alternateColor,
    logo: teamLogo(meta) || identity.logo || "https://a.espncdn.com/i/teamlogos/ncaa/500/" + id + ".png",
    standingSummary: meta.standingSummary || "",
    recordSummary: meta.recordSummary || meta.record?.items?.[0]?.summary || identity.record || "",
    rank: entry?.rank};
  d.data = {team, schedule: Array.isArray(schedule?.events) ? schedule : collegeScoreFallback(scores, identity),
    roster: roster || {}};
  d.rosterUnavailable = !Object.keys(rosterAthletes(d.data.roster)).length;
  paintTeamProgram(d, team.abbreviation, team, d.data.schedule, null, {}, d.data.roster);
}

function teamProgramGames(schedule, teamId) {
  return (schedule.events || []).flatMap((event) => {
    const comp = event.competitions?.[0] || {};
    const sides = comp.competitors || [];
    const mine = sides.find((side) => String(side.team?.id || side.id) === String(teamId));
    const other = sides.find((side) => side !== mine);
    if (!mine || !other?.team) return [];
    const status = comp.status?.type || event.status?.type || {};
    const date = event.date || comp.date || "";
    const state = status.state || "pre";
    const readScore = (side) => {
      const raw = side.score?.displayValue ?? side.score?.value ?? side.score;
      return raw == null || String(raw).trim() === "" ? NaN : Number(raw);
    };
    const a = readScore(mine), b = readScore(other);
    const unavailable = /postpon|cancel|suspend|abandon/i.test([status.name, status.description, status.shortDetail].join(" "));
    const hasResult = state === "post" && !unavailable &&
      Number.isFinite(a) && Number.isFinite(b);
    const outcome = hasResult ? (a === b ? "T" : a > b ? "W" : "L") : "";
    const normalize = (side) => ({
      id: String(side.team?.id || side.id || ""), name: side.team?.displayName || side.team?.name || "Team",
      abbr: side.team?.abbreviation || "", logo: teamLogo(side.team || {}),
      score: state !== "pre" && Number.isFinite(readScore(side)) ? String(readScore(side)) : "",
      winner: !!side.winner, record: (side.records || side.record || [])[0]?.summary || ""
    });
    return [{ id: String(event.id || comp.id || ""), date, time: Date.parse(date), state, outcome,
      venue: comp.venue?.fullName || "", neutral: !!comp.neutralSite,
      detail: status.shortDetail || status.detail || "", unavailable,
      timeValid: event.timeValid !== false && comp.timeValid !== false,
      week: event.week?.number, weekLabel: event.week?.text || "", seasonType: String(event.seasonType?.id || event.seasonType?.type || ""),
      awayGame: mine.homeAway === "away",
      opponent: normalize(other), scoreline: hasResult ? a + "–" + b : "",
      away: normalize(sides.find((side) => side.homeAway === "away") || other),
      home: normalize(sides.find((side) => side.homeAway === "home") || mine) }];
  }).sort((a, b) => (Number.isFinite(a.time) ? a.time : Infinity) - (Number.isFinite(b.time) ? b.time : Infinity));
}

function teamProgramDate(game, includeTime = false) {
  if (!Number.isFinite(game.time)) return "Date TBD";
  const opts = {weekday: "short", month: "short", day: "numeric"};
  if (!game.timeValid) {
    // The provider sends midnight UTC for date-only fixtures.
    return new Date(game.time).toLocaleDateString([], {...opts, timeZone: "UTC"}) + (includeTime ? " · Time TBD" : "");
  }
  if (includeTime) Object.assign(opts, {hour: "numeric", minute: "2-digit", timeZoneName: "short"});
  return new Date(game.time).toLocaleString([], opts);
}

function teamProgramDepth(sport, depth, roster) {
  const players = rosterAthletes(roster);
  const college = isCollegeHoops(sport);
  const basketball = sport === "nba" || college;
  const groups = basketball ? {rotation: {}} : {offense: {}, defense: {}, special: {}};
  const unitFor = (position) => /^(PK|K|P|H|PR|KR|LS)$/.test(position) ? "special" :
    /^(QB|RB|FB|HB|WR|TE|OL|LT|LG|C|RG|RT|OT|OG|T|G)$/.test(position) ? "offense" : "defense";
  const add = (group, position, label, player, id, rank) => {
    const name = player?.displayName || player?.fullName || player?.shortName;
    if (!name || !position) return;
    const row = groups[group][position] ||= { label, players: [] };
    if (!row.players.some((x) => id ? x.id === id : x.name === name)) {
      row.players.push({id, name, rank, jersey: player.jersey, image: nflPlayerImage(player),
        year: player.experience?.displayValue || player.experience?.abbreviation || ""});
    }
  };
  [depth, ...(depth.items || [])].forEach((chart) => {
    Object.entries(chart.positions || {}).forEach(([key, position]) => {
      const pos = String(position.position?.abbreviation || position.abbreviation || key).toUpperCase();
      if (!/^[A-Z0-9-]{1,8}$/.test(pos)) return;
      const unit = basketball ? "rotation" : unitFor(pos);
      const label = position.position?.displayName || position.position?.name || pos;
      (position.athletes || position.items || []).forEach((slot, i) => {
        const ref = slot.athlete || slot.player || slot;
        const id = athleteId(ref);
        add(unit, pos, label, players[id] || ref, id, Number(slot.rank || slot.order || i + 1));
      });
    });
  });
  const published = Object.fromEntries(Object.entries(groups).map(([key, rows]) => [key, !!Object.keys(rows).length]));
  Object.entries(players).forEach(([id, player]) => {
    const raw = nflPlayerPosition(player).toUpperCase();
    const pos = college ? /^(?:[PS]?G|(?:POINT |SHOOTING )?GUARD)$/.test(raw) ? "G" :
      /^(?:[SP]?F|(?:SMALL |POWER )?FORWARD)$/.test(raw) ? "F" : /^(?:C|CENTER)$/.test(raw) ? "C" :
      raw.replace(/[^A-Z]/g, "") === "GF" ? "G-F" : raw.replace(/[^A-Z]/g, "") === "FC" ? "F-C" : "OTHER" : raw;
    if (!/^[A-Z0-9-]{1,8}$/.test(pos)) return;
    const group = basketball ? "rotation" : unitFor(pos);
    const labels = {G:"Guards", F:"Forwards", C:"Centers", "G-F":"Guard / Forward", "F-C":"Forward / Center", OTHER:"Other positions"};
    if (!published[group]) add(group, pos, (college ? labels[pos] : player.position?.displayName || player.position?.name) || pos, player, id, 99);
  });
  return Object.fromEntries(Object.entries(groups).filter(([, positions]) => Object.keys(positions).length)
    .map(([key, positions]) => [key, {published: published[key], positions}]));
}

function teamProgramPlayerLink(player, sport, abbr, text, className = "program-action") {
  return player.id ? '<button type="button" class="' + className + '" data-' + sport + '-player="' + esc(player.id) +
    '" data-player-team="' + esc(abbr) + '">' + text + '</button>' : '<span>' + text + '</span>';
}

const FILM_UNITS = {offense: "Offense", defense: "Defense", special: "Special teams", rotation: "Rotation"};
const FILM_POSITIONS = {
  rotation: {PG:[50,82], SG:[82,60], SF:[18,60], PF:[28,31], C:[62,35]},
  offense: {QB:[50,64], RB:[50,84], FB:[67,75], HB:[50,84], WR:[13,47], TE:[84,47],
    LT:[27,34], LG:[38,34], C:[50,34], RG:[62,34], RT:[73,34]},
  defense: {LDE:[19,68], LE:[19,68], LDT:[39,68], DT:[39,68], NT:[50,68], RDT:[61,68],
    RDE:[81,68], RE:[81,68], DE:[81,68], LOLB:[20,45], WLB:[20,45], LLB:[20,45],
    LILB:[38,45], MLB:[50,48], ILB:[50,48], RILB:[62,45], ROLB:[81,45], SLB:[81,45], RLB:[81,45],
    LCB:[12,24], CB:[12,24], RCB:[88,24], NB:[68,27], FS:[38,13], SS:[62,13], S:[50,13]},
  special: {PK:[34,58], K:[34,58], P:[66,58], H:[51,73], PR:[25,26], KR:[75,26], LS:[50,39]}
};

function renderTeamFilm(program, controls) {
  const {sport, abbr, units} = program;
  const college = isCollegeHoops(sport);
  const keys = Object.keys(units);
  const key = keys.includes(controls.unit) ? controls.unit : keys[0];
  if (!key) return '<section class="program-card"><h3>' + (college ? 'Roster Court' : 'Film Room') +
    '</h3><p class="muted">Roster data isn’t available yet.</p></section>';
  const {positions, published} = units[key];
  const map = college ? {G:[50,77], F:[21,44], C:[50,26], "G-F":[79,55], "F-C":[75,25]} : FILM_POSITIONS[key];
  const codes = Object.keys(positions).sort((a, b) => {
    const order = Object.keys(map);
    return (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99);
  });
  const selected = codes.includes(controls.position) ? controls.position : codes[0];
  const position = positions[selected];
  const players = position.players.slice().sort((a, b) => a.rank - b.rank);
  const featured = players[0];
  const picker = (code, point) => '<button type="button" data-program-position="' + esc(code) + '" aria-label="' +
    esc(positions[code].label) + '" aria-pressed="' + (code === selected) + '"' +
    (point ? ' style="--x:' + point[0] + '%;--y:' + point[1] + '%"' : '') + '>' + esc(code) + '</button>';
  const occupied = new Set();
  const markers = codes.filter((code) => {
    if (!map[code] || occupied.has(String(map[code]))) return false;
    occupied.add(String(map[code]));
    return true;
  });
  const lines = sport !== "nfl"
    ? '<path d="M10 12H490V348H10Z M174 12V163H326V12 M174 163A76 60 0 0 0 326 163 M43 12V55C43 255 457 255 457 55V12 M219 32H281"/><circle cx="250" cy="49" r="12"/>'
    : '<path d="M12 12H488V348H12Z M12 64H488 M12 122H488 M12 180H488 M12 238H488 M12 296H488 M173 24V335 M327 24V335"/>';
  return '<section class="program-card program-film"><h3>' + (college ? 'Roster Court' : 'Film Room') + '</h3><p class="muted">' +
    (college ? 'Pick a position group to see the roster. Court spots are for browsing, not a starting lineup.' :
      'Tap a position to explore the ' + (published ? 'published depth chart. This isn’t a confirmed game-day lineup.' : 'roster. Published depth order is unavailable.')) +
    '</p>' + (keys.length > 1 ? '<div class="program-controls" role="group" aria-label="Unit">' + keys.map((unit) =>
      '<button type="button" data-program-unit="' + unit + '" aria-pressed="' + (unit === key) + '">' + FILM_UNITS[unit] + '</button>').join("") + '</div>' : '') +
    '<div class="program-film-grid"><div class="program-surface ' + (college ? 'nba' : sport) + '" role="group" aria-label="Position diagram">' +
    '<svg viewBox="0 0 500 360" preserveAspectRatio="none" aria-hidden="true">' + lines + '</svg>' +
    markers.map((code) => picker(code, map[code])).join("") + '</div>' +
    '<div class="program-scout" aria-live="polite"><span class="program-kicker">' + esc(selected) + ' · ' + esc(position.label) + '</span>' +
    (college ? '<ul class="program-college-roster">' + players.slice().sort((a,b) => a.name.localeCompare(b.name)).map((player) =>
      '<li>' + (player.image ? '<img src="' + esc(player.image) + '" alt="" loading="lazy">' : '') +
      '<span><strong>' + esc(player.name) + '</strong><small>' + esc([player.jersey != null && player.jersey !== "" ? '#' + player.jersey : '', player.year].filter(Boolean).join(' · ')) +
      '</small></span></li>').join("") + '</ul>' :
    (featured.image ? '<img alt="" loading="lazy" src="' + esc(featured.image) + '">' : '') +
    '<h4>' + esc(featured.name) + '</h4>' + (featured.jersey != null ? '<p>#' + esc(featured.jersey) + '</p>' : '') +
    (featured.id ? teamProgramPlayerLink(featured, sport, abbr, 'View player <span aria-hidden="true">→</span>') : '') +
    '<h5>Position depth</h5><ol>' + players.map((player) => '<li>' + teamProgramPlayerLink(player, sport, abbr, esc(player.name), sport + '-player-link') +
      (player.jersey != null ? '<small>#' + esc(player.jersey) + '</small>' : '') + '</li>').join("") + '</ol>') + '</div></div>' +
    '<div class="program-controls program-position-list" role="group" aria-label="All positions">' +
    codes.map((code) => picker(code)).join("") + '</div></section>';
}

function renderTeamProgramOverview(program) {
  const {sport, abbr, games, logo, units, leaders} = program;
  const live = games.find((game) => game.state === "in" && !game.unavailable);
  const now = Date.now();
  const next = live || games.find((game) => game.state === "pre" && !game.unavailable && Number.isFinite(game.time) &&
    (game.timeValid ? game.time >= now : game.date.slice(0,10) >= new Date(now - new Date(now).getTimezoneOffset() * 60000).toISOString().slice(0,10)));
  const recent = games.filter((game) => game.outcome).slice(-5).reverse();
  const picks = [], seen = new Set();
  const add = (player, label) => {
    const id = player?.id;
    if (!id || seen.has(id) || picks.length >= 3) return;
    seen.add(id);
    picks.push({player, label});
  };
  if (sport === "nfl") [["Passing", /passing.*yard/i], ["Rushing", /rushing.*yard/i], ["Receiving", /receiving.*yard/i]].forEach(([label, pattern]) => {
    const athlete = nflTeamPlayerLeader({leaders}, pattern)?.athlete;
    const id = athlete && athleteId(athlete);
    const name = athlete?.displayName || athlete?.fullName || athlete?.shortName;
    if (id && name) add({id, name, image: nflPlayerImage(athlete)}, label);
  });
  const highlights = sport === "nfl" ? ["QB", "RB", "WR", "TE"] : ["PG", "SG", "SF", "PF", "C"];
  const positions = (units.offense || units.rotation)?.positions || {};
  highlights.forEach((key) => add(positions[key]?.players.slice().sort((a,b) => a.rank - b.rank)[0], key));
  Object.values(positions).forEach((position) => add(position.players[0], position.label));
  const crest = (src) => src ? '<img src="' + esc(src) + '" alt="">' : '';
  const college = isCollegeHoops(sport);
  return '<div class="program-overview"><section class="program-ticket"><div class="program-kicker">' +
    (live ? 'In progress' : college ? 'Next tipoff' : 'Next game') + '</div>' + (next ? '<div class="program-matchup">' + crest(logo) +
      '<h3>' + (next.neutral ? 'vs ' : next.awayGame ? 'at ' : 'vs ') + esc(next.opponent.name) + '</h3>' + crest(next.opponent.logo) + '</div>' +
      '<p>' + esc([live ? next.detail : teamProgramDate(next, true), next.venue].filter(Boolean).join(' · ')) + '</p>' +
      (next.id ? '<button class="program-action" type="button" data-program-game="' + esc(next.id) + '">Game Center <span aria-hidden="true">→</span></button>' : '') :
      '<h3>No game scheduled</h3><p>Check the schedule for updates.</p>') + '</section>' +
    '<section class="program-card"><h3>Last five</h3><p class="muted">' + (recent.length ? 'Most recent first' : 'No completed games yet.') + '</p>' +
    '<div class="program-results">' + recent.map((game) => {
      const content = '<b class="program-outcome" data-result="' + game.outcome + '">' + game.outcome + '</b><strong>' +
        esc(game.opponent.abbr || game.opponent.name) + '</strong><small>' + esc(game.scoreline) + '</small>';
      const label = esc((game.outcome === "W" ? "Win" : game.outcome === "L" ? "Loss" : "Tie") + " against " + game.opponent.name + ", " + game.scoreline);
      return game.id ? '<button type="button" data-program-game="' + esc(game.id) + '" aria-label="' + label + '">' + content + '</button>' : '<span>' + content + '</span>';
    }).join("") + '</div></section></div>' +
    (college ? '<section class="program-card program-campus-note"><div><span class="program-kicker">The student section</span><h3>Meet the roster</h3><p class="muted">Explore the team by position on the Roster Court.</p></div>' +
      '<button class="program-action" type="button" data-program-tab="roster">Open Roster Court <span aria-hidden="true">→</span></button></section>' :
    picks.length ? '<section class="program-card program-players"><h3>Players to know</h3><div>' + picks.map(({player,label}) =>
      teamProgramPlayerLink(player, sport, abbr, (player.image ? '<img alt="" loading="lazy" src="' + esc(player.image) + '">' :
        '<span class="program-jersey" aria-hidden="true">' + esc(player.jersey != null ? '#' + player.jersey : label) + '</span>') +
        '<span><strong>' + esc(player.name) + '</strong><small>' + esc(label) + '</small></span><span aria-hidden="true">↗</span>', "program-player-card")).join("") +
      '</div></section>' : '');
}

function renderTeamProgramSchedule(program) {
  const {sport, games, schedule} = program;
  if (!games.length) return '<section class="program-card"><h3>Season schedule</h3><p class="muted">Schedule unavailable.</p></section>';
  const row = (game) => {
    const link = game.id && !game.unavailable;
    const tag = link ? 'button' : 'div';
    return '<' + tag + ' class="program-schedule-row"' + (link ? ' type="button" data-program-game="' + esc(game.id) + '"' : '') +
      '><span><strong>' + esc(sport === "nfl" ? game.weekLabel || teamProgramDate(game) : teamProgramDate(game)) + '</strong>' +
      (sport === "nfl" && game.weekLabel ? '<small>' + esc(teamProgramDate(game)) + '</small>' : '') + '</span><span>' +
      (game.opponent.logo ? '<img src="' + esc(game.opponent.logo) + '" loading="lazy" alt="">' : '') +
      esc((game.awayGame && !game.neutral ? "at " : "vs ") + game.opponent.name) + '</span><b>' +
      esc(game.outcome ? game.outcome + " " + game.scoreline : game.state === "pre" && !game.unavailable ?
        game.timeValid && Number.isFinite(game.time) ? new Date(game.time).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) : "TBD" :
        game.detail || (game.state === "post" ? "Final" : "In progress")) + '</b></' + tag + '>';
  };
  let content = "";
  if (sport === "nfl") {
    const regularWeeks = new Set(games.filter((game) => !game.seasonType || game.seasonType === "2").map((game) => Number(game.week)));
    const missing = Array.from({length:18}, (_, i) => i + 1).filter((week) => !regularWeeks.has(week));
    const suppliedBye = Number(schedule.byeWeek);
    const bye = missing.length === 1 ? missing[0] : suppliedBye;
    const after = bye >= 1 && bye <= 18 && !regularWeeks.has(bye) ?
      games.findIndex((game) => (!game.seasonType || game.seasonType === "2") && Number(game.week) > bye) : -1;
    content = games.map((game, i) => (i === after ? '<div class="program-schedule-row program-bye"><strong>Week ' + bye +
      '</strong><span>Bye week</span></div>' : '') + row(game)).join("");
  } else {
    const months = new Map();
    const monthOf = (time) => new Date(time).getFullYear() + '-' + new Date(time).getMonth();
    games.forEach((game) => {
      const key = Number.isFinite(game.time) ? monthOf(game.time) : "tbd";
      if (!months.has(key)) months.set(key, {label: key === "tbd" ? "Date TBD" :
        new Date(game.time).toLocaleDateString([], {month:"long", year:"numeric"}), games: []});
      months.get(key).games.push(game);
    });
    const next = games.find((game) => game.state !== "post" && game.time >= Date.now() && !game.unavailable);
    const active = months.has(monthOf(Date.now())) ? monthOf(Date.now()) : next ? monthOf(next.time) : [...months.keys()].at(-1);
    content = [...months].map(([key, month]) => '<details class="schedule-month"' + (key === active ? ' open' : '') +
      '><summary>' + esc(month.label) + ' <span>' + month.games.length + ' games</span></summary>' +
      month.games.map(row).join("") + '</details>').join("");
  }
  return '<section class="program-card program-schedule"><h3>Season schedule</h3>' + content + '</section>';
}

function renderCollegeProgramStats(program) {
  const games = program.games.filter((game) => game.outcome && Number.isFinite(game.time) && (!game.seasonType || game.seasonType !== "1"));
  if (program.schedule.partial || !games.length) return '<section class="program-card"><h3>Season snapshot</h3><p class="muted">Full-season totals need a completed game and a published season schedule.</p></section>';
  const stats = (items) => items.reduce((out, game) => {
    if (game.outcome === "W") out.w++;
    else if (game.outcome === "L") out.l++;
    else out.t++;
    const mine = game[game.awayGame ? "away" : "home"];
    out.points += Number(mine.score);
    out.allowed += Number(game.opponent.score);
    return out;
  }, {w:0, l:0, t:0, points:0, allowed:0});
  const all = stats(games);
  const split = (items) => {
    const {w,l,t} = stats(items);
    return items.length ? w + "–" + l + (t ? "–" + t : "") : "—";
  };
  const tiles = [["Points per game", (all.points / games.length).toFixed(1)],
    ["Points allowed per game", (all.allowed / games.length).toFixed(1)],
    ["Home record", split(games.filter((g) => !g.awayGame && !g.neutral))],
    ["Away record", split(games.filter((g) => g.awayGame && !g.neutral))],
    ["Neutral-site record", split(games.filter((g) => g.neutral))]];
  return '<section class="program-card"><h3>Season snapshot</h3><p class="muted">From ' + games.length +
    ' completed games in the published schedule.</p><dl class="college-stat-grid">' +
    tiles.map(([label,value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>').join("") + '</dl></section>';
}

function paintTeamProgramPanel(d) {
  const panel = view.querySelector("#team-program-panel");
  if (!panel || !d.program) return;
  const program = d.program;
  const tab = d.programControls.tab;
  panel.innerHTML = tab === "roster" ? renderTeamFilm(program, d.programControls) :
    tab === "schedule" ? renderTeamProgramSchedule(program) :
    tab === "stats" ? (isCollegeHoops(program.sport) ? renderCollegeProgramStats(program) :
      (program.sport === "nfl" ? renderNFLStats : renderNBAStats)(program.team, program.stats, program.schedule)) :
    renderTeamProgramOverview(program);
}

function paintTeamProgram(d, abbr, team, schedule, stats, depth, roster, leaders) {
  if (detail !== d) return;
  const sport = d.sportId, logo = teamLogo(team), name = team.displayName || abbr;
  const college = isCollegeHoops(sport);
  const color = (raw, fallback) => /^[0-9a-f]{6}$/i.test(String(raw || "")) ? '#' + raw : fallback;
  const record = team.recordSummary || team.record?.items?.[0]?.summary;
  const games = teamProgramGames(schedule || {}, team.id);
  const homeVenue = games.find((game) => !game.awayGame && !game.neutral && game.venue)?.venue;
  d.program = {sport, abbr, team, logo, games, schedule: schedule || {}, stats, leaders: leaders || {},
    units: teamProgramDepth(sport, depth || {}, roster || {})};
  const controls = d.programControls ||= {tab: "overview"};
  view.innerHTML = backButton() + '<article class="team-program' + (college ? ' college-program' : '') + '" style="--club:' + color(team.color, '#69263d') +
    ';--club-trim:' + color(team.alternateColor, '#e9ba82') + '"><header class="program-cover ' + sport + '">' +
    (logo ? '<img class="program-watermark" src="' + esc(logo) + '" alt="">' : '') +
    '<div class="program-cover-copy"><span class="program-kicker">' + (college ? (sport === 'wcbb' ? 'WOMEN’S' : 'MEN’S') + ' COLLEGE BASKETBALL · CAMPUS HOOPS' :
      esc(sport.toUpperCase()) + ' · THE TEAM PROGRAM') + '</span>' +
    '<h2>' + esc(name) + '</h2><p>' + esc([Number(team.rank) > 0 ? '#' + team.rank + ' ranked' : '', record, team.standingSummary, homeVenue].filter(Boolean).join(' · ')) + '</p>' +
    favoriteButton(sport, {abbr, name, logo, id:team.id}, "program-follow") + '</div></header>' +
    '<div class="program-nav" role="group" aria-label="Team profile sections">' + Object.entries(TEAM_PROGRAM_TABS).map(([key, label]) =>
      '<button type="button" data-program-tab="' + key + '" aria-controls="team-program-panel" aria-pressed="' +
      (key === controls.tab) + '">' + label + '</button>').join("") + '</div>' +
    (college && (schedule?.partial || d.rosterUnavailable) ? '<div class="program-college-note"><span>' +
      esc([schedule?.partial ? 'Only recent scoreboard games are available.' : '', d.rosterUnavailable ? 'Roster couldn’t be loaded.' : ''].filter(Boolean).join(' ')) +
      '</span><button class="edition-text-button" type="button" data-college-retry>Try again</button></div>' : '') +
    '<div id="team-program-panel"></div></article>';
  paintTeamProgramPanel(d);
}

function paintNBATeam(d, abbr, team, schedule, stats, depth, roster) {
  paintTeamProgram(d, abbr, team, schedule, stats, depth, roster);
}

async function showNBATeam() {
  const d = detail;
  const abbr = d.teamAbbr;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading team page&hellip;</div>';
  try {
    const cache = await getJson("data/nba_teams.json");
    const entry = cache && cache.data && cache.data.teams && cache.data.teams[String(abbr).toUpperCase()];
    if (!entry || !entry.team || !entry.team.id) throw new Error("Team cache unavailable");
    paintNBATeam(d, abbr, entry.team, entry.schedule, entry.stats, entry.depth, entry.roster);
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message"><b>NBA team profiles have not been downloaded yet.</b><br>' +
      'Run the Update sports data workflow once after installing this version, then refresh the page.</div>';
  }
}

function openNBATeam(abbr) {
  const returnTo = current;
  detail = { sportId: "nba", kind: "nba-team", teamAbbr: abbr, returnTo: returnTo };
  if (["home", "today", "favorites"].includes(current)) current = "nba";
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function athleteId(ref) {
  const match = String((ref && (ref.$ref || ref.href)) || "").match(/athletes\/(\d+)/);
  return match ? match[1] : String((ref && ref.id) || "");
}

function rosterAthletes(team) {
  const found = {};
  (function walk(node) {
    if (!node || typeof node !== "object") return;
    if (node.id && (node.displayName || node.fullName) && node.position) found[String(node.id)] = node;
    Object.keys(node).forEach((k) => { if (node[k] && typeof node[k] === "object") walk(node[k]); });
  })(team);
  return found;
}


function nflPlayerImage(player) {
  const image = player && (player.headshot || player.image);
  if (typeof image === "string") return image;
  return (image && (image.href || image.url)) || "";
}

function nflPlayerPosition(player) {
  const position = player && player.position;
  return typeof position === "string" ? position : ((position && (position.abbreviation || position.name)) || "");
}

function nflPlayerStatSet(profile, position) {
  const stats = flattenTeamStats(profile || {}, "", []);
  const pick = (label, names) => [label, findTeamStat(stats, names)];
  const pos = String(position || "").toUpperCase();
  let wanted;
  if (pos === "QB") {
    wanted = [pick("Games", ["gamesPlayed", "games"]), pick("Completions", ["completions"]),
      pick("Passing yards", ["passingYards", "netPassingYards"]), pick("Pass TD", ["passingTouchdowns"]),
      pick("Interceptions", ["interceptions"]), pick("Completion %", ["completionPct", "completionPercentage"]),
      pick("Passer rating", ["quarterbackRating", "QBRating", "passerRating"]), pick("Rush yards", ["rushingYards"]),
      pick("Rush TD", ["rushingTouchdowns"])];
  } else if (["RB", "FB"].includes(pos)) {
    wanted = [pick("Games", ["gamesPlayed", "games"]), pick("Carries", ["rushingAttempts", "carries"]),
      pick("Rush yards", ["rushingYards"]), pick("Yards/carry", ["yardsPerRushAttempt", "yardsPerCarry"]),
      pick("Rush TD", ["rushingTouchdowns"]), pick("Receptions", ["receptions"]),
      pick("Receiving yards", ["receivingYards"]), pick("Receiving TD", ["receivingTouchdowns"]), pick("Fumbles", ["fumbles"])];
  } else if (["WR", "TE"].includes(pos)) {
    wanted = [pick("Games", ["gamesPlayed", "games"]), pick("Targets", ["receivingTargets", "targets"]),
      pick("Receptions", ["receptions"]), pick("Receiving yards", ["receivingYards"]),
      pick("Yards/reception", ["yardsPerReception"]), pick("Receiving TD", ["receivingTouchdowns"]),
      pick("Longest catch", ["longReception", "longReceiving"]), pick("Catch %", ["receptionPct", "catchPercentage"])];
  } else if (["K", "PK"].includes(pos)) {
    wanted = [pick("Games", ["gamesPlayed", "games"]), pick("FG made", ["fieldGoalsMade"]),
      pick("FG attempts", ["fieldGoalAttempts", "fieldGoalsAttempted"]), pick("FG %", ["fieldGoalPct", "fieldGoalPercentage"]),
      pick("Long FG", ["longFieldGoalMade", "longFieldGoal"]), pick("XP made", ["extraPointsMade"]),
      pick("XP attempts", ["extraPointAttempts", "extraPointsAttempted"])];
  } else if (["P"].includes(pos)) {
    wanted = [pick("Punts", ["punts"]), pick("Punt yards", ["puntYards"]), pick("Average", ["grossAvgPuntYards", "yardsPerPunt"]),
      pick("Long", ["longPunt"]), pick("Inside 20", ["puntsInside20"]), pick("Touchbacks", ["puntTouchbacks"])];
  } else {
    wanted = [pick("Games", ["gamesPlayed", "games"]), pick("Total tackles", ["totalTackles", "tackles"]),
      pick("Solo tackles", ["soloTackles"]), pick("Sacks", ["sacks"]), pick("Tackles for loss", ["tacklesForLoss"]),
      pick("Interceptions", ["defensiveInterceptions", "interceptions"]), pick("Passes defended", ["passesDefended", "passesDefensed"]),
      pick("Forced fumbles", ["forcedFumbles"]), pick("Fumble recoveries", ["fumbleRecoveries"])];
  }
  return wanted.filter((item) => item[1] !== "Not available");
}

function renderNFLPlayerProfile(player, profile, team) {
  const source = (profile && (profile.athlete || profile.player)) || profile || {};
  const merged = Object.assign({}, player || {}, source || {});
  const name = merged.displayName || merged.fullName || merged.shortName || "NFL player";
  const position = nflPlayerPosition(merged) || nflPlayerPosition(player);
  const photo = nflPlayerImage(merged) || nflPlayerImage(player) ||
    (merged.id ? "https://a.espncdn.com/i/headshots/nfl/players/full/" + encodeURIComponent(merged.id) + ".png" : "");
  const teamName = team.displayName || team.name || "";
  const number = merged.jersey || merged.number || "";
  const height = merged.displayHeight || merged.heightDisplay || "";
  const weight = merged.displayWeight || (merged.weight ? merged.weight + " lbs" : "");
  const experience = merged.experience && (merged.experience.displayValue || (merged.experience.years != null ? merged.experience.years + " years" : ""));
  const college = merged.college && (merged.college.name || merged.college.displayName || merged.college);
  const bioDetails = [height, weight, experience, college].filter(Boolean);
  const stats = nflPlayerStatSet(profile, position);
  const logo = teamLogo(team);
  const color = String(team.color || "263444").replace(/[^0-9a-f]/gi, "").slice(0, 6) || "263444";
  return backButton() + '<section class="nfl-player-hero" style="--player-color:#' + esc(color) + '">' +
    '<div class="nfl-player-photo">' + (photo ? '<img src="' + esc(photo) + '" alt="' + esc(name) + '" onerror="this.style.display=\'none\'">' : '') +
    (number ? '<span>' + esc(number) + '</span>' : '') + '</div><div class="nfl-player-bio"><div class="eyebrow">NFL PLAYER</div><h2>' + esc(name) +
    '</h2><p>' + esc([teamName, position, number ? "#" + number : ""].filter(Boolean).join(" · ")) + '</p><small>' + esc(bioDetails.join(" · ")) + '</small></div>' +
    (logo ? '<img class="nfl-player-team-logo" src="' + esc(logo) + '" alt="">' : '') + '</section>' +
    '<section class="card team-section"><h2>Season stats</h2>' + (stats.length
      ? '<div class="nfl-player-stats">' + stats.map((item) => statTile(item[0], item[1])).join("") + '</div>'
      : '<div class="muted">Season statistics are not available for this player yet.</div>') +
    '<p class="muted small">Statistics shown are for the current NFL regular season.</p></section>';
}

async function showNFLPlayer() {
  const d = detail;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading player profile&hellip;</div>';
  try {
    const cache = await getJson("data/nfl_teams.json").catch(() => null);
    const teams = cache && cache.data && cache.data.teams || {};
    let entry = teams[String(d.teamAbbr || "").toUpperCase()];
    if (!entry) {
      entry = Object.keys(teams).map((key) => teams[key]).find((candidate) =>
        !!rosterAthletes(candidate.roster || {})[String(d.playerId)]);
    }
    const gameTeam = d.gameParent && Object.values(gameCenterTeams(d.gameParent.summary || {}, d.gameParent.game))
      .find((team) => team.abbr && team.abbr === d.teamAbbr);
    const team = entry?.team || gameTeam || {};
    const players = rosterAthletes(entry?.roster || {});
    const player = {...d.playerSeed, ...players[String(d.playerId)], id:d.playerId};
    let profile = {};
    try {
      const response = await fetch("https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/" +
        encodeURIComponent(d.playerId), { cache: "no-store" });
      if (response.ok) profile = await response.json();
    } catch (err) { /* cached roster still provides the profile shell */ }
    if (detail !== d) return;
    if (!entry && !d.playerSeed && !Object.keys(profile).length) throw new Error("Player unavailable");
    view.innerHTML = renderNFLPlayerProfile(player, profile, team);
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message">Couldn\'t load this NFL player right now. Run the data workflow once, then refresh.</div>';
  }
}

function openNFLPlayer(playerId, teamAbbr) {
  const programParent = detail?.program?.sport === "nfl" ? detail : null;
  const gameParent = detail?.sportId === "nfl" && detail.game ? detail : null;
  const playerSeed = gameParent?.summary?.boxscore?.players?.flatMap((entry) =>
    (entry.statistics || []).flatMap((group) => group.athletes || [])).find((row) => String(row.athlete?.id) === String(playerId))?.athlete;
  detail = { sportId: "nfl", kind: "nfl-player", playerId: playerId, teamAbbr: teamAbbr, returnTo: current, programParent, gameParent, playerSeed };
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function paintNFLTeam(d, abbr, team, schedule, stats, depth, roster, leaders) {
  paintTeamProgram(d, abbr, team, schedule, stats, depth, roster, leaders);
}

async function showNFLTeam() {
  const d = detail;
  const abbr = d.teamAbbr;
  updatedEl.textContent = "";
  view.innerHTML = backButton() + '<div class="message">Loading team page&hellip;</div>';
  try {
    // GitHub Actions stores this file locally so GitHub Pages never depends on
    // cross-origin ESPN requests from the visitor's browser.
    const cache = await getJson("data/nfl_teams.json");
    const entry = cache && cache.data && cache.data.teams && cache.data.teams[String(abbr).toUpperCase()];
    if (!entry || !entry.team || !entry.team.id) throw new Error("Team cache unavailable");
    paintNFLTeam(d, abbr, entry.team, entry.schedule, entry.stats, entry.depth, entry.roster, entry.leaders);
  } catch (err) {
    if (detail !== d) return;
    view.innerHTML = backButton() + '<div class="message"><b>Team profiles have not been downloaded yet.</b><br>' +
      'Run the Update sports data workflow once after installing this version, then refresh the page.</div>';
  }
}

function openNFLTeam(abbr) {
  const returnTo = current;
  detail = { sportId: "nfl", kind: "team", teamAbbr: abbr, returnTo: returnTo };
  if (["home", "today", "favorites"].includes(current)) current = "nfl";
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function openGame(id, sportId, entryTab) {
  const selectedSport = sportId || current;
  const sport = SPORTS.find((s) => s.id === selectedSport);
  const game = gamesById[selectedSport + ":" + id] || gamesById[id];
  if (!sport || !game) return;
  const returnTo = current;
  detail = { sportId: sport.id, id: id, game: game, returnTo: returnTo };
  if (entryTab === "boxscore") detail.controls = {tab:"boxscore"};
  if (["home", "today", "favorites"].includes(current) || (isFC(current) && isFC(sport.id))) current = sport.id;
  history.pushState({ detail: true }, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function openProgramGame(id) {
  const parent = detail;
  const program = parent?.program;
  const game = program?.games.find((item) => item.id === id);
  if (!game) return;
  detail = {sportId: program.sport, id, game, returnTo: parent.returnTo, programParent: parent};
  history.pushState({detail: true}, "", location.href);
  window.scrollTo(0, 0);
  show();
}

function leaveDetail() {
  const returnTo = detail && detail.returnTo;
  if (detail?.gameParent) {
    detail = detail.gameParent;
    paintGameDetail(detail, SPORTS.find((sport) => sport.id === detail.sportId));
    view.setAttribute("data-detail", detail.sportId + ":" + detail.id);
    return;
  }
  if (detail?.collegeParent) {
    detail = detail.collegeParent;
    view.removeAttribute("data-detail");
    show();
    return;
  }
  if (detail?.programParent) {
    detail = detail.programParent;
    view.removeAttribute("data-detail");
    show();
    return;
  }
  if (detail && detail.kind === "f1-session" && detail.round) {
    detail = { sportId: "f1", kind: "race", round: detail.round, returnTo: "f1" };
    current = "f1";
    view.removeAttribute("data-detail");
    show();
    return;
  }
  if (detail && detail.kind === "nfl-player" && detail.teamAbbr && returnTo !== "nfl/leaders") {
    detail = { sportId: "nfl", kind: "team", teamAbbr: detail.teamAbbr, returnTo: "nfl" };
    current = "nfl";
    view.removeAttribute("data-detail");
    syncPageMenu();
    show();
    return;
  }
  if (detail && detail.kind === "nba-player" && detail.teamAbbr && returnTo !== "nba/leaders") {
    detail = { sportId: "nba", kind: "nba-team", teamAbbr: detail.teamAbbr, returnTo: "nba" };
    current = "nba";
    view.removeAttribute("data-detail");
    syncPageMenu();
    show();
    return;
  }
  detail = null;
  if (returnTo) current = returnTo;
  view.removeAttribute("data-detail");
  syncPageMenu();
  show();
}

function goBack() {
  // Going back through history keeps the phone's back gesture and the Back button in sync.
  if (history.state && history.state.detail) history.back();
  else leaveDetail();
}

window.addEventListener("popstate", () => { if (detail) leaveDetail(); });
window.addEventListener("hashchange", () => {
  const next = loadTab();
  if (next === current) return;
  current = next;
  detail = null;
  view.removeAttribute("data-detail");
  saveTab(current);
  window.scrollTo(0, 0);
  show();
});

view.addEventListener("click", (event) => {
  const fcWeekButton=event.target.closest("[data-fc-week]");
  if(fcWeekButton && isFC(current.split("/")[0]) && current.includes("/") && !detail){
    fcFixtureOffset=Math.max(-12,Math.min(12,fcFixtureOffset+Number(fcWeekButton.dataset.fcWeek)));
    showFCLeague(fcLeagues.find(s=>s.id===current.split("/")[0]),current);
    return;
  }
  const fcDay = event.target.closest("[data-fc-day]");
  if (fcDay) {
    fcOffset = Math.max(-3, Math.min(4,fcOffset + Number(fcDay.dataset.fcDay)));
    paintFCLanes(current,true);
    showFCLanes(current,true);
    return;
  }
  const fcLane = event.target.closest("[data-fc-lane]");
  if (fcLane) { fcMobileLeague = fcLane.dataset.fcLane; paintFCLanes(current,false); return; }
  const pgaControl = event.target.closest("button[data-pga-tab], button[data-pga-event], button[data-pga-filter], button[data-pga-course], button[data-pga-hole], button[data-pga-leaderboard], button[data-pga-center]");
  if (pgaControl && current === "golf" && !detail) {
    const {pgaTab,pgaEvent,pgaFilter,pgaCourse,pgaHole,pgaLeaderboard,pgaCenter} = pgaControl.dataset;
    if (pgaEvent) selectPgaEvent(pgaEvent);
    else if (pgaTab) {
      pgaView.tab = pgaTab;
      repaintGolf('[data-pga-tab="' + pgaTab + '"]');
    } else if (pgaFilter) {
      pgaView.filter = pgaFilter;
      repaintGolf('[data-pga-filter="' + pgaFilter + '"]');
    } else if (pgaCourse != null) {
      pgaView.course = Number(pgaCourse);
      pgaView.hole = 0;
      repaintGolf('[data-pga-course="' + pgaCourse + '"]');
    } else if (pgaHole) {
      pgaView.hole = Number(pgaHole);
      repaintGolf('[data-pga-hole="' + pgaHole + '"]');
    } else if (pgaCenter) {
      pgaView.center = pgaCenter;
      repaintGolf('[data-pga-center="' + pgaCenter + '"]');
    } else if (pgaLeaderboard != null) {
      pgaView.center = "board";
      repaintGolf();
      const board = view.querySelector("#pga-leaderboard");
      board?.scrollIntoView({block:"start"});
      board?.focus({preventScroll:true});
    }
    return;
  }
  if (event.target.closest("[data-college-directory]") && isCollegeHoops(current)) { openCollegeDirectory(current); return; }
  if (event.target.closest("[data-more-college-teams]") && detail?.kind === "college-directory") {
    detail.limit = (detail.limit || 48) + 48;
    const results = view.querySelector("#college-team-results");
    results.innerHTML = collegeDirectoryList(detail);
    results.querySelectorAll(".college-team-list button")[(detail.limit - 48)]?.focus();
    return;
  }
  if (event.target.closest("[data-college-retry]") && detail?.kind === "college-team") { showCollegeTeam(detail, true); return; }
  const programControl = event.target.closest("button[data-program-tab], button[data-program-unit], button[data-program-position], button[data-program-game]");
  if (programControl && detail?.program) {
    const {programTab, programUnit, programPosition, programGame} = programControl.dataset;
    const controls = detail.programControls;
    if (programGame) { openProgramGame(programGame); return; }
    if (programTab) {
      controls.tab = programTab;
      view.querySelectorAll(".program-nav [data-program-tab]").forEach((button) =>
        button.setAttribute("aria-pressed", String(button.dataset.programTab === programTab)));
    } else if (programUnit) {
      controls.unit = programUnit;
      controls.position = "";
    } else if (programPosition) controls.position = programPosition;
    if (programUnit || programPosition) {
      const film = programControl.closest(".program-film");
      const fromDiagram = !!programControl.closest(".program-surface");
      const fromList = !!programControl.closest(".program-position-list");
      const replacement = document.createElement("template");
      replacement.innerHTML = renderTeamFilm(detail.program, controls);
      const next = replacement.content.firstElementChild;
      film.replaceWith(next);
      const container = fromDiagram ? next.querySelector(".program-surface") :
        fromList ? next.querySelector(".program-position-list") : next;
      [...(container || next).querySelectorAll("[data-program-unit], [data-program-position]")].find((el) =>
        programUnit ? el.dataset.programUnit === programUnit : el.dataset.programPosition === programPosition)?.focus({preventScroll: true});
    } else {
      const fromNav = !!programControl.closest(".program-nav");
      paintTeamProgramPanel(detail);
      if (!fromNav) view.querySelector('.program-nav [aria-pressed="true"]')?.focus({preventScroll:true});
    }
    return;
  }
  const f1Jump = event.target.closest("[data-f1-jump]");
  if (f1Jump) {
    event.preventDefault();
    const section = document.getElementById(f1Jump.dataset.f1Jump);
    section?.focus({preventScroll:true});
    section?.scrollIntoView({block:"start"});
    return;
  }
  const f1Standing = event.target.closest("[data-f1-standing]");
  if (f1Standing) {
    view.querySelectorAll("[data-f1-standing]").forEach((button) => button.setAttribute("aria-pressed", String(button === f1Standing)));
    view.querySelectorAll("[data-f1-board]").forEach((board) => { board.hidden = board.dataset.f1Board !== f1Standing.dataset.f1Standing; });
    return;
  }
  const editionGameButton = event.target.closest("[data-edition-game]");
  if (editionGameButton) { openGame(editionGameButton.dataset.editionGame, editionGameButton.dataset.sport, editionGameButton.dataset.entryTab); return; }
  const nflFilter = event.target.closest("[data-nfl-filter]");
  if (nflFilter && isProBoard(current) && !detail) {
    proBoard(current).filter = nflFilter.dataset.nflFilter;
    repaintProScoreboard(current);
    return;
  }
  const leaderGroup = event.target.closest("[data-nfl-leader-group]");
  if (leaderGroup && current.endsWith("/leaders") && !detail) {
    const board = proBoard(current.split("/")[0]);
    board.group = leaderGroup.dataset.nflLeaderGroup;
    view.querySelectorAll("[data-nfl-leader-group]").forEach((button) => button.setAttribute("aria-pressed", String(button === leaderGroup)));
    view.querySelectorAll("[data-nfl-stat-panel]").forEach((panel) => { panel.hidden = panel.dataset.nflStatPanel !== board.group; });
    return;
  }
  if (event.target.closest("[data-open-today]")) {
    slateOffset = 0; slateState = "all"; slateLeague = "all";
    selectSport("today"); return;
  }
  const dateButton = event.target.closest("[data-edition-day]");
  if (dateButton) {
    slateOffset = Number(dateButton.dataset.editionDay);
    view.querySelectorAll("[data-edition-day]").forEach((button) => button.setAttribute("aria-pressed", String(button === dateButton)));
    document.getElementById("edition-slate-date").textContent = editionDate(slateOffset).toLocaleDateString([], {weekday:"long",month:"short",day:"numeric"});
    paintToday(true);
    refreshToday();
    return;
  }
  const stateButton = event.target.closest("[data-edition-state]");
  if (stateButton) {
    slateState = stateButton.dataset.editionState;
    view.querySelectorAll("[data-edition-state]").forEach((button) => button.setAttribute("aria-pressed", String(button === stateButton)));
    paintToday(editionRequests.has(dayKey(+editionDate(slateOffset))));
    return;
  }
  const favorite = event.target.closest("button[data-favorite-sport]");
  if (favorite) { event.preventDefault(); event.stopPropagation(); toggleFavorite(favorite); return; }
  if (event.target.closest("[data-open-favorites]")) { selectSport("favorites"); return; }
  const gameTab = event.target.closest("button[data-game-tab]");
  if (gameTab) {
    const target = gameTab.getAttribute("data-game-tab");
    if (detail && !detail.kind) (detail.controls ??= {}).tab = target;
    view.querySelectorAll("[data-game-tab]").forEach((button) => {
      button.classList.toggle("active", button === gameTab);
      button.setAttribute("aria-pressed", String(button === gameTab));
    });
    view.querySelectorAll("[data-game-panel]").forEach((panel) => panel.classList.toggle("active", panel.getAttribute("data-game-panel") === target));
    return;
  }
  const chartView = event.target.closest("button[data-chart-view]");
  if (chartView) {
    const target = chartView.getAttribute("data-chart-view");
    const card = chartView.closest(".game-charts");
    card.querySelectorAll("[data-chart-view]").forEach((button) => button.classList.toggle("active", button === chartView));
    card.querySelectorAll("[data-chart-panel]").forEach((panel) => panel.classList.toggle("active", panel.getAttribute("data-chart-panel") === target));
    return;
  }
  const lineupTeam = event.target.closest("button[data-lineup-team]");
  if (lineupTeam) {
    const target = lineupTeam.getAttribute("data-lineup-team");
    const card = lineupTeam.closest(".soccer-lineups");
    card.querySelectorAll("[data-lineup-team]").forEach((button) => button.classList.toggle("active", button === lineupTeam));
    card.querySelectorAll("[data-lineup-panel]").forEach((panel) => panel.classList.toggle("active", panel.getAttribute("data-lineup-panel") === target));
    return;
  }
  const league = event.target.closest("[data-league]");
  if (league) { selectSport(league.getAttribute("data-league")); return; }
  if (event.target.closest("[data-go-home]")) { selectSport("home"); return; }
  if (event.target.closest("#back")) { goBack(); return; }
  const sw = event.target.closest("button[data-switch]");
  if (sw) { selectSport(sw.getAttribute("data-switch")); return; }
  const driverEl = event.target.closest("button[data-driver]");
  if (driverEl) { event.stopPropagation(); openF1Driver(driverEl.getAttribute("data-driver")); return; }
  const f1Session = event.target.closest("button[data-f1-session]");
  if (f1Session) {
    openF1Session(f1Session.getAttribute("data-f1-round"), f1Session.getAttribute("data-f1-session"));
    return;
  }
  const golferEl = event.target.closest("button[data-golfer]");
  if (golferEl) { event.stopPropagation(); openGolfPlayer(golferEl.getAttribute("data-golfer")); return; }
  const nflPlayerEl = event.target.closest("button[data-nfl-player]");
  if (nflPlayerEl) {
    event.stopPropagation();
    openNFLPlayer(nflPlayerEl.getAttribute("data-nfl-player"), nflPlayerEl.getAttribute("data-player-team"));
    return;
  }
  const nbaPlayerEl = event.target.closest("button[data-nba-player]");
  if (nbaPlayerEl) {
    event.stopPropagation();
    openNBAPlayer(nbaPlayerEl.getAttribute("data-nba-player"), nbaPlayerEl.getAttribute("data-player-team"));
    return;
  }
  const raceEl = event.target.closest("[data-round]");
  if (raceEl) { openRace(Number(raceEl.getAttribute("data-round"))); return; }
  const teamEl = event.target.closest("button[data-team]");
  if (teamEl) {
    event.stopPropagation();
    const sport = teamEl.getAttribute("data-team-sport");
    if (isCollegeHoops(sport)) {
      openCollegeTeam(sport, {abbr:teamEl.dataset.team, id:teamEl.dataset.collegeId, name:teamEl.dataset.collegeName, logo:teamEl.dataset.collegeLogo});
      return;
    }
    const opener = sport === "nba" ? openNBATeam : openNFLTeam;
    opener(teamEl.getAttribute("data-team"));
    return;
  }
  const el = event.target.closest(".game[data-id]");
  if (el) openGame(el.getAttribute("data-id"), el.getAttribute("data-sport"));
});

view.addEventListener("input", (event) => {
  if (event.target.id !== "college-team-search" || detail?.kind !== "college-directory") return;
  detail.query = event.target.value;
  detail.limit = 48;
  view.querySelector("#college-team-results").innerHTML = collegeDirectoryList(detail);
});

// Picking a different driver in the lap-by-lap table.
view.addEventListener("change", (event) => {
  if (event.target.matches?.("[data-pga-select]") && current === "golf" && !detail) {
    selectPgaEvent(event.target.value);
    return;
  }
  if (event.target.id === "f1-schedule-zone") {
    const rows = document.getElementById("f1-schedule-rows");
    if (rows) rows.innerHTML = f1ScheduleRows(JSON.parse(rows.dataset.schedule), event.target.value);
    return;
  }
  if (event.target.matches?.("[data-f1-lap-pick]") && raceData) {
    document.getElementById("f1-lap-comparison").innerHTML = f1LapComparison(raceData,
      document.getElementById("f1-lap-a").value, document.getElementById("f1-lap-b").value);
    return;
  }
  const control = event.target.dataset?.liveControl;
  if (control && detail?.summary && !detail.kind) {
    const controls = detail.controls ??= {};
    controls[control] = control === "scoring" ? event.target.checked : event.target.value;
    if (control === "team") delete controls.stat;
    paintGameDetail(detail, SPORTS.find((sport) => sport.id === detail.sportId));
    return;
  }
  if (event.target && event.target.id === "lapDriver" && raceData) {
    document.getElementById("lapTable").innerHTML = renderLapTable(raceData, event.target.value);
  }
});

view.addEventListener("toggle", (event) => {
  if (event.target.id === "edition-your-games") homeGamesOpen = event.target.open;
}, true);

view.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target.closest && event.target.closest("button[data-team]")) return;
  const el = event.target.closest && event.target.closest(".game[data-id]");
  if (el) { event.preventDefault(); openGame(el.getAttribute("data-id"), el.getAttribute("data-sport")); }
});

// ---- tabs and loading -------------------------------------------------------

view.addEventListener("change", (event) => {
  if (event.target.id === "nfl-division") {
    const board = proBoard(current);
    board.division = Number(event.target.value);
    view.querySelectorAll("[data-nfl-division]").forEach((panel) => {
      panel.hidden = Number(panel.dataset.nflDivision) !== board.division;
    });
    return;
  }
  if (event.target.id !== "edition-league") return;
  slateLeague = event.target.value;
  paintToday(editionRequests.has(dayKey(+editionDate(slateOffset))));
});

view.addEventListener("error", (event) => {
  const img = event.target;
  if (img.matches?.("img[data-pga-logo]")) { img.hidden = true; return; }
  if (img.matches?.("img[data-leader-photo]")) { img.hidden = true; return; }
  if (!img.matches?.("img[data-crest]")) return;
  const remaining = JSON.parse(img.dataset.crest);
  const next = remaining.shift();
  if (next) {
    img.dataset.crest = JSON.stringify(remaining);
    img.src = next;
  } else {
    const fallback = img.previousElementSibling;
    if (fallback) fallback.hidden = false;
    img.remove();
  }
}, true);

function selectSport(id) {
  if (isFC(id)) fcMobileLeague = id;
  current = id;
  detail = null;
  view.removeAttribute("data-detail");
  saveTab(current);
  history.replaceState(null, "", "#" + current);
  syncPageMenu();
  window.scrollTo(0, 0);
  show();
}

pageMenu.addEventListener("change", () => selectSport(pageMenu.value));
brandHome.addEventListener("click", () => selectSport("home"));

const NO_DATA =
  '<div class="message">No data yet. In your GitHub repo, open the Actions tab, ' +
  'choose "Update sports data", and click "Run workflow". Refresh this page after it finishes.</div>';

async function show() {
  syncPageMenu();
  if (current === "home") { await renderHome(); return; }
  if (current === "today") { await renderToday(); return; }
  if (current === "favorites") { await renderFavorites(); return; }
  const route = current;
  const leadersRoute = route.endsWith("/leaders");
  const sport = SPORTS.find((s) => s.id === route.split("/")[0]);

  if (detail && detail.sportId === sport.id) {
    if (detail.kind === "race") await showRace();
    else if (detail.kind === "f1-session") await showF1Session();
    else if (detail.kind === "driver") await showF1Driver();
    else if (detail.kind === "golfer") await showGolfPlayer();
    else if (detail.kind === "nfl-player") await showNFLPlayer();
    else if (detail.kind === "nba-player") await showNBAPlayer();
    else if (detail.kind === "team") await showNFLTeam();
    else if (detail.kind === "nba-team") await showNBATeam();
    else if (detail.kind === "college-directory") await showCollegeDirectory(detail);
    else if (detail.kind === "college-team") await showCollegeTeam(detail);
    else await showDetail();
    return;
  }

  try {
    if (isFC(sport.id) && route.includes("/")) { await showFCLeague(sport,route); return; }
    if (isFC(route)) { await showFCLanes(route); return; }
    if (leadersRoute) {
      if (!view.querySelector(".nfl-leaders-page")) {
        view.innerHTML = '<article class="nfl-board">' + nflNav(true, sport.id) + '<p class="nfl-board-empty">Loading season leaders…</p></article>';
        updatedEl.textContent = "";
      }
      const getOptional = (path) => getJson(path).catch(() => null);
      const [teams, players, standings] = await Promise.all([
        getOptional("data/" + sport.id + "_teams.json"), getOptional("data/" + sport.id + "_leaders.json"), getOptional(sport.extra)]);
      if (current !== route || detail) return;
      const normalizeSeason = (value) => {
        const raw = String(value || "");
        const year = raw.match(/\b20\d\d\b/)?.[0];
        return year && sport.id === "nba" && /[-–]/.test(raw) ? String(Number(year) + 1) : year;
      };
      const season = [standings?.data?.season, players?.data?.season, teams?.data?.season]
        .map(normalizeSeason).filter(Boolean).sort().at(-1);
      const sameSeason = (payload) => !season || normalizeSeason(payload?.data?.season) === season;
      const focus = document.activeElement?.dataset.nflLeaderGroup;
      view.innerHTML = renderProLeaders(sameSeason(teams) ? teams : null, sameSeason(players) ? players : null, sport.id);
      if (focus) view.querySelector('[data-nfl-leader-group][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if (sport.kind === "golf") {
      const payload = await getJson(sport.file).catch(() => pgaPayload);
      if (current !== sport.id || detail) return;
      pgaPayload = payload;
      const focused = document.activeElement?.closest?.(".pga-edition");
      if (!focused || !view.querySelector(".pga-edition")) repaintGolf();
      updatedEl.textContent = payload.updated ? "Data changed " + timeAgo(payload.updated) : "";
      return;
    }
    if (sport.kind === "f1") {
      const payload = await getJson(sport.file);
      if (current !== sport.id || detail) return;
      view.innerHTML = renderF1(payload);
      tickF1Countdown();
      const next = view.querySelector(".f1-calendar-next");
      if (next) next.parentElement.scrollLeft = next.offsetLeft;
      updatedEl.textContent = payload.updated ? "Data changed " + timeAgo(payload.updated) : "";
      return;
    }

    const requests = [getJson(sport.scores), getJson(sport.extra)];
    const results = await Promise.allSettled(requests);
    if (current !== sport.id || detail) return;
    const scores = results[0].status === "fulfilled" ? results[0].value : null;
    const extra = results[1].status === "fulfilled" ? results[1].value : null;
    if (!scores && !extra && !isProBoard(sport.id)) throw new Error("no data");
    loaded[sport.id] = { scores: scores, extra: extra };
    const shown = scores ? { updated: scores.updated, data: { games: mergedGames(sport.id, scores) } } : null;
    view.innerHTML = renderLeague(sport, shown, extra);
    updatedEl.textContent = scores && scores.updated ? "Scores changed " + timeAgo(scores.updated) : "";
    refreshLive(isProBoard(sport.id));
  } catch (err) {
    if (current !== route || detail) return;
    updatedEl.textContent = "";
    view.innerHTML = NO_DATA;
  }
}

// ---- live scores straight from ESPN ------------------------------------------
// While a game is on (or about to start), the page asks ESPN for fresh scores
// every 30 seconds. It only swaps the games list, so nothing else on the page jumps.

const loaded = {};   // sport id -> { scores, extra } as last read from the data files
const overlay = {};  // sport id -> { at, games: { id: game } } fresher copies fetched from ESPN
let liveBusy = false;
let detailRefreshBusy = false;

function parseEspnEvent(e, nfl = false) {
  const comp = (e.competitions && e.competitions[0]) || {};
  const side = (which) => {
    const x = (comp.competitors || []).find((c) => c.homeAway === which);
    if (!x) return { name: "", abbr: "", logo: "", score: "", record: "", rank: 0, winner: false };
    const t = x.team || {};
    let rank = parseInt(x.curatedRank && x.curatedRank.current, 10);
    if (isNaN(rank) || rank < 1 || rank > 25) rank = 0;
    return {
      id: String(t.id || x.id || ""),
      name: t.displayName || t.name || "",
      ...(nfl ? {shortName:t.shortDisplayName || t.name || "",
        periods:(x.linescores || []).slice(0,6).map((line) => line.displayValue ?? line.value ?? "")} : {}),
      abbr: t.abbreviation || "",
      logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || "",
      score: x.score == null ? "" : String(x.score),
      record: x.records && x.records[0] ? (x.records[0].summary || "") : "",
      rank: rank,
      winner: x.winner === true
    };
  };
  const st = (e.status && e.status.type) || {};
  return {
    id: String(e.id || ""),
    date: e.date || "",
    state: st.state || "",
    detail: st.shortDetail || st.detail || "",
    ...(nfl ? {venue:comp.venue?.fullName || "",
      city:[comp.venue?.address?.city, comp.venue?.address?.state].filter(Boolean).join(", "),
      spread:comp.odds?.[0]?.details || "", total:comp.odds?.[0]?.overUnder ?? ""} : {}),
    away: side("away"),
    home: side("home")
  };
}

function parseEspnScoreboard(d, nfl = false) {
  let events = d && d.events;
  if (!events && d && d.leagues && d.leagues[0]) events = d.leagues[0].events;
  return (events || []).map((event) => parseEspnEvent(event, nfl)).filter((g) => g.id);
}

function ymd(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
}

function liveRequests(sport) {
  const base = "/apis/site/v2/sports/" + sport.espn + "/scoreboard";
  const cfg = LIVE[sport.id] || { query: "" };
  if (cfg.days) return cfg.days.map((off) => base + "?dates=" + ymd(off) + (cfg.extra || ""));
  return [base + (cfg.query || "")];
}

// Data-file games, with any fresher copies from ESPN laid over them.
function mergedGames(sportId, scores) {
  const base = (scores && scores.data && scores.data.games) || [];
  const ov = overlay[sportId];
  if (!ov) return base;
  const fileMs = Date.parse(scores?.updated);
  if (!isNaN(fileMs) && ov.at <= fileMs) return base; // the data file is newer, use it
  const seen = {};
  const out = base.map((g) => { seen[g.id] = true; return ov.games[g.id] || g; });
  if (ov.at > Date.now() - 10 * 60 * 1000) {
    Object.keys(ov.games).forEach((id) => { if (!seen[id]) out.push(ov.games[id]); });
  }
  return out;
}

// Worth polling when a game is in progress or starts within 15 minutes.
function anyActive(games) {
  const now = Date.now();
  return games.some((g) => {
    if (g.state === "in") return true;
    const start = Date.parse(g.date);
    return g.state === "pre" && !isNaN(start) && start - now < 15 * 60 * 1000 && start - now > -3600 * 1000;
  });
}

function repaintProScoreboard(id) {
  const box = document.querySelector(".nfl-board #games");
  if (!box || !loaded[id]) return;
  const focusedFilter = document.activeElement?.dataset.nflFilter;
  box.innerHTML = renderProScoreboard(mergedGames(id, loaded[id].scores), id);
  if (focusedFilter) box.querySelector('[data-nfl-filter="' + focusedFilter + '"]')?.focus({preventScroll:true});
}

async function refreshLive(force = false) {
  if (detail && !detail.kind && SPORTS.some((sport) => sport.id === detail.sportId && sport.kind === "league")) {
    const game = detail.game;
    const until = Date.parse(game?.date)-Date.now();
    const fcPregame = isFC(detail.sportId) && game?.state === "pre" && until <= 90*60000 && until >= -2*3600000;
    if (!detailRefreshBusy && !document.hidden && (game?.state === "in" || fcPregame)) {
      detailRefreshBusy = true;
      try { await showDetail(); } finally { detailRefreshBusy = false; }
    }
    return;
  }
  if (current === "today") { refreshToday(); return; }
  if (isFC(current) && !detail) {
    const date = dayKey(+editionDate(fcOffset));
    if (!document.hidden && fcOffset === 0 && fcLeagues.some((sport) =>
      anyActive((fcFresh.get(date+":"+sport.id) || fcSnapshots[sport.id]?.scores?.data?.games || []).filter(g=>dayKey(Date.parse(g.date))===date)))) {
      await showFCLanes(current,true);
    }
    return;
  }
  const sport = SPORTS.find((s) => s.id === current);
  if (!sport || sport.kind !== "league" || detail || liveBusy || document.hidden) return;
  const L = loaded[sport.id];
  if (!L || (!force && !anyActive(mergedGames(sport.id, L.scores)))) return;

  liveBusy = true;
  try {
    const results = await Promise.allSettled(liveRequests(sport).map((p) => espnGet(p)));
    const good = results.filter((r) => r.status === "fulfilled");
    if (!good.length) return; // ESPN didn't answer; keep what's on screen

    const fresh = {};
    good.forEach((r) => parseEspnScoreboard(r.value, isProBoard(sport.id)).forEach((g) => { fresh[g.id] = g; }));
    overlay[sport.id] = { at: Date.now(), games: Object.assign({}, (overlay[sport.id] || {}).games, fresh) };

    if (current !== sport.id || detail) return; // you moved on while it loaded
    const box = document.getElementById("games");
    if (!box) return;
    if (isProBoard(sport.id)) {
      const active = document.activeElement;
      if (!box.contains(active) || active.matches("[data-nfl-filter]")) repaintProScoreboard(sport.id);
    } else box.innerHTML = renderGames(mergedGames(sport.id, L.scores), sport);
    updatedEl.textContent = (Object.values(fresh).some((game) => game.state === "in") ? "Live · " : "Scores checked · ") +
      new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  } catch (err) {
    /* ignore; the next try is 30 seconds away */
  } finally {
    liveBusy = false;
  }
}

setInterval(refreshLive, 30 * 1000);
setInterval(() => { if (current === "f1" && !detail && !document.hidden) tickF1Countdown(); }, 1000);

// Refresh every 5 minutes while the app is open, and when you come back to it.
setInterval(() => { if (!document.hidden) show(); }, 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) show(); });

syncPageMenu();
show();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js", {updateViaCache:"none"}).catch(() => { /* app still works without it */ });
  });
}
