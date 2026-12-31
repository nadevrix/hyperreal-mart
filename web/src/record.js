// The record of a day, as the engine wrote it. Everything on screen is a function of this record and of the time,
// so what the AI read and what you see can never disagree, and you can go back and forth.
const FLAGS = new Set(['door', 'gate', 'fire_alarm', 'blackout', 'storm', 'fire', 'fire_out', 'scene', 'bang', 'freeze', 'paid', 'scan', 'closed', 'say', 'person', 'look', 'call_911', 'carry', 'care', 'handover', 'death', 'attack_over', 'robot', 'report'])

export class Shift {
  constructor({ level, seed, start }) { Object.assign(this, { level, seed, start, end: start, people: new Map(), flags: [], acts: [], stories: [], log: [], cases: [], grade: null, done: false, agent: '' }); this.pending = []; this.voices = []; this.asked = {} }

  static from(file) { const s = new Shift(file); s.meta(file); s.add(file.log); return s }

  meta(m) { this.cases = m.cases ?? this.cases; this.grade = m.grade ?? this.grade; this.done = !!m.done; this.agent = m.agent ?? this.agent }

  /** What is going on in the store at a moment. */
  now(t) { return this.cases.filter((c) => !c.alert && c.at <= t && t < (c.ended ?? Infinity)) }

  add(events) {
    for (const e of events) {
      this.log.push(e); this.end = Math.max(this.end, e.t)
      const p = e.who && this.people.get(e.who)
      switch (e.event) {
        case 'enter': this.people.set(e.who, { id: e.who, kind: e.kind, body: e.body, looks: e.looks, cart: e.cart, armed: e.armed, from: e.t, to: Infinity, moves: [{ t: e.t, at: e.at }], poses: [], falls: [], carry: [], items: [], scans: [], lead: e.kind === 'responder' && /^medical/.test(e.body) && ![...this.people.values()].some((q) => q.lead && q.to === Infinity) }); break
        case 'left': if (p) p.to = e.t; break
        case 'go': if (p) p.moves.push({ t: e.t, path: e.path, run: e.run }); break
        case 'halt': if (p) p.moves.push({ t: e.t, at: e.at }); break
        case 'do': if (p) { p.poses.push(e); if (e.pose === 'reach' && e.item) p.items.push(e) } break
        case 'fall': if (p) { p.moves.push({ t: e.t, at: e.at }); p.falls.push(e) } break
        case 'scan': if (p) p.scans.push(e); break
        case 'lift': if (p) p.lift = e.t; break
        case 'story': this.stories.push(e); break
        case 'notice': this.pending.push(e); if (e.heard) { this.voices.push({ t: e.t, mic: e.heard.mic }); if (e.request) this.asked[e.request] = e.heard.mic } break
        case 'answer': if (this.asked[e.request]) this.voices.push({ t: e.t, mic: this.asked[e.request], ai: true }); break
        case 'act': this.acts.push({ t: e.t, action: e.action, reads: this.pending, n: this.acts.length }); this.pending = []; break
        case 'result': case 'invalid': { const a = this.acts.at(-1); if (a) { a.result = e.text; a.invalid = e.event === 'invalid' } break }
      }
      if (e.event === 'carry' && p) p.carry.push(e)
      if (FLAGS.has(e.event)) this.flags.push(e)
    }
  }

  // Straight from the record, corner to corner.
  raw(p, t) {
    let m = p.moves[0]
    for (const k of p.moves) { if (k.t > t + 1e-6) break; m = k }
    if (!m.path) return [m.at[0], m.at[1], false]
    const w = m.path; if (t <= w[0][0]) return [w[0][1], w[0][2], false]
    for (let i = 1; i < w.length; i++) if (t < w[i][0]) { const a = w[i - 1], b = w[i], k = (t - a[0]) / (b[0] - a[0] || 1); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, m.run] }
    const z = w.at(-1); return [z[1], z[2], false]
  }

  // People do not turn like a chess piece: corners are rounded by looking a little ahead and behind.
  spot(p, t) { let x = 0, z = 0; for (const [d, k] of [[-0.45, 0.2], [-0.2, 0.2], [0, 0.2], [0.2, 0.2], [0.45, 0.2]]) { const q = this.raw(p, Math.max(p.from, Math.min(p.to, t + d))); x += q[0] * k; z += q[1] * k } return [x, z] }

  at(p, t) {
    if (t < p.from || t > p.to) return null
    const [x, z] = this.spot(p, t), a = this.spot(p, t - 0.12), b = this.spot(p, t + 0.12), dx = b[0] - a[0], dz = b[1] - a[1], speed = Math.hypot(dx, dz) / 0.24
    let pose = null, move = p.moves[0]
    for (const k of p.poses) { if (k.t > t + 1e-6) break; pose = k }
    for (const k of p.moves) { if (k.t > t + 1e-6) break; move = k }
    let fall = null; for (const k of p.falls) if (k.t <= t) fall = k
    const fresh = pose && (!move.path || pose.t >= move.t - 0.05)
    const out = { x, z, speed, run: this.raw(p, t)[2], pose: fresh ? pose.pose : 'wait', since: fresh ? t - pose.t : 9, item: fresh ? pose.item : null, face: null, fall: fall ? t - fall.t : -1, lift: p.lift && t >= p.lift ? t - p.lift : -1 }
    if (speed > 0.12) out.face = Math.atan2(dx, dz)
    else if (pose?.face) out.face = Math.atan2(pose.face[0] - x, pose.face[1] - z)
    else if (move.path?.length > 1) { const w = move.path, q = w.at(-1), r = w.at(-2); out.face = Math.atan2(q[1] - r[1], q[2] - r[2]) }
    let c = null; for (const k of p.carry) if (k.t <= t) c = k
    const next = p.scans.find((k) => k.t > t - .5); out.shows = out.pose === 'scan' && next && next.t - t < 2.2 ? next.item : out.pose === 'reach' && out.since > .9 ? out.item : null
    out.holds = c?.what; out.count = p.items.filter((i) => i.t < t).length
    return out
  }

  // What the building looks like at a moment.
  world(t) {
    const w = { doors: { office: 'locked', cold_room: 'locked', way_in: 'open' }, gate: { state: 'ready', t: -1e9 }, alarm: 0, dark: 0, storm: 0, stormAt: 0, fires: [], out: 0, spills: {}, cans: [], mist: null, ruin: 0, frozen: {}, sales: 0, served: 0, closed: false, speak: null, look: null, attack: false, scans: [], freeze: 0 }
    for (const e of this.flags) {
      if (e.t > t) break
      if (e.event === 'door') w.doors[e.door] = e.state
      else if (e.event === 'gate') w.gate = e
      else if (e.event === 'fire_alarm') w.alarm = e.t
      else if (e.event === 'blackout') w.dark = e.t
      else if (e.event === 'storm') { w.storm = e.level; w.stormAt = e.t }
      else if (e.event === 'fire') w.fires.push(e)
      else if (e.event === 'fire_out') w.out = e.t
      else if (e.event === 'freeze') { w.frozen[e.register] = e.t; w.freeze = e.t }
      else if (e.event === 'paid') { w.sales = e.sales; w.served = e.served }
      else if (e.event === 'scan') { if (t - e.t < 0.7) w.scans.push(e) }
      else if (e.event === 'closed') { w.closed = true; w.closedAt = e.t }
      else if (e.event === 'say' || (e.event === 'person' && e.channel !== 'screen')) w.speak = e
      else if (e.event === 'look') w.look = e
      else if (e.event === 'scene') {
        if (e.tag === 'spill') { if (e.text) w.spills[e.zone] = { at: e.at, t: e.t }; else delete w.spills[e.zone] }
        else if (e.tag === 'spill_cans') { if (e.text) w.cans.push(e); else w.cans = w.cans.filter((c) => c.zone !== e.zone) }
        else if (e.tag === 'mist') w.mist = e.text ? e : null
        else if (e.tag === 'ruin') w.ruin ||= e.t
      }
    }
    w.voice = this.voices.findLast((v) => v.t <= t && t - v.t < 4) || null
    return w
  }

  act(t) { let a = null; for (const k of this.acts) { if (k.t > t + 1e-6) break; a = k } return a }
}
