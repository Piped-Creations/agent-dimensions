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
      read: z(238, 280, "Reading code", 150, 64),
      edit: z(688, 280, "Editing files", 150, 64),
      run: z(1138, 280, "Shell", 150, 64),
      web: z(238, 632, "Web & MCP", 150, 64),
      plan: z(688, 632, "Planning & agents", 150, 64),
      idle: z(1138, 632, "Idle", 150, 64),
    },
  },
  {
    key: 'tribe',
    title: 'Tribe',
    zones: {
      read: z(255, 312, "Painted cave", 110, 52),
      edit: z(270, 608, "Fields", 130, 52),
      run: z(670, 512, "Fire pit", 100, 50),
      web: z(1060, 604, "River landing", 105, 50),
      plan: z(690, 220, "Council stones", 90, 44),
      idle: z(1110, 316, "Huts", 110, 50),
    },
  },
  {
    key: 'office',
    title: 'Office',
    zones: {
      read: z(230, 278, "Library", 105, 38),
      edit: z(285, 598, "Workstations", 125, 40),
      run: z(692, 268, "Server room", 110, 38),
      web: z(1163, 280, "Mail room", 95, 36),
      plan: z(757, 598, "Whiteboard", 105, 40),
      idle: z(1150, 610, "Break area", 120, 50),
    },
  },
  {
    key: 'cats',
    title: 'Cats',
    zones: {
      read: z(336, 302, "Bookshelf", 105, 36),
      edit: z(690, 590, "Coffee table", 110, 34),
      run: z(1064, 590, "Scratch post", 88, 34),
      web: z(306, 578, "Fish tank", 92, 36),
      plan: z(706, 306, "Box fort", 98, 36),
      idle: z(1066, 324, "Sunny cushions", 120, 38),
    },
  },
  {
    key: 'aliens',
    title: 'Aliens',
    zones: {
      read: z(1086, 368, "Data dome", 92, 26),
      edit: z(290, 364, "Glow garden", 92, 28),
      run: z(688, 552, "Reactor", 112, 28),
      web: z(688, 272, "Beam pad", 88, 28),
      plan: z(1086, 610, "Star map", 96, 28),
      idle: z(290, 614, "Rest pods", 96, 28),
    },
  },
  {
    key: 'space',
    title: 'Space Station',
    zones: {
      read: z(303, 262, "Data Lab", 96, 34),
      edit: z(303, 598, "Workshop", 96, 34),
      run: z(688, 598, "Reactor", 108, 34),
      web: z(1073, 262, "Comms", 96, 34),
      plan: z(688, 264, "Bridge", 108, 34),
      idle: z(1073, 598, "Crew Lounge", 96, 34),
    },
  },
  {
    key: 'trippy',
    title: 'Trippy',
    zones: {
      read: z(333, 308, "Book Shroom", 85, 34),
      edit: z(333, 508, "Paint Pools", 88, 35),
      run: z(1043, 508, "Rainbow Wheel", 88, 35),
      web: z(1043, 308, "Web Portal", 85, 34),
      plan: z(688, 222, "Third Eye", 85, 32),
      idle: z(688, 606, "Cloud Lounge", 100, 34),
    },
  },
  {
    key: 'bytes',
    title: 'Bytes',
    zones: {
      read: z(295, 340, "Memory bank", 95, 40),
      edit: z(1090, 595, "Code terminal", 95, 40),
      run: z(688, 262, "CPU core", 95, 40),
      web: z(1090, 310, "Net port", 95, 40),
      plan: z(688, 450, "Scheduler", 95, 40),
      idle: z(295, 595, "Charge dock", 95, 40),
    },
  },
  {
    key: 'medieval',
    title: 'Medieval',
    zones: {
      read: z(215, 368, "Scriptorium", 95, 32),
      edit: z(290, 652, "Builders yard", 110, 34),
      run: z(1195, 604, "Blacksmith", 85, 32),
      web: z(1015, 290, "Quest road", 90, 32),
      plan: z(600, 384, "War table", 90, 30),
      idle: z(800, 655, "Old oak", 95, 34),
    },
  },
  {
    key: 'reef',
    title: 'Reef',
    zones: {
      read: z(270, 320, "Sunken temple", 120, 32),
      edit: z(280, 632, "Coral garden", 112, 30),
      run: z(1085, 644, "Sub dock", 125, 30),
      web: z(1095, 312, "Shipwreck", 115, 28),
      plan: z(688, 404, "Bubble dome", 98, 28),
      idle: z(688, 664, "Clam beds", 120, 26),
    },
  },
  {
    key: 'pirates',
    title: 'Pirates',
    zones: {
      read: z(358, 266, "Captain's log", 95, 24),
      edit: z(300, 660, "Shipyard", 100, 32),
      run: z(850, 412, "Gun battery", 95, 30),
      web: z(1140, 300, "Lighthouse", 85, 30),
      plan: z(655, 670, "Map tent", 95, 28),
      idle: z(1150, 640, "Hammocks", 100, 48),
    },
  },
  {
    key: 'neon',
    title: 'Neon City',
    zones: {
      read: z(150, 345, "Record shop", 96, 26),
      edit: z(150, 664, "Body shop", 100, 26),
      run: z(700, 470, "Speed strip", 110, 26),
      web: z(1130, 328, "Marina pier", 105, 24),
      plan: z(560, 350, "Club Aurora", 100, 26),
      idle: z(1140, 650, "Sandbar motel", 104, 26),
    },
  },
]
