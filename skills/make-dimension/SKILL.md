---
name: make-dimension
description: Make a new Agent Dimensions dimension (a themed map, characters, props and boss) from a description, e.g. "a moon base with craters and a rover garage". Use when the person asks to make, generate, design or create a dimension, theme or map for Agent Dimensions, or runs /portal generate.
argument-hint: <what the dimension should look like>
---

# Make a dimension

You make a new dimension for the Agent Dimensions mod from the person's description: a folder of data (a map,
characters, props, a boss and one settings file) in `~/.claude/village/dimensions/<name>/`, where the mod reads it.
No code goes in it, and the mod refuses any file that breaks its rules.

The mod's folder is two levels above this skill's base directory: `<mod>/dimensions/README.md` is the full set of
rules, `<mod>/dimensions/<name>/` are twelve finished examples, and `<mod>/tools/` has the checker and the preview.

## 1. Before any work: show the plan and ask

If the person gave no description, ask what the dimension should be, then continue.

Read `<mod>/dimensions/README.md` and one example's `dimension.json`. Then show the person, in one short message:

1. **Heads-up.** Making a dimension is intensive: Claude draws a full map and nine pieces of art, then checks and
   fixes them. Expect a long run (often 20 to 40 minutes) and a large share of usage. **For best results, use
   Fable** (switch with `/model`): it draws noticeably better art.
2. **What they'd get**, so they can picture it:
   - **Name** and the command to visit it: `/portal <name>` (the folder name: 2 to 20 of a-z, 0-9 and single
     dashes, not one of the mod's own).
   - **The six areas**, each with its name, emoji and the landmark drawn there, and where it sits, as a rough
     3 x 2 sketch of the map:

     ```
     ┌──────────────────┬──────────────────┬──────────────────┐
     │ 📜 Archive       │ 🛠️ Rover garage  │ 🚀 Launch pad    │
     │ (reading code)   │ (editing files)  │ (running cmds)   │
     ├──────────────────┼──────────────────┼──────────────────┤
     │ 📡 Antenna array │ 🧭 Mission dome  │ 🛏️ Crew quarters │
     │ (web & MCP)      │ (planning)       │ (resting)        │
     └──────────────────┴──────────────────┴──────────────────┘
     ```
   - **The look**: ground, sky or backdrop, lighting, two or three ambient animations.
   - **Characters**: the main character and the helper (subagent), what they wear, and that their outfit takes
     each session's team color. Name the six team colors (hex).
   - **The boss** a failing test run summons: what it is, its name and emoji.
   - **What's kept**: which of the mod's dimensions it starts from (pick the closest in style), and that sounds
     stay the classic chimes unless they give you WAV files.
3. **Ask whether to proceed.** Use AskUserQuestion with these options: "Proceed", "Change something", "Cancel".
   Change what they ask and show the plan again. Start nothing until they say to proceed.

## 2. Make it

1. **Start the folder.** With Node 22.18 or later:
   `node "<mod>/tools/new.mjs" <name> --from <closest dimension>`.
   Without Node, copy `<mod>/dimensions/<closest>/` to `~/.claude/village/dimensions/<name>/` yourself, and rename
   every `<closest>-` in its SVG files to `<name>-`.
2. **Write `dimension.json`**: the name (up to 20 characters), the author ("Made with Claude" unless they give a
   name), the six areas, 6 team colors that read well on the map and differ from each other, the 4 portal colors,
   and the boss. Only plain letters, digits, spaces and `' & . , ! ? -` in names.
3. **Draw `map.svg`** (1376 x 768). This is most of the work; do it well.
   - One landmark per area, with flat open ground just below it where the agents stand: the area's `x`, `y` is the
     middle of that ground, `rx`, `ry` how far they spread (rx 100 to 160, ry 28 to 60). Agents are about 50 tall.
   - Keep these corners quiet, as the mod draws there: the top left (about 330 x 40, the title), the top right
     (about 240 x 150, the key) and the bottom right (about 140 x 40, the credit).
   - Paths between the areas, scenery around them, depth (darker and smaller towards the top), soft shadows.
   - A few slow ambient animations (classes and `@keyframes` named `<name>-...`), and a
     `@media (prefers-reduced-motion: reduce)` block that stops them.
   - Reuse shapes with `<defs>` and `<use>`. Stay under 60,000 characters; 25,000 to 50,000 is typical.
4. **Draw the characters**: `main.svg` and `helper.svg`, feet at `0,0`, about 50 tall, facing right, in
   `viewBox="-40 -75 80 85"`. Wrap the body in `<g class="body">`, each leg in `<g class="legA">` and
   `<g class="legB">` (the mod swings them when walking), and use `{C}` and `{C2}` for the team-colored parts.
   Shared gradients go in `defs.svg`. Up to 6,000 characters each.
5. **Draw the six props** (`props/read.svg` ... `props/idle.svg`): what the character holds or shows in each area,
   wrapped in `<g class="act">`, held at the right hand (around `x` 14 to 38, `y` -35 to -5). Up to 3,000 each.
6. **Draw `boss.svg`**: about 46 tall, standing on `0,0`, menacing but in the dimension's style. It may have its
   own `<style>` with `<name>-` animations.
7. **Make it original.** Draw your own art. No characters, names, logos or recognizable look from any existing
   game, film, brand or company, even if the person's description names one: take the genre, not the property.

## 3. Check it, look at it, fix it

1. `node "<mod>/tools/check.mjs" ~/.claude/village/dimensions/<name>`. Fix everything it lists and run it again,
   until it prints `ok`. Without Node, ask the person to run `/portal dimensions`, which lists what was left out
   and why.
2. `node "<mod>/tools/preview.mjs" ~/.claude/village/dimensions/<name>` writes a page with the map, the areas
   marked, and every piece of art. If a headless Chrome or Edge is installed, screenshot it and look:
   `"<browser>" --headless=new --hide-scrollbars --window-size=1200,1900 --screenshot=<png> "file:///<page>"`.
   Check that each dashed area sits on open ground below its landmark, the characters read at a small size, the
   props sit at the hand, and nothing important is in the reserved corners. Fix and look again.
3. Tell the person it's ready: `/portal <name>` to step through to it, the folder's path, and that
   `node "<mod>/tools/preview.mjs" <folder>` shows it again. If they'd like it in the mod for everyone, see
   "Share it" in `<mod>/dimensions/README.md`.
