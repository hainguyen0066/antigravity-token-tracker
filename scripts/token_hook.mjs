#!/usr/bin/env node
import fs from 'node:fs';

function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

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

    if (entry.type === 'USER_INPUT' && entry.source === 'USER_EXPLICIT') {
      current = { input: 0, cache: 0, output: 0, calls: 0, model: '' };
      turns.push(current);
    } else if (entry.type === 'PLANNER_RESPONSE') {
      if (!current) {
        current = { input: 0, cache: 0, output: 0, calls: 0, model: '' };
        turns.push(current);
      }
      const inTok = Number(entry.input_tokens || 0);
      const cacheTok = Number(entry.cache_read_tokens || 0);
      const outTok = Number(entry.output_tokens || 0);
      current.input += inTok;
      current.cache += cacheTok;
      current.output += outTok;
      current.calls += 1;
      lastCallContext = inTok + cacheTok + outTok;
      if (entry.model) current.model = entry.model;
    }
  }

  return { turns: turns.filter((t) => t.calls > 0), lastCallContext };
}

let rawStdin = '';
try {
  rawStdin = fs.readFileSync(0, 'utf8');
} catch {
  process.stdout.write('{}');
  process.exit(0);
}

let payload;
try {
  payload = JSON.parse(rawStdin);
} catch {
  process.stdout.write('{}');
  process.exit(0);
}

if (Number(payload?.invocationNum || 0) !== 0) {
  process.stdout.write('{}');
  process.exit(0);
}

const transcriptPath = payload?.transcriptPath || '';
if (!transcriptPath || !fs.existsSync(transcriptPath)) {
  process.stdout.write('{}');
  process.exit(0);
}

const { turns, lastCallContext } = parseTranscript(transcriptPath);
if (turns.length === 0) {
  process.stdout.write('{}');
  process.exit(0);
}

const last = turns[turns.length - 1];
const lastTotal = last.input + last.cache + last.output;
const sessIn = turns.reduce((s, t) => s + t.input, 0);
const sessCache = turns.reduce((s, t) => s + t.cache, 0);
const sessOut = turns.reduce((s, t) => s + t.output, 0);
const sessTotal = sessIn + sessCache + sessOut;
const sessCalls = turns.reduce((s, t) => s + t.calls, 0);
const { limit: ctxLimit, known: ctxKnown } = getModelLimit(last.model);
const ctxPct = ctxLimit > 0 ? ((lastCallContext / ctxLimit) * 100).toFixed(1) : '0.0';
const limitPrefix = ctxKnown ? '' : '~';

const modelLabel = last.model ? ` · \`${last.model}\`` : '';
const markdown =
  `**Token Usage** (Turn #${turns.length}${modelLabel})\n` +
  `- **Context**: \`${fmt(lastCallContext)}\` / \`${limitPrefix}${fmt(ctxLimit)}\` tok (**${ctxPct}%**)\n` +
  `- **Last turn** (${last.calls} call${last.calls > 1 ? 's' : ''}): ` +
  `Input \`${fmt(last.input)}\` + Cache \`${fmt(last.cache)}\` + Output \`${fmt(last.output)}\` = **\`${fmt(lastTotal)}\`**\n` +
  `- **Session total** (${turns.length} turn${turns.length > 1 ? 's' : ''}, ${sessCalls} calls): ` +
  `Input \`${fmt(sessIn)}\` + Cache \`${fmt(sessCache)}\` + Output \`${fmt(sessOut)}\` = **\`${fmt(sessTotal)}\`**`;

process.stdout.write(
  JSON.stringify({
    injectSteps: [
      {
        systemMessage: {
          systemMessage: '',
          metadata: { user_markdown: markdown },
        },
      },
    ],
    terminationBehavior: '',
  })
);

