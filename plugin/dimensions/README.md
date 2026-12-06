# Make a dimension

A dimension is a folder of data: a map, characters, a boss, a few sounds and one settings file. There's no code in it,
and the mod refuses anything that could act like code, so trying someone's dimension is safe.

## Start one

**Let Claude make it:** describe it, and Claude shows you the plan before it starts.

```
/agent-dimensions:make-dimension a moon base: craters, a rover garage, a mission control dome
```

It's a long job and uses a good share of usage; Fable draws the best art. `/portal generate` reminds you of the
command.

**Or by hand:** you need [Node.js](https://nodejs.org) 22.18 or later, and a copy of this repository.

```
node plugin/tools/new.mjs moon-base --from reef
```

That copies Reef to `~/.claude/village/dimensions/moon-base/`, where the mod looks for your own dimensions. Change its
files, then:

| To | Run |
|---|---|
| See what the mod would refuse, and why | `node plugin/tools/check.mjs ~/.claude/village/dimensions/moon-base` |
| See its map, areas, characters and boss on one page | `node plugin/tools/preview.mjs ~/.claude/village/dimensions/moon-base` |
| Step through to it in Claude Code | `/portal moon-base` (it reads the folder again each time) |
| List every dimension, and anything left out | `/portal dimensions` |

The folder's name is the dimension's name in commands: 2 to 20 of `a-z`, `0-9` and single dashes, starting with a
letter.

## What's in the folder

```
moon-base/
  dimension.json    names, areas, colors and boss
  map.svg           the map, 1376 x 768
  defs.svg          optional: gradients and shapes the characters share
  main.svg          a session's main character
  helper.svg        a helper agent (subagent)
  boss.svg          what a failing test run summons
  props/            what a character holds in each area:
    read.svg  edit.svg  run.svg  web.svg  plan.svg  idle.svg
  sounds/           optional: alert.wav level.wav done.wav loot.wav
```

### dimension.json

```json
{
  "name": "Moon Base",
  "author": "Your name",
  "areas": {
    "read": { "name": "Archive", "icon": "📜", "x": 270, "y": 320, "rx": 120, "ry": 32 },
    "edit": { ... }, "run": { ... }, "web": { ... }, "plan": { ... }, "idle": { ... }
  },
  "team": ["#e8957c", "#7cc8e8", "#a8d87c", "#e8c87c"],
  "portal": ["#8fb8ff", "#c9a85a", "#4cd964", "#1a2433"],
  "boss": { "name": "Meteor", "icon": "☄️" }
}
```

- **areas:** where agents gather on the map for each kind of work (reading, editing, running commands, web and MCP,
  planning and subagents, resting). `x` and `y` are the center on the 1376 x 768 map; `rx` and `ry` how far they
  spread. `icon` is one emoji, shown in the terminal.
- **team:** 4 to 8 colors. Each session gets one.
- **portal:** the portal's three rim colors, then the dark of its title screen.
- Names: plain letters, digits, spaces and `' & . , ! ? -`. Up to 20 characters (24 for an area).

### The drawings

Plain SVG, a small part of it. Start from a copy and change it, and run `plugin/tools/check.mjs` as you go.

- `map.svg` opens with `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1376 768">`; every other drawing with
  `viewBox="-40 -75 80 85"`, feet at `0,0`, about 50 tall.
- In the characters and props, `fill="{C}"` and `fill="{C2}"` are the session's team colors.
- Every `id`, `class` and `@keyframes` starts with the folder's name and a dash: `moon-base-glow`. The characters
  also use the classes `body`, `legA`, `legB` and `act`, which the mod animates.
- Allowed: shapes, paths, groups, `<use>`, gradients, patterns, clip paths, one blur filter. `<text>` and `<style>`
  only in the map (and `<style>` in the boss).
- `<style>` may move, turn, fade and recolor the dimension's own classes, and a `@media (prefers-reduced-motion:
  reduce)` block to calm it. Anything that fades or changes color takes 0.4 s or more.
- Not allowed: scripts, links, images, fonts, anything from outside the file, comments, and most other tags.
- Sizes: the map up to 60,000 characters, a character or the boss up to 6,000, a prop up to 3,000.

### Sounds

Short WAV files: plain PCM, 8 or 16 bit, up to 48 kHz and 3 seconds. Any you leave out play the classic chimes.

| File | Plays when |
|---|---|
| `alert.wav` | an agent is waiting for you |
| `done.wav` | a turn finishes |
| `level.wav` | a session levels up |
| `loot.wav` | a helper brings back a report |

## What the mod does with a broken one

A `dimension.json` that breaks the rules leaves the dimension out. A drawing or sound that breaks them is left out
and a plain stand-in is drawn (or the classic chime plays). `/portal dimensions` lists what was left out and why.

## Share it

**With anyone:** send them the folder. They put it in `~/.claude/village/dimensions/`. See
[LICENSE](../LICENSE) for what you may share.

**In the mod, for everyone:** open a pull request that adds your folder to `plugin/dimensions/` (`node plugin/tools/new.mjs
<name> --here` starts one there).

- Change only your folder. Anything else goes to a full review.
- An automatic check runs the same rules on it.
- Make the art yourself, or use art you have the right to share. No other game's or company's characters, names or
  logos.
- [CONTRIBUTING.md](../../CONTRIBUTING.md) covers the terms.
