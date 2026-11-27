// The crab beach theme: same map layout and walkers as the town, drawn as a
// beach with crabs, seashell homes and beach spots.
import type { Place } from '../types'
import { BW, ROAD_TOP, SLOT, box, dot, hash, label, makeCanvas, paint } from './town'
import type { Canvas, Layout, Walker } from './town'

const B = {
  sand: 0xf2dca0,
  sand2: 0xebd295,
  wetSand: 0xe0c48c,
  plank: 0xc8955a,
  seam: 0x9c6b3c,
  sea: 0x4fb3e0,
  foam: 0xeaf8ff,
  crab: 0xe8704e,
  crabDark: 0xb8503a,
  eye: 0x2b2b2b,
  hat: 0xffd93d,
  sleep: 0xb8aea4,
  shellSleep: 0xcfc6bc,
  rock: 0x9a9aa8,
  pool: 0x5bb7e8,
  castle: 0xe2bf7e,
  castleDark: 0xb8965a,
  wood: 0x8a5a34,
  flame: 0xff7a3d,
  flame2: 0xffd93d,
  bottle: 0x3fae6a,
  red: 0xe04f5f,
  white: 0xffffff,
  text: 0x5a3a22,
  textDim: 0x9a8060,
  leaf: 0x3f9a4a,
}

const CONFETTI = [0xffffff, 0xff9fb0, 0xffb36b] as const

const SPOT_NAME: Record<Exclude<Place, 'home'>, string> = {
  library: 'TIDE POOL',
  workshop: 'CASTLE',
  forge: 'BONFIRE',
  post: 'BOTTLES',
  hall: 'TOWER',
}

export const BEACH_NAMES: Record<Place, string> = {
  library: 'tide pool',
  workshop: 'sandcastle',
  forge: 'bonfire',
  post: 'bottle dock',
  hall: 'lifeguard tower',
  home: 'shell',
}

const SPOT_ART: Record<Exclude<Place, 'home'>, readonly string[]> = {
  library: ['.........', '.........', '...rrr...', '.rrwwwrr.', 'rwwwwswwr', 'rwwwwwwwr', '.rrwwwrr.', '...rrr...'],
  workshop: ['....f....', '....p....', '.t.ttt.t.', '.ttttttt.', '.ttdttdt.', '.ttttttt.', 'ttttttttt', 'tTTTTTTTt'],
  forge: ['.........', '....F....', '...FYF...', '..FYYYF..', '...FYF...', '..lllll..', '.l.lll.l.', '..r.r.r..'],
  post: ['....n....', '...ggg...', '...ggg...', '...ggg...', '.kkkkkkk.', '.kskskks.', '.kkkkkkk.', '.k.....k.'],
  hall: ['..ururu..', '.urururu.', '....p....', '..rwrwr..', '..r...r..', '.r.....r.', '.r.....r.', 'r.......r'],
}

function lighten(color: number, by: number) {
  const ch = (shift: number) => {
    const v = (color >> shift) & 255
    return Math.round(v + (255 - v) * by) << shift
  }
  return ch(16) | ch(8) | ch(0)
}

function spot(c: Canvas, place: Exclude<Place, 'home'>, x: number, busy: boolean, tick: number) {
  const fire = busy && place === 'forge'
  const flames: Record<string, number> = fire ? { F: tick % 2 === 0 ? B.flame : B.flame2, Y: tick % 2 === 0 ? B.flame2 : B.flame } : {}
  paint(c, x, 2, SPOT_ART[place], {
    ...flames,
    r: place === 'library' || place === 'forge' ? B.rock : B.red,
    w: place === 'hall' ? B.white : B.pool,
    s: place === 'library' ? 0xff8fb1 : B.seam,
    t: B.castle,
    T: B.castleDark,
    d: B.castleDark,
    f: B.red,
    p: B.wood,
    l: B.wood,
    n: B.wood,
    g: B.bottle,
    k: B.plank,
    u: B.red,
  })
  if (place === 'library' && tick % 4 < 2) dot(c, x + 3 + (tick % 3), 6, 0xbfe6ff)
}

function shell(c: Canvas, x: number, y: number, accent: number, lit: boolean) {
  const a = lit ? accent : B.shellSleep
  paint(c, x, y, ['...a...', '..aAa..', '.aAaAa.', 'aAaAaAa', 'aaaaaaa', '.aa.aa.'], { a, A: lighten(a, 0.45) })
}

function palm(c: Canvas, x: number, y: number, tick: number) {
  const sway = (tick + x) % 12 < 6 ? 0 : 1
  paint(c, x + sway, y, ['gg.gg', '.ggg.'], { g: B.leaf })
  paint(c, x, y + 2, ['..t..', '..t..', '.ttt.'], { t: B.wood })
}

function crab(c: Canvas, w: Walker, tick: number) {
  const { x, y } = w
  const body = w.asleep ? B.sleep : B.crab
  const claw = w.asleep ? B.sleep : w.accent
  const working = w.path.length === 0 && w.place !== 'home' && !w.asleep
  const snap = working && tick % 2 === 0 ? 1 : 0
  if (w.vid === 'main') box(c, x - 1, y - 4, 3, 1, w.asleep ? B.sleep : B.hat)
  if (!w.asleep) {
    dot(c, x - 1, y - 3, B.eye)
    dot(c, x + 1, y - 3, B.eye)
  }
  dot(c, x - 2, y - 2 - snap, claw)
  dot(c, x + 2, y - 2 - snap, claw)
  box(c, x - 1, y - 2, 3, 2, body)
  const legs = w.moved && tick % 2 === 0 ? [-1, 1] : [-2, 0, 2]
  for (const dx of legs) dot(c, x + dx, y, B.crabDark)
  if (!working) return
  if (w.place === 'library') dot(c, x + 3, y - 3 - (tick % 3), 0xbfe6ff)
  if (w.place === 'workshop' && tick % 3 !== 0) dot(c, x + 3, y - 3, B.castleDark)
  if (w.place === 'forge') dot(c, x + 3, y - 4 + (tick % 2), tick % 2 === 0 ? B.flame : B.flame2)
  if (w.place === 'post') dot(c, x + 3, y - 2, B.bottle)
  if (w.place === 'hall' && tick % 4 < 2) dot(c, x + 3, y - 3, B.red)
}

export function drawBeach(lay: Layout, walkers: ReadonlyMap<string, Walker>, tick: number): Canvas {
  const c = makeCanvas(lay.cols, lay.rows, B.sand)

  // Sand texture with little shells.
  for (let i = 0; i < (lay.cols * lay.rows) / 2; i++) {
    const n = hash(`s${i}`)
    dot(c, n % lay.cols, (n >>> 8) % (lay.rows * 2), i % 9 === 0 ? CONFETTI[(n >>> 4) % CONFETTI.length]! : B.sand2)
  }

  // The sea along the top, with rolling foam.
  box(c, 0, 0, lay.cols, 2, B.sea)
  for (let x = 0; x < lay.cols; x++) if ((x + tick) % 6 < 2) dot(c, x, 1, B.foam)

  // Boardwalk and sandy paths.
  box(c, 0, ROAD_TOP, lay.cols, 3, B.plank)
  for (let x = (tick >> 3) % 4; x < lay.cols; x += 4) box(c, x, ROAD_TOP, 1, 3, B.seam)
  box(c, 0, ROAD_TOP + 3, lay.cols, 1, B.seam)
  for (const { door } of lay.buildings) box(c, door.x - 1, 10, 3, 2, B.wetSand)
  for (const h of lay.homes.values()) {
    box(c, h.home.lane, ROAD_TOP + 4, 1, h.home.y - ROAD_TOP - 3, B.wetSand)
    box(c, h.home.lane, h.home.y, h.x + 7 - h.home.lane, 1, B.wetSand)
  }

  // Beach spots.
  for (const { b, x } of lay.buildings) {
    const busy = [...walkers.values()].some(w => w.place === b.place && !w.asleep && w.path.length === 0)
    spot(c, b.place, x, busy, tick)
    const name = SPOT_NAME[b.place]
    label(c, x + Math.floor((BW - name.length) / 2), 0, name, busy ? B.white : 0xbfe6ff)
  }

  // Seashell homes, one per session.
  for (const h of lay.homes.values()) {
    shell(c, h.x, (h.top + 1) * 2, h.accent, h.lit)
    label(c, h.x - 2, h.top, h.house.name.slice(0, SLOT - 1), h.lit ? B.text : B.textDim)
    if (!h.lit) label(c, h.x + 7, h.top + 1, (tick >> 2) % 2 === 0 ? 'z' : 'Z', B.textDim)
  }

  for (const t of lay.trees) palm(c, t.x, t.y, tick)

  // A beach umbrella and towel where the town has its pond.
  if (lay.pond !== undefined) {
    const { x, y } = lay.pond
    paint(c, x, y - 1, ['.rwrwrw.', 'rwrwrwrw', '...p....', '...p....', '..bwbwb.'], { r: B.red, w: B.white, p: B.wood, b: 0x5c8dff })
  }

  for (const w of [...walkers.values()].sort((a, b) => a.y - b.y)) crab(c, w, tick)

  // Two seagulls gliding over everything.
  for (let i = 0; i < 2; i++) {
    const gx = Math.round(((tick * (1 + i * 0.5) + i * 40) % (lay.cols + 10)) - 5)
    const gy = 4 + i * 9 + Math.round(Math.sin(tick / 6 + i) * 2)
    const up = tick % 4 < 2 ? 1 : 0
    dot(c, gx - 1, gy - up, B.white)
    dot(c, gx, gy, B.white)
    dot(c, gx + 1, gy - up, B.white)
  }

  return c
}
