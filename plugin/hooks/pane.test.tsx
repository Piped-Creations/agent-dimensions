import { expect, test } from 'claude-code/testing'

import type { House } from '../types'
import { drawTown, encode, layout, stepWalkers, syncWalkers } from './town'
import type { Walker } from './town'
import { drawBeach } from './beach'
import { listed, served } from './dimension-fixture'

const PANE = {
  plugin: 'agent-dimensions',
  component: 'Pane',
  requestId: 'agent-dimensions',
  props: {
    title: 'Agent Dimensions',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

test('the town draws on every surface', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // The terminal draws the theme's board of panels under a title line; the other surfaces the map, which has its own banner.
    if (surface === 'terminal') {
      expect((await ui.find({ type: 'Text', text: /Tribe/ }))?.text).toMatch(/0 sessions/)
      expect(await ui.find({ type: 'Text', text: /Painted cave/ })).toBeDefined()
    } else expect(String((await ui.find({ type: 'Svg' }))?.props.source)).toMatch(/Tribe\s+0 sessions/)
    await ui.unmount()
  }
})

const house = (place: 'library' | 'home'): House => ({
  id: 's1',
  name: 'demo',
  cwd: '/demo',
  updated: Date.now(),
  ended: false,
  villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: place === 'home' ? 'idle' : 'research', place, since: 0 }],
})

test('an agent walks from home to the library and back', () => {
  const walkers = new Map<string, Walker>()
  const lit = () => true
  const lay = layout(60, [house('library')], lit)
  const door = lay.buildings.find(b => b.b.place === 'library')!.door
  const start = lay.homes.get('s1')!.home

  syncWalkers(walkers, [house('library')], lay, lit)
  const w = walkers.get('s1:main')!
  expect([w.x, w.y]).toEqual([start.x, start.y])

  for (let t = 0; t < 200 && w.path.length > 0; t++) stepWalkers(walkers, lay, t, () => 0.5)
  expect([w.x, w.y]).toEqual([door.x, door.y])

  syncWalkers(walkers, [house('home')], lay, lit)
  for (let t = 0; t < 200 && w.path.length > 0; t++) stepWalkers(walkers, lay, t, () => 0.5)
  expect([w.x, w.y]).toEqual([start.x, start.y])

  // The drawing is a valid grid of cells.
  const c = drawTown(lay, walkers, 3)
  expect(encode(c).length).toBe(Math.ceil((c.cols * c.rows * 12) / 3) * 4)
  const sand = drawBeach(lay, walkers, 3)
  expect(encode(sand).length).toBe(Math.ceil((sand.cols * sand.rows * 12) / 3) * 4)
  expect([...sand.px].every(px => px <= 0xffffff)).toBe(true)
})

test('a finished subagent walks home and leaves', () => {
  const walkers = new Map<string, Walker>()
  const lit = () => true
  const withCrew: House = {
    ...house('home'),
    villagers: [...house('home').villagers, { id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: 0 }],
  }
  const lay = layout(60, [withCrew], lit)
  syncWalkers(walkers, [withCrew], lay, lit)
  for (let t = 0; t < 200; t++) stepWalkers(walkers, lay, t, () => 0.5)
  expect(walkers.has('s1:a1')).toBe(true)

  syncWalkers(walkers, [house('home')], lay, lit)
  for (let t = 0; t < 400 && walkers.has('s1:a1'); t++) stepWalkers(walkers, lay, t, () => 0.5)
  expect(walkers.has('s1:a1')).toBe(false)
})
