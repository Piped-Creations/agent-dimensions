import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { House, Mode, Place, Villager } from '../types'
import { PLACE_NAME, accentOf, drawTown, encode, layout, placeOfVillager, stepWalkers, syncWalkers } from './town'
import type { Canvas, Layout, Walker } from './town'
import { BEACH_NAMES, drawBeach } from './beach'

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

const STALE_MS = 3 * 60_000 // a mod session with no heartbeat this long has gone away
const GONE_MS = 30 * 60_000 // hide closed sessions quiet for longer than this
const BUSY_MS = 30_000 // a transcript-only session written to this recently is busy
const PANE = 'agent-realm'
const MAIN = 'main'
const TICK_MS = 200

const houses = atom({ plugin: 'agent-realm', key: 'houses' } as const, [], { shape: 'houses-3' })
const tickRef = { plugin: 'agent-realm', key: 'tick' } as const
const themeRef = { plugin: 'agent-realm', key: 'theme' } as const

// Themes share the map and walkers; each draws them its own way.
type Theme = {
  title: string
  homes: string
  names: Record<Place, string>
  draw: (lay: Layout, walkers: ReadonlyMap<string, Walker>, tick: number) => Canvas
}
const THEMES: Record<string, Theme> = {
  beach: { title: '🦀 Crab Beach', homes: 'shells', names: BEACH_NAMES, draw: drawBeach },
  town: { title: '🏡 Cozy Town', homes: 'houses', names: PLACE_NAME, draw: drawTown },
}
const DEFAULT_THEME = 'beach'
const BEACH = THEMES.beach!

// ===========================================================================
// This session's own report, and every other session's.
// ===========================================================================
// The town's walkers live here, stepped by the clock, drawn by the pane.
const walkers = new Map<string, Walker>()
let lastHouses: House[] = []
let lastCols = 60

let home = ''
let me: House | undefined
const villagers = new Map<string, Villager>()
// Sessions seen through their transcripts only, refreshed less often.
let lurkers: House[] = []
const cwdCache = new Map<string, string>()

function villageDir() {
  return `${home}/.claude/village`
}

function setPlace(id: string, place: Place, label?: string, type?: string) {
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
  me = { ...me, updated: Date.now(), ended, villagers: [...villagers.values()] }
  await $.fs.write(`${villageDir()}/${me.id}.json`, JSON.stringify(me))
}

/** Finds the terminal window this session runs in, so other sessions can bring it to the front. */
async function findWindow($: EngineInterface) {
  const script =
    '$p = Get-CimInstance Win32_Process -Filter "ProcessId=$PID"; ' +
    '$p = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)"; ' +
    'while ($p) { $g = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue; ' +
    'if ($g -and $g.MainWindowHandle -ne 0) { [int64]$g.MainWindowHandle; break }; ' +
    '$p = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" }'
  const r = await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', script], { timeoutMs: 15_000 })
  const hwnd = Number(r.stdout.trim().split(/\s+/).pop())
  if (me !== undefined && Number.isFinite(hwnd) && hwnd > 0) {
    me = { ...me, hwnd }
    await publish($)
  }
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
      found.push({ id, name: nameOf(cwd, id.slice(0, 8)), cwd, updated: isOpen ? now : f.mtimeMs, ended: !isOpen, villagers: crew, unmanaged: true })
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
  const found = [...byId.values()].sort((a, b) => Number(isAsleep(a)) - Number(isAsleep(b)) || a.name.localeCompare(b.name))
  lastHouses = found
  await update($, houses, () => found)
}

/** A click on a crew member: show that agent if it's ours, else bring its session's window forward. */
async function goTo($: EngineInterface, house: House, v: Villager) {
  if (me !== undefined && house.id === me.id) {
    const r = await $.ui.view(v.id === MAIN ? {} : { agentId: v.id })
    if (r.deny) $.ui.toast(`Can't open ${v.label}: ${r.deny}`)
    return
  }
  if (house.unmanaged) {
    $.ui.toast(`${house.name} isn't running the town mod yet. To reopen it: claude --resume ${house.id}`, { timeoutMs: 8000 })
    return
  }
  if (!isAsleep(house) && house.hwnd !== undefined) {
    const focus =
      "Add-Type -Name W -Namespace U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr h); " +
      "[DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h, int n); [DllImport(\"user32.dll\")] public static extern bool IsIconic(IntPtr h);'; " +
      `$h = [IntPtr]${house.hwnd}; if ([U.W]::IsIconic($h)) { [void][U.W]::ShowWindow($h, 9) }; [void][U.W]::SetForegroundWindow($h)`
    await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', focus], { timeoutMs: 10_000 })
    $.ui.toast(`Walking over to ${house.name}…`)
    return
  }
  if (isAsleep(house)) {
    const r = await $.process
      .run(['wt', '-w', '0', 'nt', '-d', house.cwd, 'claude', '--resume', house.id], { timeoutMs: 10_000 })
      .catch(() => undefined)
    $.ui.toast(r?.exitCode === 0 ? `Relaunching ${house.name}…` : `Couldn't relaunch. Run: claude --resume ${house.id}`, { timeoutMs: 8000 })
    return
  }
  $.ui.toast(`Can't find ${house.name}'s window`)
}


const isLit = (house: House) => !isAsleep(house)

/** One frame of the town: match walkers to agents, move them, redraw. */
async function tickTown($: EngineInterface, n: number) {
  const lay = layout(lastCols, lastHouses, isLit)
  syncWalkers(walkers, lastHouses, lay, isLit)
  stepWalkers(walkers, lay, n)
  await $.state.set(tickRef, n)
}

// Image-support probe: a small RGBA gradient, shifted by `phase`.
const PROBE_W = 32
const PROBE_H = 16
function probeSource(phase: number) {
  const px = new Uint8Array(PROBE_W * PROBE_H * 4)
  for (let y = 0; y < PROBE_H; y++)
    for (let x = 0; x < PROBE_W; x++) {
      const i = (y * PROBE_W + x) * 4
      px[i] = ((x * 8 + phase * 40) & 255)
      px[i + 1] = y * 16
      px[i + 2] = 200
      px[i + 3] = 255
    }
  return { rgba: toBase64(px), width: PROBE_W, height: PROBE_H }
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function toBase64(b: Uint8Array) {
  let s = ''
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0)
    s += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + (i + 1 < b.length ? B64[(n >> 6) & 63]! : '=') + (i + 2 < b.length ? B64[n & 63]! : '=')
  }
  return s
}
let probePhase = 0

function hex(n: number) {
  return `#${n.toString(16).padStart(6, '0')}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    home = ((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '').replace(/\\/g, '/')
    const id = await $.session.id()
    me = { id, name: nameOf(e.cwd, id.slice(0, 8)), cwd: e.cwd, updated: Date.now(), ended: false, villagers: [] }
    villagers.set(MAIN, { id: MAIN, label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: Date.now() })

    // Recover agents already running (after a hot reload).
    for (const a of await $.agent.list().catch(() => [])) {
      if (a.status === 'running') setPlace(a.id, 'hall', a.description || a.type, a.type)
    }

    const saved = await $.store.get('theme')
    if (typeof saved === 'string' && THEMES[saved]) await $.state.set(themeRef, saved)

    await $.command.register({ name: 'village', description: 'Open the agent town. `/village theme beach|town` switches the look' })

    let n = 0
    $.clock.every(TICK_MS, () => void tickTown($, ++n))
    $.clock.every(2000, () => void scan($))
    $.clock.every(10_000, () => void scanTranscripts($))
    $.clock.every(15_000, () => void publish($))
    await publish($)
    await scanTranscripts($)
    await scan($)
    if ((await $.env.get('OS')) === 'Windows_NT') void findWindow($).catch(() => undefined)
    void $.ui.open({ id: PANE, title: 'Agent Town' })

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
    return next(e)
  })

  // Main goes home to rest; a finished subagent walks home and leaves.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) setPlace(MAIN, 'home')
    else villagers.delete(e.agentId)
    void publish($)
    return next(e)
  })

  on('command.run', { command: 'village' }, async ($, e) => {
    const [word, name = ''] = String(e.args ?? '').trim().split(/\s+/)
    if (word === 'imgtest') {
      const r = await $.ui.blit({ requestId: PANE, key: 'imgprobe', source: probeSource(++probePhase) })
      return { text: r.deny ? `Images NOT supported here: ${r.deny}${r.fix ? ` (fix: ${r.fix})` : ''}` : 'Images supported: the probe swapped colors.' }
    }
    if (word === 'theme') {
      if (!THEMES[name]) return { text: `Themes: ${Object.keys(THEMES).join(', ')}` }
      await $.state.set(themeRef, name)
      await $.store.set('theme', name)
      return { text: `Switched to ${THEMES[name]!.title}.` }
    }
    await $.ui.open({ id: PANE, title: 'Agent Town' })
    return { text: 'Agent town opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, houses)
    const { value: tick = 0 } = await $.state.get(tickRef)
    const { value: themeName = DEFAULT_THEME } = await $.state.get(themeRef)
    const th = THEMES[themeName] ?? BEACH
    lastCols = Math.max(50, Math.min(110, (e.props.bodyColumns ?? 60) - 1))
    const crew = list.flatMap(house => house.villagers.map(v => ({ house, v })))
    const busy = crew.filter(x => x.v.mode !== 'idle').length

    let scene = null
    let probe = null
    if (e.surface === 'terminal') {
      const { Raster, Image } = $.ui.resolve(e)
      const c = th.draw(layout(lastCols, list, isLit), walkers, tick)
      scene = <Raster key="scene" columns={c.cols} rows={c.rows} cells={encode(c)} />
      probe = <Image key="imgprobe" source={probeSource(probePhase)} columns={16} rows={4} alt="[image probe: this terminal draws no images]" />
    }

    return (
      <Box flexDirection="column">
        <Text bold>
          {th.title}{' '}
          <Text dimColor>
            {list.length} {th.homes} · {crew.length} agents · {busy} busy
          </Text>
        </Text>
        {scene}
        {probe}
        <Text dimColor>Click a name (or press its number) to jump there:</Text>
        {crew.slice(0, 30).map(({ house, v }, i) => (
          <Button key={`go:${house.id}:${v.id}`} plain hotkey={i < 9 ? String(i + 1) : undefined} onPress={() => goTo($, house, v)}>
            <Text color={hex(accentOf(house.id))}>●</Text> {v.label}{' '}
            <Text dimColor>
              · {house.name} · {isAsleep(house) ? 'asleep' : `at the ${th.names[placeOfVillager(v)]}`}
            </Text>
          </Button>
        ))}
      </Box>
    )
  })
}
