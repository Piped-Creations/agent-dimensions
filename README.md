<h1 align="center"><a href="https://agentdimensions.com"><img src="screenshots/banner.jpg" alt="Agent Dimensions, a Claude Code mod"></a></h1>

<p align="center"><b><a href="https://agentdimensions.com">agentdimensions.com</a></b></p>

A Claude Code mod that turns your sessions into an RTS-style map. Every session and its agents walk around as characters, heading to the area for what they're doing: reading code, editing files, running commands, web and MCP, or planning. Idle agents wander.

![Neon City dimension](screenshots/neon.jpg)

## Agent cards

Every session gets an RPG character sheet: level, health, focus, loot, badges, quests and even boss fights, with chat built in. [How to read a card](#cards).

<img src="screenshots/cards.jpg" width="640" alt="A full card with a boss fight, loot, badges and quests, beside two medium cards: one leveling up, one waiting for you">

## Dimensions

Step through with `/portal <name>`, e.g. `/portal cats`. `/portal dimensions` lists them.

| | |
|---|---|
| **Neon City** (`neon`)<br><img src="screenshots/neon.jpg" width="420"> | **Tribe** (`tribe`)<br><img src="screenshots/tribe.jpg" width="420"> |
| **Dashboard** (`dashboard`)<br><img src="screenshots/dashboard.jpg" width="420"> | **Office** (`office`)<br><img src="screenshots/office.jpg" width="420"> |
| **Cats** (`cats`)<br><img src="screenshots/cats.jpg" width="420"> | **Aliens** (`aliens`)<br><img src="screenshots/aliens.jpg" width="420"> |
| **Space Station** (`space`)<br><img src="screenshots/space.jpg" width="420"> | **Trippy** (`trippy`)<br><img src="screenshots/trippy.jpg" width="420"> |
| **Bytes** (`bytes`)<br><img src="screenshots/bytes.jpg" width="420"> | **Medieval** (`medieval`)<br><img src="screenshots/medieval.jpg" width="420"> |
| **Reef** (`reef`)<br><img src="screenshots/reef.jpg" width="420"> | **Pirates** (`pirates`)<br><img src="screenshots/pirates.jpg" width="420"> |

## Where it works

| Where | What you get |
|---|---|
| Claude Code desktop app (Code tab) | The full map, in every dimension above |
| Claude Code in a terminal | A board of panels for each dimension (see below) |
| VS Code extension, mobile, claude.ai | Nothing: they don't show mod panes |

## Terminal mode

In a terminal, the map opens only when you run `/portal` (on the desktop it opens by itself). Your terminal sessions show on the desktop's map either way. Each dimension draws as a board with one panel per area. Agents show in their session's color: busy ones spin, resting ones show `zz`, and any agent waiting on you (a permission prompt or a question) is flagged in amber at the top.

<img src="screenshots/terminal.png" width="640" alt="Terminal mode: the Medieval dimension as six panels">

The terminal also has two pixel towns of its own: **Cozy Town** (`town`) and **Crab Beach** (`beach`). Desktop and terminal each remember their own dimension and only list the dimensions they can draw.

On the desktop map, an agent waiting on you gets an amber "!" over its head.

## Install it with your agent

Paste this into Claude Code:

```
Install the Claude Code mod at https://github.com/Piped-Creations/agent-dimensions by following the "For agents" section of its README.
```

### For agents

1. Run this in a shell:

   ```
   claude plugin install agent-dimensions --marketplace Piped-Creations/agent-dimensions
   ```

2. If it reports `Successfully installed plugin: agent-dimensions`, tell the user it's installed and loads in sessions started from now on. In a new session, `/portal` opens the map.
3. If it fails, show the user the error. Don't retry with different flags.

## Install it yourself

At the prompt of a terminal Claude Code session:

```
/plugin install agent-dimensions --marketplace Piped-Creations/agent-dimensions
```

Answer `y` to add the marketplace, then press Enter for the user scope.

From a shell:

```
claude plugin install agent-dimensions --marketplace Piped-Creations/agent-dimensions
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `Piped-Creations/agent-dimensions`, then **Add plugin**.

## Cards

Each session gets a character sheet under the map. Hover anything on it to see what it means.

- **Top:** model, level and 💰 estimated cost. Levels come from tokens worked.
- **❤ Health:** context left. It drains past 200k and empties where the chat auto-compacts, if that's on.
- **🔮 Focus:** how warm the prompt cache is, meaning the share of recent work served from cache. It drains while the session sits idle (the cache lasts about 5 minutes, or an hour on some plans) and refills as you work.
- **⚡ Stamina and ✦ Mana:** 5-hour and 7-day usage left. With no 5-hour limit, the 7-day limit shows as ⚡.
- Full cards always show ❤, 🔮 and ⚡ so they line up. Before the first reading they sit at 100%, 0% and 0%.
- **Medium cards** (the default) show the top, health, focus and agents. **More ▾** opens one card at a time to its full sheet.

Along the bottom of each card:

- **💬 Chat:** see the session's last line and reply. A reply to your own session goes in as your prompt; a reply to another session arrives there as a message from this one.
- **🧪 Potion:** shows on your own card at 75% ❤ or less. Click it, then **Drink**, to compact the chat between turns. A session can only compact itself, so other sessions' cards don't show it.
- **Git:** the branch icon at the left of a full or medium card's last line, before its artifacts. Green when all is saved, amber with files not committed, blue with commits not pushed, red with conflicts. Hover it for the branch, worktree, folder, what isn't committed or pushed, and the last commit.
- **🏺 Artifacts:** your session's five newest published artifacts. Click one to open it.

## Game bits

- **Speech bubbles:** agents say what they're doing ("Editing rts.ts", "Googling …").
- **Helpers:** subagents get small dashed cards in their main agent's color, with a class like [Scout], [Strategist] or [Adventurer].
- **Level ups:** a small note pops over the card's model line (the card doesn't grow), and sparkles appear over the agent on the map.
- **Loot:** a finished helper leaves its report in a loot slot (📜 Scout, 🗺️ Strategist, ⚔️ Adventurer …). Hover a slot to read whose it was, the task and the report. New reports stay lit for 10 minutes so you know to look.
- **Boss fights:** a failing test run (`npm test`, `pytest`, `cargo test` …) summons the dimension's own boss beside the session on the map and on its card (a dragon in Medieval, a kraken in Pirates, a paper jam in Office), growing with each failed run. Passing tests slay it, drop loot and earn the 🗡️ Bugslayer badge.
- **Quests:** the main agent's to-do list, with a done count. Hover it to read the list.
- **Achievements:** 🖼️ Publisher, 🎉 Full party, 💎 Millionaire, ⭐ Veteran, ✅ Questmaster, 🦉 Night owl, 🧪 Alchemist and 🗡️ Bugslayer. A full card shows all eight and lights the ones its session earned. Hover any badge to see how to earn it.
- **Published artifacts:** a newly published artifact puts a blue picture bubble over its agent for about a minute. The **🖼️ Published** tab, under the cards and under the terminal board, links to the six newest across all your sessions.
- **Sounds:** each dimension has its own chimes for *waiting for you*, *level up*, *done* and *loot*.

## Settings

Under the cards are three tabs, one open at a time: **⚙ Settings** (dimension, cards, chat, sound, notifications, layout, key, portal), **🖼️ Published** and **❓ Guide**. The same settings work as commands:

| Command | What it does |
|---|---|
| `/portal` | Open the map |
| `/portal dimensions` | List the dimensions |
| `/portal <name>` | Step through to a dimension, e.g. `/portal neon` |
| `/portal key on\|off` | Show or hide the key |
| `/portal intro on\|off` | Portals when the map opens, when you switch dimensions, and when agents arrive and leave (desktop), or none |
| `/portal cards full\|medium\|basic` | Full sheets, medium cards, or basic ones |
| `/portal sound all\|minimal\|off` | Every sound, only the ones that need you (waiting, done), or none |
| `/portal notify all\|minimal\|off` | Every system notification, only an agent waiting on you or a turn of over 2 minutes done (the default), or none |
| `/portal layout auto\|side\|stacked\|map\|agents` | On the desktop: as suits the pane (a full-width map with the cards under it in a tall pane, whatever fits best in a wide one), cards beside the map, cards under a full-width map, the map alone, or the agents alone. Tall and wide panes each keep their own layout, so a portrait and a landscape screen can differ |
| `/portal menu on\|off` | Unfold or fold the settings |
| `/portal chat auto\|chatty\|normal\|quiet\|off` | How much agents say in bubbles (auto talks less in a crowd) |

## Privacy

The mod makes no network requests of its own and collects no analytics. What it does on your computer:

- **Reads** Claude Code's session files under `~/.claude/projects`, to find open sessions and count the tokens that give XP; a session's latest messages, for its bubbles and chat; and the start of a page you publish as an artifact, for its title.
- **Runs** `git` (read-only: status, last commit) in the folder a session works in. On Windows it also runs PowerShell, to see which Claude sessions are open (from their command lines) and to play sounds.
- **Writes** one report per session to `~/.claude/village`, so the sessions on your computer can show each other: folder, agent names, what they're doing and the short lines in their bubbles, to-do items, stats, links to published artifacts, and Git state (branch, counts, last commit message). A report untouched for a week is deleted the next time a session starts. Settings and badges go in Claude Code's plugin storage.
- **Sends** a message to a session only when you send one from a card's chat, which uses tokens like any other prompt. A potion compacts the session only after you confirm.

Claude Code itself talks to Anthropic as usual. The map and cards show folder names and branches, so check before you share a screenshot.

## License

Free to use at home and at work. You may not sell, redistribute or rebrand it. See [LICENSE](LICENSE). Pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).
