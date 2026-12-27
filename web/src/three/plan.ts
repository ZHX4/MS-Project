/** Ground plan of the 3D model, in the metres of data/faculty_outline.json (x to the east, z to the south).
 *  Blocks follow OpenStreetMap and the description by the team.  Garden, paths, palms and rounded corners are traced on
 *  aerial photographs that were fitted to the plan (13 control points, residuals below 2 m).  Pure geometry: no three.js here. */
import { ED_DOOR, paved } from './campus'
export type P2 = [x: number, z: number]
export type P3 = [x: number, y: number, z: number]
export type Rect = { x0: number; z0: number; x1: number; z1: number }

export const LEVEL = 4, STREET = -5, CEILING = 3.7, ORIGIN: P2 = [102, 62]
export const levelY = (floor: number) => floor * LEVEL

// ---- small geometry
export const inside = ([x, z]: P2, p: P2[]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
export const segment = (x: number, z: number, a: P2, b: P2) => { const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1))); return Math.hypot(x - a[0] - t * ux, z - a[1] - t * uz) }
export const edge = (x: number, z: number, p: P2[]) => p.reduce((d, a, i) => Math.min(d, segment(x, z, a, p[(i + 1) % p.length])), 1e9)
export const toRect = (x: number, z: number, r: Rect) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))

// ---- outlines
/** One letter per edge: o open, u open below and wall above, w windows, m wall with diamond windows, g glass, c curved mirror glass, b blank. */
export type Outline = { p: P2[]; s: string }
/** Circular arc from a to b that leaves the chord by `sag` towards the side where `probe` says yes; without the two ends. */
function bow(a: P2, b: P2, sag: number, probe: (p: P2) => boolean, n = 14): P2[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let q: P2 = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; if (!probe([m[0] + q[0] * .6, m[1] + q[1] * .6])) q = [-q[0], -q[1]]; if (sag < 0) { q = [-q[0], -q[1]]; sag = -sag }
  const R = (L * L / 4 + sag * sag) / (2 * sag), c: P2 = [m[0] + q[0] * (sag - R), m[1] + q[1] * (sag - R)], h = Math.asin(L / 2 / R), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
  return Array.from({ length: n - 1 }, (_, i) => { const t = -h + 2 * h * (i + 1) / n; return [c[0] + R * (Math.sin(t) * u[0] + Math.cos(t) * q[0]), c[1] + R * (Math.sin(t) * u[1] + Math.cos(t) * q[1])] })
}
/** Corners with the style of the edge that starts there; a fourth number bends that edge into the building (or out of it, if negative). */
function outline(...q: [x: number, z: number, style: string, sag?: number, parts?: number][]): Outline {
  const base = q.map(v => [v[0], v[1]] as P2), p: P2[] = []; let s = ''
  q.forEach((v, i) => { p.push(base[i]); s += v[2]; if (v[3]) { const a = bow(base[i], base[(i + 1) % q.length], v[3], x => inside(x, base), v[4]); p.push(...a); s += v[2].repeat(a.length) } }); return { p, s }
}
/** The points of an outline from corner a to corner b, both included. */
const stretch = (o: Outline, a: P2, b: P2): P2[] => { const n = o.p.length, at = (v: P2) => o.p.findIndex(q => q[0] === v[0] && q[1] === v[1]), i = at(a), k = at(b); return Array.from({ length: (k - i + n) % n + 1 }, (_, j) => o.p[(i + j) % n]) }

// ---- blocks.  The glass corners towards the garden are single arcs.
const BC_REST: [number, number, string, number?][] = [[175, 33, 'b'], [177.8, 34.1, 'w'], [204, 34.3, 'w'], [204, 59.3, 'w'], [168.5, 59, 'o'], [160.7, 57.2, 'm'], [153.6, 56.8, 'c', 1.4], [148, 49.8, 'm'], [148, 45.2, 'o'], [148, 38.8, 'b'], [149, 38.8, 'w']]
export const BC_O = outline([149, 5.8, 'w'], [174.9, 6, 'w'], ...BC_REST), BC_HIGH = outline([149, 5.8, 'w'], [164.6, 6, 'b'], [164.9, 13, 'b'], [174.8, 13.2, 'w'], ...BC_REST)
export const DE_O = outline([.2, 67.3, 'w'], [32, 67.3, 'w'], [40.9, 67.3, 'o'], [45.4, 67.3, 'c', 1.8], [54.4, 73, 'm'], [54.4, 77.8, 'o'], [54, 85, 'w'], [53, 121.6, 'b'], [38, 121.7, 'b'], [38.2, 114.8, 'w'], [28.2, 114.4, 'w'], [28.2, 95.6, 'b'], [26.5, 93.6, 'w'], [6.6, 93.5, 'b'], [6.5, 83, 'b'], [0, 82.9, 'b'])
export const A_O = outline([88.2, .1, 'b'], [127.6, .2, 'b'], [127.6, 38.8, 'u'], [100.4, 38.6, 'c', 2.2], [88.5, 30.3, 'm'], [88.2, 23.4, 'u'], [88.2, 17.6, 'b'])
export const F_O = outline([80.8, 85, 'u'], [105.6, 85, 'b'], [113.2, 85, 'c', 2.1], [119.6, 93, 'm'], [120, 99.7, 'u'], [120.1, 105.6, 'b'], [120.1, 124.6, 'b'], [80.8, 124.2, 'b'])
export const BC = BC_O.p, DE = DE_O.p, AMPHI_A = A_O.p, AMPHI_F = F_O.p
/** Corridors on the level of the garden: J and K, in front of the amphitheatres, between block F and the hall. */
export const JK = outline([88.2, 17.6, 'o'], [88.2, 23.4, 'm'], [57.3, 23.4, 'c', 3.3], [45.4, 36, 'm'], [45.4, 67.3, 'o'], [40.9, 67.3, 'b'], [40.9, 56, 'b'], [33.4, 56, 'b'], [35.1, 27.5, 'b'], [41, 26.8, 'b'], [41.7, 21.6, 'b'], [43.9, 18.2, 'b'], [48, 16.75, 'b'], [56.6, 16.6, 'b'], [56.8, 12.2, 'b'], [80.7, 11.2, 'b'], [80.9, 17.8, 'b'])
export const FOYER_A: Outline = { p: [[100.4, 38.6], [127.6, 38.8], [148, 38.8], [148, 45.2], [100.4, 45]], s: 'owomb' }
export const FOYER_F: Outline = { p: [[54.4, 77.8], [105.6, 77.8], [105.6, 85], [80.8, 85], [54, 85]], s: 'mbowo' }
export const LINK: Outline = { p: [[120, 99.7], [145, 99.7], [145, 105.9], [120.1, 105.6]], s: 'momo' }
export const HALL = outline([145, 99.7, 'g', -5, 9], [160.7, 85.2, 'm'], [160.7, 57.2, 'o'], [168.5, 59, 'b'], [167.8, 89.4, 'b'], [175.6, 89.6, 'b'], [178.2, 94.8, 'b'], [181.7, 96.9, 'w'], [181.6, 107, 'b'], [167.2, 107, 'o'], [161.5, 107, 'o'], [161.5, 106, 'o'], [145, 105.9, 'o'])
/** Everything with a floor on the level of the garden. */
export const FLOORS: P2[][] = [BC, DE, AMPHI_A, AMPHI_F, JK.p, FOYER_A.p, FOYER_F.p, LINK.p, HALL.p]
/** Paved courtyard between block F, the corridor and the low tower: two round trees, open to the south. */
export const COURT: P2[] = [[120.1, 105.6], [145, 105.9], [144.5, 113], [144.5, 125.4], [138, 128.4], [120.1, 128.4]]

// ---- the two towers.  Each has one corner of concave glass: the low one towards the courtyard, the tall one towards the road.
export const T1_GLASS: P2[] = (([a, b]: P2[]) => [a, ...bow(a, b, 3.3, p => p[0] - p[1] > 30.4, 18), b])([[145, 113.6], [153.95, 124.75]]), T2_GLASS: P2[] = Array.from({ length: 15 }, (_, i) => { const a = (-170 + 70 * i / 14) * Math.PI / 180; return [182.6 + 7.6 * Math.cos(a), 128 + 7.6 * Math.sin(a)] })
export const T1: P2[] = [[145, 105.9], ...T1_GLASS, [161.2, 124.9], [161.5, 106]], T2: P2[] = [[167.2, 107], [167.2, 127.3], [175.1, 127.3], ...T2_GLASS, [181.7, 120.4], [181.7, 107]]

// ---- doors in the outer walls
/** `leaves`: how the two leaves stand, open against the wall or closed. */
export type Opening = { at: P2; half: number; top: number; leaves: 'open' | 'closed' | 'none' }
const BAY = HALL.p.findIndex(q => q[0] === 160.7 && q[1] === 85.2), GLASS_DOOR: P2 = [(HALL.p[BAY - 1][0] + 160.7) / 2, (HALL.p[BAY - 1][1] + 85.2) / 2]
/** The big gate of the corridor between the hall and blocks B and C: two equal gates that face each other.
 *  The one to the garden is always open, the one to the car park is closed most of the time. */
export const BIG_GATE = { z: 80.8, half: 2.3, top: 3.3 }
export const OPENINGS: Opening[] = [
  { at: [45.4, 62.7], half: .95, top: 2.35, leaves: 'open' }, { at: [98.9, 77.8], half: .95, top: 2.35, leaves: 'open' }, { at: [144.1, 45.18], half: .95, top: 2.35, leaves: 'open' }, { at: [105.8, 45.02], half: .95, top: 2.35, leaves: 'open' },
  { at: GLASS_DOOR, half: .8, top: 2.25, leaves: 'open' }, { at: [160.7, BIG_GATE.z], half: BIG_GATE.half, top: BIG_GATE.top, leaves: 'open' }, { at: [167.99, BIG_GATE.z], half: BIG_GATE.half, top: BIG_GATE.top, leaves: 'closed' },
  { at: [177.1, 107], half: .95, top: 2.3, leaves: 'open' }, { at: [167.2, 114.6], half: 1.4, top: 2.7, leaves: 'none' },
]

// ---- amphitheatres.  Three on each side of a six-sided foyer, as drawn by the team on the aerial photograph.
/** p: outline.  The board hangs on a wall across the outer corner, or on the long outer wall; the rows run across `axis`, away from it.  `front` is the middle of the board wall.  `door` leads to the foyer, `out` points there. */
export type Amphi = { /** Centre lines of its walls. */ shell: P2[]; label: string; block: 'a' | 'f'; p: P2[]; front: P2; axis: P2; wide?: boolean; door: P2; out: P2; hall: P2[] }
const q2 = Math.SQRT1_2
/** Distance of the board wall from the corner behind it. */
export const RECESS = 2.2
const across = (x: number, z: number, dx: number, dz: number): { front: P2; axis: P2 } => ({ front: [x + dx * RECESS * q2, z + dz * RECESS * q2], axis: [dx * q2, dz * q2] })
export const AMPHIS: Amphi[] = [
  { label: 'A1', shell: [[107.3, .15], [127.6, .2], [127.6, 20.2], [116.5, 20.2], [107.3, 10.9]], block: 'a', p: [[107.45, .4], [127.35, .4], [127.35, 20.05], [116.45, 20.05], [107.45, 10.75]], ...across(127.35, .4, -1, 1), door: [111.9, 15.55], out: [-.7186, .6954], hall: [[103.2, 41], [102.8, 36], [103.5, 26], [110.7, 16.6]] },
  { label: 'A2', shell: [[116.5, 20.2], [127.6, 20.2], [127.6, 38.8], [105.3, 38.64], [105.3, 31.8]], block: 'a', p: [[116.5, 20.35], [127.35, 20.35], [127.35, 38.6], [105.45, 38.6], [105.45, 31.9]], ...across(127.35, 38.6, -1, -1), door: [110.9, 26], out: [-.7228, -.6911], hall: [[103.2, 41], [102.8, 36], [103, 28.5], [109.7, 24.9]] },
  { label: 'A3', shell: [[88.2, .1], [107.3, .15], [107.3, 10.9], [100.4, 15.9], [88.2, 15.9]], block: 'a', p: [[88.4, .4], [107.15, .4], [107.15, 10.75], [100.3, 15.75], [88.4, 15.75]], front: [97.8, .4], axis: [0, 1], wide: true, door: [94.8, 15.9], out: [0, 1], hall: [[103.2, 41], [102.8, 36], [97.5, 24.5], [94.8, 17.3]] },
  { label: 'A4', shell: [[80.8, 85], [101.4, 85], [101.4, 93.3], [92.6, 103.5], [80.8, 103.5]], block: 'f', p: [[80.95, 85.2], [101.3, 85.2], [101.3, 93.2], [92.5, 103.4], [80.95, 103.4]], ...across(80.95, 85.2, 1, 1), door: [97, 98.4], out: [.7571, .6533], hall: [[99.5, 81.5], [103.5, 83.5], [105, 88], [104, 95], [98.3, 99.5]] },
  { label: 'A5', shell: [[80.8, 103.5], [92.6, 103.5], [102.1, 112.9], [102.1, 124.42], [80.8, 124.2]], block: 'f', p: [[80.95, 103.6], [92.6, 103.6], [102, 112.95], [102, 124.1], [80.95, 124.1]], ...across(80.95, 124.1, 1, -1), door: [97.35, 108.2], out: [.7052, -.709], hall: [[99.5, 81.5], [103.5, 83.5], [105, 88], [98.6, 107]] },
  { label: 'A6', shell: [[108.5, 108.6], [120.1, 108.6], [120.1, 124.6], [102.1, 124.42], [102.1, 112.9]], block: 'f', p: [[108.6, 108.75], [119.9, 108.75], [119.9, 124.3], [102.2, 124.3], [102.2, 112.9]], front: [111.05, 124.3], axis: [0, -1], wide: true, door: [113.6, 108.6], out: [0, -1], hall: [[99.5, 81.5], [103.5, 83.5], [105, 88], [110.5, 94.5], [113.6, 107.2]] },
]
/** Free floor of the two foyers. */
export const HEX: Record<'a' | 'f', P2[]> = {
  a: [[88.2, 15.9], [100.4, 15.9], [107.3, 10.9], [116.5, 20.2], [105.3, 31.8], [105.3, 38.6], ...stretch(A_O, [100.4, 38.6], [88.5, 30.3]), [88.2, 23.4]],
  f: [[120.1, 108.6], [108.5, 108.6], [102.1, 112.8], [92.6, 103.5], [101.4, 93.3], [101.4, 85], ...stretch(F_O, [113.2, 85], [119.6, 93]), [120, 99.7]],
}

// ---- rooms that are not in the timetable
export type Service = { label: string; kind: 'women' | 'men' | 'doctor' | 'head' | 'servers' | 'clubs' | 'labs' | 'wc' | 'unknown' | 'library'; floor: number; p: P2[]; door?: P2; out: P2 }
const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
/** Old library: a curved wing between the two wings of blocks B and C, around a yard with trees.  Closed to everybody. */
const LIB_OUT: P2[] = [[175, 13.9], ...bow([175, 13.9], [196.3, 34.4], 6.2, p => p[0] - p[1] > 161.2, 16), [196.3, 34.4]], LIB_IN: P2[] = [[175, 18.4], ...bow([175, 18.4], [190.6, 34.4], 4.6, p => p[0] - p[1] > 156.4, 16), [190.6, 34.4]]
export const OLD_LIBRARY = { out: LIB_OUT, in: LIB_IN, p: [...LIB_OUT, ...[...LIB_IN].reverse()] as P2[], yard: [...LIB_IN, [177.8, 34.1], [175, 33]] as P2[], trees: [[178, 21.8], [182.2, 22.2], [179.4, 25.6], [183.5, 26.9], [180.4, 30.2], [185.8, 30.4]] as P2[] }
/** Known from the team, with their places drawn on the aerial photograph and on the floors of this model.
 *  A part without a name has not been described; it stays closed. */
export const SERVICES: Service[] = [
  { label: "Women's toilets", kind: 'women', floor: 0, p: [[69.6, 18.7], [56.6, 18.7], [56.8, 12.2], [69.6, 11.7]], door: [59, 18.7], out: [0, 1] },
  { label: 'Doctor', kind: 'doctor', floor: 0, p: [[80.9, 18.7], [69.6, 18.7], [69.6, 11.7], [80.7, 11.2]], door: [71.4, 18.7], out: [0, 1] },
  { label: "Men's toilets", kind: 'men', floor: 0, p: [[40.9, 26.82], [40.9, 56], [33.4, 56], [35.1, 27.5]], door: [40.9, 44], out: [1, 0] },
  { label: 'Head of computer science', kind: 'head', floor: 0, p: rect(169, 14, 174.75, 22.9), door: [169, 19.6], out: [-1, 0] },
  { label: 'Servers', kind: 'servers', floor: 1, p: rect(150, 33.6, 160, 38.8), door: [160, 35.2], out: [1, 0] },
  { label: 'Student clubs', kind: 'clubs', floor: 1, p: rect(160, 6.15, 164.5, 11.6), door: [161.5, 11.6], out: [0, 1] },
  { label: 'Labs manager', kind: 'labs', floor: 1, p: rect(148.15, 38.8, 156.4, 44.6), door: [156.4, 42], out: [1, 0] },
  { label: 'Not accessible', kind: 'unknown', floor: -1, p: rect(196.4, 34.4, 199.1, 38.55), door: [196.4, 37.5], out: [-1, 0] },
  { label: '3 toilets, 2 basins', kind: 'wc', floor: -1, p: rect(196.4, 38.55, 199.1, 45), door: [196.4, 41.6], out: [-1, 0] },
  { label: 'Not a classroom', kind: 'unknown', floor: -1, p: rect(199.1, 34.4, 203.85, 45), door: [201.6, 45], out: [0, 1] },
  { label: 'Old library (closed)', kind: 'library', floor: -1, p: OLD_LIBRARY.p, door: [195.3, 34.4], out: [0, 1] },
]
/** Foot of the tall tower: stairs up to the administration, the camera room, a room for the agents only. */
export const TOWER_ROOMS = { cctv: { x0: 167.4, z0: 117, x1: 171.3, z1: 120, door: [170, 117] as P2 }, agents: { x0: 178.9, z0: 107.2, x1: 181.5, z1: 111.8, door: [178.9, 110.6] as P2 } }
/** Reception desk of the agents, on the right behind the front door. */
/** Wall between the entrance and the passage at its side: a wide opening beside the reception desk, and a cross wall at its end towards the hall, both as drawn by the team. */
export const WALL_OPENING: [P2, P2, number, number][] = (() => { const at = (z: number): P2 => [161.5 - .3 * (z - 106) / 18.9, z]; return [[at(124.9), at(118.7), -5.6, LEVEL], [at(118.7), at(109.4), -5.6, 0], [at(118.7), at(109.4), 2.7, LEVEL], [at(109.4), at(106), -5.6, LEVEL]] })()
export const END_WALL: [P2, P2] = [[163.5, 106], [160, 106]]
export const RECEPTION: Rect = { x0: 159.7, z0: 120.1, x1: 160.35, z1: 123 }

// ---- stairs
/** A flight: the middle of its steps from the lower to the upper end, half its width, heights above the lower floor. */
export type Flight = { line: P2[]; half: number; y0: number; y1: number }
/** One staircase, repeated from floor to floor.  `well` is the opening in the floors, `ways` the lines that people follow upwards: x, height, z, free half-width. */
export type Stair = { block: 'bc' | 'de' | 'tower'; from: number[]; flights: Flight[]; landings: { p: P2[]; y: number }[]; well: P2[]; rails: P2[][]; top: P2[][]; /** For each way: points on the floor between the middle of the lobby and its foot. */ leads: P2[][]; ways: [number, number, number, number][][] }
const line = (a: P2, b: P2, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])
/** Two flights side by side with a landing at the far end (z0). */
const dogleg = (block: Stair['block'], from: number[], x0: number, x1: number, z0: number, z1: number, n0: number, n1: number, land: number, tread: number): Stair => {
  const xm = (x0 + x1) / 2, a = (x0 + xm) / 2, b = (xm + x1) / 2, h = LEVEL * n0 / (n0 + n1), half = (xm - x0) / 2 - .06, zl = z0 + land, za = zl + n0 * tread, zb = zl + n1 * tread, w = .55
  return { block, from, flights: [{ line: line([a, za], [a, zl], n0), half, y0: 0, y1: h }, { line: line([b, zl], [b, zb], n1), half, y0: h, y1: LEVEL }], landings: [{ p: rect(x0, z0, x1, zl), y: h }], well: rect(x0, z0, x1, zb), rails: [], top: [[[x0, zb], [xm, zb]]], leads: [[[(x0 + x1) / 2, 46.8]]], ways: [[[a, 0, z1 + .9, w], [a, 0, za, w], [a, h, zl, w], [a, h, zl - .7, w], [b, h, zl - .7, w], [b, h, zl, w], [b, LEVEL, zb, w], [b, LEVEL, z1 + .9, w]]] }
}
/** The curved stairs at the glass corner of a block, as drawn by the team: a round landing half a floor up, one pair of flights on each side of it;
 *  up on the inner side, down along the glass.  `mid` is the middle of the chord of the glass, `n` points into the block. */
const curved = (block: Stair['block'], mid: P2, n: P2, sag: number, leads: P2[][]): Stair => {
  const R = 20, t: P2 = [n[1], -n[0]], apex: P2 = [mid[0] + n[0] * sag, mid[1] + n[1] * sag], W = .7, IN = 2.55, OUT = .98, END = 4.95, LAND = 1.6, H = LEVEL / 2, N = 12
  const at = (s: number, o: number): P2 => { const a = s / (R + 1.75), r = R + o, x = r * Math.cos(a) - R, y = r * Math.sin(a); return [apex[0] + n[0] * x + t[0] * y, apex[1] + n[1] * x + t[1] * y] }
  const run = (s0: number, s1: number, o: number, m = N): P2[] => Array.from({ length: m + 1 }, (_, i) => at(s0 + (s1 - s0) * i / m, o)), I = IN + W + .06, O = OUT - W - .06, bulge = Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return at(LAND * Math.cos(a), I + 1.15 * Math.sin(a)) })
  const flights = [1, -1].flatMap(k => [{ line: run(k * END, k * LAND, IN), half: W, y0: 0, y1: H }, { line: run(k * LAND, k * END, OUT), half: W, y0: H, y1: LEVEL }])
  const round = [...run(-LAND, LAND, O, 4), ...bulge], half = (OUT + IN) / 2
  return { block, from: [-1, 0], flights, landings: [{ p: round, y: H }], well: [...run(-END, END, O, 20), ...run(END, LAND, I, 6), ...bulge.slice(1, -1), ...run(-LAND, -END, I, 6)], rails: [[...run(END, LAND, I, 6), ...bulge.slice(1, -1), ...run(-LAND, -END, I, 6)], run(-END, END, O, 20)], top: [1, -1].map(k => [at(k * END, half), at(k * END, I)]),
    leads, ways: [1, -1].map(k => { const p = (s: number, o: number, y: number, h = .4): [number, number, number, number] => { const q = at(k * s, o); return [q[0], y, q[1], h] }; return [p(END + .6, IN, 0), p(END, IN, 0), p(LAND + 1.6, IN, H * (1 - 1.6 / (END - LAND))), p(LAND, IN, H), p(LAND * .5, IN - .3, H), p(LAND * .5, OUT + .3, H), p(LAND, OUT, H), p(LAND + 1.6, OUT, H + H * 1.6 / (END - LAND)), p(END, OUT, LEVEL), p(END + .6, OUT, LEVEL)] }) }
}
/** Up to the administration: a straight flight, a landing, then a flight that bends to the west. */
const admin = ((): Stair => {
  const y = LEVEL / 2, c: P2 = [171.6, 112.9], bend: P2[] = Array.from({ length: 13 }, (_, i) => { const a = (-90 - 62 * i / 12) * Math.PI / 180; return [c[0] + 3.9 * Math.cos(a), c[1] + 3.9 * Math.sin(a)] }), side = (r: number): P2[] => Array.from({ length: 9 }, (_, i) => { const a = (-90 - 62 * i / 8) * Math.PI / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] })
  const land = rect(171.6, 107.95, 175, 110.05), a = side(4.95), b = side(2.85), up = bend.filter((_, i) => i % 3 === 0).map((q, i): [number, number, number, number] => [q[0], y + y * i / 4, q[1], .4])
  return { block: 'tower', from: [0], flights: [{ line: line([174.1, 113.7], [174.1, 110.05], 12), half: .9, y0: 0, y1: y }, { line: bend, half: 1, y0: y, y1: LEVEL }], landings: [{ p: land, y }], well: [[175.05, 107.9], ...a, ...[...b].reverse(), [173.15, 110.1], [173.15, 113.2], [175.05, 113.2]], rails: [[[173.15, 113.2], [175.05, 113.2], [175.05, 107.9], ...a], [...b].reverse().concat([[173.15, 110.1], [173.15, 113.2]])], top: [], leads: [], ways: [[[174.1, 0, 114.6, .4], [174.1, 0, 113.7, .4], [174.1, y, 110.05, .4], [173.4, y, 109, .4], ...up]] }
})()
export const STAIRS: Record<string, Stair> = {
  bc: curved('bc', [150.8, 53.3], [.7809, -.6247], 1.4, [[[157.6, 45.4], [151.6, 45.3], [150, 45.5]], [[160.4, 53.6], [158.4, 55.5]]]),
  de: curved('de', [49.9, 70.15], [-.535, .8449], 1.8, [[[51.6, 79.2]], [[42.4, 78], [40.9, 74.4]]]),
  east: dogleg('bc', [-1, 0], 192.18, 196.32, 34.4, 43.4, 15, 10, 1.6, .3), tower: admin }
/** Whether somebody on a floor cannot pass here because of stairs or their opening. */
const SPANS = Object.values(STAIRS).filter(s => s.block !== 'tower').map(({ well }) => { const x = well.map(q => q[0]), z = well.map(q => q[1]); return { well, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) } })
export const onStairs = (x: number, z: number, d = 0) => SPANS.some(s => toRect(x, z, s) <= d && (inside([x, z], s.well) || edge(x, z, s.well) < d))
/** The middle one of the three glazed bays: the only door that people use. */
export const DOOR = 158
/** The square lies five steps below the entrance; the main stairs go down from it to the street. */
export const SQUARE = -.8
export function groundY(x: number, z: number) {
  if (z <= 125.6) return x > 145 && x < 171.6 ? 0 : SQUARE
  if (z <= 128.1) return x > 145 && x < 171.6 ? SQUARE * (z - 125.6) / 2.5 : SQUARE
  if (z <= 137) return SQUARE
  if (z > 155.6) return paved(x, z) ? STREET : STREET - .13
  return z >= 152 ? STREET : SQUARE + (STREET - SQUARE) * (z - 137) / 15
}

// ---- hall: columns, kiosk, machines
export const COLUMNS: P2[] = [[150.5, 95.6], [165.8, 93], [151.3, 104], [165.8, 103.2]]
/** Kiosk at the south end of the sitting area; its counter looks west into the hall. */
export const KIOSK: Rect = { x0: 167.7, z0: 101.7, x1: 171.6, z1: 106.8 }
export const MACHINES: Rect[] = [{ x0: 167.15, z0: 73.6, x1: 167.95, z1: 74.5 }, { x0: 167.2, z0: 74.8, x1: 168, z1: 75.7 }]
/** Place n of the queue of the kiosk: two at the counter, then files to the north, side by side. */
export function queue(n: number): [P2, number] {
  if (n < 2) return [[167.1, n ? 105.2 : 103.1], -Math.PI / 2]
  const k = n - 2, file = Math.floor(k / 18), i = k % 18, back = file % 2
  return [[167.15 + file * .62, back ? 91.9 + i * .54 : 101.1 - i * .54], back ? 0 : Math.PI]
}

// ---- free-standing furniture of the corridors; somebody who sits looks along (sin turn, cos turn)
export type Fixture = { kind: 'bench' | 'plant'; at: P2; turn: number }
const bench = (turn: number, z: number, ...x: number[]): Fixture[] => x.map(q => ({ kind: 'bench', at: [q, z], turn })), column = (turn: number, x: number, ...z: number[]): Fixture[] => z.map(q => ({ kind: 'bench', at: [x, q], turn })), plant = (...p: P2[]): Fixture[] => p.map(at => ({ kind: 'plant', at, turn: 0 })), PI = Math.PI
/** Stars of marble in the floor of the hall and the entrance: x, z, radius. */
export const STARS: [number, number, number][] = [[161.4, 97, 2.6], [153.6, 97.6, 1.5], [161, 104, 1.4], [163, 76, 1.4], [163, 66, 1.4], [149.4, 101.6, 1.3], [156.6, 89.6, 1.5]]
export const FIXTURES: Fixture[] = [
  ...bench(PI, 44.65, 111, 115.5, 121, 126.5, 133, 138.6), ...bench(0, 78.3, 60, 67, 74, 81, 91.5), ...bench(PI, 22.95, 61, 73, 80), ...column(-PI / 2, 44.95, 39, 46.5, 54), ...bench(0, 39.15, 151.4, 153.6, 155.8), ...bench(PI, 84.55, 45.4, 47.6, 49.8, 52),
  // foyers of the amphitheatres
  ...column(PI / 2, 88.95, 26, 28.1), ...column(-PI / 2, 104.95, 33.6, 35.9), ...column(PI / 2, 101.75, 86.6, 88.8, 91), ...column(-PI / 2, 119.25, 95.2, 97.4),
  // the sitting area beside the hall, where the administration was drawn before: many benches, back to back
  ...bench(0, 90, 170.7, 172.9), ...[95.3, 99.4, 103.5].flatMap((z, i) => { const x = i === 0 ? [173.4, 175.5, 177.6] : i === 1 ? [173.4, 175.5, 177.6, 179.7] : [173.6, 175.7, 177.8]; return [...bench(PI, z, ...x), ...bench(0, z + .62, ...x)] }), ...column(-PI / 2, 181.2, 98.4, 101.4, 104.6),
  ...plant([145.7, 98.3], [146.5, 95], [148, 92.2], [150.2, 89.6], [152.6, 87.6], [155, 86.4], [146, 105.2], [174.9, 90.2], [172, 106.4], [180.9, 97.4], [146.6, 39.5], [101.1, 44.3], [54.9, 84.3], [104.9, 78.5], [119, 105.2], [167.6, 58.2], [148.8, 39.3], [100, 16.5], [104.8, 32.5], [101.9, 85.6], [101.95, 92.5], [80, 18.1], [55.9, 17.1]),
]
/** The same for the wide landings of the two blocks above and below the garden, where people sit while they wait. */
export const LANDINGS: Record<string, Fixture[]> = {
  'bc-1': [...bench(0, 39.15, 151.4, 153.6, 155.8), ...column(PI / 2, 148.45, 41.4, 43.6), ...column(-PI / 2, 168.17, 51.2, 53.4, 55.6), ...plant([157.6, 39.3], [167.8, 58.2], [166.5, 36])], bc1: [...column(-PI / 2, 168.17, 51.2, 53.4, 55.6), ...bench(0, 35.35, 162.6, 164.8), ...plant([156.9, 39.3], [167.8, 58.2], [166.4, 36], [148.7, 45.2])],
  de: [...bench(PI, 84.55, 45.4, 47.6, 49.8, 52), ...column(PI / 2, 38.4, 70, 72.2, 74.4), ...plant([53.8, 77.4], [53.6, 84.4], [38.6, 68], [42.6, 84.5])],
}
LANDINGS['de-1'] = LANDINGS.de1 = LANDINGS.de
const footprint = (f: Fixture): Rect => { const [w, d] = f.kind === 'plant' ? [.3, .3] : Math.abs(Math.sin(f.turn)) > .7 ? [.28, .9] : [.9, .28]; return { x0: f.at[0] - w, z0: f.at[1] - d, x1: f.at[0] + w, z1: f.at[1] + d } }
export const LANDING_OBSTACLES: Record<string, Rect[]> = Object.fromEntries(Object.entries(LANDINGS).map(([k, l]) => [k, l.map(footprint)]))
/** Everything that people walk around on the level of the garden. */
export const OBSTACLES: Rect[] = [...COLUMNS.map(([x, z]) => ({ x0: x - .32, z0: z - .32, x1: x + .32, z1: z + .32 })), KIOSK, ...MACHINES, RECEPTION, { x0: 160, z0: 105.8, x1: 163.5, z1: 106.2 }, ...FIXTURES.map(footprint)]

// ---- the ways that people take along the ring: points with the free width on each side
export type Point = [x: number, z: number, half: number]
export const NODES: Record<string, Point> = { agronomy: ED_DOOR, street: [157, 154, 3], plaza: [158, 131, 1.6], hall: [157, 97, 1.7], bc: [161.5, 46.8, .8], a: [110, 41.7, 1.6], j: [70, 20.9, 1.4], k: [42.95, 45, 1.3], de: [47.4, 80, .9], f: [92, 81.5, 1.6] }
export const WAYS: Record<string, Point[]> = {
  'plaza-hall': [[DOOR, 128.1, 1.2], [DOOR, 125.6, 1.1], [DOOR, 123.5, 1.1], [157.2, 116, 1.4], [157, 107, 1.8]],
  'hall-bc': [[162.5, 85, 1.3], [162.5, 60, 1.3], [161.9, 52, 1.3]],
  'bc-a': [[157.6, 43.6, 1.3], [149, 42, 1.3], [145.4, 41.9, 1.5]],
  'a-j': [[103.2, 41, 1.3], [102.8, 36, 1.3], [97.5, 24.5, 1.5], [90.3, 20.7, 1.3], [88.3, 20.7, 1.3]],
  'j-k': [[56.9, 20.9, 1.3], [49.4, 22.6, 1.2], [44.4, 28.2, 1.2], [42.95, 36, 1.3]],
  'k-de': [[42.7, 66.2, 1.3], [41.1, 70.6, .9], [41.2, 74.5, 1.1], [43.4, 78.2, 1.1]],
  'de-f': [[56, 81.5, 1.5]],
  'f-hall': [[99.5, 81.5, 1.5], [103.5, 83.5, .9], [105, 88, 1.4], [110.5, 94.5, 1.6], [116, 100.8, 1.5], [121, 102.7, 1.6], [145, 102.7, 1.6]],
}
/** Doors to the garden: the way inside, from the junction to the door; the door; a point on the paving. */
export type Gate = { way: Point[]; door: P2; out: Point }
export const GATES: Record<string, Gate> = {
  hall: { way: [[158.2, 90, .8], [GLASS_DOOR[0], GLASS_DOOR[1] + 1.3, .5]], door: GLASS_DOOR, out: [GLASS_DOOR[0] - .15, GLASS_DOOR[1] - 1.4, .5] },
  bc: { way: [[157.6, 43.6, .8], [149, 42, .8], [144.1, 43.8, .5]], door: [144.1, 45.18], out: [144.1, 46.6, .5] }, a: { way: [[105.8, 43.7, .5]], door: [105.8, 45.02], out: [105.8, 46.5, .5] },
  de: { way: [[43.4, 78.2, .8], [41.2, 74.5, .8], [41.1, 70.6, .8], [43.9, 62.7, .5]], door: [45.4, 62.7], out: [46.9, 62.7, .5] }, f: { way: [[98.9, 79.2, .5]], door: [98.9, 77.8], out: [98.9, 76.4, .5] },
}

/** Heights of stairs at a point, seen from the ground floor: flights and landings that pass there. */
export function treads(x: number, z: number): number[] {
  const out: number[] = []; for (const s of Object.values(STAIRS)) {
    for (const f of s.flights) { let best = f.half + .06, y = NaN; const n = f.line.length - 1; for (let i = 0; i < n; i++) { const a = f.line[i], b = f.line[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], t = ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz); if (t < -.02 || t > 1.02) continue; const d = Math.hypot(x - a[0] - t * ux, z - a[1] - t * uz); if (d < best) { best = d; y = f.y0 + (f.y1 - f.y0) * (i + 1) / n } } if (y === y) for (const n of s.from) out.push(n * LEVEL + y) }
    for (const q of s.landings) if (inside([x, z], q.p)) for (const n of s.from) out.push(n * LEVEL + q.y)
  } return out
}

// ---- garden, traced on the aerial photographs
export const GARDEN: P2[] = [...stretch(JK, [88.2, 23.4], [45.4, 67.3]).reverse(), ...[...stretch(A_O, [100.4, 38.6], [88.5, 30.3])].reverse(), [100.4, 45], [148, 45.2], ...[...stretch(BC_O, [160.7, 57.2], [148, 49.8])].reverse(), ...[...stretch(HALL, [145, 99.7], [160.7, 85.2])].reverse(), [120, 99.7], ...[...stretch(F_O, [113.2, 85], [119.6, 93])].reverse(), [105.6, 85], [105.6, 77.8], [54.4, 77.8], ...[...stretch(DE_O, [45.4, 67.3], [54.4, 73])].reverse().slice(0, -1)]
/** Two round basins of the same size, without a jet. */
export const BASINS = [{ x: 74.35, z: 52, r: 4.9 }, { x: 136.7, z: 71.5, r: 4.9 }]
/** Planted ground; the rest of the garden is paved. */
export const BEDS: P2[][] = [
  [[50, 36], [51.5, 33.4], [53.2, 33.6], [66.3, 46.2], [67.2, 54.2], [71.4, 60], [76.3, 63.3], [107.3, 63.3], [108.3, 72.2], [58.4, 72], [49.9, 63.6]],
  [[57.4, 31.6], [60.5, 29.6], [84.6, 29.6], [98.2, 49.7], [106.8, 49.9], [105.7, 59.6], [82, 59.6], [81.2, 48.5], [78, 45.4], [71, 45.2]],
  [[108, 49.9], [143.5, 49.9], [146.4, 52.8], [149.4, 57.6], [153.4, 60], [157, 62.8], [157.6, 66], [157.6, 80], [153.5, 82.3], [150.6, 82.8], [149.4, 80], [148.9, 76.2], [140.2, 62.9], [136, 59.6], [106.9, 59.6]],
  [[108.6, 63.3], [127.6, 63.3], [128.6, 65.6], [127.4, 69.6], [128.1, 74.4], [132.8, 79.6], [139.8, 85], [142.4, 86.4], [145.2, 90], [143.6, 94.4], [129.4, 94.4], [116.9, 80.6], [112.4, 75.8], [109.8, 72.4]],
]
/** The two trees in the corners of blocks A and F. */
export const CORNER_TREES: [number, number, number][] = [[97.9, 41.4, 1.15], [109.4, 81.5, 1.25]]
/** Distance to the edge of the paving: negative on the paving. */
export function paving(x: number, z: number) {
  let d = 1e9; for (const b of BEDS) { const e = edge(x, z, b); if (inside([x, z], b)) return e; d = Math.min(d, e) } return -d
}
/** Free ground of the garden for people: the distance to beds, walls, basins and trees. */
export function clear(x: number, z: number) {
  if (!inside([x, z], GARDEN)) return -1; let d = Math.min(-paving(x, z), edge(x, z, GARDEN))
  for (const b of BASINS) d = Math.min(d, Math.hypot(x - b.x, z - b.z) - b.r - .25); for (const t of CORNER_TREES) d = Math.min(d, Math.hypot(x - t[0], z - t[1]) - 1.1); return d
}
/** Rows of grey steps in the pale paving: lines with their width. */
export const BANDS: [P2, P2, number][] = [[[56, 26.6], [87.4, 26.6], 1.3], [[47.5, 33], [47.5, 64], 1.2], [[52.4, 30], [68, 45], 1.4], [[69.2, 56.4], [74.6, 61.6], 1.2], [[80, 61.5], [135, 61.5], 1.4], [[57, 75], [108, 75], 1.3], [[49.9, 66.6], [57, 73.2], 1.2], [[87.2, 31], [99.6, 47.6], 1.3], [[101, 48.1], [147, 48.1], 1.2], [[159.5, 59.5], [159.5, 83], 1], [[112, 79], [127.6, 94.6], 1.3], [[121.4, 97.3], [144.4, 97.3], 1.3], [[139.6, 63.6], [147.4, 75.4], 1.4], [[129.2, 72], [135.8, 80], 1.3], [[139.6, 76.2], [144.8, 81.6], 1.2], [[130, 66.4], [136, 62.4], 1.2]]
/** Date palms: x, z, size. */
export const PALMS: [number, number, number][] = [
  [66, 30.9, 1.2], [72.8, 30.9, 1], [78, 30.9, 1.05], [82.8, 32, 1.1], [86.5, 37.2, 1], [90, 41.7, 1.1], [94, 46.2, .9], [97.4, 51.2, 1.15], [103, 52, 1.1], [110, 51.1, 1.15], [115, 51.2, 1.1], [121, 51.3, .85], [126.7, 51.3, 1], [133, 51.2, 1.2], [138.3, 51.4, .9], [143, 51.6, 1.25], [148.2, 57.6, 1.2], [152.4, 62.2, 1.05], [155.8, 67, 1], [155.8, 73, 1], [155.8, 78.2, 1.1],
  [59.6, 32.2, .9], [52.2, 36.2, .8], [51.3, 43.3, 1], [51.2, 50.3, 1.1], [51.3, 56.5, 1.1], [53.2, 61.8, 1], [58, 66.2, 1.1], [62.7, 69.6, .9], [68, 70.4, .9], [64.8, 48.4, 1.2], [65, 55.5, .95], [69.3, 60.8, .8], [82.7, 46.5, 1.1], [84, 52.4, 1.15], [83.2, 57.7, .7], [72, 42.6, .75], [77.5, 42.6, .85], [67.2, 40.4, .6], [61.2, 44, .65], [63.2, 36, .6], [57, 40.4, .65], [89.5, 57.7, .8], [95.3, 58, .75], [101, 57.7, .95],
  [77.6, 64.8, .75], [84, 64.7, .7], [90.8, 64.8, .7], [97.3, 64.7, .7], [103, 64.9, .75], [78, 69.8, .9], [87, 70.5, .6], [93.5, 70.2, .65], [100, 70.8, .5], [105.6, 70.6, .7],
  [114.4, 65, .7], [121, 64.9, .6], [126.3, 64.8, .65], [126, 69, .8], [126.4, 74.6, .7], [129.9, 79.4, .7], [135.7, 83.7, .75], [139.2, 86.2, .7], [112.6, 74.4, .7], [117.4, 79.4, .8], [121.9, 84.4, .7], [126.6, 89.6, .85], [130.6, 93.2, .75], [136.6, 92.7, .75], [141.8, 92.5, .85], [143, 88.8, .75],
  [138.6, 58.9, .6], [141.8, 62.9, .6], [145.2, 67.9, .65], [147.9, 72.2, .7], [150.3, 77, .5], [124.7, 58.4, .6], [131, 58.3, .65], [118.6, 58, .45], [112.8, 58.2, .45],
]
/** Clipped conifers, seen as dark round spots from above. */
export const THUJAS: [number, number, number][] = [[71.3, 36.2, .9], [79.3, 35.5, 1], [60.6, 51.4, 1.1], [61.2, 60.7, 1.05], [71.9, 65.3, 1], [88, 54.5, .9], [90.4, 56, .8], [85.8, 56.2, .7], [137.5, 57.3, 1.1], [119.2, 67.2, .9], [121.9, 67, .9], [122.8, 69.4, 1], [149.6, 72.6, .9], [120.4, 80.4, .8], [137.2, 85.6, .7], [152, 80.6, 1.2]]
/** Benches of the garden: x, z and the direction somebody on it looks to.  Those around the basins stand at the edge of the paving, back to the fence. */
const rim = (x: number, z: number, b: { x: number; z: number }): [number, number, number] => {
  let best = 1e9, q: P2 = [x, z], a: P2 = [0, 0], c: P2 = [1, 0]; for (const bed of BEDS) bed.forEach((u, i) => { const v = bed[(i + 1) % bed.length], L = Math.hypot(v[0] - u[0], v[1] - u[1]), e: P2 = [(v[0] - u[0]) / L, (v[1] - u[1]) / L], d = segment(x, z, u, v); if (d < best) { best = d; const t = Math.min(L - 1, Math.max(1, (x - u[0]) * e[0] + (z - u[1]) * e[1])); q = [u[0] + e[0] * t, u[1] + e[1] * t]; a = u; c = e } }); void a
  let n: P2 = [-c[1], c[0]]; if (n[0] * (b.x - q[0]) + n[1] * (b.z - q[1]) < 0) n = [-n[0], -n[1]]; return [q[0] + n[0] * .5, q[1] + n[1] * .5, Math.atan2(n[0], n[1])]
}
export const BENCHES: [number, number, number][] = [
  ...([[74.2, 45.5], [81.9, 55.3], [67.4, 53], [73.4, 61], [82, 62.4]] as P2[]).map(p => rim(...p, BASINS[0])), ...([[128.6, 66.4], [127.7, 72.3], [131, 77.8], [135.6, 81.6], [146.6, 73.6], [141.2, 64.3]] as P2[]).map(p => rim(...p, BASINS[1])),
  ...([[54.9, 77.3, PI], [61.7, 77.3, PI], [73.7, 77.3, PI], [89.8, 77.3, PI], [111.4, 84.5, PI], [107.2, 84.5, PI], [106.1, 80.3, PI / 2], [125, 99.2, PI], [101.5, 62.75, PI], [112.3, 62.75, PI]] as [number, number, number][]),
  ...([[70, 29, 0], [80, 29, 0], [49.35, 41, -PI / 2], [49.35, 53, -PI / 2], [68, 72.6, 0], [84, 72.6, 0], [97, 72.7, 0], [116, 49.3, PI], [128, 49.3, PI], [138, 49.3, PI], [88, 60.2, 0], [106.4, 60.2, 0], [118, 60.2, 0], [126, 60.2, 0], [92, 62.7, PI], [122, 62.7, PI], [158.2, 70, PI / 2], [158.2, 76, PI / 2], [134, 95, 0], [140, 95, 0]] as [number, number, number][]),
]
/** Wide shallow steps across the paving between the eastern basin and the hall, from bed to bed.  Behind them the paving falls gently back to the floor of the hall. */
const TERRACE = { a: [[149.2, 78.6], [149.4, 80], [150.5, 82.8]] as P2[], b: [[141.6, 85.6], [142.4, 86.4], [145, 89.9]] as P2[], n: 4, rise: .08, tread: .42, back: 2.4 }, UP: P2 = [.6775, .7355]
const across2 = (p: P2) => (p[0] - TERRACE.a[0][0]) * UP[0] + (p[1] - TERRACE.a[0][1]) * UP[1], side = (l: P2[], d: number): P2 => { for (let i = 1; i < l.length; i++) { const u = across2(l[i - 1]), v = across2(l[i]); if (d <= v || i === l.length - 1) { const k = (d - u) / (v - u); return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k] } } return l[0] }
/** The steps as strips: near and far edge, height at each. */
export const TREADS = Array.from({ length: TERRACE.n + 1 }, (_, i) => { const { n, rise, tread, back } = TERRACE, d0 = i * tread, d1 = i < n ? d0 + tread : d0 + back; return { p: [side(TERRACE.a, d0), side(TERRACE.a, d1), side(TERRACE.b, d1), side(TERRACE.b, d0)] as P2[], y0: Math.min(n, i + 1) * rise, y1: i < n ? (i + 1) * rise : .005 } })
/** Height of these steps above the paving. */
export function lift(x: number, z: number) { if (x < 141 || x > 151 || z < 78 || z > 91) return 0; const d = across2([x, z]); for (const [i, t] of TREADS.entries()) if (inside([x, z], t.p)) return i < TERRACE.n ? t.y0 : t.y0 * Math.max(0, 1 - (d - i * TERRACE.tread) / TERRACE.back); return 0 }
export const LAMPS: P2[] = [[148.6, 134.6], [167.4, 135.4], [173.6, 136.4], [181, 134], [187, 127], [188.6, 117.5], [186.6, 108.6], [67.9, 43.3], [81.2, 60.3], [109.2, 60.2], [128.4, 62.7], [145.4, 84.8], [59, 73.1], [103, 73.1]]
export const BOLLARDS: P2[] = [[66.9, 48], [70.4, 59.6], [80.9, 47], [133.4, 62.5], [146, 73.2], [134.5, 80.4], [127, 60.3], [108.8, 74.4]]

/** Office desks: floor, place, turn, and the look of the person who works there, if one is drawn.  Whoever sits there looks along (-sin turn, -cos turn), over the screen towards the visitors. */
export const DESKS: { floor: number; x: number; z: number; turn: number; who?: number }[] = [
  { floor: 0, x: 73, z: 13.6, turn: -PI / 2, who: 2 }, { floor: 0, x: 172, z: 15.9, turn: PI, who: 3 }, { floor: 1, x: 151.5, z: 41.6, turn: -PI / 2, who: 7 },
  { floor: 1, x: 171.6, z: 118.3, turn: 0 }, { floor: 1, x: 173.6, z: 118.3, turn: 0 }, { floor: 1, x: 178.8, z: 116, turn: PI / 2 }, { floor: 1, x: 178.8, z: 118.6, turn: PI / 2 },
]
/** The chair of a desk. */
export const deskChair = (d: { x: number; z: number; turn: number }): P2 => [d.x + Math.sin(d.turn) * .62, d.z + Math.cos(d.turn) * .62]
/** Chairs for visitors in front of the desks, side by side, and at the tables of the student clubs: floor, x, z, turn, look of the person on it. */
export const SEATS: [floor: number, x: number, z: number, turn: number, who?: number][] = [
  [0, 74.25, 13.2, PI / 2], [0, 74.25, 14, PI / 2], [0, 171.75, 17.15, 0], [0, 172.5, 17.15, 0], [1, 152.8, 41.2, PI / 2], [1, 152.8, 42, PI / 2],
  [1, 161, 7.6, PI], [1, 162, 7.6, PI, 6], [1, 161, 9, 0], [1, 163, 9, 0, 8],
]
