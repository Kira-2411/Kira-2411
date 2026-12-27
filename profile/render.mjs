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

const LOOP_SEC = 20;

// Synchronized top-to-bottom page wave offsets (seconds within the 20s loop)
// Footer finishes right around 20.0s so Header immediately begins the next wave!
const WAVE = {
  header: 0.0,
  about: 2.8,
  stack: 5.0,
  stats: 8.1,
  languages: 9.4,
  streak: 11.8,
  projectsHeading: 14.6,
  projects: 15.0,
  links: 16.6,
  footer: 17.6,
};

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

function sec(n) {
  return `${Number(n.toFixed(2))}s`;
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
  java: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 10h10v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-5z"/>
      <path d="M15 11h2a2.5 2.5 0 0 1 0 5h-2"/>
      <path d="M4 21h14"/>
      <path d="M8.5 7c0-1.2 1-1.6 1-2.8"/>
      <path d="M12 7c0-1.2 1-1.6 1-2.8"/>
    </g>
  `,
  email: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.5"/>
      <path d="M4 7l8 6 8-6"/>
    </g>
  `,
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
        rows[r].push(false);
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
      const skinScore = p.r - p.g - (p.g - p.b) * 0.5;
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

  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());

  const weeks = [];
  let totalContributions = 0;
  const cursor = new Date(start);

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
      longest: { count: 0, start: '', end: '', dates: new Set(), orderedDates: [] },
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
// SVG Wrapper & Shared Terminal Title Helper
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

function renderTerminalPrompt(x, y, cmd, theme) {
  return `
    <text x="${x}" y="${y}" font-size="14.5" font-weight="700" fill="${theme.squares[3]}">$</text>
    <text x="${x + 16}" y="${y}" font-size="14.5" font-weight="700" fill="${theme.text}">${esc(cmd)}</text>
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
//    Continuous rolling wave: portrait & GIA BAO never go blank — a matrix
//    shimmer wave sweeps across continuously while earlier letters are already back!
// ---------------------------------------------------------------------------

async function renderHeaderCard(config, portraitGrid, mode) {
  const W = 1280;
  const H = 420;
  const theme = config.colors[mode];

  const lightShades = ['#6E060A', '#9A0B10', '#C40F15', '#E1141A', '#EC5D57', '#F29A90', '#F7C6BF'];
  const darkShades = ['#3B0A0D', '#5A0D12', '#821016', '#B31319', '#E1141A', '#FF5A5E', '#FFB3AE'];
  const portraitPalette = mode === 'light' ? lightShades : darkShades;

  const pX = 34;
  const pY = 30;
  const pPitch = 9;
  const pSize = 7.6;
  const pBands = 24;

  const portraitRects = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const shade = portraitGrid[y][x];
      const rx = (pX + x * pPitch).toFixed(1);
      const ry = (pY + y * pPitch).toFixed(1);
      if (shade === 0) {
        portraitRects.push(
          `<rect x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.7" fill="${theme.squares[0]}"/>`,
        );
      } else {
        const fill = portraitPalette[shade - 1];
        const band = Math.min(pBands - 1, Math.floor(((y * 0.65 + x * 0.35) / 39) * pBands));
        portraitRects.push(
          `<rect class="pw" style="animation-delay:${sec(WAVE.header + band * 0.135)}" x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.7" fill="${fill}"/>`,
        );
      }
    }
  }

  const bitmap = buildPixelNameBitmap(config.name);
  const nameCols = bitmap[0]?.length ?? 1;
  const padCols = 4;
  const padRows = 3;
  const totalCols = Math.max(41, nameCols + padCols * 2);
  const totalRows = 7 + padRows * 2;
  const colOffset = Math.floor((totalCols - nameCols) / 2);

  const areaX = 434;
  const areaW = 810;
  const areaY = 44;
  const gPitch = Math.min(18, Math.floor(areaW / totalCols));
  const gSize = gPitch - 3.6;
  const gridW = totalCols * gPitch - 3.6;
  const gridStartX = areaX + Math.floor((areaW - gridW) / 2);

  const rng = seededRng(`header-wave:${config.username}:${config.name}`);
  const gridRects = [];

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const bx = c - colOffset;
      const by = r - padRows;
      const isName = by >= 0 && by < 7 && bx >= 0 && bx < nameCols && bitmap[by][bx];
      const gx = (gridStartX + c * gPitch).toFixed(1);
      const gy = (areaY + r * gPitch).toFixed(1);
      const colDelay = sec(WAVE.header + (c / totalCols) * 3.8);

      const rv = rng();
      let sparkLvl = 0;
      if (rv > 0.84) sparkLvl = 3;
      else if (rv > 0.64) sparkLvl = 2;
      else if (rv > 0.42) sparkLvl = 1;

      if (isName) {
        const litColor = mode === 'light' ? theme.squares[3] : theme.squares[4];
        gridRects.push(
          `<rect class="nw" style="animation-delay:${colDelay}" x="${gx}" y="${gy}" width="${gSize.toFixed(1)}" height="${gSize.toFixed(1)}" rx="3" fill="${litColor}"/>`,
        );
      } else if (sparkLvl > 0) {
        gridRects.push(
          `<rect class="bw${sparkLvl}" style="animation-delay:${colDelay}" x="${gx}" y="${gy}" width="${gSize.toFixed(1)}" height="${gSize.toFixed(1)}" rx="3" fill="${theme.squares[0]}"/>`,
        );
      } else {
        gridRects.push(
          `<rect x="${gx}" y="${gy}" width="${gSize.toFixed(1)}" height="${gSize.toFixed(1)}" rx="3" fill="${theme.squares[0]}"/>`,
        );
      }
    }
  }

  const litColor = mode === 'light' ? theme.squares[3] : theme.squares[4];
  const sweepHighlight = mode === 'light' ? '#FF7578' : '#FFE3E1';

  const css = `
    /* Portrait rolling ripple: briefly dips then pops right back while next bands ripple */
    .pw {
      animation: portraitWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes portraitWave {
      0%, 100% { opacity: 1; transform: scale(1); }
      5% { opacity: 0.15; transform: scale(0.45); }
      12% { opacity: 1; transform: scale(1.06); }
      16% { opacity: 1; transform: scale(1); }
    }

    /* Name column wave: dips briefly into matrix then flares bright & returns immediately */
    .nw {
      animation: nameWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes nameWave {
      0%, 100% { fill: ${litColor}; opacity: 1; transform: scale(1); }
      5% { fill: ${theme.squares[1]}; opacity: 0.35; transform: scale(0.72); }
      11% { fill: ${sweepHighlight}; opacity: 1; transform: scale(1.14); }
      17% { fill: ${litColor}; opacity: 1; transform: scale(1); }
    }

    /* Background contribution-graph spark wave chasing across columns */
    .bw1 { animation: bgSpark1 ${LOOP_SEC}s ease-in-out infinite; }
    @keyframes bgSpark1 {
      0%, 100% { fill: ${theme.squares[0]}; }
      6% { fill: ${theme.squares[1]}; }
      15% { fill: ${theme.squares[0]}; }
    }
    .bw2 { animation: bgSpark2 ${LOOP_SEC}s ease-in-out infinite; }
    @keyframes bgSpark2 {
      0%, 100% { fill: ${theme.squares[0]}; }
      6% { fill: ${theme.squares[2]}; }
      15% { fill: ${theme.squares[0]}; }
    }
    .bw3 { animation: bgSpark3 ${LOOP_SEC}s ease-in-out infinite; }
    @keyframes bgSpark3 {
      0%, 100% { fill: ${theme.squares[0]}; }
      6% { fill: ${theme.squares[3]}; }
      15% { fill: ${theme.squares[0]}; }
    }
  `;

  const centerRightX = gridStartX + gridW / 2;
  const metaY = areaY + totalRows * gPitch + 44;
  const subLine = `${config.location}  ·  @${config.username}`;
  const textUsed = `${config.role}${subLine}`;

  const body = `
    <g>${portraitRects.join('')}</g>
    <g>${gridRects.join('')}</g>
    <g>
      <text x="${centerRightX}" y="${metaY}" text-anchor="middle" font-size="21" font-weight="700" fill="${theme.text}">${esc(config.role)}</text>
      <text x="${centerRightX}" y="${metaY + 30}" text-anchor="middle" font-size="14.5" font-weight="400" fill="${theme.secondary}">${esc(subLine)}</text>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.name} — ${config.role}, ${config.location}`,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 2. ABOUT CARD (1280 wide — $ git log --graph, rolling top-to-bottom wave)
// ---------------------------------------------------------------------------

async function renderAboutCard(config, mode) {
  const W = 1280;
  const commits = config.about ?? [];
  const rowH = 50;
  const topY = 74;
  const H = topY + commits.length * rowH + 24;
  const theme = config.colors[mode];

  const lineX = 52;
  const firstNodeY = topY + 16;
  const lastNodeY = topY + (commits.length - 1) * rowH + 16;

  // Each row briefly ripples out & right back in while the wave moves to the next row
  const css = `
    .cRow {
      animation: rowWave ${LOOP_SEC}s ease-in-out infinite;
    }
    @keyframes rowWave {
      0%, 100% { opacity: 1; transform: translateX(0); }
      4% { opacity: 0.1; transform: translateX(-10px); }
      11% { opacity: 1; transform: translateX(0); }
    }
    .cNode {
      animation: nodeWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes nodeWave {
      0%, 100% { opacity: 1; transform: scale(1); }
      4% { opacity: 0.2; transform: scale(0.3); }
      10% { opacity: 1; transform: scale(1.22); }
      14% { opacity: 1; transform: scale(1); }
    }
  `;

  const rowsSvg = [];
  let textUsed = '$ git log --graph (HEAD -> main) ';

  commits.forEach((item, i) => {
    const hash = shortHash(`${item.message}|${item.date}`);
    const cy = topY + i * rowH + 16;
    const isHead = i === 0;
    const delay = sec(WAVE.about + i * 0.68);

    textUsed += hash + item.message + item.date;

    const nodeFill = isHead ? theme.squares[3] : theme.squares[2];
    const headBadge = isHead
      ? `<text x="168" y="${cy + 5}" font-size="14.5" font-weight="700" fill="${theme.squares[3]}">(HEAD -&gt; main)</text>`
      : '';
    const msgX = isHead ? 318 : 168;

    rowsSvg.push(`
      <rect class="cNode" style="animation-delay:${delay}" x="${lineX - 6.5}" y="${cy - 6.5}" width="13" height="13" rx="3" fill="${nodeFill}" stroke="${theme.card}" stroke-width="2.5"/>
      <g class="cRow" style="animation-delay:${delay}">
        <text x="80" y="${cy + 5}" font-size="15" font-weight="700" fill="${theme.squares[3]}">${esc(hash)}</text>
        ${headBadge}
        <text x="${msgX}" y="${cy + 5}" font-size="15.5" font-weight="${isHead ? '700' : '400'}" fill="${theme.text}">${esc(item.message)}</text>
        <text x="${W - 36}" y="${cy + 5}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.secondary}">${esc(item.date)}</text>
      </g>
    `);
  });

  const body = `
    ${renderTerminalPrompt(36, 42, 'git log --graph', theme)}
    <line x1="${lineX}" y1="${firstNodeY}" x2="${lineX}" y2="${lastNodeY}" stroke="${theme.squares[2]}" stroke-width="2.6" stroke-linecap="round"/>
    ${rowsSvg.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `About ${config.name} — git log --graph`,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 3. STACK CARD (1280 wide — $ ls stack/, domino flip wave across tiles)
// ---------------------------------------------------------------------------

async function renderStackCard(config, mode) {
  const W = 1280;
  const items = config.stack ?? [];
  const cols = 8;
  const padX = 34;
  const gap = 16;
  const tileSize = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols);
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const topY = 66;
  const H = topY + rows * tileSize + (rows - 1) * gap + 28;
  const theme = config.colors[mode];

  // Domino wave: each tile flips out & immediately flips back face-up while the wave moves on
  const css = `
    .tile {
      animation: flipWave ${LOOP_SEC}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes flipWave {
      0%, 100% { opacity: 1; transform: scaleX(1); }
      4.5% { opacity: 0.15; transform: scaleX(0.05); }
      11% { opacity: 1; transform: scaleX(1); }
    }
  `;

  const tilesSvg = [];
  let textUsed = '$ ls stack/ ';

  items.forEach((name, i) => {
    textUsed += name;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tx = padX + col * (tileSize + gap);
    const ty = topY + row * (tileSize + gap);
    const delay = sec(WAVE.stack + i * 0.28);

    const iconSize = 42;
    const iconX = tx + Math.round((tileSize - iconSize) / 2);
    const iconY = ty + 28;

    tilesSvg.push(`
      <g class="tile" style="animation-delay:${delay}">
        <rect x="${tx}" y="${ty}" width="${tileSize}" height="${tileSize}" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        ${renderIcon(name, theme.text, iconX, iconY, iconSize)}
        <text x="${tx + tileSize / 2}" y="${ty + tileSize - 22}" text-anchor="middle" font-size="13" font-weight="400" fill="${theme.secondary}">${esc(name)}</text>
      </g>
    `);
  });

  const body = `
    ${renderTerminalPrompt(padX, 40, 'ls stack/', theme)}
    ${tilesSvg.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `Tech Stack: ${items.join(', ')}`,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 4. STATS CARD (630 x 340 — $ git stats, rolling wave drop across towers)
// ---------------------------------------------------------------------------

async function renderStatsCard(config, ghData, mode) {
  const W = 630;
  const H = 340;
  const theme = config.colors[mode];

  const metrics = [
    { label: 'commits', value: ghData.stats?.commits ?? 0 },
    { label: 'PRs', value: ghData.stats?.prs ?? 0 },
    { label: 'issues', value: ghData.stats?.issues ?? 0 },
    { label: 'stars', value: ghData.stats?.stars ?? 0 },
    { label: 'repos', value: ghData.stats?.repos ?? 0 },
  ];

  const maxBlocks = 12;
  const blockW = 72;
  const blockH = 12;
  const blockGap = 4;
  const baseY = 290;
  const colSpacing = 114;
  const startX = 51;

  const css = `
    .sb {
      animation: blockWave ${LOOP_SEC}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes blockWave {
      0%, 100% { opacity: 1; transform: translateY(0); }
      4% { opacity: 0.1; transform: translateY(-22px); }
      11% { opacity: 1; transform: translateY(0); }
    }
    .sn {
      animation: numWave ${LOOP_SEC}s ease-out infinite;
    }
    @keyframes numWave {
      0%, 100% { opacity: 1; transform: translateY(0); }
      4% { opacity: 0.25; transform: translateY(-6px); }
      11% { opacity: 1; transform: translateY(0); }
    }
  `;

  const towersSvg = [];
  let textUsed = '$ git stats Sample data ';

  metrics.forEach((m, colIdx) => {
    const valStr = formatNumber(m.value);
    textUsed += m.label + valStr;

    const blocks =
      m.value <= 0 ? 1 : Math.min(maxBlocks, Math.max(1, Math.round(Math.log10(m.value + 1) * 3.6)));
    const cx = startX + colIdx * colSpacing;

    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((b + 1) / maxBlocks) * 4)));
      const fill = theme.squares[shadeIdx];
      const delay = sec(WAVE.stats + colIdx * 0.56 + b * 0.085);

      towersSvg.push(
        `<rect class="sb" style="animation-delay:${delay}" x="${cx}" y="${by}" width="${blockW}" height="${blockH}" rx="2.8" fill="${fill}"/>`,
      );
    }

    const topBlockY = baseY - blocks * (blockH + blockGap) - 10;
    const numDelay = sec(WAVE.stats + colIdx * 0.56 + blocks * 0.085);

    towersSvg.push(`
      <text class="sn" style="animation-delay:${numDelay}" x="${cx + blockW / 2}" y="${topBlockY}" text-anchor="middle" font-size="17" font-weight="700" fill="${theme.text}">${esc(valStr)}</text>
      <text x="${cx + blockW / 2}" y="${baseY + 22}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.secondary}">${esc(m.label)}</text>
    `);
  });

  const body = `
    ${renderTerminalPrompt(28, 38, 'git stats', theme)}
    ${ghData.isSample ? renderSampleBadge(W - 124, 21, theme) : ''}
    ${towersSvg.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `GitHub Stats${ghData.isSample ? ' (Sample data)' : ''}`,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 5. LANGUAGES CARD (630 x 340 — $ cloc --languages, rolling wave through 10x10)
// ---------------------------------------------------------------------------

async function renderLanguagesCard(config, ghData, mode) {
  const W = 630;
  const H = 340;
  const theme = config.colors[mode];

  const rawLangs = [...(ghData.languages ?? [])].filter((l) => l.size > 0).sort((a, b) => b.size - a.size);
  const totalSize = rawLangs.reduce((s, l) => s + l.size, 0) || 1;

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

  if (mainEntries.length > 5) {
    const top4 = mainEntries.slice(0, 4);
    const otherSize = mainEntries.slice(4).reduce((s, l) => s + l.size, 0);
    mainEntries = [...top4, { name: 'Other', size: otherSize, exact: (otherSize / totalSize) * 100 }];
  }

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

  const gridX = 32;
  const gridY = 72;
  const pitch = 23.5;
  const size = 19;

  const css = `
    .lg {
      animation: langCellWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes langCellWave {
      0%, 100% { opacity: 1; transform: scale(1); }
      4% { opacity: 0.15; transform: scale(0.35); }
      10% { opacity: 1; transform: scale(1.06); }
      14% { opacity: 1; transform: scale(1); }
    }
    .ll {
      animation: legendWave ${LOOP_SEC}s ease-in-out infinite;
    }
    @keyframes legendWave {
      0%, 100% { opacity: 1; transform: translateX(0); }
      4% { opacity: 0.35; transform: translateX(6px); }
      11% { opacity: 1; transform: translateX(0); }
    }
  `;

  const gridRects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * pitch;
    const y = gridY + r * pitch;
    const fill = cellColors[i] ?? theme.squares[0];
    const delay = sec(WAVE.languages + i * 0.036);

    gridRects.push(
      `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="3.2" fill="${theme.squares[0]}"/>`,
      `<rect class="lg" style="animation-delay:${delay}" x="${x}" y="${y}" width="${size}" height="${size}" rx="3.2" fill="${fill}"/>`,
    );
  }

  let textUsed = '$ cloc --languages 1 square = 1% ALSO USED (<1%) Sample data ';
  const legendX = 296;
  const legendStartY = 92;
  const legendRowH = minorEntries.length > 0 ? 36 : 40;
  const legendSvg = [];

  floored.forEach((entry, idx) => {
    const ly = legendStartY + idx * legendRowH;
    const col = langColors[idx % langColors.length];
    const pctStr = `${entry.pct}%`;
    textUsed += entry.name + pctStr;

    legendSvg.push(`
      <g class="ll" style="animation-delay:${sec(WAVE.languages + 0.5 + idx * 0.64)}">
        <rect x="${legendX}" y="${ly - 12}" width="15" height="15" rx="3.2" fill="${col}"/>
        <text x="${legendX + 25}" y="${ly + 1}" font-size="14.5" font-weight="700" fill="${theme.text}">${esc(entry.name)}</text>
        <text x="${W - 32}" y="${ly + 1}" text-anchor="end" font-size="14.5" font-weight="400" fill="${theme.secondary}">${esc(pctStr)}</text>
      </g>
    `);
  });

  let minorSvg = '';
  if (minorEntries.length > 0) {
    const minorTopY = legendStartY + floored.length * legendRowH + 8;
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
      pills.push(`
        <g class="ll" style="animation-delay:${sec(WAVE.languages + 2.3 + idx * 0.42)}">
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
    ${renderTerminalPrompt(28, 38, 'cloc --languages', theme)}
    ${ghData.isSample ? renderSampleBadge(W - 124, 21, theme) : ''}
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
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 6. STREAK CARD (1280 x 268 — $ git log --since="1 year ago", rolling wave + streak trace)
// ---------------------------------------------------------------------------

async function renderStreakCard(config, ghData, mode) {
  const W = 1280;
  const H = 268;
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
  const graphY = 92;
  const pitch = 15;
  const size = 12;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const longestIndexMap = new Map();
  (streaks.longest.orderedDates ?? []).forEach((dt, i) => longestIndexMap.set(dt, i));

  const streakHighlight = mode === 'light' ? '#9A0B10' : '#FF5A5E';
  const streakRing = mode === 'light' ? '#1E0B0C' : '#FBF3EC';

  const css = `
    .cw {
      animation: calWave ${LOOP_SEC}s ease-in-out infinite;
    }
    @keyframes calWave {
      0%, 100% { opacity: 1; }
      4% { opacity: 0.18; }
      11% { opacity: 1; }
    }
    .st {
      animation: streakWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes streakWave {
      0%, 100% { opacity: 1; transform: scale(1); stroke-width: 1.2; }
      4% { opacity: 0.35; transform: scale(0.75); stroke-width: 0; }
      9% { opacity: 1; transform: scale(1.28); stroke-width: 1.8; }
      15% { opacity: 1; transform: scale(1); stroke-width: 1.2; }
    }
  `;

  const monthLabels = [];
  const graphRects = [];
  let lastMonth = -1;
  let lastMonthWeek = -10;

  weeks.forEach((week, wIdx) => {
    const days = week.contributionDays ?? [];
    if (days.length > 0) {
      const m = new Date(days[0].date + 'T00:00:00Z').getUTCMonth();
      if (m !== lastMonth && wIdx < weeks.length - 1 && wIdx - lastMonthWeek >= 3) {
        lastMonth = m;
        lastMonthWeek = wIdx;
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
        const sDelay = sec(WAVE.streak + 1.8 + streakIdx * 0.15);
        graphRects.push(
          `<rect class="st" style="animation-delay:${sDelay}" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${streakHighlight}" stroke="${streakRing}" stroke-width="1.2"/>`,
        );
      } else if (lvl > 0) {
        const wDelay = sec(WAVE.streak + (wIdx / Math.max(1, weeks.length)) * 2.8);
        graphRects.push(
          `<rect class="cw" style="animation-delay:${wDelay}" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${theme.squares[lvl]}"/>`,
        );
      } else {
        graphRects.push(
          `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${theme.squares[0]}"/>`,
        );
      }
    }
  });

  const panelX = 910;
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
    `$ git log --since="1 year ago" Sample data Mon Wed Fri outlined squares = longest streak ` +
    months.join('') +
    `total contributions current streak longest streak ` +
    totalStr +
    totalRange +
    curStr +
    curRange +
    longStr +
    longRange;

  const legY = graphY + 7 * pitch + 24;

  const body = `
    ${renderTerminalPrompt(34, 38, 'git log --since="1 year ago"', theme)}
    ${ghData.isSample ? renderSampleBadge(W - 128, 21, theme) : ''}

    <text x="34" y="${graphY + 1 * pitch + 10}" font-size="10.5" fill="${theme.secondary}">Mon</text>
    <text x="34" y="${graphY + 3 * pitch + 10}" font-size="10.5" fill="${theme.secondary}">Wed</text>
    <text x="34" y="${graphY + 5 * pitch + 10}" font-size="10.5" fill="${theme.secondary}">Fri</text>

    <g>${monthLabels.join('')}</g>
    <g>${graphRects.join('')}</g>

    <rect x="${graphX}" y="${legY - 9}" width="11" height="11" rx="2.5" fill="${streakHighlight}" stroke="${streakRing}" stroke-width="1.2"/>
    <text x="${graphX + 18}" y="${legY}" font-size="11.5" fill="${theme.secondary}">outlined squares = longest streak</text>

    <line x1="${panelX - 24}" y1="68" x2="${panelX - 24}" y2="${H - 26}" stroke="${theme.border}" stroke-width="1"/>

    <text x="${panelX}" y="94" font-size="28" font-weight="700" fill="${theme.text}">${esc(totalStr)}</text>
    <text x="${panelX}" y="113" font-size="11.5" fill="${theme.secondary}">total contributions · ${esc(totalRange)}</text>

    <text x="${panelX}" y="158" font-size="22" font-weight="700" fill="${theme.text}">${esc(curStr)}</text>
    <text x="${panelX}" y="176" font-size="11.5" fill="${theme.secondary}">current streak · ${esc(curRange)}</text>

    <text x="${panelX}" y="220" font-size="22" font-weight="700" fill="${theme.squares[3]}">${esc(longStr)}</text>
    <text x="${panelX}" y="238" font-size="11.5" fill="${theme.secondary}">longest streak · ${esc(longRange)}</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `Contribution Streak${ghData.isSample ? ' (Sample data)' : ''}`,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 7. PROJECTS HEADING ($ ls projects/) & PROJECT CARDS (rolling wave)
// ---------------------------------------------------------------------------

async function renderProjectsHeadingCard(config, mode) {
  const W = 1280;
  const H = 60;
  const theme = config.colors[mode];
  const textUsed = '$ ls projects/';

  const css = `
    .ph {
      animation: phWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes phWave {
      0%, 100% { opacity: 1; transform: scale(1); }
      5% { opacity: 0.2; transform: scale(0.45); }
      12% { opacity: 1; transform: scale(1); }
    }
  `;

  const dots = [];
  for (let i = 0; i < 8; i++) {
    const shade = theme.squares[Math.min(4, Math.max(1, (i % 4) + 1))];
    dots.push(
      `<rect class="ph" style="animation-delay:${sec(WAVE.projectsHeading + i * 0.22)}" x="${W - 34 - (8 - i) * 16}" y="24" width="11" height="11" rx="2.5" fill="${shade}"/>`,
    );
  }

  const body = `
    ${renderTerminalPrompt(34, 35, 'ls projects/', theme)}
    ${dots.join('')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Projects',
    textUsed,
    css,
    body,
    theme,
  });
}

async function renderProjectCard(config, project, fullWidth, mode) {
  const W = fullWidth ? 1280 : 630;
  const H = fullWidth ? 182 : 202;
  const theme = config.colors[mode];

  const padX = 34;
  const tags = project.tags ?? [];
  let textUsed = `${project.name} ${project.description} ${project.language} ${tags.join(' ')} ->`;

  const css = `
    .pwItem {
      animation: pWave ${LOOP_SEC}s ease-in-out infinite;
    }
    @keyframes pWave {
      0%, 100% { opacity: 1; transform: translateY(0); }
      4% { opacity: 0.22; transform: translateY(5px); }
      11% { opacity: 1; transform: translateY(0); }
    }
    .pm {
      animation: pmWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes pmWave {
      0%, 100% { opacity: 1; transform: scale(1); }
      4.5% { opacity: 0.2; transform: scale(0.45); }
      11% { opacity: 1; transform: scale(1); }
    }
  `;

  let mosaicSvg = '';
  if (fullWidth) {
    const rng = seededRng(`project-mosaic:${project.name}`);
    const mCols = 14;
    const mRows = 7;
    const mPitch = 16;
    const mSize = 12;
    const mStartX = W - padX - mCols * mPitch;
    const mStartY = 34;
    const rects = [];
    for (let r = 0; r < mRows; r++) {
      for (let c = 0; c < mCols; c++) {
        const rv = rng();
        const lvl = rv > 0.82 ? 3 : rv > 0.62 ? 2 : rv > 0.42 ? 1 : 0;
        const delay = sec(WAVE.projects + ((r + c) / (mRows + mCols)) * 2.2);
        rects.push(
          `<rect class="pm" style="animation-delay:${delay}" x="${mStartX + c * mPitch}" y="${mStartY + r * mPitch}" width="${mSize}" height="${mSize}" rx="2.5" fill="${theme.squares[lvl]}"/>`,
        );
      }
    }
    mosaicSvg = `<g>${rects.join('')}</g>`;
  }

  let curX = padX;
  const tagY = H - 78;
  const maxTagRight = fullWidth ? W - 280 : W - padX;
  const tagSvgs = [];

  tags.forEach((tag, idx) => {
    const tw = Math.max(54, tag.length * 8 + 20);
    if (curX + tw > maxTagRight) return;
    tagSvgs.push(`
      <g class="pwItem" style="animation-delay:${sec(WAVE.projects + 0.72 + idx * 0.28)}">
        <rect x="${curX}" y="${tagY}" width="${tw}" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${curX + tw / 2}" y="${tagY + 16}" text-anchor="middle" font-size="11.5" font-weight="400" fill="${theme.secondary}">${esc(tag)}</text>
      </g>
    `);
    curX += tw + 8;
  });

  const body = `
    <g class="pwItem" style="animation-delay:${sec(WAVE.projects)}">
      <rect x="${padX}" y="30" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
      <text x="${padX + 24}" y="43" font-size="20" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
      ${!fullWidth ? `<text x="${W - padX}" y="43" text-anchor="end" font-size="15" font-weight="700" fill="${theme.squares[3]}">-&gt;</text>` : ''}
    </g>

    <text class="pwItem" style="animation-delay:${sec(WAVE.projects + 0.4)}" x="${padX}" y="76" font-size="14.5" font-weight="400" fill="${theme.secondary}">${esc(project.description)}</text>

    ${tagSvgs.join('')}

    <g class="pwItem" style="animation-delay:${sec(WAVE.projects + 0.92 + tags.length * 0.28)}">
      <rect x="${padX}" y="${H - 36}" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="${padX + 18}" y="${H - 27}" font-size="13" font-weight="700" fill="${theme.text}">${esc(project.language)}</text>
    </g>

    ${mosaicSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} — ${project.description}`,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 8. LINK BUTTON CARDS (305 x 78 — gentle rolling wave across the 4 buttons)
// ---------------------------------------------------------------------------

async function renderLinkCard(config, link, index, mode) {
  const W = 305;
  const H = 78;
  const theme = config.colors[mode];
  const textUsed = link.name;

  const css = `
    .lnk {
      animation: lnkWave ${LOOP_SEC}s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes lnkWave {
      0%, 100% { opacity: 1; transform: scale(1); }
      5% { opacity: 0.35; transform: scale(0.9); }
      12% { opacity: 1; transform: scale(1); }
    }
  `;

  const approxTextW = link.name.length * 10;
  const iconSize = 24;
  const gap = 12;
  const totalW = iconSize + gap + approxTextW;
  const startX = Math.round((W - totalW) / 2);

  const body = `
    <g class="lnk" style="animation-delay:${sec(WAVE.links + index * 0.48)}">
      ${renderIcon(link.icon || link.name, theme.squares[3], startX, Math.round((H - iconSize) / 2), iconSize)}
      <text x="${startX + iconSize + gap}" y="${Math.round(H / 2) + 6}" font-size="16" font-weight="700" fill="${theme.text}">${esc(link.name)}</text>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: link.name,
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// 9. FOOTER CARD (1280 x 122 — rolling progress wave, never blank)
// ---------------------------------------------------------------------------

async function renderFooterCard(config, mode) {
  const W = 1280;
  const H = 122;
  const theme = config.colors[mode];

  const barCount = 52;
  const startX = 34;
  const barY = 54;
  const pitch = 23.4;
  const size = 17.5;

  const css = `
    .fb2 { animation: fbWave2 ${LOOP_SEC}s ease-in-out infinite; }
    @keyframes fbWave2 {
      0%, 100% { fill: ${theme.squares[2]}; }
      4% { fill: ${theme.squares[0]}; }
      11% { fill: ${theme.squares[2]}; }
    }
    .fb3 { animation: fbWave3 ${LOOP_SEC}s ease-in-out infinite; }
    @keyframes fbWave3 {
      0%, 100% { fill: ${theme.squares[3]}; }
      4% { fill: ${theme.squares[0]}; }
      11% { fill: ${theme.squares[3]}; }
    }
    .fb4 { animation: fbWave4 ${LOOP_SEC}s ease-in-out infinite; }
    @keyframes fbWave4 {
      0%, 100% { fill: ${theme.squares[4]}; }
      4% { fill: ${theme.squares[0]}; }
      11% { fill: ${theme.squares[4]}; }
    }
    .utd {
      animation: utdWave ${LOOP_SEC}s ease-in-out infinite;
    }
    @keyframes utdWave {
      0%, 100% { opacity: 1; }
      5% { opacity: 0.35; }
      12% { opacity: 1; }
    }
  `;

  const barRects = [];
  for (let i = 0; i < barCount; i++) {
    const bx = (startX + i * pitch).toFixed(1);
    const delay = sec(WAVE.footer + i * 0.044);
    const lvl = i >= barCount - 6 ? 4 : i >= barCount - 18 ? 3 : 2;
    barRects.push(
      `<rect class="fb${lvl}" style="animation-delay:${delay}" x="${bx}" y="${barY}" width="${size}" height="${size}" rx="3" fill="${theme.squares[lvl]}"/>`,
    );
  }

  const textUsed = '$ git push origin main Everything up-to-date ';

  const body = `
    ${renderTerminalPrompt(34, 38, 'git push origin main', theme)}
    <g>${barRects.join('')}</g>
    <text class="utd" style="animation-delay:${sec(WAVE.footer + barCount * 0.044)}" x="34" y="99" font-size="13.5" font-weight="400" fill="${theme.secondary}">Everything up-to-date</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'git push origin main — Everything up-to-date',
    textUsed,
    css,
    body,
    theme,
  });
}

// ---------------------------------------------------------------------------
// README.md Generator (with content-hash cache busting)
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

  sections.push(
    `<p align="center">\n${pictureTag('header', `${config.name} — ${config.role}, ${config.location}`, '100%', hashes)}\n</p>`,
  );

  sections.push(
    `<p align="center">\n${pictureTag('about', `About ${config.name} commit history`, '100%', hashes)}\n</p>`,
  );

  sections.push(
    `<p align="center">\n${pictureTag('stack', `Tech stack: ${config.stack.join(', ')}`, '100%', hashes)}\n</p>`,
  );

  sections.push(
    [
      '<p align="center">',
      pictureTag('stats', `${config.username} GitHub statistics`, '49%', hashes),
      pictureTag('languages', `${config.username} top programming languages`, '49%', hashes),
      '</p>',
    ].join('\n'),
  );

  sections.push(
    `<p align="center">\n${pictureTag('streak', `${config.username} GitHub contribution streak`, '100%', hashes)}\n</p>`,
  );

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

  if (links.length > 0) {
    const linkTags = links.map((l, idx) => {
      const base = `link-${idx}-${slugify(l.name)}`;
      return linkedPictureTag(l.url, base, `${l.name} profile link`, '23%', hashes);
    });
    sections.push(`<p align="center">\n${linkTags.join('\n')}\n</p>`);
  }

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
