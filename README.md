![TrillFlix — Local-first AI Watchlist & MCP Discovery](docs/screenshots/banner.webp)

**Local-first, zero-dependency streaming discovery, watchlist & AI Co-Pilot — built by [TrillionxLabs](https://trillionxlabs.com).**  
Bring Your Own Keys (BYOK) · 100% Free & Private · Powered by TMDB & OMDb.

<p align="center">
  <a href="#feature-tour">Features</a> ·
  <a href="#quickstart-2-minutes">Quickstart</a> ·
  <a href="#connect-an-ai-agent-mcp">Connect AI (MCP)</a> ·
  <a href="#faq">FAQ</a>
</p>

![TrillFlix For You Feed with live TrillFlix Score lenses](docs/screenshots/trillflix-ForYou-feed.webp)

---

## Why TrillFlix?

Streaming algorithms optimize for retention, not your taste. **TrillFlix** gives you a calm, cinema-grade local web app (`http://localhost:4310`) paired with a shared, token-efficient local brain so your AI assistant actually knows what you love, what you've already seen, what's streaming in your country right now, and where you left off—without spoilers.

- **Private & Local-First:** Zero cloud accounts, zero trackers, zero ads, and zero connection to your streaming logins. Everything lives on your machine.
- **Zero npm Dependencies:** Runs directly on Node.js (`v18+`, no `node_modules`, no build step, instant startup).
- **One-Way Public Metadata:** Queries TMDB and OMDb strictly one-way for movie and TV metadata, including where a title is streaming in your region.

---

## Feature Tour

| View / Feature | What It Does |
| --- | --- |
| **For You Feed** | Scrollable recommendation feed flanked by live **TrillFlix Score Lenses** on the left & score bars on the right. Every card has a **`◀ Trailer \| Watch ▶`** remote rocker, clickable Cast/Crew timelines, and an emoji-free **Mix Footer** (`Pull Fresh Mix` + 4 agent-customizable discovery presets). |
| **Title Detail Drawer** | Slide-over watch panel with ratings, streaming badges, inline trailers, season/episode progress, thumbs + 5-star taste feedback, and 1-click **Co-Pilot** pinning. |
| **Watch Handoff (Scannable QR)** | Click **Watch** on any card or streaming badge to generate a crisp, zero-dependency **EC-H QR code** + direct device link for platforms where the title is actually available in your country—scan with your phone to jump straight into the app and log when you started watching. |
| **AI Co-Pilot & Spoiler Shield** | Pin one active title as your **Co-Pilot Focus**, track Season/Episode progress, and keep **Spoiler Shield** ON so your AI agent can discuss theories, recaps, and character arcs without ever spoiling ahead of where you are. |
| **Custom TrillFlix Score Lenses** | Works 100% out-of-the-box with zero embeddings. Ask your AI agent to tune your per-profile lens weights (`POST /api/scoring/custom`, safely clamped `0.0–2.0`), with a 1-click **Revert to Default Score** in Settings. |
| **Library & Filter Matrix** | Track `Queue` (with `✓ Queued` Up Next pinning), `Watching`, `Seen`, and `Dropped`, paired with single-row thumbs + synced 5-star ratings and a clean **Filter ▾** popover. |
| **Newly Added Timeline** | Browse fresh **Movies \| Series** drops grouped into **Last 7 Days**, **Last 30 Days**, and **Earlier (Quality Filtered)** with diagonal `MMM-DD` date ribbons and your selected **Streaming Country / Region**. |
| **Season Tracker** | Tracks returning series and upcoming premiere dates automatically, plus manual **Track** pinning on any show. |
| **Local Backup & Restore** | Export a portable, secret-free `.json` backup of all profiles, watchlists, and `taste.md` from Settings—and restore via **Merge** or **Replace** (auto-snapshots first, never touches API keys). |

### Inside the App

| Title Detail Drawer (*The Wire*) | Watch Handoff QR (*The Wire*) |
| :---: | :---: |
| ![TrillFlix Detail Drawer for The Wire](docs/screenshots/trillflix-SideBarFullPage-thewire.webp) | ![TrillFlix Watch Handoff QR modal for The Wire](docs/screenshots/trillflix-Handoff-breakingbad.webp) |

| Local MCP Co-Pilot (Cursor / Claude / Gemini) | Settings, Spoiler Shield & Custom Scoring |
| :---: | :---: |
| ![TrillFlix MCP Co-Pilot running inside Cursor](docs/screenshots/trillflix-Copilot-cursor.webp) | ![TrillFlix Settings and Spoiler Shield panel](docs/screenshots/trillflix-Settings-SpoilerShield.webp) |

| Actor Filmography Timeline (Ron Perlman) | Producer & Creator Timeline (Guillermo del Toro) |
| :---: | :---: |
| ![Actor timeline drawer for Ron Perlman](docs/screenshots/trillflix-Actor-rPerlman.webp) | ![Producer timeline drawer for Guillermo del Toro](docs/screenshots/trillflix-Producer-gdeltoro.webp) |

<details>
<summary><strong>More views</strong> (Library, Newly Added, Seen &amp; Season Tracker)</summary>

| Library & Filter Matrix | Newly Added Timeline |
| :---: | :---: |
| ![TrillFlix Library view](docs/screenshots/trillflix-Library.webp) | ![TrillFlix Newly Added timeline](docs/screenshots/trillflix-NewlyAdded.webp) |

| Season Tracker | Seen History |
| :---: | :---: |
| ![TrillFlix Season Tracker view](docs/screenshots/trillflix-Tracker.webp) | ![TrillFlix Seen history view](docs/screenshots/trillflix-Seen.webp) |

</details>

---

## Quickstart (2 Minutes)

### What You Need
- **Node.js `v20+` recommended** (`v18+` supported) — zero `npm install` required.
- **TMDB Read Access Token (Free, required):** [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)
- **OMDb API Key (Free, optional — adds IMDb / RT / Metascore):** [omdbapi.com/apikey.aspx](https://www.omdbapi.com/apikey.aspx)

### 1. Check or Install Node.js
```bash
node -v
```
Need Node.js?
- **macOS (Homebrew):** `brew install node` *(or official LTS installer at [nodejs.org](https://nodejs.org))*
- **Windows (winget):** `winget install OpenJS.NodeJS.LTS` *(restart terminal after install)*
- **Linux (Ubuntu/Debian):** `curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - && sudo apt-get install -y nodejs`

### 2. Clone & Launch TrillFlix
```bash
git clone https://github.com/TrillionxLabs/TrillFlix.git
cd TrillFlix
./start.sh        # macOS / Linux (or double-click start.bat on Windows / run `node server.mjs`)
```

Manage the background server anytime:
```bash
./start.sh status
./start.sh restart
./start.sh stop
```

On macOS you can also double-click `TrillFlix.command` instead of running `./start.sh`.

Open **[http://localhost:4310](http://localhost:4310)**. That is the only port you need to remember. When TrillFlix starts, it records its active port and the MCP connector follows it automatically—you never put a port in your MCP config.

If port `4310` is already in use, move both the app and connector together:
```bash
PORT=4311 ./start.sh
```
*(Windows: `set PORT=4311` and then double-click `start.bat`.)*

### 3. Finish the 4-Step Setup Wizard
1. **Connect your AI agent.** Copy the local MCP prompt or JSON. It contains no API keys.
2. **Check your free API keys.** Paste your TMDB token (and optional OMDb key); TrillFlix tests them once to confirm they work.
3. **Make it yours.** Pick your display name, avatar, and theme.
4. **Services and favorites.** Streaming services and hard bans start unchecked. Add a few titles you love to seed `taste.md` (plus an optional Desktop shortcut named **TrillFlix**).

> **Just want to preview the UI first?** Call `POST http://localhost:4310/api/demo/load` (or inspect `seed/watchlist.demo.json`) to load 3 starter classics into a fresh install without touching any existing library.

Keys are written only to gitignored `settings.json` (file mode `600` where the OS allows it) and are never put in the MCP config.

---

## Connect an AI Agent (MCP)

TrillFlix stays running locally. Your agent talks to it through a small, zero-dependency `stdio` MCP server (`mcp/server.mjs`) that contains **no API keys**.

1. Start TrillFlix and finish the setup wizard (or add keys in **Settings → API Keys**).
2. Copy the MCP config from wizard Step 1, or from **Settings → Agent Skill Card**. The project file `.cursor/mcp.json` runs `node mcp/server.mjs` with the workspace as the working directory.
3. Add that server in Claude, Cursor, Codex, or Gemini, then restart the client.
4. Ask for something to watch. The agent calls `agent_brief` first (that response includes your taste), then `search` or `discover_new` for live availability in your region. You do not need to name the tools.

`GET /api/agent/mcp-config` returns that same key-free snippet. Workspace rules for the agent live in [`AGENTS.md`](AGENTS.md).

Optional raw catalog tools use the community package `tmdb-mcp` (`npx -y tmdb-mcp`); see [`mcp/tmdb-mcp.example.json`](mcp/tmdb-mcp.example.json) (put keys only in that process environment). If `settings.json` is empty, TrillFlix can also fall back to `TMDB_API_TOKEN` and `OMDB_API_KEY` from `~/.gemini/config/mcp_config.json` under `mcpServers.tmdb.env` (set `TRILLFLIX_IGNORE_MCP_CONFIG=1` to disable).

### Example prompts

Paste one into your agent. On GitHub, the copy button on each block copies that prompt only.

**Pick something for tonight**
```text
What's something great streaming on Netflix tonight that fits my taste and isn't something I've already seen or dropped?
```

**Stock your For You feed**
```text
I'm in the mood for a tight sci-fi mystery like Severance or Dark—find 4 standout picks actually streaming on my services and add them to my For You feed.
```

**Spoiler-free Co-Pilot recap**
```text
Give me a quick, spoiler-free recap of my active Co-Pilot show up to where I left off before I start the next episode.
```

**Browse fresh regional drops**
```text
What's newly added in my region that's actually worth watching, and where is it streaming?
```

**Log a finish and evolve your taste**
```text
I just finished The Wire and loved the writing—mark it seen, give it 5 stars, and update my taste profile to lean more into that style.
```

**Dial in your score lenses**
```text
Tune my TrillFlix Score lenses to weight slow-burn crime and rich world-building higher, and penalize franchise reboots.
```

### Agent Compatibility

| AI Platform / Tool | Status | How It Connects |
| --- | --- | --- |
| **Antigravity / Gemini Desktop** | **Supported Now (Primary)** | Workspace `AGENTS.md` + local `trillflix` MCP (`mcp/server.mjs`) + optional `tmdb-mcp` |
| **Cursor / Claude Code / Codex CLI** | **Supported Now** | `.cursor/mcp.json` or copied MCP snippet + `AGENTS.md` |
| **Gemini Web / ChatGPT / Grok (Hosted)** | **Light Manual / Future MCP** | Paste the compact output of `GET http://localhost:4310/api/agent/brief` + `taste.md` (~1.3k tokens) into any web chat today |

### Token Efficiency (Measured Real Telemetry)

Instead of making your model read raw multi-hundred-KB JSON files, agents fetch the compact **`GET /api/agent/brief`** endpoint:

| Context Component | Measured Size (62-Title Library) | Estimated Tokens |
| --- | ---: | ---: |
| `AGENTS.md` (Workspace Rules) | 2.8 KB | ~690 tokens |
| `taste.md` (Your Taste Profile) | 2.0 KB | ~490 tokens |
| **`GET /api/agent/brief`** *(replaces 383 KB raw JSON)* | **3.3 KB** | **~840 tokens** |
| **Total Turn Overhead** | **~8.1 KB** | **~2,020 tokens** *(99.1% smaller than raw JSON)* |

- **Recommended models:** Any modern tool-calling model works well — e.g. **Gemini Hydrogen / Neon**, **Claude Sonnet / Haiku**, or **OpenAI GPT-5+** (low or medium effort is sufficient).
- **No Knowledge-Cutoff Blind Spots:** Because TrillFlix pulls live releases, ratings, cast, and regional streaming providers directly from **TMDB and OMDb**, your agent never guesses from stale training data.

---

## FAQ

**Does TrillFlix cost anything or require a subscription?**  
No. TrillFlix is 100% free and MIT-licensed, and both TMDB and OMDb offer generous free personal API keys.

**Does TrillFlix upload my watch history or connect to my streaming accounts?**  
Never. Everything stays strictly on your machine (`settings.json`, `watchlist.json`, `taste.md`). TMDB and OMDb are queried one-way only for public metadata. When you chat with an AI assistant, those messages follow your chosen AI provider's Terms of Service and privacy controls.

**Does it work outside the United States?**  
Yes. Pick your **Streaming Country / Region** (`US`, `CA`, `GB`, `AU`, `DE`, `FR`, `JP`, `KR`, etc.) in **Settings → Services, Region & Cutoffs** and click **Refresh Library** to update live regional availability.

**How do I back up or move my TrillFlix library to a new computer?**  
Go to **Settings → About TrillFlix, Privacy & Reset → Export Backup** to download a single portable `.json` file (all profiles, watchlists, and `taste.md`—with API keys stripped). Import it on any machine via **Merge** or **Replace** (an automatic safety snapshot is saved first).

**Will future updates break my saved library?**  
TrillFlix uses versioned, additive-only schemas (`schemaVersion: 1`) with POSIX atomic writes and automated round-trip migration tests (`make check`). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [DATA_SCHEMA_SPEC.md](DATA_SCHEMA_SPEC.md) for details.

**How do contributors run checks locally?**  
Run `make check` — executes syntax checks across all `.mjs`/`.js` files, schema & secret-strip verification, unit tests, and isolated HTTP + MCP smoke tests in under 5 seconds with zero external dependencies.

---

## Privacy, Fair Use & Disclaimers

- **Privacy First:** Your watch history, ratings, notes, and Co-Pilot context never leave your machine via TrillFlix. When chatting with an AI assistant, your prompts are governed by your chosen AI provider's Terms of Service and privacy controls.
- **Fair Use & Non-Scraping:** TrillFlix is built strictly for personal discovery and getting more value out of streaming platforms you already pay for. It is **not** a scraping tool—please respect TMDB and OMDb rate limits and Terms of Use.
- **Attribution:** This product uses the TMDB API and the OMDb API, but is not endorsed or certified by TMDB or OMDb. TrillFlix does not host or stream media.

---

Built by **[TrillionxLabs](https://trillionxlabs.com)**. TrillFlix is free, MIT-licensed, and ad-free.