import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://token-tracker/app.html';
const APP_HTML_PATH = fs.existsSync(path.join(__dirname, 'app.html'))
  ? path.join(__dirname, 'app.html')
  : path.join(__dirname, 'dist', 'app.html');
const BRAIN_DIR = process.env.ANTIGRAVITY_BRAIN_DIR || path.join(os.homedir(), '.gemini', 'antigravity', 'brain');

const MODEL_LIMIT_RULES = [
  [/gemini-1\.5-pro/i, 2_000_000],
  [/gemini-/i, 1_000_000],
  [/claude-.*1m/i, 1_000_000],
  [/claude-/i, 200_000],
  [/gpt-5/i, 400_000],
  [/\bo[134]-/i, 200_000],
  [/gpt-4\.1/i, 1_000_000],
  [/gpt-4/i, 128_000],
];

function getModelLimit(model) {
  if (!model) return { limit: 1_000_000, known: false };
  for (const [pattern, limit] of MODEL_LIMIT_RULES) {
    if (pattern.test(model)) return { limit, known: true };
  }
  return { limit: 1_000_000, known: false };
}

function parseTranscript(filePath) {
  const turns = [];
  let current = null;
  let lastTs = '';
  let lastModel = '';
  let lastCallContext = 0;

  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }

    if (entry.created_at) lastTs = entry.created_at;

    if (entry.type === 'USER_INPUT' && entry.source === 'USER_EXPLICIT') {
      const prompt = String(entry.content || '')
        .replace(/^<USER_REQUEST>\n?/, '')
        .split('\n</USER_REQUEST>')[0]
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      current = { prompt, input: 0, cache: 0, output: 0, calls: 0, model: '', ts: entry.created_at || '' };
      turns.push(current);
    } else if (entry.type === 'PLANNER_RESPONSE') {
      if (!current) {
        current = { prompt: '(init)', input: 0, cache: 0, output: 0, calls: 0, model: '', ts: entry.created_at || '' };
        turns.push(current);
      }
      const inTok = Number(entry.input_tokens || 0);
      const cacheTok = Number(entry.cache_read_tokens || 0);
      const outTok = Number(entry.output_tokens || 0);
      current.input += inTok;
      current.cache += cacheTok;
      current.output += outTok;
      current.calls += 1;
      if (entry.created_at) current.ts = entry.created_at;
      lastCallContext = inTok + cacheTok + outTok;
      if (entry.model) {
        current.model = entry.model;
        lastModel = entry.model;
      }
    }
  }

  const validTurns = turns.filter((t) => t.calls > 0);
  const id = path.basename(path.dirname(path.dirname(path.dirname(filePath))));
  const input = validTurns.reduce((s, t) => s + t.input, 0);
  const cache = validTurns.reduce((s, t) => s + t.cache, 0);
  const output = validTurns.reduce((s, t) => s + t.output, 0);
  const calls = validTurns.reduce((s, t) => s + t.calls, 0);
  const { limit: contextLimit, known: contextLimitKnown } = getModelLimit(lastModel);

  return {
    id,
    lastTs,
    title: validTurns[0]?.prompt || '',
    model: lastModel,
    contextUsed: lastCallContext,
    contextLimit,
    contextLimitKnown,
    input,
    cache,
    output,
    calls,
    turns: validTurns,
  };
}

function emptyBucket() {
  return { total: 0, input: 0, cache: 0, output: 0, calls: 0 };
}

function addToBucket(bucket, inTok, cacheTok, outTok) {
  bucket.input += inTok;
  bucket.cache += cacheTok;
  bucket.output += outTok;
  bucket.total += inTok + cacheTok + outTok;
  bucket.calls += 1;
}

function computeRollups(dirs) {
  const now = Date.now();
  const cutoff5h = now - 5 * 3600 * 1000;
  const cutoff7d = now - 7 * 24 * 3600 * 1000;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const cutoffToday = startOfToday.getTime();

  const last5h = emptyBucket();
  const today = emptyBucket();
  const last7d = emptyBucket();

  for (const item of dirs) {
    if (item.mtime < Math.min(cutoff7d, cutoffToday)) break;
    let content = '';
    try {
      content = fs.readFileSync(item.transcriptPath, 'utf8');
    } catch {
      continue;
    }
    for (const rawLine of content.split('\n')) {
      const line = rawLine.trim();
      if (!line || !line.includes('"PLANNER_RESPONSE"')) continue;
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      if (entry.type !== 'PLANNER_RESPONSE') continue;
      const ts = entry.created_at ? Date.parse(entry.created_at) : item.mtime;
      if (Number.isNaN(ts)) continue;

      const inTok = Number(entry.input_tokens || 0);
      const cacheTok = Number(entry.cache_read_tokens || 0);
      const outTok = Number(entry.output_tokens || 0);

      if (ts >= cutoff5h) addToBucket(last5h, inTok, cacheTok, outTok);
      if (ts >= cutoffToday) addToBucket(today, inTok, cacheTok, outTok);
      if (ts >= cutoff7d) addToBucket(last7d, inTok, cacheTok, outTok);
    }
  }

  return { last5h, today, last7d };
}

function getStats(conversationId) {
  if (!fs.existsSync(BRAIN_DIR)) {
    return { conversations: [], detail: null, rollups: { last5h: emptyBucket(), today: emptyBucket(), last7d: emptyBucket() } };
  }

  const dirs = fs.readdirSync(BRAIN_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({
      id: d.name,
      transcriptPath: path.join(BRAIN_DIR, d.name, '.system_generated', 'logs', 'transcript.jsonl'),
    }))
    .filter((item) => fs.existsSync(item.transcriptPath))
    .map((item) => ({
      ...item,
      mtime: fs.statSync(item.transcriptPath).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime);

  const rollups = computeRollups(dirs);
  const conversations = [];
  let detail = null;

  for (const item of dirs.slice(0, 20)) {
    const parsed = parseTranscript(item.transcriptPath);
    if (parsed.turns.length === 0) continue;
    conversations.push({
      id: parsed.id,
      title: parsed.title,
      turnsCount: parsed.turns.length,
      calls: parsed.calls,
      total: parsed.input + parsed.cache + parsed.output,
      lastTs: parsed.lastTs,
    });
    if ((conversationId && parsed.id === conversationId) || (!conversationId && !detail)) {
      detail = parsed;
    }
  }

  if (!detail && conversationId) {
    const target = dirs.find((d) => d.id === conversationId);
    if (target) detail = parseTranscript(target.transcriptPath);
  }

  return { conversations, detail, rollups };
}

const server = new McpServer({
  name: 'token-tracker',
  version: '1.0.0',
});

server.registerResource(
  'token-tracker-ui',
  APP_URI,
  {
    mimeType: 'text/html;profile=mcp-app',
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  }
);

server.registerTool(
  'open_token_tracker',
  {
    title: 'Token Tracker',
    description: 'Open the Token Tracker UI panel showing token usage per turn and across recent conversations.',
    inputSchema: {
      conversationId: z.string().optional().describe('Optional conversation ID to inspect'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Token Tracker' },
          { type: 'global', title: 'Token Tracker' },
        ],
      },
    },
  },
  async ({ conversationId }) => {
    const stats = getStats(conversationId);
    const d = stats.detail;
    const summary = d
      ? `Conversation ${d.id.slice(0, 8)}: ${d.turns.length} turns, ${(d.input + d.cache + d.output).toLocaleString('en-US')} total tokens.`
      : 'No conversation token data found yet.';
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: stats,
    };
  }
);

server.registerTool(
  'app_get_token_stats',
  {
    title: 'Get Token Stats',
    description: 'App-only tool to refresh or switch conversations in Token Tracker UI.',
    inputSchema: {
      conversationId: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ conversationId }) => {
    const stats = getStats(conversationId);
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: stats,
    };
  }
);

const transport = new StdioServerTransport();
server.connect(transport).catch((err) => {
  console.error(err);
  process.exit(1);
});

