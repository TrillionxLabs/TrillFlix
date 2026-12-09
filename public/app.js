const state = {
  items: [],
  copilotKey: null,
  favoriteProducers: [],
  favoriteActors: [],
  favoriteStudios: [],
  favoriteCountries: [],
  maybeKeys: [],
  settings: {
    initialized: true,
    activeProfileId: 'default',
    activeProfile: { id: 'default', name: 'Viewer', avatar: 'prism', avatarUrl: '' },
    profiles: [],
    theme: 'netflix',
    preferredServices: ['Netflix'],
    watchRegion: 'US',
    forYouCredits: 'cast',
    maxFeedItems: 20,
    scoutPresets: [
      { id: 'classics', label: 'Classics', icon: 'pillar', mode: 'classics' },
      { id: 'foreign', label: 'Foreign', icon: 'globe', mode: 'foreign' },
      { id: 'dark', label: 'Mystery', icon: 'moon', mode: 'dark' },
      { id: 'history', label: 'History', icon: 'compass', mode: 'history' },
    ],
    customScoring: null,
    compactActions: false,
    backgroundAsset: '',
    backgroundOpacity: 0.4,
    backgroundBlur: false,
    scoreGlyph: 'mono',
    minRatingCutoff: 7.2,
    minVotesCutoff: 500,
    spoilerShield: true,
    hasTmdb: true,
    hasOmdb: true,
    tmdbMask: '',
    omdbMask: '',
  },
  assetFiles: [],
  searchMode: 'titles',
  exploreStudio: '',
  exploreLang: '',
  exploreCountry: '',
  searchPlatforms: new Set(['preferred']),
  selectedFilters: new Set(),
  view: 'feed',
  feedCategory: null,
  focusedFeedKey: null,
  wizStep: 1,
  wizAvatar: 'prism',
  wizTheme: 'netflix',
  wizServices: new Set(),
  wizAvatarMode: 'icons',
  wizBans: new Set(),
  status: 'queue',
  platform: 'all',
  tag: null,
  search: '',
  sort: 'trillion',
  libraryVisibleCount: 48,
  libraryFilterSig: '',
  newProvider: 'netflix',
  newMediaType: 'both',
  newWindow: 6,
  newMinRating: 7.2,
  newResults: [],
  searchResults: [],
  activeKey: null,
};

const PRESET_TAGS = [
  'long-series',
  'detective',
  'palace-mystery',
  'horror',
  'adult-animation',
  'foreign',
  'crime',
  'sci-fi',
  'controversy',
  'documentary',
  'rewatchable',
  'classic',
];

const LENS_META = [
  ['tacticalStakes', 'Tactical Stakes'],
  ['investigativeBrain', 'Investigative Mind'],
  ['worldCraft', 'Rich World-Craft'],
  ['darkEdge', 'Dark / Horror Edge'],
  ['hiddenTruth', 'Hidden History'],
  ['bingeDepth', 'Long-Arc Depth'],
];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

let toastTimer;
function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

const STREAMING_SERVICES = [
  'Netflix',
  'HBO Max',
  'Amazon Prime Video',
  'Hulu',
  'Apple TV+',
  'Crunchyroll',
  'Disney+',
  'Peacock',
  'Paramount+',
  'Free',
];

const THEMES = [
  { id: 'obsidian', name: 'Obsidian Ivory', sub: 'TrillionxLabs · Warm Gold', swatches: ['#0c0b0a', '#f4e8d0', '#d4af37'] },
  { id: 'netflix', name: 'Netflix Crimson', sub: 'Charcoal · Cinema Red', swatches: ['#0b0b0c', '#f3f1ed', '#e50914'] },
  { id: 'hulu', name: 'Hulu Emerald', sub: 'Deep Slate · Vivid Green', swatches: ['#0a0e11', '#eef5f0', '#1ce783'] },
  { id: 'prime', name: 'Prime Cobalt', sub: 'Midnight Navy · Cyan', swatches: ['#090e18', '#edf3fc', '#00a8e1'] },
  { id: 'cyberpunk', name: 'Cyberpunk Neon', sub: 'TrillionxLabs · Cyan & Pink', swatches: ['#06060c', '#e8f7ff', '#00f5ff'] },
];

// Clean display titles & framing for public/backgrounds/*
const BG_LABELS = {
  'projection-booth-1.jpg': 'Projection Booth I',
  'projection-booth-2.jpg': 'Projection Booth II',
  'film-reel-macro.jpg': 'Film Reel Macro',
  'film-reel-silhouette.jpg': 'Film Reel Silhouette',
  'theater-sconce.jpg': 'Theater Sconce',
  'vintage-camera.jpg': 'Vintage Camera',
};

const BG_FRAMING = {
  'projection-booth-1.jpg': { pos: '100% 0%', size: 'cover' },
  'projection-booth-2.jpg': { pos: '100% 0%', size: 'cover' },
  'film-reel-macro.jpg': { pos: '100% 0%', size: 'cover' },
  'film-reel-silhouette.jpg': { pos: '100% 0%', size: 'cover' },
  'theater-sconce.jpg': { pos: '100% 0%', size: 'cover' },
  'vintage-camera.jpg': { pos: '100% 0%', size: 'cover' },
};

function skillCardText() {
  const origin = window.location.origin || 'http://127.0.0.1:4310';
  return `# TrillFlix Workspace Rules (TrillionxLabs)

1. TrillFlix must be running at ${origin}. If the trillflix MCP is connected, call agent_brief first. It includes taste.md, region, cutoffs, spoiler shield, and doNotRecommendKeys. Otherwise read taste.md AND fetch GET ${origin}/api/agent/brief. The connector follows this same port.
   - Respect status (feed, queue, watching, seen, dropped), ratings, notes, and handoffHistory.
   - Never re-recommend titles in doNotRecommendKeys (seen or dropped).
2. Respect Co-Pilot Focus & Spoiler Shield:
   - Check copilotFocus for the active title. Use discretion: if the user asks an unrelated question or wants general picks, answer naturally instead of forcing the active Co-Pilot title into unrelated topics.
   - When spoilerShield is ON, NEVER spoil past watchedSeasons / watchedEpisode / watchedAsOf unless explicitly overridden.
3. Verify live streaming availability with the TrillFlix MCP search or discover_new tools (TMDB provider data) for the configured watchRegion (default US). Never guess from memory. Optional raw catalog MCP: npx -y tmdb-mcp, keys only in that process env.
4. Enforce configured minRatingCutoff / minVotesCutoff, maxFeedItems (default 20 — prepend new picks, oldest unseen feed picks auto-prune), and Hard Bans in taste.md. You can also customize the 4 flanking Mix Footer presets via POST /api/settings (scoutPresets).
5. Safe TrillFlix Score Tuning: tune per-profile lens weights via POST /api/scoring/custom (weights clamped 0–2.0; user can revert anytime).
6. When the user rates, skips, finishes, or names a ban or a loved title, call taste, then update_taste with the full Markdown. Keep Hard Bans, Loved, Mood / Preferences, and Already Seen unless that section is the one being changed.
7. User-Mode Safety Guardrail: ONLY update user data (taste.md, watchlist.json, settings.json, profiles/*) or call local ${origin}/api/* endpoints. NEVER modify app source code (server.mjs, lib/*, public/*, mcp/*) unless the user explicitly asks for code changes.`;
}

let detectedMcp = { dir: '', snippet: '' };
let wizMcpMode = 'prompt';

function mcpScriptPath(dir) {
  const clean = String(dir || '').trim().replace(/[\\/]+$/, '');
  if (!clean) return '';
  const sep = clean.includes('\\') && !clean.includes('/') ? '\\' : '/';
  return `${clean}${sep}mcp${sep}server.mjs`;
}

function mcpConfigForDir(dir) {
  return JSON.stringify(
    {
      mcpServers: {
        trillflix: {
          command: 'node',
          args: [mcpScriptPath(dir)],
        },
      },
    },
    null,
    2
  );
}

function quickPromptText(dir) {
  const origin = window.location.origin || 'http://127.0.0.1:4310';
  const script = mcpScriptPath(dir);
  return `Add this local MCP server, then restart the client.

Name: trillflix
Command: node
Args: ${script}

TrillFlix is running at ${origin}. After restart, call agent_brief before recommending anything.`;
}

function shortInstallPath(dir) {
  const clean = String(dir || '').trim();
  if (!clean) return 'Not detected';
  if (clean.length <= 42) return clean;
  const parts = clean.split(/[/\\]/).filter(Boolean);
  const sep = clean.includes('\\') && !clean.includes('/') ? '\\' : '/';
  if (parts.length < 2) return clean;
  return `${parts[0]}${sep}…${sep}${parts[parts.length - 1]}`;
}

function refreshWizMcpCard() {
  const dir = $('#wizInstallDir')?.value || detectedMcp.dir;
  const prompt = $('#wizMcpPrompt');
  const json = $('#wizMcpCode');
  if (prompt) prompt.textContent = dir ? quickPromptText(dir) : detectedMcp.snippet;
  if (json) json.textContent = dir ? mcpConfigForDir(dir) : detectedMcp.snippet;
  const label = $('#wizInstallPathLabel');
  if (label) label.textContent = shortInstallPath(dir);
  const file = $('#wizMcpFileLabel');
  if (file) file.textContent = wizMcpMode === 'json' ? 'mcp.json' : 'Prompt';
  if (prompt) prompt.classList.toggle('hidden', wizMcpMode !== 'prompt');
  if (json) json.classList.toggle('hidden', wizMcpMode !== 'json');
}

function currentMcpCopyText() {
  const dir = $('#wizInstallDir')?.value || detectedMcp.dir;
  if (!dir) return detectedMcp.snippet;
  return wizMcpMode === 'json' ? mcpConfigForDir(dir) : quickPromptText(dir);
}

function flashCopied(btn) {
  if (!btn) return;
  if (!btn.dataset.label) btn.dataset.label = btn.textContent;
  btn.textContent = 'Copied ✓';
  btn.classList.add('is-copied');
  clearTimeout(btn._copiedTimer);
  btn._copiedTimer = setTimeout(() => {
    btn.textContent = btn.dataset.label;
    btn.classList.remove('is-copied');
  }, 2000);
}

async function loadMcpSnippet() {
  if (!detectedMcp.dir) {
    try {
      const cfg = await api('/api/agent/mcp-config');
      detectedMcp = {
        dir: cfg.installDir || '',
        snippet: JSON.stringify(cfg.cursor, null, 2),
      };
    } catch (err) {
      detectedMcp = { dir: '', snippet: `Could not detect the install folder: ${err.message}` };
    }
  }
  const settingsCode = $('#mcpConfigCode');
  if (settingsCode) settingsCode.textContent = detectedMcp.snippet;
  const input = $('#wizInstallDir');
  if (input && !input.value) input.value = detectedMcp.dir;
  refreshWizMcpCard();
  return currentMcpCopyText();
}

function formatScoreBadge(score) {
  if (!score) return '—';
  return `${score}<span class="math-t is-sup">T</span>`;
}

const AVATAR_SVGS = {
  prism: {
    label: 'Prism',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 21 9 12 22 3 9 12 2"/><polyline points="3 9 12 12 21 9"/><line x1="12" y1="2" x2="12" y2="22"/></svg>',
  },
  camera: {
    label: 'Movie Camera',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="7" r="3"/><circle cx="15" cy="7" r="2.5"/><rect x="4" y="11" width="12" height="8" rx="2"/><polygon points="16 13.5 21 11 21 19 16 16.5"/></svg>',
  },
  clapper: {
    label: 'Director Clapper',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8H4Z"/><path d="m4 11 16-4-1.2-3.5a1 1 0 0 0-1.2-.7L3.8 6.4a1 1 0 0 0-.7 1.2L4 11Z"/><line x1="9" y1="5.2" x2="11" y2="9.2"/><line x1="14" y1="3.9" x2="16" y2="7.9"/></svg>',
  },
  aperture: {
    label: 'Cinema Lens',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="14.31" y1="8" x2="20.05" y2="17.94"/><line x1="9.69" y1="8" x2="21.17" y2="8"/><line x1="7.38" y1="12" x2="13.12" y2="2.06"/><line x1="9.69" y1="16" x2="3.95" y2="6.06"/><line x1="14.31" y1="16" x2="2.83" y2="16"/><line x1="16.62" y1="12" x2="10.88" y2="21.94"/></svg>',
  },
  king: {
    label: 'Chess King',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2.5" x2="12" y2="7"/><line x1="9.8" y1="4.5" x2="14.2" y2="4.5"/><path d="M7.5 16.5 6 10.5c0-2 1.8-3.5 3.6-3.5 1.1 0 2 .5 2.4 1.3.4-.8 1.3-1.3 2.4-1.3 1.8 0 3.6 1.5 3.6 3.5l-1.5 6Z"/><path d="M6.5 20.5h11l-.8-4H7.3l-.8 4Z"/></svg>',
  },
  knight: {
    label: 'Chess Knight',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20.5h10v-2.2H7v2.2Z"/><path d="M8.5 18.3c.4-2.5 1.8-4.1 2.8-5.3-1.4-.3-2.6-.1-3.8.5l-.9-1.5c1.5-2.6 2.8-4.8 4.4-6.7l.4-2.3 2.4 1.5c2.6.8 4.4 3.4 4.2 6.8-.2 2.9-1.1 5.1-2.5 7H8.5Z"/><circle cx="11.5" cy="8.5" r="0.8" fill="currentColor"/></svg>',
  },
  crown: {
    label: 'Curator Crown',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h18l-2-11-4.5 4.5L12 5l-2.5 6.5L5 7l-2 11Z"/></svg>',
  },
  moon: {
    label: 'Midnight Screening',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>',
  },
  flame: {
    label: 'Cult Classic',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c.5 3.5-2 5.5-2 8.5a4 4 0 0 0 8 0c0-3.5-2.5-5.5-2.5-5.5s1 2-1 3.5C15 6 13.5 3.5 12 2Z"/><path d="M8.5 10.5C6.5 12 6 14 6 15.5a6 6 0 0 0 12 0"/></svg>',
  },
};

const AVATAR_EMOJIS = ['🎬', '🍿', '🎥', '🎭', '♟️', '👑', '🔥', '🌙', '⚡', '🦊', '🐉', '👾', '🎧', '☕', '🖤'];
const AVATAR_CHOICES = ['monogram', ...Object.keys(AVATAR_SVGS)];

function getInitials(name) {
  const parts = String(name || 'T').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'T').slice(0, 2).toUpperCase();
}

function renderAvatarIcon(id, name = 'T', size = 15) {
  if (!id || id === '✦') id = 'prism';
  if (id === 'monogram' || id.startsWith('mono:')) {
    const custom = id.startsWith('mono:') ? id.slice(5).trim().toUpperCase() : '';
    const letters = custom || getInitials(name);
    return `<span class="avatar-mono" style="font-size:${Math.round(size * 0.92)}px;">${escapeHtml(letters)}</span>`;
  }
  if (AVATAR_SVGS[id]?.svg) {
    return AVATAR_SVGS[id].svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
  }
  return `<span style="font-size:${Math.round(size * 0.95)}px;line-height:1;">${escapeHtml(id)}</span>`;
}

// Client-side square center-crop & scale to 128x128 JPEG data URL (safe, tiny ~10KB)
function resizeImageToAvatarDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const STUDIO_CHOICES = [
  { id: 'a24', label: 'A24' },
  { id: 'neon', label: 'NEON' },
  { id: 'blumhouse', label: 'Blumhouse' },
  { id: 'ghibli', label: 'Studio Ghibli' },
  { id: 'hbo', label: 'HBO' },
  { id: 'amc', label: 'AMC' },
  { id: 'bbc', label: 'BBC' },
  { id: 'tvn', label: 'tvN' },
  { id: 'indie', label: 'Indie Cinema' },
];

const LANG_COUNTRY_CHOICES = [
  { lang: 'ko', country: 'KR', label: 'Korean (KR)' },
  { lang: 'ja', country: 'JP', label: 'Japanese (JP)' },
  { lang: 'es', country: 'ES', label: 'Spanish (ES)' },
  { lang: 'zh', country: 'CN', label: 'Chinese (CN)' },
  { lang: 'fr', country: 'FR', label: 'French (FR)' },
  { lang: 'de', country: 'DE', label: 'German (DE)' },
  { lang: 'it', country: 'IT', label: 'Italian (IT)' },
  { lang: 'en', country: 'GB', label: 'British (UK)' },
];

const WIZ_BAN_OPTIONS = [
  'No reality TV, dating, or cooking competition shows',
  'No CW-style teen drama or filler',
  'Minimum 500+ votes & 7.2+ rating',
  'No superhero / franchise reboots',
];

function renderAvatarHtml(profile, size = 15) {
  if (profile?.avatarUrl) {
    return `<img src="${escapeHtml(profile.avatarUrl)}" alt="" />`;
  }
  return renderAvatarIcon(profile?.avatar || 'prism', profile?.name || 'T', size);
}

function renderProfilePill() {
  const p = state.settings.activeProfile || { name: 'Viewer', avatar: 'prism' };
  const av = $('#profilePillAvatar');
  const nm = $('#profilePillName');
  if (av) av.innerHTML = renderAvatarHtml(p, 18);
  if (nm) nm.textContent = p.name || 'Viewer';

  const menu = $('#profileMenu');
  if (!menu) return;
  const profiles = state.settings.profiles || [p];
  menu.innerHTML = `
    ${profiles
      .map(
        (prof) => `
      <button class="profile-menu-item ${prof.id === state.settings.activeProfileId ? 'active' : ''}" data-switch-prof="${escapeHtml(prof.id)}">
        <span class="profile-avatar" style="width:22px;height:22px;font-size:11px;">${renderAvatarHtml(prof)}</span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(prof.name)}</span>
        ${prof.id === state.settings.activeProfileId ? '<span>✓</span>' : ''}
      </button>`
      )
      .join('')}
    <div class="settings-nav-divider"></div>
    <button class="profile-menu-item" id="menuEditProfile">✎ Edit Profile &amp; Avatar</button>
    <button class="profile-menu-item" id="menuNewProfile">+ Add Profile</button>
  `;

  menu.querySelectorAll('[data-switch-prof]').forEach((btn) => {
    btn.onclick = async () => {
      menu.classList.add('hidden');
      if (btn.dataset.switchProf === state.settings.activeProfileId) return;
      await api('/api/profiles/switch', {
        method: 'POST',
        body: JSON.stringify({ id: btn.dataset.switchProf }),
      });
      await loadSettings();
      await loadWatchlist();
      showToast(`Switched to ${state.settings.activeProfile?.name}`);
    };
  });

  $('#menuEditProfile').onclick = () => {
    menu.classList.add('hidden');
    openSettings('sec-profile');
  };

  $('#menuNewProfile').onclick = async () => {
    menu.classList.add('hidden');
    const name = prompt('New profile name (e.g. Guest, Partner, Sci-Fi):');
    if (!name || !name.trim()) return;
    await api('/api/profiles', {
      method: 'POST',
      body: JSON.stringify({ name: name.trim(), avatar: '🍿', theme: state.settings.theme }),
    });
    await loadSettings();
    await loadWatchlist();
    showToast(`Created profile "${name.trim()}"`);
  };
}

function applyBackgroundWatermark(assetFile, opacity = 0.4, blur = false) {
  if (assetFile) {
    const frame = BG_FRAMING[assetFile] || { pos: 'top right', size: 'cover' };
    document.body.style.setProperty('--bg-watermark', `url('/backgrounds/${encodeURIComponent(assetFile)}')`);
    document.body.style.setProperty('--bg-watermark-opacity', String(opacity ?? 0.4));
    document.body.style.setProperty('--bg-pos', frame.pos);
    document.body.style.setProperty('--bg-size', frame.size);
    document.body.style.setProperty('--bg-blur', blur ? '2px' : '0px');
  } else {
    document.body.style.setProperty('--bg-watermark', 'none');
    document.body.style.setProperty('--bg-watermark-opacity', '0');
  }
}

async function loadSettings() {
  try {
    const [s, assetsRes] = await Promise.all([api('/api/settings'), api('/api/assets').catch(() => ({ files: [] }))]);
    state.settings = s;
    state.assetFiles = assetsRes.files || [];
    state.newMinRating = Number(s.minRatingCutoff ?? 7.2);
    applyTheme(!s.initialized ? 'netflix' : s.theme || 'netflix');
    applyBackgroundWatermark(s.backgroundAsset, s.backgroundOpacity, s.backgroundBlur);
    document.body.classList.toggle('compact-actions', Boolean(s.compactActions));
    renderProfilePill();
    renderSettingsUI();
    renderSearchPlatformBar();
    renderExploreChips();
    const missing = !s.hasTmdb || !s.hasOmdb;
    $('#gearNotifDot')?.classList.toggle('hidden', !missing);
    $('#keysNavDot')?.classList.toggle('hidden', !missing);
    if (!s.initialized || !s.hasTmdb) {
      openInitWizard();
    }
  } catch {
    // ignore
  }
}

function applyTheme(themeId) {
  document.body.dataset.theme = themeId || 'netflix';
}

function renderSettingsUI() {
  const s = state.settings;
  const active = s.activeProfile || { id: 'default', name: 'Viewer', avatar: '✦', avatarUrl: '' };

  // Profile editor
  if ($('#editProfileName')) {
    $('#editProfileName').value = active.name || '';
    $('#editProfileAvatarUrl').value = active.avatarUrl || '';
    $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
    $('#profileCountLabel').textContent = `${(s.profiles || []).length} profile${(s.profiles || []).length === 1 ? '' : 's'}`;
    $('#deleteProfileBtn').classList.toggle('hidden', (s.profiles || []).length <= 1);

    const picker = $('#avatarPicker');
    picker.innerHTML = '';
    for (const ico of Object.keys(AVATAR_SVGS)) {
      const b = document.createElement('button');
      b.type = 'button';
      const curKey = AVATAR_SVGS[active.avatar] ? active.avatar : '';
      b.className = `avatar-opt ${!active.avatarUrl && curKey === ico ? 'active' : ''}`;
      b.title = AVATAR_SVGS[ico].label;
      b.innerHTML = renderAvatarIcon(ico, active.name || 'T', 15);
      b.onclick = () => {
        active.avatar = ico;
        active.avatarUrl = '';
        $('#editProfileAvatarUrl').value = '';
        $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
        picker.querySelectorAll('.avatar-opt').forEach((x) => x.classList.toggle('active', x === b));
      };
      picker.appendChild(b);
    }

    const ePicker = $('#emojiPicker');
    if (ePicker) {
      ePicker.innerHTML = '';
      for (const em of AVATAR_EMOJIS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `avatar-opt ${!active.avatarUrl && active.avatar === em ? 'active' : ''}`;
        b.textContent = em;
        b.onclick = () => {
          active.avatar = em;
          active.avatarUrl = '';
          $('#editProfileAvatarUrl').value = '';
          $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
          ePicker.querySelectorAll('.avatar-opt').forEach((x) => x.classList.toggle('active', x === b));
        };
        ePicker.appendChild(b);
      }
    }

    if ($('#customMonoInput')) {
      $('#customMonoInput').value = (active.avatar || '').startsWith('mono:') ? active.avatar.slice(5) : '';
    }
  }

  // Favorites summary chips (Producers, Actors, Studios, Countries)
  const favWrap = $('#settingsFavChips');
  if (favWrap) {
    const chips = [
      ...(state.favoriteProducers || []).map((p) => ({ label: `★ ${p.name}`, role: 'Producer' })),
      ...(state.favoriteActors || []).map((a) => ({ label: `★ ${a.name}`, role: 'Actor' })),
      ...(state.favoriteStudios || []).map((st) => ({ label: `★ ${st}`, role: 'Studio' })),
      ...(state.favoriteCountries || []).map((c) => ({ label: `★ ${c}`, role: 'Country' })),
    ];
    favWrap.innerHTML = chips.length
      ? chips.map((c) => `<span class="person-chip fav">${escapeHtml(c.label)} <span class="role">${c.role}</span></span>`).join('')
      : '<span class="helper-note">No favorites starred yet — star directors, actors, studios, or countries from Search or any title drawer.</span>';
  }

  // Key boxes + missing notification border
  const tmdbBox = $('#tmdbKeyBox');
  const omdbBox = $('#omdbKeyBox');
  tmdbBox.classList.toggle('missing', !s.hasTmdb);
  omdbBox.classList.toggle('missing', !s.hasOmdb);

  const tStatus = $('#tmdbKeyStatus');
  tStatus.className = `key-status ${s.hasTmdb ? '' : 'warn'}`;
  tStatus.textContent = s.hasTmdb
    ? `✓ Connected (${s.tmdbMask} via ${s.keySource})`
    : '⚠ Missing TMDB Read Access Token — required for posters, search, and Netflix availability.';

  const oStatus = $('#omdbKeyStatus');
  oStatus.className = `key-status ${s.hasOmdb ? '' : 'warn'}`;
  oStatus.textContent = s.hasOmdb
    ? `✓ Connected (${s.omdbMask})`
    : 'Optional: Add an OMDb key to unlock IMDb, Rotten Tomatoes & Metacritic scores.';

  // Preferred streaming services
  const svcGrid = $('#settingsServiceGrid');
  svcGrid.innerHTML = '';
  const pref = new Set(s.preferredServices || ['Netflix']);
  for (const svc of STREAMING_SERVICES) {
    const btn = document.createElement('button');
    btn.className = `pill ${pref.has(svc) ? 'active' : ''}`;
    btn.textContent = pref.has(svc) ? `✓ ${svc}` : svc;
    btn.onclick = async () => {
      if (pref.has(svc)) pref.delete(svc);
      else pref.add(svc);
      const next = [...pref];
      const updated = await api('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ preferredServices: next }),
      });
      state.settings = updated;
      renderSettingsUI();
      renderSearchPlatformBar();
      if (state.searchResults.length) renderGroupedSearchResults();
      showToast('Updated preferred streaming services');
    };
    svcGrid.appendChild(btn);
  }

  // Themes
  const tGrid = $('#themeGrid');
  tGrid.innerHTML = '';
  for (const t of THEMES) {
    const card = document.createElement('button');
    card.className = `theme-card ${s.theme === t.id ? 'active' : ''}`;
    card.innerHTML = `
      <div class="theme-swatches">
        ${t.swatches.map((c) => `<span class="swatch" style="background:${c}"></span>`).join('')}
      </div>
      <div style="font-weight:600;font-size:13px;">${t.name}</div>
      <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${t.sub}</div>
    `;
    card.onclick = async () => {
      applyTheme(t.id);
      const updated = await api('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ theme: t.id }),
      });
      state.settings = updated;
      renderSettingsUI();
      showToast(`Theme: ${t.name}`);
    };
    tGrid.appendChild(card);
  }

  $('#skillCardCode').textContent = skillCardText();
  loadMcpSnippet();

  const curBrandIcon = localStorage.getItem('trillflix_brand_icon') === 'popcorn' ? 'popcorn' : 'slushee';
  applyBrandIcon(curBrandIcon);
  $$('#brandIconToggle .brand-icon-tile').forEach((btn) => {
    const icon = btn.dataset.bicon;
    const on = curBrandIcon === icon;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.onclick = () => {
      localStorage.setItem('trillflix_brand_icon', icon);
      applyBrandIcon(icon);
      renderSettingsUI();
      showToast(icon === 'slushee' ? 'Header icon: Slushee' : 'Header icon: Popcorn');
    };
  });

  $$('#compactModeToggle .seg-btn').forEach((btn) => {
    const isCompact = btn.dataset.compact === 'true';
    btn.classList.toggle('active', Boolean(s.compactActions) === isCompact);
    btn.onclick = async () => {
      document.body.classList.toggle('compact-actions', isCompact);
      const updated = await api('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ compactActions: isCompact }),
      });
      state.settings = updated;
      renderSettingsUI();
      showToast(isCompact ? 'Card actions: Bottom Icon Squircles' : 'Card actions: Full Labels');
    };
  });

  // Streaming Country / Region + Library Refresh
  if ($('#settingWatchRegion')) {
    $('#settingWatchRegion').value = s.watchRegion || 'US';
    $('#settingWatchRegion').onchange = async (e) => {
      const reg = e.target.value;
      const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ watchRegion: reg }) });
      state.settings = updated;
      showToast(`Streaming region set to ${reg} — click Refresh Library to update saved titles`);
    };
  }
  if ($('#refreshProvidersBtn')) {
    $('#refreshProvidersBtn').onclick = async () => {
      const btn = $('#refreshProvidersBtn');
      const reg = state.settings.watchRegion || 'US';
      btn.disabled = true;
      btn.textContent = 'Refreshing...';
      try {
        const res = await api('/api/watchlist/refresh-providers', { method: 'POST' });
        await loadWatchlist();
        showToast(`Updated streaming availability for ${res.updated} titles (${res.region})`);
      } catch (err) {
        showToast(`Refresh failed: ${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Refresh Library';
      }
    };
  }

  // For You Feed Preferences (Cast vs Crew + Max Feed Cap)
  $$('#forYouCreditsToggle .seg-btn').forEach((btn) => {
    const mode = btn.dataset.credits;
    btn.classList.toggle('active', (s.forYouCredits || 'cast') === mode);
    btn.onclick = async () => {
      const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ forYouCredits: mode }) });
      state.settings = updated;
      renderSettingsUI();
      renderFeed();
      showToast(mode === 'cast' ? 'For You cards now highlight Cast' : 'For You cards now highlight Crew');
    };
  });
  if ($('#settingMaxFeed')) {
    $('#settingMaxFeed').value = String(s.maxFeedItems || 20);
    $('#settingMaxFeed').onchange = async (e) => {
      const v = Number(e.target.value);
      const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ maxFeedItems: v }) });
      state.settings = updated;
      showToast(`For You feed cap set to ${v} picks`);
    };
  }

  // Render dynamic emoji-free Mix Footer (centered Power icon flanked by 4 presets)
  renderScoutFooter();

  // Discovery Cutoffs
  if ($('#settingMinRating')) {
    $('#settingMinRating').value = String(s.minRatingCutoff ?? 7.2);
    $('#settingMinRating').onchange = async (e) => {
      const v = Number(e.target.value);
      const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ minRatingCutoff: v }) });
      state.settings = updated;
      state.newMinRating = v;
      if ($('#newMinRating')) $('#newMinRating').value = String(v);
      showToast(v === 0 ? 'Rating cutoff disabled' : `Rating cutoff set to ${v}+`);
    };
  }
  if ($('#settingMinVotes')) {
    $('#settingMinVotes').value = String(s.minVotesCutoff ?? 500);
    $('#settingMinVotes').onchange = async (e) => {
      const v = Number(e.target.value);
      const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ minVotesCutoff: v }) });
      state.settings = updated;
      showToast(v === 0 ? 'Vote floor disabled' : `Vote floor set to ${v}+`);
    };
  }

  // Spoiler Shield & Custom TrillFlix Scoring
  $$('#spoilerShieldToggle .seg-btn').forEach((btn) => {
    const on = btn.dataset.spoiler === 'true';
    btn.classList.toggle('active', Boolean(s.spoilerShield !== false) === on);
    btn.onclick = async () => {
      const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ spoilerShield: on }) });
      state.settings = updated;
      renderSettingsUI();
      showToast(on ? 'Spoiler Shield ON — agent will protect unviewed episodes' : 'Spoiler Shield OFF');
    };
  });

  if ($('#scoringModeLabel') && $('#revertScoringBtn')) {
    const cs = s.customScoring;
    $('#scoringModeLabel').textContent = cs
      ? `Active: ${cs.label || 'Custom Agent-Tuned'} (updated ${new Date(cs.updatedAt).toLocaleDateString()})`
      : 'Using Default TrillFlix Score (works out-of-the-box with zero embeddings).';
    $('#revertScoringBtn').classList.toggle('hidden', !cs);
    $('#revertScoringBtn').onclick = async () => {
      await api('/api/scoring/custom', { method: 'DELETE' });
      await loadSettings();
      await loadWatchlist();
      showToast('Reverted to Default TrillFlix Score');
    };
  }

  // Background Watermark Picker (cycles through assets/ + blur toggle)
  const bgGrid = $('#bgPickerGrid');
  if (bgGrid) {
    bgGrid.innerHTML = '';
    const choices = ['', ...(state.assetFiles || [])];
    const selectBg = async (file) => {
      applyBackgroundWatermark(file, state.settings.backgroundOpacity ?? 0.4, state.settings.backgroundBlur);
      const updated = await api('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ backgroundAsset: file }),
      });
      state.settings = updated;
      renderSettingsUI();
    };

    for (const file of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bg-thumb ${(s.backgroundAsset || '') === file ? 'active' : ''}`;
      if (!file) {
        btn.textContent = 'None';
      } else {
        const pretty = BG_LABELS[file] || file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        btn.innerHTML = `<img src="/backgrounds/${encodeURIComponent(file)}" alt="${escapeHtml(pretty)}" loading="lazy" /><span class="bg-thumb-label">${escapeHtml(pretty)}</span>`;
      }
      btn.onclick = () => selectBg(file);
      bgGrid.appendChild(btn);
    }

    const blurBtn = $('#bgBlurBtn');
    if (blurBtn) {
      blurBtn.textContent = s.backgroundBlur ? 'Soft Blur' : 'Blur: Off';
      blurBtn.onclick = async () => {
        const nextBlur = !state.settings.backgroundBlur;
        applyBackgroundWatermark(state.settings.backgroundAsset, state.settings.backgroundOpacity ?? 0.4, nextBlur);
        const updated = await api('/api/settings', { method: 'POST', body: JSON.stringify({ backgroundBlur: nextBlur }) });
        state.settings = updated;
        renderSettingsUI();
      };
    }

    const slider = $('#bgOpacitySlider');
    const valLbl = $('#bgOpacityVal');
    if (slider && valLbl) {
      const op = s.backgroundOpacity ?? 0.4;
      slider.value = String(op);
      valLbl.textContent = `${Math.round(op * 100)}%`;
      slider.oninput = (e) => {
        const v = Number(e.target.value);
        valLbl.textContent = `${Math.round(v * 100)}%`;
        applyBackgroundWatermark(state.settings.backgroundAsset, v, state.settings.backgroundBlur);
      };
      slider.onchange = async (e) => {
        const v = Number(e.target.value);
        const updated = await api('/api/settings', {
          method: 'POST',
          body: JSON.stringify({ backgroundOpacity: v }),
        });
        state.settings = updated;
      };
    }
  }
}

function openSettings(sectionId) {
  renderSettingsUI();
  $('#settingsBackdrop').classList.remove('hidden');
  $('#settingsModal').classList.remove('hidden');
  if (sectionId) {
    const sec = document.getElementById(sectionId);
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function closeSettings() {
  $('#settingsBackdrop').classList.add('hidden');
  $('#settingsModal').classList.add('hidden');
}

// --- 4-STEP INIT WIZARD ---
function openInitWizard() {
  state.wizStep = 1;
  const active = state.settings.activeProfile || { name: '', avatar: '✦', avatarUrl: '' };
  state.wizAvatar = active.avatar || '✦';
  state.wizTheme = state.settings.initialized ? state.settings.theme || 'netflix' : 'netflix';
  applyTheme(state.wizTheme);
  state.wizBans = new Set();
  state.wizServices = state.settings.initialized
    ? new Set(state.settings.preferredServices || [])
    : new Set();
  $('#wizName').value = active.name || '';
  $('#wizAvatarUrl').value = active.avatarUrl || '';
  const keyNote = $('#wizKeySourceNote');
  if (keyNote) {
    if (state.settings.keySource === 'mcp' && state.settings.hasTmdb) {
      keyNote.textContent =
        'A TMDB token is already available from your local tmdb MCP config. Leave the field blank to keep using it, or paste a token to store it in settings.json on this machine.';
    } else if (state.settings.hasTmdb && state.settings.keySource === 'settings') {
      keyNote.textContent = 'A TMDB token is already saved in settings.json. Leave the field blank to keep it.';
    } else if (state.settings.keySource === 'env' && state.settings.hasTmdb) {
      keyNote.textContent =
        'A TMDB token is already available from the environment. Leave the field blank to keep using it, or paste a token to store it in settings.json.';
    } else {
      keyNote.textContent =
        'Paste your free keys below. They are saved only in gitignored settings.json and are never written into the MCP config.';
    }
  }
  loadMcpSnippet();
  renderWizardControls();
  updateWizardStep();
  $('#initBackdrop').classList.remove('hidden');
  $('#initModal').classList.remove('hidden');
}

function closeInitWizard() {
  $('#initBackdrop').classList.add('hidden');
  $('#initModal').classList.add('hidden');
}

function wizardAvatarProfile() {
  return {
    avatar: state.wizAvatar || 'prism',
    avatarUrl: $('#wizAvatarUrl')?.value || '',
    name: $('#wizName')?.value || 'Viewer',
  };
}

function refreshWizAvatarPreview() {
  const preview = $('#wizAvatarPreview');
  if (preview) preview.innerHTML = renderAvatarHtml(wizardAvatarProfile(), 26);
}

function setWizAvatarMode(mode) {
  state.wizAvatarMode = mode;
  $$('#wizAvatarModeTabs .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.amode === mode));
  $('#wizAvatarPicker')?.classList.toggle('hidden', mode !== 'icons');
  $('#wizEmojiPanel')?.classList.toggle('hidden', mode !== 'emoji');
  $('#wizMonoPanel')?.classList.toggle('hidden', mode !== 'monogram');
  $('#wizPhotoPanel')?.classList.toggle('hidden', mode !== 'photo');
  if (mode === 'monogram' && !String(state.wizAvatar).startsWith('mono:') && state.wizAvatar !== 'monogram') {
    const custom = ($('#wizCustomMono')?.value || '').trim().toUpperCase().slice(0, 2);
    state.wizAvatar = custom ? `mono:${custom}` : 'monogram';
    if ($('#wizAvatarUrl')) $('#wizAvatarUrl').value = '';
  }
  refreshWizAvatarPreview();
}

function renderWizardControls() {
  const ap = $('#wizAvatarPicker');
  const wizCurName = $('#wizName')?.value || 'T';
  if (ap) {
    ap.innerHTML = '';
    for (const ico of Object.keys(AVATAR_SVGS)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `avatar-opt ${!$('#wizAvatarUrl')?.value && state.wizAvatar === ico ? 'active' : ''}`;
      b.title = AVATAR_SVGS[ico].label;
      b.innerHTML = renderAvatarIcon(ico, wizCurName, 15);
      b.onclick = () => {
        state.wizAvatar = ico;
        $('#wizAvatarUrl').value = '';
        ap.querySelectorAll('.avatar-opt').forEach((x) => x.classList.toggle('active', x === b));
        refreshWizAvatarPreview();
      };
      ap.appendChild(b);
    }
  }

  const emojiPicker = $('#wizEmojiPicker');
  if (emojiPicker) {
    emojiPicker.innerHTML = '';
    for (const em of AVATAR_EMOJIS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `avatar-opt ${!$('#wizAvatarUrl')?.value && state.wizAvatar === em ? 'active' : ''}`;
      b.textContent = em;
      b.onclick = () => {
        state.wizAvatar = em;
        $('#wizAvatarUrl').value = '';
        emojiPicker.querySelectorAll('.avatar-opt').forEach((x) => x.classList.toggle('active', x === b));
        refreshWizAvatarPreview();
      };
      emojiPicker.appendChild(b);
    }
  }

  if ($('#wizCustomMono') && String(state.wizAvatar).startsWith('mono:')) {
    $('#wizCustomMono').value = state.wizAvatar.slice(5);
  }
  setWizAvatarMode(state.wizAvatarMode || 'icons');

  // Themes
  const tg = $('#wizThemeGrid');
  tg.innerHTML = '';
  for (const t of THEMES) {
    const c = document.createElement('button');
    c.className = `theme-card ${state.wizTheme === t.id ? 'active' : ''}`;
    c.innerHTML = `
      <div class="theme-swatches">${t.swatches.map((s) => `<span class="swatch" style="background:${s}"></span>`).join('')}</div>
      <div style="font-weight:600;font-size:12.5px;">${t.name}</div>
    `;
    c.onclick = () => {
      state.wizTheme = t.id;
      applyTheme(t.id);
      renderWizardControls();
    };
    tg.appendChild(c);
  }

  // Services
  const sg = $('#wizServices');
  sg.innerHTML = '';
  for (const svc of STREAMING_SERVICES) {
    const b = document.createElement('button');
    b.className = `pill ${state.wizServices.has(svc) ? 'active' : ''}`;
    b.textContent = state.wizServices.has(svc) ? `✓ ${svc}` : svc;
    b.onclick = () => {
      if (state.wizServices.has(svc)) state.wizServices.delete(svc);
      else state.wizServices.add(svc);
      renderWizardControls();
    };
    sg.appendChild(b);
  }

  // Hard bans
  const bg = $('#wizBans');
  bg.innerHTML = '';
  for (const ban of WIZ_BAN_OPTIONS) {
    const b = document.createElement('button');
    b.className = `pill ${state.wizBans.has(ban) ? 'active' : ''}`;
    b.textContent = state.wizBans.has(ban) ? `✓ ${ban}` : ban;
    b.onclick = () => {
      if (state.wizBans.has(ban)) state.wizBans.delete(ban);
      else state.wizBans.add(ban);
      renderWizardControls();
    };
    bg.appendChild(b);
  }
}

function updateWizardStep() {
  $$('.init-pane').forEach((p) => p.classList.toggle('active', Number(p.dataset.step) === state.wizStep));
  $$('#initStepDots .step-dot').forEach((d, idx) => {
    const step = idx + 1;
    const onFinal = state.wizStep === 4;
    d.classList.toggle('active', step === state.wizStep && !onFinal);
    d.classList.toggle('done', onFinal ? step <= 4 : step < state.wizStep);
  });
  $('#wizBackBtn').classList.toggle('hidden', state.wizStep === 1);
  $('#wizNextBtn').textContent =
    state.wizStep === 4 ? 'Launch TrillFlix →' : state.wizStep === 2 ? 'Check keys & continue →' : 'Next →';
}

function renderExploreChips() {
  const sWrap = $('#studioChips');
  const lWrap = $('#langChips');
  if (!sWrap || !lWrap) return;

  sWrap.innerHTML = '';
  for (const st of STUDIO_CHOICES) {
    const active = state.exploreStudio === st.id;
    const isFav = (state.favoriteStudios || []).includes(st.label);
    const b = document.createElement('button');
    b.className = `tag-chip ${active ? 'active' : ''}`;
    b.textContent = `${isFav ? '★ ' : ''}${st.label}`;
    b.onclick = () => {
      state.exploreStudio = active ? '' : st.id;
      renderExploreChips();
      runExploreSearch();
    };
    sWrap.appendChild(b);
  }

  lWrap.innerHTML = '';
  for (const lc of LANG_COUNTRY_CHOICES) {
    const active = state.exploreLang === lc.lang && state.exploreCountry === lc.country;
    const isFav = (state.favoriteCountries || []).includes(lc.country);
    const b = document.createElement('button');
    b.className = `tag-chip ${active ? 'active' : ''}`;
    b.textContent = `${isFav ? '★ ' : ''}${lc.label}`;
    b.onclick = () => {
      if (active) {
        state.exploreLang = '';
        state.exploreCountry = '';
      } else {
        state.exploreLang = lc.lang;
        state.exploreCountry = lc.country;
      }
      renderExploreChips();
      runExploreSearch();
    };
    lWrap.appendChild(b);
  }

  // Favorite Studio / Country buttons
  const stBtn = $('#favExploreStudioBtn');
  const ctBtn = $('#favExploreCountryBtn');
  const curStudio = STUDIO_CHOICES.find((x) => x.id === state.exploreStudio);
  stBtn.classList.toggle('hidden', !curStudio);
  if (curStudio) {
    const fav = (state.favoriteStudios || []).includes(curStudio.label);
    stBtn.textContent = fav ? `★ Favorited ${curStudio.label}` : `☆ Favorite ${curStudio.label}`;
    stBtn.onclick = async () => {
      const res = await api('/api/favorites/meta', {
        method: 'POST',
        body: JSON.stringify({ kind: 'studio', value: curStudio.label }),
      });
      state.favoriteStudios = res.favoriteStudios;
      renderExploreChips();
      renderSettingsUI();
      showToast(res.added ? `★ Favorited ${curStudio.label}` : `Removed ${curStudio.label}`);
    };
  }

  ctBtn.classList.toggle('hidden', !state.exploreCountry);
  if (state.exploreCountry) {
    const fav = (state.favoriteCountries || []).includes(state.exploreCountry);
    ctBtn.textContent = fav ? `★ Favorited ${state.exploreCountry}` : `☆ Favorite ${state.exploreCountry}`;
    ctBtn.onclick = async () => {
      const res = await api('/api/favorites/meta', {
        method: 'POST',
        body: JSON.stringify({ kind: 'country', value: state.exploreCountry }),
      });
      state.favoriteCountries = res.favoriteCountries;
      renderExploreChips();
      renderSettingsUI();
      showToast(res.added ? `★ Favorited ${state.exploreCountry}` : `Removed ${state.exploreCountry}`);
    };
  }
}

async function runExploreSearch() {
  const empty = $('#searchEmpty');
  $('#peopleResultsGrid').classList.add('hidden');
  $('#searchGroupPreferred').classList.add('hidden');
  $('#searchGroupOther').classList.add('hidden');
  if (!state.exploreStudio && !state.exploreLang && !state.exploreCountry) {
    empty.textContent = 'Pick a Studio, Indie, or Language chip above to explore.';
    empty.classList.remove('hidden');
    return;
  }
  empty.textContent = 'Exploring TMDB catalog & checking US streaming...';
  empty.classList.remove('hidden');
  try {
    const params = new URLSearchParams({
      studio: state.exploreStudio,
      lang: state.exploreLang,
      country: state.exploreCountry,
      type: $('#exploreType').value,
    });
    const data = await api(`/api/discover/explore?${params}`);
    const existing = new Set(state.items.map((i) => i.key));
    state.searchResults = (data.results || []).map((r) => ({ ...r, inWatchlist: existing.has(r.key) }));
    renderGroupedSearchResults();
  } catch (err) {
    empty.textContent = `Error: ${err.message}`;
  }
}

async function runPeopleSearch() {
  const q = $('#globalSearchInput').value.trim();
  const grid = $('#peopleResultsGrid');
  const empty = $('#searchEmpty');
  $('#searchGroupPreferred').classList.add('hidden');
  $('#searchGroupOther').classList.add('hidden');
  grid.innerHTML = '';
  if (!q) {
    grid.classList.add('hidden');
    empty.textContent = 'Type a director or actor name (e.g. Denis Villeneuve, Cillian Murphy).';
    empty.classList.remove('hidden');
    return;
  }
  empty.textContent = 'Searching directors & actors...';
  empty.classList.remove('hidden');
  try {
    const data = await api(`/api/search/people?q=${encodeURIComponent(q)}`);
    const list = data.results || [];
    if (!list.length) {
      grid.classList.add('hidden');
      empty.textContent = 'No people found.';
      return;
    }
    empty.classList.add('hidden');
    grid.classList.remove('hidden');
    for (const p of list) {
      const isFav =
        isFavProducer(p.id) || (state.favoriteActors || []).some((a) => Number(a.id) === Number(p.id));
      const card = document.createElement('div');
      card.className = 'person-search-card';
      card.innerHTML = `
        ${p.profileUrl ? `<img src="${p.profileUrl}" alt="${escapeHtml(p.name)}" />` : `<div class="p-fallback"></div>`}
        <div style="min-width:0;">
          <div class="card-title">${escapeHtml(p.name)}</div>
          <div class="timeline-sub">${escapeHtml(p.department)}${p.knownFor.length ? ` · ${escapeHtml(p.knownFor.slice(0, 2).join(', '))}` : ''}</div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <button class="btn-ghost" style="padding:4px 9px;font-size:11.5px;" data-pt="1">Timeline</button>
            <button class="btn-ghost" style="padding:4px 9px;font-size:11.5px;" data-pf="1">${isFav ? '★ Favorited' : '☆ Favorite'}</button>
          </div>
        </div>
      `;
      card.querySelector('[data-pt="1"]').onclick = () => openPersonDrawer(p.id, p.name, p.department);
      card.querySelector('[data-pf="1"]').onclick = async (e) => {
        const isActor = (p.department || '').toLowerCase() === 'acting';
        if (isActor) {
          const res = await api('/api/favorites/meta', {
            method: 'POST',
            body: JSON.stringify({ kind: 'actor', value: { id: p.id, name: p.name, role: 'Actor' } }),
          });
          state.favoriteActors = res.favoriteActors;
          e.target.textContent = res.added ? '★ Favorited' : '☆ Favorite';
          showToast(res.added ? `★ Favorited ${p.name}` : `Removed ${p.name}`);
        } else {
          if (isFavProducer(p.id)) {
            const res = await api(`/api/favorites/producers/${p.id}`, { method: 'DELETE' });
            state.favoriteProducers = res.favoriteProducers;
            e.target.textContent = '☆ Favorite';
          } else {
            const res = await api('/api/favorites/producers', {
              method: 'POST',
              body: JSON.stringify({ id: p.id, name: p.name, role: p.department }),
            });
            state.favoriteProducers = res.favoriteProducers;
            e.target.textContent = '★ Favorited';
            showToast(`★ Favorited ${p.name}`);
          }
        }
        renderSettingsUI();
      };
      grid.appendChild(card);
    }
  } catch (err) {
    empty.textContent = `Error: ${err.message}`;
  }
}

function renderSearchPlatformBar() {
  const bar = $('#searchPlatformBar');
  if (!bar) return;
  bar.innerHTML = '';

  const prefList = state.settings.preferredServices || ['Netflix'];
  const options = [
    { id: 'all', label: 'All' },
    { id: 'preferred', label: `My Services (${prefList.length})` },
    ...STREAMING_SERVICES.map((s) => ({ id: s, label: s === 'Amazon Prime Video' ? 'Prime' : s })),
  ];

  for (const opt of options) {
    const active = state.searchPlatforms.has(opt.id);
    const btn = document.createElement('button');
    btn.className = `tag-chip ${active ? 'active' : ''}`;
    btn.textContent = opt.label;
    btn.onclick = () => {
      if (opt.id === 'all') {
        state.searchPlatforms = new Set(['all']);
      } else if (opt.id === 'preferred') {
        state.searchPlatforms = new Set(['preferred']);
      } else {
        state.searchPlatforms.delete('all');
        state.searchPlatforms.delete('preferred');
        if (state.searchPlatforms.has(opt.id)) state.searchPlatforms.delete(opt.id);
        else state.searchPlatforms.add(opt.id);
        if (!state.searchPlatforms.size) state.searchPlatforms.add('all');
      }
      renderSearchPlatformBar();
      if (state.searchResults.length) renderGroupedSearchResults();
    };
    bar.appendChild(btn);
  }
}

function itemMatchesPlatforms(item, targets) {
  const norm = (s) => s.toLowerCase().replace(/\+|plus/g, '').trim();
  const streaming = (item.streaming || []).map(norm);
  const free = (item.free || []).map(norm);
  for (const t of targets) {
    const tl = norm(t);
    if (tl === 'free') {
      if (free.length > 0) return true;
    } else if (streaming.some((p) => p.includes(tl))) {
      return true;
    }
  }
  return false;
}

function renderGroupedSearchResults() {
  const gPref = $('#searchGroupPreferred');
  const gOther = $('#searchGroupOther');
  const gridPref = $('#searchGridPreferred');
  const gridOther = $('#searchGridOther');
  const empty = $('#searchEmpty');

  if (!state.searchResults.length) {
    gPref.classList.add('hidden');
    gOther.classList.add('hidden');
    empty.textContent = 'No results found.';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  const isAll = state.searchPlatforms.has('all');
  const isPref = state.searchPlatforms.has('preferred');
  const targetPlatforms = isPref
    ? state.settings.preferredServices || ['Netflix']
    : isAll
    ? state.settings.preferredServices || ['Netflix']
    : [...state.searchPlatforms];

  const matched = state.searchResults.filter((r) => itemMatchesPlatforms(r, targetPlatforms));
  const rest = state.searchResults.filter((r) => !itemMatchesPlatforms(r, targetPlatforms));

  if (matched.length) {
    gPref.classList.remove('hidden');
    $('#searchGroupPreferredLabel').textContent = isPref || isAll
      ? `On Your Services (${targetPlatforms.join(', ')})`
      : `Available on ${targetPlatforms.join(', ')}`;
    renderDiscoveryGrid(gridPref, document.createElement('div'), matched, '');
  } else {
    gPref.classList.add('hidden');
  }

  if (rest.length) {
    gOther.classList.remove('hidden');
    renderDiscoveryGrid(gridOther, document.createElement('div'), rest, '');
  } else {
    gOther.classList.add('hidden');
  }
}

async function loadWatchlist() {
  const data = await api('/api/watchlist');
  state.items = data.items || [];
  state.copilotKey = data.copilotKey || null;
  state.favoriteProducers = data.favoriteProducers || [];
  state.favoriteActors = data.favoriteActors || [];
  state.favoriteStudios = data.favoriteStudios || [];
  state.favoriteCountries = data.favoriteCountries || [];
  state.maybeKeys = data.maybeKeys || [];
  renderCounts();
  renderReturningStrip();
  renderFeedCategories();
  renderFeed();
  renderTags();
  renderLibrary();
  renderExploreChips();
  renderSettingsUI();
}

function getSeasonStatus(item) {
  const today = new Date().toISOString().slice(0, 10);
  const watched = Number(item.watchedSeasons || 0);
  const lastAiredSeason = Number(item.lastEpisodeToAir?.season || 0);
  const nextEp = item.nextEpisodeToAir;

  // True "New Season Out": an episode from a season higher than watchedSeasons has ALREADY aired
  if (item.status === 'seen' && lastAiredSeason > watched) {
    return { kind: 'out', label: `New S${lastAiredSeason} out now!`, sortWeight: 3 };
  }
  // Upcoming dated episode/season in the future
  if (nextEp?.airDate && nextEp.airDate >= today) {
    const dt = new Date(nextEp.airDate + 'T00:00:00');
    const pretty = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const epTag = nextEp.episode === 1 ? `S${nextEp.season} premieres ${pretty}` : `S${nextEp.season}E${nextEp.episode} · ${pretty}`;
    return { kind: 'upcoming', label: epTag, sortWeight: 2 };
  }
  return {
    kind: 'returning',
    label: watched ? `S${watched} watched · Renewed` : `${item.seasons || 1}S · Returning`,
    sortWeight: 1,
  };
}

function getAckTrackerSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem('curated_ack_tracker') || '[]'));
  } catch {
    return new Set();
  }
}

function ackTrackerAlert(sig) {
  const set = getAckTrackerSet();
  set.add(sig);
  localStorage.setItem('curated_ack_tracker', JSON.stringify([...set]));
}

function renderReturningStrip() {
  const grid = $('#trackerGrid');
  const empty = $('#trackerEmpty');
  const badge = $('#trackerBadge');
  const notifBar = $('#trackerNotifBar');
  const navBtn = $('#trackerNavBtn');
  const acked = getAckTrackerSet();

  const returning = state.items.filter((i) => {
    if (i.mediaType !== 'tv' || i.status === 'dropped') return false;
    if (i.tracked === true) return true;
    if (i.tracked === false) return false;
    return (
      (i.status === 'seen' || i.status === 'watching' || i.status === 'queue') &&
      (i.statusText === 'Returning Series' || i.statusText === 'In Production' || i.nextEpisodeToAir)
    );
  });

  badge.textContent = returning.length;
  grid.innerHTML = '';

  const enriched = returning
    .map((item) => {
      const st = getSeasonStatus(item);
      const sig = `${item.key}:${st.label}`;
      const unacked = (st.kind === 'out' || st.kind === 'upcoming') && !acked.has(sig);
      return { item, st, sig, unacked };
    })
    .sort((a, b) => b.st.sortWeight - a.st.sortWeight || (a.item.nextEpisodeToAir?.airDate || '9999').localeCompare(b.item.nextEpisodeToAir?.airDate || '9999'));

  // Update topbar Tracker `|` color bar & halo if any unacknowledged alert exists
  const hasUnackedOut = enriched.some((e) => e.unacked && e.st.kind === 'out');
  const hasUnackedAny = enriched.some((e) => e.unacked);
  if (notifBar && navBtn) {
    notifBar.classList.toggle('hidden', !hasUnackedAny);
    notifBar.classList.toggle('is-out', hasUnackedOut);
    navBtn.classList.toggle('has-tracker-alert', hasUnackedAny);
    navBtn.classList.toggle('is-out', hasUnackedOut);
  }

  if (!returning.length) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  for (const { item, st, sig, unacked } of enriched) {
    const card = document.createElement('article');
    card.className = `tracker-card ${st.kind === 'upcoming' ? 'is-upcoming' : st.kind === 'out' ? 'is-out' : ''} ${unacked ? 'has-halo' : ''}`;
    card.onclick = () => {
      if (unacked) {
        ackTrackerAlert(sig);
        renderReturningStrip();
      }
      openDrawer(item.key);
    };

    card.innerHTML = `
      ${item.posterUrl ? `<img class="tracker-poster" src="${item.posterUrl}" alt="${escapeHtml(item.title)}" loading="lazy" />` : `<div class="tracker-poster"></div>`}
      <div style="min-width:0;">
        <div class="card-title">${escapeHtml(item.title)}</div>
        <div class="timeline-sub" style="margin-top:2px;">${item.status[0].toUpperCase() + item.status.slice(1)} · ${formatLength(item)}</div>
        <span class="tracker-badge ${st.kind}">${escapeHtml(st.label)}</span>
      </div>
    `;
    grid.appendChild(card);
  }
}

// --- SWIMLANE LENS HUD ---
let feedObserver = null;

function initSwimlaneRails() {
  const labelsEl = $('#railLabels');
  const barsEl = $('#railBars');
  if (!labelsEl || !barsEl || labelsEl.children.length) return;

  labelsEl.innerHTML = LENS_META.map(
    ([k, label]) => `<div class="rail-label" data-lens="${k}">${escapeHtml(label)}</div>`
  ).join('');

  barsEl.innerHTML = LENS_META.map(
    ([k]) =>
      `<div class="rail-bar-row" data-lens="${k}">
        <span class="rail-bar-val">0/10</span>
        <div class="rail-bar-track"><div class="rail-bar-fill"></div></div>
      </div>`
  ).join('');

  const bindHover = (el) => {
    const k = el.dataset.lens;
    el.onmouseenter = () => {
      document.querySelectorAll(`[data-lens="${k}"]`).forEach((n) => n.classList.add('is-hovered'));
    };
    el.onmouseleave = () => {
      document.querySelectorAll(`[data-lens="${k}"]`).forEach((n) => n.classList.remove('is-hovered'));
    };
  };
  labelsEl.querySelectorAll('[data-lens]').forEach(bindHover);
  barsEl.querySelectorAll('[data-lens]').forEach(bindHover);
}

function updateSwimlaneForItem(item) {
  initSwimlaneRails();
  const left = $('#lensRailLeft');
  const right = $('#lensRailRight');
  if (!item) {
    left.style.opacity = '0';
    right.style.opacity = '0';
    return;
  }
  left.style.opacity = '1';
  right.style.opacity = '1';

  if (state.focusedFeedKey !== item.key) {
    state.focusedFeedKey = item.key;
    left.classList.add('is-transitioning');
    setTimeout(() => left.classList.remove('is-transitioning'), 140);
  }

  $('#railFocusTitle').textContent = item.title;
  $('#railFocusScore').textContent = `T-Score ${item.trillionScore || '—'}`;

  const lenses = item.lenses || {};
  for (const [k] of LENS_META) {
    const val = Number(lenses[k] || 0);
    const lbl = document.querySelector(`#railLabels [data-lens="${k}"]`);
    const row = document.querySelector(`#railBars [data-lens="${k}"]`);
    if (lbl) {
      lbl.classList.toggle('has-score', val > 0);
      lbl.classList.toggle('is-strong', val >= 7);
    }
    if (row) {
      row.classList.toggle('has-score', val > 0);
      row.querySelector('.rail-bar-fill').style.width = `${val * 10}%`;
      row.querySelector('.rail-bar-val').textContent = `${val}/10`;
    }
  }

  $$('#feedStream .feed-card').forEach((c) => {
    c.classList.toggle('in-focus', c.dataset.key === item.key);
  });
}

function observeFeedCards(list) {
  if (feedObserver) feedObserver.disconnect();
  if (!list.length) {
    updateSwimlaneForItem(null);
    return;
  }
  updateSwimlaneForItem(list[0]);

  const byKey = new Map(list.map((i) => [i.key, i]));
  const ratios = new Map();

  feedObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        ratios.set(e.target.dataset.key, e.isIntersecting ? e.intersectionRatio : 0);
      }
      let bestKey = null;
      let bestRatio = 0;
      for (const [k, r] of ratios.entries()) {
        if (r > bestRatio) {
          bestRatio = r;
          bestKey = k;
        }
      }
      if (bestKey && byKey.has(bestKey)) {
        updateSwimlaneForItem(byKey.get(bestKey));
      }
    },
    {
      rootMargin: '-12% 0px -45% 0px',
      threshold: [0, 0.2, 0.4, 0.6, 0.8, 1],
    }
  );

  $$('#feedStream .feed-card').forEach((card) => feedObserver.observe(card));
}

function isFavProducer(id) {
  return state.favoriteProducers.some((p) => Number(p.id) === Number(id));
}

function formatAudioBadge(item) {
  const lang = item.languageName || item.originalLanguage || 'English';
  if (item.originalLanguage === 'en' || item.englishAudio === 'native') {
    return `<span class="lang-pill">${escapeHtml(lang)}</span>`;
  }
  if (item.englishAudio === 'dub') {
    return `<span class="lang-pill dub">${escapeHtml(lang)} · EN Dub</span>`;
  }
  if (item.englishAudio === 'dub-likely') {
    return `<span class="lang-pill dub">${escapeHtml(lang)} · EN Dub likely</span>`;
  }
  return `<span class="lang-pill subs">${escapeHtml(lang)} · EN Subs</span>`;
}

const GEMINI_STAR_SVG =
  '<svg class="gemini-ico" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10z"/></svg>';

function applyBrandIcon(kind) {
  const mode = kind === 'popcorn' ? 'popcorn' : 'slushee';
  $$('#brandEmblem [data-brand-icon]').forEach((svg) => {
    svg.classList.toggle('hidden', svg.dataset.brandIcon !== mode);
  });
}

async function toggleCopilotForKey(key, triggerBtn = null) {
  const item = state.items.find((i) => i.key === key);
  if (!item) return;
  const activating = state.copilotKey !== key;
  if (activating && triggerBtn) spawnPrismBurst(triggerBtn);
  const res = await api('/api/copilot', { method: 'POST', body: JSON.stringify({ key }) });
  state.copilotKey = res.copilotKey;
  renderCounts();
  renderFeed();
  renderLibrary();
  if (state.activeKey === key) renderDrawer(item);
  showToast(state.copilotKey === key ? `✦ Co-Pilot active: "${item.title}"` : 'Co-Pilot disarmed');
}

function renderCounts() {
  const counts = { all: 0, queue: 0, watching: 0, seen: 0, dropped: 0, feed: 0 };
  for (const item of state.items) {
    if (item.status === 'feed') {
      counts.feed++;
    } else {
      counts.all++;
      if (item.status === 'maybe') counts.queue++;
      else if (counts[item.status] !== undefined) counts[item.status]++;
    }
  }
  for (const [k, v] of Object.entries(counts)) {
    const el = document.querySelector(`[data-count="${k}"]`);
    if (el) el.textContent = v;
  }
  $('#feedBadge').textContent = counts.feed;
  if ($('#statForYou')) $('#statForYou').textContent = counts.feed;
  if ($('#statWatchlist')) $('#statWatchlist').textContent = counts.queue;
  if ($('#statSeen')) $('#statSeen').textContent = counts.seen;

  // Header Active Co-Pilot pill (appears next to Seen only when a Co-Pilot title is armed)
  const cpPill = $('#headerCopilotPill');
  const cpTitle = $('#headerCopilotTitle');
  if (cpPill && cpTitle) {
    const cpItem = state.copilotKey ? state.items.find((i) => i.key === state.copilotKey) : null;
    if (cpItem) {
      cpTitle.textContent = cpItem.title;
      cpPill.title = `Co-Pilot Active: ${cpItem.title} — click to open or disarm`;
      cpPill.classList.remove('hidden');
      cpPill.onclick = () => openDrawer(cpItem.key);
    } else {
      cpPill.classList.add('hidden');
    }
  }
}

// --- FOR YOU FEED ---
const FEED_CATEGORY_LABELS = {
  'Crime & Tactical': 'Crime',
  'Investigative & Crime': 'Investigative',
  'Dark Horror & Mystery': 'Mystery',
  'Hidden History & Controversy': 'Hidden History',
  'Standout Films & Classics': 'Standout Films',
};
const FEED_CATEGORY_ORDER = ['Crime', 'Investigative', 'Mystery', 'Hidden History', 'Standout Films'];

function normalizeFeedCategory(cat) {
  if (!cat) return '';
  return FEED_CATEGORY_LABELS[cat] || cat;
}

function renderFeedCategories() {
  const feedItems = state.items.filter((i) => i.status === 'feed');
  const unique = [...new Set(feedItems.map((i) => normalizeFeedCategory(i.category)).filter(Boolean))];
  const cats = unique.sort((a, b) => {
    const ai = FEED_CATEGORY_ORDER.indexOf(a);
    const bi = FEED_CATEGORY_ORDER.indexOf(b);
    if (ai >= 0 && bi >= 0) return ai - bi;
    if (ai >= 0) return -1;
    if (bi >= 0) return 1;
    return a.localeCompare(b);
  });
  if (state.feedCategory && !cats.includes(state.feedCategory)) {
    state.feedCategory = null;
  }
  const wrap = $('#feedCategoryPills');
  wrap.innerHTML = '';

  for (const cat of cats) {
    const btn = document.createElement('button');
    const isActive = state.feedCategory === cat;
    btn.className = `pill ${isActive ? 'active' : ''}`;
    const count = feedItems.filter((i) => normalizeFeedCategory(i.category) === cat).length;
    btn.innerHTML = `${escapeHtml(cat)} <span class="count">${count}</span>`;
    btn.onclick = () => {
      state.feedCategory = state.feedCategory === cat ? null : cat;
      renderFeedCategories();
      renderFeed();
    };
    wrap.appendChild(btn);
  }
}

function renderFeed() {
  const stream = $('#feedStream');
  const empty = $('#feedEmpty');
  const footer = $('#feedFooter');
  let list = state.items
    .filter((i) => i.status === 'feed')
    .filter((i) => !state.feedCategory || normalizeFeedCategory(i.category) === state.feedCategory);

  if (!state.feedShuffled) {
    list = list.sort((a, b) => Number(b.trillionScore || 0) - Number(a.trillionScore || 0));
  }

  stream.innerHTML = '';
  if (!list.length) {
    empty.classList.remove('hidden');
    if (footer) footer.classList.remove('hidden');
    observeFeedCards([]);
    return;
  }
  empty.classList.add('hidden');
  if (footer) footer.classList.remove('hidden');

  for (const item of list) {
    const img = item.backdropUrl || item.posterUrl;
    const prov = primaryProvider(item);
    const card = document.createElement('article');
    card.className = 'feed-card';
    card.dataset.key = item.key;

    const scores = [];
    if (item.imdbRating) scores.push(`IMDb ${item.imdbRating}`);
    if (item.rottenTomatoes) scores.push(`RT ${item.rottenTomatoes}`);
    if (item.metascore) scores.push(`Meta ${item.metascore}`);

    const preferCast = (state.settings.forYouCredits || 'cast') === 'cast';
    const castChips = (item.cast || []).slice(0, 3).map((c) => {
      const favA = (state.favoriteActors || []).some((a) => Number(a.id) === Number(c.id));
      return `<button class="person-chip ${favA ? 'fav' : ''}" data-person-id="${c.id}" data-person-name="${escapeHtml(c.name)}" data-person-role="Actor">
        ${favA ? '★ ' : ''}${escapeHtml(c.name)}
      </button>`;
    });
    const crewChips = (item.people || []).slice(0, 3).map(
      (p) =>
        `<button class="person-chip ${isFavProducer(p.id) ? 'fav' : ''}" data-person-id="${p.id}" data-person-name="${escapeHtml(p.name)}" data-person-role="${escapeHtml(p.role)}">
          ${isFavProducer(p.id) ? '★ ' : ''}${escapeHtml(p.name)} <span class="role">${escapeHtml(p.role)}</span>
        </button>`
    );
    const creditChips = preferCast ? (castChips.length ? castChips : crewChips) : (crewChips.length ? crewChips : castChips);

    const rockerHtml = `
      <div class="feed-rocker">
        ${
          item.trailerUrl
            ? `<button type="button" class="rocker-btn" data-play-trailer="1" title="Play official trailer">
                <svg viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><polygon points="8.5,1.2 1.5,5 8.5,8.8"/></svg>
                <span>Trailer</span>
              </button>
              <span class="rocker-div" aria-hidden="true"></span>`
            : ''
        }
        <button type="button" class="rocker-btn" data-handoff="1" title="Open or scan QR to watch">
          <span>Watch</span>
          <svg viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><polygon points="1.5,1.2 8.5,5 1.5,8.8"/></svg>
        </button>
      </div>
    `;

    card.innerHTML = `
      <div class="feed-media">
        ${img ? `<img src="${img}" alt="${escapeHtml(item.title)}" loading="lazy" />` : ''}
        <div class="feed-top-badges">
          <span class="feed-cat-pill">${escapeHtml(normalizeFeedCategory(item.category) || 'Recommended')}</span>
          <span class="t-score-pill" title="TrillFlix Score">${formatScoreBadge(item.trillionScore)}</span>
        </div>
      </div>
      <div class="feed-body">
        <div class="feed-head-row">
          <h3 class="feed-title">${escapeHtml(item.title)}</h3>
          ${rockerHtml}
        </div>
        <div class="feed-meta">
          <span>${item.year || ''}</span>
          <span>·</span>
          <span>${formatLength(item)}</span>
          ${scores.length ? `<span>·</span><span>${scores.join(' · ')}</span>` : ''}
          <span>·</span>
          <span class="provider-dot ${prov.isNetflix ? 'netflix' : ''}"><span class="dot"></span>${escapeHtml(prov.label)}</span>
        </div>

        <div class="feed-actions" style="margin-bottom:14px;">
          <button class="feed-btn primary" data-act="queue">+ Queue</button>
          <button class="feed-btn" data-act="seen">✓ Seen</button>
          <button class="feed-btn pass" data-act="pass">✕ Pass</button>
          <button class="feed-btn" data-act="details" title="Open details (→)">Info →</button>
        </div>

        <div class="why-box">
          <div class="why-head-row">
            <div class="why-label" style="margin:0;">Why it's recommended</div>
            <button type="button" class="why-copilot-btn ${state.copilotKey === item.key ? 'active' : ''}" data-feed-copilot="1" title="${state.copilotKey === item.key ? 'Disarm AI Co-Pilot' : 'Activate AI Co-Pilot for this title'}">
              ${GEMINI_STAR_SVG}
              <span>${state.copilotKey === item.key ? 'Co-Pilot Active' : 'Co-Pilot'}</span>
            </button>
          </div>
          <div class="why-text">${escapeHtml(item.whyRecommended || item.overview)}</div>
        </div>

        <div class="lens-pills">
          ${formatAudioBadge(item)}
          ${(item.topLenses || []).map((l) => `<span class="lens-pill">${escapeHtml(l)}</span>`).join('')}
        </div>

        ${creditChips.length ? `<div class="people-chips">${creditChips.join('')}</div>` : ''}
      </div>
    `;

    card.querySelector('.feed-media').onclick = () => openDrawer(item.key);
    const hoBtn = card.querySelector('[data-handoff="1"]');
    if (hoBtn) {
      hoBtn.onclick = (e) => {
        e.stopPropagation();
        openHandoffModal(item.key);
      };
    }
    const trBtn = card.querySelector('[data-play-trailer="1"]');
    if (trBtn) {
      trBtn.onclick = (e) => {
        e.stopPropagation();
        openTrailerModal(item.title, item.trailerUrl);
      };
    }
    const cpFeedBtn = card.querySelector('[data-feed-copilot="1"]');
    if (cpFeedBtn) {
      cpFeedBtn.onclick = (e) => {
        e.stopPropagation();
        toggleCopilotForKey(item.key, cpFeedBtn);
      };
    }
    card.querySelector('.feed-title').onclick = () => openDrawer(item.key);
    card.querySelector('[data-act="details"]').onclick = () => openDrawer(item.key);
    card.querySelectorAll('[data-person-id]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openPersonDrawer(Number(btn.dataset.personId), btn.dataset.personName, btn.dataset.personRole);
      };
    });

    card.querySelector('[data-act="queue"]').onclick = async () => {
      await patchItem(item.key, { status: 'queue' }, `Queued "${item.title}"`);
    };
    card.querySelector('[data-act="seen"]').onclick = async () => {
      await patchItem(item.key, { status: 'seen' }, `Marked "${item.title}" as seen`);
    };
    card.querySelector('[data-act="pass"]').onclick = async () => {
      await patchItem(item.key, { status: 'dropped', verdict: 'nope' }, `Passed on "${item.title}"`);
    };

    stream.appendChild(card);
  }
  observeFeedCards(list);
}

async function patchItem(key, patch, toastMsg) {
  const updated = await api(`/api/watchlist/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const idx = state.items.findIndex((i) => i.key === updated.key);
  if (idx >= 0) state.items[idx] = updated;
  renderCounts();
  renderFeedCategories();
  renderFeed();
  renderTags();
  renderLibrary();
  if (toastMsg) showToast(toastMsg);
  return updated;
}

// --- CLEAN FILTER MATRIX POPOVER (NO HASHTAGS, ACCURATE COUNTS FOR CURRENT TAB) ---
function prettyLabel(str) {
  return String(str || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function renderTags() {
  const pop = $('#filterMatrixPopover');
  const activeBar = $('#activeFiltersBar');
  const filterBtn = $('#filterMatrixBtn');
  if (!pop || !activeBar) return;

  // Count genres & tags ONLY for titles currently in the active status tab (accurate counts!)
  const pool = state.items.filter((i) => i.status !== 'feed' && (state.status === 'all' || i.status === state.status));
  const freq = new Map();
  for (const item of pool) {
    const terms = new Set([
      ...(item.genres || []).map((g) => g.toLowerCase()),
      ...(item.tags || []).map((t) => t.toLowerCase()),
    ]);
    for (const t of terms) {
      if (!t) continue;
      freq.set(t, (freq.get(t) || 0) + 1);
    }
  }

  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  pop.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <span class="drawer-label" style="margin:0;">Filter by Genre or Label</span>
      ${state.selectedFilters.size ? `<button class="btn-ghost" id="clearFiltersPopBtn" style="padding:3px 8px;font-size:11px;">Clear</button>` : ''}
    </div>
    <div class="filter-matrix-grid">
      ${
        sorted.length
          ? sorted
              .map(
                ([term, cnt]) =>
                  `<button class="tag-chip ${state.selectedFilters.has(term) ? 'active' : ''}" data-f-term="${escapeHtml(term)}">${escapeHtml(prettyLabel(term))} <span style="opacity:0.65;">${cnt}</span></button>`
              )
              .join('')
          : '<span class="helper-note">No filters in this tab.</span>'
      }
    </div>
  `;

  pop.querySelectorAll('[data-f-term]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const term = btn.dataset.fTerm;
      if (state.selectedFilters.has(term)) state.selectedFilters.delete(term);
      else state.selectedFilters.add(term);
      renderTags();
      renderLibrary();
    };
  });

  if ($('#clearFiltersPopBtn')) {
    $('#clearFiltersPopBtn').onclick = (e) => {
      e.stopPropagation();
      state.selectedFilters.clear();
      renderTags();
      renderLibrary();
    };
  }

  if (filterBtn) {
    filterBtn.textContent = state.selectedFilters.size ? `Filter (${state.selectedFilters.size}) ▾` : 'Filter ▾';
  }

  // Show ONLY selected filters cleanly in the active bar + Clear button
  if (!state.selectedFilters.size) {
    activeBar.classList.add('hidden');
    activeBar.innerHTML = '';
  } else {
    activeBar.classList.remove('hidden');
    activeBar.innerHTML = `
      ${[...state.selectedFilters]
        .map((term) => `<button class="tag-chip active" data-rm-filter="${escapeHtml(term)}">${escapeHtml(prettyLabel(term))} ×</button>`)
        .join('')}
      <button class="btn-ghost" id="clearAllFiltersBtn" style="padding:3px 9px;font-size:11.5px;">Clear all</button>
    `;
    activeBar.querySelectorAll('[data-rm-filter]').forEach((b) => {
      b.onclick = () => {
        state.selectedFilters.delete(b.dataset.rmFilter);
        renderTags();
        renderLibrary();
      };
    });
    $('#clearAllFiltersBtn').onclick = () => {
      state.selectedFilters.clear();
      renderTags();
      renderLibrary();
    };
  }
}

function formatLength(item) {
  if (item.mediaType === 'tv') {
    if (item.seasons && item.episodes) return `${item.seasons}S · ${item.episodes} ep`;
    if (item.episodes) return `${item.episodes} ep`;
    return 'Series';
  }
  return item.runtimeMinutes ? `${item.runtimeMinutes}m` : 'Film';
}

function primaryProvider(item) {
  const list = item.streaming || [];
  if (list.some((p) => p.toLowerCase().includes('netflix'))) return { label: 'Netflix', isNetflix: true };
  if (list.length > 0) return { label: list[0], isNetflix: false };
  if ((item.free || []).length > 0) return { label: `Free · ${item.free[0]}`, isNetflix: false };
  return { label: 'Other', isNetflix: false };
}

function getFilteredLibrary() {
  return state.items
    .filter((item) => {
      if (item.status === 'feed') return false;
      if (state.status === 'queue') {
        if (item.status !== 'queue' && item.status !== 'maybe') return false;
      } else if (state.status !== 'all' && item.status !== state.status) {
        return false;
      }
      if (state.selectedFilters.size) {
        const terms = new Set([
          ...(item.genres || []).map((g) => g.toLowerCase()),
          ...(item.tags || []).map((t) => t.toLowerCase()),
        ]);
        for (const f of state.selectedFilters) {
          if (!terms.has(f)) return false;
        }
      }
      if (state.platform !== 'all') {
        if (state.platform === 'free') {
          if (!(item.free || []).length) return false;
        } else {
          const match = (item.streaming || []).some((p) =>
            p.toLowerCase().includes(state.platform.toLowerCase())
          );
          if (!match) return false;
        }
      }
      if (state.search) {
        const hay = [
          item.title,
          item.originalTitle,
          item.languageName,
          item.note,
          ...(item.creators || []),
          ...(item.people || []).map((p) => p.name),
          ...(item.topCast || []),
          ...(item.tags || []),
          ...(item.genres || []),
          ...(item.keywords || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(state.search)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      // Tiered ordering:
      // - Watchlist tab: Pinned ✓ Queued -> Watchlist -> ★ Maybe
      // - All tab: Watching -> Pinned ✓ Queued -> Watchlist -> ★ Maybe -> Seen -> Dropped
      const tier = (x) => {
        if (state.status === 'all') {
          if (x.status === 'watching') return 0;
          if (x.status === 'queue' && x.promoted) return 1;
          if (x.status === 'queue') return 2;
          if (x.status === 'maybe') return 3;
          if (x.status === 'seen') return 4;
          return 5;
        }
        if (state.status === 'queue') {
          if (x.status === 'queue' && x.promoted) return 0;
          if (x.status === 'queue') return 1;
          return 2; // maybe tiered second after watchlist
        }
        return 0;
      };
      const tDiff = tier(a) - tier(b);
      if (tDiff !== 0) return tDiff;
      if (state.sort === 'trillion') {
        return Number(b.trillionScore || 0) - Number(a.trillionScore || 0);
      }
      if (state.sort === 'imdb') {
        return Number(b.imdbRating || b.tmdbRating || 0) - Number(a.imdbRating || a.tmdbRating || 0);
      }
      if (state.sort === 'myrating') {
        return Number(b.rating || 0) - Number(a.rating || 0);
      }
      if (state.sort === 'episodes') {
        return Number(b.episodes || 0) - Number(a.episodes || 0);
      }
      if (state.sort === 'year') {
        return Number(b.year || 0) - Number(a.year || 0);
      }
      return new Date(b.addedAt || 0) - new Date(a.addedAt || 0);
    });
}

function renderLibrary() {
  const grid = $('#libraryGrid');
  const empty = $('#libraryEmpty');
  const moreWrap = $('#libraryMoreWrap');
  const moreBtn = $('#libraryMoreBtn');
  const list = getFilteredLibrary();

  // Reset incremental page window whenever tab/search/platform/sort/filters change
  const sig = `${state.status}|${state.platform}|${state.sort}|${state.search}|${[...state.selectedFilters].sort().join(',')}`;
  if (state.libraryFilterSig !== sig) {
    state.libraryFilterSig = sig;
    state.libraryVisibleCount = 48;
  }
  grid.innerHTML = '';

  if (!list.length) {
    if (moreWrap) moreWrap.classList.add('hidden');
    empty.innerHTML =
      state.status === 'queue' && !state.search && !state.selectedFilters.size && state.platform === 'all'
        ? `Your Watchlist is wide open — swipe picks in <strong>For You</strong>, use <strong>Search</strong>, or ask your AI agent to scout something great tonight.`
        : 'No titles match these filters.';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  const slice = list.slice(0, state.libraryVisibleCount);
  for (const item of slice) {
    const isPromoted = Boolean(item.promoted) && item.status === 'queue';
    const isCopilot = state.copilotKey === item.key;
    const card = document.createElement('article');
    card.className = `card ${isPromoted ? 'is-promoted' : ''} ${item.status === 'maybe' ? 'is-maybe' : ''}`;
    card.onclick = () => openDrawer(item.key);

    const score =
      state.sort === 'trillion' && item.trillionScore
        ? formatScoreBadge(item.trillionScore)
        : item.imdbRating
        ? `IMDb ${item.imdbRating}`
        : item.tmdbRating
        ? `TMDB ${item.tmdbRating}`
        : '';
    const prov = primaryProvider(item);

    let leftBadge = '';
    if (isPromoted) {
      leftBadge = `<span class="badge-promoted">✓ Queued</span>`;
    } else if (item.status === 'maybe') {
      leftBadge = `<span class="badge-maybe">★ Maybe</span>`;
    } else if (item.status === 'watching') {
      leftBadge = `<span class="badge-left watching">Watching</span>`;
    } else if (item.verdict === 'nope') {
      leftBadge = `<span class="badge-left nope">Nope</span>`;
    } else if (item.rating) {
      leftBadge = `<span class="badge-left">★ ${item.rating}</span>`;
    }

    const copilotMiniBtn = `<button class="mini-btn ${isCopilot ? 'copilot-on' : ''}" data-card-copilot="1" data-tip="${isCopilot ? 'Co-Pilot Active' : 'Set AI Co-Pilot'}"><span class="btn-ico">${GEMINI_STAR_SVG}</span><span class="btn-lbl"></span></button>`;

    const queueOverlay =
      item.status === 'queue'
        ? `<div class="card-actions-overlay">
            <button class="mini-btn ${isPromoted ? 'promote-on' : ''}" data-promote="1" data-tip="${isPromoted ? 'Unpin from Top' : 'Pin Up Next'}">
              <span class="btn-ico">${isPromoted ? '✓' : '+'}</span><span class="btn-lbl">${isPromoted ? ' Queued' : ' Queue'}</span>
            </button>
            <button class="mini-btn" data-card-handoff="1" data-tip="Watch Handoff">
              <span class="btn-ico">▶</span><span class="btn-lbl">Watch</span>
            </button>
            ${copilotMiniBtn}
          </div>`
        : `<div class="card-actions-overlay">
            <button class="mini-btn" data-card-handoff="1" data-tip="Watch Handoff">
              <span class="btn-ico">▶</span><span class="btn-lbl">Watch</span>
            </button>
            ${copilotMiniBtn}
          </div>`;

    card.innerHTML = `
      <div class="poster-wrap">
        ${
          item.posterUrl
            ? `<img src="${item.posterUrl}" alt="${escapeHtml(item.title)}" loading="lazy" />`
            : `<div class="poster-fallback">${escapeHtml(item.title)}</div>`
        }
        ${leftBadge}
        ${score ? `<span class="badge-rating">${score}</span>` : ''}
        ${queueOverlay}
      </div>
      <div class="card-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
      <div class="card-meta">
        <span>${item.year || ''} · ${formatLength(item)}</span>
        <span class="provider-dot ${prov.isNetflix ? 'netflix' : ''}">
          <span class="dot"></span>${escapeHtml(prov.label)}
        </span>
      </div>
    `;

    const promBtn = card.querySelector('[data-promote="1"]');
    if (promBtn) {
      promBtn.onclick = async (e) => {
        e.stopPropagation();
        await patchItem(
          item.key,
          { promoted: !item.promoted },
          !item.promoted ? `Promoted "${item.title}" to Up Next` : `Unpromoted "${item.title}"`
        );
      };
    }

    const hoCardBtn = card.querySelector('[data-card-handoff="1"]');
    if (hoCardBtn) {
      hoCardBtn.onclick = (e) => {
        e.stopPropagation();
        openHandoffModal(item.key);
      };
    }

    const cpCardBtn = card.querySelector('[data-card-copilot="1"]');
    if (cpCardBtn) {
      cpCardBtn.onclick = (e) => {
        e.stopPropagation();
        toggleCopilotForKey(item.key, cpCardBtn);
      };
    }

    grid.appendChild(card);
  }

  if (moreWrap && moreBtn) {
    const remaining = list.length - slice.length;
    if (remaining > 0) {
      moreBtn.textContent = `Show More (${remaining} remaining)`;
      moreWrap.classList.remove('hidden');
      moreBtn.onclick = () => {
        state.libraryVisibleCount += 48;
        renderLibrary();
      };
    } else {
      moreWrap.classList.add('hidden');
    }
  }
}

// --- Newly Added Discovery (Grouped Timeline: 7d / 30d / Earlier + Corner Date Ribbon) ---
async function loadNewlyAdded() {
  const container = $('#newGrid');
  const empty = $('#newEmpty');
  container.innerHTML = '';
  empty.textContent = 'Fetching fresh drops from TMDB...';
  empty.classList.remove('hidden');

  try {
    const params = new URLSearchParams({
      provider: state.newProvider,
      type: state.newMediaType,
      months: String(state.newWindow),
      minRating: String(state.newMinRating),
      limit: '36',
    });
    const data = await api(`/api/discover/new?${params}`);
    state.newResults = data.results || [];
    renderNewTimeline(container, empty, state.newResults);
  } catch (err) {
    empty.textContent = `Error: ${err.message}`;
  }
}

function renderNewTimeline(container, empty, list) {
  container.innerHTML = '';
  const visible = list.filter((r) => {
    const ex = state.items.find((i) => i.key === r.key);
    return !(ex && ex.status === 'dropped');
  });

  if (!visible.length) {
    empty.textContent = 'No fresh releases matched those filters.';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  const earlierLabel =
    state.newMinRating > 0
      ? `Earlier · ${state.newMinRating}+ Quality Filter`
      : `Earlier · Last ${state.newWindow} Months`;
  const groups = [
    { key: '7d', label: 'Last 7 Days', items: visible.filter((r) => r.bucket === '7d') },
    { key: '30d', label: 'Last 30 Days', items: visible.filter((r) => r.bucket === '30d') },
    { key: 'earlier', label: earlierLabel, items: visible.filter((r) => r.bucket === 'earlier') },
  ].filter((g) => g.items.length > 0);

  for (const grp of groups) {
    const sec = document.createElement('section');
    sec.className = 'timeline-section';
    sec.innerHTML = `
      <div class="timeline-divider">
        <span class="timeline-divider-label">${escapeHtml(grp.label)} <strong>${grp.items.length}</strong></span>
        <span class="timeline-divider-line" aria-hidden="true"></span>
      </div>
      <div class="poster-grid"></div>
    `;
    const grid = sec.querySelector('.poster-grid');
    renderDiscoveryCardsInto(grid, grp.items, () => renderNewTimeline(container, empty, list), { showRibbon: true });
    container.appendChild(sec);
  }
}

// --- Global Search (All Platforms, grouped by preferred services) ---
async function runGlobalSearch() {
  const q = $('#globalSearchInput').value.trim();
  const empty = $('#searchEmpty');
  $('#searchGroupPreferred').classList.add('hidden');
  $('#searchGroupOther').classList.add('hidden');
  if (!q) {
    state.searchResults = [];
    empty.textContent = 'Type a title above to search TMDB.';
    empty.classList.remove('hidden');
    return;
  }
  empty.textContent = 'Searching TMDB & checking US streaming availability...';
  empty.classList.remove('hidden');

  try {
    const data = await api(`/api/search?q=${encodeURIComponent(q)}`);
    const existing = new Set(state.items.map((i) => i.key));
    state.searchResults = (data.results || []).map((r) => ({ ...r, inWatchlist: existing.has(r.key) }));
    renderGroupedSearchResults();
  } catch (err) {
    empty.textContent = `Error: ${err.message}`;
  }
}

function renderDiscoveryGrid(grid, empty, list, emptyMsg) {
  grid.innerHTML = '';
  const visible = list.filter((r) => {
    const ex = state.items.find((i) => i.key === r.key);
    return !(ex && ex.status === 'dropped');
  });

  if (!visible.length) {
    empty.textContent = emptyMsg;
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  renderDiscoveryCardsInto(grid, visible, () => renderDiscoveryGrid(grid, empty, list, emptyMsg), { showRibbon: false });
}

function renderDiscoveryCardsInto(grid, visible, onRefresh, opts = {}) {
  const maybeSet = new Set(state.maybeKeys);
  const ordered = [...visible].sort((a, b) => {
    const aM = maybeSet.has(a.key) ? 1 : 0;
    const bM = maybeSet.has(b.key) ? 1 : 0;
    if (aM !== bM) return bM - aM;
    return 0;
  });

  for (const r of ordered) {
    const existing = state.items.find((i) => i.key === r.key);
    const isMaybe = maybeSet.has(r.key) || existing?.status === 'maybe';
    const showRibbon = Boolean(opts.showRibbon && r.dateTag);
    const card = document.createElement('article');
    card.className = `card ${isMaybe ? 'is-maybe' : ''} ${showRibbon ? 'has-ribbon' : ''}`;

    let statusBadgeHtml = '';
    if (isMaybe) {
      statusBadgeHtml = `<span class="badge-maybe">★ Maybe</span>`;
    } else if (existing) {
      if (existing.status === 'watching') statusBadgeHtml = `<span class="badge-left watching">Watching</span>`;
      else if (existing.status === 'queue' && existing.promoted) statusBadgeHtml = `<span class="badge-promoted">✓ Queued</span>`;
      else if (existing.status === 'queue') statusBadgeHtml = `<span class="badge-left">Watchlist</span>`;
      else if (existing.status === 'seen') statusBadgeHtml = `<span class="badge-left">Seen</span>`;
      else statusBadgeHtml = `<span class="badge-left">${escapeHtml(existing.status)}</span>`;
    }

    card.innerHTML = `
      <div class="poster-wrap">
        ${
          r.posterUrl
            ? `<img src="${r.posterUrl}" alt="${escapeHtml(r.title)}" loading="lazy" />`
            : `<div class="poster-fallback">${escapeHtml(r.title)}</div>`
        }
        ${showRibbon ? `<span class="date-ribbon" title="Released ${escapeHtml(r.releaseDate)}">${escapeHtml(r.dateTag)}</span>` : ''}
        ${statusBadgeHtml}
        ${r.tmdbRating ? `<span class="badge-rating">★ ${r.tmdbRating}</span>` : ''}
        <div class="card-actions-overlay">
          <div class="card-actions-row">
            <button class="mini-btn" data-add="queue" data-tip="Add to Watchlist"><span class="btn-ico">+</span><span class="btn-lbl"> Watchlist</span></button>
            <button class="mini-btn" data-add="seen" data-tip="Mark Seen"><span class="btn-ico">✓</span><span class="btn-lbl"> Seen</span></button>
          </div>
          <div class="card-actions-row">
            <button class="mini-btn ${isMaybe ? 'maybe-on' : ''}" data-maybe="1" data-tip="${isMaybe ? 'Remove Maybe' : 'Save as Maybe'}"><span class="btn-ico">${isMaybe ? '★' : '☆'}</span><span class="btn-lbl"> Maybe</span></button>
            <button class="mini-btn skip-btn" data-skip="1" data-tip="Skip / Drop"><span class="btn-ico">✕</span><span class="btn-lbl"> Skip</span></button>
          </div>
        </div>
      </div>
      <div class="card-title" title="${escapeHtml(r.title)}">${escapeHtml(r.title)}</div>
      <div class="card-meta">
        <span>${r.year || 'TBA'} · ${r.mediaType === 'movie' ? 'Film' : 'Series'}</span>
        <span>${r.primaryPlatform ? escapeHtml(r.primaryPlatform) : r.tmdbVotes ? `${r.tmdbVotes} votes` : ''}</span>
      </div>
    `;

    card.querySelector('[data-add="queue"]').onclick = async (e) => {
      e.stopPropagation();
      await addTitle(r.mediaType, r.tmdbId, 'queue');
    };
    card.querySelector('[data-add="seen"]').onclick = async (e) => {
      e.stopPropagation();
      await addTitle(r.mediaType, r.tmdbId, 'seen');
    };
    card.querySelector('[data-maybe="1"]').onclick = async (e) => {
      e.stopPropagation();
      const res = await api('/api/maybe', { method: 'POST', body: JSON.stringify({ key: r.key }) });
      state.maybeKeys = res.maybeKeys;
      if (res.isMaybe && !existing) {
        // Also save to Library tiered cleanly below Watchlist!
        await addTitle(r.mediaType, r.tmdbId, 'maybe');
      } else if (!res.isMaybe && existing?.status === 'maybe') {
        await api(`/api/watchlist/${encodeURIComponent(r.key)}`, { method: 'DELETE' });
        state.items = state.items.filter((i) => i.key !== r.key);
        renderCounts();
        renderLibrary();
      }
      onRefresh();
      showToast(res.isMaybe ? `Saved "${r.title}" as Maybe in Watchlist` : `Removed "${r.title}" from Maybe`);
    };
    card.querySelector('[data-skip="1"]').onclick = async (e) => {
      e.stopPropagation();
      if (maybeSet.has(r.key)) {
        const res = await api('/api/maybe', { method: 'POST', body: JSON.stringify({ key: r.key }) });
        state.maybeKeys = res.maybeKeys;
      }
      await addTitle(r.mediaType, r.tmdbId, 'dropped', 'nope');
    };
    card.onclick = async () => {
      if (existing) {
        openDrawer(existing.key);
      } else {
        const added = await addTitle(r.mediaType, r.tmdbId, 'queue');
        if (added) openDrawer(added.key);
      }
    };

    grid.appendChild(card);
  }
}

async function addTitle(mediaType, tmdbId, status = 'queue', verdict = null) {
  showToast(status === 'dropped' ? 'Skipping & logging...' : 'Pulling metadata, ratings & lenses...');
  try {
    const entry = await api('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify({ mediaType, tmdbId, status, verdict }),
    });
    const idx = state.items.findIndex((i) => i.key === entry.key);
    if (idx >= 0) state.items[idx] = entry;
    else state.items.unshift(entry);
    renderCounts();
    renderReturningStrip();
    renderFeedCategories();
    renderFeed();
    renderTags();
    renderLibrary();
    if (state.view === 'new') renderNewTimeline($('#newGrid'), $('#newEmpty'), state.newResults);
    if (state.view === 'search') renderGroupedSearchResults();
    showToast(status === 'dropped' ? `Skipped "${entry.title}" (moved to Dropped)` : `Saved "${entry.title}" (T-Score ${entry.trillionScore})`);
    return entry;
  } catch (err) {
    showToast(`Failed: ${err.message}`);
    return null;
  }
}

// --- Detail Drawer ---
function openDrawer(key) {
  const item = state.items.find((i) => i.key === key);
  if (!item) return;
  state.activeKey = key;
  renderDrawer(item);
  $('#drawerBackdrop').classList.remove('hidden');
  $('#detailDrawer').classList.remove('hidden');
}

function closeDrawer() {
  state.activeKey = null;
  // Bug fix PF-07: immediately stop any playing inline trailer when drawer closes!
  const tWrap = $('#dTrailerWrap');
  if (tWrap) tWrap.innerHTML = '';
  $('#drawerBackdrop').classList.add('hidden');
  $('#detailDrawer').classList.add('hidden');
}

// On-brand metallic gold/ivory star sparks (refined, zero rainbow clash)
function spawnPrismBurst(btn) {
  if (!btn) return;
  const rect = btn.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const accent = getComputedStyle(document.body).getPropertyValue('--gold').trim() || '#d4af37';
  const colors = [accent, '#f4e8d0', '#ffffff', accent, '#f4e8d0', '#ffffff'];
  const glyphs = ['✦', '✧', '⋆', '✦', '✧', '⋆'];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.35;
    const dist = 22 + Math.random() * 20;
    const sp = document.createElement('span');
    sp.className = 'prism-particle';
    sp.textContent = glyphs[i % glyphs.length];
    sp.style.left = `${cx}px`;
    sp.style.top = `${cy}px`;
    sp.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
    sp.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist)}px`);
    sp.style.setProperty('--pcol', colors[i % colors.length]);
    document.body.appendChild(sp);
    setTimeout(() => sp.remove(), 600);
  }
}

// Deduplicate redundant "with Ads" variants & sort user's preferred services first
function cleanProviders(list = []) {
  const unique = [...new Set((list || []).filter(Boolean))];
  const lower = new Set(unique.map((s) => s.toLowerCase()));
  return unique.filter((name) => {
    const base = name.replace(/\s+(standard\s+)?with\s+ads$/i, '').trim().toLowerCase();
    return !(base !== name.toLowerCase() && lower.has(base));
  });
}

function isPreferredProvider(name) {
  const n = String(name || '').toLowerCase();
  return (state.settings.preferredServices || []).some((pref) => {
    const p = pref.toLowerCase();
    return n.includes(p) || p.includes(n);
  });
}

// --- PLATFORM HANDOFF QR MODAL ---
async function openHandoffModal(key, preferredPlatform = null) {
  const item = state.items.find((i) => i.key === key);
  if (!item) return;

  const availStreaming = cleanProviders(item.streaming || []);
  const availFree = cleanProviders(item.free || []).filter(
    (f) => !availStreaming.some((s) => s.toLowerCase() === f.toLowerCase())
  );
  // Show ONLY platforms where this title is actually available (preferred services first)
  const rawAvail = [...availStreaming, ...availFree].sort(
    (a, b) => (isPreferredProvider(b) ? 1 : 0) - (isPreferredProvider(a) ? 1 : 0)
  );
  const platforms = rawAvail.length ? rawAvail : ['TMDB'];

  let selected =
    preferredPlatform && platforms.includes(preferredPlatform)
      ? preferredPlatform
      : platforms[0];
  $('#handoffTitle').textContent = item.title;
  $('#handoffTitle').title = item.title;
  $('#handoffBackdrop').classList.remove('hidden');
  $('#handoffModal').classList.remove('hidden');

  const formatShortStamp = (iso) =>
    new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  const renderHandoff = async (plat, logIt = true) => {
    selected = plat;
    const res = logIt
      ? await api('/api/handoff', { method: 'POST', body: JSON.stringify({ key: item.key, platform: plat }) })
      : { url: item.tmdbUrl, item };
    if (res.item) {
      const idx = state.items.findIndex((i) => i.key === res.item.key);
      if (idx >= 0) state.items[idx] = res.item;
    }
    const curItem = state.items.find((i) => i.key === key) || item;
    const qrSvg = window.renderQrSvg ? window.renderQrSvg(res.url, 256) : '';
    const hist = curItem.handoffHistory || [];
    const latest = hist[0];
    const earliest = hist[hist.length - 1];
    const region = state.settings.watchRegion || 'US';

    let stampHtml = '';
    if (latest) {
      const sameDay =
        earliest &&
        latest.at !== earliest.at &&
        new Date(latest.at).toDateString() !== new Date(earliest.at).toDateString();
      const firstNote = sameDay
        ? ` · first started ${new Date(earliest.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
        : '';
      stampHtml = `<div class="handoff-stamp">↗ <strong>${escapeHtml(latest.platform)}</strong> · ${formatShortStamp(latest.at)}${firstNote}</div>`;
    }

    $('#handoffBody').innerHTML = `
      ${
        platforms.length > 1
          ? `<div>
              <span class="drawer-label">Available On (${escapeHtml(region)})</span>
              <div class="provider-list" id="hoPlatList">
                ${platforms
                  .map(
                    (p) =>
                      `<button class="seg-btn ${p === selected ? 'active' : ''}" data-ho-plat="${escapeHtml(p)}">${escapeHtml(p)}</button>`
                  )
                  .join('')}
              </div>
            </div>`
          : `<div class="helper-note" style="font-size:12px;">
              ${rawAvail.length ? `Available on <strong>${escapeHtml(selected)}</strong> (${escapeHtml(region)})` : `Not currently streaming in ${escapeHtml(region)}. Open the TMDB page instead.`}
            </div>`
      }

      <div class="qr-frame">
        ${qrSvg}
        <div class="helper-note" style="font-size:12px;text-align:center;">
          Scan to open <strong>${escapeHtml(curItem.title)}</strong> on <strong>${escapeHtml(selected)}</strong>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
          <a class="btn-primary" href="${escapeHtml(res.url)}" target="_blank" rel="noreferrer">Open on This Device ↗</a>
          ${
            curItem.status !== 'watching'
              ? `<button class="btn-ghost" id="hoMarkWatchingBtn">Mark as Watching</button>`
              : `<span class="lang-pill dub">Currently Watching</span>`
          }
        </div>
      </div>

      ${stampHtml}
    `;

    $$('#hoPlatList [data-ho-plat]').forEach((b) => {
      b.onclick = () => renderHandoff(b.dataset.hoPlat, true);
    });

    if ($('#hoMarkWatchingBtn')) {
      $('#hoMarkWatchingBtn').onclick = async () => {
        await patchItem(curItem.key, { status: 'watching' }, `Moved "${curItem.title}" to Watching`);
        renderHandoff(selected, false);
      };
    }
  };

  renderHandoff(selected, true);
}

function closeHandoffModal() {
  $('#handoffBackdrop').classList.add('hidden');
  $('#handoffModal').classList.add('hidden');
}

function youtubeEmbedUrl(url) {
  if (!url) return null;
  const m = url.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1&rel=0` : null;
}

function openTrailerModal(title, url) {
  const embed = youtubeEmbedUrl(url);
  if (!embed) return;
  $('#trailerModalTitle').textContent = `${title} — Official Trailer`;
  $('#trailerModalFrame').innerHTML = `<iframe src="${embed}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  $('#trailerBackdrop').classList.remove('hidden');
  $('#trailerModal').classList.remove('hidden');
}

function closeTrailerModal() {
  $('#trailerModalFrame').innerHTML = '';
  $('#trailerBackdrop').classList.add('hidden');
  $('#trailerModal').classList.add('hidden');
}

function compactLangLabel(item) {
  const lang = item.languageName || item.originalLanguage || 'English';
  if (item.originalLanguage === 'en' || item.englishAudio === 'native') return lang;
  const audioTag = item.englishAudio === 'subs-only' ? 'EN (cc)' : 'EN';
  return `${lang} · ${audioTag}`;
}

function renderDrawer(item) {
  const heroImg = item.backdropUrl || item.posterUrl;
  const embedUrl = youtubeEmbedUrl(item.trailerUrl);
  const scores = [];
  if (item.trillionScore) scores.push(`<span class="score-pill"><strong>${formatScoreBadge(item.trillionScore)}</strong></span>`);
  if (item.imdbRating) scores.push(`<span class="score-pill">IMDb <strong>${item.imdbRating}</strong></span>`);
  if (item.rottenTomatoes) scores.push(`<span class="score-pill">RT <strong>${item.rottenTomatoes}</strong></span>`);
  if (item.metascore) scores.push(`<span class="score-pill">Meta <strong>${item.metascore}</strong></span>`);
  if (item.certification) scores.push(`<span class="score-pill">${escapeHtml(item.certification)}</span>`);

  const spokenSorted = [...new Set([...(item.spokenLanguages || []), item.languageName].filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );

  const region = state.settings.watchRegion || 'US';
  const cleanStream = cleanProviders(item.streaming || []).sort(
    (a, b) => (isPreferredProvider(b) ? 1 : 0) - (isPreferredProvider(a) ? 1 : 0)
  );
  const cleanFree = cleanProviders(item.free || []).filter(
    (f) => !cleanStream.some((s) => s.toLowerCase() === f.toLowerCase())
  );
  const allProviderBtns = [
    ...cleanStream.map((p) => {
      const prefCls = isPreferredProvider(p) ? 'is-preferred' : '';
      const nfCls = p.toLowerCase().includes('netflix') ? 'netflix' : '';
      return `<button type="button" class="provider-badge clickable ${nfCls} ${prefCls}" data-ho-badge="${escapeHtml(p)}" title="Click for QR Handoff">${escapeHtml(p)}</button>`;
    }),
    ...cleanFree.map(
      (p) =>
        `<button type="button" class="provider-badge clickable" data-ho-badge="${escapeHtml(p)}" title="Click for QR Handoff">Free · ${escapeHtml(p)}</button>`
    ),
  ];
  const visibleProviderBtns = allProviderBtns.slice(0, 4);
  const extraProviderBtns = allProviderBtns.slice(4);

  const allTags = [...new Set([...PRESET_TAGS, ...(item.tags || [])])];
  const lenses = item.lenses || {};
  const isCopilot = state.copilotKey === item.key;
  const isTracked =
    item.tracked === true ||
    (item.tracked !== false && (item.statusText === 'Returning Series' || item.statusText === 'In Production'));

  // Inline Returning / Next Season pill placed cleanly on ratings row next to Language
  const todayIso = new Date().toISOString().slice(0, 10);
  let returningPill = '';
  if (item.mediaType === 'tv') {
    if (item.nextEpisodeToAir?.airDate && item.nextEpisodeToAir.airDate >= todayIso) {
      const dt = new Date(item.nextEpisodeToAir.airDate + 'T00:00:00');
      const prettyDt = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      returningPill = `<span class="score-returning-pill" title="Upcoming season premiere"><span class="s-dot">◆</span> S${item.nextEpisodeToAir.season} · ${escapeHtml(prettyDt)}</span>`;
    } else if (item.statusText === 'Returning Series' || item.statusText === 'In Production') {
      returningPill = `<span class="score-returning-pill" title="Renewed / Returning Series"><span class="s-dot">◆</span> Returning</span>`;
    }
  }

  const drawerRocker = `
    <div class="feed-rocker">
      ${
        embedUrl
          ? `<button type="button" class="rocker-btn" id="dPlayTrailerBtn" title="Play official trailer">
              <svg viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><polygon points="8.5,1.2 1.5,5 8.5,8.8"/></svg>
              <span>Trailer</span>
            </button>
            <span class="rocker-div" aria-hidden="true"></span>`
          : ''
      }
      <button type="button" class="rocker-btn" id="dWatchHandoffBtn" title="Watch Handoff (QR &amp; Link)">
        <span>Watch</span>
        <svg viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><polygon points="1.5,1.2 8.5,5 1.5,8.8"/></svg>
      </button>
    </div>
  `;

  const copilotBtnHtml = `<button type="button" class="why-copilot-btn ${isCopilot ? 'active' : ''}" id="dCopilotBtn" title="Set as active AI Co-Pilot show/movie">${GEMINI_STAR_SVG}<span>${isCopilot ? 'Co-Pilot Active' : 'Set Co-Pilot'}</span></button>`;

  $('#drawerContent').innerHTML = `
    <div class="drawer-hero">
      ${heroImg ? `<img src="${heroImg}" alt="" />` : ''}
    </div>
    <div class="drawer-body">
      <h2 class="drawer-title">${escapeHtml(item.title)}</h2>
      <div class="drawer-sub-row">
        <div class="drawer-sub-primary">${item.year || ''}${item.year ? ' · ' : ''}${formatLength(item)}</div>
        ${drawerRocker}
      </div>
      ${(item.genres || []).length ? `<div class="drawer-genres">${escapeHtml((item.genres || []).join(', '))}</div>` : ''}

      <!-- Score + Language Dropdown + Returning Pill + Queued Pill -->
      <div class="score-row" style="align-items:center;">
        ${scores.join('')}
        <div class="lang-drop-anchor">
          <button type="button" class="lang-drop-btn" id="dLangDropBtn" title="Spoken languages & English audio options">
            ${escapeHtml(compactLangLabel(item))} ▾
          </button>
          <div class="lang-drop-menu hidden" id="dLangDropMenu">
            <span class="drawer-label" style="margin-bottom:6px;">Languages (A–Z)</span>
            <div class="helper-note" style="font-size:12px;margin-bottom:8px;">${escapeHtml(spokenSorted.join(', ') || 'English')}</div>
            ${
              item.originalLanguage !== 'en'
                ? `<div class="segmented" id="dAudio">
                    <button class="seg-btn ${item.englishAudio !== 'subs-only' ? 'active' : ''}" data-audio="dub">EN (Dub)</button>
                    <button class="seg-btn ${item.englishAudio === 'subs-only' ? 'active' : ''}" data-audio="subs-only">EN (cc)</button>
                  </div>`
                : '<span class="helper-note" style="font-size:11.5px;">Original English audio</span>'
            }
          </div>
        </div>
        ${returningPill}
        ${
          item.status === 'queue'
            ? `<button type="button" class="upnext-pill ${item.promoted ? 'active' : ''}" id="dPromoteBtn" title="${item.promoted ? 'Pinned to top of Watchlist' : 'Pin to top of Watchlist'}">${item.promoted ? '✓ Queued' : '+ Queue'}</button>`
            : ''
        }
      </div>

      <!-- Status Pills directly under score row -->
      <div class="segmented" id="dStatus" style="margin-bottom:14px;">
        ${['feed', 'queue', 'watching', 'seen', 'dropped']
          .map(
            (s) =>
              `<button class="seg-btn ${item.status === s ? 'active' : ''}" data-s="${s}">${
                s === 'feed' ? 'For You' : s === 'queue' ? 'Watchlist' : s[0].toUpperCase() + s.slice(1)
              }</button>`
          )
          .join('')}
      </div>

      <div class="trailer-embed-wrap hidden" id="dTrailerWrap"></div>

      ${
        item.whyRecommended
          ? `<div class="why-box">
              <div class="why-head-row">
                <div class="why-label" style="margin:0;">Why it's recommended</div>
                ${copilotBtnHtml}
              </div>
              <div class="why-text">${escapeHtml(item.whyRecommended)}</div>
            </div>`
          : ''
      }

      <p class="drawer-overview">${escapeHtml(item.overview || 'No synopsis available.')}</p>

      <!-- Streaming + Handoff -->
      <div class="drawer-section">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
          <span class="drawer-label" style="margin:0;">${
            allProviderBtns.length
              ? `Streaming (${escapeHtml(region)}) · Click for QR Handoff`
              : `Availability (${escapeHtml(region)})`
          }</span>
          ${!item.whyRecommended ? copilotBtnHtml : ''}
        </div>
        ${
          allProviderBtns.length
            ? `<div class="provider-list">
                ${visibleProviderBtns.join('')}
                ${
                  extraProviderBtns.length
                    ? `<button type="button" class="provider-badge clickable" id="dMoreProvidersBtn">+${extraProviderBtns.length} more</button>
                       <span class="hidden" id="dExtraProviders" style="display:contents;">${extraProviderBtns.join('')}</span>`
                    : ''
                }
              </div>`
            : `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="helper-note" style="font-size:12.5px;">Not currently streaming in ${escapeHtml(region)}.</span>
                <button type="button" class="provider-badge clickable" data-ho-badge="TMDB">Open on TMDB ↗</button>
              </div>`
        }
        ${
          item.copilotNotes
            ? `<div class="why-box" style="margin-top:10px;margin-bottom:0;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="why-label">Co-Pilot Context</span>
                  <button type="button" class="btn-ghost" id="dClearCopilotNotes" style="padding:2px 7px;font-size:10.5px;">Clear</button>
                </div>
                <div class="why-text" style="font-size:12.5px;">${escapeHtml(item.copilotNotes)}</div>
              </div>`
            : ''
        }
      </div>

      <!-- Clickable Cast ABOVE Producers & Clean Studio Row -->
      ${
        item.cast?.length || item.people?.length || item.networks?.length
          ? `<div class="drawer-section">
              ${
                item.cast?.length
                  ? `<span class="drawer-label">Cast (click for timeline)</span>
                    <div class="people-chips" style="margin-bottom:10px;">
                      ${item.cast
                        .slice(0, 6)
                        .map((c) => {
                          const favA = (state.favoriteActors || []).some((a) => Number(a.id) === Number(c.id));
                          return `<button class="person-chip ${favA ? 'fav' : ''}" data-person-id="${c.id}" data-person-name="${escapeHtml(c.name)}" data-person-role="Actor">
                            ${favA ? '★ ' : ''}${escapeHtml(c.name)}
                          </button>`;
                        })
                        .join('')}
                    </div>`
                  : ''
              }
              ${
                item.people?.length
                  ? `<span class="drawer-label">Producers &amp; Creators</span>
                    <div class="people-chips" style="margin-bottom:8px;">
                      ${item.people
                        .slice(0, 6)
                        .map(
                          (p) =>
                            `<button class="person-chip ${isFavProducer(p.id) ? 'fav' : ''}" data-person-id="${p.id}" data-person-name="${escapeHtml(p.name)}" data-person-role="${escapeHtml(p.role)}">
                              ${isFavProducer(p.id) ? '★ ' : ''}${escapeHtml(p.name)} <span class="role">${escapeHtml(p.role)}</span>
                            </button>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              ${item.networks?.length ? `<div class="helper-note" style="font-size:12.5px;"><strong>Studio:</strong> ${escapeHtml(item.networks.join(', '))}</div>` : ''}
            </div>`
          : ''
      }

      <div class="drawer-section">
        <span class="drawer-label">TrillFlix Score Lenses</span>
        <div class="lens-grid">
          ${LENS_META.map(([k, label]) => {
            const val = Number(lenses[k] || 0);
            return `<div class="lens-row">
              <span>${label}</span>
              <div class="lens-track"><div class="lens-fill" style="width:${val * 10}%"></div></div>
              <span>${val}/10</span>
            </div>`;
          }).join('')}
        </div>
      </div>

      ${
        item.mediaType === 'tv'
          ? `<div class="drawer-section">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
                <span class="drawer-label" style="margin:0;">Season Progress</span>
                <button type="button" class="copilot-pill ${isTracked ? 'active' : ''}" id="dTrackBtn">${isTracked ? '◆ Tracking' : '◇ Track'}</button>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span class="helper-note" style="font-size:12.5px;">
                  <strong>S${item.watchedSeasons || 0}${item.watchedEpisode ? ` · E${item.watchedEpisode}` : ''}</strong> of ${item.seasons || 1}S${item.watchedAsOf ? ` · as of ${item.watchedAsOf}` : ''}
                </span>
                <div class="segmented">
                  <button class="seg-btn" id="dSeasonMinus">−S</button>
                  <button class="seg-btn" id="dSeasonPlus">+S</button>
                  <button class="seg-btn" id="dCatchUp">Caught Up</button>
                </div>
              </div>
            </div>`
          : ''
      }

      <div class="drawer-section">
        <span class="drawer-label">Your Taste Feedback (Shared with AI)</span>
        <div class="feedback-row">
          <div class="verdict-group" id="dVerdict">
            <button type="button" class="verdict-btn ${item.verdict === 'love' ? 'active' : ''}" data-v="love" data-tip="Loved · 5★" aria-label="Loved">
              <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9.5 10.5V5.2a1.9 1.9 0 0 1 1.9-1.9l1 3.7 2.8 3.2v9H7.2a1.8 1.8 0 0 1-1.8-1.5l-.8-5.1a1.8 1.8 0 0 1 1.8-2.1h3.1z"/>
                <path d="M18.2 10.5V5.6a1.8 1.8 0 0 1 1.8-1.8l.9 3.4 2.7 3.1v8.7h-5.6" opacity="0.9"/>
              </svg>
            </button>
            <button type="button" class="verdict-btn ${item.verdict === 'like' ? 'active' : ''}" data-v="like" data-tip="Liked · 4★" aria-label="Liked">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3z"/>
                <path d="M7 11l3.6-7.2A1.8 1.8 0 0 1 13.8 5v4h5a2 2 0 0 1 2 2.3l-1.1 6.5a2 2 0 0 1-2 1.7H7"/>
              </svg>
            </button>
            <button type="button" class="verdict-btn ${item.verdict === 'meh' ? 'active' : ''}" data-v="meh" data-tip="Meh · 2★" aria-label="Meh">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(90deg);">
                <path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3z"/>
                <path d="M7 11l3.6-7.2A1.8 1.8 0 0 1 13.8 5v4h5a2 2 0 0 1 2 2.3l-1.1 6.5a2 2 0 0 1-2 1.7H7"/>
              </svg>
            </button>
            <button type="button" class="verdict-btn ${item.verdict === 'nope' ? 'active' : ''}" data-v="nope" data-tip="Nope · 1★" aria-label="Nope">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3z"/>
                <path d="M17 13l-3.6 7.2A1.8 1.8 0 0 1 10.2 19v-4h-5a2 2 0 0 1-2-2.3l1.1-6.5a2 2 0 0 1 2-1.7H17"/>
              </svg>
            </button>
          </div>
          <div class="stars" id="dStars">
            ${[1, 2, 3, 4, 5]
              .map((n) => `<button type="button" class="star-btn ${(item.rating || 0) >= n ? 'lit' : ''}" data-star="${n}" aria-label="${n} stars">★</button>`)
              .join('')}
          </div>
        </div>
      </div>

      <div class="drawer-section">
        <span class="drawer-label">Labels</span>
        <div class="tag-bar" id="dTags">
          ${allTags
            .map((t) => `<button class="tag-chip ${(item.tags || []).includes(t) ? 'active' : ''}" data-tag="${escapeHtml(t)}">${escapeHtml(prettyLabel(t))}</button>`)
            .join('')}
        </div>
        <div class="tag-input-row">
          <input id="dCustomTag" type="text" placeholder="Add custom label (e.g. cozy, mind-bender)..." />
          <button class="btn-ghost" id="dAddTagBtn">+ Add</button>
        </div>
      </div>

      <div class="drawer-section">
        <span class="drawer-label">Personal Note</span>
        <textarea class="note-box" id="dNote" placeholder="Why you loved/hated it, pacing notes, etc...">${escapeHtml(item.note || '')}</textarea>
      </div>

      <div class="drawer-footer">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${item.trailerUrl ? `<a class="btn-ghost" href="${item.trailerUrl}" target="_blank" rel="noreferrer">▶ YouTube</a>` : ''}
          ${item.imdbUrl ? `<a class="btn-ghost" href="${item.imdbUrl}" target="_blank" rel="noreferrer">IMDb</a>` : ''}
        </div>
        <button class="btn-danger" id="dDeleteBtn">Remove</button>
      </div>
    </div>
  `;

  // Language dropdown toggle
  if ($('#dLangDropBtn')) {
    $('#dLangDropBtn').onclick = (e) => {
      e.stopPropagation();
      $('#dLangDropMenu').classList.toggle('hidden');
    };
  }
  if ($('#dLangDropMenu')) {
    $('#dLangDropMenu').onclick = (e) => e.stopPropagation();
  }

  // Clickable Streaming Badges → QR Handoff Modal
  $$('#drawerContent [data-ho-badge]').forEach((b) => {
    b.onclick = () => openHandoffModal(item.key, b.dataset.hoBadge);
  });
  if ($('#dMoreProvidersBtn') && $('#dExtraProviders')) {
    $('#dMoreProvidersBtn').onclick = () => {
      $('#dMoreProvidersBtn').classList.add('hidden');
      $('#dExtraProviders').classList.remove('hidden');
    };
  }

  // Co-Pilot single active toggle (with flare effect)
  if ($('#dCopilotBtn')) {
    $('#dCopilotBtn').onclick = () => toggleCopilotForKey(item.key, $('#dCopilotBtn'));
  }

  if ($('#dClearCopilotNotes')) {
    $('#dClearCopilotNotes').onclick = async () => {
      await api('/api/copilot', { method: 'POST', body: JSON.stringify({ clearNotesKey: item.key }) });
      item.copilotNotes = '';
      renderDrawer(item);
      showToast('Co-Pilot context cleared');
    };
  }

  if ($('#dTrackBtn')) {
    $('#dTrackBtn').onclick = () => patchActive({ tracked: !isTracked });
  }

  if ($('#dWatchHandoffBtn')) {
    $('#dWatchHandoffBtn').onclick = () => openHandoffModal(item.key);
  }

  if ($('#dPlayTrailerBtn') && embedUrl) {
    $('#dPlayTrailerBtn').onclick = () => {
      const wrap = $('#dTrailerWrap');
      const showing = !wrap.classList.contains('hidden');
      if (showing) {
        wrap.innerHTML = '';
        wrap.classList.add('hidden');
        $('#dPlayTrailerBtn').innerHTML = `<svg viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><polygon points="8.5,1.2 1.5,5 8.5,8.8"/></svg><span>Trailer</span>`;
      } else {
        wrap.innerHTML = `<iframe src="${embedUrl}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
        wrap.classList.remove('hidden');
        $('#dPlayTrailerBtn').innerHTML = `<span>✕ Trailer</span>`;
      }
    };
  }

  $$('#dStatus .seg-btn').forEach((btn) => {
    btn.onclick = async () => {
      const targetStatus = btn.dataset.s;
      btn.classList.add('prism-burst');
      spawnPrismBurst(btn);
      setTimeout(async () => {
        await patchActive({ status: targetStatus });
        const freshBtn = document.querySelector(`#dStatus [data-s="${targetStatus}"]`);
        if (freshBtn) freshBtn.classList.add('prism-burst');
      }, 240);
    };
  });

  if ($('#dPromoteBtn')) {
    $('#dPromoteBtn').onclick = async (e) => {
      e.target.classList.add('prism-burst');
      spawnPrismBurst(e.target);
      setTimeout(() => patchActive({ promoted: !item.promoted }), 240);
    };
  }

  if ($('#dSeasonMinus')) {
    $('#dSeasonMinus').onclick = () => patchActive({ watchedSeasons: Math.max(0, (item.watchedSeasons || 0) - 1) });
    $('#dSeasonPlus').onclick = () => patchActive({ watchedSeasons: (item.watchedSeasons || 0) + 1, watchedEpisode: null });
    $('#dCatchUp').onclick = () => patchActive({ watchedSeasons: item.seasons || 1, watchedEpisode: null, status: 'seen' });
  }

  $$('#dAudio .seg-btn').forEach((btn) => {
    btn.onclick = () => patchActive({ englishAudio: btn.dataset.audio });
  });

  $$('#drawerContent [data-person-id]').forEach((btn) => {
    btn.onclick = () =>
      openPersonDrawer(Number(btn.dataset.personId), btn.dataset.personName, btn.dataset.personRole);
  });

  const VERDICT_STAR_MAP = { love: 5, like: 4, meh: 2, nope: 1 };
  const STAR_VERDICT_MAP = { 5: 'love', 4: 'like', 3: null, 2: 'meh', 1: 'nope' };

  $$('#dVerdict .verdict-btn').forEach((btn) => {
    btn.onclick = () => {
      const v = btn.dataset.v;
      const clearing = item.verdict === v;
      if (!clearing) spawnPrismBurst(btn);
      patchActive(
        clearing
          ? { verdict: null }
          : { verdict: v, rating: VERDICT_STAR_MAP[v] }
      );
    };
  });

  $$('#dStars .star-btn').forEach((btn) => {
    btn.onclick = () => {
      const n = Number(btn.dataset.star);
      const clearing = item.rating === n;
      if (!clearing) spawnPrismBurst(btn);
      patchActive(
        clearing
          ? { rating: null }
          : { rating: n, verdict: STAR_VERDICT_MAP[n] }
      );
    };
  });

  $$('#dTags .tag-chip').forEach((btn) => {
    btn.onclick = () => {
      const t = btn.dataset.tag;
      const current = new Set(item.tags || []);
      if (current.has(t)) current.delete(t);
      else current.add(t);
      patchActive({ tags: [...current] });
    };
  });

  $('#dAddTagBtn').onclick = () => {
    const raw = $('#dCustomTag').value.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-');
    if (!raw) return;
    const current = new Set(item.tags || []);
    current.add(raw);
    patchActive({ tags: [...current] });
  };

  let noteTimer;
  $('#dNote').oninput = (e) => {
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => patchActive({ note: e.target.value }, true), 450);
  };

  $('#dDeleteBtn').onclick = async () => {
    await api(`/api/watchlist/${encodeURIComponent(item.key)}`, { method: 'DELETE' });
    state.items = state.items.filter((i) => i.key !== item.key);
    closeDrawer();
    renderCounts();
    renderFeedCategories();
    renderFeed();
    renderTags();
    renderLibrary();
    showToast(`Removed "${item.title}"`);
  };
}

async function openPersonDrawer(personId, fallbackName = '', fallbackRole = 'Producer') {
  const prevKey = state.activeKey;
  $('#drawerBackdrop').classList.remove('hidden');
  $('#detailDrawer').classList.remove('hidden');
  $('#drawerContent').innerHTML = `<div class="empty-state">Loading ${escapeHtml(fallbackName)}'s timeline...</div>`;

  try {
    const person = await api(`/api/person/${personId}`);
    const isActor = fallbackRole === 'Actor' || person.knownFor === 'Acting';
    const isFavAct = (state.favoriteActors || []).some((a) => Number(a.id) === Number(person.id));
    const fav = isActor ? isFavAct : person.isFavorite || isFavProducer(person.id);
    const kindLabel = isActor ? 'Actor' : 'Producer';

    $('#drawerContent').innerHTML = `
      <div class="person-header">
        ${person.profileUrl ? `<img class="person-avatar" src="${person.profileUrl}" alt="${escapeHtml(person.name)}" />` : `<div class="person-avatar"></div>`}
        <div style="flex:1;min-width:0;">
          <h2 class="drawer-title" style="margin-bottom:4px;">${escapeHtml(person.name)}</h2>
          <div class="drawer-sub" style="margin-bottom:10px;">${escapeHtml(person.knownFor || fallbackRole)} · ${person.timeline.length} credits</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-primary" id="pFavBtn">${fav ? `★ Favorited ${kindLabel}` : `☆ Favorite ${kindLabel}`}</button>
            ${prevKey ? `<button class="btn-ghost" id="pBackBtn">← Back to title</button>` : ''}
          </div>
        </div>
      </div>
      <div class="drawer-body" style="margin-top:0;">
        ${person.biography ? `<p class="drawer-overview" style="margin-bottom:16px;">${escapeHtml(person.biography.slice(0, 320))}${person.biography.length > 320 ? '…' : ''}</p>` : ''}
        <div class="drawer-section">
          <span class="drawer-label">Filmography Timeline (Newest First)</span>
          <div class="timeline-list">
            ${
              person.timeline.length
                ? person.timeline
                    .map(
                      (c) => `
                <div class="timeline-item">
                  ${c.posterUrl ? `<img class="timeline-poster" src="${c.posterUrl}" alt="" loading="lazy" />` : `<div class="timeline-poster"></div>`}
                  <div style="min-width:0;">
                    <div class="timeline-title">${escapeHtml(c.title)}</div>
                    <div class="timeline-sub">${c.year || 'TBA'} · ${c.mediaType === 'movie' ? 'Film' : 'Series'} · ${escapeHtml(c.roles.join(', '))}${c.tmdbRating ? ` · ★ ${c.tmdbRating}` : ''}</div>
                  </div>
                  <div>
                    ${
                      c.watchlistStatus
                        ? `<button class="btn-ghost" data-open-key="${c.key}">${c.watchlistStatus}</button>`
                        : `<button class="btn-ghost" data-queue-id="${c.tmdbId}" data-queue-type="${c.mediaType}">+ Queue</button>`
                    }
                  </div>
                </div>`
                    )
                    .join('')
                : '<span class="helper-note">No major producer/director credits found.</span>'
            }
          </div>
        </div>
      </div>
    `;

    if (prevKey && $('#pBackBtn')) {
      $('#pBackBtn').onclick = () => openDrawer(prevKey);
    }

    $('#pFavBtn').onclick = async () => {
      if (isActor) {
        const res = await api('/api/favorites/meta', {
          method: 'POST',
          body: JSON.stringify({ kind: 'actor', value: { id: person.id, name: person.name, role: 'Actor' } }),
        });
        state.favoriteActors = res.favoriteActors || [];
        showToast(res.added ? `★ Favorited ${person.name}` : `Removed ${person.name} from favorite actors`);
      } else if (isFavProducer(person.id)) {
        const res = await api(`/api/favorites/producers/${person.id}`, { method: 'DELETE' });
        state.favoriteProducers = res.favoriteProducers;
        showToast(`Removed ${person.name} from favorite producers`);
      } else {
        const res = await api('/api/favorites/producers', {
          method: 'POST',
          body: JSON.stringify({ id: person.id, name: person.name, role: person.knownFor || fallbackRole }),
        });
        state.favoriteProducers = res.favoriteProducers;
        showToast(`★ Favorited ${person.name} (+6 T-Score boost)`);
      }
      await loadWatchlist();
      openPersonDrawer(person.id, person.name, fallbackRole);
    };

    $$('#drawerContent [data-open-key]').forEach((btn) => {
      btn.onclick = () => openDrawer(btn.dataset.openKey);
    });

    $$('#drawerContent [data-queue-id]').forEach((btn) => {
      btn.onclick = async () => {
        const added = await addTitle(btn.dataset.queueType, Number(btn.dataset.queueId), 'queue');
        if (added) {
          btn.textContent = 'queue';
          btn.onclick = () => openDrawer(added.key);
        }
      };
    });
  } catch (err) {
    $('#drawerContent').innerHTML = `<div class="empty-state">Error loading timeline: ${escapeHtml(err.message)}</div>`;
  }
}

async function patchActive(patch, silent = false) {
  if (!state.activeKey) return;
  const updated = await patchItem(state.activeKey, patch, silent ? null : 'Saved');
  if (!silent) renderDrawer(updated);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Event Wiring ---
function switchView(viewName) {
  state.view = viewName;
  $$('.nav-tab').forEach((t) => t.classList.toggle('active', t.dataset.view === viewName));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
  if (viewName === 'new' && !state.newResults.length) loadNewlyAdded();
  if (viewName === 'search') $('#globalSearchInput').focus();
}

$$('.nav-tab').forEach((tab) => {
  tab.onclick = () => switchView(tab.dataset.view);
});

if ($('#brandHomeBtn')) {
  $('#brandHomeBtn').onclick = () => {
    switchView('feed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
}

$$('[data-stat-nav]').forEach((btn) => {
  btn.onclick = () => {
    const target = btn.dataset.statNav;
    if (target === 'feed') {
      switchView('feed');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'watchlist') {
      state.status = 'queue';
      $$('#statusPills .pill').forEach((p) => p.classList.toggle('active', p.dataset.status === 'queue'));
      renderLibrary();
      switchView('library');
    } else if (target === 'seen') {
      state.status = 'seen';
      $$('#statusPills .pill').forEach((p) => p.classList.toggle('active', p.dataset.status === 'seen'));
      renderLibrary();
      switchView('library');
    }
  };
});

$$('#statusPills .pill').forEach((pill) => {
  pill.onclick = () => {
    state.status = pill.dataset.status;
    $$('#statusPills .pill').forEach((p) => p.classList.toggle('active', p === pill));
    renderTags();
    renderLibrary();
  };
});

if ($('#filterMatrixBtn')) {
  $('#filterMatrixBtn').onclick = (e) => {
    e.stopPropagation();
    $('#filterMatrixPopover').classList.toggle('hidden');
  };
}

$('#librarySearch').oninput = (e) => {
  state.search = e.target.value.trim().toLowerCase();
  renderLibrary();
};

$('#platformFilter').onchange = (e) => {
  state.platform = e.target.value;
  renderLibrary();
};

$('#sortBy').onchange = (e) => {
  state.sort = e.target.value;
  renderLibrary();
};

$$('#newProviderPills .pill').forEach((pill) => {
  pill.onclick = () => {
    state.newProvider = pill.dataset.provider;
    $$('#newProviderPills .pill').forEach((p) => p.classList.toggle('active', p === pill));
    loadNewlyAdded();
  };
});

$$('#newMediaRocker .media-rocker-btn').forEach((btn) => {
  btn.onclick = () => {
    const t = btn.dataset.mtype;
    state.newMediaType = state.newMediaType === t ? 'both' : t;
    $$('#newMediaRocker .media-rocker-btn').forEach((b) =>
      b.classList.toggle('active', state.newMediaType === b.dataset.mtype)
    );
    loadNewlyAdded();
  };
});
$('#newWindow').onchange = (e) => {
  state.newWindow = Number(e.target.value);
  loadNewlyAdded();
};
$('#newMinRating').onchange = (e) => {
  state.newMinRating = Number(e.target.value);
  loadNewlyAdded();
};

$('#globalSearchBtn').onclick = () => {
  if (state.searchMode === 'people') runPeopleSearch();
  else runGlobalSearch();
};
$('#globalSearchInput').onkeydown = (e) => {
  if (e.key === 'Enter') {
    if (state.searchMode === 'people') runPeopleSearch();
    else runGlobalSearch();
  }
};

$$('#searchModeTabs .seg-btn').forEach((btn) => {
  btn.onclick = () => {
    state.searchMode = btn.dataset.smode;
    $$('#searchModeTabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    const isExplore = state.searchMode === 'explore';
    const isPeople = state.searchMode === 'people';
    $('#searchInputSection').classList.toggle('hidden', isExplore);
    $('#exploreControls').classList.toggle('hidden', !isExplore);
    $('#searchPlatformBar').classList.toggle('hidden', isPeople || isExplore);
    $('#peopleResultsGrid').classList.add('hidden');
    $('#searchGroupPreferred').classList.add('hidden');
    $('#searchGroupOther').classList.add('hidden');
    if (isPeople) {
      $('#searchSubtitle').textContent = 'Search directors, actors, and showrunners to browse their timelines and star favorites.';
      $('#globalSearchInput').placeholder = 'Search e.g. Denis Villeneuve, Vince Gilligan, Cillian Murphy...';
      $('#globalSearchInput').focus();
    } else if (isExplore) {
      $('#searchSubtitle').textContent = 'Explore curated titles by studio, indie cinema, language, or country.';
      renderExploreChips();
    } else {
      $('#searchSubtitle').textContent = 'Search across all of TMDB to grow your personal library.';
      $('#globalSearchInput').placeholder = 'Search e.g. Severance, Shōgun, Sicario, Dark...';
      $('#globalSearchInput').focus();
    }
  };
});

$('#exploreType').onchange = runExploreSearch;

// Center profile dropdown toggle
$('#profilePillBtn').onclick = (e) => {
  e.stopPropagation();
  $('#profileMenu').classList.toggle('hidden');
};
document.addEventListener('click', () => {
  $('#profileMenu')?.classList.add('hidden');
  $('#filterMatrixPopover')?.classList.add('hidden');
  $('#dLangDropMenu')?.classList.add('hidden');
});

// Profile editing & Reset inside Settings
$$('#avatarModeTabs .seg-btn').forEach((btn) => {
  btn.onclick = () => {
    const mode = btn.dataset.amode;
    $$('#avatarModeTabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    $('#avatarPicker').classList.toggle('hidden', mode !== 'icons');
    $('#avatarEmojiPanel').classList.toggle('hidden', mode !== 'emoji');
    $('#avatarMonoPanel').classList.toggle('hidden', mode !== 'monogram');
    $('#avatarPhotoPanel').classList.toggle('hidden', mode !== 'photo');
    if (mode === 'monogram') {
      const active = state.settings.activeProfile;
      const custom = ($('#customMonoInput').value || '').trim().toUpperCase().slice(0, 2);
      active.avatar = custom ? `mono:${custom}` : 'monogram';
      active.avatarUrl = '';
      $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
    }
  };
});

$('#customEmojiInput').oninput = (e) => {
  const val = e.target.value.trim();
  if (!val) return;
  const active = state.settings.activeProfile;
  active.avatar = val;
  active.avatarUrl = '';
  $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
};

$('#customMonoInput').oninput = (e) => {
  const active = state.settings.activeProfile;
  const val = e.target.value.trim().toUpperCase().slice(0, 2);
  active.avatar = val ? `mono:${val}` : 'monogram';
  active.avatarUrl = '';
  $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
};

$('#uploadAvatarBtn').onclick = () => $('#uploadAvatarFile').click();
$('#uploadAvatarFile').onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await resizeImageToAvatarDataUrl(file);
    const active = state.settings.activeProfile;
    active.avatarUrl = dataUrl;
    $('#editProfileAvatarUrl').value = dataUrl;
    $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
    showToast('Photo cropped & scaled (128×128) — click Save Profile');
  } catch (err) {
    showToast(err.message);
  }
};

$('#editProfileAvatarUrl').oninput = (e) => {
  const active = state.settings.activeProfile;
  active.avatarUrl = e.target.value.trim();
  $('#editAvatarPreview').innerHTML = renderAvatarHtml(active, 26);
};

$$('#wizAvatarModeTabs .seg-btn').forEach((btn) => {
  btn.onclick = () => setWizAvatarMode(btn.dataset.amode);
});
if ($('#wizName')) {
  $('#wizName').addEventListener('input', () => {
    if (state.wizAvatar === 'monogram' || String(state.wizAvatar).startsWith('mono:')) refreshWizAvatarPreview();
  });
}
if ($('#wizCustomEmoji')) {
  $('#wizCustomEmoji').oninput = (e) => {
    const val = e.target.value.trim();
    if (!val) return;
    state.wizAvatar = val;
    $('#wizAvatarUrl').value = '';
    refreshWizAvatarPreview();
  };
}
if ($('#wizCustomMono')) {
  $('#wizCustomMono').oninput = (e) => {
    const val = e.target.value.trim().toUpperCase().slice(0, 2);
    state.wizAvatar = val ? `mono:${val}` : 'monogram';
    $('#wizAvatarUrl').value = '';
    refreshWizAvatarPreview();
  };
}
if ($('#wizUploadBtn')) {
  $('#wizUploadBtn').onclick = () => $('#wizUploadFile').click();
  $('#wizUploadFile').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      $('#wizAvatarUrl').value = dataUrl;
      state.wizAvatarMode = 'photo';
      refreshWizAvatarPreview();
      showToast('Photo cropped & ready (128×128)');
    } catch (err) {
      showToast(err.message);
    }
  };
}

$('#saveProfileBtn').onclick = async () => {
  const active = state.settings.activeProfile;
  const name = $('#editProfileName').value.trim() || 'Viewer';
  const avatarUrl = $('#editProfileAvatarUrl').value.trim();
  await api('/api/profiles', {
    method: 'POST',
    body: JSON.stringify({ id: active.id, name, avatar: active.avatar || 'prism', avatarUrl }),
  });
  await loadSettings();
  showToast('Profile saved');
};

$('#newProfileBtn').onclick = async () => {
  const name = prompt('New profile name (e.g. Guest, Partner):');
  if (!name || !name.trim()) return;
  await api('/api/profiles', {
    method: 'POST',
    body: JSON.stringify({ name: name.trim(), avatar: '🍿', theme: state.settings.theme }),
  });
  await loadSettings();
  await loadWatchlist();
  showToast(`Created & switched to "${name.trim()}"`);
};

$('#deleteProfileBtn').onclick = async () => {
  const active = state.settings.activeProfile;
  if (!confirm(`Delete profile "${active.name}"?`)) return;
  await api(`/api/profiles/${encodeURIComponent(active.id)}`, { method: 'DELETE' });
  await loadSettings();
  await loadWatchlist();
  showToast('Profile deleted');
};

// Backup Import (Merge or Replace — auto-snapshots local DB & preserves API keys)
let pendingImportMode = 'merge';
if ($('#importBackupMergeBtn')) {
  $('#importBackupMergeBtn').onclick = () => {
    pendingImportMode = 'merge';
    $('#importBackupFile').value = '';
    $('#importBackupFile').click();
  };
}
if ($('#importBackupReplaceBtn')) {
  $('#importBackupReplaceBtn').onclick = () => {
    pendingImportMode = 'replace';
    $('#importBackupFile').value = '';
    $('#importBackupFile').click();
  };
}
if ($('#importBackupFile')) {
  $('#importBackupFile').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const bundle = JSON.parse(text);
      if (pendingImportMode === 'replace') {
        if (!confirm('Replace your current library & profiles with this backup? (A safety snapshot will be saved first, and your API keys will be kept.)')) return;
      }
      const res = await api('/api/backup/import', {
        method: 'POST',
        body: JSON.stringify({ mode: pendingImportMode, bundle }),
      });
      await loadSettings();
      await loadWatchlist();
      showToast(`Backup restored (${res.mode}) — ${res.importedTitles} titles across ${res.profilesTouched} profile(s)`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
    }
  };
}

$('#rerunWizardBtn').onclick = () => {
  closeSettings();
  openInitWizard();
};

$('#resetProfileBtn').onclick = async () => {
  if (!confirm('Clear all titles in this profile and re-run setup? (Your API keys will be kept.)')) return;
  await api('/api/reset', { method: 'POST', body: JSON.stringify({ clearWatchlist: true, clearKeys: false }) });
  closeSettings();
  await loadSettings();
  await loadWatchlist();
  showToast('Library reset');
};

// 4-Step Init Wizard navigation
$('#wizSkipBtn').onclick = async () => {
  await api('/api/settings', { method: 'POST', body: JSON.stringify({ initialized: true }) });
  closeInitWizard();
};
$('#wizBackBtn').onclick = () => {
  state.wizStep = Math.max(1, state.wizStep - 1);
  updateWizardStep();
};
$$('#wizMcpMode .seg-btn').forEach((btn) => {
  btn.onclick = () => {
    wizMcpMode = btn.dataset.mcpMode === 'json' ? 'json' : 'prompt';
    $$('#wizMcpMode .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    refreshWizMcpCard();
  };
});
$('#wizCopyMcpBtn').onclick = async () => {
  try {
    const text = await loadMcpSnippet();
    await navigator.clipboard.writeText(text);
    flashCopied($('#wizCopyMcpBtn'));
  } catch {
    showToast('Copy failed — select the text manually');
  }
};
if ($('#wizChangePathBtn')) {
  $('#wizChangePathBtn').onclick = () => {
    $('#wizPathRow').classList.add('hidden');
    $('#wizInstallDir').classList.remove('hidden');
    $('#wizInstallDir').focus();
    $('#wizInstallDir').select();
  };
}
if ($('#wizInstallDir')) {
  $('#wizInstallDir').addEventListener('input', refreshWizMcpCard);
  $('#wizInstallDir').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.currentTarget.blur();
  });
  $('#wizInstallDir').addEventListener('blur', () => {
    $('#wizInstallDir').classList.add('hidden');
    $('#wizPathRow').classList.remove('hidden');
    refreshWizMcpCard();
  });
}
async function testWizardKeys() {
  const status = $('#wizKeyStatus');
  if (status) {
    status.className = 'key-status';
    status.textContent = 'Checking TMDB and OMDb…';
  }
  const tmdbToken = $('#wizTmdbToken').value.trim();
  const omdbKey = $('#wizOmdbKey').value.trim();
  const result = await api('/api/keys/test', {
    method: 'POST',
    body: JSON.stringify({ tmdbToken, omdbKey }),
  });
  const parts = [];
  if (result.tmdb?.ok) parts.push('TMDB key works');
  else parts.push(result.tmdb?.error || 'TMDB key failed');
  if (result.omdb?.skipped) parts.push('OMDb left blank');
  else if (result.omdb?.ok) parts.push('OMDb key works');
  else parts.push(result.omdb?.error || 'OMDb key failed');
  const ok = Boolean(result.tmdb?.ok) && (result.omdb?.skipped || result.omdb?.ok);
  if (status) {
    status.className = `key-status ${ok ? '' : 'warn'}`;
    status.textContent = parts.join(' · ');
  }
  if (ok && (tmdbToken || omdbKey)) {
    await api('/api/settings', {
      method: 'POST',
      body: JSON.stringify({
        ...(tmdbToken ? { tmdbToken } : {}),
        ...(omdbKey ? { omdbKey } : {}),
      }),
    });
  }
  return ok;
}

if ($('#wizTestKeysBtn')) {
  $('#wizTestKeysBtn').onclick = async () => {
    const btn = $('#wizTestKeysBtn');
    btn.disabled = true;
    try {
      await testWizardKeys();
    } catch (err) {
      const status = $('#wizKeyStatus');
      if (status) {
        status.className = 'key-status warn';
        status.textContent = err.message;
      }
    } finally {
      btn.disabled = false;
    }
  };
}

$('#wizNextBtn').onclick = async () => {
  if (state.wizStep === 2) {
    const btn = $('#wizNextBtn');
    btn.disabled = true;
    try {
      const ok = await testWizardKeys();
      if (!ok) return;
    } catch (err) {
      const status = $('#wizKeyStatus');
      if (status) {
        status.className = 'key-status warn';
        status.textContent = err.message;
      }
      return;
    } finally {
      btn.disabled = false;
    }
  }
  if (state.wizStep < 4) {
    state.wizStep++;
    updateWizardStep();
    return;
  }
  const btn = $('#wizNextBtn');
  btn.textContent = 'Launching...';
  btn.disabled = true;
  try {
    const anchors = $('#wizAnchors')
      .value.split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    await api('/api/onboarding/complete', {
      method: 'POST',
      body: JSON.stringify({
        name: $('#wizName').value.trim(),
        avatar: state.wizAvatar,
        avatarUrl: $('#wizAvatarUrl').value.trim(),
        theme: state.wizTheme,
        preferredServices: [...state.wizServices],
        tmdbToken: $('#wizTmdbToken').value.trim(),
        omdbKey: $('#wizOmdbKey').value.trim(),
        bans: [...state.wizBans],
        anchors,
        writeTaste: true,
      }),
    });
    let shortcutNote = '';
    if ($('#wizDesktopShortcut')?.checked) {
      try {
        const shortcut = await api('/api/launcher/desktop', { method: 'POST', body: '{}' });
        shortcutNote = shortcut?.name ? ` ${shortcut.name} is on your Desktop.` : '';
      } catch (err) {
        shortcutNote = ' Desktop shortcut could not be added.';
      }
    }
    closeInitWizard();
    await loadSettings();
    await loadWatchlist();
    if (!state.items.length && state.settings.hasTmdb) {
      await api('/api/feed/scout', { method: 'POST', body: JSON.stringify({ mode: 'mix', count: 8 }) });
      await loadWatchlist();
    }
    showToast(`Welcome to TrillFlix!${shortcutNote}`);
  } catch (err) {
    showToast(`Setup error: ${err.message}`);
  } finally {
    btn.textContent = 'Launch TrillFlix →';
    btn.disabled = false;
  }
};

$('#checkSeasonsBtn').onclick = async () => {
  const btn = $('#checkSeasonsBtn');
  btn.textContent = 'Checking TMDB...';
  try {
    const res = await api('/api/check-seasons', { method: 'POST' });
    state.items = res.items || state.items;
    renderReturningStrip();
    renderLibrary();
    showToast(`Checked ${res.checked} returning shows against TMDB`);
  } catch (err) {
    showToast(`Check failed: ${err.message}`);
  } finally {
    btn.textContent = '↻ Check TMDB for Updates';
  }
};

// Monochrome SVGs for Mix Footer (Power button center + 4 customizable flanking categories)
const SCOUT_ICONS = {
  power: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>',
  pillar: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-8h6v8"/></svg>',
  globe: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  moon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  compass: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/></svg>',
  film: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="4" x2="7" y2="20"/><line x1="17" y1="4" x2="17" y2="20"/></svg>',
  spark: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/></svg>',
  bolt: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/></svg>',
  flame: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2c2 4 6 6.5 6 11a6 6 0 1 1-12 0c0-2.5 1.3-4.6 3-6.2 0 2 1 3.2 2.2 3.2-.4-2.5-.2-5.3.8-8z"/></svg>',
};

function renderScoutFooter() {
  const wrap = $('#feedFooterActions');
  if (!wrap) return;
  const presets = (state.settings.scoutPresets || []).slice(0, 4);
  const topLeft = presets[0];
  const topRight = presets[1];
  const bottomRow = presets.slice(2, 4);

  const makePresetBtn = (p) =>
    p
      ? `<button type="button" class="mix-btn" data-scout-id="${escapeHtml(p.id)}" data-scout-mode="${escapeHtml(p.mode || p.id)}">
          ${SCOUT_ICONS[p.icon] || SCOUT_ICONS.spark}
          <span>${escapeHtml(p.label)}</span>
        </button>`
      : '';

  wrap.innerHTML = `
    <div class="mix-row">
      ${makePresetBtn(topLeft)}
      <button type="button" class="mix-btn is-power" data-scout-mode="mix">
        ${SCOUT_ICONS.power}
        <span>Pull Fresh Mix</span>
      </button>
      ${makePresetBtn(topRight)}
    </div>
    ${bottomRow.length ? `<div class="mix-row">${bottomRow.map(makePresetBtn).join('')}</div>` : ''}
  `;

  wrap.querySelectorAll('[data-scout-mode]').forEach((btn) => {
    btn.onclick = async () => {
      const mode = btn.dataset.scoutMode;
      const preset = presets.find((p) => p.id === btn.dataset.scoutId);
      const labelEl = btn.querySelector('span');
      const origLabel = labelEl ? labelEl.textContent : btn.textContent;
      const region = state.settings.watchRegion || 'US';
      if (labelEl) labelEl.textContent = 'Scouting...';
      btn.disabled = true;
      try {
        const payload = { mode, count: 6 };
        if (preset?.withGenres) payload.withGenres = preset.withGenres;
        if (preset?.originCountry) payload.originCountry = preset.originCountry;
        if (preset?.category) payload.category = preset.category;
        const res = await api('/api/feed/scout', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        state.feedShuffled = false;
        state.feedCategory = null;
        await loadWatchlist();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(
          res.addedCount
            ? `Added ${res.addedCount} fresh picks (${region}) to For You!`
            : 'No new unseen titles matched that batch—try another mix!'
        );
      } catch (err) {
        showToast(`Scout failed: ${err.message}`);
      } finally {
        if (labelEl) labelEl.textContent = origLabel;
        btn.disabled = false;
      }
    };
  });
}

$('#drawerClose').onclick = closeDrawer;
$('#drawerBackdrop').onclick = closeDrawer;

// Sticky stealth topbar compact state on scroll
window.addEventListener(
  'scroll',
  () => {
    const shell = $('#topbarShell');
    if (shell) shell.classList.toggle('is-scrolled', window.scrollY > 36);
  },
  { passive: true }
);

// Low-profile jump-to-top / jump-to-bottom arrows on right swimlane
if ($('#jumpTopBtn')) {
  $('#jumpTopBtn').onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
}
if ($('#jumpBottomBtn')) {
  $('#jumpBottomBtn').onclick = () => {
    const footer = $('#feedFooter');
    if (footer) footer.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };
}

// Keyboard navigation: Up/Down focuses feed cards, Right opens drawer, Left/Esc closes drawer
document.onkeydown = (e) => {
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

  const drawerOpen = !$('#detailDrawer').classList.contains('hidden');

  if (e.key === 'Escape') {
    if (!$('#handoffModal').classList.contains('hidden')) {
      closeHandoffModal();
      return;
    }
    if (!$('#trailerModal').classList.contains('hidden')) {
      closeTrailerModal();
      return;
    }
    if (!$('#settingsModal').classList.contains('hidden')) {
      closeSettings();
      return;
    }
    closeDrawer();
    return;
  }

  if (e.key === 'ArrowLeft' && drawerOpen) {
    e.preventDefault();
    closeDrawer();
    return;
  }

  if (state.view !== 'feed') return;

  if (e.key === 'ArrowRight' && !drawerOpen && state.focusedFeedKey) {
    e.preventDefault();
    openDrawer(state.focusedFeedKey);
    return;
  }

  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !drawerOpen) {
    const cards = $$('#feedStream .feed-card');
    if (!cards.length) return;
    e.preventDefault();
    const curIdx = cards.findIndex((c) => c.dataset.key === state.focusedFeedKey);
    const nextIdx =
      e.key === 'ArrowDown'
        ? Math.min(cards.length - 1, curIdx < 0 ? 0 : curIdx + 1)
        : Math.max(0, curIdx <= 0 ? 0 : curIdx - 1);
    const targetCard = cards[nextIdx];
    if (targetCard) {
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const item = state.items.find((i) => i.key === targetCard.dataset.key);
      if (item) updateSwimlaneForItem(item);
    }
  }
};

// Settings, Handoff & Trailer modal wiring
$('#closeHandoffBtn').onclick = closeHandoffModal;
$('#handoffBackdrop').onclick = closeHandoffModal;
$('#closeTrailerModalBtn').onclick = closeTrailerModal;
$('#trailerBackdrop').onclick = closeTrailerModal;
$('#openSettingsBtn').onclick = openSettings;
$('#closeSettingsBtn').onclick = closeSettings;
$('#settingsBackdrop').onclick = closeSettings;

$$('.settings-nav-item').forEach((btn) => {
  btn.onclick = () => {
    $$('.settings-nav-item').forEach((b) => b.classList.toggle('active', b === btn));
    const sec = document.getElementById(btn.dataset.sec);
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
});

// Scroll-spy: auto-highlight left Settings nav item as user scrolls right pane
const settingsScrollEl = $('#settingsScroll');
if (settingsScrollEl) {
  settingsScrollEl.addEventListener(
    'scroll',
    () => {
      const sections = $$('#settingsScroll .settings-section');
      const scrollTop = settingsScrollEl.scrollTop;
      const nearBottom =
        settingsScrollEl.scrollTop + settingsScrollEl.clientHeight >= settingsScrollEl.scrollHeight - 24;
      let activeId = sections[0]?.id;
      if (nearBottom && sections.length) {
        activeId = sections[sections.length - 1].id;
      } else {
        for (const sec of sections) {
          if (sec.offsetTop - 90 <= scrollTop) {
            activeId = sec.id;
          }
        }
      }
      if (activeId) {
        $$('.settings-nav-item').forEach((b) => b.classList.toggle('active', b.dataset.sec === activeId));
      }
    },
    { passive: true }
  );
}

const saveKeys = async () => {
  const tmdbToken = $('#inputTmdbToken').value.trim();
  const omdbKey = $('#inputOmdbKey').value.trim();
  if (!tmdbToken && !omdbKey) return showToast('Enter a key to save');
  const updated = await api('/api/settings', {
    method: 'POST',
    body: JSON.stringify({ tmdbToken, omdbKey }),
  });
  state.settings = updated;
  $('#inputTmdbToken').value = '';
  $('#inputOmdbKey').value = '';
  renderSettingsUI();
  const missing = !updated.hasTmdb || !updated.hasOmdb;
  $('#gearNotifDot')?.classList.toggle('hidden', !missing);
  $('#keysNavDot')?.classList.toggle('hidden', !missing);
  showToast('API keys saved locally!');
};
$('#saveKeysBtn').onclick = saveKeys;
$('#saveOmdbBtn').onclick = saveKeys;

$('#copySkillBtn').onclick = async () => {
  try {
    await navigator.clipboard.writeText(skillCardText());
    showToast('Copied Agent Skill Card!');
  } catch {
    showToast('Copy failed — select text manually');
  }
};
$('#copyMcpBtn').onclick = async () => {
  try {
    const text = await loadMcpSnippet();
    await navigator.clipboard.writeText(text);
    showToast('Copied TrillFlix MCP config');
  } catch {
    showToast('Copy failed — select text manually');
  }
};

applyBrandIcon(localStorage.getItem('trillflix_brand_icon') === 'popcorn' ? 'popcorn' : 'slushee');
loadSettings();
loadWatchlist();
