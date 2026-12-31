// Everybody in the store. Bodies and movements: Microsoft Rocketbox (MIT), see CREDITS.md.
import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { bytes as load, model } from './fetch.js'
import { prop, skin } from './matter.js'
import { basketShape, box, cartShape, cartWire, join, rod, wire } from './store.js'

const V = (...a) => new T.Vector3(...a), hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const LEGS = /Thigh|Calf|Foot|Toe|Pelvis/, clean = T.PropertyBinding.sanitizeNodeName
/** Asked for early, so it travels together with the building. */
let moving; export const fetchMoves = () => (moving ??= Promise.all([fetch('/people/moves.json').then((r) => r.json()), load('/people/moves.bin')]))

export class Crowd {
  constructor(scene, store) { this.scene = scene; this.store = store; this.lit = (x, z) => store.lit(x, z); this.models = new Map(); this.on = new Map(); this.spare = new Map(); this.moves = {} }

  async load() {
    const [names, bytes] = await fetchMoves()
    for (const [n, m] of Object.entries(names)) {
      const tracks = [], times = Float32Array.from({ length: m.n }, (_, i) => i * m.d / Math.max(1, m.n - 1)); let pace = 0
      for (const [bone, kind, at, k] of m.k) { if (/Nub$|MotionExtraction/.test(bone)) continue
        const t = k === 1 ? times.slice(0, 1) : times
        if (kind === 'q') { const q = new Int16Array(bytes, at, k * 4), v = new Float32Array(k * 4); for (let i = 0; i < v.length; i++) v[i] = q[i] / 32767; tracks.push(new T.QuaternionKeyframeTrack(`${clean(bone)}.quaternion`, t, v)) }
        else { // the engine decides where people are, so a walk must not carry the body forward by itself
          const v = new Float32Array(bytes, at, k * 3).slice(), d = [0, 1, 2].map((a) => v[(k - 1) * 3 + a] - v[a]), far = Math.hypot(...d); if (k > 1 && far > 25) { pace = Math.max(pace, far / 100 / m.d); const zero = [0, 1, 2].map((a) => (Math.abs(d[a]) > 20 ? v[a] : 0)); for (let i = 0; i < k; i++) for (let a = 0; a < 3; a++) v[i * 3 + a] -= d[a] * i / (k - 1) + zero[a] }
          tracks.push(new T.VectorKeyframeTrack(`${clean(bone)}.position`, t, v)) }
      }
      const c = new T.AnimationClip(n, m.d, tracks); c.pace = pace; this.moves[n] = c
    }
    // pushing a cart: the legs of a walk under the arms of someone holding the handle
    for (const s of ['f', 'm']) { const w = this.moves[`${s}_walk_neutral_01`], h = this.moves[`${s}_trolley_idle`]; const c = new T.AnimationClip(`${s}_push`, w.duration, [...w.tracks.filter((t) => LEGS.test(t.name)), ...h.tracks.filter((t) => !LEGS.test(t.name)).map((t) => { const k = t.clone(); k.times = k.times.slice(0, 1); k.values = k.values.slice(0, k.getValueSize()); return k })]); c.pace = w.pace; this.moves[`${s}_push`] = c }
    const p = prop(); this.basket = basketShape(); this.cart = cartShape(); this.wires = cartWire(); this.wire = wire(false)
    this.robotShape = join([box('white', .52, .34, .74, 0, .33, 0, .07), box('green', .525, .07, .745, 0, .30, 0, .02), box('dark', .44, .12, .10, 0, .44, .33, .03), box('rubber', .58, .10, .80, 0, .10, 0, .03), box('dark', .20, .26, .20, 0, .60, -.18, .04), box('alu', .12, .05, .12, 0, .75, -.18, .02), ...[-.2, .2].map((x) => rod('rubber', .12, V(x, .02, .36), V(x, .08, .36), 18))])
    this.case = join([box('red', .26, .24, .10, 0, -.14, 0, .02), box('white', .15, .05, .102, 0, -.13, 0), box('white', .05, .15, .102, 0, -.13, 0), rod('dark', .01, V(-.06, 0, 0), V(.06, 0, 0))])
    this.phone = box('dark', .07, .14, .01, 0, .03, 0, .004); this.dark = join([box('dark', .05, .10, .52, 0, -.02, .12, .01), box('dark', .035, .16, .05, 0, -.12, .02, .008), box('dark', .022, .022, .30, 0, .01, .5, .004)])
    // what paramedics wheel in: a folding frame, four wheels, a mattress and two straps
    const frame = [box('steel', .05, .05, 1.9, -.25, .70, 0, .01), box('steel', .05, .05, 1.9, .25, .70, 0, .01), box('steel', .5, .04, .05, 0, .70, .9, .01), box('steel', .5, .04, .05, 0, .70, -.9, .01)], legs = [-.24, .24].flatMap((x) => [rod('steel', .018, V(x, .10, .72), V(x, .69, -.42)), rod('steel', .018, V(x, .10, -.72), V(x, .69, .42)), ...[-.72, .72].map((z) => rod('rubber', .075, V(x - .02, .08, z), V(x + .02, .08, z), 14))])
    this.stretcher = [join([...frame, box('dark', .56, .09, 1.86, 0, .76, 0, .035), box('white', .46, .07, .36, 0, .82, -.70, .03), ...[-.12, .38].map((z) => box('red', .575, .012, .055, 0, .811, z, .004))]), join(legs)].map((g) => { const m = new T.Mesh(g, p); m.visible = false; this.scene.add(m); return m })
    this.kit = p
    // two soft shadows under the shoes and a wide one under the body
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const k = g.createRadialGradient(32, 32, 1, 32, 32, 31); k.addColorStop(0, 'rgba(12,9,6,.66)'); k.addColorStop(.4, 'rgba(12,9,6,.34)'); k.addColorStop(1, 'rgba(12,9,6,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64)
    this.shades = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), 120); this.shades.frustumCulled = false; this.shades.renderOrder = 1; this.scene.add(this.shades)
  }

  get(body) { if (!this.models.has(body)) this.models.set(body, model(`/people/${body}.glb`)); return this.models.get(body) }
  /** Bodies are loaded a little before they come in, so nobody ever pops into view. */
  async cast(bodies) { await Promise.all([...new Set(bodies)].filter((b) => b !== 'robot').map((b) => this.get(b))) }

  make(p) {
    const old = this.spare.get(p.body)?.pop(); if (old) { this.scene.add(old.root); old.p = p; return old }
    const b = { p, name: p.body, root: new T.Group(), actions: {}, clip: null, fits: new Map(), seed: hash(p.id) }; this.scene.add(b.root); b.tilt = new T.Group(); b.root.add(b.tilt)
    if (p.body === 'robot') { b.robot = new T.Mesh(this.robotShape, this.kit); b.tilt.add(b.robot); return b }
    this.get(p.body).then((g) => {
      const m = clone(g.scene); b.mats = []; b.bones = {}
      m.traverse((o) => { if (o.isBone || /^Bip01/.test(o.name)) b.bones[o.name] = o; if (!o.isMesh) return; o.frustumCulled = false; const s = o.material; if (s.map) s.map.anisotropy = 4; o.material = skin(s.map, s.normalMap, /opacity|glass/.test(s.name)); b.mats.push(o.material) })
      b.tilt.add(m); b.mixer = new T.AnimationMixer(m); b.model = m
    })
    return b
  }

  fit(b, name, geometry, on, extra) { let m = b.fits.get(name); if (!m && on) { m = new T.Mesh(geometry, this.kit); if (extra) { const w = new T.Mesh(this.wires, extra()); m.add(w) } this.scene.add(m); b.fits.set(name, m) } if (m) m.visible = !!on; return on ? m : null }

  choose(b, s) {
    const sex = /^(female|chef|medical_f|business)/.test(b.name) ? 'f' : 'm', p = b.p, k = b.seed, one = (...l) => `${sex}_${l[k % l.length]}`
    if (s.fall >= 0 || s.pose === 'prone') return `${sex}_idle_neutral_01`
    if (s.speed > .12) return s.speed > 2.1 ? `${sex}_run_neutral_01` : p.cart ? `${sex}_push` : one('walk_neutral_01', 'walk_neutral_02', 'walk_stroll_01')
    switch (s.pose) {
      case 'reach': return `${sex}_work_mid`
      case 'scan': case 'pay': case 'work': return `${sex}_work_table`
      case 'ask': case 'talk': return `${sex}_gestic_talk_neutral_02`
      case 'look': return `${sex}_idle_look_around_01`
      case 'crouch': case 'kneel': case 'cpr': return `${sex}_crouch_idle`
      case 'angry': return sex === 'm' ? 'm_gestic_talk_angry_01' : 'f_gestic_talk_nervous_01'
      case 'surrender': case 'nervous': return `${sex}_idle_nervous_01`
      case 'phone': return `${sex}_cell_phone_talk_01`
    }
    return p.cart ? `${sex}_trolley_idle` : one('idle_neutral_01', 'idle_waiting_01', 'idle_neutral_04')
  }

  play(b, name, rate, snap) {
    const c = this.moves[name] || this.moves[`${name[0]}_idle_neutral_01`]
    if (b.clip !== c) { const n = (b.actions[c.name] ??= b.mixer.clipAction(c)); n.reset().play(); n.time = (b.seed % 97) / 97 * c.duration; n.setEffectiveWeight(1); const old = b.clip && b.actions[b.clip.name]; if (old) { if (snap) old.stop(); else { old.fadeOut(.3); n.fadeIn(.3) } } b.clip = c }
    b.mixer.timeScale = rate
  }

  // Turn a bone so that the next joint points where we want.
  aim(bone, next, dir, k = 1) { const a = bone.getWorldPosition(V()), d = next.getWorldPosition(V()).sub(a).normalize(), q = new T.Quaternion().setFromUnitVectors(d, dir), w = bone.getWorldQuaternion(new T.Quaternion()), p = bone.parent.getWorldQuaternion(new T.Quaternion()).invert(), to = p.multiply(q.multiply(w)); bone.quaternion.slerp(to, k); bone.updateMatrixWorld(true) }

  arms(b, to, side, k) { // both joints of each arm, so that the hand ends up on its mark
    const o = b.bones; for (const L of ['L', 'R']) { const u = o[`Bip01_${L}_UpperArm`], e = o[`Bip01_${L}_Forearm`], h = o[`Bip01_${L}_Hand`], a = u.getWorldPosition(V()), r = to[L].distanceTo(a), l1 = e.getWorldPosition(V()).distanceTo(a), l2 = h.getWorldPosition(V()).distanceTo(e.getWorldPosition(V())), d = to[L].clone().sub(a).normalize(), c = Math.min(1, (l1 * l1 + r * r - l2 * l2) / (2 * l1 * r)), bend = Math.acos(Math.max(-1, c)), sg = L === 'L' ? 1 : -1
      const out = side.clone().multiplyScalar(sg).add(V(0, -.6, 0)); out.addScaledVector(d, -out.dot(d)).normalize(); this.aim(u, e, d.clone().multiplyScalar(Math.cos(bend)).addScaledVector(out, Math.sin(bend)).normalize(), k); this.aim(e, h, to[L].clone().sub(e.getWorldPosition(V())).normalize(), k) }
  }

  kneel(b, s, chest, k, t) { // on both knees, arms straight, over the chest of whoever is on the floor
    const o = b.bones, f = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), side = V(f.z, 0, -f.x), push = s.pose === 'cpr' ? Math.max(0, Math.sin(t * 11.5)) * .055 : 0
    b.tilt.position.y = -(o.Bip01_Pelvis.getWorldPosition(V()).y - b.tilt.position.y - (.50 - push * .4)) * k; b.root.updateMatrixWorld(true)
    for (const [L, sg] of [['L', 1], ['R', -1]]) { this.aim(o[`Bip01_${L}_Thigh`], o[`Bip01_${L}_Calf`], V(0, -1, 0).addScaledVector(f, .30).addScaledVector(side, sg * .16).normalize(), k); this.aim(o[`Bip01_${L}_Calf`], o[`Bip01_${L}_Foot`], f.clone().multiplyScalar(-1).addScaledVector(V(0, 1, 0), -.03).normalize(), k) }
    const lean = s.pose === 'cpr' ? 1.75 : 1.35; this.aim(o.Bip01_Spine, o.Bip01_Neck, V(0, 1, 0).addScaledVector(f, lean).normalize(), k)
    if (s.pose === 'cpr') this.aim(o.Bip01_Neck, o.Bip01_Head, V(0, .75, 0).addScaledVector(f, 1.3).normalize(), k)   // before the arms: in this skeleton the shoulders hang from the neck
    const hit = chest.clone().addScaledVector(f, -.09); hit.y -= push   // the mark is the wrist: the palm goes a little further
    this.arms(b, { L: hit.clone().addScaledVector(side, .03), R: hit.clone().addScaledVector(side, -.03) }, side, k)
  }

  /** seen: who is in the store right now, with position and pose. rate: how fast the film is running (0 = stopped). */
  update(shift, t, dt, camera, snap) {
    const now = []; let n = 0; const m4 = new T.Matrix4(), q0 = new T.Quaternion(), shade = (x, z, w, d, y = .012) => { if (n < 120) this.shades.setMatrixAt(n++, m4.compose(V(x, y, z), q0, V(w, 1, d))) }
    const down = [...shift.people.values()].filter((p) => p.falls.length && t >= p.falls[0].t && t <= p.to).map((p) => ({ p, at: p.falls.at(-1).at }))
    for (const p of shift.people.values()) {
      const s = shift.at(p, t); let b = this.on.get(p.id)
      if (!s) { if (b) { this.scene.remove(b.root); for (const f of b.fits.values()) f.visible = false; if (b.held) { this.scene.remove(b.held); b.held = b.shows = null } if (b.name !== 'robot') (this.spare.get(b.name) ?? this.spare.set(b.name, []).get(b.name)).push(b); this.on.delete(p.id) } if (p.from > t && p.from < t + 25 && p.body !== 'robot') this.get(p.body); continue }
      const fresh = !b; if (fresh) { b = this.make(p); this.on.set(p.id, b); b.yaw = s.face ?? 0; b.knee = 0 }
      s.id = p.id; s.p = p; s.body = b; now.push(s)
      // helpers kneel beside the chest, not on top of the person
      const care = (s.pose === 'cpr' || s.pose === 'kneel') && s.speed < .12 && down.find((d) => d.p !== p && Math.hypot(d.at[0] - s.x, d.at[1] - s.z) < 1.8)
      let chest = null
      if (care) { const sg = Math.sign(s.x - care.at[0]) || 1, h = this.lie(care.p); const bone = this.on.get(care.p.id)?.bones; chest = bone ? bone.Bip01_Spine2.getWorldPosition(V()).lerp(bone.Bip01_Spine1.getWorldPosition(V()), .55) : V(care.at[0], .20, care.at[1] - h * .34); chest.y += .17; const k = Math.min(1, s.since / .7), back = p.kind === 'responder' && s.x > 0 ? .16 : 0; s.x += (chest.x + sg * .50 - s.x) * k; s.z += (chest.z + (s.pose === 'kneel' ? .20 * h + back : 0) - s.z) * k; s.face = Math.atan2(chest.x - s.x, chest.z - s.z) }
      const want = s.lift > 3 && s.speed > .12 ? s.face : s.lift > 3 ? null : s.fall >= 0 ? (this.lie(p) > 0 ? 0 : Math.PI) : s.face
      if (want != null) { const d = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)); b.yaw += snap || fresh ? d : d * Math.min(1, dt * (s.speed > .12 ? 8 : 5)) }
      b.root.position.set(s.x, 0, s.z); b.root.rotation.y = b.yaw; s.yaw = b.yaw
      if (b.robot) { shade(s.x, s.z, 1.0, 1.15); b.robot.position.y = s.speed > .1 ? Math.sin(t * 31) * .002 : 0; continue }
      if (!b.mixer) continue
      const c = this.choose(b, s), act = this.moves[c]
      this.play(b, c, s.fall >= 0 || s.pose === 'prone' ? 0 : s.speed > .12 && act?.pace ? Math.min(2.2, s.speed / act.pace) : 1, snap || fresh)
      const far = b.root.position.distanceTo(camera.position); b.skip = (b.skip || 0) + dt; if (far < 14 || (this.tick + b.seed) % 2 === 0 || snap || fresh) { b.mixer.update(snap || fresh ? .001 : b.skip); b.skip = 0 }
      // falling: the knees give way and the body ends up flat on its back
      const lying = s.fall >= 0 ? Math.min(1, s.fall / 1.15) : s.pose === 'prone' ? Math.min(1, s.since / 1.4) : 0, k = lying * lying * (3 - 2 * lying), prone = s.pose === 'prone'
      b.tilt.rotation.x = (prone ? 1 : -1) * k * Math.PI / 2; b.tilt.position.set(0, k * .115 - Math.sin(k * Math.PI) * .12, (prone ? -1 : 1) * k * .86); if (s.lift >= 0) b.tilt.position.y += this.deck(s.lift) - .02
      b.root.updateMatrixWorld(true)
      b.knee += ((chest ? 1 : 0) - b.knee) * (snap ? 1 : Math.min(1, dt * 4)); if (b.knee > .02 && chest) { this.kneel(b, s, chest, b.knee, t) } else if (!lying) b.tilt.position.y = 0
      if (s.pose === 'surrender' && s.speed < .12) { b.root.updateMatrixWorld(true); const f = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), side = V(f.z, 0, -f.x), at = b.bones.Bip01_Head.getWorldPosition(V()).addScaledVector(f, .16).add(V(0, .10, 0)), k = Math.min(1, s.since / .7); this.arms(b, { L: at.clone().addScaledVector(side, .34), R: at.clone().addScaledVector(side, -.34) }, side, k * k * (3 - 2 * k)) }
      const films = s.pose === 'phone' && s.speed < .12 && !lying; if (films) { const f = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), side = V(f.z, 0, -f.x), at = b.bones.Bip01_Head.getWorldPosition(V()).addScaledVector(f, .40).add(V(0, .06, 0)); this.arms(b, { L: at.clone().addScaledVector(side, .06), R: at.clone().addScaledVector(side, -.06) }, side, 1); b.lens = at }
      const l = this.lit(s.x, s.z); for (const m of b.mats) if (l) m.uniforms.uLit.value.copy(l)
      // shadows
      if (lying > .5) { const h = Math.cos(b.yaw); shade(s.x, s.z, .95, 2.15) } else { shade(s.x, s.z, .95, .95); for (const f of ['Bip01_L_Foot', 'Bip01_R_Foot']) { const w = b.bones[f]?.getWorldPosition(V()); if (w && w.y < .35) shade(w.x + Math.sin(b.yaw) * .05, w.z + Math.cos(b.yaw) * .05, .30 + w.y * .5, .30 + w.y * .5, .014) } }
      // what they carry
      const hand = b.bones.Bip01_R_Hand, left = b.bones.Bip01_L_Hand, on = (m, bone, y, turn = 0) => { bone.getWorldPosition(m.position); m.position.y += y; m.rotation.set(0, b.yaw + turn, 0) }
      const cart = this.fit(b, 'cart', this.cart, p.cart, () => this.wire); if (cart) { const go = s.pose === 'cart' || !s.item; cart.position.set(s.x + Math.sin(b.yaw) * .78, 0, s.z + Math.cos(b.yaw) * .78); cart.rotation.y = b.yaw; shade(cart.position.x, cart.position.z, .9, 1.1, .010); const full = (b.haul ??= this.haul()); if (!full.parent) cart.add(full) }
      const shops = p.kind === 'customer' && !p.cart && !p.armed && s.fall < 0 && !lying && !care && s.pose !== 'phone' && s.count > 0 && s.holds !== 'aed' && s.x > 0 && s.z < 27.5 && !(s.pose === 'crouch' && s.z < 0)
      const bk = this.fit(b, 'basket', this.basket, shops); if (bk) on(bk, left, -.42, Math.PI / 2)
      const box1 = this.fit(b, 'aed', this.case, s.holds === 'aed' && !care); if (box1) on(box1, hand, -.02, 0)
      const ph = this.fit(b, 'phone', this.phone, s.pose === 'phone' && s.speed < .12); if (ph) { ph.position.copy(b.lens).add(V(Math.sin(b.yaw) * .04, 0, Math.cos(b.yaw) * .04)); ph.rotation.set(-.1, b.yaw, Math.PI / 2) }
      const gun = this.fit(b, 'dark', this.dark, p.armed); if (gun) { if (prone || s.pose === 'surrender') { gun.position.set(s.x + Math.sin(b.yaw) * .75, .04, s.z + Math.cos(b.yaw) * .75); gun.rotation.set(0, b.yaw + 1.1, Math.PI / 2) } else { on(gun, hand, -.02, 0); gun.rotation.x = .75 } }
if (s.shows !== b.shows) { if (b.held) this.scene.remove(b.held); b.held = s.shows ? this.store.one(s.shows) : null; if (b.held) this.scene.add(b.held); b.shows = s.shows }
      if (b.held) { b.held.visible = s.speed < .3; hand.getWorldPosition(b.held.position); b.held.position.x += Math.sin(b.yaw) * .07; b.held.position.z += Math.cos(b.yaw) * .07; b.held.position.y -= .07; b.held.rotation.set(-.12, b.yaw + Math.PI + .3, 0) }
      if (s.fall >= 0 && p.kind === 'customer') { const f = this.fit(b, 'dropped', this.basket, true); if (f) { const [x, z] = p.falls.at(-1).at; f.position.set(x + .36, .01, z + this.lie(p) * 1.32); f.rotation.set(0, .7, 0) } } else this.fit(b, 'dropped', this.basket, false)
    }
    this.wheel(shift, t, now, shade); this.shades.count = n; this.shades.instanceMatrix.needsUpdate = true; this.tick = (this.tick || 0) + 1
    return now
  }

  /** How high the mattress is while they lift: down to the floor, and up again. */
  deck(k) { const e = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }; return .78 * e((k - 1.6) / 1.9) }

  /** The stretcher comes in behind the first paramedic, waits next to the patient and leaves with them. */
  wheel(shift, t, now, shade) {
    const lead = [...shift.people.values()].findLast((p) => p.lead && p.from <= t && t <= p.to), on = now.find((s) => s.lift >= 0); let at = null, high = 1
    if (lead) { // it goes over the very steps of whoever pulls it, a little later
      const LAG = 1.25, go = lead.moves.filter((m) => m.path && m.t <= t), m = go.at(-1), trail = (m, t) => { const z = m.path.at(-1)[0], u = Math.min(t, z) - LAG, w = m.path; if (u <= w[0][0]) return [w[0][1], w[0][2], w[1][1] - w[0][1], w[1][2] - w[0][2]]; for (let i = 1; i < w.length; i++) if (u < w[i][0]) { const a = w[i - 1], b = w[i], k = (u - a[0]) / (b[0] - a[0] || 1); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, b[1] - a[1], b[2] - a[2]] } const a = w.at(-2), b = w.at(-1); return [b[1], b[2], b[1] - a[1], b[2] - a[2]] }
      if (m) { at = trail(m, t); const old = go.at(-2); if (old && t - m.t < LAG + 1) { const o = trail(old, m.t), k = Math.min(1, (t - m.t) / (LAG + 1)); at = [o[0] + (at[0] - o[0]) * k, o[1] + (at[1] - o[1]) * k, at[2], at[3]] } }
    }
    let yaw = at ? Math.atan2(at[2], at[3]) : 0; if (on) { const k = Math.min(1, on.lift / 1.5), e = k * k * (3 - 2 * k), from = at || [on.x, on.z]; this.parked = on.lift < .1 || !this.parked ? { x: from[0], z: from[1], yaw } : this.parked; const p = this.parked; at = [p.x + (on.x - p.x) * e, p.z + (on.z - p.z) * e]; const to = on.body.yaw; yaw = p.yaw + Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)) * e; high = on.lift < 1.6 ? 1 - .84 * e : .16 + .84 * Math.min(1, this.deck(on.lift) / .78) } else this.parked = null
    const [top, legs] = this.stretcher; top.visible = legs.visible = !!at; if (!at) return
    top.position.set(at[0], (high - 1) * .70, at[1]); legs.position.set(at[0], 0, at[1]); legs.scale.y = Math.max(.12, high); top.rotation.y = legs.rotation.y = yaw; shade(at[0], at[1], 1, 2)
  }

  /** A cart that leaves without paying is a full one. */
  haul() {
    const g = new T.Group(), put = (n, x, y, z, ry, rx = 0) => { const o = this.store.one(n); if (o) { o.position.set(x, y, z); o.rotation.set(rx, ry, 0); g.add(o) } }
    put('laundry powder', -.13, .56, .20, .2); put('lager 12 pack', .10, .56, .24, 1.5); put('paper towels', .10, .56, -.06, .3); put('oat cereal', -.14, .56, -.05, 1.4); put('bath tissue', -.02, .74, .22, .4); put('corn flakes', .13, .72, .02, 1.2, .25); put('red wine', -.17, .60, .08, 0); put('potato chips', -.07, .76, -.02, .5, -.3); put('chocolate cookies', .02, .86, .16, .9, .35)
    return g
  }

  /** Whoever falls ends up along the aisle, never across a shelf. */
  lie(p) { return hash(p.id) % 2 ? 1 : -1 }
  clear() { for (const b of this.on.values()) { this.scene.remove(b.root); if (b.held) this.scene.remove(b.held); b.held = b.shows = null; for (const f of b.fits.values()) f.visible = false } this.on.clear(); for (const m of this.stretcher) m.visible = false }
}
