import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Building } from '../src/sim/building'
import { simulateDay } from '../src/sim/engine'
import { DOORWAY, SPOT, type Faculty } from '../src/sim/types'
import { AGRONOMY, ASPHALT, BUS_STATION, ECONOMICS, ED_FROM_GATE, ED_FROM_STAIRS, GREEN_GATE, LANES, LOW_WING, paved, ZEBRA } from '../src/three/campus'
import { inside, Layout, path, segment, type P2, type P4 } from '../src/three/layout'
import { People } from '../src/three/people'

const f: Faculty = JSON.parse(readFileSync(new URL('../src/data/faculty.json', import.meta.url), 'utf8')), l = new Layout(f), B = new Building(f, 600)
const far = f.rooms.findIndex(r => f.building.rooms[r[0]]?.[0] === 'agronomy'), near = l.cells.find(c => c.room !== undefined && c.block === 'bc')!
const steps = (w: P4[]) => w.slice(1).flatMap((b, i) => { const a = w[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / .5); return Array.from({ length: n }, (_, k): P2 => [a[0] + (b[0] - a[0]) * k / n, a[2] + (b[2] - a[2]) * k / n]) })
const road = (q: P2) => paved(...q) || inside(q, ASPHALT) || inside(q, BUS_STATION) || LANES.some(([p, w]) => p.slice(1).some((b, i) => segment(...q, p[i], b) < w / 2 + 1)) || q[0] > 100 && q[0] < 110 && Math.abs(q[1] - GREEN_GATE.door) < 5

it('both ways to the agronomy building stay on paving and roads and pass no wall', () => {
  for (const w of [ED_FROM_STAIRS, ED_FROM_GATE]) for (const q of steps(w.map(([x, z, h]): P4 => [x, 0, z, h]))) { expect(road(q), `${q}`).toBe(true); for (const p of [ECONOMICS, LOW_WING, AGRONOMY]) expect(inside(q, p), `${q}`).toBe(false) }
})
it('after a class in the faculty: down the main stairs, over the road, along the edge of the building, and back the same way', () => {
  const s = [...l.byRoom.entries()].find(([, c]) => c === near)![0], go = path(l, B, s, far), back = path(l, B, far, s)
  for (const w of [go, back]) { const q = steps(w); expect(q.some(([x, z]) => x > 147 && x < 167 && z > 140 && z < 150)).toBe(true); expect(q.some(([x, z]) => Math.abs(x - 138.6) < .5 && z > 185 && z < 205)).toBe(true); expect(q.filter(([, z]) => z > 170).every(([x]) => x > 127)).toBe(true) }
  const L = steps(go).filter(q => q[1] > 154).length * .5; expect(L).toBeGreaterThan(450); expect(L).toBeLessThan(680)                 // the simulator counts 600 m
})
it('first class of the day in the agronomy building: through the green gate and over the crossing, never by our stairs', () => {
  const q = steps(path(l, B, SPOT.street, far, true)); expect(q.some(([x, z]) => Math.abs(x - 109.2) < .5 && Math.abs(z - GREEN_GATE.door) < 1.5)).toBe(true); expect(q.filter(([x]) => x > 118 && x < 126).filter(([, z]) => z < 300).every(([, z]) => z > ZEBRA.z0 && z < ZEBRA.z1)).toBe(true); expect(q.every(([, z]) => z > 230)).toBe(true)
})
it('on every day people take the way that fits their timetable', () => {
  const P = new People(l, B, f, 10); let gate = 0, stairs = 0
  for (let day = 0; day < 5; day++) {
    const d = simulateDay(f, day, 0); P.load(d); const best = new Map<number, number>(), T = P as unknown as { T0: Float32Array; T1: Float32Array }, isFar = (q: number, s = q >= DOORWAY && q < SPOT.street ? q - DOORWAY : q) => s >= 0 && s < f.rooms.length && f.building.rooms[f.rooms[s][0]]?.[0] === 'agronomy'
    for (let i = 0; i < d.students; i += 3) for (let k = d.start[i]; k < d.start[i + 1]; k++) if (d.b[k] >= 0 && isFar(d.b[k]) !== isFar(d.a[k])) {
      const first = k === d.start[i] || d.a[k] === SPOT.street, last = d.b[k] === SPOT.street; let north = false; for (let j = 1; j < 40; j++) { const t = T.T0[k] + (T.T1[k] - T.T0[k]) * j / 40, o = P.pose(i, t); expect(o.shown).toBe(true); if (o.z < 228) north = true; if (o.z > 300) { const m = Math.round(t); best.set(m, (best.get(m) ?? 0) + 1) } }
      if (first) { gate++; expect(north, `student ${i}, stretch ${k}`).toBe(false) } else if (!last) { stairs++; expect(north).toBe(true) }
    }
    console.log(day, [...best].sort((a, b) => b[1] - a[1]).slice(0, 3).join(' | '))
  }
  expect(gate).toBeGreaterThan(50); expect(stairs).toBeGreaterThan(50); console.log({ gate, stairs })
}, 90000)
