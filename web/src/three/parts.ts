import { edge, LEVEL, type Opening, type P2, type P3, type Stair } from './plan'
import type { Materials } from './materials'
import type { Mesher } from './mesher'

/** The line moved sideways by d (to the right of its direction, seen from above). */
export function beside(l: P2[], d: number): P2[] {
  return l.map((q, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / L * d, q[1] + (b[0] - a[0]) / L * d] })
}
/** Railing along a line of points with their heights: steel posts, two thin bars and a wooden handrail.  Stops visitors. */
export function railing(M: Mesher, m: Materials, l: P2[], y: (i: number) => number, every = 2, high = .95) {
  const bar = (a: P3, b: P3, h: number, w: number, mat = m.iron) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / L * w, nz = (b[0] - a[0]) / L * w, q = (p: P3, s: number, u: number): P3 => [p[0] + s * nx, p[1] + h + u, p[2] + s * nz], t = w * 1.1
    M.quad(mat, q(a, 1, -t), q(b, 1, -t), q(b, 1, t), q(a, 1, t)); M.quad(mat, q(b, -1, -t), q(a, -1, -t), q(a, -1, t), q(b, -1, t)); M.quad(mat, q(a, 1, t), q(b, 1, t), q(b, -1, t), q(a, -1, t)); M.quad(mat, q(b, 1, -t), q(a, 1, -t), q(a, -1, -t), q(b, -1, -t)) }
  for (let i = 0; i < l.length; i++) {
    if (i % every === 0 || i === l.length - 1) M.box(m.iron, l[i][0] - .018, y(i) - .02, l[i][1] - .018, l[i][0] + .018, y(i) + high, l[i][1] + .018)
    const k = l[i + 1]; if (!k) continue; const a: P3 = [l[i][0], y(i), l[i][1]], b: P3 = [k[0], y(i + 1), k[1]]; for (const h of [.18, .56]) bar(a, b, h, .012); bar(a, b, high, .03, m.wood); M.solid.push([a[0], a[2], b[0], b[2], Math.min(a[1], b[1]), Math.max(a[1], b[1]) + 1])
  }
}
/** Points every `step` metres on a line of corners. */
const dense = (l: P2[], step: number): P2[] => l.flatMap((a, i): P2[] => { const b = l[i + 1]; if (!b) return [a]; const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n }, (_, k): P2 => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) })

/** The flights and the landing of one staircase between the floor at height y and the next one. */
export function drawStair(M: Mesher, m: Materials, s: Stair, y: number) {
  for (const f of s.flights) {
    const n = f.line.length - 1, h = (f.y1 - f.y0) / n, L = beside(f.line, f.half), R = beside(f.line, -f.half)
    for (let i = 0; i < n; i++) {
      const top = y + f.y0 + (i + 1) * h, k = .07 / Math.hypot(f.line[i + 1][0] - f.line[i][0], f.line[i + 1][1] - f.line[i][1]), mix = (a: P2, b: P2, s = 1): P2 => [a[0] + (b[0] - a[0]) * k * s, a[1] + (b[1] - a[1]) * k * s]
      M.prism(m.marble, [L[i], L[i + 1], R[i + 1], R[i]], Math.max(top - h - .17, y + .001), top, m.marble, f.y0 > 0 || i > 2); M.prism(m.nosing, [mix(L[i], L[i + 1], -.12), mix(L[i], L[i + 1]), mix(R[i], R[i + 1]), mix(R[i], R[i + 1], -.12)], top - .035, top + .006)
    }
    const at = (i: number) => y + f.y0 + Math.min(n, i + .5) * h; for (const side of [beside(f.line, f.half - .05), beside(f.line, .05 - f.half)]) railing(M, m, side, at)
  }
  for (const q of s.landings) {
    M.slab(m.marble, q.p, y + q.y); M.slab(m.white, q.p, y + q.y - .2, [], false); q.p.forEach((a, i) => { const b = q.p[(i + 1) % q.p.length], c: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; M.wall(m.marble, a, b, y + q.y - .2, y + q.y - .002, .03)
      if (!s.flights.some(f => [f.line[0], f.line[f.line.length - 1]].some(e => Math.hypot(e[0] - c[0], e[1] - c[1]) < f.half + .2))) railing(M, m, dense([a, b], .5), () => y + q.y) })
  }
}
/** Railings around the opening of a staircase in the floor above; where another flight goes up, its foot stays open. */
export function drawWell(M: Mesher, m: Materials, s: Stair, y: number, end = true) {
  s.well.forEach((a, i) => M.wall(m.white, a, s.well[(i + 1) % s.well.length], y - .3, y - .002, .04)); for (const r of end ? [...s.rails, ...s.top] : s.rails) railing(M, m, dense(r, .9), () => y, 1)
}

/** One leaf of a door: hinge at h, e points along the leaf.  A steel frame, glass above, a panel below; the big gates are of sheet steel with ribs. */
function leaf(M: Mesher, m: Materials, h: P2, e: P2, w: number, y0: number, y1: number, sheet: boolean, solid: boolean) {
  const at = (u: number): P2 => [h[0] + e[0] * u, h[1] + e[1] * u], bar = (u0: number, u1: number, a: number, b: number, mat = m.wine, t = .055) => M.wall(mat, at(u0), at(u1), a, b, t), keep = M.solid.length
  bar(0, .07, y0, y1); bar(w - .07, w, y0, y1); bar(0, w, y0, y0 + .1); bar(0, w, y1 - .08, y1)
  if (sheet) { bar(.05, w - .05, y0 + .05, y1 - .05, m.wineSheet, .025); for (const y of [.36, .68]) bar(.05, w - .05, y0 + (y1 - y0) * y, y0 + (y1 - y0) * y + .07); bar(w / 2 - .03, w / 2 + .03, y0, y1) }
  else { bar(.06, w - .06, y0 + .09, y0 + .82, m.wineSheet, .03); bar(.06, w - .06, y0 + .8, y0 + .88); bar(.06, w - .06, y0 + .88, y1 - .07, m.clear, .015); bar(w * .5 - .015, w * .5 + .015, y0 + .88, y1 - .07) }
  bar(w - .16, w - .12, y0 + .95, y0 + 1.15, m.aluminium, .13); M.solid.length = keep; if (solid) M.solid.push([...h, ...at(w), y0, y1])
}
/** Fills an opening of an outer wall from a to b: frame, threshold and two leaves that swing to the side of n. */
export function drawOpening(M: Mesher, m: Materials, o: Opening, u: P2, n: P2, y: number) {
  const s = o.at, p = (k: number): P2 => [s[0] + u[0] * k, s[1] + u[1] * k], T = .34; if (o.leaves === 'none') { for (const k of [-1, 1]) M.wall(m.frame, p(k * o.half - .05), p(k * o.half + .05), y, y + o.top, .44); M.wall(m.frame, p(-o.half), p(o.half), y + o.top - .1, y + o.top, .44); return }
  const big = o.half > 1.5; for (const k of [-1, 1]) M.wall(m.wine, p(k * (o.half - .04) - .04), p(k * (o.half - .04) + .04), y, y + o.top, T); M.wall(m.wine, p(-o.half), p(o.half), y + o.top - .08, y + o.top, T); M.wall(m.stone, p(-o.half), p(o.half), y - .1, y + .012, .5)
  const a = o.leaves === 'closed' ? 0 : big ? 2.92 : 1.75, w = o.half - .07; for (const k of [-1, 1]) { const c = Math.cos(a), i = Math.sin(a), e: P2 = [-k * u[0] * c + n[0] * i, -k * u[1] * c + n[1] * i], g = p(k * w), out = o.leaves === 'closed' ? 0 : .2; leaf(M, m, [g[0] + n[0] * out, g[1] + n[1] * out], e, w - .012, y + .03, y + o.top - .1, big, !big || o.leaves === 'closed') }
}
/** Openings that lie on the wall from a to b. */
export const onWall = (l: Opening[], a: P2, b: P2) => l.filter(o => edge(o.at[0], o.at[1], [a, b]) < .3)
