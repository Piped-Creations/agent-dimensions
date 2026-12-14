import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { House, Mode, Place, Stats, Villager } from '../types'
import { BADGE_MS, CARD, LEVEL_UP_MS, MAIN, partyCard, REPORT_MS } from './cards'
import type { CardActs } from './cards'
import { actionRow, LINKS } from './actions'
import { COL_PX, paneLayout, ROW_PX } from './layout'
// @full
import { readStatus } from './journal'
// @end
import type { Journal } from './journal'
import { menuBar } from './menu'
import { GAP_MS, LONG_TURN_MS, NOTIFIES, notifyMode, raised } from './notify'
import type { Note } from './notify'
import { audible, LAYOUTS, SETTING_KEYS, settingsOf, soundMode } from './settings'
import type { Settings } from './settings'
import type { LayoutMode } from './settings'
import { drawTown, encode, layout, stepWalkers, syncWalkers } from './town'
import type { Canvas, Layout, Walker } from './town'
import { drawBeach } from './beach'
import { BIG_MIN_COLS, bigLayout, drawBigTown } from './bigtown'
import { drawBoard } from './board'
import { CHATS, sayFor } from './say'
import { BADGES, cacheHit, cacheTtl, className, fight, focusOf, hpOf, levelOf, lootIcon, LOW_HP, POTION_HP, neverRan, reportText, sessionHp, VETERAN_LEVEL, xpOf } from './stats'
import type { Usage } from './stats'
import type { Chat, Say } from './say'
import { HIDDEN_MS, INTRO_MS, PORTAL_MS, portalSvg } from './portal'
import { MAP_H, MAP_W, rtsOverlay } from './rts'
import { dimensions, loadArt, loadDimensions, ownFolder, problemLines, soundOf } from './dimensions'
import type { Disk } from './dimensions'
import { due, latestOf, updateOf, type Checked } from './update'
// @full
import { buildOf, dimFile, dimJs, dimsJs, launch, launchPlan, PAGE_FILES, pin, stateJs, watchTitle, WINDOW_DIMS, WINDOW_STATE, windowHouses, writerStep } from './window'
// @end
// @lite: import { buildOf, dimFile, dimJs, dimsJs, launchPlan, PAGE_FILES, stateJs, WINDOW_DIMS, WINDOW_STATE, windowHouses, writerStep } from './window'
import type { Writer } from './window'

// ===========================================================================
// Which building a tool call sends an agent to.
// ===========================================================================
const LIBRARY = new Set(['Read', 'Grep', 'Glob', 'LSP', 'NotebookRead'])
const WORKSHOP = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
const POST = new Set(['WebSearch', 'WebFetch', 'ListMcpResourcesTool', 'ReadMcpResourceTool'])
const HALL = new Set([
  'Agent', 'Task', 'TodoWrite', 'AskUserQuestion', 'Skill', 'EnterPlanMode', 'ExitPlanMode', 'SendMessage', 'Workflow', 'ToolSearch',
])

/** The reads dimensions.ts makes, through this session's `$`. */
function diskOf($: EngineInterface): Disk {
  return {
    root: $.plugin.root,
    list: path => $.fs.list(path),
    text: (path, length) => $.fs.read(path, { length }).then(String, () => undefined),
    bytes: (path, length) => $.fs.read(path, { as: 'bytes', length }).then(r => r.base64, () => undefined),
  }
}

/** What the cards do (see cards.tsx), through this session's `$`. */
function cardActs($: EngineInterface): CardActs {
  return {
    messages: () => $.session.messages(),
    // @full
    submit: text => $.prompt.submit({ text, asUser: true }),
    send: (sessionId, text) => $.session.send({ to: { sessionId }, text }),
    // @end
    // @lite: submit: () => Promise.resolve(), // the directory's copy has no chat on its cards
    // @lite: send: () => Promise.resolve(),
    toast: text => void $.ui.toast(text),
    compact: () => $.session.compact(),
    ask: (question, options, header) => $.ui.ask(question, { options, header }),
    redraw: () => $.ui.invalidate('ui.render'),
  }
}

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

// @lite: const FULL_URL = 'https://github.com/Piped-Creations/agent-dimensions'
const REDRAW_MS = 2_000
const SVG_MAX = 130_000 // the desktop's limit on an SVG's source is 131072 characters
let lastRedraw = 0
const STALE_MS = 3 * 60_000 // a mod session with no heartbeat this long has gone away
const ACTIVE_MS = 15 * 60_000 // a session idle this long (or never used: spares, background) stays out of town
// When this session last did something.
let active = 0
// The main agent's model (from its last turn) and turn count, for its card.
let mainModel: string | undefined
// XP: the tokens this session's agents have read new and written (see xpOf), counted from its transcripts
// now and then; the level grows with its square root. Undefined until a count has caught up with the transcripts:
// a count part-way through (after a reload, on a long session) is no level to show, or to celebrate passing.
let xp: number | undefined
let xpSum = 0
// Focus: the main agent's last few replies, as the same pass over its transcript finds them (see cacheHit).
const lastReplies: { u: Usage; at: number }[] = []
let focus: Stats['focus']
let xpAt = 0
let counting = false
// Only what a transcript has gained since the last count is read: how far into each one the count has got.
const xpRead = new Map<string, number>()
const xpSeen = new Set<string>()
const XP_EVERY_MS = 120_000
const CHUNK = 4 * 1024 * 1024 // the most one read may ask for
const utf8 = new TextEncoder()

/** Counts the session's XP from its transcript and its subagents': the new lines of each, every couple of minutes. */
async function countXp($: EngineInterface) {
  // One count at a time: two together would each keep half the messages, and the last to end would win.
  if (counting || Date.now() - xpAt < XP_EVERY_MS) return
  counting = true
  xpAt = Date.now()
  try {
    await countOnce($)
  } finally {
    counting = false
  }
}
async function countOnce($: EngineInterface) {
  const main = (await $.session.info()).transcriptPath
  const dir = `${main.replace(/\.jsonl$/, '')}/subagents`
  const subs = (await $.fs.list(dir).catch(() => [])).filter(f => f.name.endsWith('.jsonl')).map(f => `${dir}/${f.name}`)
  let total = xpSum
  let reads = 0
  let behind = false
  for (const file of [main, ...subs]) {
    for (;;) {
      // A long transcript takes several counts to catch up on: the next one comes soon.
      if (reads++ >= 16) {
        xpAt = 0
        behind = true
        break
      }
      const from = xpRead.get(file) ?? 0
      const text = String(await $.fs.read(file, { offset: from, length: CHUNK }).catch(() => ''))
      // Whole lines only: a half-written last line waits for the next count. A line longer than a read is skipped.
      const end = text.lastIndexOf('\n') + 1
      const size = utf8.encode(text).length
      if (end === 0 && size < CHUNK) break
      const whole = end === 0 ? '' : text.slice(0, end)
      xpRead.set(file, from + (end === 0 ? size : utf8.encode(whole).length))
      for (const line of whole.split('\n')) {
        if (!line.includes('"usage"')) continue
        try {
          const row = JSON.parse(line)
          const m = row.message
          const u = m?.usage
          if (!u || xpSeen.has(m.id)) continue
          xpSeen.add(m.id)
          total += xpOf(u)
          if (file === main) {
            lastReplies.push({ u, at: Date.parse(row.timestamp) || Date.now() })
            if (lastReplies.length > 3) lastReplies.shift()
          }
        } catch {}
      }
      if (size < CHUNK) break
    }
  }
  xpSum = total
  if (behind) return
  const last = lastReplies[lastReplies.length - 1]
  const warm = last && { hit: cacheHit(lastReplies.map(r => r.u)), at: last.at, ttl: cacheTtl(last.u) }
  if (total === xp && warm?.at === focus?.at) return
  xp = total
  focus = warm
  await publish($)
}

// Where the chat compacts by itself, in tokens: health runs out there. Asked for now and then (it is an estimate).
let ctxLimit: number | undefined
let ctxLimitAt = 0
async function compactPoint($: EngineInterface) {
  if (Date.now() - ctxLimitAt < 5 * 60_000) return ctxLimit
  ctxLimitAt = Date.now()
  const b = (await $.session.usage({ breakdown: 'summary' }).catch(() => undefined))?.context.breakdown
  ctxLimit = b?.isAutoCompactEnabled ? b.autoCompactThreshold : undefined
  return ctxLimit
}

/** This session's figures for its card; each one absent where the engine has none. */
async function stats($: EngineInterface): Promise<Stats> {
  const u = await $.session.usage().catch(() => undefined)
  const limit = (kind: string) => u?.rateLimits.find(r => r.kind === kind)
  return {
    model: mainModel,
    ctxUsed: u?.context.percent,
    ctxTokens: u?.context.tokens,
    ctxWindow: u?.context.window,
    ctxLimit: await compactPoint($),
    fiveHour: limit('five_hour')?.percentUsed,
    week: limit('seven_day')?.percentUsed,
    fiveHourResets: limit('five_hour')?.resetsAt,
    weekResets: limit('seven_day')?.resetsAt,
    usd: u?.cost?.usd,
    xp,
    focus,
  }
}

const KEEP_MS = 7 * 86_400_000 // a report untouched this long is deleted
const REPORT_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/
const GONE_MS = 30 * 60_000 // hide closed sessions quiet for longer than this
const BUSY_MS = 30_000 // a transcript-only session written to this recently is busy
const PANE = 'agent-dimensions'
// The scene repaints in place (`$.ui.blit`) every frame.
const FRAME_MS = 100

const houses = atom({ plugin: 'agent-dimensions', key: 'houses' } as const, [], { shape: 'houses-3' })
// Each surface remembers its own theme: a terminal has two (the pixel towns) that the desktop cannot draw.
const themeRef = { plugin: 'agent-dimensions', key: 'theme' } as const
const termRef = { plugin: 'agent-dimensions', key: 'termTheme' } as const
// A session open since before the mod was renamed loads it under its old name, and the engine refuses it this state:
// what could not be kept there is kept here, so the map still draws.
const refused: { houses?: House[]; theme?: string; termTheme?: string } = {}
const keepTheme = async ($: EngineInterface, name: string) => {
  await $.state.set(themeRef, name).then(() => { refused.theme = undefined }, () => { refused.theme = name })
}
const keepTermTheme = async ($: EngineInterface, name: string) => {
  await $.state.set(termRef, name).then(() => { refused.termTheme = undefined }, () => { refused.termTheme = name })
}
const themeNow = async ($: EngineInterface) => (inTerminal
  ? refused.termTheme ?? (await $.state.get(termRef)).value
  : refused.theme ?? (await $.state.get(themeRef)).value) ?? DEFAULT_THEME

// The terminal's pixel towns share the walkers; each lays out its own map and draws it its own way.
type Theme = {
  title: string
  homes: string
  /** `big`: the map for this width; walkers step every frame on a big map, every other on a small one. `fillRows`: the rows to fill. */
  big: (cols: number) => boolean
  layout: (cols: number, houses: readonly House[], isLit: (house: House) => boolean, fillRows: number) => Layout
  draw: (lay: Layout, walkers: ReadonlyMap<string, Walker>, frame: number) => Canvas
}
const THEMES: Record<string, Theme> = {
  town: {
    title: '🏡 Cozy Town',
    homes: 'houses',
    big: cols => cols >= BIG_MIN_COLS,
    layout: (cols, list, lit, rows) => (cols >= BIG_MIN_COLS ? bigLayout(cols, list, lit, rows) : layout(cols, list, lit)),
    draw: (lay, w, f) => (lay.cols >= BIG_MIN_COLS ? drawBigTown(lay, w, f) : drawTown(lay, w, f >> 1)),
  },
  beach: { title: '🦀 Crab Beach', homes: 'shells', big: () => false, layout: (cols, list, lit) => layout(cols, list, lit), draw: drawBeach },
}
const DEFAULT_THEME = 'tribe'
/** A dimension, else the default, else the first there is. */
const dimensionOf = (key: string | undefined) => dimensions().find(t => t.key === key) ?? dimensions().find(t => t.key === DEFAULT_THEME) ?? dimensions()[0]!
const TOWN = THEMES.town!
// The themes a surface can show, for its menu: the maps on the desktop; in a terminal the same themes
// as boards of panels, and the pixel towns. Neon City leads the list; the rest are in their own order.
const mapList = () => dimensions().map(t => ({ key: t.key, title: t.title, mine: t.mine })).sort((a, b) => Number(b.key === 'neon') - Number(a.key === 'neon'))
const termList = () => [...mapList(), ...Object.entries(THEMES).map(([key, t]) => ({ key, title: t.title }))]
// Whether the pane was last drawn in a terminal: which themes `/portal <dimension>` offers and sets, and which sounds play.
let inTerminal = false
const themesHere = () => (inTerminal ? termList() : mapList())

/** Switches the theme of the surface the pane is on, here and for every session opened from now on. */
// The map as last shown, and the portal playing over it: between dimensions the one left (`from`) is shown until it is
// hidden (`hiddenAt`). It goes by the clock, as the map's change does: each redraw has it on from where it should be.
let lastMap: { key: string; svg: string } | undefined
let portal: { from?: string; start: number; until: number } | undefined
// Draws wait on settings and cards, so an older one can finish last: it must not step back to the dimension it was begun in.
let begun = 0
let newest = 0

async function setTheme($: EngineInterface, name: string) {
  // (A state reference is named where it is used: the engine reads it off the source.)
  if (inTerminal) await keepTermTheme($, name)
  else await keepTheme($, name)
  await $.store.set(inTerminal ? 'termTheme' : 'theme', name)
}

// ===========================================================================
// This session's own report, and every other session's.
// ===========================================================================
// The town's walkers live here, stepped by the clock, drawn by the pane.
const walkers = new Map<string, Walker>()
let lastHouses: House[] = []
let lastSig = ''
let lastCols = 60
let lastBodyRows = 0
// Whether the desktop pane is wider than tall: each shape keeps a layout of its own.
let paneWide = false
// Which map the walkers stand on; a new one sends them all back to start.
let mapKind = ''

let home = ''
let me: House | undefined
// A failing test run: the boss this session is fighting, if any.
let boss: House['boss']
// The Git folder this session works in (see journal.ts): the folder of the last file it edited, and when it last looked.
let journal: House['journal']
let workDir = ''
let journalAt = 0
let looking = false
const JOURNAL_MS = 10_000

// @full (the directory's copy runs no git: its cards have no Git line)
const roots = new Map<string, { root: string; worktree?: string }>()

/** The journal of the Git folder holding `dir` (see journal.ts); undefined where there is none, or no git. */
async function journalOf($: EngineInterface, dir: string): Promise<Journal | undefined> {
  // Each read takes no locks: agents commit while it looks.
  const out = (r: { exitCode: number; stdout: string }) => (r.exitCode === 0 ? r.stdout : undefined)
  try {
    let at = roots.get(dir)
    if (!at) {
      const [root = '', gitDir = ''] = (out(await $.process.run(['git', '--no-optional-locks', 'rev-parse', '--show-toplevel', '--git-dir'], { cwd: dir, timeoutMs: 10_000 })) ?? '').trim().split(/\r?\n/)
      if (!root) return undefined
      at = { root, worktree: gitDir.match(/\/worktrees\/([^/]+)$/)?.[1] } // a linked worktree's own folder in the repository
      roots.set(dir, at)
    }
    const text = out(await $.process.run(['git', '--no-optional-locks', 'status', '--porcelain=v2', '--branch'], { cwd: at.root, timeoutMs: 10_000 }))
    const found = text === undefined ? undefined : readStatus(text, at.root)
    if (!found) return undefined
    const [time, subject] = (out(await $.process.run(['git', '--no-optional-locks', 'log', '-1', '--format=%ct%n%s'], { cwd: at.root, timeoutMs: 10_000 })) ?? '').split(/\r?\n/) // none in a new repository
    return { ...found, worktree: at.worktree, last: subject ? { text: subject.slice(0, 80), at: Number(time) * 1000 } : undefined }
  } catch {
    return undefined // no git here, or it took too long
  }
}
// @end

/** Reads the journal again: at most every JOURNAL_MS, one look at a time. */
async function readJournal($: EngineInterface) {
  if (me === undefined || looking || Date.now() - journalAt < JOURNAL_MS) return
  looking = true
  try {
    // @full
    const next = await journalOf($, workDir || me.cwd)
    // @end
    // @lite: const next: Journal | undefined = undefined
    if (JSON.stringify(next) === JSON.stringify(journal)) return
    journal = next
    await publish($)
  } finally {
    journalAt = Date.now()
    looking = false
  }
}

/** Every setting, read together. Not cached: the store is shared, and another session may have changed one. */
async function readSettings($: EngineInterface): Promise<Settings> {
  return settingsOf(await Promise.all(SETTING_KEYS.map(k => $.store.get(k).catch(() => undefined))))
}

// System notifications (see notify.ts): one for this session, in place of its last.
let lastNote = 0
async function notify($: EngineInterface, kind: Note, title: string, text: string) {
  if (!raised(notifyMode(await $.store.get('notify').catch(() => undefined)), kind)) return
  const now = Date.now()
  if (kind !== 'needs') {
    if (now - lastNote < GAP_MS) return
    lastNote = now
  }
  await $.ui.notify(text, { title, key: `${await $.session.id()}:${kind === 'needs' ? 'needs' : 'news'}` }).catch(() => undefined)
}

/** The person answered: takes the waiting notification back. */
async function answered($: EngineInterface) {
  await $.ui.cancelNotify(`${await $.session.id()}:needs`).catch(() => undefined)
}

// For the notifications: when the main agent's turn began, whether its low health has been said, and who is asking.
let turnAt: number | undefined
let saidLow = false
const mine = () => me?.name ?? 'Claude'
const asker = (id: string) => (id === MAIN ? 'Claude' : villagers.get(id)?.label ?? 'An agent')
const villagers = new Map<string, Villager>()
// Helpers that left the town before their turn was reported done: who they were, for the loot they leave.
const departed = new Map<string, Villager>()
// Agents blocked on the person (a permission prompt or a question), by villager id.
const waiting = new Set<string>()
// Tools that always wait for the person's answer.
const ASKS = new Set(['AskUserQuestion', 'ExitPlanMode'])
// Each agent's latest line, by villager id.
const says = new Map<string, Say>()
// Artifacts this session published, newest first.
let artifacts: NonNullable<House['artifacts']> = []
// What finished helpers left behind, and the main agent's to-do list as quests.
let loot: NonNullable<House['loot']> = []
let quests: NonNullable<House['quests']> = []
const QUESTS_MAX = 10
const questsDone = new Set<string>()
// Levels: the last one seen (a reload starts unknown, so it doesn't celebrate) and when it last went up.
let lastLevel: number | undefined
let levelUpAt: number | undefined
// Achievements, kept in the store across sessions.
let badges: string[] = []
/** The badges this session earned itself: what its card lights. */
const earned = new Set<string>()
let newBadge: House['newBadge']
const helpersSeen = new Set<string>()

type Sound = 'alert' | 'level' | 'done' | 'loot'
/** Plays one of the theme's sounds, where the sound setting lets its kind through (`/portal sound all|minimal|off`). */
const lastSound = new Map<Sound, number>()
async function sound($: EngineInterface, kind: Sound) {
  // One of a kind at a time: ten helpers finishing together chime once.
  if (Date.now() - (lastSound.get(kind) ?? 0) < 1500) return
  lastSound.set(kind, Date.now())
  if (!audible(soundMode(await $.store.get('sound').catch(() => undefined)), kind)) return
  const theme = await themeNow($)
  // The maps have their own sounds; the pixel towns share the classic ones.
  await loadDimensions(diskOf($), home)
  const { file: path, clip } = await soundOf(diskOf($), theme, kind)
  // @full
  // The engine has no player on Windows, so play the WAV through PowerShell there.
  if ((await $.session.info().catch(() => undefined))?.platform === 'windows') {
    // The command is fixed text; the sound's file comes in as AD_SOUND.
    await $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', '(New-Object Media.SoundPlayer $env:AD_SOUND).PlaySync()'], { env: { AD_SOUND: path.replace(/\//g, '\\') } }).catch(() => undefined)
    return
  }
  // @end
  // @lite: void path
  await $.audio.play(clip, { gain: 0.6 }).catch(() => undefined)
}

/** Unlocks an achievement once: kept in the store, toasted, and shown on this session's card. */
async function award($: EngineInterface, id: string) {
  if (!BADGES[id]) return
  earned.add(id)
  if (badges.includes(id)) return
  badges = [...badges, id]
  // The store is shared by every session: merge, and let the one that got there first announce it.
  const held = await $.store.get('badges').catch(() => undefined)
  const all = Array.isArray(held) ? held.filter((b): b is string => typeof b === 'string') : []
  badges = [...new Set([...all, ...badges])]
  if (all.includes(id)) return
  newBadge = { id, at: Date.now() }
  void $.store.set('badges', badges)
  void $.ui.toast(`🏆 Achievement unlocked: ${BADGES[id]!.icon} ${BADGES[id]!.name} (${BADGES[id]!.how})`)
  void sound($, 'level')
}
const ARTIFACT_URL = /https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+/

/** The artifacts server's tools that publish a page: they answer with its link and title, as JSON. */
const PUBLISH_TOOL = /^mcp__.*artifacts__(publish_version|publish_files|edit_version)$/

/** A publish of the Artifact tool, or of the artifacts server: its link and title join this session's artifacts. */
async function noteArtifact($: EngineInterface, by: string, input: Record<string, unknown>, result: unknown) {
  if ((input.action ?? 'publish') !== 'publish' || input.asset === true || input.type_url !== undefined) return
  const text = JSON.stringify(result ?? '')
  const url = text.match(ARTIFACT_URL)?.[0]
  if (url === undefined) return
  const file = typeof input.file_path === 'string' ? input.file_path : ''
  const page = file ? String(await $.fs.read(file, { length: 8192 }).catch(() => '')) : ''
  // The server's answer is JSON inside the result's text, so its quotes come escaped once or twice.
  const said = text.match(/\\*"title\\*":\\*"((?:[^"\\]|\\[^"])*?)\\*"/)?.[1]?.replace(/\\/g, '')
  const title = (typeof input.title === 'string' && input.title)
    || said
    || page.match(/<title>([^<]{1,80})<\/title>/i)?.[1]?.trim()
    || file.replace(/\\/g, '/').split('/').pop()?.replace(/\.[a-z]+$/i, '')
    || 'Artifact'
  artifacts = [{ title, url, at: Date.now(), by }, ...artifacts.filter(a => a.url !== url)].slice(0, 12)
  void award($, 'publisher')
  await publish($)
}

/** Every session's artifacts, newest first, with the session's name. */
function published(list: readonly House[], n = 6) {
  const seen = new Set<string>()
  return list
    .flatMap(owner => (owner.artifacts ?? []).map(a => ({ ...a, house: owner.name })))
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
  void countXp($).catch(() => undefined)
  // Subagents' model and context, for their lines on the card.
  const crew = new Map((await $.agent.list().catch(() => [])).map(a => [a.id, a]))
  const sub = (v: Villager) => {
    const a = crew.get(v.id)
    return a ? { model: a.model, ctx: a.contextWindowSize ? 100 - hpOf(a.tokenCount, a.contextWindowSize) : undefined } : {}
  }
  const st = await stats($)
  if (st.xp !== undefined) {
    const level = levelOf(st.xp)
    if (lastLevel !== undefined && level > lastLevel) {
      levelUpAt = Date.now()
      says.set(MAIN, { text: `Level up! Lv ${level}`, at: levelUpAt, big: true })
      void sound($, 'level')
    }
    lastLevel = level
    if (level >= VETERAN_LEVEL) void award($, 'veteran')
    if (st.xp >= 1_000_000) void award($, 'million')
  }
  for (const v of villagers.values()) if (v.id !== MAIN) helpersSeen.add(v.id)
  if (helpersSeen.size >= 10) void award($, 'party')
  me = {
    ...me, updated: Date.now(), ended, active, artifacts, loot, quests, badges: [...earned], newBadge, boss, journal,
    stats: { ...st, levelUpAt },
    villagers: [...villagers.values()].map(v => ({ ...v, ...sub(v), waiting: waiting.has(v.id) || undefined, say: says.get(v.id) })),
  }
  await $.fs.write(`${villageDir()}/${me.id}.json`, JSON.stringify(me))
}

function nameOf(cwd: string, fallback: string) {
  return cwd.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? fallback
}

// @full
/** Session ids of every running Claude process, from their command lines (Windows). */
async function runningSessions($: EngineInterface): Promise<Set<string>> {
  if ((await $.env.get('OS')) !== 'Windows_NT') return new Set()
  const r = await $.process
    .run(
      ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', "(Get-CimInstance Win32_Process -Filter \"Name='claude.exe'\").CommandLine"],
      { timeoutMs: 15_000 },
    )
    .catch(() => undefined)
  const ids = new Set<string>()
  for (const m of (r?.stdout ?? '').matchAll(/(?:--session-id|--resume|-r)[ =]+([0-9a-f]{8}-[0-9a-f-]{27})/gi)) ids.add(m[1]!.toLowerCase())
  return ids
}
// @end

/** Every open or recently active Claude session, from its transcript, mod or not. */
async function scanTranscripts($: EngineInterface) {
  if (home === '') return
  const root = `${home}/.claude/projects`
  // @full
  const alive = await runningSessions($)
  // @end
  // @lite: const alive = new Set<string>() // the directory's copy looks at no other process: a transcript's age says it all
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
      // A workflow's agents write a folder deeper, a folder a run: subagents/workflows/<run>/agent-<id>.jsonl.
      for (const run of await $.fs.list(`${dir}/${id}/subagents/workflows`).catch(() => [])) {
        if (run.kind !== 'dir' || now - run.mtimeMs > GONE_MS) continue
        for (const a of await $.fs.list(`${dir}/${id}/subagents/workflows/${run.name}`).catch(() => [])) {
          if (a.kind !== 'file' || !a.name.endsWith('.jsonl') || a.name === 'journal.jsonl' || now - a.mtimeMs >= BUSY_MS) continue
          const meta: unknown = await $.fs.read(`${dir}/${id}/subagents/workflows/${run.name}/${a.name.slice(0, -6)}.meta.json`).catch(() => '')
          const label = /"description":"((?:[^"\\]|\\.)*)"/.exec(typeof meta === 'string' ? meta : '')?.[1]
          crew.push({ id: a.name.slice(0, -6), label: label ? (JSON.parse(`"${label}"`) as string) : 'crew', type: 'workflow', mode: 'work', place: 'hall', since: a.mtimeMs })
        }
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

/** Deletes the reports of sessions quiet for KEEP_MS: only files named as a report is, by a session's id, and never this one's. */
async function pruneReports($: EngineInterface) {
  const now = Date.now()
  const old = (await $.fs.list(villageDir()).catch(() => []))
    .filter(f => f.kind === 'file' && REPORT_FILE.test(f.name) && now - f.mtimeMs > KEEP_MS && f.name !== `${me?.id}.json`)
    .slice(0, 100)
    .map(f => `${villageDir()}/${f.name}`)
  for (const file of old) await $.fs.remove(file).catch(() => undefined)
}

// ===========================================================================
// The window: the map in a browser window of its own (see window.ts and viewer/). It only shows.
// ===========================================================================
// The switch (`/portal window`, `/portal window off`) and the settings the page draws by, read together now and then.
let win: { shown: boolean; theme: unknown; chat: unknown; key: unknown; top: boolean; at: number } | undefined
let writer: Writer = { mine: false, wroteAt: 0, sig: '' }
let writing = false
// This mod's build of the page, and when the copy on disk was last held against it. A session older than that copy
// (the mod was updated, and this session still runs the old one) leaves the window to newer ones.
let myBuild: string | undefined
let filesAt = 0
let outdated = false
let handedOff = false
// The version installed, and the newest one out, if newer (from the last check, in the shared store).
let myVersion: string | undefined
let newRelease: { version: string; url: string } | undefined

/** Once a day, whichever session comes first asks the mod's site for the latest version; every session reads the answer. */
async function checkUpdate($: EngineInterface) {
  if (!(await readSettings($)).updates) {
    newRelease = undefined
    return
  }
  myVersion ??= String((JSON.parse(String(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`).catch(() => '{}'))) as { version?: unknown }).version ?? '') || undefined
  let last = (await $.store.get('updateCheck').catch(() => undefined)) as Checked | undefined
  const now = Date.now()
  if (due(last, now)) {
    // Kept before the answer, so sessions starting together ask once; a failed check waits a day too.
    await $.store.set('updateCheck', { ...last, at: now })
    const r = await $.http.fetch('https://agentdimensions.com/latest.json', { headers: { accept: 'application/json' } }).catch(() => undefined)
    const found = r?.ok ? latestOf(r.text) : undefined
    if (found) {
      last = { at: now, ...found }
      await $.store.set('updateCheck', last)
    }
  }
  const was = newRelease?.version
  newRelease = updateOf(last, myVersion)
  if (newRelease?.version !== was) $.ui.invalidate('ui.render')
}

// Whether this session runs on Windows: there alone the window can be kept on top.
let onWindows = false

/** Keeps the window on top of other windows, or not, and remembers which. Windows only. */
async function pinWindow($: EngineInterface, keep: boolean, waitS = 5) {
  await $.store.set('onTop', keep)
  win = undefined
  // @lite: void waitS
  // @lite: return `Keeping the window on top is in the full mod: ${FULL_URL}`
  // @full
  if (!onWindows) return 'Keeping the window on top works on Windows only.'
  const r = await pin($, keep, waitS, 2).catch(() => undefined)
  if (r?.exitCode !== 0) return `No open window was found. It will ${keep ? '' : 'not '}stay on top the next time it opens.`
  return keep ? 'The window stays on top of other windows. /portal window top off lets it go behind them.' : 'The window goes behind other windows again. /portal window top on keeps it on top.'
  // @end
}
const WINDOW_EVERY_MS = 10_000

// The page's on-top button: one watcher of the window's title at a time (see watchTitle). Once it ends (the window
// closed) it starts again only after a while, or with the next /portal window.
let watching = false
let watchEnded = 0
const WATCH_AGAIN_MS = 5 * 60_000
// @full
function watchWindow($: EngineInterface) {
  if (watching || !onWindows || Date.now() - watchEnded < WATCH_AGAIN_MS) return
  watching = true
  void (async () => {
    try {
      for await (const c of watchTitle($)) {
        if (c.stream !== 'stdout') continue
        const want = c.text.trim().split(/\s+/).pop()
        if (want !== 'top' && want !== 'free') continue
        if ((await readSettings($)).onTop !== (want === 'top')) await $.store.set('onTop', want === 'top')
        win = undefined
      }
    } catch {
      // No PowerShell: the button just does nothing.
    } finally {
      watching = false
      watchEnded = Date.now()
    }
  })()
}
// @end
const FILES_EVERY_MS = 60_000

function viewerDir() {
  return `${villageDir()}/viewer`
}

async function windowSettings($: EngineInterface) {
  if (win && Date.now() - win.at < WINDOW_EVERY_MS) return win
  const [shown, theme, chat, key, onTop] = await Promise.all(['window', 'theme', 'chat', 'key', 'onTop'].map(k => $.store.get(k).catch(() => undefined)))
  win = { shown: shown === true, theme, chat, key, top: onTop !== false, at: Date.now() }
  // The map is in one place: when another session opens the window, this one's pane closes, once. /portal reopens it.
  if (win.shown && !handedOff) {
    handedOff = true
    await $.ui.close({ id: PANE }).catch(() => undefined)
  } else if (!win.shown) handedOff = false
  return win
}

async function buildAt($: EngineInterface, file: string) {
  return buildOf(String(await $.fs.read(file, { length: 300 }).catch(() => '')))
}

/** Makes sure the page on disk is this build's, copying it (and the art) where it is older or missing. False where it is newer, or the mod has no page. */
async function pageFiles($: EngineInterface) {
  myBuild ??= await buildAt($, `${$.plugin.root}/viewer/engine.js`)
  if (myBuild === undefined) return false
  const there = await buildAt($, `${viewerDir()}/engine.js`)
  if (there === myBuild) return true
  if (there !== undefined && there > myBuild) return false
  for (const f of PAGE_FILES) await $.fs.write(`${viewerDir()}/${f}`, String(await $.fs.read(`${$.plugin.root}/viewer/${f}`)))
  await writeArt($, new Set())
  return true
}

/** Writes the list of dimensions and their art: the person's own each time (they may have changed), the others where `have` lacks them. */
async function writeArt($: EngineInterface, have: ReadonlySet<string>) {
  for (const d of dimensions()) {
    if (!d.mine && have.has(dimFile(d.key))) continue
    await loadArt(diskOf($), d)
    await $.fs.write(`${viewerDir()}/${dimFile(d.key)}`, dimJs(d))
  }
  await $.fs.write(`${villageDir()}/${WINDOW_DIMS}`, dimsJs(dimensions()))
}

/** Writes what the window shows, where this session is the one that writes it (see writerStep). `files` is the village folder, as just listed. */
async function writeWindow($: EngineInterface, all: readonly House[], files: readonly { name: string; mtimeMs: number }[]) {
  if (writing || outdated || me === undefined) return
  const cfg = await windowSettings($)
  if (!cfg.shown) return
  writing = true
  try {
    const now = Date.now()
    const body = {
      dim: dimensionOf(typeof cfg.theme === 'string' ? cfg.theme : undefined).key,
      artAt: files.find(f => f.name === WINDOW_DIMS)?.mtimeMs ?? 0,
      cfg: { chat: CHATS.includes(cfg.chat as Chat) ? (cfg.chat as Chat) : 'auto', key: cfg.key !== false, ...(onWindows ? { top: cfg.top } : {}) },
      houses: windowHouses(all, now, STALE_MS, ACTIVE_MS),
    }
    const sig = JSON.stringify(body)
    const step = writerStep(writer, files.find(f => f.name === WINDOW_STATE), now, sig)
    writer.mine = step.mine
    // @full
    if (writer.mine) watchWindow($)
    // @end
    if (!step.write) return
    if (now - filesAt >= FILES_EVERY_MS) {
      filesAt = now
      if (!(await pageFiles($))) {
        outdated = true
        writer.mine = false
        return
      }
    }
    await $.fs.write(`${villageDir()}/${WINDOW_STATE}`, stateJs({ build: myBuild ?? '', by: me.id, at: now, ...body }))
    writer = { mine: true, wroteAt: Date.now(), sig }
  } finally {
    writing = false
  }
}

/** The last state: the page says the window was stopped, not that Claude Code went away. */
async function writeStopped($: EngineInterface) {
  if (home === '' || (await $.store.get('window').catch(() => undefined)) === true) return
  await $.fs.write(`${villageDir()}/${WINDOW_STATE}`, stateJs({ build: myBuild ?? '', by: me?.id ?? '', at: Date.now(), dim: DEFAULT_THEME, artAt: 0, cfg: { chat: 'auto', key: true }, off: true, houses: [] }))
}

/** `/portal window`: starts the writing, and a browser on the page. `/portal window off` stops the writing. */
async function openWindow($: EngineInterface, arg: string, top = '') {
  if (home === '') return 'No home folder was found, so there is nowhere to keep the window\'s files.'
  if (arg === 'top') return pinWindow($, top !== 'off')
  if (arg === 'off') {
    await $.store.set('window', false)
    win = undefined
    writer = { mine: false, wroteAt: 0, sig: '' }
    await writeStopped($)
    // A session that had just read the switch may write once more: say it again after that.
    $.clock.after(WINDOW_EVERY_MS + 2000, () => void writeStopped($).catch(() => undefined))
    return 'Window stopped: the mod no longer writes to it. You can close it. /portal shows the map here again.'
  }
  const info = await $.session.info().catch(() => undefined)
  // @full
  onWindows = info?.platform === 'windows'
  // @end
  // (A variable is named where it is read: the engine lists them off the source.)
  const os = await $.env.get('OS').catch(() => undefined)
  const ssh = (await $.env.get('SSH_CONNECTION').catch(() => undefined)) || (await $.env.get('SSH_TTY').catch(() => undefined))
  const display = (await $.env.get('DISPLAY').catch(() => undefined)) || (await $.env.get('WAYLAND_DISPLAY').catch(() => undefined))
  const plan = launchPlan({
    platform: info?.platform ?? (os === 'Windows_NT' ? 'windows' : undefined),
    isHosted: info?.isHosted,
    isWorkspaceRemote: (info as { isWorkspaceRemote?: boolean } | undefined)?.isWorkspaceRemote,
    ssh: ssh || undefined,
    display: display || undefined,
  })
  if ('why' in plan) return `No window here: ${plan.why}. /portal still shows it in Claude Code.`
  await loadDimensions(diskOf($), home, true)
  filesAt = Date.now()
  if (!(await pageFiles($))) {
    return myBuild === undefined
      ? 'The mod\'s viewer folder could not be read, so there is no window to open.'
      : 'A newer Agent Dimensions wrote the window\'s files. Restart this session, then run /portal window again.'
  }
  outdated = false
  watchEnded = 0
  await writeArt($, new Set((await $.fs.list(viewerDir()).catch(() => [])).map(f => f.name)))
  // The pane closes once the browser is up, not before: a scan in between leaves it alone.
  handedOff = true
  await $.store.set('window', true)
  win = undefined
  // The session asked for the window writes it from here on: whoever wrote before sees that and stops.
  writer = { mine: true, wroteAt: Date.now(), sig: '' }
  await scan($)
  const file = `${viewerDir()}/index.html`
  // @lite: return `The map's page is ready. Open this file in your browser: ${file}\nThis is the Anthropic directory's build of Agent Dimensions, which starts no browser or shell. The full mod, from ${FULL_URL}, opens the page in a window of its own and can keep it on top of other windows. /portal brings the map back here; /portal window off stops the page.`
  // @full
  for (const t of plan.tries) {
    const r = await launch($, t.how, file).catch(() => undefined)
    if (r?.exitCode !== 0) continue
    await $.ui.close({ id: PANE }).catch(() => undefined)
    // On top of other windows unless turned off: found by its title once it appears, while this answer goes back.
    const pinned = onWindows && t.clean && (await readSettings($)).onTop
    if (pinned) void pin($, true, 15, 20).catch(() => undefined)
    return `The map moved to its own window${pinned ? ', on top of other windows (/portal window top off lets it go behind them)' : ''}. It only shows the map: nothing in it talks to Claude Code, apart from its 📌 on-top button on Windows. /portal brings it back here; /portal window off stops the window.${t.clean ? '' : '\nFor a clean window with no tabs, install Edge or Chrome.'}`
  }
  return `No browser could be started. Open this file in one: ${file}`
  // @end
}

async function scan($: EngineInterface) {
  if (home === '') return
  const now = Date.now()
  const byId = new Map<string, House>()
  const files = await $.fs.list(villageDir()).catch(() => [])
  for (const f of files) {
    if (f.kind !== 'file' || !f.name.endsWith('.json') || now - f.mtimeMs > GONE_MS) continue
    try {
      const house = JSON.parse(await $.fs.read(`${villageDir()}/${f.name}`)) as House
      byId.set(house.id, house)
    } catch {
      // half-written or foreign file: skip
    }
  }
  for (const l of lurkers) if (!byId.has(l.id)) byId.set(l.id, l)
  // The window is written whether or not the pane has anything new to draw.
  await writeWindow($, [...byId.values()], files).catch(() => undefined)
  // Closed sessions leave the town, and so do ones idle a while: only this one and those at work show.
  const found = [...byId.values()]
    .filter(house => !isAsleep(house) && (house.id === me?.id || now - (house.active ?? 0) < ACTIVE_MS))
    .sort((a, b) => a.name.localeCompare(b.name))
  lastHouses = found
  // The cards change too: health, limits, cost, level, loot, quests, badges, the boss, and banners that time out.
  const sheetSig = (house: House) => {
    const st = house.stats
    // Focus drains as a session sits idle: a step of 5 is a change worth drawing.
    const warm = focusOf(st?.focus, now, house.villagers.some(v => v.id === MAIN && v.mode !== 'idle'))
    return [sessionHp(st), warm === undefined ? undefined : Math.ceil(warm / 5), st?.fiveHour, st?.week, st?.usd?.toFixed(2), levelOf(st?.xp ?? 0), st?.levelUpAt !== undefined && now - st.levelUpAt < LEVEL_UP_MS,
      house.loot?.[0]?.at, house.loot?.[0] && now - house.loot[0].at < REPORT_MS, house.quests?.map(q => q.status), house.badges?.length, house.newBadge && now - house.newBadge.at < BADGE_MS, house.boss?.fails, house.journal]
  }
  const sig = JSON.stringify(found.map(house => [house.id, house.name, house.villagers.map(v => [v.id, v.label, v.mode, v.place, v.waiting, v.say?.at]), house.artifacts?.map(a => a.url), sheetSig(house)]))
  if (sig === lastSig) return
  // At most one redraw every couple of seconds, showing the latest state.
  if (now - lastRedraw < REDRAW_MS) return
  lastSig = sig
  lastRedraw = now
  await update($, houses, () => found).then(() => { refused.houses = undefined }, () => {
    refused.houses = found
    $.ui.invalidate('ui.render')
  })
}

const isLit = (house: House) => !isAsleep(house)

let frame = 0
let theme: Theme = TOWN
// Cards beside the map are paged when they do not all fit: the first one showing, and the card just jumped to (lit for a while).
let deckTop = 0
let deckFlash: { id: string; at: number } | undefined
const FLASH_MS = 6000
// The terminal is showing a board of panels, not a pixel town: it redraws every BOARD_EVERY frames.
let board = false
const BOARD_EVERY = 3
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
  // Only a terminal moves by the clock: its board's spinners, or its pixel town's walkers.
  if (!inTerminal) return
  if (board) {
    if (frame % BOARD_EVERY === 0) $.ui.invalidate('ui.render')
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

/**
 * A workflow's agents, by id, and when each last did something. `$.agent.list()` doesn't list them, so they go home
 * at their turn.complete, or after WORKFLOW_QUIET_MS without a call.
 */
const workflowAgents = new Map<string, number>()
const WORKFLOW_QUIET_MS = 10 * 60_000

/** Subagents that ended without a turn.complete (stopped, failed, killed) go home too. */
async function pruneAgents($: EngineInterface) {
  const live = new Set((await $.agent.list().catch(() => [])).filter(a => ['pending', 'running', 'waiting'].includes(a.status)).map(a => a.id))
  const now = Date.now()
  for (const [id, at] of workflowAgents) if (now - at < WORKFLOW_QUIET_MS) live.add(id)
    else workflowAgents.delete(id)
  let gone = false
  for (const id of villagers.keys()) {
    if (id !== MAIN && !live.has(id)) {
      // Its turn.complete may still come, with the report it leaves as loot.
      departed.set(id, villagers.get(id)!)
      if (departed.size > 50) departed.delete(departed.keys().next().value!)
      villagers.delete(id)
      gone = true
    }
  }
  if (gone) await publish($)
}

const questStatus = (s: unknown) => (s === 'completed' || s === 'in_progress' ? s : 'pending')

/** The quest log changed: count the finished ones toward the badge, and publish. */
function setQuests($: EngineInterface, next: typeof quests) {
  quests = next.slice(-QUESTS_MAX)
  for (const q of quests) if (q.status === 'completed') questsDone.add(q.id ?? q.text)
  if (questsDone.size >= 5) void award($, 'questmaster')
  void publish($)
}

/** Helpers asked for by the Agent tool and not started yet: their task, for their label. */
let briefs: { type: string; description: string }[] = []
/** Agents looked up as a workflow's (see placeWorkflowAgent): each is looked for once. */
const sought = new Set<string>()

/**
 * An agent no hook placed: a workflow script's, which no Agent tool call names. Its label is in its `.meta.json`, beside
 * its transcript under this session's subagents/workflows/<run>/. Placed in the hall under it; not found, left alone.
 */
async function placeWorkflowAgent($: EngineInterface, id: string) {
  if (sought.has(id)) return
  sought.add(id)
  const dir = `${(await $.session.info()).transcriptPath.replace(/\.jsonl$/, '')}/subagents/workflows`
  for (const run of await $.fs.list(dir).catch(() => [])) {
    if (run.kind !== 'dir') continue
    for (const name of [`agent-${id}`, id]) {
      const meta: unknown = await $.fs.read(`${dir}/${run.name}/${name}.meta.json`).catch(() => undefined)
      if (typeof meta !== 'string') continue
      const label = /"description":"((?:[^"\\]|\\.)*)"/.exec(meta)?.[1]
      workflowAgents.set(id, Date.now())
      setPlace(id, 'hall', label ? (JSON.parse(`"${label}"`) as string) : 'workflow', 'workflow')
      void publish($)
      return
    }
  }
}

/**
 * A finished tool call (classic.PostToolUse, or PostToolUseFailure with its `error`): what it published, where it
 * edits (for the journal), the quest log, and boss fights. It ends a wait on the person too.
 */
function afterTool($: EngineInterface, id: string, tool: string, input: unknown, response: unknown, error?: string, interrupted = false) {
  const args = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const failed = error !== undefined
  try {
    if (tool === 'Agent' || tool === 'Task') {
      const type = String(args.subagent_type || 'general-purpose'), description = String(args.description ?? '')
      const at = briefs.findIndex(b => b.type === type && b.description === description)
      if (at >= 0) briefs.splice(at, 1)
    }
    if ((tool === 'Artifact' || PUBLISH_TOOL.test(tool)) && !failed) void noteArtifact($, id, args, response).catch(() => undefined)
    // Where it edits, for the journal; a command may have changed files too.
    if (!failed) {
      const file = String(args.file_path ?? args.notebook_path ?? '').replace(/\\/g, '/')
      if (WORKSHOP.has(tool) && file.includes('/')) workDir = file.slice(0, file.lastIndexOf('/') + 1)
      if (WORKSHOP.has(tool) || placeOf(tool) === 'forge') void readJournal($)
      if (id === MAIN) noteTask($, tool, args, response)
    }
    // Boss fights: a failing test run summons one (quietly: a test may fail on purpose); a passing run slays it.
    // A run sent to the background has no result yet, and a stopped one none at all: neither summons nor slays.
    const out = response as { stdout?: unknown; stderr?: unknown; backgroundTaskId?: unknown } | undefined
    if ((tool === 'Bash' || tool === 'PowerShell') && !interrupted && !out?.backgroundTaskId && !(failed && neverRan(error))) {
      const text = failed ? error : `${String(out?.stdout ?? '')}\n${String(out?.stderr ?? '')}`
      const round = fight(boss, String(args.command ?? ''), failed, text, Date.now())
      if (round.slain) {
        const { cmd, fails } = round.slain
        loot = [{ icon: '👹', name: 'Boss defeated', text: `The tests pass again, after ${fails} failing run${fails === 1 ? '' : 's'}. Ran: ${cmd}`, at: Date.now() }, ...loot].slice(0, 8)
        says.set(MAIN, { text: 'Boss defeated!', at: Date.now(), big: true })
        void sound($, 'loot')
        void award($, 'slayer')
      }
      if (round.boss !== boss) {
        boss = round.boss
        if (boss?.fails === 3) void notify($, 'boss', `${mine()}: a boss stands`, `${boss.cmd} has failed 3 times in a row.`)
        void publish($)
      }
    }
  } finally {
    if (waiting.delete(id)) {
      if (waiting.size === 0) void answered($)
      void publish($)
    }
  }
}

/** The Task tools keep the to-do list one task at a time: a new task is a new quest, an update moves or drops it. */
function noteTask($: EngineInterface, tool: string, input: Record<string, unknown>, result: unknown) {
  if (tool === 'TaskCreate') {
    const task = (result as { task?: { id?: unknown; subject?: unknown } } | undefined)?.task
    if (task?.id === undefined) return
    // A list all done is a finished adventure: the next task starts a new log.
    const old = quests.length > 0 && quests.every(q => q.status === 'completed') ? [] : quests
    setQuests($, [...old, { id: String(task.id), text: String(task.subject ?? input.subject ?? ''), status: 'pending' }])
  } else if (tool === 'TaskUpdate') {
    const id = String(input.taskId ?? '')
    if (!quests.some(q => q.id === id)) return
    if (input.status === 'deleted') return setQuests($, quests.filter(q => q.id !== id))
    setQuests($, quests.map(q => (q.id !== id ? q : {
      ...q,
      text: typeof input.subject === 'string' ? input.subject : q.text,
      status: input.status === undefined ? q.status : questStatus(input.status),
    })))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    home = ((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '').replace(/\\/g, '/')
    const id = await $.session.id()
    me = { id, name: nameOf(e.cwd, id.slice(0, 8)), cwd: e.cwd, updated: Date.now(), ended: false, villagers: [] }
    villagers.set(MAIN, { id: MAIN, label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: Date.now() })
    // A reload keeps what this session already published.
    try {
      const was = JSON.parse(String(await $.fs.read(`${villageDir()}/${id}.json`))) as House
      artifacts = was.artifacts ?? []
      loot = was.loot ?? []
      quests = was.quests ?? []
      boss = was.boss
    } catch {
      // first start: none yet
    }

    // Recover agents already running (after a hot reload).
    for (const a of await $.agent.list().catch(() => [])) {
      if (a.status === 'running') setPlace(a.id, 'hall', a.description || a.type, a.type)
    }

    const held = await $.store.get('badges').catch(() => undefined)
    badges = Array.isArray(held) ? held.filter((b): b is string => typeof b === 'string') : []
    await loadDimensions(diskOf($), home)
    const saved = await $.store.get('theme').catch(() => undefined)
    if (typeof saved === 'string' && mapList().some(t => t.key === saved)) await keepTheme($, saved)
    // From before each surface had its own: the terminal carries on with the shared one (the old emoji village reads as the town).
    const kept = (await $.store.get('termTheme').catch(() => undefined)) ?? saved
    const term = kept === 'village' ? 'town' : kept
    if (typeof term === 'string' && termList().some(t => t.key === term)) await keepTermTheme($, term)

    await $.command.register({ name: 'portal', description: 'Open Agent Dimensions. `/portal cats` steps through to a dimension, `/portal window` opens the map in its own window, `/portal dimensions` lists them, `/portal help` adds the settings' })

    $.clock.every(FRAME_MS, () => void tickTown($))
    $.clock.every(2000, () => void scan($))
    $.clock.every(2000, () => void pruneAgents($))
    $.clock.every(10_000, () => void scanTranscripts($))
    $.clock.every(15_000, () => void publish($))
    $.clock.every(30_000, () => void readJournal($))
    $.clock.every(60 * 60_000, () => void checkUpdate($).catch(() => undefined))
    void checkUpdate($).catch(() => undefined)
    await publish($)
    await scanTranscripts($)
    await scan($)
    // In a terminal only /portal opens it: there the pane takes the room of the session itself.
    const surfaces = await $.session.surfaces().catch(() => [])
    // While the map has a window of its own, a new session leaves the room in Claude Code free.
    const windowed = (await $.store.get('window').catch(() => undefined)) === true
    onWindows = (await $.session.info().catch(() => undefined))?.platform === 'windows'
    if (windowed) handedOff = true
    else if (surfaces.length === 0 || surfaces.some(s => s !== 'terminal')) void $.ui.open({ id: PANE, title: 'Agent Dimensions', columns: 200 })
    void readJournal($)
    void pruneReports($)

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    villagers.clear()
    workflowAgents.clear()
    sought.clear()
    villagers.set(MAIN, { id: MAIN, label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: Date.now() })
    await publish($, true).catch(() => undefined)
    return next(e)
  })

  // A subagent leaves home; it heads to the town hall until its first tool call. Its task's description comes from
  // the Agent tool call that started it (noted in tool.call below).
  on('classic.SubagentStart', async ($, e, next) => {
    if (workflowAgents.has(e.agent_id)) return next(e) // placed already, with its workflow label
    const at = briefs.findIndex(b => b.type === e.agent_type)
    const brief = at >= 0 ? briefs.splice(at, 1)[0] : undefined
    if (brief === undefined) void placeWorkflowAgent($, e.agent_id) // a workflow's agent gets its label from its .meta.json
    setPlace(e.agent_id, 'hall', brief?.description || e.agent_type, e.agent_type)
    void publish($)
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    const id = e.agentId ?? MAIN
    if (waiting.delete(id) && waiting.size === 0) void answered($)
    if (id === MAIN) turnAt = Date.now()
    const v = villagers.get(id)
    if (v !== undefined && v.place === 'home') setPlace(id, 'hall')
    void publish($)
    return next(e)
  })

  // Each tool call sends the agent to the matching building.
  on('tool.call', async ($, e, next) => {
    const id = e.agentId ?? MAIN
    if (workflowAgents.has(id)) workflowAgents.set(id, Date.now())
    else if (id !== MAIN && !villagers.has(id)) void placeWorkflowAgent($, id)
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
    // The to-do list is the quest log (TodoWrite, where the session still has it; the Task tools are noted below).
    if (String(e.tool) === 'TodoWrite' && id === MAIN) {
      const todos = ((e as unknown as { todos?: { content?: string; status?: string }[] }).todos ?? [])
      setQuests($, todos.map(t => ({ text: String(t.content ?? ''), status: questStatus(t.status) })))
    }
    // A question waits for the person until it is answered; so does a permission prompt (classic.Notification).
    if (ASKS.has(String(e.tool))) {
      if (!waiting.has(id)) {
        void sound($, 'alert')
        void notify($, 'needs', `${mine()} needs you`, `${asker(id)} has a question.`)
      }
      waiting.add(id)
      void publish($)
    }
    // The task a new helper is given, for its label when it starts (classic.SubagentStart).
    if (String(e.tool) === 'Agent' || String(e.tool) === 'Task') {
      const { description, subagent_type } = e as unknown as { description?: string; subagent_type?: string }
      briefs = [...briefs, { type: String(subagent_type || 'general-purpose'), description: String(description ?? '') }].slice(-20)
    }
    return next(e)
  })

  // What a tool call came to, once it has: published pages, the journal, the quest log and boss fights.
  on('classic.PostToolUse', async ($, e, next) => {
    afterTool($, e.agent_id ?? MAIN, e.tool_name, e.tool_input, e.tool_response)
    return next(e)
  })

  on('classic.PostToolUseFailure', async ($, e, next) => {
    afterTool($, e.agent_id ?? MAIN, e.tool_name, e.tool_input, undefined, e.error, e.is_interrupt === true)
    return next(e)
  })

  // A compaction heals. One made in good time (the potion or /compact, not the automatic one) earns a badge.
  on('classic.PostCompact', async ($, e, next) => {
    if ((e as { agent_id?: string }).agent_id === undefined) {
      const before = sessionHp(me?.stats)
      if (e.trigger !== 'auto' && before !== undefined && before <= POTION_HP) void award($, 'alchemist')
      says.set(MAIN, { text: 'Ahh, much better!', at: Date.now(), big: true })
      void publish($)
    }
    return next(e)
  })

  // The engine measured the session (after each turn, and when a limit moves): the card's bars follow at once.
  on('session.measure', async ($, e, next) => {
    void publish($).then(() => {
      const hp = sessionHp(me?.stats)
      if (hp === undefined) return
      if (hp > POTION_HP) saidLow = false
      if (hp >= LOW_HP || saidLow) return
      saidLow = true
      void notify($, 'health', `${mine()} is at ${hp}% health`, 'Time for a potion: /compact.')
    })
    return next(e)
  })

  // A permission prompt is showing: told by its notification, so the mod never sits in the permission decision.
  on('classic.Notification', async ($, e, next) => {
    if (e.notification_type !== 'permission_prompt') return next(e)
    if (!waiting.has(e.agent_id ?? MAIN)) {
      void sound($, 'alert')
      void notify($, 'needs', `${mine()} needs you`, `${asker(e.agent_id ?? MAIN)} asks for permission.`)
    }
    waiting.add(e.agent_id ?? MAIN)
    void publish($)
    return next(e)
  })

  // Main goes home to rest; a finished subagent walks home and leaves.
  on('turn.complete', async ($, e, next) => {
    // A turn that ends is waiting on no one (a question refused or a call stopped may raise no PostToolUse).
    if (waiting.delete(e.agentId ?? MAIN) && waiting.size === 0) void answered($)
    if (e.agentId === undefined) {
      mainModel = (e as { usage?: { model?: string } }).usage?.model ?? mainModel
      setPlace(MAIN, 'home')
      says.set(MAIN, { text: 'Done! Over to you', at: Date.now(), big: true })
      void sound($, 'done')
      const took = turnAt === undefined ? 0 : Date.now() - turnAt
      turnAt = undefined
      if (took >= LONG_TURN_MS && !e.isAborted) void notify($, 'done', `${mine()} is done`, `It worked for ${Math.round(took / 60_000)} minutes. Over to you.`)
      journalAt = 0
      void readJournal($)
      xpAt = 0 // its reply is the newest: the count that follows refills Focus
      if (new Date().getHours() < 5) void award($, 'owl')
    } else {
      // A finished helper leaves its report behind as loot on its main agent's card.
      const v = villagers.get(e.agentId) ?? departed.get(e.agentId)
      if (v !== undefined && !e.isAborted) {
        const cls = className(v.type)
        const text = reportText(String((e as { answer?: string }).answer ?? ''))
        const task = v.label && v.label !== v.type ? v.label : undefined
        loot = [{ icon: lootIcon(cls), name: cls, task, text, at: Date.now() }, ...loot].slice(0, 8)
        void sound($, 'loot')
      }
      villagers.delete(e.agentId)
      workflowAgents.delete(e.agentId)
      departed.delete(e.agentId)
      says.delete(e.agentId)
    }
    void publish($)
    return next(e)
  })

  on('command.run', { command: 'portal' }, async ($, e) => {
    const [word, name = '', more = ''] = String(e.args ?? '').trim().split(/\s+/)
    if (word === 'generate' || word === 'make') {
      // Making one is Claude's work, not a command's: the mod's skill does it.
      const said = String(e.args ?? '').trim().slice(word.length).trim()
      return { text: `To make a dimension from a description, ask Claude:\n  /agent-dimensions:make-dimension ${said || '<what it should look like>'}\nIt shows you the plan and asks before it starts. Or make one by hand: see dimensions/README.md in the mod.` }
    }
    if (word === 'key') {
      await $.store.set('key', name !== 'off')
      $.ui.invalidate('ui.render')
      return { text: `Key ${name !== 'off' ? 'shown' : 'hidden'}.` }
    }
    if (word === 'updates') {
      await $.store.set('updates', name !== 'off')
      await checkUpdate($).catch(() => undefined)
      $.ui.invalidate('ui.render')
      return { text: name !== 'off' ? `Update check on: once a day the mod asks agentdimensions.com for the latest version.${newRelease ? ` ${newRelease.version} is out: claude plugin update agent-dimensions` : ''}` : 'Update check off: the mod makes no network requests.' }
    }
    if (word === 'intro') {
      await $.store.set('intro', name !== 'off')
      return { text: `Portal ${name !== 'off' ? 'on' : 'off'}.` }
    }
    if (word === 'sound') {
      // Minimal: only what needs the person, an agent waiting on them or a turn done.
      const mode = name === 'on' ? 'all' : name
      if (mode !== 'all' && mode !== 'minimal' && mode !== 'off') return { text: 'Sound: /portal sound all|minimal|off' }
      await $.store.set('sound', mode)
      if (mode !== 'off') void sound($, 'done')
      $.ui.invalidate('ui.render')
      return { text: `Sound ${mode}.` }
    }
    if (word === 'notify') {
      const mode = NOTIFIES.find(m => m === (name === 'on' ? 'all' : name))
      if (!mode) return { text: `Notifications: /portal notify ${NOTIFIES.join('|')} (now ${notifyMode(await $.store.get('notify').catch(() => undefined))})` }
      await $.store.set('notify', mode)
      $.ui.invalidate('ui.render')
      return { text: `Notifications ${mode}.` }
    }
    if (word === 'cards') {
      // Full character-sheet cards, or basic ones: name, agents and chat only.
      if (name !== 'full' && name !== 'medium' && name !== 'basic') return { text: 'Cards: /portal cards full|medium|basic' }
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
    if (word === 'layout') {
      // What the desktop pane shows, and where: the terminal has no cards to place. Kept for panes of the shape
      // the pane has now, so a portrait screen and a landscape one each keep their own.
      if (!LAYOUTS.includes(name as LayoutMode)) return { text: `Layout: /portal layout ${LAYOUTS.join('|')}` }
      await $.store.set(paneWide ? 'layoutWide' : 'layout', name)
      $.ui.invalidate('ui.render')
      return { text: `Layout ${name}, for ${paneWide ? 'wide' : 'tall'} panes.` }
    }
    if (word === 'menu') {
      await $.store.set('menu', name !== 'off' && 'settings')
      $.ui.invalidate('ui.render')
      return { text: `Settings ${name !== 'off' ? 'unfolded' : 'folded'}.` }
    }
    if (word === 'window') return { text: await openWindow($, name, more) }
    if (word === 'dimensions' || word === 'help') {
      // Read again: a person making their own sees it, or why it is left out, without a restart.
      await loadDimensions(diskOf($), home, true)
      for (const d of dimensions()) if (d.mine) await loadArt(diskOf($), d)
      const here = themesHere().map(t => `  ${t.key.padEnd(9)} ${t.title}${'mine' in t && t.mine ? ' (yours)' : ''}`).join('\n')
      const left = problemLines()
      const list = `Dimensions (/portal <name>):\n${here}${left.length ? `\nLeft out:\n${left.join('\n')}` : ''}${home ? `\nYour own go in ${ownFolder(home)}` : ''}`
      if (word === 'dimensions') return { text: list }
      // @full
      return { text: `${list}\nAlso: /portal window (the map in a window of its own; /portal window off stops it; /portal window top on|off keeps it on top), /portal dimensions, /portal sound all|minimal|off, /portal notify all|minimal|off, /portal cards full|medium|basic, /portal chat auto|chatty|normal|quiet|off, /portal layout auto|side|stacked|map|agents, /portal key on|off, /portal intro on|off, /portal updates on|off, /portal menu on|off\n⚙ Settings under the pane's cards has the same switches; 🖼️ Published and ❓ Guide are tabs beside it.` }
      // @end
      // @lite: return { text: `${list}\nAlso: /portal window (the map as a page in your browser; /portal window off stops it), /portal dimensions, /portal sound all|minimal|off, /portal notify all|minimal|off, /portal cards full|medium|basic, /portal chat auto|chatty|normal|quiet|off, /portal layout auto|side|stacked|map|agents, /portal key on|off, /portal intro on|off, /portal updates on|off, /portal menu on|off\n⚙ Settings under the pane's cards has the same switches; 🖼️ Published and ❓ Guide are tabs beside it.\nThis is the Anthropic directory's build, which starts no browser or shell: the full mod, with its own window and the sounds on Windows, is at ${FULL_URL}` }
    }
    if (word) {
      await loadDimensions(diskOf($), home, true)
      // A surface's own dimensions only: the pixel towns are the terminal's alone.
      const mine = themesHere().find(t => t.key === word.toLowerCase())
      if (!mine) return { text: `No dimension called ${word}. Dimensions: ${themesHere().map(t => t.key).join(', ')}` }
      await setTheme($, mine.key)
      return { text: `Stepped through to ${mine.title}.` }
    }
    lastMap = undefined // opening it plays its title screen
    await $.ui.open({ id: PANE, title: 'Agent Dimensions', columns: 200 })
    $.ui.invalidate('ui.render')
    return { text: 'Agent Dimensions opened.' }
  })

  // Only this mod's own pane (the engine scopes a Pane to the plugin that opened it): never another's, nor AskUserQuestion.
  on('ui.render', { component: 'Pane' }, async ($, e) => {
    const order = ++begun
    const { Box, Text, Link, Button, Select, Markdown } = $.ui.resolve(e)
    const list = refused.houses ?? (await read($, houses))
    await loadDimensions(diskOf($), home)
    inTerminal = e.surface === 'terminal'
    const themeName = await themeNow($)
    const cfg = await readSettings($)
    // A pixel town (the terminal's alone), else one of the maps: drawn as a map, or in a terminal as its board of panels.
    const th = inTerminal ? THEMES[themeName] : undefined
    const rts = th ? undefined : dimensionOf(themeName)
    if (rts && !inTerminal) await loadArt(diskOf($), rts)
    if (th) theme = th
    board = inTerminal && !th
    const hasCards = !inTerminal
    paneWide = (e.props.bodyColumns ?? 0) * COL_PX > (e.props.scroll?.bodyRows ?? 0) * ROW_PX
    const mode = paneWide ? cfg.layoutWide : cfg.layout
    // The menu: under the cards, so opening a tab moves nothing above it. Published artifacts are one of its tabs.
    const menu = menuBar({
      ui: { Box, Text, Button, Select, Markdown, Link }, cfg, hasCards, wide: paneWide,
      published: published(list),
      links: LINKS && !inTerminal,
      theme: rts?.key ?? themeName,
      themes: themesHere(),
      setTheme: name => setTheme($, name),
      chime: () => void sound($, 'done'),
      pin: onWindows && win?.shown ? keep => pinWindow($, keep) : undefined,
      redraw: () => $.ui.invalidate('ui.render'),
      save: (key, value) => $.store.set(key, value),
      update: newRelease,
    })
    // The scene takes the rest of the body: every column, every row under the title line and over the menu's line.
    // An open tab scrolls below; it never shrinks the map.
    lastCols = Math.max(50, Math.min(512, e.props.bodyColumns ?? 60))
    lastBodyRows = Math.min(256, (e.props.scroll?.bodyRows ?? 0) - 2)
    const footer = (
      <Box key="menu" flexDirection="column" marginTop={1}>
        {menu.line}
        {menu.rows}
      </Box>
    )
    const crew = list.flatMap(house => house.villagers)
    const busy = crew.filter(v => v.mode !== 'idle').length

    let scene = null
    if (rts && e.surface !== 'terminal') {
      const ui = $.ui.resolve(e)
      const { Svg } = ui
      const now = Date.now()
      const vmap = rts.map
      // Redrawn at the pane's width whenever it changes, so the scene follows the pane.
      const cols = e.props.bodyColumns ?? 120
      // The rows over the menu's line: the map's own banner names the theme, so the pane has no title line over it.
      const bodyRows = (e.props.scroll?.bodyRows ?? 0) - 2
      const { sprite } = rts

      // The session cards: pane elements, each a picture with its actions under it (see cards.tsx). Each says how many rows it takes.
      const ownId = me?.id ?? (await $.session.id().catch(() => undefined))
      const built = mode === 'map' ? [] : await Promise.all(list.map(house => partyCard(cardActs($), { ui, rts, sprite, size: cfg.cards, flash: deckFlash && now - deckFlash.at < FLASH_MS ? deckFlash.id : undefined, ownId, now, svgMax: SVG_MAX }, house)))

      // The map and the cards share the pane (see layout.ts), where the person's layout puts them. Left to the pane:
      // a tall one has the map as wide as it is with the cards under it, a wide one whatever shows the biggest map
      // with cards in sight. The map alone fits the pane; the cards alone need no map.
      const lay = paneLayout({ cols, rows: bodyRows, cards: built.map(b => b.rows), rest: built.map(b => b.rest), cardCols: CARD, ratio: MAP_W / MAP_H, top: deckTop, pick: mode === 'side' ? 'side' : mode === 'stacked' || (mode === 'auto' && !paneWide) ? 'under' : undefined })
      const cardsOnly = mode === 'agents'
      const side = lay.mode === 'side' && !cardsOnly
      deckTop = lay.above
      const mapW = lay.mapW
      const draw = (w: number, lite = false, scenery: string | undefined = vmap) => rtsOverlay(rts, sprite, list, w, { now, map: scenery, key: cfg.key, lite, chat: cfg.chat, cards: false, portals: cfg.intro })
      let drawn = draw(mapW)
      // Past the pane's limit the picture would not show at all: draw the crowd lighter, then without scenery.
      if (drawn.svg.length > SVG_MAX) drawn = draw(mapW, true)
      if (drawn.svg.length > SVG_MAX) drawn = draw(mapW, true, undefined)
      const { svg, width, height } = drawn
      const alt = `${rts.title}: ${crew.length} agents, ${busy} busy`
      const stale = order < newest
      const time = Date.now() // the draw itself began a while ago
      newest = Math.max(newest, order)
      if (portal && time >= portal.until) portal = undefined
      if (!cardsOnly && !stale && cfg.intro && lastMap?.key !== rts.key) {
        const ms = lastMap ? PORTAL_MS : INTRO_MS
        portal = { from: lastMap?.svg, start: time, until: time + ms + 500 }
        if (lastMap) $.clock.after(HIDDEN_MS, () => $.ui.invalidate('ui.render'))
        $.clock.after(ms + 600, () => $.ui.invalidate('ui.render'))
      }
      const shownMap = stale && lastMap ? lastMap.svg : portal?.from !== undefined && time - portal.start < HIDDEN_MS ? portal.from : svg
      if (!cardsOnly && !stale) lastMap = { key: rts.key, svg: shownMap }
      const over = portal && portalSvg(stale ? dimensions().find(t => t.key === lastMap?.key) ?? rts : rts, width, height, portal.from !== undefined, time - portal.start)
      const picture = cardsOnly ? null : (
        <Box key="world" width={Math.ceil(width / COL_PX)} flexShrink={0}>
          <Svg source={shownMap} width={width} height={height} alt={alt} />
          {over && (
            <Box key="portal" position="absolute" top={0} left={0} width={Math.ceil(width / COL_PX)} flexShrink={0}>
              <Svg source={over} width={width} height={height} alt={`A portal opens on ${rts.title}`} />
            </Box>
          )}
        </Box>
      )
      // Nothing in a pane scrolls by itself, so cards that do not fit beside the map are paged, a pane's height at a time.
      // Its bar says which are showing, turns the page, and has an index of every session to jump to.
      const shown = [...lay.columns.flat(), ...lay.beneath]
      const go = (top: number, flash?: string) => () => {
        deckTop = Math.max(0, top)
        deckFlash = flash === undefined ? undefined : { id: flash, at: Date.now() }
        $.ui.invalidate('ui.render')
      }
      const turn = [
        ...(lay.above > 0 ? [{ id: 'up', label: '▲ Prev', run: go(lay.prev) }] : []),
        ...(lay.below > 0 ? [{ id: 'down', label: '▼ Next', run: go(lay.above + shown.length) }] : []),
      ]
      const mark = (house: House) => (house.villagers.some(v => v.waiting) ? '❗' : house.villagers.some(v => v.mode !== 'idle') ? '⚡' : '💤')
      const bar = lay.paged && (
        <Box key="deckbar" flexDirection="row" flexWrap="wrap" columnGap={2} alignItems="center">
          <Text>
            <Text bold color="#c9a85a">Sessions </Text>
            <Text bold>{`${Math.min(...shown) + 1}–${Math.max(...shown) + 1}`}</Text>
            <Text dimColor>{` of ${list.length}`}</Text>
          </Text>
          {actionRow(ui, 'deck', turn)}
          <Select
            key="deck:goto"
            label="Go to"
            options={list.map(house => ({ value: house.id, label: `${mark(house)} ${house.name}${house.stats?.xp ? ` · Lv ${levelOf(house.stats.xp)}` : ''}` }))}
            value={list[shown[0] ?? 0]?.id}
            onSelect={id => go(list.findIndex(house => house.id === id), id)()}
          />
        </Box>
      )
      // As wide as its columns of cards: beside one column the bar wraps, where it would run out of the pane.
      const deck = side ? (
        <Box key="cards" flexDirection="column" width={lay.columns.length * (CARD + 1) - 1}>
          {bar}
          <Box flexDirection="row" gap={1} alignItems="flex-start">
            {lay.columns.map((col, i) => (
              <Box key={`col${i}`} flexDirection="column" gap={1} width={CARD}>
                {col.map(k => built[k]!.el)}
              </Box>
            ))}
          </Box>
        </Box>
      ) : (
        <Box key="cards" flexDirection="row" flexWrap="wrap" gap={1} marginTop={cardsOnly ? 0 : 1} alignItems="flex-start">
          {built.map(b => b.el)}
        </Box>
      )
      scene = (
        <Box flexDirection="column">
          {side ? (
            <Box flexDirection="row" gap={1} alignItems="flex-start">
              <Box flexDirection="column">
                {picture}
                {lay.beneath.length > 0 && (
                  <Box key="beneath" flexDirection="row" gap={1} marginTop={1} alignItems="flex-start">
                    {lay.beneath.map(k => built[k]!.el)}
                  </Box>
                )}
              </Box>
              {deck}
            </Box>
          ) : (
            // A map narrower than the pane (one held to the pane's height) sits in its middle, not at its left with
            // a band beside it. With no cards, no row is kept for them under it.
            [mapW < Math.round(cols * COL_PX) ? <Box key="map" flexDirection="row" justifyContent="center">{picture}</Box> : picture, built.length > 0 && deck]
          )}
          {footer}
        </Box>
      )
      mounted = undefined
    } else if (rts) {
      // A map theme in the terminal is its board of panels.
      const lines = drawBoard(rts, lastCols, lastBodyRows, list, Math.floor(frame / BOARD_EVERY))
      scene = [
        ...lines.map((l, i) => (
          <Text key={String(i)} wrap="truncate-end">
            {l.length === 0 ? ' ' : l.map((sg, j) => <Text key={String(j)} color={sg.c} bold={sg.b} dimColor={sg.d}>{sg.t}</Text>)}
          </Text>
        )),
        footer,
      ]
      mounted = undefined
    } else if (th && e.surface === 'terminal') {
      const { Raster } = $.ui.resolve(e)
      const c = th.draw(currentLayout(list), walkers, frame)
      scene = [<Raster key="scene" columns={c.cols} rows={c.rows} cells={encode(c)} />, footer]
      mounted = { cols: c.cols, rows: c.rows }
    }

    return (
      <Box flexDirection="column">
        {(inTerminal || !rts) && (
          <Text bold>
            {rts ? `⚔️ ${rts.title}` : th?.title}{' '}
            <Text dimColor>
              {list.length} {rts ? 'sessions' : th?.homes} · {crew.length} agents · {busy} busy
            </Text>
          </Text>
        )}
        {scene}
      </Box>
    )
  })
}
