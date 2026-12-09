# TrillFlix — Data Schema, Backup & Agent Contract Specification

> **Audience:** TrillFlix maintainers and development agents working on v1.x and future releases.  
> **Release Gate:** Before cutting any release or PR touching storage/API code, run `node scripts/verify-schema.mjs` and confirm `7/7` assertions pass.

---

## 1. Storage Architecture & Hardening (`lib/storage.mjs`)

- **Current Schema Version:** `SCHEMA_VERSION = 1`
- **Zero External Dependencies:** Pure Node.js `fs` + `path`.
- **POSIX Atomic Writes (`writeJsonAtomic` / `writeTextAtomic`):** Every write goes to `<file>.<pid>.<ts>.tmp` in the same directory and swaps into place via `fs.renameSync`. Crashes or concurrent UI + AI-agent reads never see half-written JSON.
- **Rolling Safety Snapshots (`backups/`):** Destructive operations (`importBundle`) automatically save a full secret-free snapshot (`backups/snapshot-pre-import-<timestamp>.json`), retaining the 5 most recent snapshots.
- **Strict Secret Isolation:** `tmdbToken` and `omdbKey` live ONLY in local `settings.json` (or env / MCP config). `stripSecretsFromSettings()` guarantees keys are **never** written to exported backup bundles, and `importBundle()` **never** overwrites or clears existing local API keys (even in `replace` mode). `settings.json` is written with mode `600` when the operating system allows it.

### File Layout (Local User Data — all `.gitignore`d)
| File / Dir | Purpose | Included in Backup? |
| --- | --- | --- |
| `settings.json` | Active profile, themes, `watchRegion`, cutoffs, `spoilerShield`, `scoutPresets`, local API keys | Yes (**keys stripped**) |
| `watchlist.json` | Default profile library, ratings, notes, `copilotKey`, `handoffHistory`, favorites | Yes |
| `profiles/<id>.watchlist.json` | Additional viewer profile watchlists | Yes |
| `taste.md` | Human & AI readable taste anchors, hard bans, mood preferences | Yes |
| `backups/snapshot-*.json` | Auto-generated pre-import recovery snapshots (last 5 kept) | Local only |

---

## 2. Additive-Only Schema Evolution Rules

To guarantee backups from v1.0 restore cleanly into v1.5, v2.0, etc.:
1. **Canonical Title Key:** Always `${mediaType}:${tmdbId}` (e.g., `tv:95396`, `movie:27205`). Never change this key format.
2. **Additive Fields Only:** Prefer adding optional fields with safe fallbacks inside `migrateSettings()` and `migrateWatchlist()` over renaming or deleting existing keys.
3. **Version Gate:** If a future breaking change is unavoidable, bump `SCHEMA_VERSION` in `lib/storage.mjs`, add a deterministic step inside `migrateBundle()`, and add a regression fixture to `scripts/verify-schema.mjs`.
4. **Future-Version Guard:** `migrateBundle()` cleanly rejects files whose `schemaVersion > SCHEMA_VERSION` with an upgrade prompt rather than silently dropping unknown fields.

---

## 3. Portable Backup Bundle Format (`trillflix-backup-YYYY-MM-DD.json`)

```json
{
  "app": "TrillFlix",
  "schemaVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "2026-12-06T12:30:00.000Z",
  "settings": { "schemaVersion": 1, "watchRegion": "US", "profiles": [] },
  "tasteMd": "# Taste Profile...",
  "watchlists": {
    "default": { "schemaVersion": 1, "copilotKey": null, "items": [] }
  }
}
```

- **Export:** `GET /api/backup/export` → triggers JSON download (strictly secret-free).
- **Import:** `POST /api/backup/import` with `{ mode: "merge" | "replace", bundle }`:
  - `merge` (safe default): Adds missing profiles, favorites, and titles without overwriting existing items or notes.
  - `replace`: Saves a pre-import snapshot, restores all profiles/watchlists/settings/taste from the bundle, and preserves local API keys.
  - Also accepts a raw legacy v0 `watchlist.json` for backward compatibility.

---

## 4. Token-Efficient AI Agent Contract (`GET /api/agent/brief`)

Reading a raw 60+ title `watchlist.json` (which contains full cast arrays, keywords, URLs, and embedding text) consumes **~95,000+ tokens** — wasteful and slow.

Instead, agents MUST call **`GET http://localhost:4310/api/agent/brief`** + read **`taste.md`**:

### Measured Real Telemetry (62-Title Library)
| Payload | Bytes | Est. Tokens (`~4 chars/tok`) | Savings |
| --- | ---: | ---: | --- |
| Raw `watchlist.json` | 383,430 B | ~95,732 | Baseline |
| `GET /api/settings` *(contains base64 avatar)* | 21,460 B | ~5,361 | — |
| **`GET /api/agent/brief`** | **3,341 B** | **~836** | **99.1% smaller (`114×`)** |
| `AGENTS.md` | 2,769 B | ~692 | — |
| `taste.md` | 1,951 B | ~487 | — |
| **Full Agent Turn Context (`AGENTS.md` + `taste.md` + `/api/agent/brief`)** | **8,061 B** | **~2,015** | **Ultra-efficient** |

### Write Endpoints Available to AI Agents (User Mode)
- `POST /api/watchlist` — Add/enrich a verified TMDB title (auto-enforces `maxFeedItems`).
- `PATCH /api/watchlist/:key` — Update `status`, `rating`, `verdict`, `tags`, `note`, `watchedSeasons`, `watchedEpisode`, `copilotNotes`, `tracked`.
- `POST /api/copilot` — Set/clear single active Co-Pilot title or clear `copilotNotes`.
- `POST /api/scoring/custom` / `DELETE /api/scoring/custom` — Safely tune clamped lens weights (`0.0–2.0`) or revert to Default TrillFlix Score.
- `POST /api/settings` — Customize `scoutPresets`, `watchRegion`, cutoffs, or `maxFeedItems`.
- `PUT /api/taste` — Replace `taste.md` with a string `content` of at most 16 KB. The write is atomic. Call `GET /api/taste` first and keep Hard Bans, Loved, Mood / Preferences, and Already Seen unless that section is the one being changed.

**User-Mode Guardrail:** Agents assisting normal users MUST only read/write user data (`taste.md`, local `/api/*`) and NEVER edit application code (`server.mjs`, `lib/*`, `public/*`).
