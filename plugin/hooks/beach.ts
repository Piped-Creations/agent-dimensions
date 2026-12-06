// The crab beach theme: same map layout and walkers as the town, drawn as a
// beach with crabs, seashell homes and beach spots.
//
// `t` is the frame number (FRAME_MS apart). The Raster shows about 1024 color
// pairs at once, so shading comes from a small fixed palette, not gradients.
import type { Place } from '../types'
import { BW, ROAD_TOP, SLOT, at, box, dot, hash, label, makeCanvas, paint } from './town'
import type { Canvas, Layout, Walker } from './town'

const B = {
  sand: 0xf0d89c,
  sandLight: 0xf7e7b8,
  sandShade: 0xe4c88a,
  sandDeep: 0xd6b676,
  wetSand: 0xd9bd84,
  seaDeep: 0x2f8fcf,
  sea: 0x4fb3e0,
  seaLight: 0x7fd0f0,
  foam: 0xf2fbff,
  plank: 0xc8955a,
  plankLight: 0xdcaa6c,
  seam: 0x8f6036,
  crab: 0xe8704e,
  crabLight: 0xff9a72,
  crabDark: 0xa8452f,
  eye: 0x2b2b2b,
  hat: 0xffd93d,
  hatBand: 0xe04f5f,
  sleep: 0xb8aea4,
  sleepDark: 0x8f877f,
  shellSleep: 0xcfc6bc,
  rock: 0x9a9aa8,
  rockLight: 0xbdbdca,
  rockDark: 0x6c6c7a,
  pool: 0x4fb3e0,
  poolLight: 0xbfeaff,
  star: 0xff8fb1,
  castle: 0xe2bf7e,
  castleLight: 0xf2d79e,
  castleDark: 0xb8965a,
  wood: 0x8a5a34,
  woodDark: 0x5e3b20,
  flameWhite: 0xfff4c2,
  flameYellow: 0xffd93d,
  flameOrange: 0xff9a3d,
  flameRed: 0xe8503a,
  glow: 0xf7cf8a,
  bottle: 0x3fae6a,
  bottleLight: 0x7fd89a,
  paper: 0xfff3e0,
  cork: 0xb07a4a,
  red: 0xe04f5f,
  white: 0xffffff,
  text: 0x5a3a22,
  textDim: 0x9a8060,
  leaf: 0x3f9a4a,
  leafLight: 0x6cc66b,
  trunk: 0x9a6a3a,
  trunkDark: 0x6e4524,
  coconut: 0x6e4524,
  towel: 0x5c8dff,
  gull: 0xffffff,
  gullWing: 0xd8dde6,
}

const SPOT_NAME: Record<Exclude<Place, 'home'>, string> = {
  library: 'TIDE POOL',
  workshop: 'CASTLE',
  forge: 'BONFIRE',
  post: 'BOTTLES',
  hall: 'TOWER',
}

function mix(a: number, b: number, k: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s
  return ch(16) | ch(8) | ch(0)
}

/** Darkens whatever is already at (x, y): soft shadows that work on sand and planks alike. */
function shade(c: Canvas, x: number, y: number) {
  const p = at(c, x, y)
  if (p >= 0) dot(c, x, y, mix(p, 0x5a3a22, 0.22))
}

// ===========================================================================
// Ground: rippled sand and the boardwalk. Static, so it's cached by size and a
// frame only copies it.
// ===========================================================================
const groundCache = new Map<string, Uint32Array>()

function sandAt(x: number, y: number) {
  const ripple = (y + Math.round(Math.sin(x / 4.5) * 1.2 + Math.sin(x / 11) * 1.5) + 60) % 6
  const n = hash(`${x},${y}`)
  if (n % 97 === 0) return [B.white, B.star, 0xffb36b][n % 3]!
  if (ripple === 0) return B.sandShade
  if (ripple === 1 && n % 3 === 0) return B.sandLight
  return n % 11 === 0 ? B.sandShade : B.sand
}

function ground(lay: Layout): Uint32Array {
  const key = `${lay.cols}x${lay.rows}`
  let px = groundCache.get(key)
  if (px !== undefined) return px
  const c = makeCanvas(lay.cols, lay.rows, B.sand)
  for (let y = 3; y < lay.rows * 2; y++) for (let x = 0; x < lay.cols; x++) dot(c, x, y, sandAt(x, y))
  // Boardwalk: planks with seams and a shadow under the edge.
  box(c, 0, ROAD_TOP, lay.cols, 3, B.plank)
  for (let x = 0; x < lay.cols; x++) {
    dot(c, x, ROAD_TOP, B.plankLight)
    if (x % 5 === 0) box(c, x, ROAD_TOP, 1, 3, B.seam)
  }
  box(c, 0, ROAD_TOP + 3, lay.cols, 1, B.seam)
  for (let x = 0; x < lay.cols; x++) dot(c, x, ROAD_TOP + 4, B.sandDeep)
  groundCache.clear()
  groundCache.set(key, (px = c.px.slice()))
  return px
}

function surf(c: Canvas, t: number) {
  for (let x = 0; x < c.cols; x++) {
    const n = hash(`w${x}`)
    dot(c, x, 0, (x * 7 + (t >> 1) + n) % 23 === 0 ? B.seaLight : B.seaDeep)
    dot(c, x, 1, B.sea)
    // The wash runs up the sand and back: foam at its edge, wet sand behind.
    const reach = Math.sin(t / 9 + x / 7) + Math.sin(t / 5.3 - x / 13) * 0.5
    if (reach > 0.9) dot(c, x, 2, B.foam)
    else if (reach > 0.2) {
      dot(c, x, 1, B.foam)
      dot(c, x, 2, B.wetSand)
    } else if (reach > -0.6) dot(c, x, 2, B.wetSand)
  }
}

// ===========================================================================
// Beach spots, each 9 pixels wide, between the surf and the boardwalk.
// ===========================================================================
const POOL = [
  '..ooooo..',
  '.oRRrRRo.',
  'oRwwwwwRo',
  'oRwwwwwro',
  'orwwwwwro',
  '.orwwwro.',
  '..ooooo..',
]
const CASTLE = [
  '.l.l.l.l.',
  '.LtLtLtL.',
  '.ttdttdt.',
  '.ttttttt.',
  'lttttttdT',
  'tTTTTTTTT',
]
const DOCK = ['kKkKkKkKk', 'kkkkkkkkk', 'S.......S', 'S.......S']
const TOWER = [
  '.uwuwuwu.',
  'uwuwuwuwu',
  '..p...p..',
  '..bBBBb..',
  '..bBbBb..',
  '..p...p..',
  '.p.....p.',
  'p.......p',
]

function pool(c: Canvas, x: number, busy: boolean, t: number) {
  paint(c, x, 3, POOL, { o: B.rockDark, R: B.rockLight, r: B.rock, w: B.pool })
  // A starfish and a sparkle that drifts across the water.
  paint(c, x + 5, 6, ['.s', 'ss'], { s: B.star })
  const k = (t >> 2) % 5
  dot(c, x + 2 + k, 5 + (k % 2), B.poolLight)
  if (busy && (t >> 1) % 3 === 0) dot(c, x + 4, 4, B.white)
}

function castle(c: Canvas, x: number, busy: boolean, t: number) {
  paint(c, x, 4, CASTLE, { l: B.castleLight, L: B.castleLight, t: B.castle, T: B.castleDark, d: B.castleDark })
  // A flag on a stick that waves while someone builds.
  box(c, x + 4, 1, 1, 3, B.wood)
  const wave = busy ? (t >> 1) % 2 : 0
  dot(c, x + 5, 1 + wave, B.red)
  dot(c, x + 6, 1, B.red)
  // Moat.
  for (let dx = 0; dx < 9; dx++) dot(c, x + dx, 10, dx % 4 === (t >> 2) % 4 ? B.seaLight : B.sea)
}

function bonfire(c: Canvas, x: number, busy: boolean, t: number) {
  // Warm glow on the sand while it burns.
  if (busy)
    for (let dy = 3; dy < 11; dy++)
      for (let dx = -1; dx < 10; dx++) {
        const d = Math.hypot(dx - 4, (dy - 7) * 1.4)
        const p = at(c, x + dx, dy)
        if (d < 5.5 && (d < 4 || (dx + dy + (t >> 2)) % 2 === 0) && (p === B.sand || p === B.sandShade || p === B.sandLight))
          dot(c, x + dx, dy, B.glow)
      }
  // Ring of stones and crossed logs.
  paint(c, x, 7, ['.LlLlLlL.', 'r.r.r.r.r'], { L: B.wood, l: B.woodDark, r: B.rock })
  // Flames: a column per x, flickering height, white at the root to red at the tip.
  const heights = busy ? [1, 3, 4, 5, 4, 3, 1] : [0, 1, 1, 2, 1, 1, 0]
  for (let i = 0; i < heights.length; i++) {
    const tall = heights[i]! + (busy ? (hash(`${t >> 1}:${i}`) % 3) - 1 : 0)
    for (let k = 0; k < tall; k++) {
      const f = k / Math.max(1, tall - 1)
      const col = busy
        ? f < 0.2 && i > 1 && i < 5
          ? B.flameWhite
          : f < 0.5
            ? B.flameYellow
            : f < 0.8
              ? B.flameOrange
              : B.flameRed
        : k === 0
          ? B.flameOrange
          : B.flameRed
      dot(c, x + 1 + i, 6 - k, col)
    }
  }
  // Sparks float up.
  if (busy)
    for (let s = 0; s < 2; s++) {
      const n = hash(`spark${s}:${(t + s * 5) >> 2}`)
      dot(c, x + 2 + (n % 5), 1 - (((t + s * 5) >> 1) % 2), B.flameYellow)
    }
}

function dock(c: Canvas, x: number, busy: boolean, t: number) {
  paint(c, x, 6, DOCK, { k: B.plank, K: B.plankLight, S: B.woodDark })
  // A message in a bottle, bobbing while mail goes out.
  const bob = busy ? (t >> 2) % 2 : 0
  paint(c, x + 3, 1 + bob, ['.c.', 'gGg', 'gpg', 'gpg', 'ggg'], { c: B.cork, g: B.bottle, G: B.bottleLight, p: B.paper })
  paint(c, x, 4, ['g', 'g'], { g: B.bottle })
  paint(c, x + 8, 4, ['G', 'g'], { g: B.bottle, G: B.bottleLight })
}

function tower(c: Canvas, x: number, busy: boolean, t: number) {
  paint(c, x, 2, TOWER, { u: B.red, w: B.white, p: B.wood, b: B.white, B: busy ? B.flameYellow : 0x6aa0c8 })
  // Flag on the roof, up and waving while someone's on duty.
  dot(c, x + 4, 1, B.wood)
  if (busy) {
    dot(c, x + 4, 0, B.wood)
    dot(c, x + 5, (t >> 1) % 2, B.red)
    dot(c, x + 6, 0, B.red)
  }
}

const SPOT_DRAW: Record<Exclude<Place, 'home'>, (c: Canvas, x: number, busy: boolean, t: number) => void> = {
  library: pool,
  workshop: castle,
  forge: bonfire,
  post: dock,
  hall: tower,
}

// ===========================================================================
// Homes, palms, the umbrella and gulls.
// ===========================================================================
function shell(c: Canvas, x: number, y: number, accent: number, lit: boolean) {
  const a = lit ? accent : B.shellSleep
  paint(c, x, y, ['..aAa..', '.aAaAa.', 'aAaAaAa', 'aAaAaAa', '.dadad.', '..ddd..'], {
    a,
    A: mix(a, 0xffffff, 0.45),
    d: mix(a, 0x000000, 0.25),
  })
  if (lit) dot(c, x + 3, y + 4, B.flameYellow) // a lamp in the doorway
}

function palm(c: Canvas, x: number, y: number, t: number) {
  const sway = Math.sin(t / 12 + x) > 0.3 ? 1 : 0
  for (let dx = 0; dx < 5; dx++) shade(c, x + dx, y + 6)
  paint(c, x, y + 3, ['..t..', '..T..', '.tTt.'], { t: B.trunk, T: B.trunkDark })
  paint(c, x - 1 + sway, y, ['.GG.GG.', 'GgGgGgG', 'g.cgc.g'], { G: B.leafLight, g: B.leaf, c: B.coconut })
}

function umbrella(c: Canvas, x: number, y: number) {
  for (let dx = 0; dx < 8; dx++) shade(c, x + dx, y + 4)
  paint(c, x + 4, y + 2, ['bwbwb', 'bwbwb'], { b: B.towel, w: B.white })
  paint(c, x, y - 1, ['..rwrw..', '.rwrwrwr', 'rwrwrwrw', '...p....', '...p....'], { r: B.red, w: B.white, p: B.wood })
}

function gulls(c: Canvas, lay: Layout, t: number) {
  for (let i = 0; i < 2; i++) {
    const gx = Math.round(((t * (0.5 + i * 0.25) + i * 40) % (lay.cols + 10)) - 5)
    const gy = 4 + i * 9 + Math.round(Math.sin(t / 12 + i) * 2)
    const up = (t >> 1) % 3 === 0 ? 1 : 0
    shade(c, gx, gy + 7)
    shade(c, gx + 1, gy + 7)
    dot(c, gx, gy, B.gull)
    dot(c, gx + 1, gy, B.gull)
    dot(c, gx - 1, gy - up, B.gullWing)
    dot(c, gx + 2, gy - up, B.gullWing)
  }
}

// ===========================================================================
// Crabs: about 7 pixels wide, standing on (x, y).
// ===========================================================================
function crab(c: Canvas, w: Walker, t: number) {
  const { x, y } = w
  const sleeping = w.asleep
  const body = sleeping ? B.sleep : B.crab
  const light = sleeping ? B.shellSleep : B.crabLight
  const dark = sleeping ? B.sleepDark : B.crabDark
  const claw = sleeping ? B.sleep : w.accent
  const working = w.path.length === 0 && w.place !== 'home' && !sleeping
  const snap = working && (t >> 1) % 2 === 0

  for (let dx = -2; dx <= 2; dx++) shade(c, x + dx, y + 1)

  // Legs: scuttling while it walks.
  const step = w.moved && (t >> 1) % 2 === 0
  for (const dx of step ? [-3, -1, 1, 3] : [-2, 0, 2]) dot(c, x + dx, y, dark)

  // Body: shell with a highlight and a dark rim.
  paint(c, x - 2, y - 3, ['.LLb.', 'Lbbbb', 'ddddd'], { L: light, b: body, d: dark })
  if (sleeping) {
    dot(c, x - 1, y - 3, dark)
    dot(c, x + 1, y - 3, dark)
  } else {
    dot(c, x - 1, y - 4, B.eye)
    dot(c, x + 1, y - 4, B.eye)
  }

  // Claws: raised and snapping at work, resting at the sides otherwise.
  const cy = snap ? y - 4 : y - 3
  const clawDark = mix(claw, 0x000000, 0.25)
  for (const side of [-1, 1]) {
    dot(c, x + 3 * side, cy, claw)
    dot(c, x + 3 * side, cy + 1, clawDark)
    if (snap) dot(c, x + 4 * side, cy - 1, claw)
  }

  // The main agent wears a sun hat.
  if (w.vid === 'main') paint(c, x - 2, y - 6, ['.HHH.', 'HrrrH'], { H: sleeping ? B.sleep : B.hat, r: sleeping ? B.sleepDark : B.hatBand })

  if (!working) return
  // What it's up to, by place.
  const p = (t >> 1) % 6
  if (w.place === 'library' && p < 3) dot(c, x + 4, y - 3 - p, B.poolLight) // bubbles
  if (w.place === 'workshop' && p % 2 === 0) dot(c, x + 4, y - 2 - (p >> 1), B.castleDark) // flung sand
  if (w.place === 'forge') dot(c, x + 4, y - 5 + (p % 2), p % 2 === 0 ? B.flameOrange : B.flameYellow)
  if (w.place === 'post') paint(c, x + 4, y - 3, ['g', 'g'], { g: B.bottle })
  if (w.place === 'hall' && p < 3) dot(c, x + 4, y - 4, B.red)
}

export function drawBeach(lay: Layout, walkers: ReadonlyMap<string, Walker>, t: number): Canvas {
  const c = makeCanvas(lay.cols, lay.rows, B.sand)
  c.px.set(ground(lay))
  surf(c, t)

  // Sandy paths to each spot and shell.
  for (const { door } of lay.buildings) box(c, door.x - 1, 11, 3, 1, B.sandShade)
  for (const lot of lay.homes.values()) {
    box(c, lot.home.lane, ROAD_TOP + 5, 1, Math.max(0, lot.home.y - ROAD_TOP - 4), B.wetSand)
    box(c, lot.home.lane, lot.home.y + 1, lot.x + 7 - lot.home.lane, 1, B.wetSand)
  }

  const crew = [...walkers.values()]
  for (const { b, x } of lay.buildings) {
    const busy = crew.some(w => w.place === b.place && !w.asleep && w.path.length === 0)
    SPOT_DRAW[b.place](c, x, busy, t)
    const name = SPOT_NAME[b.place]
    label(c, x + Math.floor((BW - name.length) / 2), 0, name, busy ? B.white : B.foam)
  }

  for (const lot of lay.homes.values()) {
    for (let dx = 0; dx < 7; dx++) shade(c, lot.x + dx, (lot.top + 1) * 2 + 6)
    shell(c, lot.x, (lot.top + 1) * 2, lot.accent, lot.lit)
    label(c, lot.x - 2, lot.top, lot.house.name.slice(0, SLOT - 1), lot.lit ? B.text : B.textDim)
    if (!lot.lit) label(c, lot.x + 7, lot.top + 1, (t >> 3) % 2 === 0 ? 'z' : 'Z', B.textDim)
  }

  for (const tr of lay.trees) palm(c, tr.x, tr.y, t)
  if (lay.pond !== undefined) umbrella(c, lay.pond.x, lay.pond.y)

  for (const w of crew.sort((a, b) => a.y - b.y)) crab(c, w, t)
  gulls(c, lay, t)
  return c
}
