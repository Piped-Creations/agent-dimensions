// @full (the directory's copy opens no window itself: see tools/build-directory.mjs)
import type { EngineInterface } from 'claude-code'
// @end

import type { House, Mode, Place, Stats, Villager } from '../types'
import type { RtsTheme } from './rts-themes'

// The window: the map in a browser window of its own, opened by `/portal window` (see viewer/). It only shows. The mod
// writes what it shows to files in ~/.claude/village, and the page reads them again every couple of seconds: nothing
// comes back, and there is no server and no port.

/** The state the page reads, and the list of dimensions: beside the reports, in the folder `scan` already lists. */
export const WINDOW_STATE = 'window-state.js'
export const WINDOW_DIMS = 'window-dims.js'
/** The page's own files, copied from the mod's viewer/ folder. The last one carries the build id: copied last. */
export const PAGE_FILES = ['index.html', 'viewer.js', 'engine.js']
/** A dimension's art, in the viewer folder. */
export const dimFile = (key: string) => `dim-${key}.js`

/** The writer writes when something changed, or this long after its last write; another session takes over a file older than TAKEOVER_MS. */
export const BEAT_MS = 10_000
export const TAKEOVER_MS = 15_000

/** A build's id, from the first line of engine.js: when it was built, and a hash of the page's files. Later builds sort after earlier ones. */
export const buildOf = (head: string) => /build:(\d{14}-[0-9a-f]{8})/.exec(head.slice(0, 300))?.[1]

// ---------------------------------------------------------------------------
// What the page is given: named fields only, each made to be what it should be. A report is a file anyone can
// write, and a page draws markup where the pane draws a picture.
// ---------------------------------------------------------------------------
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, max) : undefined)
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : [])
const rec = (v: unknown): Record<string, unknown> | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)
const MODES: Mode[] = ['idle', 'work', 'research']
const PLACES: Place[] = ['library', 'workshop', 'forge', 'post', 'hall', 'home']
/** The only links a page shows: artifacts, as the mod itself notes them. */
export const ARTIFACT_LINK = /^https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+$/

function villager(v: unknown): Villager | undefined {
  const a = rec(v)
  const id = str(a?.id, 80)
  if (!a || !id) return undefined
  const say = rec(a.say)
  const text = str(say?.text, 160)
  return {
    id,
    label: str(a.label, 80) ?? '',
    type: str(a.type, 40) ?? '',
    mode: MODES.find(m => m === a.mode) ?? 'idle',
    place: PLACES.find(p => p === a.place) ?? (a.mode === 'idle' || !MODES.includes(a.mode as Mode) ? 'home' : 'hall'),
    since: num(a.since) ?? 0,
    waiting: a.waiting === true || undefined,
    model: str(a.model, 60),
    ctx: num(a.ctx),
    say: text ? { text, at: num(say?.at) ?? 0, big: say?.big === true } : undefined,
  }
}

function stats(v: unknown): Stats | undefined {
  const s = rec(v)
  if (!s) return undefined
  const f = rec(s.focus)
  const focus = f && num(f.hit) !== undefined && num(f.at) !== undefined && num(f.ttl) !== undefined ? { hit: num(f.hit)!, at: num(f.at)!, ttl: num(f.ttl)! } : undefined
  return {
    model: str(s.model, 60), ctxUsed: num(s.ctxUsed), ctxTokens: num(s.ctxTokens), ctxWindow: num(s.ctxWindow), ctxLimit: num(s.ctxLimit),
    fiveHour: num(s.fiveHour), week: num(s.week), fiveHourResets: str(s.fiveHourResets, 40), weekResets: str(s.weekResets, 40),
    usd: num(s.usd), xp: num(s.xp), levelUpAt: num(s.levelUpAt), focus,
  }
}

function house(v: unknown): House | undefined {
  const raw = rec(v)
  const id = str(raw?.id, 80)
  if (!raw || !id) return undefined
  const crew = list(raw.villagers, 40).map(villager).filter(a => a !== undefined)
  const boss = rec(raw.boss)
  const j = rec(raw.journal)
  const last = rec(j?.last)
  const badge = rec(raw.newBadge)
  return {
    id,
    name: str(raw.name, 60) || id.slice(0, 8),
    cwd: str(raw.cwd, 260) ?? '',
    updated: 0,
    ended: false,
    villagers: crew,
    unmanaged: raw.unmanaged === true || undefined,
    artifacts: list(raw.artifacts, 12).map(rec).flatMap(a => {
      const url = str(a?.url, 200)
      return a && url && ARTIFACT_LINK.test(url) ? [{ title: str(a.title, 80) || 'Artifact', url, at: num(a.at) ?? 0, by: str(a.by, 80) ?? '' }] : []
    }),
    stats: stats(raw.stats),
    loot: list(raw.loot, 8).map(rec).flatMap(l => (l ? [{ icon: str(l.icon, 8) ?? '', name: str(l.name, 40) ?? '', text: str(l.text, 600) ?? '', at: num(l.at) ?? 0, task: str(l.task, 200) }] : [])),
    boss: boss && num(boss.fails) !== undefined ? { cmd: str(boss.cmd, 200) ?? '', fails: num(boss.fails)!, since: num(boss.since) ?? 0 } : undefined,
    quests: list(raw.quests, 12).map(rec).flatMap(q => (q ? [{ id: str(q.id, 40), text: str(q.text, 200) ?? '', status: q.status === 'completed' || q.status === 'in_progress' ? q.status : 'pending' as const }] : [])),
    journal: j && str(j.branch, 100) !== undefined ? {
      root: str(j.root, 260) ?? '', branch: str(j.branch, 100)!, worktree: str(j.worktree, 100), changed: num(j.changed) ?? 0, conflicts: num(j.conflicts), ahead: num(j.ahead), behind: num(j.behind),
      last: last ? { text: str(last.text, 200) ?? '', at: num(last.at) ?? 0 } : undefined,
    } : undefined,
    badges: list(raw.badges, 20).flatMap(b => str(b, 40) ?? []),
    newBadge: badge && str(badge.id, 40) ? { id: str(badge.id, 40)!, at: num(badge.at) ?? 0 } : undefined,
  }
}

/**
 * The sessions the window shows, each made safe to draw: those awake and at work in the last `activeMs`. Every session
 * is held to that alike (the pane spares the one that looks), so whichever session writes, the window shows the same.
 */
export function windowHouses(all: readonly unknown[], now: number, staleMs: number, activeMs: number): House[] {
  return all
    .filter(v => {
      const raw = rec(v)
      return raw !== undefined && raw.ended !== true && now - (num(raw.updated) ?? 0) <= staleMs && now - (num(raw.active) ?? 0) < activeMs
    })
    .map(house)
    .filter(house => house !== undefined)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .slice(0, 60)
}

export type WindowState = {
  build: string
  /** The session that wrote it. */
  by: string
  at: number
  /** The dimension Claude Code's pane is on: the page follows it until the person picks one there. */
  dim: string
  /** When the dimensions' art was last written. */
  artAt: number
  /** `top`: whether the window is kept on top of others; there on Windows alone, where the page offers to change it. */
  cfg: { chat: string; key: boolean; top?: boolean }
  /** `/portal window off`: nothing more is coming. */
  off?: boolean
  /** From `windowHouses`. */
  houses: House[]
}

/** A file's content: one call the page defines, with data only. */
const call = (name: string, ...args: unknown[]) => `${name}(${args.map(a => JSON.stringify(a).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')).join(',')});\n`

export const stateJs = (state: WindowState) => call('ADState', state)

/** Every dimension's name, areas and colors: what the page's own menu lists. */
export const dimsJs = (dims: readonly RtsTheme[]) => call('ADDims', dims.map(d => ({ key: d.key, title: d.title, plain: d.plain === true, zones: d.zones, portal: d.portal, boss: { icon: d.boss.icon, name: d.boss.name }, mine: d.mine === true })))

/** A dimension's drawings, as the mod's checks passed them (see dimensions.ts). */
export const dimJs = (d: RtsTheme) => call('ADDim', d.key, { map: d.map ?? '', sprite: d.sprite, boss: d.boss.art })

// ---------------------------------------------------------------------------
// Who writes. Every session with the mod could; one does, and keeps at it, so the map does not change with the writer.
// ---------------------------------------------------------------------------
export type Writer = { mine: boolean; wroteAt: number; sig: string }

/**
 * Whether this session writes the state now. `file` is the state file as the folder lists it; `sig` is what would be
 * written. The writer writes on a change or every BEAT_MS, and steps down when another session wrote after it; any
 * session takes over a file that is missing or TAKEOVER_MS old.
 */
export function writerStep(w: Writer, file: { mtimeMs: number } | undefined, now: number, sig: string): { mine: boolean; write: boolean } {
  if (!w.mine) {
    const free = file === undefined || now - file.mtimeMs > TAKEOVER_MS
    return { mine: free, write: free }
  }
  if (file !== undefined && file.mtimeMs > w.wroteAt + 1000) return { mine: false, write: false }
  return { mine: true, write: file === undefined || sig !== w.sig || now - w.wroteAt >= BEAT_MS }
}

// ---------------------------------------------------------------------------
// Opening it.
// ---------------------------------------------------------------------------
// @full
/** A local file as a URL: every part encoded, so a space, a quote or a letter with an accent in a folder's name holds. */
export function fileUrl(path: string) {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean)
  return `file:///${parts.map((p, i) => (i === 0 && /^[A-Za-z]:$/.test(p) ? p : encodeURIComponent(p).replace(/'/g, '%27'))).join('/')}`
}
// @end

/** A way to open the page: a browser's app window (no tabs, no address bar), or the person's own browser. */
export type How = 'edge' | 'chrome' | 'browser' | 'mac-chrome' | 'mac-edge' | 'mac-browser' | 'linux-app' | 'linux-browser'
export type Launch = { tries: { how: How; clean: boolean }[] } | { why: string }
export type Where = {
  platform?: string
  isHosted?: boolean
  isWorkspaceRemote?: boolean
  /** SSH_CONNECTION or SSH_TTY, DISPLAY, WAYLAND_DISPLAY. */
  ssh?: string
  display?: string
}

/**
 * The ways to open the page in a window, to try in order: a browser's app window first, the person's own browser last
 * (`clean` false). Or why there is no window to open here.
 */
export function launchPlan(at: Where): Launch {
  if (at.isHosted || at.isWorkspaceRemote) return { why: 'this session does not run on your computer' }
  if (at.ssh) return { why: 'this session runs over SSH' }
  if (at.platform === 'windows') return { tries: [{ how: 'edge', clean: true }, { how: 'chrome', clean: true }, { how: 'browser', clean: false }] }
  if (at.platform === 'macos') return { tries: [{ how: 'mac-chrome', clean: true }, { how: 'mac-edge', clean: true }, { how: 'mac-browser', clean: false }] }
  if (at.platform === 'wsl') return { why: 'there is no window from WSL yet' }
  if (at.platform === 'linux') {
    if (!at.display) return { why: 'there is no screen here (a container or a server)' }
    return { tries: [{ how: 'linux-app', clean: true }, { how: 'linux-browser', clean: false }] }
  }
  return { why: 'this system is not one it knows how to open a window on' }
}

// @full
/**
 * Starts a browser on the page at `file`, one way. Each command is fixed text: the page comes in as AD_URL (its
 * file:/// address) or AD_FILE (its path). Each starts the browser and ends at once: a browser run directly would be
 * stopped with the command.
 */
export function launch($: EngineInterface, how: How, file: string) {
  const init = { env: { AD_URL: fileUrl(file), AD_FILE: file }, timeoutMs: 15_000 }
  switch (how) {
    case 'edge': return $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', 'Start-Process msedge -ArgumentList ("--app=" + $env:AD_URL)'], init)
    case 'chrome': return $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', 'Start-Process chrome -ArgumentList ("--app=" + $env:AD_URL)'], init)
    case 'browser': return $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', 'Invoke-Item -LiteralPath $env:AD_FILE'], init)
    case 'mac-chrome': return $.process.run(['sh', '-c', 'open -na "Google Chrome" --args "--app=$AD_URL"'], init)
    case 'mac-edge': return $.process.run(['sh', '-c', 'open -na "Microsoft Edge" --args "--app=$AD_URL"'], init)
    case 'mac-browser': return $.process.run(['sh', '-c', 'open "$AD_FILE"'], init)
    case 'linux-app': return $.process.run(['sh', '-c', 'if command -v google-chrome >/dev/null 2>&1; then nohup google-chrome "--app=$AD_URL" >/dev/null 2>&1 & exit 0; fi; if command -v google-chrome-stable >/dev/null 2>&1; then nohup google-chrome-stable "--app=$AD_URL" >/dev/null 2>&1 & exit 0; fi; if command -v chromium >/dev/null 2>&1; then nohup chromium "--app=$AD_URL" >/dev/null 2>&1 & exit 0; fi; if command -v chromium-browser >/dev/null 2>&1; then nohup chromium-browser "--app=$AD_URL" >/dev/null 2>&1 & exit 0; fi; if command -v microsoft-edge >/dev/null 2>&1; then nohup microsoft-edge "--app=$AD_URL" >/dev/null 2>&1 & exit 0; fi; exit 1'], init)
    case 'linux-browser': return $.process.run(['sh', '-c', 'command -v xdg-open >/dev/null 2>&1 || exit 1; nohup xdg-open "$AD_FILE" >/dev/null 2>&1 &'], init)
  }
}

/**
 * Windows: keeps the window on top of others (`on`), or lets it go behind them again. It looks for the window by its
 * title, "Agent Dimensions" with a count in front while agents wait, for up to `waitS` seconds (a window just started
 * takes a moment to appear), and ends with 1 when none was found. Once found it is set again for `holdS` seconds: a
 * browser still loading the page drops the setting. The command is fixed text: AD_PIN (-1 on top, -2 not) and the
 * half-second counts AD_WAIT and AD_HOLD come in from the environment.
 */
export function pin($: EngineInterface, on: boolean, waitS: number, holdS: number) {
  return $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', `Add-Type -Name W -Namespace AgentDimensions -MemberDefinition '
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr w, IntPtr a, int x, int y, int cx, int cy, uint f);
public delegate bool EW(IntPtr w, IntPtr p);
[DllImport("user32.dll")] public static extern bool EnumWindows(EW f, IntPtr p);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr w, System.Text.StringBuilder s, int n);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr w);'
$global:n = 0
$global:to = [IntPtr][int]$env:AD_PIN
$wait = [int]$env:AD_WAIT
$hold = [int]$env:AD_HOLD
$found = -1
for ($i = 0; $i -lt $wait + $hold; $i++) {
  [void][AgentDimensions.W]::EnumWindows({ param($w, $p)
    if ([AgentDimensions.W]::IsWindowVisible($w)) {
      $s = New-Object System.Text.StringBuilder 256
      [void][AgentDimensions.W]::GetWindowText($w, $s, 256)
      if ($s.ToString() -match '^(\\(\\d+\\) )?Agent Dimensions( \\[(top|free)\\])?$') { [void][AgentDimensions.W]::SetWindowPos($w, $global:to, 0, 0, 0, 0, 0x13); $global:n++ }
    }
    $true }, [IntPtr]::Zero)
  if ($global:n -gt 0 -and $found -lt 0) { $found = $i }
  if ($found -ge 0 -and $i - $found -ge $hold) { break }
  if ($found -lt 0 -and $i -ge $wait) { break }
  Start-Sleep -Milliseconds 500
}
if ($global:n -eq 0) { exit 1 }`], { env: { AD_PIN: on ? '-1' : '-2', AD_WAIT: String(waitS * 2), AD_HOLD: String(holdS * 2) }, timeoutMs: (waitS + holdS + 15) * 1000 })
}

/**
 * Windows: one PowerShell for as long as the window is open, which reads the window's title each second. The page asks
 * for a change by its title alone, "Agent Dimensions [top]" or "[free]", until the state it reads says it was made:
 * this sets the window so and writes "top" or "free". The window's search is compiled code, so a second costs next to
 * nothing. It ends once no window has been seen for 30 seconds; the module unloading or the loop ending kills it too.
 */
export function watchTitle($: EngineInterface) {
  return $.process.spawn({ argv: ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', `Add-Type -Name T -Namespace AgentDimensions -UsingNamespace System.Text,System.Text.RegularExpressions -MemberDefinition '
[DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr w, IntPtr a, int x, int y, int cx, int cy, uint f);
delegate bool EW(IntPtr w, IntPtr p);
[DllImport("user32.dll")] static extern bool EnumWindows(EW f, IntPtr p);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder s, int n);
[DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
public static string Tick() {
  string hit = null;
  EnumWindows(delegate(IntPtr w, IntPtr p) {
    if (!IsWindowVisible(w)) return true;
    StringBuilder s = new StringBuilder(256);
    GetWindowText(w, s, 256);
    Match m = Regex.Match(s.ToString(), @"^(\\(\\d+\\) )?Agent Dimensions( \\[(top|free)\\])?$");
    if (!m.Success) return true;
    string want = m.Groups[3].Value;
    if (want == "top") SetWindowPos(w, new IntPtr(-1), 0, 0, 0, 0, 0x13);
    if (want == "free") SetWindowPos(w, new IntPtr(-2), 0, 0, 0, 0, 0x13);
    hit = want;
    return true;
  }, IntPtr.Zero);
  return hit;
}'
$miss = 0
while ($miss -lt 30) {
  $hit = [AgentDimensions.T]::Tick()
  if ($null -eq $hit) { $miss++ } else { $miss = 0; if ($hit) { [Console]::Out.WriteLine($hit); [Console]::Out.Flush() } }
  Start-Sleep -Milliseconds 1000
}`] })
}
// @end
