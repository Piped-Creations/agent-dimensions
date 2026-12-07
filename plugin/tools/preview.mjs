// A page that shows a dimension folder: `node plugin/tools/preview.mjs <folder>`. Its map with the six areas marked, its
// characters, props and boss in a team color, and what the mod would refuse. Only art that passes the mod's checks is
// put on the page: a refused file is named, never drawn, so a folder from anyone is safe to look at.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

import { ACTS, ART, checkArt, checkMeta, checkWav, SOUNDS } from '../hooks/dimension-check.ts'

const dir = resolve(process.argv[2] ?? '')
if (!process.argv[2] || !existsSync(dir)) {
  console.error('Usage: node plugin/tools/preview.mjs <dimension folder>')
  process.exit(1)
}
const key = basename(dir)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const refused = []
const read = file => (existsSync(join(dir, file)) ? readFileSync(join(dir, file)) : undefined)

const metaText = read('dimension.json')
const meta = metaText ? checkMeta(metaText.toString('utf8')) : { ok: false, why: 'it is missing' }
if (!meta.ok) refused.push(['dimension.json', meta.why])
const m = meta.ok ? meta.value : undefined

const art = {}
let ids
for (const { file, kind, optional } of [...ART].sort((a, b) => (b.kind === 'defs') - (a.kind === 'defs'))) {
  const bytes = read(file)
  if (!bytes) { if (!optional) refused.push([file, 'it is missing']); continue }
  const c = checkArt(kind, key, bytes.toString('utf8'), ids)
  if (!c.ok) { refused.push([file, c.why]); continue }
  art[file] = c.value.art
  if (kind === 'defs') ids = c.value.ids
}
const sounds = []
for (const s of SOUNDS) {
  const bytes = read(`sounds/${s}.wav`)
  if (!bytes) continue
  const c = checkWav(new Uint8Array(bytes))
  if (c.ok) sounds.push([s, `data:audio/wav;base64,${bytes.toString('base64')}`])
  else refused.push([`sounds/${s}.wav`, c.why])
}

const [team = '#4a90d9', team2 = '#d9a04a'] = m?.team ?? []
const paint = s => s.replaceAll('{C}', team).replaceAll('{C2}', team2)
const small = (inner, label) => `<figure><svg viewBox="-40 -75 80 85" width="120" height="128">${art['defs.svg'] ?? ''}${paint(inner)}</svg><figcaption>${esc(label)}</figcaption></figure>`
const areas = m ? ACTS.map(a => {
  const z = m.areas[a]
  return `<ellipse cx="${z.x}" cy="${z.y}" rx="${z.rx}" ry="${z.ry}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="10 8"/><text x="${z.x}" y="${z.y + z.ry + 26}" text-anchor="middle" font-size="22" fill="#fff" stroke="#000" stroke-width="4" paint-order="stroke">${esc(`${z.icon} ${z.name} (${a})`)}</text>`
}).join('') : ''

const page = `<!doctype html><meta charset="utf-8"><title>${esc(m?.name ?? key)}: preview</title>
<style>body{font:15px system-ui,sans-serif;margin:24px;background:#16181d;color:#e8e8e8}h1{margin:0 0 4px}.map{max-width:1100px;width:100%;border-radius:8px;display:block}
figure{display:inline-block;margin:6px;text-align:center;background:#23262d;border-radius:8px;padding:6px}figcaption{font-size:13px;color:#aaa}
.bad{background:#4a1f1f;padding:10px 14px;border-radius:8px}.ok{color:#7fd17f}.sw{display:inline-block;width:22px;height:22px;border-radius:4px;margin-right:4px;vertical-align:middle}</style>
<h1>${esc(m?.name ?? key)}</h1><p>${m ? `by ${esc(m.author)} · boss: ${esc(m.boss.icon)} ${esc(m.boss.name)} · ` : ''}folder <code>${esc(key)}</code></p>
${refused.length ? `<div class="bad"><b>The mod would refuse:</b><ul>${refused.map(([f, w]) => `<li><code>${esc(f)}</code>: ${esc(w)}</li>`).join('')}</ul></div>` : '<p class="ok">Everything passes the mod\'s checks.</p>'}
<h2>Map</h2>${art['map.svg'] ? `<svg class="map" viewBox="0 0 1376 768">${art['map.svg'].replace(/^<svg[^>]*>|<\/svg>$/g, '')}${areas}</svg>` : '<p>No map to show.</p>'}
<h2>Team colors</h2><p>${(m?.team ?? []).map(c => `<span class="sw" style="background:${c}"></span>`).join('')}</p>
<h2>Characters, props and boss</h2>
${art['main.svg'] ? small(art['main.svg'], 'main') : ''}${art['helper.svg'] ? small(art['helper.svg'], 'helper') : ''}
${ACTS.map(a => (art[`props/${a}.svg`] && art['main.svg'] ? small(art['main.svg'] + art[`props/${a}.svg`], a) : '')).join('')}
${art['boss.svg'] ? small(art['boss.svg'], 'boss') : ''}
<h2>Sounds</h2>${sounds.length ? sounds.map(([s, src]) => `<p>${s} <audio controls src="${src}"></audio></p>`).join('') : '<p>None: the classic chimes play.</p>'}`

const out = join(tmpdir(), `agent-dimensions-preview-${key.replace(/[^a-z0-9-]/g, '_')}.html`)
writeFileSync(out, page)
console.log(`${refused.length ? `${refused.length} file(s) would be refused (listed on the page).\n` : ''}Open ${out}`)
