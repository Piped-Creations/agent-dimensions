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
| **Pirates** (`pirates`)<br><img src="screenshots/pirates.jpg" width="420"> |  |

## Where it works

| Where | What you get |
|---|---|
| Claude Code desktop app (Code tab) | The full map, with every theme in this README |
| Claude Code in a terminal | Terminal mode: a themed board of panels (see below) |
| VS Code extension, mobile, claude.ai | Not supported: they don't show mod panes |

## Terminal mode

In a terminal, the same themes draw as a board of panels: one per area, in the theme's names and icons, with each agent in its session's color. Busy agents spin, resting ones show `zz`, and any agent waiting on you (a permission prompt or a question) is flagged in amber at the top.

<img src="screenshots/terminal.png" width="640" alt="Terminal mode: the Medieval theme as six panels">

On the desktop map, an agent waiting on you gets an amber "!" bubble over its head.

## Published artifacts

When an agent publishes an artifact, it carries a blue picture bubble on the map for a minute or so, and the artifact joins a **📌 Published** list under the map (and under the terminal board): the newest six across your sessions, each a link that opens it.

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
- **Session cards:** each main agent gets a character sheet: model, level (from tokens worked), ❤ context left (drains past 200k), ⚡ 5-hour and ✦ weekly usage limits left, and 💰 estimated cost.
- **Helper cards:** subagents get small dashed cards in their main agent's color, tagged with a class ([Scout], [Strategist], [Adventurer] …).
- **Chat:** click **Claude 💬** on a card to see its last line and reply. Replies to your own session go in as your prompt; replies to another session arrive there as a message from this one.

## Use it

| Command | What it does |
|---|---|
| `/village` | Open the map |
| `/village themes` | List the themes |
| `/village theme <name>` | Switch theme, e.g. `/village theme dashboard` |
| `/village key on\|off` | Show or hide the key |
| `/village cards full\|basic` | Character-sheet cards, or basic ones |
| `/village chat auto\|chatty\|normal\|quiet\|off` | How much agents say in speech bubbles (auto talks less in a crowd) |

