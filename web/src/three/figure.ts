import * as THREE from 'three'

export const HIP = .86
type Ring = [x: number, y: number, z: number, rx: number, rz: number, shade?: number]
/** Shades of red, green and blue stand for the three colours of a person: top, lower part, scarf or bag. */
const TOP: Tone = [1, 0, 0], LOW: Tone = [0, 1, 0], HEAD: Tone = [0, 0, 1]
type Tone = [number, number, number]
const tone = (c: string): Tone => { const q = new THREE.Color(c); return [q.r, q.g, q.b] }
class Body {
  p: number[] = []; col: number[] = []; limb: number[] = []; ix: number[] = []
  private vertex(x: number, y: number, z: number, c: Tone, k: number, limb: number) { this.p.push(x, y, z); this.col.push(c[0] * k, c[1] * k, c[2] * k); this.limb.push(limb); return this.p.length / 3 - 1 }
  /** Tube through rounded cross-sections, from top to bottom, closed at both ends; `fold` makes the waves of a wide cloth. */
  tube(limb: number, c: Tone, rings: Ring[], n: number, fold = 0, square = 1) {
    const start = this.p.length / 3, pw = (v: number) => Math.sign(v) * Math.abs(v) ** square
    rings.forEach(([x, y, z, rx, rz, k = 1], j) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, w = Math.cos(a * 7 + 1) * fold * j / rings.length; this.vertex(x + pw(Math.cos(a)) * rx * (1 + w), y, z + pw(Math.sin(a)) * rz * (1 + w), c, k * (1 + w * 2.2), limb) } })
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = start + j * n + i, b = start + j * n + (i + 1) % n; this.ix.push(a, b, a + n, b, b + n, a + n) }
    for (const j of [0, rings.length - 1]) { const [x, y, z, , , k = 1] = rings[j], m = this.vertex(x, y, z, c, k, limb); for (let i = 0; i < n; i++) { const a = start + j * n + i, b = start + j * n + (i + 1) % n; j ? this.ix.push(a, b, m) : this.ix.push(b, a, m) } }
  }
  /** Rounded body; `keep` leaves out a part of its surface, `shape` changes it. */
  ball(limb: number, c: Tone, x: number, y: number, z: number, rx: number, ry: number, rz: number, n: number, m: number, shape?: (d: THREE.Vector3) => void, keep?: (d: THREE.Vector3) => boolean) {
    const start = this.p.length / 3, d = new THREE.Vector3(), ok: boolean[] = []; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const b = j / m * Math.PI, a = i / n * 2 * Math.PI; d.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); ok.push(!keep || keep(d)); shape?.(d); this.vertex(x + d.x * rx, y + d.y * ry, z + d.z * rz, c, 1, limb) }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; if ([a, b, a + n, b + n].filter(q => ok[q]).length < 3) continue; if (j) this.ix.push(start + a, start + b, start + a + n); if (j < m - 1) this.ix.push(start + b, start + b + n, start + a + n) }
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('limb', new THREE.Float32BufferAttribute(this.limb, 1)); g.setIndex(this.ix); g.computeVertexNormals(); return g }
}
/** A person who looks to -z.  Vertices carry the limb they belong to: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 skirt. */
export function figure(woman: boolean, fine: boolean) {
  const B = new Body(), n = fine ? 14 : 7, skin = tone('#c4936f'), lip = tone('#9c5d4c'), hair = tone('#1b1411'), shoe = tone('#222226'), sole = tone('#d9d6ce'), eye = tone('#1c1513'), white = tone('#ece6dc'), leather = tone('#5e3f2b')
  const jaw = (d: THREE.Vector3) => { const k = d.y < 0 ? 1 + d.y * .3 : 1; d.x *= k; if (d.z < 0) d.z *= 1 + Math.min(0, d.y) * .08; else d.z *= 1 - Math.max(0, -d.y) * .3 }
  // head
  B.ball(0, skin, 0, 1.6, -.01, .076, .115, .092, fine ? 16 : 8, fine ? 12 : 6, jaw); B.tube(0, skin, [[0, 1.54, .015, .05, .052], [0, 1.4, .02, .058, .056]], fine ? 10 : 6)
  if (fine) {
    B.ball(0, skin, 0, 1.588, -.106, .013, .024, .016, 7, 5); for (const s of [-1, 1]) { B.ball(0, white, s * .03, 1.617, -.0885, .0135, .0065, .006, 8, 4); B.ball(0, eye, s * .03, 1.617, -.0925, .0062, .0062, .004, 6, 4); B.ball(0, hair, s * .031, 1.6365, -.0905, .019, .0036, .006, 6, 4); if (!woman) B.ball(0, skin, s * .077, 1.6, .008, .009, .025, .015, 6, 5) }
    B.ball(0, lip, 0, 1.552, -.0925, .021, .0055, .007, 8, 4)
  }
  for (const s of [-1, 1]) {
    const leg = s < 0 ? 1 : 2, arm = s < 0 ? 3 : 4, x = s * .088
    if (!woman) B.tube(leg, LOW, [[x, .92, 0, .092, .1], [x, .78, 0, .088, .095], [x, .6, 0, .075, .08, .96], [x, .46, -.004, .066, .07, .86], [x, .42, 0, .064, .068, .94], [x, .26, .006, .058, .062], [x, .09, 0, .056, .062, .82]].filter((_, i) => fine || i % 2 === 0 || i === 3) as Ring[], fine ? 11 : 6)
    B.ball(leg, shoe, x, .052, -.035, .046, .045, .13, fine ? 10 : 6, fine ? 6 : 4, d => { if (d.y < 0) d.y *= .7; d.x *= 1 - Math.max(0, d.z) * .15 }); if (fine && !woman) B.tube(leg, sole, [[x, .028, -.035, .045, .128], [x, .006, -.035, .044, .126]], 10)
    const w = woman ? 1.12 : 1; B.tube(arm, TOP, [[s * .165, 1.425, .005, .035, .045], [s * .2, 1.39, .005, .058 * w, .062 * w], [s * .222, 1.28, .005, .05 * w, .056 * w, .97], [s * .236, 1.13, 0, .043 * w, .046 * w, .88], [s * .238, 1.08, 0, .042 * w, .045 * w], [s * .24, .9, -.012, .037 * (woman ? 1.35 : 1), .04 * (woman ? 1.35 : 1), .9]].filter((_, i) => fine || i !== 3) as Ring[], fine ? 10 : 6)
    B.ball(arm, skin, s * .24, .85, -.016, .022, .055, .034, fine ? 8 : 5, fine ? 6 : 4)
  }
  if (woman) {
    // long dress, belt line, scarf that frames the face and falls over the shoulders
    B.tube(0, TOP, [[0, 1.43, .01, .1, .07], [0, 1.4, .01, .172, .1], [0, 1.28, 0, .176, .122], [0, 1.18, -.004, .168, .124], [0, 1.02, 0, .145, .105, .9], [0, .88, 0, .165, .125]], n)
    B.tube(5, LOW, [[0, .92, 0, .162, .122], [0, .8, 0, .182, .145], [0, .6, 0, .2, .172], [0, .4, 0, .222, .2], [0, .2, 0, .246, .228], [0, .1, 0, .256, .24, .9]], fine ? 28 : 9, fine ? .055 : 0)
    B.ball(0, HEAD, 0, 1.61, .008, .098, .138, .116, fine ? 20 : 9, fine ? 14 : 7, d => { if (d.y < 0) d.x *= 1 + d.y * .12 }, d => !(d.z < -.42 && d.y < .62 && d.y > -.86 && Math.abs(d.x) < .74))
    B.tube(0, HEAD, [[0, 1.545, .012, .082, .09, .92], [0, 1.48, .008, .092, .098], [0, 1.43, 0, .15, .118, .94], [0, 1.36, -.004, .198, .142], [0, 1.27, -.012, .178, .148, .9]], fine ? 22 : 8, fine ? .05 : 0)
    B.tube(0, leather, [[.29, 1.03, .02, .03, .1], [.29, 1.01, .02, .05, .125], [.29, .84, .02, .055, .135], [.29, .82, .02, .04, .12]], fine ? 12 : 6, 0, .5); if (fine) for (const z of [-.06, .1]) B.tube(0, leather, [[.15, 1.44, z * .5, .008, .008], [.285, 1.02, z, .008, .008]], 5)
  } else {
    B.tube(0, TOP, [[0, 1.45, .012, .07, .062], [0, 1.425, .01, .13, .082], [0, 1.385, .006, .182, .104], [0, 1.26, 0, .186, .12], [0, 1.12, 0, .164, .112, .95], [0, .98, 0, .156, .11, .9], [0, .9, 0, .164, .116], [0, .865, 0, .16, .113, .75]], n)
    if (fine) { B.tube(0, TOP, [[0, 1.485, .015, .062, .062, .82], [0, 1.435, .008, .078, .072, .82]], 12) }
    // short hair: a shell over the skull without the face
    B.ball(0, hair, 0, 1.619, 0, .085, .122, .112, fine ? 18 : 8, fine ? 12 : 6, undefined, d => d.y > .5 - d.z * .12 || (d.z > .12 && d.y > -.45 - d.z * .1))
    // rucksack
    B.tube(0, HEAD, [[0, 1.4, .165, .09, .03, .9], [0, 1.37, .18, .13, .06], [0, 1.2, .195, .14, .078], [0, 1.02, .19, .138, .076], [0, .98, .175, .11, .05, .85]], fine ? 14 : 6, 0, .55); if (fine) { B.tube(0, HEAD, [[0, 1.17, .27, .09, .02, .8], [0, 1.03, .268, .095, .022, .8]], 10, 0, .5); for (const s of [-1, 1]) B.tube(0, HEAD, [[s * .1, 1.435, .05, .018, .012, .7], [s * .115, 1.41, -.09, .018, .01, .7], [s * .125, 1.25, -.121, .018, .008, .7], [s * .155, 1.08, -.085, .016, .008, .7], [s * .165, 1.02, .06, .014, .01, .7]], 6) }
  }
  return B.geometry()
}
