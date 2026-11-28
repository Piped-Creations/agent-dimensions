import type { House, Place, Villager } from '../types'

// A village drawn in text and emoji: crisp at the font's own resolution.

/** A run of text in one style. */
export type Seg = { t: string; c?: string; b?: boolean; d?: boolean }
export type Line = Seg[]

const BUILDINGS: { place: Place; icon: string; name: string; color: string }[] = [
  { place: 'hall', icon: '🏰', name: 'Hall', color: '#c9a0ff', what: 'planning' },
  { place: 'library', icon: '📚', name: 'Library', color: '#7fb2ff', what: 'reading code' },
  { place: 'workshop', icon: '🔧', name: 'Workshop', color: '#ffb36b', what: 'editing files' },
  { place: 'forge', icon: '🔥', name: 'Forge', color: '#ff7a6b', what: 'commands' },
  { place: 'post', icon: '📮', name: 'Post', color: '#ff9ec4', what: 'web & MCP' },
]
const CRITTERS = ['🦊', '🐻', '🐼', '🐨', '🐸', '🐯', '🐰', '🐹', '🐧', '🦝', '🐙', '🐢', '🦁', '🐶', '🐱']
const SCENERY = ['🌳', '🌲', '🌷', '🌼', '🍄', '🌻']
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const HOUSE_W = 22
const MAX_AT = 6 // residents listed under a building before "+n more"

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const glyphs = (s: string) => [...s]
const widthOf = (g: string) => ((g.codePointAt(0) ?? 0) >= 0x1f000 ? 2 : 1)

/** Where a walker stands on the road, and where it is going. */
export type Walker = { x: number; dest: string; walking: boolean }

type Spot = { key: string; house: House; v: Villager; dest: string; x: number }

function slots(cols: number) {
  const w = Math.floor(cols / BUILDINGS.length)
  const per = Math.max(1, Math.floor(cols / HOUSE_W))
  return {
    w,
    building: (p: Place) => Math.max(0, BUILDINGS.findIndex(b => b.place === p)) * w + 1,
    per,
    house: (i: number) => (i % per) * HOUSE_W + 1,
  }
}

function spots(cols: number, houses: readonly House[]): Spot[] {
  const s = slots(cols)
  return houses.flatMap((house, i) =>
    house.villagers.map(v => {
      const place = v.place ?? 'home'
      const home = place === 'home'
      return { key: `${house.id}:${v.id}`, house, v, dest: home ? `home:${house.id}` : place, x: home ? s.house(i) : s.building(place) }
    }),
  )
}

/** Moves each walker toward its spot; true while any is still on the road. */
export function stepEmoji(walkers: Map<string, Walker>, cols: number, houses: readonly House[]) {
  const seen = new Set<string>()
  let moving = false
  for (const sp of spots(cols, houses)) {
    seen.add(sp.key)
    const w = walkers.get(sp.key)
    if (w === undefined) {
      walkers.set(sp.key, { x: sp.x, dest: sp.dest, walking: false })
      continue
    }
    if (w.dest !== sp.dest) {
      w.dest = sp.dest
      w.walking = true
    }
    if (!w.walking) continue
    const dx = sp.x - w.x
    if (Math.abs(dx) <= 2) {
      w.x = sp.x
      w.walking = false
    } else {
      w.x += Math.sign(dx) * 2
      moving = true
    }
  }
  for (const k of walkers.keys()) if (!seen.has(k)) walkers.delete(k)
  return moving
}

/** A row of cells that styled text is placed onto at a column. */
class Row {
  cells: ({ g: string; s: Omit<Seg, 't'> } | 'cont' | null)[]
  constructor(readonly cols: number) {
    this.cells = Array(cols).fill(null)
  }
  put(x: number, text: string, s: Omit<Seg, 't'> = {}) {
    for (const g of glyphs(text)) {
      const w = widthOf(g)
      if (x < 0 || x + w > this.cols) return x
      this.clear(x)
      if (w === 2) this.clear(x + 1)
      this.cells[x] = { g, s }
      if (w === 2) this.cells[x + 1] = 'cont'
      x += w
    }
    return x
  }
  private clear(x: number) {
    // Overwriting half of a wide glyph blanks its other half.
    if (this.cells[x] === 'cont' && x > 0) this.cells[x - 1] = null
    if (this.cells[x] !== 'cont' && this.cells[x] !== null && this.cells[x + 1] === 'cont') this.cells[x + 1] = null
    this.cells[x] = null
  }
  line(): Line {
    const out: Line = []
    for (const c of this.cells) {
      if (c === 'cont') continue
      const g = c?.g ?? ' '
      const s = c?.s ?? {}
      const last = out[out.length - 1]
      if (last && last.c === s.c && last.b === s.b && last.d === s.d) last.t += g
      else out.push({ t: g, ...s })
    }
    return out
  }
}

const cut = (s: string, n: number) => (n <= 0 ? '' : s.length > n ? `${s.slice(0, Math.max(0, n - 1))}…` : s)
const critter = (key: string, v: Villager) => (v.id === 'main' ? '🦉' : CRITTERS[hash(key) % CRITTERS.length]!)
const who = (sp: Spot) => (sp.v.id === 'main' ? sp.house.name : sp.v.label || sp.v.type || 'agent')

/** The whole scene, `rows` lines tall (more if the village needs it). */
export function drawEmoji(cols: number, rows: number, houses: readonly House[], walkers: ReadonlyMap<string, Walker>, frame: number): Line[] {
  const s = slots(cols)
  const all = spots(cols, houses)
  const arrived = (sp: Spot) => !(walkers.get(sp.key)?.walking ?? false)
  const lines: Line[] = []
  const resident = (r: Row, x: number, sp: Spot, width: number, color: string) => {
    const busy = sp.v.mode !== 'idle'
    x = r.put(x, critter(sp.key, sp.v))
    x = r.put(x + 1, cut(who(sp), width - 5), { d: !busy })
    r.put(x + 1, busy ? SPIN[(frame + hash(sp.key)) % SPIN.length]! : '💤', { c: color })
  }

  // The buildings along the top, each with who is inside.
  const head = new Row(cols)
  for (const b of BUILDINGS) head.put(s.building(b.place), `${b.icon} ${cut(b.name, s.w - 4)}`, { c: b.color, b: true })
  lines.push(head.line())
  const what = new Row(cols)
  for (const b of BUILDINGS) what.put(s.building(b.place) + 3, cut(b.what, s.w - 4), { d: true })
  lines.push(what.line())
  const at = BUILDINGS.map(b => all.filter(sp => sp.dest === b.place && arrived(sp)))
  const depth = Math.min(MAX_AT, Math.max(1, ...at.map(a => a.length)))
  for (let i = 0; i < depth; i++) {
    const r = new Row(cols)
    BUILDINGS.forEach((b, j) => {
      const here = at[j]!
      const x = s.building(b.place) + 1
      if (i === MAX_AT - 1 && here.length > MAX_AT) r.put(x, `+${here.length - i} more`, { d: true })
      else if (here[i]) resident(r, x, here[i]!, s.w - 1, b.color)
    })
    lines.push(r.line())
  }

  // The road, with whoever is walking along it.
  lines.push([])
  const road = new Row(cols)
  road.put(0, '·'.repeat(cols), { c: '#8a7a5a' })
  for (const sp of all) {
    const w = walkers.get(sp.key)
    if (w?.walking) road.put(w.x, critter(sp.key, sp.v))
  }
  lines.push(road.line())
  lines.push([])

  // One house per session, with who is resting there.
  for (let start = 0; start < houses.length; start += s.per) {
    const row = houses.slice(start, start + s.per)
    const top = new Row(cols)
    row.forEach((h, k) => top.put(s.house(start + k), `🏠 ${cut(h.name, HOUSE_W - 4)}`, { c: '#ffd27f', b: true }))
    lines.push(top.line())
    const homes = row.map(h => all.filter(sp => sp.dest === `home:${h.id}` && arrived(sp)))
    const n = Math.min(3, Math.max(0, ...homes.map(a => a.length)))
    for (let i = 0; i < n; i++) {
      const r = new Row(cols)
      homes.forEach((a, k) => a[i] && resident(r, s.house(start + k) + 1, a[i]!, HOUSE_W - 2, '#8899aa'))
      lines.push(r.line())
    }
  }
  if (houses.length === 0) lines.push([{ t: ' No sessions running.', d: true }])

  // Meadow down to the bottom, with a butterfly drifting across it.
  const meadow0 = lines.length
  while (lines.length < rows) {
    const y = lines.length
    const r = new Row(cols)
    if (y > meadow0) for (let x = 0; x < cols - 1; x += 3) if (hash(`${x},${y}`) % 11 === 0) r.put(x, SCENERY[hash(`s${x},${y}`) % SCENERY.length]!)
    if (y === meadow0 + 1 + (Math.floor(frame / 30) % Math.max(1, rows - meadow0 - 1))) r.put(frame % Math.max(1, cols - 2), '🦋')
    lines.push(r.line())
  }
  return lines
}
