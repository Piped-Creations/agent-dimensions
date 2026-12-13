import type { Elements } from 'claude-code'

import { actionRow } from './actions'
import { CHATS } from './say'
import type { Settings, Tab } from './settings'
import { GUIDE } from './stats'

// The menu: one line of tabs under the cards, one open at a time. Settings is a row of pickers (the same settings
// `/portal …` sets); Published lists the artifacts of every session; Guide explains the cards.

export type MenuCtx = {
  ui: Pick<Elements['terminal'], 'Box' | 'Text' | 'Button' | 'Select' | 'Markdown' | 'Link'>
  cfg: Settings
  /** The artifacts the sessions published, newest first. */
  published: { title: string; url: string; house: string }[]
  /** Whether the line is text links; a terminal has Buttons instead, which the keyboard reaches. */
  links: boolean
  /** The theme showing, and every theme there is. */
  theme: string
  themes: { key: string; title: string }[]
  /** Whether the map with cards is showing: the cards, chat, layout and key pickers are for it alone. */
  hasCards: boolean
  /** Whether the pane is wider than tall: the layout picked is this shape's own. */
  wide: boolean
  setTheme: (key: string) => Promise<unknown>
  /** Plays a sound that every mode but off lets through, so turning sound on is heard. */
  chime: () => void
  /** Set where the map has a window on Windows: keeps it on top of other windows, or not. */
  pin?: (on: boolean) => Promise<unknown>
  /** Draws the pane again. */
  redraw: () => void
  /** Keeps a setting in the shared store. */
  save: (key: keyof Settings, value: unknown) => Promise<unknown>
  /** A newer version is out: the menu says so, above its tabs' panels. */
  update?: { version: string; url: string }
}

const ON_OFF = [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]

/** The menu's line of tabs, and the open tab's panel under it (nothing while all are closed). */
export function menuBar(ctx: MenuCtx) {
  const { cfg } = ctx
  const { Box, Text, Select, Link } = ctx.ui
  const { redraw } = ctx
  const set = async (key: keyof Settings, value: unknown) => {
    await ctx.save(key, value)
    redraw()
  }
  const panel = cfg.menu
  // A tab opens its panel in place of the open one; the open tab closes it.
  const tab = (id: Tab, label: string) => ({ id, label: panel === id ? `${label} ▴` : label, on: panel === id, run: () => set('menu', panel === id ? false : id) })
  const line = actionRow(ctx.ui, 'menu', [
    tab('settings', '⚙ Settings'),
    tab('published', `🖼️ Published ${ctx.published.length}`),
    tab('guide', '❓ Guide'),
  ], ctx.links)

  const rows = []
  if (ctx.update) {
    rows.push(
      <Box key="update" flexDirection="row" flexWrap="wrap">
        <Text color="yellow">⬆ Agent Dimensions {ctx.update.version} is out. Run </Text>
        <Text bold>claude plugin update agent-dimensions</Text>
        <Text color="yellow">, then /reload-plugins. </Text>
        {ctx.links ? <Link href={ctx.update.url} label="What's new" /> : <Text dimColor>{ctx.update.url}</Text>}
      </Box>,
    )
  }
  if (panel === 'settings') {
    rows.push(
      <Box key="settings" flexDirection="row" flexWrap="wrap" columnGap={2}>
        <Select key="set:theme" label="🌀 Dimension" options={ctx.themes.map(t => ({ value: t.key, label: t.title }))} value={ctx.theme} onSelect={async value => { await ctx.setTheme(value); redraw() }} />
        {ctx.hasCards && <Select key="set:cards" label="🃏 Cards" options={[{ value: 'full', label: 'Full' }, { value: 'medium', label: 'Medium' }, { value: 'basic', label: 'Basic' }]} value={cfg.cards} onSelect={value => void set('cards', value)} />}
        {ctx.hasCards && <Select key="set:chat" label="💬 Chat" options={CHATS.map(c => ({ value: c }))} value={cfg.chat} onSelect={value => void set('chat', value)} />}
        <Select key="set:sound" label="🔊 Sound" options={[{ value: 'all', label: 'All' }, { value: 'minimal', label: 'Minimal' }, { value: 'off', label: 'Off' }]} value={cfg.sound} onSelect={async value => {
          await set('sound', value)
          if (value !== 'off') ctx.chime()
        }} />
        <Select key="set:notify" label="🔔 Notifications" options={[{ value: 'all', label: 'All' }, { value: 'minimal', label: 'Minimal' }, { value: 'off', label: 'Off' }]} value={cfg.notify} onSelect={value => void set('notify', value)} />
        {ctx.hasCards && <Select key="set:layout" label="🖥️ Layout" options={[{ value: 'auto', label: 'Auto' }, { value: 'side', label: 'Cards beside' }, { value: 'stacked', label: 'Cards under' }, { value: 'map', label: 'Map only' }, { value: 'agents', label: 'Agents only' }]} value={ctx.wide ? cfg.layoutWide : cfg.layout} onSelect={value => void set(ctx.wide ? 'layoutWide' : 'layout', value)} />}
        {ctx.hasCards && <Select key="set:key" label="🧭 Map key" options={ON_OFF} value={cfg.key ? 'on' : 'off'} onSelect={value => void set('key', value === 'on')} />}
        <Select key="set:updates" label="⬆ Update check" options={ON_OFF} value={cfg.updates ? 'on' : 'off'} onSelect={value => void set('updates', value === 'on')} />
        {ctx.pin && <Select key="set:ontop" label="📌 Window on top" options={ON_OFF} value={cfg.onTop ? 'on' : 'off'} onSelect={async value => { await ctx.pin?.(value === 'on'); redraw() }} />}
        {ctx.hasCards && <Select key="set:intro" label="⚡ Portal" options={ON_OFF} value={cfg.intro ? 'on' : 'off'} onSelect={value => void set('intro', value === 'on')} />}
      </Box>,
    )
  } else if (panel === 'published') {
    // Real links: the surface opens them as it opens any link.
    rows.push(
      <Box key="published" flexDirection="column">
        {ctx.published.length === 0 && <Text dimColor>Nothing published yet.</Text>}
        {ctx.published.map(a => (
          <Box key={a.url} flexDirection="row">
            <Text>🖼  </Text>
            <Link href={a.url} label={a.title} />
            <Text dimColor> · {a.house}</Text>
          </Box>
        ))}
      </Box>,
    )
  } else if (panel === 'guide') {
    rows.push(
      <Box key="guide" flexDirection="column">
        {GUIDE.map(([name, what]) => (
          <Text key={name} wrap="wrap">
            <Text bold>{name}</Text>: {what}
          </Text>
        ))}
        <Text dimColor>Hover a bar, the gold, a badge or a loot slot on a card to read about it. Nothing here needs you to act.</Text>
      </Box>,
    )
  }
  return { line, rows }
}
