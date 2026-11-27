/** What a villager is doing: resting at home, out working (hunting), or researching (farming). */
export type Mode = 'idle' | 'work' | 'research'

/** The building an agent is at, from the kind of tool it last used. */
export type Place = 'library' | 'workshop' | 'forge' | 'post' | 'hall' | 'home'

export type Villager = {
  id: string
  label: string
  type: string
  mode: Mode
  /** Absent in reports from older versions of the mod: derived from `mode`. */
  place?: Place
  since: number
}

/** One session's report, written by that session to `<home>/.claude/village/<sessionId>.json`. */
export type House = {
  id: string
  name: string
  cwd: string
  updated: number
  ended: boolean
  villagers: Villager[]
  /** The terminal window holding the session (Windows), for click-to-focus. */
  hwnd?: number
  /** True when seen only through its transcript: the session isn't running this mod. */
  unmanaged?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'agent-realm': {
      houses: Shaped<House[]>
      tick: number
      theme: string
    }
  }
}
