// Each RTS theme's vector map (a whole `<svg viewBox='0 0 1376 768'>`); a theme without one falls back to its painted map.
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

import dashboard from './dashboard'

export const VMAPS: Record<string, string> = { dashboard, tribe, office, cats, aliens, space, trippy, bytes, medieval, reef, pirates, neon }
