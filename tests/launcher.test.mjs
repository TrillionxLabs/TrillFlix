import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installDesktopShortcut } from '../lib/launcher.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Desktop shortcut', () => {
  it('creates a TrillFlix launcher with an icon and no .command name', () => {
    const desktop = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-desktop-'));
    const previous = process.env.TRILLFLIX_DESKTOP_DIR;
    process.env.TRILLFLIX_DESKTOP_DIR = desktop;
    try {
      const result = installDesktopShortcut(ROOT);
      assert.equal(result.ok, true);
      assert.equal(result.name, 'TrillFlix');
      assert.equal(result.path.includes('.command'), false);
      assert.equal(fs.existsSync(result.path), true);
      if (process.platform === 'darwin') {
        const exe = path.join(result.path, 'Contents', 'MacOS', 'TrillFlix');
        const info = fs.readFileSync(path.join(result.path, 'Contents', 'Info.plist'), 'utf8');
        assert.equal(fs.statSync(exe).mode & 0o111, 0o111);
        assert.match(info, /CFBundleDisplayName/);
        assert.match(info, /TrillFlix/);
        assert.equal(fs.existsSync(path.join(result.path, 'Contents', 'Resources', 'AppIcon.icns')), true);
        assert.equal(result.icon, true);
      }
    } finally {
      if (previous === undefined) delete process.env.TRILLFLIX_DESKTOP_DIR;
      else process.env.TRILLFLIX_DESKTOP_DIR = previous;
      fs.rmSync(desktop, { recursive: true, force: true });
    }
  });
});
