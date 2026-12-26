import type { Building, Leg } from '../sim/building'
import { DOORWAY, SPOT, type Faculty, type Place } from '../sim/types'

export type P2 = [x: number, z: number]
export type P3 = [x: number, y: number, z: number]
export type Rect = { x0: number; z0: number; x1: number; z1: number }
export type Side = 'n' | 's' | 'e' | 'w'
/** A room of the 3D model.  Its place inside the block is a drawing; its block and floor come from data/building.json. */
export type Cell = Rect & { label: string; room: number; kind: string; floor: number; block: 'bc' | 'de' | 'a' | 'f'; door: P2; side: Side; hall: P2[] }

export const LEVEL = 4, STREET = -5, CEILING = 3.4, ORIGIN: P2 = [102, 62]
export const levelY = (floor: number) => floor * LEVEL

// ---- ground plans in the metres of data/faculty_outline.json
export const BC: P2[] = [[149, 5.8], [164.6, 6], [164.9, 13], [174.8, 13.2], [175, 33], [177.8, 34.1], [196.3, 34.3], [196.3, 44.6], [203, 44.8], [203, 59.3], [168.5, 59], [163, 59], [158, 53.5], [149, 47.2]]
export const DE: P2[] = [[0.2, 67.3], [47.2, 67.3], [54, 76.5], [54, 85], [53, 121.6], [38, 121.7], [38.2, 114.8], [28.2, 114.4], [28.2, 95.6], [26.5, 93.6], [6.6, 93.5], [6.5, 83], [0, 82.9]]
export const AMPHI_A: P2[] = [[92, 0.1], [127.6, 0.2], [127.6, 38.8], [92, 38.8]]
export const AMPHI_F: P2[] = [[80.8, 86], [112, 86], [112, 124.4], [80.8, 124.2]]
export const inside = ([x, z]: P2, p: P2[]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }

type Strip = { along: 'x' | 'z'; from: number; to: number; a: number; b: number; side: Side; hall: (d: P2) => P2[] }
// a strip of rooms next to a corridor; `side` is the wall with the doors
const STRIPS: Record<'bc' | 'de', Strip[]> = {
  bc: [
    { along: 'z', from: 7, to: 43, a: 150, b: 160, side: 'e', hall: d => [[161.5, 46.8], [161.5, d[1]]] },
    { along: 'z', from: 14, to: 33, a: 163, b: 174.4, side: 'w', hall: d => [[161.5, 46.8], [161.5, d[1]]] },
    { along: 'x', from: 166.4, to: 195.8, a: 35, b: 45, side: 's', hall: d => [[d[0], 46.8]] },
    { along: 'x', from: 169, to: 202.5, a: 48.6, b: 58.6, side: 'n', hall: d => [[d[0], 46.8]] },
  ],
  de: [
    { along: 'x', from: 1, to: 42, a: 68, b: 78.4, side: 's', hall: d => [[d[0], 80]] },
    { along: 'x', from: 7.2, to: 38, a: 81.6, b: 93, side: 'n', hall: d => [[d[0], 80]] },
    { along: 'z', from: 96, to: 114, a: 28.8, b: 39, side: 'e', hall: d => [[40.5, 80], [40.5, d[1]]] },
    { along: 'z', from: 84, to: 121, a: 42, b: 53, side: 'w', hall: d => [[40.5, 80], [40.5, d[1]]] },
  ],
}
const COUNTS: Record<string, number[]> = { 'bc1': [6, 3, 4, 5], 'bc0': [4, 2, 2, 3], 'bc-1': [4, 3, 3, 3], 'de1': [9, 6, 4, 10], 'de0': [3, 2, 1, 2], 'de-1': [2, 2, 1, 2] }
/** Wells of the stairs, next to the two junctions. */
export const WELLS: Record<string, Rect> = { bc: { x0: 163.2, z0: 34, x1: 166.2, z1: 45 }, de: { x0: 42.4, z0: 68.4, x1: 46.6, z1: 78.2 } }
const T = .15                                                                          // half a wall

function cells(block: 'bc' | 'de', floor: number): Omit<Cell, 'label' | 'room' | 'kind'>[] {
  return STRIPS[block].flatMap((s, k) => {
    const n = COUNTS[block + floor][k], w = (s.to - s.from) / n
    return Array.from({ length: n }, (_, i) => {
      const u0 = s.from + i * w, u1 = u0 + w, m = u0 + Math.min(1.3, w / 2)
      const r = s.along === 'x' ? { x0: u0, x1: u1, z0: s.a, z1: s.b } : { x0: s.a, x1: s.b, z0: u0, z1: u1 }
      const door: P2 = s.side === 'e' ? [r.x1, m] : s.side === 'w' ? [r.x0, m] : s.side === 's' ? [m, r.z1] : [m, r.z0]
      return { ...r, block, floor, side: s.side, door, hall: s.hall(door) }
    })
  })
}

export class Layout {
  cells: Cell[] = []; byRoom = new Map<number, Cell>(); byLabel = new Map<string, Cell>()
  constructor(public f: Faculty) {
    const index = new Map(f.rooms.map((r, i) => [r[0], i])), at = (b: string, n: number) => f.rooms.map(r => r[0]).filter(r => f.building.rooms[r]?.[0] === b && f.building.rooms[r][1] === n)
    const extra: Record<string, string[]> = { bc1: ["Women's prayer room"], 'bc-1': ["Men's prayer room", 'Small library'], de1: ['?'] }
    for (const b of ['bc', 'de'] as const) for (const n of [1, 0, -1]) {
      const names = [...at(b, n), ...(extra[b + n] ?? [])], c = cells(b, n)
      if (names.length !== c.length) throw new Error(`${b}${n}: ${names.length} rooms for ${c.length} places`)
      c.forEach((x, i) => this.add({ ...x, label: names[i], room: index.get(names[i]) ?? -1, kind: index.has(names[i]) ? (names[i] === '?' ? 'science_lab' : f.rooms[index.get(names[i])!][1]) : names[i].includes('prayer') ? 'prayer' : 'library' }))
    }
    const amphi = (label: string, block: 'a' | 'f', x0: number, x1: number, z0: number, z1: number) => {
      const s = block === 'a', door: P2 = [(x0 + x1) / 2, s ? z1 : z0]
      this.add({ label, room: index.get(label)!, kind: 'amphi', floor: 0, block, x0, x1, z0, z1, door, side: s ? 's' : 'n', hall: [[door[0], s ? 42.6 : 81]] })
    }
    amphi('A1', 'a', 92.4, 103, 6, 38.6); amphi('A2', 'a', 103.4, 117, 1, 38.6); amphi('A3', 'a', 117.4, 127.2, 6, 38.6)
    amphi('A4', 'f', 81.2, 90.4, 86.2, 118); amphi('A5', 'f', 90.8, 102.6, 86.2, 123.6); amphi('A6', 'f', 103, 111.6, 86.2, 118)
  }
  private add(c: Cell) { this.cells.push(c); if (c.room >= 0) this.byRoom.set(c.room, c); this.byLabel.set(c.label, c) }

  /** Height of the floor of an amphitheatre at the depth z: the rows rise away from the door. */
  static step(c: Cell, z: number) { const d = c.side === 's' ? c.z1 - z : z - c.z0; return d < 6 ? 0 : Math.min(3.2, Math.floor((d - 6) / 1.1 + 1) * .125) }

  /** Place and direction of seat i.  Seats fill the room from the board, like the students. */
  seat(c: Cell, i: number): [P3, number] {
    const W = c.x1 - c.x0, D = c.z1 - c.z0, y = levelY(c.floor)
    if (c.kind === 'amphi') {
      const cols = Math.floor((W - 2.4) / .56), row = Math.floor(i / cols), k = i % cols, d = 6.6 + row * 1.1, z = c.side === 's' ? c.z1 - d : c.z0 + d
      const x = c.x0 + .6 + k * .56 + (k >= cols / 2 ? 1.2 : 0)
      return [[x, y + Layout.step(c, z) + .02, Math.min(Math.max(z, c.z0 + .5), c.z1 - .5)], c.side === 's' ? 0 : Math.PI]
    }
    // the board is on the short wall far from the door
    const lengthwise = D >= W, L = lengthwise ? D : W, B = lengthwise ? W : D, far = c.kind === 'classroom' ? 2.2 : 1.6
    const cols = Math.max(3, Math.floor((B - 1.3) / .72)), rows = Math.max(2, Math.floor((L - far - .8) / 1.15)), n = cols * rows, j = i % n, shift = i >= n ? .3 : 0
    const u = far + Math.floor(j / cols) * 1.15 + .4 + shift, k = j % cols, v = .45 + k * .72 + (k >= cols / 2 ? .5 : 0)
    return lengthwise ? [[c.x0 + v, y, c.z0 + u], 0] : [[c.x0 + u, y, c.z0 + v], Math.PI / 2]
  }
  capacity(c: Cell) { const W = c.x1 - c.x0, D = c.z1 - c.z0, L = Math.max(W, D), B = Math.min(W, D); return Math.max(3, Math.floor((B - 1.3) / .72)) * Math.max(2, Math.floor((L - (c.kind === 'classroom' ? 2.2 : 1.6) - .8) / 1.15)) }

  /** The cell of a spot, when the spot is a room, its doorway, or a service with its own room. */
  cellOf(spot: number): Cell | undefined {
    if (spot === SPOT.library) return this.byLabel.get('Small library')
    if (spot === SPOT.prayer_men) return this.byLabel.get("Men's prayer room")
    if (spot === SPOT.prayer_women) return this.byLabel.get("Women's prayer room")
    return this.byRoom.get(spot >= DOORWAY && spot < SPOT.street ? spot - DOORWAY : spot)
  }
  placeOf(spot: number): Place {
    const c = this.cellOf(spot); if (c) return [c.block, c.floor]
    if (spot === SPOT.garden) return ['garden', 0]
    if (spot === SPOT.kiosk) return ['hall', 0]
    return spot < SPOT.street ? ['agronomy', 0] : ['street', 0]
  }
}

/** The middle one of the three glazed bays: the only door that people use. */
export const DOOR = 158
/** The square lies five steps below the entrance; the main stairs go down from it to the street. */
export const SQUARE = -.8
export function groundY(x: number, z: number) {
  if (z <= 125.6) return x > 145 && x < 171.6 ? 0 : SQUARE
  if (z <= 128.1) return x > 145 && x < 171.6 ? SQUARE * (z - 125.6) / 2.5 : SQUARE
  if (z <= 137) return SQUARE
  return z >= 152 ? STREET : SQUARE + (STREET - SQUARE) * (z - 137) / 15
}

/** The way between two spots as points in 3D, following the corridors that the simulator uses. */
export function path(l: Layout, B: Building, a: number, b: number, garden: P2 = [104, 62]): P3[] {
  const n = l.f.building.nodes, out: P3[] = [], from = l.cellOf(a), to = l.cellOf(b), pa = l.placeOf(a), pb = l.placeOf(b)
  const push = (p: P2, y: number) => { const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - y, q[2] - p[1]) > .05) out.push([p[0], y, p[1]]) }
  const node = (x: string): P2 => x === 'garden' ? garden : x === 'agronomy' ? [168, 760] : n[x]
  const y = (p: Place, q: P2) => ['street', 'plaza', 'agronomy'].includes(p[0]) ? groundY(...q) : levelY(p[1])
  if (from) { push(from.door, levelY(from.floor)); for (const h of [...from.hall].reverse()) push(h, levelY(from.floor)) }
  if (from && to && from.block === to.block && from.floor === to.floor) {
    out.length = 0; push(from.door, levelY(from.floor)); const h1 = from.hall[from.hall.length - 1], h2 = to.hall[to.hall.length - 1]
    push(h1, levelY(from.floor)); if (from.hall.length !== to.hall.length || (h1[0] !== h2[0] && h1[1] !== h2[1])) push(from.block === 'bc' ? [161.5, 46.8] : [40.5, 80], levelY(from.floor)); push(h2, levelY(to.floor)); push(to.door, levelY(to.floor)); return out
  }
  const legs: Leg[] = B.route(pa, pb).legs
  if (!from) push(node(pa[0]), y(pa, node(pa[0])))
  for (const g of legs) {
    if (g.from[0] === g.to[0]) {                                                         // a flight of stairs
      const w = WELLS[g.from[0]], y0 = levelY(g.from[1]), y1 = levelY(g.to[1]), x = (w.x0 + w.x1) / 2, dx = (w.x1 - w.x0) / 4
      push([x - dx, w.z1 + 1], y0); push([x - dx, w.z1 - 1.5], y0); push([x - dx, w.z0 + 1.5], (y0 + y1) / 2); push([x + dx, w.z0 + 1.5], (y0 + y1) / 2); push([x + dx, w.z1 - 1.5], y1); push([x + dx, w.z1 + 1], y1); continue
    }
    const L = l.f.building.links.find(q => (q.from === g.from[0] && q.to === g.to[0]) || (q.to === g.from[0] && q.from === g.to[0]))!, via = (L.via ?? []).slice(); if (L.from !== g.from[0]) via.reverse()
    const outside = (k: string) => ['street', 'plaza', 'agronomy'].includes(k)
    if (!(from && out.length && g === legs[0] && ['a', 'f'].includes(from.block))) push(node(g.from[0]), outside(g.from[0]) ? groundY(...node(g.from[0])) : 0)
    if (g.link === 'street-plaza') { const up = g.from[0] === 'street', x = up ? 161.4 : 152.6; for (const z of up ? [152, 137] : [137, 152]) push([x, z], groundY(x, z)) }  // one flight up, the other down
    if (g.link === 'plaza-hall') for (const z of g.from[0] === 'plaza' ? [128.1, 125.6] : []) push([DOOR, z], groundY(DOOR, z))
    for (const v of via) push(v, outside(g.from[0]) || outside(g.to[0]) ? groundY(...v) : 0)
    if (g.link === 'plaza-hall' && g.to[0] === 'plaza') for (const z of [125.6, 128.1]) push([DOOR, z], groundY(DOOR, z))
    if (!(to && g === legs[legs.length - 1] && ['a', 'f'].includes(to.block))) push(node(g.to[0]), outside(g.to[0]) ? groundY(...node(g.to[0])) : 0)
  }
  if (to) { for (const h of to.hall) push(h, levelY(to.floor)); push(to.door, levelY(to.floor)) }
  return out
}
