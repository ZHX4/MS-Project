import * as THREE from 'three'
import type { Mesher } from './mesher'
import type { P2, P3 } from './plan'

/** How a wall ends: a neighbouring corner to join it to (mitre), `flush` at a door or window, or nothing: half a thickness longer, into the wall that it meets. */
export type End = P2 | 'flush' | undefined
/** An opening in a wall: from and to along it, bottom and top. */
export type Hole = { t0: number; t1: number; y0: number; y1: number }
type Solid = { q: P2[]; y0: number; y1: number; box: number[]; cap?: THREE.Material; lap: [boolean, boolean] }
/** Never drawn, only throws a shadow: the whole wall, also where it runs inside another one; without it the sun shines through the corners. */
const SHADE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
/** `LAP`: neighbouring pieces of one face lie over each other by this much, so that no light shows between them. */
/** `TIP`: the same at an outer corner, where two faces would only touch. */
const EPS = 2e-4, LAP = .0015, TIP = .0012

/** The walls of one floor as solids that are joined to each other: corners are mitred, faces inside another wall are left out, and each face
 *  gets the finish of the space that it looks into.  So no slit, no notch and no double face can appear where walls meet. */
export class Walls {
  private list: Solid[] = []; solid: number[][] = []; private filled: { c: P2; r: number; y0: number; y1: number }[] = []
  /** An opening that something else fills, so that the ends of the wall around it are never seen. */
  fill(c: P2, r: number, y0: number, y1: number) { this.filled.push({ c, r: r + .02, y0: y0 - .02, y1: y1 + .02 }) }
  private inFill(x: number, z: number, y: number) { return this.filled.some(f => y > f.y0 && y < f.y1 && Math.hypot(x - f.c[0], z - f.c[1]) < f.r) }
  /** `split`: heights at which the finish may change. */
  constructor(private finish: (x: number, z: number, y: number) => THREE.Material, private split: number[], private flat: (m: THREE.Material) => THREE.Material = m => m) {}
  look(x: number, z: number, y: number) { return this.finish(x, z, y) }
  /** A wall from a to b; `left` and `right` are its half thicknesses on the two sides (right: towards +z when it runs to +x). */
  add(a: P2, b: P2, y0: number, y1: number, half: number | [left: number, right: number], from?: End, to?: End, cap?: THREE.Material) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .004 || y1 - y0 < .004) return
    const [l, r] = typeof half === 'number' ? [half, half] : half, u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [u[1], -u[0]], ext = (l + r) / 2                    // n points to the left
    const end = (p: P2, e: End, s: 1 | -1): [P2, P2] => {
      if (e && e !== 'flush') { const M = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1, w: P2 = [(e[0] - p[0]) / M * s, (e[1] - p[1]) / M * s], k: P2 = [w[1], -w[0]], d = 1 + n[0] * k[0] + n[1] * k[1]; if (d > .35) { const m: P2 = [(n[0] + k[0]) / d, (n[1] + k[1]) / d]; return [[p[0] + m[0] * l, p[1] + m[1] * l], [p[0] - m[0] * r, p[1] - m[1] * r]] } }
      const x = e === 'flush' ? 0 : ext * s, c: P2 = [p[0] + u[0] * x, p[1] + u[1] * x]; return [[c[0] + n[0] * l, c[1] + n[1] * l], [c[0] - n[0] * r, c[1] - n[1] * r]]
    }
    const [a1, a2] = end(a, from, -1), [b1, b2] = end(b, to, 1), q = [a1, b1, b2, a2], X = q.map(p => p[0]), Z = q.map(p => p[1])
    this.list.push({ q, y0, y1, box: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)], cap, lap: [from === 'flush', to === 'flush'] }); if (y1 - y0 > .8) this.solid.push([...a, ...b, y0, y1])
  }
  /** A wall with openings. */
  pierced(a: P2, b: P2, y0: number, y1: number, half: number | [number, number], holes: Hole[], from?: End, to?: End, cap?: THREE.Material) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = (t: number): P2 => [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]; let t = 0, e: End = from
    for (const h of [...holes].sort((p, q) => p.t0 - q.t0)) { this.add(P(t), P(h.t0), y0, y1, half, e, 'flush', cap); this.add(P(h.t0), P(h.t1), y0, h.y0, half, 'flush', 'flush'); this.add(P(h.t0), P(h.t1), h.y1, y1, half, 'flush', 'flush', cap); t = h.t1; e = 'flush' }
    this.add(P(t), b, y0, y1, half, e, to, cap)
  }
  /** The part of the segment p-r that lies inside a solid; a shared face belongs to the first of the two. */
  private hidden(p: P2, r: P2, s: Solid, first: boolean): [number, number] | undefined {
    let t0 = 0, t1 = 1; const ex = r[0] - p[0], ez = r[1] - p[1]
    for (let i = 0; i < 4; i++) {
      const a = s.q[i], b = s.q[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < EPS) continue; const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, d0 = (p[0] - a[0]) * nx + (p[1] - a[1]) * nz, d1 = (r[0] - a[0]) * nx + (r[1] - a[1]) * nz
      if (Math.abs(d0) < EPS && Math.abs(d1) < EPS) { if (ez * nx - ex * nz > 0 && !first) return; continue }        // same plane: looking the same way, one of them stays; back to back, both go
      if (d0 >= -EPS && d1 >= -EPS) return; if (d0 > 0) t0 = Math.max(t0, d0 / (d0 - d1)); else if (d1 > 0) t1 = Math.min(t1, d0 / (d0 - d1)); if (t1 - t0 < 1e-6) return
    }
    return [t0, t1]
  }
  /** Writes the faces that can be seen.  Where a face ends at another wall it goes a little into it, so that the two never leave a line of light. */
  build(M: Mesher) {
    this.list.forEach((w, i) => {
      const near = this.list.map((s, j) => [s, j] as const).filter(([s, j]) => j !== i && s.box[0] < w.box[2] + .01 && s.box[2] > w.box[0] - .01 && s.box[1] < w.box[3] + .01 && s.box[3] > w.box[1] - .01 && s.y0 < w.y1 - EPS && s.y1 > w.y0 + EPS)
      const ys = [...new Set([w.y0, w.y1, ...this.split, ...near.flatMap(([s]) => [s.y0, s.y1])].filter(y => y >= w.y0 && y <= w.y1))].sort((a, b) => a - b).filter((y, k, l) => !k || y - l[k - 1] > EPS)
      w.q.forEach((p, k) => {
        const r = w.q[(k + 1) % 4], L = Math.hypot(r[0] - p[0], r[1] - p[1]); if (L < .005) return; const nx = (r[1] - p[1]) / L, nz = -(r[0] - p[0]) / L; let open: { t: [number, number][]; y0: number; y1: number } | undefined
        const flush = () => { if (open) for (const [a, b] of open.t) this.face(M, p, r, L, nx, nz, a - (a * L > .003 ? 3 * LAP / L : a * L >= .002 ? 0 : (k % 2 < 1 && w.lap[k ? 1 : 0] ? LAP : TIP) / L), b + ((1 - b) * L > .003 ? 3 * LAP / L : (1 - b) * L >= .002 ? 0 : (k % 2 < 1 && w.lap[k ? 0 : 1] ? LAP : TIP) / L), open.y0 - (open.y0 > w.y0 + EPS ? LAP : 0), open.y1 + (open.y1 < w.y1 - EPS ? LAP : 0)); open = undefined }
        for (let j = 1; j < ys.length; j++) {
          let left: [number, number][] = [[0, 1]]; const ym = (ys[j] + ys[j - 1]) / 2; if (k % 2 && this.inFill((p[0] + r[0]) / 2, (p[1] + r[1]) / 2, ym)) left = []
          for (const [s, m] of near) { if (s.y0 > ym || s.y1 < ym) continue; const h = this.hidden(p, r, s, m < i); if (h) left = left.flatMap(([a, b]) => ([[a, Math.min(b, h[0])], [Math.max(a, h[1]), b]] as [number, number][]).filter(([a, b]) => (b - a) * L > .0015)) }
          if (open && !this.split.includes(ys[j - 1]) && open.t.length === left.length && open.t.every((q, n) => Math.abs(q[0] - left[n][0]) < 1e-5 && Math.abs(q[1] - left[n][1]) < 1e-5)) open.y1 = ys[j]; else { flush(); open = { t: left, y0: ys[j - 1], y1: ys[j] } }
        }
        flush()
      })
      w.q.forEach((p, k) => { const r = w.q[(k + 1) % 4]; M.quad(SHADE, [r[0], w.y0, r[1]], [p[0], w.y0, p[1]], [p[0], w.y1, p[1]], [r[0], w.y1, r[1]]) }); const [a, b, c, d] = w.q, at = (p: P2, y: number): P3 => [p[0], y, p[1]], x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2, covered = (y: number) => near.some(([s]) => s.y0 < y - EPS && s.y1 > y + EPS && [a, b, c, d].every(p => [0, 1, 2, 3].every(i => { const u = s.q[i], v = s.q[(i + 1) % 4], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return ((p[0] - u[0]) * (v[1] - u[1]) - (p[1] - u[1]) * (v[0] - u[0])) / l < .002 })))
      if (!covered(w.y1) && !this.inFill(x, z, w.y1)) M.quad(w.cap ?? this.flat(this.finish(x, z, w.y1 + .02)), at(d, w.y1), at(c, w.y1), at(b, w.y1), at(a, w.y1)); if (!covered(w.y0) && !this.inFill(x, z, w.y0)) M.quad(this.flat(this.finish(x, z, w.y0 - .02)), at(a, w.y0), at(b, w.y0), at(c, w.y0), at(d, w.y0))
    })
    M.solid.push(...this.solid)
  }
  /** One face; where it passes from one space into another, the finish changes. */
  private face(M: Mesher, p: P2, r: P2, L: number, nx: number, nz: number, a: number, b: number, y0: number, y1: number) {
    const P = (t: number): P2 => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t], ym = (y0 + y1) / 2, mat = (t: number) => { const q = P(t); return this.finish(q[0] + nx * .03, q[1] + nz * .03, ym) }, ux = (r[0] - p[0]) / L, uz = (r[1] - p[1]) / L
    const put = (s: number, e: number, m: THREE.Material) => { const q = P(s), v = P(e), us = q[0] * ux + q[1] * uz, ue = v[0] * ux + v[1] * uz; M.quad(m, [v[0], y0, v[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [v[0], y1, v[1]], [ue, y0, us, y0, us, y1, ue, y1]) }
    const n = Math.max(1, Math.ceil((b - a) * L / .6)), S = (i: number) => a + (b - a) * (i + .5) / n; let s = a, m = mat(S(0))
    for (let i = 1; i < n; i++) { const k = mat(S(i)); if (k === m) continue; let u = S(i - 1), v = S(i); for (let j = 0; j < 12; j++) { const c = (u + v) / 2; if (mat(c) === m) u = c; else v = c } put(s, v, m); s = v; m = k } put(s, b, m)
  }
}
