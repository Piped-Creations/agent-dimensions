// Each theme's boss: what a failing test run looks like on its map. The art stands on (0,0), about 46 tall.

export type BossLook = { icon: string; name: string; art: string }

/** A glaring eye: white, iris, pupil, a glint. */
const eye = (x: number, y: number, r: number, iris: string, ink = '#1a0d10') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${ink}" stroke-width=".9"/><circle cx="${x}" cy="${y + 0.5}" r="${+(r * 0.58).toFixed(1)}" fill="${iris}"/>`
  + `<circle cx="${x}" cy="${y + 0.5}" r="${+(r * 0.24).toFixed(1)}" fill="${ink}"/><circle cx="${+(x - r * 0.35).toFixed(1)}" cy="${+(y - r * 0.35).toFixed(1)}" r="${+(r * 0.2).toFixed(1)}" fill="#fff"/>`
/** A group drawn in one outline color. */
const inked = (ink: string, w: number, inner: string) => `<g stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`
/** Shadow and shine, laid over the flat colors: a path in black, a stroke in white. */
const shade = (dark: string, light = '') => `<path d="${dark}" fill="#000" opacity=".2"/>${light && `<path d="${light}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".45"/>`}`
/** Angry brows over a pair of eyes at ±x. */
const brows = (x: number, y: number, ink: string, w = 2.4) => `<path d="M${-x - 4.5} ${y - 3}L${-x + 3.5} ${y + 1}M${x + 4.5} ${y - 3}L${x - 3.5} ${y + 1}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round"/>`

const bug: BossLook = {
  icon: '🐞', name: 'Bug',
  art: inked('#2b0a0f', 1.8, `<path d="M-12 -24L-20 -31L-25 -27M-15 -15L-24 -17L-27 -11M-12 -6L-19 -2L-22 3M12 -24L20 -31L25 -27M15 -15L24 -17L27 -11M12 -6L19 -2L22 3" fill="none" stroke-width="2.6"/>`
    + `<path d="M-4 -40Q-7 -48 -13 -46M4 -40Q7 -48 13 -46" fill="none"/><circle cx="-13" cy="-46" r="1.6" fill="#e8383d"/><circle cx="13" cy="-46" r="1.6" fill="#e8383d"/>`
    + `<path d="M-9 -30A9 9.5 0 0 1 9 -30Z" fill="#3d1a22"/><ellipse cy="-15" rx="16" ry="16.5" fill="#e8383d"/><path d="M0 -31.5V1.5" fill="none"/>`
    + `<path d="M-5 -29L-7 -23L-2.5 -26ZM5 -29L7 -23L2.5 -26Z" fill="#f6ecd2" stroke-width="1.2"/>`)
    + shade('M-15.5 -11Q0 2 15.5 -11Q12 1.5 0 1.5Q-12 1.5 -15.5 -11Z', 'M-11 -23Q-8 -28 -3 -29.5')
    + `<g fill="#2b0a0f"><circle cx="-8" cy="-20" r="3.2"/><circle cx="8" cy="-20" r="3.2"/><circle cx="-7" cy="-8" r="3.4"/><circle cx="7" cy="-8" r="3.4"/><circle cx="-13" cy="-13" r="1.6"/><circle cx="13" cy="-13" r="1.6"/></g>`
    + `${eye(-4, -35, 3.2, '#ff2a2a')}${eye(4, -35, 3.2, '#ff2a2a')}${brows(4, -39, '#2b0a0f', 2)}`,
}
const mammoth: BossLook = {
  icon: '🦣', name: 'Mammoth',
  art: inked('#2e1a0d', 1.8, `<path d="M-15 -36Q-27 -40 -27 -27Q-25 -19 -16 -23ZM15 -36Q27 -40 27 -27Q25 -19 16 -23Z" fill="#96562a"/>`
    + `<path d="M-20 0V-18Q-23 -43 0 -44Q23 -43 20 -18V0H8.5V-6Q0 -9 -8.5 -6V0Z" fill="#b8703a"/>`
    + `<path d="M-13 -34Q-15 -49 0 -49Q15 -49 13 -34L9 -39L5 -33L0 -39L-5 -33L-9 -39Z" fill="#5a361b"/>`
    + `<path d="M-5 -27Q-7 -9 -2 -4Q4 1 9 -4Q10 -9 5 -9Q3.5 -14 5 -27Z" fill="#cf8a52"/><path d="M-5.5 -20H4.5M-5 -14H4M-3 -8H5" fill="none" stroke-width="1" opacity=".55"/>`
    + `<path d="M-6 -21C-7 -3 -23 -1 -27 -18C-21 -10 -14 -11 -12.5 -21ZM6 -21C7 -3 23 -1 27 -18C21 -10 14 -11 12.5 -21Z" fill="#fbf2da" stroke-width="1.4"/>`)
    + shade('M-20 0V-12Q-14 -5 -8.5 -6V0ZM20 0V-12Q14 -5 8.5 -6V0Z', 'M-17 -30Q-17 -38 -11 -41')
    + `<path d="M-19 -1.5h3.5M-13 -1.5h3.5M9.5 -1.5h3.5M15.5 -1.5h3.5" stroke="#fbf2da" stroke-width="2.4" stroke-linecap="round"/>`
    + `<path d="M-3 -41l3 4 3 -4" fill="none" stroke="#5a361b" stroke-width="1.4" stroke-linecap="round"/>`
    + `${eye(-8, -28, 3.2, '#ff2a2a')}${eye(8, -28, 3.2, '#ff2a2a')}${brows(8, -32, '#2e1a0d')}`,
}
const printer: BossLook = {
  icon: '🖨️', name: 'Paper Jam',
  art: `<style>@keyframes boss-blink{50%{opacity:.15}}</style>`
    + inked('#20262e', 1.8, `<path d="M18 -12Q27 -12 25 -3Q24 1 20 0" fill="none" stroke-width="2.4"/><path d="M17 -1h5v3h-5Z" fill="#596573"/>`
    + `<path d="M-12 -32L-14 -47L-6 -43L0 -48L6 -43L13 -47L11 -32Z" fill="#fff"/><path d="M-9 -41H8M-8.5 -37H4" fill="none" stroke="#9aa6b3" stroke-width="1.2"/>`
    + `<path d="M-17 -5v5h7v-5ZM10 -5v5h7v-5Z" fill="#596573"/><rect x="-21" y="-34" width="42" height="29" rx="4.5" fill="#e9e5d8"/><path d="M-21 -29.5Q-21 -34 -16.5 -34H16.5Q21 -34 21 -29.5V-27H-21Z" fill="#7d8996"/>`
    + `<path d="M-14 -15H14L12 -1L7 -6L2.5 0L-2.5 -6L-7 0L-11.5 -5Z" fill="#fff"/><path d="M-15.5 -15.5H15.5" fill="none" stroke-width="3.6"/>`
    + `<path d="M-14 -14L-10 -9.5L-6 -14L-2 -9.5L2 -14L6 -9.5L10 -14L14 -9.5" fill="#20262e" stroke-width="1"/>`)
    + shade('M-21 -11V-9.5Q-21 -5 -16.5 -5H16.5Q21 -5 21 -9.5V-11Q16 -8 0 -8Q-16 -8 -21 -11Z', 'M-17 -31H-4')
    + `<path d="M-8 -5.5H6M-6 -3H3" stroke="#9aa6b3" stroke-width="1" stroke-linecap="round"/><rect x="-11" y="-26" width="9" height="7" rx="1.5" fill="#12202a" stroke="#20262e"/><rect x="2" y="-26" width="9" height="7" rx="1.5" fill="#12202a" stroke="#20262e"/>`
    + `<path d="M-10 -25.5L-3 -22.5V-20H-10ZM10 -25.5L3 -22.5V-20H10Z" fill="#ff3b3b"/><circle cx="-5.5" cy="-21.5" r="1" fill="#fff"/><circle cx="7.5" cy="-21.5" r="1" fill="#fff"/>`
    + `<circle cx="16.5" cy="-30.5" r="2" fill="#ff3b3b" stroke="#20262e" stroke-width=".8" style="animation:boss-blink .7s steps(1) infinite"/><circle cx="11" cy="-30.5" r="1.3" fill="#ffcf3f"/>`,
}
const vacuum: BossLook = {
  icon: '🌪️', name: 'The Vacuum',
  art: inked('#241a33', 1.8, `<path d="M9 -33Q24 -50 24 -27T19 -6" fill="none" stroke-width="6.4"/><path d="M9 -33Q24 -50 24 -27T19 -6" fill="none" stroke="#a7afbf" stroke-width="3.4"/>`
    + `<path d="M9 -33Q24 -50 24 -27T19 -6" fill="none" stroke="#596173" stroke-width="3.4" stroke-dasharray="1.4 3.2"/><path d="M10 -6H27L25 1H12Z" fill="#596173"/><path d="M13 1l1.5 3 1.5 -3 1.5 3 1.5 -3 1.5 3 1.5 -3" fill="#fff" stroke-width="1"/>`
    + `<path d="M-20 -4V-19Q-20 -41 -4 -41Q12 -41 12 -19V-4Z" fill="#e0483f"/><path d="M-20 -9H12V-4H-20Z" fill="#8f2a30"/><path d="M-14 -41Q-10 -47 -4 -47Q2 -47 6 -41" fill="none" stroke-width="3"/>`
    + `<circle cx="-14" cy="-3" r="4.4" fill="#3a4150"/><circle cx="6" cy="-3" r="4.4" fill="#3a4150"/><path d="M-15 -16H7L4 -9L0.5 -13L-3 -8.5L-6.5 -13L-10 -8.5L-12.5 -12Z" fill="#241a33"/>`)
    + shade('M12 -19V-9H-20V-14Q-2 -10 12 -19ZM12 -30V-19Q8 -32 2 -39Q10 -38 12 -30Z', 'M-15.5 -24Q-15 -34 -9 -37')
    + `<circle cx="-14" cy="-3" r="1.5" fill="#a7afbf"/><circle cx="6" cy="-3" r="1.5" fill="#a7afbf"/><path d="M-13 -15.5l1.5 2.5 1.5 -2.5M-2 -15.5l1.5 2.5 1.5 -2.5M2.5 -15.5l1.5 2.5 1.5 -2.5" fill="#fff"/>`
    + `<g fill="#d8cfe6" opacity=".8"><circle cx="20" cy="6" r="1.5"/><circle cx="26" cy="4.5" r="1"/><circle cx="9" cy="4" r="1.2"/></g>`
    + `${eye(-9.5, -25, 3.8, '#ffb020', '#241a33')}${eye(1.5, -25, 3.8, '#ffb020', '#241a33')}<path d="M-15 -32L-6 -28M7 -32L-2 -28" fill="none" stroke="#241a33" stroke-width="2.6" stroke-linecap="round"/>`,
}
const worm: BossLook = {
  icon: '🪱', name: 'Crater worm',
  art: inked('#3a1030', 1.8, `<path d="M-13 0Q-17 -20 -12 -33A12.5 12.5 0 0 1 13 -33Q17 -18 13 0Z" fill="#e3629d"/><path d="M-14.5 -7Q0 -2 14.5 -7M-15 -15Q0 -10 15 -15" fill="none" stroke-width="1.4"/>`
    + `<path d="M-9 -44L-11 -49M0.5 -46.5V-52M10 -44L12 -49" fill="none" stroke-width="2.4"/><circle cx="0.5" cy="-30" r="10" fill="#4a0f35"/><circle cx="0.5" cy="-30" r="5" fill="#1d0518" stroke="none"/>`)
    + shade('M3 -45A12.5 12.5 0 0 1 13 -33Q17 -18 13 0H5Q11 -18 10 -30Q9 -40 3 -45Z', 'M-10.5 -9Q-12 -22 -9.5 -30')
    + `<path d="M-7 -36L-4 -31L-1.5 -39.5ZM8 -36L5 -31L2.5 -39.5ZM-7 -24L-4 -29L-1.5 -20.5ZM8 -24L5 -29L2.5 -20.5ZM-9.3 -30L-4.5 -28.5V-31.5ZM10.3 -30L5.5 -28.5V-31.5Z" fill="#fff" stroke="#3a1030" stroke-width=".7" stroke-linejoin="round"/>`
    + `<path d="M-3 -21Q-3 -15 -4.5 -13M4 -21.5Q4.5 -17 3.5 -15" fill="none" stroke="#b6f25a" stroke-width="1.6" stroke-linecap="round"/><g fill="#f7a6cb"><circle cx="-9" cy="-11" r="1.3"/><circle cx="-6" cy="-3.5" r="1.3"/><circle cx="-10" cy="-19" r="1.1"/></g>`
    + `${eye(-11, -49, 3, '#58d05a', '#3a1030')}${eye(0.5, -52, 3.2, '#58d05a', '#3a1030')}${eye(12, -49, 3, '#58d05a', '#3a1030')}`
    + `<path d="M-25 1L-17 -7L-10 -2L-3 -5L4 -1L10 -5L17 -8L25 1Z" fill="#584c8a" stroke="#2a2450" stroke-width="1.4" stroke-linejoin="round"/><path d="M-17 -7L-14 1M10 -5L13 1M-3 -5L-1 1" stroke="#2a2450" stroke-width="1" opacity=".6"/>`,
}
const drone: BossLook = {
  icon: '🤖', name: 'Rogue drone',
  art: `<style>@keyframes boss-jet{50%{transform:scaleY(.6);opacity:.6}}</style>`
    + `<path d="M-5 -9L0 3L5 -9Z" fill="#59d8ff" opacity=".85" style="transform-origin:0 -9px;animation:boss-jet .3s linear infinite"/><path d="M-2.5 -9L0 -2L2.5 -9Z" fill="#fff"/>`
    + inked('#10161f', 1.8, `<path d="M-14 -17Q-24 -15 -23 -6L-19 -9M-23 -6L-26 -10M14 -17Q24 -15 23 -6L19 -9M23 -6L26 -10" fill="none" stroke-width="2.6"/>`
    + `<path d="M-13 -36L-23 -45L-23 -31ZM13 -36L23 -45L23 -31Z" fill="#8793a4"/><path d="M-7 -11H7L5 -7H-5Z" fill="#2c3644"/><circle cy="-27" r="17" fill="#5d6a7c"/>`
    + `<path d="M-17 -27H-10.5M10.5 -27H17M0 -44V-37.5" fill="none" stroke-width="1.2"/><circle cy="-27" r="10.5" fill="#1a0d10"/><path d="M0 -44V-49" fill="none"/>`)
    + shade('M-15 -19A17 17 0 0 0 15 -19A19 19 0 0 1 -15 -19Z', 'M-12.5 -33A14 14 0 0 1 -4 -40')
    + `<circle cy="-27" r="9" fill="#ff2a2a" opacity=".3"/><circle cy="-27" r="6.5" fill="#ff2a2a"/><circle cy="-27" r="2.6" fill="#5a0508"/><circle cx="-2.3" cy="-29.3" r="1.8" fill="#ffd0c4"/>`
    + `<path d="M-9 -34.5L-2.5 -31.5M9 -34.5L2.5 -31.5" stroke="#10161f" stroke-width="2.6" stroke-linecap="round"/><circle cy="-49.5" r="2.2" fill="#ff5a3b" stroke="#10161f" stroke-width=".8"/>`
    + `<path d="M-13.5 -16.5A17 17 0 0 0 13.5 -16.5" fill="none" stroke="#ffb020" stroke-width="2.2" stroke-dasharray="4 3"/><circle cx="-13" cy="-22" r="1.2" fill="#59d8ff"/><circle cx="13" cy="-22" r="1.2" fill="#59d8ff"/>`,
}
const badTrip: BossLook = {
  icon: '🍄', name: 'Bad trip',
  art: inked('#2a0b45', 1.8, `<path d="M-9 0Q-13 -13 -8 -23H8Q13 -13 9 0Z" fill="#f3e0ff"/>`
    + `<path d="M-23 -21Q-22 -47 0 -47Q22 -47 23 -21Q20 -12 16 -20Q13 -11 9 -20Q5 -13 0 -20Q-4 -11 -8 -20Q-12 -12 -16 -20Q-20 -12 -23 -21Z" fill="#2fc86e"/>`
    + `<path d="M-6.5 -8Q0 -13 6.5 -8Q5 0 0 -1Q-5 0 -6.5 -8Z" fill="#2a0b45"/>`)
    + shade('M-23 -21Q-20 -12 -16 -20Q-12 -12 -8 -20Q-4 -11 0 -20Q5 -13 9 -20Q13 -11 16 -20Q20 -12 23 -21Q23 -25 22 -29Q10 -21 0 -22Q-12 -21 -22 -29Q-23 -25 -23 -21ZM9 0Q12 -12 8.5 -22L3 -22Q7 -12 4 0Z', 'M-17.5 -30Q-15 -40 -6 -43')
    + `<path d="M-2.5 -4Q0 -7 2.5 -4Q2 0 0 2Q-2 0 -2.5 -4Z" fill="#ff5fb0" stroke="#2a0b45" stroke-width=".8"/><path d="M-5.5 -9.3l1.3 2.6 1.4 -3M5.5 -9.3l-1.3 2.6 -1.4 -3" fill="#fff"/>`
    + `<g stroke="#2a0b45" stroke-width=".8"><circle cx="-14" cy="-30" r="3.8" fill="#ffe14d"/><circle cx="14.5" cy="-31" r="3.2" fill="#ff5fb0"/><circle cx="3" cy="-42" r="2.6" fill="#59d8ff"/><circle cx="-7" cy="-41" r="1.8" fill="#ff5fb0"/><circle cx="18" cy="-23.5" r="1.6" fill="#ffe14d"/></g>`
    + `<circle cy="-30" r="7.2" fill="#fff" stroke="#2a0b45" stroke-width="1.4"/><path d="M0 -30a1.5 1.5 0 0 1 3 0a3 3 0 0 1 -6 0a4.5 4.5 0 0 1 9 0" fill="none" stroke="#c0189a" stroke-width="1.6" stroke-linecap="round"/><circle cy="-30" r="1.3" fill="#2a0b45"/>`
    + `<path d="M-8 -37.5Q0 -41 8 -37.5" fill="none" stroke="#2a0b45" stroke-width="2.4" stroke-linecap="round"/>${eye(-4.5, -15, 2.6, '#ff2a2a', '#2a0b45')}${eye(4.5, -15, 2.6, '#ff2a2a', '#2a0b45')}`
    + `<path d="M-8.5 -19.5L-2 -17.5M8.5 -19.5L2 -17.5" stroke="#2a0b45" stroke-width="1.8" stroke-linecap="round"/>`,
}
const virus: BossLook = {
  icon: '🦠', name: 'Virus',
  art: inked('#0b2a14', 2, `<path d="M0 -47V-3M-22 -25H22M-15.5 -40.5L15.5 -9.5M15.5 -40.5L-15.5 -9.5" fill="none" stroke-width="3.6"/><circle cy="-25" r="15.5" fill="#7ed321"/>`
    + `<path d="M-9 -16.5H9L6.5 -11.5L3.5 -15L0 -10.5L-3.5 -15L-6.5 -11.5Z" fill="#0b2a14"/>`)
    + shade('M-14 -18A15.5 15.5 0 0 0 14 -18A17 17 0 0 1 -14 -18Z', 'M-11 -31A12.5 12.5 0 0 1 -3 -37')
    + `<g fill="#b8f25a" stroke="#0b2a14" stroke-width="1.4"><circle cy="-47" r="3.2"/><circle cx="-22" cy="-25" r="3.2"/><circle cx="22" cy="-25" r="3.2"/><circle cx="-15.5" cy="-40.5" r="3.2"/><circle cx="15.5" cy="-40.5" r="3.2"/><circle cx="-15.5" cy="-9.5" r="3.2"/><circle cx="15.5" cy="-9.5" r="3.2"/><circle cy="-3" r="3.2"/></g>`
    + `<g fill="#3f8f12"><circle cx="-9" cy="-18.5" r="1.6"/><circle cx="10" cy="-21" r="1.2"/><circle cx="1" cy="-36" r="1.4"/></g><path d="M-7 -16l1.3 2.4 1.3 -2.4M4.4 -16l1.3 2.4 1.3 -2.4" fill="#fff"/>`
    + `<g fill="#39ff88"><rect x="19" y="-38" width="3" height="3"/><rect x="23" y="-34" width="2" height="2"/><rect x="-25" y="-15" width="3" height="3"/><rect x="-22" y="-11" width="2" height="2"/></g>`
    + `${eye(-6, -26, 3.8, '#ff2a2a', '#0b2a14')}${eye(6, -26, 3.8, '#ff2a2a', '#0b2a14')}${brows(6, -30.5, '#0b2a14')}`,
}
const dragon: BossLook = {
  icon: '🐉', name: 'Dragon',
  art: inked('#3a0d0d', 1.8, `<path d="M11 -5Q24 -2 25 -12L27 -8L28 -15Q22 -10 12 -13Z" fill="#c8352e"/>`
    + `<path d="M-8 -21L-26 -40L-24 -26L-28 -19L-21 -17L-20 -9L-8 -10ZM8 -21L26 -40L24 -26L28 -19L21 -17L20 -9L8 -10Z" fill="#8e1f1f"/><path d="M-8 -21L-24 -26M-8 -19L-21 -17M8 -21L24 -26M8 -19L21 -17" fill="none" stroke-width="1"/>`
    + `<path d="M-12 0Q-16 -16 -7 -25H7Q16 -16 12 0Z" fill="#d23a30"/><path d="M-6.5 0Q-9 -12 0 -19Q9 -12 6.5 0Z" fill="#f4c877"/><path d="M-6.5 -5.5H6.5M-6.5 -10.5H6.5M-4 -15H4" fill="none" stroke="#b8862f" stroke-width="1"/>`
    + `<path d="M-8 -39L-14 -50L-3 -43ZM8 -39L14 -50L3 -43Z" fill="#f6ecd2"/><path d="M-11.5 -34Q-11 -43 0 -43Q11 -43 11.5 -34Q10 -24 6 -21.5H-6Q-10 -24 -11.5 -34Z" fill="#d23a30"/>`
    + `<path d="M0 -43l-2.5 -4 2.5 1 2.5 -1Z" fill="#8e1f1f" stroke-width="1"/>`)
    + shade('M12 0Q15 -12 10 -21L6.5 -12Q8 -5 6.5 0ZM11.5 -34Q10 -24 6 -21.5H-6Q4 -24 6 -42Q11 -40 11.5 -34Z', 'M-9 -33Q-8.5 -39 -4 -40.5')
    + `<path d="M-6 -21.5L-4.5 -17L-3 -21.5ZM6 -21.5L4.5 -17L3 -21.5Z" fill="#fff" stroke="#3a0d0d" stroke-width=".7"/><circle cx="-2.5" cy="-25.5" r="1.2" fill="#3a0d0d"/><circle cx="2.5" cy="-25.5" r="1.2" fill="#3a0d0d"/>`
    + `<path d="M-2.5 -25Q-7 -27 -6 -31M2.5 -25Q7 -27 6 -31" fill="none" stroke="#d8d8d8" stroke-width="1.2" stroke-linecap="round" opacity=".7"/><path d="M-2.5 -17Q0 -9 2.5 -17Q1 -15 0 -19.5Q-1 -15 -2.5 -17Z" fill="#ffb020" stroke="#e0481a" stroke-width=".8"/>`
    + `${eye(-5.5, -33, 3.2, '#ffb020', '#3a0d0d')}${eye(5.5, -33, 3.2, '#ffb020', '#3a0d0d')}${brows(5.5, -37, '#3a0d0d')}`,
}
const shark: BossLook = {
  icon: '🦈', name: 'Shark',
  art: inked('#12263a', 1.8, `<path d="M-13 -18L-26 -8L-13 -8ZM13 -18L26 -8L13 -8Z" fill="#4f7896"/><path d="M-6.5 -38L0 -51L6.5 -38Z" fill="#4f7896"/>`
    + `<path d="M0 -43Q17 -37 17 -18Q16 -4 0 0Q-16 -4 -17 -18Q-17 -37 0 -43Z" fill="#6a97b8"/><path d="M0 -25Q13 -23 13 -13Q10 -4 0 -2Q-10 -4 -13 -13Q-13 -23 0 -25Z" fill="#eaf3f8"/>`
    + `<path d="M-10.5 -17.5Q0 -23 10.5 -17.5Q8.5 -6 0 -5Q-8.5 -6 -10.5 -17.5Z" fill="#6b1420"/>`)
    + shade('M17 -18Q16 -4 0 0Q8 -6 10 -16Q12 -30 6 -40Q17 -34 17 -18Z', 'M-12.5 -24Q-12 -33 -5 -38')
    + `<path d="M-15.5 -22h3.5M-15.8 -19h3.5M12 -22h3.5M12.3 -19h3.5" stroke="#12263a" stroke-width="1.2" stroke-linecap="round"/><path d="M8 -37L12 -33M10.5 -38L9.5 -32" stroke="#eaf3f8" stroke-width="1" stroke-linecap="round"/>`
    + `<path d="M-9.5 -18L-7 -13L-4.8 -19.5L-2.3 -14L0 -20L2.3 -14L4.8 -19.5L7 -13L9.5 -18Q0 -23 -9.5 -18ZM-6.5 -8L-4.3 -11.5L-2.2 -6L0 -10.5L2.2 -6L4.3 -11.5L6.5 -8Q0 -4 -6.5 -8Z" fill="#fff" stroke="#12263a" stroke-width=".6" stroke-linejoin="round"/>`
    + `${eye(-7.5, -29, 3.2, '#12263a', '#12263a')}${eye(7.5, -29, 3.2, '#12263a', '#12263a')}<circle cx="-7.5" cy="-28.5" r=".9" fill="#ff2a2a"/><circle cx="7.5" cy="-28.5" r=".9" fill="#ff2a2a"/>${brows(7.5, -33, '#12263a')}`,
}
const kraken: BossLook = {
  icon: '🦑', name: 'Kraken',
  art: inked('#3a0f24', 1.8, `<path d="M-9 -15Q-27 -18 -24 -33Q-21 -37 -19 -31Q-19 -23 -8 -22ZM9 -15Q27 -18 24 -33Q21 -37 19 -31Q19 -23 8 -22Z" fill="#b03a5b"/>`
    + `<path d="M-14 -20Q-13 -5 -24 -1Q-12 4 -8 -6Q-8 1.5 -2 1.5Q0 -2 0 -6Q0 -2 2 1.5Q8 1.5 8 -6Q12 4 24 -1Q13 -5 14 -20Z" fill="#b03a5b"/>`
    + `<path d="M-15.5 -19Q-20 -48 0 -49Q20 -48 15.5 -19Q8 -13 0 -13Q-8 -13 -15.5 -19Z" fill="#d4507a"/><path d="M-4.5 -18.5L0 -12.5L4.5 -18.5Z" fill="#f4c877"/>`)
    + shade('M15.5 -19Q8 -13 0 -13Q-8 -13 -15.5 -19Q-16 -22 -16.3 -26Q0 -17 16.3 -26Q16 -22 15.5 -19ZM8 -47Q15 -40 14 -28Q18 -38 12 -45Z', 'M-12.5 -30Q-13 -40 -6 -44.5')
    + `<g fill="#f7b3c8"><circle cx="-21.5" cy="-28" r="1.5"/><circle cx="21.5" cy="-28" r="1.5"/><circle cx="-18" cy="-21" r="1.2"/><circle cx="18" cy="-21" r="1.2"/><circle cx="-16" cy="-3" r="1.5"/><circle cx="16" cy="-3" r="1.5"/><circle cx="-11" cy="-7" r="1.1"/><circle cx="11" cy="-7" r="1.1"/></g>`
    + `<g fill="#8f2a48"><circle cx="-8" cy="-41" r="1.8"/><circle cx="5" cy="-44" r="1.3"/><circle cx="10" cy="-38" r="1.6"/><circle cx="-2" cy="-39" r="1"/></g>`
    + `${eye(-6.5, -26.5, 4.2, '#ffb020', '#3a0f24')}${eye(6.5, -26.5, 4.2, '#ffb020', '#3a0f24')}${brows(6.5, -31.5, '#3a0f24', 2.6)}`,
}
const gator: BossLook = {
  icon: '🐊', name: 'Swamp gator',
  art: inked('#0d2b1a', 1.8, `<path d="M10 -6Q27 -3 26 -20L22 -17L21 -22L17 -16Q14 -13 10 -15Z" fill="#2f8f55"/><path d="M-13 0Q-17 -18 -9 -27H9Q17 -18 13 0Z" fill="#3aaa66"/>`
    + `<path d="M-7 0Q-10 -14 0 -17Q10 -14 7 0Z" fill="#ece6a6"/><path d="M-7 -5H7M-7.5 -10H7.5" fill="none" stroke="#b9b060" stroke-width="1"/><path d="M-13 -8L-19 -12L-18 -5ZM13 -8L19 -12L18 -5Z" fill="#3aaa66"/>`
    + `<path d="M-10 -45Q-5 -50 0 -45Q5 -50 10 -45Q14 -38 11 -32L18 -23Q17 -16 0 -16Q-17 -16 -18 -23L-11 -32Q-14 -38 -10 -45Z" fill="#3aaa66"/><path d="M-17 -23Q0 -27 17 -23" fill="none"/>`
    + `<path d="M-13 -40H13L11 -32.5H3.5L0 -36.5L-3.5 -32.5H-11Z" fill="#ff4fa0"/>`)
    + shade('M13 0Q16 -14 11 -24L7 -15Q9 -7 7 0ZM18 -23Q17 -16 0 -16Q10 -17 12 -22ZM11 -32L14.5 -27.5Q10 -28 6 -31Z', 'M-12 -39.5Q-11 -44 -7 -45.5')
    + `<path d="M-15 -23.3L-12.5 -18L-10 -24L-7.5 -18.5L-5 -24.5L-2.5 -19L0 -24.7L2.5 -19L5 -24.5L7.5 -18.5L10 -24L12.5 -18L15 -23.3Q0 -27 -15 -23.3Z" fill="#fff" stroke="#0d2b1a" stroke-width=".6" stroke-linejoin="round"/><path d="M5 -24.5L7.5 -18.5L10 -24Z" fill="#ffcf3f"/>`
    + `<circle cx="-4" cy="-29" r="1.2" fill="#0d2b1a"/><circle cx="4" cy="-29" r="1.2" fill="#0d2b1a"/><path d="M-10.5 -38.3H-5M4.5 -38.3H9" stroke="#ffe0ee" stroke-width="1.5" stroke-linecap="round"/><path d="M-13 -40H13" stroke="#0d2b1a" stroke-width="2.6" stroke-linecap="round"/>`
    + `<path d="M-8.5 -15Q0 -8 8.5 -15" fill="none" stroke="#b8860b" stroke-width="3.6" stroke-linecap="round"/><path d="M-8.5 -15Q0 -8 8.5 -15" fill="none" stroke="#ffcf3f" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="2.4 1.2"/><circle cy="-9.5" r="2.8" fill="#ffcf3f" stroke="#b8860b" stroke-width=".9"/>`
    + `<g fill="#23804a"><circle cx="-10" cy="-12" r="1.3"/><circle cx="-11" cy="-5" r="1.1"/><circle cx="-6" cy="-43" r="1"/><circle cx="6" cy="-43" r="1"/></g>`,
}

const BOSSES: Record<string, BossLook> = {
  dashboard: bug, tribe: mammoth, office: printer, cats: vacuum, aliens: worm, space: drone,
  trippy: badTrip, bytes: virus, medieval: dragon, reef: shark, pirates: kraken, neon: gator,
}

/** A theme's boss; a theme without its own gets the bug. */
export const bossFor = (key: string): BossLook => BOSSES[key] ?? bug
