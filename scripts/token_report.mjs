#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

function summarizeTranscript(filePath) {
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
        .slice(0, 60);
      current = { prompt, input: 0, cache: 0, output: 0, calls: 0 };
      turns.push(current);
    } else if (entry.type === 'PLANNER_RESPONSE') {
      if (!current) {
        current = { prompt: '(init)', input: 0, cache: 0, output: 0, calls: 0 };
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
      if (entry.model) lastModel = entry.model;
    }
  }

  const valid = turns.filter((t) => t.calls > 0);
  const id = path.basename(path.dirname(path.dirname(path.dirname(filePath))));
  const { limit: contextLimit, known: contextLimitKnown } = getModelLimit(lastModel);
  return {
    id,
    lastTs,
    model: lastModel,
    contextUsed: lastCallContext,
    contextLimit,
    contextLimitKnown,
    turns: valid,
    input: valid.reduce((s, t) => s + t.input, 0),
    cache: valid.reduce((s, t) => s + t.cache, 0),
    output: valid.reduce((s, t) => s + t.output, 0),
    calls: valid.reduce((s, t) => s + t.calls, 0),
  };
}

const args = process.argv.slice(2);
const tIdx = args.indexOf('--transcript');
const rIdx = args.indexOf('--recent');

if (tIdx !== -1 && args[tIdx + 1]) {
  const filePath = args[tIdx + 1];
  if (!fs.existsSync(filePath)) {
    console.log(`Transcript not found: ${filePath}`);
    process.exit(0);
  }
  const s = summarizeTranscript(filePath);
  const total = s.input + s.cache + s.output;
  const ctxPct = s.contextLimit > 0 ? ((s.contextUsed / s.contextLimit) * 100).toFixed(1) : '0.0';
  const limitPrefix = s.contextLimitKnown ? '' : '~';
  console.log(`Conversation: ${s.id}${s.model ? ` (${s.model})` : ''}`);
  console.log(`Context: ${fmt(s.contextUsed)} / ${limitPrefix}${fmt(s.contextLimit)} tok (${ctxPct}%)`);
  console.log(`Total: Input ${fmt(s.input)} | Cache ${fmt(s.cache)} | Output ${fmt(s.output)} | All ${fmt(total)} (${s.calls} calls)\n`);
  console.log('| Turn | Calls | Input | Cache | Output | Total | Prompt |');
  console.log('| ---: | ---: | ---: | ---: | ---: | ---: | :--- |');
  s.turns.forEach((t, idx) => {
    const ttot = t.input + t.cache + t.output;
    console.log(`| ${idx + 1} | ${t.calls} | ${fmt(t.input)} | ${fmt(t.cache)} | ${fmt(t.output)} | ${fmt(ttot)} | ${t.prompt} |`);
  });
  process.exit(0);
}

const recent = rIdx !== -1 && args[rIdx + 1] ? Number(args[rIdx + 1]) : 10;
const brainDir = process.env.ANTIGRAVITY_BRAIN_DIR || path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
if (!fs.existsSync(brainDir)) {
  console.log('No brain directory found.');
  process.exit(0);
}

const files = fs.readdirSync(brainDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => path.join(brainDir, d.name, '.system_generated', 'logs', 'transcript.jsonl'))
  .filter((p) => fs.existsSync(p))
  .map((p) => ({ p, mtime: fs.statSync(p).mtimeMs }))
  .sort((a, b) => b.mtime - a.mtime);

console.log(`Recent ${Math.min(recent, files.length)} conversations:\n`);
console.log('| Conversation | Turns | Calls | Input | Cache | Output | Total | Updated |');
console.log('| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |');
for (const item of files.slice(0, recent)) {
  const s = summarizeTranscript(item.p);
  if (s.turns.length === 0) continue;
  const tot = s.input + s.cache + s.output;
  console.log(
    `| \`${s.id.slice(0, 8)}\` | ${s.turns.length} | ${s.calls} | ` +
      `${fmt(s.input)} | ${fmt(s.cache)} | ${fmt(s.output)} | ${fmt(tot)} | ${s.lastTs.slice(0, 16)} |`
  );
}

