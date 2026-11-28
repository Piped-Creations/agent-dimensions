# Agent Village

A Claude Code mod that shows every Claude Code session and its agents as characters on an RTS-style map. Agents walk to the area for what they're doing (reading code, editing files, running commands, web and MCP, planning), and idle ones wander.

Themes: dashboard, tribe, office, cats, aliens, space, trippy, bytes, medieval, reef, pirates.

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

## Use it

| Command | What it does |
|---|---|
| `/village` | Open the map |
| `/village themes` | List the themes |
| `/village theme <name>` | Switch theme, e.g. `/village theme dashboard` |
| `/village fit on\|off` | Fit the whole scene (map, agent cards, key) to the pane. On by default |
| `/village key on\|off` | Show or hide the key |
| `/village animate on\|off` | Interactive mode. Off by default: it flashes on every update |

The desktop app shows the RTS map. The terminal shows an emoji village.
