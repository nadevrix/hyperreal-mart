// Weather, fire, water and everything that goes wrong.
import * as T from 'three'
import { light, prop, shining, sprites, wear } from './matter.js'
import { box, dice, join } from './store.js'

const V = (...a) => new T.Vector3(...a), ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
const EMER = [[4, .3], [16, .3], [27, .3], [.4, 11], [24, 27.5], [4, 27.5], [19, 12], [29, 18.5], [11, 18.5]]

export class Effects {
  constructor(scene, store) {
    this.scene = scene; this.store = store
    const cards = (n, mat) => { const g = new T.InstancedBufferGeometry(), p = new T.PlaneGeometry(1, 1); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aDo', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.instanceCount = 0; const m = new T.Mesh(g, mat); m.frustumCulled = false; scene.add(m); return m }
    this.twister = cards(150, sprites(store.fire)); this.twister.renderOrder = 6; this.smoke = cards(260, sprites(store.fire)); this.fire = cards(130, sprites(store.fire, { add: true })); this.smoke.renderOrder = 7; this.fire.renderOrder = 8
    const kit = (this.kit = prop())
    // emergency lights: a box with two small lamps
    const cases = new T.Mesh(join(EMER.map(([x, z]) => box('white', .34, .12, .12, x, 2.72, z, .02))), kit); scene.add(cases); this.emer = new T.Mesh(join(EMER.flatMap(([x, z]) => [-.1, .1].map((d) => new T.SphereGeometry(.045, 10, 8).translate(x + d, 2.64, z)))), shining(null, '#ffe2ad', { value: 0 })); scene.add(this.emer)
    this.strobe = new T.Mesh(join([[.09, 20], [37.9, 12], [17, .1], [30, .1]].map(([x, z]) => new T.BoxGeometry(.12, .12, .12).translate(x, 2.55, z))), shining(null, '#ffffff', { value: 0 })); scene.add(this.strobe)
    // a stack of boxes that tips over
    const r = dice(11); this.fall = Array.from({ length: 13 }, (_, i) => ({ from: V((i % 3 - 1) * .36, Math.floor(i / 3) * .3, (r() - .5) * .1), to: V((r() - .5) * 1.7, i > 9 ? .3 : 0, (r() - .5) * 3.2), ry: r() * 6, tip: r() < .4 ? Math.PI / 2 : 0, wait: r() * .35 })); this.boxes = []
    // what is left of a ceiling
    const tiles = []; for (let i = 0; i < 230; i++) tiles.push([r() * 37 + .5, r() * 27 + .5, r() * 6.3, (r() - .5) * .5, .25 + r() * .8, .2 + r() * .5]); const m = new T.InstancedMesh(wear(new T.BoxGeometry(1, .025, 1), 'ceiling'), prop({ instanced: true }), tiles.length), k = new T.Matrix4(), q = new T.Quaternion(); tiles.forEach(([x, z, a, b, w, d], i) => m.setMatrixAt(i, k.compose(V(x, .04 + Math.abs(b) * .3, z), q.setFromEuler(new T.Euler(b, a, b * .6)), V(w, 1, d)))); m.visible = false; scene.add(m); this.debris = m
    const beams = new T.InstancedMesh(box('steel', .09, .09, 6), prop({ instanced: true }), 26); for (let i = 0; i < 26; i++) beams.setMatrixAt(i, k.compose(V(r() * 36 + 1, 1.2 + r() * 1.6, r() * 26 + 1), q.setFromEuler(new T.Euler((r() - .5) * 1.0, r() * 6.3, 0)), V(1, 1, .5 + r() * .6))); beams.visible = false; scene.add(beams); this.beams = beams
    this.rain = rainfall(); scene.add(this.rain)
    // the voice of the AI, seen: rings that leave the loudspeaker
    this.rings = [0, 1, 2].map(() => { const g = new T.Mesh(new T.RingGeometry(.92, 1, 48).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe9b8', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); g.visible = false; scene.add(g); return g })
    this.pools = {}
  }

  pool(zone, at) { let m = this.pools[zone]; if (!m) { const r = dice(zone.length * 7 + 3), s = new T.Shape(); for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI * 2, d = .55 + .16 * Math.sin(a * 2 + 1) + .09 * Math.sin(a * 5 + 2); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d * 1.25, Math.sin(a) * d) } m = this.pools[zone] = new T.Mesh(new T.ShapeGeometry(s).rotateX(-Math.PI / 2), this.store.wet()); m.renderOrder = 2; this.scene.add(m); m.sign = 1 } m.position.set(at[0], .008, at[1]); return m }

  update(t, w, real, camera, speech) {
    const U = light, flick = (a, k) => (Math.sin(t * 41) * Math.sin(t * 17.3) > a ? 1 : k)
    // ---- the light of the building
    let lamp = 1, sky = V(.86, .95, 1.1), emer = 0, flash = 0, amb = 0
    const S = this.store.mood || 'day'
    if (S === 'dusk') sky.set(.30, .24, .42).multiplyScalar(.7); if (S === 'night') sky.set(.10, .12, .20)
    if (w.storm) { const k = ease((t - w.stormAt) / 12), dark = [1, .52, .34, .16]; sky.multiplyScalar(dark[w.storm - 1] + (dark[w.storm] - dark[w.storm - 1]) * k); sky.lerp(V(sky.y * .9, sky.y * 1.02, sky.y * .86), .5); const z = Math.sin(Math.floor(real * 9) * 78.2) * 43758.5; flash = (z - Math.floor(z)) > .985 ? 2.2 : 0; if (w.storm === 3) lamp = flick(.15, .35) }
    if (w.dark) { const d = t - w.dark; lamp = d < 1.6 ? flick(.2, .12) * (1 - d / 2.4) : 0; emer = ease((d - 1.7) / .5); sky.multiplyScalar(.55) }
    if (w.ruin) { lamp = 0; emer = .25; amb = .16; sky.multiplyScalar(2.1) }
    if (w.alarm) { const p = (real * 1.1) % 1 < .07 ? 1 : 0; this.strobe.material.uniforms.uPower.value = p * 14; amb += p * .10 } else this.strobe.material.uniforms.uPower.value = .1
    if (w.police && t > w.police) { const b = Math.sin(real * 7) > 0; sky.lerp(b ? V(1.5, .25, .2) : V(.25, .4, 1.8), .34) }
    U.uLamp.value.set(1, .965, .90).multiplyScalar(lamp * 1.28); this.store.power.value = .02 + 3.2 * lamp; U.uSky.value.copy(sky); U.uEmer.value.set(1, .86, .62).multiplyScalar(emer * .9); this.emer.material.uniforms.uPower.value = .3 + emer * 9; U.uFlash.value = flash; U.uAmb.value.set(amb, amb * .97, amb * .9); U.uTime.value = real
    this.store.dome.material.uniforms.uDay.value.copy(sky).multiplyScalar(w.storm ? 1.35 : 1.15); this.store.dome.material.uniforms.uTurn.value = .30 + (w.storm ? real * .0006 : 0)
    // in the dark the eye opens
    const want = w.dark && t - w.dark > 2 ? 1.75 : w.storm >= 2 && !w.ruin ? 1.15 : 1; U.uExposure.value += (want - U.uExposure.value) * .04
    if (w.closed && this.lightsOut) { const k = 1 - .88 * ease((t - w.closedAt - 3) / 2); U.uLamp.value.multiplyScalar(k); this.store.power.value *= k }
    // ---- fire and smoke
    let f = 0, s = 0; const F = this.fire.geometry.attributes, K = this.smoke.geometry.attributes, put = (A, i, x, y, z, size, cell, seed, op, turn) => { A.aAt.setXYZW(i, x, y, z, size); A.aDo.setXYZW(i, cell, seed, op, turn) }
    let thick = 0; for (const u of U.uFire.value) u.w = 0
    w.fires.slice(0, 3).forEach((e, n) => {
      const age = t - e.t, left = w.out ? 1 - ease((t - w.out) / 5) : 1, g = ease(age / 55), r = dice(n * 31 + 9), wide = .5 + g * 3.2, along = e.zone === 'back_lane' ? 'x' : 'z', count = Math.round(8 + g * 30), side = e.zone.startsWith('aisle') ? Math.sign(e.at[0] - (Math.floor((e.at[0] - 9) / 3.6) * 3.6 + 10.8)) || 1 : 0
      for (let i = 0; i < count && f < 130; i++) { const a = (r() - .5) * 2 * wide, h = [.15, .5, .86, 1.21, 1.55, 1.95][Math.floor(r() * (2 + g * 4))], k = (.55 + r() * .65) * (.60 + g * .95) * (1 - Math.abs(a) / wide * .55); put(F, f++, e.at[0] + (along === 'x' ? a : -side * (r() * .12) + side * .02), h, e.at[1] + (along === 'z' ? a : (r() - .5) * .3), k * 1.25, Math.floor(r() * 4), r(), left * (.75 + .25 * Math.sin(real * 9 + i * 2.1)), 0) }
      const q = U.uFire.value[n]; q.set(e.at[0] - side * .55, 1.2, e.at[1] + (e.zone === 'back_lane' ? .8 : 0), left * (.8 + g * 2.6) * (.86 + .10 * Math.sin(real * 13 + n) + .06 * Math.sin(real * 29)))
      for (let i = 0; i < 46 && s < 200; i++) { const life = (real * .16 + r()) % 1, a = (r() - .5) * 2 * wide * .8, up = Math.min(1, life * 2.4), out = Math.max(0, life - .4) * 7 * (.4 + g), dir = r() * 6.28; put(K, s++, e.at[0] + (along === 'x' ? a : 0) + Math.cos(dir) * out * .45, .9 + g * .6 + up * (2.6 - g * .3), e.at[1] + (along === 'z' ? a : 0) + Math.sin(dir) * out, .8 + life * 2.3, 4 + Math.floor(r() * 4), r(), (1 - life) * Math.min(1, life * 6) * (.35 + g * .5) * (w.out ? .4 : 1), dir + real * .1) }
      thick = Math.max(thick, g * (w.out ? .55 : 1))
    })
    U.uSmoke.value.set(thick * .13, 3.9 - thick * 1.75, 0, 0); if (thick) { U.uLamp.value.multiplyScalar(1 - thick * .42); this.store.power.value *= 1 - thick * .5 }
    if (w.mist) { const r = dice(77), k = ease((t - w.mist.t) / 4); for (let i = 0; i < 90 && s < 250; i++) { const life = (real * .22 + r()) % 1; put(K, s++, .7 + life * 1.6 + r() * .2, .85 + r() * 1.0 - life * .5, 5 + r() * 12, .7 + life * 1.1, 4 + Math.floor(r() * 4), 2, Math.min(1, life * 5) * (1 - life) * .95 * k, r() * 6) } }
    this.fire.geometry.instanceCount = f; this.smoke.geometry.instanceCount = s; for (const m of [this.fire, this.smoke]) { m.geometry.attributes.aAt.needsUpdate = m.geometry.attributes.aDo.needsUpdate = true; m.visible = m.geometry.instanceCount > 0 }
    // ---- water on the floor
    for (const [zone, m] of Object.entries(this.pools)) if (!w.spills[zone]) { m.scale.multiplyScalar(.94); m.visible = m.scale.x > .05 }
    for (const [zone, e] of Object.entries(w.spills)) { const m = this.pool(zone, e.at || [0, 0]); m.visible = true; m.scale.setScalar(.3 + .7 * ease((t - e.t) / 5)) }
    // ---- boxes on the floor
    w.cans.forEach((e, i) => {
      let g = this.boxes[i]; if (!g) { g = this.boxes[i] = new T.Group(); const part = this.store.stuff.box[0]; this.fall.forEach(() => g.add(new T.Mesh(part.geometry, this.store.boxLook()))); this.scene.add(g) }
      const d = this.store.plan.zones[e.zone].rect; g.visible = true; g.position.set((d[0] + d[2]) / 2 + .1, 0, e.zone.startsWith('aisle') ? 13.6 : (d[1] + d[3]) / 2)
      g.children.forEach((c, j) => { const o = this.fall[j], k = Math.max(0, Math.min(1, (t - e.t - o.wait + .25) / .75)), h = k * k; c.position.lerpVectors(o.from, o.to, k); c.position.y = o.from.y + (o.to.y - o.from.y) * h + Math.sin(k * Math.PI) * .12 + (o.tip ? .2 * h : 0); c.rotation.set(o.tip * h, o.ry * k, 0); c.scale.setScalar(.72) })
    })
    for (let i = w.cans.length; i < this.boxes.length; i++) this.boxes[i].visible = false
    this.debris.visible = this.beams.visible = !!w.ruin
    // ---- the tornado: a column of turning cloud that comes closer and closer
    const near = w.storm >= 2 && !(w.ruin && t - w.ruin > 14) ? Math.min(1, (t - (w.storm === 2 ? w.stormAt : w.stormAt - 130)) / 130) : 0; U.uRuin.value = w.ruin ? 1 : 0; U.uGrey.value += ((w.storm ? [0, .45, .8, .9][w.storm] : 0) - U.uGrey.value) * .03; this.twister.visible = near > 0
    if (near > 0) { const A = this.twister.geometry.attributes, r = dice(41), far = 150 - 112 * near, away = w.ruin ? (t - w.ruin) * 14 : 0, cx = 28 + (far + 7) * .52 + away * .8, cz = 28 + far + away; let i = 0; for (; i < 150; i++) { const k = Math.pow(r(), .8), y = k * 92, wide = 7 + k * k * 52, a = r() * 6.28 + real * (2.6 - k * 1.5), sway = Math.sin(real * .35 + k * 3) * 9 * k; put(A, i, cx + sway + Math.cos(a) * wide * .55, y - 2 + r() * 4, cz + Math.sin(a) * wide * .55, 19 + k * 40, 4 + Math.floor(r() * 4), 3, .95, a) } A.aAt.needsUpdate = A.aDo.needsUpdate = true; this.twister.geometry.instanceCount = i }
    this.rain.visible = w.storm > 0; if (w.storm) { const u = this.rain.material.uniforms; u.uAt.value.copy(camera.position); u.uClock.value = real; u.uHard.value = [0, .4, .75, 1][w.storm]; u.uOpen.value = w.ruin ? 1 : 0; u.uBright.value = .25 + flash + sky.y * .6 }
    // ---- the voice
    const at = speech && this.store.voices[speech.zone]; this.rings.forEach((r, i) => { const k = speech ? ((real * .9 + i / 3) % 1) : 0; r.visible = !!at; if (at) { r.position.set(at.x, at.y - .06 - k * .7, at.z); r.scale.setScalar(.16 + k * 1.1); r.material.opacity = (1 - k) * .55 } })
  }
}

function rainfall() {
  const n = 1500, g = new T.InstancedBufferGeometry(), p = new T.PlaneGeometry(.012, .55), a = new Float32Array(n * 3), r = dice(3); for (let i = 0; i < a.length; i++) a[i] = r()
  g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('aR', new T.InstancedBufferAttribute(a, 3)); g.instanceCount = n
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uAt: { value: V() }, uClock: { value: 0 }, uHard: { value: 0 }, uOpen: { value: 0 }, uBright: { value: 1 } },
    vertexShader: `attribute vec3 aR; uniform vec3 uAt; uniform float uClock,uHard,uOpen; varying float vA; void main(){ vec3 s=vec3(34.,13.,34.),c=aR*s; c.y-=uClock*(15.+aR.x*4.); c.x+=uClock*(2.+uHard*9.); c=mod(c-uAt+s*.5,s)-s*.5+uAt; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 w=c+r*position.x+vec3((.12+uHard*.5)*-position.y,position.y,0.);
      bool inside=c.x>-.6&&c.x<38.6&&c.z>-6.&&c.z<28.6; vA=(inside&&uOpen<.5&&c.y<5.3||w.y<0.||aR.z>uHard)?0.:.30; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(vA==0.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'uniform float uBright; varying float vA; void main(){ gl_FragColor=vec4(vec3(.62,.68,.74)*uBright,vA); }' }))
  m.frustumCulled = false; m.renderOrder = 9; m.visible = false; return m
}
