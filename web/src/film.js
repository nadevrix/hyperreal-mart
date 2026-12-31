// The camera work. The record is cut like a film: it stays with whatever matters, and skips the minutes in which nothing happens.
import * as T from 'three'

const V = (...a) => new T.Vector3(...a), HIDE = new Set(['shelf', 'cooler', 'wall', 'bread'])

/** What deserves a shot, for how long (seconds), and what to look at. */
export function beats(shift) {
  const out = [], add = (t, weight, before, after, look, kind) => out.push({ t, weight, from: t - before, to: t + after, look, kind }), who = (id) => ({ who: id }), zone = (z) => ({ zone: z })
  let last = null, gates = 0, scans = 0, reaches = 0, answers = 0
  for (const e of shift.log) {
    const p = e.who && shift.people.get(e.who)
    if (e.event === 'fall') add(e.t, 10, 3.5, 8, (last = who(e.who)), 'fall')
    else if (e.event === 'fire') add(e.t, 9, 1, 7, (last = { at: [e.at[0], 1.1, e.at[1]], zone: e.zone, far: 5 }), 'fire')
    else if (e.event === 'fire_out') add(e.t, 8, 2, 5, last, 'fire')
    else if (e.event === 'bang') add(e.t, 9, 2.5, 4.5, { zone: e.zone, at: null }, 'bang')
    else if (e.event === 'blackout') add(e.t, 10, 2.5, 7, { wide: true }, 'dark')
    else if (e.event === 'storm') add(e.t, 9.7, e.level === 3 ? 7 : 1, e.level === 3 ? 10 : 7, e.level === 3 ? { wide: true, after: e.t } : { window: true }, 'storm')
    else if (e.event === 'freeze') add(e.t, 8, 1, 5, { register: e.register }, 'freeze')
    else if (e.event === 'story') add(e.t, 7, .5, 7, null, 'story')
    else if (e.event === 'gate' && e.state === 'alarm') add(e.t, 8, 3, 6, who(e.who), 'gate')
    else if (e.event === 'gate' && e.state === 'open') add(e.t, 6, 0, 4, { gate: true }, 'gate')
    else if (e.event === 'gate' && e.state === 'ok' && gates++ === 1) add(e.t, 3, 2.5, 2.5, { gate: true, who: e.who }, 'gate')
    else if (e.event === 'look') add(e.t, 9.5, 0, 7, { eye: e.zone }, 'eye')
    else if (e.event === 'say') add(e.t, 6, 0, 5.5, zone(e.zone), 'say')
    else if (e.event === 'person') { add(e.t, 7, 0, 5, (last = who(e.who)), 'person') }
    else if (e.event === 'care') add(e.t, 9, 1, 12, (last = who(e.who)), 'care')
    else if (e.event === 'lift') add(e.t, 9.2, 0, 16, (last = who(e.who)), 'lift')
    else if (e.event === 'carry') add(e.t, 7, 1.5, 5, who(e.who), 'carry')
    else if (e.event === 'door') add(e.t, 7, 0, 4.5, { door: e.door }, 'door')
    else if (e.event === 'robot') add(e.t, 4, 0, 5, who('robot'), 'robot')
    else if (e.event === 'call_911' || e.event === 'fire_alarm' || e.event === 'manager') add(e.t, 5, 0, 5, null, 'call')
    else if (e.event === 'answer') add(e.t, answers++ < 3 ? 5 : 3, 2.5, 4, who(e.who), 'answer')
    else if (e.event === 'handover' || e.event === 'attack_over' || e.event === 'death' || e.event === 'caught') add(e.t, 9, 4, 8, last, 'end')
    else if (e.event === 'responders') add(e.t - 6, 9.6, 0, 34, { crew: true }, 'help')
    else if (e.event === 'closed') add(e.t, 6, 0, 5, { wide: true }, 'closed')
    else if (e.event === 'notice' && e.who && e.who !== 'robot' && p) add(e.t, 5.5, 2, 5, who(e.who), 'notice')
    else if (e.event === 'notice' && e.zone) add(e.t, 5, 0, 4, zone(e.zone), 'notice')
    else if (e.event === 'scan' && scans++ < 40) add(e.t, 2, 1, 2.5, who(e.who), 'scan')
    else if (e.event === 'do' && e.pose === 'reach' && reaches++ < 40) add(e.t, 1.5, 1.5, 4, who(e.who), 'reach')
    else if (e.event === 'enter' && e.kind === 'customer' && e.t > shift.start + 3) add(e.t, 1, -7, 12, who(e.who), 'come')
  }
  return out
}

/** Stretches of time worth watching. Between two of them there is a cut. */
export function keep(shift, list) {
  const parts = list.filter((b) => b.weight >= 4).map((b) => [b.from, b.to]); parts.push([shift.start, shift.start + 26]); parts.sort((a, b) => a[0] - b[0])
  const out = []; for (const [a, b] of parts) { const z = out.at(-1); if (z && a - z[1] < 9) z[1] = Math.max(z[1], b); else out.push([Math.max(shift.start, a), b]) } return out
}

export class Camera {
  constructor(camera, plan) { this.c = camera; this.plan = plan; this.tall = plan.solids.filter((s) => HIDE.has(s.kind)).map((s) => s.rect); this.all = plan.solids.map((s) => s.rect); this.keep = plan.solids.map((s) => (s.kind === 'shelf' ? [s.rect[0], s.rect[1] - .5, s.rect[2], s.rect[3] + .5] : s.rect)); this.look = V(19, 1.2, 14); this.shot = null; this.yaw = 0; this.pitch = 0; this.vel = V(); this.walkAt = null }

  open(x, z, m = .3) { return ((x > -.4 + m && x < 38 - m && z > -6 + m && z < 28 - m) || (z > 28.6 && z < 46 && x > -4 && x < 42)) && !this.keep.some(([a, b, c, d]) => x > a - m && x < c + m && z > b - m && z < d + m) }
  sees(x0, z0, x1, z1) { for (const [a, b, c, d] of this.tall) { let lo = 0, hi = 1, miss = false; for (const [p, q, n, f] of [[x0, x1 - x0, a, c], [z0, z1 - z0, b, d]]) { if (Math.abs(q) < 1e-9) { if (p < n || p > f) miss = true; continue } const u = (n - p) / q, v = (f - p) / q; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)) } if (!miss && lo < hi) return false } return true }

  /** Is somebody standing in front of the lens? */
  covers(o, x0, z0, x1, z1) { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, k = ((o.x - x0) * dx + (o.z - z0) * dz) / (L * L); if (Math.hypot(o.x - x0, o.z - z0) < .8) return true; return k > 0 && k < .85 && o.fall < 0 && Math.abs((o.x - x0) * dz - (o.z - z0) * dx) / L < .42 }

  /** Tries many places around the subject and keeps the best view of it. */
  frame(x, z, face, { near = 2.6, far = 5.2, high = 1.75, low = false, seed = 0, others = [] } = {}) {
    const out = z > 28.3
    let best = null
    for (let i = 0; i < 24; i++) for (const d of [near, (near + far) / 2, far]) {
      const a = i / 24 * Math.PI * 2, cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d; if (!this.open(cx, cz) || others.some((o) => Math.hypot(o.x - cx, o.z - cz) < 1.4) || (cz > 28.3) !== out || (cz < .15) !== (z < 0) || !this.sees(cx, cz, x, z)) continue
      const turn = face == null ? 1 : Math.abs(Math.atan2(Math.sin(a - face), Math.cos(a - face))), side = Math.exp(-((turn - .75) ** 2) / .5) * 1.5 - (turn > 2.2 ? .7 : 0), block = others.reduce((s, o) => s + (this.covers(o, cx, cz, x, z) ? 1.4 : 0), 0)
      const v = side + (d === near ? .1 : d === far ? .25 : .35) - block + ((Math.sin(i * 12.9 + seed * 7.7) * 43758.5) % 1) * .22; if (!best || v > best.v) best = { v, at: V(cx, high, cz) }
    }
    return best && { at: best.at, fov: 42 }
  }

  /** Decides what to film now. */
  direct(shift, list, t, people, eyes, real) {
    let now = null; for (const b of list) if (t >= b.from && t <= b.to && b.look && (!now || b.weight > now.weight || (b.weight === now.weight && b.t > now.t))) now = b
    const s = this.shot, age = s ? real - s.born : 99
    const held = now?.look.crew && people.find((p) => p.pose === 'surrender' || p.pose === 'prone'), team = now?.look.crew ? people.filter((p) => p.p.kind === 'responder') : [], crew = held && team.some((p) => Math.hypot(p.x - held.x, p.z - held.z) < 4) ? held : team.sort((a, b) => a.z - b.z)[0], man = crew || (now?.look.who && people.find((p) => p.id === now.look.who)), key = now ? JSON.stringify(now.look) : 'free'
    const lost = s?.follow && (() => { const p = people.find((q) => q.id === s.follow); return !p || !this.sees(this.c.position.x, this.c.position.z, p.x, p.z) || Math.hypot(p.x - this.c.position.x, p.z - this.c.position.z) > 9.5 })()
    const face = s && !s.eye && age > .4 && this.c.position.y < 2.4 && people.some((p) => p.id !== 'robot' && Math.hypot(p.x - this.c.position.x, p.z - this.c.position.z) < 1.35)   // nobody ends up against the lens
    if (!face && s && (age < 2.4 || (s.key === key && age < (now ? 9 : 11) && !lost) || (s.weight > (now?.weight || 0) && age < 3.4))) return
    if (s && s.key === key && !lost && now?.look.eye) return
    const seed = Math.floor(real), pick = (x) => { this.shot = { key, born: real, weight: now?.weight || 0, ...x } }, L = now?.look
    const see = (p, o) => { const f = this.frame(p.x, p.z, p.speed > .12 ? p.face : p.yaw, { seed, others: people.filter((q) => q !== p), ...o }); return f && pick({ ...f, follow: p.id, down: p.fall >= 0 }), !!f }
    if (L?.eye && eyes[L.eye]) { const e = eyes[L.eye]; return pick({ at: e.at.clone(), to: e.to.clone(), fov: 68, eye: L.eye, weight: 7 }) }
    if (man && see(man, man.fall >= 0 || ['cpr', 'kneel'].includes(man.pose) ? { near: 2.3, far: 3.6, high: 1.5 } : man === held ? { near: 2.8, far: 4.2 } : {})) return
    if (L?.register) { const r = this.plan.registers[L.register]; const f = this.frame(r.stand[0], r.stand[1], null, { near: 2.2, far: 3.4, seed }); if (f) return pick({ ...f, to: V(r.at[0], 1.25, r.at[1]) }) }
    if (L?.gate) { const [x, z] = this.plan.gate; return pick({ at: V(x - 2.9, 1.7, z - 3.0), to: V(x + .2, 1.0, z + .2), fov: 46 }) }
    if (L?.door) { const [x, z] = this.plan.locks[L.door], inside = L.door === 'way_in'; return pick(inside ? { at: V(7.6, 1.8, 25.2), to: V(4, 1.2, 28), fov: 46 } : { at: V(x + (seed % 2 ? 2.4 : -2.4), 1.75, 3.6), to: V(x, 1.2, 0), fov: 46 }) }
    if (L?.window) return pick({ at: V(28, 1.6, 21.4), to: V(33.5, 2.9, 30), fov: 56, follow: null })
    if (L?.after && t < L.after) return pick({ at: V(25, 1.6, 21), to: V(26, 2.7, 30), fov: 58 })
    if (L?.wide) return pick({ at: V(35.6, 3.1, 25.6), to: V(17, 1.0, 14), fov: 58, slow: true })
    if (L?.at) { const f = this.frame(L.at[0] + (L.zone?.startsWith('aisle') ? -Math.sign(L.at[0] - 9 - 3.6 * Math.floor((L.at[0] - 9) / 3.6) - 1.8) * .9 : 0), L.at[2], null, { near: 4, far: 6, seed }); if (f) return pick({ ...f, to: V(...L.at) }) }
    if (L?.zone && this.plan.zones[L.zone]) { const [a, b, c, d] = this.plan.zones[L.zone].rect, inz = people.filter((p) => p.x > a && p.x < c && p.z > b && p.z < d && p.id !== 'robot'); if (inz.length && see(inz[seed % inz.length], { near: 3, far: 5.5 })) return; const f = this.frame((a + c) / 2, Math.min(26, (b + d) / 2), null, { near: 3, far: 5.5, seed }); if (f) return pick({ ...f, to: V((a + c) / 2, .7, (b + d) / 2) }) }
    // nothing special: life in the store
    const alive = people.filter((p) => p.p.kind === 'customer' && p.x > 0 && p.z < 27.5 && p.z > .3), busy = alive.filter((p) => ['scan', 'pay', 'reach', 'ask'].includes(p.pose)); const pool = busy.length ? busy : alive
    if (pool.length && see(pool[seed % pool.length], { near: 2.6, far: 4.6 })) return
    pick({ at: V(35.6, 3.0, 25.6), to: V(17, 1.0, 14), fov: 58, slow: true })
  }

  film(shift, list, t, people, eyes, real, dt, snap) {
    this.direct(shift, list, t, people, eyes, real); const s = this.shot, p = s.follow && people.find((q) => q.id === s.follow), aim = p ? V(p.x, p.lift > 2 ? .95 : p.fall > .5 ? .3 : ['cpr', 'kneel', 'crouch'].includes(p.pose) ? .62 : 1.22, p.z) : (s.to || this.look), cut = s !== this.was || snap; this.was = s
    if (cut) { this.look.copy(aim); this.base = s.at.clone(); this.c.fov = s.fov; this.c.updateProjectionMatrix() } else this.look.lerp(aim, Math.min(1, dt * 3.2))
    const age = real - s.born, d = this.look.clone().sub(this.base), side = V(d.z, 0, -d.x).normalize()   // a slow drift, so it never looks like a photo
    this.c.position.copy(this.base); if (!s.eye) this.c.position.addScaledVector(side, Math.sin(age * .16) * (s.slow ? .8 : .34)).addScaledVector(d.normalize(), Math.min(.5, age * .035))
    if (shift.shake) { this.c.position.x += Math.sin(real * 47) * .012 * shift.shake; this.c.position.y += Math.sin(real * 61) * .012 * shift.shake }
    this.c.lookAt(this.look); return s
  }

  /** You, invisible, on foot. */
  walk(keys, dt, dolly = 0) {
    if (!this.walkAt) { this.walkAt = this.c.position.clone(); const d = this.look.clone().sub(this.c.position); this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); this.c.fov = 58; this.c.updateProjectionMatrix() }
    const f = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = V(-f.z, 0, f.x), go = V(), on = (...k) => k.some((x) => keys.has(x)) ? 1 : 0
    go.addScaledVector(f, on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')).addScaledVector(r, on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft')); if (go.lengthSq()) go.normalize().multiplyScalar(on('ShiftLeft', 'ShiftRight') ? 6 : 2.7)
    this.vel.lerp(go, Math.min(1, dt * 9)); const w = this.walkAt, nx = w.x + this.vel.x * dt, nz = w.z + this.vel.z * dt, ok = (x, z) => x > -9 && x < 46 && z > -5.8 && z < 48 && !this.all.some(([a, b, c, d]) => x > a - .2 && x < c + .2 && z > b - .2 && z < d + .2), stuck = !ok(w.x, w.z)
    if (stuck || ok(nx, w.z)) w.x = nx; if (stuck || ok(w.x, nz)) w.z = nz
    w.y += ((on('KeyE') - on('KeyQ')) * 1.6 + dolly) * dt; w.y = Math.max(.4, Math.min(3.6, w.y + (on('KeyE', 'KeyQ') ? 0 : (Math.abs(w.y - 1.66) < 1 ? (1.66 - w.y) * dt : 0))))
    this.c.position.copy(w); this.c.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); this.look.copy(w).add(V(-Math.sin(this.yaw), Math.tan(this.pitch), -Math.cos(this.yaw)))
  }
  turn(dx, dy) { this.yaw -= dx * .0032; this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * .0032)) }
}
