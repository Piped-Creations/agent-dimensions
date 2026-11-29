// The dashboard: one monitoring board of six panels, one per activity, each named for what it is and the tools
// that land there. Units stand on the panel's stage; the header above it stays clear.
const F = 'Segoe UI, system-ui, sans-serif'
const MONO = 'Consolas, ui-monospace, monospace'
const X0 = 13
const Y0 = 56
const W = 450
const H = 352
const HEAD = 84

// Line icons, drawn in a 24x24 box.
const ICON: Record<string, string> = {
  read: 'M12 6.5C9.5 4.6 6.5 4.2 3 4.6v13c3.5-.4 6.5 0 9 1.9 2.500-1.900 5.500-2.300 9-1.900v-13c-3.500-.400-6.500 0-9 1.900zM12 6.500v13',
  edit: 'M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500l3.500 3.500',
  run: 'M3 5h18v14H3zM7 10l3 2.500-3 2.500M12.500 15H17',
  web: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
  plan: 'M9.500 6h5v4h-5zM3.500 15h5v4h-5zM15.500 15h5v4h-5zM12 10v2.500M6 15v-2.500h12V15',
  idle: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.500V12l3 2',
}
const PANELS: [key: string, name: string, tools: string[], color: string][] = [
  ['read', 'Reading code', ['Read', 'Grep', 'Glob'], '#3bb8ff'],
  ['edit', 'Editing files', ['Edit', 'Write', 'NotebookEdit'], '#3bff6e'],
  ['run', 'Shell', ['Bash', 'PowerShell'], '#ff8a3b'],
  ['web', 'Web & MCP', ['WebSearch', 'WebFetch', 'MCP tools'], '#ffd23b'],
  ['plan', 'Planning & agents', ['Agent', 'Skill', 'Tasks'], '#c56bff'],
  ['idle', 'Idle', ['Waiting for you'], '#9aa4b0'],
]

const panel = ([key, name, tools, c]: (typeof PANELS)[number], i: number) => {
  const x = X0 + (i % 3) * W
  const y = Y0 + Math.floor(i / 3) * H
  let cx = x + 22
  const chips = key === 'idle' ? `<text x="${x + 38}" y="${y + 68}" font-size="17" fill="#8b949e">${tools[0]}</text>` : tools.map(t => {
    const w = Math.round(t.length * 8.3 + 18)
    const chip = `<rect x="${cx}" y="${y + 50}" width="${w}" height="24" rx="6" fill="#ffffff" fill-opacity=".05" stroke="#ffffff" stroke-opacity=".1"/><text x="${cx + w / 2}" y="${y + 67}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="#aab4c0">${t}</text>`
    cx += w + 8
    return chip
  }).join('')
  return `<g><rect x="${x + 22}" y="${y + 18}" width="5" height="24" rx="2.5" fill="${c}"/>` +
    `<text x="${x + 38}" y="${y + 40}" font-size="28" font-weight="700" fill="#f0f3f6">${name.replace('&', '&amp;')}</text>${chips}` +
    `<rect x="${x + W - 62}" y="${y + 18}" width="44" height="44" rx="10" fill="${c}" fill-opacity=".12" stroke="${c}" stroke-opacity=".3"/>` +
    `<path transform="translate(${x + W - 54} ${y + 26}) scale(1.1667)" d="${ICON[key]}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<rect x="${x + 12}" y="${y + HEAD}" width="${W - 24}" height="${H - HEAD - 12}" rx="10" fill="#1c2430"/>` +
    `<rect x="${x + 12}" y="${y + HEAD}" width="${W - 24}" height="${H - HEAD - 12}" rx="10" fill="url(#dashboard-dots)"/>` +
    `<ellipse cx="${x + W / 2}" cy="${y + HEAD + 128}" rx="190" ry="92" fill="url(#dashboard-g-${key})"/>` +
    `<ellipse cx="${x + W / 2}" cy="${y + HEAD + 128}" rx="172" ry="84" fill="none" stroke="${c}" stroke-opacity=".16"/>` +
    `<rect x="${x + 12.5}" y="${y + HEAD + 0.5}" width="${W - 25}" height="${H - HEAD - 13}" rx="10" fill="none" stroke="#ffffff" stroke-opacity=".07"/></g>`
}

const glow = ([key, , , c]: (typeof PANELS)[number]) =>
  `<radialGradient id="dashboard-g-${key}"><stop offset="0" stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`

export default `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1376 768" font-family="${F}"><defs>` +
  `<pattern id="dashboard-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.2" fill="#ffffff" fill-opacity=".09"/></pattern>` +
  PANELS.map(glow).join('') +
  `<style>.dashboard-live{animation:dashboard-pulse 2.4s ease-in-out infinite}@keyframes dashboard-pulse{50%{opacity:.35}}</style></defs>` +
  `<rect width="1376" height="768" fill="#0a0e14"/>` +
  // The top bar: the engine's status readout sits at its left.
  `<rect width="1376" height="44" fill="#10151d"/><rect y="44" width="1376" height="1" fill="#ffffff" fill-opacity=".08"/>` +
  `<circle cx="1296" cy="22" r="5" fill="#3bff6e" class="dashboard-live"/><text x="1310" y="28" font-size="17" font-weight="600" fill="#aab4c0">Live</text>` +
  // The board: one surface, so units cross from panel to panel over hairlines, not gaps.
  `<rect x="${X0}" y="${Y0}" width="${W * 3}" height="${H * 2}" rx="14" fill="#121821" stroke="#ffffff" stroke-opacity=".1"/>` +
  `<path d="M${X0 + W} ${Y0}v${H * 2}M${X0 + W * 2} ${Y0}v${H * 2}M${X0} ${Y0 + H}h${W * 3}" stroke="#ffffff" stroke-opacity=".08"/>` +
  PANELS.map(panel).join('') + `</svg>`
