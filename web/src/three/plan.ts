/** Ground plan of the 3D model, in the metres of data/faculty_outline.json (x to the east, z to the south).
 *  Blocks follow OpenStreetMap and the description by the team.  Garden, paths, palms and rounded corners are traced on
 *  aerial photographs that were fitted to the plan (13 control points, residuals below 2 m).  Pure geometry: no three.js here. */
export type P2 = [x: number, z: number]
export type P3 = [x: number, y: number, z: number]
export type Rect = { x0: number; z0: number; x1: number; z1: number }

export const LEVEL = 4, STREET = -5, CEILING = 3.4, ORIGIN: P2 = [102, 62]
export const levelY = (floor: number) => floor * LEVEL

// ---- small geometry
export const inside = ([x, z]: P2, p: P2[]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
export const segment = (x: number, z: number, a: P2, b: P2) => { const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1))); return Math.hypot(x - a[0] - t * ux, z - a[1] - t * uz) }
export const edge = (x: number, z: number, p: P2[]) => p.reduce((d, a, i) => Math.min(d, segment(x, z, a, p[(i + 1) % p.length])), 1e9)
export const toRect = (x: number, z: number, r: Rect) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))

// ---- blocks
export const BC: P2[] = [[149, 5.8], [164.6, 6], [164.9, 13], [174.8, 13.2], [175, 33], [177.8, 34.1], [196.3, 34.3], [196.3, 44.6], [203, 44.8], [203, 59.3], [168.5, 59], [160.7, 57.2], [153.6, 56.8], [151.9, 54.1], [150.3, 51.7], [148, 49.8], [148, 45.2], [148, 38.8], [149, 38.8]]
export const DE: P2[] = [[0.2, 67.3], [32, 67.3], [40.9, 67.3], [45.4, 67.3], [47.2, 69.6], [50.5, 72], [54.4, 73], [54.4, 77.8], [54, 85], [53, 121.6], [38, 121.7], [38.2, 114.8], [28.2, 114.4], [28.2, 95.6], [26.5, 93.6], [6.6, 93.5], [6.5, 83], [0, 82.9]]
export const AMPHI_A: P2[] = [[88.2, 0.1], [127.6, 0.2], [127.6, 38.8], [100.4, 38.6], [97.6, 38.1], [94.8, 36.6], [92, 32.9], [90.4, 31.3], [88.5, 30.3], [88.2, 23.4], [88.2, 17.6]]
export const AMPHI_F: P2[] = [[80.8, 85], [105.6, 85], [113.2, 85], [113.6, 88], [115.5, 91.2], [117.4, 92.3], [119.6, 93], [120, 99.7], [120.1, 105.6], [120.1, 124.6], [80.8, 124.2]]

/** One letter per edge: o open, u open below and wall above, w windows, m wall with diamond windows, g glass, c curved mirror glass, b blank, d glazed doors. */
export type Outline = { p: P2[]; s: string }
export const BC_O: Outline = { p: BC, s: 'wbbwbwbbwwomcccmobw' }, DE_O: Outline = { p: DE, s: 'wbocccmowbbwwbwbbb' }
export const A_O: Outline = { p: AMPHI_A, s: 'bbucccccmub' }, F_O: Outline = { p: AMPHI_F, s: 'ubccccmubbb' }
/** Corridors on the level of the garden: J and K, in front of the amphitheatres, between block F and the hall. */
export const JK: Outline = { p: [[88.2, 17.6], [88.2, 23.4], [57.3, 23.4], [53.4, 24.5], [50, 26.4], [47.6, 28.6], [46, 31.4], [45.4, 36], [45.4, 67.3], [40.9, 67.3], [32, 67.3], [30.8, 57.8], [35.1, 27.5], [35.7, 23.4], [42.2, 16.8], [56.4, 16.6], [56.8, 12.2], [80.7, 11.2], [84.8, 17.7]], s: 'omcccccmoobbbbbbbbb' }
export const FOYER_A: Outline = { p: [[100.4, 38.6], [127.6, 38.8], [148, 38.8], [148, 45.2], [100.4, 45]], s: 'owomb' }
export const FOYER_F: Outline = { p: [[54.4, 77.8], [105.6, 77.8], [105.6, 85], [80.8, 85], [54, 85]], s: 'mbowo' }
export const LINK: Outline = { p: [[120, 99.7], [145, 99.7], [145, 105.9], [120.1, 105.6]], s: 'mowo' }
export const HALL: Outline = { p: [[145, 99.7], [145.4, 96], [147, 91.4], [150.3, 87.1], [155, 84.4], [160.7, 84], [160.7, 57.2], [168.5, 59], [167.8, 88.9], [175.6, 89.5], [178.2, 94.8], [181.7, 96.9], [181.6, 107], [169, 107], [169, 109.2], [161.5, 109.2], [161.5, 106], [146, 106], [145, 105.9]], s: 'gggggmobbbbwbgdgooo' }
/** Everything with a floor on the level of the garden. */
export const FLOORS: P2[][] = [BC, DE, AMPHI_A, AMPHI_F, JK.p, FOYER_A.p, FOYER_F.p, LINK.p, HALL.p]
/** Paved courtyard between block F, the corridor and the low tower, as on the photograph: planters, and a wall with diamond openings. */
export const COURT: P2[] = [[120.1, 105.6], [145, 105.9], [144.6, 117.6], [144.6, 124.6], [120.1, 124.6]]

// ---- rooms along J and K
export type Service = { label: string; kind: 'women' | 'men' | 'doctor' | 'closed'; p: P2[]; door?: P2; out: P2 }
/** Known from the team: toilets for women between J and K, for men between K and D, a doctor in J or K.
 *  What else lies behind the corridors is not known: those parts stay closed. */
export const SERVICES: Service[] = [
  { label: 'Doctor', kind: 'doctor', p: [[70, 18.7], [58.6, 18.7], [58.4, 12.15], [69.6, 11.7]], door: [68.4, 18.7], out: [0, 1] },
  { label: "Women's toilets", kind: 'women', p: [[58.6, 18.7], [56.5, 18.7], [47.8, 22.4], [47.6, 16.75], [56.4, 16.6], [56.8, 12.2], [58.4, 12.15]], door: [57.55, 18.7], out: [0, 1] },
  { label: "Men's toilets", kind: 'men', p: [[40.9, 56], [40.9, 67.3], [32, 67.3], [30.8, 57.8], [31.05, 56]], door: [40.9, 58], out: [1, 0] },
  { label: '', kind: 'closed', p: [[84.8, 17.7], [84.2, 18.7], [70, 18.7], [69.6, 11.7], [80.7, 11.2]], out: [0, 1] },
  { label: '', kind: 'closed', p: [[47.8, 22.4], [41.6, 27.8], [40.9, 36], [40.9, 56], [31.05, 56], [35.1, 27.5], [35.7, 23.4], [42.2, 16.8], [47.6, 16.75]], out: [1, 0] },
  { label: '', kind: 'closed', p: [[88.4, 0.4], [96.2, 0.4], [96.2, 28.6], [92.4, 28.6], [92.4, 17.4], [88.4, 17.4]], out: [0, 1] },
  { label: '', kind: 'closed', p: [[110.7, 106.2], [119.9, 106.2], [119.9, 124.3], [110.7, 124.3]], out: [0, -1] },
]

// ---- stairs, front door, square
/** Wells of the stairs, next to the two junctions. */
export const WELLS: Record<string, Rect> = { bc: { x0: 163.2, z0: 34, x1: 166.2, z1: 45 }, de: { x0: 36.5, z0: 68.4, x1: 40.7, z1: 78.2 } }
/** The middle one of the three glazed bays: the only door that people use. */
export const DOOR = 158
/** The square lies five steps below the entrance; the main stairs go down from it to the street. */
export const SQUARE = -.8
export function groundY(x: number, z: number) {
  if (z <= 125.6) return x > 145 && x < 171.6 ? 0 : SQUARE
  if (z <= 128.1) return x > 145 && x < 171.6 ? SQUARE * (z - 125.6) / 2.5 : SQUARE
  if (z <= 137) return SQUARE
  return z >= 152 ? STREET : SQUARE + (STREET - SQUARE) * (z - 137) / 15
}

// ---- hall: columns, administration, kiosk
export const COLUMNS: P2[] = [[150.5, 94.6], [165.8, 93], [151.3, 104], [165.8, 103.2]]
export const ADMIN: Rect = { x0: 171.5, z0: 90.4, x1: 181.4, z1: 106.6 }
export const KIOSK: Rect = { x0: 165.5, z0: 80, x1: 167.9, z1: 87.6 }
export const MACHINES: Rect[] = [{ x0: 167.15, z0: 78.9, x1: 167.95, z1: 79.8 }, { x0: 167.2, z0: 77.8, x1: 168, z1: 78.7 }]
/** Place n of the queue of the kiosk: two at the counter, then files along the wall. */
export function queue(n: number): [P2, number] {
  if (n < 2) return [[164.95, n ? 85.6 : 82.2], -Math.PI / 2]
  const k = n - 2, file = Math.floor(k / 31), i = k % 31, back = file % 2
  return [[165 + (file % 4) * .62, back ? 62.2 + i * .54 : 78.9 - i * .54], back ? 0 : Math.PI]
}

// ---- free-standing furniture of the corridors; somebody who sits looks along (sin turn, cos turn)
export type Fixture = { kind: 'bench' | 'plant'; at: P2; turn: number }
const bench = (turn: number, z: number, ...x: number[]): Fixture[] => x.map(q => ({ kind: 'bench', at: [q, z], turn })), plant = (...p: P2[]): Fixture[] => p.map(at => ({ kind: 'plant', at, turn: 0 }))
export const FIXTURES: Fixture[] = [
  ...[105, 115.5, 121, 126.5, 133, 139].map(x => ({ kind: 'bench' as const, at: [x, 44.65] as P2, turn: Math.PI })),
  ...[60, 67, 74, 81, 98].map(x => ({ kind: 'bench' as const, at: [x, 78.3] as P2, turn: 0 })),
  ...[61, 73, 80].map(x => ({ kind: 'bench' as const, at: [x, 22.95] as P2, turn: Math.PI })), ...[39, 54, 61.5].map(z => ({ kind: 'bench' as const, at: [44.95, z] as P2, turn: -Math.PI / 2 })), { kind: 'bench', at: [111.2, 96], turn: Math.PI / 2 }, { kind: 'bench', at: [111.2, 102], turn: Math.PI / 2 },
  ...bench(0, 41.9, 151.8, 154, 156.2), ...bench(Math.PI, 83.6, 44.6, 47, 49.4, 51.8),
  ...([[145.7, 98], [146.1, 96.1], [146.9, 94.2], [151.4, 87.2], [153, 86.2], [154.8, 85.3], [156.8, 85], [158.8, 84.8], [146, 105.2], [170.5, 90.2], [169.4, 106.3], [146.6, 39.5], [101.1, 44.3], [55.2, 84.3], [104.9, 78.5], [119, 105.6], [167.6, 58.2], [152.6, 56.1], [148.8, 48.6]] as P2[]).map(at => ({ kind: 'plant' as const, at, turn: 0 })),
]
/** The same for the wide landings of the two blocks above and below the garden, where people sit while they wait. */
export const LANDINGS: Record<string, Fixture[]> = {
  bc: [...bench(0, 41.9, 151.8, 154, 156.2), ...bench(Math.PI, 46.8, 153.2, 155.4, 157.6), ...bench(0, 47.35, 153.2, 155.4, 157.6), ...bench(Math.PI, 52.4, 155.4, 157.6), ...bench(0, 52.95, 155.4, 157.6), ...plant([151.7, 47.1], [159, 47.1], [153.9, 52.7], [159, 52.7], [158, 42.1], [167.8, 58.2])],
  de: [...bench(Math.PI, 83.6, 44.6, 47, 49.4, 51.8), ...bench(Math.PI, 73.4, 44.2, 46.4, 48.6), ...bench(0, 73.95, 44.2, 46.4, 48.6), ...plant([42.6, 73.7], [50.2, 73.7], [43.1, 83.5], [53.3, 83.4], [42.2, 68.2])],
}
const footprint = (f: Fixture): Rect => { const [w, d] = f.kind === 'plant' ? [.3, .3] : Math.abs(Math.sin(f.turn)) > .7 ? [.28, .9] : [.9, .28]; return { x0: f.at[0] - w, z0: f.at[1] - d, x1: f.at[0] + w, z1: f.at[1] + d } }
export const LANDING_OBSTACLES: Record<string, Rect[]> = { bc: LANDINGS.bc.map(footprint), de: LANDINGS.de.map(footprint) }
/** Everything that people walk around on the level of the garden. */
export const OBSTACLES: Rect[] = [
  ...COLUMNS.map(([x, z]) => ({ x0: x - .32, z0: z - .32, x1: x + .32, z1: z + .32 })), KIOSK, ...MACHINES, ADMIN, { x0: 171.2, z0: 86, x1: 182, z1: 91 }, { x0: 169.6, z0: 93.4, x1: 171.5, z1: 101.6 }, { x0: 164.4, z0: 61.5, x1: 168.4, z1: 80 },
  ...FIXTURES.map(footprint),
]

// ---- the ways that people take along the ring: points with the free width on each side
export type Point = [x: number, z: number, half: number]
export const NODES: Record<string, Point> = { street: [157, 154, 3], plaza: [158, 131, 1.6], hall: [157, 97, 1.7], bc: [161.5, 46.8, .8], a: [110, 41.7, 1.6], j: [70, 20.9, 1.4], k: [42.9, 45, 1.3], de: [47.4, 80, .9], f: [92, 81.5, 1.6] }
export const WAYS: Record<string, Point[]> = {
  'plaza-hall': [[DOOR, 128.1, 1.2], [DOOR, 125.6, 1.1], [DOOR, 123.5, 1.2], [157, 107, 1.8]],
  'hall-bc': [[162.5, 84, 1.3], [162.5, 60, 1.3], [161.6, 52, 1.3]],
  'bc-a': [[157.6, 48, 1.3], [152.4, 45.4, 1.3], [149, 43.3, 1.3], [145.4, 41.9, 1.5]],
  'a-j': [[104.6, 41, 1.4], [102.8, 37.2, 1.3], [100, 35.9, 1.1], [95.6, 34.9, 1.1], [92.7, 31.2, 1], [90.4, 27.6, 1.3], [90.3, 22.4, 1.3], [88.3, 20.7, 1.3]],
  'j-k': [[56.9, 20.9, 1.4], [49, 24.3, 1.2], [43.7, 29.4, 1.2], [42.95, 36, 1.3]],
  'k-de': [[42.9, 66.4, 1.4], [44, 71, 1.3], [47, 76.6, 1.3]],
  'de-f': [[56, 81.5, 1.5]],
  'f-hall': [[99.5, 81.5, 1.5], [103.7, 84.4, 1.1], [106, 87.1, 1], [109.6, 87.3, 1], [112.2, 89.6, 1], [114.6, 95.2, 1.5], [117.6, 101, 1.5], [121, 102.7, 1.6], [145, 102.7, 1.6]],
}
/** Doors to the garden: a point in the corridor, the door, a point on the paving. */
export const GATES: Record<string, [Point, P2, Point]> = {
  hall: [[149.9, 90.2, .8], [148.65, 89.25], [147.4, 88.3, .8]], bc: [[154.1, 52.5, .8], [151.1, 52.9], [149.8, 53.7, .8]], a: [[110, 43.8, .8], [110, 45.05], [110, 46.5, .8]], j: [[66, 22.2, .8], [66, 23.4], [66, 24.9, .8]],
  k: [[44.2, 48, .8], [45.4, 48], [46.8, 48, .8]], de: [[47.9, 72.4, .8], [48.85, 70.8], [49.7, 69.4, .8]], f: [[92, 79, .8], [92, 77.8], [92, 76.4, .8]],
}

// ---- garden, traced on the aerial photographs
export const GARDEN: P2[] = [[45.4, 36], [46, 31.4], [47.6, 28.6], [50, 26.4], [53.4, 24.5], [57.3, 23.4], [88.2, 23.4], [88.5, 30.3], [90.4, 31.3], [92, 32.9], [94.8, 36.6], [97.6, 38.1], [100.4, 38.6], [100.4, 45], [148, 45.2], [148, 49.8], [150.3, 51.7], [151.9, 54.1], [153.6, 56.8], [160.7, 57.2], [160.7, 84], [155, 84.4], [150.3, 87.1], [147, 91.4], [145.4, 96], [145, 99.7], [120, 99.7], [119.6, 93], [117.4, 92.3], [115.5, 91.2], [113.6, 88], [113.2, 85], [105.6, 85], [105.6, 77.8], [54.4, 77.8], [54.4, 73], [50.5, 72], [47.2, 69.6], [45.4, 67.3]]
/** Two round basins of the same size; the photographs show the jet in the western one. */
export const BASINS = [{ x: 75.4, z: 52.2, r: 4.9, jet: true }, { x: 136.7, z: 71.5, r: 4.9, jet: false }], FOUNTAIN = BASINS[0]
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
/** Benches of the garden: x, z and the direction somebody on it looks to. */
export const BENCHES: [number, number, number][] = [
  ...BASINS.flatMap(b => [.35, 1.2, 2.2, 3.0, 4.1, 5.3].map(a => [b.x + 6.75 * Math.cos(a), b.z + 6.75 * Math.sin(a), Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI] as [number, number, number])).filter(([x, z]) => -paving(x, z) > .4),
  ...([[70, 29, 0], [80, 29, 0], [49.35, 41, -Math.PI / 2], [49.35, 53, -Math.PI / 2], [62, 72.6, 0], [74, 72.6, 0], [84, 72.6, 0], [97, 72.7, 0], [116, 49.3, Math.PI], [128, 49.3, Math.PI], [138, 49.3, Math.PI], [88, 60.2, 0], [100, 60.2, 0], [114, 60.2, 0], [126, 60.2, 0], [94, 62.7, Math.PI], [118, 62.7, Math.PI], [158.2, 70, Math.PI / 2], [158.2, 77, Math.PI / 2], [134, 95, 0], [140, 95, 0]] as [number, number, number][]),
]
export const LAMPS: P2[] = [[148.6, 134.6], [167.4, 135.4], [173.6, 136.4], [181, 134], [187, 127], [188.6, 117.5], [186.6, 108.6], [67.9, 43.3], [81.2, 60.3], [109.2, 60.2], [128.4, 62.7], [145.4, 84.8], [59, 73.1], [103, 73.1]]
export const BOLLARDS: P2[] = [[66.9, 48], [70.4, 59.6], [80.9, 47], [133.4, 62.5], [146, 73.2], [134.5, 80.4], [127, 60.3], [108.8, 74.4]]
