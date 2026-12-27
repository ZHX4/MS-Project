import * as THREE from 'three'
import { BASINS, BANDS, BEDS, BENCHES, BOLLARDS, CORNER_TREES, COURT, FLOORS, GARDEN, groundY, inside, LAMPS, OLD_LIBRARY, ORIGIN, PALMS, SQUARE, STREET, THUJAS, TREADS, type P2, type P3 } from './plan'
import { YARD_TREES } from './building'
import { AGRONOMY_YARDS, ASPHALT, BUS_STATION, GRASSLAND, LANES, paved, RING, YARDS, ZEBRA } from './campus'
import { buildSouth } from './south'
import { detailed, type Materials } from './materials'
import { vehicles } from './cars'
import { crown, thin, tussock } from './nature'
import { beside } from './parts'
import { dice, many, Mesher, prop, type Piece, type Spot3 } from './mesher'

/** Everything around the building.  The garden is traced on aerial photographs (see plan.ts); roads and planting outside follow them by eye. */
const LOT = 290, X0 = -40, Z0 = -60                                                 // north-west corner and width of the painted ground around the faculty

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Height of the ground outside the building. */
export function terrainY(x: number, z: number) {
  if (z > 136.8 && z < 153 && x > 146 && x < 167) return Math.min(groundY(x, z) - .9, -1.7)
  let y = -.16 + (STREET + .02) * smooth(126, 150 - 11 * smooth(20, 60, x) * (1 - smooth(112, 134, x)), z)                       // the ring road lies at the foot of the slope
  if (x > 187) y = Math.min(y, -.16 - (.8 * smooth(70, 92, z) + (-STREET - .82) * smooth(110, 152, z)) * smooth(187, 197, x))
  y -= 1.6 * smooth(-2, -14, x) + 1.1 * smooth(-4, -26, z)
  const far = Math.max(-26 - x, x - 345, -44 - z, z - 630, 0); if (far > 0) y += Math.sin(x * .021) * Math.cos(z * .017) * far * .035 + Math.max(0, far - 200) * .06
  return y
}

/** Square metres painted on one canvas; the sides of `fade` run out into the colour of the plain. */
type Lot = { x: number; z: number; w: number; d: number; px: number; fade: string }
function ground(o: Lot, seed: number) {
  const e = document.createElement('canvas'), W = e.width = Math.round(o.w * o.px), H = e.height = Math.round(o.d * o.px), c = e.getContext('2d')!, r = dice(seed), k = o.px, many = o.w * o.d / 84100
  c.fillStyle = '#a89b76'; c.fillRect(0, 0, W, H); const blot = (n: number, colors: string[], s: number) => { for (let i = 0; i < n * many; i++) { c.fillStyle = colors[Math.floor(r() * colors.length)]; c.beginPath(); c.ellipse(r() * W, r() * H, r() * s * k, r() * s * k * .6, r() * 3, 0, 7); c.fill() } }
  blot(900, ['rgba(146,116,70,.16)', 'rgba(200,184,146,.17)', 'rgba(104,116,62,.2)'], 9); blot(9000, ['rgba(96,84,44,.16)', 'rgba(222,200,150,.16)', 'rgba(104,112,56,.18)'], .7)
  for (const [n, x0, y0, x1, y1] of [['w', 0, 0, 26 * k, 0], ['s', 0, H, 0, H - 26 * k], ['n', 0, 0, 0, 26 * k], ['e', W, 0, W - 26 * k, 0]] as [string, number, number, number, number][]) if (o.fade.includes(n)) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#a89b76'); g.addColorStop(1, 'rgba(168,155,118,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H) }
  c.setTransform(k, 0, 0, k, -o.x * k, -o.z * k); c.lineCap = c.lineJoin = 'round'
  const line = (p: P2[], w: number, color: string, dash: number[] = []) => { c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash); c.beginPath(); p.forEach(q => c.lineTo(...q)); c.stroke(); c.setLineDash([]) }, fill = (p: P2[], color: string) => { c.fillStyle = color; c.beginPath(); p.forEach(q => c.lineTo(...q)); c.closePath(); c.fill() }
  const box = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], tar = '#74757a', paint = '#e6e2d4', east: P2[] = [[211.5, 58], [212.5, 100], [215, 160]]
  // the field west of the road is burnt grass; the courtyards are red earth
  c.save(); c.globalAlpha = .38; fill([[-18, 150], [107, 150], [109, 207], [40.4, 210.6], [-18, 212]], '#b98f4e'); c.restore(); for (const y of [...YARDS, ...AGRONOMY_YARDS]) fill(y, '#8c6446'); for (const p of GRASSLAND) { fill(p, '#8f8a58'); line([...p, p[0]], .5, '#d3c6b4') }
  fill([[186, 366], [186, 262], [208, 232], [262, 246], [330, 240], [334, 300], [262, 372]], '#c6b99c'); for (const p of GRASSLAND) fill(p, '#918b5a')
  for (const [p, w] of [[RING, 8.8], [east, 11], ...LANES.map(([p, w]): [P2[], number] => [p, w + 1.6])] as [P2[], number][]) line(p, w, '#d3c6b4'); line([...ASPHALT, ASPHALT[0]], 1.6, '#d3c6b4')
  fill(box(200, 90, 207.5, 160), '#c9a79b'); fill(box(116, 151, 206, 155.5), '#cda99c'); fill(box(184, 100, 188, 113), '#d6cdb9'); fill([[215.6, 97.6], [222.4, 97.6], [223.6, 126], [216.6, 126]], '#d3c6b4')
  for (const [p, w] of [[RING, 7], [east, 8.6], ...LANES] as [P2[], number][]) line(p, w, tar); fill(ASPHALT, tar)
  fill(BUS_STATION, '#807d79'); fill([[101, 234.6], [106, 234.6], [106, 242.4], [101, 242.4]], '#807d79'); line([...BUS_STATION, BUS_STATION[0]], .5, '#c9c1b2')
  fill(box(168.8, 60.2, 208, 90), '#7a7b7e'); fill([[214.4, 98.2], [221.9, 98.2], [223, 125.4], [215.4, 125.4]], '#7a7b7e')
  // worn wheel tracks and patches, then the paint
  for (const x of [118.6, 120.6, 123, 125]) line([[x, 172], [x + .3, 640]], .55, 'rgba(255,255,255,.045)'); for (const z of [157.6, 159.6, 162, 164]) line([[126, z], [362, z]], .55, 'rgba(255,255,255,.045)')
  for (let i = 0; i < 60; i++) { const x = 118 + r() * 8, z = 172 + r() * 300; fill(box(x, z, x + .6 + r() * 1.6, z + 1 + r() * 5), 'rgba(40,40,44,.10)') }
  for (const z of [193.4, 243.6, 330]) fill(box(117, z, 126.6, z + 1.1), 'rgba(48,48,52,.5)')
  for (let x = ZEBRA.x0 + .2; x < ZEBRA.x1 - .4; x += 1) fill(box(x, ZEBRA.z0, x + .52, ZEBRA.z1), '#eceae2')
  for (let x = 171; x < 206; x += 2.6) line([[x, 61], [x, 66]], .12, '#e9e7df'); for (let x = 173.6; x < 208; x += 2.6) line([[x, 73], [x, 78]], .12, '#e9e7df'); line([[173.6, 73], [207.4, 73]], .05, '#e9e7df'); for (let z = 98.6; z < 125.6; z += 2.6) line([[217.2 + (z - 98) * .035, z], [221.8 + (z - 98) * .035, z]], .12, '#e9e7df')
  line(RING, .14, paint, [2.4, 3]); line([[362, 161], [142, 161], [133, 162.4], [126.6, 166.2], [122.9, 172], [121.9, 180], [121.8, 234]], .15, paint, [2.6, 3.2]); line([[121.8, 246], [122, 640]], .15, paint, [2.6, 3.2]); line([[137, 193.4], [128.8, 193.4]], .14, paint); line([[138, 178], [128.6, 180]], .14, 'rgba(230,226,212,.6)')
  for (let x = 54; x < 100; x += 11) line([[x, 236], [x + 1.6, 392]], .16, 'rgba(233,231,223,.6)', [7, 5])
  c.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 26000 * many; i++) { c.fillStyle = r() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)'; c.fillRect(r() * W, r() * H, 2, 2) }
  c.setTransform(k, 0, 0, k, -o.x * k, -o.z * k)
  return { e, c, fill, box }
}

export function buildSite(m: Materials, fine: boolean) {
  const root = new THREE.Group(), M = new Mesher(), r = dice(23)
  // ---- painted ground with the building cut out
  const lots: Lot[] = [{ x: X0, z: Z0, w: LOT, d: 320, px: fine ? 14 : 7, fade: 'wn' }, { x: X0, z: Z0 + 320, w: 402.5, d: 392.5, px: fine ? 7 : 4, fade: 'wse' }, { x: X0 + LOT, z: Z0, w: 112.5, d: 320, px: fine ? 7 : 4, fade: 'ne' }]
  const painted = lots.map((l, i) => ground(l, 11 + i)), g = painted[0]; g.c.globalCompositeOperation = 'destination-out'
  for (const p of [...FLOORS, GARDEN, COURT, [[146, 105.5], [161.5, 109], [169, 109], [188, 106.8], [190.2, 118], [188.2, 128.2], [181, 136.2], [172, 138.6], [147, 138.6], [147, 124]] as P2[], OLD_LIBRARY.p, OLD_LIBRARY.yard]) g.fill(p, '#000')
  const near = lots.map((l, n) => {
    const map = new THREE.CanvasTexture(painted[n].e); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const I = Math.round(l.w / 2.5), J = Math.round(l.d / 2.5), pos: number[] = [], uv: number[] = [], idx: number[] = []
    for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) { const x = l.x + l.w * i / I, z = l.z + l.d * j / J; pos.push(x - ORIGIN[0], terrainY(x, z), z - ORIGIN[1]); uv.push(i / I * l.w / LOT, 1 - j / J * l.d / LOT); if (i < I && j < J) { const a = j * (I + 1) + i; idx.push(a, a + I + 1, a + 1, a + 1, a + I + 1, a + I + 2) } }
    map.repeat.set(LOT / l.w, LOT / l.d); map.offset.set(0, 1 - LOT / l.d); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx); b.computeVertexNormals()
    const o = new THREE.Mesh(b, detailed(new THREE.MeshStandardMaterial({ map, alphaTest: n ? 0 : .5, roughness: .97 }), Math.round(110 * l.w / LOT))); o.receiveShadow = true; root.add(o); return o
  })
  // plain and hills up to the horizon: a net around the painted ground
  const E = { x0: X0 + 3, x1: X0 + 399, z0: Z0 + 3, z1: Z0 + 709 }, away = Array.from({ length: 17 }, (_, i) => 26 * i + 1700 * Math.pow(i / 16, 2.8)), net = (a: number, b: number, n: number) => [...away.slice(1).reverse().map(v => a - v), ...Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), ...away.slice(1).map(v => b + v)]
  const xs = net(E.x0, E.x1, 14), zs = net(E.z0, E.z1, 24), fp: number[] = [], fc: number[] = [], fi: number[] = [], C = new THREE.Color(), F = xs.length
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const d = Math.max(E.x0 - x, x - E.x1, E.z0 - z, z - E.z1, 0), hill = smooth(300, 1200, d) * (24 + 16 * Math.sin(x * .0041 + 1) + 13 * Math.cos(z * .0053)); fp.push(x - ORIGIN[0], Math.max(-9, terrainY(x, z) - .25) + hill, z - ORIGIN[1]); C.set('#a89b76').multiplyScalar(d < 60 ? 1 : .82 + .3 * r()); fc.push(C.r, C.g, C.b)
    if (i + 1 < F && j + 1 < zs.length && !(x >= E.x0 && xs[i + 1] <= E.x1 && z >= E.z0 && zs[j + 1] <= E.z1)) { const a = j * F + i; fi.push(a, a + F, a + 1, a + 1, a + F, a + F + 1) }
  }))
  const far = new THREE.BufferGeometry(); far.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); far.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); far.setIndex(fi); far.computeVertexNormals(); root.add(new THREE.Mesh(far, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })))

  // ---- garden: pale bricks with rows of grey stepped diamonds, beds of bare earth
  const S = fine ? 4096 : 2048, W = 118, e = document.createElement('canvas'); e.width = e.height = S; const c = e.getContext('2d')!, k = S / W, gx = 44, gz = 2; c.setTransform(k, 0, 0, k, -gx * k, -gz * k)
  const poly = (p: P2[]) => { c.beginPath(); p.forEach(q => c.lineTo(...q)); c.closePath() }
  c.fillStyle = '#ddd0b4'; c.fillRect(gx, gz, W, W); for (let i = 0; i < 2600; i++) { c.fillStyle = ['rgba(196,160,96,.10)', 'rgba(255,250,235,.16)', 'rgba(120,110,95,.08)'][i % 3]; c.beginPath(); c.arc(gx + r() * W, gz + r() * W, .2 + r() * 1.3, 0, 7); c.fill() }
  const stepped = (x: number, z: number, R: number, a: number) => { c.save(); c.translate(x, z); c.rotate(a); const n = 5; for (let i = 0; i < n; i++) { const w = R * (1 - i / n), h = R * (i + 1) / n * .62; c.fillRect(-w, -h, 2 * w, 2 * h) } c.restore() }
  for (const [a, b, w] of BANDS) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 2.05), t = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let i = 0; i <= n; i++) { c.fillStyle = ['#8f9196', '#9a9a9c', '#878a90'][i % 3]; stepped(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, w * .86, t) } }
  c.strokeStyle = 'rgba(112,96,70,.20)'; c.lineWidth = .02; c.beginPath(); for (let i = 0; i < W * 4; i++) { c.moveTo(gx + i / 4, gz); c.lineTo(gx + i / 4, gz + W); c.moveTo(gx, gz + i / 4); c.lineTo(gx + W, gz + i / 4) } c.stroke()
  for (const b of BASINS) { c.strokeStyle = 'rgba(120,112,100,.5)'; c.lineWidth = .12; c.beginPath(); c.arc(b.x, b.z, b.r + 1.35, 0, 7); c.stroke() }
  for (const b of BEDS) { poly(b); c.fillStyle = '#a5855b'; c.fill(); c.save(); c.clip(); for (let i = 0; i < 5200; i++) { c.fillStyle = ['rgba(74,52,30,.20)', 'rgba(214,188,140,.18)', 'rgba(92,108,48,.16)', 'rgba(60,40,24,.14)'][i % 4]; c.beginPath(); c.arc(b[0][0] - 45 + r() * 95, b[0][1] - 40 + r() * 80, .06 + r() * .42, 0, 7); c.fill() } for (const [x, z, s] of [...PALMS, ...THUJAS]) { const g = c.createRadialGradient(x, z, .1, x, z, 1.1 * s); g.addColorStop(0, 'rgba(48,32,20,.75)'); g.addColorStop(1, 'rgba(48,32,20,0)'); c.fillStyle = g; c.fillRect(x - 2, z - 2, 4, 4) } c.restore(); poly(b); c.strokeStyle = '#d9cfba'; c.lineWidth = .26; c.stroke() }
  for (const [x, z, s] of CORNER_TREES) { c.fillStyle = '#6e5538'; c.beginPath(); c.arc(x, z, 1.15 * s, 0, 7); c.fill() }
  const gm = new THREE.CanvasTexture(e); gm.colorSpace = THREE.SRGBColorSpace; gm.anisotropy = 12; gm.repeat.set(1 / W, -1 / W); gm.offset.set(-gx / W, 1 + gz / W); gm.wrapS = gm.wrapT = THREE.RepeatWrapping
  const holes = BASINS.map(b => Array.from({ length: 48 }, (_, i): P2 => [b.x + (b.r - .3) * Math.cos(i / 24 * Math.PI), b.z + (b.r - .3) * Math.sin(i / 24 * Math.PI)]))
  M.slab(detailed(new THREE.MeshStandardMaterial({ map: gm, roughness: .88 }), 46), GARDEN, -.01, holes)
  // basins: rim of granite chips, turquoise mosaic inside, still water
  for (const b of BASINS) {
    const ring = (R: number): P2[] => Array.from({ length: 48 }, (_, i) => [b.x + R * Math.cos(i / 24 * Math.PI), b.z + R * Math.sin(i / 24 * Math.PI)]), o = ring(b.r + .22), q = ring(b.r - .18)
    o.forEach((a, i) => { const n = o[(i + 1) % 48], p = q[i], s = q[(i + 1) % 48], mid = b.r * i * Math.PI / 24; M.quad(m.pebble, [n[0], -.05, n[1]], [a[0], -.05, a[1]], [a[0], .74, a[1]], [n[0], .74, n[1]], [mid + .65, 0, mid, 0, mid, .8, mid + .65, .8]); M.quad(m.pebble, [a[0], .74, a[1]], [p[0], .74, p[1]], [s[0], .74, s[1]], [n[0], .74, n[1]]); M.quad(m.pool, [p[0], -.3, p[1]], [s[0], -.3, s[1]], [s[0], .74, s[1]], [p[0], .74, p[1]], [mid, 0, mid + .65, 0, mid + .65, 1, mid, 1]) })
    M.slab(m.pool, q, -.3); M.slab(m.clearWater, q, .46);
  }
  // wide shallow steps between the eastern basin and the hall
  for (const [i, t] of TREADS.entries()) { const [a, b, c, d] = t.p, q = (p: P2, y: number): P3 => [p[0], y, p[1]], under = i ? TREADS[i - 1].y0 : -.01, far = i === TREADS.length - 1; if (!far) M.quad(m.sill, q(a, under), q(d, under), q(d, t.y0), q(a, t.y0)); M.quad(far ? m.pale : m.sill, q(d, t.y0), q(c, t.y1), q(b, t.y1), q(a, t.y0), [...d, ...c, ...b, ...a]); M.quad(m.stone, q(a, -.02), q(a, t.y0), q(b, t.y1), q(b, -.02)); M.quad(m.stone, q(d, -.02), q(c, -.02), q(c, t.y1), q(d, t.y0)); if (!far) { const k = .09, e = (p: P2, r: P2): P2 => [p[0] + (r[0] - p[0]) * k / .42, p[1] + (r[1] - p[1]) * k / .42]; M.quad(m.nosing, q(d, t.y0 + .004), q(e(d, c), t.y0 + .004), q(e(a, b), t.y0 + .004), q(a, t.y0 + .004)) } }
  // ---- paths of pale paving with a kerb, laid over the ground
  const walks: [P2, P2, number][] = []
  const drape = (l: P2[], w: number, up = .09) => { l.slice(1).forEach((b, i) => walks.push([l[i], b, w / 2 + .45])); const fine: P2[] = l.flatMap((a, i): P2[] => { const b = l[i + 1]; if (!b) return [a]; const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6)); return Array.from({ length: n }, (_, k): P2 => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) }), rows = [-w / 2 - .14, -w / 2, w / 2, w / 2 + .14].map(d => beside(fine, d)), y = fine.map((_, i) => Math.max(...rows.map(r => terrainY(...r[i]))) + up); let s = 0
    for (let i = 0; i + 1 < fine.length; i++) { const L = Math.hypot(fine[i + 1][0] - fine[i][0], fine[i + 1][1] - fine[i][1]), q = (r: number, k: number, h = 0): P3 => [rows[r][i + k][0], y[i + k] + h, rows[r][i + k][1]], low = -.5
      M.quad(m.pale, q(2, 0), q(2, 1), q(1, 1), q(1, 0), [s, w, s + L, w, s + L, 0, s, 0]); for (const r of [0, 2]) M.quad(m.curb, q(r + 1, 0, .035), q(r + 1, 1, .035), q(r, 1, .035), q(r, 0, .035)); M.quad(m.curb, q(3, 0, low), q(3, 1, low), q(3, 1, .035), q(3, 0, .035)); M.quad(m.curb, q(0, 1, low), q(0, 0, low), q(0, 0, .035), q(0, 1, .035)); s += L } }
  drape([[7.4, 95.1], [25.2, 95.1], [26.8, 96.6], [26.8, 115.9], [36.6, 116.3], [36.6, 123.4], [55, 123.6], [62, 126.3], [120.2, 126.4]], 1.9)                 // round the recess of blocks D and E, along block F, to the square of the entrance
  drape([[199, 91.9], [197, 88.6], [193, 87.7], [172.6, 87.4], [170.3, 85.4], [169.9, 82.6]], 2)                                     // from the steps beside the tower to the big gate
  drape([[168.35, 79.9], [207.4, 79.9]], 2.6); M.prism(m.pale, [[168.2, 78.2], [171, 78.2], [171, 83.4], [168.2, 83.4]], -.3, -.02)            // straight from the gate through the car park
  // terrace beside the tower with wide steps down to the road
  M.prism(m.pale, [[186, 91.8], [192.6, 91.8], [192.6, 108.8], [186, 108.8]], -2, -.06); for (let i = 0; i < 5; i++) { const x = 192.6 + i * 1.8, y = -.06 - (i + 1) * .16; M.prism(m.sill, [[x, 91.8], [x + 1.8, 91.8], [x + 1.8, 108.8], [x, 108.8]], -2.6, y); M.prism(m.nosing, [[x - .09, 91.79], [x, 91.79], [x, 108.81], [x - .09, 108.81]], y + .1, y + .164) }
  // red and white kerb exactly on the edge of the road
  { const edge: P2[] = [[207.52, 86], [208.2, 100], [208.78, 114], [210.35, 152]], red: Spot3[] = [], pale: Spot3[] = []; let i = 0; edge.slice(1).forEach((b, j) => { const a = edge[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 1.2); for (let k = 0; k < n; k++, i++) { const t = (k + .5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; (i % 2 ? red : pale).push({ at: [x, terrainY(x, z), z], turn: Math.atan2(-(b[1] - a[1]), b[0] - a[0]), size: [L / n / 1.2, 1, 1] }) } }); for (const [l, c] of [[red, '#b23a33'], [pale, '#efece4']] as [Spot3[], string][]) root.add(many(prop([{ box: [1.19, .34, .26], at: [0, -.02, 0], color: c }]), m.props, l, false)) }
  // low fence of cast-iron scrolls around the beds
  const fence: Spot3[] = []; for (const b of BEDS) b.forEach((a, i) => { const q = b[(i + 1) % b.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), n = Math.max(1, Math.round(L / 1.05)); for (let j = 0; j < n; j++) { const t = (j + .5) / n; fence.push({ at: [a[0] + (q[0] - a[0]) * t, 0, a[1] + (q[1] - a[1]) * t], turn: Math.atan2(-(q[1] - a[1]), q[0] - a[0]), size: [L / n, 1, 1] }) } })
  const ink = '#1a1b1d'; root.add(many(prop([{ box: [1, .03, .03], at: [0, .07, 0], color: ink }, { box: [1, .03, .03], at: [0, .33, 0], color: ink }, { box: [.03, .4, .03], at: [-.485, .2, 0], color: ink }, ...[-.3, 0, .3].map((x, i) => ({ ring: [.1, .014, 9] as [number, number, number], at: [x, .2, 0] as P3, color: i % 2 ? '#2b2d30' : ink })), ...[-.15, .15].map(x => ({ box: [.02, .27, .02] as P3, at: [x, .2, 0] as P3, rot: [0, 0, x * 3] as P3, color: ink }))]), m.props, fence, false))

  // ---- planting
  const palms: Spot3[] = [], bush: Spot3[] = [], small: Spot3[] = [], pine: Spot3[] = [], tree: Spot3[] = [], hedge: Spot3[] = [], red: Spot3[] = [], free = (l: Spot3[], x: number, z: number, d: number) => l.every(p => Math.hypot(p.at[0] - x, p.at[2] - z) > d)
  const plant = (l: Spot3[], x: number, y: number, z: number, s: number) => l.push({ at: [x, y, z], turn: r() * 6.3, size: s })
  for (const [x, z, s] of PALMS) plant(palms, x, 0, z, s); for (const [x, z, s] of THUJAS) plant(bush, x, 0, z, s); for (const [x, z, s] of CORNER_TREES) plant(tree, x, 0, z, s); for (const [x, z] of YARD_TREES) plant(tree, x, .02, z, 1); for (const [x, z] of OLD_LIBRARY.trees) plant(tree, x, -4, z, .95 + r() * .3)
  for (const [x0, z0, x1, z1, n] of [[77, 65.6, 107, 71.4, 58], [108.5, 54.4, 142, 58.8, 46], [54, 40, 62, 60, 8], [112, 68, 124, 84, 7], [62, 32, 82, 40, 8]]) for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (BEDS.some(b => inside([x, z], b)) && free(palms, x, z, .8) && free(bush, x, z, 1) && free(small, x, z, .9)) plant(small, x, 0, z, .45 + r() * .45) }
  for (const [x, z] of [[105, 64.9], [106.3, 65.4], [104.4, 65.9]]) plant(red, x, 0, z, 1)
  for (const [x, z] of [[154.1, 129.4], [161.9, 129.4], [169, 134.4], [177.4, 131]]) for (const s of [-.24, .02, .26]) plant(small, x + s, SQUARE + .42, z, .85 + r() * .25)
  // curb of cream rings between the square and the trees, with the hedge behind it
  const curb: Spot3[] = []; for (let z = 128.7; z < 137.9; z += .46) { curb.push({ at: [147.75, SQUARE + .2, z] }); hedge.push({ at: [146.2, SQUARE - .05, z], turn: r() * 6, size: .8 + r() * .25 }) } root.add(many(prop([{ ring: [.16, .065, 12], at: [0, 0, 0], rot: [0, Math.PI / 2, 0], color: '#e2cda4' }]), m.props, curb))
  const out = (l: Spot3[], x: number, z: number, s: number) => plant(l, x, terrainY(x, z) - .05, z, s)
  for (const [x, z] of [[23.6, 102.9], [23.8, 107], [23.4, 111.2], [19.2, 102.4], [19.6, 107.4], [19.4, 112.1]]) out(tree, x, z, .92 + r() * .25)                  // six trees in the recess of blocks D and E
  for (let x = 90; x < 128; x += 4) out(tree, x + r() * 2, -5 - r() * 2, .8 + r() * .4)
  for (let i = 0; i < 26; i++) { const a = -1.45 + i / 25 * 1.75; out(i % 3 ? pine : tree, 180 + 29 * Math.cos(a) + r() * 3, 40 + 32 * Math.sin(a) + r() * 3, .8 + r() * .5) }
  for (let i = 0; i < 20; i++) { const a = 1.75 + i / 19 * 1.3; out(tree, 24 + 25 * Math.cos(a) + r() * 3, 96 + 25 * Math.sin(a) + r() * 3, .7 + r() * .4) }
  for (let x = 64; x < 145; x += 4.4) { out(tree, x, 129.5 + r() * 3, .75 + r() * .45); if (x > 82) out(tree, x + 2, 133.4 + r() * 2.6, .6 + r() * .4) } for (let z = 92; z < 124; z += 4.6) { out(tree, 66 + r() * 2, z, .7 + r() * .4); out(bush, 74 + r() * 3, z, .8 + r() * .5) }
  for (let x = 222; x < 249; x += 7) for (let z = 56; z < 150; z += 7) if (r() > .12) out(tree, x + r() * 1.4, z + r() * 1.4, .35 + r() * .25)
  for (let i = 0; i < 150; i++) { const x = -30 + r() * 270, z = -54 + r() * 58, a = Math.hypot(x - 105, z - 85); if (z < -2 - (x < 88 ? -14 : 0) && a > 70 && !(z < -20 + 0 && z > -42) && !(x < 90 && z < 26 - x * .5 && z > -4 - x * .42)) out(r() > .4 ? bush : tree, x, z, .5 + r() * .5) }
  for (let z = 6; z < 36; z += 2.6) { out(bush, 132 + r(), z, .8 + r() * .5); if (r() > .3) out(bush, 146 + r() * .8, z, .8 + r() * .5) } for (let x = 134; x < 146; x += 1.9) out(hedge, x, 35.6, 1)          // yard between blocks A and B
  for (let i = 0; i < 4; i++) M.prism(m.marble, i ? [[54.2 + i * 1.25, 86.2], [55.45 + i * 1.25, 86.2], [55.45 + i * 1.25, 121], [54.2 + i * 1.25, 121]] : [[54.05, 86.2], [55.45, 86.2], [55.45, 121], [53.1, 121]], -.3, .46 - i * .15)                                                 // long steps along block E
  // hedges on the slope to the road, on both sides of the stairs
  for (let i = 0; i < 6; i++) for (let x = 129; x < 146.5; x += 1.25) { const z = 136.6 + i * 2.4, y = SQUARE + (STREET - SQUARE) * (i + 1) / 6.2 + .4; if (r() > .06) hedge.push({ at: [x, y, z], turn: r() * 6, size: .9 + r() * .25 }) }
  for (let i = 0; i < 9; i++) for (let x = 169 + i * .5; x < 199; x += 1.5) { const z = 140.2 + i * 1.5; if (i % 3 < 1 || r() > .82) hedge.push({ at: [x, terrainY(x, z), z], turn: r() * 6, size: .9 + r() * .3 }) }
  for (let z = 110; z < 140; z += 1.3) for (const x of [191.5, 198.5]) hedge.push({ at: [x, terrainY(x, z), z], turn: r() * 6, size: .85 + r() * .3 })
  // south of the main road: rows along the pavement and on the islands, dark trees in the courtyards, the hedge behind the field
  for (let z = 173; z < 438; z += 5.6) if (Math.abs(z - 238.5) > 3.4) out(tree, 115.5 + (z - 173) * .004, z, .34 + r() * .14); for (const [x, z, s] of [[126.5, 215, .42], [126.8, 200.7, .36], [126.9, 193, .4], [126.5, 184.2, .4], [146, 166.3, .3], [150.9, 166.4, .3], [157, 166.6, .26], [167, 167, .32]]) out(tree, x, z, s)
  for (const [x, z, s] of [[150, 226, 1.1], [155, 221, 1.2], [160, 216.4, 1], [165, 211, 1.2], [171, 205, 1.1], [177, 199.6, 1.2], [183, 194, 1.3], [189, 190, 1.2], [196, 189, 1.3], [203, 188, 1.1], [209, 194, 1.2], [209.6, 202, 1.2], [203, 209, 1.2], [194, 212, 1], [186, 219, 1.1], [178, 227, 1.2], [172, 236, 1.2], [168.6, 245, 1.1], [168, 251, 1], [159, 250.6, 1.2], [150, 251, 1.2], [147, 243, 1], [146.6, 234, 1], [149, 203.6, .62]]) { out(tree, x, z, s === .62 ? s : s * 1.35); if (s > 1.1) out(tree, x + 2.6 - r() * 2, z + 1 + r() * 3, s) }
  for (const y of [...YARDS.slice(1), ...AGRONOMY_YARDS]) { const xs = y.map(q => q[0]), zs = y.map(q => q[1]); for (let i = 0; i < 34; i++) { const x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs)); if (inside([x, z], y) && y.every((a, j) => { const b = y[(j + 1) % y.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / L > 2.4 })) out(tree, x, z, .8 + r() * .5) } }
  for (let x = 44; x < 104; x += 3.6) out(tree, x, 209.8 + r() * .8, .72 + r() * .3); for (let z = 214; z < 400; z += 5.5) out(bush, 108.3, z, .5 + r() * .3); for (const p of GRASSLAND) for (let i = 0; i < 9; i++) { const q = p[i % p.length], c = p.reduce((s, v): P2 => [s[0] + v[0] / p.length, s[1] + v[1] / p.length], [0, 0] as P2), t = .25 + r() * .6; out(tree, c[0] + (q[0] - c[0]) * t, c[1] + (q[1] - c[1]) * t, .7 + r() * .4) }
  const fr = frond(), trunk = prop([{ cyl: [.26, .42, 2.3, 8], at: [0, 1.15, 0], color: '#6e553c' }, { ball: [.55, 1], at: [0, 2.35, 0], color: '#5a4630' }, ...[.4, .9, 1.4, 1.9].map(y => ({ cyl: [.42 - y * .05, .36 - y * .05, .16, 7] as [number, number, number, number], at: [0, y, 0] as P3, color: '#83684a' }))])
  root.add(many(trunk, m.props, palms), many(fr.geometry, fr.material, palms))
  const G = m, stem = (h: number, w: number, core: [number, number, number, number][], color: string) => prop([{ cyl: [w * .6, w, h, 7], at: [0, h / 2, 0], color: '#5a4836' }, ...core.map(([x, y, z, s]): Piece => ({ ball: [s, 1], at: [x, y, z], color }))])
  const put = (spots: Spot3[], wood: THREE.BufferGeometry, mat: THREE.Material, leaves: THREE.BufferGeometry, shadow = true) => root.add(many(wood, m.props, spots, shadow), many(leaves, mat, spots, shadow))
  // thujas, small shrubs with some flowers, the red shrubs, pines, broad trees, hedges
  put(bush, stem(.6, .12, [[0, .85, 0, .5], [0, 1.4, 0, .52], [0, 1.95, 0, .36]], '#2f4a22'), G.needle, crown([[0, .8, 0, .72, .6, '#587f38'], [0, 1.35, 0, .74, .62, '#638d3f'], [0, 1.95, 0, .54, .55, '#6d9945'], [0, 2.4, 0, .26, .42, '#78a64c']], 40, .3))
  put(small, stem(.2, .05, [[0, .3, 0, .2]], '#2f4422'), G.leaf, crown([[0, .34, 0, .34, .28, '#4f7232'], [.18, .5, .1, .22, .2, '#5d8138'], [.16, .62, .1, .12, .1, '#c04a40']], 16, .2, 6))
  put(red, stem(.3, .06, [[0, .5, 0, .38]], '#5c1f1a'), G.leaf, crown([[0, .5, 0, .62, .46, '#a8322c'], [.3, .82, .1, .42, .34, '#c0403a'], [-.25, .7, -.2, .3, .3, '#8f3a2a']], 34, .22, 7))
  put(pine, stem(3.6, .17, [[0, 1.8, 0, .7], [0, 3, 0, .55], [0, 4.2, 0, .35]], '#20351d'), G.needle, crown([[0, 1.5, 0, 1.35, .5, '#365a30'], [0, 2.4, 0, 1.12, .6, '#3a6134'], [0, 3.4, 0, .85, .7, '#3f6838'], [0, 4.4, 0, .55, .7, '#46703c'], [0, 5.3, 0, .24, .6, '#4c7841']], 44, .42, 8))
  put(tree, stem(3.2, .17, [[0, 3.4, 0, .95], [.9, 2.9, .3, .6], [-.8, 3, .5, .65], [.1, 2.9, -.9, .6]], '#2c3c20'), G.leaf, crown([[0, 3.5, 0, 1.45, 1.25, '#566f3a'], [1, 2.95, .3, 1.02, .85, '#617a42'], [-.95, 3, .5, 1.08, .9, '#4f6836'], [.1, 2.9, -1, 1.04, .86, '#5a733d'], [.3, 4.35, .2, .95, .8, '#6b8649']], 46, .46))
  put(hedge, stem(.3, .06, [[0, .3, 0, .66]], '#2f4022'), G.leaf, crown([[0, .32, 0, .84, .62, '#58743a'], [.35, .55, .2, .5, .4, '#668345']], 34, .32, 9), false)
  // dry grass on the open ground and in the beds
  const small2 = document.createElement('canvas'), Q = 580; small2.width = small2.height = Q; const sc = small2.getContext('2d', { willReadFrequently: true })!; sc.drawImage(g.e, 0, 0, Q, Q); const px = sc.getImageData(0, 0, Q, Q).data, tufts: Spot3[] = []
  for (let i = 0; i < (fine ? 30000 : 12000); i++) { const u = r(), v = r(), k = 4 * (Math.floor(v * Q) * Q + Math.floor(u * Q)), [R, Gn, B, A] = [px[k], px[k + 1], px[k + 2], px[k + 3]]; if (A < 250 || R - B < 34 || R - Gn > 26 || R > 192) continue; const x = X0 + u * LOT, z = Z0 + v * 320, patch = Math.sin(x * .13 + 2) * Math.cos(z * .11) + Math.sin(x * .041 - z * .057); if ((x > 143 && x < 207.5 && z > 60 && z < 113.5) || (x < 190 && x > 143 && z < 140 && z > 60) || z > 150 && paved(x, z) || walks.some(([a, b, h]) => { const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz))); return Math.hypot(x - a[0] - t * ux, z - a[1] - t * uz) < h }) || patch + r() * 1.6 < .5 || r() * .16 > Math.min(u, v)) continue; tufts.push({ at: [x, terrainY(x, z) - .02, z], turn: r() * 6.3, size: [.55 + r() * .6, .2 + r() * r() * .5, .55 + r() * .6] }) }
  for (let i = 0; i < 1500; i++) { const b = BEDS[i % BEDS.length], xs = b.map(q => q[0]), zs = b.map(q => q[1]), x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs)); if (inside([x, z], b) && b.every((q, j) => { const w = b[(j + 1) % b.length], L = Math.hypot(w[0] - q[0], w[1] - q[1]); return Math.abs((x - q[0]) * (w[1] - q[1]) - (z - q[1]) * (w[0] - q[0])) / L > .4 })) tufts.push({ at: [x, -.02, z], turn: r() * 6.3, size: [.3 + r() * .4, .12 + r() * .18, .3 + r() * .4] }) }
  root.add(many(tussock(), G.blade, tufts, false))

  // ---- benches, lamps, cars, bollards
  const benches: Spot3[] = BENCHES.map(([x, z, t]) => ({ at: [x, 0, z], turn: t }))
  root.add(many(prop([...[0, 1, 2, 3].map(i => ({ box: [1.62, .022, .085] as P3, at: [0, .455, -.15 + i * .105] as P3, color: '#2b2d30' })), { box: [1.7, .035, .035], at: [0, .9, -.27], color: ink }, { box: [1.62, .025, .025], at: [0, .53, -.22], color: ink }, ...[-.66, -.4, -.13, .13, .4, .66].map(x => ({ ring: [.13, .013, 12] as [number, number, number], at: [x, .7, -.245] as P3, rot: [-.14, 0, 0] as P3, color: ink })), ...[-.82, .82].flatMap(x => [{ box: [.04, .5, .04], at: [x, .25, -.2], color: ink }, { box: [.04, .62, .04], at: [x, .31, .2], color: ink }, { box: [.04, .5, .035], at: [x, .7, -.245], rot: [-.14, 0, 0], color: ink }, { box: [.05, .035, .46], at: [x, .64, -.02], color: ink }, { ring: [.09, .013, 9], at: [x, .5, 0], rot: [0, Math.PI / 2, 0], color: ink }] as Piece[])]), m.props, benches))
  const lamps: Spot3[] = LAMPS.map(([x, z]) => ({ at: [x, inside([x, z], GARDEN) ? 0 : SQUARE, z] as P3 }))
  root.add(many(prop([{ cyl: [.05, .09, 3.3, 8], at: [0, 1.65, 0], color: '#1c1e20' }, { box: [1.1, .05, .05], at: [0, 2.95, 0], color: '#1c1e20' }, { cyl: [.16, .2, .3, 8], at: [0, .15, 0], color: '#1c1e20' }]), m.props, lamps), many(prop([[0, 3.55], [.55, 3.2], [-.55, 3.2]].map(([x, y]) => ({ ball: [.23, 2] as [number, number], at: [x, y, 0] as P3, color: '#ffffff' }))), m.globe, lamps, false))
  const poles: Spot3[] = [[206.9, 70.6], [207.2, 98], [208, 126], [137.9, 166.2], [173.6, 154.8], [196, 154.6], [20, 128], [-7, 70], [60, 129]].map(([x, z], i) => ({ at: [x, terrainY(x, z), z] as P3, turn: i < 3 ? Math.PI / 2 : 0 })); root.add(many(prop([{ cyl: [.06, .1, 7.4, 7], at: [0, 3.7, 0], color: '#6f7478' }, { box: [2.6, .06, .08], at: [0, 7.35, 0], rot: [0, 0, 0], color: '#6f7478' }, { box: [.7, .09, .2], at: [1.2, 7.42, 0], color: '#23272a' }, { box: [.7, .09, .2], at: [-1.2, 7.42, 0], color: '#23272a' }]), m.props, poles))
  const cars: Spot3[] = [], car = (x: number, z: number, t: number) => cars.push({ at: [x, terrainY(x, z) + .02, z], turn: t }); for (let x = 172.3; x < 205; x += 2.6) { if (r() > .25) car(x, 63.6, Math.PI / 2); } for (const x of [177.5, 190.5, 195.7, 200.9, 206.1]) car(x, 75.6, Math.PI / 2); for (let z = 99.9, i = 0; z < 125; z += 2.6, i++) if (![3, 7].includes(i)) car(219.4 + (z - 98) * .035, z, Math.PI); for (const [x, z, t] of [[160.4, 169.8, 0], [162.1, 163.4, 0], [153, 163.3, 0], [139.6, 157, 0], [146.2, 157, 0], [171, 157, 0], [186.7, 160, Math.PI], [202.9, 165, 0], [218.7, 165, 0], [122.4, 152.4, 1.62], [125.6, 152.4, 1.62], [135.8, 190.4, Math.PI / 2], [134.2, 213.6, .85]] as [number, number, number][]) car(x, z, t)
  root.add(...vehicles(m, cars, r)); root.add(many(prop([{ cyl: [.085, .1, .42, 10], at: [0, .21, 0], color: '#55585b' }, { cyl: [.08, .08, .2, 10], at: [0, .52, 0], color: '#c9c7be' }, { cyl: [.1, .1, .05, 10], at: [0, .64, 0], color: '#2a2c2f' }, { ball: [.095, 1], at: [0, .66, 0], color: '#2a2c2f' }]), m.props, BOLLARDS.map(([x, z]) => ({ at: [x, 0, z] as P3 }))))
  // ---- the campus south of the main road, with the way to the agronomy building
  const solid = buildSouth(root, M, m)
  M.build(root); root.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false })
  return { root, near: near[0], solid }
}
export type Site = ReturnType<typeof buildSite>

/** Crown of a date palm: bent leaves with a feathered texture. */
function frond() {
  const e = document.createElement('canvas'); e.width = 256; e.height = 1024; const c = e.getContext('2d')!, d = dice(9); c.lineCap = 'round'
  for (let i = 0; i < 116; i++) { const y = 1004 - i * 8.3, w = 118 * Math.sin(Math.min(1, (i + 10) / 40) * 1.5) * (i > 82 ? 1 - (i - 82) / 46 : 1); for (const s of [-1, 1]) { const g = Math.floor(d() * 5), W = w * (.86 + d() * .16), up = 52 + d() * 26; c.strokeStyle = ['#3d6231', '#4c7539', '#335428', '#5a8542', '#6f8a4a'][g]; c.lineWidth = 6.5; c.beginPath(); c.moveTo(128, y); c.quadraticCurveTo(128 + s * W * .55, y - 18, 128 + s * W, y - up); c.stroke() } }
  c.strokeStyle = '#94925a'; c.lineWidth = 8; c.beginPath(); c.moveTo(128, 1024); c.lineTo(128, 30); c.stroke()
  const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  const p: number[] = [], uv: number[] = [], n: number[] = [], ix: number[] = [], r = dice(3)
  for (let f = 0; f < 26; f++) {
    const a = f * 2.4, up = f < 9 ? 1.15 - f * .03 : f < 18 ? .72 - (f - 9) * .035 : .18 - (f - 18) * .06, L = 2.5 + r() * .5, w = .42, q = 5; let x = .12, y = 2.5, th = up; const ca = Math.cos(a), sa = Math.sin(a), k = p.length / 3
    for (let s = 0; s <= q; s++) { const v = s / q, W = w * (s ? 1 : .5); for (const o of [-1, 1]) { p.push(ca * x - sa * o * W, y - .06 * Math.abs(o), sa * x + ca * o * W); uv.push(o < 0 ? 0 : 1, v); n.push(ca * -Math.sin(th) * .5, .85, sa * -Math.sin(th) * .5) } x += Math.cos(th) * L / q; y += Math.sin(th) * L / q; th -= .34 + (f < 9 ? .06 : 0); if (s < q) ix.push(k + 2 * s, k + 2 * s + 1, k + 2 * s + 2, k + 2 * s + 1, k + 2 * s + 3, k + 2 * s + 2) }
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(ix)
  return { geometry: b, material: thin(new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .8 })) }
}
