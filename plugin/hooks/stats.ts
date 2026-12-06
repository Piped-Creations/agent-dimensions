import type { House, Stats } from '../types'

// The game's rules, with no engine in them: levels, health, bars, badges, loot and boss fights.

/** The level for an amount of XP: 1 at the start, about 10 at a million tokens, 27 at seven million. */
export function levelOf(xp: number) {
  return Math.floor(Math.sqrt(xp / 10_000)) + 1
}

/** What one reply's usage counts for, in XP. */
export type Usage = {
  input_tokens?: number
  output_tokens?: number
  cache_creation_input_tokens?: number
  cache_read_input_tokens?: number
  cache_creation?: { ephemeral_1h_input_tokens?: number }
}

/** The share of these replies' input that came from the prompt cache, 0 to 100, each reply weighing as its tokens. */
export function cacheHit(replies: Usage[]) {
  let read = 0
  let all = 0
  for (const u of replies) {
    read += u.cache_read_input_tokens ?? 0
    all += (u.cache_read_input_tokens ?? 0) + (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
  }
  return all === 0 ? 0 : Math.round((100 * read) / all)
}

/** How long the prompt cache lives after a reply: an hour where the reply wrote to the hour-long cache, else five minutes. */
export const cacheTtl = (u: Usage) => ((u.cache_creation?.ephemeral_1h_input_tokens ?? 0) > 0 ? 3_600_000 : 300_000)

/**
 * Focus now, 0 to 100: the cache's share of the last replies, draining evenly to nothing as the cache's life
 * runs out after the last of them. A session at work is not idle, so it does not drain.
 */
export function focusOf(f: Stats['focus'], now: number, busy: boolean) {
  if (!f) return undefined
  const left = busy ? 1 : Math.max(0, Math.min(1, 1 - (now - f.at) / f.ttl))
  return Math.round(f.hit * left)
}

/**
 * The XP in one reply: the tokens it read new and wrote. New input mostly arrives as a cache write,
 * but a cache write bigger than the cache read beside it is the whole chat cached over again
 * (back after a break, or after compacting): that is no new work, and counts for nothing.
 */
export function xpOf(u: Usage) {
  const fresh = u.cache_creation_input_tokens ?? 0
  const again = fresh > 20_000 && fresh > (u.cache_read_input_tokens ?? 0)
  return (u.input_tokens ?? 0) + (u.output_tokens ?? 0) + (again ? 0 : fresh)
}

/** RPG class names for the built-in subagent types; any other type is its own class. */
export const CLASSES: Record<string, string> = { Explore: 'Scout', Plan: 'Strategist', 'general-purpose': 'Adventurer', 'claude-code-guide': 'Sage', 'web-fetch': 'Courier', 'statusline-setup': 'Tinker' }

/** What each class leaves behind when it finishes: its loot. */
const LOOT: Record<string, string> = { Scout: '📜', Strategist: '🗺️', Adventurer: '⚔️', Sage: '📖', Courier: '✉️', Tinker: '🔧' }
export const lootIcon = (cls: string) => LOOT[cls] ?? '📦'

/** A subagent type of the person's own, as a name: "codex:code-reviewer" is "Code reviewer". */
export function className(type: string) {
  const words = type.replace(/^.*:/, '').replace(/[-_]+/g, ' ').trim()
  return CLASSES[type] ?? (words ? words[0]!.toUpperCase() + words.slice(1) : 'Helper')
}

const REPORT_MAX = 200

/** What a helper's report says, in a sentence or two: past its title, headings, tables, code and lead-ins. */
export function reportText(answer: string) {
  const lines = (headings: boolean) => answer
    .replace(/```[\s\S]*?(?:```|$)/g, '')
    .split(/\r?\n/)
    .filter(l => !/^\s*(?:\||[-*_=]{3,}\s*$|>)/.test(l) && /^\s*#/.test(l) === headings)
    .map(l => l
      .replace(/^\s*(?:#+|[-*+•]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s+/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/(?:www\.)?([^/\s)]+)[^\s),]*/g, '$1')
      .replace(/\*\*|`/g, '')
      .trim())
    .filter(Boolean)
  const plain = lines(false)
  // A title has no full stop, a lead-in ends in a colon or only points on ("Here is the report."), a fetch's
  // first line is about the page ("Page read: … (HTTP 200)"): none of them says what was found.
  const says = (l: string) => /\s/.test(l) && /[^\s.][.!?](?:["')\]]?\s|["')\]]?$)/.test(l) && !/:$/.test(l)
    && !/^(?:(?:pages?|files?|sources?|urls?) [^:]{0,30}:|report on |(?:here(?:'s| is| are)|below (?:is|are)) )/i.test(l)
  const first = plain.find(says) ?? plain.find(l => !/:$/.test(l)) ?? plain[0] ?? lines(true)[0]
  if (!first) return 'Finished, with nothing to report.'
  // A sentence ends at a full stop after a word, before a capital or a number: not at the dot in `tsc -p . reports`.
  const sentences = first.split(/(?<=[^\s.][.!?]["')\]]?)\s+(?=["'(\[]?[A-Z0-9])/)
  let text = sentences[0]!
  if (sentences[1] && text.length + sentences[1].length < REPORT_MAX) text += ` ${sentences[1]}`
  return text.length > REPORT_MAX ? `${text.slice(0, REPORT_MAX - 1).replace(/\s+\S*$/, '')}…` : text
}

/**
 * Health from context: full up to 200k tokens, then falling to 0 at `limit`, where the chat is compacted
 * (the auto-compaction point; the window's end when that is off or unknown).
 * A limit of 200k or less drains from the start.
 */
export function hpOf(tokens: number, window: number, limit = window) {
  const end = Math.min(window, limit) || window
  const safe = end > 200_000 ? 200_000 : 0
  return Math.max(0, Math.min(100, Math.round((100 * (end - tokens)) / (end - safe))))
}

/** A session's health from its stats, or undefined when it has no context reading. */
export function sessionHp(st: Stats | undefined) {
  if (!st) return undefined
  if (st.ctxTokens !== undefined && st.ctxWindow) return hpOf(st.ctxTokens, st.ctxWindow, st.ctxLimit)
  return st.ctxUsed === undefined ? undefined : 100 - st.ctxUsed
}

/** Under this much health the terminal board says so. */
export const LOW_HP = 25
/** At or under this much health, a session's own card offers a health potion: compact now. */
export const POTION_HP = 75

/** Green while healthy, amber when low, red when nearly gone. */
export function hpColor(left: number) {
  return left > 50 ? '#4cd964' : left > 20 ? '#ffb020' : '#ff4d4d'
}

/** A model id as a short class name: claude-opus-5-5 → Opus 5.5. */
export function modelName(id: string | undefined) {
  if (!id) return undefined
  const m = /(opus|sonnet|haiku|fable)-(\d+)(?:-(\d))?/i.exec(id)
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id.replace(/^claude-/, '')
}

/** Achievements: kept in the store, so every session of the person's shows the same ones. */
export const BADGES: Record<string, { icon: string; name: string; how: string }> = {
  publisher: { icon: '🖼️', name: 'Publisher', how: 'Published an artifact' },
  party: { icon: '🎉', name: 'Full party', how: 'Sent 10 helpers (subagents) in one session' },
  million: { icon: '💎', name: 'Millionaire', how: 'Worked through 1M tokens in one session' },
  veteran: { icon: '⭐', name: 'Veteran', how: 'Reached level 20 (3.6M tokens in one session)' },
  questmaster: { icon: '✅', name: 'Questmaster', how: 'Finished 5 quests (to-do items) in one session' },
  owl: { icon: '🦉', name: 'Night owl', how: 'Finished a turn between midnight and 5am' },
  alchemist: { icon: '🧪', name: 'Alchemist', how: 'Healed up: compacted the chat before health ran out' },
  slayer: { icon: '🗡️', name: 'Bugslayer', how: 'Defeated a boss: made failing tests pass' },
}
export const VETERAN_LEVEL = 20

/** Test runners whose failures summon a boss: each must start a command of the line (`grep jest` is no test run). */
const RUNNER = /^(?:(?:npm|yarn|pnpm|bun)\s+(?:run\s+)?(?:t|test(?::[\w:-]+)?)(?=\s|$)|(?:npx|bunx|pnpm exec|yarn)\s+(?:jest|vitest|mocha|playwright test)\b|(?:jest|vitest|mocha|pytest|tox|rspec|phpunit|ctest)(?=\s|$)|py(?:thon3?)?\s+-m\s+(?:pytest|unittest)\b|(?:go|cargo|dotnet|mvn|gradle|deno|make)\s+test\b|cargo\s+nextest\b|(?:\.[\\/])?gradlew(?:\.bat)?\s+test\b|claude\s+plugin\s+test\b)/

/** The test run in a shell line, shortened for a boss's name; undefined when the line runs no tests. */
export function testRun(cmd: string) {
  for (const part of cmd.split(/&&|\|\||[;|\n]/)) {
    // Past any `VAR=value` settings and wrappers in front of the runner.
    const run = part.trim().replace(/^(?:(?:\w+=\S*|time|sudo|env)\s+)+/, '').replace(/\s*\d?>+(?:&\d|\s*\S+)/g, '')
    if (RUNNER.test(run)) return run.length > 26 ? `${run.slice(0, 25)}…` : run
  }
  return undefined
}

/** Whether a test run failed: an error result, or a runner's failure summary in its output. */
export function testsFailed(isError: boolean, out: string) {
  return isError || /\b[1-9]\d* (fail|failed|failing|failures?|errors?)\b|^FAIL(ED)?\b|Tests:\s+[1-9]\d* failed/im.test(out)
}

export type Boss = NonNullable<House['boss']>

/**
 * One round of a boss fight. A failing test run summons the boss, or makes it stronger;
 * a passing run slays it (`slain`: the boss that fell). Any other command changes nothing.
 */
export function fight(boss: Boss | undefined, cmd: string, isError: boolean, out: string, now: number): { boss: Boss | undefined; slain?: Boss } {
  const run = testRun(cmd)
  if (run === undefined) return { boss }
  if (testsFailed(isError, out)) return { boss: { cmd: boss?.cmd ?? run, fails: (boss?.fails ?? 0) + 1, since: boss?.since ?? now } }
  return { boss: undefined, slain: boss }
}

/** A length of time in a word or two: 45s, 12m, 3h 5m, 2d 4h. */
export function span(ms: number) {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 1) return `${Math.max(1, Math.round(ms / 1000))}s`
  if (m < 60) return `${m}m`
  if (m < 48 * 60) return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`
}

const kilo = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M` : `${Math.round(n / 1000)}k`)

/** One bar of the character sheet: how much is left (0 to 100), and a short tag for which limit it is. */
export type Bar = { key: 'hp' | 'fo' | 'sta' | 'mp'; icon: string; left: number; color: string; tag?: string }

/**
 * The sheet's bars: health (context), focus (the cache's warmth), stamina (the 5-hour limit) and mana (the 7-day limit).
 * An account with no 5-hour limit has its 7-day limit as stamina, once, and no mana.
 * `busy`: the main agent is at work, so its focus is not draining.
 */
export function bars(st: Stats, now = Date.now(), busy = false): Bar[] {
  const out: Bar[] = []
  // Health, focus and stamina are always there, so every card has the same shape: before a reading,
  // health is full and focus and stamina are empty.
  const hp = sessionHp(st) ?? 100
  out.push({ key: 'hp', icon: '❤', left: hp, color: hpColor(hp) })
  out.push({ key: 'fo', icon: '🔮', left: focusOf(st.focus, now, busy) ?? 0, color: '#b98cff' })
  if (st.fiveHour !== undefined) out.push({ key: 'sta', icon: '⚡', left: 100 - st.fiveHour, color: '#ffcf3f', tag: '5h' })
  if (st.week !== undefined) {
    out.push(st.fiveHour !== undefined
      ? { key: 'mp', icon: '✦', left: 100 - st.week, color: '#4db3ff', tag: '7d' }
      : { key: 'sta', icon: '⚡', left: 100 - st.week, color: '#ffcf3f', tag: '7d' })
  }
  if (!out.some(b => b.key === 'sta')) out.push({ key: 'sta', icon: '⚡', left: 0, color: '#ffcf3f' })
  return out
}

/** What a bar (or the gold) measures, in plain words, for the person hovering it. */
export function explain(key: Bar['key'] | 'gold', st: Stats, now: number, busy = false) {
  const resets = (iso: string | undefined) => {
    const at = iso ? Date.parse(iso) : NaN
    return at > now ? ` It refills in ${span(at - now)}.` : ''
  }
  if (key === 'hp') {
    const end = st.ctxWindow ? Math.min(st.ctxWindow, st.ctxLimit ?? st.ctxWindow) : undefined
    const used = st.ctxTokens !== undefined && end ? ` ${kilo(st.ctxTokens)} of ${kilo(end)} tokens used.` : ''
    return `Health is the room left in Claude's memory of this chat (its context).${used} ${st.ctxLimit !== undefined ? 'At 0 auto-compact turns older messages into a summary.' : 'Auto-compact is off or unknown here, so compact before it runs out.'} The potion on your own card compacts now.`
  }
  if (key === 'fo') {
    const f = st.focus
    const life = f && f.ttl > 300_000 ? 'an hour' : 'about 5 minutes'
    const left = f ? f.at + f.ttl - now : 0
    const when = !f ? '' : busy ? ' Claude is at work now, so it is holding.' : left > 0 ? ` It expires in ${span(left)}.` : ' It has expired: the next turn starts cold, and warms it again.'
    return `Focus is how much of Claude's recent work came from its cache (cheap and fast)${f ? `: ${f.hit}% of its last replies` : ''}. It drains while the session sits idle (the cache expires ${life} after the last reply) and drops after a resume or a compaction.${when} Keep working and it refills.`
  }
  if (key === 'gold') return 'Gold is what this session has cost since it was last started or resumed: an estimate at API prices, not a bill.'
  const weekly = key === 'mp' || st.fiveHour === undefined
  const why = key === 'sta' && weekly ? ' (your account reports no 5-hour limit)' : ''
  return `${key === 'mp' ? 'Mana' : 'Stamina'} is what is left of your ${weekly ? '7-day' : '5-hour'} usage limit${why}, shared by all your sessions.${resets(weekly ? st.weekResets : st.fiveHourResets)}`
}

/** The guide: what everything on a card means, for someone new to it. */
export const GUIDE: [string, string][] = [
  ['❤ Health', "room left in Claude's memory of the chat. At 0 it compacts by itself where auto-compact is on."],
  ['🧪 Potion', `"🧪 Potion" appears on your own card, beside Chat, at ${POTION_HP}% health or less. It compacts the chat now (it asks first).`],
  ['🔮 Focus', "how warm Claude's cache is: the share of its recent work that came from the cache (cheap and fast). It drains while the session sits idle (the cache lives about 5 minutes, an hour on some plans) and refills as you work."],
  ['⚡ Stamina', 'your 5-hour usage limit (the 7-day one where the account has no 5-hour limit).'],
  ['✦ Mana', 'your 7-day usage limit.'],
  ['💰 Gold', "the session's estimated cost since it was last started or resumed."],
  ['Lv', 'the level: it grows with the tokens the session and its helpers have read new and written, over its whole life.'],
  ['🎒 Loot', 'what finished helpers (subagents) brought back: each icon is one report: hover it to read it. A new one has its slot lit for 10 minutes.'],
  ['👹 Boss', 'a failing test run. It falls when the tests pass, and drops loot.'],
  ['📋 Quests', "Claude's own to-do list for the task."],
  ['Git', "the branch icon at the left of a card's last line. Green: all saved. Amber: files not committed. Blue: commits not pushed. Red: conflicts. Hover it for the branch, worktree, commits and more."],
  ['⚡ Portal', 'plays as the map opens, between dimensions, and as agents arrive and leave. Off in Settings or with /portal intro off.'],
  ['🔔 Notifications', 'in Settings: All (also a test that failed 3 times, and low health), Minimal (an agent waiting on you, and a turn of over 2 minutes done), or Off.'],
  ['🔊 Sound', 'in Settings: All, Minimal (only an agent waiting on you, and a turn done), or Off.'],
  ['More ▾', 'on a medium card: opens it to its full sheet (loot, badges, quests, every bar). One card is open at a time.'],
  ['🏆 Badges', 'achievements. A card shows all eight, lit where its session earned one: hover any of them to see how it is earned.'],
  ['🏺 Artifacts', 'what the session published, newest first: small outlined slots at the left of the card\'s last line, each a link that opens it. 🖼️ Published under the cards lists every session\'s by title.'],
]

/** A failed call's error says it never ran: the person or a rule refused it, or a hook blocked it. */
export const neverRan = (error: string) => /permission|denied|rejected|doesn't want to proceed|blocked by|hook/i.test(error.split('\n')[0] ?? '')
