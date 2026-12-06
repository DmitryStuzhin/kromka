(() => {
  const apiUrl = value => window.kromkaApiUrl ? window.kromkaApiUrl(value) : value;
  const apiFetch = (url, options) => fetch(apiUrl(url), options);
  const safe = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plain = (v) => String(v ?? '').replace(/<[^>]*>/g, '').trim();
  const num = (v, fallback = 0) => { const n = Number(String(v ?? '').replace(/[^\d.+-]/g, '')); return Number.isFinite(n) ? n : fallback; };
  const norm = (v) => plain(v).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, '');
  const colors = ['#356d50', '#2f6b87', '#9a3542', '#4b5e93', '#5c853c', '#79543d', '#3a7380', '#704c83'];
  const aliases = {
    zenit: ['zenit', 'zenit st petersburg', 'зенит'],
    spartak: ['spartak moscow', 'spartak moskva', 'спартак москва', 'спартак'],
    cska: ['cska moscow', 'cska moskva', 'цска москва', 'цска'],
    lokomotiv: ['lokomotiv moscow', 'lokomotiv moskva', 'локомотив москва', 'локомотив'],
    dynamo: ['dynamo moscow', 'dinamo moscow', 'dinamo moskva', 'dynamo moskva', 'динамо москва', 'динамо москвы'],
    makhachkala: ['dynamo makhachkala', 'dinamo makhachkala', 'махачкала', 'динамо махачкала'],
    krasnodar: ['krasnodar', 'краснодар'], baltika: ['baltika', 'балтика'],
    orenburg: ['orenburg', 'газовик оренбург', 'оренбург'], rubin: ['rubin kazan', 'рубин казань', 'рубин'],
    krylia: ['krylia sovetov', 'krylya sovetov', 'крылья советов', 'крылья'], rostov: ['rostov', 'ростов'],
    akhmat: ['akhmat grozny', 'akhmat', 'ахмат грозный', 'ахмат'], akron: ['akron', 'akron tolyatti', 'akron togliatti', 'акрон тольятти', 'акрон'],
    fakel: ['fakel voronezh', 'fakel', 'факел воронеж', 'факел'], sochi: ['sochi', 'сочи'],
    pari: ['pari nn', 'parinn', 'пари нн', 'нижний новгород'], rodina: ['rodina', 'родина']
  };
  const translated = {
    zenit: ['Зенит', 'Зенит', 'Санкт-Петербург'], spartak: ['Спартак Москва', 'Спартак М', 'Москва'],
    cska: ['ЦСКА', 'ЦСКА', 'Москва'], lokomotiv: ['Локомотив', 'Локомотив', 'Москва'],
    dynamo: ['Динамо Москва', 'Динамо М', 'Москва'], makhachkala: ['Динамо Махачкала', 'Динамо Мх', 'Махачкала'],
    krasnodar: ['Краснодар', 'Краснодар', 'Краснодар'], baltika: ['Балтика', 'Балтика', 'Калининград'],
    orenburg: ['Оренбург', 'Оренбург', 'Оренбург'], rubin: ['Рубин Казань', 'Рубин', 'Казань'],
    krylia: ['Крылья Советов', 'Крылья', 'Самара'], rostov: ['Ростов', 'Ростов', 'Ростов-на-Дону'],
    akhmat: ['Ахмат', 'Ахмат', 'Грозный'], akron: ['Акрон', 'Акрон', 'Тольятти'],
    fakel: ['Факел', 'Факел', 'Воронеж'], sochi: ['Сочи', 'Сочи', 'Сочи'],
    pari: ['Пари НН', 'Пари НН', 'Нижний Новгород'], rodina: ['Родина', 'Родина', 'Москва']
  };
  const keyAliases = new Map();
  Object.entries(aliases).forEach(([key, values]) => values.forEach((value) => keyAliases.set(norm(value), key)));
  const idToKey = new Map();

  function getDateKey(value) {
    const raw = String(value ?? '');
    const direct = raw.match(/^\d{4}-\d{2}-\d{2}$/)?.[0];
    if (direct) return direct;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return '';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(parsed).map((p) => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  function shiftDate(iso, days) { return shiftDateKey(iso, days); }
  function fmtDate(iso, options = { day: '2-digit', month: 'long' }) { return iso ? new Intl.DateTimeFormat('ru-RU', options).format(new Date(`${iso}T12:00:00`)) : 'ДАТА НЕ УКАЗАНА'; }
  function findArray(value, keys, depth = 0) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== 'object' || depth > 8) return [];
    for (const key of keys) if (Array.isArray(value[key])) return value[key];
    for (const key of ['data', 'result', 'response', 'league', 'standings', 'fixtures', 'results', 'groups', 'entries']) {
      if (value[key] && typeof value[key] === 'object') { const found = findArray(value[key], keys, depth + 1); if (found.length) return found; }
    }
    for (const child of Object.values(value)) { if (child && typeof child === 'object') { const found = findArray(child, keys, depth + 1); if (found.length) return found; } }
    return [];
  }
  function nameOf(v) { return typeof v === 'string' ? v : v?.name || v?.displayName || v?.shortName || v?.team?.name || v?.club?.name || ''; }
  function mediaUrl(value) {
    try {
      const url = new URL(String(value || ''));
      if (url.protocol !== 'https:' || url.username || url.password) return '';
      if (url.hostname === 'media.goal-api.com') return url.href;
      return url.hostname === 'media.api-sports.io' && /^\/football\/players\/\d+\.png$/.test(url.pathname) ? url.href : '';
    } catch { return ''; }
  }
  function keyFor(name, id) {
    // Keep the two Dynamo clubs distinct even if a provider shortens their names.
    if (String(id) === 'cmr7uolsy8mghrx06jog9s5dt') return 'dynamo';
    if (String(id) === 'cmr7uolt08mgjrx06xj1x745j') return 'makhachkala';
    if (String(id) === 'cmr7uolsj8mg9rx06lps3j1ye') return 'akron';
    if (idToKey.has(String(id))) return idToKey.get(String(id));
    const n = norm(name);
    if (keyAliases.has(n)) return keyAliases.get(n);
    for (const [alias, key] of keyAliases) if (alias.length > 4 && n.includes(alias)) return key;
    const cleaned = String(id ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
    return `goal_${cleaned || n.slice(0, 22) || 'club'}`;
  }
  function teamKey(value, fallback = {}) {
    const source = value?.team || value?.club || value || {};
    const name = plain(nameOf(source) || fallback.name || 'Клуб');
    const id = source.id ?? source.teamId ?? source.team_id ?? fallback.id ?? name;
    const key = keyFor(name, id);
    idToKey.set(String(id), key);
    const badge = clubs[key]?.badge || mediaUrl(source.badge || source.logo || source.crest || source.image || fallback.badge || fallback.logo);
    if (!clubs[key]) {
      const local = translated[key];
      const shortName = plain(source.shortName || source.short_name || source.abbreviation || source.short || '');
      const city = plain(source.city || source.location || source.address?.city || local?.[2] || 'Россия');
      const rawColor = String(source.color || source.primaryColor || '').replace(/^#/, '');
      const color = /^[a-f\d]{6}$/i.test(rawColor) ? `#${rawColor}` : colors[Math.abs([...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0)) % colors.length];
      clubs[key] = { name: safe(local?.[0] || name), short: safe(local?.[1] || shortName || name), city: safe(city), abbr: safe(shortName.slice(0, 3) || name.slice(0, 3)), color, text: '#fff', apiId: String(id), logo: badge };
    }
    if (id) clubs[key].apiId = String(id);
    if (badge) clubs[key].logo = badge;
    return key;
  }
  function scalar(v) { if (v === null || v === undefined || v === '') return null; if (typeof v === 'object') v = v.value ?? v.current ?? v.total ?? v.goals; const n = Number(v); return Number.isFinite(n) ? n : null; }
  function scoreSide(item, side) {
    const sideObj = item[side] && typeof item[side] === 'object' ? item[side] : {};
    const score = item.score || item.scores || item.result || {};
    for (const v of [item[`${side}Score`], item[`${side}_score`], item[`${side}Goals`], item[`${side}_goals`], item[`${side}TeamScore`], item[`${side}TeamFtScore`], sideObj.score, sideObj.goals, item.goals?.[side], score[side], score[`${side}Score`], score.fullTime?.[side], score.fulltime?.[side], score.current?.[side], score.total?.[side]]) { const n = scalar(v); if (n !== null) return Math.trunc(n); }
    return null;
  }
  function statusString(value) {
    if (value && typeof value === 'object') return [value.state, value.status, value.name, value.short, value.code, value.description, value.type?.name, value.type?.state].filter(Boolean).join(' ').toLowerCase();
    return String(value ?? '').toLowerCase();
  }
  function statusOf(item) {
    const s = statusString(item.status || item.state || item.matchStatus || item.match_status || item.fixtureStatus);
    if (['live', 'in_play', 'inplay', 'inprogress', 'in progress', 'playing', '1h', '2h', 'half_time', 'ht', 'extra_time'].some((x) => s.includes(x))) return 'live';
    if (['finished', 'full_time', 'fulltime', 'complete', 'completed', 'ft', 'ended'].some((x) => s.includes(x))) return 'finished';
    return 'soon';
  }
  function roundOf(value) {
    const label = value && typeof value === 'object' ? value.number ?? value.matchday ?? value.round ?? value.name : value;
    const round = Number(String(label ?? '').trim().match(/^(?:(?:round|matchday|тур)\s*[-: ]?\s*)?(\d{1,2})$/iu)?.[1]);
    return round >= 1 && round <= 30 ? round : null;
  }
  const toEvents = (item) => window.rplMatchInsights?.toEvents(item) || [];
  const toStats = (item) => window.rplMatchInsights?.toStats(item) || [];
  const normalizeEventsPayload = (payload) => window.rplMatchInsights?.normalizeEventsPayload(payload) || [];
  const normalizeStatsPayload = (payload) => window.rplMatchInsights?.normalizeStatsPayload(payload) || [];
  function fixture(item, index) {
    const homeRaw = item.homeTeam || item.home_team || item.home || item.teams?.home || item.participants?.[0] || {};
    const awayRaw = item.awayTeam || item.away_team || item.away || item.teams?.away || item.participants?.[1] || {};
    const home = teamKey(homeRaw, { name: 'Хозяева', id: item.homeTeamId || `home-${index}`, badge: item.teamHomeBadge });
    const away = teamKey(awayRaw, { name: 'Гости', id: item.awayTeamId || `away-${index}`, badge: item.teamAwayBadge });
    const dateRaw = item.kickoffUtc || item.kickoff_utc || item.matchDate || item.kickoff || item.kickoffAt || item.kickoff_at || item.utcDate || item.datetime || item.startTime || item.start_time || item.date || '';
    const iso = getDateKey(dateRaw);
    const status = statusOf(item);
    const hs = scoreSide(item, 'home'); const as = scoreSide(item, 'away');
    const clock = window.rplMatchInsights?.matchClock(item) || '';
    const minute = clock === 'Перерыв' ? clock : clock ? `${clock}′` : 'LIVE';
    const kick = dateRaw && String(dateRaw).includes('T') ? new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' }).format(new Date(dateRaw)) : String(item.matchTime || item.time || item.kickoffTime || item.kickoff_time || '').slice(0, 5);
    const r = roundOf(item.matchRound ?? item.round ?? item.matchday ?? item.week);
    const key = String(item.id || item.fixtureId || item.fixture_id || item.matchId || `goal-${index}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    return { id: safe(key), day: calendarDates.indexOf(iso), round: r, date: safe(fmtDate(iso).toUpperCase() + (r ? ` · ТУР ${r}` : '')), dateKey: iso, kickoff: kick, home, away, homeFormation: plain(item.homeTeamSystem || item.homeFormation || ''), awayFormation: plain(item.awayTeamSystem || item.awayFormation || ''), score: status === 'soon' ? (kick || 'ВРЕМЯ НЕ УКАЗАНО') : `${hs ?? '—'} : ${as ?? '—'}`, status, time: safe(status === 'live' ? minute : status === 'finished' ? 'ЗАВЕРШЁН' : `НАЧАЛО В ${kick || '—'}`), venue: safe(plain(item.matchStadium || item.venue?.name || item.venue?.fullName || item.stadium?.name || item.venue || '')), events: toEvents(item), stats: toStats(item) };
  }
  function standing(row) {
    const source = row.team || row.club || row.participant || row;
    const key = teamKey(source, { name: 'Клуб', id: row.teamId || row.team_id || row.position || row.rank });
    const played = num(row.overallLeaguePlayed ?? row.played ?? row.playedGames ?? row.played_games ?? row.matches ?? row.overall?.played ?? row.all?.played);
    const won = num(row.overallLeagueW ?? row.won ?? row.wins ?? row.overall?.won ?? row.all?.won);
    const drawn = num(row.overallLeagueD ?? row.drawn ?? row.draws ?? row.overall?.drawn ?? row.all?.drawn);
    const lost = num(row.overallLeagueL ?? row.lost ?? row.losses ?? row.overall?.lost ?? row.all?.lost);
    const gf = num(row.overallLeagueGF ?? row.goalsFor ?? row.goals_for ?? row.goalsScored ?? row.gf ?? row.overall?.goalsFor ?? row.all?.goalsFor);
    const ga = num(row.overallLeagueGA ?? row.goalsAgainst ?? row.goals_against ?? row.goalsConceded ?? row.ga ?? row.overall?.goalsAgainst ?? row.all?.goalsAgainst);
    const points = num(row.overallLeaguePTS ?? row.points ?? row.pts ?? row.score ?? row.pointsTotal);
    return [key, played, won, drawn, lost, `${gf}–${ga}`, points];
  }
  let liveEventSource = null;
  function setDataRibbon(error = false) {
    const strip = document.querySelector('.prototype-strip');
    if (!strip) return;
    const savedAt = window.kromkaOfflineSavedAt;
    const text = window.kromkaOffline && savedAt ? `Кромка · Сохранено ${new Date(savedAt).toLocaleString('ru-RU')}` : window.isLiveData ? 'Кромка · РПЛ' : error ? 'Кромка · Демо — данные не загружены' : 'Кромка · Загружаем матчи';
    strip.innerHTML = `<span><i class="dot"></i>${text}</span>`;
  }
  function applyGoalLiveUpdate(update) {
    if (!update || update.provider !== 'GOAL API') return;
    const match = matches.find((entry) => String(entry.id) === String(update.fixtureId));
    if (!match) return;
    let changed = false;
    if (Number.isInteger(update.homeScore) && update.homeScore >= 0 && Number.isInteger(update.awayScore) && update.awayScore >= 0) {
      const nextScore = `${update.homeScore} : ${update.awayScore}`;
      if (match.score !== nextScore) { match.score = nextScore; changed = true; }
    }
    if (update.status === 'live') {
      if (match.status !== 'live') { match.status = 'live'; changed = true; }
      if (match.time !== 'Перерыв' && !/^\d{1,3}(?:\+\d{0,2})?′$/.test(match.time)) { match.time = 'LIVE'; changed = true; }
    }
    if (update.status === 'finished' && match.status !== 'finished') { match.status = 'finished'; match.time = 'ЗАВЕРШЁН'; changed = true; }
    if (update.status !== 'finished' && typeof update.minute === 'string' && (update.minute === 'Перерыв' || /^\d{1,3}(?:\+\d{0,2})?$/.test(update.minute))) {
      const nextTime = update.minute === 'Перерыв' ? update.minute : `${update.minute}′`;
      if (match.time !== nextTime) { match.time = nextTime; changed = true; }
    }
    if (!changed) return;
    window.dataFreshAt = update.receivedAt || new Date().toISOString();
    if (sheet) {
      const modal = [...sheet.querySelectorAll('[data-live-match]')].find((node) => node.dataset.liveMatch === String(match.id));
      if (modal) {
        const score = modal.querySelector('.score');
        if (score) { score.textContent = match.score; score.classList.toggle('upcoming', match.status === 'soon'); }
        const top = modal.querySelector('.match-top');
        if (top) top.innerHTML = `<span class="match-round">ТУР ${match.round} · РПЛ</span>${statusText(match)}`;
      }
    }
    setDataRibbon();
    render();
  }
  function startLiveStream() {
    if (liveEventSource || typeof EventSource === 'undefined') return;
    liveEventSource = new EventSource(apiUrl('/api/live-stream'));
    liveEventSource.addEventListener('state', (event) => {
      try { const state = JSON.parse(event.data); window.goalLiveStreamState = state.state || 'idle'; window.goalLiveStreamProvider = state.provider || 'GOAL API'; }
      catch { window.goalLiveStreamState = 'reconnecting'; }
      setDataRibbon();
    });
    liveEventSource.addEventListener('fixture', (event) => {
      try { applyGoalLiveUpdate(JSON.parse(event.data)); }
      catch (error) { console.warn('GOAL live update could not be applied:', error); }
    });
    liveEventSource.addEventListener('error', () => {
      if (window.goalLiveStreamState === 'connected') window.goalLiveStreamState = 'reconnecting';
      setDataRibbon();
    });
  }
  function liveTablePage() {
    return `<div class="page-head"><div><div class="page-kicker">СЕЗОН 2026/27</div><h1 class="page-title">Таблица</h1></div><div class="page-date">ОБЩАЯ<br>ТУРНИРНАЯ</div></div><div class="table-bar"><div class="table-title">РПЛ</div><div class="table-snapshot">ОБЩАЯ<br>ТУРНИРНАЯ</div></div><div class="table-wrap"><table class="standings"><thead><tr><th style="width:31px">№</th><th style="text-align:left">КЛУБ</th><th style="width:31px">И</th><th style="width:40px">Р/М</th><th style="width:42px">О</th></tr></thead><tbody>${standings.map((row, i) => `<tr class="${window.standingZone?.(i+1) || ''} ${selectedClub === row[0] ? 'selected-row' : ''}" data-club-row="${safe(row[0])}"><td class="pos">${i + 1}</td><td class="club-cell"><div class="club-inline">${clubBadge(row[0])}<span class="club-name">${safe(clubs[row[0]]?.short || row[0])}</span></div></td><td>${safe(row[1])}</td><td>${safe(row[5])}</td><td class="points">${safe(row[6])}</td></tr>`).join('')}</tbody></table>${window.standingsLegend?.() || ''}</div><div class="section-heading"><h2>Лидер таблицы</h2><span class="micro">ПО ОЧКАМ</span></div><div class="data-tile"><b>${standings[0] ? safe(clubs[standings[0][0]]?.short || '—') : '—'}</b><span>${standings[0] ? `${safe(standings[0][6])} очков` : 'Данные пока не получены'}</span></div>${typeof comparisonCard === 'function' ? comparisonCard() : ''}`;
  }
  const squadCache = new Map();
  const squadMetaCache = new Map();
  const squadPending = new Set();
  const lineupCache = new Map();
  const lineupPending = new Set();
  const detailRequests = new Map();
  const warmed = new Map();
  const matchInsightsCache = new Map();
  const matchInsightsPending = new Map();
  const positionNames = { Goalkeepers: 'Вратари', Defenders: 'Защитники', Midfielders: 'Полузащитники', Forwards: 'Нападающие' };
  function playerName(player) { return plain(player?.name || player?.lineupPlayer || player?.displayName || 'Игрок'); }
  function playerPhotoUrl(value) {
    const input = String(value || '');
    if (window.kromkaNative && /^https:\/\/tokenapp\.ru\/api\/player-portraits\/[a-z0-9-]{1,100}\/[a-z0-9]{8}$/i.test(input)) return input;
    return /^\/api\/player-portraits\/[a-z0-9-]{1,100}\/[a-z0-9]{8}$/i.test(input) ? apiUrl(input) : mediaUrl(input);
  }
  window.rplPlayerPhotoUrl = playerPhotoUrl;
  function playerPhoto(player) {
    return playerPhotoUrl(player?.image || player?.playerImage || player?.photo || player?.avatar) || playerPhotoUrl(player?.portraitPath);
  }
  const portraitIdentity = player => String(player?.profileId || player?.playerId || player?.id || '');
  function playerAvatar(player, size = '') {
    const name = playerName(player);
    const image = playerPhoto(player);
    const initials = name.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] || '').join('').toUpperCase() || '•';
    const source = window.imageSourceAttributes?.(image, portraitIdentity(player)) || `src="${safe(image)}"`;
    return `<span class="player-avatar ${size} no-photo">${image ? `<img ${source} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.parentElement.classList.remove('no-photo')" onerror="this.hidden=true">` : ''}<span class="avatar-fallback" aria-hidden="true">${safe(initials)}</span></span>`;
  }
  function playerProfileAttrs(player, clubKey) {
    const role = window.rplLineupLayout?.roles[player?.tacticalRole]?.[1];
    return `data-player-profile data-player-name="${safe(playerName(player))}" data-player-id="${safe(player?.profileId || player?.id || player?.playerId || '')}" data-player-number="${safe(player?.lineupNumber || player?.number || '')}" data-player-position="${safe(role || player?.playerPosition || player?.position || player?.type || '')}" data-player-age="${safe(player?.age || '')}" data-player-photo="${safe(playerPhoto(player))}" data-player-team="${safe(clubKey || '')}"`;
  }
  function playerGroup(player) {
    const type = norm(player?.playerPosition || player?.type || player?.position || '');
    if (type.includes('goalkeeper') || type.includes('keeper') || type.includes('врат')) return 'keepers';
    if (type.includes('defender') || type.includes('защит')) return 'defenders';
    if (type.includes('midfielder') || type.includes('полузащит')) return 'midfielders';
    if (type.includes('forward') || type.includes('striker') || type.includes('напада')) return 'forwards';
    return 'other';
  }
  function rosterMarkup(rows, meta = {}, clubKey = '') {
    if (!Array.isArray(rows) || !rows.length) return '<div class="empty-note">Состав пока не опубликован.</div>';
    const order = ['Goalkeepers', 'Defenders', 'Midfielders', 'Forwards', 'unknown'];
    const groups = new Map();
    for (const player of rows) { const type = player.type || 'unknown'; if (!groups.has(type)) groups.set(type, []); groups.get(type).push(player); }
    return `<div class="roster-summary">Игроков в составе: ${rows.length}</div>${[...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([type, players]) => `<section class="roster-group"><h3>${safe(positionNames[type] || (type === 'unknown' ? 'Позиция не указана' : type))} <span>${players.length}</span></h3><div class="squad-grid">${players.map((player) => `<button type="button" class="squad-player" ${playerProfileAttrs(player, clubKey)}>${playerAvatar(player)}<span class="squad-player-copy"><strong>${safe(playerName(player))}</strong><span>${player.number ? `№ ${safe(player.number)}` : ''}${player.age ? ` · ${safe(player.age)} лет` : ''}</span></span><span class="player-open-mark" aria-hidden="true">↗</span></button>`).join('')}</div></section>`).join('')}`;
  }
  function loadingMarkup(label, count = 3) {
    return `<div class="loading-state" role="status" aria-live="polite"><div class="loading-state-label">${safe(label)}</div><div class="loading-skeleton-stack">${Array.from({ length: count }, () => '<div class="skeleton-row" aria-hidden="true"></div>').join('')}</div></div>`;
  }
  const rosterPath = id => `/api/teams/${encodeURIComponent(id)}/players`;
  const lineupPath = id => `/api/fixtures/${encodeURIComponent(id)}/lineups`;
  const rosterRows = payload => Array.isArray(payload?.data) ? payload.data : findArray(payload, ['players', 'items', 'data']);
  function fetchDetail(path, valid) {
    if (!detailRequests.has(path)) {
      const request = (async () => {
        const response = await apiFetch(path, { cache: 'no-store', signal: globalThis.AbortSignal?.timeout?.(15_000) });
        if (!response.ok) throw new Error(`Detail HTTP ${response.status}`);
        const payload = await response.json();
        if (valid(payload)) void window.kromkaOfflineCache?.saveDetail(path, payload);
        return payload;
      })().finally(() => detailRequests.delete(path));
      detailRequests.set(path, request);
    }
    return detailRequests.get(path);
  }
  async function loadDetail(path, valid, ttl, show) {
    const snapshot = await window.kromkaOfflineCache?.readDetail(path);
    const saved = snapshot && valid(snapshot.payload) ? snapshot : null;
    if (saved) {
      show(saved.payload, true);
      if (!navigator.onLine || Date.now() - saved.at < ttl) return;
    }
    try {
      const payload = await fetchDetail(path, valid);
      if (!saved || valid(payload)) show(payload, false);
    } catch { if (!saved) show(null, false); }
  }
  async function loadClubSquad(clubKey) {
    const root = document.getElementById('clubSquad'); if (!root || !clubs[clubKey]) return;
    if (squadCache.has(clubKey)) { root.setAttribute('aria-busy', 'false'); root.innerHTML = rosterMarkup(squadCache.get(clubKey), squadMetaCache.get(clubKey), clubKey); return; }
    if (squadPending.has(clubKey)) return;
    const teamId = clubs[clubKey].apiId;
    if (!teamId) { root.innerHTML = '<div class="empty-note">Состав клуба пока недоступен.</div>'; return; }
    squadPending.add(clubKey);
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = loadingMarkup('Загружаем состав…', 3);
    try {
      await loadDetail(rosterPath(teamId), payload => rosterRows(payload).length, 10 * 60_000, (payload, saved) => {
        const rows = rosterRows(payload);
        const meta = { ...(payload?.portraitFallback || {}), provider: payload?.provider || 'GOAL API', supplementalProvider: payload?.supplementalProvider || '' };
        if (rows.length && !saved) { squadCache.set(clubKey, rows); squadMetaCache.set(clubKey, meta); }
        const current = document.getElementById('clubSquad');
        if (current && selectedClub === clubKey) {
          current.setAttribute('aria-busy', 'false');
          current.innerHTML = payload
            ? (saved ? '<p class="lineup-cache-note">Сохранённый состав</p>' : '') + rosterMarkup(rows, meta, clubKey)
            : '<div class="empty-note">Состав клуба сейчас недоступен. Попробуйте открыть клуб позже.</div>';
        }
      });
    }
    finally { squadPending.delete(clubKey); }
  }
  function lineupLists(team) {
    const entries = Object.entries(team || {}).filter(([, value]) => Array.isArray(value));
    const starters = team?.startingLineups || team?.starting_lineups || entries.find(([key]) => /starting|starter/i.test(key))?.[1] || [];
    const bench = team?.substitutes || team?.substitute || team?.bench || team?.substitutesBench || entries.find(([key]) => /substitut|bench/i.test(key))?.[1] || [];
    return { starters, bench };
  }
  function allLineupPlayers(payload) {
    const data = payload?.data || payload || {};
    return [data.home || data.homeTeam, data.away || data.awayTeam, payload?.prediction?.home, payload?.prediction?.away]
      .flatMap(side => { const { starters, bench } = lineupLists(side); return [...starters, ...bench]; });
  }
  function warmOfflineMedia() {
    const cache = window.kromkaOfflineCache;
    if (!cache || !window.isLiveData || !navigator.onLine) return;
    function warmOnce(key, action) {
      if (Date.now() - (warmed.get(key) || 0) < 15 * 60_000) return;
      warmed.set(key, Date.now());
      void Promise.resolve().then(action).catch(() => warmed.delete(key));
    }
    const portraits = players => cache.warmImages(players.map(player => [playerPhoto(player), portraitIdentity(player)]));
    warmOnce('crests', () => cache.warmImages(leagueClubIds().map(id => [clubCrestUrl(clubs[id]), id])));
    const club = clubs[myClubKey()];
    if (club?.apiId) {
      const path = rosterPath(club.apiId);
      warmOnce(path, async () => {
        await loadDetail(path, payload => rosterRows(payload).length, 10 * 60_000, payload => portraits(rosterRows(payload)));
      });
    }
    const today = moscowDateKey();
    const fixtures = matches.filter(match => match.dateKey === today && match.status !== 'soon')
      .sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live') || Number(isTrackedFixture(b)) - Number(isTrackedFixture(a)))
      .slice(0, 2);
    for (const match of fixtures) {
      const path = lineupPath(match.id);
      warmOnce(path, async () => {
        await loadDetail(path, payload => allLineupPlayers(payload).length, match.status === 'live' ? 60_000 : 24 * 60 * 60_000,
          payload => portraits(allLineupPlayers(payload)));
      });
    }
  }
  function formationOf(team, players, fallback) {
    const named = plain(team?.formation || team?.system || team?.teamSystem || fallback || '');
    return named ? named.replace(/\s+/g, '') : 'СХЕМА НЕ УКАЗАНА';
  }
  function formationRow(players, clubKey) {
    const layout=window.rplLineupLayout;
    return `<div class="formation-row">${players.map(player => {
      const role=layout?.roles[player.tacticalRole];
      return `<button type="button" class="formation-player" ${playerProfileAttrs(player, clubKey)}${role ? ` title="${safe(role[1])}"` : ''}>${playerAvatar(player, 'pitch-avatar')}<span class="formation-number">${safe(player.lineupNumber || player.number || '')}</span><small>${safe(playerName(player))}</small>${role ? `<span class="formation-role">${safe(role[0])}</span>` : ''}</button>`;
    }).join('')}</div>`;
  }
  function teamLineupMarkup(teamData, clubKey, fallbackFormation, predicted = false) {
    const { starters, bench } = lineupLists(teamData);
    if (!starters.length) return '<div class="empty-note">Стартовый состав этой команды ещё не опубликован.</div>';
    const formation = formationOf(teamData, starters, fallbackFormation);
    const layout=window.rplLineupLayout;
    const placed=!teamData.positionsUnavailable && layout?.placement(starters,formation);
    const grid = placed ? [...new Set(placed.map(p=>p.pitchSlot.row))].sort((a,b)=>b-a)
      .map(row=>placed.filter(p=>p.pitchSlot.row===row).sort((a,b)=>b.pitchSlot.column-a.pitchSlot.column)) : null;
    const unplaced = !grid ? `<p class="lineup-position-note">Данных о точных позициях пока недостаточно. ${predicted ? 'Ниже — кандидаты на старт.' : 'Ниже — стартовый состав.'}</p><div class="bench-list">${starters.map(player => `<button type="button" class="bench-player" ${playerProfileAttrs(player,clubKey)}>${playerAvatar(player,'bench-avatar')}<span>${safe(player.lineupNumber||player.number||'')} ${safe(playerName(player))}</span></button>`).join('')}</div>` : '';
    return `<section class="lineup-team${predicted ? ' predicted-team' : ''}"><div class="lineup-teamhead">${clubBadge(clubKey, 'lineup-crest')}<strong>${safe(clubs[clubKey]?.short || clubKey)}</strong>${predicted ? '<span class="predicted-label">Прогноз</span>' : ''}${grid ? `<span class="formation-badge">${safe(formation)}</span>` : ''}</div>
      ${grid ? `<div class="lineup-pitch" aria-label="Расстановка: ${safe(formation)}">${grid.map(row=>formationRow(row,clubKey)).join('')}</div>` : unplaced}
      ${predicted && grid ? '<p class="lineup-position-note">Позиции — по сыгранным матчам сезона. Состав — по игровым минутам.</p>' : ''}
      ${bench.length ? `<div class="bench-title">ЗАПАСНЫЕ · ${bench.length}</div><div class="bench-list">${bench.map(player=>`<button type="button" class="bench-player" ${playerProfileAttrs(player,clubKey)}>${playerAvatar(player,'bench-avatar')}<span>${safe(player.lineupNumber||player.number||'')} ${safe(playerName(player))}</span></button>`).join('')}</div>` : ''}</section>`;
  }
  function lineupsMarkup(payload, match) {
    const data = payload?.data || payload || {}; const home = data.home || data.homeTeam || {}; const away = data.away || data.awayTeam || {};
    const homeList = lineupLists(home).starters; const awayList = lineupLists(away).starters;
    const kickoff = Date.parse(`${match.dateKey}T${fixtureKickoff(match)}:00+03:00`);
    const canPredict = match.status === 'soon' && kickoff > Date.now();
    const prediction = canPredict && payload?.prediction?.basis === 'season-league-minutes' ? payload.prediction : null;
    if (!homeList.length && !awayList.length && !prediction) return `<div class="empty-note">${canPredict ? 'Составы пока не опубликованы. Данных для прогноза нет.' : 'Составы матча недоступны.'}</div>`;
    const team = (side, confirmed) => {
      const key = match[side];
      const projected = prediction?.[side];
      if (lineupLists(confirmed).starters.length || !projected) return teamLineupMarkup(confirmed, key, data[`${side}Formation`] || match[`${side}Formation`]);
      return teamLineupMarkup(projected, key, '', true);
    };
    const note = prediction ? '<p class="prediction-note">Предварительная расстановка. Травмы и дисквалификации не учтены.</p>' : '';
    return `${note}${team('home',home)}${team('away',away)}`;
  }
  async function loadLineups(match) {
    const root = document.getElementById('matchLineups'); if (!root) return;
    const cached = lineupCache.get(match.id);
    const status = match.status, ttl = status === 'finished' ? 24 * 60 * 60_000 : 60_000;
    const savedNote = '<p class="lineup-cache-note">Сохранённые составы</p>';
    if (cached?.status === status && Date.now() - cached.at < ttl) {
      root.setAttribute('aria-busy', 'false');
      root.innerHTML = lineupsMarkup(cached.payload, match);
      return;
    }
    if (lineupPending.has(match.id)) return;
    lineupPending.add(match.id);
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = loadingMarkup('Загружаем составы…', 4);
    try {
      await loadDetail(lineupPath(match.id), payload => allLineupPlayers(payload).length, 60_000, (payload, saved) => {
        if (payload && !saved) lineupCache.set(match.id, { at: Date.now(), status, payload });
        const current = document.getElementById('matchLineups');
        if (current && modalMatch?.id === match.id) {
          current.setAttribute('aria-busy', 'false');
          current.innerHTML = payload ? (saved ? savedNote : '') + lineupsMarkup(payload, modalMatch)
            : '<div class="empty-note">Составы матча сейчас недоступны. Попробуйте позже.</div>';
        }
      });
    }
    finally { lineupPending.delete(match.id); }
  }
  function applyMatchInsights(match, result) {
    const contentChanged=(result.events?.ok&&(JSON.stringify(match.events)!==JSON.stringify(result.events.rows)||(result.events.records&&JSON.stringify(match.eventDetails)!==JSON.stringify(result.events.records))))||(result.statistics?.ok&&JSON.stringify(match.stats)!==JSON.stringify(result.statistics.rows));
    if (result.events?.ok) {
      match.events = result.events.rows;
      if (result.events.records) match.eventDetails = result.events.records;
    }
    if (result.statistics?.ok) match.stats = result.statistics.rows;
    if (result.events?.ok) match.eventsProvider = result.events.provider;
    if (result.statistics?.ok) match.statisticsProvider = result.statistics.provider;
    const nextStatus = {...match.detailDataStatus};
    for(const resource of ['events','statistics'])if(result[resource])nextStatus[resource]=result[resource].ok?(result[resource].rows.length?'loaded':'empty'):'failed';
    const changed = contentChanged || match.detailDataStatus?.events !== nextStatus.events || match.detailDataStatus?.statistics !== nextStatus.statistics;
    match.detailDataStatus = nextStatus;
    return changed;
  }
  async function loadMatchInsights(match, {eventsOnly=false} = {}) {
    if (!match || match.status === 'soon') return;
    const id = String(match.id);
    const cached = matchInsightsCache.get(id);
    const resources=eventsOnly?['events']:['events','statistics'];
    const updatePreview=()=>{document.querySelectorAll('.matchday-open[data-match]').forEach(button=>{if(button.dataset.match===id){const preview=button.querySelector('.live-flow');if(preview)preview.outerHTML=window.rplMatchPresentation?.liveProgress(match)||''}})};
    const now = Date.now();
    const cacheTtl = match.status === 'finished' ? 5 * 60_000 : 15_000;
    // Keep already received events visible while another resource is still loading.
    if (cached && now - cached.at < cacheTtl && applyMatchInsights(match, cached)) window.refreshDetailedMatch?.(id);
    if (cached && resources.every(resource=>cached[resource]) && now - cached.at < cacheTtl) { if (applyMatchInsights(match, cached)) window.refreshDetailedMatch?.(id); updatePreview(); return; }
    if (matchInsightsPending.has(id)) {await matchInsightsPending.get(id);return loadMatchInsights(match,{eventsOnly});}
    const request = (async () => {
      const result = { at: Date.now(), events: null, statistics: null };
      await Promise.all(resources.map(async (resource) => {
        try {
          const response = await apiFetch(`/api/fixtures/${encodeURIComponent(id)}/${resource}`, { cache: 'no-store' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          result[resource] = { ok: true, provider: payload.provider || 'GOAL API', rows: resource === 'events' ? normalizeEventsPayload(payload) : normalizeStatsPayload(payload), ...(resource === 'events' ? { records: window.rplMatchInsights.eventRecords(payload) } : {}) };
        } catch {
          result[resource] = { ok: false, rows: [] };
        }
        matchInsightsCache.set(id, { ...result, at: Date.now() });
        if (applyMatchInsights(match, { [resource]: result[resource] })) window.refreshDetailedMatch?.(id);
        updatePreview();
      }));
      result.at = Date.now();
      matchInsightsCache.set(id, result);
      if (applyMatchInsights(match, result)) window.refreshDetailedMatch?.(id);
      updatePreview();
    })();
    matchInsightsPending.set(id, request);
    try { await request; }
    finally { if (matchInsightsPending.get(id) === request) matchInsightsPending.delete(id); }
  }
  function liveClubPageRoster() {
    const clubKey = selectedClub;
    const roster = `<div id="clubSquad" class="club-squad">${squadCache.has(clubKey) ? rosterMarkup(squadCache.get(clubKey), squadMetaCache.get(clubKey), clubKey) : '<div class="empty-note">Загружаем состав…</div>'}</div>`;
    if (clubSection === 'состав') setTimeout(() => { if (selectedClub === clubKey) loadClubSquad(clubKey); }, 0);
    return clubProfilePage(roster);
  }
  function liveOpenMatch(id) {
    const m = matches.find((entry) => String(entry.id) === String(id)); if (!m) return; modalMatch = m;
    const h = clubs[m.home], a = clubs[m.away]; if (!h || !a) return;
    const events = m.events.length ? m.events.map((e) => `<div class="event-row"><span class="event-time">${safe(e[0])}</span><span class="event-main">${safe(e[1])}</span><span class="event-side">${safe(e[2])}</span></div>`).join('') : '<div class="empty-note">События этого матча пока недоступны.</div>';
    const stats = m.stats.length ? m.stats.map((s) => {
      const homeValue = Number.isFinite(Number(s[3])) ? Number(s[3]) : Number(s[1]) || 0;
      const awayValue = Number.isFinite(Number(s[4])) ? Number(s[4]) : Number(s[2]) || 0;
      const sum = Math.max(0, homeValue) + Math.max(0, awayValue);
      const homeShare = sum ? Math.max(0, homeValue) / sum * 100 : 50;
      return `<div class="stat-row"><span>${safe(s[1])}</span><div><div class="stat-label">${safe(s[0])}</div><div class="stat-track"><div class="stat-fill" style="width:${homeShare}%"></div></div></div><span>${safe(s[2])}</span></div>`;
    }).join('') : '<div class="empty-note">Статистика матча пока недоступна.</div>';
    sheet.innerHTML = `<div class="sheet-handle"></div><div class="sheet-head"><div><h2>Матч-центр</h2><p>${m.date} · ${m.venue || 'Стадион не указан'}</p></div><button class="close-button" data-close>×</button></div><div class="match-card" data-live-match="${safe(m.id)}" style="cursor:default"><div class="match-top"><span class="match-round">ТУР ${m.round} · РПЛ</span>${statusText(m)}</div><div class="match-row"><div class="team-side">${clubBadge(m.home)}<span class="team-name">${safe(h.short)}</span></div><div class="score ${m.status === 'soon' ? 'upcoming' : ''}">${safe(m.score)}</div><div class="team-side away"><span class="team-name">${safe(a.short)}</span>${clubBadge(m.away)}</div></div><div class="match-foot"><span class="venue">${safe(m.venue || 'Стадион не указан')}</span><span>РПЛ</span></div></div><div class="section-heading"><h2>Составы и схемы</h2><span class="micro">Кромка</span></div><div id="matchLineups" class="match-lineups"><div class="empty-note">Составы запрашиваются при открытии матча.</div></div><div class="section-heading"><h2>События</h2><span class="micro">${m.events.length ? `${m.events.length} ЭПИЗОДА` : 'НЕТ ДАННЫХ'}</span></div>${events}<div class="section-heading"><h2>Цифры матча</h2><span class="micro">${m.stats.length ? 'РПЛ' : 'НЕ В ОТВЕТЕ'}</span></div><div class="stats-block">${stats}</div><div class="empty-note"></div>`;
    openOverlay();
    loadLineups(m);
  }
  function applyPayload(payload) {
    const fixtureRows = findArray(payload.fixtures || payload.matches || payload, ['fixtures', 'matches', 'items', 'results', 'data']);
    const tableRows = findArray(payload.standings || {}, ['standings', 'table', 'entries', 'rows', 'data']);
    const hasFixtureArray = Array.isArray(payload.fixtures) || Array.isArray(payload.fixtures?.data) || Array.isArray(payload.matches) || Array.isArray(payload.matches?.data);
    if (!hasFixtureArray || !tableRows.length) throw new Error('Unexpected RPL data response shape');
    const newMatches = fixtureRows.map(fixture).filter((m) => m.dateKey).sort((a, b) => a.dateKey.localeCompare(b.dateKey) || (fixtureKickoff(a) || '99:99').localeCompare(fixtureKickoff(b) || '99:99'));
    const newTable = tableRows.map(standing);
    migrateFollowedClubKeys(id => idToKey.get(String(id).replace(/^goal_/, '')) || id);
    if (fixtureRows.length && !newMatches.length) throw new Error('RPL fixture dates could not be parsed');
    matches.splice(0, matches.length, ...newMatches);
    if (newMatches.length) {
      const current = newMatches.find((m) => m.status === 'live') || newMatches.find((m) => m.status === 'soon' && m.dateKey >= moscowDateKey()) || newMatches[0];
      window.apiRound = current?.round || 13; round = window.apiRound;
    } else { window.apiRound = 13; round = 13; }
    standings.splice(0, standings.length, ...newTable);
    window.rplDataProvider = payload.provider || 'GOAL API';
    window.rplStandingsProvider = payload.standingsProvider || payload.provider || 'GOAL API';
    window.rplGoalApiConfigured = Boolean(window.rplGoalApiConfigured || payload.supplementalProvider || payload.provider === 'GOAL API');
    window.kromkaInitialLoading = false;
    window.isLiveData = true; window.dataFreshAt = payload.fetchedAt || new Date().toISOString(); window.fixtureHistoryComplete = payload.fixtureHistoryComplete !== false;
    window.tablePage = liveTablePage; window.clubPage = liveClubPageRoster; window.openMatch = liveOpenMatch;
    window.loadMatchLineups = loadLineups;
    window.loadMatchInsights = loadMatchInsights;
    window.installDetailedMatchLayer?.();
    startLiveStream();
    setDataRibbon(); render();
    document.dispatchEvent(new Event('kromka:data-ready'));
  }
  function setRefreshBusy(busy) {
    const button = document.getElementById('refreshBtn');
    button?.classList.toggle('is-loading', busy);
    button?.setAttribute('aria-busy', busy ? 'true' : 'false');
    button?.setAttribute('title', busy ? 'Обновляем данные' : 'Обновить данные');
    document.querySelector('.prototype-strip')?.classList.toggle('is-syncing', busy);
  }
  const usesOfflineData = Boolean(window.kromkaNative || window.kromkaOfflineCache);
  let refreshPending = null;
  async function refresh({ quiet = false } = {}) {
    if (refreshPending) return refreshPending;
    setRefreshBusy(true);
    const request = (async () => {
      const response = await apiFetch(`/api/rpl?season=${encodeURIComponent(window.rplSeason || '2026')}&_=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`RPL data source ${response.status}`);
      const payload = await response.json();
      window.kromkaOffline = false;
      window.kromkaOfflineSavedAt = Date.now();
      applyPayload(payload);
      if (usesOfflineData) {
        try { localStorage.setItem('kromka:offline-season', JSON.stringify({savedAt:Date.now(),payload})); } catch { /* Storage can be full or unavailable. */ }
        warmOfflineMedia();
      }
      if (!quiet) showToast('Данные обновлены');
    })();
    refreshPending = request;
    try { return await request; }
    catch (error) {
      if (usesOfflineData && window.isLiveData) { window.kromkaOffline = true; setDataRibbon(true); }
      throw error;
    }
    finally { if (refreshPending === request) refreshPending = null; setRefreshBusy(false); }
  }

  window.isLiveData = false; window.goalLiveStreamState = 'idle'; window.apiRound = 13; window.rplSeason = '2026';
  window.rplClubKeyForName = (name) => keyFor(name, '');
  window.rplDataProvider = 'Flashscore'; window.rplStandingsProvider = 'Flashscore'; window.rplGoalApiConfigured = false;
  if (usesOfflineData) {
    try {
      const saved = JSON.parse(localStorage.getItem('kromka:offline-season') || 'null');
      if (saved?.payload && Number.isFinite(saved.savedAt)) {
        window.kromkaOfflineSavedAt = saved.savedAt;
        window.kromkaOffline = true;
        applyPayload(saved.payload);
      }
    } catch { /* Invalid cache must not prevent startup. */ }
  }
  setDataRibbon();
  setRefreshBusy(true);
  function finishInitialLoad() {
    if (!window.kromkaInitialLoading) return;
    window.kromkaInitialLoading = false;
    if (tab === 'today') render();
  }
  if (window.kromkaInitialLoading) setTimeout(finishInitialLoad, 3200);
  if (window.kromkaOfflineCache) {
    document.addEventListener('kromka:selection', warmOfflineMedia);
    window.addEventListener('online', () => {
      warmed.clear();
      refresh({ quiet: true }).catch(() => setDataRibbon(true));
    });
  }
  window.refreshGoalData = () => refresh().catch(() => showToast(window.isLiveData ? 'Не удалось обновить данные' : 'Источники данных недоступны; показано демо'));
  apiFetch('/api/status', { cache: 'no-store' }).then((r) => r.ok ? r.json() : ({ configured: false })).then((status) => {
    window.rplDataProvider = status.provider || 'GOAL API';
    window.rplStandingsProvider = status.standingsProvider || status.provider || 'GOAL API';
    window.rplGoalApiConfigured = Boolean(status.goalApiConfigured);
    if (!status.configured) { setDataRibbon(true); return; }
    window.rplSeason = status.season || '2026';
    const seasonLabel = document.getElementById('brand-season');
    if (seasonLabel && /^\d{4}$/.test(String(window.rplSeason))) seasonLabel.textContent = `РПЛ · ${window.rplSeason}/${String(Number(window.rplSeason) + 1).slice(-2)}`;
    return refresh({ quiet: true }).catch((error) => { console.warn('RPL data providers unavailable; retaining explicit demo view', error); setDataRibbon(true); render(); });
  }).catch(() => setDataRibbon(true)).finally(() => { finishInitialLoad(); if (!refreshPending) setRefreshBusy(false); });
  setInterval(() => { if (window.isLiveData && document.visibilityState === 'visible') refresh({ quiet: true }).catch(() => console.warn('Не удалось обновить данные матчей')); }, 30 * 1000);
  if (!window.kromkaNative && 'serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch((e) => console.warn('PWA worker unavailable', e));
})();
