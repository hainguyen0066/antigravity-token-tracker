import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'dist');
fs.mkdirSync(outDir, { recursive: true });

const res = await esbuild.build({
  entryPoints: [path.join(__dirname, 'ui', 'client.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
});

const js = res.outputFiles[0].text;
const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Token Tracker</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 14px;
    background: var(--color-background-primary, #ffffff);
    color: var(--color-text-primary, #1f2328);
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
    font-size: 13px;
    line-height: 1.45;
  }
  .header { margin-bottom: 14px; }
  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  h2 { margin: 0; font-size: 15px; font-weight: 600; }
  .controls { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  select { max-width: 280px; text-overflow: ellipsis; }
  select, button {
    background: var(--color-background-secondary, #f6f8fa);
    color: var(--color-text-primary, #1f2328);
    border: 1px solid var(--color-border-primary, #d0d7de);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
  }
  button:disabled { opacity: 0.6; cursor: default; }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 8px;
  }
  .card {
    background: var(--color-background-secondary, #f6f8fa);
    border: 1px solid var(--color-border-secondary, #e5e7eb);
    border-radius: 8px;
    padding: 10px 12px;
  }
  .card .label { font-size: 11px; color: var(--color-text-secondary, #656d76); }
  .card .val { font-size: 16px; font-weight: 600; margin: 2px 0; font-variant-numeric: tabular-nums; }
  .card .sub { font-size: 11px; color: var(--color-text-tertiary, #8c959f); }
  .ctx-box {
    margin-top: 8px;
    background: var(--color-background-secondary, #f6f8fa);
    border: 1px solid var(--color-border-secondary, #e5e7eb);
    border-radius: 8px;
    padding: 10px 12px;
  }
  .ctx-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    margin-bottom: 6px;
    flex-wrap: wrap;
  }
  .ctx-model {
    font-size: 11px;
    color: var(--color-text-secondary, #656d76);
    background: var(--color-background-tertiary, #eaeef2);
    padding: 1px 6px;
    border-radius: 4px;
    margin-left: 6px;
  }
  .ctx-bar-wrap {
    height: 7px;
    width: 100%;
    background: var(--color-background-tertiary, #eaeef2);
    border-radius: 4px;
    overflow: hidden;
  }
  .ctx-bar { height: 100%; border-radius: 4px; transition: width 0.2s ease; }
  .ctx-ok { background: var(--color-text-info, #0969da); }
  .ctx-warn { background: #d97706; }
  .ctx-crit { background: var(--color-text-danger, #cf222e); }
  .ctx-hint { margin-top: 5px; font-size: 11px; color: var(--color-text-danger, #cf222e); }
  .rollup-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-top: 8px;
  }
  .rollup-item {
    background: var(--color-background-secondary, #f6f8fa);
    border: 1px solid var(--color-border-secondary, #e5e7eb);
    border-radius: 8px;
    padding: 7px 10px;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px;
  }
  .rollup-item .r-label { font-size: 11px; color: var(--color-text-secondary, #656d76); }
  .rollup-item .r-val { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .turn-model {
    display: inline-block;
    font-size: 10px;
    color: var(--color-text-secondary, #656d76);
    background: var(--color-background-tertiary, #eaeef2);
    padding: 0 5px;
    border-radius: 4px;
    margin-top: 2px;
  }
  .table-wrap {
    overflow-x: auto;
    border: 1px solid var(--color-border-secondary, #e5e7eb);
    border-radius: 8px;
  }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td {
    padding: 8px 10px;
    border-bottom: 1px solid var(--color-border-secondary, #e5e7eb);
    text-align: left;
  }
  th {
    background: var(--color-background-secondary, #f6f8fa);
    color: var(--color-text-secondary, #656d76);
    font-weight: 600;
  }
  tr:last-child td { border-bottom: none; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .muted { color: var(--color-text-secondary, #656d76); }
  .strong { font-weight: 600; }
  .prompt { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar-wrap {
    margin-top: 3px;
    height: 4px;
    width: 72px;
    margin-left: auto;
    background: var(--color-background-tertiary, #eaeef2);
    border-radius: 2px;
    overflow: hidden;
  }
  .bar { height: 100%; background: var(--color-text-info, #0969da); border-radius: 2px; }
  .empty { padding: 24px; text-align: center; color: var(--color-text-secondary, #656d76); }
  .error { color: var(--color-text-danger, #cf222e); }
</style>
</head>
<body>
<div id="root"><div class="empty">Đang khởi tạo...</div></div>
<script>${js}</script>
</body>
</html>`;

fs.writeFileSync(path.join(outDir, 'app.html'), html, 'utf8');
console.log('Built dist/app.html:', html.length, 'bytes');

await esbuild.build({
  entryPoints: [path.join(__dirname, 'index.js')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  minify: true,
  outfile: path.join(outDir, 'server.cjs'),
  banner: {
    js: 'const __importMetaUrl = require("url").pathToFileURL(__filename).href;',
  },
  define: {
    'import.meta.url': '__importMetaUrl',
  },
});
console.log('Built dist/server.cjs');

