import * as THREE from 'three'
import type { Materials } from './materials'
import { many, prop, type Piece, type Spot3 } from './mesher'
import type { P3 } from './plan'

/** A shell through rounded cross-sections along the length of the car.  Each: x, half-width, bottom, top. */
function loft(rows: [number, number, number, number][], round: number, taper = 0) {
  const S = 24, p: number[] = [], ix: number[] = [], pow = (v: number) => Math.sign(v) * Math.abs(v) ** round
  for (const [x, w, y0, y1] of rows) for (let i = 0; i < S; i++) { const a = i / S * 2 * Math.PI, c = pow(Math.cos(a)), s = pow(Math.sin(a)); p.push(x, (y0 + y1) / 2 + s * (y1 - y0) / 2, c * w * (1 - taper * (s + 1) / 2)) }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; ix.push(a, a + S, b, b, a + S, b + S) }
  for (const j of [0, rows.length - 1]) { const k = p.length / 3, [x, , y0, y1] = rows[j]; p.push(x, (y0 + y1) / 2, 0); for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; j ? ix.push(b, a, k) : ix.push(a, b, k) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g
}
const COLORS = ['#e6e6e3', '#e6e6e3', '#e6e6e3', '#a9adb1', '#a9adb1', '#23252a', '#565a60', '#7a1f21', '#23395a', '#b9b3a4']
/** Parked cars: painted shell, dark glass, wheels, lights and plates.  The front looks to +x. */
export function vehicles(m: Materials, spots: Spot3[], r: () => number) {
  const paint = new THREE.MeshPhysicalMaterial({ metalness: .25, roughness: .42, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.6 })
  const body = loft([[-2.06, .66, .42, .72], [-2.02, .78, .33, .86], [-1.85, .85, .27, .96], [-1.3, .88, .25, 1], [-.5, .885, .25, 1.0], [.5, .885, .25, .98], [.95, .875, .25, .95], [1.5, .86, .26, .86], [1.88, .8, .29, .75], [2.04, .68, .34, .64], [2.08, .5, .4, .56]], .42)
  const roof = loft([[-1.12, .52, 1.3, 1.36], [-.95, .585, 1.33, 1.44], [-.3, .61, 1.35, 1.48], [.2, .59, 1.34, 1.455], [.42, .53, 1.32, 1.4]], .5)
  const glass = loft([[-1.72, .6, .9, 1.0], [-1.4, .72, .9, 1.22], [-1.08, .755, .9, 1.385], [-.3, .77, .9, 1.42], [.35, .755, .9, 1.385], [.78, .72, .9, 1.18], [1.22, .62, .88, .97]], .5, .2)
  const c = new THREE.Color(), pick = spots.map(() => COLORS[Math.floor(r() * COLORS.length)]), painted = [body, roof].map(g => { const o = many(g, paint, spots); pick.forEach((q, i) => o.setColorAt(i, c.set(q))); return o })
  const round = (x: number, z: number, R: number, w: number, color: string): Piece => ({ cyl: [R, R, w, 22], at: [x, .32, z] as P3, rot: [Math.PI / 2, 0, 0] as P3, color }), box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string): Piece => ({ box: [w, h, d], at: [x, y, z], color })
  const parts = prop([...[-1.28, 1.27].flatMap(x => [-1, 1].flatMap(s => [round(x, s * .76, .39, .262, '#0c0d0e'), round(x, s * .8, .325, .2, '#17181a'), round(x, s * .8, .21, .214, '#b4b8bb'), round(x, s * .8, .075, .222, '#5b5f63'), ...[0, 1, 2, 3, 4].map((i): Piece => ({ box: [.045, .17, .218], at: [x + Math.sin(i * 1.2566) * .13, .32 + Math.cos(i * 1.2566) * .13, s * .8], rot: [0, 0, 0], color: '#3a3d40' }))])),
    ...[-1, 1].flatMap(s => [box(.1, .11, .34, 1.985, .665, s * .56, '#f4f6f5'), box(.08, .13, .26, -2.02, .78, s * .6, '#a3181a'), box(.16, .1, .12, .62, 1.0, s * .9, '#1b1c1f'), box(.18, .025, .03, .05, .86, s * .884, '#2b2d30'), box(.18, .025, .03, -.85, .86, s * .884, '#2b2d30'), box(.05, .44, .02, -.3, 1.14, s * .705, '#101215')]),
    box(.06, .09, .8, 2.06, .5, 0, '#121315'), box(.03, .1, .46, 2.095, .42, 0, '#ecece6'), box(.03, .1, .46, -2.075, .56, 0, '#e2b93b'), box(4, .1, 1.4, 0, .25, 0, '#101113')])
  return [...painted, many(glass, m.pane, spots, false), many(parts, m.props, spots, false)]
}
