import type { AudioClip } from 'claude-code'

import { ACTS, ART, checkArt, checkMeta, checkWav, isKey, MAX_BYTES, SOUNDS } from './dimension-check'
import type { Meta } from './dimension-check'
import { placeholder } from './rts-themes'
import type { RtsTheme } from './rts-themes'

// The dimensions: each a folder of data, read when the mod starts. The mod's own are in its dimensions/ folder; anyone's
// own are in ~/.claude/village/dimensions/ (see dimensions/README.md). Nothing in a folder is code: what each may hold
// is in dimension-check.ts, and a file that breaks those rules is left out, with the reason kept for /portal dimensions.

/** The mod's own come first, in this order; any other after them, by name. */
const ORDER = ['dashboard', 'tribe', 'office', 'cats', 'aliens', 'space', 'trippy', 'bytes', 'medieval', 'reef', 'pirates', 'neon']

/** A dimension out of its dimension.json: its characters, map and boss are read when it is first shown. */
export function fromMeta(key: string, meta: Meta, dir = '', mine = false): RtsTheme {
  return {
    key,
    title: meta.name,
    ...(meta.plain ? { plain: true } : {}),
    zones: meta.areas,
    icons: ACTS.map(a => meta.areas[a].icon),
    portal: meta.portal,
    boss: { ...meta.boss, art: placeholder.main },
    sprite: { ...placeholder, colors: meta.team },
    dir,
    ...(mine ? { mine: true } : {}),
  }
}

/** Shown when no folder can be read: the mod still works. */
const FALLBACK = fromMeta('dashboard', {
  name: 'Dashboard',
  author: 'Piped Creations',
  areas: {
    read: { name: 'Reading code', icon: '📖', x: 238, y: 280, rx: 150, ry: 64 },
    edit: { name: 'Editing files', icon: '📝', x: 688, y: 280, rx: 150, ry: 64 },
    run: { name: 'Shell', icon: '💻', x: 1138, y: 280, rx: 150, ry: 64 },
    web: { name: 'Web & MCP', icon: '🌐', x: 238, y: 632, rx: 150, ry: 64 },
    plan: { name: 'Planning & agents', icon: '🧭', x: 688, y: 632, rx: 150, ry: 64 },
    idle: { name: 'Idle', icon: '💤', x: 1138, y: 632, rx: 150, ry: 64 },
  },
  team: placeholder.colors,
  portal: ['#8fb8ff', '#c9a85a', '#4cd964', '#1a2433'],
  boss: { name: 'Bug', icon: '🐞' },
})

let dims: RtsTheme[] = [FALLBACK]
export const dimensions = (): readonly RtsTheme[] => dims

/** Why each dimension, or a file of one, was left out: `moon` or `moon/map.svg`, and the reason. */
export const problems = new Map<string, string>()

const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length)
/** The folder that holds a person's own dimensions, in their home folder (forward slashes). */
export const ownFolder = (home: string) => (home ? `${home}/.claude/village/dimensions` : '')

/** How the dimensions are read: the mod's folder, and the reads register.tsx hands in. */
export type Disk = {
  root: string
  list: (path: string) => Promise<readonly { name: string; kind: string; isLink?: boolean }[]>
  /** A text file's first `length` bytes; undefined where it can't be read. */
  text: (path: string, length: number) => Promise<string | undefined>
  /** A file's first `length` bytes, in base64; undefined where it can't be read. */
  bytes: (path: string, length: number) => Promise<string | undefined>
}

let reading: Promise<void> | undefined
let readFor = ''
/**
 * Reads what dimensions there are: once, or again when `fresh` (a person may be making one). `home` is the person's home
 * folder; without it only the mod's own are read.
 */
export function loadDimensions(disk: Disk, home = '', fresh = false): Promise<void> {
  if (fresh || (home && home !== readFor)) reading = undefined
  reading ??= (async () => {
    readFor = home
    const own = `${disk.root}/dimensions`
    const [builtIn, theirs] = await Promise.all([readFolder(disk, own, false), home ? readFolder(disk, ownFolder(home), true) : { found: [], problems: new Map<string, string>() }])
    problems.clear()
    for (const [key, why] of [...builtIn.problems, ...theirs.problems]) problems.set(key, why)
    const taken = new Set(builtIn.found.map(d => d.key))
    const mine = theirs.found.filter(d => {
      if (taken.has(d.key)) problems.set(d.key, `one of the mod's own is called ${d.key}: rename the folder`)
      return !taken.has(d.key)
    })
    const all = [...builtIn.found, ...mine].sort((a, b) => rank(a.key) - rank(b.key) || a.key.localeCompare(b.key))
    if (builtIn.found.length) dims = all
    else reading = undefined // tried again at the next draw
  })()
  return reading
}

/** Each dimension in one folder whose dimension.json is good; why the others were left out. */
async function readFolder(disk: Disk, folder: string, mine: boolean) {
  const left = new Map<string, string>()
  const entries = await disk.list(folder).catch(() => [])
  const found = await Promise.all(entries.map(async f => {
    if (f.kind !== 'dir') return undefined
    if (f.isLink) return void left.set(f.name, 'a link: make it a folder')
    if (!isKey(f.name)) return void left.set(f.name, 'the folder name must be 2 to 20 of a-z, 0-9 and single dashes, starting with a letter')
    const text = await disk.text(`${folder}/${f.name}/dimension.json`, MAX_BYTES.meta + 1)
    if (text === undefined) return void left.set(f.name, 'it has no dimension.json')
    const meta = checkMeta(String(text))
    if (!meta.ok) return void left.set(f.name, `dimension.json: ${meta.why}`)
    return fromMeta(f.name, meta.value, `${folder}/${f.name}`, mine)
  }))
  return { found: found.filter(d => d !== undefined), problems: left }
}

const art = new Map<RtsTheme, Promise<void>>()
/** Reads a dimension's drawings, the first time it is shown. One that breaks the rules keeps its plain stand-in. */
export function loadArt(disk: Disk, dim: RtsTheme): Promise<void> {
  if (dim === FALLBACK) return Promise.resolve()
  let job = art.get(dim)
  if (!job) {
    job = readArt(disk, dim).then(done => { if (!done) art.delete(dim) }, () => void art.delete(dim))
    art.set(dim, job)
  }
  return job
}

/** False when no file could be read, and may be later. */
async function readArt(disk: Disk, dim: RtsTheme) {
  const texts = await Promise.all(ART.map(({ file, kind }) => disk.text(`${dim.dir}/${file}`, MAX_BYTES[kind] + 64)))
  if (texts.every(t => t === undefined)) return false
  const defsAt = ART.findIndex(a => a.kind === 'defs')
  const defs = texts[defsAt] === undefined ? undefined : checkArt('defs', dim.key, texts[defsAt]!)
  const ids = defs?.ok ? defs.value.ids : undefined
  const good = new Map<string, string>()
  ART.forEach(({ file, kind, optional }, i) => {
    const text = texts[i]
    if (text === undefined) {
      if (!optional) problems.set(`${dim.key}/${file}`, 'it is missing')
      return
    }
    const c = kind === 'defs' ? defs! : checkArt(kind, dim.key, text, ids)
    if (c.ok) good.set(file, c.value.art)
    else problems.set(`${dim.key}/${file}`, c.why)
  })
  const got = (file: string) => good.get(file)
  dim.map = got('map.svg')
  dim.boss = { ...dim.boss, art: got('boss.svg') ?? dim.boss.art }
  dim.sprite = {
    ...dim.sprite,
    defs: got('defs.svg') ?? '',
    main: got('main.svg') ?? dim.sprite.main,
    sub: got('helper.svg') ?? dim.sprite.sub,
    props: Object.fromEntries(ACTS.map(a => [a, got(`props/${a}.svg`) ?? ''])) as typeof dim.sprite.props,
  }
  return true
}

const sounds = new Map<string, Promise<string | undefined>>()
/**
 * One of a dimension's sounds: its file, and the clip to play. The dimension's own where it has a good one, else the
 * classic. A person's own is played from its bytes, as the engine plays files of the mod's own folder alone.
 */
export async function soundOf(disk: Disk, key: string, kind: (typeof SOUNDS)[number]): Promise<{ file: string; clip: AudioClip }> {
  const classic = `sounds/classic/${kind}.wav`
  const dim = dims.find(d => d.key === key)
  if (!dim || dim === FALLBACK) return { file: `${disk.root}/${classic}`, clip: { asset: classic } }
  const file = `${dim.dir}/sounds/${kind}.wav`
  let read = sounds.get(file)
  if (!read) {
    read = disk.bytes(file, MAX_BYTES.sound + 1).then(base64 => {
      if (base64 === undefined) return undefined
      const c = checkWav(Uint8Array.from(atob(base64), ch => ch.charCodeAt(0)))
      if (!c.ok) problems.set(`${key}/sounds/${kind}.wav`, c.why)
      return c.ok ? base64 : undefined
    }, () => undefined)
    sounds.set(file, read)
  }
  const base64 = await read
  if (base64 === undefined) return { file: `${disk.root}/${classic}`, clip: { asset: classic } }
  return { file, clip: dim.mine ? { base64, mime: 'audio/wav' } : { asset: `dimensions/${key}/sounds/${kind}.wav` } }
}

/** What `/portal dimensions` says of what was left out, a line each. */
export const problemLines = () => [...problems].map(([what, why]) => `  ${what}: ${why}`)
