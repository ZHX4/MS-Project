import * as THREE from 'three'
import { dice } from './mesher'

/** Leaves of one kind: a sheet with many small leaves on a clear ground. */
function sheet(draw: (c: CanvasRenderingContext2D, r: () => number) => void, w = 256, h = 256) {
  const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!, dice(17)); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
const leaves = () => sheet((c, r) => {
  for (let i = 0; i < 190; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, L = 11 + r() * 10, v = 120 + Math.floor(r() * 120 * (.55 + .45 * i / 190)); c.save(); c.translate(x, y); c.rotate(r() * 6.283); c.fillStyle = `rgb(${v},${v},${Math.floor(v * .92)})`; c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(0, -L * .62, L, 0); c.quadraticCurveTo(0, L * .62, -L, 0); c.fill(); c.strokeStyle = 'rgba(40,50,20,.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.stroke(); c.restore() }
})
const needles = () => sheet((c, r) => {
  c.lineCap = 'round'; for (let i = 0; i < 520; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 96, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, b = a + (r() - .5) * 1.6, L = 14 + r() * 14, v = 95 + Math.floor(r() * 140); c.strokeStyle = `rgb(${v},${v},${Math.floor(v * .9)})`; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * L, y + Math.sin(b) * L); c.stroke() }
})
const blades = () => sheet((c, r) => {
  c.lineCap = 'round'; for (let i = 0; i < 74; i++) { const x = 128 + (r() - .5) * 120, L = 70 + r() * 165, b = (x - 128) * .8 + (r() - .5) * 70, v = r(); c.strokeStyle = v > .55 ? `rgb(${188 + v * 40},${170 + v * 36},${112 + v * 30})` : `rgb(${122 + v * 60},${128 + v * 50},${70 + v * 30})`; c.lineWidth = 2.6 + r() * 2.2; c.beginPath(); c.moveTo(x, 256); c.quadraticCurveTo(x + b * .25, 256 - L * .6, x + b, 256 - L); c.stroke() }
})
/** Leaves let light through: both faces are lit as the side that looks to the sky. */
export function thin(o: THREE.MeshStandardMaterial) { o.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);') }; o.customProgramCacheKey = () => 'thin'; return o }
const material = (map: THREE.Texture) => thin(new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .9 }))
export const greenery = () => ({ leaf: material(leaves()), needle: material(needles()), blade: material(blades()) })

type Tuft = [x: number, y: number, z: number, radius: number, height: number, color: string]
/** Crown made of small sheets of leaves that lie on ellipsoids.  The light falls on it as on a round body, darker inside and below. */
export function crown(tufts: Tuft[], per: number, size: number, seed = 4) {
  const p: number[] = [], n: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], r = dice(seed), N = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), O = new THREE.Vector3(), C = new THREE.Color(), low = Math.min(...tufts.map(t => t[1] - t[4])), high = Math.max(...tufts.map(t => t[1] + t[4]))
  for (const [x, y, z, R, H, color] of tufts) for (let i = 0; i < per; i++) {
    const h = 1 - 2 * (i + .5) / per, a = i * 2.39996 + r() * .5, q = Math.sqrt(1 - h * h), f = .72 + r() * .34, s = size * (.75 + r() * .5); N.set(q * Math.cos(a), h, q * Math.sin(a)); O.set(x + N.x * R * f, y + h * H * f, z + N.z * R * f)
    U.set(r() - .5, r() - .5, r() - .5).cross(N).normalize(); V.copy(N).cross(U).addScaledVector(N, (r() - .5) * 1.1).normalize(); N.y += .35; N.normalize()
    const k = p.length / 3, shade = (.5 + .5 * (O.y - low) / (high - low)) * (.62 + .4 * (f - .72) / .34) * (.88 + r() * .24); C.set(color).multiplyScalar(shade * 1.9)
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(O.x + (U.x * u + V.x * v) * s, O.y + (U.y * u + V.y * v) * s, O.z + (U.z * u + V.z * v) * s); n.push(N.x, N.y, N.z); uv.push((u + 1) / 2, (v + 1) / 2); col.push(C.r, C.g, C.b) } ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  return geometry(p, n, uv, col, ix)
}
/** Crossed blades of dry grass, one metre high; the normals point up, as the ground under it. */
export function tussock() {
  const p: number[] = [], n: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = []
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, c = Math.cos(a) * .62, s = Math.sin(a) * .62, k = p.length / 3; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(c * u, v, s * u); n.push(0, 1, 0); uv.push((u + 1) / 2, v); const q = v ? 1 : .72; col.push(q, q, q) } ix.push(k, k + 1, k + 2, k, k + 2, k + 3) }
  return geometry(p, n, uv, col, ix)
}
function geometry(p: number[], n: number[], uv: number[], col: number[], ix: number[]) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); b.setIndex(ix); return b }
