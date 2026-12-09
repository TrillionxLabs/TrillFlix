// TMDB + OMDb API Client & Platform Deep-Link Handoff Builder

const LANG_NAMES = new Intl.DisplayNames(['en'], { type: 'language' });

export function getLanguageName(code) {
  if (!code) return 'Unknown';
  try {
    return LANG_NAMES.of(code) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export function inferEnglishAudio(item) {
  if (item.originalLanguage === 'en') return 'native';
  const spoken = (item.spokenLanguages || []).map((s) => s.toLowerCase());
  if (spoken.includes('english')) return 'dub-likely';
  const nets = (item.networks || []).map((n) => n.toLowerCase());
  if (nets.includes('netflix')) return 'dub-likely';
  if (item.originalLanguage === 'ja' && (item.genres || []).includes('Animation')) return 'dub-likely';
  return 'subs-only';
}

export function dedupeProviders(list = []) {
  const unique = [...new Set((list || []).filter(Boolean))];
  const lower = new Set(unique.map((s) => s.toLowerCase()));
  return unique.filter((name) => {
    const base = name.replace(/\s+(standard\s+)?with\s+ads$/i, '').trim().toLowerCase();
    if (base !== name.toLowerCase() && lower.has(base)) return false;
    return true;
  });
}

export function buildPlatformHandoffUrl(platformName, title, fallbackUrl = '') {
  const q = encodeURIComponent(title || '');
  const p = String(platformName || '').toLowerCase();
  if (p.includes('netflix')) return `https://www.netflix.com/search?q=${q}`;
  if (p.includes('max') || p.includes('hbo')) return `https://play.max.com/search?q=${q}`;
  if (p.includes('prime') || p.includes('amazon')) return `https://www.amazon.com/s?k=${q}&i=instant-video`;
  if (p.includes('hulu')) return `https://www.hulu.com/search?q=${q}`;
  if (p.includes('apple')) return `https://tv.apple.com/search?term=${q}`;
  if (p.includes('disney')) return `https://www.disneyplus.com/search?q=${q}`;
  if (p.includes('crunchyroll')) return `https://www.crunchyroll.com/search?q=${q}`;
  if (p.includes('peacock')) return `https://www.peacocktv.com/watch/search?q=${q}`;
  if (p.includes('paramount')) return `https://www.paramountplus.com/search/?q=${q}`;
  if (p.includes('tubi')) return `https://tubitv.com/search/${q}`;
  if (p.includes('plex')) return `https://watch.plex.tv/search?q=${q}`;
  if (p.includes('viki')) return `https://www.viki.com/search?q=${q}`;
  if (p.includes('roku')) return `https://therokuchannel.roku.com/search/${q}`;
  return fallbackUrl || `https://www.themoviedb.org/search?query=${q}`;
}

export async function tmdbFetch(tmdbToken, endpoint, params = {}) {
  if (!tmdbToken) throw new Error('TMDB API Read Access Token not configured. Open Settings (⚙) to add it.');
  const apiBase = (process.env.TMDB_API_BASE || 'https://api.themoviedb.org/3').replace(/\/$/, '');
  const url = new URL(`${apiBase}${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${tmdbToken}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error(`TMDB ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

export async function omdbFetch(omdbKey, imdbId) {
  if (!omdbKey || !imdbId) return null;
  try {
    const omdbBase = (process.env.OMDB_API_BASE || 'https://www.omdbapi.com').replace(/\/$/, '');
    const res = await fetch(
      `${omdbBase}/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(omdbKey)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.Response !== 'True') return null;
    const rt = (data.Ratings || []).find((r) => r.Source === 'Rotten Tomatoes')?.Value || null;
    const votesNum =
      data.imdbVotes && data.imdbVotes !== 'N/A' ? Number(String(data.imdbVotes).replace(/,/g, '')) || null : null;
    return {
      imdbRating: data.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : null,
      imdbVotes: data.imdbVotes && data.imdbVotes !== 'N/A' ? data.imdbVotes : null,
      imdbVotesNum: votesNum,
      rottenTomatoes: rt,
      metascore: data.Metascore && data.Metascore !== 'N/A' ? data.Metascore : null,
      awards: data.Awards && data.Awards !== 'N/A' ? data.Awards : null,
      rated: data.Rated && data.Rated !== 'N/A' ? data.Rated : null,
    };
  } catch {
    return null;
  }
}

// Prefer official US English YouTube trailers to minimize region-locked embeds
function pickBestTrailer(videos = []) {
  const yt = videos.filter((v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'));
  if (!yt.length) return null;
  const ranked = [...yt].sort((a, b) => {
    const score = (v) =>
      (v.iso_3166_1 === 'US' ? 8 : 0) +
      (v.iso_639_1 === 'en' ? 4 : 0) +
      (v.official ? 4 : 0) +
      (v.type === 'Trailer' ? 2 : 0);
    return score(b) - score(a);
  });
  return ranked[0];
}

export async function fetchEnrichedTitle(creds, mediaType, id, region = 'US') {
  const type = mediaType === 'movie' ? 'movie' : 'tv';
  const reg = String(region || 'US').toUpperCase();
  const append =
    type === 'movie'
      ? 'external_ids,watch/providers,keywords,videos,credits,release_dates,recommendations'
      : 'external_ids,watch/providers,keywords,videos,credits,aggregate_credits,content_ratings,recommendations';

  const details = await tmdbFetch(creds.tmdbToken, `/${type}/${id}`, {
    append_to_response: append,
    language: 'en-US',
  });

  const imdbId = details.imdb_id || details.external_ids?.imdb_id || null;
  const omdb = await omdbFetch(creds.omdbKey, imdbId);

  const regProviders = details['watch/providers']?.results?.[reg] || {};
  const streaming = dedupeProviders((regProviders.flatrate || []).map((p) => p.provider_name));
  const free = dedupeProviders([
    ...(regProviders.free || []).map((p) => p.provider_name),
    ...(regProviders.ads || []).map((p) => p.provider_name),
  ]);

  const rawKeywords = details.keywords?.keywords || details.keywords?.results || [];
  const trailer = pickBestTrailer(details.videos?.results || []);

  // Producers & Creators (with TMDB Person IDs)
  const peopleMap = new Map();
  const addPerson = (pid, name, role) => {
    if (!pid || !name || peopleMap.has(pid)) return;
    peopleMap.set(pid, { id: pid, name, role });
  };

  let creators = [];
  if (type === 'tv') {
    for (const c of details.created_by || []) {
      creators.push(c.name);
      addPerson(c.id, c.name, 'Creator');
    }
    const aggCrew = details.aggregate_credits?.crew || details.credits?.crew || [];
    for (const jobName of ['Creator', 'Showrunner', 'Executive Producer', 'Director', 'Producer']) {
      for (const member of aggCrew) {
        const jobs = member.jobs ? member.jobs.map((j) => j.job) : [member.job];
        if (jobs.includes(jobName)) {
          addPerson(member.id, member.name, jobName);
          if (peopleMap.size >= 8) break;
        }
      }
      if (peopleMap.size >= 8) break;
    }
  } else {
    const crew = details.credits?.crew || [];
    for (const c of crew) {
      if (c.job === 'Director') {
        creators.push(c.name);
        addPerson(c.id, c.name, 'Director');
      }
    }
    for (const jobName of ['Producer', 'Executive Producer', 'Screenplay', 'Writer']) {
      for (const c of crew) {
        if (c.job === jobName) {
          addPerson(c.id, c.name, jobName);
          if (peopleMap.size >= 8) break;
        }
      }
      if (peopleMap.size >= 8) break;
    }
  }

  // Clickable Cast (with TMDB Person IDs!)
  const rawCast = details.credits?.cast || details.aggregate_credits?.cast || [];
  const cast = rawCast.slice(0, 8).map((c) => ({
    id: c.id,
    name: c.name,
    character: c.character || c.roles?.[0]?.character || '',
  }));
  const topCast = cast.slice(0, 5).map((c) => c.name);

  const networks = [
    ...new Set([
      ...(details.networks || []).map((n) => n.name),
      ...(details.production_companies || []).slice(0, 3).map((c) => c.name),
    ]),
  ];

  let certification = omdb?.rated || null;
  if (type === 'tv') {
    const usCert = (details.content_ratings?.results || []).find((r) => r.iso_3166_1 === 'US')?.rating;
    if (usCert) certification = usCert;
  } else {
    const usRel = (details.release_dates?.results || []).find((r) => r.iso_3166_1 === 'US');
    const cert = (usRel?.release_dates || []).find((r) => r.certification)?.certification;
    if (cert) certification = cert;
  }

  const spokenLanguages = (details.spoken_languages || []).map((l) => l.english_name || l.name).filter(Boolean);
  const releaseDate = details.release_date || details.first_air_date || '';
  const year = releaseDate ? Number(releaseDate.slice(0, 4)) : null;
  const recommendedIds = (details.recommendations?.results || []).slice(0, 8).map((r) => `${type}:${r.id}`);

  const base = {
    key: `${type}:${details.id}`,
    tmdbId: details.id,
    imdbId,
    mediaType: type,
    title: details.title || details.name,
    originalTitle: details.original_title || details.original_name || null,
    tagline: details.tagline || null,
    year,
    releaseDate,
    overview: details.overview || '',
    posterUrl: details.poster_path ? `https://image.tmdb.org/t/p/w500${details.poster_path}` : null,
    backdropUrl: details.backdrop_path ? `https://image.tmdb.org/t/p/w1280${details.backdrop_path}` : null,
    genres: (details.genres || []).map((g) => g.name),
    keywords: rawKeywords.slice(0, 20).map((k) => k.name),
    creators,
    people: [...peopleMap.values()],
    cast,
    topCast,
    networks,
    originCountry: details.origin_country || (details.production_countries || []).map((c) => c.iso_3166_1),
    spokenLanguages,
    languageName: getLanguageName(details.original_language),
    certification,
    tmdbRating: details.vote_average ? Number(details.vote_average.toFixed(1)) : null,
    tmdbVotes: details.vote_count || 0,
    imdbRating: omdb?.imdbRating || null,
    imdbVotes: omdb?.imdbVotes || null,
    imdbVotesNum: omdb?.imdbVotesNum || null,
    rottenTomatoes: omdb?.rottenTomatoes || null,
    metascore: omdb?.metascore || null,
    awards: omdb?.awards || null,
    seasons: type === 'tv' ? details.number_of_seasons || null : null,
    episodes: type === 'tv' ? details.number_of_episodes || null : null,
    nextEpisodeToAir:
      type === 'tv' && details.next_episode_to_air
        ? {
            airDate: details.next_episode_to_air.air_date,
            season: details.next_episode_to_air.season_number,
            episode: details.next_episode_to_air.episode_number,
            name: details.next_episode_to_air.name,
          }
        : null,
    lastEpisodeToAir:
      type === 'tv' && details.last_episode_to_air
        ? {
            airDate: details.last_episode_to_air.air_date,
            season: details.last_episode_to_air.season_number,
            episode: details.last_episode_to_air.episode_number,
            name: details.last_episode_to_air.name,
          }
        : null,
    runtimeMinutes: type === 'movie' ? details.runtime || null : details.episode_run_time?.[0] || null,
    statusText: details.status || null,
    originalLanguage: details.original_language || null,
    streaming,
    free,
    recommendedIds,
    trailerUrl: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
    tmdbUrl: `https://www.themoviedb.org/${type}/${details.id}`,
    imdbUrl: imdbId ? `https://www.imdb.com/title/${imdbId}/` : null,
  };
  base.englishAudio = inferEnglishAudio(base);
  return base;
}
