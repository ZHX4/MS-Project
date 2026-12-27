import * as THREE from 'three'
import type { RoomDay } from '../sim/air'
import type { Faculty } from '../sim/types'
import type { FacultyModel } from './building'
import { levelY, ORIGIN, type Cell } from './layout'

export type Paint = 'none' | 'people' | 'closed' | 'open'
const C = (h: string) => new THREE.Color(h), STOPS = { people: ['#e4edf6', '#8ab4de', '#2f74bd', '#123f75'].map(C), good: ['#d9e9dd', '#a9cdb4'].map(C), bad: ['#f0c98c', '#d2822e', '#a03a26', '#5e1a1a'].map(C) }
const ramp = (s: THREE.Color[], t: number, out: THREE.Color) => { const x = Math.min(Math.max(t, 0), .9999) * (s.length - 1), i = Math.floor(x); return out.copy(s[i]).lerp(s[i + 1], x - i) }
export const roomColor = (p: Paint, v: number, out = new THREE.Color()) => p === 'people' ? ramp(STOPS.people, v, out) : v <= 1000 ? ramp(STOPS.good, (v - 420) / 580, out) : ramp(STOPS.bad, (v - 1000) / 3000, out)

/** Coloured floors of the rooms: how full they are, or how much CO2 they hold. */
export class Tint {
  private sets: { mesh: THREE.Mesh; cells: Cell[]; count: number[] }[]; private c = new THREE.Color()
  constructor(model: FacultyModel, cells: Cell[], private f: Faculty) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .84, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false, side: THREE.DoubleSide })
    this.sets = ([[model.groups.low, -1], [model.groups.mid, 0], [model.groups.high, 1]] as [THREE.Group, number][]).map(([group, floor]) => {
      const list = cells.filter(c => c.floor === floor && c.room >= 0), pos: number[] = [], index: number[] = [], count: number[] = []
      for (const c of list) { const n = pos.length / 3, y = levelY(floor) + (c.kind === 'amphi' ? 2 : .05); for (const [x, z] of c.p) pos.push(x - ORIGIN[0], y, z - ORIGIN[1]); for (const t of THREE.ShapeUtils.triangulateShape(c.p.map(([x, z]) => new THREE.Vector2(x, z)), [])) index.push(...t.map(i => n + i)); count.push(c.p.length) }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(index)
      const mesh = new THREE.Mesh(g, m); mesh.visible = false; group.add(mesh); return { mesh, cells: list, count }
    })
  }
  update(p: Paint, rooms: RoomDay[], minute: number) {
    for (const s of this.sets) {
      s.mesh.visible = p !== 'none'; if (p === 'none') continue; const at = s.mesh.geometry.getAttribute('color') as THREE.BufferAttribute; let k = 0
      s.cells.forEach((c, i) => { const r = rooms[c.room]; roomColor(p, p === 'people' ? r.n[minute] / this.seats(c) : r[p][minute], this.c); for (let j = 0; j < s.count[i]; j++) at.setXYZ(k++, this.c.r, this.c.g, this.c.b) }); at.needsUpdate = true
    }
  }
  seats(c: Cell) { return this.f.seats[c.kind] ?? this.f.seats.classroom }
}
