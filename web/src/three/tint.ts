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
  private sets: { mesh: THREE.InstancedMesh; cells: Cell[] }[]; private c = new THREE.Color()
  constructor(model: FacultyModel, cells: Cell[], private f: Faculty) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new THREE.MeshBasicMaterial({ transparent: true, opacity: .84, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), d = new THREE.Object3D()
    this.sets = ([[model.groups.low, -1], [model.groups.mid, 0], [model.groups.high, 1]] as [THREE.Group, number][]).map(([group, floor]) => {
      const list = cells.filter(c => c.floor === floor && c.room >= 0), mesh = new THREE.InstancedMesh(g, m, list.length)
      list.forEach((c, i) => { d.position.set((c.x0 + c.x1) / 2 - ORIGIN[0], levelY(floor) + (c.kind === 'amphi' ? 3.6 : .05), (c.z0 + c.z1) / 2 - ORIGIN[1]); d.scale.set(c.x1 - c.x0 - .2, 1, c.z1 - c.z0 - .2); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); mesh.setColorAt(i, this.c.set('#fff')) }); mesh.visible = false; group.add(mesh); return { mesh, cells: list }
    })
  }
  update(p: Paint, rooms: RoomDay[], minute: number) {
    for (const s of this.sets) { s.mesh.visible = p !== 'none'; if (p === 'none') continue; s.cells.forEach((c, i) => { const r = rooms[c.room]; s.mesh.setColorAt(i, roomColor(p, p === 'people' ? r.n[minute] / this.seats(c) : r[p][minute], this.c)) }); s.mesh.instanceColor!.needsUpdate = true }
  }
  seats(c: Cell) { return this.f.seats[c.kind] ?? this.f.seats.classroom }
}
