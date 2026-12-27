import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import type { Faculty } from '../sim/types'
import { buildFaculty, type FloorView, LOBBY, PASSAGE } from './building'
import { AMPHI_A, AMPHI_F, BC, DE, FLOORS, inside, Layout, ORIGIN, T1, T2, type P2, type P3 } from './layout'
import { materials } from './materials'
import { Post } from './post'
import { buildSite } from './site'

export type Quality = 'high' | 'medium' | 'low'
export type Shot = { eye: P3; at: P3; floor?: FloorView }
/** Position of the sun at Setif: radians above the horizon, radians from the north towards the east. */
export function sunAt(iso: string, minute: number, lat = 36.1995, lon = 5.3605, tz = 1) {
  const d = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)), n = (d - Date.UTC(2000, 0, 1, 12)) / 864e5 + (minute / 60 - tz) / 24, r = Math.PI / 180
  const g = (357.529 + .98560028 * n) * r, q = 280.459 + .98564736 * n, l = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r, ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l))
  const st = (280.46062 + 360.98564737 * n + lon) * r, h = st - ra, f = lat * r, alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h))
  return { alt, az: Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(h)) }
}

/** Light inside: from the ceiling, and thrown back by the floor. */
const WARM = [new THREE.Color('#fff2dc'), new THREE.Color('#ecdfc8')]
export class World {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(42, 1, .3, 4200); controls: OrbitControls; layout: Layout; model; site; mats = materials(); floor: FloorView = 'outside'
  private sun = new THREE.DirectionalLight('#fff', 3); private fill = new THREE.HemisphereLight('#cfe2f5', '#b59f78', 1); private sky = new Sky(); private pmrem: THREE.PMREMGenerator; private env?: THREE.WebGLRenderTarget; private sunKey = ''; private flight?: { t: number; d: number; e0: THREE.Vector3; e1: THREE.Vector3; a0: THREE.Vector3; a1: THREE.Vector3; done?: () => void }
  renderer: THREE.WebGLRenderer; dark = 0; post?: Post; /** Name plates, drawn over the picture. */ overlay = new THREE.Scene()
  constructor(public canvas: HTMLCanvasElement, f: Faculty, public quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' }); const r = this.renderer
    r.shadowMap.enabled = quality !== 'low'; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = .92
    r.info.autoReset = false; if (quality !== 'low') this.post = new Post()
    this.layout = new Layout(f); this.model = buildFaculty(this.layout, this.mats); this.site = buildSite(this.mats, quality !== 'low'); this.scene.add(this.model.root, this.site.root)
    this.pmrem = new THREE.PMREMGenerator(r); this.sky.scale.setScalar(4000); this.scene.add(this.sky, this.fill, this.sun, this.sun.target)
    const c = this.sun.shadow.camera; c.left = -135; c.right = 135; c.top = 105; c.bottom = -105; c.near = 10; c.far = 520; this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(quality === 'high' ? 4096 : 2048); this.sun.shadow.normalBias = .06; this.sun.shadow.bias = .00004; this.sun.target.position.set(6, 0, 4)
    this.scene.fog = new THREE.Fog('#cfdbe4', 450, 3400)
    this.controls = new OrbitControls(this.camera, canvas); Object.assign(this.controls, { enableDamping: true, dampingFactor: .08, maxPolarAngle: 1.52, minDistance: 4, maxDistance: 420, zoomToCursor: true })
    this.show('outside'); this.resize(); this.setTime('2026-11-15', 600)
  }
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 2 : this.quality === 'medium' ? 1.5 : 1)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix() }
  /** Furniture is drawn on one floor only: the one that can be seen. */
  furnish(v: number) { const f = this.model.furniture; f.low.visible = v === -1; f.mid.visible = v === 0; f.high.visible = v === 1 }
  show(v: FloorView) {
    this.floor = v; const g = this.model.groups, o = v === 'outside'
    g.low.visible = v === -1; g.low2.visible = false; g.stairs.visible = v === -1 || v === 0; g.shaft.visible = v === 0; g.mid.visible = v !== -1; g.midRoof.visible = o || v === 1; g.high.visible = o || v === 1; g.highRoof.visible = o; g.tower.visible = o
    this.furnish(o ? 0 : v); this.renderer.shadowMap.needsUpdate = true
  }
  private sight = new THREE.Frustum(); private toScreen = new THREE.Matrix4()
  /** What the camera sees. */
  frustum() { this.camera.updateMatrixWorld(); return this.sight.setFromProjectionMatrix(this.toScreen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)) }
  /** Sun, sky and lamps for a time of the day. */
  setTime(date: string, minute: number) {
    const key = date + Math.round(minute / 6); if (key === this.sunKey) return; this.sunKey = key
    const { alt, az } = sunAt(date, minute), turn = 4.7 * Math.PI / 180, d = new THREE.Vector3(Math.cos(alt) * Math.sin(az + turn), Math.sin(alt), -Math.cos(alt) * Math.cos(az + turn)), h = Math.max(0, Math.min(1, (alt + .06) / .5)), low = Math.max(0, Math.min(1, (alt + .1) / .16))
    this.sun.position.copy(this.sun.target.position).addScaledVector(d.y > .05 ? d : new THREE.Vector3(d.x, .05, d.z).normalize(), 260); this.renderer.toneMappingExposure = .92 + .75 * Math.max(0, low - h * 1.25); this.sun.color.set('#ffb980').lerp(new THREE.Color('#fff3e0'), Math.min(1, h * 2.2)); this.sun.intensity = 3.5 * Math.min(1, low * (.72 + h))
    this.daylight[0] = .3 + .42 * h + 1.1 * Math.max(0, low - h * 1.1); this.dark = 1 - Math.min(1, low * 1.2)
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms; u.sunPosition.value.copy(d.y > -.02 ? d : new THREE.Vector3(d.x, -.02, d.z)); u.rayleigh.value = 1.1 + (1 - h) * 1.4; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .8; if (u.cloudCoverage) { u.cloudCoverage.value = .42; u.cloudDensity.value = .45; u.time.value = minute * 14 }
    const fog = this.scene.fog as THREE.Fog; fog.color.set('#3c4656').lerp(new THREE.Color('#d7b48f'), Math.min(1, low * 1.4)).lerp(new THREE.Color('#cbd9e4'), Math.min(1, h * 2.4))
    const s = new THREE.Scene(); s.add(this.sky); if (u.showSunDisc) u.showSunDisc.value = 0; const old = this.env; this.env = this.pmrem.fromScene(s, 0, .1, 6000); if (u.showSunDisc) u.showSunDisc.value = 1; old?.dispose(); this.scene.add(this.sky); this.scene.environment = this.env.texture; this.daylight[1] = .16 + .16 * Math.max(0, low - h * .6); this.adapt(true)
    this.mats.globe.emissiveIntensity = this.dark * 3; this.mats.pane.emissive.set('#ffc56e'); this.mats.pane.emissiveIntensity = this.dark * .5; this.renderer.shadowMap.needsUpdate = true
  }
  private daylight = [1, .2]; private indoor = 0
  /** Under a roof the light of lamps and painted walls replaces most of the blue light of the sky; the eye takes a moment to adapt. */
  private adapt(now = false) {
    const c = this.camera.position, q: P2 = [c.x + ORIGIN[0], c.z + ORIGIN[1]], under = c.y < 7.7 && [BC, DE, T2].some(p => inside(q, p)) || c.y < 6.6 && [AMPHI_A, AMPHI_F].some(p => inside(q, p)) || c.y < 3.7 && [...FLOORS, T1, T2, PASSAGE, LOBBY].some(p => inside(q, p)) ? 1 : 0, was = this.indoor
    this.indoor = now || this.flight ? under : was + Math.max(-.08, Math.min(.08, under - was)); if (!now && was === this.indoor) return; const k = this.indoor
    this.fill.color.set('#cfe2f5').lerp(WARM[0], k); this.fill.groundColor.set('#b59f78').lerp(WARM[1], k); this.fill.intensity = this.daylight[0] + (Math.max(1.85, this.daylight[0] + 1.1) - this.daylight[0]) * k; this.scene.environmentIntensity = this.daylight[1] * (1 - .72 * k)
  }
  at(p: P3) { return new THREE.Vector3(p[0] - ORIGIN[0], p[1], p[2] - ORIGIN[1]) }
  jump(s: Shot) { this.flight = undefined; this.camera.position.copy(this.at(s.eye)); this.controls.target.copy(this.at(s.at)); this.controls.update(); this.adapt(true) }
  fly(s: Shot, seconds = 1.8, done?: () => void) { this.flight = { t: 0, d: seconds, e0: this.camera.position.clone(), e1: this.at(s.eye), a0: this.controls.target.clone(), a1: this.at(s.at), done } }
  stopFlight() { this.flight = undefined }
  get flying() { return !!this.flight }
  update(dt: number) {
    const f = this.flight; if (f) { f.t = Math.min(1, f.t + dt / f.d); const k = f.t < .5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2; this.camera.position.lerpVectors(f.e0, f.e1, k); this.camera.position.y += Math.sin(Math.PI * k) * f.e0.distanceTo(f.e1) * .1; this.controls.target.lerpVectors(f.a0, f.a1, k); if (f.t === 1) { this.flight = undefined; f.done?.() } }
    if (this.controls.enabled) this.controls.update(); this.shade(); this.adapt()
  }
  /** The shadows cover 270 by 210 m; they go along when the view moves down the road to the agronomy building. */
  private shade() {
    const look = this.controls.enabled ? this.controls.target.z : this.camera.position.z, now = this.sun.target.position.z; if (Math.abs(Math.max(4, look - 30) - now) < 45) return
    const z = Math.max(4, Math.min(450, 4 + Math.round((look - 30) / 40) * 40)); if (z === now) return; this.sun.position.z += z - now; this.sun.target.position.z = z; this.sun.target.updateMatrixWorld(); this.renderer.shadowMap.needsUpdate = true
  }
  render() {
    const r = this.renderer; r.info.reset(); if (this.post) this.post.render(r, this.scene, this.camera); else r.render(this.scene, this.camera)
    r.autoClear = false; r.render(this.overlay, this.camera); r.autoClear = true
  }
  /** Leaves out the soft shadows when the computer is too slow for them. */
  plain() { this.post?.dispose(); this.post = undefined }
}
