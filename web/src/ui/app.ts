import * as THREE from 'three'
import { roomDays, type RoomDay } from '../sim/air'
import { Building } from '../sim/building'
import { END, MINUTES, START } from '../sim/engine'
import { interval, Runner } from '../sim/run'
import { DOORWAY, SPOT, type Day, type Faculty, type Options } from '../sim/types'
import type { FloorView } from '../three/building'
import { Labels, type Label } from '../three/labels'
import { inCell, KIOSK, levelY, SERVICES, UNKNOWN, type Cell, type P2, type P3 } from '../three/layout'
import { People } from '../three/people'
import { roomColor, Tint, type Paint } from '../three/tint'
import { Walk } from '../three/walk'
import { World, type Quality, type Shot } from '../three/world'
import { path as line, s } from './charts'
import { choice, clock, h, select, slider, table, toggle, whole } from './dom'

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday']
export const KIND: Record<string, string> = { amphi: 'Amphitheatre', classroom: 'Classroom', computer_lab: 'Computer lab', science_lab: 'Science lab', prayer: 'Prayer room', library: 'Small library' }
const TYPE: Record<string, string> = { L: 'Lecture', TD: 'Tutorial', TP: 'Lab session' }
export const MEASURES: [string, string, number][] = [['peak_present', 'Most students inside', 0], ['link10', 'Busiest corridor, 10 min', 0], ['door10', 'Through the doors, 10 min', 0], ['late5', 'Students over 5 min late', 0], ['walk_m', 'Metres walked per student', 0], ['kiosk_wait', 'Mean wait at the kiosk, min', 1]]
export const HOME: Shot = { eye: [104, 74, 226], at: [112, -6, 72] }, ABOVE: Shot = { eye: [102, 128, 158], at: [102, -4, 68] }
export const PLACES: [string, Shot & { floor: FloorView }][] = [
  ['Main entrance', { eye: [157, 3.4, 153], at: [161, 6.4, 122], floor: 'outside' }], ['Way to agronomy (ED)', { eye: [100, 26, 150], at: [138, -5, 206], floor: 'outside' }], ['Green gate and crossing', { eye: [128.6, 5, 262], at: [115, -4, 236], floor: 'outside' }], ['Main hall and kiosk', { eye: [147, 15, 116], at: [167, -1, 95], floor: 0 }], ['Two big gates, garden and car park', { eye: [152, 17, 62], at: [165, 0, 82], floor: 0 }], ['Entrance hall and stairs to the administration', { eye: [160, 21, 140], at: [170.5, 0, 114], floor: 0 }], ['Garden and fountain', { eye: [58, 7, 30], at: [84, .5, 55], floor: 'outside' }],
  ['Amphitheatres 1, 2 and 3', { eye: [100, 44, 58], at: [107, 0, 19], floor: 0 }], ['Computer labs, blocks B and C', { eye: [172, 40, 84], at: [172, 3, 36], floor: 1 }], ['Prayer room and small library', { eye: [166, 20, 74], at: [173, -5, 46], floor: -1 }], ['Old library and its yard', { eye: [205, 26, 8], at: [182, -4, 27], floor: -1 }], ['Curved stairs at the glass corner', { eye: [165, 7, 40], at: [151, 0, 53], floor: 0 }],
  ['Science labs, blocks D and E', { eye: [27, 44, 142], at: [27, 3, 94], floor: 1 }], ['Amphitheatres 4, 5 and 6', { eye: [112, 46, 70], at: [100, 0, 106], floor: 0 }], ['Inside amphitheatre 2', { eye: [110.5, 3.4, 27.8], at: [123, -1.6, 35.4], floor: 0 }], ['Doctor and toilets, corridors J and K', { eye: [62, 32, 44], at: [58, 0, 23], floor: 0 }], ['Courtyard beside block F', { eye: [133, 13, 140], at: [131, 0, 113], floor: 'outside' }],
]
const ICON = { play: 'M5 3v18l16-9z', pause: 'M5 3h5v18H5zm9 0h5v18h-5z' }

export class App {
  world: World; people: People; runner: Runner; walk: Walk; tint: Tint; day!: Day; base!: Day; rooms: RoomDay[] = []
  t = 470; dayIndex = 0; playing = false; rate = 1; over: Partial<Options> = {}; paint: Paint = 'none'; follow = -1; picked?: Cell; onFrame?: (dt: number) => void
  private labels: Record<string, Labels> = {}; private ui: Record<string, any> = {}; private dirty = 3; private job = 0; private slow = 0; private ratio = 0; private gait = 0; private ghostKey = ''; private lastCard = ''
  constructor(public f: Faculty, canvas: HTMLCanvasElement, private root: HTMLElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' }), info = gl?.getExtension('WEBGL_debug_renderer_info'), name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '', asked = new URLSearchParams(location.search).get('quality') as Quality | null
    if (!gl) throw new Error('webgl')
    const quality: Quality = asked ?? (/swiftshader|llvmpipe|basic render/i.test(name) ? 'low' : /intel.*(hd|uhd)|mali|adreno|powervr/i.test(name) ? 'medium' : 'high')
    this.world = new World(canvas, f, quality); this.runner = new Runner(f); const w = this.world
    this.people = new People(w.layout, new Building(f, f.options.agronomy), f, 6000); w.scene.add(this.people.group); this.tint = new Tint(w.model, w.layout.cells, f)
    this.walk = new Walk(w.camera, canvas, [...w.model.solid, ...w.site.solid], w.layout, () => this.endWalk()); w.controls.addEventListener('change', () => { this.dirty = 2 }); w.controls.addEventListener('start', () => w.stopFlight())
    this.makeLabels(); this.build(); this.pointer(canvas)
    addEventListener('resize', () => { w.resize(); this.plates(); this.dirty = 2 }); this.plates(); this.ratio = w.renderer.getPixelRatio(); w.jump({ eye: [120, 40, 212], at: [150, 4, 104] })
  }
  /** First day, then the drawing loop. */
  async start() { await this.simulate(); let last = performance.now(); const loop = (now: number) => { requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; this.frame(dt) }; requestAnimationFrame(loop) }

  // ---- simulation
  async simulate() {
    const id = ++this.job, d = this.dayIndex, changed = Object.keys(this.over).length > 0; this.ui.status.textContent = 'Simulating the day'
    const [day, base] = await Promise.all([this.runner.day(d, 0, this.over), changed ? this.runner.day(d, 0, {}, false) : null]); if (id !== this.job) return
    this.day = day; this.base = base ?? day; this.people.load(day); this.rooms = roomDays(this.f, day, MINUTES); if (this.follow >= day.students) this.unfollow(); this.world.setTime(this.over.date ?? this.f.options.date, this.t)
    this.ui.status.textContent = ''; this.drawCurve(); this.effect(); this.dirty = 3; this.lastCard = ''; this.tintNow = -1
  }
  private timer = 0
  set(o: Partial<Options>) { this.over = { ...this.over, ...o }; for (const k of Object.keys(this.over) as (keyof Options)[]) if (JSON.stringify(this.over[k]) === JSON.stringify(this.f.options[k])) delete this.over[k]; this.ui.repeat.replaceChildren(); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.simulate(), 160) }
  setDay(i: number) { this.dayIndex = i; this.ui.days.set(i); this.unfollow(); this.ui.repeat.replaceChildren(); return this.simulate() }
  setView(v: FloorView, move = true) { const was = this.world.floor; this.world.show(v); this.ui.floors.set(v); for (const [k, l] of Object.entries(this.labels)) l.mesh.visible = k === String(v); if (move && v !== 'outside' && was === 'outside') this.world.fly(ABOVE, 1.4); this.dirty = 3 }
  setPaint(p: Paint) { this.paint = p; this.ui.paint.set(p); this.tintNow = -1; this.scale(); if (p !== 'none' && this.world.floor === 'outside') this.setView(0); this.dirty = 2 }
  go(sh: Shot & { floor?: FloorView }, seconds = 1.8) { if (sh.floor !== undefined && sh.floor !== this.world.floor) this.setView(sh.floor, false); this.world.fly(sh, seconds) }
  seek(t: number) { this.t = Math.min(END, Math.max(START, t)); this.dirty = 2 }
  play(on = !this.playing) { this.playing = on; if (on && this.t >= END - 1) this.t = START; this.ui.icon.setAttribute('d', on ? ICON.pause : ICON.play); this.ui.play.setAttribute('aria-label', on ? 'Pause' : 'Play'); this.dirty = 2 }
  setRate(r: number) { this.rate = r; this.ui.speed.set(r) }

  // ---- the loop
  private tintNow = -1
  private frame(dt: number) {
    const w = this.world; let rate = this.rate; if (!this.day) return
    if (this.follow >= 0) { const p = this.people.pose(this.follow, this.t); if (p.shown && p.posture === 0) rate = Math.min(rate, .12) }
    if (this.playing) { this.t += dt * rate; if (this.t >= END) { this.t = END; this.play(false) } this.dirty = 2 }
    this.gait = rate > .2 ? (this.gait + dt * 1.7) % 1 : -1; if (this.gait < 0) this.gait = -1
    if (this.walk.on) { this.walk.update(dt); const y = this.walk.where; w.furnish(y.y < -2 && y.x > 0 && !this.world.layout.cells.some(c => c.kind === 'amphi' && inCell(c, y.x, y.z)) && (y.z < 62 || y.x < 56) ? -1 : y.y > 2 ? 1 : 0); this.dirty = 2 } else { w.update(dt); if (this.follow >= 0 && this.playing) this.chase(dt) }
    if (w.flying) this.dirty = 2; this.onFrame?.(dt); if (this.dirty <= 0) return; this.dirty--
    // fewer pixels when the computer cannot follow
    if (this.playing && !document.hidden) { this.slow = this.slow * .96 + dt * .04; if (this.slow > .034 && this.ratio <= 1 && w.post) { w.plain(); this.slow = .016 } else if (this.slow > .034 && this.ratio > .75) { this.ratio = Math.max(.75, this.ratio * .82); w.renderer.setPixelRatio(this.ratio); this.slow = .016 } }
    w.setTime(this.over.date ?? this.f.options.date, this.t); const m = Math.min(MINUTES - 1, Math.floor(this.t - START)); if (m !== this.tintNow) { this.tintNow = m; this.tint.update(this.paint, this.rooms, m) }
    this.people.update(this.t, w.floor, w.camera.position, this.walk.on || (this.follow >= 0 && w.floor === 'outside'), this.follow, rate > .2 ? this.gait : -1, w.frustum()); this.numbers(m); w.render()
  }
  private chase(dt: number) {
    const p = this.people.pose(this.follow, this.t); if (!p.shown) return; const c = this.world.controls, at = this.world.at([p.x, p.y + 1.2, p.z]), d = at.clone().sub(c.target); if (d.length() > 60) { c.object.position.add(d); c.target.copy(at) } else { const k = 1 - Math.exp(-dt * 7); d.multiplyScalar(k); c.target.add(d); this.world.camera.position.add(d) }
    // on the way to the agronomy building the camera goes to the side of the road, away from the wall
    const o = c.object.position.clone().sub(c.target); if (p.z > 160 && p.z < 440 && o.x > -5) c.object.position.add(new THREE.Vector3(-14, 9, -9).sub(o).multiplyScalar(1 - Math.exp(-dt * 2.5)))
    const cell = p.to < 0 ? this.world.layout.cellOf(p.spot) : undefined, v: FloorView = cell || p.z < 109 ? p.level as FloorView : 'outside'; if (v !== this.world.floor) this.setView(v, false)
  }

  // ---- text on the model
  private makeLabels() {
    const cells = this.world.layout.cells, room = (n: number): Label[] => cells.filter(c => c.floor === n).map(c => ({ text: c.label === '?' || c.label === UNKNOWN ? 'Number unknown' : c.room < 0 ? c.label : /^A\d$/.test(c.label) ? `Amphi ${c.label[1]}` : c.label.replace(/^S-/, ''), at: [(c.x0 + c.x1) / 2, levelY(n) + (c.kind === 'amphi' ? 7.4 : 3.6), (c.z0 + c.z1) / 2] as P3, strong: c.kind === 'amphi' || c.kind === 'prayer' || c.kind === 'library' }))
    const middle = (p: P2[]): P2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length], other = (n: number): Label[] => SERVICES.filter(q => q.floor === n).map(q => { const [x, z] = middle(q.p); return { text: q.label, at: [x, levelY(n) + 4, z] as P3, strong: true } })
    const strong = (l: [string, number, number, number][]): Label[] => l.map(([text, x, y, z]) => ({ text, at: [x, y, z], strong: true })), all: Record<string, Label[]> = {
      outside: strong([['Main entrance', 157, 8, 127], ['Amphis 1, 2, 3', 110, 8.6, 20], ['Blocks B and C', 172, 10, 40], ['Blocks D and E', 34, 10, 88], ['Amphis 4, 5, 6', 96, 8.6, 105], ['Garden', 112, 5.5, 60], ['Way to agronomy (ED)', 131, -1, 206], ['Green gate, first class at ED', 110.8, 0, 238.5], ['Agronomy building (ED)', 290, 9, 540]]),
      0: [...room(0), ...other(0), ...strong([['Main hall', 156, 4.6, 97], ['Kiosk', (KIOSK.x0 + KIOSK.x1) / 2, 4, (KIOSK.z0 + KIOSK.z1) / 2], ['Sitting area', 177, 4, 97], ['Reception', 160, 3, 121.5], ['Camera room', 169.3, 4, 118.5], ['Agents only', 180.2, 4, 109.5], ['Two big gates', 164.4, 4.6, 80.8], ['Courtyard', 132, 3, 115], ['Garden', 112, 5.5, 60]])], 1: [...room(1), ...other(1), ...strong([['Administration', 174, 8.4, 114]])], [-1]: [...room(-1), ...other(-1)],
    }
    for (const [k, l] of Object.entries(all)) { const x = new Labels(l); x.mesh.visible = k === 'outside'; this.labels[k] = x; this.world.overlay.add(x.mesh) }
  }
  private plates() { const c = this.world.canvas; for (const l of Object.values(this.labels)) l.size(c.clientWidth, c.clientHeight) }
  labelsOn(on: boolean) { for (const [k, l] of Object.entries(this.labels)) l.mesh.visible = on && k === String(this.world.floor); this.dirty = 2 }

  // ---- choosing rooms and people
  private pointer(canvas: HTMLCanvasElement) {
    let x = 0, y = 0; canvas.addEventListener('pointerdown', e => { x = e.clientX; y = e.clientY }); canvas.addEventListener('pointerup', e => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > 5 || this.walk.on || document.body.classList.contains('touring')) return
      const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / canvas.clientWidth * 2 - 1, 1 - e.clientY / canvas.clientHeight * 2), this.world.camera)
      const near = this.world.camera.position.distanceTo(this.world.controls.target) < 70, who = near ? this.people.pick(r.ray) : -1; if (who >= 0) return this.track(who)
      if (this.world.floor === 'outside') return this.clear(); const p = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -levelY(this.world.floor) - .8), new THREE.Vector3()); if (!p) return
      const cell = this.world.layout.cells.find(c => c.floor === this.world.floor && inCell(c, p.x + 102, p.z + 62)); if (cell) { this.unfollow(); this.picked = cell; this.lastCard = ''; this.dirty = 2 } else this.clear()
    })
  }
  clear() { this.unfollow(); this.picked = undefined; this.ui.card.hidden = true; this.lastCard = '' }
  unfollow() { this.follow = -1; if (!this.picked) this.ui.card.hidden = true; this.lastCard = '' }
  track(i: number) { this.picked = undefined; this.follow = i; this.lastCard = ''; const p = this.people.pose(i, this.t); if (p.shown) this.world.fly({ eye: p.z > 160 && p.z < 440 ? [p.x - 14, p.y + 9, p.z - 9] : [p.x + 9, p.y + 9, p.z + 12], at: [p.x, p.y + 1.2, p.z] }, 1); this.dirty = 2 }
  /** Somebody with a full day: lecture, garden, another building. */
  someone() { const d = this.day; let best = 0, score = -1; for (let i = 0; i < d.students; i += 7) { const n = d.start[i + 1] - d.start[i]; let q = 0; for (let k = d.start[i]; k < d.start[i + 1]; k++) if (d.b[k] < 0) q += d.a[k] === SPOT.away || this.spotName(d.a[k]).includes('agronomy') ? -9 : d.a[k] === SPOT.library || d.a[k] === SPOT.prayer_men || d.a[k] === SPOT.prayer_women ? 5 : 1; if (n && q > score) { score = q; best = i } } return best }
  spotName(q: number): string {
    if (q >= DOORWAY && q < SPOT.street) return `In front of ${this.spotName(q - DOORWAY)}`; if (q < DOORWAY) { const [n] = this.f.rooms[q], far = this.f.building.rooms[n]?.[0] === 'agronomy'; return (n === '?' ? 'a room not given' : /^A\d$/.test(n) ? `Amphi ${n[1]}` : n.replace(/^S-/, '')) + (far ? ', agronomy building' : '') }
    return { [SPOT.street]: 'Outside', [SPOT.garden]: 'Garden', [SPOT.kiosk]: 'Kiosk', [SPOT.library]: 'Small library', [SPOT.prayer_men]: 'Prayer room', [SPOT.prayer_women]: 'Prayer room', [SPOT.away]: 'Outside the faculty' }[q] ?? ''
  }
  private card(m: number) {
    document.body.classList.toggle('carded', this.follow >= 0 || !!this.picked); const e = this.ui.card as HTMLElement, x = h('button.close', { 'aria-label': 'Close', onclick: () => this.clear() }, '×')
    if (this.follow >= 0) {
      const d = this.day, i = this.follow, a = d.start[i], b = d.start[i + 1], list: [number, number, string][] = []; for (let k = a; k < b; k++) if (d.b[k] < 0 && d.t1[k] - d.t0[k] > 2 && !(d.a[k] >= DOORWAY && d.a[k] < SPOT.street)) list.push([d.t0[k], d.t1[k], this.spotName(d.a[k])])
      const now = list.findIndex(l => this.t >= l[0] && this.t < l[1]), key = `p${i}-${now}`; if (key === this.lastCard) return; this.lastCard = key; e.hidden = false
      e.replaceChildren(x, h('h2', {}, `A student of ${this.f.programmes[d.programme[i]][0]}`), h('p', {}, now >= 0 ? list[now][2] : 'Walking'), h('ol', {}, list.map((l, j) => h('li' + (j === now ? '.here' : ''), {}, h('span', {}, clock(l[0])), h('span', {}, l[2])))), h('div.row', {}, h('button.quiet', { onclick: () => this.follow_other() }, 'Follow another student'))); return
    }
    const c = this.picked; if (!c) return; const key = `r${c.label}-${m}-${this.paint}`; if (key === this.lastCard) return; this.lastCard = key; e.hidden = false; const title = c.room < 0 ? c.label : c.label === '?' ? 'Room not given in the timetable' : this.spotName(c.room), where = `${KIND[c.kind] ?? 'Room'}, ${c.floor > 0 ? 'upper floor' : c.floor ? 'floor below' : 'level of the garden'}`
    if (c.label === UNKNOWN) { e.replaceChildren(x, h('h2', {}, UNKNOWN), h('p', {}, where), h('p', {}, 'The team drew this room, but its number is not known. No session of the model takes place in it.')); return }
    if (c.room < 0) { const n = this.day.series[c.kind === 'library' ? 'library' : 'prayer'][m]; e.replaceChildren(x, h('h2', {}, title), h('p', {}, where), h('dl', {}, h('dt', {}, c.kind === 'library' ? 'Readers now' : 'People in the two prayer rooms'), h('dd', {}, whole(n)), c.kind === 'library' && h('dt', {}, 'Seats'), c.kind === 'library' && h('dd', {}, String(this.f.options.library_seats)), c.kind === 'prayer' && h('dt', {}, 'Dhuhr and Asr'), c.kind === 'prayer' && h('dd', {}, this.day.prayers.slice(0, 2).map(clock).join(', ')))); return }
    const r = this.rooms[c.room], slot = this.f.slots.findIndex(q => this.t >= q[0] && this.t < q[1]) + 1, info = slot ? this.f.subject[`${this.dayIndex}-${slot}-${c.room}`] : undefined
    e.replaceChildren(x, h('h2', {}, title), h('p', {}, where), ...(info && r.n[m] ? [h('p', {}, `${TYPE[info[1]]} of ${info[0]}${info[2] ? `: ${info[2]}` : ''}`)] : []), h('dl', {}, h('dt', {}, 'Students now'), h('dd', {}, `${r.n[m]}`), h('dt', {}, 'Seats, assumed'), h('dd', {}, String(this.tint.seats(c))), h('dt', {}, 'CO₂, windows closed'), h('dd', {}, `${whole(r.closed[m])} ppm`), h('dt', {}, 'CO₂, ventilated'), h('dd', {}, `${whole(r.open[m])} ppm`)))
  }
  private follow_other() { let i = 0; for (let n = 0; n < 400; n++) { i = Math.floor(Math.random() * this.day.students); if (this.people.pose(i, this.t).shown && this.day.start[i + 1] - this.day.start[i] > 6) break } this.track(i) }

  // ---- visit on foot
  startWalk() { this.clear(); document.body.classList.add('walking'); this.world.controls.enabled = false; this.world.show('outside'); this.world.model.groups.low.visible = this.world.model.groups.low2.visible = this.world.model.groups.stairs.visible = true; for (const l of Object.values(this.labels)) l.mesh.visible = false; this.setRate(1 / 60); this.play(true); this.walk.start(158, 135.5, 0); this.ui.hint.hidden = false }
  private endWalk() { document.body.classList.remove('walking'); this.ui.hint.hidden = true; this.world.controls.enabled = true; this.setRate(1); this.setView('outside', false); this.world.camera.rotation.order = 'XYZ'; this.world.jump(HOME) }

  // ---- panels
  private build() {
    const u = this.ui, root = this.root, o = this.f.options, pct = (v: number) => `${Math.round(v * 100)}%`
    u.floors = choice<FloorView>('Floor', [['outside', 'From outside'], [1, 'Upper floor'], [0, 'Garden level'], [-1, 'Floor below']], 'outside', v => this.setView(v)); u.paint = choice<Paint>('Colour of the rooms', [['none', 'Nothing'], ['people', 'How full'], ['closed', 'CO₂, closed'], ['open', 'CO₂, open']], 'none', v => this.setPaint(v)); u.scale = h('div.scale', { hidden: true })
    const lift = h('aside.lift.panel', { 'aria-label': 'View' }, h('h2', {}, 'Show'), u.floors, h('h2', {}, 'Colour rooms by'), u.paint, u.scale)
    const places = h('div.places.panel', { hidden: true }, PLACES.map(([n, q]) => h('button', { type: 'button', onclick: () => { this.clear(); this.go(q); open(null) } }, n))), change = h('section.change.panel', { hidden: true, 'aria-label': 'Change the faculty' })
    const b1 = h<HTMLButtonElement>('button', { type: 'button', 'aria-expanded': 'false', onclick: () => open(places.hidden ? places : null) }, 'Go to a place'), b2 = h<HTMLButtonElement>('button', { type: 'button', 'aria-expanded': 'false', onclick: () => open(change.hidden ? change : null) }, 'Change the faculty')
    const open = (p: HTMLElement | null) => { places.hidden = p !== places; change.hidden = p !== change; b1.setAttribute('aria-expanded', String(p === places)); b2.setAttribute('aria-expanded', String(p === change)) }; u.open = (n: 'change' | null) => open(n && change)
    u.days = choice('Day', DAYS.map((d, i) => [i, d.slice(0, 3)] as [number, string]), 0, i => this.setDay(i)); u.status = h('span', { role: 'status' }); u.effect = h('div.effect'); u.repeat = h('div')
    const w: any = {}, reset = () => { this.over = {}; w.shift.set(0); w.scale.set(1); w.att.set(1); w.sell.set(o.sellers); w.keep.set(false); w.date.value = o.date; this.ui.repeat.replaceChildren(); this.simulate() }; u.shift = (m: number) => { w.shift.set(m); this.set({ shift: m, shifted: m ? this.f.half : [] }) }; u.reset = reset
    w.shift = slider('Later start for half of the students', [0, 45, 5], 0, v => v ? `${v} min` : 'none', v => this.set({ shift: v, shifted: v ? this.f.half : [] })); w.scale = slider('Number of students', [.8, 1.3, .05], 1, pct, v => this.set({ scale: v })); w.att = slider('Attendance, compared with today', [.6, 1.1, .05], 1, pct, v => this.set({ attendance: { L: Math.min(1, o.attendance.L * v), TD: Math.min(1, o.attendance.TD * v), TP: Math.min(1, o.attendance.TP * v) } })); w.sell = slider('Sellers at the kiosk', [1, 4, 1], o.sellers, String, v => this.set({ sellers: v }))
    w.keep = toggle('Give each group rooms that are close together', false, v => this.set({ keep_rooms: v })); w.date = h<HTMLInputElement>('input', { type: 'date', value: o.date, min: '2026-09-20', max: '2027-01-31', onchange: () => w.date.value && this.set({ date: w.date.value }) })
    change.append(h('p', {}, 'Both days use the same random numbers, so a difference comes from your change.'), u.days, w.shift, w.scale, w.att, w.sell, w.keep, h('label.select.row', {}, h('span', {}, 'Week of the date (prayer times, sun)'), w.date), u.effect, u.repeat, h('div.row', {}, h('button.primary', { type: 'button', onclick: (e: Event) => this.repeat(e.currentTarget as HTMLButtonElement) }, 'Repeat 10 days'), h('button.quiet', { type: 'button', onclick: reset }, 'Back to today'), u.status))
    const tools = h('div.tools', {}, b1, places, b2, change, h('button', { type: 'button', onclick: () => { open(null); this.track(this.someone()); if (!this.playing) this.play(true) } }, 'Follow a student'), h('button', { type: 'button', onclick: () => { open(null); this.startWalk() } }, 'Walk inside'), u.tour = h('button', { type: 'button' }, 'Guided tour'))
    u.icon = s('path', { d: ICON.play }); u.play = h('button.play', { type: 'button', 'aria-label': 'Play', onclick: () => this.play() }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, u.icon)); u.clock = h('strong', {}, '08:00'); u.date = h('span'); u.curve = h('div.curve', { tabindex: 0, role: 'slider', 'aria-label': 'Time of the day', 'aria-valuemin': START, 'aria-valuemax': END })
    u.speed = choice('Speed', [[1 / 60, '1×'], [1 / 3, '20×'], [1, '60×'], [5, '300×']], 1, v => { this.rate = v }, 'speed'); u.live = { present: h('b'), corridor: h('b'), garden: h('b') }
    const foot = h('footer.day', {}, h('div.hour', {}, u.play, h('div', {}, u.clock, u.date)), u.curve, h('div.live', {}, h('div', {}, 'Inside', u.live.present), h('div', {}, 'Walking or waiting', u.live.corridor), h('div.extra', {}, 'In the garden', u.live.garden), u.speed))
    const scrub = (e: PointerEvent) => { const r = u.curve.getBoundingClientRect(); this.seek(START + (e.clientX - r.left - 8) / (r.width - 16) * (END - START)) }; u.curve.addEventListener('pointerdown', (e: PointerEvent) => { u.curve.setPointerCapture(e.pointerId); scrub(e); u.curve.onpointermove = scrub }); u.curve.addEventListener('pointerup', () => { u.curve.onpointermove = null }); u.curve.addEventListener('keydown', (e: KeyboardEvent) => { const k = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[e.key]; if (k) { this.seek(this.t + k); e.preventDefault() } })
    u.card = h('section.card.panel', { hidden: true, 'aria-live': 'polite' }); u.hint = h('div.hint.panel', { hidden: true }, h('span.keys', {}, 'W A S D to walk, drag or ← → to look around, Shift to run, Esc to leave'), h('span.touch', {}, 'Drag to look around'), h('button.touch', { type: 'button', onpointerdown: () => this.walk.forward(true), onpointerup: () => this.walk.forward(false), onpointerleave: () => this.walk.forward(false), oncontextmenu: (e: Event) => e.preventDefault() }, 'Hold to walk'), h('button.quiet', { type: 'button', onclick: () => this.walk.stop() }, 'Leave')); addEventListener('keydown', (e: KeyboardEvent) => { if (e.code === 'Space' && !/INPUT|BUTTON|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); this.play() } })
    root.append(h('header.brand', {}, h('b', { lang: 'ar', dir: 'rtl' }, 'كلية العلوم'), h('span', {}, 'Faculty of Sciences, Sétif 1')), lift, tools, u.card, u.hint, foot); new ResizeObserver(() => this.day && this.drawCurve()).observe(u.curve)
  }
  get tourButton(): HTMLButtonElement { return this.ui.tour }
  shift(m: number) { this.ui.shift(m) }
  reset() { this.ui.reset() }
  private scale() { const e = this.ui.scale as HTMLElement, p = this.paint; e.hidden = p === 'none'; if (p === 'none') return; const stops = Array.from({ length: 24 }, (_, i) => '#' + roomColor(p, p === 'people' ? i / 23 : 420 + i / 23 * 3580).getHexString()).join(); e.replaceChildren(h('i', { style: `background:linear-gradient(90deg,${stops})` }), h('div', {}, ...(p === 'people' ? ['empty', 'full'] : ['420', '1000', '4000 ppm']).map(x => h('span', {}, x)))) }
  private drawCurve() {
    const e = this.ui.curve as HTMLElement, W = e.clientWidth, H = e.clientHeight; if (!W) return; const y = this.day.series.present, b = this.base.series.present, max = Math.max(...y, ...b) * 1.12, X = (i: number) => 8 + i / (MINUTES - 1) * (W - 16), Y = (v: number) => H - 24 - v / max * (H - 40), area = `${line(y, X, Y, 2)}L${X(MINUTES - 1)},${Y(0)}L8,${Y(0)}Z`
    const g = s('svg', { 'aria-hidden': 'true' }), clip = this.ui.clip = s('rect', { x: 0, y: 0, width: 0, height: H }); g.append(s('defs', {}, s('clipPath', { id: 'past' }, clip)))
    this.f.slots.forEach((q, i) => { if (i % 2 === 0) g.append(s('rect', { x: X(q[0] - START), width: X(q[1] - START) - X(q[0] - START), y: 0, height: H - 24, fill: '#e6ebec' })) })
    g.append(s('path', { d: area, fill: '#b9cde2' }), s('path', { d: area, fill: '#1f63b0', 'clip-path': 'url(#past)' })); if (this.base !== this.day) g.append(s('path', { d: line(b, X, Y, 2), fill: 'none', stroke: '#c07a1e', 'stroke-width': 2, 'stroke-dasharray': '4 3' }), s('text', { x: X(MINUTES - 1), y: 14, 'text-anchor': 'end' }, 'dashed: today'))
    this.day.prayers.slice(0, 2).forEach((p, i) => { const x = X(p - START); g.append(s('line', { x1: x, x2: x, y1: 4, y2: H - 24, stroke: '#1e5a4b', 'stroke-width': 1.5 }), s('text', { x: x + 5, y: 14, style: 'fill:#1e5a4b' }, i ? 'Asr' : 'Dhuhr')) })
    for (let m = 480; m <= 1080; m += W < 520 ? 120 : 60) g.append(s('text', { x: X(m - START), y: H - 7, 'text-anchor': m === 1080 ? 'end' : 'middle' }, clock(m))); g.append(this.ui.head = s('g', {}, s('line', { y1: 0, y2: H - 22, stroke: '#12283d', 'stroke-width': 2 }), s('rect', { x: -5, y: 0, width: 10, height: 7, rx: 1.5, fill: '#c58a2c' })))
    this.ui.X = X; e.replaceChildren(g); this.dirty = 2
  }
  private effect() {
    const e = this.ui.effect as HTMLElement, a = this.base.kpi, b = this.day.kpi, same = a === b, n = (v: number, d: number) => d ? v.toFixed(d) : whole(v)
    e.replaceChildren(table(same ? ['One simulated day', 'Today'] : ['One simulated day', 'Today', 'Changed'], MEASURES.map(([k, t, d]) => same ? [t, n(a[k], d)] : [t, n(a[k], d), n(b[k], d)]), [1, 2]))
  }
  private async repeat(btn: HTMLButtonElement) {
    const over = { ...this.over }, d = this.dayIndex, box = this.ui.repeat as HTMLElement, id = this.job; if (!Object.keys(over).length) { box.replaceChildren(h('p', {}, 'Change something first, then repeat.')); return }
    btn.disabled = true; let done = 0; const R = 10, tick = <T>(x: T) => { this.ui.status.textContent = `${++done} of ${2 * R}`; return x }, runs = await Promise.all(Array.from({ length: R }, (_, k) => Promise.all([this.runner.day(d, k, {}, false).then(tick), this.runner.day(d, k, over, false).then(tick)]))); btn.disabled = false; this.ui.status.textContent = ''; if (id !== this.job) return
    box.replaceChildren(table([`Change on ${DAYS[d]}, ${R} pairs of days`, '95% interval'], MEASURES.map(([k, t, dg]) => { const [m, e] = interval(runs.map(([x, y]) => y.kpi[k] - x.kpi[k])), f = (v: number) => dg ? v.toFixed(dg) : whole(v), sure = Math.abs(m) > e; return [t, sure ? `${m > 0 ? '+' : '−'}${f(Math.abs(m))} ± ${f(e)}` : 'no clear effect'] }), [1])); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  private numbers(m: number) {
    const u = this.ui, q = this.day.series; u.clock.textContent = clock(this.t); u.date.textContent = DAYS[this.dayIndex]; u.live.present.textContent = whole(q.present[m]); u.live.corridor.textContent = whole(q.corridor[m]); u.live.garden.textContent = whole(q.garden[m])
    if (u.head) { const x = u.X(this.t - START); u.head.setAttribute('transform', `translate(${x},0)`); u.clip.setAttribute('width', x); u.curve.setAttribute('aria-valuenow', Math.round(this.t)); u.curve.setAttribute('aria-valuetext', `${clock(this.t)}, ${q.present[m]} students inside`) } this.card(m)
  }
}
