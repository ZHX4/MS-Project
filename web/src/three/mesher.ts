import * as THREE from 'three'
import { ShapeUtils, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ORIGIN, type P2, type P3 } from './plan'

/** Collects quads and boxes per material and turns them into one mesh each, so that a floor costs a few draw calls. */
export class Mesher {
  /** Walls that stop a visitor who walks: x0, z0, x1, z1, bottom, top. */
  solid: number[][] = []; open = new Set<THREE.Material>()
  private parts = new Map<THREE.Material, { p: number[]; n: number[]; uv: number[]; i: number[] }>()
  private get(m: THREE.Material) { let g = this.parts.get(m); if (!g) this.parts.set(m, g = { p: [], n: [], uv: [], i: [] }); return g }
  /** Quad a-b-c-d, counter-clockwise seen from the front; texture coordinates are metres. */
  quad(m: THREE.Material, a: P3, b: P3, c: P3, d: P3, uv?: number[]) {
    const g = this.get(m), k = g.p.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]      // the diagonals also work when two corners coincide
    const n = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]], l = Math.hypot(...n) || 1, U = Math.hypot(...u), V = Math.hypot(...v)
    for (const q of [a, b, c, d]) { g.p.push(q[0] - ORIGIN[0], q[1], q[2] - ORIGIN[1]); g.n.push(n[0] / l, n[1] / l, n[2] / l) }
    g.uv.push(...(uv ?? [0, 0, U, 0, U, V, 0, V])); g.i.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  box(m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top = m, bottom = false) {
    this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, x1, y0, x1, y1, x0, y1]); this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, x0, y0, x0, y1, x1, y1])
    this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [z1, y0, z0, y0, z0, y1, z1, y1]); this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [z0, y0, z1, y0, z1, y1, z0, y1])
    this.quad(top, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0, z1, x1, z1, x1, z0, x0, z0])
    if (bottom) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1])
  }
  /** A wall of thickness t along a-b. */
  wall(m: THREE.Material, a: P2, b: P2, y0: number, y1: number, t = .3, top = m, inner = m) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) return; const e = .004 / l, ex = (b[0] - a[0]) * e, ez = (b[1] - a[1]) * e; a = [a[0] - ex, a[1] - ez]; b = [b[0] + ex, b[1] + ez]          // 4 mm longer, so that no light shows between two walls
    if (y1 - y0 > .8 && !this.open.has(m)) this.solid.push([...a, ...b, y0, y1])
    const nx = (b[1] - a[1]) / l * t / 2, nz = -(b[0] - a[0]) / l * t / 2, q = (p: P2, s: number, y: number): P3 => [p[0] + s * nx, y, p[1] + s * nz], uv = [0, y0, l, y0, l, y1, 0, y1]
    this.quad(m, q(b, 1, y0), q(a, 1, y0), q(a, 1, y1), q(b, 1, y1), uv); this.quad(inner, q(a, -1, y0), q(b, -1, y0), q(b, -1, y1), q(a, -1, y1), uv)
    this.quad(top, q(a, -1, y1), q(b, -1, y1), q(b, 1, y1), q(a, 1, y1)); this.quad(m, q(a, .992, y0), q(a, -.992, y0), q(a, -.992, y1), q(a, .992, y1)); this.quad(m, q(b, -.992, y0), q(b, .992, y0), q(b, .992, y1), q(b, -.992, y1))              // the ends stay behind the faces, else they shine through as a line
    if (t > .08 && y0 > 1.5) this.quad(m, q(b, -1, y0), q(a, -1, y0), q(a, 1, y0), q(b, 1, y0))                       // the underside of a beam: without it the sky shows between a beam and the glass below it
  }
  /** Horizontal polygon with holes, facing up or down. */
  slab(m: THREE.Material, outline: P2[], y: number, holes: P2[][] = [], up = true) {
    const v = (q: P2[]) => q.map(([x, z]) => new Vector2(x, z)), o = v(outline), h = holes.map(v); if (ShapeUtils.isClockWise(o)) o.reverse(); h.forEach(x => { if (!ShapeUtils.isClockWise(x)) x.reverse() })
    const g = this.get(m), k = g.p.length / 3, all = [o, ...h].flat()
    for (const q of all) { g.p.push(q.x - ORIGIN[0], y, q.y - ORIGIN[1]); g.n.push(0, up ? 1 : -1, 0); g.uv.push(q.x, q.y) }
    for (const [a, b, c] of ShapeUtils.triangulateShape(o, h)) up ? g.i.push(k + a, k + c, k + b) : g.i.push(k + a, k + b, k + c)
  }
  /** Upright block over a polygon without inward corners at its first two edges; the order of the corners does not matter. */
  prism(m: THREE.Material, ring: P2[], y0: number, y1: number, top = m, under = false) {
    let s = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; s += a[0] * b[1] - b[0] * a[1] }); const r = s > 0 ? [...ring].reverse() : ring
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > .001) this.quad(m, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, y0, L, y0, L, y1, 0, y1]) })
    if (r.length === 4) { const q = (p: P2, y: number): P3 => [p[0], y, p[1]]; this.quad(top, q(r[0], y1), q(r[1], y1), q(r[2], y1), q(r[3], y1), r.flat()); if (under) this.quad(m, q(r[3], y0), q(r[2], y0), q(r[1], y0), q(r[0], y0)) } else { this.slab(top, ring, y1); if (under) this.slab(m, ring, y0, [], false) }
  }
  build(into: THREE.Object3D, shadows = true) {
    for (const [m, g] of this.parts) {
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2)); b.setIndex(g.i)
      const o = new THREE.Mesh(b, m); o.castShadow = shadows && !m.transparent; o.receiveShadow = true; o.matrixAutoUpdate = false; into.add(o)
    }
    return into
  }
}

/** Small object made of coloured boxes and cylinders, drawn many times. */
export type Piece = { box?: [w: number, h: number, d: number]; cyl?: [r0: number, r1: number, h: number, n?: number]; ball?: [r: number, n?: number]; ring?: [R: number, r: number, n?: number, arc?: number]; /** Turned shape: radius and height of its profile, from the bottom up. */ lathe?: [number, number][]; /** Box with softened edges: width, height, depth, radius. */ soft?: [w: number, h: number, d: number, r: number]; stretch?: P3; at: P3; rot?: P3; color: string }
export function prop(pieces: Piece[]) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
  for (const q of pieces) {
    const g: THREE.BufferGeometry = q.soft ? new RoundedBoxGeometry(q.soft[0], q.soft[1], q.soft[2], 2, q.soft[3]) : q.lathe ? new THREE.LatheGeometry(q.lathe.map(([r, y]) => new Vector2(r, y)), 18) : q.box ? new THREE.BoxGeometry(...q.box) : q.cyl ? new THREE.CylinderGeometry(q.cyl[0], q.cyl[1], q.cyl[2], q.cyl[3] ?? 8) : q.ring ? new THREE.TorusGeometry(q.ring[0], q.ring[1], 4, q.ring[2] ?? 10, q.ring[3] ?? 2 * Math.PI) : new THREE.IcosahedronGeometry(q.ball![0], q.ball![1] ?? 1)
    if (q.stretch) g.scale(...q.stretch); if (q.rot) g.rotateX(q.rot[0]).rotateY(q.rot[1]).rotateZ(q.rot[2])
    g.translate(...q.at); const k = pos.length / 3, c = new THREE.Color(q.color), n = g.attributes.position.count
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b)
    if (g.index) for (const i of g.index.array) idx.push(k + i); else for (let i = 0; i < n; i++) idx.push(k + i)
    g.dispose()
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); b.setIndex(idx); return b
}

export type Spot3 = { at: P3; turn?: number; size?: number | P3 }
export function many(g: THREE.BufferGeometry, m: THREE.Material, spots: Spot3[], shadow = true) {
  const o = new THREE.InstancedMesh(g, m, Math.max(spots.length, 1)), d = new THREE.Object3D(); o.count = spots.length
  spots.forEach((s, i) => { d.position.set(s.at[0] - ORIGIN[0], s.at[1], s.at[2] - ORIGIN[1]); d.rotation.set(0, s.turn ?? 0, 0); Array.isArray(s.size) ? d.scale.set(...s.size) : d.scale.setScalar(s.size ?? 1); d.updateMatrix(); o.setMatrixAt(i, d.matrix) })
  o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; o.computeBoundingSphere(); return o
}
/** Repeatable pseudo-random numbers for decoration only. */
export function dice(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 } }
