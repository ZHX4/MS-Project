import * as THREE from 'three'
import { AMPHI_A, AMPHI_F, BC, CEILING, DE, DOOR, LEVEL, levelY, ORIGIN, SQUARE, STREET, WELLS, type Cell, Layout, type P2, type P3 } from './layout'
import { lettering, type Materials } from './materials'
import { many, Mesher, prop, type Spot3 } from './mesher'

type Style = 'w' | 'g' | 'b' | 'o' | 'd'                 // windows, glass, blank, open, doors
type Outline = { p: P2[]; s: string }

// ---- the ring at the level of the garden; one letter per edge
const RING_N: Outline = { p: [[88, 17.6], [92, 17.6], [92, 38.8], [149, 38.8], [149, 47.2], [147.5, 46.8], [100.7, 46.6], [90, 39.7], [77.5, 26.5], [54.1, 28.4], [45.4, 32], [47.5, 66.4], [46.5, 67.3], [32, 67.3], [30.8, 57.8], [35.1, 27.5], [35.7, 23.4], [42.2, 16.8], [56.4, 16.6], [56.8, 12.2], [80.7, 11.2], [84.8, 17.7]], s: 'booogwgwwgwgoowwbbwbwbb' }
const RING_S: Outline = { p: [[54, 76.5], [54.3, 76], [108.5, 76.4], [112.6, 91.6], [135.6, 99.8], [145.8, 99.8], [146, 105.9], [120.1, 105.6], [120, 124.6], [112, 124.4], [112, 86], [80.8, 86], [54, 85]], s: 'bwggwowwboowo' }
const HALL: Outline = { p: [[145.8, 99.8], [155.8, 88], [158.5, 71.5], [157, 53.4], [163, 59], [168.5, 59], [167.8, 88.9], [175.6, 89.5], [178.2, 94.8], [181.7, 96.9], [181.6, 107], [169, 107], [169, 109.2], [161.5, 109.2], [161.5, 106], [146, 106]], s: 'gggoowwbbwogdgoo' }
const BC_EDGES = 'wbbwbwbbwwogg', DE_P: P2[] = [[0.2, 67.3], [32, 67.3], [46.5, 67.3], [54, 76.5], [54, 85], [53, 121.6], [38, 121.7], [38.2, 114.8], [28.2, 114.4], [28.2, 95.6], [26.5, 93.6], [6.6, 93.5], [6.5, 83], [0, 82.9]], DE_EDGES = 'wogowbbwwbwbbb'
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, n = 14): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cz + r * Math.sin(a)] })
/** Concave glass of the two towers: towards the stairs for the low one, towards the road for the tall one. */
const T1_GLASS = arc(145.6, 126.2, 8.4, -80, -10), T2_GLASS = arc(182.6, 128, 7.6, -170, -100)

export type FloorView = 'outside' | 1 | 0 | -1
export type Labels = { cell: Cell; at: P3 }[]

export function buildFaculty(l: Layout, m: Materials) {
  const root = new THREE.Group(), G = (n: string) => { const g = new THREE.Group(); g.name = n; root.add(g); return g }
  const g = { earth: G('earth'), low: G('floor -1'), mid: G('floor 0'), midRoof: G('roof 0'), high: G('floor 1'), highRoof: G('roof 1'), tower: G('towers') }
  const M = Object.fromEntries(Object.keys(g).map(k => [k, new Mesher()])) as Record<keyof typeof g, Mesher>; for (const q of Object.values(M)) for (const x of [m.clear, m.dark, m.iron, m.ochre]) q.open.add(x)
  const frames: Record<string, Spot3[]> = { low: [], mid: [], high: [], tower: [] }

  /** Outer walls with their windows. */
  function facade(M: Mesher, into: Spot3[], o: Outline, y0: number, y1: number, floorY = y0) {
    o.p.forEach((a, i) => {
      const b = o.p[(i + 1) % o.p.length], style = (o.s[i] ?? 'b') as Style, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (style === 'o' || L < .2) return
      if (style === 'g') { M.wall(m.cream, a, b, y0, floorY + .3, .3); glass(M, a, b, floorY + .3, y1 - .6); M.wall(m.ochre, a, b, y1 - .6, y1, .34); return }
      if (style === 'd') { glass(M, a, b, floorY + 2.4, y1 - .3, true); M.wall(m.cream, a, b, y1 - .3, y1, .4); return }
      M.wall(m.cream, a, b, y0, y1, .3); M.wall(m.ochre, a, b, y1, y1 + .35, .42)
      if (style === 'w') { const n = Math.floor((L - 1) / 3.4), s = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (let k = 0; k < n; k++) { const t = (k + .5) / n; into.push({ at: [a[0] + (b[0] - a[0]) * t, floorY + 1.75, a[1] + (b[1] - a[1]) * t], turn: s }) } }
    })
  }
  function glass(M: Mesher, a: P2, b: P2, y0: number, y1: number, dark = false) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.6)); M.wall(dark ? m.dark : m.clear, a, b, y0, y1, .05)
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; M.box(m.iron, x - .05, y0, z - .05, x + .05, y1, z + .05) }
    M.wall(m.iron, a, b, y1 - .08, y1, .1); if (y1 - y0 > 2) M.wall(m.iron, a, b, y0 + 2.1, y0 + 2.2, .1)
  }

  // ---- earth under the ring, and the ground of the lowest floor
  M.earth.slab(m.soil, [...RING_N.p], -.12); M.earth.slab(m.soil, RING_S.p, -.12); M.earth.slab(m.soil, HALL.p, -.12)
  for (const o of [RING_N, RING_S, HALL]) o.p.forEach((a, i) => M.earth.wall(m.stone, a, o.p[(i + 1) % o.p.length], -5.6, -.12, .3))
  for (const p of [AMPHI_A, AMPHI_F]) { M.earth.slab(m.soil, p, -.12); p.forEach((a, i) => M.earth.wall(m.stone, a, p[(i + 1) % 4], -5.6, 0, .3)) }

  // ---- ring, hall and amphitheatres (level of the garden)
  for (const o of [RING_N, RING_S, HALL]) { M.mid.slab(m.terrazzo, o.p, 0); facade(M.mid, frames.mid, o, 0, LEVEL); M.midRoof.slab(m.roof, o.p, LEVEL + .05); M.midRoof.slab(m.white, o.p, LEVEL - .3, [], false) }
  for (const [p, open] of [[AMPHI_A, 2], [AMPHI_F, 0]] as [P2[], number][]) {
    M.mid.slab(m.terrazzo, p, 0)
    p.forEach((a, i) => { const b = p[(i + 1) % 4]; M.mid.wall(m.cream, a, b, i === open ? LEVEL - .3 : 0, 7, .35); M.midRoof.wall(m.ochre, a, b, 7, 7.4, .5) }); M.midRoof.slab(m.roof, p, 7.05); M.midRoof.slab(m.white, p, 6.6, [], false)
  }
  // drum of the hall
  const drum = arc(163.2, 98.4, 9.6, 0, 360, 40).slice(0, -1); drum.forEach((a, i) => { const b = drum[(i + 1) % drum.length]; M.midRoof.wall(m.cream, b, a, LEVEL, 5.7, .3); M.midRoof.wall(m.ochre, b, a, 5.7, 6.1, .45) }); M.midRoof.slab(m.roof, drum, 5.8)
  // stars of marble on the floor of the hall, administration counter, columns, kiosk, machines
  const starAt = (M: Mesher, x: number, z: number, r: number, y: number) => M.quad(m.mosaic, [x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r], [0, 0, 1, 0, 1, 1, 0, 1])
  for (const [x, z, r] of [[163, 97, 2.6], [156, 95, 1.6], [164.5, 103.5, 1.5], [163.5, 80, 1.4], [163.5, 68, 1.4]]) starAt(M.mid, x, z, r, .015)
  for (const [x, z] of [[158.5, 92.5], [168, 92.5], [160.4, 102.5], [168, 102.5]]) M.mid.box(m.cream, x - .3, 0, z - .3, x + .3, LEVEL - .3, z + .3)
  M.mid.wall(m.partition, [171.5, 90.2], [171.5, 104.5], 0, CEILING, .16, m.cut); M.mid.wall(m.partition, [171.5, 98], [181.4, 98], 0, CEILING, .16, m.cut); M.mid.box(m.wood, 170.2, 0, 94, 170.9, 1.1, 101)
  M.mid.box(m.wood, 148.6, 0, 102.6, 153.6, 1.1, 103.3); M.mid.box(m.ochre, 148.4, 2.5, 102.3, 153.8, 2.8, 105.4); M.mid.box(m.wood, 148.4, 0, 105, 153.8, 2.5, 105.4)
  for (const x of [146.3, 147.35]) { M.mid.box(m.iron, x, 0, 104.8, x + .95, 1.9, 105.6); M.mid.box(m.red, x + .08, .9, 104.74, x + .6, 1.75, 104.8) }

  // doctor and toilets: reported by the team, exact position not known
  const cabin = (x0: number, z0: number, x1: number, z1: number, door: 's' | 'e') => { const w = (a: P2, b: P2) => M.mid.wall(m.partition, a, b, 0, CEILING, .12, m.cut); w([x0, z1], [x0, z0]); w([x0, z0], [x1, z0]); if (door === 's') { w([x1, z0], [x1, z1]); w([x0, z1], [(x0 + x1) / 2 - .6, z1]); w([(x0 + x1) / 2 + .6, z1], [x1, z1]) } else { w([x0, z1], [x1, z1]); w([x1, z0], [x1, (z0 + z1) / 2 - .6]); w([x1, (z0 + z1) / 2 + .6], [x1, z1]) } }
  cabin(62, 12.8, 76, 16.8, 's'); cabin(44, 17.2, 54, 20.2, 's'); cabin(33.2, 47, 36.6, 58, 'e'); M.mid.box(m.white, 63, 0, 13.4, 65, .75, 14.3); M.mid.box(m.wood, 71, 0, 14, 72.6, .76, 14.8)
  for (let x = 45.4; x < 54; x += 1.4) M.mid.wall(m.white, [x, 17.3], [x, 18.6], .2, 2, .05); for (let z = 48.4; z < 58; z += 1.4) M.mid.wall(m.white, [33.3, z], [34.7, z], .2, 2, .05)

  // ---- the two blocks with three floors
  const blocks = [{ k: 'bc' as const, p: [...BC.slice(0, 13), [149, 47.2], [149, 39]] as P2[], s: BC_EDGES + 'ow' }, { k: 'de' as const, p: DE_P, s: DE_EDGES }]
  // BC has 14 corners; the wall between (149, 47.2) and (149, 39) is the corridor to the amphitheatres
  for (const b of blocks) {
    const solid = b.s.replace(/o/g, 'b').replace(/g/g, 'b'), upper = b.s.replace(/o/g, 'g'), w = WELLS[b.k], well: P2[] = [[w.x0, w.z0], [w.x1, w.z0], [w.x1, w.z1], [w.x0, w.z1]]
    M.low.slab(m.terrazzo, b.p, -LEVEL); facade(M.low, frames.low, { p: b.p, s: solid }, -5.6, 0, -LEVEL)
    M.mid.slab(m.terrazzo, b.p, 0, [well]); M.mid.slab(m.white, b.p, -.3, [well], false); facade(M.mid, frames.mid, { p: b.p, s: b.s }, 0, LEVEL)
    M.high.slab(m.terrazzo, b.p, LEVEL, [well]); M.high.slab(m.white, b.p, LEVEL - .3, [well], false); facade(M.high, frames.high, { p: b.p, s: upper }, LEVEL, 2 * LEVEL)
    M.highRoof.slab(m.roof, b.p, 2 * LEVEL + .05); M.highRoof.slab(m.white, b.p, 2 * LEVEL - .3, [], false)
    for (const [mesh, y] of [[M.low, -LEVEL], [M.mid, 0]] as [Mesher, number][]) {                    // two flights, one landing
      const xm = (w.x0 + w.x1) / 2, n = 12
      for (let i = 0; i < n; i++) { const h = LEVEL / 2 / n, z = w.z1 - 1.5 - (i + 1) * (w.z1 - w.z0 - 3) / n, d = (w.z1 - w.z0 - 3) / n; mesh.box(m.marble, w.x0, y + i * h, z, xm - .06, y + (i + 1) * h, z + d); const z2 = w.z0 + 1.5 + i * d; mesh.box(m.marble, xm + .06, y + LEVEL / 2 + i * h, z2, w.x1, y + LEVEL / 2 + (i + 1) * h, z2 + d, m.marble, true) }
      mesh.box(m.marble, w.x0, y + LEVEL / 2 - .2, w.z0, w.x1, y + LEVEL / 2, w.z0 + 1.5, m.marble, true)
    }
    for (const mesh of [M.mid, M.high]) { const y = mesh === M.mid ? 0 : LEVEL; for (const [a, c] of [[well[0], well[1]], [well[1], well[2]], [well[3], well[0]]]) mesh.wall(m.iron, a, c, y + .9, y + 1, .06) }
  }

  // ---- rooms
  const labels: Labels = [], doors: Record<string, Spot3[]> = { low: [], mid: [], high: [] }, seats: Record<string, Record<string, Spot3[]>> = { low: {}, mid: {}, high: {} }
  const layer = (c: Cell) => c.floor < 0 ? 'low' : c.floor ? 'high' : 'mid'
  for (const c of l.cells) {
    const key = layer(c), W = M[key], y = levelY(c.floor), put = (k: string, s: Spot3) => (seats[key][k] ??= []).push(s), corners: Record<string, [P2, P2]> = { n: [[c.x0, c.z0], [c.x1, c.z0]], s: [[c.x1, c.z1], [c.x0, c.z1]], w: [[c.x0, c.z1], [c.x0, c.z0]], e: [[c.x1, c.z0], [c.x1, c.z1]] }
    const top = c.kind === 'amphi' ? 6.4 : CEILING
    for (const [side, [a, b]] of Object.entries(corners)) {
      if (side !== c.side) { if (c.kind !== 'amphi' || side === 'w' || side === 'e') W.wall(m.partition, a, b, y, y + top, .12, m.cut); continue }
      const d = c.door, L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], half = c.kind === 'amphi' ? .9 : .5
      const p: P2 = [d[0] - u[0] * half, d[1] - u[1] * half], q: P2 = [d[0] + u[0] * half, d[1] + u[1] * half]
      W.wall(m.partition, a, p, y, y + top, .12, m.cut); W.wall(m.partition, q, b, y, y + top, .12, m.cut); W.wall(m.partition, p, q, y + 2.2, y + top, .12, m.cut)
      const leaf = Math.atan2(-u[1], u[0]); doors[key].push({ at: [p[0], y, p[1]], turn: leaf - (c.side === 'n' || c.side === 'e' ? 1.35 : -1.35) * (c.side === 'n' || c.side === 's' ? 1 : 1) })
    }
    labels.push({ cell: c, at: [(c.x0 + c.x1) / 2, y + .03, (c.z0 + c.z1) / 2] })
    if (c.kind === 'amphi') {
      const s = c.side === 's', D = c.z1 - c.z0; W.box(m.wood, (c.x0 + c.x1) / 2 - 2, y, s ? c.z1 - 3.6 : c.z0 + 2.6, (c.x0 + c.x1) / 2 + 2, y + .9, s ? c.z1 - 2.6 : c.z0 + 3.6)
      const mid = (c.x0 + c.x1) / 2
      for (let d = 6; d < D - .4; d += 1.1) { const z = s ? c.z1 - d - .55 : c.z0 + d + .55, h = Layout.step(c, z), z0 = z - .55, z1 = z + .55; W.box(m.terrazzo, c.x0 + .06, y - .05, z0, c.x1 - .06, y + h, z1); const f = s ? z + .42 : z - .42; for (const [x0, x1] of [[c.x0 + .4, mid - .65], [mid + .65, c.x1 - .4]]) { W.box(m.wood, x0, y + h + .62, f - .16, x1, y + h + .68, f + .16, m.wood, true); W.box(m.wood, x0, y + h + .38, z - .14, x1, y + h + .43, z + .16, m.wood, true) } }
      W.quad(m.white, s ? [mid + 3, y + 1.2, c.z1 - .2] : [mid - 3, y + 1.2, c.z0 + .2], s ? [mid - 3, y + 1.2, c.z1 - .2] : [mid + 3, y + 1.2, c.z0 + .2], s ? [mid - 3, y + 3.2, c.z1 - .2] : [mid + 3, y + 3.2, c.z0 + .2], s ? [mid + 3, y + 3.2, c.z1 - .2] : [mid - 3, y + 3.2, c.z0 + .2])
      continue
    }
    const xm = (c.x0 + c.x1) / 2, zm = (c.z0 + c.z1) / 2
    if (c.kind === 'prayer') { for (let z = c.z0 + .7; z < c.z1 - .8; z += 1.15) for (let x = c.x0 + .6; x < c.x1 - .6; x += .8) put('rug', { at: [x, y + .02, z] }); continue }
    if (c.kind === 'library') { for (let x = c.x0 + .8; x < c.x1 - 1; x += 1.05) put('shelf', { at: [x, y, c.z0 + .35] }); W.box(m.wood, c.x0 + .4, y, c.z0 + 1.8, xm + .5, y + 1.05, c.z0 + 2.4); for (let i = 0; i < 20; i += 4) put('table', { at: [xm - 2.4 + (i % 12) / 4 * 2.4, y, zm + 1 + Math.floor(i / 12) * 2.4] }); continue }
    const long = c.z1 - c.z0 >= c.x1 - c.x0, board: [P3, P3] = long ? [[xm - 1.8, y + 1, c.z0 + .1], [xm + 1.8, y + 2.2, c.z0 + .14]] : [[c.x0 + .1, y + 1, zm - 1.8], [c.x0 + .14, y + 2.2, zm + 1.8]]; W.box(m.white, ...board[0], ...board[1])
    put('teacher', { at: long ? [c.x1 - 1.5, y, c.z0 + 1.2] : [c.x0 + 1.2, y, c.z0 + 1.5], turn: long ? 0 : Math.PI / 2 })
    for (let i = 0; i < l.capacity(c); i++) { const [at, turn] = l.seat(c, i); put(c.kind, { at, turn }) }
  }

  // ---- towers
  const tower = (M: Mesher, p: P2[], arcAt: P2[], top: number, from: number) => {
    const on = (q: P2) => arcAt.some(r => r[0] === q[0] && r[1] === q[1])
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (!from && arcAt === T1_GLASS && a[1] === 106 && b[1] === 106) return
      if (!from && arcAt === T1_GLASS && on(a) && b[1] === 124.9) { const at = (x: number): P2 => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])]; M.wall(m.cream, a, at(155.7), -5.6, top, .4); M.wall(m.cream, at(160.3), b, -5.6, top, .4); M.wall(m.cream, at(155.7), at(160.3), 3.85, top, .4); return }
      if (on(a) && on(b)) { M.wall(m.curtain, a, b, from + (from ? 0 : 3.6), top, .15); if (!from) M.wall(m.dark, a, b, p.length && arcAt === T2_GLASS ? SQUARE : 0, 3.6, .15) } else M.wall(m.cream, a, b, from ? from : -5.6, top, .4) })
    if (from) M.slab(m.roof, p, top - .4)
  }
  const T1: P2[] = [[146, 106], ...T1_GLASS.slice(0, 1), ...T1_GLASS.slice(1), [161.2, 124.9], [161.5, 106]], T2: P2[] = [[167.2, 107], [167.2, 127.3], [175.1, 127.3], ...T2_GLASS, [181.7, 120.4], [181.7, 107]]
  for (const [p, glassAt, top] of [[T1, T1_GLASS, 17.2], [T2, T2_GLASS, 25.5]] as [P2[], P2[], number][]) { M.mid.slab(m.marble, p, .01); M.midRoof.slab(m.white, p, 3.9, [], false); tower(M.mid, p, glassAt, LEVEL, 0); tower(M.tower, p, glassAt, top, LEVEL) }
  /** Ochre slabs that frame the glass, with a sloping top, as on the photographs. */
  const fin = (a: P2, b: P2, top: number, rise: number) => { for (const [mesh, y0, y1] of [[M.mid, SQUARE, LEVEL], [M.tower, LEVEL, top]] as [Mesher, number, number][]) mesh.wall(m.ochre, a, b, y0, y1, .75)
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L * .375, nz = -(b[0] - a[0]) / L * .375, q = (p: P2, s: number, y: number): P3 => [p[0] + s * nx, y, p[1] + s * nz]
    M.tower.quad(m.ochre, q(a, -1, top), q(b, -1, top), q(b, -1, top + rise), q(a, -1, top)); M.tower.quad(m.ochre, q(b, 1, top), q(a, 1, top), q(a, 1, top), q(b, 1, top + rise)); M.tower.quad(m.ochre, q(a, 1, top), q(a, -1, top), q(b, -1, top + rise), q(b, 1, top + rise)); M.tower.quad(m.ochre, q(b, -1, top), q(b, 1, top), q(b, 1, top + rise), q(b, -1, top + rise)) }
  fin([153.95, 119], [153.95, 127.6], 17.2, 2.4); fin([151, 117.9], [145.4, 117.9], 14.6, .5); fin([175.1, 121], [175.1, 129.4], 25.5, 2.2); fin([176, 120.4], [184.2, 120.4], 25.5, 1.6)
  // west face of the tall tower: five rows of strip windows; south face of the low one: entrance and letters
  const strips: Spot3[] = []; for (let r = 0; r < 5; r++) for (const z of [112.2, 115.4, 118.6]) strips.push({ at: [167, 8.4 + r * 3.7, z], turn: Math.PI / 2, size: [1.52, .95, 1.4] }); frames.tower.push(...strips)
  // entrance, as on the photograph: glazed hall on the left, door in the low tower, green marble frame, glazed hall between the towers
  /** A glazed bay with a door in the middle; only one bay has its door open. */
  const glazing = (x0: number, x1: number, z: number, top: number, open = false) => {
    const mid = (x0 + x1) / 2, w = open ? 1.4 : 1, bar = (x: number, h: number, t = .05) => M.mid.box(m.iron, x - t, 0, z - .02, x + t, h, z + .12)
    M.mid.wall(m.dark, [mid - w, z], [x0, z], .12, top, .08); M.mid.wall(m.dark, [x1, z], [mid + w, z], .12, top, .08); M.mid.wall(m.dark, [mid + w, z], [mid - w, z], open ? 2.5 : .12, top, .08)
    for (const x of [x0, x1]) M.mid.box(m.iron, x - .07, 0, z - .1, x + .07, top, z + .1); M.mid.box(m.iron, x0, top - .1, z - .1, x1, top, z + .1)
    bar(mid - w, 2.5); bar(mid + w, 2.5); M.mid.box(m.iron, mid - w, 2.42, z - .02, mid + w, 2.52, z + .12)
    if (!open) { bar(mid, 2.5, .04); M.mid.box(m.iron, mid - w, 1, z - .02, mid + w, 1.07, z + .12) }
    M.mid.solid.push(...(open ? [[x0, z, mid - w, z, 0, top], [mid + w, z, x1, z, 0, top]] : [[x0, z, x1, z, 0, top]]))
  }
  M.mid.slab(m.marble, [[144.6, 117], [154, 117], [154, 125.6], [144.6, 125.6]], .02); M.mid.slab(m.marble, [[161.5, 106], [167.2, 106], [167.2, 125.6], [161.5, 125.6]], .02)
  M.mid.box(m.cream, 144.6, SQUARE, 117.6, 145, 5.2, 125.3); M.mid.box(m.cream, 145, SQUARE, 124.7, 146.1, 5.2, 125.3); M.mid.box(m.cream, 146.1, 4, 124.7, 153.6, 5.2, 125.3); M.midRoof.slab(m.roof, [[144.6, 117.6], [154, 117.6], [154, 125.3], [144.6, 125.3]], 5.15); M.mid.box(m.ochre, 144.5, 5.2, 124.6, 153.6, 5.38, 125.4); M.mid.box(m.ochre, 144.5, 5.2, 117.6, 144.9, 5.38, 125.4); glazing(146.1, 153.4, 125, 4)
  glazing(155.7, 160.3, 125.25, 3.9, true)
  M.mid.box(m.greenMarble, 160.75, 0, 124.95, 163.1, 2.95, 125.42); M.mid.box(m.cream, 161.1, 0, 125.4, 162.75, 2.1, 125.5); M.mid.box(m.cream, 161.35, 2.1, 125.4, 162.5, 2.5, 125.5); M.mid.box(m.iron, 161.6, 1.6, 125.48, 162.25, 2, 125.54)
  M.mid.box(m.cream, 161.5, 0, 124.5, 163.1, 3.7, 124.95); M.mid.box(m.cream, 161.5, 3.7, 124.5, 167.2, 5, 125, m.cream, true); M.mid.box(m.ochre, 161.5, 5, 124.4, 167.2, 5.12, 125.05); M.midRoof.slab(m.roof, [[161.5, 106], [167.2, 106], [167.2, 124.6], [161.5, 124.6]], 4.95); M.midRoof.slab(m.white, [[161.5, 109], [167.2, 109], [167.2, 124.6], [161.5, 124.6]], 3.6, [], false); glazing(163.1, 167.1, 124.75, 3.7)
  M.tower.box(m.cream, 161.5, 5, 107, 167.2, 7.4, 116.5, m.roof); M.tower.box(m.ochre, 161.4, 7.4, 116.2, 167.3, 7.65, 116.7)
  for (let i = 0; i < 5; i++) { const z = 125.6 + i * .5, y = SQUARE * i / 5; M.mid.box(m.marble, 145, SQUARE - .3, z - .02, 171.6, y - .005, z + .5); for (let x = 145.6 + (i * 1.7) % 3.4; x < 170; x += 3.4) M.mid.box(m.greenMarble, x, y + SQUARE / 5 + .02, z + .485, x + 1.5, y - .03, z + .51) }
  M.mid.box(m.cream, 171.6, SQUARE, 125.6, 172, .25, 128); M.mid.box(m.cream, 144.6, SQUARE, 125.3, 145, .25, 128)
  // canopy with the French name, in front of the glass of the tall tower
  T2_GLASS.forEach((a, i) => { const b = T2_GLASS[i + 1]; if (b) M.mid.wall(m.ochre, a, b, 3.5, 5, .7) })
  const ac = (x: number, y: number, z: number, turn: number): Spot3 => ({ at: [x, y, z], turn })
  const units = [...[5.4, 9.4, 13.4, 17.4, 21.4].map(y => ac(171.2, y, 127.75, 0)), ...[6, 10, 14, 18, 22].map(y => ac(182.1, y, 113, Math.PI / 2)), ...[13.4, 10].flatMap(y => [ac(156.7, y, 125.35, 0), ac(158.5, y, 125.35, 0)])]
  const unit = prop([{ box: [.95, .75, .4], at: [0, 0, 0], color: '#d9d4c8' }, { cyl: [.27, .27, .06, 14], at: [-.14, 0, .2], rot: [Math.PI / 2, 0, 0], color: '#5c5c58' }]); g.tower.add(many(unit, m.props, units))
  const mast = prop([{ cyl: [.05, .09, 6.5, 6], at: [0, 3.2, 0], color: '#8b8f93' }, { box: [.25, 1.3, .16], at: [.3, 5.8, 0], color: '#e8e8e6' }, { box: [.25, 1.3, .16], at: [-.3, 5.8, .1], color: '#e8e8e6' }, { cyl: [.03, .03, 3, 5], at: [.8, 1.5, .4], color: '#8b8f93' }]); g.tower.add(many(mast, m.props, [{ at: [172, 25.1, 114] }, { at: [157, 16.8, 116], size: .7 }]))
  const sign = (text: string, w: number, h: number, at: P3, turn: number, font: string) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lettering(text, w, h, font)); o.position.set(at[0] - ORIGIN[0], at[1], at[2] - ORIGIN[1]); o.rotation.y = turn; g.tower.add(o) }
  sign('كلية العلوم', 6.4, 1.7, [157.6, 15.6, 125.24], 0, '700 $ "IBM Plex Sans Arabic", sans-serif')
  // the French name follows the arc: one flat sheet per letter group
  const name = 'Faculté des Sciences', K = name.length; [...name].forEach((ch, i) => { if (ch === ' ') return; const a = (-164 + 58 * (i + .5) / K) * Math.PI / 180, r = 7.2; const o = new THREE.Mesh(new THREE.PlaneGeometry(.52, .95), lettering(ch, .52, .95, '700 $ "Archivo Variable", sans-serif')); o.position.set(182.6 + r * Math.cos(a) - ORIGIN[0], 4.25, 128 + r * Math.sin(a) - ORIGIN[1]); o.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); g.mid.add(o) })

  // ---- square in front of the entrance, main stairs, planters
  const plaza: P2[] = [[146, 105.9], [161.5, 109.3], [169, 109.3], [188, 107], [190, 118], [188, 128], [181, 136], [172, 138.4], [147.4, 138.4], [147.4, 125]]
  M.earth.slab(m.marble, plaza, SQUARE); for (let i = 3; i < 9; i++) M.earth.wall(m.cream, plaza[i], plaza[i + 1], -5.6, i === 7 ? SQUARE : SQUARE + .5, .4)
  for (const [x, z, r] of [[149.4, 131.6, 1.7], [157.2, 131.6, 2.1], [165.2, 131.6, 2.1], [173, 131.6, 1.9]]) starAt(M.earth, x, z, r, SQUARE + .015); for (const z of [112, 118.6]) starAt(M.mid, 164.35, z, 1.8, .03), starAt(M.mid, DOOR, z, 1.8, .03)
  const n = 30; for (let i = 0; i < n; i++) { const z = 137 + i * .5, y = SQUARE + (STREET - SQUARE) * (i + 1) / n; for (const [x0, x1] of [[148.4, 156.7], [157.3, 165.6]]) M.earth.box(m.marble, x0, y - .5, z, x1, y + (SQUARE - STREET) / n, z + .5) }
  for (const [x0, x1] of [[147.4, 148.4], [156.7, 157.3], [165.6, 166.6]]) { const a: P3 = [x0, SQUARE + .5, 137], b: P3 = [x1, SQUARE + .5, 137]; M.earth.quad(m.cream, [x0, STREET + .5, 152.4], [x1, STREET + .5, 152.4], b, a); M.earth.quad(m.cream, [x1, STREET - .6, 152.4], [x1, STREET - .6, 137], b, [x1, STREET + .5, 152.4]); M.earth.quad(m.cream, [x0, STREET - .6, 137], [x0, STREET - .6, 152.4], [x0, STREET + .5, 152.4], a); M.earth.quad(m.cream, [x0, STREET - .6, 152.4], [x1, STREET - .6, 152.4], [x1, STREET + .5, 152.4], [x0, STREET + .5, 152.4]) }
  for (const x of [157, 166.1]) for (let i = 0; i <= 15; i++) { const z = 137 + i, y = SQUARE + (STREET - SQUARE) * i / 15 + .5; M.earth.box(m.iron, x - .03, y, z - .03, x + .03, y + .95, z + .03); if (i < 15) { const y2 = SQUARE + (STREET - SQUARE) * (i + 1) / 15 + .5; for (const h of [.93, .5, .1]) M.earth.quad(m.iron, [x + .03, y + h, z], [x + .03, y2 + h, z + 1], [x + .03, y2 + h + .06, z + 1], [x + .03, y + h + .06, z]), M.earth.quad(m.iron, [x - .03, y2 + h, z + 1], [x - .03, y + h, z], [x - .03, y + h + .06, z], [x - .03, y2 + h + .06, z + 1]) } }
  for (let i = 0; i < 6; i++) { const z = 137.5 + i * 2.4, y = SQUARE + (STREET - SQUARE) * (i + 1) / 6.2 + .5; M.earth.box(m.stone, 128, y - 1.7, z, 147.4, y, z + .5); M.earth.quad(m.soil, [128, y - .1, z + .3], [147.4, y - .1, z + .3], [147.4, y - .1, z - 2], [128, y - .1, z - 2]) }

  for (const [k, group] of Object.entries(g)) M[k as keyof typeof g].build(group)
  // ---- windows and furniture, instanced
  const win = prop([{ box: [2.1, 1.5, .1], at: [0, 0, 0], color: '#7d2f36' }]), pane = new THREE.BoxGeometry(.92, 1.3, .14)
  for (const [k, s] of Object.entries(frames)) { const t = k === 'tower', into = g[k as 'low']; into.add(many(t ? prop([{ box: [2.1, 1.5, .3], at: [0, 0, 0], color: '#23303a' }]) : win, m.props, s, false)); const p: Spot3[] = s.flatMap(q => [-.5, .5].map(o => ({ at: [q.at[0] + Math.cos(q.turn!) * o * (t ? 1.5 : 1), q.at[1], q.at[2] - Math.sin(q.turn!) * o * (t ? 1.5 : 1)] as P3, turn: q.turn, size: t ? [1.5, .85, 2.6] as P3 : [1, 1, 3] as P3 }))); into.add(many(pane, m.pane, p, false)) }
  const wood = '#cf9f63', pale = '#ece7da', red = '#8c2f33', black = '#26282b', chair = [{ box: [.4, .04, .38], at: [0, .45, .05], color: wood }, { box: [.4, .28, .03], at: [0, .78, .26], color: wood }, { box: [.36, .43, .03], at: [0, .22, .2], color: black }] as const
  const props: Record<string, THREE.BufferGeometry> = {
    classroom: prop([...chair as any, { box: [.7, .04, .42], at: [0, .74, -.48], color: wood }, { box: [.6, .72, .03], at: [0, .36, -.52], color: black }]),
    computer_lab: prop([...chair as any, { box: [.72, .04, .6], at: [0, .74, -.55], color: pale }, { box: [.03, .72, .5], at: [.33, .36, -.55], color: black }, { box: [.46, .3, .03], at: [0, 1.02, -.66], color: black }, { box: [.42, .25, .01], at: [0, 1.02, -.642], color: '#4f94d8' }, { box: [.1, .12, .1], at: [0, .82, -.67], color: black }, { box: [.4, .02, .14], at: [0, .77, -.42], color: '#3b3d40' }]),
    science_lab: prop([{ cyl: [.16, .16, .04, 10], at: [0, .6, .08], color: wood }, { cyl: [.03, .03, .58, 5], at: [0, .3, .08], color: red }, { box: [.72, .05, .62], at: [0, .9, -.52], color: '#f7f6f1' }, { box: [.72, .05, .04], at: [0, .86, -.2], color: red }, { box: [.05, .86, .5], at: [.32, .44, -.52], color: red }, { cyl: [.04, .06, .16, 8], at: [-.18, 1, -.6], color: '#a8d0dc' }]),
    teacher: prop([{ box: [1.5, .05, .7], at: [0, .76, 0], color: '#7a4a30' }, { box: [1.4, .7, .04], at: [0, .4, .28], color: '#7a4a30' }, { box: [.45, .5, .05], at: [0, .7, -.7], color: black }]), rug: prop([{ box: [.7, .02, 1.05], at: [0, 0, 0], color: '#1e5a4b' }, { box: [.5, .024, .8], at: [0, 0, 0], color: '#c8925a' }, { box: [.36, .028, .62], at: [0, 0, 0], color: '#22473f' }]),
    shelf: prop([{ box: [1, 2, .4], at: [0, 1, 0], color: '#2b56a0' }, ...[.35, .8, 1.25, 1.7].map((y, i) => ({ box: [.9, .28, .06] as P3, at: [0, y, .19] as P3, color: ['#c9553f', '#e3cf9d', '#4f8a5e', '#7c6aa8'][i] }))]), table: prop([{ box: [1.6, .05, .9], at: [0, .74, 0], color: wood }, { box: [.05, .72, .7], at: [.7, .36, 0], color: black }, { box: [.05, .72, .7], at: [-.7, .36, 0], color: black }, ...[-.42, .42].flatMap(x => [-.75, .75].map(z => ({ box: [.4, .05, .4] as P3, at: [x, .45, z] as P3, color: wood })))]),
  }
  const doorLeaf = prop([{ box: [.96, 2.15, .05], at: [.48, 1.08, 0], color: '#f0ede4' }, { box: [.7, .8, .07], at: [.48, 1.55, 0], color: '#dcd7ca' }, { box: [.7, .7, .07], at: [.48, .55, 0], color: '#dcd7ca' }])
  for (const k of ['low', 'mid', 'high'] as const) { g[k].add(many(doorLeaf, m.props, doors[k], false)); for (const [n, s] of Object.entries(seats[k])) g[k].add(many(props[n], m.props, s, false)) }
  return { root, groups: g, labels, solid: Object.values(M).flatMap(q => q.solid) }
}
export type FacultyModel = ReturnType<typeof buildFaculty>
