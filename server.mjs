import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_LENS_WEIGHTS,
  sanitizeCustomScoring,
  computeTrillFlixScore,
  buildEmbeddingText,
} from './lib/scoring.mjs';
import {
  SCHEMA_VERSION,
  DEFAULT_SCOUT_PRESETS,
  sanitizeScoutPresets,
  createStorageManager,
  writeTextAtomic,
} from './lib/storage.mjs';

import {
  getLanguageName,
  inferEnglishAudio,
  dedupeProviders,
  buildPlatformHandoffUrl,
  tmdbFetch,
  omdbFetch,
  fetchEnrichedTitle,
} from './lib/tmdb.mjs';
import { installDesktopShortcut } from './lib/launcher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.TRILLFLIX_DATA_DIR ? path.resolve(process.env.TRILLFLIX_DATA_DIR) : __dirname;
const PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 4310;
const WATCHLIST_PATH = path.join(DATA_DIR, 'watchlist.json');
const PROFILES_DIR = path.join(DATA_DIR, 'profiles');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const TASTE_PATH = path.join(DATA_DIR, 'taste.md');
const SEED_WATCHLIST_PATH = path.join(__dirname, 'seed', 'watchlist.demo.json');
const SEED_TASTE_PATH = path.join(__dirname, 'taste.example.md');
const VERSION_PATH = path.join(__dirname, 'VERSION');
const APP_VERSION = fs.existsSync(VERSION_PATH) ? fs.readFileSync(VERSION_PATH, 'utf8').trim() : '1.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const BACKGROUNDS_DIR = path.join(PUBLIC_DIR, 'backgrounds');

const storage = createStorageManager({
  rootDir: DATA_DIR,
  settingsPath: SETTINGS_PATH,
  watchlistPath: WATCHLIST_PATH,
  profilesDir: PROFILES_DIR,
  tastePath: TASTE_PATH,
  backupsDir: BACKUPS_DIR,
});

const PROVIDER_IDS = {
  netflix: '8',
  hbomax: '1899',
  prime: '9',
  hulu: '15',
  appletv: '350',
  crunchyroll: '283',
  disney: '337',
  peacock: '386',
  paramount: '531',
};

const STUDIO_MAP = {
  a24: { id: '41077', name: 'A24', type: 'company' },
  neon: { id: '90733', name: 'NEON', type: 'company' },
  blumhouse: { id: '3172', name: 'Blumhouse', type: 'company' },
  ghibli: { id: '10342', name: 'Studio Ghibli', type: 'company' },
  hbo: { id: '49', name: 'HBO', type: 'network' },
  amc: { id: '174', name: 'AMC', type: 'network' },
  bbc: { id: '4', name: 'BBC', type: 'network' },
  tvn: { id: '866', name: 'tvN', type: 'network' },
  indie: { id: 'indie', name: 'Indie Cinema', type: 'indie' },
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function enforceFeedCap(db, maxFeedItems) {
  const cap = Math.max(5, Math.min(30, Number(maxFeedItems) || 20));
  const feedItems = db.items.filter((i) => i.status === 'feed');
  if (feedItems.length <= cap) return 0;
  // Keep newest `cap` feed items (db.items has newest prepended at top), prune oldest surplus feed-only items
  const dropKeys = new Set(feedItems.slice(cap).map((i) => i.key));
  const before = db.items.length;
  db.items = db.items.filter((i) => !(i.status === 'feed' && dropKeys.has(i.key)));
  return before - db.items.length;
}

function readSettingsFile() {
  return storage.readSettings();
}

function writeSettingsFile(settings) {
  return storage.writeSettings(settings);
}

function getCredentials() {
  const s = readSettingsFile();
  let tmdbToken = s.tmdbToken || process.env.TMDB_API_TOKEN || '';
  let omdbKey = s.omdbKey || process.env.OMDB_API_KEY || '';
  let source = s.tmdbToken ? 'settings' : process.env.TMDB_API_TOKEN ? 'env' : 'none';
  if ((!tmdbToken || !omdbKey) && process.env.TRILLFLIX_IGNORE_MCP_CONFIG !== '1') {
    try {
      const mcpPath = path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json');
      const cfg = JSON.parse(fs.readFileSync(mcpPath, 'utf8'));
      const env = cfg?.mcpServers?.tmdb?.env || {};
      const hadTmdb = Boolean(tmdbToken);
      if (!tmdbToken) tmdbToken = env.TMDB_API_TOKEN || '';
      if (!omdbKey) omdbKey = env.OMDB_API_KEY || '';
      if (!hadTmdb && tmdbToken) source = 'mcp';
    } catch {
      // No Gemini MCP config on this machine. The setup wizard stores keys in settings.json.
    }
  }
  if (!tmdbToken) source = 'none';
  return { tmdbToken, omdbKey, source };
}

function maskKey(k) {
  if (!k) return '';
  if (k.length <= 8) return '••••' + k.slice(-2);
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}

function getWatchlistPathForActiveProfile() {
  const s = readSettingsFile();
  return storage.profileWatchlistPath(s.activeProfileId);
}

function readWatchlist() {
  const s = readSettingsFile();
  const activeProfile = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
  const customScoring = activeProfile?.customScoring || null;
  const db = storage.readWatchlistForProfile(s.activeProfileId);

  const favIds = new Set(db.favoriteProducers.map((p) => Number(p.id)));
  const favMeta = { actors: db.favoriteActors, studios: db.favoriteStudios, countries: db.favoriteCountries };

  db.items = (db.items || []).map((item) => {
    const scored = computeTrillFlixScore(item, favIds, favMeta, customScoring);
    const watchedSeasons =
      item.watchedSeasons !== undefined
        ? item.watchedSeasons
        : item.mediaType === 'tv' && item.status === 'seen'
        ? item.seasons || 1
        : 0;
    return {
      ...item,
      watchedSeasons,
      watchedEpisode: item.watchedEpisode ?? null,
      watchedAsOf: item.watchedAsOf || null,
      tracked: item.tracked !== undefined ? item.tracked : null,
      handoffHistory: Array.isArray(item.handoffHistory) ? item.handoffHistory : [],
      copilotNotes: item.copilotNotes || '',
      languageName: item.languageName || getLanguageName(item.originalLanguage),
      englishAudio: item.englishAudio || inferEnglishAudio(item),
      ...scored,
    };
  });
  return db;
}

function writeWatchlist(data) {
  const s = readSettingsFile();
  return storage.writeWatchlistForProfile(s.activeProfileId, data);
}

export async function enrichTitle(mediaType, id) {
  const creds = getCredentials();
  const base = await fetchEnrichedTitle(creds, mediaType, id);
  const scored = computeTrillFlixScore(base);
  const embeddingText = buildEmbeddingText(base);
  return { ...base, ...scored, embeddingText };
}

function settingsPayload(s) {
  const { tmdbToken, omdbKey, source } = getCredentials();
  const activeProfile = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
  return {
    version: APP_VERSION,
    initialized: s.initialized,
    activeProfileId: s.activeProfileId,
    activeProfile,
    profiles: s.profiles,
    theme: activeProfile.theme || s.theme,
    preferredServices: activeProfile.preferredServices || s.preferredServices,
    watchRegion: s.watchRegion || 'US',
    forYouCredits: s.forYouCredits || 'cast',
    maxFeedItems: s.maxFeedItems || 20,
    scoutPresets: sanitizeScoutPresets(s.scoutPresets),
    customScoring: activeProfile.customScoring || null,
    defaultLensWeights: DEFAULT_LENS_WEIGHTS,
    compactActions: Boolean(s.compactActions),
    backgroundAsset: s.backgroundAsset || '',
    backgroundOpacity: s.backgroundOpacity ?? 0.4,
    backgroundBlur: Boolean(s.backgroundBlur),
    scoreGlyph: s.scoreGlyph || 'mono',
    minRatingCutoff: s.minRatingCutoff ?? 7.2,
    minVotesCutoff: s.minVotesCutoff ?? 500,
    spoilerShield: s.spoilerShield !== undefined ? Boolean(s.spoilerShield) : true,
    hasTmdb: Boolean(tmdbToken),
    hasOmdb: Boolean(omdbKey),
    tmdbMask: maskKey(tmdbToken),
    omdbMask: maskKey(omdbKey),
    keySource: source,
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const ok = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 8e6) {
        fail(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        ok(body ? JSON.parse(body) : {});
      } catch (err) {
        fail(err);
      }
    });
    req.on('error', fail);
  });
}

async function enrichProvidersBatch(tmdbToken, mediaType, rawList, region = 'US') {
  const reg = String(region || 'US').toUpperCase();
  return Promise.all(
    rawList.map(async (r) => {
      const mType = r.media_type || mediaType;
      let streaming = [];
      let free = [];
      try {
        const wp = await tmdbFetch(tmdbToken, `/${mType}/${r.id}/watch/providers`);
        const regP = wp?.results?.[reg] || {};
        streaming = dedupeProviders((regP.flatrate || []).map((p) => p.provider_name));
        free = dedupeProviders([...(regP.free || []), ...(regP.ads || [])].map((p) => p.provider_name));
      } catch {
        // ignore
      }
      return {
        key: `${mType}:${r.id}`,
        tmdbId: r.id,
        mediaType: mType,
        title: r.title || r.name,
        year: (r.release_date || r.first_air_date || '').slice(0, 4) || null,
        overview: r.overview || '',
        posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null,
        tmdbRating: r.vote_average ? Number(r.vote_average.toFixed(1)) : null,
        tmdbVotes: r.vote_count || 0,
        streaming,
        free,
      };
    })
  );
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = url.pathname;
    const creds = getCredentials();

    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, version: APP_VERSION, schemaVersion: SCHEMA_VERSION, hasTmdb: Boolean(creds.tmdbToken), hasOmdb: Boolean(creds.omdbKey) });
    }

    // Load starter demo seed into an empty fresh install (never overwrites live personal data unless force: true)
    if (pathname === '/api/demo/load' && req.method === 'POST') {
      const body = await readBody(req);
      const cur = readWatchlist();
      if (cur.items.length > 0 && !body.force) {
        return sendJson(res, 200, { ok: true, skipped: true, reason: 'Library already populated', count: cur.items.length });
      }
      if (!fs.existsSync(SEED_WATCHLIST_PATH)) {
        return sendJson(res, 404, { error: 'Starter demo seed not found' });
      }
      const demo = JSON.parse(fs.readFileSync(SEED_WATCHLIST_PATH, 'utf8'));
      writeWatchlist(demo);
      if (!fs.existsSync(TASTE_PATH) && fs.existsSync(SEED_TASTE_PATH)) {
        fs.copyFileSync(SEED_TASTE_PATH, TASTE_PATH);
      }
      const s = readSettingsFile();
      s.initialized = true;
      writeSettingsFile(s);
      return sendJson(res, 200, { ok: true, seeded: true, count: (demo.items || []).length });
    }

    // Portable Backup Export (strictly strips API keys!)
    if (pathname === '/api/backup/export' && req.method === 'GET') {
      const bundle = storage.exportBundle();
      const dateStr = new Date().toISOString().slice(0, 10);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="trillflix-backup-${dateStr}.json"`,
      });
      return res.end(JSON.stringify(bundle, null, 2) + '\n');
    }

    // Safe Backup Import (validates, snapshots current local DB, preserves local API keys)
    if (pathname === '/api/backup/import' && req.method === 'POST') {
      const body = await readBody(req);
      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const rawBundle = body.bundle || body;
      const result = storage.importBundle(rawBundle, mode);
      return sendJson(res, 200, result);
    }

    // Ultra-compact Token-Efficient Agent Context Brief (~600 tokens instead of 20k+ raw JSON)
    if (pathname === '/api/agent/brief' && req.method === 'GET') {
      const s = readSettingsFile();
      const db = readWatchlist();
      const activeProfile = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
      const byStatus = { feed: [], queue: [], watching: [], seen: [], dropped: [] };
      for (const i of db.items) {
        if (byStatus[i.status]) byStatus[i.status].push(i);
      }
      const slim = (i) => ({
        key: i.key,
        title: i.title,
        year: i.year,
        tScore: i.trillionScore,
        rating: i.rating || undefined,
        verdict: i.verdict || undefined,
        streaming: (i.streaming || []).slice(0, 2),
        note: i.note ? i.note.slice(0, 90) : undefined,
      });
      const cp = db.copilotKey ? db.items.find((i) => i.key === db.copilotKey) : null;
      return sendJson(res, 200, {
        app: 'TrillFlix',
        version: APP_VERSION,
        schemaVersion: SCHEMA_VERSION,
        profile: activeProfile.name,
        watchRegion: s.watchRegion || 'US',
        preferredServices: activeProfile.preferredServices || s.preferredServices,
        cutoffs: { minRating: s.minRatingCutoff, minVotes: s.minVotesCutoff, maxFeedItems: s.maxFeedItems },
        spoilerShield: s.spoilerShield !== false,
        customScoring: activeProfile.customScoring ? activeProfile.customScoring.label || 'Custom' : 'Default',
        copilotFocus: cp
          ? {
              key: cp.key,
              title: cp.title,
              status: cp.status,
              watchedSeasons: cp.watchedSeasons,
              watchedEpisode: cp.watchedEpisode,
              watchedAsOf: cp.watchedAsOf,
              copilotNotes: cp.copilotNotes || '',
              lastHandoff: cp.handoffHistory?.[0] || null,
            }
          : null,
        counts: Object.fromEntries(Object.entries(byStatus).map(([k, v]) => [k, v.length])),
        watching: byStatus.watching.map(slim),
        queueTop: byStatus.queue.slice(0, 10).map(slim),
        feedTop: byStatus.feed.slice(0, 8).map(slim),
        lovedAnchors: byStatus.seen.filter((i) => i.verdict === 'love' || (i.rating || 0) >= 5).slice(0, 10).map((i) => `${i.title} (${i.year})`),
        doNotRecommendKeys: [...byStatus.seen, ...byStatus.dropped].map((i) => i.key),
        favorites: {
          producers: (db.favoriteProducers || []).map((p) => p.name),
          actors: (db.favoriteActors || []).map((a) => a.name),
          studios: db.favoriteStudios || [],
        },
        taste: fs.existsSync(TASTE_PATH) ? fs.readFileSync(TASTE_PATH, 'utf8') : '',
      });
    }

    if (pathname === '/api/settings' && req.method === 'GET') {
      return sendJson(res, 200, settingsPayload(readSettingsFile()));
    }

    if (pathname === '/api/settings' && req.method === 'POST') {
      const body = await readBody(req);
      const s = readSettingsFile();
      const active = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];

      if (body.initialized !== undefined) s.initialized = Boolean(body.initialized);
      if (body.theme) {
        s.theme = String(body.theme);
        active.theme = String(body.theme);
      }
      if (Array.isArray(body.preferredServices)) {
        s.preferredServices = body.preferredServices;
        active.preferredServices = body.preferredServices;
      }
      if (typeof body.watchRegion === 'string' && /^[A-Z]{2}$/i.test(body.watchRegion.trim())) {
        s.watchRegion = body.watchRegion.trim().toUpperCase();
      }
      if (body.forYouCredits === 'cast' || body.forYouCredits === 'crew') {
        s.forYouCredits = body.forYouCredits;
      }
      if (body.maxFeedItems !== undefined) {
        s.maxFeedItems = Math.max(5, Math.min(30, Number(body.maxFeedItems) || 20));
      }
      if (Array.isArray(body.scoutPresets)) {
        s.scoutPresets = sanitizeScoutPresets(body.scoutPresets);
      }
      if (body.compactActions !== undefined) s.compactActions = Boolean(body.compactActions);
      if (body.backgroundAsset !== undefined) s.backgroundAsset = String(body.backgroundAsset || '');
      if (body.backgroundOpacity !== undefined) s.backgroundOpacity = Math.max(0, Math.min(0.6, Number(body.backgroundOpacity)));
      if (body.backgroundBlur !== undefined) s.backgroundBlur = Boolean(body.backgroundBlur);
      if (body.scoreGlyph === 'mono' || body.scoreGlyph === 'sup' || body.scoreGlyph === 'none') s.scoreGlyph = body.scoreGlyph;
      if (body.minRatingCutoff !== undefined) s.minRatingCutoff = Math.max(0, Math.min(9.5, Number(body.minRatingCutoff)));
      if (body.minVotesCutoff !== undefined) s.minVotesCutoff = Math.max(0, Math.min(10000, Number(body.minVotesCutoff)));
      if (body.spoilerShield !== undefined) s.spoilerShield = Boolean(body.spoilerShield);
      if (typeof body.tmdbToken === 'string' && body.tmdbToken.trim()) s.tmdbToken = body.tmdbToken.trim();
      if (typeof body.omdbKey === 'string' && body.omdbKey.trim()) s.omdbKey = body.omdbKey.trim();
      if (body.clearTmdb) s.tmdbToken = '';
      if (body.clearOmdb) s.omdbKey = '';
      writeSettingsFile(s);
      return sendJson(res, 200, settingsPayload(s));
    }

    // Per-profile safe custom scoring weights (agent-tuned or reverted to Default TrillFlix Score)
    if (pathname === '/api/scoring/custom' && req.method === 'POST') {
      const body = await readBody(req);
      const clean = sanitizeCustomScoring(body);
      if (!clean) return sendJson(res, 400, { error: 'Invalid custom scoring payload' });
      const s = readSettingsFile();
      const active = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
      active.customScoring = clean;
      writeSettingsFile(s);
      return sendJson(res, 200, { customScoring: clean });
    }

    if (pathname === '/api/scoring/custom' && req.method === 'DELETE') {
      const s = readSettingsFile();
      const active = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
      active.customScoring = null;
      writeSettingsFile(s);
      return sendJson(res, 200, { customScoring: null });
    }

    if (pathname === '/api/assets' && req.method === 'GET') {
      let files = [];
      if (fs.existsSync(BACKGROUNDS_DIR)) {
        files = fs
          .readdirSync(BACKGROUNDS_DIR)
          .filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && !f.startsWith('.'))
          .sort();
      }
      return sendJson(res, 200, { files });
    }

    // Profiles CRUD & Switch
    if (pathname === '/api/profiles' && req.method === 'POST') {
      const body = await readBody(req);
      const s = readSettingsFile();
      const name = String(body.name || 'Viewer').trim().slice(0, 28) || 'Viewer';
      const avatar = String(body.avatar || 'prism').trim().slice(0, 20);
      const avatarUrl = String(body.avatarUrl || '').trim();

      if (body.id) {
        const existing = s.profiles.find((p) => p.id === body.id);
        if (!existing) return sendJson(res, 404, { error: 'Profile not found' });
        existing.name = name;
        existing.avatar = avatar;
        existing.avatarUrl = avatarUrl;
        if (body.theme) existing.theme = body.theme;
        if (Array.isArray(body.preferredServices)) existing.preferredServices = body.preferredServices;
      } else {
        const slug =
          name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') +
          '-' +
          Math.random().toString(36).slice(2, 6);
        const created = {
          id: slug,
          name,
          avatar,
          avatarUrl,
          theme: body.theme || s.theme || 'netflix',
          preferredServices: Array.isArray(body.preferredServices) ? body.preferredServices : ['Netflix'],
          customScoring: null,
        };
        s.profiles.push(created);
        s.activeProfileId = created.id;
      }
      writeSettingsFile(s);
      return sendJson(res, 200, { activeProfileId: s.activeProfileId, profiles: s.profiles });
    }

    if (pathname === '/api/profiles/switch' && req.method === 'POST') {
      const body = await readBody(req);
      const s = readSettingsFile();
      const target = s.profiles.find((p) => p.id === body.id);
      if (!target) return sendJson(res, 404, { error: 'Profile not found' });
      s.activeProfileId = target.id;
      s.theme = target.theme || s.theme;
      s.preferredServices = target.preferredServices || s.preferredServices;
      writeSettingsFile(s);
      return sendJson(res, 200, { activeProfileId: s.activeProfileId, activeProfile: target, profiles: s.profiles });
    }

    if (pathname.startsWith('/api/profiles/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/profiles/'.length));
      const s = readSettingsFile();
      if (s.profiles.length <= 1) return sendJson(res, 400, { error: 'Cannot delete the only profile' });
      s.profiles = s.profiles.filter((p) => p.id !== id);
      if (s.activeProfileId === id) s.activeProfileId = s.profiles[0].id;
      writeSettingsFile(s);
      return sendJson(res, 200, { activeProfileId: s.activeProfileId, profiles: s.profiles });
    }

    if (pathname === '/api/onboarding/complete' && req.method === 'POST') {
      const body = await readBody(req);
      const s = readSettingsFile();
      const active = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
      if (body.name) active.name = String(body.name).trim().slice(0, 28) || active.name;
      if (body.avatar) active.avatar = String(body.avatar).trim().slice(0, 20);
      if (body.avatarUrl !== undefined) active.avatarUrl = String(body.avatarUrl || '').trim();
      if (body.theme) {
        active.theme = body.theme;
        s.theme = body.theme;
      }
      if (Array.isArray(body.preferredServices)) {
        active.preferredServices = body.preferredServices;
        s.preferredServices = body.preferredServices;
      }
      if (typeof body.tmdbToken === 'string' && body.tmdbToken.trim()) s.tmdbToken = body.tmdbToken.trim();
      if (typeof body.omdbKey === 'string' && body.omdbKey.trim()) s.omdbKey = body.omdbKey.trim();
      s.initialized = true;
      writeSettingsFile(s);

      if (body.writeTaste) {
        const bans = Array.isArray(body.bans) ? body.bans.map((b) => String(b)) : [];
        const anchors = Array.isArray(body.anchors) ? body.anchors.map((a) => String(a)) : [];
        if (bans.length || anchors.length || !fs.existsSync(TASTE_PATH)) {
          const services = (active.preferredServices || []).filter(Boolean);
          const md = [
            `# ${active.name}'s TrillFlix Taste Profile`,
            '',
            '## Hard Bans',
            ...bans.map((b) => `- ${b}`),
            '',
            '## Loved (Taste Anchors)',
            ...anchors.map((a) => `- ${a}`),
            '',
            '## Mood / Preferences',
            `- Preferred Services: ${services.length ? services.join(', ') : 'Any'}`,
            `- Format: ${body.formatPref || 'Quality series & standout films'}`,
            '',
            '## Already Seen / Never Recommend Again',
            ...anchors.map((a) => `- ${a}`),
            '',
          ].join('\n');
          writeTextAtomic(TASTE_PATH, md);
        }
      } else if (!fs.existsSync(TASTE_PATH) && fs.existsSync(SEED_TASTE_PATH)) {
        fs.copyFileSync(SEED_TASTE_PATH, TASTE_PATH);
      }
      return sendJson(res, 200, { ok: true, activeProfile: active });
    }

    if (pathname === '/api/launcher/desktop' && req.method === 'POST') {
      try {
        return sendJson(res, 200, installDesktopShortcut(__dirname));
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || 'Could not add the Desktop shortcut' });
      }
    }

    if (pathname === '/api/reset' && req.method === 'POST') {
      const body = await readBody(req);
      const s = readSettingsFile();
      s.initialized = false;
      if (body.clearKeys) {
        s.tmdbToken = '';
        s.omdbKey = '';
      }
      writeSettingsFile(s);
      if (body.clearWatchlist) {
        writeWatchlist({
          updatedAt: new Date().toISOString(),
          copilotKey: null,
          favoriteProducers: [],
          favoriteActors: [],
          favoriteStudios: [],
          favoriteCountries: [],
          maybeKeys: [],
          items: [],
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/watchlist' && req.method === 'GET') {
      return sendJson(res, 200, readWatchlist());
    }

    // Platform Handoff: log handoff event (deduping rapid re-clicks) & return clean platform deep-link URL
    if (pathname === '/api/handoff' && req.method === 'POST') {
      const body = await readBody(req);
      const key = String(body.key || '');
      const platform = String(body.platform || 'TMDB');
      const db = readWatchlist();
      const item = db.items.find((i) => i.key === key);
      if (!item) return sendJson(res, 404, { error: 'Title not found in library' });

      const handoffUrl = buildPlatformHandoffUrl(platform, item.title, item.tmdbUrl);
      const nowIso = new Date().toISOString();
      const record = { at: nowIso, platform, url: handoffUrl };
      const hist = Array.isArray(item.handoffHistory) ? [...item.handoffHistory] : [];
      const latest = hist[0];
      const rapidDup =
        latest &&
        latest.platform === platform &&
        Math.abs(new Date(nowIso).getTime() - new Date(latest.at).getTime()) < 120000;
      if (rapidDup) {
        hist[0] = record;
      } else {
        hist.unshift(record);
      }
      item.handoffHistory = hist.slice(0, 20);
      if (body.markWatching) {
        item.status = 'watching';
        item.watchedAsOf = nowIso.slice(0, 10);
      }
      writeWatchlist(db);
      return sendJson(res, 200, { key: item.key, platform, url: handoffUrl, record, item });
    }

    // Refresh streaming availability for active profile library to current watchRegion
    if (pathname === '/api/watchlist/refresh-providers' && req.method === 'POST') {
      const s = readSettingsFile();
      const region = s.watchRegion || 'US';
      const db = readWatchlist();
      let updated = 0;
      for (const item of db.items) {
        try {
          const wp = await tmdbFetch(creds.tmdbToken, `/${item.mediaType}/${item.tmdbId}/watch/providers`);
          const regP = wp?.results?.[region] || {};
          item.streaming = dedupeProviders((regP.flatrate || []).map((p) => p.provider_name));
          item.free = dedupeProviders([...(regP.free || []), ...(regP.ads || [])].map((p) => p.provider_name));
          delete item.justWatchUrl;
          updated++;
        } catch {
          // skip individual failures
        }
      }
      writeWatchlist(db);
      return sendJson(res, 200, { region, updated });
    }

    // AI Co-Pilot Focus (only one active title at a time per profile)
    if (pathname === '/api/copilot' && req.method === 'POST') {
      const body = await readBody(req);
      const db = readWatchlist();
      if (body.clear) {
        db.copilotKey = null;
      } else if (body.key) {
        db.copilotKey = db.copilotKey === body.key && !body.force ? null : String(body.key);
      }
      if (body.clearNotesKey) {
        const target = db.items.find((i) => i.key === body.clearNotesKey);
        if (target) target.copilotNotes = '';
      }
      writeWatchlist(db);
      return sendJson(res, 200, { copilotKey: db.copilotKey });
    }

    if (pathname === '/api/maybe' && req.method === 'POST') {
      const body = await readBody(req);
      const key = String(body.key || '');
      if (!key) return sendJson(res, 400, { error: 'key required' });
      const db = readWatchlist();
      db.maybeKeys = db.maybeKeys || [];
      const idx = db.maybeKeys.indexOf(key);
      let isMaybe = false;
      if (idx >= 0) db.maybeKeys.splice(idx, 1);
      else {
        db.maybeKeys.unshift(key);
        isMaybe = true;
      }
      writeWatchlist(db);
      return sendJson(res, 200, { key, isMaybe, maybeKeys: db.maybeKeys });
    }

    if (pathname === '/api/check-seasons' && req.method === 'POST') {
      const db = readWatchlist();
      const targets = db.items.filter(
        (i) =>
          i.mediaType === 'tv' &&
          i.status !== 'dropped' &&
          (i.tracked === true || (i.tracked !== false && (i.statusText === 'Returning Series' || i.statusText === 'In Production')))
      );
      const updates = [];
      for (let i = 0; i < targets.length; i += 6) {
        const batch = targets.slice(i, i + 6);
        await Promise.all(
          batch.map(async (item) => {
            try {
              const d = await tmdbFetch(creds.tmdbToken, `/tv/${item.tmdbId}`, { language: 'en-US' });
              item.seasons = d.number_of_seasons || item.seasons;
              item.episodes = d.number_of_episodes || item.episodes;
              item.statusText = d.status || item.statusText;
              item.nextEpisodeToAir = d.next_episode_to_air
                ? {
                    airDate: d.next_episode_to_air.air_date,
                    season: d.next_episode_to_air.season_number,
                    episode: d.next_episode_to_air.episode_number,
                    name: d.next_episode_to_air.name,
                  }
                : null;
              item.lastEpisodeToAir = d.last_episode_to_air
                ? {
                    airDate: d.last_episode_to_air.air_date,
                    season: d.last_episode_to_air.season_number,
                    episode: d.last_episode_to_air.episode_number,
                    name: d.last_episode_to_air.name,
                  }
                : null;
              const lastAiredS = Number(item.lastEpisodeToAir?.season || 0);
              const hasNewSeason = item.status === 'seen' && lastAiredS > (item.watchedSeasons || 0);
              if (hasNewSeason || item.nextEpisodeToAir) {
                updates.push({ key: item.key, title: item.title, hasNewSeason, nextEpisodeToAir: item.nextEpisodeToAir });
              }
            } catch {
              // ignore
            }
          })
        );
      }
      writeWatchlist(db);
      return sendJson(res, 200, { checked: targets.length, updates, items: db.items });
    }

    // Scout Fresh Batch into For You (respects user's rating & vote cutoffs)
    if (pathname === '/api/feed/scout' && req.method === 'POST') {
      const body = await readBody(req);
      const mode = String(body.mode || 'mix');
      const count = Math.min(10, Math.max(3, Number(body.count || 6)));
      const s = readSettingsFile();
      const db = readWatchlist();
      const seenKeys = new Set(db.items.map((i) => i.key));
      const favIds = new Set((db.favoriteProducers || []).map((p) => Number(p.id)));
      const favMeta = { actors: db.favoriteActors, studios: db.favoriteStudios, countries: db.favoriteCountries };
      const activeProfile = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];

      const region = s.watchRegion || 'US';
      const minR = Number(s.minRatingCutoff ?? 7.2);
      const minV = Number(s.minVotesCutoff ?? 500);
      const randPage = (max) => Math.floor(Math.random() * max) + 1;
      const queries = [];

      if (mode === 'classics') {
        queries.push({
          type: 'movie', category: 'Standout Films',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            'vote_count.gte': Math.max(minV, 1000), 'vote_average.gte': minR, 'primary_release_date.lte': '2018-12-31',
            without_genres: '10752,10751,10749,16', sort_by: 'vote_average.desc', page: randPage(3),
          },
        });
        queries.push({
          type: 'tv', category: 'Standout Films',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            'vote_count.gte': Math.max(minV, 600), 'vote_average.gte': minR, 'first_air_date.lte': '2019-12-31',
            without_genres: '10764,10767,10768,10762,35', sort_by: 'vote_average.desc', page: randPage(3),
          },
        });
      } else if (mode === 'foreign') {
        queries.push({
          type: 'tv', category: 'Foreign Gems',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_origin_country: 'KR|JP|ES|DE|CN|FR|AR', 'vote_count.gte': Math.min(minV, 150), 'vote_average.gte': minR,
            without_genres: '10764,10767,10768,10762,35', sort_by: 'popularity.desc', page: randPage(4),
          },
        });
        queries.push({
          type: 'movie', category: 'Foreign Gems',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_origin_country: 'KR|JP|ES|DE|FR|IT', 'vote_count.gte': Math.min(minV, 350), 'vote_average.gte': minR,
            without_genres: '10752,10751,10749,35', sort_by: 'vote_average.desc', page: randPage(3),
          },
        });
      } else if (mode === 'dark') {
        queries.push({
          type: 'tv', category: 'Mystery',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_genres: '9648|80', 'vote_count.gte': Math.min(minV, 250), 'vote_average.gte': minR,
            without_genres: '10764,10767,10768,10762,35', sort_by: 'popularity.desc', page: randPage(4),
          },
        });
        queries.push({
          type: 'movie', category: 'Mystery',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_genres: '53|9648|27', 'vote_count.gte': minV, 'vote_average.gte': minR,
            without_genres: '10752,10751,10749,35', sort_by: 'vote_average.desc', page: randPage(3),
          },
        });
      } else if (mode === 'history') {
        queries.push({
          type: 'tv', category: 'Hidden History',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_genres: '99|36', 'vote_count.gte': 60, 'vote_average.gte': minR,
            without_genres: '10764,10767,10768', sort_by: 'vote_average.desc', page: randPage(3),
          },
        });
        queries.push({
          type: 'movie', category: 'Hidden History',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_genres: '99|36', 'vote_count.gte': Math.min(minV, 200), 'vote_average.gte': minR,
            without_genres: '10751,10749', sort_by: 'vote_average.desc', page: randPage(3),
          },
        });
      } else if (body.withGenres || body.originCountry) {
        const customCat = String(body.category || mode || 'Custom Mix').slice(0, 32);
        const base = {
          watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
          'vote_average.gte': minR, sort_by: 'vote_average.desc', page: randPage(3),
        };
        if (body.withGenres) base.with_genres = String(body.withGenres);
        if (body.originCountry) base.with_origin_country = String(body.originCountry);
        queries.push({ type: 'tv', category: customCat, params: { ...base, 'vote_count.gte': Math.min(minV, 200) } });
        queries.push({ type: 'movie', category: customCat, params: { ...base, 'vote_count.gte': minV } });
      } else {
        queries.push({
          type: 'tv', category: 'Fresh Mix',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            'vote_count.gte': Math.min(minV, 300), 'vote_average.gte': minR,
            without_genres: '10764,10767,10768,10762,10751,35', sort_by: 'vote_average.desc', page: randPage(5),
          },
        });
        queries.push({
          type: 'movie', category: 'Fresh Mix',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            'vote_count.gte': minV, 'vote_average.gte': minR,
            without_genres: '10752,10751,10749,16', sort_by: 'popularity.desc', page: randPage(4),
          },
        });
        queries.push({
          type: 'tv', category: 'Hidden History',
          params: {
            watch_region: region, with_watch_providers: '8', with_watch_monetization_types: 'flatrate',
            with_genres: '99', 'vote_count.gte': 80, 'vote_average.gte': minR,
            without_genres: '10764,10767,10768', sort_by: 'vote_average.desc', page: randPage(2),
          },
        });
      }

      const pool = [];
      for (const q of queries) {
        try {
          const data = await tmdbFetch(creds.tmdbToken, `/discover/${q.type}`, { language: 'en-US', include_adult: false, ...q.params });
          for (const r of data.results || []) {
            const key = `${q.type}:${r.id}`;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            pool.push({ mediaType: q.type, tmdbId: r.id, category: q.category });
          }
        } catch {
          // ignore
        }
      }

      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      const added = [];
      for (const cand of pool) {
        if (added.length >= count) break;
        try {
          const fresh = await fetchEnrichedTitle(creds, cand.mediaType, cand.tmdbId, region);
          const onNetflix = (fresh.streaming || []).some((p) => p.toLowerCase().includes('netflix'));
          if (!onNetflix) continue;
          const scored = computeTrillFlixScore(fresh, favIds, favMeta, activeProfile?.customScoring);
          if (minR > 0 && scored.trillionScore < 50) continue;

          const lensSummary = scored.topLenses.length
            ? `Hits your ${scored.topLenses.slice(0, 2).join(' + ')} lenses`
            : `High-rated ${(fresh.genres || []).slice(0, 2).join(' / ')} pick`;
          const ratingBits = fresh.imdbRating ? ` (IMDb ${fresh.imdbRating})` : '';
          const snippet = fresh.overview ? ` — ${fresh.overview.slice(0, 145)}${fresh.overview.length > 145 ? '…' : ''}` : '';

          const entry = {
            ...fresh,
            ...scored,
            status: 'feed',
            rating: null,
            verdict: null,
            tags: (fresh.genres || []).slice(0, 2).map((g) => g.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
            note: '',
            category: cand.category,
            whyRecommended: `${lensSummary}${ratingBits}${snippet}`,
            handoffHistory: [],
            addedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          entry.embeddingText = buildEmbeddingText(entry);
          db.items.unshift(entry);
          added.push(entry);
        } catch {
          // skip
        }
      }

      const pruned = enforceFeedCap(db, s.maxFeedItems);
      writeWatchlist(db);
      return sendJson(res, 200, { mode, addedCount: added.length, pruned, added });
    }

    if (pathname.startsWith('/api/person/') && req.method === 'GET') {
      const personId = Number(pathname.slice('/api/person/'.length));
      if (!personId) return sendJson(res, 400, { error: 'Invalid person id' });

      const person = await tmdbFetch(creds.tmdbToken, `/person/${personId}`, {
        append_to_response: 'combined_credits',
        language: 'en-US',
      });
      const db = readWatchlist();
      const byKey = new Map(db.items.map((i) => [i.key, i]));
      const isFavorite =
        (db.favoriteProducers || []).some((p) => Number(p.id) === personId) ||
        (db.favoriteActors || []).some((a) => Number(a.id) === personId);

      const creditMap = new Map();
      const keepJobs = new Set(['Director', 'Executive Producer', 'Producer', 'Creator', 'Showrunner', 'Writer', 'Screenplay']);
      for (const c of person.combined_credits?.crew || []) {
        if ((c.media_type !== 'movie' && c.media_type !== 'tv') || !keepJobs.has(c.job)) continue;
        const key = `${c.media_type}:${c.id}`;
        const existing = creditMap.get(key);
        if (existing) {
          if (!existing.roles.includes(c.job)) existing.roles.push(c.job);
          continue;
        }
        const date = c.release_date || c.first_air_date || '';
        const wl = byKey.get(key);
        creditMap.set(key, {
          key, tmdbId: c.id, mediaType: c.media_type, title: c.title || c.name,
          year: date ? Number(date.slice(0, 4)) : null, releaseDate: date, roles: [c.job],
          posterUrl: c.poster_path ? `https://image.tmdb.org/t/p/w342${c.poster_path}` : null,
          tmdbRating: c.vote_average ? Number(c.vote_average.toFixed(1)) : null,
          tmdbVotes: c.vote_count || 0, watchlistStatus: wl?.status || null, trillionScore: wl?.trillionScore || null,
        });
      }
      for (const c of person.combined_credits?.cast || []) {
        if (c.media_type !== 'movie' && c.media_type !== 'tv') continue;
        const key = `${c.media_type}:${c.id}`;
        const existing = creditMap.get(key);
        const roleLabel = c.character ? `as ${c.character}` : 'Actor';
        if (existing) {
          if (!existing.roles.includes(roleLabel)) existing.roles.push(roleLabel);
          continue;
        }
        const date = c.release_date || c.first_air_date || '';
        const wl = byKey.get(key);
        creditMap.set(key, {
          key, tmdbId: c.id, mediaType: c.media_type, title: c.title || c.name,
          year: date ? Number(date.slice(0, 4)) : null, releaseDate: date, roles: [roleLabel],
          posterUrl: c.poster_path ? `https://image.tmdb.org/t/p/w342${c.poster_path}` : null,
          tmdbRating: c.vote_average ? Number(c.vote_average.toFixed(1)) : null,
          tmdbVotes: c.vote_count || 0, watchlistStatus: wl?.status || null, trillionScore: wl?.trillionScore || null,
        });
      }

      const timeline = [...creditMap.values()]
        .filter((c) => c.tmdbVotes >= 10 || c.watchlistStatus)
        .sort((a, b) => (b.year || 0) - (a.year || 0) || (b.tmdbVotes || 0) - (a.tmdbVotes || 0));

      return sendJson(res, 200, {
        id: person.id, name: person.name, knownFor: person.known_for_department || null,
        biography: person.biography || '',
        profileUrl: person.profile_path ? `https://image.tmdb.org/t/p/w300${person.profile_path}` : null,
        isFavorite, timeline,
      });
    }

    if (pathname === '/api/favorites/producers' && req.method === 'POST') {
      const body = await readBody(req);
      const id = Number(body.id);
      const name = String(body.name || '').trim();
      if (!id || !name) return sendJson(res, 400, { error: 'id and name required' });
      const db = readWatchlist();
      db.favoriteProducers = db.favoriteProducers || [];
      if (!db.favoriteProducers.some((p) => Number(p.id) === id)) {
        db.favoriteProducers.push({ id, name, role: body.role || 'Producer', addedAt: new Date().toISOString() });
      }
      writeWatchlist(db);
      return sendJson(res, 200, { favoriteProducers: db.favoriteProducers });
    }

    if (pathname.startsWith('/api/favorites/producers/') && req.method === 'DELETE') {
      const id = Number(pathname.slice('/api/favorites/producers/'.length));
      const db = readWatchlist();
      db.favoriteProducers = (db.favoriteProducers || []).filter((p) => Number(p.id) !== id);
      writeWatchlist(db);
      return sendJson(res, 200, { favoriteProducers: db.favoriteProducers });
    }

    if (pathname === '/api/favorites/meta' && req.method === 'POST') {
      const body = await readBody(req);
      const { kind, value } = body;
      if (!kind || !value) return sendJson(res, 400, { error: 'kind and value required' });
      const db = readWatchlist();
      const mapKey = kind === 'studio' ? 'favoriteStudios' : kind === 'country' ? 'favoriteCountries' : 'favoriteActors';
      db[mapKey] = db[mapKey] || [];
      let added = false;
      if (kind === 'actor') {
        const id = Number(value.id);
        const idx = db[mapKey].findIndex((a) => Number(a.id) === id);
        if (idx >= 0) db[mapKey].splice(idx, 1);
        else {
          db[mapKey].push({ id, name: value.name, role: value.role || 'Actor' });
          added = true;
        }
      } else {
        const str = String(value);
        const idx = db[mapKey].indexOf(str);
        if (idx >= 0) db[mapKey].splice(idx, 1);
        else {
          db[mapKey].push(str);
          added = true;
        }
      }
      writeWatchlist(db);
      return sendJson(res, 200, {
        added,
        favoriteStudios: db.favoriteStudios,
        favoriteCountries: db.favoriteCountries,
        favoriteActors: db.favoriteActors,
      });
    }

    if (pathname === '/api/export/embeddings' && req.method === 'GET') {
      const db = readWatchlist();
      const records = db.items.map((i) => ({
        key: i.key, title: i.title, year: i.year, mediaType: i.mediaType,
        status: i.status, rating: i.rating, verdict: i.verdict,
        trillionScore: i.trillionScore, lenses: i.lenses, tags: i.tags,
        genres: i.genres, keywords: i.keywords, creators: i.creators,
        networks: i.networks, originCountry: i.originCountry, streaming: i.streaming,
        imdbRating: i.imdbRating, embeddingText: i.embeddingText || buildEmbeddingText(i),
      }));
      return sendJson(res, 200, { count: records.length, records });
    }

    if (pathname === '/api/taste' && req.method === 'GET') {
      const content = fs.existsSync(TASTE_PATH) ? fs.readFileSync(TASTE_PATH, 'utf8') : '';
      return sendJson(res, 200, { content });
    }

    if (pathname === '/api/taste' && req.method === 'PUT') {
      const body = await readBody(req);
      if (typeof body.content !== 'string') return sendJson(res, 400, { error: 'content must be a string' });
      const bytes = Buffer.byteLength(body.content, 'utf8');
      if (bytes > 16 * 1024) return sendJson(res, 400, { error: 'taste.md is limited to 16 KB' });
      writeTextAtomic(TASTE_PATH, body.content);
      return sendJson(res, 200, { ok: true, bytes });
    }

    if (pathname === '/api/watchlist' && req.method === 'POST') {
      const body = await readBody(req);
      const db = readWatchlist();
      const s = readSettingsFile();
      const activeProfile = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
      const mediaType = body.mediaType === 'movie' ? 'movie' : 'tv';
      const tmdbId = Number(body.tmdbId);
      if (!tmdbId) return sendJson(res, 400, { error: 'tmdbId required' });

      const key = `${mediaType}:${tmdbId}`;
      const existingIdx = db.items.findIndex((i) => i.key === key);
      const enriched = await fetchEnrichedTitle(creds, mediaType, tmdbId, s.watchRegion || 'US');
      const old = existingIdx >= 0 ? db.items[existingIdx] : {};

      const entry = {
        ...enriched,
        status: body.status || old.status || 'queue',
        rating: body.rating ?? old.rating ?? null,
        verdict: body.verdict ?? old.verdict ?? null,
        tags: Array.isArray(body.tags) ? body.tags : old.tags || [],
        note: body.note ?? old.note ?? '',
        whyRecommended: body.whyRecommended ?? old.whyRecommended ?? '',
        category: body.category ?? old.category ?? '',
        handoffHistory: old.handoffHistory || [],
        copilotNotes: old.copilotNotes || '',
        addedAt: old.addedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const favIds = new Set((db.favoriteProducers || []).map((p) => Number(p.id)));
      const favMeta = { actors: db.favoriteActors, studios: db.favoriteStudios, countries: db.favoriteCountries };
      const scored = computeTrillFlixScore(entry, favIds, favMeta, activeProfile?.customScoring);
      Object.assign(entry, scored, { embeddingText: buildEmbeddingText(entry) });

      if (existingIdx >= 0) db.items[existingIdx] = entry;
      else db.items.unshift(entry);
      if (entry.status === 'feed') enforceFeedCap(db, s.maxFeedItems);
      writeWatchlist(db);
      return sendJson(res, 200, entry);
    }

    if (pathname.startsWith('/api/watchlist/') && req.method === 'PATCH') {
      const key = decodeURIComponent(pathname.slice('/api/watchlist/'.length));
      const body = await readBody(req);
      const db = readWatchlist();
      const s = readSettingsFile();
      const activeProfile = s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
      const item = db.items.find((i) => i.key === key);
      if (!item) return sendJson(res, 404, { error: 'Not found' });

      if (body.status !== undefined) item.status = body.status;
      if (body.rating !== undefined) item.rating = body.rating;
      if (body.verdict !== undefined) item.verdict = body.verdict;
      if (Array.isArray(body.tags)) item.tags = body.tags;
      if (body.note !== undefined) item.note = body.note;
      if (body.copilotNotes !== undefined) item.copilotNotes = body.copilotNotes;
      if (body.whyRecommended !== undefined) item.whyRecommended = body.whyRecommended;
      if (body.englishAudio !== undefined) item.englishAudio = body.englishAudio;
      if (body.promoted !== undefined) item.promoted = Boolean(body.promoted);
      if (body.tracked !== undefined) item.tracked = body.tracked;
      if (body.watchedSeasons !== undefined) {
        item.watchedSeasons = Number(body.watchedSeasons);
        item.watchedAsOf = new Date().toISOString().slice(0, 10);
      }
      if (body.watchedEpisode !== undefined) {
        item.watchedEpisode = body.watchedEpisode === null ? null : Number(body.watchedEpisode);
        item.watchedAsOf = new Date().toISOString().slice(0, 10);
      }
      if (body.watchedAsOf !== undefined) item.watchedAsOf = body.watchedAsOf;
      if (body.status === 'seen' && item.mediaType === 'tv' && body.watchedSeasons === undefined) {
        item.watchedSeasons = item.seasons || item.watchedSeasons || 1;
        item.watchedAsOf = new Date().toISOString().slice(0, 10);
      }
      item.updatedAt = new Date().toISOString();

      const favIds = new Set((db.favoriteProducers || []).map((p) => Number(p.id)));
      const favMeta = { actors: db.favoriteActors, studios: db.favoriteStudios, countries: db.favoriteCountries };
      const scored = computeTrillFlixScore(item, favIds, favMeta, activeProfile?.customScoring);
      Object.assign(item, scored, { embeddingText: buildEmbeddingText(item) });

      writeWatchlist(db);
      return sendJson(res, 200, item);
    }

    if (pathname.startsWith('/api/watchlist/') && req.method === 'DELETE') {
      const key = decodeURIComponent(pathname.slice('/api/watchlist/'.length));
      const db = readWatchlist();
      const before = db.items.length;
      db.items = db.items.filter((i) => i.key !== key);
      if (db.copilotKey === key) db.copilotKey = null;
      if (db.items.length === before) return sendJson(res, 404, { error: 'Not found' });
      writeWatchlist(db);
      return sendJson(res, 200, { deleted: key });
    }

    if (pathname === '/api/search/people' && req.method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) return sendJson(res, 200, { results: [] });
      const data = await tmdbFetch(creds.tmdbToken, '/search/person', { query: q, include_adult: false, language: 'en-US' });
      const people = (data.results || []).slice(0, 12).map((p) => ({
        id: p.id, name: p.name, department: p.known_for_department || 'Film & TV',
        profileUrl: p.profile_path ? `https://image.tmdb.org/t/p/w300${p.profile_path}` : null,
        knownFor: (p.known_for || []).slice(0, 3).map((k) => k.title || k.name).filter(Boolean),
      }));
      return sendJson(res, 200, { results: people });
    }

    if (pathname === '/api/discover/explore' && req.method === 'GET') {
      const studioKey = (url.searchParams.get('studio') || '').toLowerCase();
      const lang = (url.searchParams.get('lang') || '').toLowerCase();
      const country = (url.searchParams.get('country') || '').toUpperCase();
      const requestedType = url.searchParams.get('type') || 'movie';
      const studio = STUDIO_MAP[studioKey] || null;
      const mediaType = studio?.type === 'network' ? 'tv' : requestedType === 'tv' ? 'tv' : 'movie';
      const s = readSettingsFile();

      const params = {
        language: 'en-US', include_adult: false, sort_by: 'vote_average.desc',
        'vote_count.gte': studio?.type === 'indie' ? 100 : Math.min(s.minVotesCutoff ?? 500, 250),
        'vote_average.gte': s.minRatingCutoff ?? 7.2,
      };
      if (studio?.type === 'company') params.with_companies = studio.id;
      if (studio?.type === 'network') params.with_networks = studio.id;
      if (studio?.type === 'indie') {
        params.with_keywords = '11931';
        params['vote_count.lte'] = 3000;
      }
      if (lang) params.with_original_language = lang;
      if (country) params.with_origin_country = country;

      const data = await tmdbFetch(creds.tmdbToken, `/discover/${mediaType}`, params);
      const items = await enrichProvidersBatch(creds.tmdbToken, mediaType, (data.results || []).slice(0, 12), s.watchRegion || 'US');
      return sendJson(res, 200, { results: items });
    }

    if (pathname === '/api/search' && req.method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) return sendJson(res, 200, { results: [] });
      const data = await tmdbFetch(creds.tmdbToken, '/search/multi', { query: q, include_adult: false, language: 'en-US' });
      const s = readSettingsFile();
      const raw = (data.results || []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 12);
      const items = await enrichProvidersBatch(creds.tmdbToken, null, raw, s.watchRegion || 'US');
      return sendJson(res, 200, { results: items });
    }

    if (pathname === '/api/discover/new' && req.method === 'GET') {
      const s = readSettingsFile();
      const rawType = (url.searchParams.get('type') || 'both').toLowerCase();
      const types = rawType === 'movie' ? ['movie'] : rawType === 'tv' ? ['tv'] : ['movie', 'tv'];
      const providerKey = (url.searchParams.get('provider') || 'netflix').toLowerCase();
      const months = Math.min(24, Math.max(1, Number(url.searchParams.get('months') || 6)));
      const minRating = url.searchParams.has('minRating')
        ? Number(url.searchParams.get('minRating'))
        : Number(s.minRatingCutoff ?? 7.2);
      const limit = Math.min(48, Math.max(12, Number(url.searchParams.get('limit') || 36)));

      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const d7 = new Date(now);
      d7.setDate(d7.getDate() - 7);
      const since7 = d7.toISOString().slice(0, 10);
      const d30 = new Date(now);
      d30.setDate(d30.getDate() - 30);
      const since30 = d30.toISOString().slice(0, 10);
      const dWin = new Date(now);
      dWin.setMonth(dWin.getMonth() - months);
      const since = dWin.toISOString().slice(0, 10);

      const region = s.watchRegion || 'US';
      const PROVIDER_LABEL = {
        netflix: 'Netflix',
        hbomax: 'Max',
        appletv: 'Apple TV+',
        prime: 'Prime',
        hulu: 'Hulu',
        crunchyroll: 'Crunchyroll',
        free: 'Free',
      };

      const applyProvider = (params) => {
        if (providerKey !== 'all' && PROVIDER_IDS[providerKey]) {
          params.watch_region = region;
          params.with_watch_providers = PROVIDER_IDS[providerKey];
          params.with_watch_monetization_types = 'flatrate';
        } else if (providerKey === 'free') {
          params.watch_region = region;
          params.with_watch_monetization_types = 'free|ads';
        }
        return params;
      };

      const fetchPass = async (mType, isLatestPass) => {
        const params = applyProvider({
          language: 'en-US',
          include_adult: false,
          sort_by: isLatestPass
            ? mType === 'movie'
              ? 'primary_release_date.desc'
              : 'first_air_date.desc'
            : 'popularity.desc',
        });
        if (mType === 'movie') {
          params['primary_release_date.gte'] = isLatestPass ? since30 : since;
          params['primary_release_date.lte'] = today;
          params.without_genres = '10752,10751';
        } else {
          params['first_air_date.gte'] = isLatestPass ? since30 : since;
          params['first_air_date.lte'] = today;
          params.without_genres = '10764,10767,10768,10762';
        }
        if (isLatestPass) {
          // Latest 7d & 30d: keep open so brand-new drops show even before high vote counts accrue
          params['vote_count.gte'] = 1;
        } else {
          // Earlier releases: quality rating & vote cutoffs kick in cleanly
          if (minRating > 0) params['vote_average.gte'] = minRating;
          params['vote_count.gte'] =
            minRating > 0
              ? mType === 'movie'
                ? Math.min(s.minVotesCutoff ?? 500, 100)
                : Math.min(s.minVotesCutoff ?? 500, 50)
              : 10;
        }
        try {
          const data = await tmdbFetch(creds.tmdbToken, `/discover/${mType}`, params);
          return (data.results || []).map((r) => ({ ...r, _mType: mType }));
        } catch {
          return [];
        }
      };

      const passPromises = [];
      for (const t of types) {
        passPromises.push(fetchPass(t, true));
        passPromises.push(fetchPass(t, false));
      }
      const rawBatches = await Promise.all(passPromises);

      const db = readWatchlist();
      const seenKeys = new Set(db.items.map((i) => i.key));
      const byKey = new Map();
      const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

      for (const batch of rawBatches) {
        for (const r of batch) {
          const mType = r._mType;
          const rel = r.release_date || r.first_air_date || '';
          if (!rel || rel > today || rel < since) continue;
          const key = `${mType}:${r.id}`;
          if (byKey.has(key)) continue;

          const bucket = rel >= since7 ? '7d' : rel >= since30 ? '30d' : 'earlier';
          // Enforce quality filter on "earlier" bucket in case a pass overlapped
          if (bucket === 'earlier' && minRating > 0 && Number(r.vote_average || 0) < minRating) continue;

          const [, mm, dd] = rel.split('-');
          const mon = MONTHS_SHORT[Number(mm) - 1] || '';
          const dateTag = mon && dd ? `${mon}-${dd}` : '';

          byKey.set(key, {
            key,
            tmdbId: r.id,
            mediaType: mType,
            title: r.title || r.name,
            year: rel.slice(0, 4) || null,
            releaseDate: rel,
            dateTag,
            bucket,
            primaryPlatform: PROVIDER_LABEL[providerKey] || null,
            overview: r.overview || '',
            posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null,
            tmdbRating: r.vote_average ? Number(r.vote_average.toFixed(1)) : null,
            tmdbVotes: r.vote_count || 0,
            popularity: r.popularity || 0,
            inWatchlist: seenKeys.has(key),
          });
        }
      }

      // Balance buckets cleanly so 7d, 30d, and quality-filtered Earlier all show without starving each other
      const byDateDesc = (a, b) =>
        b.releaseDate.localeCompare(a.releaseDate) || (b.popularity || 0) - (a.popularity || 0);
      const b7 = [...byKey.values()].filter((x) => x.bucket === '7d').sort(byDateDesc).slice(0, 12);
      const b30 = [...byKey.values()].filter((x) => x.bucket === '30d').sort(byDateDesc).slice(0, 14);
      const bEarlier = [...byKey.values()]
        .filter((x) => x.bucket === 'earlier')
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0) || b.releaseDate.localeCompare(a.releaseDate))
        .slice(0, Math.max(12, limit - b7.length - b30.length));
      const results = [...b7, ...b30, ...bEarlier];

      return sendJson(res, 200, { provider: providerKey, region, mediaType: rawType, since, today, results });
    }

    // Check pasted or saved keys against TMDB and OMDb. Never echoes the secrets.
    if (pathname === '/api/keys/test' && req.method === 'POST') {
      const body = await readBody(req);
      const creds = getCredentials();
      const tmdbToken = (typeof body.tmdbToken === 'string' && body.tmdbToken.trim()) || creds.tmdbToken;
      const omdbKey = (typeof body.omdbKey === 'string' && body.omdbKey.trim()) || creds.omdbKey;
      let tmdb = { ok: false, error: 'Paste a TMDB Read Access Token first.' };
      if (tmdbToken) {
        try {
          await tmdbFetch(tmdbToken, '/configuration');
          tmdb = { ok: true };
        } catch {
          tmdb = {
            ok: false,
            error: 'TMDB rejected this token. Use the long API Read Access Token from themoviedb.org.',
          };
        }
      }
      let omdb = { ok: true, skipped: true };
      if (omdbKey) {
        const data = await omdbFetch(omdbKey, 'tt1375666');
        omdb = data
          ? { ok: true, skipped: false }
          : {
              ok: false,
              skipped: false,
              error: 'OMDb rejected this key. Open the activation email, then paste the key again.',
            };
      }
      return sendJson(res, 200, { tmdb, omdb });
    }

    // MCP snippet for Cursor / Claude / Gemini. Absolute path, zero secrets.
    if (pathname === '/api/agent/mcp-config' && req.method === 'GET') {
      const scriptPath = path.join(__dirname, 'mcp', 'server.mjs');
      return sendJson(res, 200, {
        name: 'trillflix',
        transport: 'stdio',
        installDir: __dirname,
        scriptPath,
        cursor: {
          mcpServers: {
            trillflix: {
              command: 'node',
              args: [scriptPath],
            },
          },
        },
        note: 'This snippet contains no API keys. Save keys in the setup wizard (gitignored settings.json). Start TrillFlix before the agent calls tools. The connector follows the port TrillFlix bound (default 4310, or whatever PORT you started with). Optional raw catalog server: npx -y tmdb-mcp, with the same keys only in that process environment. See mcp/tmdb-mcp.example.json.',
      });
    }

    // --- Static Files (public/ including public/backgrounds/ & icons) ---
    let filePath = pathname === '/' ? '/index.html' : pathname;
    filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(PUBLIC_DIR, filePath);
    if (fullPath.startsWith(PUBLIC_DIR) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      return fs.createReadStream(fullPath).pipe(res);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const portFile = path.join(__dirname, '.trillflix.port');
  const trackPortFile = DATA_DIR === __dirname;

  const removePortFile = () => {
    if (!trackPortFile) return;
    try {
      fs.unlinkSync(portFile);
    } catch {
      // already removed
    }
  };

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `\nPort ${PORT} is already in use.\nTrillFlix and the AI connector use this same port.\nClose the other program, or start on a free port:\n  PORT=4311 ./start.sh\n`
      );
      process.exit(1);
    }
    console.error(err);
    process.exit(1);
  });

  process.on('SIGINT', () => {
    removePortFile();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    removePortFile();
    process.exit(0);
  });

  server.listen(PORT, '127.0.0.1', () => {
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
    if (trackPortFile) fs.writeFileSync(portFile, `${actualPort} ${process.pid}\n`);
    console.log(`TrillFlix v${APP_VERSION} running at http://localhost:${actualPort}`);
  });
}
