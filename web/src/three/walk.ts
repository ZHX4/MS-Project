import * as THREE from 'three'
import { COURT, BC, BC_HIGH, DE, FLOORS, GARDEN, groundY, inCell, inside, LEVEL, lift, onStairs, ORIGIN, Layout, STAIRS, T2, treads, type P2 } from './layout'
import { paved } from './campus'
import { terrainY } from './site'

const PLAZA: P2[] = [[146, 105], [188, 106], [190, 118], [188, 128], [181, 136], [172, 138.4], [147.4, 138.4]]
/** Visit on foot: keyboard and mouse, walls stop the visitor, stairs go up and down. */
export class Walk {
  on = false; private keys = new Set<string>(); private yaw = 0; private pitch = 0; private grid = new Map<number, number[][]>(); private p = new THREE.Vector3(); private feet = 0
  constructor(private camera: THREE.PerspectiveCamera, private canvas: HTMLCanvasElement, solid: number[][], private layout: Layout, private leave: () => void) {
    for (const s of solid) { const x0 = Math.min(s[0], s[2]) - .4, x1 = Math.max(s[0], s[2]) + .4, z0 = Math.min(s[1], s[3]) - .4, z1 = Math.max(s[1], s[3]) + .4; for (let i = Math.floor(x0 / 4); i <= Math.floor(x1 / 4); i++) for (let j = Math.floor(z0 / 4); j <= Math.floor(z1 / 4); j++) { const k = i * 1000 + j; this.grid.set(k, [...(this.grid.get(k) ?? []), s]) } }
    addEventListener('keydown', (e: KeyboardEvent) => { if (!this.on || (e.target as HTMLElement).tagName === 'INPUT') return; if (e.code === 'Escape') this.stop(); else if (/^(Key[WASDZQ]|Arrow|Shift)/.test(e.code)) { this.keys.add(e.code); e.preventDefault() } }); addEventListener('keyup', (e: KeyboardEvent) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear())
    let drag = false; canvas.addEventListener('pointerdown', () => { if (this.on) drag = true }); addEventListener('pointerup', () => { drag = false }); addEventListener('pointermove', (e: PointerEvent) => { if (!this.on || !drag) return; this.yaw += e.movementX * .0032; this.pitch = Math.min(1.2, Math.max(-1.2, this.pitch + e.movementY * .0032)) })
  }
  start(x: number, z: number, yaw: number) { this.on = true; this.p.set(x, 0, z); this.feet = this.floor(x, z, 2); this.yaw = yaw; this.pitch = 0; this.canvas.focus(); this.place() }
  stop() { if (!this.on) return; this.on = false; this.keys.clear(); this.leave() }
  /** Highest floor that the visitor can stand on, given the height of the feet. */
  floor(x: number, z: number, y: number) {
    const q: P2 = [x, z], c: number[] = [], bc = inside(q, BC), de = inside(q, DE)
    const t = treads(x, z), tall = inside(q, T2), open = bc || de ? onStairs(x, z) : tall && inside(q, STAIRS.tower.well), hall = this.layout.cells.find(a => a.kind === 'amphi' && inCell(a, x, z)); if (hall) return Layout.step(hall, x, z)
    if (bc || de) c.push(-LEVEL, ...(open ? [] : [0, ...(de || inside(q, BC_HIGH.p) ? [LEVEL] : [])]), ...t); if (tall) c.push(0, ...(open ? [] : [LEVEL]), ...t); if (bc || de || tall) { const ok = c.filter(h => h <= y + .7); return ok.length ? Math.max(...ok) : Math.min(...c) }
    if (FLOORS.some(p => inside(q, p)) || inside(q, GARDEN) || inside(q, COURT)) c.push(lift(x, z)); if (inside(q, PLAZA)) c.push(groundY(x, z))
    if (!c.length && z > 151.6 && paved(x, z)) c.push(groundY(x, z)); if (!c.length) c.push(x > 147 && x < 167 && z > 136 && z < 153 ? groundY(x, z) : terrainY(x, z)); const ok = c.filter(h => h <= y + .7); return ok.length ? Math.max(...ok) : Math.min(...c)
  }
  private free(x: number, z: number) { for (const s of this.grid.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)) ?? []) { if (s[5] < this.feet + .5 || s[4] > this.feet + 1.7) continue; const ux = s[2] - s[0], uz = s[3] - s[1], t = Math.min(1, Math.max(0, ((x - s[0]) * ux + (z - s[1]) * uz) / (ux * ux + uz * uz))); if (Math.hypot(x - s[0] - t * ux, z - s[1] - t * uz) < .32) return false } return true }
  private place() { this.camera.position.set(this.p.x - ORIGIN[0], this.feet + 1.68, this.p.z - ORIGIN[1]); this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ') }
  update(dt: number) {
    if (!this.on) return; const k = (a: string, ...b: string[]) => +[a, ...b].some(x => this.keys.has(x)), f = k('KeyW', 'KeyZ', 'ArrowUp') - k('KeyS', 'ArrowDown'), s = k('KeyD') - k('KeyA', 'KeyQ'), turn = k('ArrowLeft') - k('ArrowRight'); this.yaw += turn * Math.min(dt, .05) * 1.9
    if (f || s) { const v = (k('ShiftLeft', 'ShiftRight') ? 9 : 4) * Math.min(dt, .05) / Math.hypot(f, s), c = Math.cos(this.yaw), n = Math.sin(this.yaw), dx = (-n * f + c * s) * v, dz = (-c * f - n * s) * v; if (this.free(this.p.x + dx, this.p.z)) this.p.x += dx; if (this.free(this.p.x, this.p.z + dz)) this.p.z += dz }
    const h = this.floor(this.p.x, this.p.z, this.feet); this.feet += (h - this.feet) * Math.min(1, dt * 12); this.place()
  }
  /** Walks forward while a button on the screen is held. */
  forward(on: boolean) { on ? this.keys.add('KeyW') : this.keys.delete('KeyW') }
  get where() { return { x: this.p.x, y: this.feet, z: this.p.z } }
}
