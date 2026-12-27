import * as THREE from 'three'
import { AGRONOMY, AGRONOMY_YARDS, ECONOMICS, GREEN_GATE, LOW_WING, PAVED, PORCH, RECTORATE, YARDS } from './campus'
import type { Materials } from './materials'
import { many, prop, type Mesher, type Spot3 } from './mesher'
import { STREET, type P2, type P3 } from './plan'

const LOW = STREET - .14, area = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)
/** Everything south of the main road that is built: paving with kerbs, the buildings opposite, the fence and the green gate.
 *  Outlines are real; heights, windows and colours of the buildings are drawn like those of our faculty. */
export function buildSouth(root: THREE.Object3D, M: Mesher, m: Materials) {
  const solid: number[][] = []
  // ---- raised paving
  for (const [n, p] of Object.entries(PAVED)) M.prism(n === 'pink' || n === 'front' ? m.pinkPaving : m.pale, p, LOW - .1, STREET)
  const stones: Record<string, Spot3[]> = { red: [], pale: [], grey: [] }
  const kerb = (l: P2[], two: boolean) => { let i = 0; l.slice(1).forEach((b, j) => { const a = l[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.2)); for (let k = 0; k < n; k++, i++) { const t = (k + .5) / n; (two ? i % 2 ? stones.red : stones.pale : stones.grey).push({ at: [a[0] + (b[0] - a[0]) * t, LOW, a[1] + (b[1] - a[1]) * t], turn: Math.atan2(-(b[1] - a[1]), b[0] - a[0]), size: [L / n / 1.2, 1, 1] }) } }) }
  const round = (p: P2[]) => [...p, p[0]]
  kerb([[206, 155.6], [129.2, 155.6], [128.3, 154.8], [128.3, 151.8]], true); kerb(PAVED.edge.slice(0, 7), true); kerb([[330, 166.5], [184.4, 166.5], [181.6, 170], [178.2, 173.8]], true); kerb(round(PAVED.pink), true); kerb(round(PAVED.long), false); kerb(PAVED.west.slice(0, 6), false)
  for (const [k, c] of [['red', '#b23a33'], ['pale', '#efece4'], ['grey', '#c9c1b2']]) root.add(many(prop([{ box: [1.19, .34, .24], at: [0, .005, 0], color: c }]), m.props, stones[k], false))

  // ---- buildings: walls along the outline, rows of windows, a parapet with an ochre edge
  const glass: Spot3[] = [], shade: Spot3[] = []
  const house = (out: P2[], yards: P2[][], floors: number, h = 3.7, base = LOW) => {
    const top = base + floors * h; M.slab(m.roof, out, top, yards)
    for (const [r, p] of [out, ...yards].entries()) { const q = area(p) > 0 === !r ? [...p].reverse() : p
      q.forEach((a, i) => { const b = q[(i + 1) % q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, wall = L < 7.2 && L > 3 && !r ? m.ochre : m.cream; if (L < .05) return
        M.quad(wall, [a[0], base - .4, a[1]], [b[0], base - .4, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], [0, 0, L, 0, L, top - base, 0, top - base]); M.wall(m.cream, a, b, top - .02, top + .62, .3, m.ochre); if (!r) solid.push([...a, ...b, base - 1, top])
        if (L < 4.4) return; const n = Math.max(1, Math.floor((L - 1.2) / 3.5)), turn = Math.atan2(-uz, ux), step = L / n
        for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) { const s = (k + .5) * step, y = base + f * h + 1.95, x = a[0] + ux * s, z = a[1] + uz * s; glass.push({ at: [x + nx * .02, y, z + nz * .02], turn, size: [Math.min(2.4, step - 1), 1, 1] }); shade.push({ at: [x + nx * .3, y + .98, z + nz * .3], turn, size: [Math.min(2.9, step - .5), 1, 1] }) }
      }) }
  }
  house(ECONOMICS, YARDS, 3); house(LOW_WING, [], 1, 4.2); house(RECTORATE, [], 6); house(AGRONOMY, AGRONOMY_YARDS, 3)
  root.add(many(new THREE.BoxGeometry(1, 1.55, .1), m.pane, glass, false), many(prop([{ box: [1, .1, .62], at: [0, 0, 0], color: '#c79a5e' }]), m.props, shade, false))
  // porch of the building opposite
  M.prism(m.cream, PORCH, LOW + 3.5, LOW + 4.1, m.roof, true); for (const x of [196, 199.6, 203, 206.6]) M.box(m.ochre, x - .2, STREET, 167.9, x + .2, LOW + 3.5, 168.3); M.box(m.dark, 197, STREET, 172.3, 205.6, STREET + 2.9, 172.38)
  // white strip of roof lights along the courtyards
  const roof = LOW + 11.1, lights: Spot3[] = [], strip = (a: P2, b: P2, w: number, n: number) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, q = (p: P2, s: number): P3 => [p[0] + uz * s, roof + .05, p[1] - ux * s]; M.quad(m.white, q(a, .2), q(b, .2), q(b, w), q(a, w)); for (let i = 0; i < n; i++) { const s = (i + .5) / n * L; lights.push({ at: [a[0] + ux * s + uz * w * .5, roof + .2, a[1] + uz * s - ux * w * .5], turn: Math.atan2(-uz, ux) }) } }
  strip([142.8, 226.7], [188.6, 182.6], 4.4, 12); strip([142.3, 255.4], [142.8, 226.7], 3.8, 8); strip([142.3, 310.8], [142.5, 267.1], 3.8, 11)
  root.add(many(prop([{ box: [2.5, .3, 1.1], at: [0, 0, 0], color: '#ddd6c6' }, { box: [2.2, .32, .8], at: [0, .01, 0], color: '#453c33' }]), m.props, lights, false))

  // ---- fence with brick piers on the west side of the road, wall north of the field
  const G = GREEN_GATE, pier: Spot3[] = [], rail: Spot3[] = [], fence = (a: P2, b: P2) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 3), turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (let i = 0; i <= n; i++) { const p = (t: number): P3 => [a[0] + (b[0] - a[0]) * t / n, LOW, a[1] + (b[1] - a[1]) * t / n]; pier.push({ at: p(i) }); if (i < n) rail.push({ at: p(i + .5), turn, size: [L / n / 3, 1, 1] }) } solid.push([...a, ...b, LOW - 1, LOW + 2]) }
  fence([107.3, 149.6], [109.2, 207.7]); fence([109.2, 207.7], [109.2, G.door - 2.6]); fence([109.2, G.door + 2.6], [109.5, 440]); fence([-18, 149], [107.3, 149.6])
  root.add(many(prop([{ box: [.42, 2.05, .42], at: [0, 1.02, 0], color: '#a5573f' }, { box: [.54, .1, .54], at: [0, 2.1, 0], color: '#e0d5bf' }]), m.props, pier), many(prop([{ box: [3, .7, .2], at: [0, .35, 0], color: '#dccdb0' }, { box: [3, .05, .05], at: [0, 1.85, 0], color: '#2f3a36' }, { box: [3, .05, .05], at: [0, .85, 0], color: '#2f3a36' }, ...Array.from({ length: 13 }, (_, i) => ({ box: [.028, 1.05, .028] as P3, at: [-1.38 + i * .23, 1.35, 0] as P3, color: '#2f3a36' }))]), m.props, rail, false))
  // the gate: a flat green roof on posts, open passage in the middle
  M.box(m.greenRoof, G.x0, LOW + 3.5, G.z0, G.x1, LOW + 3.82, G.z1, m.greenRoof, true); M.box(m.white, G.x0 + .1, LOW + 3.3, G.z0 + .1, G.x1 - .1, LOW + 3.5, G.z1 - .1, m.white, true)
  for (const x of [G.x0 + .5, 109.2, G.x1 - .5]) for (const z of [G.z0 + .4, G.door - 2.4, G.door + 2.4, G.z1 - .4]) M.box(m.ochre, x - .2, LOW, z - .2, x + .2, LOW + 3.4, z + .2)
  M.box(m.cream, 107.4, LOW, G.z0 + .5, 111.2, LOW + 3.3, G.door - 2.5); M.box(m.pane, 111.18, LOW + 1.1, G.z0 + .8, 111.24, LOW + 2.4, G.door - 2.9); solid.push([107.4, G.door - 2.5, 111.2, G.door - 2.5, LOW - 1, LOW + 3], [111.2, G.z0 + .5, 111.2, G.door - 2.5, LOW - 1, LOW + 3])
  M.prism(m.pale, [[104, G.z0], [109.4, G.z0], [109.4, G.z1], [104, G.z1]], LOW - .1, STREET)
  // long green shelter of the bus station
  M.box(m.greenRoof, 105.2, LOW + 2.9, 251.5, 107.5, LOW + 3.05, 398, m.greenRoof, true); const post: Spot3[] = []; for (let z = 252; z < 399; z += 4.85) post.push({ at: [106.4, LOW, z] }); root.add(many(prop([{ box: [.12, 2.95, .12], at: [0, 1.47, 0], color: '#5d7468' }]), m.props, post))
  return solid
}
