import type { Building, Leg } from '../sim/building'
import { DOORWAY, SPOT, type Faculty, type Place } from '../sim/types'
import { AMPHIS, BASINS, BC, BENCHES, BOLLARDS, clear, BC_HIGH, DE, edge, FIXTURES, FLOORS, FOYER_A, FOYER_F, GATES, groundY, HALL, HEX, inside, JK, LAMPS, LANDING_OBSTACLES, LANDINGS, levelY, LINK, NODES, OBSTACLES, onStairs, queue, RECESS, segment, SERVICES, STAIRS, toRect, WAYS, type Amphi, type Fixture, type P2, type P3, type Point, type Rect, type Service } from './plan'
import { ED_DOOR, ED_FROM_GATE, ED_FROM_STAIRS } from './campus'
export * from './plan'

export type Side = 'n' | 's' | 'e' | 'w'
/** The teaching wall of a room.  Board, desk, teacher, rows, seats and steps all use this one frame, so they cannot disagree.
 *  A point is given by its distance `t` from the wall and `v` along it. */
export type Front = { o: P2; d: P2; r: P2; depth: number; v0: number; v1: number; board: [v: number, width: number]; turn: number }
/** Somewhere to be: position, direction (turn 0 looks north, -z), posture and the way from the door. */
export type Seat = { at: P3; turn: number; posture: 1 | 2 | 3; way: P4[]; length: number }
export type P4 = [x: number, y: number, z: number, half: number]
/** A room of the 3D model.  Its place inside the block is drawn by hand by the team or by us; its block and floor come from data/building.json.
 *  `p` is the outline: a rectangle, or one with a cut corner.  `out` points from the door into the corridor. */
export type Cell = Rect & { label: string; room: number; kind: string; floor: number; block: 'bc' | 'de' | 'a' | 'f'; p: P2[]; cut: boolean; door: P2; side: Side; out: P2; hall: P2[]; need: number; /** The floor inside its walls: the outline, extended to the outer wall of the block where nothing else lies between. */ region: P2[]; /** Where the wall with the board stands, if the outer wall lies further back. */ screen?: [P2, P2]; front: Front; rows?: Rows; seats: Seat[]; chairs: number }
export const inCell = (c: Cell, x: number, z: number) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && (!c.cut || inside([x, z], c.p))

type Strip = { along: 'x' | 'z'; from: number; to: number; a: number; b: number; side: Side; hall: (d: P2) => P2[] }
// blocks D and E: strips of rooms next to a corridor; `side` is the wall with the doors
const STRIPS: Strip[] = [
  { along: 'x', from: .24, to: 38, a: 67.9, b: 78.4, side: 's', hall: d => [[40.5, 80], [d[0], 80]] },
  { along: 'x', from: 6.68, to: 38, a: 81.6, b: 93.6, side: 'n', hall: d => [[40.5, 80], [d[0], 80]] },
  { along: 'z', from: 93.6, to: 114.1, a: 28.8, b: 39, side: 'e', hall: d => [[40.5, 80], [40.5, d[1]]] },
  { along: 'z', from: 85, to: 121.2, a: 42, b: 52.7, side: 'w', hall: d => [[40.5, 80], [40.5, d[1]]] },
]
const COUNTS: Record<string, number[]> = { 'de1': [9, 8, 4, 8], 'de0': [3, 2, 1, 2], 'de-1': [2, 2, 1, 2] }
/** Blocks B and C, as corrected by the team on pictures of this model: name, x0, z0, x1, z1, wall with the door, place of the door on it.
 *  Without a place, the door is in the cut south-west corner.  Rooms without a name exist, but their number is not known. */
type Plan = [name: string, x0: number, z0: number, x1: number, z1: number, side: Side, door?: number]
const MEN = "Men's prayer room", WOMEN = "Women's prayer room", LIB = 'Small library'
export const UNKNOWN = 'Room, number unknown'
const BC_ROOMS: Record<number, Plan[]> = {
  [-1]: [['S17', 150, 5.94, 160, 15.4, 'e', 14.6], ['S18', 150, 15.4, 160, 23.2, 'e', 16.7], ['S19', 150, 23.2, 160, 31, 'e', 24.5], ['S20', 150, 31, 160, 38.8, 'e', 32.3], [UNKNOWN, 160, 6.3, 174.6, 13.8, 's', 161.6], ['S23', 163, 13.8, 174.4, 20.9, 'w', 15.2], ['S25', 163, 20.9, 174.4, 27.9, 'w', 22.2], ['S26', 163, 27.9, 174.4, 35, 'w', 29.2],
    [LIB, 167, 35, 176.4, 45, 's'], ['S31', 176.4, 35, 186, 45, 's', 177.7], ['S32', 186, 35, 192.1, 45, 's', 187.3], [MEN, 168.5, 48.6, 176, 58.6, 'n', 170.2], ['S60', 176, 48.6, 183, 58.6, 'n', 177.3], [UNKNOWN, 183, 48.6, 190.8, 58.6, 'n', 184.3], ['S30', 190.8, 48.6, 203.8, 58.6, 'n', 192.1]],
  0: [['S-Sout', 150, 5.94, 161.4, 24.6, 'e', 22.9], ['S01', 150, 24.6, 161.4, 33.1, 'e', 31.6], ['S02', 150, 33.1, 161.4, 38.8, 'e', 37.1], ['S03', 169, 6.1, 174.75, 14, 'w', 11.6], ['S04', 169, 22.9, 174.75, 35, 'w', 28.7],
    ['S06', 167.6, 35, 177.9, 45, 's'], ['S07', 177.9, 35, 185.5, 45, 's', 180.9], ['S05', 185.5, 35, 192.1, 45, 's', 188.4], [UNKNOWN, 196.4, 35, 203.8, 45, 's', 201.8], ['S09', 168.5, 48.6, 176.8, 58.6, 'n', 172.4], ['S10', 176.8, 48.6, 185.3, 58.6, 'n', 180.3], ['S16', 185.3, 48.6, 193.2, 58.6, 'n', 189], [UNKNOWN, 193.2, 48.6, 203.8, 58.6, 'n', 196.8]],
  1: [['L01', 150, 5.94, 160, 13.6, 'e', 12.8], ['L02', 150, 13.6, 160, 18.6, 'e', 14.9], ['L03', 150, 18.6, 160, 23.6, 'e', 19.9], ['L04', 150, 23.6, 160, 28.6, 'e', 24.9], ['L05', 150, 28.6, 160, 33.6, 'e', 29.9], ['L07', 163, 13.9, 174.4, 20.9, 'w', 15.2], ['L08', 163, 20.9, 174.4, 27.9, 'w', 22.2], ['L09', 163, 27.9, 174.4, 35, 'w', 29.2],
    ['L10', 167, 35, 175, 45, 's'], ['L11', 175, 35, 183, 45, 's', 176.3], ['L12', 183, 35, 192.1, 45, 's', 184.3], ['L13', 196.4, 35, 203.8, 45, 's', 197.7], [WOMEN, 168.5, 48.6, 175.6, 58.6, 'n', 170.2], ...['L15', 'L17', 'L25', 'L06', 'L14'].map((n, i): Plan => [n, 175.6 + i * 5.64, 48.6, 181.24 + i * 5.64, 58.6, 'n', 176.8 + i * 5.64])],
}
const CUT = 1.7, JUNCTION: Record<string, P2> = { bc: [161.5, 46.8], de: [40.5, 80] }
/** Direction of Mecca from Setif, 103 degrees from the north, in the axes of the plan. */
export const QIBLA = (103.3 + 4.7) * Math.PI / 180
const OUT: Record<Side, P2> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }
/** Amphitheatre: rise and depth of a row, first row, and the flat aisle at the level of the doors. */
const DROP = .14, ROW = .85, FIRST = 3.6, SIDE = 6.75

export const at = (f: Front, t: number, v: number): P2 => [f.o[0] + f.d[0] * t + f.r[0] * v, f.o[1] + f.d[1] * t + f.r[1] * v]
export const local = (f: Front, p: P2): [t: number, v: number] => { const x = p[0] - f.o[0], z = p[1] - f.o[1]; return [x * f.d[0] + z * f.d[1], x * f.r[0] + z * f.r[1]] }
const span = (a: P3 | P4, b: P3 | P4) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
export const lengthOf = (p: (P3 | P4)[]) => p.slice(1).reduce((s, q, i) => s + span(p[i], q), 0)

/** Where the board goes: on the side wall next to the door, or, in narrow rooms, beside the door. */
function frontOf(c: Pick<Cell, 'x0' | 'x1' | 'z0' | 'z1' | 'door' | 'side' | 'kind'>): Front {
  const long = c.side === 'n' || c.side === 's', w = long ? c.x1 - c.x0 : c.z1 - c.z0
  const W = c.x1 - c.x0, D = c.z1 - c.z0, wall: Side = w >= 8 || (long ? D : W) < 7 ? (long ? 'w' : 'n') : c.side, xm = (c.x0 + c.x1) / 2, zm = (c.z0 + c.z1) / 2
  const [o, d, r, depth, half]: [P2, P2, P2, number, number] = wall === 'n' ? [[xm, c.z0], [0, 1], [1, 0], D, W / 2] : wall === 's' ? [[xm, c.z1], [0, -1], [1, 0], D, W / 2] : wall === 'w' ? [[c.x0, zm], [1, 0], [0, 1], W, D / 2] : [[c.x1, zm], [-1, 0], [0, 1], W, D / 2]
  const f: Front = { o, d, r, depth, v0: -half, v1: half, board: [0, Math.min(3.6, 2 * half - 1.6)], turn: Math.atan2(d[0], d[1]) }
  if (wall === c.side) { const v = local(f, c.door)[1], [a, b] = v > 0 ? [-half + .3, v - .85] : [v + .85, half - .3]; f.board = [(a + b) / 2, Math.min(3.6, b - a)] }
  return f
}
/** Length of bench for one student in the science labs. */
export const ELBOW = .51

// ---- amphitheatres: the stage lies across the outer corner, the rows rise from it to a flat aisle at the doors, and further behind it
/** y: height of the row; seats[0] on the side of negative v, seats[1] on the other one: stretches of the bench. */
export type Row = { t: number; y: number; seats: [number, number][][] }
export type Rows = { list: Row[]; flat: P2; stage: number; first: number; cross: [left: number, right: number, wide: number]; reach: (t: number, s: number) => number }
function rowsOf(a: Amphi, f: Front): Rows {
  const [td] = local(f, a.door), back = f.depth - td < 1.2, flat: P2 = back ? [td - 1.6, f.depth + .1] : [td - 1.65, td + .75], n = Math.floor((flat[0] - FIRST) / ROW), t0 = flat[0] - n * ROW
  const reach = (t: number, s: number) => { let v = 0; for (; v < 22; v += .05) { const q = at(f, t, s * (v + .05)); if (!inside(q, a.p) || edge(...q, a.p) < .34) break } return v }
  const list: Row[] = [], cross: [number, number, number] = [-1, -1, a.wide ? 1 : 0], ta = (flat[0] + Math.min(flat[1], td)) / 2, side = a.wide ? 99 : SIDE, open = (t: number, s: number) => reach(t, s) > SIDE + .3; for (const [i, s] of [-1, 1].entries()) if (!a.wide && !open(ta, s)) for (let k = n - 1; k >= 0; k--) if (open(t0 + k * ROW + .1, s) && open(t0 + (k + 1) * ROW, s)) { cross[i] = k; break }
  const row = (t: number, y: number, k: number) => { const seats = [-1, 1].map((s, i) => { const R = Math.min(reach(t + .06, s), reach(t + .8, s)), l: [number, number][] = []; if (cross[i] === k && k < n) return l
    const put = (a: number, b: number) => { const m = Math.floor((b - a) / .475 + .01); if (m > 1) l.push([a, a + m * .475]) }; put(.66, Math.min(R, side - .52)); if (k < n || cross[i] < 0 && open(ta, s) && open(t, s)) put(side + .52, R); return l }); list.push({ t, y, seats }) }
  for (let k = 0; k < n; k++) row(t0 + k * ROW, (k + 1 - n) * DROP, k); if (!back) for (let k = 0, t = flat[1]; t + ROW + .1 < f.depth; k++, t += ROW) row(t, (k + 1) * DROP, n + k)
  return { list, flat, stage: -n * DROP, first: t0, cross, reach }
}
export const stageOf = (c: Pick<Cell, 'rows'>) => c.rows!.stage

export class Layout {
  cells: Cell[] = []; byRoom = new Map<number, Cell>(); byLabel = new Map<string, Cell>(); private slots = new Map<string, Seat[]>()
  constructor(public f: Faculty) {
    const index = new Map(f.rooms.map((r, i) => [r[0], i])), list = (b: string, n: number) => f.rooms.map(r => r[0]).filter(r => f.building.rooms[r]?.[0] === b && f.building.rooms[r][1] === n)
    const need = this.needs(), box = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
    const kind = (name: string) => name === '?' ? 'science_lab' : index.has(name) ? f.rooms[index.get(name)!][1] : name.includes('prayer') ? 'prayer' : name === LIB ? 'library' : 'classroom', about = (name: string) => ({ label: name, room: index.get(name) ?? -1, need: need[index.get(name) ?? -1] ?? 0, kind: kind(name) })
    for (const n of [1, 0, -1]) {
      const known = list('bc', n), drawn = BC_ROOMS[n].map(r => r[0]).filter(r => index.has(r)); if (known.length !== drawn.length || known.some(k => !drawn.includes(k))) throw new Error(`bc${n}: the drawing has other rooms than the plan`)
      for (const [name, x0, z0, x1, z1, side, d] of BC_ROOMS[n]) {
        const cut = d === undefined, q = CUT / 2, door: P2 = cut ? [x0 + q, z1 - q] : side === 'e' ? [x1, d] : side === 'w' ? [x0, d] : side === 's' ? [d, z1] : [d, z0], out: P2 = cut ? [-Math.SQRT1_2, Math.SQRT1_2] : OUT[side], lane = n ? 161.5 : 164.4, front: P2 = [door[0] + out[0] * 1.35, door[1] + out[1] * 1.35]
        const hall: P2[] = cut ? [JUNCTION.bc, front] : side === 'e' || side === 'w' ? [JUNCTION.bc, ...(n ? [] : [[lane, 41.5] as P2]), [lane, door[1]], ...(n ? [] : [front])] : z0 < 10 ? [JUNCTION.bc, [161.5, 15.2]] : [JUNCTION.bc, [door[0], 46.8]]
        this.add({ ...about(name), x0, x1, z0, z1, p: cut ? [[x0, z0], [x1, z0], [x1, z1], [x0 + CUT, z1], [x0, z1 - CUT]] : box(x0, z0, x1, z1), cut, block: 'bc', floor: n, side, out, door, hall })
      }
      const names = [...list('de', n), ...(n === 1 ? ['?'] : [])]; let i = 0
      for (const [k, s] of STRIPS.entries()) {
        // rooms that hold more people get more of the length of their strip
        const own = names.slice(i, i += COUNTS['de' + n][k]), size = own.map(x => Math.min(60, Math.max(22, need[index.get(x)!] || 0))), total = size.reduce((p, q) => p + q, 0); let u = s.from
        own.forEach((name, j) => {
          const w = 3.65 + (s.to - s.from - 3.65 * own.length) * (size[j] - 15) / (total - 15 * own.length), u0 = u, u1 = u += w, m = u0 + Math.min(1.3, w / 2)
          const r = s.along === 'x' ? { x0: u0, x1: u1, z0: s.a, z1: s.b } : { x0: s.a, x1: s.b, z0: u0, z1: u1 }, door: P2 = s.side === 'e' ? [r.x1, m] : s.side === 'w' ? [r.x0, m] : s.side === 's' ? [m, r.z1] : [m, r.z0]
          this.add({ ...about(name), ...r, p: box(r.x0, r.z0, r.x1, r.z1), cut: false, block: 'de', floor: n, side: s.side, out: OUT[s.side], door, hall: s.hall(door) })
        })
      }
      if (i !== names.length) throw new Error(`de${n}: ${names.length} rooms for ${i} places`)
    }
    for (const a of AMPHIS) { const x = a.p.map(q => q[0]), z = a.p.map(q => q[1]); this.add({ ...about(a.label), block: a.block, floor: 0, p: a.p, cut: true, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z), side: 's', out: a.out, door: a.door, hall: a.hall }, a) }
    for (const c of this.cells) if ((c.block === 'bc' || c.block === 'de') && !c.cut) {
      c.region = this.fill(c.p, c.floor, c.block); const f = c.front, t = c.region.map(q => local(f, q)); if (Math.min(...t.map(q => q[0])) > -.12) continue
      const hit = t.flatMap(([a, v], i) => { const [b, w] = t[(i + 1) % t.length]; return a * b < 0 ? [v + (w - v) * a / (a - b)] : Math.abs(a) < 1e-9 ? [v] : [] }); c.screen = [at(f, 0, Math.min(...hit)), at(f, 0, Math.max(...hit))]
    }
    for (const s of SERVICES) if (['head', 'servers', 'clubs', 'labs', 'unknown', 'wc'].includes(s.kind)) this.regions.set(s, this.fill(s.p, s.floor, 'bc'))
    this.waiting()
  }
  /** The floors of the rooms that are not in the timetable. */
  regions = new Map<Service, P2[]>()
  /** Extends a rectangle on each side to the outer wall, if that is near and nothing else lies between, and cuts it with the outline of the block. */
  private fill(p: P2[], floor: number, block: 'bc' | 'de'): P2[] {
    const X = p.map(q => q[0]), Z = p.map(q => q[1]), r: Rect = { x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }, poly = block === 'de' ? DE : floor === 1 ? BC_HIGH.p : BC, R = 1.35, out = { ...r }
    const others: Rect[] = [...this.cells.filter(c => c.floor === floor && c.block === block).map(c => c.p), ...SERVICES.filter(s => s.floor === floor && s.kind !== 'library').map(s => s.p), ...Object.values(STAIRS).filter(s => s.block === block).map(s => s.well)].filter(q => q !== p).map(q => ({ x0: Math.min(...q.map(v => v[0])), x1: Math.max(...q.map(v => v[0])), z0: Math.min(...q.map(v => v[1])), z1: Math.max(...q.map(v => v[1])) }))
    for (const [k, s] of [['x0', -1], ['x1', 1], ['z0', -1], ['z1', 1]] as ['x0' | 'x1' | 'z0' | 'z1', number][]) {
      const strip = { ...r }, inner = k === 'x0' ? 'x1' : k === 'x1' ? 'x0' : k === 'z0' ? 'z1' : 'z0'; strip[inner] = r[k]; strip[k] = r[k] + s * R; if (others.some(o => o.x0 < strip.x1 - .02 && o.x1 > strip.x0 + .02 && o.z0 < strip.z1 - .02 && o.z1 > strip.z0 + .02)) continue
      const at = [.08, .5, .92].filter(t => !inside(k[0] === 'x' ? [strip[k], r.z0 + (r.z1 - r.z0) * t] : [r.x0 + (r.x1 - r.x0) * t, strip[k]], poly)); if (at.length < 2) continue
      let far = 0; for (const t of [.15, .38, .62, .85]) for (let e = 0; e <= R; e += .02) { const d = r[k] + s * e; if (!inside(k[0] === 'x' ? [d, r.z0 + (r.z1 - r.z0) * t] : [r.x0 + (r.x1 - r.x0) * t, d], poly)) { far = Math.max(far, e); break } } out[k] = r[k] + s * Math.min(R, far + .25)
    }
    let q = poly; for (const [i, v, s] of [[0, out.x0, 1], [0, out.x1, -1], [1, out.z0, 1], [1, out.z1, -1]] as [0 | 1, number, number][]) { const n: P2[] = []; q.forEach((a, j) => { const b = q[(j + 1) % q.length], da = (a[i] - v) * s, db = (b[i] - v) * s; if (da >= 0) n.push(a); if (da * db < 0) { const t = da / (da - db); n.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) } }); q = n }
    return q.filter((a, j) => Math.hypot(a[0] - q[(j + 1) % q.length][0], a[1] - q[(j + 1) % q.length][1]) > .01)
  }
  /** Most students that the timetable puts into a room at the same time. */
  private needs() {
    const size = new Map(this.f.programmes.map(([c, n, g]) => [c, n / g])), sum = new Map<string, number>(), out = this.f.rooms.map(() => 0)
    for (const [k, plan] of Object.entries(this.f.plans)) for (const [d, s, , r] of plan) { const id = `${d}|${s}|${r}`, n = (sum.get(id) ?? 0) + (size.get(k.split('|')[0]) ?? 0); sum.set(id, n); out[r] = Math.max(out[r], n) }
    return out
  }
  private add(q: Omit<Cell, 'front' | 'seats' | 'chairs' | 'region'>, amphi?: Amphi) {
    let front: Front; if (amphi) { const d = amphi.axis, half = amphi.wide ? 6 : RECESS; front = { o: amphi.front, d, r: [-d[1], d[0]], depth: 0, v0: -half, v1: half, board: [0, 4], turn: Math.atan2(d[0], d[1]) }; front.depth = Math.max(...amphi.p.map(p => local(front, p)[0])) } else front = frontOf(q)
    const c: Cell = { ...q, region: AMPHIS.find(a => a.label === q.label)?.shell ?? q.p, front, rows: amphi && rowsOf(amphi, front), seats: [], chairs: 0 }, all = this.places(c); c.chairs = all[0].length; c.seats = all.flat()
    // people spread over the rows instead of filling them one by one, but the front fills first
    if (c.kind === 'amphi' || c.kind === 'classroom') { const n = c.chairs, r = (i: number) => { const v = Math.sin(i * 12.9898 + c.x0 * 7.3) * 43758.5453; return v - Math.floor(v) }, t = c.seats.map(s => local(c.front, [s.at[0], s.at[2]])[0]), k = c.kind === 'amphi' ? 9 : 2.5, o = c.seats.slice(0, n).map((_, i) => i).sort((a, b) => t[a] + r(a) * k - t[b] - r(b) * k); c.seats = [...o.map(i => c.seats[i]), ...c.seats.slice(n)] }
    this.cells.push(c); if (c.room >= 0) this.byRoom.set(c.room, c); if (!this.byLabel.has(c.label)) this.byLabel.set(c.label, c)
  }

  /** Height of the floor of an amphitheatre: the stage lies below, the rows rise to the flat aisle at the doors and on behind it. */
  static step(c: Cell, x: number, z: number) { const [t] = local(c.front, [x, z]), r = c.rows!; if (t < r.first) return r.stage; if (t >= r.flat[0] - .001 && t < r.flat[1]) return 0; let y = r.stage; for (const q of r.list) if (q.t <= t + .001) y = q.y; return y }

  /** Seats, then places to stand when all seats are taken. */
  private places(c: Cell): [Seat[], Seat[]] {
    const f = c.front, y = levelY(c.floor), sit: Seat[] = [], stand: Seat[] = [], [td, vd] = local(f, c.door), out = c.out, enter: P2 = [c.door[0] - out[0] * .75, c.door[1] - out[1] * .75]
    const way = (...q: P4[]): P4[] => [[c.door[0], y, c.door[1], c.kind === 'amphi' ? .7 : .4], [enter[0], y, enter[1], c.kind === 'amphi' ? .7 : .4], ...q], put = (l: Seat[], p: P3, turn: number, posture: 1 | 2 | 3, w: P4[]) => { const q = way(...w, [...p, 0]); l.push({ at: p, turn, posture, way: q, length: lengthOf(q) }) }
    const P = (t: number, v: number, h: number, yy = y): P4 => { const p = at(f, t, v); return [p[0], yy, p[1], h] }, Q = (t: number, v: number, yy = y): P3 => { const p = at(f, t, v); return [p[0], yy, p[1]] }
    if (c.kind === 'amphi') {
      const r = c.rows!, ta = (r.flat[0] + Math.min(r.flat[1], td)) / 2 + .05, y0 = (t: number) => Layout.step(c, ...at(f, t, 0)), direct = [-1, 1].map((_, i) => r.cross[i] < 0)
      for (const q of r.list) q.seats.forEach((l, i) => { const s = i ? 1 : -1; for (const [a, b] of l) for (let v = a + .2375; v < b - .1; v += .475) {
        const t = q.t + .62, side = r.cross[2] === 0 && v > 3.6 && (v > SIDE || direct[i] && r.reach(t, s) > SIDE + .3), w: P4[] = []
        if (!side) w.push(P(ta, 0, .42), P(t, 0, .42, q.y)); else if (direct[i]) w.push(P(ta, s * SIDE, .3), P(t, s * SIDE, .3, q.y)); else { const tc = r.list[r.cross[i]].t + .5; w.push(P(ta, 0, .42), P(tc, 0, .42, y0(tc)), P(tc, s * SIDE, .3, y0(tc)), P(t, s * SIDE, .3, q.y)) }
        put(sit, Q(t, s * v, q.y), f.turn, 2, w) } })
      // who finds no seat stands along the flat aisle, clear of the door
      for (const t of [r.flat[0] + .3, Math.min(r.flat[1], td) - .42]) for (const s of [-1, 1]) for (let v = 1.5; v < r.reach(t, s) - .05; v += .56) { const p = at(f, t, s * v); if (Math.hypot(p[0] - c.door[0], p[1] - c.door[1]) > 1.9) put(stand, [p[0], y, p[1]], f.turn, 1, [P(ta, s * v, .1)]) }
      return [sit, stand]
    }
    if (c.kind === 'prayer') {
      // rows across the direction of prayer; everybody faces the same way
      const d: P2 = [Math.sin(QIBLA), -Math.cos(QIBLA)], r: P2 = [-d[1], d[0]], xm = (c.x0 + c.x1) / 2, zm = (c.z0 + c.z1) / 2, turn = Math.atan2(-d[0], -d[1]), R = 12
      for (let a = -R; a < R; a++) for (let b = -R * 1.6; b < R * 1.6; b++) { const x = xm - d[0] * a * 1.12 + r[0] * b * .62, z = zm - d[1] * a * 1.12 + r[1] * b * .62; if (x < c.x0 + .5 || x > c.x1 - .5 || z < c.z0 + .5 || z > c.z1 - .5 || Math.hypot(x - c.door[0], z - c.door[1]) < 1.7) continue; put(sit, [x, y, z], turn, 3, []) }
      sit.sort((a, b) => (b.at[0] * d[0] + b.at[2] * d[1]) - (a.at[0] * d[0] + a.at[2] * d[1])); return [sit, stand]
    }
    if (c.kind === 'library') {
      for (const [x, z] of LIBRARY(c).tables) for (const [i, j] of [[-.42, -1], [.42, 1], [.42, -1], [-.42, 1]]) put(sit, [x + i, y, z + j * .66], j > 0 ? 0 : Math.PI, 2, [[x - 1.1, y, z - 1, .3], [x + i, y, z + j * 1.0, 0]])
      return [sit, stand]
    }
    const lane = td > f.depth / 2 ? 1.75 : Math.max(1.35, Math.min(td, 1.8)), back = f.depth - .4, side = c.cut ? [enter[0], y, enter[1], .3] as P4 : td < .1 ? P(lane, vd, .3) : P(Math.min(td, lane), vd > 0 ? f.v1 - .75 : f.v0 + .75, .3)
    if (c.kind === 'science_lab') {
      // long benches with students on both sides, as on the photograph
      const w = f.v1 - f.v0, isles = w > 9 ? 3 : w > 4.9 ? 2 : 1, n = Math.floor((f.depth - 2.95) / ELBOW)
      for (let i = 0; i < n; i++) for (let k = 0; k < isles; k++) for (const s of [-1, 1]) { const v = f.v0 + w * (k + .5) / isles + s * .92, t = 2.4 + (i + .5) * ELBOW, p = Q(t, v); put(sit, p, Math.atan2(s * f.r[0], s * f.r[1]), i % 3 === 2 ? 1 : 2, [side, P(lane, v + s * .28, .2), P(t, v + s * .28, 0)]) }
    } else {
      const lab = c.kind === 'computer_lab', least = lab ? 1.09 : .92, first = lab ? 2.4 : 2.75, w = f.v1 - f.v0 - .3, unit = lab ? .64 : .56, gap = .58, per = lab ? 3 : 2
      const blocks = Math.max(1, Math.floor((w + .001) / (per * unit + gap))), odd = Math.floor((w - blocks * (per * unit + gap)) / unit), widths = Array.from({ length: blocks }, (_, i) => per + (blocks < 2 ? odd : i < odd ? 1 : 0)), used = widths.reduce((s, q) => s + q * unit, 0), g = (w - used) / blocks
      // the rows fill the room down to the back wall; in a very deep one they stand a little further apart
      const free = f.depth - first - (lab ? 1.4 : 1.5), rows = Math.min(Math.floor(free / least) + 1, Math.ceil((lab ? 60 : 160) / widths.reduce((s, q) => s + q, 0))), pitch = rows > 1 ? Math.min(least * 1.35, free / (rows - 1)) : least
      for (let row = 0; row < rows; row++) { let v = f.v0 + .2; for (const q of widths) { v += g; for (let i = 0; i < q; i++) { const vs = v + (i + .5) * unit, t = first + row * pitch + .5; put(sit, Q(t, vs), f.turn, 2, [side, P(lane, v - g / 2, .22), P(t + .02, v - g / 2, .22)]) } v += q * unit } }
    }
    for (let v = f.v0 + .45; v < f.v1 - .3; v += .56) { const p = at(f, back, v); if (Math.hypot(p[0] - c.door[0], p[1] - c.door[1]) > 1.2) put(stand, [p[0], y, p[1]], f.turn, 1, [side, P(lane, f.v0 + .3, .1), P(back, f.v0 + .3, .1)]) }
    return c.cut ? [sit.filter(s => edge(s.at[0], s.at[2], c.p) > .42 && Math.hypot(s.at[0] - c.door[0], s.at[2] - c.door[1]) > 1.5), stand.filter(s => inCell(c, s.at[0], s.at[2]) && edge(s.at[0], s.at[2], c.p) > .3)] : [sit, stand]
  }
  seat(c: Cell, i: number): Seat | undefined { return c.seats[i] }

  // ---- places to wait in the corridors
  /** Along the walls beside the doors, and in small groups where there is room; the walking lanes stay free. */
  private waiting() {
    const lanes: [P2, P2, number][] = [], join = (q: Point[], add = .32) => q.slice(1).forEach((b, i) => lanes.push([[q[i][0], q[i][1]], [b[0], b[1]], Math.max(q[i][2], b[2]) + add]))
    for (const [k, w] of Object.entries(WAYS)) { const [a, b] = k.split('-'); join([NODES[a], ...w, NODES[b]]) } for (const [n, g] of Object.entries(GATES)) join([NODES[n], ...g.way, [...g.door, .5]], 0); for (const c of this.cells) if (c.kind === 'amphi') join([...c.hall.map((h): Point => [...h, .8]), [...c.door, .7]])
    const open = (x: number, z: number, r = .3) => FLOORS.some(p => inside([x, z], p) && edge(x, z, p) > r) && !SERVICES.some(s => !s.floor && (inside([x, z], s.p) || edge(x, z, s.p) < r || s.door && Math.hypot(x - s.door[0], z - s.door[1]) < 1.3)) && !onStairs(x, z, .35) && !OBSTACLES.some(o => toRect(x, z, o) < r) && lanes.every(([a, b, w]) => segment(x, z, a, b) > w)
    const seat = (x: number, y: number, z: number, turn: number, posture: 1 | 2 = 1): Seat => ({ at: [x, y, z], turn, posture, way: [], length: 0 }), wild = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v) }
    const sitOn = (f: Fixture, y: number, into: Seat[]) => { for (const s of [-.42, .42]) into.push(seat(f.at[0] + Math.cos(f.turn) * s + Math.sin(f.turn) * .02, y, f.at[1] - Math.sin(f.turn) * s + Math.cos(f.turn) * .02, f.turn + Math.PI, 2)) }
    for (const b of ['bc', 'de'] as const) for (const n of [-1, 0, 1]) {
      const y = levelY(n), l: Seat[] = [], own = this.cells.filter(c => c.block === b && c.floor === n), shut = SERVICES.filter(s => s.floor === n), fair = (x: number, z: number) => !onStairs(x, z, .45) && !own.some(c => inCell(c, x, z) || toRect(x, z, c) < .3 && c.cut) && !shut.some(s => inside([x, z], s.p) || edge(x, z, s.p) < .3 || s.door && Math.hypot(x - s.door[0], z - s.door[1]) < .8)
      for (const c of own) { if (c.cut) continue; const o = OUT[c.side], along = c.side === 'n' || c.side === 's', u0 = along ? c.x0 : c.z0, u1 = along ? c.x1 : c.z1, d = along ? c.door[0] : c.door[1], w = along ? c.door[1] : c.door[0]; let k = 0
        for (let u = u0 + .3; u < u1 - .25; u += .54) { if (Math.abs(u - d) < .85) continue; const off = w + (o[0] + o[1]) * .36, p: P2 = along ? [u, off] : [off, u], face = Math.atan2(-o[0], -o[1]), a = (k++ % 2 ? 1 : -1) * (along ? 1 : -1) * (o[0] + o[1]) * (.5 + wild(u, w) * .8); if (fair(...p) && l.every(q => Math.hypot(q.at[0] - p[0], q.at[2] - p[1]) > .5) && own.every(q => Math.hypot(p[0] - q.door[0], p[1] - q.door[1]) > .75)) l.push(seat(p[0], y, p[1], face + a)) } }
      const lobby: P2[] = b === 'bc' ? [[150.6, 43.4], [159.8, 43.4], [159.8, 48.6], [168.4, 48.6], [168.4, 58.4], [161, 56.6], [154, 56.2], [152.4, 53.4], [150.6, 51]] : [[38.3, 67.6], [44, 67.6], [44, 78], [53.8, 78], [53.8, 84.6], [42.2, 84.6], [42.2, 78], [38.3, 78]]
      this.groups(lobby, y, (x, z) => fair(x, z) && (n ? segment(x, z, [161.5, 46], [161.5, 60]) > 1 && segment(x, z, [161.5, 46.4], [150, 45.5]) > .9 && !(LANDING_OBSTACLES[b + n] ?? []).some(o => toRect(x, z, o) < .3) : lanes.every(([a, q, w]) => segment(x, z, a, q) > w) && !OBSTACLES.some(o => toRect(x, z, o) < .3)), l, seat, wild)
      if (n) for (const f of LANDINGS[b + n]) if (f.kind === 'bench') sitOn(f, y, l)
      this.slots.set(b + n, l)
    }
    const ring: Seat[] = []; for (const o of [FOYER_A, FOYER_F, LINK, HALL, JK]) this.groups(o.p, 0, open, ring, seat, wild)
    this.groups(HEX.a, 0, open, ring, seat, wild); this.groups(HEX.f, 0, open, ring, seat, wild)
    for (const f of FIXTURES) if (f.kind === 'bench') sitOn(f, 0, ring)
    this.slots.set('ring', ring)
  }
  /** Circles of three to five people on a grid, all of them on free floor and facing each other. */
  private groups(p: P2[], y: number, ok: (x: number, z: number) => boolean, into: Seat[], seat: (x: number, y: number, z: number, turn: number) => Seat, wild: (x: number, z: number) => number) {
    const x0 = Math.min(...p.map(q => q[0])), x1 = Math.max(...p.map(q => q[0])), z0 = Math.min(...p.map(q => q[1])), z1 = Math.max(...p.map(q => q[1])), D = 1.62
    for (let i = 0, x = x0 + .7; x < x1; x += D, i++) for (let z = z0 + .7 + (i % 2) * D / 2; z < z1; z += D) { const n = 3 + Math.floor(wild(x, z) * 3), a0 = wild(z, x) * 6.28, R = n === 5 ? .52 : n === 4 ? .46 : .42; for (let k = 0; k < n; k++) { const a = a0 + k / n * 2 * Math.PI, X = x + R * Math.cos(a), Z = z + R * Math.sin(a); if (inside([X, Z], p) && edge(X, Z, p) > .32 && ok(X, Z)) into.push(seat(X, y, Z, Math.atan2(X - x, Z - z))) } }
  }
  /** Free line of sight inside the corridors of a floor. */
  sees(a: P2, b: P2, floor: number) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .4); for (let i = 1; i < n; i++) { const p: P2 = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; if (floor ? !inside(p, BC) && !inside(p, DE) : !FLOORS.some(q => inside(p, q))) return false; if (SERVICES.some(s => s.floor === floor && inside(p, s.p)) || this.cells.some(c => c.floor === floor && inCell(c, ...p))) return false } return true }
  // ---- ways inside the corridors of one floor, for places that cannot be seen from the door
  private net = new Map<number, { p: P2[]; link: [number, number][][] }>(); private from = new Map<string, { d: number[]; prev: number[] }>()
  private free(a: P2, b: P2, floor: number, end = 0) {
    if (!this.sees(a, b, floor)) return false; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / .3), list = floor ? [...LANDING_OBSTACLES['bc' + floor], ...LANDING_OBSTACLES['de' + floor]] : OBSTACLES
    for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (onStairs(x, z, .1)) return false; if (L * i / n > .9 && L * (1 - i / n) > .9 && this.cells.some(c => c.floor === floor && toRect(x, z, c) < .28 && (!c.cut || inside([x, z], c.p) || edge(x, z, c.p) < .28))) return false; if (L * (1 - i / n) > end && list.some(o => toRect(x, z, o) < .12)) return false } return true
  }
  /** From a point in a corridor to a place on the same floor: straight if it is in sight, else around the corners. */
  around(a: P2, b: P2, floor: number): P2[] {
    if (this.free(a, b, floor, .9)) return [a, b]
    let g = this.net.get(floor); if (!g) {
      const p: P2[] = []; const put = (q: P2) => { if (!p.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1.6)) p.push(q) }
      if (!floor) for (const [k, w] of Object.entries(WAYS)) if (!k.startsWith('plaza')) { const [i, j] = k.split('-'); const q = [NODES[i], ...w, NODES[j]]; q.forEach((v, n) => { put([v[0], v[1]]); const e = q[n + 1]; if (e) { const L = Math.hypot(e[0] - v[0], e[1] - v[1]), m = Math.floor(L / 9); for (let s = 1; s <= m; s++) put([v[0] + (e[0] - v[0]) * s / (m + 1), v[1] + (e[1] - v[1]) * s / (m + 1)]) } }) }
      for (const c of this.cells) if (c.floor === floor) for (const h of c.hall) put([h[0], h[1]]); put([161.5, 46.8]); put([161.5, 55]); put([40.5, 80]); for (const q of [[157.6, 45.5], [152.5, 45.3], [150.2, 45.5], [159.6, 53.6], [157.8, 52], [157.4, 48.8], [194.2, 46.8], [195.3, 43.6]] as P2[]) put(q); if (floor) { for (const q of [[47, 80.6], [41, 77.4], [40.6, 74], [40.8, 70.8], [51.6, 78.8], [51.5, 81]] as P2[]) put(q) } else for (const q of [[109, 88], [116, 95], [116.6, 102.6], [104.6, 41], [102.6, 34], [100, 28], [96, 19.5], [105, 24], [109.4, 18.2], [111, 24], [104, 92], [103.6, 88], [103.5, 98], [97.6, 98], [100, 104], [106, 104], [112, 103], [158, 100], [164.5, 95.5], [176.3, 93.3], [164.6, 104.6], [172.5, 93], [172.4, 97.6]] as P2[]) put(q)
      const link: [number, number][][] = p.map(() => []); for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); if (d < 22 && this.free(p[i], p[j], floor)) { link[i].push([j, d]); link[j].push([i, d]) } }
      this.net.set(floor, g = { p, link })
    }
    const id = `${floor} ${a}`; let t = this.from.get(id); if (!t) {
      const N = g.p.length, d = g.p.map(q => { const e = Math.hypot(q[0] - a[0], q[1] - a[1]); return e < 22 && this.free(a, q, floor) ? e : Infinity }), prev = d.map(() => -1), done = d.map(() => false)
      for (;;) { let k = -1; for (let i = 0; i < N; i++) if (!done[i] && d[i] < Infinity && (k < 0 || d[i] < d[k])) k = i; if (k < 0) break; done[k] = true; for (const [j, w] of g.link[k]) if (d[k] + w < d[j]) { d[j] = d[k] + w; prev[j] = k } } this.from.set(id, t = { d, prev })
    }
    const order = g.p.map((q, i) => [t.d[i] + Math.hypot(q[0] - b[0], q[1] - b[1]), i]).filter(x => x[0] < Infinity).sort((x, y) => x[0] - y[0]); for (const [, i] of order) if (this.free(g.p[i], b, floor, .9)) { const out: P2[] = [b]; for (let k = i; k >= 0; k = t.prev[k]) out.push(g.p[k]); return [...out, a].reverse() }
    return []
  }
  /** Whether a place to wait can be reached from the front of a door. */
  private near = new Map<Cell, Seat[]>()
  /** Waiting places around a door, nearest first. */
  waitAt(c: Cell): Seat[] {
    let l = this.near.get(c); if (l) return l; const own = c.block === 'bc' || c.block === 'de', d = c.hall[c.hall.length - 1], D = (s: Seat) => { const e = Math.hypot(s.at[0] - d[0], s.at[2] - d[1]); return e + (s.posture === 2 ? 2 : 0) + (e < 26 && this.sees([s.at[0], s.at[2]], [d[0], d[1]], c.floor) ? 0 : 200) }, sort = (q: Seat[]) => q.map(s => [D(s), s] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])
    l = own ? [...sort(this.slots.get(c.block + c.floor)!), ...(c.floor ? [] : sort(this.slots.get('ring')!))] : sort(this.slots.get('ring')!); this.near.set(c, l); return l
  }

  /** The cell of a spot, when the spot is a room, its doorway, or a service with its own room. */
  cellOf(spot: number): Cell | undefined {
    if (spot === SPOT.library) return this.byLabel.get(LIB)
    if (spot === SPOT.prayer_men) return this.byLabel.get(MEN)
    if (spot === SPOT.prayer_women) return this.byLabel.get(WOMEN)
    return this.byRoom.get(spot >= DOORWAY && spot < SPOT.street ? spot - DOORWAY : spot)
  }
  placeOf(spot: number): Place {
    const c = this.cellOf(spot); if (c) return [c.block, c.floor]
    if (spot === SPOT.garden) return ['garden', 0]
    if (spot === SPOT.kiosk) return ['hall', 0]
    return spot < SPOT.street ? ['agronomy', 0] : ['street', 0]
  }
}
/** Small library, as drawn by the team: shelves on the north and east walls, tables on the west side, three computers on the south wall. */
export function LIBRARY(c: Cell) {
  const tables: P2[] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]].map(([i, j]) => [c.x0 + 1.75 + i * 2.25, c.z0 + 2.2 + j * 2.5])
  const shelves: [number, number, number][] = [...Array.from({ length: 8 }, (_, i): [number, number, number] => [c.x0 + .75 + i * 1.02, c.z0 + .36, 0]), ...Array.from({ length: 7 }, (_, i): [number, number, number] => [c.x1 - .36, c.z0 + 1.2 + i * 1.02, Math.PI / 2])]
  return { tables, shelves, desk: { x0: c.x0 + 5.7, z0: c.z0 + 4.4, x1: c.x0 + 7.3, z1: c.z0 + 5 } as Rect, screens: [0, 1, 2].map((i): P2 => [c.x1 - 1.1 - i * .95, c.z1 - 1.05]) }
}

/** Walking on the paving of the garden: a net of free points, and shortest ways from each door. */
export class Garden {
  spots: Seat[] = []; private n: P2[] = []; private link: [number, number][][] = []; private from = new Map<string, { d: Float64Array; prev: Int32Array }>(); private memo = new Map<string, P4[]>()
  constructor() {
    const D = 1.7; for (let x = 45; x < 161; x += D) for (let z = 23; z < 100; z += D) if (this.free(x, z) > .75) this.n.push([x, z])
    for (const g of Object.values(GATES)) this.n.push([g.out[0], g.out[1]])
    this.link = this.n.map(() => []); for (let i = 0; i < this.n.length; i++) for (let j = i + 1; j < this.n.length; j++) { const d = Math.hypot(this.n[i][0] - this.n[j][0], this.n[i][1] - this.n[j][1]); if (d < 2.7 && this.sees(this.n[i], this.n[j], .55)) { this.link[i].push([j, d]); this.link[j].push([i, d]) } }
    for (const [x, z, t] of BENCHES) for (const s of [-.42, .42]) this.spot(x + Math.cos(t) * s + Math.sin(t) * .02, z - Math.sin(t) * s + Math.cos(t) * .02, t + Math.PI, 2)
    for (const b of BASINS) for (let i = 0; i < 22; i++) { const a = i / 22 * 2 * Math.PI; this.spot(b.x + (b.r + .1) * Math.cos(a), b.z + (b.r + .1) * Math.sin(a), Math.atan2(-Math.cos(a), -Math.sin(a)), 2, .3) }
    const wild = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v) }, busy = (x: number, z: number) => BENCHES.some(b => Math.hypot(b[0] - x, b[1] - z) < 1.05) || [...LAMPS, ...BOLLARDS].some(b => Math.hypot(b[0] - x, b[1] - z) < .5) || Object.values(GATES).some(g => segment(x, z, g.door, [g.out[0], g.out[1]]) < 1.1)
    const stand: Seat[] = [], G = 1.6; for (let i = 0, x = 45.6; x < 161; x += G, i++) for (let z = 23.6 + (i % 2) * G / 2; z < 100; z += G) { const n = 3 + Math.floor(wild(x, z) * 3), a0 = wild(z, x) * 6.28, R = n === 5 ? .52 : n === 4 ? .46 : .42; for (let k = 0; k < n; k++) { const a = a0 + k / n * 2 * Math.PI, X = x + R * Math.cos(a), Z = z + R * Math.sin(a); if (this.free(X, Z) > .4 && !busy(X, Z)) stand.push({ at: [X, 0, Z], turn: Math.atan2(X - x, Z - z), posture: 1, way: [], length: 0 }) } }
    // groups fill at random over the garden, not from one end
    const key = (s: Seat) => wild(Math.round(s.at[0] / 1.6), Math.round(s.at[2] / 1.6)); this.spots.sort((a, b) => wild(a.at[0], a.at[2]) - wild(b.at[0], b.at[2])); this.spots.push(...stand.sort((a, b) => key(a) - key(b)))
    this.spots = this.spots.filter((_, i) => this.way('hall', i).length > 2); this.memo.clear()                  // only places that can be reached
  }
  private spot(x: number, z: number, turn: number, posture: 1 | 2, up = 0) { this.spots.push({ at: [x, up, z], turn, posture, way: [], length: 0 }) }
  /** `clear` on a raster of 25 cm: the search asks for it a million times. */
  private static raster?: Float32Array; private static readonly W = 472
  private free(x: number, z: number) {
    const W = Garden.W, H = 316; let r = Garden.raster; if (!r) { r = Garden.raster = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) r[j * W + i] = clear(44 + i / 4, 22 + j / 4) }
    const u = (x - 44) * 4, v = (z - 22) * 4, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return -1; const a = u - i, b = v - j, k = j * W + i; return (r[k] * (1 - a) + r[k + 1] * a) * (1 - b) + (r[k + W] * (1 - a) + r[k + W + 1] * a) * b
  }
  private sees(a: P2, b: P2, r: number) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .35); for (let i = 0; i <= n; i++) if (this.free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) < r) return false; return true }
  private tree(gate: string) {
    let t = this.from.get(gate); if (t) return t; const N = this.n.length, d = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), s = N - Object.keys(GATES).length + Object.keys(GATES).indexOf(gate); d[s] = 0
    for (;;) { let k = -1; for (let i = 0; i < N; i++) if (!done[i] && d[i] < Infinity && (k < 0 || d[i] < d[k])) k = i; if (k < 0) break; done[k] = 1; for (const [j, w] of this.link[k]) if (d[k] + w < d[j]) { d[j] = d[k] + w; prev[j] = k } }
    this.from.set(gate, t = { d, prev }); return t
  }
  /** Reachable nodes: used by the tests. */
  reach(gate: string) { return this.tree(gate).d }
  /** From a door of the garden to a spot, always on the paving. */
  way(gate: string, i: number): P4[] {
    const id = gate + i, known = this.memo.get(id); if (known) return known; const t = this.tree(gate), s = this.spots[i], p: P2 = [s.at[0], s.at[2]], out: P2 = s.posture === 2 ? [p[0] - Math.sin(s.turn) * .75, p[1] - Math.cos(s.turn) * .75] : p
    let k = -1, best = Infinity; for (let j = 0; j < this.n.length; j++) { const e = Math.hypot(this.n[j][0] - out[0], this.n[j][1] - out[1]); if (e < 3.2 && t.d[j] + e < best && this.sees(this.n[j], out, .1)) { best = t.d[j] + e; k = j } }
    const raw: P2[] = [out]; while (k >= 0) { raw.push(this.n[k]); k = t.prev[k] } raw.reverse(); const q: P2[] = [raw[0]]; let a = 0; while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 14); while (b > a + 1 && !this.sees(raw[a], raw[b], b === raw.length - 1 ? .1 : .6)) b--; q.push(raw[a = b]) }
    const w: P4[] = q.map((v, j) => [v[0], 0, v[1], j === q.length - 1 ? 0 : j ? .6 : .4]); if (s.posture === 2) w.push([p[0], 0, p[1], 0]); this.memo.set(id, w); return w
  }
}

/** The way between two spots in 3D, with the free width on each side.  It starts and ends in front of the doors of the rooms;
 *  the simulator decides how long it takes. */
export function path(l: Layout, B: Building, a: number, b: number, gate = false): P4[] {
  const out: P4[] = [], from = l.cellOf(a), to = l.cellOf(b), pa = l.placeOf(a), pb = l.placeOf(b)
  // a way that comes back to a point it has passed leaves the loop out
  const push = (p: P2 | Point, y: number, h = p[2] ?? .8) => { const k = out.findIndex(q => Math.hypot(q[0] - p[0], q[1] - y, q[2] - p[1]) < .05); if (k >= 0) out.length = k + 1; else out.push([p[0], y, p[1], h]) }
  const hall = (h: P2[], y: number, back = false) => { for (const p of back ? [...h].reverse() : h) push([p[0], p[1], .8], y) }
  const outside = (k: string) => ['street', 'plaza', 'agronomy'].includes(k), node = (k: string): Point => NODES[k], floor = (k: string, p: P2 | Point) => outside(k) ? groundY(p[0], p[1]) : 0
  if (from) hall(from.hall, levelY(from.floor), true)
  if (from && to && from.block === to.block && from.floor === to.floor) {
    const y = levelY(from.floor), h1 = from.hall[from.hall.length - 1], h2 = to.hall[to.hall.length - 1]
    if (JUNCTION[from.block] && (h1[0] === h2[0] || h1[1] === h2[1])) { out.length = 0; push([...h1, .8], y); push([...h2, .8], y) } else { hall(to.hall, y); straighten(out) } return out
  }
  if (gate && [pa[0], pb[0]].includes('agronomy')) { const w = [...ED_FROM_GATE, ED_DOOR]; if (pa[0] === 'agronomy') w.reverse(); return w.map((p): P4 => [p[0], groundY(p[0], p[1]), p[1], p[2]]) }     // first or last class of the day in the agronomy building: by the green gate
  const legs: Leg[] = B.route(pa, pb).legs, short = legs.length > 1 && legs.some(g => g.link === 'agronomy-street')                      // straight from the stairs over the road
  if (!from && pa[0] !== 'garden') push(node(pa[0]), floor(pa[0], node(pa[0])))
  for (const [i, g] of legs.entries()) {
    const [m, n] = [g.from[0], g.to[0]]
    if (m === 'garden') { const q = GATES[n]; push(q.out, 0); push([...q.door, .5], 0); for (const v of [...q.way].reverse()) push(v, 0); push(node(n), 0); continue }
    if (n === 'garden') { const q = GATES[m]; push(node(m), 0); for (const v of q.way) push(v, 0); push([...q.door, .5], 0); push(q.out, 0); continue }
    if (m === n) {                                                                       // the stairs of the block that are shortest for this way
      const up = g.to[1] > g.from[1], y = levelY(Math.min(g.from[1], g.to[1])), last = i === legs.length - 1, [a1, b1] = [i ? undefined : from, last ? to : undefined].map(c => c && c.block === m ? c.hall[c.hall.length - 1] : [node(m)[0], node(m)[1]] as P2) as P2[]
      let best: P4[] = [], least = Infinity, way: P2[][] = [[], []]; for (const s of Object.values(STAIRS)) if (s.block === m) for (const [wi, w] of s.ways.entries()) { const p = w.map(([x, h, z, f]): P4 => [x, y + h, z, f]); if (!up) p.reverse(); const own = s.leads[wi] ?? [], q = p[0], e = p[p.length - 1], L = lengthOf(p) + Math.hypot(q[0] - a1[0], q[2] - a1[1]) + Math.hypot(e[0] - b1[0], e[2] - b1[1]); if (L < least) { least = L; best = p; way = [own, [...own].reverse()] } }
      if (!(from && !i)) push(node(m), levelY(g.from[1])); for (const v of way[0]) push([...v, .5], levelY(g.from[1])); for (const v of best) push([v[0], v[2], v[3]], v[1]); for (const v of way[1]) push([...v, .5], levelY(g.to[1])); if (!last) push(node(m), levelY(g.to[1])); continue
    }
    const known = g.link === 'agronomy-street' ? m === 'street' ? ED_FROM_STAIRS : [...ED_FROM_STAIRS].reverse() : WAYS[`${m}-${n}`], via = known ?? [...(WAYS[`${n}-${m}`] ?? [])].reverse(), own = (c: Cell | undefined) => c && ['a', 'f'].includes(c.block)
    if (!(own(from) && i === 0) && !(short && m === 'street')) push(node(m), floor(m, node(m)))
    if (g.link === 'street-plaza') { const up = m === 'street', x = up ? 161.4 : 152.6; for (const z of up ? [152, 137] : [137, 152]) push([x, z, 2.6], groundY(x, z)) }  // one flight up, the other down
    for (const v of via) push(v, outside(m) || outside(n) ? groundY(v[0], v[1]) : 0)
    if (!(own(to) && i === legs.length - 1) && !(short && n === 'street')) push(node(n), floor(n, node(n)))
  }
  if (to) hall(to.hall, levelY(to.floor))
  return straighten(out)
}
/** Leaves out the places where a way goes on and comes back on the same line. */
function straighten(p: P4[]) { for (let i = 1; i < p.length - 1;) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], u = [b[0] - a[0], b[2] - a[2]], v = [c[0] - b[0], c[2] - b[2]], l = Math.hypot(...u) * Math.hypot(...v); if (l > 0 && a[1] === b[1] && b[1] === c[1] && (u[0] * v[0] + u[1] * v[1]) / l < -.999) { p.splice(i, 1); if (i > 1) i-- } else i++ } return p }
