import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Building } from '../src/sim/building'
import { SPOT, type Faculty } from '../src/sim/types'
import { AMPHI_A, AMPHI_F, BC, DE, DOOR, inside, Layout, path, STREET } from '../src/three/layout'

const f: Faculty = JSON.parse(readFileSync(new URL('../src/data/faculty.json', import.meta.url), 'utf8')), l = new Layout(f), B = new Building(f, 600)

it('every room of the faculty has one place, and no agronomy room has one', () => {
  f.rooms.forEach(([name], i) => expect(l.byRoom.has(i), name).toBe(name === '?' || f.building.rooms[name][0] !== 'agronomy'))
})
it('rooms stay inside their block and do not overlap', () => {
  const poly = { bc: BC, de: DE, a: AMPHI_A, f: AMPHI_F }
  for (const c of l.cells) for (const p of [[c.x0, c.z0], [c.x1, c.z0], [c.x0, c.z1], [c.x1, c.z1]] as const) expect(inside([p[0] + Math.sign((c.x0 + c.x1) / 2 - p[0]) * .3, p[1] + Math.sign((c.z0 + c.z1) / 2 - p[1]) * .3], poly[c.block]), `${c.label} ${p}`).toBe(true)
  for (const a of l.cells) for (const b of l.cells) if (a !== b && a.floor === b.floor) expect(a.x0 < b.x1 - .01 && b.x0 < a.x1 - .01 && a.z0 < b.z1 - .01 && b.z0 < a.z1 - .01, `${a.label} ${b.label}`).toBe(false)
})
it('students sit inside their room', () => {
  for (const c of l.cells) for (let i = 0; i < Math.min(l.capacity(c), 40); i++) { const [[x, , z]] = l.seat(c, i); expect(x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1, `${c.label} seat ${i}`).toBe(true) }
})
it('walks have the length that the simulator counts', () => {
  const room = (n: string) => f.rooms.findIndex(r => r[0] === n), len = (p: number[][]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]), 0)
  for (const [a, b] of [[SPOT.street, room('A2')], [room('A5'), room('L08')], [room('LC11'), room('A1')], [room('S01'), SPOT.garden], [SPOT.kiosk, room('S15')]]) {
    const p = path(l, B, a, b), d = B.route(l.placeOf(a), l.placeOf(b)).metres
    expect(len(p), `${a} ${b}`).toBeGreaterThan(.7 * d); expect(len(p), `${a} ${b}`).toBeLessThan(1.25 * d + 45)       // the way inside a block is not counted
    for (const q of p) expect(q.every(Number.isFinite)).toBe(true)
  }
  expect(path(l, B, SPOT.street, SPOT.kiosk)[0][1]).toBe(STREET)
})

const room = (n: string) => f.rooms.findIndex(r => r[0] === n)
it('everybody uses the middle door, one flight of the stairs up and the other down', () => {
  const at = (p: [number, number, number][], z: number) => { for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if ((a[2] - z) * (b[2] - z) <= 0 && a[2] !== b[2]) return a[0] + (b[0] - a[0]) * (z - a[2]) / (b[2] - a[2]) } return NaN }
  for (const r of [room('A2'), room('S15'), room('LC11'), SPOT.garden, SPOT.kiosk]) {
    const come = path(l, B, SPOT.street, r), go = path(l, B, r, SPOT.street)
    for (const p of [come, go]) expect(at(p, 125.25)).toBeCloseTo(DOOR, 5)
    expect(at(come, 145)).toBeGreaterThan(157.3 + 1.3); expect(at(go, 145)).toBeLessThan(156.7 - 1.3)
  }
})
