import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Building } from '../src/sim/building'
import { SPOT, type Faculty } from '../src/sim/types'
import { AMPHI_A, AMPHI_F, AMPHIS, at, BASINS, BC, BC_HIGH, BEDS, BENCHES, clear, DE, DOOR, edge, FLOORS, Garden, GATES, HEX, inCell, inside, KIOSK, Layout, LIBRARY, MACHINES, OBSTACLES, onStairs, paving, PALMS, path, queue, segment, SERVICES, stageOf, STAIRS, STREET, THUJAS, toRect, UNKNOWN, type Cell, type P2, type P3, type P4, type Seat } from '../src/three/layout'

const f: Faculty = JSON.parse(readFileSync(new URL('../src/data/faculty.json', import.meta.url), 'utf8')), l = new Layout(f), B = new Building(f, 600), g = new Garden()
const room = (n: string) => f.rooms.findIndex(r => r[0] === n), amphis = l.cells.filter(c => c.kind === 'amphi')
const within = (c: Cell, x: number, z: number, d = 0) => d < 0 ? x > c.x0 + d && x < c.x1 - d && z > c.z0 + d && z < c.z1 - d : inCell(c, x, z) && (!d || edge(x, z, c.p) > d)
const faces = (s: Seat): P2 => [-Math.sin(s.turn), -Math.cos(s.turn)]                     // direction of the eyes

it('every room of the faculty has one place, and no agronomy room has one', () => {
  f.rooms.forEach(([name], i) => expect(l.byRoom.has(i), name).toBe(name === '?' || f.building.rooms[name][0] !== 'agronomy'))
})
it('blocks and floors are those that the team reported', () => {
  expect(amphis.map(c => c.label + c.block).join()).toBe('A1a,A2a,A3a,A4f,A5f,A6f')
  for (const [a, b, c] of [['A1', 'A2', 'A3'], ['A4', 'A5', 'A6']].map(q => q.map(n => l.byLabel.get(n)!))) { expect(new Set([a, b, c].map(x => x.block)).size).toBe(1) }
  // as drawn by the team: 3 north-west, 1 north-east, 2 south-east of the foyer; 4 north-west, 5 (large) south-west, 6 south-east
  const mid = (n: string) => { const c = l.byLabel.get(n)!; return [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2] }, [A1, A2, A3, A4, A5, A6] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map(mid)
  expect(A3[0] < A1[0] && A2[0] > A3[0] && A2[1] > A1[1] && A2[1] > A3[1]).toBe(true); expect(A4[1] < A5[1] && A6[0] > A5[0] && A6[1] > A4[1]).toBe(true); expect(l.byLabel.get('A5')!.chairs).toBeGreaterThan(Math.max(l.byLabel.get('A4')!.chairs, l.byLabel.get('A6')!.chairs))
  for (const a of AMPHIS) { const p: P2 = [a.door[0] + a.out[0] * .6, a.door[1] + a.out[1] * .6]; expect(inside(p, HEX[a.block]), `${a.label} opens to the foyer`).toBe(true); expect(edge(...a.door, a.p), a.label).toBeLessThan(.06) }
  for (const c of l.cells) { if (c.block === 'bc') expect(c.kind, c.label).toMatch(c.floor === 1 ? /computer_lab|prayer/ : /classroom|prayer|library/); if (c.block === 'de') expect(c.kind, c.label).toBe(c.floor === 1 ? 'science_lab' : 'classroom') }
  expect(l.byLabel.get("Men's prayer room")!.floor).toBe(-1); expect(l.byLabel.get('Small library')!.floor).toBe(-1); expect(l.byLabel.get("Women's prayer room")!.floor).toBe(1)
})
it('rooms stay inside their block and do not overlap', () => {
  const poly = { bc: BC, de: DE, a: AMPHI_A, f: AMPHI_F }
  for (const c of l.cells) for (const p of c.p) expect(inside([p[0] + Math.sign((c.x0 + c.x1) / 2 - p[0]) * .3, p[1] + Math.sign((c.z0 + c.z1) / 2 - p[1]) * .3], c.block === 'bc' && c.floor === 1 ? BC_HIGH.p : poly[c.block]), `${c.label} ${p}`).toBe(true)
  const hit = (p: P2[], q: P2[]) => p.some((a, i) => { const b = p[(i + 1) % p.length], n = 24; return Array.from({ length: n }, (_, k): P2 => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]).some(v => inside(v, q) && edge(...v, q) > .03) })
  for (const a of l.cells) {
    for (const b of l.cells) if (a !== b && a.floor === b.floor) expect(hit(a.p, b.p), `${a.label} ${b.label}`).toBe(false)
    for (const s of SERVICES) if (s.floor === a.floor) expect(hit(a.p, s.p) || hit(s.p, a.p), `${a.label} ${s.label}`).toBe(false)
    for (const s of Object.values(STAIRS)) if (s.block === a.block) expect(hit(a.p, s.well) || hit(s.well, a.p), `${a.label} and the stairs`).toBe(false)
  }
})
it('all six amphitheatres: the board is on the wall opposite the doors, rows rise away from it, every seat looks at it', () => {
  expect(amphis.length).toBe(6)
  for (const c of amphis) {
    const b = at(c.front, .1, 0), f0 = c.front, deep = (x: number, z: number) => (x - f0.o[0]) * f0.d[0] + (z - f0.o[1]) * f0.d[1]; expect(inside(b, c.p), c.label).toBe(true); expect(deep(...c.door), c.label).toBeGreaterThan(12)
    let last = -99; const rows = new Map<number, number>(); for (const s of c.seats) {
      const [dx, dz] = faces(s), ux = b[0] - s.at[0], uz = b[1] - s.at[2]; expect((dx * ux + dz * uz) / Math.hypot(ux, uz), c.label).toBeGreaterThan(.3); expect(within(c, s.at[0], s.at[2], .25)).toBe(true)
      rows.set(Math.round(deep(s.at[0], s.at[2]) * 100), s.at[1]); expect(s.at[1]).toBeCloseTo(Layout.step(c, s.at[0], s.at[2]), 5)
    }
    for (const [, y] of [...rows].sort((p, q) => p[0] - q[0])) { expect(y).toBeGreaterThanOrEqual(last); last = y } expect(last).toBeGreaterThanOrEqual(-1e-9); expect(last).toBeLessThan(1.2); expect(stageOf(c)).toBeLessThan(-1)
  }
})
it('boards hang on a wall of their room, clear of the door, and classes look at them', () => {
  for (const c of l.cells) { if (['prayer', 'library'].includes(c.kind)) continue
    const F = c.front, [v, w] = F.board; expect(w, c.label).toBeGreaterThan(1.1); for (const s of [-1, 1]) { const [x, z] = at(F, c.kind === 'amphi' ? .1 : 0, v + s * w / 2); if (c.kind === 'amphi') { expect(inside([x, z], c.p), c.label).toBe(true); continue } expect(Math.min(Math.abs(x - c.x0), Math.abs(x - c.x1), Math.abs(z - c.z0), Math.abs(z - c.z1)), c.label).toBeLessThan(1e-6); expect(within(c, x, z, -.001), c.label).toBe(true); expect(Math.hypot(x - c.door[0], z - c.door[1]), `${c.label} board and door`).toBeGreaterThan(.55) }
    if (c.kind !== 'science_lab') for (const s of c.seats) { const [dx, dz] = faces(s); expect(dx * -F.d[0] + dz * -F.d[1], c.label).toBeCloseTo(1, 5) }
  }
})
it('nobody overlaps: seats, standing places, waiting places, queue and garden', () => {
  const check = (name: string, s: P3[], d: number) => { const m = new Map<string, P3[]>(); for (const p of s) { const [i, j] = [Math.floor(p[0]), Math.floor(p[2])]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of m.get(`${i + a},${j + b}`) ?? []) expect(Math.hypot(p[0] - q[0], p[2] - q[2]), `${name} ${p} ${q}`).toBeGreaterThan(d); m.set(`${i},${j}`, [...(m.get(`${i},${j}`) ?? []), p]) } }
  for (const c of l.cells) { check(c.label, c.seats.map(s => s.at), .47); for (const s of c.seats) expect(within(c, s.at[0], s.at[2], .2), c.label).toBe(true) }
  for (const c of l.cells) if (c.block === 'bc' || c.block === 'de') check('wait ' + c.label, l.waitAt(c).filter(s => s.posture === 1).map(s => s.at), .3)
  check('garden', g.spots.map(s => s.at), .28); check('queue', Array.from({ length: 95 }, (_, i) => { const [p] = queue(i); return [p[0], 0, p[1]] as P3 }), .5)
  const lib = l.byLabel.get('Small library')!; expect(lib.seats.length).toBeGreaterThanOrEqual(f.options.library_seats); expect(LIBRARY(lib).tables.length).toBe(5); expect(LIBRARY(lib).screens.length).toBe(3)
})
it('rooms hold the classes of the timetable', () => {
  for (const c of amphis) expect(c.seats.length, c.label).toBeGreaterThan(f.options.attendance.L * c.need * (c.label === 'A3' ? .7 : .85))      // the place that the team drew for A3 is smaller than its largest classes: the others wait in the foyer
  const short = l.cells.filter(c => c.room >= 0 && c.kind !== 'amphi' && c.seats.length < Math.min(c.need, 35) * f.options.attendance[c.kind === 'classroom' ? 'TD' : 'TP']);          // one whole group of 35; where the timetable puts two into a lab, the second waits in the corridor
  expect(short.map(c => `${c.label} ${c.seats.length} < ${c.need.toFixed(0)}`)).toEqual([])
})
// ---- walking
const open = ([x, y, z]: number[], r: number) => {
  if (Math.abs(y) > .1 || z > 106 || Object.values(STAIRS).some(s => s.flights.some(q => [q.line[0], q.line[q.line.length - 1]].some(e => Math.hypot(e[0] - x, e[1] - z) < 1.3)))) return true                                             // garden level inside the building only
  const free = (X: number, Z: number) => (FLOORS.some(p => inside([X, Z], p)) || inside([X, Z], [[145, 105], [161.4, 105], [161.4, 110], [145, 110]])) && !SERVICES.some(s => !s.floor && inside([X, Z], s.p)) && !onStairs(X, Z) && !l.cells.some(c => c.floor === 0 && within(c, X, Z))
  for (let a = 0; a < 6.28; a += .52) if (!free(x + r * Math.cos(a), z + r * Math.sin(a))) return false
  return !OBSTACLES.some(o => toRect(x, z, o) < r)
}
it('corridor walks never cross a wall, a room, furniture or the well of the stairs', () => {
  const spots = [SPOT.street, SPOT.garden, SPOT.kiosk, SPOT.library, SPOT.prayer_women, ...['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'S01', 'S05', 'S06', 'S16', 'S08', 'S11', 'S13', 'S14', 'L08', 'LC12'].map(room)], bad: string[] = []
  for (const a of spots) for (const b of spots) if (a !== b) { const p = path(l, B, a, b); for (let i = 1; i < p.length; i++) { const n = Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]) / .4); for (let k = 0; k <= n; k++) { const q = p[i].map((v, j) => p[i - 1][j] + (v - p[i - 1][j]) * k / n), door = [p[i], p[i - 1]].some(v => Object.values(GATES).some(G => Math.hypot(v[0] - G.door[0], v[2] - G.door[1]) < .01)); if (!door && clear(q[0], q[2]) < 0 && !open(q, .5)) bad.push(`${a}>${b} at ${q[0].toFixed(1)},${q[2].toFixed(1)}`) } } }
  expect([...new Set(bad.map(s => s.split(' at ')[1]))]).toEqual([])
})
it('walks have about the length that the simulator counts', () => {
  const len = (p: P4[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]), 0)
  for (const [a, b] of [[SPOT.street, room('A2')], [room('A5'), room('L08')], [room('LC11'), room('A1')], [SPOT.kiosk, room('S15')]]) { const p = path(l, B, a, b), d = B.route(l.placeOf(a), l.placeOf(b)).metres; expect(len(p), `${a} ${b}`).toBeGreaterThan(.7 * d); expect(len(p), `${a} ${b}`).toBeLessThan(1.25 * d + 45); for (const q of p) expect(q.every(Number.isFinite)).toBe(true) }
  expect(path(l, B, SPOT.street, SPOT.kiosk)[0][1]).toBe(STREET)
})
it('every place in the garden can be reached on the paving from every door', () => {
  expect(g.spots.length).toBeGreaterThan(900)
  for (const p of [...PALMS, ...THUJAS]) expect(BEDS.some(b => inside([p[0], p[1]], b)), `${p}`).toBe(true)
  for (const gate of Object.keys(GATES)) { expect(g.reach(gate).filter(d => !Number.isFinite(d)).length, gate).toBeLessThan(5); for (let i = 0; i < g.spots.length; i += 7) { const w = g.way(gate, i); expect(w.length, `${gate} ${i}`).toBeGreaterThan(1); expect(Math.hypot(w[0][0] - GATES[gate].out[0], w[0][2] - GATES[gate].out[1]), `${gate} ${i}`).toBeLessThan(.1); for (let k = 1; k < w.length - 1; k++) expect(clear(w[k][0], w[k][2])).toBeGreaterThan(0) } }
})
it('everybody uses the middle door, one flight of the stairs up and the other down', () => {
  const cross = (p: P4[], z: number) => { for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if ((a[2] - z) * (b[2] - z) <= 0 && a[2] !== b[2]) return a[0] + (b[0] - a[0]) * (z - a[2]) / (b[2] - a[2]) } return NaN }
  for (const r of [room('A2'), room('S15'), room('LC11'), SPOT.garden, SPOT.kiosk]) {
    const come = path(l, B, SPOT.street, r), go = path(l, B, r, SPOT.street)
    for (const p of [come, go]) expect(cross(p, 125.25)).toBeCloseTo(DOOR, 5)
    expect(cross(come, 145)).toBeGreaterThan(157.3 + 1.3); expect(cross(go, 145)).toBeLessThan(156.7 - 1.3)
  }
})
it('garden, stairs and services follow the drawings of the team', () => {
  expect(BASINS.every(b => !('jet' in b))).toBe(true)
  for (const b of BASINS) { const near = BENCHES.filter(q => Math.hypot(q[0] - b.x, q[1] - b.z) < 14 && Math.sin(q[2]) * (b.x - q[0]) + Math.cos(q[2]) * (b.z - q[1]) > 0); expect(near.length).toBeGreaterThanOrEqual(5); for (const q of near) expect(Math.hypot(q[0] - b.x, q[1] - b.z), `${q}`).toBeGreaterThan(b.r + 1.2) }
  for (const q of BENCHES) { expect(inside([q[0], q[1]], [...BEDS[0]]) || paving(q[0], q[1]) < -.2, `${q}`).toBe(true); expect(clear(q[0], q[1]), `${q}`).toBeGreaterThan(0) }
  expect(Object.keys(GATES).sort().join()).toBe('a,bc,de,f,hall')
  const at0 = (n: string) => SERVICES.find(s => s.label === n)!; expect(at0("Women's toilets").p.every(q => q[1] < 19 && q[0] > 56)).toBe(true); expect(at0('Doctor').p.every(q => q[1] < 19 && q[0] > 69)).toBe(true); expect(at0("Men's toilets").p.every(q => q[0] < 41 && q[1] > 27)).toBe(true)
  for (const [n, a] of [['Servers', 1], ['Labs manager', 1], ['Student clubs', 1], ['Head of the computer science department', 0], ['3 toilets, 2 basins', -1], ['Not a classroom', -1]] as const) expect(at0(n).floor, n).toBe(a)
  expect([-1, 0, 1].map(n => l.cells.filter(c => c.floor === n && c.label === UNKNOWN).length)).toEqual([2, 2, 0]); expect(toRect(KIOSK.x0, KIOSK.z1, MACHINES[0])).toBeGreaterThan(5)
})
it('both stairs of blocks B and C climb one floor in even steps and land inside the block', () => {
  for (const [k, s] of Object.entries(STAIRS)) { for (const f of s.flights) { const n = f.line.length - 1; expect((f.y1 - f.y0) / n, k).toBeLessThan(.18); for (let i = 1; i <= n; i++) expect(Math.hypot(f.line[i][0] - f.line[i - 1][0], f.line[i][1] - f.line[i - 1][1]), k).toBeGreaterThan(.24) }
    if (s.block !== 'tower') for (const p of s.landings.flatMap(q => q.p)) expect(inside(p, s.block === 'bc' ? BC : DE), `${k} ${p}`).toBe(true); for (const w of s.ways) { expect(w[0][1]).toBe(0); expect(w[w.length - 1][1]).toBe(4) } }
})
void segment
