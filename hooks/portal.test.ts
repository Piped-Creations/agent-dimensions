import { expect, test } from 'claude-code/testing'

import { portalSvg } from './portal'
import { rtsOverlay } from './rts'
import { FIXTURES, fixture, listed, served } from './dimension-fixture'

test('every dimension has a portal, with a title screen on opening', () => {
  for (const t of FIXTURES) {
    const intro = portalSvg(t, 1200, 670)
    expect(intro).toContain('AGENT DIMENSIONS')
    expect(intro).toContain(`STEPPING THROUGH TO ${t.title.toUpperCase()}`)
    expect(intro.length).toBeLessThan(40_000)
    const step = portalSvg(t, 1200, 670, true)
    expect(step.includes('AGENT DIMENSIONS')).toBe(false)
    expect(portalSvg(t, 1200, 670, true, 1350)).toBe(step.replaceAll('begin="0ms"', 'begin="-1350ms"'))
    for (const art of [intro, step]) expect(/mask|NaN|undefined/.test(art)).toBe(false) // masks redrawn each frame froze the app
  }
})

for (const intro of [undefined, false]) {
  test(`the portal plays once on opening and once on switching (setting: ${intro ?? 'default'})`, async ($, on) => {
    on('fs.list', (_, e) => listed(e))
    on('fs.read', (_, e) => served(e))
    let theme = 'neon'
    let map = ''
    const waits: number[] = []
    on('session.id', () => ({ value: 'x' }) as never)
    on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'intro' ? intro : undefined }) as never)
    on('store.set', () => ({ value: undefined }) as never)
    on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: theme, version: 1 } : { value: { shape: 'houses-3', value: [] }, version: 1 } }) as never)
    on('state.set', (_, e) => { theme = String((e as { value: unknown }).value); return { value: undefined } as never })
    on('clock.after', (_, e) => { waits.push(1); return { value: undefined } as never })
    on('ui.open', () => ({ value: { isPlaced: true } }) as never)
    const portals = async () => {
      const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
        props: { title: 'x', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } } as never)
      const all = await ui.findAll({ type: 'Svg' })
      map = String(all.find(s => / agents, \d+ busy$/.test(String(s.props.alt)))!.props.source)
      const found = all.filter(s => String(s.props.alt).startsWith('A portal opens on')).map(s => String(s.props.source).replace(/ begin="-?\d+ms"/g, ''))
      await ui.unmount()
      return found
    }
    const opening = await portals()
    expect(opening).toHaveLength(intro === false ? 0 : 1)
    if (intro !== false) expect(opening[0]!.includes('AGENT DIMENSIONS')).toBe(true)
    if (intro !== false) expect(await portals()).toEqual(opening) // a redraw meanwhile does not start it again
    await $.command.run({ command: 'portal', args: 'cats' } as never)
    const step = await portals()
    expect(step).toHaveLength(intro === false ? 0 : 1)
    if (intro !== false) {
      expect(step[0]!.includes('CATS')).toBe(true)
      expect(map).toContain('Record shop') // Neon City, left behind, till the portal hides it
      const from = Date.now()
      while (Date.now() - from < 1450) await Promise.resolve()
      expect(await portals()).toEqual(step)
      expect(map.includes('Record shop')).toBe(false)
    }
  })
}

test('a new agent steps out of a portal once; those there at first, and with portals off, do not', () => {
  const t = fixture('reef')
  const agent = (id: string) => ({ id, label: id, type: id === 'main' ? 'main' : 'x', mode: 'work', place: 'forge', since: 0 })
  const draw = (ids: string[], now: number, portals = true) =>
    rtsOverlay(t, t.sprite, [{ id: 's', name: 's', cwd: '/', updated: now, ended: false, villagers: ids.map(agent) } as never], 900, now, undefined, false, true, false, 0, 'auto', false, portals).svg
  const gates = (svg: string) => svg.split('href="#gate"').length - 1
  expect(gates(draw(['main'], 1000))).toBe(0)
  expect(gates(draw(['main', 'a'], 2000))).toBe(1)
  // Redrawn meanwhile, it goes on from where it was.
  expect(draw(['main', 'a'], 2500)).toContain('animation-delay:-0.5s')
  expect(gates(draw(['main', 'a'], 4500))).toBe(0)
  expect(gates(draw(['main', 'a', 'b'], 5000, false))).toBe(0)
  // One that leaves steps into a portal, once; it comes back by another.
  const left = draw(['main', 'a'], 8000)
  expect(gates(left)).toBe(1)
  expect(left).toContain('class="leave"')
  expect(gates(draw(['main', 'a'], 10_000))).toBe(0)
  expect(draw(['main', 'a', 'b'], 11_000)).toContain('class="arrive"')
  expect(gates(draw(['main', 'a'], 14_000, false))).toBe(0)
})

test('a draw begun before the dimension changed, and done after, does not step back to it', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  let theme = 'neon'
  let slow: Promise<void> | undefined
  let played = -1
  let asked = () => {}
  on('store.get', () => ({ value: undefined }) as never)
  on('session.id', async () => { if (slow) { asked(); await slow } return { value: 'x' } as never })
  on('store.set', () => ({ value: undefined }) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: theme, version: 1 } : { value: { shape: 'houses-3', value: [] }, version: 1 } }) as never)
  on('clock.after', () => ({ value: undefined }) as never)
  const draw = async (surface = 'desktop') => {
    const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface,
      props: { title: 'x', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } } as never)
    const art = (await ui.findAll({ type: 'Svg' })).find(s => String(s.props.alt).startsWith('A portal opens on'))
    played = -Number(/begin="(-?\d+)ms"/.exec(String(art?.props.source))?.[1])
    await ui.unmount()
    return art?.props.alt as string | undefined
  }
  expect(await draw()).toBe('A portal opens on Neon City')
  let free = () => {}
  slow = new Promise<void>(done => { free = done })
  const waiting = new Promise<void>(done => { asked = done })
  const old = draw('vscode') // of Neon City, waiting on its cards
  await waiting
  slow = undefined
  theme = 'cats'
  expect(await draw()).toBe('A portal opens on Cats')
  const before = played
  free()
  await old
  expect(played).toBeGreaterThan(before - 1) // it goes on, not over again
  expect(await draw()).toBe('A portal opens on Cats')
})
