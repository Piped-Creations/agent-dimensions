import { expect, test } from 'claude-code/testing'

import { isKey } from './dimension-check'
import { listed, served } from './dimension-fixture'
import { rtsOverlay } from './rts'
import { fixture } from './dimension-fixture'
import { BEAT_MS, buildOf, fileUrl, launchPlan, stateJs, TAKEOVER_MS, windowHouses, writerStep } from './window'
import type { WindowState } from './window'

const now = 1_800_000_000_000
const STALE = 180_000
const ACTIVE = 900_000
const report = (id: string, more: object = {}) => ({ id, name: id, cwd: `/work/${id}`, updated: now, ended: false, active: now, villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'work', place: 'forge', since: now - 5000 }], ...more })
const parsed = (js: string) => JSON.parse(js.replace(/^ADState\(/, '').replace(/\);\n$/, '')) as WindowState
const state = (houses: WindowState['houses']): WindowState => ({ build: 'b', by: 's', at: now, dim: 'neon', artAt: 0, cfg: { chat: 'auto', key: true }, houses })

test('the window is given named fields only, each made what it should be: markup in a report never reaches the page', () => {
  const bad = '<img src=x onerror=alert(1)>'
  const hostile = report('s1', {
    boss: { cmd: 'npm test', fails: bad, since: bad },
    stats: { usd: bad, xp: bad, ctxUsed: 40, model: 'opus' },
    villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: bad, place: bad, since: bad, waiting: 'yes', say: { text: 'Reading a.ts', at: bad, big: 1 } }],
    artifacts: [{ title: 'Plan', url: 'https://claude.ai/artifact/abc_1', at: now, by: 'main' }, { title: 'Bad', url: 'javascript:alert(1)', at: now, by: 'main' }, { title: 'Off', url: 'https://claude.ai.evil.example/artifact/x', at: now, by: 'main' }],
    extra: bad,
    journal: { root: '/work', branch: 'main', changed: bad },
  })
  const [h] = windowHouses([hostile], now, STALE, ACTIVE)
  expect(h!.boss).toBeUndefined() // a boss whose count is no number is no boss
  expect(h!.stats).toEqual({ ctxUsed: 40, model: 'opus' } as never)
  expect(h!.villagers[0]).toMatchObject({ mode: 'idle', place: 'home', since: 0, say: { text: 'Reading a.ts', at: 0, big: false } })
  expect(h!.villagers[0]!.waiting).toBeUndefined()
  expect(h!.artifacts!.map(a => a.url)).toEqual(['https://claude.ai/artifact/abc_1'])
  expect(h!.journal!.changed).toBe(0)
  expect('extra' in h!).toBe(false)
  // A report that is no report at all is left out; a name is text, and is kept as text.
  const odd = windowHouses(['x', null, { id: 5 }, report(`id${bad}`, { name: bad })], now, STALE, ACTIVE)
  expect(odd).toHaveLength(1)
  const js = stateJs(state(odd))
  expect(js).not.toContain('<')
  expect(parsed(js).houses[0]!.name).toBe(bad)
  // Drawn, the name is escaped, and so is the id each unit carries.
  const rts = fixture('neon')
  const { svg } = rtsOverlay(rts, rts.sprite, odd, 900, { names: true })
  expect(svg).not.toContain('<img')
  expect(svg).toContain('data-u="id&lt;img src=x onerror=alert(1)&gt;:main"')
  // A count that is no number is drawn as one, in the pane too.
  expect(rtsOverlay(rts, rts.sprite, [report('s2', { boss: { cmd: 'x', fails: bad, since: now } }) as never], 900).svg).not.toContain('<img')
})

test('whichever session writes, the window shows the same: idle sessions leave it for every writer alike', () => {
  const all = [report('busy'), report('idle', { active: now - ACTIVE - 1 }), report('ended', { ended: true }), report('gone', { updated: now - STALE - 1 })]
  const shown = windowHouses(all, now, STALE, ACTIVE)
  expect(shown.map(h => h.id)).toEqual(['busy'])
  expect(stateJs(state(windowHouses([...all].reverse(), now, STALE, ACTIVE)))).toBe(stateJs(state(shown)))
})

test('one session writes the window, and keeps at it: another takes over only a file left alone', () => {
  const idle = { mine: false, wroteAt: 0, sig: '' }
  expect(writerStep(idle, undefined, now, 'a')).toEqual({ mine: true, write: true })
  expect(writerStep(idle, { mtimeMs: now - 5000 }, now, 'a')).toEqual({ mine: false, write: false })
  expect(writerStep(idle, { mtimeMs: now - TAKEOVER_MS - 1 }, now, 'a')).toEqual({ mine: true, write: true })
  const mine = { mine: true, wroteAt: now - 4000, sig: 'a' }
  const file = { mtimeMs: now - 4000 }
  expect(writerStep(mine, file, now, 'a')).toEqual({ mine: true, write: false }) // nothing new
  expect(writerStep(mine, file, now, 'b')).toEqual({ mine: true, write: true }) // a change
  expect(writerStep({ ...mine, wroteAt: now - BEAT_MS }, { mtimeMs: now - BEAT_MS }, now, 'a')).toEqual({ mine: true, write: true }) // the heartbeat
  expect(writerStep(mine, { mtimeMs: now - 1000 }, now, 'b')).toEqual({ mine: false, write: false }) // another session wrote since
})

test('the window opens with a command for each system, and says why where there is no screen', () => {
  expect(fileUrl('C:\\Users\\Zoë O\'Hara\\.claude\\village\\viewer\\index.html')).toBe('file:///C:/Users/Zo%C3%AB%20O%27Hara/.claude/village/viewer/index.html')
  expect(fileUrl('/home/t/.claude/village/viewer/index.html')).toBe('file:///home/t/.claude/village/viewer/index.html')
  const win = launchPlan({ platform: 'windows' }, 'C:/Users/t t/.claude/village/viewer/index.html')
  const url = 'file:///C:/Users/t%20t/.claude/village/viewer/index.html'
  expect('tries' in win && win.tries.map(t => [t.argv.slice(0, 4).join(' '), t.argv[4], t.clean])).toEqual([
    ['powershell.exe -NoProfile -NonInteractive -Command', `Start-Process msedge -ArgumentList '--app=${url}'`, true],
    ['powershell.exe -NoProfile -NonInteractive -Command', `Start-Process chrome -ArgumentList '--app=${url}'`, true],
    ['powershell.exe -NoProfile -NonInteractive -Command', `Start-Process '${url}'`, false],
  ])
  const mac = launchPlan({ platform: 'macos' }, '/Users/t/.claude/village/viewer/index.html')
  expect('tries' in mac && mac.tries.map(t => t.argv)).toEqual([
    ['open', '-na', 'Google Chrome', '--args', '--app=file:///Users/t/.claude/village/viewer/index.html'],
    ['open', '-na', 'Microsoft Edge', '--args', '--app=file:///Users/t/.claude/village/viewer/index.html'],
    ['open', 'file:///Users/t/.claude/village/viewer/index.html'],
  ])
  const linux = launchPlan({ platform: 'linux', display: ':0' }, '/home/t/.claude/village/viewer/index.html')
  expect('tries' in linux && linux.tries.map(t => [t.argv[0], t.argv[1], t.clean])).toEqual([['sh', '-c', true], ['sh', '-c', false]])
  // The browser is started behind a helper that ends at once: run directly, it would be stopped with the command.
  expect('tries' in linux && linux.tries[0]!.argv[2]).toContain(`nohup "$b" '--app=file:///home/t/.claude/village/viewer/index.html' >/dev/null 2>&1 &`)
  expect('tries' in linux && linux.tries[1]!.argv[2]).toContain('nohup xdg-open ')
  const why = (at: Parameters<typeof launchPlan>[0]) => (launchPlan(at, '/x') as { why?: string }).why
  expect(why({ platform: 'linux' })).toContain('no screen')
  expect(why({ platform: 'linux', display: ':0', ssh: '10.0.0.1 22' })).toContain('SSH')
  expect(why({ platform: 'windows', isHosted: true })).toContain('not run on your computer')
  expect(why({ platform: 'macos', isWorkspaceRemote: true })).toContain('not run on your computer')
  expect(why({ platform: 'wsl', display: ':0' })).toContain('WSL')
  expect(why({})).toBeDefined()
  expect(buildOf('/* x build:20261204153000-1a2b3c4d */\r\nwindow.ADBuild=')).toBe('20261204153000-1a2b3c4d')
  expect(isKey('window')).toBe(false) // /portal window is the command, never a dimension
})

type Sent = { key?: string; value?: unknown; name?: string; path?: string; text?: string; argv?: string[] }
const BUILD = '20260101000000-aaaaaaaa'
/** A session on Windows with one report, the mod's page to copy, and everything written, stored and run kept. */
function desk(on: Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>[1], env: Record<string, string> = {}, fails = 0) {
  const at = Date.now()
  const written = new Map<string, string>()
  const store = new Map<string, unknown>()
  const ran: string[][] = []
  const closed: string[] = []
  const pathOf = (e: unknown) => String((e as Sent).path).replace(/\\/g, '/')
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('session.surfaces', () => ({ value: ['terminal'] }) as never)
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'windows' } }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', (_, e) => ({ value: (e as Sent).name === 'USERPROFILE' ? 'C:\\Users\\t t' : env[(e as Sent).name ?? ''] }) as never)
  on('store.get', (_, e) => ({ value: store.get((e as Sent).key ?? '') }) as never)
  on('store.set', (_, e) => { store.set((e as Sent).key ?? '', (e as Sent).value); return { value: undefined } as never })
  on('fs.write', (_, e) => { written.set(pathOf(e), String((e as Sent).text)); return { value: undefined } as never })
  on('fs.list', (_, e) => listed(e, { value: pathOf(e).endsWith('/.claude/village') ? [{ name: 'own.json', kind: 'file', mtimeMs: at, size: 1, isLink: false }] : [] }))
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    if (path.includes('/.claude/village/viewer/')) return (written.has(path) ? { value: written.get(path) } : { deny: 'no such file' }) as never
    if (path.endsWith('/viewer/engine.js')) return { value: `/* build:${BUILD} */\nENGINE` } as never
    if (path.endsWith('/viewer/index.html')) return { value: 'PAGE' } as never
    if (path.endsWith('/viewer/viewer.js')) return { value: 'SCRIPT' } as never
    return served(e, { value: JSON.stringify({ id: 'own', name: 'demo-session', cwd: '/demo', updated: at, ended: false, active: at, villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: at }] }) })
  })
  on('ui.close', (_, e) => { closed.push(String((e as { id?: string }).id)); return { value: undefined } as never })
  on('process.run', (_, e) => {
    ran.push([...((e as Sent).argv ?? [])])
    return { value: { exitCode: ran.filter(r => r[0] === 'powershell.exe' && r[4]?.startsWith('Start-Process')).length > fails ? 0 : 1, stdout: '', stderr: '' } } as never
  })
  const starts = () => ran.filter(r => r[4]?.startsWith('Start-Process')).map(r => r[4])
  // The pins run: on top (-1) or not (-2), read out of the encoded command.
  const pins = () => ran.filter(r => r[3] === '-EncodedCommand').map(r => /\[IntPtr\]\((-?\d)\)/.exec((globalThis as unknown as { atob: (s: string) => string }).atob(r[4] ?? '').replace(/\0/g, ''))?.[1])
  return { written, store, starts, closed, pins }
}
const said = async ($: { command: { run: (i: never) => Promise<unknown> } }, args: string) => ((await $.command.run({ command: 'portal', args } as never)) as { text?: string }).text ?? ''

test('/portal window writes the page, the art and the state, and starts a browser on it; off stops the writing', async ($, on) => {
  const { written, store, starts, closed, pins } = desk(on, {}, 1)
  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  const text = await said($, 'window')
  expect(text).toContain('The map moved to its own window, on top of other windows')
  // The map is in one place: the pane in Claude Code closes.
  expect(closed).toEqual(['agent-dimensions'])
  // On top of other windows unless turned off.
  expect(text).toContain('on top of other windows')
  expect(pins()).toEqual(['-1'])
  const dir = 'C:/Users/t t/.claude/village'
  expect(written.get(`${dir}/viewer/index.html`)).toBe('PAGE')
  expect(written.get(`${dir}/viewer/viewer.js`)).toBe('SCRIPT')
  expect(buildOf(written.get(`${dir}/viewer/engine.js`) ?? '')).toBe(BUILD)
  expect(written.get(`${dir}/viewer/dim-neon.js`)).toMatch(/^ADDim\("neon",\{"map":"/)
  expect(written.get(`${dir}/window-dims.js`)).toContain('"title":"Neon City"')
  expect(store.get('window')).toBe(true)
  const state = parsed(written.get(`${dir}/window-state.js`) ?? '')
  expect(state).toMatchObject({ build: BUILD, by: 'own', cfg: { chat: 'auto', key: true } })
  expect(state.houses.map(h => h.name)).toEqual(['demo-session'])
  // Edge would not start: Chrome is tried next, each on the page as a URL (the space in the folder's name encoded).
  const url = 'file:///C:/Users/t%20t/.claude/village/viewer/index.html'
  expect(starts()).toEqual([`Start-Process msedge -ArgumentList '--app=${url}'`, `Start-Process chrome -ArgumentList '--app=${url}'`])

  expect(await said($, 'window off')).toContain('Window stopped')
  expect(store.get('window')).toBe(false)
  expect(parsed(written.get(`${dir}/window-state.js`) ?? '')).toMatchObject({ off: true, houses: [] })
  expect(await said($, 'help')).toContain('/portal window')
})

test('/portal window over SSH opens nothing and says why', async ($, on) => {
  const { written, store, starts } = desk(on, { SSH_CONNECTION: '10.0.0.1 50000 10.0.0.2 22' })
  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  expect(await said($, 'window')).toBe('No window here: this session runs over SSH. /portal still shows it in Claude Code.')
  expect([...written.keys()].filter(p => p.includes('viewer') || p.includes('window-'))).toEqual([])
  expect(store.get('window')).toBeUndefined()
  expect(starts()).toEqual([])
})

test('where only the person\'s own browser starts, /portal window says how to get a clean window', async ($, on) => {
  const { starts } = desk(on, {}, 2)
  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  expect(await said($, 'window')).toContain('For a clean window with no tabs, install Edge or Chrome.')
  expect(starts()).toHaveLength(3)
})

test('/portal window top off lets the window go behind others, and it opens so from then on; on keeps it on top', async ($, on) => {
  const { store, pins } = desk(on, {}, -1)
  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  expect(await said($, 'window top off')).toContain('goes behind other windows again')
  expect(store.get('onTop')).toBe(false)
  expect(pins()).toEqual(['-2'])
  expect(await said($, 'window')).not.toContain('on top')
  expect(pins()).toEqual(['-2'])
  expect(await said($, 'window top on')).toContain('stays on top')
  expect(store.get('onTop')).toBe(true)
  expect(pins()).toEqual(['-2', '-1'])
})
