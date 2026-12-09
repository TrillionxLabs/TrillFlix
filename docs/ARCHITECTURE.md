# TrillFlix — Architecture Map

> 1-page orientation for contributors and AI development agents.  
> **Core Constraint:** Zero external npm dependencies. Pure Node.js (`v20+`) ESM backend + vanilla HTML/CSS/JS frontend.

---

## Directory Layout

```text
TrillFlix/
├── server.mjs                # Local HTTP server (127.0.0.1:4310 by default) & REST API routes
├── mcp/
│   ├── server.mjs            # Zero-dep stdio MCP (health, brief, taste, update_taste, search, library writes)
│   └── tmdb-mcp.example.json # Optional raw TMDB MCP snippet — placeholders only, no keys
├── .cursor/mcp.json          # Project MCP entry pointing at mcp/server.mjs (no keys)
├── lib/
│   ├── storage.mjs           # POSIX atomic JSON writes, schemaVersion=1 migrations, backup export/import
│   ├── scoring.mjs           # Deterministic 6-lens TrillFlix Score engine + clamped custom weights (0–2.0)
│   └── tmdb.mjs              # TMDB + OMDb API client, provider deduping, regional handoff URL builder
├── public/
│   ├── index.html            # Single-page cinema UI shell (For You, Library, Newly Added, Tracker, Search, Modals)
│   ├── styles.css            # 5 themes (--gold primary, --accent-2 secondary), responsive topbar, drawer & animations
│   ├── app.js                # State, rendering, incremental Library pagination, Co-Pilot, Handoff, Settings
│   ├── qr.js                 # Zero-dep ISO/IEC 18004 EC-H QR SVG generator with centered TrillionxLabs X emblem
│   └── backgrounds/          # Public cinema corner watermarks + transparent-corner icons/favicons
├── seed/
│   └── watchlist.demo.json   # Tracked 3-title starter demo fixture (never touches existing user data)
├── taste.example.md          # Starter template copied to taste.md on fresh onboarding if missing
├── scripts/
│   └── verify-schema.mjs     # Storage/migration/secret-strip assertions + live token telemetry
├── tests/
│   ├── unit.test.mjs         # Layer 1 unit tests (scoring, TMDB helpers, QR SVG, demo seed)
│   └── http-smoke.test.mjs   # Layer 2/3 HTTP smoke tests (No-Key Wizard + local mocked-TMDB/OMDb server)
├── Makefile                  # Fast (<5s) local gate: `make check`
└── .github/workflows/ci.yml  # Clean Linux CI running `make check` on Node 20 & 22
```

---

## Runtime User Data (Gitignored — Never Committed)

| File / Folder | Role |
| --- | --- |
| `settings.json` | Active profile, theme, `watchRegion`, cutoffs, `spoilerShield`, `scoutPresets`, local BYOK API keys |
| `watchlist.json` | Default profile library (`status`: `feed`, `queue`, `maybe`, `watching`, `seen`, `dropped`), `copilotKey`, `handoffHistory` |
| `profiles/<id>.watchlist.json` | Additional viewer profile watchlists |
| `taste.md` | Human & AI readable taste anchors, hard bans, and preferences |
| `backups/snapshot-*.json` | Auto-saved rolling pre-import safety snapshots (last 5 kept, zero API keys) |
| `.trillflix.port` | Port and process id of the running app, so the MCP connector follows `PORT` (default 4310) |

*Testing override:* Set `TRILLFLIX_DATA_DIR=/tmp/...`, `TRILLFLIX_IGNORE_MCP_CONFIG=1`, `TMDB_API_BASE`, and `OMDB_API_BASE` to run completely isolated tests without touching user data or external APIs. `make check` does not call a live server. Set `TRILLFLIX_TELEMETRY_URL=http://127.0.0.1:4310` only when you want `scripts/verify-schema.mjs` to measure a running app.

---

## Where New Features Belong

- **New persistent setting or watchlist field:** Add with a safe default in `lib/storage.mjs` (`migrateSettings` / `migrateWatchlist`) following additive-only schema evolution (see [DATA_SCHEMA_SPEC.md](../DATA_SCHEMA_SPEC.md)). Never leak secret keys into `exportBundle()`.
- **New scoring lens or weight rule:** Keep deterministic math and clamping inside `lib/scoring.mjs` with unit coverage in `tests/unit.test.mjs`.
- **New TMDB / OMDb / provider helper:** Add in `lib/tmdb.mjs` (always honor `region` and `TMDB_API_BASE` / `OMDB_API_BASE` env overrides).
- **New HTTP endpoint:** Wire in `server.mjs` and add an isolated contract assertion in `tests/http-smoke.test.mjs`.
- **New AI agent capability:** Expose compact JSON via `/api/agent/brief` (keep under ~2k tokens), add a matching tool in `mcp/server.mjs`, and document it in `AGENTS.md` + Settings Skill Card. The MCP config endpoint `/api/agent/mcp-config` must never include API keys.

---

## Verification Gate

Run before every commit or release:
```bash
make check
```
Executes `node --check` on all `.mjs`/`.js` files, `scripts/verify-schema.mjs`, and `node --test tests/*.test.mjs` in under 5 seconds with zero network calls or secrets.
