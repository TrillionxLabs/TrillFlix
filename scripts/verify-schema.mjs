#!/usr/bin/env node
// TrillFlix Automated Schema, Migration, Backup Round-Trip & Token Telemetry Verification
// Run before every release: node scripts/verify-schema.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_VERSION,
  createStorageManager,
  migrateBundle,
  migrateSettings,
  migrateWatchlist,
} from '../lib/storage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function estTokens(str) {
  return Math.ceil(String(str || '').length / 4);
}

async function runSchemaTests() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-test-'));
  try {
    const store = createStorageManager({
      rootDir: tmp,
      settingsPath: path.join(tmp, 'settings.json'),
      watchlistPath: path.join(tmp, 'watchlist.json'),
      profilesDir: path.join(tmp, 'profiles'),
      tastePath: path.join(tmp, 'taste.md'),
      backupsDir: path.join(tmp, 'backups'),
    });

    // 1. Atomic Settings write + secret isolation
    store.writeSettings({
      activeProfileId: 'default',
      watchRegion: 'CA',
      tmdbToken: 'SECRET_TMDB_DO_NOT_EXPORT',
      omdbKey: 'SECRET_OMDB_DO_NOT_EXPORT',
      profiles: [{ id: 'default', name: 'Tester', avatar: 'prism', theme: 'obsidian', preferredServices: ['Netflix'] }],
    });
    const settingsMode = fs.statSync(path.join(tmp, 'settings.json')).mode & 0o777;
    assert.equal(settingsMode, 0o600, `settings.json should be mode 600, found ${settingsMode.toString(8)}`);
    store.writeWatchlistForProfile('default', {
      copilotKey: 'tv:95396',
      favoriteProducers: [{ id: 1, name: 'Dan Erickson', role: 'Creator' }],
      items: [
        { key: 'tv:95396', tmdbId: 95396, mediaType: 'tv', title: 'Severance', year: 2022, status: 'watching', watchedSeasons: 1 },
      ],
    });
    fs.writeFileSync(path.join(tmp, 'taste.md'), '# Tester Taste\n- Loves cerebral thrillers\n', 'utf8');

    // 2. Export Backup Bundle — MUST strip secrets and include schemaVersion
    const bundle = store.exportBundle();
    assert.equal(bundle.app, 'TrillFlix');
    assert.equal(bundle.schemaVersion, SCHEMA_VERSION);
    assert.equal(bundle.settings.tmdbToken, undefined, 'TMDB token leaked into export!');
    assert.equal(bundle.settings.omdbKey, undefined, 'OMDb key leaked into export!');
    assert.equal(bundle.watchlists.default.items.length, 1);

    // 3. Legacy v0 raw watchlist.json import (backward compatibility)
    const legacyRaw = {
      items: [{ key: 'movie:27205', tmdbId: 27205, mediaType: 'movie', title: 'Inception', year: 2010, status: 'seen', rating: 5 }],
    };
    const migratedLegacy = migrateBundle(legacyRaw);
    assert.equal(migratedLegacy.schemaVersion, SCHEMA_VERSION);
    assert.equal(migratedLegacy.watchlists.default.items[0].key, 'movie:27205');

    // 4. Merge Import — adds Inception WITHOUT wiping Severance AND preserves local API keys
    const mergeRes = store.importBundle(legacyRaw, 'merge');
    assert.equal(mergeRes.ok, true);
    assert.equal(mergeRes.importedTitles, 1);
    const afterMerge = store.readWatchlistForProfile('default');
    assert.equal(afterMerge.items.length, 2, 'Merge should keep existing + add incoming');
    const keysAfterMerge = store.readSettings();
    assert.equal(keysAfterMerge.tmdbToken, 'SECRET_TMDB_DO_NOT_EXPORT', 'Merge clobbered TMDB key!');
    assert.equal(keysAfterMerge.omdbKey, 'SECRET_OMDB_DO_NOT_EXPORT', 'Merge clobbered OMDb key!');

    // 5. Replace Import — restores original 1-item bundle, creates snapshot, AND preserves API keys
    const repRes = store.importBundle(bundle, 'replace');
    assert.equal(repRes.ok, true);
    assert.ok(repRes.snapshotSaved.startsWith('snapshot-pre-import-'), 'Pre-import snapshot missing');
    const afterReplace = store.readWatchlistForProfile('default');
    assert.equal(afterReplace.items.length, 1);
    assert.equal(afterReplace.items[0].key, 'tv:95396');
    const keysAfterReplace = store.readSettings();
    assert.equal(keysAfterReplace.tmdbToken, 'SECRET_TMDB_DO_NOT_EXPORT', 'Replace clobbered TMDB key!');
    assert.equal(keysAfterReplace.omdbKey, 'SECRET_OMDB_DO_NOT_EXPORT', 'Replace clobbered OMDb key!');

    // 6. Reject future incompatible schemaVersion cleanly
    assert.throws(() => migrateBundle({ app: 'TrillFlix', schemaVersion: SCHEMA_VERSION + 99, watchlists: {} }), /newer than/);

    // 7. Sanitize corrupted/minimal inputs safely
    assert.equal(migrateSettings(null).watchRegion, 'US');
    assert.equal(migrateWatchlist(null).items.length, 0);

    console.log('SCHEMA_TESTS_PASSED: 7/7 assertions verified (atomic writes, secret stripping, v0 migration, merge, replace, snapshot, key preservation).');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function runTokenTelemetry() {
  const report = [];
  const measureFile = (label, relPath) => {
    const full = path.join(ROOT, relPath);
    if (!fs.existsSync(full)) return;
    const text = fs.readFileSync(full, 'utf8');
    report.push({ source: label, bytes: Buffer.byteLength(text, 'utf8'), estTokens: estTokens(text) });
  };

  measureFile('AGENTS.md (Workspace Rules)', 'AGENTS.md');
  measureFile('taste.md (User Taste Profile)', 'taste.md');
  measureFile('watchlist.json (Raw Full DB)', 'watchlist.json');

  const telemetryUrl = process.env.TRILLFLIX_TELEMETRY_URL;
  if (!telemetryUrl) {
    report.push({
      source: 'Live API (skipped — set TRILLFLIX_TELEMETRY_URL=http://127.0.0.1:4310 to measure a running app)',
      bytes: 0,
      estTokens: 0,
    });
  } else {
    try {
      const root = telemetryUrl.replace(/\/$/, '');
      const brief = await (await fetch(`${root}/api/agent/brief`)).text();
      const settings = await (await fetch(`${root}/api/settings`)).text();
      report.push({ source: 'GET /api/agent/brief (Compact Agent Context)', bytes: Buffer.byteLength(brief, 'utf8'), estTokens: estTokens(brief) });
      report.push({ source: 'GET /api/settings (Safe UI Settings)', bytes: Buffer.byteLength(settings, 'utf8'), estTokens: estTokens(settings) });
    } catch {
      report.push({ source: 'Live API (skipped — telemetry URL unreachable)', bytes: 0, estTokens: 0 });
    }
  }

  console.log('\nTOKEN TELEMETRY (~4 chars/token estimate):');
  for (const r of report) {
    console.log(`  - ${r.source}: ${r.bytes.toLocaleString()} bytes (~${r.estTokens.toLocaleString()} tokens)`);
  }
}

await runSchemaTests();
await runTokenTelemetry();
