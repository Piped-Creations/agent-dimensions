import type { EngineInterface } from 'claude-code'

import { notifyMode } from './notify'
import type { NotifyMode } from './notify'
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

/** What the person can switch, from the menu's settings or with `/portal <name> …`. Kept in the store, for every session. */
export type Settings = {
  sound: SoundMode
  /** Which system notifications are raised. */
  notify: NotifyMode
  /** Full character-sheet cards; medium ones (the top, health, agents: the rest a press away); or basic ones: name, agents and chat only. */
  cards: 'full' | 'medium' | 'basic'
  /** How much the agents say in their speech bubbles. */
  chat: Chat
  /** The key over the map. */
  key: boolean
  /** The portal that plays as the map opens and between dimensions. */
  intro: boolean
  /** Windows: the map's window stays on top of other windows. */
  onTop: boolean
  /** Ask GitHub once a day whether a newer version is out, and say so on the map. */
  updates: boolean
  /**
   * What the desktop pane shows, and where: one pick for panes taller than wide and one for wide ones, so a
   * portrait screen and a landscape one each keep their own.
   */
  layout: LayoutMode
  layoutWide: LayoutMode
  /** The menu's open tab, if any. */
  menu: Tab | undefined
}

/** Every setting, read together. Not cached: the store is shared, and another session may have changed one. */
export async function readSettings($: EngineInterface): Promise<Settings> {
  const [sound, notify, cards, chat, key, intro, layout, layoutWide, menu, onTop, updates] = await Promise.all(
    ['sound', 'notify', 'cards', 'chat', 'key', 'intro', 'layout', 'layoutWide', 'menu', 'onTop', 'updates'].map(k => $.store.get(k).catch(() => undefined)),
  )
  return {
    sound: soundMode(sound),
    notify: notifyMode(notify),
    cards: cards === 'basic' || cards === 'full' ? cards : 'medium',
    chat: CHATS.includes(chat as Chat) ? (chat as Chat) : 'auto',
    key: key !== false,
    intro: intro !== false,
    onTop: onTop !== false,
    updates: updates !== false,
    layout: LAYOUTS.includes(layout as LayoutMode) ? (layout as LayoutMode) : 'auto',
    layoutWide: LAYOUTS.includes(layoutWide as LayoutMode) ? (layoutWide as LayoutMode) : 'auto',
    // `true` is from before the menu had tabs: its settings were unfolded.
    menu: menu === true ? 'settings' : TABS.includes(menu as Tab) ? (menu as Tab) : undefined,
  }
}
