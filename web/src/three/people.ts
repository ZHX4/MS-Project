import * as THREE from 'three'
import type { Building } from '../sim/building'
import { DOORWAY, SPOT, type Day, type Faculty } from '../sim/types'
import type { FloorView } from './building'
import { at, deskChair, DESKS, Garden, GARDEN, inside as insideOf, levelY, LIBRARY, lift, ORIGIN, path, queue, SEATS, stageOf, type Cell, type Layout, type P2, type P4, type Seat } from './layout'
import { CAST, dress, figures, KNEEL, SIT, STAND } from './figure'
import { dice, prop, type Piece } from './mesher'

/** A way with its length up to each point and the direction to the right in each corner. */
type Way = { p: P4[]; n: P2[]; s: Float64Array; length: number }
/** Posture: 0 walks, 1 stands, 2 sits, 3 kneels. */
export type Pose = { x: number; y: number; z: number; turn: number; posture: number; phase: number; spot: number; to: number; level: number; shown: boolean }
const blank = (): Pose => ({ x: 0, y: 0, z: 0, turn: 0, posture: 0, phase: 0, spot: 0, to: 0, level: 0, shown: false })
const BRISK = 105, PACE = 76, A = [0, 0, 0], B_ = [0, 0, 0], C_ = [0, 0, 0]                                  // metres per minute inside a room
function track(q: P4[]): Way {
  const p = q.filter((v, i) => !i || Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1], v[2] - q[i - 1][2]) > .02); if (p.length < 2) p.push([p[0][0], p[0][1], p[0][2] - .02, 0])
  const s = new Float64Array(p.length), d: P2[] = []; for (let i = 1; i < p.length; i++) { const x = p[i][0] - p[i - 1][0], z = p[i][2] - p[i - 1][2], l = Math.hypot(x, z) || 1; d.push([-z / l, x / l]); s[i] = s[i - 1] + Math.hypot(x, z, p[i][1] - p[i - 1][1]) }
  const n = p.map((_, i): P2 => { const a = d[Math.max(0, i - 1)], b = d[Math.min(d.length - 1, i)], x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); if (l < .5) return a; const k = Math.min(1.5, 2 / l); return [x / l * k, z / l * k] })
  return { p, n, s, length: s[s.length - 1] }
}
/** Metres to the right of the centre line for somebody with the habit u (0..1) where `h` metres are free. */
const lane = (h: number, u: number) => h < .45 ? h * .5 : .225 + u * (h - .45)
function spotOn(w: Way, s: number, u: number, back: boolean, o: number[]) {
  let a = 0, b = w.p.length - 1; while (b - a > 1) { const m = (a + b) >> 1; w.s[m] <= s ? a = m : b = m } const k = Math.min(1, Math.max(0, (s - w.s[a]) / Math.max(w.s[b] - w.s[a], 1e-6))), p = w.p[a], q = w.p[b], g = back ? -1 : 1, la = lane(p[3], u) * g, lb = lane(q[3], u) * g, na = w.n[a], nb = w.n[b]
  o[0] = p[0] + na[0] * la + (q[0] + nb[0] * lb - p[0] - na[0] * la) * k; o[1] = p[1] + (q[1] - p[1]) * k; o[2] = p[2] + na[1] * la + (q[2] + nb[1] * lb - p[2] - na[1] * la) * k; return o
}
/** Keeps people who walk close to each other apart: a small step aside, computed anew for every picture. */
class Near {
  private head = new Int32Array(1 << 14); private x = new Float32Array(7000); private z = new Float32Array(7000); private next = new Int32Array(7000); private level = new Int8Array(7000); private g = new Int8Array(7000); private k = new Int32Array(7000); private sh = new Int32Array(7000); private n = 0
  private cell(x: number, z: number) { return ((Math.floor(x * 2) * 73856093) ^ (Math.floor(z * 2) * 19349663)) & 16383 }
  clear() { this.head.fill(-1); this.n = 0 }
  add(x: number, z: number, level: number, g: number, k: number, sh: number) { const i = this.n; if (i >= 7000) return; this.n++; const c = this.cell(x, z); this.x[i] = x; this.z[i] = z; this.level[i] = level; this.g[i] = g; this.k[i] = k; this.sh[i] = sh; this.next[i] = this.head[c]; this.head[c] = i }
  push(move: (g: number, k: number, shadow: number, dx: number, dz: number) => void) {
    const D = .46; for (let i = 0; i < this.n; i++) { if (this.g[i] < 0) continue; let dx = 0, dz = 0
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let j = this.head[this.cell(this.x[i] + a * .5, this.z[i] + b * .5)]; j >= 0; j = this.next[j]) { if (j === i || this.level[j] !== this.level[i]) continue; const x = this.x[i] - this.x[j], z = this.z[i] - this.z[j], d = Math.hypot(x, z); if (d < D && d > 1e-4) { const f = (D - d) / d * (this.g[j] < 0 ? .7 : .5); dx += x * f; dz += z * f } }
      const l = Math.hypot(dx, dz); if (l > 0) { const f = Math.min(1, .24 / l); move(this.g[i], this.k[i], this.sh[i], dx * f, dz * f) } }
  }
}
const HIP = .86
/** A person with 50 triangles, for the distance. */
function small(woman: boolean) {
  const limb: number[] = [], pieces: Piece[] = [], add = (l: number, q: Piece) => { pieces.push(q); for (let j = 0; j < 24; j++) limb.push(l) }, top = '#ff0000', low = '#00ff00', scarf = '#0000ff'
  if (woman) add(5, { box: [.42, .82, .36], at: [0, .5, 0], color: low }); else for (const s of [-1, 1]) add(s < 0 ? 1 : 2, { box: [.14, .84, .15], at: [s * .09, .44, 0], color: low })
  add(0, { box: [.46, .56, .24], at: [0, 1.14, 0], color: top }); add(0, { box: [.2, .24, .2], at: [0, 1.58, .01], color: woman ? scarf : '#1d1714' }); add(0, { box: [.15, .17, .05], at: [0, 1.57, -.1], color: '#c89a78' })
  const g = prop(pieces); g.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 1)); return g
}
/** Moves the limbs of the distant people in the vertex shader. */
function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float limb; attribute vec4 act; attribute vec3 cTop; attribute vec3 cLow; attribute vec3 cHead;
      void pose(inout vec3 p, inout vec3 n) {
        float walk = step(act.x, .5), sit = step(1.5, act.x), swing = sin(act.y * 6.2832) * walk;
        if (limb > .5 && limb < 2.5) { float a = (limb < 1.5 ? swing : -swing) * act.w, y = ${HIP.toFixed(2)} - p.y, c = cos(a), s = sin(a), z = p.z; if (y > .42 && walk > .5) { z += max(0., -a) * (y - .42) * .9; }
          if (sit > .5) { float t = max(y, 0.); p.z = z - min(t, .42) + (t > .42 ? 0. : p.z * .0); p.y = ${HIP.toFixed(2)} - max(t - .42, 0.) + (t < .42 ? z : 0.); }
          else { p.y = ${HIP.toFixed(2)} - (y * c - z * s); p.z = z * c + y * s * -1.; } }
        else if (limb > 2.5 && limb < 4.5) { float a = (limb < 3.5 ? -swing : swing) * .5 - sit * .75, y = 1.38 - p.y, c = cos(a), s = sin(a), z = p.z; p.y = 1.38 - (y * c - z * s); p.z = z * c - y * s * -1. * (sit > .5 ? 1. : -1.) * (sit > .5 ? 1. : 1.); }
        else if (limb > 4.5) { float y = ${HIP.toFixed(2)} - p.y; if (sit > .5) { p.z -= smoothstep(0., .4, y) * .3; p.y = max(p.y, .12) ; p.y = mix(p.y, ${HIP.toFixed(2)} - y * .72, .7); } else p.z += swing * y * .16 * sign(p.x); }
        if (limb > .5 && limb < 2.5) p.z += sit * step(act.w, .3) * .14;
        p.y -= sit * (act.x > 2.5 ? .62 : ${(HIP - .47).toFixed(2)});
        if (act.x > 2.5) p.y = max(p.y, .02);
        p *= act.z;
      }`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 posed = position; pose(posed, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = posed;')
      .replace('#include <color_vertex>', `vColor.rgb = color.g + color.b < .0001 ? cTop * color.r : color.r + color.b < .0001 ? cLow * color.g : color.r + color.g < .0001 ? cHead * color.b : color.rgb;`)
  }
  return m
}
const TOPS = ['#2f4a6d', '#8a3c3c', '#d8d3c8', '#3c3f45', '#6d7f5a', '#b08a4a', '#54687f', '#a7a7a5', '#7a5570', '#20242b'], GOWNS = ['#1f2227', '#3b3440', '#6c5a4c', '#8c7a68', '#39485a', '#a89a88', '#5b3a42', '#4c5a48', '#232a3a', '#b7a594'], SCARVES = ['#e6ddd0', '#c6a98d', '#8d6f63', '#d9c3c0', '#6b7a8c', '#2a2b30', '#b9a7b8', '#efe9df'], TROUSERS = ['#2a3344', '#3a4456', '#24262a', '#6b6252', '#4c5563'], BAGS = ['#1c1e22', '#33415a', '#5a2f2c', '#4a4a44', '#2d3b30']

export class People {
  group = new THREE.Group(); visible = 0; total = 0; indoors = 0
  private meshes: THREE.InstancedMesh[]; private act: THREE.InstancedBufferAttribute[]; private colors: THREE.InstancedBufferAttribute[][]; private shadow: THREE.InstancedMesh; private look: Uint8Array[] = []; private who: Int32Array[]
  private ways = new Map<number, Way>(); private inner = new Map<string | Seat, Way>(); private garden = new Garden(); private at = new Uint32Array(0); private side = new Float32Array(0)
  // the day as it is drawn: beginning and end of each stretch, minutes to reach and to leave the place, and the place
  private T0 = new Float32Array(0); private T1 = new Float32Array(0); private go = new Float32Array(0); private back = new Float32Array(0); private place: (Seat | undefined)[] = []; private spotNo = new Int32Array(0); private line: { t0: number; t1: number }[] = []; private lineNo = new Int32Array(0)
  day?: Day; private tmp: Pose = blank(); private near = new Near(); private taught = new Int16Array(0)
  constructor(private layout: Layout, private building: Building, _f: Faculty, private limit: number) {
    this.taught = new Int16Array(layout.cells.length); const far = material(), C = CAST.people
    const add = (q: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(q, m, n); o.frustumCulled = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o }
    // for each person of the cast near, middle and distant, then the small figures of a woman and a man
    this.meshes = [...C.flatMap(p => { const m = dress(p, limit > 100); return figures(p).map((q, i) => add(q, m[i], Math.min(limit, [120, 500, 1400][i]))) }), add(small(true), far, limit), add(small(false), far, limit)]; this.who = this.meshes.map(o => new Int32Array(o.instanceMatrix.count))
    const attr = (o: THREE.InstancedMesh, n: string, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * k), k); a.setUsage(THREE.DynamicDrawUsage); o.geometry.setAttribute(n, a); return a }
    this.act = this.meshes.map(o => attr(o, 'act', 4)); this.colors = this.meshes.map((o, i) => (i < C.length * 3 ? ['cTop', 'cLow', 'cHead', 'cBag', 'look'] : ['cTop', 'cLow', 'cHead']).map(n => attr(o, n, n === 'look' ? 2 : 3)))
    this.shadow = new THREE.InstancedMesh(new THREE.CircleGeometry(.36, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#141414', transparent: true, opacity: .26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), limit); this.shadow.frustumCulled = false; this.shadow.count = 0
    this.group.add(...this.meshes, this.shadow)
  }

  /** Gives everybody a place for each stay, and turns the stretches of the simulator into continuous walks from place to place.
   *  The simulator counts the way between doors; the way inside a room is taken from the stay, a few seconds at each end. */
  load(day: Day) {
    this.day = day; const n = day.t0.length, L = this.layout, r = dice(5); this.ways.clear(); this.at = day.start.slice(0, day.students); this.side = new Float32Array(day.students); this.T0 = new Float32Array(n); this.T1 = new Float32Array(n); this.go = new Float32Array(n); this.back = new Float32Array(n); this.place = new Array(n); this.spotNo = new Int32Array(n).fill(-1); this.lineNo = new Int32Array(n).fill(-1); this.line = []
    this.look = [new Uint8Array(day.students), new Uint8Array(day.students), new Uint8Array(day.students)]; for (let i = 0; i < day.students; i++) { this.side[i] = r(); for (const l of this.look) l[i] = Math.floor(r() * 40) }
    // a visit is a stay, or several in a row at the same spot
    const visits: { k: number; e: number; spot: number; t0: number; t1: number; before: number }[] = [], first = new Uint8Array(n), last = new Uint8Array(n)
    for (let i = 0; i < day.students; i++) for (let k = day.start[i], was = -1; k < day.start[i + 1]; k++) { if (day.b[k] >= 0) { was = -1; continue } let e = k; while (e + 1 < day.start[i + 1] && day.b[e + 1] < 0 && day.a[e + 1] === day.a[k]) e++; first[k] = last[e] = 1; visits.push({ k, e, spot: day.a[k], t0: day.t0[k], t1: day.t1[e], before: was }); was = visits.length - 1; k = e }
    const order = visits.map((_, i) => i).sort((a, b) => visits[a].t0 - visits[b].t0), taken = new Map<Seat, number>(), free = new Map<number, { until: number; no: number }[]>(), next = new Map<number, number>()
    const wait = (c: Cell, v: typeof visits[0]) => { const l = L.waitAt(c), old = v.before >= 0 ? this.place[visits[v.before].k] : undefined; let s = old && l.includes(old) ? old : undefined; const h = c.hall[c.hall.length - 1], reach = (v.t1 - v.t0) * PACE * .36, D = (q: Seat) => Math.hypot(q.at[0] - h[0], q.at[2] - h[1])
      if (!s) for (const q of l) { if (D(q) > Math.max(6, reach)) break; if ((taken.get(q) ?? -1) <= v.t0) { s = q; break } }
      // no free place within reach: join the crowd in front of the door
      if (!s) { const q = l[Math.floor(r() * Math.min(l.length, 16))]; return { ...q, at: [q.at[0] + (r() - .5) * .3, q.at[1], q.at[2] + (r() - .5) * .3] as Seat['at'], posture: 1 as const } }
      taken.set(s, v.t1 + .7); return s }
    for (const i of order) {
      const v = visits[i], c = L.cellOf(v.spot); let s: Seat | undefined, no = -1
      if (v.spot === SPOT.kiosk) { this.lineNo.fill(this.line.length, v.k, v.e + 1); this.line.push({ t0: v.t0, t1: v.t1 }); continue }
      if (v.spot !== SPOT.garden && !c) continue
      if (v.spot >= DOORWAY && v.spot < SPOT.street) s = wait(c!, v)
      else {
        const list = free.get(v.spot) ?? []; free.set(v.spot, list); const k = list.findIndex(x => x.until <= v.t0 + .01), all = c ? c.seats : this.garden.spots; if (k >= 0) { no = list[k].no; list[k].until = v.t1 } else { no = next.get(v.spot) ?? 0; next.set(v.spot, no + 1); list.push({ until: v.t1, no }) }
        s = all[no]; if (!s) { s = wait(c ?? L.byLabel.get('A2')!, v); no = -1 }
      }
      for (let k = v.k; k <= v.e; k++) { this.place[k] = s; this.spotNo[k] = no }
    }
    // one after the other through the doors: who sits far from the door enters first and leaves last
    const come = new Map<string, number[]>(), leave = new Map<string, number[]>(), shift = new Float32Array(n), put = (m: Map<string, number[]>, id: string, k: number) => { const l = m.get(id); l ? l.push(k) : m.set(id, [k]) }, far = (k: number) => this.place[k]?.length ?? 0
    for (const v of visits) { const c = L.cellOf(v.spot); if (!c || v.spot >= DOORWAY && v.spot < SPOT.street) continue; if (v.before >= 0 && visits[v.before].e === v.k - 1) put(come, `${v.spot} ${Math.round(v.t0 * 3)}`, v.k); put(leave, `${v.spot} ${Math.round(v.t1 * 3)}`, v.e) }
    const pace = (k: number, m: number) => Math.min(L.cellOf(day.a[k])!.kind === 'amphi' ? .007 : .014, 2.2 / m)
    for (const l of come.values()) { l.sort((a, b) => far(b) - far(a)); l.forEach((k, i) => { shift[k - 1] = i * pace(k, l.length) }) }
    for (const l of leave.values()) { l.sort((a, b) => far(a) - far(b)); l.forEach((k, i) => { shift[k] = (i - l.length * .6) * pace(k, l.length) }) }
    for (let i = 0; i < day.students; i++) {
      let now = day.t0[day.start[i]]; for (let k = day.start[i]; k < day.start[i + 1]; k++) {
        this.T0[k] = now
        if (day.b[k] >= 0) now += Math.max(day.t1[k] - day.t0[k], this.way(day.a[k], day.b[k], this.byGate(k, i)).length / BRISK)         // the drawn way can be longer than the simulated one: the time is taken from the next stay
        else {
          const m = day.b[k] < 0 && (this.place[k] || this.lineNo[k] >= 0) ? this.inside(k, i) : 0; let a = first[k] ? m / PACE : 0, b = last[k] ? (day.a[k] === SPOT.garden ? this.inside(k, i, true) : m) / PACE : 0; now = Math.max(now + .02 + (a + b) * .56, day.t1[k] + shift[k]); const room = (now - this.T0[k]) * .94; if (a + b > room) { a *= room / (a + b); b = room - a } this.go[k] = a; this.back[k] = Math.min(b, room)
        }
        this.T1[k] = now
      }
    }
  }
  /** Metres between the front of the door and the place. */
  private inside(k: number, i: number, out = false) { const w = this.door(k, i, out); return w ? w.length : this.lineNo[k] >= 0 ? 14 : 0 }
  private gate(spot: number) { const l = this.building.route(this.layout.placeOf(spot), ['garden', 0]).legs; return l[l.length - 1].from[0] }
  /** The way into or out of the place of stretch k.  Where the simulator goes from one place to the next without time for the way, the way is drawn as part of the entry. */
  private door(k: number, i: number, out: boolean): Way | undefined {
    const d = this.day!, w = this.step(k, i, out), a = k > d.start[i] && d.b[k - 1] < 0 ? d.a[k - 1] : -1, b = d.a[k]; if (!w || out || a < 0 || a === b || a >= SPOT.street && a < SPOT.library || this.layout.cellOf(a) === this.layout.cellOf(b)) return w
    const id = `${a}>${b} ${w.p[w.p.length - 1]}`; let q = this.inner.get(id); if (!q) this.inner.set(id, q = track([...path(this.layout, this.building, a, b), ...w.p.slice(1)])); return q
  }
  private step(k: number, i: number, out: boolean): Way | undefined {
    const d = this.day!, s = this.place[k]; if (!s) return
    if (d.a[k] === SPOT.garden && this.spotNo[k] >= 0) { const q = out ? (k + 1 < d.start[i + 1] && d.b[k + 1] >= 0 ? d.b[k + 1] : SPOT.kiosk) : k > d.start[i] ? d.a[k - 1] : SPOT.kiosk, g = q === SPOT.garden ? 'a' : this.gate(q), id = g + this.spotNo[k]; let w = this.inner.get(id); if (!w) this.inner.set(id, w = track(this.garden.way(g, this.spotNo[k]))); return w }
    const c = this.layout.cellOf(d.a[k]) ?? this.layout.byLabel.get('A2')!, h = c.hall[c.hall.length - 1], y = levelY(c.floor), id = s.way.length ? s : `${c.label} ${s.at}`; let w = this.inner.get(id)
    if (!w) { const front: P4 = [h[0], y, h[1], .5]; const q = s.way.length ? [] : this.layout.around([h[0], h[1]], [s.at[0], s.at[2]], c.floor); this.inner.set(id, w = track(s.way.length ? [front, ...s.way] : [front, ...q.slice(1, -1).map((v): P4 => [v[0], y, v[1], .5]), [...s.at, 0]])) } return w
  }
  private way(a: number, b: number, gate = false): Way { const id = (a * 1000 + b) * 2 + +gate; let w = this.ways.get(id); if (!w) this.ways.set(id, w = track(path(this.layout, this.building, a, b, gate))); return w }
  /** Whoever comes to the agronomy building from outside, or goes home from it, uses the green gate and not our stairs. */
  private byGate(k: number, i: number) { const d = this.day!; return d.a[k] === SPOT.street ? k === d.start[i] || d.a[k - 1] === SPOT.away && d.b[k - 1] < 0 : d.b[k] === SPOT.street && (k + 1 >= d.start[i + 1] || d.a[k + 1] === SPOT.away) }

  /** Place in the queue of the kiosk: moves up when somebody in front has been served. */
  private queued(no: number, t: number, o: Pose) {
    const me = this.line[no]; let n = 0; for (let i = no - 1; i >= 0 && i > no - 400; i--) { const q = this.line[i]; if (q.t1 > t - .12) n += Math.min(1, 1 - (t - q.t1) / .12) } void me
    const i = Math.floor(n), [p, turn] = queue(i), [q] = queue(i + 1), u = n - i, jump = Math.hypot(q[0] - p[0], q[1] - p[1]) > 6 ? 0 : u; o.x = p[0] + (q[0] - p[0]) * jump; o.z = p[1] + (q[1] - p[1]) * jump; o.y = 0; o.turn = turn; o.posture = u > .02 && u < .98 ? 0 : 1
  }
  private stay(k: number, i: number, t: number, o: Pose) {
    const d = this.day!, no = this.lineNo[k], s = this.place[k], a = t - this.T0[k], b = this.T1[k] - t; o.spot = d.a[k]; o.to = -1; o.phase = this.side[i]; o.shown = true
    if (no >= 0) {
      this.queued(no, t, o); const g = this.go[k], e = this.back[k]; if (a >= g && b >= e) return
      const x = o.x, z = o.z, turn = o.turn, w = track([[157, 0, 97, 1.7], [164.4, 0, 97.4, .7], [Math.min(x, 166.4), 0, z, .1], [x, 0, z, 0]]); a < g ? this.along(w, a / g * w.length, i, o, false, turn) : this.along(w, b / e * w.length, i, o, true); return
    }
    if (!s) { o.shown = false; return }
    const c = this.layout.cellOf(d.a[k]); o.x = s.at[0]; o.y = s.at[1] || lift(s.at[0], s.at[2]); o.z = s.at[2]; o.turn = s.turn; o.posture = s.posture; o.level = c && Math.abs(o.y - levelY(c.floor)) < 6 ? (this.spotNo[k] >= 0 || d.a[k] >= DOORWAY ? c.floor : Math.round(o.y / 4)) : 0
    const level = o.level; if (a < this.go[k]) { const w = this.door(k, i, false)!; this.along(w, a / this.go[k] * w.length, i, o, false, s.turn); o.level = level } else if (b < this.back[k]) { const w = this.door(k, i, true)!; this.along(w, b / this.back[k] * w.length, i, o, true); o.level = level }
    else if (o.posture === 3 && Math.sin(t * 2.1 + (Math.floor(s.at[0] * .3) % 3)) > .1) o.posture = 1                                       // standing and kneeling in turn
  }
  /** Puts somebody at s metres on a way, on the right of its centre line; `back` walks it from the end. */
  private along(w: Way, s: number, i: number, o: Pose, back = false, end?: number) {
    const u = this.side[i], p = spotOn(w, s, u, back, A), f = spotOn(w, Math.min(w.length, s + .3), u, back, B_), g = spotOn(w, Math.max(0, s - .3), u, back, C_); let dx = f[0] - g[0], dz = f[2] - g[2]; if (back) { dx = -dx; dz = -dz }
    o.x = p[0]; o.y = p[1]; o.z = p[2]; o.posture = 0; o.phase = (s / 1.42 + u * 7) % 1; if (dx * dx + dz * dz > 1e-6) o.turn = Math.atan2(-dx, -dz); if (back) o.phase = 1 - o.phase
    if (end !== undefined && w.length - s < .6) { const k = 1 - (w.length - s) / .6, q = Math.atan2(Math.sin(end - o.turn), Math.cos(end - o.turn)); o.turn += q * k }
    if (!o.y && o.x < 151) o.y = lift(o.x, o.z); o.level = o.z > 109.5 && o.x > 140 || o.z > 140 ? 0 : Math.round(o.y / 4)
  }
  /** Position of student i at minute t. */
  pose(i: number, t: number, o: Pose = this.tmp): Pose {
    const d = this.day!, a = d.start[i], b = d.start[i + 1]; o.shown = false; o.level = 0; if (a === b) return o; let k = Math.min(Math.max(this.at[i], a), b - 1)
    while (k > a && this.T0[k] > t) k--; while (k < b - 1 && this.T1[k] <= t) k++; this.at[i] = k; if (t < this.T0[k] || t > this.T1[k] + .02) return o
    if (d.b[k] < 0) { this.stay(k, i, t, o); return o }
    const w = this.way(d.a[k], d.b[k], this.byGate(k, i)); this.along(w, Math.min(1, (t - this.T0[k]) / Math.max(this.T1[k] - this.T0[k], 1e-6)) * w.length, i, o); o.spot = d.a[k]; o.to = d.b[k]; o.shown = true; return o
  }

  /** Places everybody who can be seen from the chosen view; with a frustum, only those in the picture. */
  update(t: number, view: FloorView, eye: THREE.Vector3, inside: boolean, follow = -1, gait = -1, frustum?: THREE.Frustum) {
    const d = this.day; if (!d) return; const N = CAST.people.length * 3, n: number[] = new Array(N + 2).fill(0), ex = eye.x, ey = eye.y, ez = eye.z, M = this.meshes.map(m => m.instanceMatrix.array as Float32Array), A = this.act.map(a => a.array as Float32Array), C = this.colors.map(c => c.map(a => a.array as Float32Array)), S = this.shadow.instanceMatrix.array as Float32Array; let shadows = 0, visible = 0; const near = this.near; near.clear(); this.taught.fill(0); const clock = performance.now() / 7000, floor = Math.round((ey - 1.6) / 4), spot = new THREE.Vector3(), ball = new THREE.Sphere()
    const draw = (o: Pose, cast: number, who: number, w: Wear, size: number, walk: number, habit: number, bag: boolean) => {
      const rx = o.x - ORIGIN[0] - ex, rz = o.z - ORIGIN[1] - ez, d2 = rx * rx + rz * rz + (o.y - ey) ** 2, man = CAST.people[cast].woman ? 0 : 1; if (inside && d2 - (o.y - ey) ** 2 < .4 && Math.abs(o.y + 1.2 - ey) < 1.2 || inside && o.level !== floor && d2 > 400 && o.z < 140 || frustum && !frustum.intersectsSphere(ball.set(spot.set(o.x - ORIGIN[0], o.y + .9, o.z - ORIGIN[1]), 1.3))) return; let far = d2 > 3600 ? 3 : d2 > 280 ? 2 : d2 > 36 ? 1 : 0; while (far < 3 && n[cast * 3 + far] >= this.who[cast * 3 + far].length) far++
      const g = far < 3 ? cast * 3 + far : N + man, k = n[g]; if (k >= this.limit) return; n[g]++; this.who[g][k] = who
      const c = Math.cos(o.turn), s = Math.sin(o.turn), x = o.x - ORIGIN[0], z = o.z - ORIGIN[1], q = k * 16, m = M[g], a = A[g]
      m[q] = c; m[q + 1] = 0; m[q + 2] = -s; m[q + 3] = 0; m[q + 4] = 0; m[q + 5] = 1; m[q + 6] = 0; m[q + 7] = 0; m[q + 8] = s; m[q + 9] = 0; m[q + 10] = c; m[q + 11] = 0; m[q + 12] = x; m[q + 13] = o.y + .015; m[q + 14] = z; m[q + 15] = 1
      C[g][0].set(w.top, k * 3); C[g][1].set(w.low, k * 3); C[g][2].set(man ? w.bag : w.head, k * 3)
      if (far === 3) { a[k * 4] = o.posture; a[k * 4 + 1] = walk; a[k * 4 + 2] = man ? size : size * .95; a[k * 4 + 3] = man ? .52 : .26 }
      else {
        C[g][3].set(w.bag, k * 3); C[g][4][k * 2] = w.skin; C[g][4][k * 2 + 1] = w.hair; let u = 0, v = 0, mix = 0
        if (o.posture === 0) { const f = walk * CAST.steps; u = Math.floor(f) % CAST.steps; v = (u + 1) % CAST.steps; mix = f - Math.floor(f) }
        else if (o.posture === 3) u = v = KNEEL
        else { const f = clock + habit * 17, i = Math.floor(f), [from, many] = o.posture === 2 ? [SIT, CAST.sit] : [STAND, CAST.stand], j = Math.floor(habit * 997); u = from + (i * 5 + j + (i >> 2)) % many; v = from + (i * 5 + 5 + j + (i + 1 >> 2)) % many; mix = Math.max(0, (f - i - .84) / .16); mix *= mix * (3 - 2 * mix) }                       // changes its posture every seven seconds
        a[k * 4] = u; a[k * 4 + 1] = v; a[k * 4 + 2] = mix; a[k * 4 + 3] = bag && o.posture < 2 ? size : -size
      }
      if (o.posture < 2 && shadows < this.limit) { const e = shadows++ * 16; S[e] = S[e + 5] = S[e + 10] = S[e + 15] = 1; S[e + 12] = x; S[e + 13] = o.y + .035; S[e + 14] = z }
      if (o.posture === 0 && far < 3) near.add(o.x, o.z, o.level, g, k, shadows - 1); else if (far < 3) near.add(o.x, o.z, o.level, -1, -1, -1)
    }
    for (let i = 0; i < d.students; i++) {
      if (d.start[i] === d.start[i + 1]) continue
      const o = this.pose(i, t); if (!o.shown) continue; visible++; if (o.to < 0 && o.posture > 0) { const c = this.layout.byRoom.get(o.spot); if (c) this.taught[this.layout.cells.indexOf(c)]++ }
      if (i !== follow && !this.seen(o, view, inside)) continue
      const l0 = this.look[0][i], l1 = this.look[1][i], l2 = this.look[2][i], cast = d.woman[i] ? WOMEN[(l1 * 7 + l2) % WOMEN.length] : MEN[(l1 * 7 + l2) % MEN.length]
      draw(o, cast, i, wear(cast, l0, l1, l2), .95 + (l0 % 9) * .0125, (gait < 0 ? o.phase : gait + this.side[i]) % 1, this.side[i], (l0 + l2) % 6 > 0)
    }
    // teachers and staff are drawn, not simulated: a teacher stands at the board while a class sits in the room
    const p = this.tmp, staff = (x: number, y: number, z: number, turn: number, level: number, posture: number, look: number, no = -1) => { Object.assign(p, { x, y, z, turn, posture, level, spot: SPOT.kiosk, to: -1, shown: true, phase: 0 }); if (!this.seen(p, view, inside)) return; const man = look % 2, desk = no === -2, cast = man ? desk ? AGENT : TEACHER : LADY, w = wear(cast, look * 3, look, look * 5); draw(p, cast, -1, desk ? { ...w, top: AGENTC, low: AGENTC } : w, 1, 0, (look * .37) % 1, false) }
    this.layout.cells.forEach((c, i) => { if (this.taught[i] < 3) return; const f = c.front, v = f.board[0] + Math.sin(t * .5 + i * 2) * f.board[1] * .3, q = at(f, .85, v); staff(q[0], c.kind === 'amphi' ? stageOf(c) + .18 : levelY(c.floor), q[1], f.turn + Math.PI, c.floor, 1, i * 7 + 3) })
    if (t > 470 && t < 1000) {
      const W = Math.PI / 2; staff(168.75, 0, 103.1, W, 0, 1, 1); staff(168.75, 0, 105.2, W, 0, 1, 5); staff(160.85, 0, 120.8, W, 0, 1, 9, -2); staff(160.85, 0, 122.3, W, 0, 1, 11, -2)                 // kiosk, and the agents at the reception desk
      const c = this.layout.byLabel.get('Small library')!, q = LIBRARY(c).desk; staff((q.x0 + q.x1) / 2, levelY(-1), q.z0 - .55, Math.PI, -1, 1, 4); for (const d of DESKS) if (d.who !== undefined) { const [x, z] = deskChair(d); staff(x, levelY(d.floor), z, d.turn, d.floor, 2, d.who) } for (const [f, x, z, t, who] of SEATS) if (who !== undefined) staff(x, levelY(f), z, t, f, 2, who)
    }
    near.push((g, k, sh, dx, dz) => { M[g][k * 16 + 12] += dx; M[g][k * 16 + 14] += dz; if (sh >= 0) { S[sh * 16 + 12] += dx; S[sh * 16 + 14] += dz } })
    this.meshes.forEach((m, g) => { m.count = n[g]; for (const a of [m.instanceMatrix, this.act[g], ...this.colors[g]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[g] * a.itemSize); a.needsUpdate = true } }); this.shadow.count = shadows; this.shadow.instanceMatrix.clearUpdateRanges(); this.shadow.instanceMatrix.addUpdateRange(0, shadows * 16); this.shadow.instanceMatrix.needsUpdate = true
    this.visible = n.reduce((s, v) => s + v, 0); this.total = visible
  }
  private seen(o: Pose, view: FloorView, inside: boolean) {
    if (inside) return true; const ground = o.y < .5 && o.level === 0, square = ground && (o.z > 109.5 && o.x > 145 || o.z > 140), garden = ground && o.x < 161 && o.z < 100 && o.z > 23 && insideOf([o.x, o.z], GARDEN)
    if (view === 'outside') return square || garden || (ground && o.x > 144 && o.z > 84 && o.z < 126)
    return o.level === view || square || (garden && view === 1)
  }
  /** Student drawn nearest to a ray. */
  pick(ray: THREE.Ray) { let best = 1.1, who = -1; const p = new THREE.Vector3(); this.meshes.forEach((m, g) => { const a = m.instanceMatrix.array; for (let k = 0; k < m.count; k++) { p.set(a[k * 16 + 12], a[k * 16 + 13] + 1, a[k * 16 + 14]); if (this.who[g][k] < 0) continue; const d = ray.distanceToPoint(p) + ray.origin.distanceTo(p) * .004; if (d < best) { best = d; who = this.who[g][k] } } }); return who }
}
/** Colours of a person: clothes, hijab, bag, tone of the skin, brightness of the hair. */
type Wear = { top: number[]; low: number[]; head: number[]; bag: number[]; skin: number; hair: number }
const named = (n: string) => CAST.people.findIndex(p => p.name === n), MEN = ['man1', 'man2', 'man3', 'man4', 'man1', 'man3', 'man2'].map(named), WOMEN = ['woman1', 'woman2', 'woman3', 'woman4', 'woman1', 'woman4', 'woman2'].map(named), TEACHER = named('man5'), LADY = named('woman5'), AGENT = named('man4'), DENIM = CAST.people.map(p => !p.woman || p.name === 'woman4')
function wear(cast: number, a: number, b: number, c: number): Wear {
  const man = !CAST.people[cast].woman, long = CAST.people[cast].name === 'woman3', top = man ? TOPC[a % TOPC.length] : GOWNC[a % GOWNC.length]
  return { top, low: DENIM[cast] ? TROUSERC[b % TROUSERC.length] : GOWNC[(a + 3 + b % 2 * 5) % GOWNC.length], head: long && b % 2 ? top : SCARFC[c % SCARFC.length], bag: BAGC[c % BAGC.length], skin: .8 + (b * 13 + c) % 11 * .025, hair: .016 + (a % 5) * .007 }
}
const rgb = (l: string[]) => l.map(c => { const q = new THREE.Color(c); return [q.r, q.g, q.b] }), TOPC = rgb(TOPS), GOWNC = rgb(GOWNS), SCARFC = rgb(SCARVES), TROUSERC = rgb(TROUSERS), BAGC = rgb(BAGS), [AGENTC] = rgb(['#20283a'])
