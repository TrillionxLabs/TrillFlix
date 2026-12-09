#!/usr/bin/env node
// TrillFlix local MCP server (stdio, zero npm dependencies).
// Proxies the running TrillFlix app at TRILLFLIX_URL (default http://127.0.0.1:4310).
// API keys stay in gitignored settings.json. This process never prints them.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION_PATH = path.join(ROOT, 'VERSION');
const APP_VERSION = fs.existsSync(VERSION_PATH) ? fs.readFileSync(VERSION_PATH, 'utf8').trim() : '1.0.0';
const DEFAULT_URL = 'http://127.0.0.1:4310';

function pidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch {
    return false;
  }
}

// The app writes "<port> <pid>" when it binds. The connector reads that file on
// every call so a custom PORT= stays matched without editing the MCP config.
function resolveBaseUrl() {
  if (process.env.TRILLFLIX_URL) return process.env.TRILLFLIX_URL.replace(/\/$/, '');
  const portFile = process.env.TRILLFLIX_PORT_FILE || path.join(ROOT, '.trillflix.port');
  try {
    const [port, pid] = fs.readFileSync(portFile, 'utf8').trim().split(/\s+/);
    if (/^\d+$/.test(port || '') && (!pid || pidAlive(pid))) return `http://127.0.0.1:${port}`;
  } catch {
    // No running app recorded a port yet.
  }
  return DEFAULT_URL;
}

function offlineHint(baseUrl) {
  return `TrillFlix is not running at ${baseUrl}. From the project folder run ./start.sh (or node server.mjs) and finish the setup wizard. The connector uses the same port the app bound (default 4310). Keys stay in gitignored settings.json.`;
}

const TOOLS = [
  {
    name: 'health',
    description:
      'Check that local TrillFlix is running and whether a TMDB token and OMDb key are configured. Does not return secret values.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'agent_brief',
    description:
      'Library, taste.md, region, cutoffs, spoiler shield, co-pilot focus, queue, and do-not-recommend keys in one call. Call this before recommending or discussing a title.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'taste',
    description: 'Read taste.md (hard bans, loved anchors, and preferences) from the local TrillFlix profile.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'update_taste',
    description:
      'Replace taste.md with the full Markdown in content. Call taste first. Keep Hard Bans, Loved (Taste Anchors), Mood / Preferences, and Already Seen / Never Recommend Again unless the user asked to change that section. content is a string of at most 16 KB.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Full taste.md Markdown' },
      },
      required: ['content'],
      additionalProperties: false,
    },
  },
  {
    name: 'search',
    description:
      'Search movies and series. Call agent_brief first so results respect region, bans, and already-seen titles. Includes live regional streaming availability from TMDB.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Title to search for' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'discover_new',
    description:
      'List newly released titles on a streaming service in the configured country. Call agent_brief first so results respect region, bans, and already-seen titles.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: {
          type: 'string',
          description: 'netflix, hbomax, prime, hulu, appletv, disney, crunchyroll, peacock, paramount, free, or all',
        },
        type: { type: 'string', enum: ['movie', 'tv', 'both'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'scout_feed',
    description:
      'Pull a fresh For You batch into the local feed. Call agent_brief first. Honors rating floors, taste, and the feed cap.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', description: 'mix, classics, foreign, dark, history, or a custom scout preset id' },
        count: { type: 'number', description: 'How many titles to add (3–10)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'save_title',
    description:
      'Add or refresh a title in the watchlist by TMDB id. status is feed, queue, watching, seen, or dropped.',
    inputSchema: {
      type: 'object',
      properties: {
        mediaType: { type: 'string', enum: ['movie', 'tv'] },
        tmdbId: { type: 'number' },
        status: { type: 'string' },
        rating: { type: 'number' },
        verdict: { type: 'string' },
        note: { type: 'string' },
        whyRecommended: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['mediaType', 'tmdbId'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_title',
    description:
      'Patch one library item by key (for example tv:1396): status, rating, note, watchedSeasons, watchedEpisode, copilotNotes. When spoiler shield is on, do not write or reveal plot past the logged episode.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        patch: { type: 'object' },
      },
      required: ['key', 'patch'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_copilot',
    description: 'Pin a single Co-Pilot focus title, or clear it.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        clear: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'set_scoring',
    description:
      'Tune the active profile TrillFlix Score. lensWeights are clamped to 0.0–2.0 by the server. Omit this tool to keep the default score.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string' },
        lensWeights: { type: 'object' },
        boostKeywords: { type: 'array', items: { type: 'string' } },
        banKeywords: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    },
  },
];

const SECRET_KEY = /token|apikey|api_key|omdbkey|tmdbtoken|secret|authorization|password/i;

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_KEY.test(key)) continue;
    out[key] = redact(child);
  }
  return out;
}

function offlineError(err, baseUrl) {
  const code = err?.cause?.code || err?.code;
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || /fetch failed/i.test(err?.message || '')) {
    return new Error(offlineHint(baseUrl));
  }
  return err;
}

async function callApi(method, pathname, body) {
  const baseUrl = resolveBaseUrl();
  let res;
  try {
    res = await fetch(`${baseUrl}${pathname}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    throw offlineError(err, baseUrl);
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text.slice(0, 300) };
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || `TrillFlix request failed (${res.status})`);
  }
  return redact(data);
}

async function runTool(name, args) {
  const input = args && typeof args === 'object' ? args : {};
  switch (name) {
    case 'health':
      return callApi('GET', '/api/health');
    case 'agent_brief':
      return callApi('GET', '/api/agent/brief');
    case 'taste':
      return callApi('GET', '/api/taste');
    case 'update_taste':
      if (typeof input.content !== 'string') throw new Error('content must be a string');
      return callApi('PUT', '/api/taste', { content: input.content });
    case 'search': {
      const query = String(input.query || '').trim();
      if (!query) throw new Error('query is required');
      return callApi('GET', `/api/search?q=${encodeURIComponent(query)}`);
    }
    case 'discover_new': {
      const provider = encodeURIComponent(String(input.provider || 'netflix'));
      const type = encodeURIComponent(String(input.type || 'both'));
      return callApi('GET', `/api/discover/new?provider=${provider}&type=${type}`);
    }
    case 'scout_feed':
      return callApi('POST', '/api/feed/scout', {
        mode: input.mode || 'mix',
        count: input.count || 6,
      });
    case 'save_title':
      return callApi('POST', '/api/watchlist', {
        mediaType: input.mediaType,
        tmdbId: input.tmdbId,
        status: input.status,
        rating: input.rating,
        verdict: input.verdict,
        note: input.note,
        whyRecommended: input.whyRecommended,
        tags: input.tags,
      });
    case 'update_title': {
      const key = String(input.key || '').trim();
      if (!key || !input.patch || typeof input.patch !== 'object') throw new Error('key and patch are required');
      return callApi('PATCH', `/api/watchlist/${encodeURIComponent(key)}`, redact(input.patch));
    }
    case 'set_copilot':
      return callApi('POST', '/api/copilot', { key: input.key, clear: Boolean(input.clear) });
    case 'set_scoring':
      return callApi('POST', '/api/scoring/custom', {
        label: input.label,
        lensWeights: input.lensWeights,
        boostKeywords: input.boostKeywords,
        banKeywords: input.banKeywords,
      });
    default:
      throw new Error(`Unknown TrillFlix tool: ${name}`);
  }
}

const PROTOCOL_VERSIONS = new Set(['2025-03-26', '2024-11-05']);

const INSTRUCTIONS =
  'Before recommending or discussing movies/TV, call agent_brief first. It includes taste.md, region, cutoffs, spoiler shield, co-pilot progress, and doNotRecommendKeys. Never recommend titles in doNotRecommendKeys (seen/dropped). When spoilerShield is true, never spoil past watchedSeasons/watchedEpisode. Always verify regional streaming availability via search or discover_new. Add For You picks with scout_feed. When the user finishes, rates, or changes taste, update the library with save_title or update_title and write taste.md with update_taste.';

function negotiateProtocolVersion(requested) {
  return PROTOCOL_VERSIONS.has(requested) ? requested : '2024-11-05';
}

let buffer = Buffer.alloc(0);
let responseMode = 'ndjson'; // Official MCP stdio default

function sendMessage(obj) {
  const json = JSON.stringify(obj);
  if (responseMode === 'content-length') {
    const len = Buffer.byteLength(json, 'utf8');
    process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

function reply(id, result) {
  sendMessage({ jsonrpc: '2.0', id, result });
}

function fail(id, code, message) {
  sendMessage({ jsonrpc: '2.0', id, error: { code, message } });
}

async function handle(message) {
  if (!message || typeof message !== 'object') return;
  const { id, method, params } = message;
  // Notifications omit id. Never write a response for those.
  if (id === undefined || id === null) return;

  if (!method) {
    fail(id, -32600, 'Invalid request');
    return;
  }

  if (method === 'initialize') {
    reply(id, {
      protocolVersion: negotiateProtocolVersion(params?.protocolVersion),
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'trillflix', version: APP_VERSION },
      instructions: INSTRUCTIONS,
    });
    return;
  }

  if (method === 'ping') {
    reply(id, {});
    return;
  }

  if (method === 'tools/list') {
    reply(id, { tools: TOOLS });
    return;
  }

  if (method === 'resources/list') {
    reply(id, { resources: [] });
    return;
  }

  if (method === 'prompts/list') {
    reply(id, { prompts: [] });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    try {
      const data = await runTool(toolName, params?.arguments || {});
      reply(id, {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      });
    } catch (err) {
      reply(id, {
        content: [{ type: 'text', text: err.message || 'TrillFlix tool failed' }],
        isError: true,
      });
    }
    return;
  }

  fail(id, -32601, `Method not found: ${method}`);
}

function handleRpcMessage(message) {
  handle(message).catch((err) => {
    if (message && message.id !== undefined && message.id !== null) fail(message.id, -32603, err.message || 'Internal error');
    else console.error(err);
  });
}

function drainBuffer(onMessage) {
  while (buffer.length > 0) {
    // Strip leading whitespace/blank lines
    const str = buffer.toString('utf8');
    const trimmedStart = str.trimStart();
    if (!trimmedStart) {
      buffer = Buffer.alloc(0);
      return;
    }

    // Mode A: LSP-style Content-Length header
    if (/^content-length:/i.test(trimmedStart)) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) return; // Wait for full header

      const header = buffer.slice(0, headerEnd).toString('utf8');
      const match = header.match(/content-length:\s*(\d+)/i);
      if (!match) return;

      const bodyLen = Number(match[1]);
      const msgEnd = headerEnd + 4 + bodyLen;
      if (buffer.length < msgEnd) return; // Wait for full body

      responseMode = 'content-length';
      const body = buffer.slice(headerEnd + 4, msgEnd).toString('utf8');
      buffer = buffer.slice(msgEnd);
      try {
        onMessage(JSON.parse(body));
      } catch (err) {
        console.error(err);
      }
      continue;
    }

    // Mode B: Official MCP newline-delimited JSON
    const nl = buffer.indexOf('\n');
    if (nl === -1) return; // Wait for newline

    const line = buffer.slice(0, nl).toString('utf8').trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;

    responseMode = 'ndjson';
    try {
      onMessage(JSON.parse(line));
    } catch (err) {
      console.error(err);
    }
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  drainBuffer(handleRpcMessage);
});

process.stdin.on('end', () => {
  process.exit(0);
});

console.error(`TrillFlix MCP v${APP_VERSION} (stdio) -> follows the running app, default ${DEFAULT_URL}`);
