import * as THREE from 'three'
import { ORIGIN, type P3 } from './layout'

export type Label = { text: string; at: P3; strong?: boolean }
/** Name plates of constant size on the screen: one texture and one draw call for all of them. */
export class Labels {
  mesh: THREE.Mesh; private m: THREE.ShaderMaterial
  constructor(list: Label[]) {
    const H = 44, W = 2048, e = document.createElement('canvas'), c = e.getContext('2d')!, font = (s?: boolean) => `${s ? 640 : 560} ${s ? 27 : 24}px "Archivo Variable", sans-serif`, put: { x: number; y: number; w: number }[] = []; let x = 0, y = 0
    for (const l of list) { c.font = font(l.strong); const w = Math.ceil(c.measureText(l.text).width) + 22; if (x + w > W) { x = 0; y += H } put.push({ x, y, w }); x += w + 2 }
    e.width = W; e.height = Math.max(64, y + H); list.forEach((l, i) => { const p = put[i]; c.font = font(l.strong); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = l.strong ? '#12283d' : 'rgba(243,245,243,.94)'; c.beginPath(); c.roundRect(p.x + 1, p.y + 4, p.w - 2, H - 8, 5); c.fill(); c.fillStyle = l.strong ? '#f3f5f3' : '#12283d'; c.fillText(l.text, p.x + p.w / 2, p.y + H / 2 + 1) })
    const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false
    const pos: number[] = [], uv: number[] = [], off: number[] = [], ix: number[] = []
    list.forEach((l, i) => { const p = put[i]; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(l.at[0] - ORIGIN[0], l.at[1], l.at[2] - ORIGIN[1]); uv.push((p.x + a * p.w) / W, 1 - (p.y + (1 - b) * H) / e.height); off.push((a - .5) * p.w / 2, b * H / 2, l.strong ? 1 : 0) } const k = i * 4; ix.push(k, k + 1, k + 2, k, k + 2, k + 3) })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('off', new THREE.Float32BufferAttribute(off, 3)); g.setIndex(ix)
    this.m = new THREE.ShaderMaterial({ uniforms: { map: { value: t }, screen: { value: new THREE.Vector2(1, 1) }, reach: { value: 150 } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'attribute vec3 off; uniform vec2 screen; uniform float reach; varying vec2 vUv; varying float a; void main(){ vUv = uv; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); a = off.z > .5 ? 1. : 1. - smoothstep(reach * .75, reach, p.w); float s = off.z > .5 ? 1. : clamp(70. / p.w, .62, 1.); p.xy += off.xy * s * 2. / screen * p.w; if (a < .02) p.z = 2. * p.w; gl_Position = p; }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying float a; void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb, c.a * a); if (gl_FragColor.a < .03) discard;\n#include <colorspace_fragment>\n}' })
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10
  }
  size(w: number, h: number) { this.m.uniforms.screen.value.set(w, h) }
}
