# Agent Dimensions

A Claude Code mod: watch every session and its agents as characters on an RTS-style map, in 12 dimensions. Type `/portal` to open the map.

This folder is the mod itself. The guide, with screenshots, install steps and settings, is the [repository's README](https://github.com/Piped-Creations/agent-dimensions#readme).
<!-- @lite: -->
<!-- @lite: This is the build in Anthropic's plugin directory. It runs no program but `git`, so it leaves out what needs a shell: the sounds in a Windows terminal, the map in a window of its own (`/portal window` gives you a page to open in your browser instead) and keeping that window on top. The full mod has them all: [github.com/Piped-Creations/agent-dimensions](https://github.com/Piped-Creations/agent-dimensions). -->

## Install

<!-- @lite: From Claude's plugin directory, or for the full mod: -->
```
claude plugin install agent-dimensions --marketplace Piped-Creations/agent-dimensions
```

## Privacy

The mod collects no analytics. Its one network request: once a day it asks this project's site for the latest version (`https://agentdimensions.com/latest.json`), to tell you when there's an update. Nothing about you or your sessions is sent. Full policy: [agentdimensions.com/privacy](https://agentdimensions.com/privacy/). `/portal updates off`, or **⬆ Update check** in Settings, stops it. The section below lists everything else it does.

### What it does on your computer

Everything the mod reads, runs, writes and sends, for you and for plugin directory reviewers.

**Network.** One host: `agentdimensions.com`. Once a day (and at `/portal updates on`) it fetches `https://agentdimensions.com/latest.json`, a plain GET with no cookies, headers or data from you, to tell you when there's a new version. `/portal updates off` stops it, and then the mod makes no network requests. It downloads no code: an update comes only through Claude Code's own `claude plugin update`.

**Sounds.** It plays short WAV files through Claude Code's own player (`$.audio.play`): the mod's own, from its `dimensions/` and `sounds/` folders, or a dimension of yours from `~/.claude/village/dimensions`. Nothing is fetched to play them. `/portal sound off` stops them.

**No credentials.** The mod reads no token, key or password, from the environment or any file, and asks for none. The `${…}` in its code are text placeholders filled with its own values (a session id, a dimension's name), never a variable from your machine.

<!-- @full -->
**Prompts.** The mod never writes a prompt of its own. When you type a reply in a card's chat, it sends exactly your text: as your own prompt to this session, or, for another session's card, as a message to that session (both use tokens like any prompt). A potion compacts this session only after you confirm.
<!-- @end -->
<!-- @lite: **Prompts.** The mod never writes or sends a prompt, and has no chat on its cards (the full mod does). A potion compacts this session only after you confirm. -->

<!-- @full -->
**Programs it runs.** Each command is fixed text in the code. A file path it needs comes in through an environment variable (`AD_…`), never spliced into the command.
<!-- @end -->
<!-- @lite: **Programs it runs.** None: no shell, no `git`, no browser. (The full mod reads Git state for a line on each card.) -->
<!-- @full -->

| Program | When | Why |
|---|---|---|
| `git --no-optional-locks rev-parse --show-toplevel --git-dir` / `status --porcelain=v2 --branch` / `log -1 --format=%ct%n%s` | Every 30 s, and after an edit, in the folder a session works in | The card's Git line: branch, files not committed, commits not pushed, last commit. Read-only |
| Windows: `powershell.exe -Command "(Get-CimInstance Win32_Process -Filter "Name='claude.exe'").CommandLine"` | Every 10 s | Which Claude sessions are open (the session ids on their command lines) |
| Windows: `powershell.exe -Command "(New-Object Media.SoundPlayer $env:AD_SOUND).PlaySync()"` | When a sound plays (`/portal sound off` stops it) | Plays the dimension's WAV: Claude Code has no sound player on Windows |
| `powershell.exe -Command "Start-Process msedge` (or `chrome`) `-ArgumentList …"`, or `Invoke-Item`; on macOS `open`; on Linux a Chromium browser or `xdg-open` | At `/portal window` only | Opens the map's page (a local file) in a browser window |
| Windows: `powershell.exe -Command "Add-Type … SetWindowPos …"` | When the window opens, and at `/portal window top on\|off`; while the window is open, one PowerShell checks its title once a second and stops when the window has been gone for 30 s | Finds the window titled "Agent Dimensions" and keeps it on top of other windows, or lets it go behind them. The window's 📌 button asks for this by adding `[top]` or `[free]` to its title |
<!-- @end -->

**What it reads.** Claude Code's session files under `~/.claude/projects` (to find open sessions, count the tokens that give XP, and show a session's latest words in its bubbles and chat); the start of a page you publish as an artifact, for its title; its own settings; and dimensions under `~/.claude/village/dimensions`. Environment variables: `USERPROFILE` or `HOME` (where those folders are), `OS`, `DISPLAY` and `WAYLAND_DISPLAY` (whether there's a screen for a window) and `SSH_CONNECTION` and `SSH_TTY` (so it offers no window over SSH). None of it leaves your computer.

**What it writes.** Only under `~/.claude/village`, plus its settings and badges in Claude Code's plugin storage:
- One report per session (`<session id>.json`), so the sessions on your computer can show each other: folder, agent names, what they're doing and the short lines in their bubbles, to-do items, stats, links to published artifacts and Git state. When a session starts, it deletes (with Claude Code's own `$.fs.remove`) the reports there untouched for a week, never another file.
- From `/portal window` until `/portal window off`: the window's page and the dimensions' art in `~/.claude/village/viewer`, and `window-state.js` and `window-dims.js` beside the reports. The page loads only these local files and makes no requests.

These paths hold a session id or a dimension's name, so they aren't fixed text in the code; each is under `~/.claude/village`.

It never writes a build, start-up, settings or instructions file, or anything outside `~/.claude/village`.

**Its hooks.** Every hook only watches: none denies, asks about, holds up or changes a call, a tool's input or output, an agent, or a permission mode. Each passes the event on unchanged (`return next(e)`).

| Hook | What it does with it |
|---|---|
| `session.start`, `session.end` | Sets up the map and its timers; writes the session's report one last time at the end |
| `turn.start`, `turn.complete` | Moves the agent to the town hall or home; at the end of a turn plays the "done" sound, and a finished helper's report becomes loot on its card |
| `tool.call` | Moves the agent to the building for the tool (Read → library, Bash → forge …), shows a short line about it in its bubble, keeps the to-do list as the quest log, and notes a question waiting for you |
| `classic.PostToolUse`, `classic.PostToolUseFailure` | After a call: the artifact you published (its link on your card), including a page published through Claude's `claude-artifacts` MCP server (`publish_version`, `publish_files`, `edit_version`), whose result it reads for the link and title only; the folder you edit (for the Git line), the Task tools' quest log, and whether a test run passed or failed (the boss fight) |
| `classic.SubagentStart` | A new helper appears on the map under its task's description; a workflow's agent under the label in its `.meta.json` beside its transcript, and it leaves when the workflow ends or after 10 minutes without a tool call. It changes nothing: the start passes on as it came |
| `classic.Notification` | On a permission prompt's notification only: marks the agent as waiting for you, plays the alert and sends a notification (`/portal notify` sets which). It can't answer the prompt, and changes nothing |
| `classic.PostCompact` | A compaction heals the session (and may earn the Alchemist badge) |
| `session.measure` | Refreshes the card's health and limit bars; warns once when health is low |
| `command.run` for `/portal` only | Answers the mod's own command, `/portal`, which it registers itself: opens the map, switches dimensions and changes its settings. Never another command |
| `ui.render` for its own `Pane` only | Draws the map and cards in its own pane. Never another plugin's, and never a question dialog |

**What it adds.** One command, `/portal`, and one skill, `make-dimension`, which helps you make a dimension of your own and asks before it starts. System notifications (`$.ui.notify`) come from Agent Dimensions itself, titled with the session's name: an agent needs you, a long turn is done, low health, a boss. `/portal notify` sets which. It calls no other plugin.

Claude Code itself talks to Anthropic as usual. The map and cards show folder names and branches, so check before you share a screenshot.

## License

Agent Dimensions is an independent mod for Claude Code. It is not made by or affiliated with Anthropic. Free to use at home and at work; see [LICENSE](LICENSE).
