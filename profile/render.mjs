import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const DATA_PATH = path.join(ROOT, 'profile', 'data', 'github.json');
const CARDS_DIR = path.join(ROOT, 'profile', 'cards');
const README_PATH = path.join(ROOT, 'README.md');

const FONT_400_PATH = path.join(
  ROOT,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
  'jetbrains-mono-latin-400-normal.woff2',
);
const FONT_700_PATH = path.join(
  ROOT,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
  'jetbrains-mono-latin-700-normal.woff2',
);

const LOOP_SEC = 12;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function seededRng(seedStr) {
  const hash = crypto.createHash('sha256').update(seedStr).digest();
  let state = hash.readUInt32BE(0) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 100000) / 100000;
  };
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatNumber(n) {
  return Number(n).toLocaleString('en-US');
}

function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function formatMonthDay(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function pct(n) {
  return `${Number(n.toFixed(2))}%`;
}

// ---------------------------------------------------------------------------
// Font subsetting with caching
// ---------------------------------------------------------------------------

const fontBuffers = {
  400: await readFile(FONT_400_PATH),
  700: await readFile(FONT_700_PATH),
};
const fontCache = new Map();

async function getEmbeddedFontCss(text, weights = [400, 700]) {
  const uniqueChars = Array.from(new Set((' ' + text).split(''))).sort().join('');
  const rules = [];
  for (const w of weights) {
    const key = `${w}:${uniqueChars}`;
    let b64 = fontCache.get(key);
    if (!b64) {
      const subset = await subsetFont(fontBuffers[w], uniqueChars, { targetFormat: 'woff2' });
      b64 = Buffer.from(subset).toString('base64');
      fontCache.set(key, b64);
    }
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${w};src:url('data:font/woff2;base64,${b64}') format('woff2');}`,
    );
  }
  return rules.join('\n');
}

// ---------------------------------------------------------------------------
// Icons (simple-icons + crisp 24x24 fallback line icons)
// ---------------------------------------------------------------------------

const ICON_KEY_OVERRIDES = {
  'spring boot': 'siSpringboot',
  mysql: 'siMysql',
  supabase: 'siSupabase',
  tidb: 'siTidb',
  cloudflare: 'siCloudflare',
  render: 'siRender',
  html: 'siHtml5',
  html5: 'siHtml5',
  docker: 'siDocker',
  github: 'siGithub',
  vercel: 'siVercel',
  react: 'siReact',
  javascript: 'siJavascript',
  typescript: 'siTypescript',
  python: 'siPython',
  nodejs: 'siNodedotjs',
  'node.js': 'siNodedotjs',
  postgresql: 'siPostgresql',
  mongodb: 'siMongodb',
  redis: 'siRedis',
  git: 'siGit',
  linux: 'siLinux',
  tailwindcss: 'siTailwindcss',
  nextjs: 'siNextdotjs',
  'next.js': 'siNextdotjs',
  instagram: 'siInstagram',
  facebook: 'siFacebook',
};

const CUSTOM_LINE_ICONS = {
  // Simple line icon: steaming coffee cup for Java
  java: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 10h10v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-5z"/>
      <path d="M15 11h2a2.5 2.5 0 0 1 0 5h-2"/>
      <path d="M4 21h14"/>
      <path d="M8.5 7c0-1.2 1-1.6 1-2.8"/>
      <path d="M12 7c0-1.2 1-1.6 1-2.8"/>
    </g>
  `,
  // Simple line icon: envelope for Email
  email: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.5"/>
      <path d="M4 7l8 6 8-6"/>
    </g>
  `,
  // Generic fallback line icon: code brackets
  fallback: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M8 7l-5 5 5 5"/>
      <path d="M16 7l5 5-5 5"/>
      <path d="M14 5l-4 14"/>
    </g>
  `,
};

function renderIcon(name, color, x, y, size) {
  const norm = String(name).trim().toLowerCase();
  if (CUSTOM_LINE_ICONS[norm]) {
    const scale = size / 24;
    return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)})">${CUSTOM_LINE_ICONS[norm](color)}</g>`;
  }

  let key = ICON_KEY_OVERRIDES[norm];
  if (!key) {
    const cleaned = norm.replace(/[^a-z0-9]/g, '');
    key = 'si' + cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }

  const icon = simpleIcons[key];
  const scale = size / 24;
  if (icon && icon.path) {
    return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)})">${CUSTOM_LINE_ICONS.fallback(color)}</g>`;
}

// ---------------------------------------------------------------------------
// 5x7 Pixel Font for Header Name
// ---------------------------------------------------------------------------

const PIXEL_FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function buildPixelNameBitmap(text) {
  const upper = String(text).toUpperCase();
  const rows = Array.from({ length: 7 }, () => []);
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = PIXEL_FONT_5X7[ch] ?? PIXEL_FONT_5X7[' '];
    for (let r = 0; r < 7; r++) {
      for (const bit of glyph[r]) {
        rows[r].push(bit === '1');
      }
      if (i < upper.length - 1) {
        rows[r].push(false); // 1-col spacing between characters
      }
    }
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Photo -> 40x40 portrait grid with background flood-fill detection
// ---------------------------------------------------------------------------

async function extractPortraitGrid(photoConfig) {
  const size = 40;
  const photoPath = path.resolve(ROOT, photoConfig.path);
  if (!existsSync(photoPath)) {
    // Fallback deterministic grid if photo is missing
    return Array.from({ length: size }, () => Array(size).fill(0));
  }

  const image = sharp(photoPath).rotate();
  const meta = await image.metadata();
  const crop = photoConfig.crop ?? { left: 0.14, top: 0.1, width: 0.72, height: 0.72 };
  const extractRegion = {
    left: Math.max(0, Math.round((meta.width ?? 500) * crop.left)),
    top: Math.max(0, Math.round((meta.height ?? 500) * crop.top)),
    width: Math.max(40, Math.round((meta.width ?? 500) * crop.width)),
    height: Math.max(40, Math.round((meta.height ?? 500) * crop.height)),
  };
  if (extractRegion.left + extractRegion.width > (meta.width ?? 0)) {
    extractRegion.width = Math.max(1, (meta.width ?? 0) - extractRegion.left);
  }
  if (extractRegion.top + extractRegion.height > (meta.height ?? 0)) {
    extractRegion.height = Math.max(1, (meta.height ?? 0) - extractRegion.top);
  }

  const { data } = await image
    .extract(extractRegion)
    .resize(size, size, { fit: 'cover' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 3;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      row.push({ r, g, b, lum });
    }
    pixels.push(row);
  }

  // Estimate plain background color from bright upper border pixels
  const borderSamples = [];
  for (let x = 0; x < size; x++) {
    if (pixels[0][x].lum > 140) borderSamples.push(pixels[0][x]);
  }
  for (let y = 0; y < Math.floor(size * 0.55); y++) {
    if (pixels[y][0].lum > 140) borderSamples.push(pixels[y][0]);
    if (pixels[y][size - 1].lum > 140) borderSamples.push(pixels[y][size - 1]);
  }

  const isBg = Array.from({ length: size }, () => Array(size).fill(false));

  if (borderSamples.length > 0) {
    const avgR = borderSamples.reduce((s, p) => s + p.r, 0) / borderSamples.length;
    const avgG = borderSamples.reduce((s, p) => s + p.g, 0) / borderSamples.length;
    const avgB = borderSamples.reduce((s, p) => s + p.b, 0) / borderSamples.length;

    const colorDist = (p, q) => Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b);
    const isWallLike = (p) => {
      const distToWall = Math.hypot(p.r - avgR, p.g - avgG, p.b - avgB);
      const isBrightNeutral = p.lum > 185 && Math.max(p.r, p.g, p.b) - Math.min(p.r, p.g, p.b) < 42;
      // Avoid eating warm skin (skin has higher r-g gap and lower g/b than beige/yellow wall)
      const skinScore = (p.r - p.g) - (p.g - p.b) * 0.5;
      if (skinScore > 26 && p.lum < 210) return false;
      return (distToWall < 62 && p.lum > 132) || isBrightNeutral;
    };

    const queue = [];
    const enqueue = (x, y) => {
      if (x < 0 || x >= size || y < 0 || y >= size || isBg[y][x]) return;
      if (isWallLike(pixels[y][x])) {
        isBg[y][x] = true;
        queue.push([x, y]);
      }
    };

    for (let x = 0; x < size; x++) enqueue(x, 0);
    for (let y = 0; y < Math.floor(size * 0.72); y++) {
      enqueue(0, y);
      enqueue(size - 1, y);
    }

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let head = 0;
    while (head < queue.length) {
      const [cx, cy] = queue[head++];
      const cur = pixels[cy][cx];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size || isBg[ny][nx]) continue;
        const nxt = pixels[ny][nx];
        if (isWallLike(nxt) && colorDist(cur, nxt) < 55) {
          isBg[ny][nx] = true;
          queue.push([nx, ny]);
        }
      }
    }
  }

  // Compute percentile contrast stretch on foreground pixels
  const fgLums = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isBg[y][x]) fgLums.push(pixels[y][x].lum);
    }
  }
  fgLums.sort((a, b) => a - b);
  const lo = fgLums[Math.floor(fgLums.length * 0.03)] ?? 20;
  const hi = fgLums[Math.floor(fgLums.length * 0.97)] ?? 230;
  const span = Math.max(1, hi - lo);

  // Return 0 for plain background, or 1..7 (1 = darkest pixel, 7 = brightest pixel)
  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      if (isBg[y][x]) {
        row.push(0);
      } else {
        const norm = Math.max(0, Math.min(1, (pixels[y][x].lum - lo) / span));
        const level = Math.min(7, Math.max(1, Math.floor(norm * 6.999) + 1));
        row.push(level);
      }
    }
    grid.push(row);
  }
  return grid;
}

// ---------------------------------------------------------------------------
// Sample Data Generator (used ONLY when profile/data/github.json is absent)
// ---------------------------------------------------------------------------

function buildSampleGitHubData(username) {
  const rng = seededRng(`sample-github-data:${username}`);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  // Start on the Sunday 52 weeks before the current week
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());

  const weeks = [];
  let totalContributions = 0;
  const cursor = new Date(start);

  // Create a clear, realistic 18-day streak around week 34 and a 5-day current streak
  const streakStartIdx = 34 * 7 + 1;
  const streakEndIdx = streakStartIdx + 17;

  let dayIndex = 0;
  const allDays = [];
  while (cursor <= today) {
    const iso = cursor.toISOString().slice(0, 10);
    const weekday = cursor.getUTCDay();
    allDays.push({ iso, weekday, dayIndex });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    dayIndex++;
  }

  const totalDays = allDays.length;
  let currentWeek = [];
  for (const d of allDays) {
    let count = 0;
    const isLongestWindow = d.dayIndex >= streakStartIdx && d.dayIndex <= streakEndIdx;
    const isRecentWindow = d.dayIndex >= totalDays - 5;
    if (isLongestWindow) {
      count = 3 + Math.floor(rng() * 8);
    } else if (isRecentWindow) {
      count = 2 + Math.floor(rng() * 5);
    } else {
      const r = rng();
      const weekdayBoost = d.weekday === 0 || d.weekday === 6 ? 0.65 : 1.0;
      if (r < 0.44 * weekdayBoost) {
        count = 1 + Math.floor(rng() * 9);
      }
    }

    let level = 'NONE';
    if (count >= 9) level = 'FOURTH_QUARTILE';
    else if (count >= 6) level = 'THIRD_QUARTILE';
    else if (count >= 3) level = 'SECOND_QUARTILE';
    else if (count >= 1) level = 'FIRST_QUARTILE';

    totalContributions += count;
    currentWeek.push({
      date: d.iso,
      contributionCount: count,
      contributionLevel: level,
      weekday: d.weekday,
    });

    if (d.weekday === 6) {
      weeks.push({ contributionDays: currentWeek });
      currentWeek = [];
    }
  }
  if (currentWeek.length > 0) {
    weeks.push({ contributionDays: currentWeek });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 428,
      prs: 24,
      issues: 17,
      stars: 19,
      repos: 14,
      followers: 12,
    },
    calendar: {
      totalContributions,
      weeks,
    },
    languages: [
      { name: 'Java', size: 440000, color: '#b07219' },
      { name: 'JavaScript', size: 280000, color: '#f1e05a' },
      { name: 'HTML', size: 130000, color: '#e34c26' },
      { name: 'CSS', size: 90000, color: '#563d7c' },
      { name: 'SQL', size: 60000, color: '#e38c00' },
    ],
  };
}

async function loadGitHubData(username) {
  if (existsSync(DATA_PATH)) {
    const raw = JSON.parse(await readFile(DATA_PATH, 'utf8'));
    return { ...raw, isSample: false };
  }
  return buildSampleGitHubData(username);
}

// ---------------------------------------------------------------------------
// Streak calculation
// ---------------------------------------------------------------------------

function computeStreaks(weeks) {
  const days = (weeks ?? []).flatMap((w) => w.contributionDays ?? []);
  if (days.length === 0) {
    return {
      days: [],
      firstDate: '',
      lastDate: '',
      longest: { count: 0, start: '', end: '', dates: new Set() },
      current: { count: 0, start: '', end: '' },
    };
  }

  let longestCount = 0;
  let longestStart = '';
  let longestEnd = '';
  let longestDates = [];

  let runCount = 0;
  let runStart = '';
  let runDates = [];

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runCount === 0) runStart = day.date;
      runCount++;
      runDates.push(day.date);
      if (runCount >= longestCount) {
        longestCount = runCount;
        longestStart = runStart;
        longestEnd = day.date;
        longestDates = [...runDates];
      }
    } else {
      runCount = 0;
      runStart = '';
      runDates = [];
    }
  }

  // Current streak: allow today (last entry) to be 0 if yesterday had contributions
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx--;
  }
  let currentCount = 0;
  let currentStart = '';
  let currentEnd = '';
  while (idx >= 0 && days[idx].contributionCount > 0) {
    if (currentCount === 0) currentEnd = days[idx].date;
    currentStart = days[idx].date;
    currentCount++;
    idx--;
  }

  return {
    days,
    firstDate: days[0].date,
    lastDate: days[days.length - 1].date,
    longest: {
      count: longestCount,
      start: longestStart,
      end: longestEnd,
      dates: new Set(longestDates),
      orderedDates: longestDates,
    },
    current: {
      count: currentCount,
      start: currentStart,
      end: currentEnd,
    },
  };
}

// ---------------------------------------------------------------------------
// SVG Wrapper Helper
// ---------------------------------------------------------------------------

async function wrapSvg({ width, height, title, textUsed, css, body, theme }) {
  const fontCss = await getEmbeddedFontCss(textUsed, [400, 700]);
  const baseCss = `
    ${fontCss}
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; }
    }
  `;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style><![CDATA[
${baseCss}
${css}
  ]]></style>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="14" ry="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function renderSampleBadge(x, y, theme) {
  return `
    <g transform="translate(${x} ${y})">
      <rect x="0" y="0" width="96" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="8" y="8" width="6" height="6" rx="1.5" fill="${theme.squares[3]}"/>
      <text x="20" y="15" font-size="10.5" font-weight="400" fill="${theme.secondary}">Sample data</text>
    </g>
  `;
}

// ---------------------------------------------------------------------------
// 1. HEADER CARD (1280 x 420)
// ---------------------------------------------------------------------------

async function renderHeaderCard(config, portraitGrid, mode) {
  const W = 1280;
  const H = 420;
  const theme = config.colors[mode];

  // 7 shades of the accent for the 40x40 portrait, flipped between light & dark mode
  // Portrait grid stores 1 = darkest pixel .. 7 = brightest pixel, 0 = plain background
  const lightShades = ['#73070B', '#9A0B10', '#C40F15', '#E1141A', '#EC5D57', '#F29A90', '#F7C6BF'];
  const darkShades = ['#3B0A0D', '#5A0D12', '#821016', '#B31319', '#E1141A', '#FF5A5E', '#FFA8A4'];
  const portraitPalette = mode === 'light' ? lightShades : darkShades;

  // Left: 40x40 portrait at x=32, y=30 (360x360)
  const pX = 32;
  const pY = 30;
  const pPitch = 9;
  const pSize = 7.4;
  const pBuckets = 24;

  const portraitRects = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const shade = portraitGrid[y][x];
      const rx = (pX + x * pPitch).toFixed(1);
      const ry = (pY + y * pPitch).toFixed(1);
      if (shade === 0) {
        portraitRects.push(
          `<rect x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.8" fill="${theme.squares[0]}"/>`,
        );
      } else {
        const fill = portraitPalette[shade - 1];
        const bucket = Math.min(pBuckets - 1, Math.floor(((x + y) / 78) * pBuckets));
        portraitRects.push(
          `<rect class="p${bucket}" x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.8" fill="${fill}"/>`,
        );
      }
    }
  }

  // Right: 5x7 pixel font name on a grid of squares
  const bitmap = buildPixelNameBitmap(config.name);
  const nameCols = bitmap[0]?.length ?? 1;
  const padCols = 4;
  const padRows = 3;
  const totalCols = Math.max(41, nameCols + padCols * 2);
  const totalRows = 7 + padRows * 2; // 13 rows
  const colOffset = Math.floor((totalCols - nameCols) / 2);

  const areaX = 432;
  const areaW = 812;
  const areaY = 38;
  const gPitch = Math.min(18, Math.floor(areaW / totalCols));
  const gSize = gPitch - 3.6;
  const gridW = totalCols * gPitch - 3.6;
  const gridStartX = areaX + Math.floor((areaW - gridW) / 2);

  const rng = seededRng(`header-grid:${config.username}:${config.name}`);
  const gridRects = [];
  const nameColIndices = new Set();

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const bx = c - colOffset;
      const by = r - padRows;
      const isName = by >= 0 && by < 7 && bx >= 0 && bx < nameCols && bitmap[by][bx];
      const gx = (gridStartX + c * gPitch).toFixed(1);
      const gy = (areaY + r * gPitch).toFixed(1);

      // Random contribution graph starting level (0..3)
      const rv = rng();
      let initLevel = 0;
      if (rv > 0.86) initLevel = 3;
      else if (rv > 0.68) initLevel = 2;
      else if (rv > 0.46) initLevel = 1;

      if (isName) {
        nameColIndices.add(c);
        gridRects.push(
          `<rect class="nc${c}" x="${gx}" y="${gy}" width="${gSize.toFixed(1)}" height="${gSize.toFixed(1)}" rx="3" fill="${theme.squares[3]}"/>`,
        );
      } else if (initLevel > 0) {
        gridRects.push(
          `<rect class="bg${initLevel}" x="${gx}" y="${gy}" width="${gSize.toFixed(1)}" height="${gSize.toFixed(1)}" rx="3" fill="${theme.squares[0]}"/>`,
        );
      } else {
        gridRects.push(
          `<rect x="${gx}" y="${gy}" width="${gSize.toFixed(1)}" height="${gSize.toFixed(1)}" rx="3" fill="${theme.squares[0]}"/>`,
        );
      }
    }
  }

  // Build CSS keyframes for portrait wave, background graph dim, and name light-up + sweep
  const cssParts = [];

  for (let b = 0; b < pBuckets; b++) {
    const start = 2 + (b / pBuckets) * 16;
    const end = start + 4.5;
    cssParts.push(`
      .p${b} { animation: pPop${b} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes pPop${b} {
        0%, ${pct(start)} { opacity: 0; transform: scale(0.35); }
        ${pct(end)}, 89% { opacity: 1; transform: scale(1); }
        94%, 100% { opacity: 0; transform: scale(0.35); }
      }
    `);
  }

  // Non-name cells start as random contribution graph, dim down while name lights up, then reset
  for (let lvl = 1; lvl <= 3; lvl++) {
    const initColor = theme.squares[lvl];
    cssParts.push(`
      .bg${lvl} { animation: bgFade${lvl} ${LOOP_SEC}s ease-in-out infinite; }
      @keyframes bgFade${lvl} {
        0%, 6% { fill: ${initColor}; opacity: 0.9; }
        16%, 88% { fill: ${theme.squares[0]}; opacity: 1; }
        94%, 100% { fill: ${initColor}; opacity: 0.9; }
      }
    `);
  }

  // Name cells light up left-to-right, then a soft light sweeps across them
  const minNameCol = Math.min(...nameColIndices);
  const maxNameCol = Math.max(...nameColIndices);
  const colSpan = Math.max(1, maxNameCol - minNameCol);
  const sweepHighlight = mode === 'light' ? '#FF6B6E' : '#FFD4D1';

  for (const c of nameColIndices) {
    const norm = (c - minNameCol) / colSpan;
    const litStart = 7 + norm * 14;
    const litDone = litStart + 3;
    const sweepPre = 38 + norm * 16;
    const sweepPeak = sweepPre + 3;
    const sweepPost = sweepPeak + 4;
    cssParts.push(`
      .nc${c} { animation: nameCol${c} ${LOOP_SEC}s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes nameCol${c} {
        0%, ${pct(litStart)} { fill: ${theme.squares[1]}; transform: scale(0.85); }
        ${pct(litDone)}, ${pct(sweepPre)} { fill: ${theme.squares[3]}; transform: scale(1); }
        ${pct(sweepPeak)} { fill: ${sweepHighlight}; transform: scale(1.12); }
        ${pct(sweepPost)}, 88% { fill: ${theme.squares[3]}; transform: scale(1); }
        94%, 100% { fill: ${theme.squares[1]}; transform: scale(0.85); }
      }
    `);
  }

  // Role & location fade-in
  cssParts.push(`
    .metaFade { animation: metaIn ${LOOP_SEC}s ease-out infinite; }
    @keyframes metaIn {
      0%, 16% { opacity: 0; transform: translateY(6px); }
      24%, 89% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(6px); }
    }
  `);

  const metaY = areaY + totalRows * gPitch + 34;
  const handleText = `@${config.username}`;
  const textUsed = `${config.role}${config.location}${handleText}•`;

  const body = `
    <!-- Portrait frame -->
    <rect x="${pX - 8}" y="${pY - 8}" width="${40 * pPitch + 14}" height="${40 * pPitch + 14}" rx="10" fill="none" stroke="${theme.border}" stroke-width="1"/>
    <g>${portraitRects.join('')}</g>

    <!-- Name grid -->
    <g>${gridRects.join('')}</g>

    <!-- Role and location underneath -->
    <g class="metaFade">
      <rect x="${gridStartX}" y="${metaY - 15}" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="${gridStartX + 22}" y="${metaY - 3}" font-size="22" font-weight="700" fill="${theme.text}">${esc(config.role)}</text>

      <rect x="${gridStartX}" y="${metaY + 20}" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
      <text x="${gridStartX + 22}" y="${metaY + 30}" font-size="15" font-weight="400" fill="${theme.secondary}">${esc(config.location)}</text>
      <text x="${gridStartX + gridW}" y="${metaY + 30}" text-anchor="end" font-size="15" font-weight="400" fill="${theme.secondary}">${esc(handleText)}</text>

      <!-- Subtle square divider bar -->
      ${Array.from({ length: 16 }, (_, i) => {
        const sx = gridStartX + i * 14;
        const fill = i < 4 ? theme.squares[3] : i < 8 ? theme.squares[2] : i < 12 ? theme.squares[1] : theme.squares[0];
        return `<rect x="${sx}" y="${metaY + 52}" width="9" height="9" rx="2" fill="${fill}"/>`;
      }).join('')}
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.name} — ${config.role}, ${config.location}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 2. ABOUT CARD (1280 wide — git log --graph)
// ---------------------------------------------------------------------------

async function renderAboutCard(config, mode) {
  const W = 1280;
  const commits = config.about ?? [];
  const rowH = 52;
  const topY = 78;
  const H = topY + commits.length * rowH + 28;
  const theme = config.colors[mode];

  const lineX = 56;
  const firstNodeY = topY + 20;
  const lastNodeY = topY + (commits.length - 1) * rowH + 20;
  const lineLen = Math.max(1, lastNodeY - firstNodeY);

  const cssParts = [
    `
    .branchLine {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawBranch ${LOOP_SEC}s ease-out infinite;
    }
    @keyframes drawBranch {
      0%, 2% { stroke-dashoffset: ${lineLen}; }
      24%, 89% { stroke-dashoffset: 0; }
      94%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    `,
  ];

  const rowsSvg = [];
  let textUsed = '$ git log --graph --oneline (HEAD -> main) ';

  commits.forEach((item, i) => {
    const hash = shortHash(`${item.message}|${item.date}`);
    const cy = topY + i * rowH + 20;
    const isHead = i === 0;
    const start = 3 + i * 5.2;
    const end = start + 4.5;

    textUsed += hash + item.message + item.date;

    cssParts.push(`
      .cRow${i} { animation: cRowAnim${i} ${LOOP_SEC}s ease-out infinite; }
      @keyframes cRowAnim${i} {
        0%, ${pct(start)} { opacity: 0; transform: translateX(-10px); }
        ${pct(end)}, 89% { opacity: 1; transform: translateX(0); }
        94%, 100% { opacity: 0; transform: translateX(-10px); }
      }
      .cNode${i} { animation: cNodeAnim${i} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes cNodeAnim${i} {
        0%, ${pct(start)} { opacity: 0; transform: scale(0); }
        ${pct(end)}, 89% { opacity: 1; transform: scale(1); }
        94%, 100% { opacity: 0; transform: scale(0); }
      }
    `);

    const nodeFill = isHead ? theme.squares[3] : theme.squares[2];
    const headBadge = isHead
      ? `<text x="174" y="${cy + 5}" font-size="14.5" font-weight="700" fill="${theme.squares[3]}">(HEAD -&gt; main)</text>`
      : '';
    const msgX = isHead ? 326 : 174;

    rowsSvg.push(`
      <rect class="cNode${i}" x="${lineX - 7}" y="${cy - 7}" width="14" height="14" rx="3" fill="${nodeFill}" stroke="${theme.card}" stroke-width="2.5"/>
      <g class="cRow${i}">
        <text x="86" y="${cy + 5}" font-size="15" font-weight="700" fill="${theme.squares[3]}">${esc(hash)}</text>
        ${headBadge}
        <text x="${msgX}" y="${cy + 5}" font-size="16" font-weight="${isHead ? '700' : '400'}" fill="${theme.text}">${esc(item.message)}</text>
        <text x="${W - 36}" y="${cy + 5}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.secondary}">${esc(item.date)}</text>
      </g>
    `);
  });

  const body = `
    <!-- Header -->
    <rect x="36" y="26" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="58" y="37" font-size="14" font-weight="700" fill="${theme.secondary}">$ git log --graph --oneline</text>
    <line x1="36" y1="56" x2="${W - 36}" y2="56" stroke="${theme.border}" stroke-width="1"/>

    <!-- Branch line -->
    <line class="branchLine" x1="${lineX}" y1="${firstNodeY}" x2="${lineX}" y2="${lastNodeY}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round"/>

    <!-- Commits -->
    ${rowsSvg.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `About ${config.name} — git log`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 3. STACK CARD (1280 wide — 8 square tiles per row, flipping in one by one)
// ---------------------------------------------------------------------------

async function renderStackCard(config, mode) {
  const W = 1280;
  const items = config.stack ?? [];
  const cols = 8;
  const padX = 32;
  const gap = 16;
  const tileSize = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols); // 138px
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const topY = 72;
  const H = topY + rows * tileSize + (rows - 1) * gap + 30;
  const theme = config.colors[mode];

  const cssParts = [];
  const tilesSvg = [];
  const countLabel = `${items.length} tools`;
  let textUsed = `TECH STACK ${countLabel} `;

  items.forEach((name, i) => {
    textUsed += name;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tx = padX + col * (tileSize + gap);
    const ty = topY + row * (tileSize + gap);

    const start = 2 + (i / Math.max(1, items.length)) * 20;
    const end = start + 5;

    cssParts.push(`
      .tile${i} { animation: flipTile${i} ${LOOP_SEC}s cubic-bezier(0.22, 1, 0.36, 1) infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes flipTile${i} {
        0%, ${pct(start)} { opacity: 0; transform: scaleX(0); }
        ${pct(end)}, 89% { opacity: 1; transform: scaleX(1); }
        94%, 100% { opacity: 0; transform: scaleX(0); }
      }
    `);

    const iconSize = 40;
    const iconX = tx + Math.round((tileSize - iconSize) / 2);
    const iconY = ty + 30;
    const accentDot = theme.squares[2 + (i % 2)];

    tilesSvg.push(`
      <g class="tile${i}">
        <rect x="${tx}" y="${ty}" width="${tileSize}" height="${tileSize}" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
        <rect x="${tx + tileSize - 18}" y="${ty + 10}" width="8" height="8" rx="2" fill="${accentDot}"/>
        ${renderIcon(name, theme.text, iconX, iconY, iconSize)}
        <text x="${tx + tileSize / 2}" y="${ty + tileSize - 22}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.text}">${esc(name)}</text>
      </g>
    `);
  });

  const body = `
    <rect x="${padX}" y="26" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="${padX + 22}" y="37" font-size="14" font-weight="700" fill="${theme.secondary}">TECH STACK</text>
    <text x="${W - padX}" y="37" text-anchor="end" font-size="13" font-weight="400" fill="${theme.secondary}">${esc(countLabel)}</text>
    <line x1="${padX}" y1="54" x2="${W - padX}" y2="54" stroke="${theme.border}" stroke-width="1"/>
    ${tilesSvg.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `Tech Stack: ${items.join(', ')}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 4. STATS CARD (630 x 340 — half width, log-scale stacked block towers)
// ---------------------------------------------------------------------------

async function renderStatsCard(config, ghData, mode) {
  const W = 630;
  const H = 340;
  const theme = config.colors[mode];

  const metrics = [
    { label: 'Commits', value: ghData.stats?.commits ?? 0 },
    { label: 'PRs', value: ghData.stats?.prs ?? 0 },
    { label: 'Issues', value: ghData.stats?.issues ?? 0 },
    { label: 'Stars', value: ghData.stats?.stars ?? 0 },
    { label: 'Repos', value: ghData.stats?.repos ?? 0 },
  ];

  const maxBlocks = 10;
  const blockW = 68;
  const blockH = 14;
  const blockGap = 4;
  const baseY = 286;
  const colSpacing = 112;
  const startX = 57;

  const cssParts = [];
  const towersSvg = [];
  let textUsed = 'GITHUB STATS Sample data ';

  metrics.forEach((m, colIdx) => {
    const valStr = formatNumber(m.value);
    textUsed += m.label + valStr;

    const blocks =
      m.value <= 0 ? 1 : Math.min(maxBlocks, Math.max(1, Math.round(Math.log10(m.value + 1) * 3.1)));
    const cx = startX + colIdx * colSpacing;

    // Active stacked blocks dropping in
    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((b + 1) / maxBlocks) * 4)));
      const fill = theme.squares[shadeIdx];
      const delay = 2 + colIdx * 2.5 + b * 1.1;
      const done = delay + 4;
      const cls = `sb_${colIdx}_${b}`;

      cssParts.push(`
        .${cls} { animation: drop_${colIdx}_${b} ${LOOP_SEC}s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        @keyframes drop_${colIdx}_${b} {
          0%, ${pct(delay)} { opacity: 0; transform: translateY(-28px); }
          ${pct(done)}, 89% { opacity: 1; transform: translateY(0); }
          94%, 100% { opacity: 0; transform: translateY(-16px); }
        }
      `);

      towersSvg.push(
        `<rect class="${cls}" x="${cx}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${fill}"/>`,
      );
    }

    // Number on top of tower
    const topBlockY = baseY - blocks * (blockH + blockGap) - 10;
    const numStart = 2 + colIdx * 2.5 + blocks * 1.1;
    const numDone = numStart + 4;
    cssParts.push(`
      .sn_${colIdx} { animation: numPop_${colIdx} ${LOOP_SEC}s ease-out infinite; }
      @keyframes numPop_${colIdx} {
        0%, ${pct(numStart)} { opacity: 0; transform: translateY(-6px); }
        ${pct(numDone)}, 89% { opacity: 1; transform: translateY(0); }
        94%, 100% { opacity: 0; transform: translateY(-6px); }
      }
    `);

    towersSvg.push(`
      <text class="sn_${colIdx}" x="${cx + blockW / 2}" y="${topBlockY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${esc(valStr)}</text>
      <text x="${cx + blockW / 2}" y="${baseY + 22}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.secondary}">${esc(m.label)}</text>
    `);
  });

  const body = `
    <rect x="28" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="48" y="35" font-size="14" font-weight="700" fill="${theme.secondary}">GITHUB STATS</text>
    ${ghData.isSample ? renderSampleBadge(W - 124, 19, theme) : ''}
    <line x1="28" y1="52" x2="${W - 28}" y2="52" stroke="${theme.border}" stroke-width="1"/>
    ${towersSvg.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `GitHub Stats${ghData.isSample ? ' (Sample data)' : ''}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 5. LANGUAGES CARD (630 x 340 — half width, 10x10 1%-per-square grid + legend)
// ---------------------------------------------------------------------------

async function renderLanguagesCard(config, ghData, mode) {
  const W = 630;
  const H = 340;
  const theme = config.colors[mode];

  const rawLangs = (ghData.languages ?? []).filter((l) => l.size > 0);
  const totalSize = rawLangs.reduce((s, l) => s + l.size, 0) || 1;

  // Separate languages into main (>= 0.5%, get >= 1 square) and minor (< 0.5%, shown as compact pills)
  const withExact = rawLangs.map((l) => ({
    name: l.name,
    size: l.size,
    exact: (l.size / totalSize) * 100,
  }));

  let mainEntries = withExact.filter((l) => l.exact >= 0.5);
  let minorEntries = withExact.filter((l) => l.exact < 0.5);

  if (mainEntries.length === 0 && withExact.length > 0) {
    mainEntries = [withExact[0]];
    minorEntries = withExact.slice(1);
  }
  if (mainEntries.length === 0) {
    mainEntries = [{ name: 'No data', size: 1, exact: 100 }];
  }

  // Cap main list at 5 (top 4 + Other)
  if (mainEntries.length > 5) {
    const top4 = mainEntries.slice(0, 4);
    const otherSize = mainEntries.slice(4).reduce((s, l) => s + l.size, 0);
    mainEntries = [...top4, { name: 'Other', size: otherSize, exact: (otherSize / totalSize) * 100 }];
  }

  // Largest-remainder rounding across mainEntries so squares always sum to exact 100 and every main entry >= 1%
  const mainTotalSize = mainEntries.reduce((s, e) => s + e.size, 0) || 1;
  const floored = mainEntries.map((e) => {
    const ex = (e.size / mainTotalSize) * 100;
    const base = Math.max(1, Math.floor(ex));
    return { ...e, pct: base, rem: ex - Math.floor(ex) };
  });
  let diff = 100 - floored.reduce((s, e) => s + e.pct, 0);
  if (diff > 0) {
    const byRem = [...floored].sort((a, b) => b.rem - a.rem);
    for (let i = 0; i < diff; i++) {
      byRem[i % byRem.length].pct += 1;
    }
  } else if (diff < 0) {
    const byPct = [...floored].sort((a, b) => b.pct - a.pct);
    for (let i = 0; i < -diff; i++) {
      const target = byPct.find((e) => e.pct > 1);
      if (target) target.pct -= 1;
    }
  }

  // Palette for up to 5 languages, cohesive with the card's red/warm-stone palette
  const langColors =
    mode === 'light'
      ? [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], '#C8ABA3']
      : [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], '#6E4C4A'];

  const cellColors = [];
  floored.forEach((entry, idx) => {
    const col = langColors[idx % langColors.length];
    for (let k = 0; k < entry.pct; k++) {
      cellColors.push(col);
    }
  });

  const gridX = 34;
  const gridY = 78;
  const pitch = 23;
  const size = 18.5;

  const cssParts = [];
  const gridRects = [];

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * pitch;
    const y = gridY + r * pitch;
    const fill = cellColors[i] ?? theme.squares[0];
    const start = 2 + (i / 100) * 24;
    const end = start + 3.5;

    cssParts.push(`
      .lg${i} { animation: lgPop${i} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes lgPop${i} {
        0%, ${pct(start)} { opacity: 0.15; transform: scale(0.35); }
        ${pct(end)}, 89% { opacity: 1; transform: scale(1); }
        94%, 100% { opacity: 0.15; transform: scale(0.35); }
      }
    `);

    gridRects.push(
      `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="3.2" fill="${theme.squares[0]}"/>`,
      `<rect class="lg${i}" x="${x}" y="${y}" width="${size}" height="${size}" rx="3.2" fill="${fill}"/>`,
    );
  }

  let textUsed = 'LANGUAGES 1 square = 1% ALSO USED (<1%) Sample data ';
  const legendX = 296;
  const legendStartY = 96;
  const legendRowH = minorEntries.length > 0 ? 36 : 40;
  const legendSvg = [];

  floored.forEach((entry, idx) => {
    const ly = legendStartY + idx * legendRowH;
    const col = langColors[idx % langColors.length];
    const pctStr = `${entry.pct}%`;
    textUsed += entry.name + pctStr;

    const lStart = 6 + idx * 4;
    const lEnd = lStart + 5;
    cssParts.push(`
      .ll${idx} { animation: llIn${idx} ${LOOP_SEC}s ease-out infinite; }
      @keyframes llIn${idx} {
        0%, ${pct(lStart)} { opacity: 0; transform: translateX(8px); }
        ${pct(lEnd)}, 89% { opacity: 1; transform: translateX(0); }
        94%, 100% { opacity: 0; transform: translateX(8px); }
      }
    `);

    legendSvg.push(`
      <g class="ll${idx}">
        <rect x="${legendX}" y="${ly - 12}" width="16" height="16" rx="3.5" fill="${col}"/>
        <text x="${legendX + 26}" y="${ly + 1}" font-size="14.5" font-weight="700" fill="${theme.text}">${esc(entry.name)}</text>
        <text x="${W - 32}" y="${ly + 1}" text-anchor="end" font-size="14.5" font-weight="400" fill="${theme.secondary}">${esc(pctStr)}</text>
      </g>
    `);
  });

  // Compact pills for <1% languages instead of ugly "0%" rows
  let minorSvg = '';
  if (minorEntries.length > 0) {
    const minorTopY = legendStartY + floored.length * legendRowH + 6;
    const pills = [];
    let px = legendX;
    let py = minorTopY + 22;
    const maxRight = W - 28;
    const shownMinor = minorEntries.slice(0, 6);

    shownMinor.forEach((m, idx) => {
      textUsed += m.name;
      const pw = Math.max(52, m.name.length * 7.6 + 22);
      if (px + pw > maxRight && px > legendX) {
        px = legendX;
        py += 30;
      }
      if (py > H - 52) return;
      const pStart = 12 + idx * 3;
      const pEnd = pStart + 5;
      cssParts.push(`
        .lm${idx} { animation: lmIn${idx} ${LOOP_SEC}s ease-out infinite; }
        @keyframes lmIn${idx} {
          0%, ${pct(pStart)} { opacity: 0; transform: translateY(5px); }
          ${pct(pEnd)}, 89% { opacity: 1; transform: translateY(0); }
          94%, 100% { opacity: 0; transform: translateY(5px); }
        }
      `);
      pills.push(`
        <g class="lm${idx}">
          <rect x="${px}" y="${py}" width="${pw}" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
          <rect x="${px + 8}" y="${py + 8.5}" width="7" height="7" rx="1.8" fill="${theme.squares[2]}"/>
          <text x="${px + 20}" y="${py + 16}" font-size="11.5" font-weight="400" fill="${theme.secondary}">${esc(m.name)}</text>
        </g>
      `);
      px += pw + 8;
    });

    minorSvg = `
      <line x1="${legendX}" y1="${minorTopY - 4}" x2="${W - 32}" y2="${minorTopY - 4}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${legendX}" y="${minorTopY + 13}" font-size="10.5" font-weight="700" fill="${theme.secondary}">ALSO USED (&lt;1%)</text>
      <g>${pills.join('')}</g>
    `;
  }

  const body = `
    <rect x="28" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="48" y="35" font-size="14" font-weight="700" fill="${theme.secondary}">LANGUAGES</text>
    ${ghData.isSample ? renderSampleBadge(W - 124, 19, theme) : ''}
    <line x1="28" y1="52" x2="${W - 28}" y2="52" stroke="${theme.border}" stroke-width="1"/>

    <g>${gridRects.join('')}</g>
    <g>${legendSvg.join('')}</g>
    ${minorSvg}
    <text x="${legendX}" y="${H - 26}" font-size="11.5" font-weight="400" fill="${theme.secondary}">1 square = 1%</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `Top Languages${ghData.isSample ? ' (Sample data)' : ''}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 6. STREAK CARD (1280 x 276 — full year graph + longest streak trace + stats)
// ---------------------------------------------------------------------------

async function renderStreakCard(config, ghData, mode) {
  const W = 1280;
  const H = 276;
  const theme = config.colors[mode];

  const weeks = ghData.calendar?.weeks ?? [];
  const streaks = computeStreaks(weeks);
  const totalContribs = ghData.calendar?.totalContributions ?? 0;

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const graphX = 64;
  const graphY = 98;
  const pitch = 15;
  const size = 11.8;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const longestIndexMap = new Map();
  (streaks.longest.orderedDates ?? []).forEach((dt, i) => longestIndexMap.set(dt, i));
  const longestLen = Math.max(1, streaks.longest.count);

  const cssParts = [];
  const monthLabels = [];
  const graphRects = [];
  let lastMonth = -1;

  // Wave buckets for regular squares
  const wBuckets = 16;
  for (let b = 0; b < wBuckets; b++) {
    const start = 1.5 + (b / wBuckets) * 12;
    const end = start + 3.5;
    cssParts.push(`
      .cw${b} { animation: cwPop${b} ${LOOP_SEC}s ease-out infinite; }
      @keyframes cwPop${b} {
        0%, ${pct(start)} { opacity: 0.15; }
        ${pct(end)}, 89% { opacity: 1; }
        94%, 100% { opacity: 0.15; }
      }
    `);
  }

  // Individual sequential lighting for the longest streak days
  const streakHighlight = mode === 'light' ? '#9A0B10' : '#FF5A5E';
  const streakRing = mode === 'light' ? '#1E0B0C' : '#FBF3EC';

  for (let i = 0; i < longestLen; i++) {
    const litAt = 16 + (i / longestLen) * 18;
    const litDone = litAt + 2.5;
    cssParts.push(`
      .st${i} { animation: stLit${i} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes stLit${i} {
        0%, 14% { opacity: 0.25; transform: scale(0.8); stroke-width: 0; }
        ${pct(litAt)} { opacity: 0.45; transform: scale(0.9); stroke-width: 0; }
        ${pct(litDone)} { opacity: 1; transform: scale(1.22); fill: ${streakHighlight}; stroke: ${streakRing}; stroke-width: 1.4; }
        ${pct(Math.min(88, litDone + 4))}, 89% { opacity: 1; transform: scale(1); fill: ${streakHighlight}; stroke: ${streakRing}; stroke-width: 1.1; }
        94%, 100% { opacity: 0.25; transform: scale(0.8); stroke-width: 0; }
      }
    `);
  }

  weeks.forEach((week, wIdx) => {
    const days = week.contributionDays ?? [];
    if (days.length > 0) {
      const m = new Date(days[0].date + 'T00:00:00Z').getUTCMonth();
      if (m !== lastMonth && wIdx < weeks.length - 1) {
        lastMonth = m;
        monthLabels.push(
          `<text x="${graphX + wIdx * pitch}" y="${graphY - 12}" font-size="11" font-weight="400" fill="${theme.secondary}">${months[m]}</text>`,
        );
      }
    }

    for (const day of days) {
      const x = graphX + wIdx * pitch;
      const y = graphY + day.weekday * pitch;
      const lvl = levelMap[day.contributionLevel] ?? (day.contributionCount > 0 ? 2 : 0);
      const streakIdx = longestIndexMap.get(day.date);

      if (streakIdx !== undefined) {
        graphRects.push(
          `<rect class="st${streakIdx}" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${streakHighlight}" stroke="${streakRing}" stroke-width="1.1"/>`,
        );
      } else if (lvl > 0) {
        const bucket = Math.min(wBuckets - 1, Math.floor((wIdx / Math.max(1, weeks.length)) * wBuckets));
        graphRects.push(
          `<rect class="cw${bucket}" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${theme.squares[lvl]}"/>`,
        );
      } else {
        graphRects.push(
          `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${theme.squares[0]}"/>`,
        );
      }
    }
  });

  // Right side stats panel
  const panelX = 890;
  const panelW = W - panelX - 32; // 358px
  const totalStr = formatNumber(totalContribs);
  const totalRange = `${formatShortDate(streaks.firstDate)} – ${formatShortDate(streaks.lastDate)}`;
  const curStr = `${streaks.current.count} ${streaks.current.count === 1 ? 'day' : 'days'}`;
  const curRange =
    streaks.current.count > 0
      ? `${formatMonthDay(streaks.current.start)} – ${formatMonthDay(streaks.current.end)}`
      : 'No active streak';
  const longStr = `${streaks.longest.count} ${streaks.longest.count === 1 ? 'day' : 'days'}`;
  const longRange =
    streaks.longest.count > 0
      ? `${formatShortDate(streaks.longest.start)} – ${formatShortDate(streaks.longest.end)}`
      : '—';

  const textUsed =
    `CONTRIBUTION STREAK Sample data Mon Wed Fri Less More ` +
    months.join('') +
    `TOTAL CONTRIBUTIONS CURRENT STREAK LONGEST STREAK ` +
    totalStr +
    totalRange +
    curStr +
    curRange +
    longStr +
    longRange;

  // Legend below graph
  const legY = graphY + 7 * pitch + 20;

  const body = `
    <rect x="32" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="54" y="35" font-size="14" font-weight="700" fill="${theme.secondary}">CONTRIBUTION STREAK</text>
    ${ghData.isSample ? renderSampleBadge(W - 128, 19, theme) : ''}
    <line x1="32" y1="52" x2="${W - 32}" y2="52" stroke="${theme.border}" stroke-width="1"/>

    <!-- Weekday labels -->
    <text x="32" y="${graphY + 1 * pitch + 10}" font-size="10.5" fill="${theme.secondary}">Mon</text>
    <text x="32" y="${graphY + 3 * pitch + 10}" font-size="10.5" fill="${theme.secondary}">Wed</text>
    <text x="32" y="${graphY + 5 * pitch + 10}" font-size="10.5" fill="${theme.secondary}">Fri</text>

    <!-- Month labels & graph -->
    <g>${monthLabels.join('')}</g>
    <g>${graphRects.join('')}</g>

    <!-- Graph legend -->
    <text x="${graphX}" y="${legY + 10}" font-size="11" fill="${theme.secondary}">Less</text>
    ${theme.squares
      .map(
        (c, idx) =>
          `<rect x="${graphX + 36 + idx * 15}" y="${legY}" width="11.5" height="11.5" rx="2.5" fill="${c}"/>`,
      )
      .join('')}
    <text x="${graphX + 116}" y="${legY + 10}" font-size="11" fill="${theme.secondary}">More</text>
    <rect x="${graphX + 178}" y="${legY}" width="11.5" height="11.5" rx="2.5" fill="${streakHighlight}" stroke="${streakRing}" stroke-width="1.1"/>
    <text x="${graphX + 196}" y="${legY + 10}" font-size="11" fill="${theme.secondary}">Longest streak</text>

    <!-- Divider -->
    <line x1="${panelX - 18}" y1="70" x2="${panelX - 18}" y2="${H - 24}" stroke="${theme.border}" stroke-width="1"/>

    <!-- Stat boxes -->
    <rect x="${panelX}" y="72" width="${panelW}" height="82" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="${panelX + 16}" y="94" font-size="11" font-weight="700" fill="${theme.secondary}">TOTAL CONTRIBUTIONS</text>
    <text x="${panelX + 16}" y="128" font-size="28" font-weight="700" fill="${theme.text}">${esc(totalStr)}</text>
    <text x="${panelX + panelW - 16}" y="126" text-anchor="end" font-size="11.5" fill="${theme.secondary}">${esc(totalRange)}</text>

    <rect x="${panelX}" y="166" width="${Math.floor((panelW - 12) / 2)}" height="86" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="${panelX + 14}" y="188" font-size="10.5" font-weight="700" fill="${theme.secondary}">CURRENT STREAK</text>
    <text x="${panelX + 14}" y="218" font-size="22" font-weight="700" fill="${theme.text}">${esc(curStr)}</text>
    <text x="${panelX + 14}" y="238" font-size="10.5" fill="${theme.secondary}">${esc(curRange)}</text>

    <rect x="${panelX + Math.floor((panelW - 12) / 2) + 12}" y="166" width="${Math.ceil((panelW - 12) / 2)}" height="86" rx="10" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1.2"/>
    <text x="${panelX + Math.floor((panelW - 12) / 2) + 26}" y="188" font-size="10.5" font-weight="700" fill="${theme.squares[3]}">LONGEST STREAK</text>
    <text x="${panelX + Math.floor((panelW - 12) / 2) + 26}" y="218" font-size="22" font-weight="700" fill="${theme.squares[3]}">${esc(longStr)}</text>
    <text x="${panelX + Math.floor((panelW - 12) / 2) + 26}" y="238" font-size="10" fill="${theme.secondary}">${esc(longRange)}</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `Contribution Streak${ghData.isSample ? ' (Sample data)' : ''}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 7. PROJECTS HEADING & PROJECT CARDS
// ---------------------------------------------------------------------------

async function renderProjectsHeadingCard(config, mode) {
  const W = 1280;
  const H = 64;
  const theme = config.colors[mode];
  const count = (config.projects ?? []).length;
  const countText = `${count} ${count === 1 ? 'project' : 'projects'}`;
  const textUsed = `PROJECTS ${countText}`;

  const cssParts = [];
  const dots = [];
  for (let i = 0; i < 6; i++) {
    const start = 2 + i * 3;
    const end = start + 5;
    cssParts.push(`
      .ph${i} { animation: phPop${i} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes phPop${i} {
        0%, ${pct(start)} { opacity: 0.25; transform: scale(0.5); }
        ${pct(end)}, 89% { opacity: 1; transform: scale(1); }
        94%, 100% { opacity: 0.25; transform: scale(0.5); }
      }
    `);
    const shade = theme.squares[Math.min(4, Math.max(1, i % 4 + 1))];
    dots.push(`<rect class="ph${i}" x="${W - 32 - (6 - i) * 16}" y="26" width="11" height="11" rx="2.5" fill="${shade}"/>`);
  }

  const body = `
    <rect x="32" y="25" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
    <text x="56" y="37" font-size="15" font-weight="700" fill="${theme.text}">PROJECTS</text>
    <text x="148" y="37" font-size="13" font-weight="400" fill="${theme.secondary}">${esc(countText)}</text>
    ${dots.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `Projects (${countText})`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

async function renderProjectCard(config, project, fullWidth, mode) {
  const W = fullWidth ? 1280 : 630;
  const H = fullWidth ? 186 : 206;
  const theme = config.colors[mode];

  const padX = 32;
  const tags = project.tags ?? [];
  let textUsed = `${project.name} ${project.description} ${project.language} ${tags.join(' ')} ->`;

  const cssParts = [];

  // Decorative mini pixel mosaic on the right side for full-width cards
  let mosaicSvg = '';
  if (fullWidth) {
    const rng = seededRng(`project-mosaic:${project.name}`);
    const mCols = 14;
    const mRows = 7;
    const mPitch = 16;
    const mSize = 12;
    const mStartX = W - padX - mCols * mPitch;
    const mStartY = 36;
    const rects = [];
    for (let r = 0; r < mRows; r++) {
      for (let c = 0; c < mCols; c++) {
        const rv = rng();
        const lvl = rv > 0.82 ? 3 : rv > 0.62 ? 2 : rv > 0.42 ? 1 : 0;
        const bucket = (r + c) % 10;
        rects.push(
          `<rect class="pm${bucket}" x="${mStartX + c * mPitch}" y="${mStartY + r * mPitch}" width="${mSize}" height="${mSize}" rx="2.5" fill="${theme.squares[lvl]}"/>`,
        );
      }
    }
    for (let b = 0; b < 10; b++) {
      const start = 3 + b * 2;
      const end = start + 5;
      cssParts.push(`
        .pm${b} { animation: pmPop${b} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
        @keyframes pmPop${b} {
          0%, ${pct(start)} { opacity: 0.2; transform: scale(0.5); }
          ${pct(end)}, 89% { opacity: 1; transform: scale(1); }
          94%, 100% { opacity: 0.2; transform: scale(0.5); }
        }
      `);
    }
    mosaicSvg = `<g>${rects.join('')}</g>`;
  }

  // Tags row
  let curX = padX;
  const tagY = H - 50;
  const langPillW = Math.max(70, project.language.length * 8.5 + 32);

  // Language indicator
  const langSvg = `
    <rect x="${curX}" y="${tagY}" width="${langPillW}" height="28" rx="6" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1.2"/>
    <rect x="${curX + 10}" y="${tagY + 9}" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="${curX + 27}" y="${tagY + 19}" font-size="12.5" font-weight="700" fill="${theme.text}">${esc(project.language)}</text>
  `;
  curX += langPillW + 10;

  const tagSvgs = [];
  const maxTagRight = fullWidth ? W - 280 : W - padX;
  tags.forEach((tag, idx) => {
    const tw = Math.max(54, tag.length * 8.2 + 22);
    if (curX + tw > maxTagRight) return;
    const start = 6 + idx * 3;
    const end = start + 5;
    cssParts.push(`
      .pt${idx} { animation: ptIn${idx} ${LOOP_SEC}s ease-out infinite; }
      @keyframes ptIn${idx} {
        0%, ${pct(start)} { opacity: 0; transform: translateY(6px); }
        ${pct(end)}, 89% { opacity: 1; transform: translateY(0); }
        94%, 100% { opacity: 0; transform: translateY(6px); }
      }
    `);
    tagSvgs.push(`
      <g class="pt${idx}">
        <rect x="${curX}" y="${tagY}" width="${tw}" height="28" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${curX + tw / 2}" y="${tagY + 19}" text-anchor="middle" font-size="12" font-weight="400" fill="${theme.secondary}">${esc(tag)}</text>
      </g>
    `);
    curX += tw + 8;
  });

  const body = `
    <!-- Repo square mark & name -->
    <rect x="${padX}" y="34" width="16" height="16" rx="3.5" fill="${theme.squares[3]}"/>
    <text x="${padX + 26}" y="48" font-size="22" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
    ${!fullWidth ? `<text x="${W - padX}" y="47" text-anchor="end" font-size="16" font-weight="700" fill="${theme.squares[3]}">-&gt;</text>` : ''}

    <!-- Description -->
    <text x="${padX}" y="84" font-size="15.5" font-weight="400" fill="${theme.secondary}">${esc(project.description)}</text>

    <!-- Language & tags -->
    ${langSvg}
    ${tagSvgs.join('')}

    ${mosaicSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} — ${project.description}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 8. LINK BUTTON CARDS (305 x 88 each)
// ---------------------------------------------------------------------------

function extractShortHandle(link) {
  if (link.url.startsWith('mailto:')) return 'Email me';
  try {
    const u = new URL(link.url);
    const seg = u.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
    return seg ? `@${seg.slice(0, 16)}` : u.hostname;
  } catch {
    return link.name;
  }
}

async function renderLinkCard(config, link, index, mode) {
  const W = 305;
  const H = 88;
  const theme = config.colors[mode];
  const handle = extractShortHandle(link);
  const textUsed = `${link.name} ${handle}`;

  const cssParts = [];
  const dots = [];
  for (let i = 0; i < 3; i++) {
    const start = 4 + index * 2 + i * 3;
    const end = start + 5;
    cssParts.push(`
      .ld${i} { animation: ldPop${i} ${LOOP_SEC}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes ldPop${i} {
        0%, ${pct(start)} { opacity: 0.25; transform: scale(0.45); }
        ${pct(end)}, 89% { opacity: 1; transform: scale(1); }
        94%, 100% { opacity: 0.25; transform: scale(0.45); }
      }
    `);
    dots.push(
      `<rect class="ld${i}" x="${W - 24}" y="${22 + i * 16}" width="10" height="10" rx="2.5" fill="${theme.squares[i + 1]}"/>`,
    );
  }

  const body = `
    <rect x="18" y="18" width="52" height="52" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
    ${renderIcon(link.icon || link.name, theme.text, 31, 31, 26)}

    <text x="86" y="42" font-size="16" font-weight="700" fill="${theme.text}">${esc(link.name)}</text>
    <text x="86" y="63" font-size="12.5" font-weight="400" fill="${theme.secondary}">${esc(handle)}</text>

    ${dots.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${link.name} — ${handle}`,
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 9. FOOTER CARD (1280 x 124 — git push origin main + square bar + Everything up-to-date)
// ---------------------------------------------------------------------------

async function renderFooterCard(config, mode) {
  const W = 1280;
  const H = 124;
  const theme = config.colors[mode];

  const barCount = 48;
  const startX = 36;
  const barY = 58;
  const pitch = 25.2;
  const size = 19;

  const cssParts = [];
  const barRects = [];

  for (let i = 0; i < barCount; i++) {
    const bx = (startX + i * pitch).toFixed(1);
    const start = 3 + (i / barCount) * 20;
    const end = start + 3;
    const shade = theme.squares[i >= barCount - 6 ? 4 : i >= barCount - 16 ? 3 : 2];

    cssParts.push(`
      .fb${i} { animation: fbFill${i} ${LOOP_SEC}s ease-out infinite; }
      @keyframes fbFill${i} {
        0%, ${pct(start)} { fill: ${theme.squares[0]}; }
        ${pct(end)}, 89% { fill: ${shade}; }
        94%, 100% { fill: ${theme.squares[0]}; }
      }
    `);

    barRects.push(
      `<rect class="fb${i}" x="${bx}" y="${barY}" width="${size}" height="${size}" rx="3.5" fill="${shade}"/>`,
    );
  }

  cssParts.push(`
    .upToDate { animation: utdIn ${LOOP_SEC}s ease-out infinite; }
    @keyframes utdIn {
      0%, 24% { opacity: 0; transform: translateY(4px); }
      29%, 89% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
  `);

  const textUsed = '$ git push origin main Everything up-to-date ';

  const body = `
    <text x="36" y="38" font-size="15" font-weight="700" fill="${theme.squares[3]}">$</text>
    <text x="54" y="38" font-size="15" font-weight="700" fill="${theme.text}">git push origin main</text>

    <g class="upToDate">
      <rect x="${W - 228}" y="27" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="${W - 36}" y="37" text-anchor="end" font-size="14" font-weight="700" fill="${theme.secondary}">Everything up-to-date</text>
    </g>

    <g>${barRects.join('')}</g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'git push origin main — Everything up-to-date',
    textUsed,
    css: cssParts.join('\n'),
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// README.md Generator
// ---------------------------------------------------------------------------

function pictureTag(cardBase, alt, width, hashes) {
  const darkVer = hashes.get(`${cardBase}-dark.svg`) ? `?v=${hashes.get(`${cardBase}-dark.svg`)}` : '';
  const lightVer = hashes.get(`${cardBase}-light.svg`) ? `?v=${hashes.get(`${cardBase}-light.svg`)}` : '';
  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${cardBase}-dark.svg${darkVer}" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${cardBase}-light.svg${lightVer}" />`,
    `  <img alt="${esc(alt)}" src="profile/cards/${cardBase}-light.svg${lightVer}" width="${width}" />`,
    '</picture>',
  ].join('\n');
}

function linkedPictureTag(url, cardBase, alt, width, hashes) {
  return [
    `<a href="${esc(url)}">`,
    pictureTag(cardBase, alt, width, hashes),
    '</a>',
  ].join('\n');
}

function buildReadme(config, hashes) {
  const projects = config.projects ?? [];
  const links = config.links ?? [];
  const sections = [];

  // 1. Header
  sections.push(
    `<p align="center">\n${pictureTag('header', `${config.name} — ${config.role}, ${config.location}`, '100%', hashes)}\n</p>`,
  );

  // 2. About
  sections.push(
    `<p align="center">\n${pictureTag('about', `About ${config.name} commit history`, '100%', hashes)}\n</p>`,
  );

  // 3. Stack
  sections.push(
    `<p align="center">\n${pictureTag('stack', `Tech stack: ${config.stack.join(', ')}`, '100%', hashes)}\n</p>`,
  );

  // 4 & 5. Stats + Languages pair (49% each)
  sections.push(
    [
      '<p align="center">',
      pictureTag('stats', `${config.username} GitHub statistics`, '49%', hashes),
      pictureTag('languages', `${config.username} top programming languages`, '49%', hashes),
      '</p>',
    ].join('\n'),
  );

  // 6. Streak
  sections.push(
    `<p align="center">\n${pictureTag('streak', `${config.username} GitHub contribution streak`, '100%', hashes)}\n</p>`,
  );

  // 7. Projects heading + cards
  sections.push(
    `<p align="center">\n${pictureTag('projects-heading', 'Featured projects', '100%', hashes)}\n</p>`,
  );

  if (projects.length === 1) {
    const p = projects[0];
    const base = `project-0-${slugify(p.name)}`;
    sections.push(
      `<p align="center">\n${linkedPictureTag(p.url, base, `${p.name}: ${p.description}`, '100%', hashes)}\n</p>`,
    );
  } else if (projects.length > 1) {
    for (let i = 0; i < projects.length; i += 2) {
      const pair = projects.slice(i, i + 2);
      const tags = pair.map((p, offset) => {
        const idx = i + offset;
        const base = `project-${idx}-${slugify(p.name)}`;
        return linkedPictureTag(p.url, base, `${p.name}: ${p.description}`, '49%', hashes);
      });
      sections.push(`<p align="center">\n${tags.join('\n')}\n</p>`);
    }
  }

  // 8. Links (23% each)
  if (links.length > 0) {
    const linkTags = links.map((l, idx) => {
      const base = `link-${idx}-${slugify(l.name)}`;
      return linkedPictureTag(l.url, base, `${l.name} profile link`, '23%', hashes);
    });
    sections.push(`<p align="center">\n${linkTags.join('\n')}\n</p>`);
  }

  // 9. Footer
  sections.push(
    `<p align="center">\n${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%', hashes)}\n</p>`,
  );

  return sections.join('\n\n') + '\n';
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const ghData = await loadGitHubData(config.username);
  const portraitGrid = await extractPortraitGrid(config.photo);

  await mkdir(CARDS_DIR, { recursive: true });
  // Clean stale cards so removed projects/links don't linger
  const existing = await readdir(CARDS_DIR);
  for (const file of existing) {
    if (file.endsWith('.svg')) {
      await rm(path.join(CARDS_DIR, file));
    }
  }

  const written = [];
  const hashes = new Map();
  const saveCard = async (baseName, mode, svg) => {
    const fileName = `${baseName}-${mode}.svg`;
    const filePath = path.join(CARDS_DIR, fileName);
    await writeFile(filePath, svg, 'utf8');
    written.push(fileName);
    hashes.set(fileName, shortHash(svg));
  };

  for (const mode of ['light', 'dark']) {
    await saveCard('header', mode, await renderHeaderCard(config, portraitGrid, mode));
    await saveCard('about', mode, await renderAboutCard(config, mode));
    await saveCard('stack', mode, await renderStackCard(config, mode));
    await saveCard('stats', mode, await renderStatsCard(config, ghData, mode));
    await saveCard('languages', mode, await renderLanguagesCard(config, ghData, mode));
    await saveCard('streak', mode, await renderStreakCard(config, ghData, mode));
    await saveCard('projects-heading', mode, await renderProjectsHeadingCard(config, mode));

    const projects = config.projects ?? [];
    const fullWidth = projects.length === 1;
    for (let i = 0; i < projects.length; i++) {
      const p = projects[i];
      const base = `project-${i}-${slugify(p.name)}`;
      await saveCard(base, mode, await renderProjectCard(config, p, fullWidth, mode));
    }

    const links = config.links ?? [];
    for (let i = 0; i < links.length; i++) {
      const l = links[i];
      const base = `link-${i}-${slugify(l.name)}`;
      await saveCard(base, mode, await renderLinkCard(config, l, i, mode));
    }

    await saveCard('footer', mode, await renderFooterCard(config, mode));
  }

  const readme = buildReadme(config, hashes);
  await writeFile(README_PATH, readme, 'utf8');

  console.log(
    `Rendered ${written.length} SVG cards (${ghData.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
