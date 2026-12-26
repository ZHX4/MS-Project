import * as THREE from 'three'
import { BASINS, BANDS, BEDS, BENCHES, BOLLARDS, CORNER_TREES, COURT, FLOORS, GARDEN, groundY, inside, LAMPS, ORIGIN, PALMS, SQUARE, STREET, THUJAS, type P2, type P3 } from './plan'
import type { Materials } from './materials'
import { dice, many, Mesher, prop, type Piece, type Spot3 } from './mesher'

/** Everything around the building.  The garden is traced on aerial photographs (see plan.ts); roads and planting outside follow them by eye. */
const LOT = 290, X0 = -40, Z0 = -60                                                 // square that carries the painted ground

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Height of the ground outside the building. */
export function terrainY(x: number, z: number) {
  if (z > 136.8 && z < 153 && x > 146 && x < 167) return Math.min(groundY(x, z) - .9, -1.7)
  let y = -.16 + (STREET + .02) * smooth(126, 150, z)
  if (x > 187) y = Math.min(y, -.16 + (STREET + .02) * smooth(88, 152, z) * smooth(187, 201, x))
  y -= 1.6 * smooth(-2, -14, x) + 1.1 * smooth(-4, -26, z)
  const far = Math.max(-26 - x, x - 236, -44 - z, z - 184, 0); if (far > 0) y += Math.sin(x * .021) * Math.cos(z * .017) * far * .035 + Math.max(0, far - 200) * .06
  return y
}

function ground(size: number) {
  const e = document.createElement('canvas'); e.width = e.height = size; const c = e.getContext('2d')!, r = dice(11), k = size / LOT
  c.fillStyle = '#a89b76'; c.fillRect(0, 0, size, size); const blot = (n: number, colors: string[], s: number) => { for (let i = 0; i < n; i++) { c.fillStyle = colors[Math.floor(r() * colors.length)]; c.beginPath(); c.ellipse(r() * size, r() * size, r() * s * k, r() * s * k * .6, r() * 3, 0, 7); c.fill() } }
  blot(900, ['rgba(146,116,70,.16)', 'rgba(200,184,146,.17)', 'rgba(104,116,62,.2)'], 9); blot(9000, ['rgba(96,84,44,.16)', 'rgba(222,200,150,.16)', 'rgba(104,112,56,.18)'], .7)
  for (const [x0, y0, x1, y1] of [[0, 0, 0, .09], [0, 1, 0, .91], [0, 0, .09, 0], [1, 0, .91, 0]]) { const g = c.createLinearGradient(x0 * size, y0 * size, x1 * size, y1 * size); g.addColorStop(0, '#a89b76'); g.addColorStop(1, 'rgba(168,155,118,0)'); c.fillStyle = g; c.fillRect(0, 0, size, size) }          // the edge has the colour of the plain
  c.setTransform(k, 0, 0, k, -X0 * k, -Z0 * k); c.lineCap = c.lineJoin = 'round'
  const line = (p: P2[], w: number, color: string, dash: number[] = []) => { c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash); c.beginPath(); p.forEach(q => c.lineTo(...q)); c.stroke(); c.setLineDash([]) }, fill = (p: P2[], color: string) => { c.fillStyle = color; c.beginPath(); p.forEach(q => c.lineTo(...q)); c.closePath(); c.fill() }
  const box = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
  const ring: P2[] = [[255, -37], [173, -36], [133, -35], [100, -31.7], [68.6, -25], [38.6, -13], [14.6, 8], [-1.4, 25], [-10.4, 46.5], [-12.6, 80], [-12.6, 108], [-10.5, 119], [-3, 126], [18.6, 132.7], [52.6, 136], [84.6, 144], [102.6, 151], [118, 160]], main: P2[] = [[112, 166], [160, 166.5], [260, 167]], east: P2[] = [[211.5, 58], [212.5, 100], [215, 160]], lane: P2[] = [[60.5, 88], [60.5, 134]]
  for (const [p, w] of [[ring, 8.8], [main, 24], [east, 11], [lane, 5]] as [P2[], number][]) line(p, w, '#d3c6b4')
  fill(box(200, 90, 207.5, 160), '#c9a79b'); fill(box(116, 151, 206, 155.5), '#cda99c'); fill(box(186, 91, 201, 113), '#ddd8cb')
  for (const [p, w] of [[ring, 7], [main, 21.5], [east, 8.6], [lane, 4]] as [P2[], number][]) line(p, w, '#74757a')
  fill(box(168.8, 60.2, 208, 90), '#7a7b7e'); fill(box(202, 114, 209, 141), '#7a7b7e')
  line([[132, 166], [167, 166]], 3.4, '#ded9ce'); line([[132, 166], [167, 166]], 2.8, '#b58a80')
  for (let x = 171; x < 206; x += 2.6) line([[x, 61], [x, 66]], .12, '#e9e7df'); for (let x = 171; x < 206; x += 2.6) line([[x, 84.5], [x, 89.5]], .12, '#e9e7df'); for (let z = 116; z < 141; z += 2.6) line([[202.4, z], [207, z]], .12, '#e9e7df')
  line(ring, .14, '#e6e2d4', [2.4, 3]); line([[176, 169], [255, 169]], .14, '#e6e2d4', [2.4, 3])
  // red and white kerbs
  for (const p of [[[118, 155.6], [147, 155.6]], [[167, 155.6], [206, 155.6]], [[207.6, 92], [207.6, 154]]] as P2[][]) { line(p, .34, '#f0ede6'); line(p, .34, '#b04a44', [1.2, 1.2]) }
  c.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 26000; i++) { c.fillStyle = r() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)'; c.fillRect(r() * size, r() * size, 2, 2) }
  c.setTransform(k, 0, 0, k, -X0 * k, -Z0 * k)
  return { e, c, fill, box }
}

export function buildSite(m: Materials, fine: boolean) {
  const root = new THREE.Group(), M = new Mesher(), r = dice(23)
  // ---- painted ground with the building cut out
  const g = ground(fine ? 4096 : 2048); g.c.globalCompositeOperation = 'destination-out'
  for (const p of [...FLOORS, GARDEN, COURT, [[146, 105.5], [161.5, 109], [169, 109], [188, 106.8], [190.2, 118], [188.2, 128.2], [181, 136.2], [172, 138.6], [147, 138.6], [147, 124]] as P2[]]) g.fill(p, '#000')
  const map = new THREE.CanvasTexture(g.e); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const N = 116, pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = X0 + LOT * i / N, z = Z0 + LOT * j / N; pos.push(x - ORIGIN[0], terrainY(x, z), z - ORIGIN[1]); uv.push(i / N, 1 - j / N); if (i < N && j < N) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2) } }
  const near = new THREE.BufferGeometry(); near.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); near.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); near.setIndex(idx); near.computeVertexNormals()
  const nearMesh = new THREE.Mesh(near, new THREE.MeshStandardMaterial({ map, alphaTest: .5, roughness: .97 })); nearMesh.receiveShadow = true; root.add(nearMesh)
  // plain and hills up to the horizon
  const F = 48, fp: number[] = [], fc: number[] = [], fi: number[] = [], C = new THREE.Color(), side = (t: number) => Math.sign(t) * Math.pow(Math.abs(t), 2.6) * 1500
  for (let j = 0; j <= F; j++) for (let i = 0; i <= F; i++) {
    let x = X0 + LOT / 2 + side(i / F * 2 - 1), z = Z0 + LOT / 2 + side(j / F * 2 - 1); const d = Math.hypot(x - 105, z - 85), hill = smooth(420, 1300, d) * (24 + 16 * Math.sin(x * .0041 + 1) + 13 * Math.cos(z * .0053)), inLot = x > X0 + 3 && x < X0 + LOT - 3 && z > Z0 + 3 && z < Z0 + LOT - 3
    fp.push(x - ORIGIN[0], (inLot ? -14 : Math.max(-9, terrainY(x, z) - .25)) + hill, z - ORIGIN[1]); C.set('#a89b76').multiplyScalar(d < 420 ? 1 : .82 + .3 * r()); fc.push(C.r, C.g, C.b); if (i < F && j < F) { const a = j * (F + 1) + i; fi.push(a, a + F + 1, a + 1, a + 1, a + F + 1, a + F + 2) }
  }
  const far = new THREE.BufferGeometry(); far.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); far.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); far.setIndex(fi); far.computeVertexNormals(); root.add(new THREE.Mesh(far, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })))

  // ---- garden: pale bricks with rows of grey stepped diamonds, beds of bare earth
  const S = fine ? 4096 : 2048, W = 118, e = document.createElement('canvas'); e.width = e.height = S; const c = e.getContext('2d')!, k = S / W, gx = 44, gz = 2; c.setTransform(k, 0, 0, k, -gx * k, -gz * k)
  const poly = (p: P2[]) => { c.beginPath(); p.forEach(q => c.lineTo(...q)); c.closePath() }
  c.fillStyle = '#ddd0b4'; c.fillRect(gx, gz, W, W); for (let i = 0; i < 2600; i++) { c.fillStyle = ['rgba(196,160,96,.10)', 'rgba(255,250,235,.16)', 'rgba(120,110,95,.08)'][i % 3]; c.beginPath(); c.arc(gx + r() * W, gz + r() * W, .2 + r() * 1.3, 0, 7); c.fill() }
  const stepped = (x: number, z: number, R: number, a: number) => { c.save(); c.translate(x, z); c.rotate(a); const n = 5; for (let i = 0; i < n; i++) { const w = R * (1 - i / n), h = R * (i + 1) / n * .62; c.fillRect(-w, -h, 2 * w, 2 * h) } c.restore() }
  for (const [a, b, w] of BANDS) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 2.05), t = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let i = 0; i <= n; i++) { c.fillStyle = ['#8f9196', '#9a9a9c', '#878a90'][i % 3]; stepped(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, w * .86, t) } }
  c.strokeStyle = 'rgba(112,96,70,.20)'; c.lineWidth = .02; c.beginPath(); for (let i = 0; i < W * 4; i++) { c.moveTo(gx + i / 4, gz); c.lineTo(gx + i / 4, gz + W); c.moveTo(gx, gz + i / 4); c.lineTo(gx + W, gz + i / 4) } c.stroke()
  for (const b of BASINS) { c.strokeStyle = 'rgba(120,112,100,.5)'; c.lineWidth = .12; c.beginPath(); c.arc(b.x, b.z, b.r + 1.35, 0, 7); c.stroke() }
  c.fillStyle = '#ddd0b4'; c.strokeStyle = '#f3ede0'; c.lineWidth = .22; c.beginPath(); c.moveTo(141.4, 85.3); c.lineTo(148.3, 78.2); c.stroke()                 // the step between the terrace and the door of the hall
  for (const b of BEDS) { poly(b); c.fillStyle = '#a5855b'; c.fill(); c.save(); c.clip(); for (let i = 0; i < 5200; i++) { c.fillStyle = ['rgba(74,52,30,.20)', 'rgba(214,188,140,.18)', 'rgba(92,108,48,.16)', 'rgba(60,40,24,.14)'][i % 4]; c.beginPath(); c.arc(b[0][0] - 45 + r() * 95, b[0][1] - 40 + r() * 80, .06 + r() * .42, 0, 7); c.fill() } for (const [x, z, s] of [...PALMS, ...THUJAS]) { const g = c.createRadialGradient(x, z, .1, x, z, 1.1 * s); g.addColorStop(0, 'rgba(48,32,20,.75)'); g.addColorStop(1, 'rgba(48,32,20,0)'); c.fillStyle = g; c.fillRect(x - 2, z - 2, 4, 4) } c.restore(); poly(b); c.strokeStyle = '#d9cfba'; c.lineWidth = .26; c.stroke() }
  for (const [x, z, s] of CORNER_TREES) { c.fillStyle = '#6e5538'; c.beginPath(); c.arc(x, z, 1.15 * s, 0, 7); c.fill() }
  const gm = new THREE.CanvasTexture(e); gm.colorSpace = THREE.SRGBColorSpace; gm.anisotropy = 12; gm.repeat.set(1 / W, -1 / W); gm.offset.set(-gx / W, 1 + gz / W); gm.wrapS = gm.wrapT = THREE.RepeatWrapping
  const holes = BASINS.map(b => Array.from({ length: 48 }, (_, i): P2 => [b.x + (b.r - .3) * Math.cos(i / 24 * Math.PI), b.z + (b.r - .3) * Math.sin(i / 24 * Math.PI)]))
  M.slab(new THREE.MeshStandardMaterial({ map: gm, roughness: .88 }), GARDEN, -.01, holes)
  // basins: rim of granite chips, turquoise mosaic inside, a jet over red stones in the western one
  for (const b of BASINS) {
    const ring = (R: number): P2[] => Array.from({ length: 48 }, (_, i) => [b.x + R * Math.cos(i / 24 * Math.PI), b.z + R * Math.sin(i / 24 * Math.PI)]), o = ring(b.r + .22), q = ring(b.r - .18)
    o.forEach((a, i) => { const n = o[(i + 1) % 48], p = q[i], s = q[(i + 1) % 48], mid = b.r * i * Math.PI / 24; M.quad(m.pebble, [n[0], -.05, n[1]], [a[0], -.05, a[1]], [a[0], .74, a[1]], [n[0], .74, n[1]], [mid + .65, 0, mid, 0, mid, .8, mid + .65, .8]); M.quad(m.pebble, [a[0], .74, a[1]], [p[0], .74, p[1]], [s[0], .74, s[1]], [n[0], .74, n[1]]); M.quad(m.pool, [p[0], -.3, p[1]], [s[0], -.3, s[1]], [s[0], .74, s[1]], [p[0], .74, p[1]], [mid, 0, mid + .65, 0, mid + .65, 1, mid, 1]) })
    M.slab(m.pool, q, -.3); M.slab(m.clearWater, q, .46); const rock: Piece[] = Array.from({ length: 16 }, (_, i) => ({ box: [.3 + r() * .3, .22 + r() * .16, .24 + r() * .2], at: [(i % 5 - 2) * .34 + r() * .1, .36 + (i > 9 ? .17 : 0), (Math.floor(i / 5) % 3 - 1) * .34], rot: [r() * .4, r() * 3, r() * .3], color: ['#9b4a34', '#b0604a', '#7d3c2c'][i % 3] })); root.add(many(prop(rock), m.props, [{ at: [b.x, 0, b.z], size: b.jet ? 1 : .8 }]))
    if (b.jet) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, R = i ? .95 : .55, dome = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, j) => new THREE.Vector2(.04 + .78 * Math.sin(j / 8 * Math.PI / 2), .5 + .62 * Math.cos(j / 8 * Math.PI / 2) * (i ? 1 : 1.35))), 14), o2 = new THREE.Mesh(dome, m.foam); o2.position.set(b.x - ORIGIN[0] + (i ? R * Math.cos(a) : 0), 0, b.z - ORIGIN[1] + (i ? R * Math.sin(a) : 0)); o2.renderOrder = 2; root.add(o2) }
  }
  // low fence of cast-iron scrolls around the beds
  const fence: Spot3[] = []; for (const b of BEDS) b.forEach((a, i) => { const q = b[(i + 1) % b.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), n = Math.max(1, Math.round(L / 1.05)); for (let j = 0; j < n; j++) { const t = (j + .5) / n; fence.push({ at: [a[0] + (q[0] - a[0]) * t, 0, a[1] + (q[1] - a[1]) * t], turn: Math.atan2(-(q[1] - a[1]), q[0] - a[0]), size: [L / n, 1, 1] }) } })
  const ink = '#1a1b1d'; root.add(many(prop([{ box: [1, .03, .03], at: [0, .07, 0], color: ink }, { box: [1, .03, .03], at: [0, .33, 0], color: ink }, { box: [.03, .4, .03], at: [-.485, .2, 0], color: ink }, ...[-.3, 0, .3].map((x, i) => ({ ring: [.1, .014, 9] as [number, number, number], at: [x, .2, 0] as P3, color: i % 2 ? '#2b2d30' : ink })), ...[-.15, .15].map(x => ({ box: [.02, .27, .02] as P3, at: [x, .2, 0] as P3, rot: [0, 0, x * 3] as P3, color: ink }))]), m.props, fence, false))

  // ---- planting
  const palms: Spot3[] = [], bush: Spot3[] = [], small: Spot3[] = [], pine: Spot3[] = [], tree: Spot3[] = [], hedge: Spot3[] = [], red: Spot3[] = [], free = (l: Spot3[], x: number, z: number, d: number) => l.every(p => Math.hypot(p.at[0] - x, p.at[2] - z) > d)
  const plant = (l: Spot3[], x: number, y: number, z: number, s: number) => l.push({ at: [x, y, z], turn: r() * 6.3, size: s })
  for (const [x, z, s] of PALMS) plant(palms, x, 0, z, s); for (const [x, z, s] of THUJAS) plant(bush, x, 0, z, s); for (const [x, z, s] of CORNER_TREES) plant(tree, x, 0, z, s)
  for (const [x0, z0, x1, z1, n] of [[77, 65.6, 107, 71.4, 58], [108.5, 54.4, 142, 58.8, 46], [54, 40, 62, 60, 8], [112, 68, 124, 84, 7], [62, 32, 82, 40, 8]]) for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (BEDS.some(b => inside([x, z], b)) && free(palms, x, z, .8) && free(bush, x, z, 1) && free(small, x, z, .9)) plant(small, x, 0, z, .45 + r() * .45) }
  for (const [x, z] of [[105, 64.9], [106.3, 65.4], [104.4, 65.9]]) plant(red, x, 0, z, 1)
  for (const [x, z] of [[154.1, 129.4], [161.9, 129.4], [169, 134.4], [177.4, 131]]) for (const s of [-.24, .02, .26]) plant(small, x + s, SQUARE + .42, z, .85 + r() * .25)
  // curb of cream rings between the square and the trees, with the hedge behind it
  const curb: Spot3[] = []; for (let z = 128.7; z < 137.9; z += .46) { curb.push({ at: [147.75, SQUARE + .2, z] }); hedge.push({ at: [146.2, SQUARE - .05, z], turn: r() * 6, size: .8 + r() * .25 }) } root.add(many(prop([{ ring: [.16, .065, 12], at: [0, 0, 0], rot: [0, Math.PI / 2, 0], color: '#e2cda4' }]), m.props, curb))
  const out = (l: Spot3[], x: number, z: number, s: number) => plant(l, x, terrainY(x, z) - .05, z, s)
  for (let x = 90; x < 128; x += 4) out(tree, x + r() * 2, -5 - r() * 2, .8 + r() * .4)
  for (let i = 0; i < 26; i++) { const a = -1.45 + i / 25 * 1.75; out(i % 3 ? pine : tree, 180 + 29 * Math.cos(a) + r() * 3, 40 + 32 * Math.sin(a) + r() * 3, .8 + r() * .5) }
  for (let i = 0; i < 20; i++) { const a = 1.75 + i / 19 * 1.3; out(tree, 24 + 25 * Math.cos(a) + r() * 3, 96 + 25 * Math.sin(a) + r() * 3, .7 + r() * .4) }
  for (let x = 64; x < 145; x += 4.4) { out(tree, x, 129.5 + r() * 3, .75 + r() * .45); if (x > 82) out(tree, x + 2, 135 + r() * 4, .6 + r() * .4) } for (let z = 92; z < 124; z += 4.6) { out(tree, 66 + r() * 2, z, .7 + r() * .4); out(bush, 74 + r() * 3, z, .8 + r() * .5) }
  for (let x = 222; x < 249; x += 7) for (let z = 56; z < 150; z += 7) if (r() > .12) out(tree, x + r() * 1.4, z + r() * 1.4, .35 + r() * .25)
  for (let i = 0; i < 150; i++) { const x = -30 + r() * 270, z = -54 + r() * 58, a = Math.hypot(x - 105, z - 85); if (z < -2 - (x < 88 ? -14 : 0) && a > 70 && !(z < -20 + 0 && z > -42) && !(x < 90 && z < 26 - x * .5 && z > -4 - x * .42)) out(r() > .4 ? bush : tree, x, z, .5 + r() * .5) }
  for (const [x, z, s] of [[126.6, 114.4, 1.5], [125.4, 113.6, .9], [127.9, 115.3, 1], [138, 114.8, 1.35], [139, 114, .8]]) plant(bush, x, .3, z, s)          // conifers in the planters of the courtyard
  for (let z = 6; z < 36; z += 2.6) { out(bush, 132 + r(), z, .8 + r() * .5); if (r() > .3) out(bush, 146 + r() * .8, z, .8 + r() * .5) } for (let x = 134; x < 146; x += 1.9) out(hedge, x, 35.6, 1)          // yard between blocks A and B
  for (let i = 0; i < 4; i++) M.box(m.marble, 53.3 + i * 1.25, -.3, 86.2, 54.55 + i * 1.25, .46 - i * .15, 121)                                                 // long steps along block E
  // hedges on the slope to the road, on both sides of the stairs
  for (let i = 0; i < 6; i++) for (let x = 129; x < 146.5; x += 1.25) { const z = 136.6 + i * 2.4, y = SQUARE + (STREET - SQUARE) * (i + 1) / 6.2 + .4; if (r() > .06) hedge.push({ at: [x, y, z], turn: r() * 6, size: .9 + r() * .25 }) }
  for (let i = 0; i < 9; i++) for (let x = 169 + i * .5; x < 199; x += 1.5) { const z = 140.2 + i * 1.5; if (i % 3 < 1 || r() > .82) hedge.push({ at: [x, terrainY(x, z), z], turn: r() * 6, size: .9 + r() * .3 }) }
  for (let z = 110; z < 140; z += 1.3) for (const x of [191.5, 198.5]) hedge.push({ at: [x, terrainY(x, z), z], turn: r() * 6, size: .85 + r() * .3 })
  const fr = frond(), trunk = prop([{ cyl: [.26, .42, 2.3, 8], at: [0, 1.15, 0], color: '#6e553c' }, { ball: [.55, 1], at: [0, 2.35, 0], color: '#5a4630' }, ...[.4, .9, 1.4, 1.9].map(y => ({ cyl: [.42 - y * .05, .36 - y * .05, .16, 7] as [number, number, number, number], at: [0, y, 0] as P3, color: '#83684a' }))])
  root.add(many(trunk, m.props, palms), many(fr.geometry, fr.material, palms)); const leafy = (cs: string[], pts: [number, number, number, number][]): Piece[] => pts.map(([x, y, z, s], i) => ({ ball: [s, 2], at: [x, y, z], color: cs[i % cs.length] }))
  const rough = (q: THREE.BufferGeometry, a: number) => { const p = q.attributes.position as THREE.BufferAttribute, d = dice(5), memo = new Map<string, number>(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(); if (!memo.has(key)) memo.set(key, 1 + (d() - .5) * a); const s = memo.get(key)!; p.setXYZ(i, p.getX(i) * s, p.getY(i) * (1 + (s - 1) * .4), p.getZ(i) * s) } const n = q.attributes.normal, c = q.attributes.color; for (let i = 0; i < p.count; i++) { const k = .62 + .3 * (n.getY(i) + 1) / 2 + .22 * d(); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k) } return q }                  // the smooth normals of the spheres stay: soft leaves
  root.add(many(rough(prop([{ cyl: [.09, .13, .5, 6], at: [0, .2, 0], color: '#5b4632' }, { ball: [.72, 3], at: [0, .85, 0], color: '#5f8a3c' }, { ball: [.78, 3], at: [0, 1.35, 0], color: '#6c9944' }, { ball: [.6, 3], at: [0, 1.95, 0], color: '#77a54c' }, { ball: [.36, 2], at: [0, 2.45, 0], color: '#82b055' }]), .3), m.props, bush), many(rough(prop([{ ball: [.36, 1], at: [0, .32, 0], color: '#46692c' }, { ball: [.26, 1], at: [.2, .5, .1], color: '#557a34' }, { ball: [.08, 0], at: [.2, .72, .1], color: '#c5463c' }, { ball: [.07, 0], at: [-.18, .62, -.1], color: '#d98b3a' }]), .4), m.props, small), many(rough(prop([{ ball: [.62, 2], at: [0, .5, 0], color: '#a8322c' }, { ball: [.45, 2], at: [.3, .8, .1], color: '#c0403a' }]), .5), m.props, red))
  root.add(many(rough(prop([{ cyl: [.1, .16, 1.2, 6], at: [0, .6, 0], color: '#5b4632' }, { cyl: [0, 1.5, 2.6, 9], at: [0, 2.1, 0], color: '#2c4a28' }, { cyl: [0, 1.15, 2.3, 9], at: [0, 3.5, 0], color: '#345730' }, { cyl: [0, .75, 2, 9], at: [0, 4.9, 0], color: '#3b6136' }]), .3), m.props, pine))
  root.add(many(rough(prop([{ cyl: [.12, .2, 2.2, 6], at: [0, 1.1, 0], color: '#5b4632' }, ...leafy(['#4d6139', '#586e42', '#465a35', '#637a4b'], [[0, 3.4, 0, 1.5], [1, 2.8, .3, 1.1], [-.9, 2.9, .5, 1.15], [.1, 2.8, -1, 1.1], [.3, 4.4, .2, 1]])]), .34), m.props, tree), many(rough(prop([{ ball: [.85, 1], at: [0, .3, 0], color: '#566c3d' }, { ball: [.55, 1], at: [.35, .55, .2], color: '#667c49' }]), .3), m.props, hedge, false))

  // ---- benches, lamps, cars, bollards
  const benches: Spot3[] = BENCHES.map(([x, z, t]) => ({ at: [x, 0, z], turn: t }))
  root.add(many(prop([...[0, 1, 2, 3].map(i => ({ box: [1.62, .022, .085] as P3, at: [0, .455, -.15 + i * .105] as P3, color: '#2b2d30' })), { box: [1.7, .035, .035], at: [0, .9, -.27], color: ink }, { box: [1.62, .025, .025], at: [0, .53, -.22], color: ink }, ...[-.66, -.4, -.13, .13, .4, .66].map(x => ({ ring: [.13, .013, 12] as [number, number, number], at: [x, .7, -.245] as P3, rot: [-.14, 0, 0] as P3, color: ink })), ...[-.82, .82].flatMap(x => [{ box: [.04, .5, .04], at: [x, .25, -.2], color: ink }, { box: [.04, .62, .04], at: [x, .31, .2], color: ink }, { box: [.04, .5, .035], at: [x, .7, -.245], rot: [-.14, 0, 0], color: ink }, { box: [.05, .035, .46], at: [x, .64, -.02], color: ink }, { ring: [.09, .013, 9], at: [x, .5, 0], rot: [0, Math.PI / 2, 0], color: ink }] as Piece[])]), m.props, benches))
  const lamps: Spot3[] = LAMPS.map(([x, z]) => ({ at: [x, inside([x, z], GARDEN) ? 0 : SQUARE, z] as P3 }))
  root.add(many(prop([{ cyl: [.05, .09, 3.3, 8], at: [0, 1.65, 0], color: '#1c1e20' }, { box: [1.1, .05, .05], at: [0, 2.95, 0], color: '#1c1e20' }, { cyl: [.16, .2, .3, 8], at: [0, .15, 0], color: '#1c1e20' }]), m.props, lamps), many(prop([[0, 3.55], [.55, 3.2], [-.55, 3.2]].map(([x, y]) => ({ ball: [.23, 2] as [number, number], at: [x, y, 0] as P3, color: '#ffffff' }))), m.globe, lamps, false))
  const poles: Spot3[] = [[208.6, 70], [208.8, 98], [209, 126], [128, 154.6], [170, 154.8], [196, 154.6], [20, 128], [-7, 70], [60, 129]].map(([x, z], i) => ({ at: [x, terrainY(x, z), z] as P3, turn: i < 3 ? Math.PI / 2 : 0 })); root.add(many(prop([{ cyl: [.06, .1, 7.4, 7], at: [0, 3.7, 0], color: '#6f7478' }, { box: [2.6, .06, .08], at: [0, 7.35, 0], rot: [0, 0, 0], color: '#6f7478' }, { box: [.7, .09, .2], at: [1.2, 7.42, 0], color: '#23272a' }, { box: [.7, .09, .2], at: [-1.2, 7.42, 0], color: '#23272a' }]), m.props, poles))
  const cars: Spot3[] = [], car = (x: number, z: number, t: number) => cars.push({ at: [x, terrainY(x, z) + .02, z], turn: t }); for (let x = 172.3; x < 205; x += 2.6) { if (r() > .25) car(x, 63.6, Math.PI / 2); if (r() > .35) car(x, 87, -Math.PI / 2) } for (let z = 117.3; z < 140; z += 2.6) if (r() > .3) car(204.8, z, 0); for (const x of [134, 140, 151, 158]) car(x, 169.4, 0); for (const x of [121, 127, 133, 139, 172, 178, 190, 196]) if (r() > .2) car(x, 157.4, Math.PI)
  root.add(...vehicles(m, cars, r)); root.add(many(prop([{ cyl: [.085, .1, .42, 10], at: [0, .21, 0], color: '#55585b' }, { cyl: [.08, .08, .2, 10], at: [0, .52, 0], color: '#c9c7be' }, { cyl: [.1, .1, .05, 10], at: [0, .64, 0], color: '#2a2c2f' }, { ball: [.095, 1], at: [0, .66, 0], color: '#2a2c2f' }]), m.props, BOLLARDS.map(([x, z]) => ({ at: [x, 0, z] as P3 }))))
  // ---- other buildings of the campus, only as a backdrop
  for (const [x, z, w, d, h] of [[118, 190, 44, 20, 11], [170, 193, 38, 24, 13], [222, 192, 46, 18, 11], [58, 204, 40, 26, 10]]) { const y = terrainY(x, z) - 1; M.box(m.cream, x, y, z, x + w, y + h, z + d, m.roof); M.box(m.ochre, x - .6, y, z - .6, x + 5, y + h + 1.4, z + 6, m.roof); for (let f = 0; f < 3; f++) for (let q = x + 8; q < x + w - 4; q += 7) { M.box(m.pane, q, y + 2.4 + f * 3.2, z - .06, q + 5, y + 3.9 + f * 3.2, z); M.box(m.ochre, q - .2, y + 4 + f * 3.2, z - .7, q + 5.2, y + 4.15 + f * 3.2, z) } }
  M.build(root); root.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false })
  return { root, near: nearMesh }
}
export type Site = ReturnType<typeof buildSite>

/** Crown of a date palm: bent leaves with a feathered texture. */
function frond() {
  const e = document.createElement('canvas'); e.width = 128; e.height = 512; const c = e.getContext('2d')!; c.lineCap = 'round'
  for (let i = 0; i < 62; i++) { const y = 500 - i * 7.8, w = 58 * Math.sin(Math.min(1, (i + 6) / 22) * 1.5) * (i > 44 ? 1 - (i - 44) / 24 : 1); c.strokeStyle = ['#3f6a35', '#547f3e', '#345c31', '#64904a'][i % 4]; c.lineWidth = 6; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(64, y); c.quadraticCurveTo(64 + s * w * .6, y - 12, 64 + s * w, y - 34); c.stroke() } }
  c.strokeStyle = '#a5a164'; c.lineWidth = 6; c.beginPath(); c.moveTo(64, 512); c.lineTo(64, 20); c.stroke()
  const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  const p: number[] = [], uv: number[] = [], n: number[] = [], ix: number[] = [], r = dice(3)
  for (let f = 0; f < 26; f++) {
    const a = f * 2.4, up = f < 9 ? 1.15 - f * .03 : f < 18 ? .72 - (f - 9) * .035 : .18 - (f - 18) * .06, L = 2.5 + r() * .5, w = .42, q = 5; let x = .12, y = 2.5, th = up; const ca = Math.cos(a), sa = Math.sin(a), k = p.length / 3
    for (let s = 0; s <= q; s++) { const v = s / q, W = w * (s ? 1 : .5); for (const o of [-1, 1]) { p.push(ca * x - sa * o * W, y - .06 * Math.abs(o), sa * x + ca * o * W); uv.push(o < 0 ? 0 : 1, v); n.push(ca * -Math.sin(th) * .5, .85, sa * -Math.sin(th) * .5) } x += Math.cos(th) * L / q; y += Math.sin(th) * L / q; th -= .34 + (f < 9 ? .06 : 0); if (s < q) ix.push(k + 2 * s, k + 2 * s + 1, k + 2 * s + 2, k + 2 * s + 1, k + 2 * s + 3, k + 2 * s + 2) }
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(ix)
  return { geometry: b, material: new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .8 }) }
}

function vehicles(m: Materials, spots: Spot3[], r: () => number) {
  const s = new THREE.Shape(); s.moveTo(-2, .28); s.lineTo(-2.02, .72); s.lineTo(-1.9, .92); s.lineTo(-1.35, .98); s.lineTo(-.75, 1.42); s.lineTo(.75, 1.44); s.lineTo(1.35, 1); s.lineTo(1.95, .86); s.lineTo(2.05, .6); s.lineTo(2.02, .28)
  const body = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelSize: .1, bevelThickness: .1, bevelSegments: 2, steps: 1 }).translate(0, 0, -.75), glass = new THREE.Shape(); glass.moveTo(-1.2, 1); glass.lineTo(-.72, 1.35); glass.lineTo(.7, 1.37); glass.lineTo(1.2, 1); const pane = new THREE.ExtrudeGeometry(glass, { depth: 1.74, bevelEnabled: false }).translate(0, 0, -.87)
  const paint = new THREE.MeshStandardMaterial({ metalness: .35, roughness: .3 }), b = many(body, paint, spots), c = new THREE.Color(); spots.forEach((_, i) => b.setColorAt(i, c.set(['#e9e9e7', '#e9e9e7', '#b9bcc0', '#2a2c30', '#5d6166', '#7f2222', '#27405f', '#c7c2b5'][Math.floor(r() * 8)])))
  const wheels = prop([[-1.25, .84], [1.25, .84], [-1.25, -.84], [1.25, -.84]].flatMap(([x, z]) => [{ cyl: [.31, .31, .2, 14] as [number, number, number, number], at: [x, .31, z] as P3, rot: [Math.PI / 2, 0, 0] as P3, color: '#17181a' }, { cyl: [.17, .17, .22, 10] as [number, number, number, number], at: [x, .31, z] as P3, rot: [Math.PI / 2, 0, 0] as P3, color: '#a9adb0' }]))
  return [b, many(pane, m.pane, spots, false), many(wheels, m.props, spots, false)]
}
