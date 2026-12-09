// TrillFlix Scoring Engine — deterministic, zero-dependency, safe per-profile customization

export const DEFAULT_LENS_WEIGHTS = {
  tacticalStakes: 1.0,
  investigativeBrain: 1.0,
  worldCraft: 1.0,
  darkEdge: 1.0,
  hiddenTruth: 1.0,
  bingeDepth: 1.0,
};

export const LENS_KEYWORDS = {
  tacticalStakes: [
    'heist', 'prison', 'cartel', 'mafia', 'gangster', 'escape', 'survival', 'death game',
    'outlaw', 'crime', 'undercover', 'conspiracy', 'revenge', 'assassin', 'thriller', 'battle royale',
  ],
  investigativeBrain: [
    'detective', 'investigation', 'cold case', 'murder mystery', 'whodunit', 'serial killer',
    'prosecutor', 'forensic', 'police detective', 'mystery', 'psychological', 'profiling', 'deduction',
  ],
  worldCraft: [
    'palace intrigue', 'imperial court', 'royal court', 'historical', 'period drama', 'period piece',
    'joseon', 'ancient china', 'samurai', 'wuxia', 'xianxia', 'martial arts', 'dark fantasy', 'cyberpunk',
    'time travel', 'time loop', 'dystopia', 'adult animation', 'seinen',
  ],
  darkEdge: [
    'horror', 'supernatural', 'folk horror', 'gothic horror', 'zombie', 'vampire', 'demon',
    'lovecraftian', 'psychological horror', 'ghost', 'haunted', 'occult', 'gritty', 'noir', 'neo-noir',
  ],
  hiddenTruth: [
    'documentary', 'cult', 'scandal', 'corruption', 'cover-up', 'true crime', 'vatican',
    'wiretapping', 'controversy', 'investigation', 'whistleblower', 'justice', 'trial',
  ],
  slopRisk: [
    'world war ii', 'nazi', 'holocaust', 'ww2', 'reality', 'cooking', 'baking', 'dating',
    'teen romance', 'high school romance', 'sitcom', 'talk show', 'stand-up', 'propaganda',
  ],
};

const LENS_LABELS = {
  tacticalStakes: 'Tactical Stakes',
  investigativeBrain: 'Investigative Mind',
  worldCraft: 'Rich World-Craft',
  darkEdge: 'Dark / Horror Edge',
  hiddenTruth: 'Hidden History',
  bingeDepth: 'Long-Arc Depth',
};

// Strictly validate & clamp custom agent-tuned scoring so malformed input can never break scoring
export function sanitizeCustomScoring(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const weights = { ...DEFAULT_LENS_WEIGHTS };
  if (raw.lensWeights && typeof raw.lensWeights === 'object') {
    for (const k of Object.keys(DEFAULT_LENS_WEIGHTS)) {
      const n = Number(raw.lensWeights[k]);
      if (Number.isFinite(n)) {
        weights[k] = Math.round(Math.max(0, Math.min(2.0, n)) * 100) / 100;
      }
    }
  }
  const cleanList = (arr) =>
    Array.isArray(arr)
      ? arr
          .map((x) => String(x || '').trim().toLowerCase())
          .filter((x) => x.length >= 2 && x.length <= 40)
          .slice(0, 25)
      : [];

  return {
    label: String(raw.label || 'Custom Agent-Tuned').slice(0, 40),
    updatedAt: new Date().toISOString(),
    lensWeights: weights,
    boostKeywords: cleanList(raw.boostKeywords),
    banKeywords: cleanList(raw.banKeywords),
  };
}

export function computeTrillFlixScore(item, favoriteProducerIds = new Set(), favMeta = {}, customScoring = null) {
  const hay = [
    ...(item.genres || []),
    ...(item.keywords || []),
    ...(item.tags || []),
    item.overview || '',
    item.tagline || '',
  ]
    .join(' ')
    .toLowerCase();

  const w = customScoring?.lensWeights || DEFAULT_LENS_WEIGHTS;

  const scoreLens = (words) => {
    let hits = 0;
    for (const kw of words) {
      if (hay.includes(kw)) hits++;
    }
    return Math.min(10, Math.round((hits / 3) * 10));
  };

  const lenses = {
    tacticalStakes: scoreLens(LENS_KEYWORDS.tacticalStakes),
    investigativeBrain: scoreLens(LENS_KEYWORDS.investigativeBrain),
    worldCraft: scoreLens(LENS_KEYWORDS.worldCraft),
    darkEdge: scoreLens(LENS_KEYWORDS.darkEdge),
    hiddenTruth: scoreLens(LENS_KEYWORDS.hiddenTruth),
    bingeDepth:
      item.mediaType === 'tv'
        ? Math.min(10, Math.round(((item.episodes || 8) / 40) * 10))
        : item.runtimeMinutes >= 120
        ? 7
        : 5,
  };

  const imdb = Number(item.imdbRating || 0);
  const tmdb = Number(item.tmdbRating || 0);
  const baseQuality = imdb > 0 ? imdb * 0.65 + tmdb * 0.35 : tmdb;
  const qualityPoints = Math.max(0, Math.min(45, Math.round(((baseQuality - 5.5) / 3.5) * 45)));

  const votes = Number(item.imdbVotesNum || item.tmdbVotes || 0);
  const credibilityPoints =
    votes >= 50000 ? 12 : votes >= 10000 ? 10 : votes >= 1000 ? 8 : votes >= 300 ? 5 : 2;

  const weightedEntries = Object.entries(lenses)
    .filter(([k]) => k !== 'bingeDepth')
    .map(([k, v]) => [k, v * (w[k] ?? 1.0), v])
    .sort((a, b) => b[1] - a[1]);

  const topWeightedSum = (weightedEntries[0]?.[1] || 0) + (weightedEntries[1]?.[1] || 0);
  const bingeWeighted = lenses.bingeDepth * (w.bingeDepth ?? 1.0);
  const tastePoints = Math.min(35, Math.round((topWeightedSum / 16) * 28 + (bingeWeighted / 10) * 7));

  const cert = (item.certification || '').toUpperCase();
  const maturityBonus = cert === 'TV-MA' || cert === 'R' ? 5 : cert === 'TV-14' || cert === 'PG-13' ? 2 : 0;

  const banPool = [...LENS_KEYWORDS.slopRisk, ...(customScoring?.banKeywords || [])];
  const slopHits = banPool.filter((kw) => hay.includes(kw)).length;
  const slopPenalty = slopHits * 15;

  const boostHits = (customScoring?.boostKeywords || []).filter((kw) => hay.includes(kw)).length;
  const customBoost = Math.min(8, boostHits * 3);

  const hasFavProducer = (item.people || []).some((p) => favoriteProducerIds.has(Number(p.id)));
  const favStudios = new Set((favMeta.studios || []).map((s) => s.toLowerCase()));
  const favCountries = new Set((favMeta.countries || []).map((c) => c.toUpperCase()));
  const favActors = new Set((favMeta.actors || []).map((a) => String(a.name || a).toLowerCase()));

  const hasFavStudio = (item.networks || []).some((n) => favStudios.has(n.toLowerCase()));
  const hasFavCountry = (item.originCountry || []).some((c) => favCountries.has(c.toUpperCase()));
  const hasFavActor = (item.topCast || []).some((a) => favActors.has(a.toLowerCase()));

  const affinityBonus =
    (hasFavProducer ? 6 : 0) + (hasFavActor ? 4 : 0) + (hasFavStudio ? 4 : 0) + (hasFavCountry ? 2 : 0);

  const total = Math.max(
    10,
    Math.min(99, qualityPoints + credibilityPoints + tastePoints + maturityBonus + affinityBonus + customBoost - slopPenalty)
  );

  const topLenses = weightedEntries
    .filter(([, , raw]) => raw >= 3)
    .slice(0, 3)
    .map(([k]) => LENS_LABELS[k]);
  if (item.mediaType === 'tv' && (item.episodes || 0) >= 24 && !topLenses.includes('Long-Arc Depth')) {
    topLenses.push('Long-Arc Depth');
  }
  if (hasFavProducer && !topLenses.includes('Favorite Producer')) {
    topLenses.unshift('Favorite Producer');
  }

  return {
    trillionScore: total,
    lenses,
    topLenses,
  };
}

export function buildEmbeddingText(item) {
  const parts = [
    `${item.title} (${item.year || 'TBA'}, ${item.mediaType === 'tv' ? 'TV Series' : 'Film'})`,
    item.tagline ? `Tagline: ${item.tagline}` : '',
    item.genres?.length ? `Genres: ${item.genres.join(', ')}` : '',
    item.keywords?.length ? `Themes: ${item.keywords.join(', ')}` : '',
    item.creators?.length ? `Creators/Directors: ${item.creators.join(', ')}` : '',
    item.topCast?.length ? `Cast: ${item.topCast.join(', ')}` : '',
    item.networks?.length ? `Studios: ${item.networks.join(', ')}` : '',
    item.originCountry?.length ? `Origin: ${item.originCountry.join(', ')} (${item.languageName || item.originalLanguage || ''})` : '',
    item.certification ? `Rating: ${item.certification}` : '',
    item.mediaType === 'tv' && item.episodes ? `Format: ${item.seasons || 1} seasons, ${item.episodes} episodes` : '',
    item.overview ? `Synopsis: ${item.overview}` : '',
    item.note ? `User Note: ${item.note}` : '',
  ];
  return parts.filter(Boolean).join(' | ');
}
