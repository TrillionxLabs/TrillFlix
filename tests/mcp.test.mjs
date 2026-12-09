import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FAKE_TMDB = 'ci_test_token_not_real';
const FAKE_OMDB = 'ci_omdb_not_real';

function encodeMessage(message) {
  const json = JSON.stringify(message);
  return `Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`;
}

function startTrillFlix(dataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
      env: {
        ...process.env,
        PORT: '0',
        TRILLFLIX_DATA_DIR: dataDir,
        TRILLFLIX_IGNORE_MCP_CONFIG: '1',
        TMDB_API_TOKEN: '',
        OMDB_API_KEY: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error(`Server boot timeout. stderr: ${stderr}`));
    }, 8000);
    proc.stdout.on('data', (chunk) => {
      const match = chunk.toString().match(/http:\/\/localhost:(\d+)/);
      if (!match) return;
      clearTimeout(timer);
      resolve({ proc, baseUrl: `http://127.0.0.1:${match[1]}` });
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timer);
        reject(new Error(`Server exited early (${code}): ${stderr}`));
      }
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
        // already gone
      }
      resolve();
    }, 2000);
  });
}

function openMcp(env) {
  const proc = spawn(process.execPath, [path.join(ROOT, 'mcp', 'server.mjs')], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let buffer = Buffer.alloc(0);
  const waiters = [];

  const pump = () => {
    while (waiters.length) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd < 0) return;
      const header = buffer.slice(0, headerEnd).toString('utf8');
      const match = header.match(/Content-Length:\s*(\d+)/i);
      if (!match) throw new Error(`Bad MCP header: ${header}`);
      const length = Number(match[1]);
      const start = headerEnd + 4;
      if (buffer.length < start + length) return;
      const body = JSON.parse(buffer.slice(start, start + length).toString('utf8'));
      buffer = buffer.slice(start + length);
      waiters.shift()(body);
    }
  };

  proc.stdout.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    pump();
  });

  return {
    proc,
    send(message) {
      proc.stdin.write(encodeMessage(message));
    },
    next() {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('MCP response timeout')), 5000);
        waiters.push((body) => {
          clearTimeout(timer);
          resolve(body);
        });
        pump();
      });
    },
  };
}

describe('TrillFlix MCP', () => {
  it('speaks stdio JSON-RPC, hides keys, and reports when the app is stopped', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-mcp-'));
    fs.writeFileSync(
      path.join(dataDir, 'settings.json'),
      JSON.stringify({
        initialized: false,
        tmdbToken: FAKE_TMDB,
        omdbKey: FAKE_OMDB,
        profiles: [{ id: 'default', name: 'Viewer', avatar: 'prism', theme: 'obsidian', preferredServices: ['Netflix'] }],
      }),
      'utf8'
    );

    const app = await startTrillFlix(dataDir);
    const client = openMcp({ TRILLFLIX_URL: app.baseUrl, TRILLFLIX_IGNORE_MCP_CONFIG: '1' });
    try {
      const configRes = await fetch(`${app.baseUrl}/api/agent/mcp-config`);
      const config = await configRes.json();
      const configText = JSON.stringify(config);
      assert.equal(configRes.status, 200);
      assert.equal(config.cursor.mcpServers.trillflix.command, 'node');
      assert.equal(config.installDir, ROOT);
      assert.equal(config.cursor.mcpServers.trillflix.args[0], path.join(ROOT, 'mcp', 'server.mjs'));
      assert.equal(configText.includes(FAKE_TMDB), false);
      assert.equal(configText.includes(FAKE_OMDB), false);
      assert.equal(/eyJhbGci/.test(configText), false);

      client.send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'trillflix-test', version: '0' } },
      });
      const init = await client.next();
      assert.equal(init.id, 1);
      assert.equal(init.result.serverInfo.name, 'trillflix');
      assert.equal(init.result.protocolVersion, '2024-11-05');
      assert.match(init.result.instructions, /call agent_brief first/);
      assert.match(init.result.instructions, /doNotRecommendKeys/);

      client.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      client.send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      const listed = await client.next();
      const names = listed.result.tools.map((tool) => tool.name);
      assert.ok(names.includes('health'));
      assert.ok(names.includes('agent_brief'));
      assert.ok(names.includes('taste'));
      assert.ok(names.includes('update_taste'));
      assert.ok(names.includes('search'));

      client.send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'health', arguments: {} } });
      const health = await client.next();
      const healthText = health.result.content[0].text;
      assert.equal(health.result.isError, undefined);
      assert.match(healthText, /"hasTmdb": true/);
      assert.match(healthText, /"hasOmdb": true/);
      assert.equal(healthText.includes(FAKE_TMDB), false);
      assert.equal(healthText.includes(FAKE_OMDB), false);

      client.send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'agent_brief', arguments: {} } });
      const brief = await client.next();
      assert.match(brief.result.content[0].text, /"app": "TrillFlix"/);
      assert.equal(brief.result.content[0].text.includes(FAKE_TMDB), false);
    } finally {
      client.proc.stdin.end();
      await stopProcess(client.proc);
      await stopProcess(app.proc);
      fs.rmSync(dataDir, { recursive: true, force: true });
    }

    const offline = openMcp({ TRILLFLIX_URL: 'http://127.0.0.1:9' });
    try {
      offline.send({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'health', arguments: {} },
      });
      const down = await offline.next();
      assert.equal(down.result.isError, true);
      assert.match(down.result.content[0].text, /not running/);
    } finally {
      offline.proc.stdin.end();
      await stopProcess(offline.proc);
    }
  });

  it('follows the port file the app writes, without a port in the MCP config', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-port-'));
    const portFile = path.join(dataDir, 'port');
    const app = await startTrillFlix(dataDir);
    const port = new URL(app.baseUrl).port;
    fs.writeFileSync(portFile, `${port} ${app.proc.pid}\n`);
    const client = openMcp({ TRILLFLIX_URL: '', TRILLFLIX_PORT_FILE: portFile });
    try {
      client.send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'health', arguments: {} } });
      const health = await client.next();
      assert.equal(health.result.isError, undefined);
      assert.match(health.result.content[0].text, /"ok": true/);
    } finally {
      client.proc.stdin.end();
      await stopProcess(client.proc);
      await stopProcess(app.proc);
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it('writes taste.md through update_taste and reads it back', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-taste-'));
    const app = await startTrillFlix(dataDir);
    const client = openMcp({ TRILLFLIX_URL: app.baseUrl, TRILLFLIX_IGNORE_MCP_CONFIG: '1' });
    const markdown = [
      '# Viewer',
      '',
      '## Hard Bans',
      '- No reality TV',
      '',
      '## Loved (Taste Anchors)',
      '- The Wire',
      '',
      '## Mood / Preferences',
      '- Preferred Services: Netflix',
      '',
      '## Already Seen / Never Recommend Again',
      '- The Wire',
      '',
    ].join('\n');
    try {
      client.send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'update_taste', arguments: { content: markdown } },
      });
      const wrote = await client.next();
      assert.equal(wrote.result.isError, undefined);
      assert.match(wrote.result.content[0].text, /"ok": true/);

      client.send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'taste', arguments: {} } });
      const read = await client.next();
      const payload = JSON.parse(read.result.content[0].text);
      assert.equal(payload.content, markdown);
      assert.equal(fs.readFileSync(path.join(dataDir, 'taste.md'), 'utf8'), markdown);

      const tooBig = await fetch(`${app.baseUrl}/api/taste`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'x'.repeat(16 * 1024 + 1) }),
      });
      assert.equal(tooBig.status, 400);
      assert.equal(fs.readFileSync(path.join(dataDir, 'taste.md'), 'utf8'), markdown);
    } finally {
      client.proc.stdin.end();
      await stopProcess(client.proc);
      await stopProcess(app.proc);
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
