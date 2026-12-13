// What a dimension's folder may hold. It is data that anyone may have written, so nothing is cleaned up: a file that
// is not plainly safe is refused, with the reason. Nothing here touches the disk or the engine, and nothing is imported:
// the mod and tools/check.mjs run this same file.

export const ACTS = ['read', 'edit', 'run', 'web', 'plan', 'idle'] as const
export type Act = (typeof ACTS)[number]

export type Area = { name: string; icon: string; x: number; y: number; rx: number; ry: number }
export type Meta = {
  name: string
  author: string
  /** The map names its own areas: no name pills over it. */
  plain?: boolean
  areas: Record<Act, Area>
  /** The sessions' colors. */
  team: string[]
  /** The portal's three rim colors, and the dark of its title screen. */
  portal: string[]
  boss: { name: string; icon: string }
}
export type ArtKind = 'map' | 'defs' | 'main' | 'helper' | 'prop' | 'boss'
export type Checked<T> = { ok: true; value: T } | { ok: false; why: string }

/** How every drawing opens: the SVG namespace, and nothing else, before its viewBox. */
const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg"'

const no = (why: string): { ok: false; why: string } => ({ ok: false, why })

/** A dimension's key is its folder's name: it ends up in commands, file paths and ids. */
export const isKey = (s: string) => /^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,19}$/.test(s) && !RESERVED.has(s)
// Words `/portal` gives its own meaning to, what the art shares a page with, and names Windows keeps for devices.
const RESERVED = new Set(['help', 'dimensions', 'generate', 'make', 'sound', 'notify', 'cards', 'chat', 'key', 'intro', 'updates', 'layout', 'menu', 'settings', 'window', 'town', 'village', 'beach', 'classic', 'boss', 'pt', 'sheet', 'con', 'prn', 'aux', 'nul'])

export const SOUNDS = ['alert', 'level', 'done', 'loot'] as const

/** Every file a folder may hold: its path, what kind of art it is, and whether it must be there. */
export const ART: readonly { file: string; kind: ArtKind; optional?: true }[] = [
  { file: 'map.svg', kind: 'map' },
  { file: 'defs.svg', kind: 'defs', optional: true },
  { file: 'main.svg', kind: 'main' },
  { file: 'helper.svg', kind: 'helper' },
  { file: 'boss.svg', kind: 'boss' },
  ...ACTS.map(a => ({ file: `props/${a}.svg`, kind: 'prop' as const })),
]

/** The most each file may weigh, in bytes. A map shares the pane's 131,072 characters with the units over it. */
export const MAX_BYTES = { meta: 8_000, map: 60_000, defs: 6_000, main: 6_000, helper: 6_000, prop: 3_000, boss: 6_000, sound: 200_000 }

// ---------------------------------------------------------------------------
// dimension.json
// ---------------------------------------------------------------------------
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
// Letters, digits, spaces and plain punctuation: no control characters (a terminal obeys those), no marks that reverse text.
const isName = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && /^[\p{L}\p{N}](?:[\p{L}\p{N} '&.,!?-]*[\p{L}\p{N}.!?])?$/u.test(v)
const isIcon = (v: unknown): v is string => typeof v === 'string' && v.length <= 8 && /^\p{Extended_Pictographic}(?:\u{FE0F}|\u{200D}\p{Extended_Pictographic}|\p{Emoji_Modifier})*$/u.test(v)
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
const within = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const extra = (o: Record<string, unknown>, allowed: string[]) => Object.keys(o).find(k => !allowed.includes(k))

export function checkMeta(text: string): Checked<Meta> {
  if (text.length > MAX_BYTES.meta) return no(`it is over ${MAX_BYTES.meta} characters`)
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return no('it is not valid JSON')
  }
  if (!isObject(v)) return no('it is not an object')
  const odd = extra(v, ['name', 'author', 'plain', 'areas', 'team', 'portal', 'boss'])
  if (odd !== undefined) return no(`"${odd.slice(0, 20)}" is not a setting`)
  if (!isName(v.name, 20)) return no('"name" must be 1 to 20 plain letters, digits and spaces')
  if (!isName(v.author, 40)) return no('"author" must be 1 to 40 plain letters, digits and spaces')
  if (v.plain !== undefined && typeof v.plain !== 'boolean') return no('"plain" must be true or false')
  if (!isObject(v.areas) || extra(v.areas, [...ACTS]) !== undefined) return no(`"areas" must be ${ACTS.join(', ')}`)
  const areas = {} as Record<Act, Area>
  for (const a of ACTS) {
    const z = v.areas[a]
    if (!isObject(z) || extra(z, ['name', 'icon', 'x', 'y', 'rx', 'ry']) !== undefined) return no(`area "${a}" must have name, icon, x, y, rx and ry`)
    if (!isName(z.name, 24)) return no(`area "${a}": "name" must be 1 to 24 plain letters, digits and spaces`)
    if (!isIcon(z.icon)) return no(`area "${a}": "icon" must be one emoji`)
    if (!within(z.x, 40, 1336) || !within(z.y, 80, 740)) return no(`area "${a}" must be on the map: x 40 to 1336, y 80 to 740`)
    if (!within(z.rx, 40, 200) || !within(z.ry, 15, 120)) return no(`area "${a}" must be rx 40 to 200, ry 15 to 120`)
    areas[a] = { name: z.name, icon: z.icon, x: z.x, y: z.y, rx: z.rx, ry: z.ry }
  }
  if (!Array.isArray(v.team) || v.team.length < 4 || v.team.length > 8 || !v.team.every(isColor)) return no('"team" must be 4 to 8 colors like "#c0392b"')
  if (new Set(v.team).size !== v.team.length) return no('"team" has the same color twice')
  if (!Array.isArray(v.portal) || v.portal.length !== 4 || !v.portal.every(isColor)) return no('"portal" must be 4 colors like "#c0392b"')
  if (!isObject(v.boss) || extra(v.boss, ['name', 'icon']) !== undefined || !isName(v.boss.name, 20) || !isIcon(v.boss.icon)) return no('"boss" must have a name of 1 to 20 plain letters and one emoji as its icon')
  return {
    ok: true,
    value: {
      name: v.name, author: v.author, ...(v.plain ? { plain: true } : {}), areas,
      team: v.team as string[], portal: v.portal as string[], boss: { name: v.boss.name, icon: v.boss.icon },
    },
  }
}

// ---------------------------------------------------------------------------
// The drawings: a small subset of SVG, parsed strictly. No scripts, events, links, pictures, fonts or anything from
// outside the file; every id, class and animation is the dimension's own, so it can't reach the rest of the pane.
// ---------------------------------------------------------------------------
const TAGS = new Set(['svg', 'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'use', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'filter', 'feGaussianBlur', 'text', 'tspan', 'style'])
const ATTRS = new Set([
  'id', 'class', 'style', 'transform', 'd', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'width', 'height', 'offset',
  'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'color', 'opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit',
  'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'spreadMethod', 'patternUnits', 'patternTransform', 'clip-path', 'filter', 'stdDeviation',
  'href', 'font-size', 'font-family', 'font-weight', 'font-style', 'text-anchor', 'letter-spacing',
])
// The overlay moves these parts of a unit itself: they are the only classes art may share with it.
const LIMBS = new Set(['body', 'legA', 'legB', 'act'])
const CSS_PROPS = new Set([
  'transform', 'transform-origin', 'transform-box', 'opacity', 'fill', 'stroke', 'stroke-dashoffset', 'stroke-dasharray',
  'animation', 'animation-delay', 'animation-duration', 'animation-timing-function', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode',
])
const CSS_CALLS = new Set(['translate', 'translateX', 'translateY', 'scale', 'scaleX', 'scaleY', 'rotate', 'skewX', 'skewY', 'cubic-bezier', 'steps', 'rgb', 'rgba'])
const PAINT_CALLS = new Set(['translate', 'scale', 'rotate', 'skewX', 'skewY', 'matrix', 'rgb', 'rgba'])
const MAX_NODES = 1_200
/** Counting every copy a `<use>` makes: a few lines of nested ones could ask for millions. */
const MAX_DRAWN = 6_000
const MAX_DEPTH = 24
/** The shortest an animation may take, and one that fades or changes color: those flash. */
const MIN_SECONDS = 0.15
const MIN_FADE_SECONDS = 0.4

type Node = { tag: string; attrs: Map<string, string>; kids: Node[]; text: string }

/** Art's source as a tree, or why it is refused. */
function parse(src: string): Checked<Node> {
  if (/[^\P{C}\n\r\t]|[\p{Zl}\p{Zp}]/u.test(src)) return no('it has control or invisible characters')
  if (/<[!?]/.test(src)) return no('comments, doctypes and instructions are not allowed')
  if (/\\/.test(src)) return no('backslashes are not allowed')
  if (/&(?!(?:amp|lt|gt|quot|apos);)/.test(src)) return no('only &amp; &lt; &gt; &quot; and &apos; are allowed')
  const token = /<\/([A-Za-z]+)\s*>|<([A-Za-z]+)((?:\s+[A-Za-z][A-Za-z0-9-]*\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*(\/?)>|([^<>]+)/y
  const top: Node = { tag: '', attrs: new Map(), kids: [], text: '' }
  const open = [top]
  let count = 0
  let at = 0
  while (at < src.length) {
    token.lastIndex = at
    const m = token.exec(src)
    if (!m) return no(`it is not well formed near "${src.slice(at, at + 30).replace(/\s+/g, ' ')}"`)
    at = token.lastIndex
    const node = open[open.length - 1]!
    if (m[5] !== undefined) {
      if (m[5].trim() && node.tag !== 'text' && node.tag !== 'tspan' && node.tag !== 'style') return no('there is text outside <text>')
      node.text += m[5]
    } else if (m[1] !== undefined) {
      if (node.tag !== m[1]) return no(`</${m[1]}> closes nothing`)
      open.pop()
    } else {
      const tag = m[2]!
      if (!TAGS.has(tag)) return no(`<${tag.slice(0, 24)}> is not allowed`)
      if (++count > MAX_NODES) return no(`it has over ${MAX_NODES} shapes`)
      const attrs = new Map<string, string>()
      for (const a of m[3]!.matchAll(/([A-Za-z][A-Za-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        if (attrs.has(a[1]!)) return no(`${a[1]} is there twice on <${tag}>`)
        attrs.set(a[1]!, a[2] ?? a[3] ?? '')
      }
      const child: Node = { tag, attrs, kids: [], text: '' }
      node.kids.push(child)
      if (!m[4]) {
        open.push(child)
        if (open.length > MAX_DEPTH) return no(`it nests over ${MAX_DEPTH} deep`)
      }
    }
  }
  if (open.length > 1) return no(`<${open[open.length - 1]!.tag}> is never closed`)
  if (top.kids.length !== 1 || top.kids[0]!.tag !== 'svg' || top.text.trim()) return no('it must be one <svg>')
  return { ok: true, value: top.kids[0]! }
}

const callsIn = (v: string) => [...v.matchAll(/([A-Za-z-]+)\s*\(/g)].map(m => m[1]!)

/** Style rules: the dimension's own classes, moving and fading. */
function checkCss(css: string, key: string): string | undefined {
  if (/\/\*|&|["']/.test(css)) return 'comments, quotes and & are not allowed in <style>'
  const own = `${key}-`
  // Blocks: `selector{...}`, with one level of nesting for @keyframes and the reduced-motion @media.
  const names = new Map<string, number>() // each animation played, and its shortest time
  const declarations = (body: string, keyframe: boolean): string | undefined => {
    for (const d of body.split(';')) {
      if (!d.trim()) continue
      const m = /^\s*([a-z-]+)\s*:\s*([^:;{}@<>]+?)\s*$/.exec(d)
      if (!m) return `"${d.trim().slice(0, 30)}" is not a declaration`
      const [, prop, value] = m as unknown as [string, string, string]
      if (!CSS_PROPS.has(prop)) return `"${prop}" is not allowed in <style>`
      if (/!/.test(value)) return '!important is not allowed'
      for (const c of callsIn(value)) if (!CSS_CALLS.has(c)) return `${c}() is not allowed in <style>`
      let shortest = Infinity
      if (prop === 'animation' || prop === 'animation-duration') {
        if (keyframe) return `"${prop}" is not allowed in @keyframes`
        for (const one of value.replace(/\([^)]*\)/g, '').split(',')) {
          const t = /(?:^|\s)(-?\d*\.?\d+)(m?s)(?=\s|$)/.exec(one)
          const secs = t ? Number(t[1]) * (t[2] === 'ms' ? 0.001 : 1) : undefined
          const least = prop === 'animation' ? MIN_SECONDS : MIN_FADE_SECONDS
          if (secs !== undefined && secs < least) return `animations must take ${least} s or more`
          if (secs !== undefined) shortest = Math.min(shortest, secs)
          if (prop === 'animation' && one.trim() !== 'none' && !t) return 'an animation must say how long it takes'
        }
      }
      if (prop === 'animation') {
        const word = value.trim().split(/\s+/)[0]!
        if (word !== 'none' && !word.startsWith(own)) return `animations must be named first, starting with "${own}"`
        if (word !== 'none') names.set(word, Math.min(names.get(word) ?? Infinity, shortest))
        if (value.replace(/\([^)]*\)/g, '').includes(',')) return 'one animation to a class'
      }
    }
    return undefined
  }
  const made = new Map<string, boolean>() // each @keyframes, and whether it fades or changes color
  const rules = (text: string, media: boolean): string | undefined => {
    let left = text.trim()
    while (left) {
      const brace = left.indexOf('{')
      if (brace < 0) return `"${left.slice(0, 30)}" is not a rule`
      const head = left.slice(0, brace).trim()
      if (head.startsWith('@')) {
        // Its end: where its braces balance.
        let depth = 0
        let end = -1
        for (let i = brace; i < left.length; i++) {
          if (left[i] === '{') depth++
          else if (left[i] === '}' && --depth === 0) { end = i; break }
        }
        if (end < 0) return 'a { is never closed'
        const body = left.slice(brace + 1, end)
        left = left.slice(end + 1).trim()
        const frames = /^@keyframes\s+([A-Za-z0-9_-]+)$/.exec(head)
        if (frames && !media) {
          if (!frames[1]!.startsWith(own)) return `@keyframes must be named "${own}..."`
          if (made.has(frames[1]!)) return `@keyframes ${frames[1]} is there twice`
          made.set(frames[1]!, /(?:opacity|fill|stroke)\s*:/.test(body))
          const steps = [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
          if (body.replace(/[^{}]+\{[^{}]*\}/g, '').trim()) return `@keyframes ${frames[1]} is not well formed`
          for (const st of steps) {
            if (!/^\s*(?:from|to|\d{1,3}(?:\.\d+)?%)(?:\s*,\s*(?:from|to|\d{1,3}(?:\.\d+)?%))*\s*$/.test(st[1]!)) return `@keyframes ${frames[1]} has an odd step`
            const bad = declarations(st[2]!, true)
            if (bad) return bad
          }
        } else if (!media && /^@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/.test(head)) {
          const bad = rules(body, true)
          if (bad) return bad
        } else return `${head.slice(0, 24)} is not allowed`
        continue
      }
      const end = left.indexOf('}', brace)
      if (end < 0) return 'a { is never closed'
      for (const sel of head.split(',')) if (!new RegExp(`^\\.${own}[A-Za-z0-9_-]+(?: \\.${own}[A-Za-z0-9_-]+)?$`).test(sel.trim())) return `a rule must be for a class named ".${own}...": not "${sel.trim().slice(0, 24)}"`
      const bad = declarations(left.slice(brace + 1, end), false)
      if (bad) return bad
      left = left.slice(end + 1).trim()
    }
    return undefined
  }
  const bad = rules(css, false)
  if (bad) return bad
  for (const [name, secs] of names) {
    if (!made.has(name)) return `there is no @keyframes ${name}`
    if (made.get(name) && secs < MIN_FADE_SECONDS) return `${name} fades or changes color: it must take ${MIN_FADE_SECONDS} s or more`
  }
  return undefined
}

/**
 * One drawing. The answer is what the mod draws: a map whole, anything else without its `<svg>`.
 * `defIds`: the ids the dimension's defs.svg defines, which its other art may use.
 */
export function checkArt(kind: ArtKind, key: string, text: string, defIds: ReadonlySet<string> = new Set()): Checked<{ art: string; ids: Set<string> }> {
  if (!isKey(key)) return no('the folder is not named like a dimension')
  const max = MAX_BYTES[kind]
  const src = text.trim()
  if (src.length > max) return no(`it is over ${max} characters`)
  const parsed = parse(src)
  if (!parsed.ok) return parsed
  const root = parsed.value
  const own = `${key}-`
  const small = kind !== 'map' && kind !== 'defs'

  // The outside: exactly this, so what is drawn is drawn at the size the rest expects.
  const box = root.attrs.get('viewBox')
  if ('<svg xmlns="' + root.attrs.get('xmlns') + '"' !== SVG_OPEN || root.attrs.size !== 2 || box !== (kind === 'map' ? '0 0 1376 768' : '-40 -75 80 85')) {
    return no('it must open with ' + SVG_OPEN + ' viewBox="' + (kind === 'map' ? '0 0 1376 768' : '-40 -75 80 85') + '">, and nothing more')
  }

  const ids = new Map<string, Node>()
  const refs: string[] = []
  let filters = 0
  let css = ''
  const visit = (n: Node): string | undefined => {
    if (n.tag === 'svg') return 'an <svg> inside another is not allowed'
    if (n.tag === 'style') {
      if (kind !== 'map' && kind !== 'boss') return '<style> is for the map and the boss'
      if (n.attrs.size || n.kids.length) return '<style> must hold only rules'
      css += n.text
      return undefined
    }
    if ((n.tag === 'text' || n.tag === 'tspan') && kind !== 'map') return '<text> is for the map'
    if ((n.tag === 'text' || n.tag === 'tspan') && n.text.trim().length > 24) return 'a <text> is over 24 characters'
    if (n.tag === 'filter' && ++filters > 1) return 'one filter at most'
    for (const [a, v] of n.attrs) {
      if (!ATTRS.has(a)) return `${a.slice(0, 24)} is not allowed on <${n.tag}>`
      if (v.length > (a === 'd' || a === 'points' ? 12_000 : 200)) return `${a} is too long`
      if (a === 'id') {
        if (small) return 'ids are for the map and defs.svg'
        if (!new RegExp(`^${own}[A-Za-z0-9_-]+$`).test(v)) return `ids must start with "${own}": not "${v.slice(0, 24)}"`
        if (ids.has(v) || defIds.has(v)) return `the id ${v} is there twice`
        ids.set(v, n)
      } else if (a === 'class') {
        for (const c of v.split(/\s+/)) if (c && !(small && LIMBS.has(c)) && !new RegExp(`^${own}[A-Za-z0-9_-]+$`).test(c)) return `classes must start with "${own}": not "${c.slice(0, 24)}"`
      } else if (a === 'style') {
        if (!/^animation-delay:-?\d{1,3}(?:\.\d+)?s$/.test(v)) return 'style may only set an animation-delay, like "animation-delay:-2s"'
      } else if (a === 'href') {
        const id = /^#([A-Za-z0-9_-]+)$/.exec(v)?.[1]
        if (n.tag !== 'use' || !id) return 'href may only be a <use> of something in the file'
        refs.push(id)
      } else {
        // Paint and the like: plain values, the team's colors, and references within the file.
        const left = v.replace(/url\(#([A-Za-z0-9_-]+)\)/g, (_, id: string) => { refs.push(id); return '' })
        if (a === 'fill' || a === 'stroke' || a === 'stop-color') {
          if ((v === '{C}' || v === '{C2}') && small) continue
        }
        if (/[{}:;@%]/.test(left.replace(/(\d)%/g, '$1'))) return `${a}="${v.slice(0, 24)}" is not allowed`
        for (const c of callsIn(left)) if (!PAINT_CALLS.has(c)) return `${c}() is not allowed`
        for (const num of left.matchAll(/-?\d*\.?\d+(?:e-?\d+)?/gi)) {
          const size = Math.abs(Number(num[0]))
          if (!(size <= (small ? 200 : 6_000)) && !left.startsWith('#')) return `${a} has a number out of range`
        }
        if (a === 'stdDeviation' && !(Number(v) >= 0 && Number(v) <= 30)) return 'a blur must be 0 to 30'
        if (n.tag === 'pattern' && (a === 'width' || a === 'height') && !(Number(v) >= 2)) return 'a pattern must be 2 or more across'
        if (small && a === 'transform') for (const sc of left.matchAll(/scale\(([^)]*)\)|matrix\(([^)]*)\)/g)) {
          if (sc[2] !== undefined) return 'matrix() is not allowed on small art'
          if (sc[1]!.trim().split(/[\s,]+/).some(x => !(Math.abs(Number(x)) <= 2))) return 'small art may not be scaled past 2'
        }
      }
    }
    if (n.tag === 'pattern' && (!n.attrs.has('width') || !n.attrs.has('height'))) return 'a pattern must have a width and a height'
    for (const k of n.kids) {
      const bad = visit(k)
      if (bad) return bad
    }
    return undefined
  }
  for (const k of root.kids) {
    if (kind === 'defs' && k.tag !== 'linearGradient' && k.tag !== 'radialGradient' && k.tag !== 'pattern' && k.tag !== 'clipPath' && k.tag !== 'g' && k.tag !== 'path') return no(`<${k.tag}> is not for defs.svg`)
    const bad = visit(k)
    if (bad) return no(bad)
  }
  const bad = checkCss(css, key)
  if (bad) return no(bad)
  for (const r of refs) if (!ids.has(r) && !defIds.has(r)) return no(`#${r.slice(0, 24)} is not in the file`)

  // How much is drawn in the end, every copy counted; a drawing that copies itself never ends.
  const memo = new Map<Node, number>()
  const busy = new Set<Node>()
  const drawn = (n: Node): number => {
    const had = memo.get(n)
    if (had !== undefined) return had
    if (busy.has(n)) return Infinity
    busy.add(n)
    let total = 1
    for (const k of n.kids) total += drawn(k)
    for (const [, v] of n.attrs) for (const m of v.matchAll(/^#([A-Za-z0-9_-]+)$|url\(#([A-Za-z0-9_-]+)\)/g)) {
      const to = ids.get(m[1] ?? m[2]!)
      if (to) total += drawn(to)
    }
    busy.delete(n)
    memo.set(n, total)
    return total
  }
  if (!(drawn(root) <= MAX_DRAWN)) return no(`it draws over ${MAX_DRAWN} shapes, counting copies`)

  const art = kind === 'map' ? src : src.slice(src.indexOf('>') + 1, src.lastIndexOf('</svg')).trim()
  return { ok: true, value: { art, ids: new Set(ids.keys()) } }
}

// ---------------------------------------------------------------------------
// Sounds: a short, plain WAV.
// ---------------------------------------------------------------------------
export function checkWav(bytes: Uint8Array): Checked<true> {
  if (bytes.length > MAX_BYTES.sound) return no(`it is over ${MAX_BYTES.sound} bytes`)
  if (bytes.length < 44) return no('it is not a WAV file')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const word = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (word(0) !== 'RIFF' || word(8) !== 'WAVE') return no('it is not a WAV file')
  if (view.getUint32(4, true) + 8 !== bytes.length) return no('its size is wrong')
  let rate = 0
  let data = -1
  let at = 12
  while (at + 8 <= bytes.length) {
    const id = word(at)
    const size = view.getUint32(at + 4, true)
    if (at + 8 + size > bytes.length) return no('a part of it is cut short')
    if (id === 'fmt ') {
      if (rate || size !== 16) return no('it must be plain PCM')
      const channels = view.getUint16(at + 10, true)
      const hz = view.getUint32(at + 12, true)
      const bits = view.getUint16(at + 22, true)
      if (view.getUint16(at + 8, true) !== 1 || (channels !== 1 && channels !== 2) || (bits !== 8 && bits !== 16) || hz < 8_000 || hz > 48_000) return no('it must be plain PCM: 8 or 16 bit, mono or stereo, 8 to 48 kHz')
      rate = view.getUint32(at + 16, true)
      if (rate !== (hz * channels * bits) / 8 || view.getUint16(at + 20, true) !== (channels * bits) / 8) return no('its format does not add up')
    } else if (id === 'data') {
      if (data >= 0) return no('it has its sound twice')
      data = size
    } else return no('it may hold only its format and its sound')
    at += 8 + size + (size % 2)
  }
  if (at !== bytes.length || !rate || data <= 0) return no('it is not a whole WAV file')
  if (data / rate > 3) return no('it is over 3 seconds')
  return { ok: true, value: true }
}
