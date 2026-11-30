import type { EngineInterface } from 'claude-code'

import { CHATS } from './say'
import type { Chat } from './say'

/** The menu's tabs. */
export const TABS = ['settings', 'published', 'guide'] as const
export type Tab = (typeof TABS)[number]

/** How much is heard: everything, only what needs the person (an agent waiting on them, a turn done), or nothing. */
export const SOUNDS = ['all', 'minimal', 'off'] as const
export type SoundMode = (typeof SOUNDS)[number]

/**
 * What the desktop pane shows, and where: as fits its size best, the cards beside the map, the cards under a map as
 * wide as the pane, the map alone, or the cards alone.
 */
export const LAYOUTS = ['auto', 'side', 'stacked', 'map', 'agents'] as const
export type LayoutMode = (typeof LAYOUTS)[number]

/** The sound setting as stored: `false` and `true` are from before there were three. */
export const soundMode = (stored: unknown): SoundMode => (stored === false || stored === 'off' ? 'off' : stored === 'minimal' ? 'minimal' : 'all')

/** Whether a sound of this kind plays in this mode. */
export const audible = (mode: SoundMode, kind: string) => mode === 'all' || (mode === 'minimal' && (kind === 'alert' || kind === 'done'))

/** What the person can switch, from the menu's settings or with `/warp <name> …`. Kept in the store, for every session. */
export type Settings = {
  sound: SoundMode
  /** Full character-sheet cards; medium ones (the top, health, agents: the rest a press away); or basic ones: name, agents and chat only. */
  cards: 'full' | 'medium' | 'basic'
  /** How much the agents say in their speech bubbles. */
  chat: Chat
  /** The key over the map. */
  key: boolean
  /**
   * What the desktop pane shows, and where: one pick for panes taller than wide and one for wide ones, so a
   * portrait screen and a landscape one each keep their own.
   */
  layout: LayoutMode
  layoutWide: LayoutMode
  /** Draw the map in a frame so it animates (it may not size to the pane). */
  animate: boolean
  /** The menu's open tab, if any. */
  menu: Tab | undefined
}

/** Every setting, read together. Not cached: the store is shared, and another session may have changed one. */
export async function readSettings($: EngineInterface): Promise<Settings> {
  const [sound, cards, chat, key, layout, layoutWide, animate, menu] = await Promise.all(
    ['sound', 'cards', 'chat', 'key', 'layout', 'layoutWide', 'animate', 'menu'].map(k => $.store.get(k).catch(() => undefined)),
  )
  return {
    sound: soundMode(sound),
    cards: cards === 'basic' || cards === 'full' ? cards : 'medium',
    chat: CHATS.includes(chat as Chat) ? (chat as Chat) : 'auto',
    key: key !== false,
    layout: LAYOUTS.includes(layout as LayoutMode) ? (layout as LayoutMode) : 'auto',
    layoutWide: LAYOUTS.includes(layoutWide as LayoutMode) ? (layoutWide as LayoutMode) : 'auto',
    animate: animate === true,
    // `true` is from before the menu had tabs: its settings were unfolded.
    menu: menu === true ? 'settings' : TABS.includes(menu as Tab) ? (menu as Tab) : undefined,
  }
}
