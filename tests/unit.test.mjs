import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_LENS_WEIGHTS,
  sanitizeCustomScoring,
  computeTrillFlixScore,
} from '../lib/scoring.mjs';
import {
  dedupeProviders,
  buildPlatformHandoffUrl,
  getLanguageName,
} from '../lib/tmdb.mjs';
import { migrateWatchlist, SCHEMA_VERSION } from '../lib/storage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('TrillFlix Scoring Engine', () => {
  it('computes deterministic score and lenses without embeddings', () => {
    const item = {
      title: 'Severance',
      mediaType: 'tv',
      genres: ['Drama', 'Mystery', 'Sci-Fi & Fantasy'],
      keywords: ['conspiracy', 'corporate', 'psychological thriller'],
      overview: 'Office workers uncover a hidden truth inside a mysterious corporation.',
      tmdbRating: 8.4,
      tmdbVotes: 2200,
      imdbRating: '8.7',
      imdbVotesNum: 290000,
      rottenTomatoes: '97%',
      seasons: 2,
      episodes: 19,
    };
    const res = computeTrillFlixScore(item);
    assert.ok(res.trillionScore >= 50 && res.trillionScore <= 100);
    assert.ok(res.lenses && typeof res.lenses.hiddenTruth === 'number');
    assert.ok(Array.isArray(res.topLenses));
  });

  it('clamps custom scoring lens weights safely to 0.0-2.0 and ignores unknown keys', () => {
    const clean = sanitizeCustomScoring({
      label: 'Custom Test',
      lensWeights: { tacticalStakes: 99, darkEdge: -4, worldCraft: 1.5, bogusKey: 2 },
      boostKeywords: ['heist', '  noir '],
      banKeywords: ['reality'],
    });
    assert.equal(clean.lensWeights.tacticalStakes, 2);
    assert.equal(clean.lensWeights.darkEdge, 0);
    assert.equal(clean.lensWeights.worldCraft, 1.5);
    assert.equal(clean.lensWeights.bogusKey, undefined);
    assert.equal(clean.lensWeights.bingeDepth, DEFAULT_LENS_WEIGHTS.bingeDepth);
    assert.deepEqual(clean.boostKeywords, ['heist', 'noir']);
    assert.equal(sanitizeCustomScoring(null), null);
  });
});

describe('TMDB & Provider Helpers', () => {
  it('deduplicates redundant with-Ads provider variants when base exists', () => {
    const out = dedupeProviders([
      'Netflix',
      'Netflix Standard with Ads',
      'Amazon Prime Video',
      'Amazon Prime Video with Ads',
      'Hulu',
    ]);
    assert.deepEqual(out, ['Netflix', 'Amazon Prime Video', 'Hulu']);
  });

  it('builds clean platform handoff deep links and a TMDB fallback', () => {
    assert.equal(buildPlatformHandoffUrl('Netflix', 'Dark', ''), 'https://www.netflix.com/search?q=Dark');
    assert.equal(buildPlatformHandoffUrl('Apple TV+', 'Severance', ''), 'https://tv.apple.com/search?term=Severance');
    assert.equal(buildPlatformHandoffUrl('Unknown', 'Dark', ''), 'https://www.themoviedb.org/search?query=Dark');
    assert.equal(
      buildPlatformHandoffUrl('TMDB', 'Dark', 'https://www.themoviedb.org/tv/1'),
      'https://www.themoviedb.org/tv/1'
    );
    assert.equal(getLanguageName('ja'), 'Japanese');
  });
});

describe('Zero-Dep EC-H QR Generator (public/qr.js)', () => {
  it('renders crisp SVG with centered TrillionxLabs X emblem', () => {
    const qrSrc = fs.readFileSync(path.join(ROOT, 'public', 'qr.js'), 'utf8');
    const sandbox = { window: {}, TextEncoder, Uint8Array, Int8Array, Math, Array };
    vm.runInNewContext(qrSrc, sandbox);
    const svg = sandbox.window.renderQrSvg('https://www.netflix.com/search?q=Severance', 256);
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.includes('<line'), 'Should include centered X emblem');
    assert.ok(svg.includes('width="256"'));
  });
});

describe('Starter Demo Seed Integrity', () => {
  it('validates seed/watchlist.demo.json against current schemaVersion', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'seed', 'watchlist.demo.json'), 'utf8'));
    const migrated = migrateWatchlist(raw);
    assert.equal(migrated.schemaVersion, SCHEMA_VERSION);
    assert.ok(migrated.items.length >= 3);
    for (const item of migrated.items) {
      assert.ok(item.key && item.title && item.mediaType);
      assert.equal(item.note, '', 'Demo seed should not contain personal notes');
    }
  });
});
