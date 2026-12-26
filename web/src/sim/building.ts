import type { Faculty, Place } from './types'

export type Leg = { link: string; metres: number; from: Place; to: Place }
export type Route = { metres: number; legs: Leg[] }
export const key = (p: Place) => `${p[0]}:${p[1]}`
export const DOOR = 'plaza-hall'

/** Corridors, stairs and shortest routes.  Same rules as src/faculty_sim/building.py. */
export class Building {
  private graph = new Map<string, Leg[]>()
  private memo = new Map<string, Route>()
  constructor(private f: Faculty, private agronomy: number) {
    const b = f.building, at = (n: string) => b.nodes[n]
    const add = (a: Place, c: Place, link: string, metres: number) => {
      for (const [x, y] of [[a, c], [c, a]] as [Place, Place][]) this.graph.set(key(x), [...(this.graph.get(key(x)) ?? []), { link, metres, from: x, to: y }])
    }
    for (const l of b.links) {
      const p = [at(l.from), ...(l.via ?? []), at(l.to)]
      const d = l.metres ?? p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)
      add([l.from, 0], [l.to, 0], `${l.from}-${l.to}`, l.from === 'agronomy' ? this.agronomy : d)
    }
    for (const n of b.stairs) for (const s of [1, -1]) add([n, 0], [n, s], `${n} ${s > 0 ? 'upstairs' : 'downstairs'}`, b.stair_m)
  }
  placeOf(room: string, type = 1): Place {
    const r = this.f.building.rooms[room]
    return r ? [r[0], r[1]] : ['de', type === 2 ? 1 : 0]
  }
  route(a: Place, b: Place): Route {
    if (key(a) === key(b)) return { metres: 0, legs: [] }
    const id = key(a) + '>' + key(b), known = this.memo.get(id)
    if (known) return known
    const open: { d: number; at: Place; legs: Leg[] }[] = [{ d: 0, at: a, legs: [] }], seen = new Set<string>()
    while (open.length) {
      open.sort((x, y) => x.d - y.d)
      const { d, at, legs } = open.shift()!, k = key(at)
      if (k === key(b)) { const r = { metres: d, legs }; this.memo.set(id, r); return r }
      if (seen.has(k) || (at[0] === 'garden' && k !== key(a))) continue
      seen.add(k)
      for (const l of this.graph.get(k)!) if (!seen.has(key(l.to))) open.push({ d: d + l.metres, at: l.to, legs: [...legs, l] })
    }
    throw new Error(`no way from ${key(a)} to ${key(b)}`)
  }
}

/** Dhuhr, Asr and Maghrib in minutes after midnight, from the position of the sun. */
export function prayerTimes(iso: string, plusDays = 0, lat = 36.1995, lon = 5.3605, tz = 1) {
  const rad = Math.PI / 180, { sin, cos, tan, atan, atan2, asin, acos, abs } = Math, mod = (a: number, b: number) => ((a % b) + b) % b
  const n = Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2000, 0, 1)) / 864e5) + plusDays
  const m = mod(357.529 + .98560028 * n, 360) * rad, q = mod(280.459 + .98564736 * n, 360)
  const l = (q + 1.915 * sin(m) + .02 * sin(2 * m)) * rad, e = (23.439 - 3.6e-7 * n) * rad
  const ra = mod(atan2(cos(e) * sin(l), cos(l)) / rad, 360) / 15, dec = asin(sin(e) * sin(l))
  const eot = mod(q / 15 - ra + 12, 24) - 12, noon = 12 + tz - lon / 15 - eot, f = lat * rad
  const hour = (alt: number) => acos((sin(alt) - sin(f) * sin(dec)) / (cos(f) * cos(dec))) / rad / 15
  return [noon, noon + hour(atan(1 / (1 + tan(abs(f - dec))))), noon + hour(-.833 * rad)].map(t => Math.round(600 * t) / 10)
}
