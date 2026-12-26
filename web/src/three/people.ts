import * as THREE from 'three'
import type { Building } from '../sim/building'
import { DOORWAY, SPOT, type Day, type Faculty } from '../sim/types'
import type { FloorView } from './building'
import { levelY, ORIGIN, path, type Cell, type Layout, type P2, type P3 } from './layout'
import { dice, prop, type Piece, type Spot3 } from './mesher'
import { FOUNTAIN, paving } from './site'

type Way = { p: Float32Array; s: Float32Array; length: number }
/** Posture: 0 walks, 1 stands, 2 sits, 3 kneels. */
export type Pose = { x: number; y: number; z: number; turn: number; posture: number; phase: number; spot: number; to: number; shown: boolean }
const HIP = .86
/** Vertices carry the limb they belong to: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm. */
function figure(woman: boolean) {
  const limb: number[] = [], pieces: Piece[] = [], add = (l: number, q: Piece) => { pieces.push(q); limb.push(l) }, top = '#ff0000', low = '#00ff00', skin = '#c89a78', scarf = '#0000ff', shoe = '#26262a'
  for (const s of [-1, 1]) { const l = s < 0 ? 1 : 2, a = s < 0 ? 3 : 4; add(l, { cyl: [.085, .07, .42, 6], at: [s * .09, .65, 0], color: low }); add(l, { cyl: [.07, .055, .42, 6], at: [s * .09, .24, 0], color: low }); add(l, { box: [.1, .07, .24], at: [s * .09, .035, -.04], color: shoe }); add(a, { cyl: [.052, .045, .3, 5], at: [s * .235, 1.24, 0], color: top }); add(a, { cyl: [.045, .04, .26, 5], at: [s * .235, .97, 0], color: top }); add(a, { ball: [.045, 0], at: [s * .235, .82, 0], color: skin }) }
  add(0, { cyl: [.19, .15, .56, 8], at: [0, 1.14, 0], color: top }); add(0, { cyl: [.05, .055, .1, 6], at: [0, 1.45, 0], color: skin })
  if (woman) { add(5, { cyl: [.16, .27, .78, 10], at: [0, .52, 0], color: low }); add(0, { ball: [.135, 1], at: [0, 1.6, .012], color: scarf }); add(0, { ball: [.1, 1], at: [0, 1.59, -.055], color: skin }); add(0, { cyl: [.09, .2, .2, 8], at: [0, 1.42, 0], color: scarf }); add(0, { box: [.1, .22, .2], at: [.25, .95, .02], color: '#6b4a33' }) }
  else { add(0, { ball: [.115, 1], at: [0, 1.6, 0], color: skin }); add(0, { ball: [.122, 1], at: [0, 1.635, .022], color: '#1d1714' }); add(0, { box: [.27, .38, .13], at: [0, 1.2, .19], color: scarf }) }
  const g = prop(pieces), part: number[] = []; let k = 0
  for (const [i, q] of pieces.entries()) { const n = (q.box ? new THREE.BoxGeometry() : q.cyl ? new THREE.CylinderGeometry(1, 1, 1, q.cyl[3]) : new THREE.IcosahedronGeometry(1, q.ball![1])).attributes.position.count; for (let j = 0; j < n; j++, k++) part.push(limb[i]) }
  g.setAttribute('limb', new THREE.Float32BufferAttribute(part, 1)); return g
}
/** The same person with 50 triangles, for the distance. */
function small(woman: boolean) {
  const limb: number[] = [], pieces: Piece[] = [], add = (l: number, q: Piece) => { pieces.push(q); for (let j = 0; j < 24; j++) limb.push(l) }, top = '#ff0000', low = '#00ff00', scarf = '#0000ff'
  if (woman) add(5, { box: [.42, .82, .36], at: [0, .5, 0], color: low }); else for (const s of [-1, 1]) add(s < 0 ? 1 : 2, { box: [.14, .84, .15], at: [s * .09, .44, 0], color: low })
  add(0, { box: [.46, .56, .24], at: [0, 1.14, 0], color: top }); add(0, { box: [.2, .24, .2], at: [0, 1.58, .01], color: woman ? scarf : '#1d1714' }); add(0, { box: [.15, .17, .05], at: [0, 1.57, -.1], color: '#c89a78' })
  const g = prop(pieces); g.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 1)); return g
}
/** Moves the limbs in the vertex shader, so that thousands of people cost two draw calls. */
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
        p.y -= sit * (act.x > 2.5 ? .62 : ${(HIP - .47).toFixed(2)});
        if (act.x > 2.5) p.y = max(p.y, .02);
        p *= act.z;
      }`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 posed = position; pose(posed, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = posed;')
      .replace('#include <color_vertex>', `vColor.rgb = color.g + color.b < .001 ? cTop : color.r + color.b < .001 ? cLow : color.r + color.g < .001 ? cHead : color.rgb;`)
  }
  return m
}
const TOPS = ['#2f4a6d', '#8a3c3c', '#d8d3c8', '#3c3f45', '#6d7f5a', '#b08a4a', '#54687f', '#a7a7a5', '#7a5570', '#20242b'], GOWNS = ['#1f2227', '#3b3440', '#6c5a4c', '#8c7a68', '#39485a', '#a89a88', '#5b3a42', '#4c5a48', '#232a3a', '#b7a594'], SCARVES = ['#e6ddd0', '#c6a98d', '#8d6f63', '#d9c3c0', '#6b7a8c', '#2a2b30', '#b9a7b8', '#efe9df'], TROUSERS = ['#2a3344', '#3a4456', '#24262a', '#6b6252', '#4c5563'], BAGS = ['#1c1e22', '#33415a', '#5a2f2c', '#4a4a44', '#2d3b30']

export class People {
  group = new THREE.Group(); visible = 0; total = 0; indoors = 0
  private meshes: THREE.InstancedMesh[]; private act: THREE.InstancedBufferAttribute[]; private colors: THREE.InstancedBufferAttribute[][]; private shadow: THREE.InstancedMesh; private look: Uint8Array[] = []; private who: Int32Array[]
  private ways = new Map<number, Way>(); private seat = new Int16Array(0); private at = new Uint32Array(0); private side = new Float32Array(0); private benches: [number, number, number][]; private lawn: P2[] = []
  day?: Day; private tmp: Pose = { x: 0, y: 0, z: 0, turn: 0, posture: 0, phase: 0, spot: 0, to: 0, shown: false }; private prev = { ...this.tmp }
  constructor(private layout: Layout, private building: Building, private f: Faculty, benches: Spot3[], private limit: number) {
    const mat = material(); this.who = [0, 1, 2, 3].map(() => new Int32Array(limit))
    this.meshes = [figure(true), figure(false), small(true), small(false)].map(q => { const o = new THREE.InstancedMesh(q, mat, limit); o.frustumCulled = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o })
    const attr = (o: THREE.InstancedMesh, n: string, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(limit * k), k); a.setUsage(THREE.DynamicDrawUsage); o.geometry.setAttribute(n, a); return a }
    this.act = this.meshes.map(o => attr(o, 'act', 4)); this.colors = this.meshes.map(o => ['cTop', 'cLow', 'cHead'].map(n => attr(o, n, 3)))
    this.shadow = new THREE.InstancedMesh(new THREE.CircleGeometry(.36, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#141414', transparent: true, opacity: .26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), limit); this.shadow.frustumCulled = false; this.shadow.count = 0
    this.group.add(...this.meshes, this.shadow)
    this.benches = benches.flatMap(b => [-.45, .45].map(o => [b.at[0] + Math.cos(b.turn!) * o, b.at[2] - Math.sin(b.turn!) * o, b.turn! + Math.PI] as [number, number, number]))
    const r = dice(77); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; this.benches.push([FOUNTAIN.x + 6.4 * Math.cos(a), FOUNTAIN.z + 6.4 * Math.sin(a), -Math.PI / 2 - a]) }
    while (this.lawn.length < 1100) { const x = 46 + r() * 112, z = 27 + r() * 72, d = paving(x, z); if (d < -.35 && d > -1000 && Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) > 7.2) this.lawn.push([x, z]) }
    this.lawn = this.lawn.filter(p => this.inGarden(p))
  }
  private inGarden(p: P2) { const g = this.f.outline.garden; let c = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) if (g[i][1] > p[1] !== g[j][1] > p[1] && p[0] < ((g[j][0] - g[i][0]) * (p[1] - g[i][1])) / (g[j][1] - g[i][1]) + g[i][0]) c = !c; return c }

  /** Seats for everybody, once per simulated day. */
  load(day: Day) {
    this.day = day; const n = day.t0.length; this.seat = new Int16Array(n); this.at = new Uint32Array(day.students); this.side = new Float32Array(day.students); this.ways.clear(); const r = dice(5)
    this.look = [new Uint8Array(day.students), new Uint8Array(day.students), new Uint8Array(day.students)]; for (let i = 0; i < day.students; i++) { this.at[i] = day.start[i]; this.side[i] = r() * 2 - 1; for (const l of this.look) l[i] = Math.floor(r() * 40) }
    // the lowest free seat when the person arrives
    const order = Array.from({ length: n }, (_, i) => i).filter(i => day.b[i] < 0).sort((a, b) => day.t0[a] - day.t0[b]), free = new Map<number, { until: number; seat: number }[]>(), next = new Map<number, number>()
    for (const i of order) { const spot = day.a[i], list = free.get(spot) ?? []; free.set(spot, list); const k = list.findIndex(x => x.until <= day.t0[i] + .01); if (k >= 0) { this.seat[i] = list[k].seat; list[k].until = day.t1[i] } else { const s = next.get(spot) ?? 0; next.set(spot, s + 1); this.seat[i] = s; list.push({ until: day.t1[i], seat: s }) } }
  }
  private way(a: number, b: number): Way {
    const id = a * 1000 + b; let w = this.ways.get(id); if (w) return w
    const q = path(this.layout, this.building, a, b), p = new Float32Array(q.length * 3), s = new Float32Array(q.length); let d = 0; q.forEach((v, i) => { p.set(v, i * 3); if (i) d += Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1], v[2] - q[i - 1][2]); s[i] = d }); this.ways.set(id, w = { p, s, length: Math.max(d, .01) }); return w
  }
  /** Where a person stays. */
  private stay(spot: number, seat: number, i: number, o: Pose) {
    const c = this.layout.cellOf(spot), r = (k: number) => { const v = Math.sin((seat + 1) * 12.9898 + k * 78.233 + spot) * 43758.5453; return v - Math.floor(v) }; o.spot = spot; o.to = -1; o.phase = r(3); o.posture = 1; o.shown = true
    if (spot >= DOORWAY && spot < SPOT.street) { const k = spot - DOORWAY, q = this.layout.byRoom.get(k); if (!q) { o.shown = false; return } const along = q.side === 'n' || q.side === 's', out = q.side === 'n' || q.side === 'w' ? -1 : 1, u = (Math.floor(seat / 3) % 7 - 1.5) * .8 + r(1) * .4, v = .5 + (seat % 3) * .55 + r(2) * .2; o.x = q.door[0] + (along ? u : out * v); o.z = q.door[1] + (along ? out * v : u); o.y = levelY(q.floor); o.turn = r(4) * 6.28; return }
    if (c) return this.sit(c, seat, o, r)
    if (spot === SPOT.garden) { o.y = 0; if (seat < this.benches.length) { [o.x, o.z, o.turn] = this.benches[(seat * 7) % this.benches.length]; o.posture = 2 } else { const g = (seat - this.benches.length), base = this.lawn[Math.floor(g / 3) * 13 % this.lawn.length], a = (g % 3) * 2.09 + base[0]; o.x = base[0] + Math.cos(a) * .48; o.z = base[1] + Math.sin(a) * .48; o.turn = Math.PI / 2 - a } return }
    if (spot === SPOT.kiosk) { const row = Math.floor(seat / 5); o.x = 149.2 + (seat % 5) * .95 + (row % 2) * .3; o.z = 101.9 - row * .8; o.y = 0; o.turn = Math.PI; return }
    o.shown = false; o.x = 157; o.z = 154; o.y = -5
  }
  private sit(c: Cell, seat: number, o: Pose, r: (k: number) => number) {
    o.y = levelY(c.floor)
    if (c.kind === 'prayer') { const cols = Math.floor((c.x1 - c.x0 - 1.2) / .8), rows = Math.max(1, Math.floor((c.z1 - c.z0 - 1.5) / 1.15)), k = seat % (cols * rows); o.x = c.x0 + .6 + (k % cols) * .8; o.z = c.z0 + .8 + Math.floor(k / cols) * 1.15; o.turn = 0; o.posture = 3; return }
    if (c.kind === 'library') { const t = seat % 20, k = Math.floor(t / 4), xm = (c.x0 + c.x1) / 2 - 2.4 + (k % 3) * 2.4, zm = (c.z0 + c.z1) / 2 + 1 + Math.floor(k / 3) * 2.4, s = t % 2 ? 1 : -1; o.x = xm + (t % 4 < 2 ? -.42 : .42); o.z = zm + s * .72; o.turn = s > 0 ? 0 : Math.PI; o.posture = 2; return }
    const [p, turn] = this.layout.seat(c, seat); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.turn = turn; o.posture = c.kind === 'science_lab' && r(1) > .3 ? 1 : 2
  }
  /** Position of student i at minute t. */
  pose(i: number, t: number, o: Pose = this.tmp): Pose {
    const d = this.day!, a = d.start[i], b = d.start[i + 1]; let k = Math.min(Math.max(this.at[i], a), Math.max(b - 1, a)); o.shown = false; if (a === b) return o
    while (k > a && d.t0[k] > t) k--; while (k < b - 1 && d.t1[k] <= t) k++; this.at[i] = k
    if (t < d.t0[k] || t > d.t1[k] + .02) return o
    if (d.b[k] < 0) { this.stay(d.a[k], this.seat[k], i, o); if (k > a && t - d.t0[k] < .12 && d.b[k - 1] < 0) { const q = this.prev; this.stay(d.a[k - 1], this.seat[k - 1], i, q); this.blend(o, q, (t - d.t0[k]) / .12) } return o }
    const w = this.way(d.a[k], d.b[k]), u = (t - d.t0[k]) / Math.max(d.t1[k] - d.t0[k], 1e-6), s = u * w.length; let j = 1; while (j < w.s.length - 1 && w.s[j] < s) j++
    const p = w.p, q = Math.min(1, Math.max(0, (s - w.s[j - 1]) / Math.max(w.s[j] - w.s[j - 1], 1e-6))), A = (j - 1) * 3, B = j * 3, dx = p[B] - p[A], dz = p[B + 2] - p[A + 2], L = Math.hypot(dx, dz) || 1, lane = (Math.abs(p[B + 1] - p[A + 1]) > .05 && Math.abs(p[A]) < 1e9 && L < 9 ? .25 : 1) * (.65 + this.side[i] * .6) * Math.min(1, s / 2, (w.length - s) / 2)
    o.x = p[A] + dx * q - dz / L * lane; o.y = p[A + 1] + (p[B + 1] - p[A + 1]) * q; o.z = p[A + 2] + dz * q + dx / L * lane; o.turn = Math.atan2(-dx, -dz); o.posture = 0; o.phase = (d.t1[k] - d.t0[k]) * d.speed[i] * u / 1.45; o.spot = d.a[k]; o.to = d.b[k]; o.shown = o.z < 172
    if (s < 2.5 && k > a && d.b[k - 1] < 0) { const v = this.prev; this.stay(d.a[k - 1], this.seat[k - 1], i, v); if (v.shown) this.blend(o, v, s / 2.5) }
    else if (w.length - s < 2.5 && k < b - 1 && d.b[k + 1] < 0) { const v = this.prev; this.stay(d.a[k + 1], this.seat[k + 1], i, v); if (v.shown) this.blend(o, v, (w.length - s) / 2.5) }
    return o
  }
  private blend(o: Pose, v: Pose, k: number) { o.x = v.x + (o.x - v.x) * k; o.y = v.y + (o.y - v.y) * k; o.z = v.z + (o.z - v.z) * k; if (o.posture !== 0) o.posture = k < .9 ? 0 : o.posture }

  /** Places everybody who can be seen from the chosen view. */
  update(t: number, view: FloorView, eye: THREE.Vector3, inside: boolean, follow = -1, gait = -1) {
    const d = this.day; if (!d) return; const n = [0, 0, 0, 0], ex = eye.x, ey = eye.y, ez = eye.z, M = this.meshes.map(m => m.instanceMatrix.array as Float32Array), A = this.act.map(a => a.array as Float32Array), C = this.colors.map(c => c.map(a => a.array as Float32Array)); let shadows = 0; const S = this.shadow.instanceMatrix.array as Float32Array; let visible = 0
    for (let i = 0; i < d.students; i++) {
      if (d.start[i] === d.start[i + 1]) continue
      const o = this.pose(i, t); if (!o.shown) continue; visible++
      if (i !== follow && !this.seen(o, view, inside)) continue
      const man = d.woman[i] ? 0 : 1, rx = o.x - ORIGIN[0] - ex, rz = o.z - ORIGIN[1] - ez, far = rx * rx + rz * rz + (o.y - ey) ** 2 > 3600 ? 2 : 0, g = man + far, k = n[g]; if (k >= this.limit) continue; n[g]++; this.who[g][k] = i
      const c = Math.cos(o.turn), s = Math.sin(o.turn), x = o.x - ORIGIN[0], z = o.z - ORIGIN[1], q = k * 16, m = M[g], size = .93 + (this.look[0][i] % 7) * .02
      m[q] = c; m[q + 1] = 0; m[q + 2] = -s; m[q + 3] = 0; m[q + 4] = 0; m[q + 5] = 1; m[q + 6] = 0; m[q + 7] = 0; m[q + 8] = s; m[q + 9] = 0; m[q + 10] = c; m[q + 11] = 0; m[q + 12] = x; m[q + 13] = o.y + .02; m[q + 14] = z; m[q + 15] = 1
      A[g][k * 4] = o.posture; A[g][k * 4 + 1] = (gait < 0 ? o.phase : gait + this.side[i]) % 1; A[g][k * 4 + 2] = man ? size : size * .95; A[g][k * 4 + 3] = man ? .52 : .26
      const [a, b, h] = man ? [TOPC[this.look[0][i] % TOPC.length], TROUSERC[this.look[1][i] % TROUSERC.length], BAGC[this.look[2][i] % BAGC.length]] : [GOWNC[this.look[0][i] % GOWNC.length], this.look[1][i] % 3 ? GOWNC[this.look[0][i] % GOWNC.length] : TROUSERC[this.look[1][i] % TROUSERC.length], SCARFC[this.look[2][i] % SCARFC.length]]
      C[g][0].set(a, k * 3); C[g][1].set(b, k * 3); C[g][2].set(h, k * 3)
      if (o.posture < 2) { const e = shadows++ * 16; S[e] = S[e + 5] = S[e + 10] = S[e + 15] = 1; S[e + 12] = x; S[e + 13] = o.y + .035; S[e + 14] = z }
    }
    this.meshes.forEach((m, g) => { m.count = n[g]; for (const a of [m.instanceMatrix, this.act[g], ...this.colors[g]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[g] * a.itemSize); a.needsUpdate = true } }); this.shadow.count = shadows; this.shadow.instanceMatrix.clearUpdateRanges(); this.shadow.instanceMatrix.addUpdateRange(0, shadows * 16); this.shadow.instanceMatrix.needsUpdate = true
    this.visible = n[0] + n[1] + n[2] + n[3]; this.total = visible
  }
  private seen(o: Pose, view: FloorView, inside: boolean) {
    const open = o.y < .5 && (o.z > 109.5 && o.x > 145 || (o.x > 45 && o.x < 158 && o.spot === SPOT.garden && o.to < 0) || (o.x > 48 && o.x < 157 && o.z > 27 && o.z < 99 && this.inGarden([o.x, o.z])))
    if (inside) return true
    if (view === 'outside') return open || (o.x > 141 && o.x < 160 && o.y < .5 && o.z > 48) || (o.y > -.5 && o.y < .5 && o.posture === 0 && o.z < 100 && o.z > 38 && o.x > 88)
    return Math.round((o.y - (o.spot < SPOT.street && o.y > 0 && o.y < 3.5 && view === 0 ? o.y : 0)) / 4) === view || (view === 0 && open) || (open && o.y < .5 && view === -1 && o.z > 109)
  }
  /** Student drawn nearest to a ray. */
  pick(ray: THREE.Ray) { let best = 1.1, who = -1; const p = new THREE.Vector3(); this.meshes.forEach((m, g) => { const a = m.instanceMatrix.array; for (let k = 0; k < m.count; k++) { p.set(a[k * 16 + 12], a[k * 16 + 13] + 1, a[k * 16 + 14]); const d = ray.distanceToPoint(p) + ray.origin.distanceTo(p) * .004; if (d < best) { best = d; who = this.who[g][k] } } }); return who }
}
const rgb = (l: string[]) => l.map(c => { const q = new THREE.Color(c); return [q.r, q.g, q.b] }), TOPC = rgb(TOPS), GOWNC = rgb(GOWNS), SCARFC = rgb(SCARVES), TROUSERC = rgb(TROUSERS), BAGC = rgb(BAGS)
void (0 as unknown as P3)
