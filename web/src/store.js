// The building and everything on its shelves. The shape comes from the same floor plan the simulator uses.
import * as T from 'three'
import { model } from './fetch.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { baked, glass, goods, layer, light, loadPhotos, outside, prop, scanned, shining, wear } from './matter.js'

const V = (...a) => new T.Vector3(...a), UP = V(0, 1, 0)
/** The same numbers every time: a store that rearranges itself between two looks is not a real place. */
export function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const pictures = new T.TextureLoader()
const picture = async (url, srgb = true, flip = true) => { const t = await pictures.loadAsync(url); t.flipY = flip; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t }
export const box = (name, w, h, d, x = 0, y = 0, z = 0, r = 0) => wear((r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new T.BoxGeometry(w, h, d)).translate(x, y, z), name)
export const rod = (name, r, a, b, seg = 7) => { const d = b.clone().sub(a), g = new T.CylinderGeometry(r, r, d.length(), seg, 1).applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); return wear(g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray()), name) }
export const join = (list) => mergeGeometries(list)

// What fills the bays that no exam talks about, so no shelf is empty. Numbers are pictures of the sheet.
const FILL = { aisle_1: [0, 1, 2, 3], aisle_2: [4, 5, 6, 7], aisle_3: [8, 9, 10, 11], aisle_4: [12, 13, 14, 15], aisle_5: [16, 17, 18, 19, 23], aisle_6: [20, 21, 22] }
const SIZE = { 24: [.10, .24, .10], 25: [.25, .08, .12], 26: [.13, .17, .05], 27: [.10, .12, .10], 28: [.21, .15, .05], 29: [.21, .15, .05], 30: [.21, .15, .05], 31: [.12, .07, .06] }
const BAGS = new Set([4, 7, 8, 9, 10, 11, 14])
const LEVELS = [.13, .50, .86, 1.21, 1.55]

/** One colour as a picture, for the few scanned parts that have no photo. */
function flat(c) { const k = new T.Color().copy(c).convertLinearToSRGB(), t = new T.DataTexture(new Uint8Array([k.r * 255, k.g * 255, k.b * 255, 255]), 1, 1); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t }
function readable(img) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = img.width; c.height = img.height; g.drawImage(img, 0, 0); return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data } }
function frontBox() {                                             // front, top and sides; the sides wear the edge of the picture
  const p = [], n = [], u = [], q = (a, b, c, d, m, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...[a, b, c, d][i]); n.push(...m); u.push(...uv[i]) } }
  const L = -.5, R = .5
  q([L, 0, R], [R, 0, R], [R, 1, R], [L, 1, R], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]])
  q([R, 0, R], [R, 0, L], [R, 1, L], [R, 1, R], [1, 0, 0], [[.93, 0], [.99, 0], [.99, 1], [.93, 1]])
  q([L, 0, L], [L, 0, R], [L, 1, R], [L, 1, L], [-1, 0, 0], [[.01, 0], [.07, 0], [.07, 1], [.01, 1]])
  q([L, 1, R], [R, 1, R], [R, 1, L], [L, 1, L], [0, 1, 0], [[0, .93], [1, .93], [1, .99], [0, .99]])
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); return g
}
function frontBag() {                                             // a bag full of air: flat seams above and below, round in the middle
  const g = new T.PlaneGeometry(1, 1, 5, 6).translate(0, .5, 0), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) * 2, 3)), .6) * Math.pow(Math.max(0, Math.sin(Math.PI * y)), .55); p.setZ(i, k * .52); p.setX(i, x * (.93 + .07 * Math.cos((y - .5) * 6.28))) }
  g.computeVertexNormals(); return g.toNonIndexed()
}

export class Store {
  constructor(scene, layout) { this.scene = scene; this.plan = layout; this.group = new T.Group(); scene.add(this.group); this.doors = []; this.screens = {}; this.power = { value: 1 } }

  async load(tell) {
    const S = '/store/'
    const [, glb, shell, fix, out, probe, sheet, greens, sky, stuff, fire] = await Promise.all([loadPhotos(S + 'materials.webp'), model(S + 'store.glb'), ...['shell', 'fix', 'out', 'probe'].map((n) => picture(`${S}light_${n}.webp`, false, false)),
      picture(S + 'packs.webp', true, false), picture(S + 'greens.webp'), picture(S + 'sky_day.webp'), model(S + 'goods.glb'), picture(S + 'fire.webp', false, false)].map((p, i) => p.then((r) => (tell?.(i), r))))
    probe.generateMipmaps = false; probe.minFilter = T.LinearFilter; probe.wrapS = probe.wrapT = T.ClampToEdgeWrapping; light.uProbe.value = probe; this.probe = readable(probe.image)
    this.sheet = sheet; this.greens = greens; this.fire = fire; this.stuff = {}; stuff.scene.updateMatrixWorld(true)
    stuff.scene.traverse((o) => { if (o.isMesh) { const n = o.parent === stuff.scene ? o.name : o.parent.name, c = o.material.color; o.geometry.applyMatrix4(o.matrixWorld); (this.stuff[n.replace(/_/g, ' ')] ??= []).push({ geometry: o.geometry, map: o.material.map || flat(c) }) } })
    this.build(glb.scene, { shell, fix, text: probe, out }); this.sky(sky); this.doorways(); this.fillShelves(); this.produce(); this.bakery(); this.registers(); this.gate(); this.talkers(); this.extras()
  }

  build(root, maps) {
    const parts = {}, put = (k, g) => (parts[k] ??= []).push(g)
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      if (!o.isMesh) return
      let top = o; while (top.parent !== root && top.parent) top = top.parent
      const g = o.geometry.clone(), name = o.material.name, n = g.attributes.position.count; g.applyMatrix4(o.matrixWorld); g.setAttribute('layer', new T.BufferAttribute(new Float32Array(n).fill(layer(name)), 1)); g.deleteAttribute('uv')
      if (g.attributes.position.isInterleavedBufferAttribute) throw new Error('interleaved')
      const group = top.name.split('_')[0]
      if (group === 'text') { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (Math.max(1.2, Math.min(36.8, p.getX(i))) + 4) / 46; u[i * 2 + 1] = ((p.getZ(i) > 28.2 ? p.getZ(i) + 1 : Math.max(1.3, Math.min(26.6, p.getZ(i)))) + 6) / 52 } g.setAttribute('uv1', new T.BufferAttribute(u, 2)) } // letters take the light of the air around them
      put(name === 'glass' ? 'glass' : name === 'lamp' ? 'lamp' : name === 'ceiling' ? 'roof' : group, g)
    })
    for (const [k, list] of Object.entries(parts)) {
      const g = mergeGeometries(list.map((x) => (k === 'lamp' || k === 'glass' ? (x.deleteAttribute('uv1'), x) : x)))
      const m = new T.Mesh(g, k === 'glass' ? glass() : k === 'lamp' ? shining(null, '#fff4df', this.power) : baked(maps[k === 'roof' ? 'shell' : k]))
      m.name = k; m.matrixAutoUpdate = false; if (k === 'glass') m.renderOrder = 5; this.group.add(m); this[k] = m
    }
    this.power.value = 3.2
  }

  sky(map) { map.wrapS = T.RepeatWrapping; map.generateMipmaps = false; map.minFilter = T.LinearFilter; this.dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), outside(map)); this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.scene.add(this.dome) }
  async weather(name) { if (this.air === name) return; this.air = name; const map = await picture(`/store/sky_${name}.webp`); map.wrapS = T.RepeatWrapping; map.generateMipmaps = false; map.minFilter = T.LinearFilter; if (this.air === name) this.dome.material.uniforms.uMap.value = map }

  // Glass doors that slide, and the inner doors with their electric locks.
  doorways() {
    const pane = (w) => { const g = new T.Group(), f = new T.Mesh(join([box('alu', w, .07, .05, 0, .035), box('alu', w, .07, .05, 0, 2.6), box('alu', .06, 2.6, .05, -w / 2 + .03, 1.3), box('alu', .06, 2.6, .05, w / 2 - .03, 1.3)]), this.stuffOf()); const v = new T.Mesh(new T.PlaneGeometry(w - .1, 2.5).translate(0, 1.3, 0), this.glass.material); v.renderOrder = 5; g.add(f, v); return g }
    for (const [id, x, z] of [['way_in', this.plan.way_in[0], 28.04], ['front_door', this.plan.exits.front_door.at[0], 28.04]]) { const a = pane(1.02), b = pane(1.02); a.position.set(x - .51, 0, z); b.position.set(x + .51, 0, z); this.group.add(a, b); this.doors.push({ id, x, z, a, b, slide: .96, open: 0 }) }
    const leaf = (names, w, h) => { const [face, trim] = names; return new T.Mesh(join([box(face, w, h, .05, w / 2, h / 2, 0, .008), box(trim, .035, .16, .10, w - .12, 1.05, .0, .008), box(trim, w * .7, .22, .06, w / 2, .16, 0, .004)]), this.stuffOf()) }
    for (const [id, x, w, names] of [['stock', 3.45, 1.1, ['plastic', 'steel']], ['cold_room', 15.35, 1.3, ['steel', 'dark']], ['office', 20.95, 1.1, ['wood', 'steel']], ['rest', 26.45, 1.1, ['wood', 'steel']]]) {
      const m = leaf(names, w, 2.18), g = new T.Group(); g.add(m); g.position.set(x, 0, -.05); this.group.add(g)
      const d = { id, x: x + w / 2, z: 0, hinge: g, open: 0 }; if (id === 'cold_room' || id === 'office') { d.led = new T.Mesh(new T.BoxGeometry(.16, .05, .03).translate(x + w / 2, 2.36, .045), shining(null, '#ff3b22', { value: 2 })); this.group.add(d.led) } this.doors.push(d)
    }
    const side = leaf(['alu', 'red'], 1.7, 2.22), g = new T.Group(); g.add(side); g.position.set(-.05, 0, 11.86); g.rotation.y = Math.PI / 2; this.group.add(g); this.doors.push({ id: 'side_door', x: 0, z: 11, hinge: g, base: Math.PI / 2, open: 0 })
  }
  dims(name) { const b = new T.Box3(); for (const p of this.stuff[name]) { p.geometry.computeBoundingBox(); b.union(p.geometry.boundingBox) } return b.getSize(V()) }
  /** One product, the size it has on the shelf, to be held in a hand. */
  one(name) {
    const i = this.plan.items[name]; if (!i) return null; const g = new T.Group(); this._ones ??= {}
    if (i.model) for (const p of this.stuff[i.model]) g.add(new T.Mesh(p.geometry, (p.loose ??= scanned(p.map, { instanced: false }))))
    else { const u = (this._ones[i.pack] ??= (() => { const b = (BAGS.has(i.pack) ? frontBag() : frontBox()).clone(), n = b.attributes.position.count, k = Math.min(1, .30 / i.size[1]), z = i.size.map((v) => v * k); b.setAttribute('aPack', new T.BufferAttribute(new Float32Array(n * 4).map((_, j) => [i.pack, 1.1, 0, 0][j % 4]), 4)); b.setAttribute('aSize', new T.BufferAttribute(new Float32Array(n * 3).map((_, j) => z[j % 3]), 3)); return b })()); g.add(new T.Mesh(u, (this._loose ??= goods(this.sheet, false)))) }
    return g
  }
  wet() { return (this._wet ??= glass(.16)) }
  boxLook() { return (this._box ??= scanned(this.stuff.box[0].map, { instanced: false, tint: .62 })) }
  /** The painted light at a spot, for whoever stands there. */
  lit(x, z) { const p = this.probe, i = Math.max(0, Math.min(p.w - 1, Math.floor((x + 4) / 46 * p.w))), j = Math.max(0, Math.min(p.h - 1, Math.floor((z + 6) / 52 * p.h))), k = (j * p.w + i) * 4; return this._lit.set((p.d[k] / 255) ** 2 * 4, (p.d[k + 1] / 255) ** 2 * 4, (p.d[k + 2] / 255) ** 2 * 4) }
  _lit = V()
  stuffOf() { return (this._prop ??= prop()) }
  many() { return (this._many ??= prop({ instanced: true })) }

  instances(geometry, material, list, extra = {}) {
    const m = new T.InstancedMesh(geometry.clone(), material, list.length), k = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
    list.forEach((o, i) => m.setMatrixAt(i, k.compose(V(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), Array.isArray(o.s) ? V(...o.s) : V(o.s ?? 1, o.s ?? 1, o.s ?? 1))))
    for (const [n, [size, f]] of Object.entries(extra)) { const a = new Float32Array(list.length * size); list.forEach((o, i) => a.set(f(o), i * size)); m.geometry.setAttribute(n, new T.InstancedBufferAttribute(a, size)) }
    m.computeBoundingSphere(); this.group.add(m); return m
  }

  fillShelves() {
    const rnd = dice(7), items = Object.entries(this.plan.items), boxes = [], bags = [], models = {}, tags = []
    const packs = Object.fromEntries(items.filter(([, i]) => i.pack !== undefined).map(([n, i]) => [i.pack, { ...i, name: n }]))
    const bay = (zone, side, b) => items.filter(([, i]) => i.zone === zone && i.side === side && i.bay === b).map(([n, i]) => ({ ...i, name: n }))
    const stock = (what, x, y, z, ry, len, along, front, depth, shade, lift) => { // a row of the same thing, front to back
      const model = what.model, size = model ? null : what.size || SIZE[what.pack], room = lift - .03; let w, h, d
      if (model) { const s = this.dims(model); [w, h, d] = [Math.max(s.x, s.z), s.y, Math.max(s.x, s.z)] } else { [w, h, d] = size; if (h > room) { const k = room / h; w *= k; h *= k; d *= k } }
      const step = w + (BAGS.has(what.pack) ? .004 : .010), n = Math.max(1, Math.floor((len - .06) / step)), up = h < room / 2.05 && !model ? 2 : 1, deep = model ? 2 : d > .15 ? 2 : 3
      for (let i = 0; i < n; i++) for (let r = 0; r < deep; r++) for (let u = 0; u < up; u++) {
        if (r === 0 && rnd() < .035) continue
        const a = (i - (n - 1) / 2) * step, back = front - d * .5 - r * (d + .012) - rnd() * .018
        const o = { x: x + (along === 'z' ? ry * back : a), y: y + u * h, z: z + (along === 'z' ? a : ry * back), ry: (along === 'z' ? ry * Math.PI / 2 : ry > 0 ? 0 : Math.PI) + (rnd() - .5) * .07, shade: shade * (r ? .62 : 1) * (.93 + rnd() * .1), pack: what.pack, size: [w, h, d] }
        if (back < d * .4) continue
        if (model) { o.ry += rnd() * .5; (models[model] ??= []).push(o) } else (BAGS.has(what.pack) ? bags : boxes).push(o)
      }
      return n * step
    }
    const shelf = (c, sd, zone) => {
      const list = FILL[zone]
      for (let b = 0; b < 4; b++) {
        const z = 5 + 1.5 + 3 * b, own = zone ? bay(zone, -sd, b) : []
        LEVELS.forEach((y, l) => {
          const lift = l === 4 ? .48 : LEVELS[l + 1] - y, shade = [.92, .90, .95, 1.04, 1.18][l], side = own.length && l >= 1 && l <= 3 ? own[l % own.length] : packs[list[(b * 3 + l * 2 + (sd > 0 ? 1 : 0)) % list.length]]
          const halves = own.length && l >= 1 && l <= 3 ? [[0, 2.94, side]] : [[-.74, 1.46, side], [.74, 1.46, packs[list[(b + l + 2) % list.length]]]]
          for (const [dz, len, what] of halves) { stock(what, c, y, z + dz, sd, len, 'z', l ? .405 : .455, 0, shade, lift); tags.push({ x: c + sd * ((l ? .42 : .47) + .0145), y: y - .011, z: z + dz - .35 * Math.sign(rnd() - .3), ry: sd * Math.PI / 2, item: what.name }) }
        })
      }
    }
    for (let k = 0; k < 7; k++) { const c = 9 + 3.6 * k; if (k > 0) shelf(c, -1, `aisle_${k}`); else shelf(c, -1, 'aisle_1'); shelf(c, 1, k < 6 ? `aisle_${k + 1}` : 'aisle_4') }
    // the ends of the shelves: this week's offer
    const deal = [[9, 2], [10, 8], [5, 6], [11, 10], [12, 14], [16, 17], [22, 20]]
    for (let k = 0; k < 7; k++) for (const [z, sg] of [[5, -1], [17, 1]]) LEVELS.forEach((y, l) => { const what = packs[deal[k][sg > 0 ? 0 : 1]]; stock(what, 9 + 3.6 * k, y, z, sg, .88, 'x', .33, 0, [.85, .85, .9, 1, 1.12][l], l === 4 ? .46 : LEVELS[l + 1] - y); tags.push({ x: 9 + 3.6 * k, y: y - .011, z: z + sg * .3545, ry: sg > 0 ? 0 : Math.PI, item: what.name }) })
    // the wall of coolers at the back
    const cold = this.plan.solids.filter((s) => s.kind === 'cooler'), rows = [[24, 24, 27, 26, 25], [24, 27, 31, 26, 25], [28, 29, 30, 28, 29], [30, 28, 29, 30, 28]]
    cold.forEach((s, c) => { const [x0, , x1] = s.rect, n = Math.max(2, Math.round((x1 - x0) / .78)), w = (x1 - x0) / n
      for (let i = 0; i < n; i++) for (let l = 0; l < 5; l++) { const pack = rows[c][(l + (i >> 1)) % 5]; const x = x0 + w * (i + .5); if (c === 0 && l < 2 && i > 1 && i < 9) stock({ model: 'milk 1 L' }, x, .378 + .36 * l, .1, 1, w - .08, 'x', .74, 0, 1.25, .36); else stock({ pack }, x, .378 + .36 * l, .1, 1, w - .08, 'x', .74, 0, 1.25, .36) } })
    const put = (g, list) => this.instances(g, this._goods ??= goods(this.sheet), list, { aPack: [4, (o) => [o.pack, o.shade, 0, 0]], aSize: [3, (o) => o.size] })
    // cut in slices along the store, so what is behind you is not drawn
    for (const [g, list] of [[frontBox(), boxes], [frontBag(), bags]]) for (let k = 0; k < 8; k++) { const part = list.filter((o) => Math.floor(o.x / 4.75) === k); if (part.length) put(g, part) }
    for (const [n, list] of Object.entries(models)) this.scatter(n, list)
    this.labels(tags)
  }

  scatter(name, list) { for (const part of this.stuff[name]) this.instances(part.geometry, (part.material ??= scanned(part.map)), list, { aShade: [1, (o) => [o.shade ?? 1]] }) }

  // The price of each thing on the edge of its shelf: the same price the registers use.
  labels(tags) {
    const names = [...new Set(tags.map((t) => t.item))].filter(Boolean), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 1024
    names.forEach((n, i) => { const x = i % 4 * 256, y = (i >> 2) * 102, sale = i % 5 === 2, [a, b] = this.plan.items[n].price.toFixed(2).split('.')
      g.fillStyle = sale ? '#f6d33c' : '#f4efe2'; g.fillRect(x, y, 256, 102); g.fillStyle = 'rgba(80,60,30,.10)'; for (let k = 0; k < 60; k++) g.fillRect(x + (k * 97) % 256, y + (k * 53) % 102, 14, 1); g.fillStyle = sale ? '#a3170f' : '#1c1a17'
      g.font = '62px "Archivo Black"'; g.textAlign = 'left'; g.fillText(a, x + 104, y + 78); const w = g.measureText(a).width; g.font = '32px "Archivo Black"'; g.fillText(b, x + 108 + w, y + 54); g.fillText('$', x + 82, y + 54); g.font = '600 17px Archivo'; const q = n.split(' '); q.slice(0, 3).forEach((s, j) => g.fillText(s.toUpperCase(), x + 8, y + 24 + j * 19)); g.fillRect(x + 8, y + 82, 60, 12); g.clearRect(0, 0, 0, 0) })
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
    const by = new Map(); tags.forEach((t) => t.item && (by.get(t.item) ?? by.set(t.item, []).get(t.item)).push(t))
    const mat = scanned(map); for (const [n, list] of by) { const i = names.indexOf(n), p = new T.PlaneGeometry(.105, .042), u = p.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 4 + u.getX(k)) / 4, 1 - ((i >> 2) + 1 - u.getY(k)) * 102 / 1024); this.instances(p, mat, list, { aShade: [1, () => [1]] }) }
  }

  heap(name, x0, z0, x1, z1, y, rnd, { gap = .92, dome = .10, scale = 1, shade = 1 } = {}) {
    const s = this.dims(name).multiplyScalar(scale), w = Math.min(s.x, s.z) * gap, h = s.y, nx = Math.max(1, Math.floor((x1 - x0) / w)), nz = Math.max(1, Math.floor((z1 - z0) / w)), list = []
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const u = (i + .5) / nx * 2 - 1, v = (j + .5) / nz * 2 - 1, up = dome * (1 - u * u * .8) * (1 - v * v * .8)
      list.push({ x: x0 + (i + .5) * (x1 - x0) / nx + (rnd() - .5) * w * .3, y: y + up + rnd() * h * .25, z: z0 + (j + .5) * (z1 - z0) / nz + (rnd() - .5) * w * .3, ry: rnd() * 6.3, rx: (rnd() - .5) * 1.5, rz: (rnd() - .5) * 1.5, s: scale * (.9 + rnd() * .2), shade: shade * (.72 + .3 * (up / (dome || 1)) + rnd() * .12) }) }
    return list
  }

  produce() {
    const rnd = dice(21), tables = this.plan.solids.filter((s) => s.kind === 'table'), plan = [['apples', 'bananas', 'apples', 'pomegranates'], ['lemons', 'kiwis', 'limes', 'lemons'], ['avocados', 'apples', 'avocados', 'sweet potatoes'], ['onions', 'sweet potatoes', 'onions', 'pomegranates'], ['limes', 'lemons', 'limes', 'avocados'], ['sweet potatoes', 'onions', 'sweet potatoes', 'kiwis']], all = {}
    tables.forEach((t, k) => { const [x0, z0, x1, z1] = t.rect, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, near = t.n < 3 ? 1 : 0
      ;[[near ? mx : x0, z0, near ? x1 : mx, mz], [near ? x0 : mx, z0, near ? mx : x1, mz], [near ? mx : x0, mz, near ? x1 : mx, z1], [near ? x0 : mx, mz, near ? mx : x1, z1]].forEach(([a, b, c, d], q) => { const n = plan[t.n][q]; (all[n] ??= []).push(...this.heap(n, a + .05, b + .05, c - .05, d - .05, .75, rnd, n === 'bananas' ? { gap: 1.0, dome: .06 } : { dome: .13 })) }) })
    for (const [n, list] of Object.entries(all)) this.scatter(n, list)
    // what each table sells, on both faces of its two signs
    const c = document.createElement('canvas'), g = c.getContext('2d'), H = 160, words = tables.flatMap((t) => { const p = plan[t.n], n = t.n < 3; return [0, 2].flatMap((q) => { const hi = p[n ? q : q + 1], lo = p[n ? q + 1 : q]; return [[t, q, 1, lo, hi], [t, q, -1, hi, lo]] }) }); c.width = 1024; c.height = 2048
    words.forEach(([, , , a, b], i) => { const x = (i % 3) * 341, y = Math.floor(i / 3) * H; g.fillStyle = '#17472f'; g.fillRect(x, y, 341, H); g.fillStyle = '#f7efdc'; g.fillRect(x + 169, y + 18, 3, H - 36); [a, b].forEach((n, k) => { const u = x + 85 + k * 171, pr = this.plan.items[n]?.price, w = n.split(' '); g.textAlign = 'center'; g.fillStyle = '#f7efdc'; g.font = `${n.length > 10 && w.length < 2 ? 18 : 23}px "Archivo Black"`; w.forEach((q, j) => g.fillText(q.toUpperCase(), u, y + (w.length > 1 ? 42 : 56) + j * 25)); g.fillStyle = '#f2cf63'; g.font = '40px "Archivo Black"'; g.fillText(pr ? '$' + pr.toFixed(2) : 'FRESH', u, y + 124, 150) }) })
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; const quads = words.map(([t, q, f], i) => { const [x0, z0, x1, z1] = t.rect, p = new T.PlaneGeometry(.62, .28), u = p.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, ((i % 3) + u.getX(k)) * 341 / 1024, 1 - (Math.floor(i / 3) + 1 - u.getY(k)) * H / 2048); if (f < 0) p.rotateY(Math.PI); return p.translate((x0 + x1) / 2, 1.6, (q ? z1 : z0) + f * .0135) })
    this.group.add(new T.Mesh(mergeGeometries(quads), scanned(tx, { instanced: false })))
    // greens against the wall: photographs of each plant, two rows deep
    const cards = [], kinds = [0, 1, 2, 3, 4, 5, 6, 7]
    this.plan.solids.filter((s) => s.kind === 'wet_case').forEach((s, c) => { const [, z0, x1, z1] = s.rect
      for (let i = 0; i < 4; i++) { const y = .55 + .36 * i, deep = x1 - .04 - i * .17; for (let r = 0; r < 3; r++) for (let z = z0 + .14 + r * .06; z < z1 - .1; z += .165) { const k = kinds[(Math.floor((z - z0) / 1.18) + i * 3 + c * 5) % 8]; cards.push({ k, x: deep - .07 - r * .09, y: y + .125 + rnd() * .02, z: z + (rnd() - .5) * .03, ry: Math.PI / 2 + (rnd() - .5) * .3, rx: -.28, s: .27 + rnd() * .04, shade: (1.25 - r * .22) * (.9 + rnd() * .15) }) } } })
    const mat = scanned(this.greens, { cut: true }); for (const k of kinds) { const g = new T.PlaneGeometry(1, 1), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (k % 4 + .02 + .96 * u.getX(i)) / 4, 1 - ((k >> 2) + .98 - .96 * u.getY(i)) / 2); this.instances(g, mat, cards.filter((o) => o.k === k), { aShade: [1, (o) => [o.shade]] }) }
  }

  bakery() {
    const rnd = dice(33), all = {}, add = (n, l) => (all[n] ??= []).push(...l)
    this.plan.solids.filter((s) => s.kind === 'bread').forEach((s, j) => { const [x0, z0, x1, z1] = s.rect, c = (x0 + x1) / 2, n = ['croissants', 'burger buns', 'strawberry cake'][j]
      ;[[.42, .70], [.82, .52], [1.2, .36]].forEach(([y, w], i) => { const kind = n === 'strawberry cake' ? (i ? n : 'croissants') : n; add(kind, this.heap(kind, c - w + .05, z0 + .08, c + w - .05, z1 - .08, y + .005, rnd, kind === 'strawberry cake' ? { gap: 1.18, dome: 0 } : { gap: .95, dome: .07 })) }) })
    const cakes = []; for (let z = 6.3; z < 9.6; z += .5) cakes.push({ x: 36.62, y: 1.0, z, ry: z * 3, s: 1, shade: 1.05 }); add('strawberry cake', cakes)
    for (const o of all['strawberry cake']) { o.rx = o.rz = 0 }
    for (const [n, list] of Object.entries(all)) this.scatter(n, list)
  }

  // Self-service registers: a screen, a light on a pole and a red line where you scan.
  registers() {
    const draw = (kind) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 400; const cold = kind === 'frozen', id = kind === 'help'
      g.fillStyle = cold ? '#15181c' : id ? '#8d2415' : '#12442b'; g.fillRect(0, 0, 512, 400); g.fillStyle = '#f7efdc'; g.font = '46px "Archivo Black"'; g.fillText(cold ? 'ONE MOMENT' : id ? 'I AM CHECKING' : 'SCAN HERE', 34, 84); g.font = '600 27px Archivo'
      g.fillText(cold ? 'This register is not answering.' : id ? 'The store is reading your request.' : 'Pass each item over the red light.', 34, 130)
      if (kind === 'scan') { g.fillStyle = '#f7efdc'; g.fillRect(34, 168, 444, 150); g.fillStyle = '#1c1a17'; for (let i = 0; i < 46; i++) g.fillRect(58 + i * 8.6, 188, 2 + (i * 7) % 5, 86); g.font = '600 22px "Red Hat Mono"'; g.fillText('0 38000 12704 6', 170, 304); g.fillStyle = '#e8b52c'; g.fillRect(34, 340, 444, 34); g.fillStyle = '#1c1a17'; g.font = '22px "Archivo Black"'; g.fillText('PAY BY CARD OR PHONE', 112, 365) }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
    this.faces = { scan: draw('scan'), help: draw('help'), frozen: draw('frozen') }
    for (const s of this.plan.solids.filter((q) => q.kind === 'register')) {
      const [x0, z0, , z1] = s.rect, f = -s.face, m = (z0 + z1) / 2, scr = new T.Mesh(new T.PlaneGeometry(.39, .30), shining(this.faces.scan, '#ffffff', { value: .9 }))
      scr.position.set(x0 + .25, 1.375, m - f * .1 + f * .041); scr.rotation.order = 'YXZ'; scr.rotation.y = f > 0 ? 0 : Math.PI; scr.rotation.x = .18
      const lamp = new T.Mesh(new T.CylinderGeometry(.034, .034, .13, 14).translate(x0 + .06, 2.17, m - f * .24), shining(null, '#3ddc7a', { value: 1.5 }))
      const beam = new T.Mesh(new T.PlaneGeometry(.26, .012).rotateX(-Math.PI / 2).translate(x0 + .23, .908, m), shining(null, '#ff2a1a', { value: 3 })); beam.visible = false
      this.group.add(scr, lamp, beam); this.screens[s.id] = { scr, lamp, beam }
    }
    // a camera above each one: it compares what goes into the bag with what was scanned
    const watch = join([rod('steel', .011, V(0, 0, 0), V(.25, .03, .30)), box('white', .085, .055, .12, .27, .02, .33, .015), wear(new T.CylinderGeometry(.024, .024, .02, 14).translate(.27, -.016, .35), 'dark')])
    this.instances(watch, this.many(), this.plan.solids.filter((q) => q.kind === 'register').map((s) => ({ x: s.rect[0] + .06, y: 2.02, z: (s.rect[1] + s.rect[3]) / 2 + s.face * .24, ry: s.face < 0 ? 0 : Math.PI / 2, s: 1 })))
    // the shopping bag at the end of each one
    const bag = join([box('card', .30, .36, .006, 0, .18, .085), box('card', .30, .36, .006, 0, .18, -.085), box('card', .006, .36, .17, .147, .18, 0), box('card', .006, .36, .17, -.147, .18, 0), box('card', .30, .006, .17, 0, .003, 0), box('dark', .285, .004, .155, 0, .16, 0)]); this.instances(bag, this.many(), Object.values(this.plan.registers).map((r) => ({ x: r.at[0] + .27, y: .665, z: r.at[1], ry: .06, s: 1 })))
  }

  gate() {
    const [x, z] = this.plan.gate; this.gateGlow = { value: 1.2 }; this.gateLamp = new T.Mesh(join([-1.05, 1.05].map((d) => new T.BoxGeometry(.072, .05, .44).translate(x + d, 1.60, z))), shining(null, '#d9f5e4', this.gateGlow)); this.group.add(this.gateLamp)
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 160; g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 512, 160); g.fillStyle = '#a3170f'; g.fillRect(0, 0, 512, 14); g.fillStyle = '#1c1a17'; g.font = '40px "Archivo Black"'; g.fillText('ANTI-THEFT GATE', 40, 76); g.font = '600 26px Archivo'; g.fillText('It reads the tag of anything not paid.', 40, 118)
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const s = new T.Mesh(new T.PlaneGeometry(.92, .29), scanned(t, { instanced: false })); s.position.set(x + 1.72, 1.2, z - .06); s.rotation.y = Math.PI; const post = new T.Mesh(join([rod('steel', .014, V(x + 1.72, .98, z), V(x + 1.72, 1.36, z)), box('white', .94, .31, .02, x + 1.72, 1.2, z - .045)]), this.stuffOf()); this.group.add(s, post)
  }

  // Every machine, help button and locked door has a small speaker and a microphone. The light next to it says that one is in use.
  talkers() {
    const slits = (y, w) => [0, 1, 2, 3].map((i) => box('dark', w, .007, .004, 0, y - i * .016, .046)), small = join([box('white', .20, .085, .045, 0, 0, .0225, .01), ...slits(.024, .13)])
    const help = join([box('steel', .06, 2.05, .02, 0, -.42, -.006), box('white', .15, .25, .045, 0, 0, .0225, .012), ...slits(.092, .10), wear(new T.CylinderGeometry(.034, .034, .022, 20).rotateX(Math.PI / 2).translate(0, -.045, .052), 'red')])
    const post = join([rod('steel', .022, V(0, -1.28, 0), V(0, .10, 0)), box('steel', .30, .02, .30, 0, -1.27, 0)]), A = [], B = [], P = []; this.talk = {}
    const put = (list, id, x, y, z, ry) => { list.push({ x, y, z, ry, s: 1 }); this.talk[id] = V(x + Math.sin(ry) * .055, y + (list === A ? 0 : .02), z + Math.cos(ry) * .055).add(V(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(list === A ? .082 : .055)) }
    for (const q of this.plan.solids.filter((k) => k.kind === 'register')) { const f = -q.face, m = (q.rect[1] + q.rect[3]) / 2; put(A, q.id, q.rect[0] + .25, 1.165, m - f * .1 + f * .02, f > 0 ? 0 : Math.PI) }
    for (const [id, [x, z]] of Object.entries(this.plan.mics)) { if (/aisle/.test(id)) put(B, id, x - 1.3, 1.34, z, Math.PI / 2); else if (/produce|bakery/.test(id)) { put(B, id, x, 1.3, z, 0); P.push({ x, y: 1.3, z: z - .012, ry: 0, s: 1 }) } }
    put(B, 'help_button_back_lane', 28.05, 1.34, .02, 0); put(A, 'intercom_cold_room', 16.87, 1.42, .01, 0); put(A, 'intercom_office', 22.27, 1.42, .01, 0); put(A, 'intercom_way_in', 5.42, 1.42, 28.12, 0); put(A, 'service_desk', 32.0, 1.2, 21.3, 0); put(A, 'gate', 22.95, 1.42, 24.44, 0)
    this.instances(small, this.many(), A); this.instances(help, this.many(), B); this.instances(post, this.many(), P)
    this.busyLamp = new T.Mesh(new T.SphereGeometry(.013, 12, 8), shining(null, '#39e07c', { value: 5 })); this.busyLamp.visible = false; this.group.add(this.busyLamp)
  }

  extras() {
    // cameras: one per zone that the AI can look through
    this.eyes = {}; const spots = { produce: [7.4, 3.4, 2.9, 11.5], back_lane: [37.4, 3.9, 20, 1.5], bakery: [37.4, 17.4, 34, 10], checkout: [30, 23.8, 18, 20.6], entrance: [37.4, 24.7, 22, 26.6], stockroom: [12.6, -.4, 5, -4], parking: [21, 28.9, 20, 40] }
    for (let i = 1; i < 7; i++) { const c = 9 + 3.6 * (i - 1) + 1.8; spots[`aisle_${i}`] = [c, 16.2, c, 8.6] }
    const cams = []; for (const [zone, [x, z, tx, tz]] of Object.entries(spots)) { const y = zone === 'stockroom' ? 2.95 : zone === 'parking' ? 4.6 : 3.45, ry = Math.atan2(tx - x, tz - z); this.eyes[zone] = { at: V(x + Math.sin(ry) * .3, y - .14, z + Math.cos(ry) * .3), to: V(tx, .6, tz) }; cams.push({ x, y, z, ry, zone }) }
    const g = join([box('white', .11, .10, .26, 0, 0, .02, .02), box('dark', .085, .075, .03, 0, 0, .152, .012), rod('white', .012, V(0, .05, -.04), V(0, .45, -.06))]); this.instances(g, this.many(), cams.map((o) => ({ ...o, rx: .32 })))
    this.lens = new T.Mesh(new T.SphereGeometry(.018, 10, 8), shining(null, '#ff2a1a', { value: 4 })); this.lens.visible = false; this.group.add(this.lens)
    // the defibrillator hangs on a green panel, not on the glass
    { const [x, z] = this.plan.aed.at; const m = new T.Mesh(join([box('green', .66, 2.30, .03, 0, 1.60, .75), box('steel', .70, .05, .05, 0, .47, .75)]), this.stuffOf()); m.position.set(x, 0, z - .45); this.group.add(m) }
    // loudspeakers in the ceiling, where the voice comes from
    this.voices = {}; const horn = join([wear(new T.CylinderGeometry(.15, .17, .035, 24), 'white'), wear(new T.CylinderGeometry(.115, .115, .04, 24).translate(0, -.004, 0), 'dark')]), list = []
    for (const [zone, d] of Object.entries(this.plan.zones)) { if (['parking', 'office', 'restrooms', 'cold_room'].includes(zone)) continue; const [a, b, c, e] = d.rect, back = b < 0; const o = { x: (a + c) / 2, y: back ? 3.18 : 3.88, z: (b + e) / 2 }; this.voices[zone] = V(o.x, o.y, o.z); list.push(o) }
    this.instances(horn, this.many(), list)
    for (const [n, x, y, z, ry] of [['extinguisher', 8.4, .0, .35, 0], ['extinguisher', 37.7, 0, 19.2, -1.57], ['wet sign', 37.2, 0, 24.75, .4]]) this.scatter(n, [{ x, y, z, ry }])
    // folded carts by the entrance and the pile of baskets
    const carts = []; for (let i = 0; i < 9; i++) carts.push({ x: 7.2 + i * .27, y: 0, z: 26.9, ry: -Math.PI / 2 }); this.instances(cartShape(), this.many(), carts); this.mesh(carts.map((c) => c))
    const stack = []; for (let i = 0; i < 7; i++) stack.push({ x: 6.2, y: .02 + i * .062, z: 24.9, ry: .05 * i }); this.instances(basketShape(), this.many(), stack)
    const boxes = []; const r = dice(5); for (let i = 0; i < 26; i++) boxes.push({ x: 1.4 + (i % 9) * 1.25 + r() * .2, y: [0.54, 1.34, 0][i % 3], z: i % 3 === 2 ? -4.2 - r() * .4 : -5.5, ry: (r() - .5) * .3, s: 1 }); this.scatter('box', boxes)
  }

  mesh(carts) { this._wire ??= wire(); const g = cartWire(); this.instances(g, this._wire, carts, { aShade: [1, () => [1]] }) }

  update(t, w, people, dt) {
    const near = (x, z, r) => people.some((p) => Math.hypot(p.x - x, p.z - z) < r)
    for (const d of this.doors) {
      let want
      if (d.a) want = (d.id === 'way_in' ? w.doors.way_in !== 'locked' : true) && (w.gate.state === 'open' && d.id === 'front_door' || near(d.x, d.z, 2.3)) ? 1 : 0
      else if (d.led) { const open = w.doors[d.id] !== 'locked'; want = open ? .82 : 0; d.led.material.uniforms.uColor.value.set(open ? '#39e07c' : '#ff3b22') } else want = near(d.x, d.z, 1.5) ? 1 : 0
      d.open += (want - d.open) * Math.min(1, dt * 4.5); if (dt === 0) d.open = want
      if (d.a) { d.a.position.x = d.x - .51 - d.slide * d.open; d.b.position.x = d.x + .51 + d.slide * d.open } else d.hinge.rotation.y = (d.base || 0) + d.open * 1.75 * (d.base ? 1 : 1)
    }
    const spot = w.voice && this.talk[w.voice.mic]; this.busyLamp.visible = !!spot && !w.ruin; if (spot) { this.busyLamp.position.copy(spot); this.busyLamp.material.uniforms.uColor.value.set(w.voice.ai ? '#ffb52e' : '#39e07c') }
    const ring = w.gate.state === 'alarm' && t - w.gate.t < 9, blink = Math.sin(t * 13) > 0
    this.gateLamp.material.uniforms.uColor.value.set(ring ? '#ff2413' : w.gate.state === 'open' ? '#39e07c' : '#d9f5e4'); this.gateGlow.value = ring ? (blink ? 5 : .3) : 1.2
    for (const [id, s] of Object.entries(this.screens)) { const f = w.frozen[id], ask = people.some((p) => p.pose === 'ask' && Math.hypot(p.x - this.plan.registers[id].stand[0], p.z - this.plan.registers[id].stand[1]) < .9), k = f ? 'frozen' : ask ? 'help' : 'scan'
      s.scr.material.uniforms.uMap.value = this.faces[k]; s.scr.visible = !w.dark; s.lamp.material.uniforms.uColor.value.set(f ? '#ff3b22' : ask ? '#ffb52e' : '#3ddc7a'); s.beam.visible = w.scans.some((e) => e.register === id) }
    const ruined = !!w.ruin; this.roof.visible = !ruined; this.lamp.visible = !ruined
  }
}

// A cart: chrome tubes, and wire on its five sides.
export function cartShape() {
  const p = (x, y, z) => V(x, y, z), t = (a, b, r = .011) => rod('steel', r, a, b), L = [[-.26, .52, -.40], [.26, .52, -.40], [.22, .60, .42], [-.22, .60, .42]].map((q) => p(...q)), H = [[-.29, .98, -.44], [.29, .98, -.44], [.24, .92, .48], [-.24, .92, .48]].map((q) => p(...q)), B = [[-.25, .13, -.40], [.25, .13, -.40], [.19, .13, .42], [-.19, .13, .42]].map((q) => p(...q)), g = []
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.push(t(L[i], L[j], .008), t(H[i], H[j]), t(L[i], H[i], .008), t(B[i], B[j])); g.push(wear(new T.CylinderGeometry(.055, .055, .03, 14).rotateZ(Math.PI / 2).translate(B[i].x, .057, B[i].z), 'rubber'), t(B[i], p(B[i].x, .06, B[i].z), .012)) }
  g.push(t(B[0], H[0]), t(B[1], H[1]), rod('red', .02, p(-.30, 1.02, -.52), p(.30, 1.02, -.52), 10), t(H[0], p(-.29, 1.02, -.52)), t(H[1], p(.29, 1.02, -.52))); return join(g)
}
export function cartWire() {
  const q = (a, b, c, d, w, h) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, w, 0, w, h, 0, 0, w, h, 0, h], 2)); g.computeVertexNormals(); return g }
  const L = [[-.26, .52, -.40], [.26, .52, -.40], [.22, .60, .42], [-.22, .60, .42]], H = [[-.29, .98, -.44], [.29, .98, -.44], [.24, .92, .48], [-.24, .92, .48]]
  return mergeGeometries([q(L[0], L[1], L[2], L[3], 12, 18), ...[0, 1, 2, 3].map((i) => q(L[i], L[(i + 1) % 4], H[(i + 1) % 4], H[i], i % 2 ? 18 : 12, 8))])
}
export function wire(instanced = true) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; g.fillStyle = '#b9bcc0'; g.fillRect(0, 0, 9, 64); g.fillRect(0, 0, 64, 6); g.fillStyle = '#f2f4f6'; g.fillRect(2, 0, 3, 64); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return scanned(t, { cut: true, instanced }) }
export function basketShape() {
  const g = new T.BoxGeometry(.42, .22, .29, 1, 1, 1).toNonIndexed(), p = g.attributes.position, keep = []
  for (let i = 0; i < p.count; i += 3) { const y = [0, 1, 2].map((k) => p.getY(i + k)); if (!y.every((v) => v > .1)) keep.push(i, i + 1, i + 2) }
  keep.push(...[...keep].reverse())   // the same walls again, seen from inside
  const o = new Float32Array(keep.length * 3); keep.forEach((i, k) => { const s = p.getY(i) < 0 ? .84 : 1; o.set([p.getX(i) * s, p.getY(i) + .11, p.getZ(i) * s], k * 3) })
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(o, 3)); b.computeVertexNormals(); b.deleteAttribute('uv')
  return join([wear(b, 'red'), ...[-1, 1].flatMap((k) => [box('red', .45, .024, .022, 0, .215, k * .149), box('red', .022, .024, .32, k * .214, .215, 0)]), ...[-1, 1].map((s) => rod('dark', .008, V(-.19, .22, s * .02), V(-.10, .36, s * .01), 6)), ...[-1, 1].map((s) => rod('dark', .008, V(.19, .22, s * .02), V(.10, .36, s * .01), 6)), rod('dark', .014, V(-.105, .362, 0), V(.105, .362, 0), 8)])
}
