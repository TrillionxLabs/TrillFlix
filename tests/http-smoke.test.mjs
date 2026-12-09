import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function startTrillFlix(envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
      env: {
        ...process.env,
        PORT: '0',
        TRILLFLIX_IGNORE_MCP_CONFIG: '1',
        TMDB_API_TOKEN: '',
        OMDB_API_KEY: '',
        ...envOverrides,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error(`Server boot timeout. stderr: ${stderr}`));
    }, 8000);

    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      const m = text.match(/http:\/\/localhost:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, baseUrl: `http://127.0.0.1:${m[1]}` });
      }
    });
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (code !== null && code !== 0) reject(new Error(`Server exited early (${code}): ${stderr}`));
    });
  });
}

function stopProcess(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.killed) return resolve();
    proc.once('exit', () => resolve());
    proc.kill('SIGTERM');
    setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 2000);
  });
}

function startMockUpstream() {
  return new Promise((resolve) => {
    const today = new Date().toISOString().slice(0, 10);
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      res.writeHead(200, { 'Content-Type': 'application/json' });

      // Mock OMDb
      if (u.searchParams.has('i') && u.searchParams.has('apikey')) {
        return res.end(
          JSON.stringify({
            Response: 'True',
            imdbRating: '8.7',
            imdbVotes: '290,000',
            Metascore: '83',
            Rated: 'TV-MA',
            Ratings: [{ Source: 'Rotten Tomatoes', Value: '97%' }],
          })
        );
      }

      // Mock TMDB Search
      if (u.pathname.endsWith('/search/multi')) {
        return res.end(
          JSON.stringify({
            results: [
              {
                id: 95396,
                media_type: 'tv',
                name: 'Severance',
                first_air_date: '2022-02-18',
                overview: 'Office workers undergo a surgical memory split.',
                poster_path: '/severance.jpg',
                vote_average: 8.4,
                vote_count: 2200,
              },
            ],
          })
        );
      }

      // Mock TMDB Watch Providers
      if (u.pathname.endsWith('/watch/providers')) {
        return res.end(
          JSON.stringify({
            results: {
              US: {
                link: 'https://www.themoviedb.org/tv/95396/watch',
                flatrate: [{ provider_name: 'Apple TV+' }, { provider_name: 'Netflix' }, { provider_name: 'Netflix Standard with Ads' }],
                free: [],
              },
            },
          })
        );
      }

      // Mock TMDB TV Details
      if (/\/tv\/\d+$/.test(u.pathname)) {
        return res.end(
          JSON.stringify({
            id: 95396,
            name: 'Severance',
            original_name: 'Severance',
            first_air_date: '2022-02-18',
            overview: 'Mark leads a team of office workers whose memories have been surgically divided.',
            genres: [{ name: 'Drama' }, { name: 'Mystery' }, { name: 'Sci-Fi & Fantasy' }],
            networks: [{ name: 'Apple TV+' }],
            origin_country: ['US'],
            original_language: 'en',
            spoken_languages: [{ english_name: 'English' }],
            vote_average: 8.4,
            vote_count: 2200,
            number_of_seasons: 2,
            number_of_episodes: 19,
            status: 'Returning Series',
            external_ids: { imdb_id: 'tt11280740' },
            keywords: { results: [{ name: 'conspiracy' }, { name: 'corporate' }] },
            videos: { results: [{ site: 'YouTube', type: 'Trailer', official: true, iso_3166_1: 'US', iso_639_1: 'en', key: 'xEQP4VVuyrY' }] },
            created_by: [{ id: 19537, name: 'Dan Erickson' }],
            credits: { cast: [{ id: 36801, name: 'Adam Scott', character: 'Mark Scout' }], crew: [] },
            'watch/providers': {
              results: {
                US: {
                  link: 'https://www.themoviedb.org/tv/95396/watch',
                  flatrate: [{ provider_name: 'Apple TV+' }],
                  free: [],
                },
              },
            },
          })
        );
      }

      // Mock TMDB Discover (Newly Added)
      if (u.pathname.includes('/discover/')) {
        const isMovie = u.pathname.endsWith('/movie');
        return res.end(
          JSON.stringify({
            results: [
              {
                id: isMovie ? 5001 : 6001,
                title: isMovie ? 'Mock Cinema Film' : undefined,
                name: isMovie ? undefined : 'Mock Prestige Series',
                release_date: isMovie ? today : undefined,
                first_air_date: isMovie ? undefined : today,
                overview: 'Fresh mock release.',
                poster_path: '/mock.jpg',
                vote_average: 8.1,
                vote_count: 120,
                popularity: 85,
              },
            ],
          })
        );
      }

      res.end(JSON.stringify({ results: [] }));
    });

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

describe('HTTP Smoke Test — Scenario A: Fresh No-Key Setup Wizard', () => {
  it('boots cleanly in an empty temp dir, serves UI, and loads starter demo seed', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-nokey-'));
    const { proc, baseUrl } = await startTrillFlix({ TRILLFLIX_DATA_DIR: tmpDir });
    try {
      const health = await (await fetch(`${baseUrl}/api/health`)).json();
      assert.equal(health.ok, true);
      assert.equal(health.hasTmdb, false);
      assert.equal(health.hasOmdb, false);
      assert.equal(health.schemaVersion, 1);

      const settings = await (await fetch(`${baseUrl}/api/settings`)).json();
      assert.equal(settings.initialized, false);
      assert.equal(settings.activeProfile.name, 'Viewer');

      const missingKeys = await (
        await fetch(`${baseUrl}/api/keys/test`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).json();
      assert.equal(missingKeys.tmdb.ok, false);
      assert.equal(missingKeys.omdb.skipped, true);

      // Static assets serve cleanly
      for (const p of ['/', '/styles.css', '/app.js', '/qr.js', '/favicon.png']) {
        const r = await fetch(`${baseUrl}${p}`);
        assert.equal(r.status, 200, `Expected 200 for ${p}`);
      }

      // Graceful error when searching without TMDB key
      const badSearch = await fetch(`${baseUrl}/api/search?q=Severance`);
      assert.equal(badSearch.status, 500);
      const badJson = await badSearch.json();
      assert.match(badJson.error, /TMDB API Read Access Token/i);

      // Load starter demo seed into isolated temp dir
      const demoRes = await (await fetch(`${baseUrl}/api/demo/load`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
      assert.equal(demoRes.ok, true);
      assert.equal(demoRes.seeded, true);
      assert.equal(demoRes.count, 3);
      assert.ok(fs.existsSync(path.join(tmpDir, 'taste.md')), 'Should seed taste.md from taste.example.md');

      // Second call skips safely without overwriting
      const demoAgain = await (await fetch(`${baseUrl}/api/demo/load`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
      assert.equal(demoAgain.skipped, true);
    } finally {
      await stopProcess(proc);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('HTTP Smoke Test — Scenario B: Full API Contract with Local Mocked TMDB/OMDb', () => {
  it('handles search, watchlist add/patch, copilot, handoff, brief, discover, custom scoring & backup', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-mock-'));
    const mock = await startMockUpstream();
    const { proc, baseUrl } = await startTrillFlix({
      TRILLFLIX_DATA_DIR: tmpDir,
      TMDB_API_BASE: mock.baseUrl,
      OMDB_API_BASE: mock.baseUrl,
      TMDB_API_TOKEN: 'ci_mock_tmdb_token',
      OMDB_API_KEY: 'ci_mock_omdb_key',
    });

    try {
      const health = await (await fetch(`${baseUrl}/api/health`)).json();
      assert.equal(health.hasTmdb, true);
      assert.equal(health.hasOmdb, true);

      const keyTest = await (
        await fetch(`${baseUrl}/api/keys/test`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tmdbToken: 'ci_mock_tmdb_token', omdbKey: 'ci_mock_omdb_key' }),
        })
      ).json();
      const keyText = JSON.stringify(keyTest);
      assert.equal(keyTest.tmdb.ok, true);
      assert.equal(keyTest.omdb.ok, true);
      assert.equal(keyTest.omdb.skipped, false);
      assert.equal(keyText.includes('ci_mock_tmdb_token'), false);
      assert.equal(keyText.includes('ci_mock_omdb_key'), false);

      // 1. Search with deduped providers
      const search = await (await fetch(`${baseUrl}/api/search?q=Severance`)).json();
      assert.equal(search.results.length, 1);
      assert.deepEqual(search.results[0].streaming, ['Apple TV+', 'Netflix']);

      // 2. Add & enrich title
      const added = await (
        await fetch(`${baseUrl}/api/watchlist`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mediaType: 'tv', tmdbId: 95396, status: 'watching' }),
        })
      ).json();
      assert.equal(added.key, 'tv:95396');
      assert.equal(added.imdbRating, '8.7');
      assert.ok(added.trillionScore > 50);

      // 3. Patch season progress & rating
      const patched = await (
        await fetch(`${baseUrl}/api/watchlist/${encodeURIComponent('tv:95396')}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ watchedSeasons: 1, rating: 5, verdict: 'love' }),
        })
      ).json();
      assert.equal(patched.watchedSeasons, 1);
      assert.equal(patched.rating, 5);

      // 4. Arm Co-Pilot & Log Watch Handoff
      const cp = await (
        await fetch(`${baseUrl}/api/copilot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'tv:95396' }),
        })
      ).json();
      assert.equal(cp.copilotKey, 'tv:95396');

      const ho = await (
        await fetch(`${baseUrl}/api/handoff`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'tv:95396', platform: 'Apple TV+' }),
        })
      ).json();
      assert.equal(ho.url, 'https://tv.apple.com/search?term=Severance');
      assert.equal(ho.item.handoffHistory.length, 1);

      // 5. Token-efficient /api/agent/brief
      const briefText = await (await fetch(`${baseUrl}/api/agent/brief`)).text();
      assert.ok(briefText.length < 5000, 'Brief must stay compact');
      const brief = JSON.parse(briefText);
      assert.equal(brief.copilotFocus.key, 'tv:95396');
      assert.equal(brief.watchRegion, 'US');

      // 6. Newly Added timeline buckets
      const disc = await (await fetch(`${baseUrl}/api/discover/new?provider=netflix&type=both`)).json();
      assert.equal(disc.results.length, 2);
      assert.equal(disc.results[0].bucket, '7d');
      assert.ok(/^[A-Z]{3}-\d{2}$/.test(disc.results[0].dateTag));

      // 7. Custom scoring clamp & revert
      const sc = await (
        await fetch(`${baseUrl}/api/scoring/custom`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label: 'CI Test', lensWeights: { hiddenTruth: 5.0 } }),
        })
      ).json();
      assert.equal(sc.customScoring.lensWeights.hiddenTruth, 2);
      const scDel = await (await fetch(`${baseUrl}/api/scoring/custom`, { method: 'DELETE' })).json();
      assert.equal(scDel.customScoring, null);

      // 8. Secret-free Backup Export & Round-Trip Import
      const exp = await (await fetch(`${baseUrl}/api/backup/export`)).json();
      assert.equal(exp.settings.tmdbToken, undefined);
      assert.equal(exp.settings.omdbKey, undefined);
      const imp = await (
        await fetch(`${baseUrl}/api/backup/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'merge', bundle: exp }),
        })
      ).json();
      assert.equal(imp.ok, true);
    } finally {
      await stopProcess(proc);
      mock.server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('HTTP Smoke Test — taste.md writes', () => {
  it('seeds wizard bans without favorite titles, then replaces taste.md', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-taste-http-'));
    const { proc, baseUrl } = await startTrillFlix({ TRILLFLIX_DATA_DIR: tmpDir });
    try {
      const onboard = await fetch(`${baseUrl}/api/onboarding/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Viewer',
          preferredServices: ['Netflix'],
          bans: ['No superhero / franchise reboots'],
          anchors: [],
          writeTaste: true,
        }),
      });
      assert.equal(onboard.status, 200);
      const seeded = fs.readFileSync(path.join(tmpDir, 'taste.md'), 'utf8');
      assert.match(seeded, /No superhero \/ franchise reboots/);
      assert.match(seeded, /Preferred Services: Netflix/);
      assert.doesNotMatch(seeded, /Breaking Bad/);

      const next = '# Viewer\n\n## Hard Bans\n- No reality TV\n';
      const put = await fetch(`${baseUrl}/api/taste`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: next }),
      });
      assert.equal(put.status, 200);
      const got = await (await fetch(`${baseUrl}/api/taste`)).json();
      assert.equal(got.content, next);

      const bad = await fetch(`${baseUrl}/api/taste`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 12 }),
      });
      assert.equal(bad.status, 400);
      assert.equal(fs.readFileSync(path.join(tmpDir, 'taste.md'), 'utf8'), next);
    } finally {
      await stopProcess(proc);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
