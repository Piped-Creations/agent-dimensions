# Agent Village

A Claude Code mod that shows every Claude Code session and its agents as characters on an RTS-style map. Agents walk to the area for what they're doing (reading code, editing files, running commands, web and MCP, planning), and idle ones wander.

![Tribe theme](screenshots/tribe.jpg)

## Themes

Switch with `/village theme <name>`.

| | |
|---|---|
| **Dashboard** (`dashboard`)<br><img src="screenshots/dashboard.jpg" width="420"> | **Tribe** (`tribe`)<br><img src="screenshots/tribe.jpg" width="420"> |
| **Office** (`office`)<br><img src="screenshots/office.jpg" width="420"> | **Cats** (`cats`)<br><img src="screenshots/cats.jpg" width="420"> |
| **Aliens** (`aliens`)<br><img src="screenshots/aliens.jpg" width="420"> | **Space Station** (`space`)<br><img src="screenshots/space.jpg" width="420"> |
| **Trippy** (`trippy`)<br><img src="screenshots/trippy.jpg" width="420"> | **Bytes** (`bytes`)<br><img src="screenshots/bytes.jpg" width="420"> |
| **Medieval** (`medieval`)<br><img src="screenshots/medieval.jpg" width="420"> | **Reef** (`reef`)<br><img src="screenshots/reef.jpg" width="420"> |
| **Pirates** (`pirates`)<br><img src="screenshots/pirates.jpg" width="420"> | **Neon City** (`neon`)<br><img src="screenshots/neon.png" width="420"> |

## Where it works

| Where | What you get |
|---|---|
| Claude Code desktop app (Code tab) | The full map, with every theme in this README |
| Claude Code in a terminal | Terminal mode: a themed board of panels (see below) |
| VS Code extension, mobile, claude.ai | Not supported: they don't show mod panes |

## Terminal mode

In a terminal, the same themes draw as a board of panels: one per area, in the theme's names and icons, with each agent in its session's color. Busy agents spin, resting ones show `zz`, and any agent waiting on you (a permission prompt or a question) is flagged in amber at the top.

<img src="screenshots/terminal.png" width="640" alt="Terminal mode: the Medieval theme as six panels">

The terminal also has two pixel towns of its own, **Cozy Town** (`town`) and **Crab Beach** (`beach`). The desktop and the terminal each remember their own theme, and each offers only the themes it can draw.

On the desktop map, an agent waiting on you gets an amber "!" bubble over its head.

## Published artifacts

When an agent publishes an artifact, it carries a blue picture bubble on the map for a minute or so, and the artifact joins the **🖼️ Published** tab under the cards (and under the terminal board): the newest six across your sessions, each a link that opens it.

## Install it with your agent

Paste this into Claude Code:

```
Install the Claude Code mod at https://github.com/lookitstony/agent-village by following the "For agents" section of its README.
```

### For agents

1. Run this in a shell:

   ```
   claude plugin install agent-village --marketplace lookitstony/agent-village
   ```

2. If it reports `Installed agent-village`, tell the user it's installed and that the mod loads in sessions started from now on. In a new session, `/village` opens the map.
3. If it fails, show the user the error. Don't retry with different flags.

## Install it yourself

At the prompt of a terminal Claude Code session:

```
/plugin install agent-village --marketplace lookitstony/agent-village
```

Answer `y` to add the marketplace, then press Enter for the user scope.

From a shell:

```
claude plugin install agent-village --marketplace lookitstony/agent-village
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `lookitstony/agent-village`, then **Add plugin**.

## Cards, chat and speech bubbles

- **Speech bubbles:** agents say what they're doing as they work ("Editing rts.ts", "Googling …").
- **Session cards:** each main agent gets a character sheet: model, level (from tokens worked), ❤ context left (drains past 200k, empty where the chat compacts by itself), ⚡ 5-hour and ✦ 7-day usage limits left, and 💰 estimated cost. An account with no 5-hour limit gets its 7-day limit as ⚡. 🔮 Focus is the cache's warmth: the share of Claude's recent work that came from its prompt cache; it drains while the session sits idle (the cache lives about 5 minutes, an hour on some plans) and refills as you work. Full cards always show ❤, 🔮 and ⚡ so they line up: before the first reading they sit at 100%, 0% and 0%. Hover a bar or the gold to read what it measures.
- **Helper cards:** subagents get small dashed cards in their main agent's color, tagged with a class ([Scout], [Strategist], [Adventurer] …).
- **Chat:** click **💬 Chat** at the right of a card's last line to see its last line and reply. Replies to your own session go in as your prompt; replies to another session arrive there as a message from this one.
- **Level ups:** levels come from tokens worked. A level up pops a small note over the card's model line (the card doesn't grow) and puts sparkles over the agent on the map.
- **Health potion:** at 75% ❤ or less, **🧪 Potion** shows on your own session's card, beside Chat. Click it, then **Drink**, to compact the chat (between turns). Under 25% the card says health is low; nothing needs doing, since Claude compacts by itself at 0.
- **Loot:** a finished helper leaves its report in the card's loot slots (📜 Scout, 🗺️ Strategist, ⚔️ Adventurer …). Hover an item to read whose it was, its task and its report. A new report's slot is lit for 10 minutes so you know to look; the card never grows to show it.
- **Boss fights:** a failing test run (`npm test`, `pytest`, `cargo test` …) summons a 👹 monster beside the session on the map and on its card, bigger with each failed run. Passing tests slay it: it drops loot and the 🗡️ Bugslayer badge.
- **Quests:** the main agent's to-do list shows as a strip of quests with a done count; hover it to read the list.
- **Achievements:** 🖼️ Publisher, 🎉 Full party, 💎 Millionaire, ⭐ Veteran, ✅ Questmaster, 🦉 Night owl, 🧪 Alchemist, 🗡️ Bugslayer. A card shows all eight, lit where its session earned one: hover any of them to see how it is earned.
- **Artifacts on the card:** a session that has published artifacts shows its newest ones (five at most) as small 🏺 slots at the left of the card's last line, beside Chat: click one to open it.
- **Sounds:** each theme has its own chimes for *waiting for you*, *level up*, *done* and *loot*. `/village sound minimal` keeps only the two that need you (waiting for you, done); `/village sound off` silences them all.

## Use it

Under the cards, **⚙ Settings** unfolds the pickers below (theme, cards, chat, sound, key, fit); **🖼️ Published** and **❓ Guide** beside it are tabs too: every session's published artifacts, and a guide to the cards. One tab is open at a time. The same settings as commands:

| Command | What it does |
|---|---|
| `/village` | Open the map |
| `/village themes` | List the themes |
| `/village theme <name>` | Switch theme, e.g. `/village theme dashboard` |
| `/village key on\|off` | Show or hide the key |
| `/village cards full\|medium\|basic` | Full character sheets; medium cards (the top, health and agents, with **More ▾** to open one to its full sheet); or basic ones |
| `/village sound all\|minimal\|off` | Every theme sound, only the ones that need you, or none |
| `/village menu on\|off` | Unfold or fold the settings |
| `/village chat auto\|chatty\|normal\|quiet\|off` | How much agents say in speech bubbles (auto talks less in a crowd) |

