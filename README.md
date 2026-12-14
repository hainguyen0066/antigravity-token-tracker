# Token Tracker for Antigravity

Track Antigravity token usage (`input_tokens`, `cache_read_tokens`, `output_tokens`) per chat turn and across conversations — with **zero extra tokens** added to the model context.

## Features

- **Zero-Overhead Turn Summary (`hooks.json`)**: Automatically renders the previous turn's and session total token usage inline at the start of each new turn using `metadata.user_markdown` (hidden from the model).
- **Interactive Dashboard (`MCP App`)**: Available in the **Side Pane (`+` → Token Tracker)** and **Left Sidebar (Token Tracker)**. Switch between your 20 most recent conversations, inspect per-turn breakdowns, and refresh live.
- **On-Demand Skill (`skills/token-tracker/SKILL.md`)**: Ask *"Show token usage for this conversation"* or *"Show token usage across recent conversations"*.

## Installation

Requires **Node.js 18+** (no `npm install` needed — both the UI and MCP server are pre-bundled).

### macOS / Linux
```bash
git clone <your-repo-url> ~/.gemini/config/plugins/token-tracker
```

### Windows (PowerShell)
```powershell
git clone <your-repo-url> "$env:USERPROFILE\.gemini\config\plugins\token-tracker"
```

Then reload or restart Antigravity if the new UI entrypoints don't appear immediately.

## Development

To rebuild `server/dist/app.html` and `server/dist/server.cjs` after editing the UI or server:

```bash
cd server
npm install
node build.js
```
