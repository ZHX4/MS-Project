import { expect, test } from 'vitest'
import type { Faculty } from '../src/sim/types'
import raw from '../src/data/faculty.json'
// the painted textures need a canvas; here only the geometry counts
const sheet: any = new Proxy({}, { get: (_, k) => k === 'canvas' ? { width: 512, height: 512 } : () => ({ addColorStop() {}, width: 10 }), set: () => true }); (globalThis as any).document = { createElement: () => ({ width: 1, height: 1, getContext: () => sheet }) }
const { Layout, BC_O, BC_HIGH, DE_O, JK, FOYER_A, FOYER_F, LINK, HALL, FLOORS, FIXTURES, LANDINGS, SERVICES, OPENINGS, DESKS, SEATS, deskChair, levelY, inside, edge } = await import('../src/three/layout'), { buildFaculty } = await import('../src/three/building'), { materials } = await import('../src/three/materials'), { segment } = await import('../src/three/plan')
type P2 = [number, number]
const l = new Layout(raw as unknown as Faculty), m = materials(), model = buildFaculty(l, m), solid = model.solid
/** A wall stands at this point at this height. */
const stands = (x: number, z: number, y: number, r = .17) => solid.some(s => s[4] <= y && s[5] >= y && segment(x, z, [s[0], s[1]], [s[2], s[3]]) < r)
const along = (p: P2[], f: (x: number, z: number, i: number) => void) => p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .1)); for (let k = 0; k < n; k++) f(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, i) })

test('every room is closed on all sides from the floor to the ceiling, except at its door', () => {
  const holes: string[] = [], look = (name: string, p: P2[], y: number, top: number, door: P2, half: number) => along(p, (x, z) => { if (!stands(x, z, y + top)) holes.push(`${name} top ${x.toFixed(1)},${z.toFixed(1)}`); if (Math.hypot(x - door[0], z - door[1]) > half + .1 && !stands(x, z, y + .5)) holes.push(`${name} ${x.toFixed(1)},${z.toFixed(1)}`) })
  for (const c of l.cells) look(`${c.label} ${c.block}${c.floor}`, c.region, levelY(c.floor), c.kind === 'amphi' ? 6.5 : 3.65, c.door, c.kind === 'amphi' ? .9 : .5); for (const s of SERVICES) if (s.kind !== 'library') look(s.label, l.regions.get(s) ?? s.p, levelY(s.floor), 3.65, s.door!, .5)
  expect(holes).toEqual([])
})
test('the outer walls of all floors are closed', () => {
  const holes: string[] = []
  for (const [n, o, y, all] of [['bc', BC_O, 0, 0], ['de', DE_O, 0, 0], ['bc low', BC_O, -4, 1], ['de low', DE_O, -4, 1], ['bc high', BC_HIGH, 4, 1], ['de high', DE_O, 4, 1], ...[JK, FOYER_A, FOYER_F, LINK, HALL].map((o, i) => [`ring ${i}`, o, 0, 0])] as [string, typeof BC_O, number, number][]) along(o.p, (x, z, i) => { if (!all && 'ou'.includes(o.s[i])) return; if (OPENINGS.some(q => !y && Math.hypot(q.at[0] - x, q.at[1] - z) < q.half + .1)) return; if (!stands(x, z, y + .5)) holes.push(`${n} ${x.toFixed(1)},${z.toFixed(1)}`) }); expect(holes).toEqual([])
})
test('no strip of floor is left between a room and a wall', () => {
  const lost: string[] = []
  for (const [b, floor, p] of [['bc', -1, BC_O.p], ['bc', 0, BC_O.p], ['bc', 1, BC_HIGH.p], ['de', -1, DE_O.p], ['de', 0, DE_O.p], ['de', 1, DE_O.p]] as ['bc' | 'de', number, P2[]][]) {
    const own = [...l.cells.filter(c => c.block === b && c.floor === floor).map(c => c.region), ...[...l.regions].filter(([s]) => b === 'bc' && s.floor === floor).map(([, q]) => q)], free = (x: number, z: number) => inside([x, z], p) && edge(x, z, p) > .15 && !own.some(q => inside([x, z], q) || edge(x, z, q) < .07)
    // a free point belongs to a passage when a square of 1.5 m of free floor contains it
    const X = p.map(q => q[0]), Z = p.map(q => q[1]), x0 = Math.min(...X), z0 = Math.min(...Z), h = .25, W = Math.ceil((Math.max(...X) - x0) / h), H = Math.ceil((Math.max(...Z) - z0) / h), g = Array.from({ length: W * H }, (_, i) => free(x0 + (i % W + .5) * h, z0 + (Math.floor(i / W) + .5) * h)), wide = new Array(W * H).fill(false), n = 5
    for (let i = 0; i + n <= W; i++) for (let j = 0; j + n <= H; j++) { let ok = true; for (let a = 0; ok && a < n * n; a++) ok = g[(j + Math.floor(a / n)) * W + i + a % n]; if (ok) for (let a = 0; a < n * n; a++) wide[(j + Math.floor(a / n)) * W + i + a % n] = true }
    // what can be reached from there without walls in between: only that counts, and corners at an angle always hold up to 90 cm that no square reaches
    const seen = wide.map(Boolean), queue = wide.flatMap((v, i) => v ? [i] : []); while (queue.length) { const i = queue.pop()!; for (const k of [i + 1, i - 1, i + W, i - W]) if (g[k] && !seen[k]) { seen[k] = true; queue.push(k) } }
    const near = (i: number) => { for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a * a + b * b < 14 && wide[i + a + b * W]) return true; return false }
    g.forEach((v, i) => { if (v && seen[i] && !near(i)) lost.push(`${b}${floor} ${(x0 + (i % W + .5) * h).toFixed(1)},${(z0 + (Math.floor(i / W) + .5) * h).toFixed(1)}`) })
  }
  expect(lost.length, lost.slice(0, 60).join(' | ')).toBe(0)
})
test('benches and plants stand clear of the walls and of each other', () => {
  const bad: string[] = [], check = (k: string, y: number, list: { kind: string; at: P2; turn: number }[]) => list.forEach((f, i) => {
    const [w, d] = f.kind === 'bench' ? [.86, .24] : [.27, .27], c = Math.cos(f.turn), s = Math.sin(f.turn), ring = Array.from({ length: 147 }, (_, k): P2 => { const u = w * ((k % 21) / 10 - 1), v = d * (Math.floor(k / 21) / 3 - 1); return [f.at[0] + u * c + v * s, f.at[1] - u * s + v * c] }); if (ring.some(q => stands(...q, y + .5, .07)) || !FLOORS.some(p => ring.every(q => inside(q, p)))) bad.push(`${k} ${f.kind} ${f.at}`)
    for (const g of list.slice(i + 1)) if (Math.hypot(g.at[0] - f.at[0], g.at[1] - f.at[1]) < (f.kind === 'bench' && g.kind === 'bench' ? 1.7 : .55) && f.turn === g.turn) bad.push(`${k} ${f.at} on ${g.at}`) })
  check('garden floor', 0, FIXTURES as never); for (const [k, q] of Object.entries(LANDINGS)) check(k, k.endsWith('-1') ? -4 : 4, q as never); expect(bad).toEqual([])
})

test('chairs of the offices stand free, and visitors look at the desk', () => {
  const all = [...DESKS.map(d => [d.floor, ...deskChair(d), d.turn] as const), ...SEATS.map(([f, x, z, t]) => [f, x, z, t] as const)], bad: string[] = []
  all.forEach(([f, x, z], i) => { if (stands(x, z, levelY(f) + .5, .33)) bad.push(`in a wall ${x},${z}`); all.forEach(([g, u, v], j) => { if (j > i && f === g && Math.hypot(u - x, v - z) < .55) bad.push(`too close ${x},${z} ${u},${v}`) }) })
  for (const [f, x, z, t] of SEATS) { const d = DESKS.find(d => d.floor === f && Math.hypot(d.x - x, d.z - z) < 1.6); if (d && (d.x - x) * -Math.sin(t) + (d.z - z) * -Math.cos(t) < .6) bad.push(`turned away ${x},${z}`) }
  expect(bad).toEqual([])
})
