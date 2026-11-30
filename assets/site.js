/* Agent Dimensions launch page. Vanilla JS, no build step, no network beyond this folder.
   The maps, characters, cards and bosses are drawn by the mod's own renderers (assets/engine.js)
   from mock sessions. */
(() => {
  'use strict'
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e }
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
  const BASE = 'assets/'
  const root = document.documentElement

  // ------------------------------------------------------------------ worlds
  // Order of the run, each world's palette, and a line of personality. Area names, characters and bosses come from the mod.
  const WORLDS = [
    { key: 'neon', pal: ['#ff4fa3', '#ffb347', '#2ee6d6', '#12061f', '#3a0f5c'], line: 'The hub. Pastel suits, shades at sundown, helpers cruising in low open-top cars. Fail your tests and a Swamp gator comes looking for you.' },
    { key: 'cats', pal: ['#ff8a5c', '#ffd166', '#7fd1c7', '#24130c', '#5a3220'], line: 'Tabbies in team vests, kittens in bibs. Reading happens at the Bookshelf, resting on the Sunny cushions. The boss is The Vacuum. Obviously.' },
    { key: 'medieval', pal: ['#e4572e', '#f2c14e', '#8fd17f', '#131f12', '#2f4a25'], line: 'A castle bailey of retainers and their squires. Plans get drawn at the War table. Failing tests wake the Dragon.' },
    { key: 'space', pal: ['#8b7bff', '#5ad1ff', '#ffb86b', '#050a18', '#14254a'], line: 'Astronauts and service bots on a cutaway station. Commands run in the Reactor. When tests fail, a Rogue drone gets loose.' },
    { key: 'pirates', pal: ['#ff6b4a', '#f4c95d', '#3fd0c9', '#07222b', '#0f4a57'], line: 'Captains in tricorns, deckhands in bandanas. Commands fire from the Gun battery. Red tests raise the Kraken.' },
    { key: 'trippy', pal: ['#ff5fd2', '#ffe14d', '#5ff5e1', '#1a0b4d', '#4a1fa8'], line: 'A floating mandala island of third-eye mushroom oracles and one-eyed spores. Planning happens at the Third Eye. The boss is a Bad trip.' },
    { key: 'office', pal: ['#ff9d5c', '#ffd27a', '#7fb6ff', '#141a24', '#2c3a4f'], line: 'An open-plan office: Workstations, a Whiteboard, a Break area. Juniors do the running around. The final boss is a Paper Jam.' },
    { key: 'aliens', pal: ['#c084fc', '#7dffb0', '#5ee7ff', '#0d0a2a', '#2a1f66'], line: 'A colony of explorers with saucer-drone helpers. The web arrives by Beam pad. Fail a test run and the Crater worm surfaces.' },
    { key: 'reef', pal: ['#ff8fa3', '#ffd166', '#4de3d0', '#031c28', '#0a4a5c'], line: 'Hard-hat divers and seahorse helpers on the seabed. Edits bloom in the Coral garden. Failing tests bring the Shark.' },
    { key: 'tribe', pal: ['#ff7a3d', '#ffc857', '#a3d977', '#0e1a0d', '#28421f'], line: 'A village in a forest clearing, apprentices in wolf hoods. Commands burn at the Fire pit. The boss is a Mammoth.' },
    { key: 'bytes', pal: ['#39ff9c', '#ffd23b', '#35c8ff', '#04110c', '#0c3324'], line: 'Byte bots and one-eyed bits on an isometric motherboard. Commands run on the CPU core. The boss, fittingly, is a Virus.' },
    { key: 'dashboard', pal: ['#8fb8ff', '#c9a85a', '#4cd964', '#0a0d13', '#1a2433'], line: 'No scenery. One monitoring board, six panels, one per activity. For when someone serious walks past. The boss is just a Bug.' },
  ]
  const N = WORLDS.length
  const idxOf = key => WORLDS.findIndex(w => w.key === key)
  const paint = (node, pal) => { ['--a', '--b', '--c', '--bg', '--bg2'].forEach((v, i) => node.style.setProperty(v, pal[i])) }

  const data = {}
  const loading = {}
  const resolvers = {}
  window.ADWorld = (key, d) => { data[key] = d; if (resolvers[key]) resolvers[key](d) }
  const loadWorld = key => loading[key] ?? (loading[key] = new Promise((res, rej) => {
    resolvers[key] = res
    const s = document.createElement('script')
    s.src = `${BASE}worlds/${key}.js`
    s.onerror = () => rej(new Error(`world ${key}`))
    document.head.append(s)
  }))

  // ------------------------------------------------------------------ motion and sound switches
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let motion = !reduce.matches
  const motionSubs = []
  const motionBtn = $('#motionBtn')
  function setMotion(on) {
    motion = on
    root.classList.toggle('still', !on)
    motionBtn.setAttribute('aria-pressed', String(on))
    motionBtn.textContent = `Motion: ${on ? 'on' : 'off'}`
    views.forEach(v => v.render())
    motionSubs.forEach(f => f())
  }
  motionBtn.addEventListener('click', () => setMotion(!motion))
  const views = []
  reduce.addEventListener?.('change', e => setMotion(!e.matches))

  let sound = false
  const soundBtn = $('#soundBtn')
  const chimes = {}
  function chime(key) {
    if (!sound) return
    const a = chimes[key] ?? (chimes[key] = new Audio(`${BASE}sounds/${key}.wav`))
    a.volume = 0.5
    a.currentTime = 0
    a.play().catch(() => {})
  }
  soundBtn.addEventListener('click', () => {
    sound = !sound
    soundBtn.setAttribute('aria-pressed', String(sound))
    soundBtn.textContent = `Sound: ${sound ? 'on' : 'off'}`
    if (sound) chime(WORLDS[run.from]?.key ?? 'neon')
  })

  // ------------------------------------------------------------------ copy buttons (need no engine)
  $$('.copy').forEach(b => b.addEventListener('click', async () => {
    const text = $(`#${b.dataset.copy}`).textContent
    let ok = false
    try { await navigator.clipboard.writeText(text); ok = true } catch {
      const t = el('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select()
      try { ok = document.execCommand('copy') } catch {}
      t.remove()
    }
    b.textContent = ok ? 'Copied' : 'Select it'
    b.classList.toggle('done', ok)
    setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('done') }, 1600)
  }))

  // ------------------------------------------------------------------ reveal on scroll
  const revealer = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
  $$('.rules li, .dispatch, .sheet-grid, .roster, .tile, .term, .privacy, .way, .drive, .final').forEach(n => { n.classList.add('rv'); revealer.observe(n) })

  // The sky art only moves while its section is on screen.
  $$('.hero, .install').forEach(sec => new IntersectionObserver(es => sec.classList.toggle('offscreen', !es[0].isIntersecting)).observe(sec))

  const run = { from: 0 } // filled in below; the sound switch reads run.from
  if (typeof window.ADEngine !== 'function') { setMotion(motion); return }
  const E0 = window.ADEngine()
  const themeOf = key => E0.RTS_THEMES.find(t => t.key === key)
  const ACTS = ['read', 'edit', 'run', 'web', 'plan', 'idle']
  const PLACE = { read: 'library', edit: 'workshop', run: 'forge', web: 'post', plan: 'hall', idle: 'home' }

  // ------------------------------------------------------------------ the mock sessions
  const min = 60_000
  function makeCast(now) {
    const v = (id, label, type, mode, place, extra = {}) => ({ id, label, type, mode, place, since: now - 3 * min, ...extra })
    const house = (id, villagers, extra = {}) => ({ id, name: id, cwd: `/work/${id}`, updated: now, ended: false, active: now, villagers, ...extra })
    return {
      web: house('web-app', [v('main', 'Claude', 'main', 'work', 'workshop', { say: { text: 'Editing Checkout.tsx', at: now, big: true } }), v('a1', 'Explore', 'Explore', 'research', 'library', { ctx: 34 }), v('a2', 'Plan', 'Plan', 'research', 'hall', { ctx: 12 })], { boss: { cmd: 'npm test', fails: 2, since: now - 4 * min }, stats: {} }),
      api: house('api', [v('main', 'Claude', 'main', 'work', 'forge', { say: { text: 'Running npm run build', at: now, big: true } })], { stats: {} }),
      docs: house('docs', [v('main', 'Claude', 'main', 'idle', 'home')], { stats: {} }),
      infra: house('infra', [v('main', 'Claude', 'main', 'work', 'library')], { stats: {} }),
    }
  }
  const unit = (h, id) => h.villagers.find(x => x.id === id)
  function go(h, id, place, text, big = false) {
    const u = unit(h, id)
    if (!u) return
    const now = Date.now()
    u.place = place
    u.mode = place === 'home' ? 'idle' : 'work'
    u.since = now
    u.waiting = false
    u.say = text ? { text, at: now, big } : undefined
  }
  // What the agents say follows the mod's own lines: "Editing x", "Running x", "Googling x", "Sending a helper: x".
  const SCRIPT = [
    S => go(S.web, 'main', 'workshop', 'Editing Checkout.tsx', true),
    S => go(S.api, 'main', 'forge', 'Running npm run build', true),
    S => go(S.web, 'a1', 'library', 'Searching for "taxRate"'),
    S => { unit(S.infra, 'main').waiting = true },
    S => { if (!unit(S.api, 'a1')) S.api.villagers.push({ id: 'a1', label: 'general-purpose', type: 'general-purpose', mode: 'work', place: 'post', since: Date.now(), say: { text: 'Googling "webhook retries"', at: Date.now(), big: true } }) },
    S => { go(S.web, 'main', 'forge', 'Running npm test', true); S.web.boss = { cmd: 'npm test', fails: (S.web.boss?.fails ?? 0) + 1, since: S.web.boss?.since ?? Date.now() } },
    S => go(S.docs, 'main', 'workshop', 'Writing install.md', true),
    S => go(S.infra, 'main', 'forge', 'Running terraform plan', true),
    S => go(S.web, 'main', 'workshop', 'Editing useCart.ts', true),
    S => go(S.api, 'main', 'hall', 'Sending a helper: audit routes', true),
    S => { go(S.web, 'main', 'forge', 'Boss defeated!', true); S.web.boss = undefined; S.web.stats.levelUpAt = Date.now() },
    S => go(S.docs, 'main', 'home'),
    S => go(S.web, 'a2', 'post', 'Reading docs.stripe.com'),
    S => { S.api.villagers = S.api.villagers.filter(x => x.id !== 'a1'); go(S.api, 'main', 'library', 'Reading routes.ts') },
    S => go(S.infra, 'main', 'hall', 'Sending a helper: check drift', true),
    S => go(S.web, 'a2', 'hall'),
    S => go(S.api, 'main', 'forge', 'Running npm run build', true),
    S => { go(S.web, 'main', 'forge', 'Running npm test', true); S.web.boss = { cmd: 'npm test', fails: 1, since: Date.now() } },
    S => go(S.infra, 'main', 'library', 'Reading main.tf'),
    S => go(S.web, 'a1', 'workshop', 'Looking for *.test.ts'),
  ]

  // ------------------------------------------------------------------ a live map
  const MAP_CSS = '<style>:host{display:block}:host>svg{display:block;width:100%;height:auto}:host(.paused) *{animation-play-state:paused!important}</style>'
  class MapView {
    constructor(host, { key, houses, showKey = false }) {
      this.host = host
      this.E = window.ADEngine() // its own walk state
      this.houses = houses
      this.showKey = showKey
      this.shadow = host.attachShadow({ mode: 'open' })
      this.w = 0
      this.ro = new ResizeObserver(() => { if (Math.abs(host.clientWidth - this.w) > 2) this.render() })
      this.ro.observe(host)
      views.push(this)
      this.setWorld(key)
    }
    async setWorld(key) {
      this.key = key
      this.ready = false
      try {
        const d = await loadWorld(key)
        if (this.key !== key) return
        this.d = d
        this.theme = this.E.RTS_THEMES.find(t => t.key === key)
        this.ready = true
        this.render()
        this.onready?.()
      } catch { /* the frame stays empty */ }
    }
    render() {
      if (!this.ready) return
      const w = this.host.clientWidth
      if (!w) return
      this.w = w
      const draw = now => this.E.rtsOverlay(this.theme, this.d.sprite, this.houses(), w, now, this.d.map, false, this.showKey && w >= 820, false, 0, 'chatty', false)
      const now = Date.now()
      // With motion off nothing walks: the first drawing notes where everyone is headed, the second shows them there.
      const r = motion ? draw(now) : (draw(now), draw(now + 7000))
      this.shadow.innerHTML = MAP_CSS + r.svg
      this.frozen = undefined
      if (!motion) this.pause(true)
    }
    pause(on) { this.host.classList.toggle('paused', on) }
    freeze(on) {
      if (this.frozen === on) return
      this.frozen = on
      const svg = this.shadow.querySelector('svg')
      if (!svg) { this.frozen = undefined; return }
      if (on) svg.pauseAnimations(); else svg.unpauseAnimations()
    }
    destroy() { this.ro.disconnect(); const i = views.indexOf(this); if (i >= 0) views.splice(i, 1) }
  }

  /** Plays the script over a map: a step every few seconds, each a redraw (the mod draws the walk between). */
  class Director {
    constructor(view, cast, { ms = 2600, at = 0 } = {}) { this.view = view; this.cast = cast; this.ms = ms; this.i = at; this.timer = 0 }
    start() {
      if (this.timer || !motion) return
      this.view.pause(false)
      this.timer = setInterval(() => { SCRIPT[this.i++ % SCRIPT.length](this.cast); this.view.render() }, this.ms)
    }
    stop(freeze = true) { clearInterval(this.timer); this.timer = 0; if (freeze) this.view.pause(true) }
  }

  /** Runs `on(true|false)` as a node enters and leaves the screen. */
  const whileSeen = (node, on, margin = '80px') => new IntersectionObserver(es => es.forEach(e => on(e.isIntersecting)), { rootMargin: margin }).observe(node)

  // ------------------------------------------------------------------ hero
  {
    const cast = makeCast(Date.now())
    const view = new MapView($('#heroMap'), { key: 'neon', houses: () => Object.values(cast), showKey: true })
    const dir = new Director(view, cast, { ms: 2400 })
    let seen = false
    const sync = () => (seen && motion ? dir.start() : dir.stop())
    whileSeen($('#heroMap'), s => { seen = s; sync() })
    motionSubs.push(sync)
  }

  // ------------------------------------------------------------------ the city: you're dispatch
  {
    const now = Date.now()
    const me = { id: 'web-app', name: 'web-app', cwd: '/work/web-app', updated: now, ended: false, active: now, stats: {}, villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: now }] }
    const view = new MapView($('#cityMap'), { key: 'neon', houses: () => [me] })
    const theme = themeOf('neon')
    const say = $('#dispatchSay')
    const lines = { read: 'Reading useCart.ts', edit: 'Editing Checkout.tsx', run: 'Running npm test', web: 'Googling "tax rounding"', plan: 'Sending a helper: find the bug', idle: '' }
    const big = { edit: true, run: true, web: true, plan: true }
    const box = $('#acts')
    let current = 'idle'
    const press = () => $$('.act', box).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.act === current)))
    for (const act of ACTS) {
      const zone = theme.zones[act]
      const b = el('button', 'act', `<span class="dot"></span><span><b>${zone.name}</b><small>${E0.WHAT[act]}</small></span>`)
      b.type = 'button'
      b.dataset.act = act
      b.style.setProperty('--d', E0.RING[act])
      b.addEventListener('click', () => {
        current = act
        go(me, 'main', PLACE[act], lines[act], !!big[act])
        waitBtn.setAttribute('aria-pressed', 'false')
        view.pause(!motion)
        view.render()
        press()
        say.textContent = act === 'idle' ? `web-app heads back to the ${zone.name} to rest. Idle agents wander.` : `web-app walks to the ${zone.name}: ${E0.WHAT[act]}.`
      })
      box.append(b)
    }
    press()
    const helperBtn = $('#actHelper')
    helperBtn.addEventListener('click', () => {
      const has = me.villagers.some(x => x.id === 'a1')
      if (has) me.villagers = me.villagers.filter(x => x.id !== 'a1')
      else me.villagers.push({ id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: Date.now(), say: { text: 'Searching for "taxRate"', at: Date.now(), big: false } })
      helperBtn.setAttribute('aria-pressed', String(!has))
      view.pause(!motion)
      view.render()
      say.textContent = has ? 'The helper finished and went home. On a card, its report would land in a loot slot.' : `A helper (a subagent) walks out from web-app to the ${theme.zones.read.name}. Helpers are drawn smaller.`
    })
    const waitBtn = $('#actWait')
    waitBtn.addEventListener('click', () => {
      const u = unit(me, 'main')
      u.waiting = !u.waiting
      waitBtn.setAttribute('aria-pressed', String(u.waiting))
      view.pause(!motion)
      view.render()
      say.textContent = u.waiting ? 'web-app is waiting on you: an amber ! over its head until you answer.' : 'Answered. web-app gets back to it.'
    })
    let seen = false
    const sync = () => view.pause(!(seen && motion))
    whileSeen($('#cityMap'), s => { seen = s; sync() })
    motionSubs.push(sync)
  }

  // ------------------------------------------------------------------ the portal run
  {
    const track = $('#runTrack')
    const stage = $('#stage')
    const fx = $('#fx')
    const ctx = fx.getContext('2d')
    const seedBtn = $('#seedBtn')
    const seedName = $('#seedName')
    const picker = $('#picker')
    const DWELL = 0.55
    const bossSvg = key => `<svg viewBox="-34 -56 68 62" aria-hidden="true"><ellipse rx="18" ry="5" fill="#000" fill-opacity=".3"/>${E0.bossFor(key).art}</svg>`

    class Layer {
      constructor(node) { this.node = node; this.idx = -1 }
      set(idx) {
        if (this.idx === idx) return
        this.idx = idx
        this.view?.destroy()
        this.dir?.stop(false)
        const w = WORLDS[idx]
        const theme = themeOf(w.key)
        const boss = E0.bossFor(w.key)
        paint(this.node, w.pal)
        this.node.dataset.n = String(idx + 1).padStart(2, '0')
        this.node.innerHTML = `<div class="w-head"><p class="kicker"><span>Dimension ${String(idx + 1).padStart(2, '0')} / ${N}</span><code>/portal ${w.key}</code></p><h3 class="w-title">${theme.title}</h3><p class="w-line">${w.line}</p></div>`
          + `<div class="w-map"><figure class="screen"><div class="map" role="img" aria-label="The ${theme.title} map, with the same four sessions at work in its six areas."></div><span class="map-loading">Opening…</span></figure></div>`
          + `<div class="w-more"><ul class="w-areas" aria-label="Areas in ${theme.title}">${ACTS.map(a => `<li style="--d:${E0.RING[a]}"><i></i><span><b>${theme.zones[a].name}</b><small>${E0.WHAT[a]}</small></span></li>`).join('')}</ul>`
          + `<div class="w-boss">${bossSvg(w.key)}<span><b>${boss.name}</b>The boss here. A failing test run summons it.</span></div></div>`
        this.cast = makeCast(Date.now())
        this.view = new MapView($('.map', this.node), { key: w.key, houses: () => Object.values(this.cast) })
        this.view.onready = () => { $('.map-loading', this.node)?.remove(); layout() }
        this.dir = new Director(this.view, this.cast, { ms: 2800, at: (idx * 3) % SCRIPT.length })
      }
      role(isA) {
        this.node.classList.toggle('is-a', isA)
        this.node.classList.toggle('is-b', !isA)
        this.node.toggleAttribute('aria-hidden', !isA)
        this.node.style.transform = '' // a world left behind keeps no zoom: it would pull its clip circle off the rim
        if (isA) { this.node.style.clipPath = ''; this.node.style.opacity = ''; this.node.style.visibility = '' }
      }
    }
    const layers = [new Layer($('#layer0')), new Layer($('#layer1'))]
    let A = layers[0]
    let B = layers[1]

    WORLDS.forEach((w, i) => {
      const b = el('button', 'pick', `<i></i>${themeOf(w.key).title}`)
      b.type = 'button'
      b.style.setProperty('--pa', w.pal[0]); b.style.setProperty('--pb', w.pal[1]); b.style.setProperty('--pc', w.pal[2])
      b.addEventListener('click', () => jump(i))
      picker.append(b)
    })

    // Geometry: the track's length, each world's stretch of it, and where the portal sits.
    let W = 0, H = 0, dpr = 1, segs = [], cum = [], seed = { x: 0, y: 0, r: 40 }
    function layout() {
      W = stage.clientWidth
      H = stage.clientHeight
      const vh = window.innerHeight
      const seg = Math.max(620, vh * 1.15)
      segs = WORLDS.map((_, i) => (i === 0 ? seg * 1.35 : seg)) // the hub holds you longest
      cum = [0]
      for (let i = 0; i < N; i++) cum.push(cum[i] + segs[i])
      const dist = cum[N - 1] + vh * 0.6
      track.style.height = `${Math.round(dist + vh)}px`
      run.dist = dist
      dpr = Math.min(window.devicePixelRatio || 1, W < 900 ? 1.5 : 1.25)
      if (fx.width !== Math.round(W * dpr) || fx.height !== Math.round(H * dpr)) { fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr) }
      const small = W <= 900
      const r = small ? 34 : 46
      A.node.style.transform = '' // measured unzoomed; the next frame zooms it again
      const m = $('.screen', A.node)?.getBoundingClientRect()
      const s = stage.getBoundingClientRect()
      seed = small || !m ? { x: W - r - 22, y: 56 + r + 10, r } : { x: m.right - s.left - r - 18, y: Math.max(56 + r + 10, m.top - s.top - r * 0.1), r }
      seedBtn.style.transform = `translate(${seed.x}px,${seed.y}px)`
      seedBtn.style.setProperty('--r', `${r}px`)
      const label = $('.seed-label', seedBtn)
      label.style.transform = small ? 'translateX(-76%)' : 'translateX(-50%)'
    }

    // The portal follows the scroll a touch behind it, so a wheel's or a scrollbar's steps come out as one glide.
    let eased = -1
    function glide(ts) {
      const y = clamp(-track.getBoundingClientRect().top, 0, run.dist)
      const gap = y - eased
      // A far jump (a link, a drag across worlds) starts from close by, so it doesn't run through every world on the way.
      if (eased < 0 || !motion || run.jump) eased = y
      else {
        if (Math.abs(gap) > segs[1] * 1.2) eased = y - Math.sign(gap) * segs[1] * 1.2
        eased += (y - eased) * (1 - Math.exp(-Math.min(50, ts - (run.last || ts) || 16) / 110))
        if (Math.abs(y - eased) < 0.4) eased = y
      }
      return eased
    }
    function fromScroll(y = clamp(-track.getBoundingClientRect().top, 0, run.dist)) {
      let i = 0
      while (i < N - 1 && y >= cum[i + 1]) i++
      const t = (y - cum[i]) / segs[i]
      return { i, p: i < N - 1 ? clamp((t - DWELL) / (1 - DWELL)) : 0 }
    }

    function assign(from, to) {
      let a = layers.find(l => l.idx === from)
      let b = to === from ? undefined : layers.find(l => l.idx === to && l !== a)
      if (!a) { a = layers.find(l => l !== b); a.set(from) }
      if (!b) { b = layers.find(l => l !== a); if (to !== from) b.set(to) }
      A = a; B = b
      A.role(true); B.role(false)
      layout()
      for (const k of [to + 1, from - 1]) if (WORLDS[k]) loadWorld(WORLDS[k].key).catch(() => {})
    }

    // ---- the rim: glow, lightning that crawls round it, sparks, and bolts while it opens
    const sparks = []
    let flash = 0
    const rnd = (seedN) => { const x = Math.sin(seedN * 127.1) * 43758.5453; return x - Math.floor(x) }
    function bolt(x0, y0, x1, y1, tick, k, width, color) {
      const steps = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 16))
      const nx = -(y1 - y0), ny = x1 - x0
      const nl = Math.hypot(nx, ny) || 1
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      for (let i = 1; i < steps; i++) {
        const f = i / steps
        const off = (rnd(tick * 13.7 + k * 7.3 + i * 3.1) - 0.5) * 26 * Math.sin(f * Math.PI)
        ctx.lineTo(x0 + (x1 - x0) * f + (nx / nl) * off, y0 + (y1 - y0) * f + (ny / nl) * off)
      }
      ctx.lineTo(x1, y1)
      ctx.strokeStyle = color; ctx.lineWidth = width * 3; ctx.globalAlpha = 0.28; ctx.stroke()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = width; ctx.globalAlpha = 0.95; ctx.stroke()
    }
    function drawRim(x, y, r, power, pal, ts) {
      const [ca, cb, cc] = pal
      const tick = Math.floor(ts / 55)
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      // the inside lip
      const g = ctx.createRadialGradient(x, y, Math.max(0, r * 0.72), x, y, r)
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, ca)
      ctx.globalAlpha = 0.34 + 0.2 * power
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
      // the glow
      for (const [w, a, c] of [[26 + 30 * power, 0.1, ca], [13 + 12 * power, 0.22, cb], [5 + 3 * power, 0.75, cc], [2, 1, '#ffffff']]) {
        ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke()
      }
      // lightning crawling round the rim
      const arcs = 4 + Math.round(power * 5)
      const amp = 5 + 20 * power
      for (let k = 0; k < arcs; k++) {
        const a0 = ts / (900 - 400 * power) * (k % 2 ? -1 : 1) + k * 1.9 + rnd(tick + k * 11) * 0.6
        const span = 0.5 + rnd(tick * 3 + k) * 0.9
        const n = Math.max(6, Math.min(44, Math.round((span * r) / 12)))
        ctx.beginPath()
        for (let i = 0; i <= n; i++) {
          const a = a0 + (span * i) / n
          const rr = r + (rnd(tick * 17.3 + k * 5.1 + i * 2.7) - 0.5) * 2 * amp * Math.sin((i / n) * Math.PI)
          const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
        }
        ctx.strokeStyle = k % 2 ? cc : ca; ctx.lineWidth = 5; ctx.globalAlpha = 0.3; ctx.stroke()
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.9; ctx.stroke()
      }
      // bolts striking out while it opens
      if (power > 0.12) {
        const bolts = 2 + Math.round(power * 4)
        const slow = Math.floor(ts / 90)
        for (let k = 0; k < bolts; k++) {
          const a = rnd(slow * 5.3 + k * 9.1) * 6.283
          const len = 50 + rnd(slow + k * 3.3) * 190 * power
          bolt(x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * (r + len), y + Math.sin(a) * (r + len), slow, k, 1.5, k % 2 ? cb : cc)
        }
      }
      // sparks
      const rate = 0.25 + power * 3
      for (let n = rate; n > 0; n--) {
        if (n < 1 && Math.random() > n) break
        if (sparks.length > 160) break
        const a = Math.random() * 6.283
        const sp = 0.05 + Math.random() * 0.22
        sparks.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a + 0.9) * sp, vy: Math.sin(a + 0.9) * sp, t: ts, life: 350 + Math.random() * 500, c: [ca, cb, cc][Math.floor(Math.random() * 3)] })
      }
    }
    function drawSparks(ts, dt) {
      ctx.globalCompositeOperation = 'lighter'
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        const f = (ts - s.t) / s.life
        if (f >= 1) { sparks.splice(i, 1); continue }
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 0.0003 * dt
        ctx.globalAlpha = 1 - f
        ctx.fillStyle = f < 0.3 ? '#fff' : s.c
        ctx.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4)
      }
    }

    // ---- state
    Object.assign(run, { from: -1, to: -1, p: 0, active: false, raf: 0, jump: null, dist: 0, last: 0 })
    const cmdOut = $('#cmdOut')
    function arrive(i, quiet) {
      $$('.pick', picker).forEach((b, k) => { b.toggleAttribute('aria-current', k === i); if (k === i) { b.setAttribute('aria-current', 'true'); if (run.active) picker.scrollTo({ left: b.offsetLeft - picker.clientWidth / 2 + b.offsetWidth / 2, behavior: motion ? 'smooth' : 'auto' }) } })
      if (quiet) return
      flash = 1
      chime(WORLDS[i].key)
    }
    function setState(from, to, p, ts) {
      if (from !== run.from || to !== run.to) {
        const first = run.from < 0
        const moved = from !== run.from
        assign(from, to)
        run.from = from; run.to = to
        if (moved) arrive(from, first)
        seedName.textContent = themeOf(WORLDS[to].key).title
        seedBtn.setAttribute('aria-label', `Step through the portal to ${themeOf(WORLDS[to].key).title}`)
        seedBtn.hidden = to === from
      }
      run.p = p
      const zapping = p > 0.015
      // While the portal moves the two maps hold still: redrawing them as well is what drops frames.
      const moving = zapping && p !== run.lastP
      run.lastP = p
      run.movedAt = moving ? ts : run.movedAt
      const hold = zapping && ts - (run.movedAt || 0) < 160
      A.view?.freeze(hold); B.view?.freeze(hold)
      stage.classList.toggle('zapping', zapping)
      const pal = WORLDS[p > 0.5 ? to : from].pal
      if (run.pal !== pal) { run.pal = pal; paint(root, pal); paint(stage, pal) }

      const dt = Math.min(50, ts - run.last || 16)
      run.last = ts
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1
      ctx.clearRect(0, 0, W, H)

      if (to === from) {
        B.node.style.visibility = 'hidden'
        A.node.style.transform = ''
      } else if (!motion) {
        // no zaps: the next world fades in over this one
        B.node.style.visibility = p > 0 ? 'visible' : 'hidden'
        B.node.style.clipPath = 'none'
        B.node.style.opacity = String(p)
        A.node.style.transform = ''
      } else {
        const e = clamp(p / 0.4)
        const e1 = e * e * (3 - 2 * e)
        const x = seed.x + (W / 2 - seed.x) * e1
        const y = seed.y + (H / 2 - seed.y) * e1
        const R = Math.hypot(W / 2, H / 2) + 30
        const r = seed.r + (R - seed.r) * Math.pow(p, 2.3)
        B.node.style.visibility = 'visible'
        B.node.style.opacity = '1'
        B.node.style.clipPath = `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`
        A.node.style.transform = p > 0 ? `scale(${(1 + 0.05 * p).toFixed(4)})` : ''
        const power = p <= 0 ? 0 : clamp(0.25 + p * 1.4)
        if (r < R + 40) drawRim(x, y, r, power, WORLDS[to].pal, ts)
      }
      if (motion) drawSparks(ts, dt)
      if (flash > 0) {
        if (motion) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = flash * 0.5; ctx.fillStyle = WORLDS[from].pal[2]; ctx.fillRect(0, 0, W, H) }
        flash = Math.max(0, flash - dt / 380)
      }
      // only the world you're standing in keeps moving
      const live = motion && !zapping && run.active
      if (live) A.dir?.start(); else A.dir?.stop()
      B.dir?.stop()
    }

    function frame(ts) {
      run.raf = 0
      if (!run.active) return
      run.raf = requestAnimationFrame(frame)
      if (run.jump) {
        const j = run.jump
        const f = (ts - (j.t0 ?? (j.t0 = ts))) / j.ms
        if (f >= 1) {
          run.jump = null
          const top = track.getBoundingClientRect().top + window.scrollY + cum[j.to] + 2
          window.scrollTo({ top, behavior: 'instant' })
          const s = fromScroll()
          eased = -1
          setState(s.i, Math.min(N - 1, s.i + 1), s.p, ts)
          return
        }
        setState(j.from, j.to, motion ? f * f * (3 - 2 * f) * 0.999 : f, ts)
        return
      }
      const s = fromScroll(glide(ts))
      setState(s.i, Math.min(N - 1, s.i + 1), s.p, ts)
    }
    function jump(to) {
      to = clamp(to, 0, N - 1)
      if (run.jump) return false
      if (!run.active) { // not on screen yet: go there first
        window.scrollTo({ top: track.getBoundingClientRect().top + window.scrollY + cum[to] + 2, behavior: 'instant' })
        return true
      }
      if (to === run.from && run.p < 0.02) return false
      run.jump = { from: run.from, to, ms: motion ? 1050 : 320 }
      return true
    }
    run.jumpTo = jump

    seedBtn.addEventListener('click', () => jump(run.from + 1))
    window.addEventListener('keydown', e => {
      if (!run.active || e.altKey || e.ctrlKey || e.metaKey) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      const r = stage.getBoundingClientRect()
      if (r.top > 4 || r.bottom < window.innerHeight - 4) return
      if (e.key === 'ArrowRight') { jump(run.from + 1); e.preventDefault() }
      if (e.key === 'ArrowLeft') { jump(run.from - 1); e.preventDefault() }
    })

    // ---- the command box: the mod's own replies
    const form = $('#cmd')
    const input = $('#cmdIn')
    const SETTINGS = ['key', 'intro', 'sound', 'notify', 'cards', 'layout', 'menu', 'chat']
    form.addEventListener('submit', e => {
      e.preventDefault()
      const words = input.value.trim().replace(/^\/?portal\b/i, '').trim().split(/\s+/).filter(Boolean)
      const word = (words[0] ?? '').toLowerCase()
      const keys = WORLDS.map(w => w.key)
      let bad = false
      if (!word) cmdOut.textContent = 'In Claude Code, /portal alone opens the map. Add a name: /portal cats'
      else if (word === 'dimensions' || word === 'help') cmdOut.textContent = `Dimensions (/portal <name>): ${keys.join(', ')}`
      else if (keys.includes(word)) {
        const i = keys.indexOf(word)
        const title = themeOf(word).title
        if (jump(i)) cmdOut.textContent = `Stepped through to ${title}.`
        else cmdOut.textContent = run.jump ? 'Mid-portal. One moment.' : `You're already in ${title}.`
        input.value = '/portal '
      } else if (word === 'town' || word === 'beach') cmdOut.textContent = 'Cozy Town and Crab Beach are pixel towns that only draw in a terminal. Try one of the twelve here.'
      else if (SETTINGS.includes(word)) cmdOut.textContent = `/portal ${word} is a real setting in the mod. On this page, only dimensions answer.`
      else { cmdOut.textContent = `No dimension called ${words[0]}. Dimensions: ${keys.join(', ')}`; bad = true }
      if (bad) { form.classList.remove('bad'); void form.offsetWidth; form.classList.add('bad') }
    })

    // ---- run only while the stage is on screen
    new IntersectionObserver(es => {
      const on = es[0].isIntersecting
      run.active = on
      if (on) { layout(); if (!run.raf) run.raf = requestAnimationFrame(frame) } else {
        A.dir?.stop(); B.dir?.stop()
        run.pal = null
        paint(root, WORLDS[0].pal)
      }
    }, { threshold: 0.2 }).observe(stage)
    let rz = 0
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120) })
    motionSubs.push(() => { if (!motion) { A.dir?.stop(); B.node.style.clipPath = 'none'; A.node.style.transform = '' } else B.node.style.opacity = '1' })

    assign(0, 1)
    run.from = 0; run.to = 1
    arrive(0, true)
    seedName.textContent = themeOf(WORLDS[1].key).title
    seedBtn.setAttribute('aria-label', `Step through the portal to ${themeOf(WORLDS[1].key).title}`)
    B.node.style.clipPath = 'circle(0px at 50% 50%)'
    layout()
  }

  // ------------------------------------------------------------------ cards
  {
    const host = $('#sheet')
    const wrap = $('#sheetWrap')
    const hl = $('#hl')
    const note = $('#hotNote')
    const hotsBox = $('#hots')
    const shadow = host.attachShadow({ mode: 'open' })
    const CW = 281 // a card's width in the mod's pane: 36 columns of 7.8px
    const ROW = 20.5
    const state = { key: 'neon', fails: 2, slain: false, pick: 'boss', badgeAt: 0 }
    const now0 = Date.now()

    function home(now) {
      const boss = state.fails > 0 ? { cmd: 'npm test', fails: state.fails, since: now0 - 6 * min } : undefined
      const loot = [
        { icon: '📜', name: 'Scout', text: 'Found the cart total in useCart.ts; tax is added twice on discounted items.', at: now0 - 2 * min, task: 'Find where the cart total is computed' },
        { icon: '🗺️', name: 'Strategist', text: 'Plan: move tax to the server, keep the client total display-only.', at: now0 - 40 * min, task: 'Plan the tax fix' },
      ]
      if (state.slain) loot.unshift({ icon: '👹', name: 'Boss defeated', text: `The tests pass again, after ${state.slainFails} failing run${state.slainFails === 1 ? '' : 's'}. Ran: npm test`, at: state.badgeAt })
      return {
        id: 'web-app', name: 'web-app', cwd: '/work/web-app', updated: now, ended: false, active: now,
        stats: { model: 'claude-opus-5-5', ctxTokens: 118_000, ctxWindow: 200_000, fiveHour: 38, week: 22, usd: 14.6, xp: 2_900_000, focus: { hit: 91, at: now - 20_000, ttl: 300_000 } },
        villagers: [
          { id: 'main', label: 'Claude', type: 'main', mode: 'work', place: boss ? 'forge' : 'workshop', since: now - 3 * min },
          { id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: now - 3 * min, ctx: 34 },
          { id: 'a2', label: 'Plan', type: 'Plan', mode: 'research', place: 'hall', since: now - 3 * min, ctx: 12 },
        ],
        loot, boss,
        quests: [{ text: 'Fix double tax', status: 'in_progress' }, { text: 'Add a test for discounts', status: 'pending' }, { text: 'Reproduce the bug', status: 'completed' }],
        badges: ['publisher', 'million', ...(state.slain ? ['slayer'] : [])],
        artifacts: [{ title: 'Checkout flow diagram', by: 'main' }, { title: 'Tax bug write-up', by: 'main' }],
      }
    }

    // What each part means: the README's words.
    const HOTS = [
      { id: 'level', label: 'Level', title: 'Level', body: ['Levels come from tokens worked. The more a session has read and written, the higher it climbs. A level-up pops a note on the card and sparkles over the agent on the map.'], find: s => byNote(s, /^Level/) },
      { id: 'gold', label: '💰 Gold', title: '💰 Gold', body: ['The session\'s estimated cost.'], find: s => byNote(s, /Gold/) },
      { id: 'boss', label: '👹 Boss', title: '👹 Boss fight', body: ['A failing test run (<code>npm test</code>, <code>pytest</code>, <code>cargo test</code> …) summons the dimension\'s own boss beside the session on the map and on its card, growing with each failed run.', 'Passing tests slay it, drop loot and earn the 🗡️ Bugslayer badge.'], find: s => byNote(s, /Boss:/) },
      { id: 'health', label: '❤ Health', title: '❤ Health', body: ['Context left. It drains past 200k and empties where the chat auto-compacts, if that\'s on.'], find: s => byNote(s, /Health/) },
      { id: 'focus', label: '🔮 Focus', title: '🔮 Focus', body: ['How warm the prompt cache is: the share of recent work served from cache. It drains while the session sits idle (the cache lasts about 5 minutes, or an hour on some plans) and refills as you work.'], find: s => byNote(s, /Focus/) },
      { id: 'limits', label: '⚡ Stamina · ✦ Mana', title: '⚡ Stamina and ✦ Mana', body: ['Your 5-hour and 7-day usage left. With no 5-hour limit, the 7-day limit shows as ⚡.'], find: s => byNote(s, /Stamina|Mana/) },
      { id: 'loot', label: '🎒 Loot', title: '🎒 Loot', body: ['A finished helper leaves its report in a loot slot (📜 Scout, 🗺️ Strategist, ⚔️ Adventurer …). Hover a slot to read whose it was, the task and the report.', 'New reports stay lit for 10 minutes so you know to look.'], find: s => byNote(s, /Loot$|report|defeated/) },
      { id: 'badges', label: '🏆 Badges', title: '🏆 Achievements', body: ['🖼️ Publisher, 🎉 Full party, 💎 Millionaire, ⭐ Veteran, ✅ Questmaster, 🦉 Night owl, 🧪 Alchemist and 🗡️ Bugslayer. A full card shows all eight and lights the ones its session earned. Hover any badge to see how to earn it.'], find: s => byNote(s, new RegExp(Object.values(E0.BADGES).map(b => b.name).join('|'))) },
      { id: 'quests', label: '📋 Quests', title: '📋 Quests', body: ['The main agent\'s to-do list, with a done count. Hover it to read the list.'], find: s => byNote(s, /Quests/) },
      { id: 'crew', label: 'Helpers', title: 'Helpers', body: ['Subagents get small dashed cards in their main agent\'s color, with a class like Scout, Strategist or Adventurer.'], find: s => $$('.helpers', s) },
      { id: 'git', label: 'Git', title: 'Git', body: ['The branch icon at the left of the card\'s last line. Green when all is saved, amber with files not committed, blue with commits not pushed, red with conflicts.', 'Hover it in the mod for the branch, worktree, folder, what isn\'t committed or pushed, and the last commit.'], find: s => $$('.git', s) },
      { id: 'art', label: '🏺 Artifacts', title: '🏺 Artifacts', body: ['Your session\'s five newest published artifacts. Click one to open it.'], find: s => $$('.slot', s) },
      { id: 'chat', label: '💬 Chat · 🧪 Potion', title: '💬 Chat and 🧪 Potion', body: ['Chat: see the session\'s last line and reply, right from the card.', 'Potion: shows on your own card at 75% ❤ or less. Click it, then Drink, to compact the chat between turns.'], find: s => $$('.l', s) },
    ]
    function byNote(s, re) {
      const out = []
      $$('g.n', s).forEach(n => { const t = n.querySelector('text')?.textContent ?? ''; if (re.test(t)) { const h = s.getElementById(`h${n.id.slice(1)}`); if (h) out.push(h) } })
      return out
    }
    for (const h of HOTS) {
      const b = el('button', 'hot', h.label)
      b.type = 'button'
      b.dataset.hot = h.id
      b.addEventListener('click', () => { state.pick = h.id; mark() })
      hotsBox.append(b)
    }

    const CSS = `<style>:host{display:block;width:${CW}px;font:12.5px "Segoe UI",system-ui,sans-serif;color:#e8e6df}
      svg{display:block}.dim{opacity:.55}
      .slot{display:inline-block;width:20px;height:17px;line-height:17px;text-align:center;font-size:11px;background:#ffffff0b;border:1px solid #ffffff22;border-radius:5px;box-sizing:border-box;vertical-align:middle;margin-right:3px}
      .left{display:inline-flex;align-items:center;gap:1px}.l{color:#8fb8ff}.git{vertical-align:middle;margin-right:3px}
      .foot{padding:0 7.8px;box-sizing:border-box}
      .fl{display:flex;justify-content:space-between;height:${ROW}px;line-height:${ROW}px;white-space:nowrap;overflow:hidden}
      .helpers{margin-top:4px}</style>`
    let scale = 1
    function draw() {
      const d = data[state.key]
      if (!d) return
      const now = Date.now()
      const E = E0
      const rts = themeOf(state.key)
      const sp = d.sprite
      const color = sp.colors[E.hash('web-app') % sp.colors.length]
      const h = home(now)
      const sheet = E.sheetSvg({ home: h, color, sprite: sp, rts, now, width: CW, helperWidth: 140, basic: false, medium: false, withPortrait: true, compacting: false, levelUp: false, badge: state.slain && now - state.badgeAt < 8000 ? 'slayer' : undefined, newMs: 600_000, rowPx: ROW, split: true })
      const main = h.villagers[0]
      const at = E.spot(rts, main)
      const jc = '#ffb020'
      const git = `<svg class="git" width="22" height="20"><rect x=".5" y=".5" width="21" height="19" rx="5" fill="#ffffff0b" stroke="#ffffff22"/><g transform="translate(11 10) scale(.8) translate(-11.25 -10)" fill="none" stroke="${jc}" stroke-width="1.6" stroke-linecap="round"><path d="M8 7v6M14.5 9c0 2.6-6.5 1.2-6.5 4"/><circle cx="8" cy="5.2" r="1.8"/><circle cx="8" cy="14.8" r="1.8"/><circle cx="14.5" cy="7.2" r="1.8"/></g></svg>`
      const edge = `border-left:1px solid ${color}bf;border-right:1px solid ${color}bf`
      const cap = `<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="11" viewBox="0 0 ${CW} 11"><path d="M.5 0V.5a10 10 0 0 0 10 10H${CW - 10.5}a10 10 0 0 0 10-10V0" fill="${E.FOOT}" stroke="${color}" stroke-opacity=".75"/></svg>`
      shadow.innerHTML = CSS + sheet.svg
        + `<div class="foot" style="background:${E.FOOT};${edge};height:${2 * ROW}px"><div class="fl"><span><span style="color:${at.dot}">● </span><b>Claude</b><span style="color:#8a8f99"> ${at.text}</span></span></div>`
        + `<div class="fl"><span class="left">${git}${h.artifacts.map(() => '<span class="slot">🏺</span>').join('')}</span><span class="l">💬 Chat · 🧪 Potion</span></div></div>`
        + cap + (sheet.helpers ? `<div class="helpers">${sheet.helpers.svg}</div>` : '')
      host.setAttribute('role', 'img')
      host.setAttribute('aria-label', `The web-app session's card. ${sheet.alt}`)
      fit()
      mark()
      arena()
    }
    function fit() {
      const w = wrap.clientWidth
      if (!w) return
      scale = w / CW
      host.style.transform = `scale(${scale})`
      wrap.style.height = `${host.offsetHeight * scale}px`
    }
    function mark() {
      const def = HOTS.find(h => h.id === state.pick) ?? HOTS[0]
      $$('.hot', hotsBox).forEach(b => {
        const d = HOTS.find(h => h.id === b.dataset.hot)
        b.disabled = d.find(shadow).length === 0
        b.setAttribute('aria-pressed', String(b.dataset.hot === def.id))
      })
      note.innerHTML = `<h4>${def.title}</h4>${def.body.map(p => `<p>${p}</p>`).join('')}`
      const parts = def.find(shadow)
      if (parts.length === 0) { hl.classList.remove('on'); if (def.id === 'boss') note.innerHTML += '<p><i>No boss on the card right now. Fail the tests to summon one.</i></p>'; return }
      const o = wrap.getBoundingClientRect()
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      for (const p of parts) { const r = p.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom) }
      hl.style.cssText = `left:${x0 - o.left - 4}px;top:${y0 - o.top - 4}px;width:${x1 - x0 + 8}px;height:${y1 - y0 + 8}px`
      hl.classList.add('on')
    }

    // The arena: the boss itself, bigger with each failed run, as on the map.
    const bossArt = $('#bossArt')
    const arenaSay = $('#arenaSay')
    function arena() {
      const b = E0.bossFor(state.key)
      const n = state.fails
      bossArt.innerHTML = `<svg viewBox="-30 -54 60 58">${b.art}</svg>`
      bossArt.setAttribute('aria-label', `${b.name}, the ${themeOf(state.key).title} boss`)
      const shown = state.slain ? state.slainFails : Math.max(1, n)
      $('svg', bossArt).style.transform = `scale(${1 + Math.min(4, shown - 1) * 0.12})`
      bossArt.classList.toggle('slain', state.slain)
      bossArt.style.opacity = n === 0 && !state.slain ? '.35' : '1'
      arenaSay.textContent = state.slain ? 'Boss defeated! It dropped loot, and the 🗡️ Bugslayer badge is yours.'
        : n === 0 ? `${b.icon} ${b.name} is waiting for a failing test run.`
          : `${b.icon} ${b.name} ×${n}: npm test has failed ${n} time${n === 1 ? '' : 's'} in a row.${n >= 5 ? ' It is as big as it gets.' : ''}`
      $('#passBtn').disabled = n === 0
    }
    $('#failBtn').addEventListener('click', () => { state.fails++; state.slain = false; state.pick = 'boss'; draw() })
    $('#passBtn').addEventListener('click', () => {
      if (state.fails === 0) return
      state.slainFails = state.fails; state.fails = 0; state.slain = true; state.badgeAt = Date.now(); state.pick = 'badges'
      draw()
      chime(state.key)
      setTimeout(() => { if (state.slain) draw() }, 8200) // the "unlocked" note leaves the card
    })

    // The roster: every dimension's boss. Picking one redraws the card in that dimension.
    const roster = $('#roster')
    WORLDS.forEach(w => {
      const b = E0.bossFor(w.key)
      const btn = el('button', 'rb', `<svg viewBox="-32 -54 64 60" aria-hidden="true"><ellipse rx="18" ry="5" fill="#000" fill-opacity=".3"/>${b.art}</svg><b>${b.name}</b><small>${themeOf(w.key).title}</small>`)
      btn.type = 'button'
      btn.dataset.key = w.key
      btn.setAttribute('aria-pressed', String(w.key === state.key))
      btn.style.setProperty('--pa', w.pal[0]); btn.style.setProperty('--pbg', w.pal[3]); btn.style.setProperty('--pbg2', w.pal[4])
      btn.addEventListener('click', async () => {
        await loadWorld(w.key).catch(() => {})
        if (!data[w.key]) return
        state.key = w.key
        if (state.fails === 0 && !state.slain) state.fails = 1
        if (state.slain) { state.slain = false; state.fails = 1 }
        state.pick = 'boss'
        $$('.rb', roster).forEach(x => x.setAttribute('aria-pressed', String(x === btn)))
        draw()
        if (matchMedia('(max-width: 1080px)').matches) $('#sheetWrap').scrollIntoView({ block: 'center', behavior: motion ? 'smooth' : 'auto' })
      })
      roster.append(btn)
    })

    loadWorld('neon').then(draw).catch(() => {})
    new ResizeObserver(() => { fit(); mark() }).observe(wrap)
  }

  setMotion(motion)

  // A link to a section (agentdimensions.com/install, #install): the portal run's length is only known now, so go there again.
  if (location.hash.length > 1) {
    const go = () => document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    requestAnimationFrame(() => requestAnimationFrame(go))
    window.addEventListener('load', go, { once: true })
  }
})()
