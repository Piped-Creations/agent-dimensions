import type { Place } from '../types'

// Where each activity happens on each painted map (1376 x 768), and what it is called there.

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
}

const z = (x: number, y: number, name: string, rx = 90, ry = 45): Zone => ({ x, y, rx, ry, name })

export const RTS_THEMES: RtsTheme[] = [
  {
    key: 'dashboard',
    title: 'Dashboard',
    plain: true,
    zones: {
      read: z(242, 265, 'Reading code', 150, 70),
      edit: z(688, 265, 'Editing files', 150, 70),
      run: z(1134, 265, 'Shell', 150, 70),
      web: z(242, 619, 'Web & MCP', 150, 70),
      plan: z(688, 619, 'Planning & agents', 150, 70),
      idle: z(1134, 619, 'Idle', 150, 70),
    },
  },
  {
    key: 'tribe',
    title: 'Tribe',
    zones: {
      read: z(250, 470, 'Gathering', 110, 70),
      edit: z(830, 360, 'Farming', 130, 50),
      run: z(560, 650, 'Fire pit', 90, 40),
      web: z(620, 190, 'Hunting grounds', 160, 45),
      plan: z(925, 458, 'Council stone', 80, 40),
      idle: z(1150, 560, 'Huts', 90, 80),
    },
  },
  {
    key: 'office',
    title: 'Office',
    zones: {
      read: z(230, 380, 'Desks', 110, 60),
      edit: z(360, 520, 'Workstations', 120, 60),
      run: z(560, 330, 'Server room', 80, 40),
      web: z(1000, 230, 'Mail room', 80, 40),
      plan: z(760, 440, 'Whiteboard', 90, 45),
      idle: z(1110, 490, 'Break area', 90, 50),
    },
  },
  {
    key: 'cats',
    title: 'Cats',
    zones: {
      read: z(570, 420, 'Bookshelf', 100, 40),
      edit: z(560, 650, 'Coffee table', 110, 40),
      run: z(390, 470, 'Scratching post', 70, 40),
      web: z(170, 400, 'Fish tank', 80, 40),
      plan: z(1060, 540, 'The box fort', 90, 45),
      idle: z(920, 270, 'Sunny cushions', 120, 40),
    },
  },
  {
    key: 'aliens',
    title: 'Aliens',
    zones: {
      read: z(940, 380, 'Lab dome', 100, 40),
      edit: z(560, 400, 'Glow crops', 120, 50),
      run: z(840, 560, 'Crystal reactor', 90, 40),
      web: z(560, 230, 'Abduction zone', 130, 35),
      plan: z(1070, 520, 'Star map', 90, 40),
      idle: z(220, 520, 'Nests', 110, 70),
    },
  },
  {
    key: 'space',
    title: 'Space Station',
    zones: {
      read: z(570, 290, 'Lab', 70, 30),
      edit: z(1090, 320, 'Hydroponics', 70, 30),
      run: z(890, 270, 'Machine shop', 60, 25),
      web: z(360, 170, 'Spacewalk', 110, 50),
      plan: z(950, 470, 'Mission table', 80, 30),
      idle: z(1080, 540, 'Bunks', 70, 30),
    },
  },
  {
    key: 'trippy',
    title: 'Trippy',
    zones: {
      read: z(700, 470, 'Book mushroom', 100, 40),
      edit: z(900, 540, 'Paint swirl', 100, 40),
      run: z(1150, 450, 'Rainbow wheel', 80, 40),
      web: z(250, 420, 'Paper plane portal', 90, 50),
      plan: z(480, 250, 'Dream portal', 80, 35),
      idle: z(1150, 610, 'Cloud bridge', 90, 35),
    },
  },
  {
    key: 'bytes',
    title: 'Bytes',
    zones: {
      read: z(520, 400, 'Memory tower', 90, 40),
      edit: z(1000, 460, 'Code monolith', 100, 40),
      run: z(760, 330, 'CPU furnace', 90, 35),
      web: z(1170, 230, 'Network port', 80, 35),
      plan: z(840, 520, 'Scheduler', 80, 35),
      idle: z(1000, 650, 'Cache dock', 90, 35),
    },
  },
  {
    key: 'medieval',
    title: 'Medieval',
    zones: {
      read: z(200, 360, 'Scriptorium', 100, 50),
      edit: z(330, 540, 'Builders yard', 110, 50),
      run: z(1210, 500, 'Blacksmith', 80, 40),
      web: z(960, 300, 'Quest road', 100, 40),
      plan: z(540, 300, 'War table', 90, 40),
      idle: z(1020, 640, 'Old oak', 100, 40),
    },
  },
  {
    key: 'reef',
    title: 'Reef',
    zones: {
      read: z(300, 380, 'Sunken temple', 110, 50),
      edit: z(500, 600, 'Coral garden', 110, 45),
      run: z(870, 520, 'Submarine', 90, 35),
      web: z(1130, 280, 'Shipwreck', 110, 45),
      plan: z(710, 430, 'Bubble dome', 90, 35),
      idle: z(1100, 600, 'Clam beds', 120, 40),
    },
  },
  {
    key: 'pirates',
    title: 'Pirates',
    zones: {
      read: z(400, 260, "Captain's cabin", 80, 35),
      edit: z(620, 420, 'Docks', 110, 40),
      run: z(500, 560, 'Beach forge', 90, 40),
      web: z(760, 230, 'Lighthouse pier', 70, 30),
      plan: z(600, 660, 'Treasure map camp', 100, 40),
      idle: z(1170, 500, 'Hammocks', 90, 70),
    },
  },
]
