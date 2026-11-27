// The cozy town: map layout, walking agents and drawing. Pure code, no `$`,
// so tests can drive it directly.
import type { House, Place, Villager } from '../types'

// ===========================================================================
// Pixel canvas. Each terminal cell is two stacked pixels drawn with '▀'
// (foreground = top pixel, background = bottom pixel). Text can be laid over
// whole cells for labels.
// ===========================================================================
export type Canvas = { cols: number; rows: number; px: Uint32Array; text: Map<number, { ch: number; fg: number }> }

export function makeCanvas(cols: number, rows: number, fill: number): Canvas {
  return { cols, rows, px: new Uint32Array(cols * rows * 2).fill(fill), text: new Map() }
}

export function dot(c: Canvas, x: number, y: number, color: number) {
  x = Math.round(x)
  y = Math.round(y)
  if (x < 0 || y < 0 || x >= c.cols || y >= c.rows * 2) return
  c.px[y * c.cols + x] = color
}

export function at(c: Canvas, x: number, y: number) {
  return x < 0 || y < 0 || x >= c.cols || y >= c.rows * 2 ? -1 : c.px[y * c.cols + x]!
}

export function box(c: Canvas, x: number, y: number, w: number, h: number, color: number) {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) dot(c, x + dx, y + dy, color)
}

/** Paints pixel art: each char of `art` is looked up in `pal`; unknown chars are transparent. */
export function paint(c: Canvas, x: number, y: number, art: readonly string[], pal: Readonly<Record<string, number>>) {
  art.forEach((line, dy) => {
    for (let dx = 0; dx < line.length; dx++) {
      const color = pal[line[dx]!]
      if (color !== undefined) dot(c, x + dx, y + dy, color)
    }
  })
}

const SAFE = /[\x20-\x7e]/
/** Writes text into cells (col, row are in cells, not pixels). */
export function label(c: Canvas, col: number, row: number, s: string, fg: number) {
  let i = 0
  for (const ch of s) {
    const x = col + i++
    if (x < 0 || x >= c.cols || row < 0 || row >= c.rows) continue
    c.text.set(row * c.cols + x, { ch: (SAFE.test(ch) ? ch : '?').codePointAt(0)!, fg })
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function base64(bytes: Uint8Array): string {
  const out: string[] = []
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!
    const b = bytes[i + 1]
    const d = bytes[i + 2]
    const n = (a << 16) | ((b ?? 0) << 8) | (d ?? 0)
    out.push(B64[(n >> 18) & 63]!, B64[(n >> 12) & 63]!, b === undefined ? '=' : B64[(n >> 6) & 63]!, d === undefined ? '=' : B64[n & 63]!)
  }
  return out.join('')
}

export function encode(c: Canvas): string {
  const words = new Uint32Array(c.cols * c.rows * 3)
  for (let r = 0; r < c.rows; r++) {
    for (let x = 0; x < c.cols; x++) {
      const i = r * c.cols + x
      const top = c.px[2 * r * c.cols + x]!
      const bottom = c.px[(2 * r + 1) * c.cols + x]!
      const t = c.text.get(i)
      words[i * 3] = t ? t.ch : 0x2580
      words[i * 3 + 1] = t ? t.fg : top
      words[i * 3 + 2] = t ? top : bottom
    }
  }
  return base64(new Uint8Array(words.buffer))
}

export function hash(s: string): number {
  let n = 2166136261
  for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619)
  return n >>> 0
}

// ===========================================================================
// Palette and buildings.
// ===========================================================================
const C = {
  grass: 0x7cc66b,
  grass2: 0x72bb61,
  road: 0xdcb57e,
  roadEdge: 0xc29a63,
  door: 0x7a4a2a,
  winLit: 0xffe58a,
  winDark: 0x4a5a7a,
  skin: 0xffd2a8,
  legs: 0x4a4a6a,
  sleep: 0xa0a4b0,
  trunk: 0x8a5a34,
  leaf: 0x3f9a4a,
  leaf2: 0x4fb35a,
  water: 0x5bb7e8,
  water2: 0x9ad8ff,
  text: 0x1d3a1a,
  textDim: 0x4f6f4f,
  smoke: 0xd8d8d8,
}

export const ACCENTS = [0xff6b8b, 0xffb454, 0x5c8dff, 0x2fbf9f, 0xc792ff, 0xffd93d, 0xff8fb1, 0x46c7e8] as const
const HAIR = [0x5a3a22, 0x2b2b2b, 0xe8c070, 0xb5542f, 0x8a5cc7] as const
const CLAUDE = 0xd97757
const FLOWERS = [0xff8fb1, 0xfff27a, 0xffffff, 0xb8a2ff] as const

export function accentOf(key: string) {
  return ACCENTS[hash(key) % ACCENTS.length]!
}

type Building = { place: Exclude<Place, 'home'>; name: string; roof: number; wall: number; prop: number }
const BUILDINGS: readonly Building[] = [
  { place: 'library', name: 'LIBRARY', roof: 0x5b7bd6, wall: 0xf3e6c8, prop: 0x5b7bd6 },
  { place: 'workshop', name: 'WORKSHOP', roof: 0xd9784a, wall: 0xe8d2b0, prop: 0xffe14d },
  { place: 'forge', name: 'FORGE', roof: 0x6d6d78, wall: 0xb07a5a, prop: 0xff7a3d },
  { place: 'post', name: 'POST', roof: 0xe04f5f, wall: 0xfff3e0, prop: 0xffffff },
  { place: 'hall', name: 'TOWN HALL', roof: 0x8a5cc7, wall: 0xf0e8ff, prop: 0xf3e6c8 },
]

export const PLACE_NAME: Record<Place, string> = {
  library: 'library',
  workshop: 'workshop',
  forge: 'forge',
  post: 'post office',
  hall: 'town hall',
  home: 'home',
}

const BUILDING_ART = [
  '....r....',
  '..rrrrr..',
  '.rrrrrrr.',
  'rrrrrrrrr',
  '.wwwwwww.',
  '.wywwwyw.',
  '.wwwdwww.',
  '.wwwdwww.',
]
const HOUSE_ART = ['..rrr..', '.rrrrr.', 'rrrrrrr', '.wywyw.', '.wwdww.', '.wwdww.']

// ===========================================================================
// Layout, from the pane's width. Pixel units; a cell row is 2 pixels.
// ===========================================================================
type Spot = { x: number; y: number; lane: number }
export type Layout = {
  cols: number
  rows: number
  roadY: number
  buildings: { b: Building; x: number; door: Spot }[]
  homes: Map<string, { house: House; x: number; top: number; home: Spot; accent: number; lit: boolean }>
  trees: { x: number; y: number }[]
  pond?: { x: number; y: number }
}

export const BW = 9
export const ROAD_TOP = 12
const HOUSES_TOP_ROW = 8
const LINE_ROWS = 5
export const SLOT = 12

export function layout(cols: number, houses: readonly House[], isLit: (h: House) => boolean): Layout {
  const gap = Math.max(1, Math.floor((cols - BUILDINGS.length * BW) / (BUILDINGS.length + 1)))
  const buildings = BUILDINGS.map((b, i) => {
    const x = gap + i * (BW + gap)
    return { b, x, door: { x: x + 4, y: 13, lane: x + 4 } }
  })

  const perLine = Math.max(1, Math.floor((cols - 2) / SLOT))
  const lines = Math.max(1, Math.ceil(houses.length / perLine))
  const homes: Layout['homes'] = new Map()
  houses.forEach((house, i) => {
    const line = Math.floor(i / perLine)
    const top = HOUSES_TOP_ROW + line * LINE_ROWS
    const x = 3 + (i % perLine) * SLOT
    const yard = (top + 4) * 2 + 1
    homes.set(house.id, { house, x, top, home: { x: x + 3, y: yard, lane: x - 1 }, accent: accentOf(house.id), lit: isLit(house) })
  })

  const trees: Layout['trees'] = []
  // Between buildings, where there's room.
  if (gap >= 4) for (let i = 0; i <= BUILDINGS.length; i++) trees.push({ x: i * (BW + gap) + Math.floor(gap / 2) - 1, y: 5 })
  // After the last house of each line.
  for (let line = 0; line < lines; line++) {
    const used = line < lines - 1 ? perLine : houses.length - line * perLine || 1
    const x = 3 + used * SLOT
    if (x + 3 < cols) trees.push({ x, y: (HOUSES_TOP_ROW + line * LINE_ROWS + 1) * 2 })
  }
  const lastUsed = houses.length - (lines - 1) * perLine
  const pondX = 3 + lastUsed * SLOT + 5
  const pond = pondX + 9 < cols ? { x: pondX, y: (HOUSES_TOP_ROW + (lines - 1) * LINE_ROWS + 2) * 2 } : undefined

  return { cols, rows: HOUSES_TOP_ROW + lines * LINE_ROWS + 1, roadY: ROAD_TOP + 2, buildings, homes, trees, pond }
}

// ===========================================================================
// Walkers: one per agent, walking door -> road -> door.
// ===========================================================================
export type Walker = {
  key: string
  houseId: string
  vid: string
  label: string
  place: Place
  accent: number
  hair: number
  x: number
  y: number
  lane: number
  path: [number, number][]
  dest: string
  leaving: boolean
  asleep: boolean
  moved: boolean
  restUntil: number
}

export function placeOfVillager(v: Villager): Place {
  return v.place ?? (v.mode === 'idle' ? 'home' : v.mode === 'research' ? 'library' : 'workshop')
}

function spotFor(lay: Layout, houseId: string, place: Place): Spot | undefined {
  if (place === 'home') return lay.homes.get(houseId)?.home
  return lay.buildings.find(b => b.b.place === place)?.door
}

function route(w: Walker, lay: Layout, to: Spot): [number, number][] {
  const pts: [number, number][] = [
    [w.lane, w.y],
    [w.lane, lay.roadY],
    [to.lane, lay.roadY],
    [to.lane, to.y],
    [to.x, to.y],
  ]
  return pts.filter((p, i) => i === 0 ? p[0] !== w.x || p[1] !== w.y : p[0] !== pts[i - 1]![0] || p[1] !== pts[i - 1]![1])
}

/** Matches walkers to the agents in `houses`: new ones appear at home, gone ones walk home and vanish. */
export function syncWalkers(walkers: Map<string, Walker>, houses: readonly House[], lay: Layout, isLit: (h: House) => boolean) {
  const seen = new Set<string>()
  for (const house of houses) {
    const home = lay.homes.get(house.id)
    if (home === undefined) continue
    for (const v of house.villagers) {
      const key = `${house.id}:${v.id}`
      seen.add(key)
      let w = walkers.get(key)
      if (w === undefined) {
        w = {
          key,
          houseId: house.id,
          vid: v.id,
          label: v.label,
          place: 'home',
          accent: accentOf(house.id), // same color as their house
          hair: v.id === 'main' ? CLAUDE : HAIR[hash(key) % HAIR.length]!,
          x: home.home.x,
          y: home.home.y,
          lane: home.home.lane,
          path: [],
          dest: '',
          leaving: false,
          asleep: false,
          moved: false,
          restUntil: 0,
        }
        walkers.set(key, w)
      }
      w.label = v.label
      w.asleep = !isLit(house)
      w.leaving = false
      w.place = w.asleep ? 'home' : placeOfVillager(v)
    }
  }
  for (const [key, w] of walkers) {
    if (!lay.homes.has(w.houseId)) walkers.delete(key)
    else if (!seen.has(key)) {
      w.leaving = true
      w.place = 'home'
    }
  }
  for (const w of walkers.values()) {
    const dest = w.place === 'home' ? `home:${w.houseId}` : w.place
    if (dest === w.dest) continue
    const to = spotFor(lay, w.houseId, w.place)
    if (to === undefined) continue
    w.dest = dest
    w.path = route(w, lay, to)
  }
}

/** One step of the town: everyone walks a little, and those who have arrived potter about. */
export function stepWalkers(walkers: Map<string, Walker>, lay: Layout, tick: number, rand: () => number = Math.random) {
  for (const [key, w] of walkers) {
    w.moved = false
    const next = w.path[0]
    if (next !== undefined) {
      const speed = w.y === lay.roadY ? 2 : 1
      const dx = Math.max(-speed, Math.min(speed, next[0] - w.x))
      const dy = Math.max(-speed, Math.min(speed, next[1] - w.y))
      w.x += dx
      w.y += dx === 0 ? dy : 0
      w.moved = true
      if (w.x === next[0] && w.y === next[1]) {
        w.path.shift()
        // Starting a vertical leg: that's the lane we're on now.
        const after = w.path[0]
        if (after !== undefined && after[0] === w.x) w.lane = w.x
      }
      continue
    }
    if (w.leaving) {
      walkers.delete(key)
      continue
    }
    // Arrived: take a little stroll near the spot now and then.
    if (w.asleep || tick < w.restUntil) continue
    w.restUntil = tick + 6 + Math.floor(rand() * 14)
    const spot = spotFor(lay, w.houseId, w.place)
    if (spot === undefined) continue
    const nx = w.place === 'home' ? spot.x - 4 + Math.floor(rand() * 9) : spot.x - 3 + Math.floor(rand() * 7)
    const ny = w.place === 'home' ? spot.y : spot.y - Math.floor(rand() * 2)
    w.path = [[nx, ny]]
  }
}

// ===========================================================================
// Drawing.
// ===========================================================================
function tree(c: Canvas, x: number, y: number, tick: number) {
  const sway = (tick + x) % 10 < 5 ? 0 : 1
  paint(c, x + sway, y, ['.LL.'], { L: C.leaf2 })
  paint(c, x, y + 1, ['LLLL', 'LlLL'], { L: C.leaf, l: C.leaf2 })
  dot(c, x + 1, y + 3, C.trunk)
  dot(c, x + 2, y + 3, C.trunk)
}

function person(c: Canvas, w: Walker, tick: number) {
  const { x, y } = w
  const shirt = w.asleep ? C.sleep : w.accent
  dot(c, x, y - 4, w.hair)
  dot(c, x, y - 3, C.skin)
  dot(c, x - 1, y - 2, shirt)
  dot(c, x, y - 2, shirt)
  dot(c, x + 1, y - 2, shirt)
  dot(c, x, y - 1, shirt)
  if (w.moved && tick % 2 === 0) dot(c, x, y, C.legs)
  else {
    dot(c, x - 1, y, C.legs)
    dot(c, x + 1, y, C.legs)
  }
  if (w.path.length === 0 && w.place !== 'home' && !w.asleep) {
    const b = BUILDINGS.find(one => one.place === w.place)
    if (b === undefined) return
    if (w.place === 'forge') {
      if (tick % 4 < 2) dot(c, x + 2, y - 5, C.smoke)
    } else if (w.place === 'workshop') {
      dot(c, x + 2, y - 2, 0x9a9aa8)
      if (tick % 2 === 0) dot(c, x + 3, y - 3, b.prop)
    } else if (tick % 6 < 4) dot(c, x + 2, y - 2, b.prop)
  }
}

export function drawTown(lay: Layout, walkers: ReadonlyMap<string, Walker>, tick: number): Canvas {
  const c = makeCanvas(lay.cols, lay.rows, C.grass)

  // Grass texture and flowers.
  for (let i = 0; i < (lay.cols * lay.rows) / 2; i++) {
    const n = hash(`g${i}`)
    const x = n % lay.cols
    const y = (n >>> 8) % (lay.rows * 2)
    dot(c, x, y, i % 7 === 0 ? FLOWERS[(n >>> 4) % FLOWERS.length]! : C.grass2)
  }

  // Road and paths.
  box(c, 0, ROAD_TOP, lay.cols, 3, C.road)
  box(c, 0, ROAD_TOP + 3, lay.cols, 1, C.roadEdge)
  for (const { door } of lay.buildings) box(c, door.x - 1, 10, 3, 2, C.road)
  for (const h of lay.homes.values()) {
    box(c, h.home.lane, ROAD_TOP + 3, 1, h.home.y - ROAD_TOP - 2, C.road)
    box(c, h.home.lane, h.home.y, h.x + 7 - h.home.lane, 1, C.road)
  }

  // Buildings.
  for (const { b, x } of lay.buildings) {
    const busy = [...walkers.values()].filter(w => w.place === b.place && !w.asleep).length
    paint(c, x, 2, BUILDING_ART, { r: b.roof, w: b.wall, d: C.door, y: busy > 0 ? C.winLit : C.winDark })
    if (b.place === 'forge') {
      box(c, x + 6, 1, 1, 2, 0x55555f)
      if (busy > 0 && tick % 3 !== 0) dot(c, x + 6 + (tick % 2), 0, C.smoke)
    }
    if (b.place === 'hall') {
      dot(c, x + 4, 0, 0x55555f)
      dot(c, x + 5, 0, tick % 4 < 2 ? 0xff6b8b : 0xffb454)
    }
    if (b.place === 'library') dot(c, x + 4, 4, 0xfff27a)
    if (b.place === 'post') dot(c, x + 8, 9, 0x5c8dff)
    if (b.place === 'workshop') dot(c, x + 4, 4, 0x9a9aa8)
    const name = b.name.length > BW + 1 ? b.name.slice(0, BW + 1) : b.name
    label(c, x + Math.floor((BW - name.length) / 2), 0, name, busy > 0 ? C.text : C.textDim)
  }

  // Houses, one per session.
  for (const h of lay.homes.values()) {
    paint(c, h.x, (h.top + 1) * 2, HOUSE_ART, { r: h.lit ? h.accent : C.sleep, w: 0xf6ecd8, d: C.door, y: h.lit ? C.winLit : C.winDark })
    label(c, h.x - 2, h.top, h.house.name.slice(0, SLOT - 1), h.lit ? C.text : C.textDim)
    if (!h.lit) label(c, h.x + 7, h.top + 1, (tick >> 2) % 2 === 0 ? 'z' : 'Z', C.textDim)
  }

  for (const t of lay.trees) tree(c, t.x, t.y, tick)

  if (lay.pond !== undefined) {
    const { x, y } = lay.pond
    paint(c, x, y, ['.wwwwww.', 'wwwwwwww', '.wwwwww.'], { w: C.water })
    dot(c, x + 2 + (tick % 4), y + 1, C.water2)
  }

  // People, back to front.
  for (const w of [...walkers.values()].sort((a, b) => a.y - b.y)) person(c, w, tick)

  // Two butterflies.
  for (let i = 0; i < 2; i++) {
    const bx = Math.round((Math.sin(tick / 9 + i * 3) * 0.5 + 0.5) * (lay.cols - 4)) + 2
    const by = Math.round(ROAD_TOP + 6 + (Math.cos(tick / 5 + i) * 0.5 + 0.5) * (lay.rows * 2 - ROAD_TOP - 8))
    const g = at(c, bx, by)
    if (g === C.grass || g === C.grass2) dot(c, bx, by, tick % 2 === 0 ? 0xffffff : 0xffd93d)
  }

  return c
}
