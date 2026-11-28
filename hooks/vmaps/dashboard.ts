// The dashboard: six plain panels, one per activity, each named for what it is and the tools that land there.
const PANELS: [x: number, y: number, name: string, tools: string, color: string][] = [
  [28, 60, 'Reading code', 'Read · Grep · Glob', '#3bb8ff'],
  [474, 60, 'Editing files', 'Edit · Write · NotebookEdit', '#3bff6e'],
  [920, 60, 'Shell', 'Bash · PowerShell', '#ff8a3b'],
  [28, 414, 'Web & MCP', 'WebSearch · WebFetch · MCP tools', '#ffd23b'],
  [474, 414, 'Planning & agents', 'Agent · Skill · Tasks', '#c56bff'],
  [920, 414, 'Idle', 'Waiting for you', '#9aa4b0'],
]
const W = 428
const H = 330

const panel = ([x, y, name, tools, c]: (typeof PANELS)[number]) =>
  `<g><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="14" fill="#161b22" stroke="${c}" stroke-opacity=".55" stroke-width="2"/>` +
  `<rect x="${x}" y="${y}" width="${W}" height="78" rx="14" fill="${c}" fill-opacity=".12"/>` +
  `<rect x="${x}" y="${y + 20}" width="6" height="40" rx="3" fill="${c}"/>` +
  `<text x="${x + 24}" y="${y + 44}" font-size="32" font-weight="700" fill="#f0f3f6">${name.replace('&', '&amp;')}</text>` +
  `<text x="${x + 24}" y="${y + 68}" font-size="19" fill="#8b949e">${tools}</text>` +
  `<ellipse cx="${x + W / 2}" cy="${y + 205}" rx="170" ry="92" fill="${c}" fill-opacity=".05" stroke="${c}" stroke-opacity=".18" stroke-dasharray="6 8"/></g>`

export default `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1376 768"><defs><pattern id="dash-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#ffffff" stroke-opacity=".04"/></pattern></defs><rect width="1376" height="768" fill="#0d1117"/><rect width="1376" height="768" fill="url(#dash-grid)"/>${PANELS.map(panel).join('')}</svg>`
