// TrillFlix Hardened Local Storage, Schema Migrations & Portable Backup/Restore
// Zero external dependencies. POSIX atomic writes (.tmp -> rename) + strict secret stripping.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA_VERSION = 1;
const VERSION_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'VERSION');
export const APP_VERSION = fs.existsSync(VERSION_FILE) ? fs.readFileSync(VERSION_FILE, 'utf8').trim() : '1.0.0';

export const DEFAULT_SCOUT_PRESETS = [
  { id: 'classics', label: 'Classics', icon: 'pillar', mode: 'classics' },
  { id: 'foreign', label: 'Foreign', icon: 'globe', mode: 'foreign' },
  { id: 'dark', label: 'Mystery', icon: 'moon', mode: 'dark' },
  { id: 'history', label: 'History', icon: 'compass', mode: 'history' },
];

export function defaultProfile() {
  return {
    id: 'default',
    name: 'Viewer',
    avatar: 'prism',
    avatarUrl: '',
    theme: 'netflix',
    preferredServices: ['Netflix'],
    customScoring: null,
  };
}

export function sanitizeScoutPresets(raw) {
  if (!Array.isArray(raw) || !raw.length) return DEFAULT_SCOUT_PRESETS;
  const clean = raw
    .slice(0, 4)
    .map((p, idx) => ({
      id: String(p?.id || `preset-${idx + 1}`).slice(0, 24),
      label: String(p?.label || DEFAULT_SCOUT_PRESETS[idx % 4].label).trim().slice(0, 20),
      icon: ['pillar', 'globe', 'moon', 'compass', 'film', 'spark', 'bolt', 'flame'].includes(p?.icon)
        ? p.icon
        : DEFAULT_SCOUT_PRESETS[idx % 4].icon,
      mode: String(p?.mode || p?.id || 'mix').slice(0, 24),
      withGenres: p?.withGenres ? String(p.withGenres).slice(0, 40) : undefined,
      originCountry: p?.originCountry ? String(p.originCountry).slice(0, 40) : undefined,
      category: p?.category ? String(p.category).slice(0, 32) : undefined,
    }))
    .filter((p) => p.label);
  return clean.length ? clean : DEFAULT_SCOUT_PRESETS;
}

// POSIX atomic write: write to temp file in same directory, then rename atomically
export function writeTextAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function writeJsonAtomic(filePath, data) {
  writeTextAtomic(filePath, JSON.stringify(data, null, 2) + '\n');
}

// Forward-compatible migration for settings.json (v0 -> v1+)
export function migrateSettings(raw, hasDefaultWatchlist = false) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const profiles =
    Array.isArray(p.profiles) && p.profiles.length
      ? p.profiles.map((prof) => ({
          id: String(prof?.id || 'default').slice(0, 40),
          name: String(prof?.name || 'Viewer').trim().slice(0, 28) || 'Viewer',
          avatar: String(prof?.avatar || 'prism').trim().slice(0, 20),
          avatarUrl: String(prof?.avatarUrl || '').trim(),
          theme: String(prof?.theme || p.theme || 'netflix'),
          preferredServices: Array.isArray(prof?.preferredServices) ? prof.preferredServices : ['Netflix'],
          customScoring: prof?.customScoring || null,
        }))
      : [defaultProfile()];

  const activeProfileId = profiles.some((x) => x.id === p.activeProfileId) ? p.activeProfileId : profiles[0].id;
  const active = profiles.find((x) => x.id === activeProfileId) || profiles[0];

  return {
    schemaVersion: SCHEMA_VERSION,
    initialized: p.initialized !== undefined ? Boolean(p.initialized) : hasDefaultWatchlist,
    activeProfileId,
    profiles,
    theme: active.theme || p.theme || 'netflix',
    preferredServices: Array.isArray(active.preferredServices)
      ? active.preferredServices
      : Array.isArray(p.preferredServices)
        ? p.preferredServices
        : ['Netflix'],
    watchRegion: /^[A-Z]{2}$/.test(String(p.watchRegion || '').toUpperCase())
      ? String(p.watchRegion).toUpperCase()
      : 'US',
    forYouCredits: p.forYouCredits === 'crew' ? 'crew' : 'cast',
    maxFeedItems: p.maxFeedItems !== undefined ? Math.max(5, Math.min(30, Number(p.maxFeedItems) || 20)) : 20,
    scoutPresets: sanitizeScoutPresets(p.scoutPresets),
    compactActions: Boolean(p.compactActions),
    backgroundAsset: p.backgroundAsset !== undefined ? String(p.backgroundAsset) : 'film-reel-silhouette.jpg',
    backgroundOpacity: p.backgroundOpacity !== undefined ? Number(p.backgroundOpacity) : 0.4,
    backgroundBlur: Boolean(p.backgroundBlur),
    minRatingCutoff: p.minRatingCutoff !== undefined ? Number(p.minRatingCutoff) : 7.2,
    minVotesCutoff: p.minVotesCutoff !== undefined ? Number(p.minVotesCutoff) : 500,
    spoilerShield: p.spoilerShield !== undefined ? Boolean(p.spoilerShield) : true,
    tmdbToken: typeof p.tmdbToken === 'string' ? p.tmdbToken : '',
    omdbKey: typeof p.omdbKey === 'string' ? p.omdbKey : '',
  };
}

// Forward-compatible migration for watchlist JSON (v0 -> v1+)
export function migrateWatchlist(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const items = Array.isArray(d.items)
    ? d.items
        .filter((i) => i && typeof i === 'object' && i.key && i.title)
        .map((i) => ({
          ...i,
          handoffHistory: Array.isArray(i.handoffHistory) ? i.handoffHistory : [],
          tags: Array.isArray(i.tags) ? i.tags : [],
          streaming: Array.isArray(i.streaming) ? i.streaming : [],
          free: Array.isArray(i.free) ? i.free : [],
          copilotNotes: typeof i.copilotNotes === 'string' ? i.copilotNotes : '',
        }))
    : [];

  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: d.updatedAt || new Date().toISOString(),
    copilotKey: typeof d.copilotKey === 'string' ? d.copilotKey : null,
    favoriteProducers: Array.isArray(d.favoriteProducers) ? d.favoriteProducers : [],
    favoriteActors: Array.isArray(d.favoriteActors) ? d.favoriteActors : [],
    favoriteStudios: Array.isArray(d.favoriteStudios) ? d.favoriteStudios : [],
    favoriteCountries: Array.isArray(d.favoriteCountries) ? d.favoriteCountries : [],
    maybeKeys: Array.isArray(d.maybeKeys) ? d.maybeKeys : [],
    items,
  };
}

// Strip secret API keys before exporting any portable backup bundle
export function stripSecretsFromSettings(settings) {
  const { tmdbToken, omdbKey, ...safe } = settings || {};
  return safe;
}

// Validate & migrate an incoming .trillflix-backup.json bundle
export function migrateBundle(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Backup file must be a JSON object');
  if (raw.app && raw.app !== 'TrillFlix') throw new Error('Not a valid TrillFlix backup file');

  // Support importing either a full TrillFlix backup bundle OR a raw legacy watchlist.json
  if (Array.isArray(raw.items) && !raw.watchlists) {
    return {
      app: 'TrillFlix',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: raw.updatedAt || new Date().toISOString(),
      settings: null,
      tasteMd: null,
      watchlists: { default: migrateWatchlist(raw) },
    };
  }

  const version = Number(raw.schemaVersion || 1);
  if (version > SCHEMA_VERSION) {
    throw new Error(`Backup schemaVersion ${version} is newer than this TrillFlix build (supports up to v${SCHEMA_VERSION}). Update TrillFlix first.`);
  }

  const watchlists = {};
  if (raw.watchlists && typeof raw.watchlists === 'object') {
    for (const [pid, wl] of Object.entries(raw.watchlists)) {
      const safeId = String(pid).replace(/[^a-z0-9_-]/gi, '') || 'default';
      watchlists[safeId] = migrateWatchlist(wl);
    }
  }

  return {
    app: 'TrillFlix',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: raw.exportedAt || new Date().toISOString(),
    settings: raw.settings ? stripSecretsFromSettings(migrateSettings(raw.settings, true)) : null,
    tasteMd: typeof raw.tasteMd === 'string' ? raw.tasteMd : null,
    watchlists,
  };
}

export function createStorageManager(paths) {
  const { rootDir, settingsPath, watchlistPath, profilesDir, tastePath, backupsDir } = paths;

  function profileWatchlistPath(profileId) {
    if (!profileId || profileId === 'default') return watchlistPath;
    if (!fs.existsSync(profilesDir)) fs.mkdirSync(profilesDir, { recursive: true });
    const safeId = String(profileId).replace(/[^a-z0-9_-]/gi, '');
    return path.join(profilesDir, `${safeId}.watchlist.json`);
  }

  function readSettings() {
    const hasWl = fs.existsSync(watchlistPath);
    if (!fs.existsSync(settingsPath)) return migrateSettings({}, hasWl);
    try {
      return migrateSettings(JSON.parse(fs.readFileSync(settingsPath, 'utf8')), hasWl);
    } catch {
      return migrateSettings({}, hasWl);
    }
  }

  function writeSettings(settings) {
    const clean = migrateSettings(settings, fs.existsSync(watchlistPath));
    writeJsonAtomic(settingsPath, clean);
    try {
      fs.chmodSync(settingsPath, 0o600);
    } catch {
      // Some platforms cannot chmod; the file is still gitignored.
    }
    return clean;
  }

  function readWatchlistForProfile(profileId) {
    const p = profileWatchlistPath(profileId);
    if (!fs.existsSync(p)) return migrateWatchlist({});
    try {
      return migrateWatchlist(JSON.parse(fs.readFileSync(p, 'utf8')));
    } catch {
      return migrateWatchlist({});
    }
  }

  function writeWatchlistForProfile(profileId, data) {
    const p = profileWatchlistPath(profileId);
    const clean = migrateWatchlist({ ...data, updatedAt: new Date().toISOString() });
    writeJsonAtomic(p, clean);
    return clean;
  }

  function exportBundle() {
    const settings = readSettings();
    const watchlists = {};
    for (const prof of settings.profiles) {
      watchlists[prof.id] = readWatchlistForProfile(prof.id);
    }
    if (!watchlists.default && fs.existsSync(watchlistPath)) {
      watchlists.default = readWatchlistForProfile('default');
    }
    const tasteMd = fs.existsSync(tastePath) ? fs.readFileSync(tastePath, 'utf8') : '';
    return {
      app: 'TrillFlix',
      schemaVersion: SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      settings: stripSecretsFromSettings(settings),
      tasteMd,
      watchlists,
    };
  }

  function saveSnapshot(reason = 'auto') {
    const dir = backupsDir || path.join(rootDir, 'backups');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const out = path.join(dir, `snapshot-${reason}-${stamp}.json`);
    writeJsonAtomic(out, exportBundle());
    // Keep last 5 rolling snapshots so disk never bloats
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.startsWith('snapshot-') && f.endsWith('.json'))
      .sort();
    while (files.length > 5) {
      const oldest = files.shift();
      try {
        fs.unlinkSync(path.join(dir, oldest));
      } catch {
        // ignore
      }
    }
    return out;
  }

  function importBundle(rawBundle, mode = 'merge') {
    const clean = migrateBundle(rawBundle);
    const snapshotPath = saveSnapshot('pre-import');
    const currentSettings = readSettings();

    // Preserve local API keys ALWAYS — never overwrite or clear keys on import
    const preservedKeys = {
      tmdbToken: currentSettings.tmdbToken || '',
      omdbKey: currentSettings.omdbKey || '',
    };

    let mergedProfiles = [...currentSettings.profiles];
    if (clean.settings) {
      if (mode === 'replace') {
        writeSettings({ ...clean.settings, ...preservedKeys, initialized: true });
      } else {
        // Merge profiles cleanly by id
        const existingIds = new Set(mergedProfiles.map((p) => p.id));
        for (const p of clean.settings.profiles || []) {
          if (!existingIds.has(p.id)) mergedProfiles.push(p);
        }
        writeSettings({
          ...currentSettings,
          profiles: mergedProfiles,
          ...preservedKeys,
          initialized: true,
        });
      }
    }

    let importedTitles = 0;
    let profilesTouched = 0;
    for (const [pid, incomingWl] of Object.entries(clean.watchlists || {})) {
      profilesTouched++;
      if (mode === 'replace') {
        writeWatchlistForProfile(pid, incomingWl);
        importedTitles += incomingWl.items.length;
      } else {
        const cur = readWatchlistForProfile(pid);
        const byKey = new Map(cur.items.map((i) => [i.key, i]));
        for (const item of incomingWl.items) {
          if (!byKey.has(item.key)) {
            byKey.set(item.key, item);
            importedTitles++;
          }
        }
        const mergeObjById = (a = [], b = []) => {
          const map = new Map(a.map((x) => [Number(x.id), x]));
          for (const x of b) if (!map.has(Number(x.id))) map.set(Number(x.id), x);
          return [...map.values()];
        };
        writeWatchlistForProfile(pid, {
          ...cur,
          copilotKey: cur.copilotKey || incomingWl.copilotKey,
          favoriteProducers: mergeObjById(cur.favoriteProducers, incomingWl.favoriteProducers),
          favoriteActors: mergeObjById(cur.favoriteActors, incomingWl.favoriteActors),
          favoriteStudios: [...new Set([...(cur.favoriteStudios || []), ...(incomingWl.favoriteStudios || [])])],
          favoriteCountries: [...new Set([...(cur.favoriteCountries || []), ...(incomingWl.favoriteCountries || [])])],
          maybeKeys: [...new Set([...(cur.maybeKeys || []), ...(incomingWl.maybeKeys || [])])],
          items: [...byKey.values()],
        });
      }
    }

    if (clean.tasteMd && (mode === 'replace' || !fs.existsSync(tastePath))) {
      writeTextAtomic(tastePath, clean.tasteMd);
    }

    return {
      ok: true,
      mode,
      schemaVersion: SCHEMA_VERSION,
      profilesTouched,
      importedTitles,
      snapshotSaved: path.basename(snapshotPath),
    };
  }

  return {
    profileWatchlistPath,
    readSettings,
    writeSettings,
    readWatchlistForProfile,
    writeWatchlistForProfile,
    exportBundle,
    saveSnapshot,
    importBundle,
  };
}
