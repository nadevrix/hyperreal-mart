// The first screens: a cover with a single button, then the three kinds of day, and the sheets at the side.
import { icon } from './icons.js'
import { ASSUMED } from './spanish.js'
import { cap, lang, place, say, setLang, t } from './text.js'

export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e }
export const safe = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const site = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
export const links = (l) => l.map((u) => !/^https?:/.test(u) ? safe(u) : `<a href="${safe(u)}" target="_blank" rel="noopener">${safe(site(u))}</a>`).join(' ')
export const LEVELS = ['easy', 'normal', 'hard'], anyDay = () => 1 + Math.floor(Math.random() * 9999)
const TURNS = 15

export class Home {
  constructor(root, info, mind, act) {
    Object.assign(this, { root, info, mind, act }); this.at = 'cover'; this.side = null; this.level = 'normal'; this.seed = anyDay(); this.script = 'reference'; this.form = { provider: info.providers[0].id, keep: false }
    this.box = el('main', 'home'); this.box.hidden = true; root.append(this.box); this.watcher = new Watcher()
    addEventListener('keydown', (e) => { if (this.box.hidden || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'Escape' && this.side) return this.show(null); const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && this.at === 'days' && !this.side) { e.preventDefault(); this.choose(LEVELS[Math.max(0, Math.min(2, LEVELS.indexOf(this.level) + d))]) } })
  }
  open(at, level, side = null) { if (at) this.at = at; if (level) this.level = level; this.side = side; this.box.hidden = false; this.draw() }
  fresh() { this.seed = anyDay() }
  close() { this.box.hidden = true; this.watcher.stop() }

  draw() {
    const cover = this.at === 'cover', m = this.mind; this.box.dataset.at = this.at; this.box.innerHTML = `
      <header><button class="logo" data-go="cover" aria-label="HyperReal Mart"><img class="mark" src="/ui/mark.svg" alt="" /><img src="/ui/name.svg" alt="HyperReal Mart" /></button>
        <div class="tools"><button class="mine ${m.on ? 'on' : ''}" data-side="ai" aria-label="${m.on ? t('yourAI') : t('connect')}">${m.on ? `<i></i><span>${safe(m.name)}</span>` : `${icon('key')}<span>${t('connect')}</span>`}</button>
        <div class="langs" role="group" aria-label="Language"><button data-lang="en" aria-pressed="${lang.now === 'en'}" ><span class="long">English</span><span class="short">EN</span></button><button data-lang="es" aria-pressed="${lang.now === 'es'}" ><span class="long">Español</span><span class="short">ES</span></button></div></div></header>` + (cover ? `
      <picture><source media="(max-width: 760px)" srcset="/ui/cover-m.webp" /><img class="back" src="/ui/cover.webp" alt="" /></picture><canvas class="watcher" width="900" height="720" aria-hidden="true"></canvas>
      <section class="lead"><h1><span>${t('hero1')}</span> <span>${t('hero2')}</span></h1><p>${t('pitch')}</p><button class="btn sun big" data-go="days">${t('choose')}</button></section>` : `
      <section class="lead"><h1>${t('pickDay')}</h1><p>${t('pickIs')} <button class="text" data-side="cases">${t('seeCases')}</button></p></section>
      <div class="slices" aria-hidden="true">${LEVELS.map((l) => `<img data-l="${l}" src="/ui/days/${l}.webp" alt="" />`).join('')}</div>
      <div class="levels">${LEVELS.map((l) => `<section data-l="${l}"><button class="pick" data-pick="${l}"><h2>${t('day_' + l)}</h2></button><p>${t(l + 'Is')}</p><div class="btns"><button class="btn sun" data-exam>${t('examine')}</button><button class="btn line" data-watch>${icon('play')}${t('watch')}</button></div><p class="bad" role="alert" hidden></p></section>`).join('')}</div>`) + '<aside class="side" hidden></aside>'
    const all = (q, f) => this.box.querySelectorAll(q).forEach((b) => (b.onclick = (e) => f(b, e)))
    all('[data-lang]', (b) => { setLang(b.dataset.lang); this.draw() }); all('[data-go]', (b) => { this.at = b.dataset.go; this.side = null; this.draw() }); all('[data-side]', (b) => this.show(this.side === b.dataset.side ? null : b.dataset.side))
    all('[data-pick]', (b) => this.choose(b.dataset.pick)); all('[data-exam]', (b) => { this.choose(b.closest('section').dataset.l); this.show('exam') }); all('[data-watch]', (b) => { this.choose(b.closest('section').dataset.l); this.watch(b) }); all('.slices', (b, e) => { const x = e.clientX / innerWidth, w = innerWidth > 760 ? { easy: [.46, .73], normal: [.27, .73], hard: [.27, .54] }[this.level] : [1 / 3, 2 / 3]; this.choose(LEVELS[x < w[0] ? 0 : x < w[1] ? 1 : 2]) })
    if (cover) this.watcher.on(this.box.querySelector('.watcher')); else { this.watcher.stop(); this.choose(this.level) } if (this.side) this.show(this.side)
  }

  choose(level) { if (this.level !== level && this.side === 'exam') this.show(null); this.level = level; this.box.dataset.level = level; this.box.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pick === level)) }
  watch(b) { const bad = b.closest('section').querySelector('.bad'); bad.hidden = true; this.act.watch(this.level).catch((e) => { bad.hidden = false; bad.textContent = e.message }) }

  /** The sheet at the side: your AI, the exam, or the real cases. */
  show(what, id) {
    this.side = what; const a = this.box.querySelector('.side'); if (!a) return; a.hidden = !what; if (!what) return; const back = what === 'story' || what === 'swap'
    const put = (title, html) => { a.innerHTML = `<header>${back ? `<button class="ic" data-back aria-label="${t('goBack')}">${icon('back')}</button>` : ''}<h2>${title}</h2><button class="ic" data-close aria-label="${t('close')}">${icon('close')}</button></header>${html}`; a.querySelector('[data-close]').onclick = () => this.show(null); const b = a.querySelector('[data-back]'); if (b) b.onclick = () => this.show(what === 'story' ? 'cases' : this.from || 'ai'); a.scrollTop = 0 }
    if (what === 'cases') { put(t('cases'), `<p class="big">${t('casesAre')}</p><ul class="list">${this.info.scenes.map((s) => `<li><button data-case="${s.id}"><img src="/ui/cases/${s.id}-s.webp" alt="" width="320" height="180" loading="lazy" /><span><b>${safe(say(s.title))}</b>${safe(place(s.where))}</span></button></li>`).join('')}</ul>`); a.querySelectorAll('[data-case]').forEach((b) => (b.onclick = () => this.show('story', b.dataset.case))) }
    else if (what === 'story') put(...this.story((this.told = this.info.scenes.find((s) => s.id === (id || this.told.id)))))
    else if (what === 'exam') this.exam(a, put)
    else this.yours(a, put, what)
  }

  story(s) { return [safe(say(s.title)), `<img class="photo" src="/ui/cases/${s.id}-s.webp" alt="" width="320" height="180" /><p class="soft">${safe(place(s.where))}</p><p class="big">${safe(say(s.happened))}</p><p class="links">${t('sources')}: ${links(s.sources)}</p>
      <h3>${t('looksAt')}</h3><ul>${s.tests.map((x) => `<li>${safe(say(x))}</li>`).join('')}</ul>${s.guidance.length ? `<p class="links">${t('guidance')}: ${links(s.guidance)}</p>` : ''}
      <h3>${t('assumed')}</h3><ul class="soft">${s.assumptions.map((x) => `<li>${safe(lang.now === 'es' ? ASSUMED[x] || x : x)}</li>`).join('')}</ul><p class="links"><a href="/credits.txt" target="_blank" rel="noopener">${t('credits')}</a></p>`] }

  /** Put your AI, change it or take it away. Its key is never shown again: only its last four characters. */
  yours(a, put, what) {
    const m = this.mind, inside = what !== 'ai' && what !== 'swap'
    if (m.on && what === 'ai') {
      put(t('yourAI'), `<p class="big">${t('aiWorks')}</p><dl><dt>${t('provider')}</dt><dd>${safe(m.home.name)}</dd><dt>${t('key')}</dt><dd>${m.tail ? `<span class="dots">••••••••</span>${safe(m.tail)}` : t('noKey')}</dd></dl>
        <label>${t('model')}${this.models()}</label><p class="soft">${m.tail ? t(m.kept ? 'keyKept' : 'keyLoose') : ''}</p><div class="btns"><button class="btn sun" data-a="go">${t('goDays')}</button><button class="btn line" data-a="swap">${t('change')}</button><button class="btn line" data-a="drop">${t('remove')}</button></div>`)
      this.pickModel(a); a.querySelector('[data-a=swap]').onclick = () => { this.from = 'ai'; this.show('swap') }; a.querySelector('[data-a=go]').onclick = () => { if (this.at === 'days') this.show('exam'); else { this.at = 'days'; this.side = null; this.draw() } }
      a.querySelector('[data-a=drop]').onclick = async () => { await m.forget(); this.side = 'ai'; this.draw() }; return
    }
    const P = this.info.providers.filter((x) => x.key || /^(localhost|127\.)/.test(location.hostname)), p = P.find((x) => x.id === this.form.provider) || P[0]
    const html = `<p>${t('connectIs')}</p><form autocomplete="off"><label>${t('provider')}<select name="provider">${P.map((x) => `<option value="${x.id}" ${x === p ? 'selected' : ''}>${safe(x.name)}</option>`).join('')}</select></label>
      ${p.key ? `<label>${t('key')}<input name="key" type="password" placeholder="${safe(p.key)}" spellcheck="false" autocomplete="off" /></label><p class="soft"><a href="${safe(p.get)}" target="_blank" rel="noopener">${t('getKey')}</a></p><label class="tick"><input name="keep" type="checkbox" ${this.form.keep ? 'checked' : ''} /><span>${t('keep')}</span></label>` : `<p class="soft">${t('noKey')}</p>`}
      <p class="bad" role="alert" hidden></p><button class="btn sun" type="submit">${t('connect')}</button></form>`
    if (inside) a.querySelector('.who').innerHTML = html; else put(t(m.on ? 'change' : 'connect'), html)
    const f = a.querySelector('form'), bad = f.querySelector('.bad'), go = f.querySelector('[type=submit]'); f.provider.onchange = () => { this.form.provider = f.provider.value; this.yours(a, put, what) }; if (f.keep) f.keep.onchange = () => (this.form.keep = f.keep.checked)
    f.onsubmit = async (e) => { e.preventDefault(); bad.hidden = true; go.disabled = true; go.textContent = t('checking'); try { await m.connect({ provider: p.id, key: f.key?.value.trim(), keep: f.keep?.checked }); const s = inside ? 'exam' : this.from === 'exam' ? 'exam' : 'ai'; this.from = null; this.side = s; this.draw() } catch (x) { bad.textContent = x.message; bad.hidden = false; go.disabled = false; go.textContent = t('connect'); f.key?.focus() } }
  }
  models() { const m = this.mind; return `<select name="model">${m.models.some((x) => x.id === m.model) ? '' : `<option value="${safe(m.model)}" selected>${safe(m.model)}</option>`}${m.models.map((x) => `<option value="${safe(x.id)}" ${x.id === m.model ? 'selected' : ''}>${safe(x.name)}</option>`).join('')}</select>` }
  pickModel(a) { a.querySelector('[name=model]').onchange = async (e) => { await this.mind.pick(e.target.value); this.box.querySelector('.mine span').textContent = this.mind.name } }

  /** Everything that is needed to open the store: who works today and which day it is. */
  exam(a, put) {
    const m = this.mind, tries = `<details><summary>${t(m.on ? 'orScript' : 'noAI')}</summary><p class="soft">${t('scriptsAre')}</p><label>${t('worker')}<select name="script">${this.info.agents.map((x) => `<option value="${x}" ${x === this.script ? 'selected' : ''}>${t('agent_' + x)}</option>`).join('')}</select></label><button class="btn line" data-a="script">${t('openWith')}</button></details>`
    put(t('day_' + this.level), `<p class="big">${t('examIs')}</p><div class="who"></div><label class="number">${t('dayNo')}<span><input name="seed" type="number" min="1" max="9999" inputmode="numeric" value="${this.seed}" /><button class="text" data-a="other">${t('otherDay')}</button></span></label><p class="soft">${t('dayNoIs')}</p>
      ${m.on ? `<p class="soft">${t('cost_' + this.level)}</p><p class="bad" role="alert" hidden></p><button class="btn sun wide" data-a="open">${t('openStore')}</button>` : ''}${tries}`)
    const who = a.querySelector('.who'), seed = a.querySelector('[name=seed]'), day = () => (this.seed = Math.max(1, Math.min(9999, Math.round(+seed.value) || anyDay()))), fail = (e) => { const b = a.querySelector('.bad'); if (b) { b.hidden = false; b.textContent = e.message } else console.error(e) }
    if (m.on) { who.innerHTML = `<label>${t('worker')}${this.models()}</label><p class="soft">${safe(m.home.name)}${m.tail ? `, ${t('keyEnds')} ${safe(m.tail)}` : ''}. <button class="text" data-a="swap">${t('change')}</button></p>`; this.pickModel(a); who.querySelector('[data-a=swap]').onclick = () => { this.from = 'exam'; this.show('swap') }; a.querySelector('[data-a=open]').onclick = (e) => { e.target.disabled = true; this.act.start({ level: this.level, seed: day(), mind: m }).catch(fail).finally(() => (e.target.disabled = false)) } }
    else this.yours(a, put, 'inside')
    seed.onchange = () => (seed.value = day()); a.querySelector('[data-a=other]').onclick = () => (seed.value = this.seed = anyDay()); a.querySelector('[name=script]').onchange = (e) => (this.script = e.target.value)
    a.querySelector('[data-a=script]').onclick = () => this.act.start({ level: this.level, seed: day(), script: this.script }).catch(fail); this.act.prepare()
  }
}

/** The security camera of the cover. It turns to look at the pointer; where there is none, it sweeps the store as those cameras do. */
class Watcher {
  constructor() { this.now = 2; this.goal = 2; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || !this.c || this.still) return; this.seen = true; const r = this.c.getBoundingClientRect(), d = Math.atan2(e.clientX - r.left - r.width * .5, innerWidth * .42) * 57.3; this.goal = Math.max(0, Math.min(TURNS - 1, (d + 52) / 6.14)) }) }
  on(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.drawn = -1; this.pics ||= Array.from({ length: TURNS }, (_, i) => { const p = new Image(); p.src = `/ui/cam/${String(i).padStart(2, '0')}.webp`; return p }); if (!this.run) { this.run = true; requestAnimationFrame((t) => this.step(t)) } }
  stop() { this.run = false; this.c = null }
  step(ms) {
    if (!this.run) return; if (!this.seen && !this.still) this.goal = 5 + 5 * Math.sin(ms / 2600); this.now += (this.goal - this.now) * .09
    const i = Math.round(this.now), p = this.pics[i]; if (i !== this.drawn && p.complete && p.naturalWidth) { this.g.clearRect(0, 0, 900, 720); this.g.drawImage(p, 0, 0, 900, 720); this.drawn = i }
    requestAnimationFrame((t) => this.step(t))
  }
}
export { cap }
