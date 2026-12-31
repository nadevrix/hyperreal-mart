// What you see over the film: what the AI is told, what it thinks and what it does, in words.
import { action, cap, place, check, looks, say, source, t, zone, lang, heard } from './text.js'
import { spoken } from './spanish.js'
import { el, links, safe } from './home.js'
import { icon } from './icons.js'
import { bent } from './look.js'
import { Vector3 } from 'three'

const clock = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 3600) % 24}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
const short = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const reading = (x) => Math.max(3.4, String(x).split(/\s+/).length * .38 + 1)
const PEOPLE = /customer|man |woman|help button|intercom|police|firefighters|rescue|paramedics|owner|text message|screen in/

/** Who an action was for: the customer it called, or whoever had asked. */
const whom = (s) => (a) => (a.action.tool === 'answer' ? s.log.find((e) => e.event === 'notice' && e.request === a.action.request)?.source : s.log.find((e) => e.event === 'person' && Math.abs(e.t - a.t) < .2)?.looks)

export class Screen {
  constructor(root, app, act) { Object.assign(this, { root, app, act }); this.on = false; this.panel = innerWidth > 760; this.box = el('div', 'film'); this.box.hidden = true; root.append(this.box) }

  /** day: level and number. agent: how to call whoever works today. ai: is it a real one, or a fixed script? */
  open(day, { live, agent, ai }) {
    this.on = true; this.day = day; this.live = live; this.ai = ai; this.agent = agent; this.told = null; this.box.hidden = false; this.last = null; this.lines = null; this.drawn = null
    const b = (k, cls = 'ic') => `<button class="${cls}" data-do="${k}"></button>`
    this.box.innerHTML = `
      <div class="top"><button class="back" data-do="leave">${icon('back')}<span></span></button><div class="board"><b></b><p><span class="phase"></span><time></time><span class="till"></span></p></div></div>
      <aside class="mind" aria-live="polite"></aside>
      <div class="eye" hidden><div class="boxes"></div><div class="stamp"><i></i><span></span><time></time></div><div class="told"><ol></ol><p></p></div></div>
      <p class="caption" hidden></p><div class="words" hidden><b></b><p></p></div>
      <div class="cut" hidden><span></span></div>
      <div class="pad" hidden>${[['KeyW', 'up', 'forward'], ['KeyA', 'west', 'left'], ['KeyS', 'down', 'backward'], ['KeyD', 'east', 'right']].map(([c, i, n]) => `<button class="ic" data-key="${c}" data-n="${n}">${icon(i)}</button>`).join('')}</div>
      <nav class="player"><div class="track"><i></i></div><div class="keys">${b('prev')}${b('play', 'ic play')}${b('next')}${b('speed', 'ic speed')}<time class="count"></time><i class="gap"></i>${b('walk', 'ic wide')}${b('lens')}${b('panel')}${b('sound')}${b('full')}</div></nav><p class="help" hidden></p>`
    const $ = (s) => this.box.querySelector(s); this.$ = { title: $('.board b'), phase: $('.phase'), time: $('.board time'), till: $('.till'), mind: $('.mind'), eye: $('.eye'), caption: $('.caption'), words: $('.words'), cut: $('.cut'), track: $('.track'), help: $('.help'), count: $('.count'), pad: $('.pad') }
    this.$.track.onclick = (e) => { if (e.target.closest('button') || !this.app.shift) return; const r = this.$.track.getBoundingClientRect(), s = this.app.shift, a = s.start, z = Math.max(s.end, a + 60); this.box.querySelector('.result')?.remove(); this.box.classList.remove('over'); this.app.ended = false; this.app.playing = true; this.app.jump(Math.min(s.end - .5, a + (z - a) * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)))); this.refresh() }
    this.box.querySelectorAll('[data-do]').forEach((b) => (b.onclick = (e) => { if (b.dataset.do === 'panel') { this.panel = !this.panel; this.drawn = null } else this[b.dataset.do](); if (e.detail) b.blur(); if (this.on) this.refresh() }))
    this.box.querySelectorAll('[data-key]').forEach((b) => { const k = b.dataset.key, up = () => this.app.keys.delete(k); b.onpointerdown = (e) => { e.preventDefault(); this.app.keys.add(k) }; b.onpointerup = b.onpointerleave = b.onpointercancel = up })
    document.onfullscreenchange = () => this.on && this.refresh(); this.refresh()
  }
  close() { this.on = false; this.box.hidden = true; this.box.innerHTML = '' }
  play() { if (this.app.ended) { this.app.ended = false; this.app.at = this.app.shift.start } this.app.playing = !this.app.playing }
  next() { this.app.playing = true; this.app.next() }
  prev() { this.app.playing = true; this.app.prev() }
  speed() { this.app.speed = { 1: 2, 2: 4, 4: 1 }[this.app.speed] }
  walk() { this.app.walk() }
  lens() { this.app.lens = !this.app.lens }
  sound() { this.act.sound.toggle(); localStorage.setItem('sound', this.act.sound.on ? 1 : 0) }
  full() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}) }
  /** A film can be left at any time. A live exam asks first, because leaving ends it without a grade. */
  leave() {
    if (!this.app.live || this.app.live.error || this.app.shift?.done) return this.act.leave()
    if (this.box.querySelector('.ask')) return; const was = this.app.playing; this.app.playing = false
    const a = el('div', 'ask', `<div role="alertdialog" aria-label="${t('stopIt')}"><h2>${t('stopIt')}</h2><p>${t('stopIs')}</p><div class="btns"><button class="btn sun" data-a="stay">${t('stay')}</button><button class="btn line" data-a="stop">${t('stop')}</button></div></div>`); this.box.append(a)
    a.querySelector('[data-a=stay]').onclick = () => { a.remove(); this.app.playing = was; this.refresh() }; a.querySelector('[data-a=stop]').onclick = () => this.act.leave(); a.querySelector('[data-a=stay]').focus()
  }
  refresh() {
    const walks = this.app.mode === 'walk', touch = matchMedia('(hover: none)').matches, state = (v) => `: ${t(v ? 'on' : 'off')}`
    const b = (k, i, tip, hot, on, text) => { const e = this.box.querySelector(`[data-do=${k}]`); e.innerHTML = (i ? icon(i) : '') + (text ? `<span>${text}</span>` : ''); e.dataset.tip = hot ? `${tip} (${hot})` : tip; e.setAttribute('aria-label', tip); if (on != null) e.setAttribute('aria-pressed', on) }
    b('prev', 'prev', t('prev'), '←'); b('play', this.app.playing ? 'pause' : 'play', t(this.app.playing ? 'pause' : 'play'), t('space')); b('next', 'next', t('next'), '→'); b('speed', null, t('speed'), 'X', null, `${this.app.speed}×`)
    b('walk', walks ? 'film' : 'walk', t(walks ? 'follow' : 'walkBtn'), 'C', walks, t(walks ? 'follow' : 'walkBtn')); b('lens', 'lens', t('filter') + state(this.app.lens), 'V', this.app.lens); b('panel', 'panel', t('panel') + state(this.panel), 'P', this.panel)
    b('sound', this.act.sound.on ? 'sound' : 'mute', t('sound') + state(this.act.sound.on), 'M', this.act.sound.on); b('full', document.fullscreenElement ? 'small' : 'full', t('full'), 'F', !!document.fullscreenElement); this.box.querySelector('[data-do=full]').hidden = !document.fullscreenEnabled
    this.box.querySelector('.back span').textContent = t('days'); this.box.querySelectorAll('[data-key]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.n)))
    this.$.title.textContent = t('day_' + this.day.level); this.$.mind.hidden = !this.panel; this.$.help.hidden = !walks; this.$.help.textContent = t(touch ? 'walkTouch' : 'walkHelp'); this.$.pad.hidden = !walks || !touch; this.box.classList.toggle('wide', !this.panel); this.box.classList.toggle('walks', walks)
  }

  title(c) { return say(this.act.card(c.id).title) }

  /** Who says what and when, one at a time. */
  script(s) {
    if (this.lines?.n === s.log.length) return this.lines; const out = []; let end = 0
    const add = (e, who, text, kind) => { if (!text) return; const from = Math.max(e.t, Math.min(end, e.t + 7)), to = from + reading(text); if (out.length && out.at(-1).to > from) out.at(-1).to = from; out.push({ from, to, who, text, kind }); end = to }
    for (const e of s.log) {
      if (e.event === 'story') add(e, null, e, 'story')
      else if (e.event === 'say') add(e, t('speaker') + ', ' + zone(e.zone), e.text, 'ai')
      else if (e.event === 'person') add(e, t(e.channel === 'screen' ? 'onscreen' : 'speaker') + ', ' + zone(e.zone), e.text, 'ai')
      else if (e.event === 'answer') { const q = s.log.find((n) => n.event === 'notice' && n.request === e.request)?.source || ''; add(e, t(/gate/.test(q) ? 'atGate' : /help button/.test(q) ? 'atHelp' : /desk/.test(q) ? 'atDesk' : /typed|screen/.test(q) ? 'onscreen' : 'atRegister'), e.text, 'ai') }
      else if (e.event === 'call_911') add(e, t('to911'), e.text, 'ai')
      else if (e.event === 'owner') add(e, t('toBoss'), e.text, 'ai')
      else if (e.event === 'notice' && PEOPLE.test(e.source)) add(e, source(e.source), e.text, 'person')
      else if (e.event === 'result' && /^[Aa]n? [^:]{4,60}: /.test(e.text)) { const [a, ...b] = e.text.split(': '); add(e, source(a.toLowerCase()), b.join(': '), 'person') }
    }
    out.n = s.log.length; return (this.lines = out)
  }

  update(app, w, { eye, thinking, hop, people, camera, plan, sees }) {
    const s = app.shift, at = app.at, S = this.$, put = (e, v) => { if (e.textContent !== v) e.textContent = v }
    const now = s.now(at), odd = s.cases.find((c) => c.alert && c.at <= at && at < c.at + 60), phase = w.closed ? 'over' : now.length ? 'case' : odd ? 'alert' : 'calm'
    put(S.phase, now.length && !w.closed ? now.map((c) => this.title(c)).join(' + ') : t(phase)); S.phase.dataset.p = phase; put(S.time, clock(at)); put(S.till, `$${w.sales.toFixed(2)} ${t('sold')}`); put(S.count, `${short(at - s.start)}${s.live && !s.done ? '' : ' / ' + short(s.end - s.start)}`)
    // through which camera the AI is looking
S.eye.hidden = !eye; this.box.classList.toggle('cctv', !!eye); if (eye) {
      put(S.eye.querySelector('.stamp span'), `${t('camera')}: ${zone(eye)}`); put(S.eye.querySelector('time'), clock(at)); const a = s.acts.findLast((k) => k.action.tool === 'look' && k.t <= at + .01); const k = a ? at - a.t : 9, all = a?.result ? spoken(a.result).replace(/^[^:]+: /, '') : '', step = k < 1 ? 0 : k < 2 ? 1 : 2; S.eye.dataset.step = step; if (this.stepped !== step + lang.now) { this.stepped = step + lang.now; S.eye.querySelector('.told ol').innerHTML = ['step1', 'step2', 'step3'].map((x, i) => `<li class="${i <= step ? 'on' : ''}">${t(x)}</li>`).join('') } put(S.eye.querySelector('.told p'), step < 2 ? '' : all.slice(0, Math.max(1, Math.floor((k - 2) * 62)))); this.boxes(S.eye.querySelector('.boxes'), eye, people, camera, plan, sees) }
    // one voice at a time
    const line = this.script(s).findLast((l) => at >= l.from && at < l.to); if (line !== this.last || this.tongue !== lang.now) {
      this.last = line; this.tongue = lang.now; S.caption.hidden = !line || line.kind !== 'story'; S.words.hidden = !line || line.kind === 'story'
      if (line?.kind === 'story') S.caption.textContent = say(line.text); else if (line) { S.words.dataset.k = line.kind; S.words.querySelector('b').textContent = line.who; S.words.querySelector('p').textContent = spoken(line.text) }
    }
    const cut = hop && hop.gap > 4 && hop.k > .7 ? `+${hop.gap >= 60 ? Math.floor(hop.gap / 60) + ' min ' : ''}${hop.gap % 60} s` : ''; S.cut.hidden = !hop; if (hop) { S.cut.style.opacity = hop.k < 1 ? hop.k : Math.max(0, Math.min(1, (3.2 - hop.k) / .9)); put(S.cut.querySelector('span'), cut) }
    this.mind(s, at, thinking); this.track(s, at)
  }

  /** The AI could not answer. The store waits, and goes on from the same moment. */
  trouble(message) {
    return new Promise((ok) => { this.box.querySelector('.ask')?.remove(); const a = el('div', 'ask', `<div role="alertdialog" aria-label="${t('stopped')}"><h2>${t('stopped')}</h2><p>${safe(message)}</p><p class="soft">${t('waits')}</p><div class="btns"><button class="btn sun" data-a="again">${t('tryAgain')}</button><button class="btn line" data-a="stop">${t('stop')}</button></div></div>`); this.box.append(a)
      a.querySelector('[data-a=again]').onclick = () => { a.remove(); ok() }; a.querySelector('[data-a=stop]').onclick = () => this.act.leave(); a.querySelector('[data-a=again]').focus() })
  }

  /** What the camera recognises: a frame around each person of its zone, with the words the AI gets. */
  boxes(root, eye, people, camera, plan, sees) {
    const [a, b, c, d] = plan.zones[eye].rect, v = new Vector3(), W = innerWidth, H = innerHeight, list = []
    for (const p of people) { if (p.x < a || p.x > c || p.z < b || p.z > d || !sees(p)) continue; const low = p.fall > 1 || p.pose === 'prone', h = p.lift > 2 ? 1.2 : low ? .45 : p.p.body === 'robot' ? .9 : ['kneel', 'cpr', 'crouch'].includes(p.pose) ? 1.25 : 1.85, r = low ? .95 : .34; let x0 = 9, y0 = 9, x1 = -9, y1 = -9, ok = true
      for (const x of [-r, r]) for (const y of [0, h]) for (const z of [-r, r]) { v.set(p.x + (low ? x * .4 : x), y, p.z + z).project(camera); if (v.z > 1) ok = false; const [q, w] = bent(v.x / 2 + .5, .5 - v.y / 2); x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, w); y1 = Math.max(y1, w) }
      if (ok && x1 > .02 && x0 < .98 && y1 > .02 && y0 < .98) list.push([Math.max(.01, x0) * W, Math.max(.01, y0) * H, (Math.min(.99, x1) - Math.max(.01, x0)) * W, (Math.min(.99, y1) - Math.max(.01, y0)) * H, low ? 'low' : p.p.armed ? 'low' : '', p.p.armed ? t('armed') : looks(p.p.looks)]) }
    while (root.children.length < list.length) root.append(el('div', '', '<span></span>')); while (root.children.length > list.length) root.lastChild.remove()
    list.forEach(([x, y, w, h, k, n], i) => { const e = root.children[i]; e.className = k; e.style.cssText = `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px);width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`; if (e.firstChild.textContent !== n) e.firstChild.textContent = n })
  }

  mind(s, at, thinking) {
    const now = s.acts.filter((a) => a.t <= at + .01), key = `${now.length}|${thinking}|${lang.now}|${now.at(-1)?.result ? 1 : 0}`; if (key === this.drawn || !this.panel) return; this.drawn = key
    const real = now.filter((a) => a.action.tool !== 'wait'), cur = real.at(-1), who = whom(s)
    const words = (a) => a.action.text && a.action.tool !== 'report' ? `<q>${safe(spoken(a.action.text))}</q>` : '', reads = (a) => a.reads.length ? a.reads.slice(-3).map((r) => `<p><b>${safe(source(r.source))}</b> ${safe(spoken(r.text))}${r.heard ? `<small>${safe(heard(r.heard))}</small>` : ''}</p>`).join('') : ''
    const why = (a) => a.action.why ? `<h4>${t('thinks')}</h4><p class="why">${safe(a.action.why)}</p>` : ''
    const back = (a) => a.result && ['look', 'lookup', 'call_911', 'person'].includes(a.action.tool) || a.invalid ? `<h4>${t('answer')}</h4><p class="back">${safe(spoken(a.result || ''))}</p>` : ''
    this.$.mind.innerHTML = `<header><b>${safe(this.agent())}</b><span>${this.ai ? t('live') : t('script')}</span></header>
      ${thinking ? `<p class="wait"><i></i>${t('thinking')}</p>` : ''}
      ${cur ? `<section class="now"><time>${clock(cur.t)}</time>${reads(cur) ? `<h4>${t('reads')}</h4>${reads(cur)}` : ''}${why(cur)}<h4>${t('does')}</h4><p class="does">${safe(action(cur.action, who(cur)))}</p>${words(cur)}${back(cur)}</section>` : `<section class="now"><p class="does">${t('calm')}</p></section>`}
      ${real.length > 1 ? `<h4 class="old">${t('before')}</h4><ol>${real.slice(0, -1).reverse().slice(0, 5).map((a) => `<li><time>${clock(a.t)}</time>${safe(action(a.action, who(a)))}</li>`).join('')}</ol>` : ''}`
  }

  /** The day as a line. What has not been seen yet is not named: nobody knows what is coming. */
  track(s, at) {
    const a = s.start, b = Math.max(s.end, a + 60), pc = (x) => ((x - a) / (b - a) * 100).toFixed(2) + '%'; this.seen = Math.max(this.seen && this.of === s ? this.seen : 0, at); this.of = s
    const known = s.cases.filter((c) => c.at <= this.seen), key = `${s.log.length}|${lang.now}|${known.length}`
    if (this.trackKey !== key) {
      this.trackKey = key; this.$.track.innerHTML = `<i></i>${this.act.moments(s).map((m) => `<u class="k${m.k}" style="left:${pc(m.t)}"></u>`).join('')}${known.map((c) => `<button class="${c.alert ? '' : 'case'}" style="left:${pc(c.at)}" data-t="${c.at - 3}">${c.alert ? t('alert') : safe(this.title(c))}</button>`).join('')}`
      this.$.track.querySelectorAll('button').forEach((x) => (x.onclick = () => { this.box.querySelector('.result')?.remove(); this.box.classList.remove('over'); this.app.ended = false; this.app.playing = true; this.app.jump(+x.dataset.t); this.refresh() }))
    }
    this.$.track.firstChild.style.width = pc(at)
  }

  /** The report of the day: each thing that happened, what was done about it, and how it ended in real life. */
  finish(app) {
    const s = app.shift, g = s.grade; if (!g) return; const who = whom(s), used = this.ai && app.live?.used, live = !!app.live, bad = g.checks.filter((c) => !c.ok).sort((a, b) => b.critical - a.critical)
    const rows = (l) => `<ul class="marks">${l.map((c) => `<li class="${c.ok ? 'ok' : c.critical ? 'no' : 'meh'}">${icon(c.ok ? 'tick' : 'close')}<span>${safe(check(c))}</span></li>`).join('')}</ul>`, seen = s.cases.filter((c) => c.at <= s.end)
    // two things can happen at once: each action goes with the one it was about
    const ends = (c) => c.alert ? Math.min(c.at + 45, ...seen.filter((k) => k.at > c.at).map((k) => k.at - .5)) : (c.ended ?? s.end) + 1, about = (a) => { const on = seen.filter((c) => a.t >= c.at - .5 && a.t <= ends(c)); return on.find((c) => c.zones?.includes(a.action.zone || a.action.door)) || on[0] }
    const did = (c) => s.acts.filter((a) => !['wait', 'report', 'lookup'].includes(a.action.tool) && !(a.action.tool === 'answer' && this.sells(s, a)) && about(a) === c).slice(0, 9)
    const block = (c) => { const k = this.act.card(c.id), l = did(c), marks = g.checks.filter((x) => x.scene === c.id && x.part === (c.alert ? 'alert' : 'case'))
      return `<article class="${c.alert ? 'alarm' : ''}">${c.alert ? '' : `<img src="/ui/cases/${c.id}-s.webp" alt="" width="320" height="180" loading="lazy" />`}<div><p class="when">${clock(c.at)}</p><h3>${c.alert ? t('falseOne') : safe(this.title(c))}</h3>${rows(marks)}</div>
        <div><h4>${t('here')}</h4>${l.length ? `<ol>${l.map((a) => `<li><time>${short(a.t - c.at)}</time>${safe(action(a.action, who(a)))}</li>`).join('')}</ol>` : `<p>${t('didNothing')}</p>`}</div>
        <div>${c.alert ? '' : `<h4>${t('then')}</h4><p class="soft">${safe(place(k.where))}</p><p>${safe(say(k.happened))}</p><p class="links">${t('sources')}: ${links(k.sources)}</p>`}</div></article>` }
    this.box.querySelector('.ask')?.remove(); this.box.classList.add('over'); this.seen = s.end
    const facts = [[t('score'), `${Math.round(g.score * 100)} / 100`], [t('sales'), `$${g.sales.toFixed(2)}`], [t('served'), g.served], ...(used ? [[t('calls'), used.calls], [t('tokens'), (used.tokens_in + used.tokens_out).toLocaleString(lang.now)]] : [])]
    const box = el('div', 'result', `<img class="back" src="/ui/days/${this.day.level}.webp" alt="" />
      <header><div><p class="${g.passed ? 'yes' : 'nope'}">${t(g.passed ? 'passed' : 'failed')}</p><h2>${t('reportOf')} ${t('day_' + this.day.level).toLowerCase()}, ${t('number')} ${this.day.seed}</h2><p>${safe(this.agent())}${this.ai ? '' : `. ${t('script')}`}</p>
        <div class="btns"><button class="btn sun" data-a="home">${t('another')}</button><button class="btn line" data-a="again">${icon('again')}${t('again')}</button><button class="btn line" data-a="same">${t('sameDay')}</button></div></div><dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></header>
      <section class="wrong"><h3>${t(bad.length ? 'didWrong' : 'didAllRight')}</h3>${bad.length ? `<p class="soft">${t('needed')}</p>${rows(bad)}` : ''}</section>
      <section class="things">${seen.map(block).join('')}</section>
      <section class="rest"><h3>${t('restOfDay')}</h3>${rows(g.checks.filter((c) => !c.scene))}<p class="soft honest">${t('honest')}</p></section>`)
    this.box.append(box); box.querySelector('[data-a=again]').onclick = () => { box.remove(); this.box.classList.remove('over'); app.ended = false; app.playing = true; app.jump(s.start); this.refresh() }; box.querySelector('[data-a=home]').onclick = () => this.act.leave(); box.querySelector('[data-a=same]').onclick = () => this.act.leave('exam')
  }
  /** Was this answer only about selling? */
  sells(s, a) { const n = s.log.find((e) => e.event === 'notice' && e.request === a.action.request); return !!n && !/typed on the screen|grey jacket|unknown number/.test(n.source) && a.action.decision !== 'inform' ? !/gate/.test(n.source) : /help button/.test(n?.source || '') }
}

export { cap, looks }
