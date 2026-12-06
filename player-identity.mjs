export function nameTokens(value) {
  const transliteration = { а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'e', ж:'zh', з:'z', и:'i', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f', х:'kh', ц:'ts', ч:'ch', ш:'sh', щ:'shch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya' };
  const latin = String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[а-яё]/g, (letter) => transliteration[letter] ?? letter);
  return latin.split(/[^a-z0-9]+/).filter(Boolean);
}
export function playerNameKey(player) {
  return nameTokens(player?.name || player?.lineupPlayer || player?.displayName || player?.n)
    .map(token => token.replace(/(?:iy|ii)$/, 'y')).sort().join(' ');
}

export function uniquePlayers(players) {
  const unique = [];
  for (const player of players) {
    if (!player) continue;
    const existing = unique.find(other => samePlayer(player, other));
    if (!existing) { unique.push({ ...player }); continue; }
    for (const [field, value] of Object.entries(player)) {
      if ((existing[field] == null || existing[field] === '') && value != null && value !== '') existing[field] = value;
    }
  }
  return unique;
}

export function samePlayer(first, second) {
  const ids = playerIds(first);
  if (playerIds(second).some(id => ids.includes(id))) return true;
  const name = playerNameKey(first);
  const numberOf = player => player.lineupNumber || player.number || player.no;
  const firstNumber = numberOf(first);
  const secondNumber = numberOf(second);
  return Boolean(name && name === playerNameKey(second) && (!firstNumber || !secondNumber || String(firstNumber) === String(secondNumber)));
}

function playerIds(player) {
  return [player.profileId, player.playerId, player.playerKey, player.id].map(value => String(value ?? '')).filter(Boolean);
}
