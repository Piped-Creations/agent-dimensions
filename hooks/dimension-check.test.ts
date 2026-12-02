import { expect, test } from 'claude-code/testing'

import { listed, served } from './dimension-fixture'

import { ART, checkArt, checkMeta, checkWav, isKey } from './dimension-check'
import type { ArtKind } from './dimension-check'
import { METAS } from './dimension-fixture'

const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1376 768">'
const SMALL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -75 80 85">'
const map = (inner: string) => checkArt('map', 'moon', `${HEAD}${inner}</svg>`)
const unit = (inner: string, kind: ArtKind = 'main') => checkArt(kind, 'moon', `${SMALL}${inner}</svg>`)
const refused = (c: { ok: boolean }, what: string) => expect([what, c.ok]).toEqual([what, false])

test('plain art passes', () => {
  expect(map('<style>@keyframes moon-turn{to{transform:rotate(9deg)}}.moon-a{animation:moon-turn 3s linear infinite}@media(prefers-reduced-motion:reduce){.moon-a{animation:none}}</style><defs><linearGradient id="moon-sky"><stop offset="0" stop-color="#123456"/></linearGradient></defs><rect width="1376" height="768" fill="url(#moon-sky)"/><g class="moon-a" style="animation-delay:-2s"><path id="moon-p" d="M0 0L5 5Z"/></g><use href="#moon-p" x="4"/><text x="4" y="4">Sign</text>').ok).toBe(true)
  const c = unit('<g class="body"><path class="legA" d="M0 0L5 5Z" fill="{C}" stroke="{C2}"/></g>')
  expect(c.ok && c.value.art).toBe('<g class="body"><path class="legA" d="M0 0L5 5Z" fill="{C}" stroke="{C2}"/></g>')
})

test('art that could run, load or link to anything is refused', () => {
  for (const bad of [
    '<script>alert(1)</script>', '<SCRIPT/>', '<g onload="alert(1)"/>', '<g onclick="x"/>', '<foreignObject><p/></foreignObject>', '<iframe src="x"/>',
    '<image href="http://x.example/a.png"/>', '<image href="data:image/png;base64,AA"/>', '<a href="https://x.example"><path d="M0 0"/></a>', '<a href="javascript:alert(1)"/>',
    '<use href="http://x.example/a.svg#b"/>', '<use href="data:image/svg+xml,x#y"/>', '<use xlink:href="#moon-a"/>', '<use href="#elsewhere"/>', '<path href="#moon-a"/>',
    '<rect fill="url(http://x.example/a)"/>', '<rect fill="url( #moon-a)"/>', '<rect fill="url(\'#moon-a\')"/>', '<rect fill="URL(http://x.example)"/>', '<rect filter="url(https://x.example/#f)"/>', '<rect fill="image-set(x)"/>', '<rect fill="var(--x)"/>',
    '<animate attributeName="href" to="javascript:alert(1)"/>', '<set attributeName="onload" to="x"/>', '<animateTransform/>', '<feImage href="http://x.example"/>', '<mask id="moon-m"/>', '<marker/>', '<switch/>', '<metadata/>', '<title>x</title>', '<video/>', '<audio/>', '<link href="x"/>', '<svg/>',
    '<!-- x -->', '<!DOCTYPE svg>', '<![CDATA[x]]>', '<?xml-stylesheet href="x"?>', '&#x3c;script&#x3e;', '<rect fill="&#106;avascript:x"/>', '&xxe;', '<rect fill="\\75rl(x)"/>',
    '<rect style="background:url(http://x.example)"/>', '<rect style="animation-delay:-2s;fill:red"/>', '<rect style="position:fixed"/>', '<g xmlns:x="y"/>', '<g x:href="y"/>', '<g tabindex="1"/>', '<g data-x="1"/>', '<g href="#moon-a"/>',
    '<rect fill=red/>', '<rect fill="a"fill="b"/>', '<rect fill="a" fill="b"/>', '<rect', '<g>', '</g>', '<g></path>', 'words', '<rect fill="<"/>', '<text>\u202egro.live</text>', '<text>a\u0007b</text>', '<text>\u001b[2J</text>', '<text>log in at somewhere dot com now</text>',
  ]) refused(map(bad), bad)
  for (const bad of ['<style>.moon-a{opacity:0}</style>', '<text>x</text>', '<g id="moon-a"/>', '<g transform="scale(40)"/>', '<g transform="matrix(40 0 0 40 0 0)"/>', '<rect width="9000" height="9000"/>', '<path d="M-5000 0H9000"/>', '<rect fill="{C}{C2}"/>', '<rect fill="{X}"/>']) refused(unit(bad), bad)
  refused(unit('<rect width="5" height="5"/>', 'defs'), 'a shape in defs.svg')
  for (const bad of ['', '<svg/>', '<html/>', `${HEAD}</svg>${HEAD}</svg>`, `${HEAD}</svg>x`, `x${HEAD}</svg>`, HEAD, HEAD.replace('>', ' onload="x">') + '</svg>', HEAD.replace('>', ' width="1">') + '</svg>', `${SMALL}</svg>`]) refused(checkArt('map', 'moon', bad), bad)
})

test('style may only move and fade the dimension\'s own parts', () => {
  for (const css of [
    '*{opacity:0}', 'svg{opacity:0}', 'text{opacity:0}', '.lbl{opacity:0}', '.hud{opacity:0}', '#mark{opacity:0}', ':root{--c:red}', '.moon-a,.lbl{opacity:0}', '.moon-a .lbl{opacity:0}', '.moon-a *{opacity:0}', '.moon-a:hover{opacity:0}', '.moon-a~.lbl{opacity:0}', '.moon-a>g{opacity:0}', '.moonx{opacity:0}', '[class]{opacity:0}',
    '@import url(http://x.example);', '@import "x";', '@font-face{font-family:x;src:url(http://x.example)}', '@media screen{.moon-a{opacity:0}}', '@supports(x:y){}', '@charset "x";', '@namespace x;', '@keyframes bob{to{opacity:0}}', '@keyframes moon-a{to{opacity:0}', '@keyframes moon-a{to{animation:moon-a 1s}}', '@keyframes moon-a{to{opacity:0}}@keyframes moon-a{to{opacity:1}}',
    '.moon-a{fill:url(#x)}', '.moon-a{fill:url(http://x.example)}', '.moon-a{background:red}', '.moon-a{content:"x"}', '.moon-a{position:fixed}', '.moon-a{filter:blur(99px)}', '.moon-a{--c:red}', '.moon-a{fill:var(--c)}', '.moon-a{opacity:0!important}', '.moon-a{behavior:url(x)}', '.moon-a{cursor:url(x)}', '.moon-a{transform:translate(env(x))}', '.moon-a{fill:image(x)}', '.moon-a{opacity:0', 'opacity:0}', '.moon-a{opacity:0;}}', '/* x */', '.moon-a{fill:\\72 ed}', '.moon-a{color:red}', '.moon-a{will-change:transform}',
    '.moon-a{animation:gate 1s}', '.moon-a{animation:moon-none 1s}', '@keyframes moon-f{to{opacity:0}}.moon-a{animation:moon-f .1s infinite}', '@keyframes moon-f{to{opacity:0}}.moon-a{animation:moon-f .3s infinite}', '@keyframes moon-f{to{fill:red}}.moon-a{animation:moon-f 200ms infinite}', '@keyframes moon-t{to{transform:none}}.moon-a{animation:moon-t .05s infinite}', '@keyframes moon-f{to{opacity:0}}.moon-a{animation:moon-f 2s infinite}.moon-b .moon-a{animation-duration:.1s}', '@keyframes moon-f{to{opacity:0}}.moon-a{animation:moon-f infinite}', '@keyframes moon-f{to{opacity:0}}.moon-a{animation:moon-f 1s,gate 1s}',
  ]) refused(map(`<style>${css}</style>`), css)
  refused(map('<style media="x">.moon-a{opacity:0}</style>'), 'a style with an attribute')
})

test('art that would freeze the pane is refused', () => {
  // Each copies the one before ten times over: a few lines, ten billion shapes.
  let bomb = '<path id="moon-0" d="M0 0L1 1"/>'
  for (let i = 1; i <= 10; i++) bomb += `<g id="moon-${i}">${`<use href="#moon-${i - 1}"/>`.repeat(10)}</g>`
  refused(map(bomb), 'a use bomb')
  refused(map('<g id="moon-a"><use href="#moon-b"/></g><g id="moon-b"><use href="#moon-a"/></g>'), 'a use loop')
  refused(map('<g id="moon-a"><use href="#moon-a"/></g>'), 'a use of itself')
  refused(map('<pattern id="moon-p" width="1" height="1"><rect fill="url(#moon-p)"/></pattern>'), 'a pattern in itself')
  refused(map('<pattern id="moon-p" width=".01" height=".01"/>'), 'a tiny pattern')
  refused(map('<pattern id="moon-p"/>'), 'a pattern with no size')
  refused(map('<filter id="moon-f"><feGaussianBlur stdDeviation="500"/></filter>'), 'a huge blur')
  refused(map('<filter id="moon-f"/><filter id="moon-g"/>'), 'two filters')
  refused(map('<rect x="1e300"/>'), 'a huge number')
  refused(map('<g>'.repeat(40) + '</g>'.repeat(40)), 'deep nesting')
  refused(map('<path d="M0 0"/>'.repeat(1300)), 'too many shapes')
  refused(map(`<path d="${'M0 0'.repeat(5000)}"/>`), 'a long path')
  refused(map(' '.repeat(70_000)), 'a big file')
  // Odd text takes no time to refuse.
  const from = Date.now()
  for (const s of ['<g '.repeat(20_000), `<g a="${'x'.repeat(50_000)}`, `<style>${'{'.repeat(50_000)}</style>`, `<style>${'@keyframes moon-a{'.repeat(3000)}</style>`, `<rect fill="${'('.repeat(50_000)}"/>`, `<g ${'a="b" '.repeat(9000)}`]) refused(map(s), s.slice(0, 20))
  expect(Date.now() - from).toBeLessThan(2000)
})

test('a dimension.json of the wrong shape is refused', () => {
  const reef = METAS.reef!
  expect(checkMeta(JSON.stringify(reef))).toEqual({ ok: true, value: reef })
  for (const meta of Object.values(METAS)) expect(checkMeta(JSON.stringify(meta)).ok).toBe(true)
  const { areas, ...rest } = reef
  for (const bad of [
    {}, [], null, 5, { ...rest }, { ...reef, name: '' }, { ...reef, name: 'x'.repeat(21) }, { ...reef, name: '<b>Reef</b>' }, { ...reef, name: 'Reef\u001b[2J' }, { ...reef, name: 'Reef\n' }, { ...reef, name: '\u202eReef' }, { ...reef, name: ' Reef' }, { ...reef, name: 'a"b' }, { ...reef, name: "a`$(x)" }, { ...reef, name: 7 },
    { ...reef, author: '' }, { ...reef, hook: 'x' }, { ...reef, __proto__x: 1 }, { ...reef, plain: 'yes' }, { ...reef, team: ['#fff'] }, { ...reef, team: ['red', 'blue', 'green', 'pink'] }, { ...reef, team: [...reef.team.slice(0, 3), '#000000}*{opacity:0'] }, { ...reef, team: Array(4).fill('#000000') }, { ...reef, portal: reef.portal.slice(1) }, { ...reef, boss: { name: 'x' } }, { ...reef, boss: { name: 'Shark', icon: '<b>' } }, { ...reef, boss: { name: 'Shark', icon: '🦈🦈' } },
    { ...reef, areas: { ...areas, extra: areas.read } }, { ...reef, areas: { ...areas, read: { ...areas.read, x: 9999 } } }, { ...reef, areas: { ...areas, read: { ...areas.read, x: '5' } } }, { ...reef, areas: { ...areas, read: { ...areas.read, icon: 'ab' } } }, { ...reef, areas: { ...areas, read: { ...areas.read, name: 'a'.repeat(25) } } }, { ...reef, areas: { ...areas, read: undefined } },
  ]) refused(checkMeta(JSON.stringify(bad)), JSON.stringify(bad).slice(0, 60))
  for (const bad of ['', '{', '{"__proto__":{"name":"x"}}', ' '.repeat(9000)]) refused(checkMeta(bad), bad.slice(0, 20))
})

test('a folder is named with a-z, 0-9 and -', () => {
  for (const good of ['reef', 'neon', 'moon-base', 'a2']) expect([good, isKey(good)]).toEqual([good, true])
  for (const bad of ['', 'a', 'Reef', '..', '../x', 'a/b', 'a\\b', 'a b', "a'b", 'a;b', 'a$b', '-a', 'a-', 'a--b', 'a.b', 'x'.repeat(21), 'help', 'sound', 'con', 'nul', 'classic', 'a\n', 'réef']) expect([bad, isKey(bad)]).toEqual([bad, false])
  for (const { file, kind } of ART) refused(checkArt(kind, '../x', `${SMALL}</svg>`), file)
})

test('a sound is a short plain WAV', () => {
  const wav = (more: { format?: number; rate?: number; bytes?: number; id?: string; tail?: number } = {}) => {
    const { format = 1, rate = 16_000, bytes = 3200, id = 'RIFF', tail = 0 } = more
    const b = new Uint8Array(44 + bytes + tail)
    const v = new DataView(b.buffer)
    const put = (at: number, s: string) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0) })
    put(0, id); v.setUint32(4, 36 + bytes, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, format, true); v.setUint16(22, 1, true)
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, bytes, true)
    return b
  }
  expect(checkWav(wav()).ok).toBe(true)
  for (const bad of [new Uint8Array(0), new Uint8Array(100), wav({ format: 85 }), wav({ rate: 4000 }), wav({ rate: 192_000 }), wav({ bytes: 0 }), wav({ bytes: 120_000 }), wav({ bytes: 300_000 }), wav({ id: 'MZ\u0090\u0000' }), wav({ tail: 50 }), wav().slice(0, 60)]) refused(checkWav(bad), `${bad.length} bytes`)
})

test("a person's own dimensions: listed after the mod's, with what was left out and why", async ($, on) => {
  const own = '/home/t/.claude/village/dimensions'
  const meta = JSON.stringify({ ...METAS.reef!, name: 'Moon Base' })
  const files: Record<string, string> = {
    'moon/dimension.json': meta,
    'moon/map.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1376 768"><script>alert(1)</script></svg>',
    'neon/dimension.json': meta,
    'odd/dimension.json': '{"name":"x"}',
  }
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('env.get', (_, e) => ({ value: JSON.stringify(e).includes('OS') ? undefined : '/home/t' }) as never)
  on('fs.write', () => ({ value: undefined }) as never)
  on('store.get', () => ({ value: undefined }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  // The engine hands paths on in the platform's own form.
  const pathOf = (e: unknown) => String((e as { path?: string }).path).replace(/\\/g, '/').replace(/^[A-Z]:/, '')
  on('fs.list', (_, e) => {
    const path = pathOf(e)
    if (path === own) return { value: ['moon', 'neon', 'odd', 'Bad Name'].map(name => ({ name, kind: 'dir', size: 0, mtimeMs: 0, isLink: false })).concat([{ name: 'linked', kind: 'dir', size: 0, mtimeMs: 0, isLink: true }]) } as never
    return listed(e, { value: [] })
  })
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    return path.startsWith(`${own}/`) ? (files[path.slice(own.length + 1)] !== undefined ? { value: files[path.slice(own.length + 1)] } : { deny: 'no such file' }) as never : served(e)
  })
  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  const text = ((await $.command.run({ command: 'portal', args: 'dimensions' } as never)) as { text?: string }).text ?? ''
  expect(text).toContain('moon      Moon Base (yours)')
  expect(text.indexOf('Moon Base')).toBeGreaterThan(text.indexOf('Neon City'))
  expect(text).toContain("neon: one of the mod's own is called neon")
  expect(text).toContain('odd: dimension.json:')
  expect(text).toContain('Bad Name: the folder name must be')
  expect(text).toContain('linked: a link')
  expect(text).toContain('moon/map.svg: <script> is not allowed')
  expect(text).toContain('moon/main.svg: it is missing')
  expect(text).toContain(`Your own go in ${own}`)
  expect(((await $.command.run({ command: 'portal', args: 'moon' } as never)) as { text?: string }).text).toBe('Stepped through to Moon Base.')
})
