// Optional Desktop shortcut. The visible name is TrillFlix on every OS.
// macOS gets an app bundle (icon inside the bundle). Windows gets a .lnk.
// Linux gets a .desktop file. Nothing is named .command.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function desktopDir() {
  if (process.env.TRILLFLIX_DESKTOP_DIR) return path.resolve(process.env.TRILLFLIX_DESKTOP_DIR);
  const home = os.homedir();
  if (process.platform === 'linux' && process.env.XDG_DESKTOP_DIR) return process.env.XDG_DESKTOP_DIR;
  return path.join(home, 'Desktop');
}

function shQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function writeFile(filePath, contents, mode = 0o644) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
  fs.chmodSync(filePath, mode);
}

function buildIcns(pngPath, destIcns) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trillflix-icon-'));
  const iconset = path.join(tmp, 'AppIcon.iconset');
  fs.mkdirSync(iconset);
  const specs = [
    [16, 'icon_16x16.png'],
    [32, 'icon_16x16@2x.png'],
    [32, 'icon_32x32.png'],
    [64, 'icon_32x32@2x.png'],
    [128, 'icon_128x128.png'],
    [256, 'icon_128x128@2x.png'],
    [256, 'icon_256x256.png'],
    [512, 'icon_256x256@2x.png'],
    [512, 'icon_512x512.png'],
    [1024, 'icon_512x512@2x.png'],
  ];
  for (const [size, name] of specs) {
    const out = path.join(iconset, name);
    const result = spawnSync('sips', ['-z', String(size), String(size), pngPath, '--out', out], { stdio: 'ignore' });
    if (result.status !== 0) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return false;
    }
  }
  const built = spawnSync('iconutil', ['-c', 'icns', iconset, '-o', destIcns], { stdio: 'ignore' });
  fs.rmSync(tmp, { recursive: true, force: true });
  return built.status === 0 && fs.existsSync(destIcns);
}

function installMacApp(desktop, appRoot, pngPath) {
  const appPath = path.join(desktop, 'TrillFlix.app');
  fs.rmSync(appPath, { recursive: true, force: true });
  const macOsDir = path.join(appPath, 'Contents', 'MacOS');
  const resDir = path.join(appPath, 'Contents', 'Resources');
  fs.mkdirSync(macOsDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });
  const icnsPath = path.join(resDir, 'AppIcon.icns');
  const hasIcon = buildIcns(pngPath, icnsPath);
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>TrillFlix</string>
  <key>CFBundleDisplayName</key><string>TrillFlix</string>
  <key>CFBundleIdentifier</key><string>com.trillionxlabs.trillflix</string>
  <key>CFBundleExecutable</key><string>TrillFlix</string>
  <key>CFBundleIconFile</key><string>${hasIcon ? 'AppIcon' : ''}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1.0.0</string>
  <key>CFBundleShortVersionString</key><string>1.0.0</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`;
  writeFile(path.join(appPath, 'Contents', 'Info.plist'), plist);
  const script = `#!/bin/bash
DIR=${shQuote(appRoot)}
exec "$DIR/start.sh" start
`;
  writeFile(path.join(macOsDir, 'TrillFlix'), script, 0o755);
  return { path: appPath, name: 'TrillFlix', icon: hasIcon };
}

function installWindowsShortcut(desktop, appRoot, icoPath) {
  const lnk = path.join(desktop, 'TrillFlix.lnk');
  const target = path.join(appRoot, 'start.bat');
  const icon = fs.existsSync(icoPath) ? icoPath : target;
  const command = [
    '$s = New-Object -ComObject WScript.Shell',
    `$sc = $s.CreateShortcut(${psQuote(lnk)})`,
    `$sc.TargetPath = ${psQuote(target)}`,
    `$sc.WorkingDirectory = ${psQuote(appRoot)}`,
    '$sc.WindowStyle = 7',
    `$sc.IconLocation = ${psQuote(`${icon},0`)}`,
    "$sc.Description = 'Start TrillFlix'",
    '$sc.Save()',
  ].join('; ');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', command], { stdio: 'ignore' });
  if (result.status !== 0 || !fs.existsSync(lnk)) {
    throw new Error('Could not create the Windows shortcut');
  }
  return { path: lnk, name: 'TrillFlix', icon: fs.existsSync(icoPath) };
}

function installLinuxDesktop(desktop, appRoot, pngPath) {
  const filePath = path.join(desktop, 'TrillFlix.desktop');
  const start = path.join(appRoot, 'start.sh');
  const body = `[Desktop Entry]
Type=Application
Version=1.0
Name=TrillFlix
GenericName=TrillFlix
Comment=Start TrillFlix
Exec=${start} start
Path=${appRoot}
Icon=${pngPath}
Terminal=false
Categories=AudioVideo;
`;
  writeFile(filePath, body, 0o755);
  spawnSync('gio', ['set', filePath, 'metadata::trusted', 'true'], { stdio: 'ignore' });
  return { path: filePath, name: 'TrillFlix', icon: fs.existsSync(pngPath) };
}

export function installDesktopShortcut(appRoot) {
  const desktop = desktopDir();
  fs.mkdirSync(desktop, { recursive: true });
  const pngPath = path.join(appRoot, 'public', 'trillflix-icon.png');
  const icoPath = path.join(appRoot, 'public', 'trillflix-icon.ico');
  const platform = process.platform;
  const installed =
    platform === 'darwin'
      ? installMacApp(desktop, appRoot, pngPath)
      : platform === 'win32'
        ? installWindowsShortcut(desktop, appRoot, icoPath)
        : installLinuxDesktop(desktop, appRoot, pngPath);
  return { ok: true, platform, desktop, ...installed };
}
