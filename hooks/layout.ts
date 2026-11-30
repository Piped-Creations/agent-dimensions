// How the map and the session cards share the desktop pane, whatever its size. No engine in it.
// Nothing in a pane scrolls on its own (only the pane does), so cards that do not fit beside the map are paged.

export const COL_PX = 7.8 // a desktop pane's column and row, in pixels, as they measure in practice
export const ROW_PX = 20.5
/** The rows the pager's bar takes over the cards beside the map: a line of text, and a picker a little taller. */
export const PAGER_ROWS = 2

export type PaneLayout = {
  /** `side`: the cards in columns beside the map, paged. `under`: in a grid under it, as many a row as fit. */
  mode: 'side' | 'under'
  /** The map's width in pixels. */
  mapW: number
  /** `side`: each column's cards, by index, and the cards in a row under the map where it leaves room. */
  columns: number[][]
  beneath: number[]
  /** `side`: how many cards are before and after the ones showing, and whether a row is kept for saying so. */
  above: number
  below: number
  paged: boolean
  /** `side`: the first card of the page before this one. */
  prev: number
  /** `under`: how many cards a row. */
  perRow: number
}

export type PaneArgs = {
  /** The pane's body in cells, less the rows the footer takes. */
  cols: number
  rows: number
  /** Each card's height in rows, and a card's width in columns. */
  cards: number[]
  cardCols: number
  /** The map's width over its height. */
  ratio: number
  /** `side`: a card that must show: its page is the one drawn. */
  top: number
  /**
   * Each card's height at rest (not opened to its full sheet, no chat open). The arrangement is chosen by these,
   * so opening a card never moves the map; absent, by `cards`.
   */
  rest?: number[]
  /**
   * Where the person wants the cards, whatever scores best. `side`: beside the map, where the pane has room for that.
   * `under`: under a map as wide as the pane, whatever its height: the pane scrolls.
   */
  pick?: 'side' | 'under'
}

/** The widest map this many rows hold, in whole rows, so no band is left under it. */
const widthFor = (rows: number, ratio: number) => Math.floor(Math.max(0, rows) * ROW_PX * ratio)

/** Cards from `top` on, poured into columns `rows` tall with a row between cards. A column always takes one. */
function pour(cards: number[], top: number, count: number, rows: number) {
  const columns: number[][] = []
  let i = top
  for (let c = 0; c < count && i < cards.length; c++) {
    const col: number[] = []
    let used = 0
    while (i < cards.length && (col.length === 0 || used + 1 + cards[i]! <= rows)) {
      used += (col.length === 0 ? 0 : 1) + cards[i]!
      col.push(i++)
    }
    columns.push(col)
  }
  return { columns, end: i }
}

/**
 * Picks the layout that shows the biggest map with cards in sight: beside it (a wide pane),
 * or under it (a narrow or tall one), where the rest of the grid is the pane's own scroll.
 */
export function paneLayout(a: PaneArgs): PaneLayout {
  if (a.pick === 'side') {
    const beside = arrange(a, true)
    return beside.mode === 'side' ? beside : arrange(a)
  }
  if (a.rest === undefined) return arrange(a)
  const calm = arrange({ ...a, cards: a.rest })
  return calm.mode === 'under' ? calm : arrange(a, true)
}

/** `beside`: the cards go beside the map, whatever scores best. */
function arrange(a: PaneArgs, beside_ = false): PaneLayout {
  const { cols, rows, cards, cardCols, ratio } = a
  const full = Math.round(cols * COL_PX)
  const perRow = Math.max(1, Math.floor((cols + 1) / (cardCols + 1)))
  const under = (mapW: number): PaneLayout => ({ mode: 'under', mapW, columns: [], beneath: [], above: 0, below: 0, paged: false, prev: 0, perRow })
  // A pane whose height is not known has nothing to fit to.
  if (a.pick === 'under' || rows <= 8) return under(full)
  if (cards.length === 0) return under(Math.min(full, widthFor(rows, ratio)))

  // Each arrangement is scored by how big its map is and how much of the pane it fills (map and cards in sight):
  // the best one has a large map and no dead bands.
  const mapRows = (w: number) => Math.ceil(w / ratio / ROW_PX)
  const area = (list: number[]) => list.reduce((sum, i) => sum + cardCols * cards[i]!, 0)
  const score = (mapW: number, shown: number[]) => {
    const filled = ((mapW / COL_PX) * mapRows(mapW) + area(shown)) / (cols * rows)
    return 0.6 * (mapW / full) + 0.4 * Math.min(1, filled) + (shown.length === cards.length ? 0.03 : 0)
  }

  // Under: the map with the whole grid in sight, or with the grid's first row and the rest a scroll away.
  let grid = 0
  for (let i = 0; i < cards.length; i += perRow) grid += 1 + Math.max(...cards.slice(i, i + perRow))
  const firstRow = 1 + Math.max(...cards.slice(0, perRow))
  /** The cards in sight under a map this wide: the grid's rows that fit whole. */
  const inSight = (mapW: number) => {
    const shown: number[] = []
    let left = rows - mapRows(mapW)
    for (let i = 0; i < cards.length; i += perRow) {
      const row = cards.slice(i, i + perRow)
      left -= 1 + Math.max(...row)
      if (left < 0) break
      row.forEach((_, k) => shown.push(i + k))
    }
    return shown
  }
  const options: { lay: PaneLayout; score: number }[] = []
  for (const w of [Math.min(full, widthFor(rows - grid, ratio)), Math.min(full, widthFor(rows - firstRow, ratio))]) {
    if (w >= 300 && !beside_) options.push({ lay: under(w), score: score(w, inSight(w)) })
  }

  // Beside: the map takes what a column of cards leaves, and the cards as many columns as the map leaves room for.
  // A map held short by the pane's width leaves room under it too: a row of cards goes there.
  const room = cols - cardCols - 1
  const beside = room >= 50 ? Math.min(Math.round(room * COL_PX), widthFor(rows, ratio)) : 0
  if (beside > 0) {
    const mapCols = Math.ceil(beside / COL_PX)
    const count = Math.max(1, Math.floor((cols - mapCols) / (cardCols + 1)))
    const spare = rows - mapRows(beside) - 1
    const fill = (top: number, height: number) => {
      const { columns, end } = pour(cards, top, count, height)
      const beneath: number[] = []
      let i = end
      while (i < cards.length && beneath.length < Math.floor((mapCols + 1) / (cardCols + 1)) && cards[i]! <= spare) beneath.push(i++)
      return { columns, beneath, end: i }
    }
    const side = (page: ReturnType<typeof fill>, top: number, prev: number, paged: boolean): PaneLayout =>
      ({ mode: 'side', mapW: beside, columns: page.columns, beneath: page.beneath, above: top, below: cards.length - page.end, paged, prev, perRow })
    const whole = fill(0, rows)
    if (whole.end === cards.length) options.push({ lay: side(whole, 0, 0, false), score: score(beside, cards.map((_, i) => i)) })
    else {
      // Not all fit: the pager's bar takes PAGER_ROWS. The pages are counted from the first card,
      // and the one drawn is the one `top` is on.
      const want = Math.max(0, Math.min(a.top, cards.length - 1))
      const first = fill(0, rows - PAGER_ROWS)
      let page = first
      let top = 0
      let prev = 0
      while (page.end <= want) {
        prev = top
        top = page.end
        page = fill(top, rows - PAGER_ROWS)
      }
      // Scored by its first page, so turning the pages never changes the arrangement.
      options.push({ lay: side(page, top, prev, true), score: score(beside, [...first.columns.flat(), ...first.beneath]) })
    }
  }
  // Too small for any of them: the map as large as the pane shows, the grid under it.
  if (options.length === 0) return under(Math.min(full, widthFor(Math.min(rows, 12), ratio)))
  return options.reduce((best, o) => (o.score > best.score ? o : best)).lay
}
