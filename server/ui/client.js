import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Token Tracker', version: '1.0.0' }, {});

let state = {
  selectedId: null,
  conversations: [],
  detail: null,
  rollups: null,
  loading: false,
  copied: false,
  error: null,
};

function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function fmtShort(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
  if (num >= 1_000) return Math.round(num / 1_000) + 'k';
  return String(num);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render() {
  const root = document.getElementById('root');
  if (!root) return;

  if (state.error) {
    root.innerHTML = `<div class="empty error">${escapeHtml(state.error)}</div>`;
    return;
  }

  if (!state.detail && state.loading) {
    root.innerHTML = `<div class="empty">Đang tải dữ liệu token...</div>`;
    return;
  }

  if (!state.detail) {
    root.innerHTML = `<div class="empty">Chưa có dữ liệu hội thoại nào.</div>`;
    return;
  }

  const d = state.detail;
  const total = d.input + d.cache + d.output;
  const cacheHitPct = d.input + d.cache > 0 ? ((d.cache / (d.input + d.cache)) * 100).toFixed(1) : '0.0';
  const ctxUsed = Number(d.contextUsed || 0);
  const ctxLimit = Number(d.contextLimit || 1000000);
  const ctxPct = ctxLimit > 0 ? Math.min(100, (ctxUsed / ctxLimit) * 100) : 0;
  const ctxClass = ctxPct >= 85 ? 'ctx-crit' : ctxPct >= 65 ? 'ctx-warn' : 'ctx-ok';
  const ctxHint =
    ctxPct >= 85
      ? '<div class="ctx-hint">Context sắp đầy — nên dùng /compact hoặc mở hội thoại mới.</div>'
      : '';
  const modelBadge = d.model
    ? `<span class="ctx-model">${escapeHtml(d.model)}</span>`
    : '';
  const limitPrefix = d.contextLimitKnown === false ? '~' : '';
  const maxTurnTotal = Math.max(
    1,
    ...(d.turns || []).map((t) => t.input + t.cache + t.output)
  );

  const options = (state.conversations || [])
    .map((c) => {
      const sel = c.id === d.id ? 'selected' : '';
      const rawTitle = String(c.title || '').trim();
      const shortTitle = rawTitle ? `"${rawTitle.slice(0, 28)}${rawTitle.length > 28 ? '…' : ''}" · ` : '';
      const label = `${c.id.slice(0, 8)} · ${shortTitle}${fmtShort(c.total)} tok (${c.turnsCount})`;
      return `<option value="${escapeHtml(c.id)}" ${sel}>${escapeHtml(label)}</option>`;
    })
    .join('');

  const uniqueModels = new Set((d.turns || []).map((t) => t.model).filter(Boolean));
  const hasMultiModel = uniqueModels.size > 1;

  const rows = (d.turns || [])
    .map((t, i) => {
      const tTotal = t.input + t.cache + t.output;
      const pct = Math.max(2, Math.round((tTotal / maxTurnTotal) * 100));
      const prevModel = i > 0 ? d.turns[i - 1].model : '';
      const showTurnModel = t.model && (hasMultiModel ? i === 0 || t.model !== prevModel : false);
      const modelTag = showTurnModel
        ? `<div><span class="turn-model">${escapeHtml(t.model)}</span></div>`
        : '';
      return `
        <tr>
          <td class="num">#${i + 1}</td>
          <td class="prompt" title="${escapeHtml(t.prompt)}">
            <div>${escapeHtml(t.prompt || '(empty)')}</div>
            ${modelTag}
          </td>
          <td class="num">${t.calls}</td>
          <td class="num">${fmt(t.input)}</td>
          <td class="num muted">${fmt(t.cache)}</td>
          <td class="num">${fmt(t.output)}</td>
          <td class="num strong">
            <div>${fmt(tTotal)}</div>
            <div class="bar-wrap"><div class="bar" style="width:${pct}%"></div></div>
          </td>
        </tr>
      `;
    })
    .join('');

  const r = state.rollups || {};
  const rollupHtml = state.rollups
    ? `
      <div class="rollup-row">
        <div class="rollup-item" title="Tổng token qua ${r.last5h?.calls || 0} calls trong 5 giờ qua">
          <span class="r-label">5h qua</span>
          <span class="r-val">${fmtShort(r.last5h?.total)} tok</span>
        </div>
        <div class="rollup-item" title="Tổng token qua ${r.today?.calls || 0} calls hôm nay">
          <span class="r-label">Hôm nay</span>
          <span class="r-val">${fmtShort(r.today?.total)} tok</span>
        </div>
        <div class="rollup-item" title="Tổng token qua ${r.last7d?.calls || 0} calls trong 7 ngày qua">
          <span class="r-label">7 ngày</span>
          <span class="r-val">${fmtShort(r.last7d?.total)} tok</span>
        </div>
      </div>`
    : '';

  root.innerHTML = `
    <div class="header">
      <div class="title-row">
        <h2>Token Tracker</h2>
        <div class="controls">
          <select id="conv-select">${options}</select>
          <button id="copy-md-btn">${state.copied ? 'Copied!' : 'Copy MD'}</button>
          <button id="export-csv-btn">CSV</button>
          <button id="refresh-btn" ${state.loading ? 'disabled' : ''}>${state.loading ? '...' : 'Refresh'}</button>
        </div>
      </div>
      <div class="cards">
        <div class="card">
          <div class="label">Tổng cộng</div>
          <div class="val">${fmt(total)}</div>
          <div class="sub">${(d.turns || []).length} lượt · ${d.calls} calls</div>
        </div>
        <div class="card">
          <div class="label">Input (mới)</div>
          <div class="val">${fmt(d.input)}</div>
          <div class="sub">Uncached</div>
        </div>
        <div class="card">
          <div class="label">Cache Read</div>
          <div class="val">${fmt(d.cache)}</div>
          <div class="sub">Cache Hit: ${cacheHitPct}%</div>
        </div>
        <div class="card">
          <div class="label">Output</div>
          <div class="val">${fmt(d.output)}</div>
          <div class="sub">Model trả lời</div>
        </div>
      </div>
      ${rollupHtml}
      <div class="ctx-box">
        <div class="ctx-top">
          <div><span class="strong">Context hiện tại</span>${modelBadge}</div>
          <div class="num"><span class="strong">${fmt(ctxUsed)}</span> / ${limitPrefix}${fmt(ctxLimit)} tok (${ctxPct.toFixed(1)}%)</div>
        </div>
        <div class="ctx-bar-wrap">
          <div class="ctx-bar ${ctxClass}" style="width:${Math.max(1, ctxPct).toFixed(1)}%"></div>
        </div>
        ${ctxHint}
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th class="num">Lượt</th>
            <th>Prompt</th>
            <th class="num">Calls</th>
            <th class="num">Input</th>
            <th class="num">Cache</th>
            <th class="num">Output</th>
            <th class="num">Tổng</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="7" class="empty">Chưa có lượt nào</td></tr>'}</tbody>
      </table>
    </div>
  `;

  document.getElementById('refresh-btn')?.addEventListener('click', () => {
    refreshData(state.selectedId);
  });
  document.getElementById('conv-select')?.addEventListener('change', (e) => {
    refreshData(e.target.value);
  });
  document.getElementById('copy-md-btn')?.addEventListener('click', () => {
    copyMarkdownReport(d);
  });
  document.getElementById('export-csv-btn')?.addEventListener('click', () => {
    exportCsvReport(d);
  });
}

function buildMarkdownReport(d) {
  const total = d.input + d.cache + d.output;
  const cacheHit = d.input + d.cache > 0 ? ((d.cache / (d.input + d.cache)) * 100).toFixed(1) : '0.0';
  const lines = [
    `### Token Tracker · \`${d.id.slice(0, 8)}\`${d.model ? ` (${d.model})` : ''}`,
    `- **Total**: ${fmt(total)} tok (${(d.turns || []).length} turns, ${d.calls} calls) | **Cache Hit**: ${cacheHit}%`,
    `- **Context**: ${fmt(d.contextUsed || 0)} / ${fmt(d.contextLimit || 1000000)} tok`,
    '',
    '| Turn | Calls | Input | Cache | Output | Total | Prompt |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | :--- |',
  ];
  (d.turns || []).forEach((t, i) => {
    const tTotal = t.input + t.cache + t.output;
    const p = String(t.prompt || '').replace(/\|/g, '\\|');
    lines.push(`| #${i + 1} | ${t.calls} | ${fmt(t.input)} | ${fmt(t.cache)} | ${fmt(t.output)} | ${fmt(tTotal)} | ${p} |`);
  });
  return lines.join('\n');
}

async function copyMarkdownReport(d) {
  const text = buildMarkdownReport(d);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  state.copied = true;
  render();
  setTimeout(() => {
    state.copied = false;
    render();
  }, 1500);
}

function exportCsvReport(d) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Turn,Model,Calls,Input,Cache,Output,Total,Prompt'];
  (d.turns || []).forEach((t, i) => {
    const tTotal = t.input + t.cache + t.output;
    lines.push([i + 1, esc(t.model || d.model || ''), t.calls, t.input, t.cache, t.output, tTotal, esc(t.prompt)].join(','));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `token-tracker-${d.id.slice(0, 8)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function refreshData(conversationId) {
  state.loading = true;
  state.error = null;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_get_token_stats',
      arguments: conversationId ? { conversationId } : {},
    });
    if (res?.structuredContent) {
      applyPayload(res.structuredContent);
    }
  } catch (err) {
    state.error = err?.message || String(err);
  } finally {
    state.loading = false;
    render();
  }
}

function applyPayload(sc) {
  if (!sc) return;
  state.conversations = sc.conversations || [];
  state.detail = sc.detail || null;
  state.rollups = sc.rollups || null;
  state.selectedId = sc.detail?.id || null;
}

app.ontoolinput = () => {
  state.loading = true;
  render();
};

app.ontoolresult = (result) => {
  state.loading = false;
  state.error = null;
  if (result?.structuredContent) {
    applyPayload(result.structuredContent);
  }
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

(async () => {
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (!state.detail) {
    await refreshData(null);
  }
})();

