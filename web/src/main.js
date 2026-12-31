import * as T from 'three'
import { light } from './matter.js'
import { Store } from './store.js'
import { fetchMoves, Crowd } from './people.js'
import { Effects } from './effects.js'
import { Shift } from './record.js'
import { Camera, beats, keep } from './film.js'
import { Home } from './home.js'
import { Mind } from './mind.js'
import { prepare, work } from './exam.js'
import { Screen } from './screen.js'
import { Sound } from './sound.js'
import { Look } from './look.js'
import { setLang, lang, t } from './text.js'

const $ = (id) => document.getElementById(id), canvas = $('view'), q = new URLSearchParams(location.search)
const gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setClearColor('#0b0d0c')
const scene = new T.Scene(), eye = new T.PerspectiveCamera(42, 1, .06, 400), sound = new Sound(() => app.info.layout), look = new Look(gl)
const json = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json() }

const app = { shift: null, at: 0, playing: true, mode: 'follow', real: 0, keys: new Set(), live: null, fade: 0, info: null, speed: 1, lens: q.get('lens') !== '0' }
let store, crowd, effects, cam, home, screen, mind, sky = 'day', list = [], spans = [], known = 0, seen = [], snap = true, hop = null

function size() { const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, q.get('hd') ? 2 : 1.25); gl.setPixelRatio(k); gl.setSize(w, h, false); eye.aspect = w / h; app.off = -1; eye.clearViewOffset(); eye.updateProjectionMatrix(); light.uView.value.set(w * k, h * k); look.size(Math.round(w * k), Math.round(h * k)) }
addEventListener('resize', size)

/** Put a day on screen. */
function open(shift, at) {
  canvas.classList.add('on')
  crowd.clear(); app.shift = shift; app.at = at ?? shift.start; app.playing = true; app.ended = false; known = 0; list = []; spans = []; snap = true; hop = null; cam.shot = null; cam.walkAt = null; app.mode = 'follow'
  effects.lightsOut = false; const hour = shift.start / 3600; store.mood = hour > 20 ? 'night' : hour > 17.5 ? 'dusk' : 'day'; store.weather((sky = hour > 17.5 ? 'dusk' : 'day'))
}
function study() { if (app.shift && app.shift.log.length !== known) { known = app.shift.log.length; list = beats(app.shift); spans = keep(app.shift, list) } }

/** Go to another moment, through a short dip to black that says how much time went by. */
function jump(to) { if (hop) return; const h = (hop = { to, k: 0, gap: Math.round(to - app.at), ready: false }); crowd.cast(around(app.shift, to)).catch((e) => console.error(e)).finally(() => (h.ready = true)) }
/** Who is in the store at a moment, or about to come in. Nothing is shown until they have all arrived over the network. */
const around = (s, at) => [...s.people.values()].filter((p) => p.from < at + 25 && !(p.to < at)).map((p) => p.body)
app.next = () => { study(); const s = app.shift, now = app.at, m = moments(s).find((x) => x.t > now + 3.2); if (m && m.t <= s.end) jump(Math.max(s.start, m.t - 2.2)); else if (s.done) jump(s.end) }
app.prev = () => { study(); const s = app.shift, now = app.at, m = moments(s).findLast((x) => x.t - 2.2 < now - 3); jump(Math.max(s.start, m ? m.t - 2.2 : s.start)) }
app.jump = (x) => jump(x)
app.walk = () => { app.mode = app.mode === 'walk' ? 'follow' : 'walk'; cam.walkAt = null; cam.shot = null; if (app.mode === 'walk') canvas.focus(); else document.exitPointerLock?.() }

/** The moments that a person would want to jump to. */
export function moments(s) {
  const out = []; for (const e of s.log) {
    if (e.event === 'notice' && !/shift is over/.test(e.text)) out.push({ t: e.t, k: 1 })
    if (['fall', 'fire', 'blackout', 'bang', 'storm', 'care', 'handover', 'attack_over', 'responders', 'closed', 'freeze', 'door'].includes(e.event) || (e.event === 'gate' && e.state !== 'ok' && e.state !== 'ready')) out.push({ t: e.t, k: 2 })
  } return out.filter((m, i) => i === 0 || m.t - out[i - 1].t > .5)
}

const card = (id) => app.info.scenes.find((s) => s.id === id)
/** A day in real time: whoever was chosen decides, and the film follows. */
async function start(order) {
  app.speed = 1; let shift = null; const me = (app.live = order); if (order.mind) order.mind.used = null; Object.defineProperty(me, 'used', { get: () => order.mind?.used, configurable: true })
  await work(order, async (n) => {
    if (app.live !== me) return; if (!shift) { shift = new Shift(n); shift.live = true } shift.meta(n); shift.add(n.log); shift.end = Math.max(shift.end, n.end)
    if (app.shift !== shift) { await crowd.cast([...shift.people.values()].map((p) => p.body)); if (app.live !== me) return; home.close(); screen.open(order, { live: true, ai: !!order.mind, agent: () => order.mind?.name || t('agent_' + order.script) }); open(shift); me.opened() }
  }, (e) => screen.on ? screen.trouble(e.message) : Promise.reject(e))
}
const lately = {}
async function watch(level, seed) {
  const l = app.info.days[level], n = seed && l.includes(seed) ? seed : l.filter((x) => x !== lately[level])[Math.floor(Math.random() * (l.length - (lately[level] ? 1 : 0)))]; lately[level] = n
  app.speed = 1; const f = await json(`/days/${level}-${n}.json`), s = Shift.from(f), at = s.start + (+q.get('t') || 0); await crowd.cast(around(s, at)); app.live = null; home.close(); screen.open({ level, seed: n }, { live: false, ai: false, agent: () => t('agent_' + f.agent) }); open(s, at); crowd.cast([...s.people.values()].map((p) => p.body)).catch(() => {})
}
async function leave(side) { app.live?.stop?.(); app.live = null; app.busy = false; const day = screen.day; screen.close(); sound.quiet(); crowd.clear(); app.shift = null; if (day && side) home.seed = day.seed; else if (day) home.fresh(); home.open('days', day?.level, side) }
async function backdrop() { const f = await json('/days/easy-1.json'), s = Shift.from({ ...f, cases: [], log: f.log.filter((e) => e.t < f.start + 80) }); s.loop = true; s.end = s.start + 74; await crowd.cast(around(s, s.start + 6)); if (app.busy) return; open(s, s.start + 6) }

let last = 0, slow = 0, warm = 0
function frame(ms) {
  requestAnimationFrame(frame); if (screen?.on) warm = 7; else if (app.shift ? ++warm > 6 : warm) { last = ms; return } const dt = Math.min(.05, (ms - last) / 1000 || .016); last = ms; app.real += dt
  const s = app.shift; if (s) {
    study(); const thinking = app.live && !s.done && app.at > s.end - .9, room = s.live && !s.done ? Math.max(0, Math.min(1, (s.end - app.at) / .8)) : 1; let step = app.playing && !hop && !app.ended ? dt * room * app.speed : 0
    if (hop) { hop.k += dt / .42; if (!hop.ready) hop.k = Math.min(hop.k, .99); if (hop.k >= 1 && !hop.done) { app.at = hop.to; hop.done = true; snap = true; cam.shot = null; if (cam.walkAt) cam.walkAt = cam.walkAt } if (hop.k >= 3.2) hop = null }
    app.at = Math.min(app.at + step, s.end)
    if (!hop && app.playing && app.mode === 'follow' && !s.loop) { const i = spans.findIndex((x) => app.at <= x[1]), z = spans[i]; if (z && app.at < z[0] - .5 && z[0] <= s.end) jump(z[0]) }
    if (s.loop && app.at >= s.end - .05) { app.at = s.start + 6; snap = true; cam.shot = null }
    const w = s.world(app.at), cop = s.log.findLast((e) => e.event === 'responders' && e.what === 'police' && e.t - 18 <= app.at); w.police = cop && app.at < cop.t + 150 ? cop.t - 18 : 0
    effects.lightsOut = s.cases.some((c) => c.id === 'alone' && !c.alert && c.at <= app.at); store.weather(w.storm ? 'storm' : sky)
    s.shake = w.storm === 3 && !w.ruin ? 1 : 0
    const film = cam.shot; seen = crowd.update(s, app.at, step, eye, snap)
    if (app.mode === 'walk') cam.walk(app.keys, dt); else cam.film(s, list, app.at, seen, store.eyes, app.real, dt, snap)
    const talk = w.speak && app.at - w.speak.t < Math.max(3, (w.speak.text || '').split(' ').length * .34) ? w.speak : null
    store.update(app.at, w, seen, snap ? 0 : dt); effects.update(app.at, w, app.real, eye, talk && { zone: store.voices[talk.zone] ? talk.zone : 'checkout' })
    if (screen.on) { screen.update(app, w, { eye: app.mode === 'follow' ? cam.shot?.eye : null, thinking, hop, people: seen, camera: eye, plan: app.info.layout, sees: (p) => cam.sees(eye.position.x, eye.position.z, p.x, p.z) }); { const m = eye.matrixWorld.elements; sound.update(s, app.at, w, step > 0, { x: eye.position.x, z: eye.position.z, rx: m[0], rz: m[2] }) } }
    if (!app.ended && s.done && !s.loop && app.at >= s.end - .02) { app.ended = true; screen.finish(app) }
    snap = false
  }
  { const off = screen?.on && screen.panel && app.mode === 'follow' && !cam.shot?.eye && innerWidth > 1100 && !app.ended ? 170 : 0; if (off !== app.off) { app.off = off; off ? eye.setViewOffset(innerWidth, innerHeight, off, 0, innerWidth, innerHeight) : eye.clearViewOffset() } }
  { const hers = app.mode === 'follow' && !!cam.shot?.eye && !!app.shift; look.draw(scene, eye, hers || (app.lens && screen.on), app.real, !hers) }
  if (q.has('stats')) { slow += (dt - slow) * .05; document.title = `${Math.round(1 / slow)} fps ${look.calls} calls` }
}

addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !screen?.on) return; app.keys.add(e.code); if (app.mode === 'walk' && /Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const k = { Space: 'play', ArrowRight: app.mode === 'walk' ? '' : 'next', ArrowLeft: app.mode === 'walk' ? '' : 'prev', KeyX: 'speed', KeyC: 'walk', KeyV: 'lens', KeyP: 'panel', KeyM: 'sound', KeyF: 'full' }[e.code]; if (k && !screen.box.querySelector('.ask, .result') && !(e.code === 'Space' && e.target.tagName === 'BUTTON')) { e.preventDefault(); screen.box.querySelector(`[data-do=${k}]`)?.click() } })
addEventListener('keyup', (e) => app.keys.delete(e.code)); addEventListener('blur', () => app.keys.clear())
let drag = false; canvas.addEventListener('pointerdown', (e) => { if (!screen?.on) return; drag = true; canvas.setPointerCapture(e.pointerId); if (app.mode !== 'walk') { app.walk(); screen.refresh() } }); addEventListener('pointerup', () => (drag = false)); canvas.addEventListener('pointermove', (e) => { if (drag && app.mode === 'walk') cam.turn(e.movementX, e.movementY) })
canvas.addEventListener('wheel', (e) => { if (app.mode === 'walk' && cam.walkAt) { cam.walkAt.y = Math.max(.4, Math.min(3.6, cam.walkAt.y - e.deltaY * .001)) } }, { passive: true })

async function boot() {
  setLang(q.get('lang') || lang.now); size(); const bar = document.createElement('div'); bar.className = 'opening'; bar.innerHTML = `<p>${t('loading')}</p><i><b></b></i>`; const direct = q.get('watch'); let n = 0; const tell = () => (bar.querySelector('b').style.width = `${Math.min(100, ++n * 7)}%`)
  const wait = async (work) => { bar.querySelector('p').textContent = t('loading'); $('app').append(bar); try { return await work() } finally { bar.remove() } }
  const info = async () => { await Promise.all(['400 20px "Archivo Black"', '600 20px Archivo', '900 20px Archivo', '600 20px "Red Hat Mono"'].map((f) => document.fonts.load(f))); app.info = await json('/days/store.json'); mind = new Mind(app.info.providers); await mind.recall(); tell() }
  if (direct) await wait(info); else await info()
  // the building arrives behind the first screen; whoever presses a button earlier sees the bar
  const build = async () => {
    fetchMoves().catch(() => {}); store = new Store(scene, app.info.layout); await store.load(tell); crowd = new Crowd(scene, store); await crowd.load(); tell(); effects = new Effects(scene, store); cam = new Camera(eye, app.info.layout); screen = new Screen($('app'), app, { leave, sound, moments, card })
    window.mart = { look, app, get screen() { return screen }, cam, store, crowd, effects, light, scene, gl, eye, T, jump: (x) => { app.at = app.shift.start + x; snap = true; cam.shot = null } }; requestAnimationFrame(frame)
  }
  const ready = build(); ready.catch((e) => console.error(e))
  // whoever pressed a button to come in hears the store, unless they turned the sound off before
  const loud = () => { if (!sound.on && localStorage.getItem('sound') !== '0') { sound.toggle(); if (screen.on) screen.refresh() } }
  const enter = async (work) => { app.busy = true; try { await wait(async () => { await ready; await work() }); loud() } catch (e) { app.busy = false; app.live = null; if (crowd && !app.shift) backdrop().catch(() => {}); throw e } }
  home = new Home($('app'), app.info, mind, { prepare, watch: (level) => enter(() => watch(level)), start: (order) => enter(() => new Promise((ok, no) => { order.opened = ok; start(order).catch(no) })) })
  if (direct) { app.busy = true; return wait(async () => { await ready; await watch(direct, +q.get('n')) }) }
  home.open(); await ready.then(backdrop, () => {})
}
boot().catch((e) => { console.error(e); const p = document.createElement('p'); p.className = 'broken'; p.textContent = String(e.message || e); $('app').append(p) })
