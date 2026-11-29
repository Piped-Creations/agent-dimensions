import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { House, Mode, Place, Stats, Villager } from '../types'
import { drawTown, encode, layout, stepWalkers, syncWalkers } from './town'
import type { Canvas, Layout, Walker } from './town'
import { drawBeach } from './beach'
import { BIG_MIN_COLS, bigLayout, drawBigTown } from './bigtown'
import { drawBoard } from './board'
import { CHATS, sayFor } from './say'
import type { Chat, Say } from './say'
import { drawEmoji, stepEmoji } from './emoji'
import type { Walker as EmojiWalker } from './emoji'
import { townSvg } from './svg'
import { hash, MAP_H, MAP_W, portrait, RING, rtsOverlay } from './rts'
import { ACTIVITY_OF, RTS_THEMES } from './rts-themes'
import { VMAPS } from './vmaps'
import { spriteFor } from './sprites'

// ===========================================================================
// Which building a tool call sends an agent to.
// ===========================================================================
const LIBRARY = new Set(['Read', 'Grep', 'Glob', 'LSP', 'NotebookRead'])
const WORKSHOP = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
const POST = new Set(['WebSearch', 'WebFetch', 'ListMcpResourcesTool', 'ReadMcpResourceTool'])
const HALL = new Set([
  'Agent', 'Task', 'TodoWrite', 'AskUserQuestion', 'Skill', 'EnterPlanMode', 'ExitPlanMode', 'SendMessage', 'Workflow', 'ToolSearch',
])

function placeOf(tool: string): Place {
  if (LIBRARY.has(tool)) return 'library'
  if (WORKSHOP.has(tool)) return 'workshop'
  if (POST.has(tool) || tool.startsWith('mcp__')) return 'post'
  if (HALL.has(tool) || tool.startsWith('Task')) return 'hall'
  return 'forge'
}

function modeOf(place: Place): Mode {
  return place === 'home' ? 'idle' : place === 'library' || place === 'post' ? 'research' : 'work'
}

const REDRAW_MS = 2_000
const SVG_MAX = 130_000 // the desktop's limit on an SVG's source is 131072 characters
const ROW_PX = 18 // the desktop pane's row height, about
let lastRedraw = 0
const STALE_MS = 3 * 60_000 // a mod session with no heartbeat this long has gone away
const ACTIVE_MS = 15 * 60_000 // a session idle this long (or never used: spares, background) stays out of town
// When this session last did something.
let active = 0
// The main agent's model (from its last turn) and turn count, for its card.
let mainModel: string | undefined
// XP: the tokens this session's agents have worked through (input, output and cache writes, not cache reads),
// counted from its transcripts now and then; the level grows with its square root.
let xp: number | undefined
let xpAt = 0

/** Counts the session's XP from its transcript and its subagents' (at most every 10 minutes). */
async function countXp($: EngineInterface) {
  if (Date.now() - xpAt < 600_000) return
  xpAt = Date.now()
  const main = (await $.session.info()).transcriptPath
  const dir = `${main.replace(/\.jsonl$/, '')}/subagents`
  const subs = (await $.fs.list(dir).catch(() => [])).filter(f => f.name.endsWith('.jsonl')).map(f => `${dir}/${f.name}`)
  const seen = new Set<string>()
  let total = 0
  for (const file of [main, ...subs]) {
    const text = await $.fs.read(file).catch(() => '')
    for (const line of String(text).split(/\r?\n/)) {
      if (!line.includes('"usage"')) continue
      try {
        const m = JSON.parse(line).message
        const u = m?.usage
        if (!u || seen.has(m.id)) continue
        seen.add(m.id)
        total += (u.input_tokens ?? 0) + (u.output_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
      } catch {}
    }
  }
  xp = total
  await publish($)
}

/** The level for an amount of XP: 1 at the start, about 10 at a million tokens, 27 at seven million. */
function levelOf(xp: number) {
  return Math.floor(Math.sqrt(xp / 10_000)) + 1
}

/** This session's figures for its card; each one absent where the engine has none. */
async function stats($: EngineInterface): Promise<Stats> {
  const u = await $.session.usage().catch(() => undefined)
  const limit = (kind: string) => u?.rateLimits.find(r => r.kind === kind)?.percentUsed
  return {
    model: mainModel,
    ctxUsed: u?.context.percent,
    ctxTokens: u?.context.tokens,
    ctxWindow: u?.context.window,
    fiveHour: limit('five_hour'),
    week: limit('seven_day'),
    usd: u?.cost?.usd,
    xp,
  }
}

/** RPG class names for the built-in subagent types; any other type is its own class. */
const CLASSES: Record<string, string> = { Explore: 'Scout', Plan: 'Strategist', 'general-purpose': 'Adventurer', 'claude-code-guide': 'Sage', 'web-fetch': 'Courier', 'statusline-setup': 'Tinker' }

/**
 * Health from context: full up to 200k tokens, then falling to 0 at the window's end.
 * A window of 200k or less drains from the start.
 */
function hpOf(tokens: number, window: number) {
  const safe = window > 200_000 ? 200_000 : 0
  return Math.max(0, Math.min(100, Math.round((100 * (window - tokens)) / (window - safe))))
}

/** Green while healthy, amber when low, red when nearly gone. */
function hpColor(left: number) {
  return left > 50 ? '#4cd964' : left > 20 ? '#ffb020' : '#ff4d4d'
}

/** A model id as a short class name: claude-opus-5-5 → Opus 5.5. */
function modelName(id: string | undefined) {
  if (!id) return undefined
  const m = /(opus|sonnet|haiku|fable)-(\d+)(?:-(\d))?/i.exec(id)
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id.replace(/^claude-/, '')
}
const GONE_MS = 30 * 60_000 // hide closed sessions quiet for longer than this
const BUSY_MS = 30_000 // a transcript-only session written to this recently is busy
const PANE = 'agent-village'
const MAIN = 'main'
// The scene repaints in place (`$.ui.blit`) every frame.
const FRAME_MS = 100

const houses = atom({ plugin: 'agent-village', key: 'houses' } as const, [], { shape: 'houses-3' })
const themeRef = { plugin: 'agent-village', key: 'theme' } as const

// Themes share the walkers; each lays out its own map and draws it its own way.
type Theme = {
  title: string
  homes: string
  /** `big`: the map for this width; walkers step every frame on a big map, every other on a small one. `fillRows`: the rows to fill. */
  big: (cols: number) => boolean
  layout: (cols: number, houses: readonly House[], isLit: (h: House) => boolean, fillRows: number) => Layout
  draw: (lay: Layout, walkers: ReadonlyMap<string, Walker>, frame: number) => Canvas
}
const THEMES: Record<string, Theme> = {
  town: {
    title: '🏡 Cozy Town',
    homes: 'houses',
    big: cols => cols >= BIG_MIN_COLS,
    layout: (cols, h, lit, rows) => (cols >= BIG_MIN_COLS ? bigLayout(cols, h, lit, rows) : layout(cols, h, lit)),
    draw: (lay, w, f) => (lay.cols >= BIG_MIN_COLS ? drawBigTown(lay, w, f) : drawTown(lay, w, f >> 1)),
  },
  beach: { title: '🦀 Crab Beach', homes: 'shells', big: () => false, layout: (cols, h, lit) => layout(cols, h, lit), draw: drawBeach },
}
// The emoji village is drawn as text, not a Raster.
const EMOJI = 'village'
const DEFAULT_THEME = 'tribe'
const TOWN = THEMES.town!

// ===========================================================================
// This session's own report, and every other session's.
// ===========================================================================
// The town's walkers live here, stepped by the clock, drawn by the pane.
const walkers = new Map<string, Walker>()
let lastHouses: House[] = []
let lastSig = ''
let lastCols = 60
let lastBodyRows = 0
// Which map the walkers stand on; a new one sends them all back to start.
let mapKind = ''

let home = ''
let me: House | undefined
// The agent picked in the talk row: `<session id>:<villager id>`, or none.
let talkTo: string | undefined
// What the person is typing in each card's reply box, and the last thing they sent from it.
const drafts = new Map<string, string>()
const sentLine = new Map<string, string>()
const sends = new Map<string, number>()

/** A main agent the person can talk to from its card. */
type Talker = { key: string; house: House; v: Villager; own: boolean }

/** The agent's latest words to the person, one line: its last message, else what it is doing. */
async function lastWords($: EngineInterface, t: Talker): Promise<{ text: string; after: boolean }> {
  if (t.own) {
    const rows = await $.session.messages().catch(() => [])
    const list = Array.isArray(rows) ? (rows as { role: string; text: string }[]) : []
    let i = list.length - 1
    while (i >= 0 && !(list[i]!.role === 'assistant' && list[i]!.text.trim())) i--
    const line = list[i]?.text.trim().split('\n').find(l => l.trim())?.replace(/[#*`_>]/g, '').trim()
    // Spoke after the person's last prompt: no user row with text after it.
    const after = !list.slice(i + 1).some(m => m.role === 'user' && m.text.trim())
    if (line) return { text: line.length > 160 ? `${line.slice(0, 159)}…` : line, after }
  }
  const text = t.v.waiting ? 'I need your OK on something.' : t.v.say ? `${t.v.say.text}.` : t.v.mode === 'idle' ? 'Resting. Got something for me?' : 'Working on it.'
  return { text, after: false }
}

/** Sends the person's reply: as their own prompt to this session's main agent, else as a message. */
async function sendTo($: EngineInterface, t: Talker, text: string) {
  if (!text.trim()) return
  const name = t.v.id === MAIN ? t.house.name : t.v.label
  try {
    if (t.own) await $.prompt.submit({ text, asUser: true })
    else await $.session.send({ to: { sessionId: t.house.id }, text })
    void $.ui.toast(`Sent to ${name}`)
  } catch (err) {
    void $.ui.toast(`Couldn't send to ${name}: ${String(err).slice(0, 80)}`)
  }
}
const villagers = new Map<string, Villager>()
// Agents blocked on the person (a permission prompt or a question), by villager id.
const waiting = new Set<string>()
// Tools that always wait for the person's answer.
const ASKS = new Set(['AskUserQuestion', 'ExitPlanMode'])
// Each agent's latest line, by villager id.
const says = new Map<string, Say>()
// Artifacts this session published, newest first.
let artifacts: NonNullable<House['artifacts']> = []
const ARTIFACT_URL = /https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+/

/** A publish of the Artifact tool: its link and title join this session's artifacts. */
async function noteArtifact($: EngineInterface, by: string, input: Record<string, unknown>, result: unknown) {
  if ((input.action ?? 'publish') !== 'publish' || input.asset === true || input.type_url !== undefined) return
  const url = JSON.stringify(result ?? '').match(ARTIFACT_URL)?.[0]
  if (url === undefined) return
  const file = typeof input.file_path === 'string' ? input.file_path : ''
  const page = file ? String(await $.fs.read(file, { length: 8192 }).catch(() => '')) : ''
  const title = (typeof input.title === 'string' && input.title)
    || page.match(/<title>([^<]{1,80})<\/title>/i)?.[1]?.trim()
    || file.replace(/\\/g, '/').split('/').pop()?.replace(/\.[a-z]+$/i, '')
    || 'Artifact'
  artifacts = [{ title, url, at: Date.now(), by }, ...artifacts.filter(a => a.url !== url)].slice(0, 12)
  await publish($)
}

/** Every session's artifacts, newest first, with the session's name. */
function published(list: readonly House[], n = 6) {
  const seen = new Set<string>()
  return list
    .flatMap(h => (h.artifacts ?? []).map(a => ({ ...a, house: h.name })))
    .sort((a, b) => b.at - a.at)
    .filter(a => !seen.has(a.url) && seen.add(a.url))
    .slice(0, n)
}
// Sessions seen through their transcripts only, refreshed less often.
let lurkers: House[] = []
const cwdCache = new Map<string, string>()

function villageDir() {
  return `${home}/.claude/village`
}

function setPlace(id: string, place: Place, label?: string, type?: string) {
  active = Date.now()
  const old = villagers.get(id)
  if (old === undefined && label === undefined) return
  villagers.set(id, {
    id,
    label: label ?? old!.label,
    type: type ?? old?.type ?? '',
    mode: modeOf(place),
    place,
    since: old?.place === place ? old.since : Date.now(),
  })
}

async function publish($: EngineInterface, ended = false) {
  if (me === undefined || home === '') return
  void countXp($)
  // Subagents' model and context, for their lines on the card.
  const crew = new Map((await $.agent.list().catch(() => [])).map(a => [a.id, a]))
  const sub = (v: Villager) => {
    const a = crew.get(v.id)
    return a ? { model: a.model, ctx: a.contextWindowSize ? 100 - hpOf(a.tokenCount, a.contextWindowSize) : undefined } : {}
  }
  me = {
    ...me, updated: Date.now(), ended, active, artifacts, stats: await stats($),
    villagers: [...villagers.values()].map(v => ({ ...v, ...sub(v), waiting: waiting.has(v.id) || undefined, say: says.get(v.id) })),
  }
  await $.fs.write(`${villageDir()}/${me.id}.json`, JSON.stringify(me))
}

function nameOf(cwd: string, fallback: string) {
  return cwd.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? fallback
}

/** Session ids of every running Claude process, from their command lines (Windows). */
async function runningSessions($: EngineInterface): Promise<Set<string>> {
  if ((await $.env.get('OS')) !== 'Windows_NT') return new Set()
  const r = await $.process
    .run(
      ['powershell', '-NoProfile', '-NonInteractive', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='claude.exe'\" | ForEach-Object { $_.CommandLine }"],
      { timeoutMs: 15_000 },
    )
    .catch(() => undefined)
  const ids = new Set<string>()
  for (const m of (r?.stdout ?? '').matchAll(/(?:--session-id|--resume|-r)[ =]+([0-9a-f]{8}-[0-9a-f-]{27})/gi)) ids.add(m[1]!.toLowerCase())
  return ids
}

/** Every open or recently active Claude session, from its transcript, mod or not. */
async function scanTranscripts($: EngineInterface) {
  if (home === '') return
  const root = `${home}/.claude/projects`
  const alive = await runningSessions($)
  const now = Date.now()
  const found: House[] = []
  for (const project of await $.fs.list(root).catch(() => [])) {
    if (project.kind !== 'dir') continue
    const dir = `${root}/${project.name}`
    for (const f of await $.fs.list(dir).catch(() => [])) {
      if (f.kind !== 'file' || !f.name.endsWith('.jsonl')) continue
      const id = f.name.slice(0, -'.jsonl'.length)
      const isOpen = alive.has(id.toLowerCase())
      if (!isOpen && now - f.mtimeMs > GONE_MS) continue
      let cwd = cwdCache.get(id)
      if (cwd === undefined) {
        const head: unknown = await $.fs.read(`${dir}/${f.name}`, { length: 65536 }).catch(() => '')
        const m = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(typeof head === 'string' ? head : '')
        cwd = m ? (JSON.parse(`"${m[1]}"`) as string) : project.name
        cwdCache.set(id, cwd)
      }
      const busy = now - f.mtimeMs < BUSY_MS
      const crew: Villager[] = [{ id: MAIN, label: 'Claude', type: 'main', mode: busy ? 'work' : 'idle', place: busy ? 'hall' : 'home', since: f.mtimeMs }]
      for (const a of await $.fs.list(`${dir}/${id}/subagents`).catch(() => [])) {
        if (a.kind === 'file' && a.name.endsWith('.jsonl') && now - a.mtimeMs < BUSY_MS)
          crew.push({ id: a.name.slice(0, -6), label: 'crew', type: 'subagent', mode: 'work', place: 'hall', since: a.mtimeMs })
      }
      // An open session stays lit however long it has been idle.
      found.push({ id, name: nameOf(cwd, id.slice(0, 8)), cwd, updated: isOpen ? now : f.mtimeMs, ended: !isOpen, active: f.mtimeMs, villagers: crew, unmanaged: true })
    }
  }
  lurkers = found
}

function isAsleep(house: House) {
  return house.ended || Date.now() - house.updated > STALE_MS
}

async function scan($: EngineInterface) {
  if (home === '') return
  const now = Date.now()
  const byId = new Map<string, House>()
  for (const f of await $.fs.list(villageDir()).catch(() => [])) {
    if (f.kind !== 'file' || !f.name.endsWith('.json') || now - f.mtimeMs > GONE_MS) continue
    try {
      const house = JSON.parse(await $.fs.read(`${villageDir()}/${f.name}`)) as House
      byId.set(house.id, house)
    } catch {
      // half-written or foreign file: skip
    }
  }
  for (const l of lurkers) if (!byId.has(l.id)) byId.set(l.id, l)
  // Closed sessions leave the town, and so do ones idle a while: only this one and those at work show.
  const found = [...byId.values()]
    .filter(h => !isAsleep(h) && (h.id === me?.id || now - (h.active ?? 0) < ACTIVE_MS))
    .sort((a, b) => a.name.localeCompare(b.name))
  lastHouses = found
  const sig = JSON.stringify(found.map(h => [h.id, h.name, h.villagers.map(v => [v.id, v.label, v.mode, v.place, v.waiting, v.say?.at]), h.artifacts?.map(a => a.url)]))
  if (sig === lastSig) return
  // At most one redraw every couple of seconds, showing the latest state.
  if (now - lastRedraw < REDRAW_MS) return
  lastSig = sig
  lastRedraw = now
  await update($, houses, () => found)
}

const isLit = (house: House) => !isAsleep(house)

let frame = 0
let theme: Theme = TOWN
let emoji = true
const emojiWalkers = new Map<string, EmojiWalker>()
// The emoji pane redraws every EMOJI_EVERY frames while it is open.
const EMOJI_EVERY = 3
let emojiShown = false
// The size of the scene Raster on screen; undefined while it isn't mounted.
let mounted: { cols: number; rows: number } | undefined

function currentLayout(list: readonly House[]) {
  const kind = `${theme.title}:${theme.big(lastCols)}`
  if (kind !== mapKind) {
    mapKind = kind
    walkers.clear()
  }
  const lay = theme.layout(lastCols, list, isLit, lastBodyRows)
  // Any theme's ground runs on down to the bottom of the pane.
  return lay.rows < lastBodyRows ? { ...lay, rows: lastBodyRows } : lay
}

/** One frame of the town: match walkers to agents, move them, repaint the scene in place. */
async function tickTown($: EngineInterface) {
  frame++
  if (emoji) {
    if (frame % EMOJI_EVERY !== 0) return
    stepEmoji(emojiWalkers, lastCols, lastHouses)
    if (emojiShown) $.ui.invalidate('ui.render')
    return
  }
  const lay = currentLayout(lastHouses)
  if (theme.big(lastCols) || frame % 2 === 0) {
    syncWalkers(walkers, lastHouses, lay, isLit)
    stepWalkers(walkers, lay, frame)
  }
  if (mounted === undefined) return
  const c = theme.draw(lay, walkers, frame)
  if (c.cols !== mounted.cols || c.rows !== mounted.rows) {
    // A new size is a redraw, not a blit.
    mounted = undefined
    $.ui.invalidate('ui.render')
    return
  }
  const r = await $.ui.blit({ requestId: PANE, key: 'scene', cells: encode(c) })
  if (r.deny) mounted = undefined // closed: the next render mounts it again
}

/** Subagents that ended without a turn.complete (stopped, failed, killed) go home too. */
async function pruneAgents($: EngineInterface) {
  const live = new Set((await $.agent.list().catch(() => [])).filter(a => ['pending', 'running', 'waiting'].includes(a.status)).map(a => a.id))
  let gone = false
  for (const id of villagers.keys()) {
    if (id !== MAIN && !live.has(id)) {
      villagers.delete(id)
      gone = true
    }
  }
  if (gone) await publish($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    home = ((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '').replace(/\\/g, '/')
    const id = await $.session.id()
    me = { id, name: nameOf(e.cwd, id.slice(0, 8)), cwd: e.cwd, updated: Date.now(), ended: false, villagers: [] }
    villagers.set(MAIN, { id: MAIN, label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: Date.now() })
    // A reload keeps what this session already published.
    try {
      artifacts = (JSON.parse(String(await $.fs.read(`${villageDir()}/${id}.json`))) as House).artifacts ?? []
    } catch {
      // first start: none yet
    }

    // Recover agents already running (after a hot reload).
    for (const a of await $.agent.list().catch(() => [])) {
      if (a.status === 'running') setPlace(a.id, 'hall', a.description || a.type, a.type)
    }

    const saved = await $.store.get('theme')
    if (typeof saved === 'string' && THEMES[saved]) await $.state.set(themeRef, saved)

    await $.command.register({ name: 'village', description: 'Open the agent town. `/village theme beach|town` switches the look' })

    $.clock.every(FRAME_MS, () => void tickTown($))
    $.clock.every(2000, () => void scan($))
    $.clock.every(2000, () => void pruneAgents($))
    $.clock.every(10_000, () => void scanTranscripts($))
    $.clock.every(15_000, () => void publish($))
    await publish($)
    await scanTranscripts($)
    await scan($)
    void $.ui.open({ id: PANE, title: 'Agent Village', columns: 200 })

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    villagers.clear()
    villagers.set(MAIN, { id: MAIN, label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: Date.now() })
    await publish($, true).catch(() => undefined)
    return next(e)
  })

  // A subagent leaves home; it heads to the town hall until its first tool call.
  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    if ('agentId' in r && typeof r.agentId === 'string') {
      setPlace(r.agentId, 'hall', e.description || e.subagentType, e.subagentType)
      void publish($)
    }
    return r
  })

  on('turn.start', async ($, e, next) => {
    const id = e.agentId ?? MAIN
    waiting.delete(id)
    const v = villagers.get(id)
    if (v !== undefined && v.place === 'home') setPlace(id, 'hall')
    void publish($)
    return next(e)
  })

  // Each tool call sends the agent to the matching building.
  on('tool.call', async ($, e, next) => {
    const id = e.agentId ?? MAIN
    const v = villagers.get(id)
    if (v !== undefined) {
      const place = placeOf(String(e.tool))
      setPlace(id, place)
      if (v.place !== place) void publish($)
    }
    // What it says about it, for the speech bubbles.
    const line = sayFor(String(e.tool), e as unknown as Record<string, unknown>)
    if (line !== undefined && villagers.has(id)) {
      says.set(id, { ...line, at: Date.now() })
      void publish($)
    }
    // A question waits for the person until it is answered; so does a permission prompt (classic.PermissionRequest).
    if (ASKS.has(String(e.tool))) {
      waiting.add(id)
      void publish($)
    }
    try {
      const r = await next(e)
      if (String(e.tool) === 'Artifact' && 'result' in r) void noteArtifact($, id, e as unknown as Record<string, unknown>, r.result).catch(() => undefined)
      return r
    } finally {
      if (waiting.delete(id)) void publish($)
    }
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    waiting.add(e.agent_id ?? MAIN)
    void publish($)
    return next(e)
  })

  // Main goes home to rest; a finished subagent walks home and leaves.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      mainModel = (e as { usage?: { model?: string } }).usage?.model ?? mainModel
      setPlace(MAIN, 'home')
      says.set(MAIN, { text: 'Done! Over to you', at: Date.now(), big: true })
    } else {
      villagers.delete(e.agentId)
      says.delete(e.agentId)
    }
    void publish($)
    return next(e)
  })

  on('command.run', { command: 'village' }, async ($, e) => {
    const [word, name = ''] = String(e.args ?? '').trim().split(/\s+/)
    if (word === 'key') {
      await $.store.set('key', name !== 'off')
      $.ui.invalidate('ui.render')
      return { text: `Key ${name !== 'off' ? 'shown' : 'hidden'}.` }
    }
    if (word === 'cards') {
      // Full character-sheet cards, or basic ones: name, agents and chat only.
      if (name !== 'full' && name !== 'basic') return { text: 'Cards: /village cards full|basic' }
      await $.store.set('cards', name)
      $.ui.invalidate('ui.render')
      return { text: `Cards ${name}.` }
    }
    if (word === 'chat') {
      // How much the agents say in their speech bubbles.
      if (!CHATS.includes(name as Chat)) return { text: `Chat: ${CHATS.join(', ')}. auto talks more when there are few agents.` }
      await $.store.set('chat', name)
      $.ui.invalidate('ui.render')
      return { text: `Chat ${name}.` }
    }
    if (word === 'fit') {
      // On: the whole picture (map, cards, key) fits the pane's height. Off: full width, scroll for the rest.
      await $.store.set('fit', name !== 'off')
      $.ui.invalidate('ui.render')
      return { text: `Fit to pane ${name !== 'off' ? 'on' : 'off'}.` }
    }
    if (word === 'animate') {
      // Interactive SVGs animate on the desktop, but may not size to the pane: a switch to try it.
      await $.store.set('animate', name !== 'off')
      $.ui.invalidate('ui.render')
      return { text: `Animation ${name !== 'off' ? 'on' : 'off'}.` }
    }
    if (word === 'themes' || word === 'help') {
      const rtsList = RTS_THEMES.map(t => `  ${t.key.padEnd(9)} ${t.title}`).join('\n')
      return { text: `Themes (/village theme <name>):\n${rtsList}\n  ${[EMOJI, ...Object.keys(THEMES)].join(', ')} (classic)\nAlso: /village cards full|basic, /village chat auto|chatty|normal|quiet|off, /village key on|off` }
    }
    if (word === 'theme') {
      const rts = RTS_THEMES.find(t => t.key === name)
      if (!THEMES[name] && name !== EMOJI && !rts)
        return { text: `Themes: ${[...RTS_THEMES.map(t => t.key), EMOJI, ...Object.keys(THEMES)].join(', ')}` }
      await $.state.set(themeRef, name)
      await $.store.set('theme', name)
      return { text: `Switched to ${rts?.title ?? THEMES[name]?.title ?? 'Emoji Village'}.` }
    }
    await $.ui.open({ id: PANE, title: 'Agent Village', columns: 200 })
    return { text: 'Agent town opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const list = await read($, houses)
    const { value: themeName = DEFAULT_THEME } = await $.state.get(themeRef)
    emoji = themeName === EMOJI || !THEMES[themeName]
    const th = (theme = THEMES[themeName] ?? TOWN)
    // The scene takes the whole body: every column, every row under the title line.
    lastCols = Math.max(50, Math.min(512, e.props.bodyColumns ?? 60))
    lastBodyRows = Math.min(256, (e.props.scroll?.bodyRows ?? 0) - 1)
    const crew = list.flatMap(house => house.villagers)
    const busy = crew.filter(v => v.mode !== 'idle').length
    // Published artifacts: clickable links under the picture (outside it, so nothing reloads).
    const arts = published(list)
    const { Link, Button, Input } = $.ui.resolve(e)
    const shelf = arts.length === 0 ? null : (
      <Box key="shelf" flexDirection="column" marginTop={1}>
        <Text bold>📌 Published</Text>
        {arts.map(a => (
          <Box key={a.url} flexDirection="row">
            <Text>  🖼  </Text>
            <Link href={a.url} label={a.title} />
            <Text dimColor> · {a.house}</Text>
          </Box>
        ))}
      </Box>
    )

    let scene = null
    emojiShown = emoji && e.surface === 'terminal'
    const rts = RTS_THEMES.find(t => t.key === themeName)
    if (rts && e.surface !== 'terminal') {
      const { Svg } = $.ui.resolve(e)
      const now = Date.now()
      const vmap = VMAPS[rts.key]
      // Redrawn at the pane's width whenever it changes, so the scene follows the pane.
      const cols = e.props.bodyColumns ?? 120
      const paneW = Math.round(cols * 7.8)
      const bodyRows = (e.props.scroll?.bodyRows ?? 0) - 2 - (arts.length ? arts.length + 2 : 0)
      const fit = (await $.store.get('fit').catch(() => true)) !== false
      const showKey = (await $.store.get('key').catch(() => true)) !== false
      const basic = (await $.store.get('cards').catch(() => 'full')) === 'basic'
      const chat = ((await $.store.get('chat').catch(() => 'auto')) ?? 'auto') as Chat
      const sprite = spriteFor(rts.key)

      // The session cards: pane elements, so each main agent's line is a button that opens a chat in the card.
      const CARD = 36
      const HELPER = 17
      const cardRows = (h: House) => (basic ? 2 + h.villagers.length : 6 + Math.ceil((h.villagers.length - 1) / 2) * 6) + (talkTo === `${h.id}:${MAIN}` ? 4 : 0) + (h.stats && !basic ? 4 : 0)
      // The character sheet: HP is the context left, stamina and mana the usage limits left, gold the cost.
      const BAR = 14
      const bar = (key: string, icon: string, left: number, color: string) => {
        const full = Math.max(0, Math.min(BAR, Math.round((left / 100) * BAR)))
        return (
          <Box key={key} flexDirection="row">
            <Box width={3}>
              <Text>{icon}</Text>
            </Box>
            <Text wrap="truncate-end">
              <Text color={color}>{'█'.repeat(full)}</Text>
              <Text dimColor>{'░'.repeat(BAR - full)}</Text> {Math.round(left)}%
            </Text>
          </Box>
        )
      }
      const sheet = (st: Stats) => {
        const hp = st.ctxTokens !== undefined && st.ctxWindow ? hpOf(st.ctxTokens, st.ctxWindow) : st.ctxUsed === undefined ? undefined : 100 - st.ctxUsed
        return (
          <Box key="sheet" flexDirection="column">
            {hp !== undefined && bar('hp', '❤', hp, hpColor(hp))}
            {st.fiveHour !== undefined && bar('sta', '⚡', 100 - st.fiveHour, '#ffcf3f')}
            {st.week !== undefined && bar('mp', '✦', 100 - st.week, '#4db3ff')}
            <Text>
              💰 <Text color="#ffcf3f">{st.usd === undefined ? '—' : `$${st.usd.toFixed(2)}`}</Text>
            </Text>
          </Box>
        )
      }
      const convo = (key: string, color: string, theirs: { text: string; after: boolean }) => {
        const them = (
          <Box key="them" flexDirection="row" marginRight={4}>
            <Text>
              <Text bold color={color}>Claude </Text>
              {theirs.text}
            </Text>
          </Box>
        )
        const mine = sentLine.get(key)
        const you = mine === undefined ? null : (
          <Box key="you" flexDirection="row" justifyContent="flex-end" marginLeft={4}>
            <Text>
              <Text color="#4db3ff">{mine}</Text>
              <Text bold color="#4db3ff"> You</Text>
            </Text>
          </Box>
        )
        return theirs.after ? [you, them] : [them, you]
      }
      const card = async (home: House) => {
        const color = sprite.colors[hash(home.id) % sprite.colors.length]!
        const own = home.id === me?.id
        const open = talkTo === `${home.id}:${MAIN}`
        const st = home.stats
        const lines = []
        const helpers = []
        for (const v of home.villagers) {
          const act = ACTIVITY_OF[v.place ?? 'home']
          const where = v.waiting ? '❗ you' : rts.zones[act].name
          if (v.id === MAIN) {
            const t: Talker = { key: `${home.id}:${MAIN}`, house: home, v, own }
            lines.push(
              <Button key={`talk:${home.id}`} onPress={() => { talkTo = open ? undefined : t.key; $.ui.invalidate('ui.render') }}>
                <Text color={v.waiting ? '#ffb020' : RING[act]}>● </Text>
                <Text bold color={open ? '#4db3ff' : undefined}>Claude 💬 {open ? '▴' : '▾'}</Text>
                <Text dimColor> {where}</Text>
              </Button>,
            )
            if (open) {
              lines.push(
                <Box key="chat" flexDirection="column" marginTop={1}>
                  {convo(t.key, color, await lastWords($, t))}
                  <Input
                    key={`reply:${home.id}:${sends.get(t.key) ?? 0}`}
                    value={drafts.get(t.key) ?? ''}
                    placeholder={own ? 'Reply…' : 'Message (arrives as a note from this session)…'}
                    submitLabel="send"
                    onInput={text => void drafts.set(t.key, text)}
                    onSubmit={text => {
                      if (!text.trim()) return
                      // Clear the box and show what went, so it reads as sent.
                      drafts.set(t.key, '')
                      sends.set(t.key, (sends.get(t.key) ?? 0) + 1)
                      sentLine.set(t.key, text.length > 120 ? `${text.slice(0, 119)}…` : text)
                      $.ui.invalidate('ui.render')
                      void sendTo($, t, text)
                    }}
                  />
                </Box>,
              )
            }
          } else {
            if (basic) {
              lines.push(
                <Text key={v.id} wrap="truncate-end">
                  <Text color={v.waiting ? '#ffb020' : RING[act]}>  ● </Text>
                  {v.label || v.type || 'agent'}
                  <Text dimColor> {where}</Text>
                </Text>,
              )
              continue
            }
            // A helper: its own small card in its main agent's color, dashed, hung under that card.
            const hp = v.ctx === undefined ? undefined : 100 - v.ctx
            const pips = hp === undefined ? 0 : Math.round(hp / 20)
            helpers.push(
              <Box key={`${home.id}:${v.id}`} flexDirection="column" borderStyle="dashed" borderColor={color} paddingX={1} width={HELPER}>
                <Text bold wrap="truncate-end">↳ {v.label || v.type || 'agent'}</Text>
                <Text color="#c9a85a" wrap="truncate-end">{v.type && v.type !== 'main' ? `[${CLASSES[v.type] ?? v.type}]` : '[Helper]'}</Text>
                <Text wrap="truncate-end">
                  ❤ <Text color={hp === undefined ? undefined : hpColor(hp)}>{'█'.repeat(pips)}</Text>
                  <Text dimColor>{'░'.repeat(5 - pips)}</Text>
                  {hp === undefined ? '' : ` ${hp}%`}
                </Text>
                <Text wrap="truncate-end">
                  <Text color={v.waiting ? '#ffb020' : RING[act]}>● </Text>
                  <Text dimColor>{where}</Text>
                </Text>
              </Box>,
            )
          }
        }
        const main = (
          <Box key={home.id} flexDirection="column" borderStyle="round" borderColor={color} paddingX={1} width={CARD}>
            {basic ? (
              <Text bold wrap="truncate-end">{home.name}</Text>
            ) : (
            <Box flexDirection="row" gap={1}>
              <Svg source={portrait(sprite, color)} width={40} height={40} alt={`${home.name}'s character`} />
              <Box flexDirection="column">
                <Text bold wrap="truncate-end">{home.name}</Text>
                <Text wrap="truncate-end">
                  <Text color="#c9a85a">{modelName(st?.model) ?? 'Claude'}</Text>
                  <Text dimColor>{st?.xp ? ` · Lv ${levelOf(st.xp)}` : ''} · {home.villagers.length} agent{home.villagers.length === 1 ? '' : 's'}</Text>
                </Text>
              </Box>
            </Box>
            )}
            {st && !basic && sheet(st)}
            {lines}
          </Box>
        )
        // The party: the main card, its helpers' cards in a row under it.
        return (
          <Box key={`party:${home.id}`} flexDirection="column" width={CARD}>
            {main}
            {helpers.length > 0 && (
              <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
                {helpers}
              </Box>
            )}
          </Box>
        )
      }
      const cards = await Promise.all(list.map(card))

      // Wide and short: the cards in a column beside the map. Otherwise under it, wrapping.
      const sideCols = CARD + 2
      const side = fit && cols - sideCols >= 70 && (cols - sideCols) * 7.8 * (MAP_H / MAP_W) > bodyRows * ROW_PX
      const perRow = Math.max(1, Math.floor(cols / (CARD + 1)))
      let under = 0
      for (let i = 0; i < list.length; i += perRow) under += Math.max(...list.slice(i, i + perRow).map(cardRows))
      const maxH = (bodyRows - (side ? 0 : under + 1)) * ROW_PX
      let mapW = side ? Math.round((cols - sideCols) * 7.8) : paneW
      if (fit && maxH > 150 && mapW * (MAP_H / MAP_W) > maxH) mapW = Math.floor(maxH * (MAP_W / MAP_H))
      const draw = (w: number, lite = false, scenery: string | undefined = vmap) => rtsOverlay(rts, sprite, list, w, now, scenery, false, showKey, lite, 0, chat, false)
      let drawn = draw(mapW)
      // Past the pane's limit the picture would not show at all: draw the crowd lighter, then without scenery.
      if (drawn.svg.length > SVG_MAX) drawn = draw(mapW, true)
      if (drawn.svg.length > SVG_MAX) drawn = draw(mapW, true, undefined)
      const { svg, width, height } = drawn
      const alt = `${rts.title}: ${crew.length} agents, ${busy} busy`
      // A vector map is one SVG; otherwise the painted map as a picture with the units drawn over it.
      const animate = (await $.store.get('animate').catch(() => false)) === true
      // Interactive: drawn in a frame, so SMIL and CSS run; boxed to the picture's size in cells.
      const units = animate ? (
        <Box width={Math.round(width / 7.8)} height={Math.ceil(height / 18)}>
          <Svg source={svg} width={width} height={height} alt={alt} isInteractive />
        </Box>
      ) : (
        <Svg source={svg} width={width} height={height} alt={alt} />
      )
      const picture = units
      const deck = (
        <Box key="cards" flexDirection={side ? 'column' : 'row'} flexWrap={side ? undefined : 'wrap'} gap={side ? 0 : 1} marginTop={side ? 0 : 1}>
          {cards}
        </Box>
      )
      scene = (
        <Box flexDirection="column">
          {side ? (
            <Box flexDirection="row" gap={1}>
              {picture}
              {deck}
            </Box>
          ) : (
            [picture, deck]
          )}
          {shelf}
        </Box>
      )
      mounted = undefined
    } else if (e.surface !== 'terminal') {
      // The desktop app and the editor get the illustrated town.
      const { Svg } = $.ui.resolve(e)
      // Sized to the pane: about 7.8px a column on the desktop.
      const { svg, width, height } = townSvg(list, Math.round((e.props.bodyColumns ?? 120) * 7.8))
      scene = <Svg source={svg} width={width} height={height} alt={`Agent town: ${list.length} houses, ${busy} agents busy`} />
      mounted = undefined
    } else if (emoji) {
      // An RTS theme in the terminal is its board of panels; the classic emoji village otherwise.
      const lines = rts
        ? drawBoard(rts, lastCols, lastBodyRows, list, Math.floor(frame / EMOJI_EVERY))
        : drawEmoji(lastCols, lastBodyRows, list, emojiWalkers, Math.floor(frame / EMOJI_EVERY))
      scene = [
        ...lines.map((l, i) => (
          <Text key={i} wrap="truncate-end">
            {l.length === 0 ? ' ' : l.map((sg, j) => <Text key={j} color={sg.c} bold={sg.b} dimColor={sg.d}>{sg.t}</Text>)}
          </Text>
        )),
        shelf,
      ]
      mounted = undefined
    } else if (e.surface === 'terminal') {
      const { Raster } = $.ui.resolve(e)
      const c = th.draw(currentLayout(list), walkers, frame)
      scene = <Raster key="scene" columns={c.cols} rows={c.rows} cells={encode(c)} />
      mounted = { cols: c.cols, rows: c.rows }
    }

    return (
      <Box flexDirection="column">
        <Text bold>
          {rts ? `⚔️ ${rts.title}` : e.surface !== 'terminal' ? '🏡 Agent Town' : emoji ? '🦉 Emoji Village' : th.title}{' '}
          <Text dimColor>
            {list.length} {rts ? 'sessions' : emoji ? 'houses' : th.homes} · {crew.length} agents · {busy} busy
          </Text>
        </Text>
        {scene}
      </Box>
    )
  })
}
