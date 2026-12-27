import { expect, it } from 'vitest'
import { CAST, figures, KNEEL, poses, positions, SIT, STAND, triangles, type Person } from '../src/three/figure'
import { END_WALL, OBSTACLES, WALL_OPENING } from '../src/three/plan'

const half = (h: number) => { const s = h & 0x8000 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * m / 1024 }
/** Lowest and highest point of a person in one posture. */
function reach(p: Person, row: number) {
  const g = figures(p)[1], q = positions(p), b = g.getAttribute('bone'), w = g.getAttribute('weight'), t = poses(p); let lo = 9, hi = -9
  for (const v of new Set(triangles(p, 1))) { let y = 0; for (let k = 0; k < 4; k++) { const o = (row * CAST.bones + b.getComponent(v, k)) * 12 + 4; y += w.getComponent(v, k) * (half(t[o]) * q[v * 3] + half(t[o + 1]) * q[v * 3 + 1] + half(t[o + 2]) * q[v * 3 + 2] + half(t[o + 3])) } lo = Math.min(lo, y); hi = Math.max(hi, y) } return [lo, hi]
}
it('every woman wears a hijab and no man does', () => {
  expect(CAST.people.filter(p => p.woman).length).toBe(5)
  for (const p of CAST.people) { const k = figures(p)[0].getAttribute('kind'); let cloth = 0, hair = 0; const y = positions(p); for (let i = 0; i < k.count; i++) { if (k.getX(i) === 3) cloth++; if (k.getX(i) === 4 && y[i * 3 + 1] > 1.6) hair++ } expect(cloth > 300, p.name).toBe(p.woman); if (p.woman) expect(hair, p.name).toBe(0) }
})
it('three degrees of detail use the vertices they have', () => {
  for (const p of CAST.people) { [12000, 3600, 1300].forEach((n, i) => { const t = triangles(p, i); expect(t.length / 3).toBe(p.triangles[i]); expect(t.length / 3).toBeLessThan(n); expect(Math.max(...t)).toBeLessThan(p.vertices) }) }
})
it('people stand on the floor in every posture', () => {
  for (const p of CAST.people) for (const row of [0, 7, 14, 21, 28, 35, 42, STAND, STAND + 2, STAND + 5, SIT, SIT + 1, KNEEL]) { const [lo, hi] = reach(p, row), tall = row < SIT ? [1.5, 1.9] : row < KNEEL ? [1, 1.5] : [.8, 1.3]; expect(lo, `${p.name} ${row}`).toBeGreaterThan(-.05); expect(lo, `${p.name} ${row}`).toBeLessThan(.12); expect(hi, `${p.name} ${row}`).toBeGreaterThan(tall[0]); expect(hi, `${p.name} ${row}`).toBeLessThan(tall[1]) }
})
it('the wall beside the entrance has its opening and the cross wall at its end', () => {
  const open = WALL_OPENING.filter(w => w[2] > 2)[0]; expect(Math.abs(open[1][1] - open[0][1])).toBeGreaterThan(8)
  const [a, b] = END_WALL, m = [(a[0] + b[0]) / 2, a[1]]; expect(OBSTACLES.some(o => m[0] > o.x0 && m[0] < o.x1 && m[1] > o.z0 && m[1] < o.z1)).toBe(true)
})
