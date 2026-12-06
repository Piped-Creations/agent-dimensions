// The big town: the whole pane is the scene, drawn at about twice the detail
// of the small town (16-pixel buildings, 10-pixel people). Same walkers as the
// small town; only the map is bigger. Pure code, no `$`.
//
// Claude Code rounds Raster colors to steps of 17 per channel, so every color
// here is already on that grid (each hex digit doubled) and shades sit at least
// one step apart.
import type { House } from '../types'
import { BUILDINGS, accentOf, at, box, dot, hash, label, makeCanvas, paint } from './town'
import type { Building, Canvas, Layout, Walker } from './town'

/** Narrower panes than this get the small town. */
export const BIG_MIN_COLS = 86

const Y0 = 6 // top of the building roofs, in pixels
const BW = 16 // building width
const ROAD = Y0 + 19 // road top
const ROAD_H = 6
const ROAD_Y = ROAD + 2 // the line people walk along
const HOUSE_ROW = 18 // cell row of the first line of house names
const LINE = 10 // cell rows per line of houses
const SLOT = 20 // pixels per house along a line
const HW = 12 // house width

const C = {
  grass: 0x77bb55,
  grassDark: 0x66aa44,
  grassLight: 0x88cc66,
  road: 0xccaa77,
  roadDark: 0xaa8855,
  roadLight: 0xddbb88,
  curb: 0x998866,
  path: 0xddbb88,
  pathEdge: 0xccaa77,
  outline: 0x332222,
  skin: 0xffcc99,
  skinDark: 0xddaa77,
  eye: 0x332222,
  pants: 0x445577,
  shoes: 0x553322,
  sleep: 0xaaaaaa,
  trunk: 0x885533,
  trunkDark: 0x663322,
  leaf: 0x449944,
  leafDark: 0x337733,
  leafLight: 0x66bb55,
  water: 0x55aadd,
  waterLight: 0x99ddff,
  waterDark: 0x3388bb,
  lit: 0xffdd66,
  litHi: 0xffeeaa,
  dark: 0x445566,
  darkHi: 0x667788,
  door: 0x774422,
  doorDark: 0x552211,
  knob: 0xffcc44,
  stone: 0x999999,
  stoneDark: 0x777777,
  smoke: 0xdddddd,
  smokeDark: 0xbbbbbb,
  houseWall: 0xffeedd,
  houseWallDark: 0xddccbb,
  white: 0xffffff,
  red: 0xdd4455,
  fire: 0xff8833,
  fireHi: 0xffdd44,
  text: 0x113311,
  textDim: 0x446644,
  duck: 0xffffff,
  beak: 0xffaa33,
}
const FLOWERS = [0xff88aa, 0xffee77, 0xffffff, 0xbb99ff] as const

function mix(a: number, b: number, k: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s
  return ch(16) | ch(8) | ch(0)
}
const darker = (c: number) => mix(c, 0x000000, 0.25)
const lighter = (c: number) => mix(c, 0xffffff, 0.3)

function shade(c: Canvas, x: number, y: number) {
  const p = at(c, x, y)
  if (p >= 0) dot(c, x, y, mix(p, 0x223311, 0.25))
}

// ===========================================================================
// Layout.
// ===========================================================================
export function bigLayout(cols: number, houses: readonly House[], isLit: (house: House) => boolean, fillRows = 0): Layout {
  const gap = Math.max(1, Math.floor((cols - BUILDINGS.length * BW) / (BUILDINGS.length + 1)))
  const buildings = BUILDINGS.map((b, i) => {
    const x = gap + i * (BW + gap)
    return { b, x, door: { x: x + 8, y: ROAD + 1, lane: x + 8 } }
  })

  const perLine = Math.max(1, Math.floor((cols - 4) / SLOT))
  const lines = Math.max(1, Math.ceil(houses.length / perLine))
  const homes: Layout['homes'] = new Map()
  houses.forEach((house, i) => {
    const top = HOUSE_ROW + Math.floor(i / perLine) * LINE
    const x = 7 + (i % perLine) * SLOT
    const yard = (top + 1) * 2 + HW + 1
    homes.set(house.id, { house, x, top, home: { x: x + 7, y: yard, lane: x - 3 }, accent: accentOf(house.id), lit: isLit(house) })
  })

  // Fill the pane: a meadow below the houses takes up whatever height is left.
  const needed = HOUSE_ROW + lines * LINE + 1
  const rows = Math.max(needed, fillRows)

  const trees: Layout['trees'] = []
  for (let line = 0; line < lines; line++) {
    const used = Math.min(perLine, houses.length - line * perLine) || 1
    const x = 7 + used * SLOT + 2
    if (x + 10 < cols) trees.push({ x, y: (HOUSE_ROW + line * LINE + 1) * 2 })
  }
  const meadowTop = needed * 2
  let pond: Layout['pond']
  if (rows * 2 - meadowTop >= 14) {
    pond = { x: cols - 30, y: meadowTop + 4 }
    for (let x = 6; x < cols - 36; x += 16) trees.push({ x: x + (hash(`t${x}`) % 5), y: meadowTop + 1 + (hash(`u${x}`) % 3) })
  }
  return { cols, rows, roadY: ROAD_Y, buildings, homes, trees, pond }
}

// ===========================================================================
// Ground: grass, the road and its lamps. Static, cached by size.
// ===========================================================================
const groundCache = new Map<string, Uint32Array>()

function ground(lay: Layout): Uint32Array {
  const key = `${lay.cols}x${lay.rows}`
  const hit = groundCache.get(key)
  if (hit !== undefined) return hit
  const c = makeCanvas(lay.cols, lay.rows, C.grass)
  for (let y = 0; y < lay.rows * 2; y++)
    for (let x = 0; x < lay.cols; x++) {
      const n = hash(`${x},${y}`)
      if (n % 53 === 0) dot(c, x, y, FLOWERS[(n >>> 8) % FLOWERS.length]!)
      else if (n % 7 === 0) dot(c, x, y, C.grassDark)
      else if (n % 11 === 0) dot(c, x, y, C.grassLight)
    }
  // Cobbled road: rows of stones, offset every other row.
  box(c, 0, ROAD - 1, lay.cols, 1, C.curb)
  for (let y = ROAD; y < ROAD + ROAD_H; y++)
    for (let x = 0; x < lay.cols; x++) {
      const row = y - ROAD
      const k = (x + (row >> 1) % 2 * 2) % 4
      dot(c, x, y, row % 2 === 1 && k === 0 ? C.roadDark : k === 1 && row % 2 === 0 ? C.roadLight : C.road)
    }
  box(c, 0, ROAD + ROAD_H, lay.cols, 1, C.curb)
  groundCache.clear()
  groundCache.set(key, c.px.slice())
  return groundCache.get(key)!
}

// ===========================================================================
// Buildings: 16 wide, a shingled roof over a wall with two windows and a door.
// ===========================================================================
function building(c: Canvas, b: Building, x: number, busy: boolean, t: number) {
  const roof = b.roof
  const roofDark = darker(roof)
  const roofLight = lighter(roof)
  const wall = b.wall
  const wallDark = darker(wall)

  // Roof.
  for (let i = 0; i < 8; i++) {
    const y = Y0 + i
    const L = i === 7 ? x - 1 : x + 7 - i
    const R = i === 7 ? x + 16 : x + 8 + i
    for (let px = L; px <= R; px++) {
      const edge = px === L || px === R || i === 7
      const seam = i % 2 === 1 && (px + i) % 4 === 0
      dot(c, px, y, edge || seam ? roofDark : i % 2 === 0 ? roof : roofLight)
    }
  }

  // Wall.
  for (let y = Y0 + 8; y < Y0 + 18; y++)
    for (let px = x; px < x + BW; px++) {
      const row = y - Y0 - 8
      let col = px === x || px === x + BW - 1 ? wallDark : wall
      if (b.place === 'forge' && (row % 3 === 0 || (px + Math.floor(row / 3) * 2) % 5 === 0)) col = wallDark // bricks
      if (b.place !== 'forge' && row === 0) col = wallDark // beam under the roof
      dot(c, px, y, col)
    }
  box(c, x, Y0 + 17, BW, 1, C.stoneDark) // foundation
  box(c, x + 5, Y0 + 18, 6, 1, C.stone) // step

  // Windows: lit while anyone's inside.
  for (const wx of [x + 2, x + 10]) {
    box(c, wx, Y0 + 10, 4, 4, wallDark)
    const glow = b.place === 'forge' && wx === x + 2 && busy ? ((t >> 1) % 2 === 0 ? C.fire : C.fireHi) : busy ? C.lit : C.dark
    box(c, wx + 1, Y0 + 11, 2, 2, glow)
    dot(c, wx + 1, Y0 + 11, busy ? C.litHi : C.darkHi)
  }

  // Door with an arched top.
  box(c, x + 6, Y0 + 12, 4, 6, C.doorDark)
  box(c, x + 7, Y0 + 13, 2, 4, C.door)
  dot(c, x + 6, Y0 + 12, wall)
  dot(c, x + 9, Y0 + 12, wall)
  dot(c, x + 8, Y0 + 15, C.knob)

  // What each building has of its own.
  const cx = x + 8
  if (b.place === 'library') {
    // A round window in the gable and a book sign.
    box(c, cx - 1, Y0 + 4, 2, 2, busy ? C.lit : C.dark)
    paint(c, x + 6, Y0 + 9, ['bBBb'], { b: 0x3355aa, B: 0xffffff })
  }
  if (b.place === 'workshop') {
    // A gear in the gable that turns while someone works.
    const turn = busy ? (t >> 1) % 2 : 0
    paint(c, cx - 2, Y0 + 3, turn ? ['.g.g.', 'ggggg', '.g.g.', 'ggggg', '.g.g.'] : ['g.g.g', '.ggg.', 'gg.gg', '.ggg.', 'g.g.g'], { g: 0xbbbbbb })
  }
  if (b.place === 'forge') {
    // Chimney, smoking while the forge burns.
    box(c, x + 11, Y0 - 1, 3, 5, C.stoneDark)
    box(c, x + 11, Y0 - 1, 3, 1, C.stone)
    if (busy)
      for (let k = 0; k < 3; k++) {
        const age = (t + k * 4) % 12
        dot(c, x + 12 + (age >> 2), Y0 - 2 - (age >> 1), age < 6 ? C.smoke : C.smokeDark)
      }
    // Anvil by the door.
    paint(c, x + 11, Y0 + 15, ['aaaa', '.aa.'], { a: 0x555566 })
  }
  if (b.place === 'post') {
    // An envelope sign, and a mailbox whose flag goes up while mail's out.
    paint(c, x + 6, Y0 + 9, ['wwww'], { w: C.white })
    dot(c, x + 7, Y0 + 9, C.red)
    paint(c, x + 12, Y0 + 14, ['bbb', 'bbb', '.p.', '.p.'], { b: 0x3366cc, p: C.trunkDark })
    if (busy) paint(c, x + 15, Y0 + 12, ['rr', 'p.'], { r: C.red, p: C.trunkDark })
  }
  if (b.place === 'hall') {
    // A clock tower over the roof, with a flag while someone's on duty.
    box(c, cx - 2, Y0 - 2, 4, 5, wall)
    box(c, cx - 2, Y0 - 3, 4, 1, roofDark)
    box(c, cx - 1, Y0 - 1, 2, 2, C.white)
    dot(c, cx - 1 + ((t >> 3) % 2), Y0 - 1, C.outline)
    if (busy) {
      dot(c, cx, Y0 - 4, C.trunkDark)
      dot(c, cx, Y0 - 5, C.trunkDark)
      dot(c, cx + 1, Y0 - 5 + ((t >> 1) % 2), C.red)
      dot(c, cx + 2, Y0 - 5, C.red)
    }
  }
}

// ===========================================================================
// Houses: 12 wide, roof in the session's color.
// ===========================================================================
function house(c: Canvas, x: number, y: number, accent: number, lit: boolean, t: number) {
  const roof = lit ? accent : C.sleep
  const roofDark = darker(roof)
  const roofLight = lighter(roof)
  // Chimney first so the roof overlaps its foot.
  box(c, x + 8, y - 1, 2, 4, C.stoneDark)
  if (lit)
    for (let k = 0; k < 2; k++) {
      const age = (t + k * 6) % 12
      dot(c, x + 9 + (age >> 2), y - 2 - (age >> 1), C.smoke)
    }
  for (let i = 0; i < 6; i++) {
    const L = i === 5 ? x - 1 : x + 5 - i
    const R = i === 5 ? x + 12 : x + 6 + i
    for (let px = L; px <= R; px++) dot(c, px, y + i, px === L || px === R || i === 5 ? roofDark : i % 2 === 0 ? roof : roofLight)
  }
  for (let yy = y + 6; yy < y + 12; yy++)
    for (let px = x + 1; px < x + 11; px++) dot(c, px, yy, px === x + 1 || px === x + 10 ? C.houseWallDark : C.houseWall)
  // Window and door.
  box(c, x + 2, y + 7, 3, 3, C.houseWallDark)
  dot(c, x + 3, y + 8, lit ? C.lit : C.dark)
  box(c, x + 6, y + 7, 3, 5, C.doorDark)
  box(c, x + 7, y + 8, 1, 4, C.door)
  dot(c, x + 7, y + 10, C.knob)
  // A flower box.
  paint(c, x + 2, y + 10, ['fgf'], { f: lit ? 0xff88aa : C.sleep, g: C.leaf })
}

// ===========================================================================
// Trees, the pond and critters.
// ===========================================================================
function tree(c: Canvas, x: number, y: number, t: number) {
  for (let dx = 0; dx < 9; dx++) shade(c, x + dx, y + 12)
  box(c, x + 3, y + 8, 3, 4, C.trunk)
  box(c, x + 5, y + 8, 1, 4, C.trunkDark)
  const sway = Math.sin(t / 15 + x) > 0.4 ? 1 : 0
  for (let dy = 0; dy < 9; dy++)
    for (let dx = 0; dx < 9; dx++) {
      const nx = (dx - 4) / 4.5
      const ny = (dy - 4) / 4.2
      if (nx * nx + ny * ny > 1) continue
      const col = nx + ny > 0.7 ? C.leafDark : nx + ny < -0.6 ? C.leafLight : C.leaf
      dot(c, x + dx + (dy < 3 ? sway : 0), y + dy, col)
    }
  dot(c, x + 2, y + 3, 0xdd4444) // an apple
}

function pondArt(c: Canvas, x: number, y: number, t: number) {
  const W = 22
  const H = 8
  for (let dy = 0; dy < H; dy++)
    for (let dx = 0; dx < W; dx++) {
      const nx = (dx - W / 2 + 0.5) / (W / 2)
      const ny = (dy - H / 2 + 0.5) / (H / 2)
      const d = nx * nx + ny * ny
      if (d > 1) continue
      dot(c, x + dx, y + dy, d > 0.7 ? C.waterDark : C.water)
    }
  // Ripples drift; a duck paddles back and forth.
  for (let k = 0; k < 3; k++) dot(c, x + 4 + ((t >> 2) + k * 6) % (W - 8), y + 2 + k * 2, C.waterLight)
  const span = W - 8
  const p = (t >> 1) % (span * 2)
  const dx = p < span ? p : span * 2 - p
  const right = p < span
  paint(c, x + 4 + dx, y + 2, right ? ['.wb', 'ww.'] : ['bw.', '.ww'], { w: C.duck, b: C.beak })
  // Reeds.
  paint(c, x - 1, y + 1, ['g.', 'gg', '.g'], { g: C.leafDark })
}

function butterflies(c: Canvas, lay: Layout, t: number) {
  for (let i = 0; i < 3; i++) {
    const bx = Math.round((Math.sin(t / 23 + i * 2.1) * 0.5 + 0.5) * (lay.cols - 6)) + 3
    const by = Math.round(ROAD + ROAD_H + 3 + (Math.cos(t / 17 + i) * 0.5 + 0.5) * (lay.rows * 2 - ROAD - ROAD_H - 6))
    const g = at(c, bx, by)
    if (g !== C.grass && g !== C.grassDark && g !== C.grassLight) continue
    const col = FLOWERS[i % FLOWERS.length]!
    if (t % 4 < 2) {
      dot(c, bx - 1, by, col)
      dot(c, bx + 1, by, col)
    } else {
      dot(c, bx - 1, by - 1, col)
      dot(c, bx + 1, by - 1, col)
    }
    dot(c, bx, by, C.outline)
  }
}

// ===========================================================================
// People: 5 wide, 10 tall, standing on (x, y).
// ===========================================================================
const PERSON = ['.HHH.', 'HHHHH', 'HeseH', '.sss.', 'aAAAa', 'sAAAs', '.AAA.', '.ppp.']
const LEGS_STAND = ['.p.p.', '.b.b.']
const LEGS_WALK = ['p...p', 'b...b']

function person(c: Canvas, w: Walker, t: number) {
  const { x, y } = w
  const asleep = w.asleep
  const shirt = asleep ? C.sleep : w.accent
  for (let dx = -2; dx <= 2; dx++) shade(c, x + dx, y + 1)
  const walking = w.moved && (t >> 1) % 2 === 0
  paint(c, x - 2, y - 9, [...PERSON, ...(walking ? LEGS_WALK : LEGS_STAND)], {
    H: w.hair,
    e: asleep ? C.skinDark : C.eye,
    s: C.skin,
    a: darker(shirt),
    A: shirt,
    p: C.pants,
    b: C.shoes,
  })
  if (asleep || w.path.length > 0 || w.place === 'home') return
  // What they're doing, held out to the right.
  const p = (t >> 1) % 4
  if (w.place === 'library') paint(c, x + 3, y - 5, ['bB', 'bB'], { b: 0x3355aa, B: C.white })
  if (w.place === 'workshop') paint(c, x + 3, y - 6 + (p % 2), ['gg', '.w'], { g: 0x888888, w: C.trunk })
  if (w.place === 'forge') dot(c, x + 3, y - 5, p % 2 === 0 ? C.fire : C.fireHi)
  if (w.place === 'post') paint(c, x + 3, y - 5, ['ww'], { w: C.white })
  if (w.place === 'hall' && p < 2) paint(c, x + 3, y - 10, ['wwww', 'w...', '.w..'], { w: C.white })
}

export function drawBigTown(lay: Layout, walkers: ReadonlyMap<string, Walker>, t: number): Canvas {
  const c = makeCanvas(lay.cols, lay.rows, C.grass)
  c.px.set(ground(lay))

  // Lamp posts between the buildings.
  for (let i = 0; i <= lay.buildings.length; i++) {
    const right = lay.buildings[i]?.x ?? lay.cols
    const left = i === 0 ? 0 : lay.buildings[i - 1]!.x + BW
    const lx = Math.floor((left + right) / 2)
    if (right - left < 3 || lx >= lay.cols) continue
    box(c, lx, ROAD - 6, 1, 6, C.outline)
    paint(c, lx - 1, ROAD - 8, ['ooo', 'olo'], { o: C.outline, l: C.lit })
  }

  // Paths from the road to each house.
  for (const lot of lay.homes.values()) {
    box(c, lot.home.lane - 1, ROAD + ROAD_H + 1, 3, Math.max(0, lot.home.y - ROAD - ROAD_H), C.path)
    box(c, lot.home.lane - 1, lot.home.y - 1, lot.x + 10 - lot.home.lane, 3, C.path)
  }

  const crew = [...walkers.values()]
  for (const { b, x } of lay.buildings) {
    const busy = crew.some(w => w.place === b.place && !w.asleep)
    building(c, b, x, busy, t)
    const name = b.name.length > BW ? b.name.slice(0, BW) : b.name
    label(c, x + Math.floor((BW - name.length) / 2), 0, name, busy ? C.text : C.textDim)
  }

  for (const lot of lay.homes.values()) {
    house(c, lot.x, (lot.top + 1) * 2, lot.accent, lot.lit, t)
    const name = lot.house.name.slice(0, SLOT - 2)
    label(c, lot.x + 6 - Math.floor(name.length / 2), lot.top, name, lot.lit ? C.text : C.textDim)
  }

  for (const tr of lay.trees) tree(c, tr.x, tr.y, t)
  if (lay.pond !== undefined) pondArt(c, lay.pond.x, lay.pond.y, t)

  for (const w of crew.sort((a, b) => a.y - b.y)) person(c, w, t)
  butterflies(c, lay, t)
  return c
}
