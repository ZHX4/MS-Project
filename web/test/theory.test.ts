import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { co2, minVentilation, roomDays } from '../src/sim/air'
import { MINUTES, simulateDay } from '../src/sim/engine'
import { erlangB, mm1k, mmc } from '../src/sim/theory'
import type { Faculty } from '../src/sim/types'
const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')), f: Faculty = read('../src/data/faculty.json'), a = read('../../results/analytical.json')

it('queue formulas equal the Python ones', () => {
  const q = mmc(2, 1 / 1.2, 3), k = mm1k(.4, .5, 10)
  for (const [x, y] of [[q.rho, a.mmc.rho], [q.pWait, a.mmc.p_wait], [q.Wq, a.mmc.Wq], [k.loss, a.mm1k.p_loss], [k.Wq, a.mm1k.Wq], [erlangB(22.5, 30), a.erlang['30']]]) expect(x).toBeCloseTo(y, 9)
})
it('the smallest ventilation reaches the limit exactly', () => { const q = minVentilation(f, 40, 200); expect(co2(f, 40, q, 1.5, 200)).toBeCloseTo(1000, 3); expect(co2(f, 40, 100, 0, 200)).toBe(420) })
it('people counted per room equal the simulator', () => {
  const d = simulateDay(f, 0, 0), r = roomDays(f, d, MINUTES), kinds = f.rooms.map(x => x[1])
  for (const t of [100, 200, 400]) { const n = r.reduce((s, x, i) => s + (kinds[i] === 'amphi' && f.building.rooms[f.rooms[i][0]][0] !== 'agronomy' ? x.n[t] : 0), 0); expect(n).toBe(d.series.amphi[t]) }
  for (const x of r) { expect(Math.min(...x.closed)).toBeGreaterThanOrEqual(420); expect(x.n.at(-1)).toBe(0) }
})
