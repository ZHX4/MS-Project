import * as THREE from 'three'
import file from './people.bin?inline'

/** The people of the site, made by scripts/people/bake.py: bodies, faces and clothes from the public-domain MakeHuman data, hijabs, bags and movements from there. */
export type Person = { name: string; woman: boolean; vertices: number; triangles: number[]; position: Part; normal: Part; uv: Part; bone: Part; weight: Part; kind: Part; index: Part[]; pose: Part; picture: Part }
type Part = [offset: number, length: number]
export type Cast = { bones: number; steps: number; stand: number; sit: number; kneel: number; stride: number; people: Person[] }

const bytes = (() => { const t = atob(file.slice(file.indexOf(',') + 1)), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b })()
const head = new DataView(bytes.buffer).getUint32(0, true), start = 4 + head
export const CAST: Cast = JSON.parse(new TextDecoder().decode(bytes.subarray(4, start)))
const part = ([o, n]: Part) => bytes.buffer.slice(start + o, start + o + n) as ArrayBuffer
/** Rows of the table of postures: the steps of the walk, then standing, sitting and kneeling. */
export const STAND = CAST.steps, SIT = STAND + CAST.stand, KNEEL = SIT + CAST.sit, PHONE = STAND + 2

/** Matrices of the bones for each posture, three texels a bone. */
export const poses = (p: Person) => new Uint16Array(part(p.pose))
export const positions = (p: Person) => Float32Array.from(new Int16Array(part(p.position)), v => v / 16000)
export const triangles = (p: Person, detail: number) => new Uint16Array(part(p.index[detail]))

/** The three degrees of detail of a person; they share their vertices. */
export function figures(p: Person) {
  const a = { position: new THREE.BufferAttribute(positions(p), 3), normal: new THREE.BufferAttribute(new Int8Array(part(p.normal)), 3, true), uv: new THREE.BufferAttribute(new Uint16Array(part(p.uv)), 2, true), bone: new THREE.BufferAttribute(new Uint8Array(part(p.bone)), 4), weight: new THREE.BufferAttribute(new Uint8Array(part(p.weight)), 4, true), kind: new THREE.BufferAttribute(new Uint8Array(part(p.kind)), 1) }
  return p.index.map((_, i) => { const g = new THREE.BufferGeometry(); for (const [n, q] of Object.entries(a)) g.setAttribute(n, q); g.setIndex(new THREE.BufferAttribute(triangles(p, i), 1)); return g })
}

/** Cloth, skin and hair of one person.  The bones are moved in the vertex shader, so that thousands of people cost a few draw calls.
 *  Instance attributes: act (two rows of the table of postures, the mix between them, size; negative: without bag), look (skin, hair), and four colours. */
export function dress(p: Person, near: boolean) {
  const map = new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = near ? 8 : 2; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter
  if (typeof Image !== 'undefined') { const i = new Image(); i.onload = () => { map.image = i; map.needsUpdate = true }; i.src = URL.createObjectURL(new Blob([part(p.picture)], { type: 'image/jpeg' })) }
  const rows = CAST.steps + CAST.stand + CAST.sit + CAST.kneel, rig = new THREE.DataTexture(poses(p), CAST.bones * 3, rows, THREE.RGBAFormat, THREE.HalfFloatType); rig.needsUpdate = true
  return [4, 3, 2].map(bones => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: .85, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'person' + bones
    m.onBeforeCompile = s => {
      s.uniforms.rig = { value: rig }
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform highp sampler2D rig; attribute vec4 bone; attribute vec4 weight; attribute float kind; attribute vec4 act; attribute vec2 look; attribute vec3 cTop; attribute vec3 cLow; attribute vec3 cHead; attribute vec3 cBag;
        flat varying int vKind; varying vec3 vTint;
        mat4x3 joint(int b, int r) { b *= 3; return transpose(mat3x4(texelFetch(rig, ivec2(b, r), 0), texelFetch(rig, ivec2(b + 1, r), 0), texelFetch(rig, ivec2(b + 2, r), 0))); }
        mat4x3 posed() { int a = int(act.x), b = int(act.y); float all = 0.; mat4x3 m = mat4x3(0.);
          for (int i = 0; i < ${bones}; i++) { float w = weight[i]; if (w < .004) continue; all += w; int k = int(bone[i]); m += joint(k, a) * (w * (1. - act.z)); if (act.z > .01) m += joint(k, b) * (w * act.z); } return m / all; }`)
        .replace('#include <beginnormal_vertex>', 'mat4x3 move = posed(); vec3 objectNormal = mat3(move) * normal;')
        .replace('#include <begin_vertex>', `vec3 transformed = move * vec4(position, 1.); vKind = int(kind);
          if (vKind == 5 && act.w < 0. || vKind == 7 && act.x != ${PHONE}. && act.y != ${PHONE}.) transformed = vec3(0.);
          transformed *= abs(act.w); vTint = vKind == 1 ? cTop : vKind == 2 ? cLow : vKind == 3 ? cHead : vKind == 4 ? vec3(look.y) * vec3(1., .72, .55) : vKind == 5 ? cBag : vKind == 6 ? vec3(look.x, look.x * .96, look.x * .91) : vec3(1.);`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n flat varying int vKind; varying vec3 vTint;')
        .replace('#include <map_fragment>', `vec4 sheet = texture2D(map, vMapUv); if (vKind == 4 && sheet.g < .16) discard; diffuseColor.rgb = vKind == 4 ? vTint * sheet.r * 2. : vKind > 0 && vKind < 6 ? vTint * sheet.rgb * 2. : vTint * sheet.rgb;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vKind == 6 ? .56 : vKind == 4 ? .72 : vKind == 0 ? .75 : .92;')
    }
    return m
  })
}
