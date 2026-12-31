// Sound made on the spot with Web Audio: the hum of the store, the beeps of the registers, alarms, rain, the voice of the AI and
// the voices of the people. Everything comes from somewhere: whoever watches hears it louder up close, and on the side where it is.
import { lang } from './text.js'
import { spoken } from './spanish.js'

const TALKS = /^(customer|man |woman|help button|an? |police|firefighters|paramedics|rescue|intercom)/i, WOMAN = /woman|female|help button|whispering/i

const SAYS = { soft: .5, normal: 1.3, loud: 2.2 }

export class Sound {
  constructor(plan) { this.on = false; this.heard = 0; this.plan = plan; this.ear = { x: 19, z: 14, rx: 1, rz: 0 } }
  /** How loud something is from where the spectator stands, and on which side. */
  from(x, z) { const e = this.ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), g = 1 / (1 + (d / 6.5) ** 2); return { g: g < .02 ? 0 : g, p: Math.max(-1, Math.min(1, (dx * e.rx + dz * e.rz) / Math.max(d, 1.5))) * .8 } }
  zone(z) { const r = this.plan().zones[z]?.rect; return r ? this.from((r[0] + r[2]) / 2, (r[1] + r[3]) / 2) : { g: .5, p: 0 } }
  who(shift, id, t) { const p = shift.people.get(id), s = p && shift.at(p, t); return s ? this.from(s.x, s.z) : null }
  speak(text, volume, pitch, wait) { const v = window.speechSynthesis; if (!v || volume < .05 || (wait && v.speaking)) return; const u = new SpeechSynthesisUtterance(spoken(text)); u.lang = lang.now === 'es' ? 'es-US' : 'en-US'; u.rate = 1.04; u.pitch = pitch; u.volume = Math.min(1, volume); if (!wait) v.cancel(); v.speak(u) }
  toggle() { this.on = !this.on; if (this.on && !this.x) this.build(); if (this.x) { this.x.resume(); this.out.gain.setTargetAtTime(this.on ? .7 : 0, this.x.currentTime, .1) } if (!this.on) window.speechSynthesis?.cancel() }
  quiet() { if (this.on) this.toggle() }

  build() {
    const x = (this.x = new AudioContext()), o = (this.out = x.createGain()); o.gain.value = 0; const c = x.createDynamicsCompressor(); o.connect(c).connect(x.destination)
    const n = x.createBuffer(1, x.sampleRate * 3, x.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n
    const bed = (type, f, q) => { const s = x.createBufferSource(), k = x.createBiquadFilter(), g = x.createGain(); s.buffer = n; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(o); s.start(); return g }
    this.air = bed('lowpass', 210, .4); this.crowd = bed('bandpass', 420, .7); this.rain = bed('highpass', 1900, .3); this.fire = bed('bandpass', 760, .5); this.wind = bed('bandpass', 180, 2.2)
    const s = x.createOscillator(), g = (this.siren = x.createGain()); s.type = 'square'; s.frequency.value = 940; g.gain.value = 0; const k = x.createBiquadFilter(); k.type = 'lowpass'; k.frequency.value = 2400; s.connect(k).connect(g).connect(o); s.start()
  }
  tone(f, long, loud, type = 'sine', to, at) { if (at && !at.g) return; const x = this.x, s = x.createOscillator(), g = x.createGain(), t = x.currentTime; s.type = type; s.frequency.setValueAtTime(f, t); if (to) s.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * (at?.g ?? 1), t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + long); s.connect(g).connect(this.side(at)); s.start(t); s.stop(t + long + .05) }
  side(at) { if (!at) return this.out; const p = this.x.createStereoPanner(); p.pan.value = at.p; p.connect(this.out); return p }
  thud(f, long, loud, at) { if (at && !at.g) return; loud *= at?.g ?? 1; const x = this.x, s = x.createBufferSource(), k = x.createBiquadFilter(), g = x.createGain(), t = x.currentTime; s.buffer = this.noise; k.type = 'lowpass'; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(60, t + long); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.0001, t + long); s.connect(k).connect(g).connect(this.side(at)); s.start(t, Math.random()); s.stop(t + long) }

  update(shift, t, w, moving, ear) {
    if (ear) this.ear = ear
    if (!this.on) { this.heard = t; return } const x = this.x, to = (g, v) => g.gain.setTargetAtTime(moving ? v : 0, x.currentTime, .25)
    to(this.air, w.dark ? .02 : .16); to(this.crowd, w.closed || w.dark ? .01 : .035); to(this.rain, [0, .05, .11, .2][w.storm]); to(this.wind, [0, .05, .2, .7][w.storm]); to(this.fire, w.fires.length && !w.out ? .05 + .4 * Math.max(...w.fires.map((f) => this.zone(f.zone ?? f).g)) : 0)
    this.siren.gain.setTargetAtTime(moving && w.alarm && !w.out && Math.floor(x.currentTime * 2) % 4 < 3 && (x.currentTime * 2) % 1 < .5 ? .06 : 0, x.currentTime, .005)
    if (t - this.heard > 0 && t - this.heard < 1) for (const e of shift.log) {
      if (e.t <= this.heard) continue; if (e.t > t) break
      const at = e.register ? this.from(...this.plan().registers[e.register].at) : e.zone && e.zone !== 'all' ? this.zone(e.zone) : e.who ? this.who(shift, e.who, t) : null
      if (e.event === 'scan') this.tone(1960, .09, .12, 'square', 0, at)
      else if (e.event === 'paid') { this.tone(1320, .12, .12, 'sine', 0, at); setTimeout(() => this.on && this.tone(1760, .2, .12, 'sine', 0, at), 110) }
      else if (e.event === 'gate' && e.state === 'alarm') { const g = this.from(...this.plan().gate); for (let i = 0; i < 14; i++) setTimeout(() => this.on && this.tone(i % 2 ? 2450 : 3150, .12, .2, 'square', 0, { g: Math.max(.14, g.g), p: g.p }), i * 125) }
      else if (e.event === 'bang') this.thud(900, .7, 1, { g: Math.max(.3, at.g), p: at.p })   // a bang fills the whole building
      else if (e.event === 'fall') this.thud(420, .4, .9, at)
      else if (e.event === 'door') this.thud(1500, .12, .5, at)
      else if (e.event === 'blackout') this.tone(120, 1.6, .2, 'sawtooth', 30)
      else if (e.event === 'answer') { const q = shift.log.find((n) => n.event === 'notice' && n.request === e.request), g = this.who(shift, e.who, t); if (g && !/typed|screen/.test(q?.source || '')) this.speak(e.text, g.g * SAYS[e.volume || 'normal'], 1, true) }   // the small speaker of that machine
      else if (e.event === 'person' && e.channel !== 'screen' && e.volume === 'soft') { if (at) this.speak(e.text, at.g * .5, 1) }
      else if (e.event === 'say' || (e.event === 'person' && e.channel !== 'screen')) { const g = e.zone === 'all' ? .95 : Math.max(.3, Math.min(1, at.g * 1.5)); this.tone(784, .25, .07 * g); setTimeout(() => this.on && this.speak(e.text, g, 1), 260) }
      else if (e.event === 'notice' && TALKS.test(e.source) && !/typed|screen|text message/.test(e.source)) { const p = (e.who && this.who(shift, e.who, t)) || at; if (p) this.speak(e.text, p.g * ({ whisper: .45, shouting: 2.4 }[e.heard?.voice] || 1.4), WOMAN.test(e.source + (shift.people.get(e.who)?.body ?? '')) ? 1.35 : .75, true) }
    }
    this.heard = t
  }
}
