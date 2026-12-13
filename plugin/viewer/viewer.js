// The window's page. It reads what the mod writes (window-state.js, window-dims.js, dim-<key>.js) by adding each as a
// script again and again, and draws it with the mod's own renderers (engine.js). It sends nothing anywhere.
;(() => {
  'use strict'
  const E = window.ADEngine()
  const BUILD = window.ADBuild || ''
  const $ = id => document.getElementById(id)
  const el = (tag, cls, text) => {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined) n.textContent = text
    return n
  }
  const TEST = /[?&]test\b/.test(location.search) // the screenshots: no resizing, no reload, and a size of their own
  const fixed = TEST && /[?&]size=(\d+)x(\d+)/.exec(location.search)
  if (fixed) $('app').style.cssText = `width:${fixed[1]}px;height:${fixed[2]}px`
  const view = () => (fixed ? { w: Number(fixed[1]), height: Number(fixed[2]) } : { w: innerWidth, height: innerHeight })
  const STALE_MS = 30000
  const TICK_MS = 2000
  const ARTIFACT = /^https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+$/

  // View choices only, kept for the next time: never what the map shows.
  const LS = 'agent-dimensions:'
  const pref = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(LS + k)
      localStorage.setItem(LS + k, v)
    } catch (e) {}
    return null
  }

  let state // the last good state
  let dims = []
  let artAt
  const art = {} // key -> { map, sprite, boss }
  const asked = {} // key -> when its art was asked for
  let pick = TEST ? '' : pref('dim') || '' // '': follow Claude Code
  let selected // a session's id
  let tab = 'now'
  let open = false // the panel
  let feed = []
  let sig = ''
  let dirty = true
  let settle = 0
  let pip // the mini map's window
  let miniEngine

  // -------------------------------------------------------------------------
  // Loading: a file page may add scripts, not fetch files.
  // -------------------------------------------------------------------------
  function load(src) {
    const s = document.createElement('script')
    s.src = `${src}?t=${Date.now()}`
    s.onload = s.onerror = () => s.remove()
    document.head.append(s)
  }

  window.ADState = s => {
    if (!s || typeof s !== 'object' || !Array.isArray(s.houses)) return
    // A newer mod wrote this: load its page, once. A mini map would close with the reload, so not while one is open.
    if (!TEST && typeof s.build === 'string' && s.build > BUILD) {
      if (pref('reloaded') !== s.build && !pip) {
        pref('reloaded', s.build)
        location.reload()
        return
      }
      note(pip ? 'Updated. Close the mini map to load the new window.' : 'Updated: run /portal window again.')
      return
    }
    if (s.artAt !== artAt) {
      artAt = s.artAt
      for (const k of Object.keys(art)) delete art[k]
      for (const k of Object.keys(asked)) delete asked[k]
      load('../window-dims.js')
    }
    const before = state
    state = s
    if (TEST && !before) {
      const want = new URLSearchParams(location.hash.slice(1))
      selected = want.get('sel') || undefined
      tab = want.get('tab') || 'now'
      open = !!selected || tab === 'feed'
      layout = want.get('lay') || 'auto'
      drawerOpen = want.get('drawer') === 'open'
      size = want.get('size') || 'auto'
    }
    if (before && !before.off && !s.off) events(before, s)
    else if (!s.off) seed(s)
    const next = JSON.stringify([s.houses, s.dim, s.cfg, s.off])
    if (next !== sig) {
      sig = next
      dirty = true
      settle = Date.now() + 4000 // once more when the walks are over: units take up what they do there
    }
    refresh()
  }
  window.ADDims = list => {
    if (!Array.isArray(list)) return
    dims = list
    menu()
    dirty = true
    refresh()
  }
  window.ADDim = (key, a) => {
    if (typeof key !== 'string' || !a || !a.sprite) return
    art[key] = a
    dirty = true
    refresh()
  }

  // -------------------------------------------------------------------------
  // The dimension: Claude Code's, until one is picked here.
  // -------------------------------------------------------------------------
  function theme() {
    const key = (pick && dims.some(d => d.key === pick) ? pick : state && state.dim) || ''
    const d = dims.find(t => t.key === key) || dims[0]
    if (!d) return undefined
    const a = art[d.key]
    if (!a) {
      if (!asked[d.key] || Date.now() - asked[d.key] > 10000) {
        asked[d.key] = Date.now()
        load(`dim-${d.key}.js`)
      }
      return undefined
    }
    return { key: d.key, title: d.title, plain: d.plain, zones: d.zones, icons: [], portal: d.portal, boss: { icon: d.boss.icon, name: d.boss.name, art: a.boss }, sprite: a.sprite, map: a.map, dir: '' }
  }

  function menu() {
    const sel = $('dim')
    sel.textContent = ''
    const follow = el('option', '', 'Follow Claude')
    follow.value = ''
    sel.append(follow)
    for (const d of dims) {
      const o = el('option', '', d.title + (d.mine ? ' (yours)' : ''))
      o.value = d.key
      sel.append(o)
    }
    sel.value = dims.some(d => d.key === pick) ? pick : ''
  }

  // -------------------------------------------------------------------------
  // Who is here.
  // -------------------------------------------------------------------------
  const houses = () => (state && !state.off ? state.houses : [])
  const waits = house => house.villagers.some(v => v.waiting)
  const busy = house => house.villagers.some(v => v.mode !== 'idle')
  // Nobody waits in a map that has stopped: its count would be old news.
  const waiting = () => (stale() ? 0 : 1) * houses().reduce((n, house) => n + house.villagers.filter(v => v.waiting).length, 0)
  const colorOf = (t, house) => (t ? t.sprite.colors[E.hash(house.id) % t.sprite.colors.length] : '#9aa4b0')
  const stale = () => !state || (!state.off && Date.now() - state.at > STALE_MS)
  const ago = ms => E.span(Math.max(0, ms))

  // -------------------------------------------------------------------------
  // The map: one picture in a shadow root of its own, so its styles and ids are its own.
  // -------------------------------------------------------------------------
  const mapHost = $('map')
  const mapRoot = mapHost.attachShadow({ mode: 'open' })
  const ratio = E.MAP_W / E.MAP_H
  let small = false // Mini was pressed
  let layout = (TEST ? '' : pref('layout')) || 'auto'
  let drawerOpen = false // the drawer layouts: are the cards slid out
  let size = (TEST ? '' : pref('size')) || 'auto' // card detail: basic, medium or full, as on the desktop
  // The map sits at the top and the cards take what it leaves, so nothing is empty: beside it, the map is as tall as the
  // window allows and the cards fill the width left over; under it, the map is as wide as the window and the cards fill
  // the height left over, in rows, and scroll sideways once the rows are full. The map keeps room for one row (or
  // column) of basic cards; Auto detail then picks the fullest cards that all fit in the room left.
  const BAR = 32
  const cardH = { basic: 74, medium: 167, full: 291 } // measured again once the cards are drawn
  const cardW = (sz, l) => (sz === 'full' ? 300 : l === 'side' ? 260 : 250)
  // The room kept for the cards: one of the size picked, or of basic ones under Auto. 17: the padding and the border.
  function fit(l) {
    const v = view()
    const docked = open && !isOver() && !isVert() && l !== 'side' && l !== 'cards'
    const W = v.w - (docked ? 330 : 0), H = v.height - BAR - panelH()
    const sz = size === 'auto' ? 'basic' : size
    if (l === 'side') {
      const mapW = Math.max(0, Math.floor(Math.min(H * ratio, W - cardW(sz, l) - 17)))
      return { mapW, deckW: W - mapW, deckH: H }
    }
    const mapH = Math.max(0, Math.floor(Math.min(W / ratio, H - cardH[sz] - 17)))
    return { mapW: Math.floor(mapH * ratio), deckW: W, deckH: H - mapH }
  }
  const grid = (sz, l, f) => ({
    cols: Math.floor((f.deckW - 8) / (cardW(sz, l) + 8)),
    rows: Math.floor((f.deckH - 8) / (cardH[sz] + 8)),
  })
  function cardSize(l, f, n) {
    if (size !== 'auto') return size
    if (l === 'cards') return 'full'
    if (l === 'dside' || l === 'dunder') return 'medium'
    for (const sz of ['full', 'medium']) {
      const g = grid(sz, l, f)
      if (g.cols >= 1 && g.rows >= 1 && n <= g.cols * g.rows) return sz
    }
    return 'basic'
  }
  // Auto: cards beside a window wider than the map's shape, under one taller; a window too small to give the map most
  // of itself keeps the map and slides the cards out over it.
  const lay = () => {
    if (isMini()) return 'map'
    if (layout !== 'auto') return layout
    const v = view(), H = v.height - BAR
    const l = v.w / H > ratio ? 'side' : 'under'
    return fit(l).mapW < Math.min(v.w, H * ratio) * .6 ? (l === 'side' ? 'dside' : 'dunder') : l
  }
  const isMini = () => small || view().w < 360 || view().height < 230
  const isOver = () => view().w < 1100
  // Taller than wide: the panel docks across the bottom instead of beside the map or over it.
  const isVert = () => view().height > view().w
  const panelH = () => (open && isVert() && !isMini() ? Math.round(view().height * 0.3) : 0)

  /** What a map this wide shows: the smaller it is, the less is on it. */
  function options(t, width, mini) {
    const small = width < 600
    return {
      now: Date.now(), map: t.map, cards: false, portals: true,
      key: !mini && state.cfg.key !== false && width >= 820,
      chat: mini ? 'off' : state.cfg.chat,
      hud: !mini && !small, zones: !mini && !small, mark: !mini,
      names: true, selected: mini ? undefined : selected,
      maxBubbles: small ? 2 : 6,
      unitPx: mini ? 20 : small ? 26 : 36,
    }
  }

  function paint(root, engine, w, height, mini) {
    const t = theme()
    if (!t || !state) return false
    const width = Math.max(120, Math.floor(Math.min(w, height * ratio)))
    const r = engine.rtsOverlay(t, t.sprite, houses(), width, options(t, width, mini))
    root.innerHTML = `<style>svg{display:block;width:100%;height:100%}[data-u]{cursor:pointer}</style>${r.svg}`
    return true
  }

  function draw() {
    const stage = $('stage')
    const mini = isMini()
    document.body.classList.toggle('mini', mini)
    const l = lay()
    for (const k of ['side', 'under', 'cards', 'dside', 'dunder']) document.body.classList.toggle(`lay-${k}`, l === k)
    document.body.classList.toggle('over', !isVert() && (isOver() || l === 'side' || l === 'cards'))
    document.body.classList.toggle('narrow', view().w < 600)
    document.body.classList.toggle('stale', stale() || !!(state && state.off))
    if (document.hidden && !pip) return
    if (paint(mapRoot, E, stage.clientWidth, stage.clientHeight, mini)) dirty = false
    if (pip) paintMini()
  }

  mapHost.addEventListener('pointerdown', e => {
    const hit = e.composedPath().find(n => n.dataset && n.dataset.u)
    if (hit) {
      const house = houses().find(x => hit.dataset.u.startsWith(`${x.id}:`))
      if (house) return choose(house.id)
    }
    if (open && isOver() && !isVert()) shut()
  })

  // -------------------------------------------------------------------------
  // The bar under the map: the counts, a chip for each session, the dimension, the feed, the mini map.
  // -------------------------------------------------------------------------
  function chips() {
    const t = theme()
    const list = [...houses()].sort((a, b) => Number(waits(b)) - Number(waits(a)))
    const n = waiting()
    const crew = list.reduce((k, house) => k + house.villagers.filter(v => v.mode !== 'idle').length, 0)
    $('counts').textContent = view().w < 600 ? `${list.length} · ${crew} busy` : `${list.length} ${list.length === 1 ? 'session' : 'sessions'} · ${crew} busy${n ? ` · ${n} waiting` : ''}`
    $('counts').title = 'Sessions, and agents at work'
    $('pipbtn').textContent = view().w < 600 ? 'Mini' : 'Mini map'
    const box = $('chips')
    box.textContent = ''
    for (const house of list) {
      const w = waits(house)
      const b = el('button', `chip${w ? ' wait' : busy(house) ? ' busy' : ''}${house.id === selected && open ? ' on' : ''}`)
      b.title = `${house.name}: ${w ? 'needs you' : busy(house) ? 'at work' : 'resting'}`
      const dot = el('i')
      dot.style.background = colorOf(t, house)
      b.append(dot, el('b', '', house.name), el('s', '', w ? '!' : busy(house) ? '●' : 'z'))
      b.addEventListener('pointerdown', () => choose(house.id))
      box.append(b)
    }
    const bar = $('minibar')
    bar.className = n ? 'wait' : ''
    bar.textContent = (n ? `${n} ${n === 1 ? 'needs' : 'need'} you` : `${list.length} ${list.length === 1 ? 'session' : 'sessions'} · ${crew} busy`) + (small ? ' · click to enlarge' : '')
  }

  // -------------------------------------------------------------------------
  // The panel: a session's agents now, its sheet, or the feed.
  // -------------------------------------------------------------------------
  function choose(id) {
    selected = id
    open = true
    if (tab === 'feed') tab = 'now'
    dirty = true
    refresh()
  }
  function shut() {
    open = false
    selected = undefined
    dirty = true
    refresh()
  }

  const sheetRoot = (() => {
    const host = el('div')
    host.id = 'sheet'
    host.attachShadow({ mode: 'open' })
    return host
  })()

  // Every session's card, waiting ones first: click one to follow it on the map.
  const cards = new Map()
  function deck() {
    const d = $('deck')
    const l = lay()
    $('lay').value = layout
    $('size').value = size
    d.hidden = l === 'map'
    const drawer = l === 'dside' || l === 'dunder'
    document.body.classList.toggle('dopen', drawer && drawerOpen)
    const n = waiting()
    $('dhandle').innerHTML = ''
    $('dhandle').append(document.createTextNode(drawerOpen ? (l === 'dside' ? 'Cards ▸' : '▾ Cards') : (l === 'dside' ? '◂ Cards' : '▴ Cards')))
    if (n) $('dhandle').append(el('span', 'n', ` ${n}!`))
    if (d.hidden || (drawer && !drawerOpen)) return
    const t = theme()
    if (!t || !state) return
    const now = Date.now()
    // Auto: basic beside or under the map, full when the cards have the window.
    const list = [...houses()].sort((a, b) => Number(waits(b)) - Number(waits(a)))
    const f = fit(l)
    const sz = cardSize(l, f, list.length)
    const w = cardW(sz, l)
    document.body.style.setProperty('--deckw', `${l === 'side' ? f.deckW : w + 17}px`)
    if (l === 'under') {
      // As many rows as the height holds; more columns than the width holds only when the rows are full.
      const g = grid(sz, l, f)
      const rows = Math.max(1, g.rows)
      const cols = Math.max(Math.min(list.length, Math.max(1, g.cols)), Math.ceil(list.length / rows))
      d.style.setProperty('--deckh', `${f.deckH}px`)
      d.style.setProperty('--cols', String(Math.max(1, cols)))
    }
    const keep = []
    for (const house of list) {
      let c = cards.get(house.id)
      if (!c) {
        c = el('div', 'card')
        c.attachShadow({ mode: 'open' })
        // A press on an artifact's link opens it: choosing would draw the card again under the press, link and all.
        c.addEventListener('pointerdown', e => { if (!e.composedPath().some(n => n.localName === 'a')) choose(house.id) })
        cards.set(house.id, c)
      }
      const st = house.stats
      const s = E.sheetSvg({
        home: house, color: colorOf(t, house), sprite: t.sprite, rts: t, now, width: w, helperWidth: Math.round(w / 2), basic: sz === 'basic', medium: sz === 'medium', withPortrait: true, compacting: false, slots: true, noHelpers: true,
        levelUp: !!(st && st.levelUpAt && now - st.levelUpAt < 90000), badge: house.newBadge && now - house.newBadge.at < 300000 ? house.newBadge.id : undefined, newMs: 600000,
      })
      c.shadowRoot.innerHTML = `<style>svg{display:block}</style>${s.svg}`
      c.className = `card${waits(house) ? ' wait' : ''}${house.id === selected && open ? ' on' : ''}`
      keep.push(c)
    }
    for (const id of [...cards.keys()]) if (!list.some(house => house.id === id)) cards.delete(id)
    d.replaceChildren(...keep)
    // The real height of a card, for the next fit: a change of more than a little moves the map and the cards.
    const tall = Math.max(0, ...keep.map(c => c.offsetHeight))
    if (tall && Math.abs(tall - cardH[sz]) > 4) {
      cardH[sz] = tall
      dirty = true
    }
    if (l === 'dunder') document.body.style.setProperty('--deckh', `${d.offsetHeight}px`)
  }

  function panel() {
    const p = $('panel')
    const t = theme()
    const house = houses().find(x => x.id === selected)
    if (selected && !house) selected = undefined
    if (!house && tab !== 'feed') open = false
    p.hidden = !open
    if (!open) return
    const now = Date.now()
    for (const b of $('tabs').children) {
      b.className = b.dataset.tab === tab ? 'on' : ''
    }
    $('tabs').hidden = !house
    p.classList.toggle('tall', tab !== 'now')
    // Over a small map it sits away from the session it is about.
    const main = house && house.villagers.find(v => v.id === 'main')
    const zone = t && main && t.zones[E.ACTIVITY_OF[main.place || 'home']]
    p.classList.toggle('top', tab === 'now' && !!zone && zone.y >= E.MAP_H / 2)
    $('hue').style.background = house ? colorOf(t, house) : '#c9a85a'
    $('hue').hidden = !house
    $('who').textContent = house ? house.name : 'Feed'
    const st = house && house.stats
    $('sub').textContent = house ? [st && st.xp ? `Lv ${E.levelOf(st.xp)}` : '', st ? E.modelName(st.model) || '' : '', house.journal ? house.journal.branch : ''].filter(Boolean).join(' · ') : ''
    const body = $('body')
    if (tab === 'sheet' && house && t) {
      const s = E.sheetSvg({
        home: house, color: colorOf(t, house), sprite: t.sprite, rts: t, now, width: 306, helperWidth: 150, basic: false, withPortrait: true, compacting: false, slots: true, noHelpers: true,
        levelUp: !!(st && st.levelUpAt && now - st.levelUpAt < 90000), badge: house.newBadge && now - house.newBadge.at < 300000 ? house.newBadge.id : undefined, newMs: 600000,
      })
      sheetRoot.shadowRoot.innerHTML = `<style>svg{display:block}</style>${s.svg}`
      body.replaceChildren(sheetRoot)
      return
    }
    const rows = []
    if (tab === 'feed' || !house) {
      if (!feed.length) rows.push(el('div', 'empty', 'Nothing has happened yet.'))
      for (const f of feed) {
        const r = el('div', 'row')
        const dot = el('i')
        dot.style.background = f.id && t ? colorOf(t, f) : '#9aa4b0'
        const what = el('span', '', f.text)
        what.style.color = '#c9d1dd'
        r.append(dot, what, el('em', '', `${ago(now - f.at)} ago`))
        rows.push(r)
      }
    } else {
      for (const v of house.villagers) {
        const at = t ? E.spot(t, v) : { dot: '#9aa4b0', text: '' }
        const r = el('div', `row${v.waiting ? ' wait' : ''}`)
        const dot = el('i')
        dot.style.background = at.dot
        const said = v.say && now - v.say.at < 120000 ? `"${v.say.text}"` : ''
        r.append(dot, el('b', '', v.id === 'main' ? 'Claude' : v.label || v.type || 'agent'), el('span', '', v.waiting ? 'needs you' : [at.text, said].filter(Boolean).join('  ')), el('em', '', v.since ? ago(now - v.since) : ''))
        rows.push(r)
      }
      if (house.boss) rows.push(el('div', 'line', `Boss: ${t ? t.boss.name : ''}  ${house.boss.cmd}  ×${house.boss.fails}`))
      const q = house.quests || []
      const bits = [q.length ? `Quests ${q.filter(x => x.status === 'completed').length}/${q.length}` : '', (house.loot || []).length ? `Loot ${house.loot.length}` : '', house.journal ? `${house.journal.changed} not committed` : ''].filter(Boolean)
      if (bits.length) rows.push(el('div', 'line', bits.join(' · ')))
      for (const a of (house.artifacts || []).slice(0, 3)) {
        if (!ARTIFACT.test(a.url)) continue
        const line = el('div', 'line', 'Published: ')
        const link = el('a', '', a.title)
        link.href = a.url
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        line.append(link)
        rows.push(line)
      }
    }
    body.replaceChildren(...rows)
  }

  for (const b of $('tabs').children) {
    b.addEventListener('pointerdown', () => {
      tab = b.dataset.tab
      refresh()
    })
  }
  $('close').addEventListener('pointerdown', shut)
  $('feedbtn').addEventListener('pointerdown', () => {
    if (open && tab === 'feed') return shut()
    tab = 'feed'
    open = true
    refresh()
  })
  $('dhandle').addEventListener('click', () => {
    drawerOpen = !drawerOpen
    refresh()
  })
  $('size').addEventListener('change', e => {
    size = e.target.value
    pref('size', size)
    dirty = true
    refresh()
  })
  $('lay').addEventListener('change', e => {
    layout = e.target.value
    pref('layout', layout)
    dirty = true
    refresh()
  })
  $('dim').addEventListener('change', e => {
    pick = e.target.value
    pref('dim', pick)
    dirty = true
    refresh()
  })
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && open) shut()
    else if (e.key === 'Escape' && drawerOpen) { drawerOpen = false; refresh() }
  })

  // -------------------------------------------------------------------------
  // The feed: what the reports say happened lately, then what changes from one state to the next.
  // -------------------------------------------------------------------------
  function say(house, text, at) {
    feed.unshift({ at: at || Date.now(), text, id: house.id })
    if (feed.length > 100) feed.length = 100
  }
  const badgeName = id => (E.BADGES[id] ? E.BADGES[id].name : id)

  function seed(s) {
    feed = []
    const day = Date.now() - 86400000
    for (const house of s.houses) {
      for (const l of house.loot || []) if (l.at > day) say(house, `${house.name} got loot: ${l.icon} ${l.name}`, l.at)
      for (const a of house.artifacts || []) if (a.at > day) say(house, `${house.name} published ${a.title}`, a.at)
      if (house.boss && house.boss.since > day) say(house, `A boss stands before ${house.name}: ${house.boss.cmd}`, house.boss.since)
      if (house.stats && house.stats.levelUpAt > day) say(house, `${house.name} reached Lv ${E.levelOf(house.stats.xp || 0)}`, house.stats.levelUpAt)
      if (house.newBadge && house.newBadge.at > day) say(house, `${house.name} earned ${badgeName(house.newBadge.id)}`, house.newBadge.at)
      for (const v of house.villagers) if (v.id !== 'main' && v.since > day) say(house, `${v.label || v.type || 'A helper'} joined ${house.name}`, v.since)
    }
    feed.sort((a, b) => b.at - a.at)
  }

  function events(a, b) {
    const n0 = feed.length && feed[0]
    const old = new Map(a.houses.map(house => [house.id, house]))
    for (const house of b.houses) {
      const was = old.get(house.id)
      old.delete(house.id)
      if (!was) {
        say(house, `${house.name} arrived`)
        continue
      }
      const crew = new Map(was.villagers.map(v => [v.id, v]))
      for (const v of house.villagers) {
        const w = crew.get(v.id)
        crew.delete(v.id)
        const name = v.id === 'main' ? house.name : `${v.label || v.type || 'A helper'} (${house.name})`
        if (!w && v.id !== 'main') say(house, `${v.label || v.type || 'A helper'} joined ${house.name}`)
        if (v.waiting && !(w && w.waiting)) say(house, `${name} needs you`)
        if (w && w.waiting && !v.waiting) say(house, `${name} was answered`)
      }
      for (const v of crew.values()) if (v.id !== 'main') say(house, `${v.label || v.type || 'A helper'} left ${house.name}`)
      if (house.boss && !was.boss) say(house, `A boss stands before ${house.name}: ${house.boss.cmd}`)
      else if (house.boss && was.boss && house.boss.fails > was.boss.fails) say(house, `${house.name}'s boss grew: ×${house.boss.fails}`)
      else if (!house.boss && was.boss) say(house, `${house.name} defeated its boss`)
      const loot = house.loot && house.loot[0]
      if (loot && loot.at > ((was.loot && was.loot[0] && was.loot[0].at) || 0) && loot.icon !== '👹') say(house, `${house.name} got loot: ${loot.icon} ${loot.name}`)
      if (house.stats && house.stats.levelUpAt && house.stats.levelUpAt !== (was.stats && was.stats.levelUpAt)) say(house, `${house.name} reached Lv ${E.levelOf(house.stats.xp || 0)}`)
      if (house.newBadge && house.newBadge.id !== (was.newBadge && was.newBadge.id)) say(house, `${house.name} earned ${badgeName(house.newBadge.id)}`)
      const seen = new Set((was.artifacts || []).map(x => x.url))
      for (const x of house.artifacts || []) if (!seen.has(x.url)) say(house, `${house.name} published ${x.title}`)
    }
    for (const house of old.values()) say(house, `${house.name} left`)
    if (feed.length && feed[0] !== n0) ticker(feed[0].text)
  }

  function ticker(text) {
    const t = $('ticker')
    t.hidden = true
    t.textContent = text
    void t.offsetWidth // so the fade starts over
    t.hidden = false
  }
  $('ticker').addEventListener('animationend', () => { $('ticker').hidden = true })

  // -------------------------------------------------------------------------
  // The title and the icon: how many agents wait for the person, seen from the taskbar.
  // -------------------------------------------------------------------------
  let badge = -1
  const icon = document.createElement('link')
  icon.rel = 'icon'
  document.head.append(icon)
  function alertMark() {
    const n = waiting()
    // A change asked for by the on-top button rides on the title until the state says it was made (see onTop).
    const ask = wantTop === undefined ? '' : wantTop ? ' [top]' : ' [free]'
    document.title = `${n ? `(${n}) ` : ''}Agent Dimensions${ask}`
    if (n === badge) return
    badge = n
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')
    // A portal: a dark oval with a bright rim.
    g.fillStyle = '#12061f'
    g.strokeStyle = '#b06bff'
    g.lineWidth = 7
    g.beginPath()
    g.ellipse(32, 32, 19, 27, 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.strokeStyle = '#ffd166'
    g.lineWidth = 2.5
    g.beginPath()
    g.ellipse(32, 32, 12, 19, 0, 0, Math.PI * 2)
    g.stroke()
    if (n) {
      g.fillStyle = '#ff3b30'
      g.beginPath()
      g.arc(44, 20, 19, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#fff'
      g.font = '800 28px "Segoe UI",system-ui,sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(n > 9 ? '9+' : String(n), 44, 22)
    }
    icon.href = c.toDataURL('image/png')
  }

  function need() {
    const b = $('need')
    const asking = stale() ? [] : houses().filter(waits)
    b.hidden = asking.length === 0 || (open && asking.some(house => house.id === selected))
    if (b.hidden) return
    b.textContent = asking.length === 1 ? `${asking[0].name} needs you` : `${asking.length} sessions need you`
    b.dataset.id = asking[0].id
  }
  $('need').addEventListener('pointerdown', e => choose(e.currentTarget.dataset.id))

  function note(text) {
    const n = $('note')
    n.hidden = !text
    n.textContent = text || ''
  }

  // -------------------------------------------------------------------------
  // The mini map: a small window that stays on top (Edge and Chrome), with a map of its own.
  // -------------------------------------------------------------------------
  // One window: Mini shrinks this one to a small map (the browser may keep it as is: the layout turns small either way),
  // and a click on the small map's bar brings it back.
  let wasSize
  $('pipbtn').hidden = false
  $('pipbtn').addEventListener('click', () => {
    wasSize = [outerWidth, outerHeight]
    small = true
    try { resizeTo(360, 250) } catch (e) {}
    dirty = true
    refresh()
  })
  $('minibar').addEventListener('click', () => {
    if (!small) return
    small = false
    try { if (wasSize) resizeTo(wasSize[0], wasSize[1]) } catch (e) {}
    dirty = true
    refresh()
  })
  function paintMini() {}

  // On top of other windows or not (Windows only): the page can't do it, so it asks by its title, which the mod reads.
  let wantTop // what was asked, until the state agrees
  function onTop() {
    const has = !!state && !state.off && typeof state.cfg.top === 'boolean'
    if (has && wantTop === state.cfg.top) wantTop = undefined
    const on = has && (wantTop === undefined ? state.cfg.top : wantTop)
    for (const id of ['topbtn', 'toptool']) {
      const b = $(id)
      b.hidden = !has
      if (!b.firstChild) b.append(el('i', '', '📌'))
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', String(on))
      b.title = on ? 'Kept on top of other windows: click to let it go behind them' : 'Goes behind other windows: click to keep it on top'
    }
  }
  for (const id of ['topbtn', 'toptool']) {
    $(id).addEventListener('click', e => {
      e.stopPropagation()
      if (!state || typeof state.cfg.top !== 'boolean') return
      wantTop = !(wantTop === undefined ? state.cfg.top : wantTop)
      refresh()
    })
  }

  // -------------------------------------------------------------------------
  // Each tick: read the state again, and say so when it has stopped coming.
  // -------------------------------------------------------------------------
  function refresh() {
    if (state && state.off) note('Stopped. Run /portal window to start it again.')
    else if (!state) note(Date.now() - started > 5000 ? 'Waiting for Claude Code. Run /portal window in a session.' : '')
    else if (stale()) note(`Claude Code isn't running. Last seen ${ago(Date.now() - state.at)} ago.`)
    else note('')
    onTop()
    alertMark()
    chips()
    panel()
    document.body.classList.toggle('vdock', isVert())
    document.body.style.setProperty('--pb', `${panelH()}px`)
    deck()
    need()
    if (dirty || (settle && Date.now() >= settle)) {
      if (settle && Date.now() >= settle) settle = 0
      draw()
    } else {
      document.body.classList.toggle('stale', stale() || !!(state && state.off))
    }
  }

  const started = Date.now()
  function tick() {
    load('../window-state.js')
    refresh()
  }

  // The map is drawn again for the room it has, whatever changed that: the window, or the panel beside it.
  let sized
  new ResizeObserver(() => {
    clearTimeout(sized)
    sized = setTimeout(() => {
      dirty = true
      refresh()
    }, 120)
  }).observe($('stage'))
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      dirty = true
      refresh()
    }
  })

  // A window of its own opens at a size that suits the map, the first time; after that the browser remembers.
  if (!TEST && !pref('sized')) {
    pref('sized', '1')
    try { resizeTo(900, 560) } catch (e) {}
  }

  // A page's own timers slow to a crawl in a window nobody is looking at, and the count on its icon would be late:
  // a worker's do not.
  let ticking = false
  try {
    const worker = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${TICK_MS})`], { type: 'text/javascript' })))
    worker.onmessage = () => {
      ticking = true
      tick()
    }
  } catch (e) {}
  setInterval(() => { if (!ticking) tick() }, TICK_MS)
  load('../window-dims.js')
  tick()
})()
