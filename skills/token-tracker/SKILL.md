---
name: token-tracker
description: Inspect and summarize Antigravity token usage (input, cache read, output) for the current conversation or across recent conversations. Use when the user asks how many tokens were spent in a chat, turn, or session.
---

# Token Tracker

You can either open the interactive dashboard with the `open_token_tracker` MCP tool, or run the bundled Node.js CLI report script:

- **Current conversation (per-turn breakdown):**
  ```bash
  node ~/.gemini/config/plugins/token-tracker/scripts/token_report.mjs --transcript "<path-to-transcript.jsonl>"
  ```
- **Recent conversations:**
  ```bash
  node ~/.gemini/config/plugins/token-tracker/scripts/token_report.mjs --recent 10
  ```

Present the resulting markdown table directly to the user.
