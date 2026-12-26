import { beforeAll, expect, it } from 'vitest'
import f from '../src/data/faculty.json'
import { Building } from '../src/sim/building'
import { simulateDay } from '../src/sim/engine'
import { BASINS, clear, COURT, FLOORS, GARDEN, groundY, inside, Layout, levelY, OBSTACLES, toRect, type Cell, type P2 } from '../src/three/layout'
import { People, type Pose } from '../src/three/people'

/** Follows people through the day as they are drawn and looks for what cannot happen in a building. */
let l: Layout, p: People, day: ReturnType<typeof simulateDay>
beforeAll(() => { const F = f as never; l = new Layout(F); p = new People(l, new Building(F, 600), F, 6000); day = simulateDay(F, 0, 0); p.load(day) }, 30000)
const blank = (): Pose => ({ x: 0, y: 0, z: 0, turn: 0, posture: 0, phase: 0, spot: 0, to: 0, level: 0, shown: false })
const cellAt = (o: { x: number; y: number; z: number }): Cell | undefined => l.cells.find(c => o.x > c.x0 && o.x < c.x1 && o.z > c.z0 && o.z < c.z1 && (c.kind === 'amphi' ? o.y > -5 && o.y < 1 : Math.abs(o.y - levelY(c.floor)) < .6))
const report = (m: Map<string, string[]>) => [...m].map(([k, v]) => `${k}: ${v.length}, ${v.slice(0, 3).join(' | ')}`)

it('nobody jumps, walks through a wall, floats or stands in the furniture', () => {
  const bad = new Map<string, string[]>(), note = (k: string, t: string) => { const q = bad.get(k); q ? q.push(t) : bad.set(k, [t]) }; let samples = 0
  for (let i = 0; i < day.students; i += 23) {
    if (day.start[i] === day.start[i + 1]) continue; let was: Pose | undefined
    for (let t = 470; t < 1020; t += .05) {
      const o = p.pose(i, t, blank()); if (!o.shown) { was = undefined; continue } samples++; const q: P2 = [o.x, o.z], where = `${i}@${t.toFixed(2)} (${o.x.toFixed(1)}, ${o.y.toFixed(1)}, ${o.z.toFixed(1)}) ${o.spot}>${o.to}`, c = cellAt(o)
      if (was) { const d = Math.hypot(o.x - was.x, o.z - was.z, o.y - was.y); if (d > 9) note('jump of ' + (d > 20 ? '> 20 m' : '> 9 m in 3 s'), where + ' from ' + [was.x, was.y, was.z].map(v => v.toFixed(1))); const a = cellAt(was); if (d < 9 && a !== c) for (const r of [a, c]) if (r) { const k = Math.min(Math.hypot(o.x - r.door[0], o.z - r.door[1]), Math.hypot(was.x - r.door[0], was.z - r.door[1])); if (k > d + .6) note('through the wall of a room', where + ' ' + r.label) } }
      was = o
      if (c) { if (c.kind === 'amphi') { const h = Layout.step(c, o.x, o.z); if (Math.abs(o.y - h) > .3) note('not on the step', where + ' ' + h.toFixed(2)) } continue }
      if (o.z > 122 || o.x > 203) { if (Math.abs(o.y - groundY(o.x, o.z)) > .6) note('off the ground outside', where); continue }
      if (o.level === 0 && Math.abs(o.y) < .05) {
        if (inside(q, GARDEN) && !FLOORS.some(s => inside(q, s))) { if (o.posture < 2 && clear(...q) < -.12) note('off the paving', where) } else if (!FLOORS.some(s => inside(q, s)) && !inside(q, COURT) && !(o.x > 144 && o.x < 172 && o.z > 104)) note('outside the building', where)
        for (const s of OBSTACLES) if (o.posture < 2 && toRect(o.x, o.z, s) < -.05) note('in the furniture', where)
      }
      for (const b of BASINS) if (o.posture !== 2 && Math.hypot(o.x - b.x, o.z - b.z) < b.r) note('in the water', where)
    }
  }
  expect(samples).toBeGreaterThan(500000); expect(report(bad)).toEqual([])
}, 60000)

it('everybody who sits in a room looks at the board, and nobody shares a place', () => {
  let seated = 0; for (const t of [500, 545, 600, 690, 780, 870, 960]) {
    const taken = new Map<string, number>()
    for (let i = 0; i < day.students; i++) {
      const o = p.pose(i, t, blank()); if (!o.shown || o.posture === 0) continue; const id = `${o.x.toFixed(2)} ${o.y.toFixed(1)} ${o.z.toFixed(2)}`; taken.set(id, (taken.get(id) ?? 0) + 1)
      const c = cellAt(o); if (!c || o.posture !== 2 || !['amphi', 'classroom', 'computer_lab'].includes(c.kind)) continue; seated++
      const b = c.front, to: P2 = [b.o[0] + b.r[0] * b.board[0] - o.x, b.o[1] + b.r[1] * b.board[0] - o.z], L = Math.hypot(...to), look: P2 = [-Math.sin(o.turn), -Math.cos(o.turn)]; expect((look[0] * to[0] + look[1] * to[1]) / L, c.label).toBeGreaterThan(.35); expect(look[0] * b.d[0] + look[1] * b.d[1]).toBeLessThan(-.99)
    }
    expect([...taken].filter(x => x[1] > 1).length, `minute ${t}`).toBe(0)
  }
  expect(seated).toBeGreaterThan(5000)
}, 30000)
