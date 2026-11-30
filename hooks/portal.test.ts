import { expect, test } from 'claude-code/testing'

import { portalSvg } from './portal'
import { RTS_THEMES } from './rts-themes'

test('every dimension has a portal, with a title screen or the map it leaves round it', () => {
  for (const t of RTS_THEMES) {
    const intro = portalSvg(t, 1200, 670)
    expect(intro).toContain('AGENT DIMENSIONS')
    expect(intro).toContain(`STEPPING THROUGH TO ${t.title.toUpperCase()}`)
    expect(intro.length).toBeLessThan(40_000)
    const step = portalSvg(t, 1200, 670, '<svg id="left"/>')
    expect(step).toContain('<g mask="url(#pt-m)"><svg id="left"/></g>')
    expect(step.includes('AGENT DIMENSIONS')).toBe(false)
  }
})

for (const intro of [undefined, false]) {
  test(`the portal plays once on opening and once on switching (setting: ${intro ?? 'default'})`, async ($, on) => {
    let theme = 'neon'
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
      const found = (await ui.findAll({ type: 'Svg' })).filter(s => String(s.props.alt).startsWith('A portal opens on')).map(s => String(s.props.source))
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
      expect(step[0]!.includes('Record shop')).toBe(true) // Neon City, left behind round it
    }
  })
}
