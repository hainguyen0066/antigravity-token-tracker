# Token Tracker for Antigravity

Track Antigravity token usage (`input_tokens`, `cache_read_tokens`, `output_tokens`) per chat turn and across conversations — with **zero extra tokens** added to the model context.

## Features

- **Interactive Dashboard (`MCP App`)**: Available in the **Side Pane (`+` → Token Tracker)** and **Left Sidebar (Token Tracker)**. Switch between your 20 most recent conversations (with first-prompt titles), inspect per-turn breakdowns, view **5h / Today / 7d rollups**, **Cache Hit %**, **current context window usage vs. model limit**, and **Copy Markdown / Export CSV**.
- **On-Demand Skill (`skills/token-tracker/SKILL.md`)**: Ask *"Show token usage for this conversation"* or *"Show token usage across recent conversations"*.
- **Optional Inline Turn Hook (`hooks.json`)**: Disabled by default (`"enabled": false`). Set `"enabled": true` in `hooks.json` if you want an automatic inline summary at the start of each turn.

## Installation

Requires **Node.js 18+** (no `npm install` needed — both the UI and MCP server are pre-bundled).

### macOS / Linux
```bash
git clone https://github.com/hainguyen0066/antigravity-token-tracker.git ~/.gemini/config/plugins/token-tracker
```

### Windows (PowerShell)
```powershell
git clone https://github.com/hainguyen0066/antigravity-token-tracker.git "$env:USERPROFILE\.gemini\config\plugins\token-tracker"
```

Then reload or restart Antigravity if the new UI entrypoints don't appear immediately.

## Development

To rebuild `server/dist/app.html` and `server/dist/server.cjs` after editing the UI or server:

```bash
cd server
npm install
node build.js
```
