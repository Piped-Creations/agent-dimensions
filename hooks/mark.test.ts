import { expect, test } from 'claude-code/testing'
import { drawBoard } from './board'
import { MARK, rtsOverlay } from './rts'
import { FIXTURES } from './dimension-fixture'

test('every board carries the watermark', async () => {
  for (const t of FIXTURES) {
    const { svg } = rtsOverlay(t, t.sprite, [], 900)
    expect(svg).toContain(MARK.name)
    expect(svg).toContain(MARK.url)
    const text = (rows: number) => drawBoard(t, 100, rows, [], 0).map(l => l.map(s => s.t).join('')).join('\n')
    expect(text(40)).toContain(`${MARK.name} · ${MARK.url}`)
    expect(text(5)).not.toContain(MARK.name) // a short terminal keeps its rows for the agents
  }
})
