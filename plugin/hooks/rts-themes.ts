import type { Place } from '../types'

// A dimension: where each activity happens on its map (1376 x 768), what it is called there, and how it all looks.

/** An agent's activity: what kind of tool it used last, or resting. */
export type Activity = 'read' | 'edit' | 'run' | 'web' | 'plan' | 'idle'

export const ACTIVITY_OF: Record<Place, Activity> = {
  library: 'read',
  workshop: 'edit',
  forge: 'run',
  post: 'web',
  hall: 'plan',
  home: 'idle',
}

export const WHAT: Record<Activity, string> = {
  read: 'reading code',
  edit: 'editing files',
  run: 'running commands',
  web: 'web & MCP',
  plan: 'planning & subagents',
  idle: 'resting',
}

/** A spot on the map: where units gather, how far they spread (rx, ry), and its name in this theme. */
export type Zone = { x: number; y: number; rx: number; ry: number; name: string }

export type RtsTheme = {
  key: string
  title: string
  zones: Record<Activity, Zone>
  /** The map names its own areas: no name pills over it. */
  plain?: boolean
  /** Each area's emoji, in a terminal. */
  icons: string[]
  /** The portal's three rim colors, and the dark of its title screen. */
  portal: string[]
  /** What a failing test run looks like: its art stands on (0,0), about 46 tall. */
  boss: { icon: string; name: string; art: string }
  sprite: Sprite
  /** The folder it was read from. */
  dir: string
  /** One of the person's own, from ~/.claude/village/dimensions. */
  mine?: boolean
  /** The whole map; absent until it is read (see dimensions.ts). */
  map?: string
}

/** A dimension's characters: SVG fragments with feet at (0,0), `{C}`/`{C2}` for team colors. */
export type Sprite = {
  defs: string
  main: string
  sub: string
  props: Record<Activity, string>
  colors: string[]
}

/** Drawn until a dimension's own characters are read. */
export const placeholder: Sprite = {
  defs: '',
  main: "<g class='body'><rect class='legA' x='-6' y='-14' width='5' height='14' rx='2' fill='#333'/><rect class='legB' x='1' y='-14' width='5' height='14' rx='2' fill='#333'/><rect x='-10' y='-38' width='20' height='26' rx='8' fill='{C}' stroke='{C2}' stroke-width='2'/><circle cy='-46' r='10' fill='#ffd9b8' stroke='#333'/></g>",
  sub: "<g class='body'><rect class='legA' x='-4' y='-10' width='4' height='10' rx='2' fill='#333'/><rect class='legB' x='0' y='-10' width='4' height='10' rx='2' fill='#333'/><rect x='-7' y='-27' width='14' height='18' rx='6' fill='{C}' stroke='{C2}' stroke-width='2'/><circle cy='-33' r='7' fill='#ffd9b8' stroke='#333'/></g>",
  props: { read: '', edit: '', run: '', web: '', plan: '', idle: '' },
  colors: ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#16a085'],
}
