import * as THREE from 'three'
import { CEILING, edge, local, FLOORS, SERVICES, A_O, AMPHI_A, AMPHI_F, AMPHIS, BC, BC_HIGH, BC_O, COURT, DE, DE_O, DOOR, F_O, FOYER_A, FOYER_F, HALL, inside, JK, LEVEL, levelY, LINK, OLD_LIBRARY, OPENINGS, ORIGIN, SQUARE, STAIRS, STARS, STREET, T1, T1_GLASS, T2, T2_GLASS, END_WALL, WALL_OPENING, type Cell, type Layout, type Outline, type P2, type P3 } from './layout'
import { drawOpening, drawStair, drawWell, onWall } from './parts'
import { lettering, type Materials } from './materials'
import { many, Mesher, prop, type Piece, type Spot3 } from './mesher'
import { buildRooms } from './rooms'
import { Walls, type Hole } from './walls'

/** Corridors around the garden, with the roof on them. */
const RING = [JK, FOYER_A, FOYER_F, LINK, HALL]
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, n = 14): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cz + r * Math.sin(a)] })
/** Outline of the low tower on the ground: the glazed annex on its left fills the corner under the curved glass. */
export const LOBBY: P2[] = [[145, 105.9], [145, 113.5], [144.6, 113.5], [144.6, 125.2], [153.9, 125.2], [153.95, 124.75], [161.2, 124.9], [161.5, 106]]

/** Passage beside the entrance, between the two towers. */
export const PASSAGE: P2[] = [[161.5, 106], [167.2, 106], [167.2, 124.9], [161.2, 124.9]]

/** The two round trees of the courtyard. */
export const YARD_TREES: P2[] = [[126.6, 114.4], [138, 114.8]]
export type FloorView = 'outside' | 1 | 0 | -1
export type Labels = { cell: Cell; at: P3 }[]

export function buildFaculty(l: Layout, m: Materials) {
  const root = new THREE.Group(), G = (n: string) => { const g = new THREE.Group(); g.name = n; root.add(g); return g }
  const g = { earth: G('earth'), low: G('floor -1'), low2: G('ceiling -1'), stairs: G('stairs -1'), shaft: G('shaft'), mid: G('floor 0'), midRoof: G('roof 0'), high: G('floor 1'), highRoof: G('roof 1'), tower: G('towers'), old: G('old library') }
  const F = (into: THREE.Group) => { const f = new THREE.Group(); into.add(f); return f }, furn = { low: F(g.low), mid: F(g.mid), high: F(g.high) }                 // what is only seen from inside or without the roof
  const M = Object.fromEntries(Object.keys(g).map(k => [k, new Mesher()])) as Record<keyof typeof g, Mesher>; for (const q of Object.values(M)) for (const x of [m.clear, m.dark, m.iron, m.ochre, m.mirror, m.aluminium, m.wine, m.wineSheet]) q.open.add(x)
  const frames: Record<string, Spot3[]> = { tower: [] }, windows: Record<'low' | 'mid' | 'high', Spot3[]> = { low: [], mid: [], high: [] }, gems: Spot3[] = []
  // ---- the finish of a wall depends on the space in front of it
  const wet = (n: number) => SERVICES.filter(s => s.floor === n && ['women', 'men', 'wc'].includes(s.kind)).map(s => l.regions.get(s) ?? s.p), wets = { low: wet(-1), mid: wet(0), high: [] as P2[][] }, plain = [HALL.p, LOBBY, PASSAGE, T2], halls = AMPHIS.map(a => a.shell), within = (p: P2[][], x: number, z: number) => p.some(q => inside([x, z], q))
  const finish = {
    low: (x: number, z: number, y: number) => y > -LEVEL - .01 && y < -.29 ? within(wets.low, x, z) ? y < 2.1 - LEVEL ? m.tiles : m.plain : inside([x, z], BC) || inside([x, z], DE) ? m.partition : m.cream : m.cream,
    mid: (x: number, z: number, y: number) => within(halls, x, z) && y > -2 && y < 6.62 ? m.stucco : y < 0 ? m.cream : y > CEILING ? y < 6.62 && (inside([x, z], AMPHI_A) || inside([x, z], AMPHI_F)) ? m.stucco : m.cream : within(wets.mid, x, z) ? y < 2.1 ? m.tiles : m.plain : within(plain, x, z) ? m.stucco : within(FLOORS, x, z) ? m.partition : m.cream,
    high: (x: number, z: number, y: number) => y > LEVEL - .01 && y < 2 * LEVEL - .29 && (inside([x, z], BC_HIGH.p) || inside([x, z], DE) || inside([x, z], T2)) ? m.partition : m.cream,
  }
  /** Walls and ochre ledges of the three floors: joined solids, written into the meshes at the end. */
  const flat = (q: THREE.Material) => q === m.partition || q === m.tiles ? m.plain : q, W = { low: new Walls(finish.low, [-LEVEL, 2.1 - LEVEL], flat), mid: new Walls(finish.mid, [0, 2.1, CEILING], flat), high: new Walls(finish.high, [LEVEL], flat) }, ledges = () => new Walls(() => m.ochre, []), B = { low: ledges(), mid: ledges(), high: ledges() }

  /** A wall with its doors left open; false when there is no door in it. */
  function pierced(M: Mesher, a: P2, b: P2, y0: number, y1: number, fill: (p: P2, q: P2, y0: number, y1: number) => void, away: P2) {
    const l = y0 > .5 || y1 < 2 ? [] : onWall(OPENINGS, a, b); if (!l.length) return false; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], T = (o: P2) => (o[0] - a[0]) * u[0] + (o[1] - a[1]) * u[1], P = (t: number): P2 => [a[0] + u[0] * t, a[1] + u[1] * t]; let t = 0
    for (const o of [...l].sort((p, q) => T(p.at) - T(q.at))) { const c = T(o.at); if (c - o.half > t + .02) fill(P(t), P(c - o.half), y0, y1); fill(P(c - o.half), P(c + o.half), o.top, y1); if (y0 < -.02) fill(P(c - o.half), P(c + o.half), y0, 0); drawOpening(M, m, { ...o, at: P(c) }, u, away, 0); t = c + o.half } if (t < L - .02) fill(P(t), b, y0, y1); return true
  }
  /** Outer walls: windows, diamond windows, glass, or blank.  Windows belong to rooms: each stretch between two partitions gets its own, clear of boards and stairs. */
  function facade(k: 'low' | 'mid' | 'high', o: Outline, y0: number, y1: number, floorY = y0) {
    const M_ = M[k], K = W[k], storey = o.p === BC || o.p === DE || o.p === BC_HIGH.p, cap = k === 'low' ? y1 - .36 : y1, band = B[storey && k === 'mid' ? 'high' : k], full = (i: number) => 'wmb'.includes(o.s[(i + o.s.length) % o.s.length]), N = o.p.length                      // the band between two floors stays below the upper floor
    o.p.forEach((a, i) => {
      const b = o.p[(i + 1) % N], prev = o.p[(i + N - 1) % N], next = o.p[(i + 2) % N], style = o.s[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (style === 'o' || L < .15 && !full(i)) return
      const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], left: P2 = [u[1], -u[0]], turned = inside([(a[0] + b[0]) / 2 + left[0] * Math.min(.4, L), (a[1] + b[1]) / 2 + left[1] * Math.min(.4, L)], o.p), away: P2 = turned ? [-left[0], -left[1]] : left, P = (t: number): P2 => [a[0] + u[0] * t, a[1] + u[1] * t]
      const ledge = (h0: number, h1: number, over: boolean) => { if (storey && k !== 'high') over = false; const out = over ? .22 : .29, inn = over ? .22 : -.02, solidBefore = 'wmbcu'.includes(o.s[(i + N - 1) % N]), solidAfter = 'wmbcu'.includes(o.s[(i + 1) % N]); band.add(a, b, h0, h1, turned ? [inn, out] : [out, inn], solidBefore ? prev : 'flush', solidAfter ? next : 'flush') }
      if (style === 'u') { K.add(a, b, CEILING, y1, .15, prev, next); ledge(cap, cap + .35, true); return }
      if (style === 'g' && !y0 && pierced(M_, a, b, floorY, y1 - .6, (p, q, h0, h1) => h0 ? M_.wall(m.clear, p, q, h0, h1, .05) : Math.hypot(p[0] - q[0], p[1] - q[1]) > .2 ? glass(M_, p, q, h0, h1) : M_.wall(m.iron, p, q, h0, h1, .08), away)) { M_.wall(m.ochre, a, b, y1 - .6, y1, .34); return }
      if (style === 'g') { K.add(a, b, y0, floorY + .3, .15, prev, next); glass(M_, a, b, floorY + .3, y1 - .6); M_.wall(m.ochre, a, b, y1 - .6, y1, .34); return }
      if (style === 'c') { K.add(a, b, y0, floorY + .25, .15, prev, next); M_.wall(m.mirror, turned ? b : a, turned ? a : b, floorY + .25, y1, .06, m.mirror, m.clear)          // a mirror from the garden, clear from inside
        for (const q of [a, b]) M_.box(m.iron, q[0] - .05, floorY + .25, q[1] - .05, q[0] + .05, y1, q[1] + .05); for (let y = floorY + 1.35; y < y1; y += 1.1) M_.wall(m.iron, a, b, y, y + .06, .1); ledge(cap, cap + .3, true); M_.solid.push([...a, ...b, y0, y1]); return }
      const holes: Hole[] = [], doors = y0 > .5 || y1 < 2 ? [] : onWall(OPENINGS, a, b), T = (q: P2) => (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1], turn = Math.atan2(away[0], away[1])
      for (const d of doors) { const t = T(d.at); holes.push({ t0: t - d.half, t1: t + d.half, y0: 0, y1: d.top }); drawOpening(M_, m, { ...d, at: P(t) }, u, away, 0) }
      if (style === 'm') { const n = Math.floor((L - 1.2) / 4.6); for (let q = 0; q < n; q++) { const t = L * (q + .5) / n; if (doors.some(d => Math.abs(T(d.at) - t) < (d.half > 1.5 && d.leaves === 'open' ? 2 * d.half + .5 : d.half + .75))) continue; holes.push({ t0: t - .56, t1: t + .56, y0: floorY + 1.45, y1: floorY + 2.65 }); diamond(M_, K, P(t), u, away, floorY + 2.05) } }
      if (style === 'w') {
        const block = o.p === DE ? 'de' : 'bc', n = k === 'low' ? -1 : k === 'mid' ? 0 : 1, own = storey ? [...l.cells.filter(c => c.block === block && c.floor === n).flatMap(c => c.screen ? [c.region, c.screen] : [c.region]), ...[...l.regions].filter(([s]) => block === 'bc' && s.floor === n).map(([, p]) => p)] : []
        const cuts = [0, ...own.flat().filter(q => { const t = T(q); return t > .2 && t < L - .2 && Math.abs((q[0] - a[0]) * left[0] + (q[1] - a[1]) * left[1]) < .4 }).map(T), L].sort((p, q) => p - q)
        for (let q = 1; q < cuts.length; q++) { const s0 = cuts[q - 1] + .1, s1 = cuts[q] - .1, S = s1 - s0; if (S < 1.9) continue; const c = Math.max(1, Math.floor((S - .3) / 3.1)), wide = Math.min(2.1, S - .8)
          for (let i = 0; i < c; i++) { const t = s0 + S * (i + .5) / c, at0 = P(t), look: P2 = [at0[0] - away[0] * .6, at0[1] - away[1] * .6]
            if (Object.values(STAIRS).some(s => s.block === block && edge(...look, s.well) < 1.3) && storey) continue
            if (l.cells.some(q => { if (q.floor !== n || !inside(look, q.region) || !['classroom', 'computer_lab', 'science_lab'].includes(q.kind)) return false; const [d, v] = local(q.front, look); return d < 1 && Math.abs(v - q.front.board[0]) < q.front.board[1] / 2 + wide / 2 })) continue
            holes.push({ t0: t - wide / 2, t1: t + wide / 2, y0: floorY + 1, y1: floorY + 2.5 }); windows[k].push({ at: [at0[0], floorY + 1.75, at0[1]], turn, size: [wide / 2.1, 1, 1] }) } }
      }
      K.pierced(a, b, y0, y1, .15, holes, full(i - 1) ? prev : undefined, full(i + 1) ? next : undefined); ledge(cap, cap + .35, cap >= y1)
    })
  }
  /** A diamond window: the square of wall around it with a real opening, and a frame of stone. */
  function diamond(M: Mesher, K: Walls, c: P2, u: P2, away: P2, y: number) {
    const R = .5, F = .61, H = .566, V = .606, at = (s: number, h: number, d: number): P3 => [c[0] + u[0] * s + away[0] * d, y + h, c[1] + u[1] * s + away[1] * d], mirrored = u[1] * away[0] - u[0] * away[1] > 0
    const face = (mat: THREE.Material, d: number, out: boolean, ...p: [number, number][]) => { const q = (out !== mirrored ? p : [...p].reverse()).map(([s, h]) => at(s, h, d)), g = q.map(v => [v[0] * u[0] + v[2] * u[1], v[1]]); while (q.length < 4) { q.push(q[2]); g.push(g[2]) } M.quad(mat, q[0], q[1], q[2], q[3], g.flat()) }
    for (const [d, out] of [[.15, true], [-.15, false]] as [number, boolean][]) { const q = at(0, 0, d * 1.2), mat = K.look(q[0], q[2], y)
      for (const s of [1, -1]) for (const h of [1, -1]) { const flip = s * h < 0, put = (...p: [number, number][]) => face(mat, d, out, ...(flip ? p.reverse() : p)); put([0, h * R], [s * R, 0], [s * H, 0], [s * H, h * V]); put([0, h * R], [s * H, h * V], [0, h * V])
        const e = d + Math.sign(d) * .035, rim = (...p: [number, number][]) => face(m.stoneFrame, e, out, ...(flip ? p.reverse() : p)); rim([0, h * R], [s * R, 0], [s * F, 0], [0, h * F]) } }
    for (const [s, h] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) for (const [r, w] of [[R, 1], [F, -1]]) { const p = at(s * r, 0, .185), q = at(0, h * r, .185), p1 = at(s * r, 0, -.185), q1 = at(0, h * r, -.185), f = (s * h > 0) !== mirrored === (w > 0); f ? M.quad(m.stoneFrame, p, q, q1, p1) : M.quad(m.stoneFrame, q, p, p1, q1) }
    K.fill(c, .56, y - V, y + V); gems.push({ at: [c[0], y, c[1]], turn: Math.atan2(away[0], away[1]) })
  }
  function glass(M: Mesher, a: P2, b: P2, y0: number, y1: number, dark = false) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.6)); M.wall(dark ? m.dark : m.clear, a, b, y0, y1, .05); if (y0 < 1) M.solid.push([...a, ...b, y0 - .3, y1])
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; M.box(m.iron, x - .05, y0, z - .05, x + .05, y1, z + .05) }
    M.wall(m.iron, a, b, y1 - .08, y1, .1); if (y1 - y0 > 2) M.wall(m.iron, a, b, y0 + 2.1, y0 + 2.2, .1)
  }

  // ---- earth and base walls
  const rooms = (b: string) => AMPHIS.filter(c => c.block === b).map(c => c.shell)
  for (const o of RING) { M.earth.slab(m.soil, o.p, -.12); o.p.forEach((a, i) => { if (o.s[i] !== 'o') M.earth.wall(m.stone, a, o.p[(i + 1) % o.p.length], -5.6, -.12, .2) }) }
  for (const [o, b] of [[A_O, 'a'], [F_O, 'f']] as [Outline, string][]) o.p.forEach((a, i) => M.earth.wall(m.stone, a, o.p[(i + 1) % o.p.length], -5.6, -.01, .2)), void b

  // ---- ring, hall and amphitheatres (level of the garden)
  for (const o of RING) { M.mid.slab(m.terrazzo, o.p, 0); facade('mid', o, 0, LEVEL); M.midRoof.slab(m.roof, o.p, LEVEL + .05); M.midRoof.slab(m.ceiling, o.p, LEVEL - .3, [], false); M.midRoof.slab(m.ceiling, o.p, LEVEL - .04, [], false) }
  for (const [o, b] of [[A_O, 'a'], [F_O, 'f']] as [Outline, string][]) {
    M.mid.slab(m.terrazzo, o.p, 0, rooms(b)); facade('mid', o, 0, 7); M.midRoof.slab(m.roof, o.p, 7.05); M.midRoof.slab(m.ceiling, o.p, 6.6, [], false); M.midRoof.slab(m.ceiling, o.p, 6.95, [], false)
    // lantern in the middle of the roof and the joints of the roofing, seen on the aerial photograph
    const c: P2 = b === 'a' ? [105.8, 20.4] : [101.6, 101.4], ring = arc(c[0], c[1], 1.5, 0, 360, 8).slice(0, -1), wide = arc(c[0], c[1], 7.4, 0, 360, 6).slice(0, -1); ring.forEach((a, i) => { M.midRoof.wall(m.white, ring[(i + 1) % 8], a, 7.05, 7.9, .15); M.midRoof.quad(m.pane, [ring[(i + 1) % 8][0], 7.9, ring[(i + 1) % 8][1]], [a[0], 7.9, a[1]], [c[0], 8.6, c[1]], [c[0], 8.6, c[1]]) }); wide.forEach((a, i) => M.midRoof.wall(m.stone, a, wide[(i + 1) % 6], 7.05, 7.1, .16))
  }
  for (const [a, b] of [[[107.3, .2], [107.3, 11]], [[88.4, 15.8], [100.2, 15.8]], [[116.6, 20.2], [127.4, 20.2]], [[105.4, 32], [105.4, 38.6]], [[80.9, 103.5], [92.4, 103.5]], [[102.1, 113], [102.1, 124.3]], [[109.4, 108.6], [120, 108.6]], [[101.35, 93.2], [101.35, 85.2]]] as [P2, P2][]) M.midRoof.wall(m.stone, a, b, 7.05, 7.1, .16)
  for (const x of [71, 74.4]) for (const z of [78.9, 81.9]) { M.midRoof.box(m.stoneGrey, x, 4.05, z, x + 3, 4.35, z + 2.3); M.midRoof.box(m.pane, x + .12, 4.35, z + .12, x + 2.88, 4.4, z + 2.18) }                                                                       // roof lights
  for (const [a, b] of [[[36.2, 24.2], [46.2, 30.8]], [[42.6, 17.4], [51.2, 25.4]], [[48.6, 17], [55.4, 23.6]], [[36.6, 28], [36.6, 66.8]], [[41, 36], [41, 66.8]]] as [P2, P2][]) M.midRoof.wall(m.white, a, b, 4.05, 4.22, .25)
  // drum of the hall
  const drum = arc(163.2, 98.4, 9.6, 0, 360, 40).slice(0, -1); drum.forEach((a, i) => { const b = drum[(i + 1) % drum.length]; M.midRoof.wall(m.cream, b, a, LEVEL, 5.7, .3); M.midRoof.wall(m.ochre, b, a, 5.7, 6.1, .45) }); M.midRoof.slab(m.roof, drum, 5.8)
  // stars of marble on the floor of the hall
  const starAt = (M: Mesher, x: number, z: number, r: number, y: number) => M.quad(m.mosaic, [x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r], [0, 0, 1, 0, 1, 1, 0, 1])
  M.mid.slab(m.marble, HALL.p, .004); for (const [x, z, r] of STARS) starAt(M.mid, x, z, r, .015)

  // ---- the two blocks with three floors
  for (const { k, o, up } of [{ k: 'bc' as const, o: BC_O, up: BC_HIGH }, { k: 'de' as const, o: DE_O, up: DE_O }]) {
    const low = { p: o.p, s: o.s.replace(/[ougcm]/g, 'b') }, high = { p: up.p, s: up.s.replace(/[oum]/g, 'w') }, own = Object.values(STAIRS).filter(s => s.block === k), wells = own.map(s => s.well)
    M.low.slab(m.terrazzo, o.p, -LEVEL); facade('low', low, -5.6, 0, -LEVEL)
    M.mid.slab(m.terrazzo, o.p, 0, wells); M.mid.slab(m.ceiling, o.p, -.3, wells, false); facade('mid', o, 0, LEVEL)
    M.high.slab(m.terrazzo, up.p, LEVEL, wells); M.high.slab(m.ceiling, up.p, LEVEL - .3, wells, false); M.high.slab(m.ceiling, up.p, LEVEL - .04, wells, false); facade('high', high, LEVEL, 2 * LEVEL)
    M.highRoof.slab(m.roof, up.p, 2 * LEVEL + .05); M.highRoof.slab(m.ceiling, up.p, 2 * LEVEL - .3, [], false); M.highRoof.slab(m.ceiling, up.p, 2 * LEVEL - .04, [], false)
    for (const s of own) {
      drawStair(M.stairs, m, s, -LEVEL); drawStair(M.mid, m, s, 0); drawWell(M.mid, m, s, 0, false); drawWell(M.high, m, s, LEVEL)
      M.shaft.slab(m.terrazzo, s.well, -LEVEL); s.well.forEach((a, i) => M.shaft.wall(m.stucco, a, s.well[(i + 1) % s.well.length], -LEVEL, -.32, .05)); M.shaft.solid.length = 0                     // what one sees through the opening while the floor below is hidden
    }
  }
  // the room in the north-east corner has two floors only: a flat roof with a low wall beside the upper floor
  { const p: P2[] = [[164.6, 5.92], [174.9, 6], [174.94, 13.2], [174.8, 13.2], [164.9, 13]]; M.midRoof.slab(m.roof, p, LEVEL + .06); M.midRoof.slab(m.ceiling, p, LEVEL - .3, [], false); M.midRoof.slab(m.ceiling, p, LEVEL - .04, [], false); M.midRoof.wall(m.cream, p[0], p[1], LEVEL, LEVEL + .5, .28); M.midRoof.wall(m.cream, p[1], [174.94, 13.1], LEVEL, LEVEL + .5, .28) }

  // ---- old library: a curved wing one floor below the garden, around a sunken yard with trees; closed
  { const { out, in: inn, yard } = OLD_LIBRARY, top = .55, own = (l: P2[], M: Mesher, face: boolean) => l.slice(1).forEach((b, i) => { const a = l[i]; M.wall(m.cream, a, b, -LEVEL - 1, top, .3); if (face) M.wall(m.ochre, a, b, top, top + .22, .4) })
    M.earth.slab(m.pale, yard, -LEVEL - .02); own(inn, M.old, true); own(out, M.old, true); M.old.slab(m.roof, OLD_LIBRARY.p, top - .06); M.old.slab(m.white, OLD_LIBRARY.p, -.62, [], false)
    // the walls of blocks B and C towards the yard; the lower floor itself is hidden when one looks from outside
    for (const [a, b] of [[[175.02, 18.4], [175.02, 33]], [[177.8, 34.12], [190.6, 34.24]]] as [P2, P2][]) M.old.wall(m.cream, a, b, -LEVEL - 1, .02, .3)
    const strip = (a: P2, b: P2) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), c: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = Math.min(.78, L / 2 - .1); for (const [t, h0, h1, mat] of [[.34, -3, -1.3, m.wine], [.37, -2.92, -1.38, m.pane]] as const) M.old.wall(mat, [c[0] - u[0] * w * (t > .35 ? .94 : 1), c[1] - u[1] * w * (t > .35 ? .94 : 1)], [c[0] + u[0] * w * (t > .35 ? .94 : 1), c[1] + u[1] * w * (t > .35 ? .94 : 1)], h0, h1, t) }
    inn.slice(1).forEach((b, i) => strip(inn[i], b)); for (let z = 20; z < 32; z += 2.6) strip([175.02, z], [175.02, z + 2]); for (let x = 179; x < 189; x += 2.6) strip([x, 34.13], [x + 2, 34.15]) }
  // ---- courtyard between block F, the corridor and the low tower
  M.earth.slab(m.pale, COURT, -.05); { const [a, b, c]: P2[] = [[144.5, 125.4], [138, 128.4], [147.5, 128.6]]; M.earth.quad(m.pale, [b[0], -.05, b[1]], [c[0], SQUARE + .01, c[1]], [147.5, SQUARE + .01, 125.4], [a[0], -.05, a[1]]); M.earth.quad(m.sill, [b[0], -2, b[1]], [c[0], -2, c[1]], [c[0], SQUARE + .01, c[1]], [b[0], -.05, b[1]]) }
  for (const [x, z] of YARD_TREES) { const p = arc(x, z, .85, 0, 360, 22).slice(0, -1), q = arc(x, z, .7, 0, 360, 22).slice(0, -1); p.forEach((a, i) => { const b = p[(i + 1) % 22], c = q[(i + 1) % 22], d = q[i]; M.earth.quad(m.sill, [b[0], -.05, b[1]], [a[0], -.05, a[1]], [a[0], .1, a[1]], [b[0], .1, b[1]]); M.earth.quad(m.sill, [a[0], .1, a[1]], [d[0], .1, d[1]], [c[0], .1, c[1]], [b[0], .1, b[1]]) }); M.earth.slab(m.soil, q, .06) }

  // ---- rooms and everything in them
  const labels: Labels = l.cells.map(c => ({ cell: c, at: [(c.x0 + c.x1) / 2, levelY(c.floor) + .03, (c.z0 + c.z1) / 2] }))
  buildRooms(l, m, M, W, g, furn)

  // ---- towers
  /** The walls of a tower between two heights; `glassAt` are the points of its curved curtain wall. */
  const tower = (M: Mesher, p: P2[], glassAt: P2[], y0: number, y1: number, end: boolean, K?: Walls) => { const on = (q: P2) => glassAt.some(r => r[0] === q[0] && r[1] === q[1]); p.forEach((a, i) => { const b = p[(i + 1) % p.length], N = p.length, before = p[(i + N - 1) % N], after = p[(i + 2) % N]; if (K && !(on(a) && on(b))) K.add(a, b, y0, y1, .2, on(before) && on(a) ? undefined : before, on(b) && on(after) ? undefined : after); else M.wall(on(a) && on(b) ? m.curtain : m.cream, a, b, y0, y1, on(a) && on(b) ? .15 : .4) }); if (end) M.slab(m.roof, p, y1 - .4) }
  // ground floor of the low tower: closed towards the courtyard, one glazed bay with the front door; nothing of the curved glass comes down to it
  M.mid.slab(m.marble, LOBBY, .01); M.midRoof.slab(m.ceiling, LOBBY, 3.9, [], false)
  { const on = (x: number): P2 => [x, 124.75 + (x - 153.95) * .15 / 7.25]; const K = W.mid, end: P2 = [161.2, 124.9]; K.pierced([153.95, 124.75], end, -5.6, LEVEL, .2, [{ t0: 1.75, t1: 6.35, y0: 0, y1: 3.85 }]); void on; for (const [a, b, y0, y1] of WALL_OPENING) K.add(a, b, y0, y1, .2, y0 > 1 || y1 < 1 ? 'flush' : undefined, y0 > 1 || y1 < 1 ? 'flush' : undefined); K.add(...END_WALL, 0, LEVEL, .2); K.add([145, 105.9], [145, 113.6], -5.6, LEVEL, .2) }
  /** A piece of a curved wall, a little longer so that no light passes at the joints. */
  const longer = (a: P2, b: P2, e: number): [P2, P2] => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L * e, (b[1] - a[1]) / L * e]; return [[a[0] - u[0], a[1] - u[1]], [b[0] + u[0], b[1] + u[1]]] }
  // ground floor of the tall tower: a way in from the sitting area, another from the entrance hall
  M.mid.slab(m.marble, T2, .01); M.midRoof.slab(m.ceiling, T2, 3.7, [STAIRS.tower.well], false)
  T2.forEach((a, i) => { const b = T2[(i + 1) % T2.length], on = (q: P2) => T2_GLASS.includes(q); if (a[1] === 107 && b[1] === 107) return; if (on(a) && on(b)) { M.mid.wall(m.dark, ...longer(a, b, .02), SQUARE, 3.6, .15); M.mid.wall(m.curtain, ...longer(a, b, .02), 3.6, LEVEL, .15); return } const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], own = onWall(OPENINGS, a, b), before = T2[(i + T2.length - 1) % T2.length], after = T2[(i + 2) % T2.length], glassy = (p: P2, q: P2) => on(p) && on(q); W.mid.pierced(a, b, -5.6, LEVEL, .2, own.map(o => { const t = (o.at[0] - a[0]) * u[0] + (o.at[1] - a[1]) * u[1]; drawOpening(M.mid, m, o, u, [-1, 0], 0); return { t0: t - o.half, t1: t + o.half, y0: 0, y1: o.top } }), glassy(before, a) ? undefined : before, glassy(b, after) ? undefined : after) })
  drawStair(M.mid, m, STAIRS.tower, 0); M.high.slab(m.terrazzo, T2, LEVEL + .01, [STAIRS.tower.well]); drawWell(M.high, m, STAIRS.tower, LEVEL)
  tower(M.high, T1, T1_GLASS, LEVEL, 2 * LEVEL, false, W.high); M.high.slab(m.roof, T1, 2 * LEVEL - .02); tower(M.high, T2, T2_GLASS, LEVEL, 2 * LEVEL, false, W.high); M.high.slab(m.ceiling, T2, 2 * LEVEL - .3, [], false); tower(M.tower, T1, T1_GLASS, 2 * LEVEL, 17.2, true); tower(M.tower, T2, T2_GLASS, 2 * LEVEL, 25.5, true)
  /** Ochre slabs that frame the glass, with a sloping top, as on the photographs. */
  const fin = (a: P2, b: P2, y: number, top: number, rise: number, from = a) => { if (y < LEVEL) M.mid.wall(m.ochre, from, b, y, LEVEL, .75); M.high.wall(m.ochre, from, b, Math.max(y, LEVEL), 2 * LEVEL, .75); M.tower.wall(m.ochre, a, b, 2 * LEVEL, top, .75)
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L * .375, nz = -(b[0] - a[0]) / L * .375, q = (p: P2, s: number, y: number): P3 => [p[0] + s * nx, y, p[1] + s * nz]
    M.tower.quad(m.ochre, q(a, -1, top), q(b, -1, top), q(b, -1, top + rise), q(a, -1, top)); M.tower.quad(m.ochre, q(b, 1, top), q(a, 1, top), q(a, 1, top), q(b, 1, top + rise)); M.tower.quad(m.ochre, q(a, 1, top), q(a, -1, top), q(b, -1, top + rise), q(b, 1, top + rise)); M.tower.quad(m.ochre, q(b, -1, top), q(b, 1, top), q(b, 1, top + rise), q(b, -1, top + rise)) }
  fin([153.95, 119], [153.95, 127.6], 5.38, 17.2, 2.4); M.mid.wall(m.ochre, [153.95, 125.2], [153.95, 127.6], SQUARE, LEVEL, .75); M.high.wall(m.ochre, [153.95, 125.2], [153.95, 127.6], LEVEL, 5.38, .75)
  fin([150.4, 113.7], [143.6, 113.7], 5.38, 14.6, .5); M.mid.wall(m.ochre, [144.9, 113.7], [143.6, 113.7], -.1, LEVEL, .75); M.high.wall(m.ochre, [144.9, 113.7], [143.6, 113.7], LEVEL, 5.38, .75)
  fin([175.1, 121], [175.1, 129.4], SQUARE, 25.5, 2.2, [175.1, 126.7]); fin([176, 120.4], [184.2, 120.4], SQUARE, 25.5, 1.6, [181.3, 120.4])   // the lower floors have rooms behind the glass: there the slabs begin at its ends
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
  M.mid.slab(m.marble, [[144.6, 113.5], [154, 113.5], [154, 125.6], [144.6, 125.6]], .02); M.mid.slab(m.marble, [[161.5, 106], [167.2, 106], [167.2, 125.6], [161.5, 125.6]], .02)
  M.mid.box(m.cream, 144.6, SQUARE, 113.5, 145, 5.2, 125.3); M.mid.box(m.cream, 145, SQUARE, 124.7, 146.1, 5.2, 125.3); M.mid.box(m.cream, 146.1, 4, 124.7, 153.6, 5.2, 125.3); M.midRoof.slab(m.roof, [[144.6, 113.5], [154, 113.5], [154, 125.3], [144.6, 125.3]], 5.15); M.mid.box(m.ochre, 144.5, 5.2, 124.6, 153.6, 5.38, 125.4); M.mid.box(m.ochre, 144.5, 5.2, 113.5, 144.9, 5.38, 125.4); glazing(146.1, 153.4, 125, 4)
  glazing(155.7, 160.3, 125.25, 3.9, true)
  // the front door stands a little before the wall: its two sides and the ceiling between them
  M.mid.box(m.cream, 155.5, 0, 124.8, 155.7, 3.95, 125.3); M.mid.box(m.cream, 160.3, 0, 124.8, 160.5, 3.95, 125.3); M.mid.box(m.cream, 155.5, 3.82, 124.6, 160.5, 4, 125.3, m.cream, true); M.mid.box(m.cream, 153.35, 0, 124.9, 154, 4.1, 125.2)
  M.mid.box(m.greenMarble, 160.75, 0, 124.95, 163.1, 2.95, 125.42); M.mid.box(m.cream, 161.1, 0, 125.4, 162.75, 2.1, 125.5); M.mid.box(m.cream, 161.35, 2.1, 125.4, 162.5, 2.5, 125.5); M.mid.box(m.iron, 161.6, 1.6, 125.48, 162.25, 2, 125.54)
  M.mid.box(m.cream, 161.5, 0, 124.5, 163.1, 3.7, 124.95); M.mid.box(m.cream, 161.5, 3.7, 124.5, 167.2, 5, 125, m.cream, true); M.mid.box(m.ochre, 161.5, 5, 124.4, 167.2, 5.12, 125.05); M.midRoof.slab(m.roof, [[161.5, 106], [167.2, 106], [167.2, 124.6], [161.5, 124.6]], 4.95); M.midRoof.slab(m.ceiling, [[161.3, 106], [167.2, 106], [167.2, 124.6], [161, 124.6]], 3.6, [], false);
  // beams that close the steps between the ceilings of the hall, the entrance and the passage
  M.midRoof.box(m.white, 144.8, 3.6, 105.7, 161.6, 5.1, 106.1, m.white, true); M.midRoof.box(m.white, 161.3, 3.5, 105.8, 167.4, 4.94, 107.15, m.white, true); M.midRoof.box(m.white, 160.92, 3.5, 106, 161.8, 4.94, 124.7, m.white, true); M.midRoof.box(m.white, 144.8, 3.8, 113.2, 145.2, 5.1, 113.7, m.white, true); glazing(163.1, 167.1, 124.75, 3.7)
  M.tower.box(m.cream, 161.5, 5, 107, 167.2, 7.4, 116.5, m.roof); M.tower.box(m.ochre, 161.4, 7.4, 116.2, 167.3, 7.65, 116.7)
  for (let i = 0; i < 5; i++) { const z = 125.6 + i * .5, y = SQUARE * i / 5; M.mid.box(m.marble, 145, SQUARE - .3, z - .02, 171.6, y - .005, z + .5); for (let x = 145.6 + (i * 1.7) % 3.4; x < 170; x += 3.4) M.mid.box(m.greenMarble, x, y + SQUARE / 5 + .02, z + .485, x + 1.5, y - .03, z + .51) }
  M.mid.box(m.cream, 171.6, SQUARE, 125.6, 172, .25, 128); M.mid.box(m.cream, 144.6, SQUARE, 125.3, 145, .25, 128)
  // canopy with the French name, in front of the glass of the tall tower
  T2_GLASS.forEach((a, i) => { const b = T2_GLASS[i + 1]; if (b) M.mid.wall(m.ochre, ...longer(a, b, .04), 3.5, 5, .7) })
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
  for (const x of [150.6, 157.6, 165, 172.4]) M.earth.quad(m.flowers, [x - 2.65, SQUARE + .015, 132.6], [x + 2.65, SQUARE + .015, 132.6], [x + 2.65, SQUARE + .015, 130.7], [x - 2.65, SQUARE + .015, 130.7], [0, 0, 1, 0, 1, 1, 0, 1])
  for (const [x, z] of [[154.1, 129.4], [161.9, 129.4], [169, 134.4], [177.4, 131]]) { M.earth.box(m.pebble, x - .55, SQUARE, z - .3, x + .55, SQUARE + .52, z + .3); M.earth.box(m.stone, x - .58, SQUARE + .24, z - .33, x + .58, SQUARE + .28, z + .33); M.earth.box(m.soil, x - .5, SQUARE + .52, z - .25, x + .5, SQUARE + .53, z + .25); M.earth.solid.push([x - .55, z, x + .55, z, SQUARE, SQUARE + 1]) }                                    // stone boxes with a shrub
  for (const z of [112, 118.6]) starAt(M.mid, 164.35, z, 1.8, .03), starAt(M.mid, DOOR, z, 1.8, .03)
  const n = 30; for (let i = 0; i < n; i++) { const z = 137 + i * .5, y = SQUARE + (STREET - SQUARE) * (i + 1) / n; for (const [x0, x1] of [[148.4, 156.7], [157.3, 165.6]]) M.earth.box(m.marble, x0, y - .5, z, x1, y + (SQUARE - STREET) / n, z + .5) }
  for (const [x0, x1] of [[147.4, 148.4], [156.7, 157.3], [165.6, 166.6]]) { const a: P3 = [x0, SQUARE + .5, 137], b: P3 = [x1, SQUARE + .5, 137]; M.earth.quad(m.cream, [x0, STREET + .5, 152.4], [x1, STREET + .5, 152.4], b, a); M.earth.quad(m.cream, [x1, SQUARE - .1, 137], [x0, SQUARE - .1, 137], a, b); M.earth.quad(m.cream, [x1, STREET - .6, 152.4], [x1, STREET - .6, 137], b, [x1, STREET + .5, 152.4]); M.earth.quad(m.cream, [x0, STREET - .6, 137], [x0, STREET - .6, 152.4], [x0, STREET + .5, 152.4], a); M.earth.quad(m.cream, [x0, STREET - .6, 152.4], [x1, STREET - .6, 152.4], [x1, STREET + .5, 152.4], [x0, STREET + .5, 152.4]) }
  for (const x of [157, 166.1]) for (let i = 0; i <= 15; i++) { const z = 137 + i, y = SQUARE + (STREET - SQUARE) * i / 15 + .5; M.earth.box(m.iron, x - .03, y, z - .03, x + .03, y + .95, z + .03); if (i < 15) { const y2 = SQUARE + (STREET - SQUARE) * (i + 1) / 15 + .5; for (const h of [.93, .5, .1]) M.earth.quad(m.iron, [x + .03, y + h, z], [x + .03, y2 + h, z + 1], [x + .03, y2 + h + .06, z + 1], [x + .03, y + h + .06, z]), M.earth.quad(m.iron, [x - .03, y2 + h, z + 1], [x - .03, y + h, z], [x - .03, y + h + .06, z], [x - .03, y2 + h + .06, z + 1]) } }
  for (let i = 0; i < 6; i++) { const z = 137.5 + i * 2.4, y = SQUARE + (STREET - SQUARE) * (i + 1) / 6.2 + .5; M.earth.box(m.stone, 128, y - 1.7, z, 147.4, y, z + .5); M.earth.quad(m.soil, [128, y - .1, z + .3], [147.4, y - .1, z + .3], [147.4, y - .1, z - 2], [128, y - .1, z - 2]) }

  for (const k of ['low', 'mid', 'high'] as const) { W[k].build(M[k]); B[k].solid.length = 0; B[k].build(M[k]) }
  for (const [k, group] of Object.entries(g)) M[k as keyof typeof g].build(group)
  // ---- windows and furniture, instanced
  { const s = frames.tower, p: Spot3[] = s.flatMap(q => [-.5, .5].map(o => ({ at: [q.at[0] + Math.cos(q.turn!) * o * 1.5, q.at[1], q.at[2] - Math.sin(q.turn!) * o * 1.5] as P3, turn: q.turn, size: [1.5, .85, 2.6] as P3 }))); g.tower.add(many(prop([{ box: [2.1, 1.5, .3], at: [0, 0, 0], color: '#23303a' }]), m.props, s, false), many(new THREE.BoxGeometry(.92, 1.3, .14), m.pane, p, false)) }
  // a window: two sashes in a frame, wine red outside as on the photographs, white inside, a sill on both sides; dark glass from outside, clear from inside
  const sash = (color: string, z: number, d: number): Piece[] => [...[-1.02, 1.02].map(x => ({ box: [.06, 1.5, d] as P3, at: [x, 0, z] as P3, color })), ...[-.72, .72].map(y => ({ box: [2.1, .06, d] as P3, at: [0, y, z] as P3, color })), { box: [.09, 1.5, d + .01], at: [0, 0, z], color }, ...[-.975, -.06, .06, .975].map(x => ({ box: [.045, 1.4, d - .02] as P3, at: [x, 0, z] as P3, color })), ...[-1, 1].flatMap(s => [-.675, .675].map(y => ({ box: [.93, .045, d - .02] as P3, at: [s * .515, y, z] as P3, color })))]
  const win = prop([...sash('#6e2c33', .055, .05), ...sash('#f1eee6', .005, .05), { box: [2.1, .05, .15], at: [0, -.745, .155], color: '#cbbfa6' }, { box: [2.16, .04, .22], at: [0, -.74, -.13], color: '#efeae0' }, { box: [.025, .12, .03], at: [.03, -.05, -.035], color: '#8d9092' }])
  const outer = new THREE.PlaneGeometry(2, 1.42).translate(0, 0, .036), inner = new THREE.PlaneGeometry(2, 1.42).rotateY(Math.PI).translate(0, 0, .034), gemOut = new THREE.CircleGeometry(.5, 4).translate(0, 0, .01), gemIn = new THREE.CircleGeometry(.5, 4).rotateY(Math.PI), cross = prop([{ box: [.94, .035, .05], at: [0, 0, 0], color: '#3a3532' }, { box: [.035, .94, .05], at: [0, 0, 0], color: '#3a3532' }])
  for (const k of ['low', 'mid', 'high'] as const) if (windows[k].length) g[k].add(many(win, m.props, windows[k], false), many(outer, m.paneOut, windows[k], false), many(inner, m.paneIn, windows[k], false))
  g.mid.add(many(gemOut, m.paneOut, gems, false), many(gemIn, m.paneIn, gems, false), many(cross, m.props, gems, false))
  return { root, groups: g, furniture: furn, labels, solid: Object.values(M).flatMap(q => q.solid) }
}
export type FacultyModel = ReturnType<typeof buildFaculty>
