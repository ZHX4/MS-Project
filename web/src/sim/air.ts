import { START } from './engine'
import { DOORWAY, type Day, type Faculty } from './types'

const { exp, max, min } = Math
/** CO2 after h hours with n people, fresh air q (m3/h) and volume v.  Same formula as src/faculty_sim/co2.py. */
export function co2(f: Faculty, n: number, q: number, h: number, v: number, c0 = f.co2.outdoor) { const eq = f.co2.outdoor + n * f.co2.per_student * 1e6 / q; return eq + (c0 - eq) * exp(-q * h / v) }
/** Smallest fresh-air flow that keeps the room at or below the limit for t hours. */
export function minVentilation(f: Faculty, n: number, v: number, t = 1.5) {
  const { outdoor, per_student, limit } = f.co2; let lo = 1e-6, hi = n * per_student * 1e6 / (limit - outdoor) + 1
  if (co2(f, n, lo, t, v) <= limit) return 0
  while (hi - lo > 1e-6) { const m = (lo + hi) / 2; if (co2(f, n, m, t, v) > limit) lo = m; else hi = m }
  return hi
}
export type RoomDay = { n: Uint16Array; closed: Float32Array; open: Float32Array }
/** People and CO2 in every room, minute by minute, for a simulated day. */
export function roomDays(f: Faculty, d: Day, minutes: number): RoomDay[] {
  const change = f.rooms.map(() => new Int32Array(minutes + 1))
  for (let i = 0; i < d.t0.length; i++) if (d.b[i] < 0 && d.a[i] < DOORWAY) { const c = change[d.a[i]], at = (t: number) => min(max(Math.round(t) - START, 0), minutes); c[at(d.t0[i])]++; c[at(d.t1[i])]-- }
  return f.rooms.map(([, kind], r) => {
    const n = new Uint16Array(minutes), closed = new Float32Array(minutes), open = new Float32Array(minutes), v = f.volume[kind] ?? f.co2.volume; let s = 0, c = f.co2.outdoor, o = f.co2.outdoor
    for (let t = 0; t < minutes; t++) { n[t] = s += change[r][t]; c = closed[t] = co2(f, s, f.co2.q_closed, 1 / 60, v, c); o = open[t] = co2(f, s, f.co2.q_open, 1 / 60, v, o) }
    return { n, closed, open }
  })
}
