import type { Sprite } from '../rts'
import tribe from './tribe'
import office from './office'
import cats from './cats'
import aliens from './aliens'
import space from './space'
import trippy from './trippy'
import bytes from './bytes'
import medieval from './medieval'
import reef from './reef'
import pirates from './pirates'
import neon from './neon'

// Each theme's characters; a theme without its own uses the placeholder.
const placeholder: Sprite = {
  defs: '',
  main: "<g class='body'><rect class='legA' x='-6' y='-14' width='5' height='14' rx='2' fill='#333'/><rect class='legB' x='1' y='-14' width='5' height='14' rx='2' fill='#333'/><rect x='-10' y='-38' width='20' height='26' rx='8' fill='{C}' stroke='{C2}' stroke-width='2'/><circle cy='-46' r='10' fill='#ffd9b8' stroke='#333'/></g>",
  sub: "<g class='body'><rect class='legA' x='-4' y='-10' width='4' height='10' rx='2' fill='#333'/><rect class='legB' x='0' y='-10' width='4' height='10' rx='2' fill='#333'/><rect x='-7' y='-27' width='14' height='18' rx='6' fill='{C}' stroke='{C2}' stroke-width='2'/><circle cy='-33' r='7' fill='#ffd9b8' stroke='#333'/></g>",
  props: { read: '', edit: '', run: '', web: '', plan: '', idle: '' },
  colors: ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#16a085'],
}

export const SPRITES: Record<string, Sprite> = { dashboard: office, tribe, office, cats, aliens, space, trippy, bytes, medieval, reef, pirates, neon }

export const spriteFor = (key: string): Sprite => SPRITES[key] ?? placeholder
