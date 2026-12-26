import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CARDS_DIR = path.join(ROOT, 'profile', 'cards');
const README_PATH = path.join(ROOT, 'README.md');
const PORT = Number(process.env.PORT || 4173);

function renderPreviewHtml(readmeHtml, mode) {
  const isDark = mode === 'dark';
  // Rewrite <picture> blocks to force light or dark src for the preview pane
  const forced = readmeHtml.replace(/<picture>[\s\S]*?<\/picture>/g, (block) => {
    const match = block.match(
      isDark
        ? /<source[^>]*prefers-color-scheme:\s*dark[^>]*srcset="([^"]+)"/
        : /<source[^>]*prefers-color-scheme:\s*light[^>]*srcset="([^"]+)"/,
    );
    const imgMatch = block.match(/<img[^>]*alt="([^"]*)"[^>]*width="([^"]*)"/);
    const src = match ? match[1] : '';
    const alt = imgMatch ? imgMatch[1] : '';
    const width = imgMatch ? imgMatch[2] : '100%';
    return `<img src="/${src}" alt="${alt}" width="${width}" />`;
  });
  return forced;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/' || urlPath === '/index.html') {
      const readme = await readFile(README_PATH, 'utf8');
      const lightBody = renderPreviewHtml(readme, 'light');
      const darkBody = renderPreviewHtml(readme, 'dark');

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Kira-2411 Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #161b22;
      color: #e6edf3;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      background: #0d1117;
      border-bottom: 1px solid #30363d;
    }
    header h1 {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
    }
    .controls {
      display: flex;
      gap: 8px;
    }
    button {
      padding: 6px 14px;
      border-radius: 6px;
      border: 1px solid #30363d;
      background: #21262d;
      color: #e6edf3;
      font-size: 13px;
      cursor: pointer;
    }
    button.active {
      background: #e1141a;
      border-color: #e1141a;
      color: #fff;
    }
    main {
      display: flex;
      flex-direction: column;
      gap: 32px;
      padding: 28px 20px 60px;
      align-items: center;
    }
    .pane {
      width: 100%;
      max-width: 960px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #30363d;
    }
    .pane-label {
      padding: 10px 18px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      border-bottom: 1px solid #30363d;
      display: flex;
      justify-content: space-between;
    }
    .pane.light {
      background: #ffffff;
      color: #1f2328;
    }
    .pane.light .pane-label {
      background: #f6f8fa;
      border-bottom-color: #d0d7de;
      color: #57606a;
    }
    .pane.dark {
      background: #0d1117;
      color: #e6edf3;
    }
    .pane.dark .pane-label {
      background: #161b22;
      color: #8b949e;
    }
    .readme-frame {
      width: 100%;
      max-width: 896px; /* GitHub profile README container width */
      margin: 0 auto;
      padding: 24px 16px;
    }
    .readme-frame p {
      margin: 0 0 12px 0;
      line-height: 0;
    }
    .readme-frame a {
      text-decoration: none;
    }
    .readme-frame img {
      display: inline-block;
      vertical-align: top;
      max-width: 100%;
      height: auto;
    }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header>
    <h1>Kira-2411 / README.md — GitHub Width Preview (896px)</h1>
    <div class="controls">
      <button id="btn-both" class="active" onclick="setView('both')">Both</button>
      <button id="btn-light" onclick="setView('light')">Light</button>
      <button id="btn-dark" onclick="setView('dark')">Dark</button>
    </div>
  </header>
  <main>
    <section id="pane-light" class="pane light">
      <div class="pane-label">
        <span>Light Mode (prefers-color-scheme: light)</span>
        <span>GitHub README width: 896px</span>
      </div>
      <div class="readme-frame">${lightBody}</div>
    </section>

    <section id="pane-dark" class="pane dark">
      <div class="pane-label">
        <span>Dark Mode (prefers-color-scheme: dark)</span>
        <span>GitHub README width: 896px</span>
      </div>
      <div class="readme-frame">${darkBody}</div>
    </section>
  </main>
  <script>
    function setView(mode) {
      document.getElementById('pane-light').classList.toggle('hidden', mode === 'dark');
      document.getElementById('pane-dark').classList.toggle('hidden', mode === 'light');
      ['both', 'light', 'dark'].forEach(m => {
        document.getElementById('btn-' + m).classList.toggle('active', m === mode);
      });
    }
  </script>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const fileName = path.basename(urlPath);
      const svgPath = path.join(CARDS_DIR, fileName);
      const svg = await readFile(svgPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(svg);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
