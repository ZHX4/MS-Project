import * as THREE from 'three'
import { at, BC, CEILING, COLUMNS, DE, ELBOW, FIXTURES, inside, KIOSK, LANDINGS, Layout, levelY, LEVEL, LIBRARY, local, MACHINES, OLD_LIBRARY, RECEPTION, SERVICES, STAIRS, TOWER_ROOMS, WAYS, NODES, type Service, type Cell, type Front, type P2, type P3 } from './layout'
import { segment } from './plan'
import type { Materials } from './materials'
import { crown } from './nature'
import { drawOpening } from './parts'
import { dice, many, Mesher, prop, type Piece, type Spot3 } from './mesher'

type Key = 'low' | 'mid' | 'high'
type Sets = Record<string, Spot3[]>
const wood = '#c99a62', pale = '#ece7da', red = '#8c2f33', black = '#26282b', grey = '#8d9092', white = '#f4f2ec'
const OUT = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as Record<string, P2>

/** Furniture that is drawn many times.  Somebody on a chair looks to -z, like a person with turn 0. */
export function furniture() {
  const chair: Piece[] = [{ box: [.4, .03, .38], at: [0, .455, .02], color: wood }, { box: [.38, .24, .025], at: [0, .8, .2], rot: [.12, 0, 0], color: wood }, ...[-.17, .17].flatMap(x => [{ box: [.025, .92, .025], at: [x, .46, .2], color: black }, { box: [.025, .45, .025], at: [x, .23, -.14], color: black }, { box: [.025, .025, .36], at: [x, .02, .03], color: black }] as Piece[])]
  const props: Record<string, THREE.BufferGeometry> = {
    classroom: prop([...chair, { box: [.56, .035, .38], at: [0, .74, -.42], color: wood }, { box: [.56, .02, .3], at: [0, .6, -.42], color: '#a87c4c' }, ...[-.25, .25].flatMap(x => [{ box: [.03, .72, .03], at: [x, .36, -.42], color: black }, { box: [.03, .03, .36], at: [x, .015, -.42], color: black }] as Piece[])]),
    computer_lab: prop([...chair, { box: [.64, .035, .6], at: [0, .74, -.55], color: pale }, { box: [.03, .72, .5], at: [.3, .36, -.55], color: black }, { box: [.64, .4, .02], at: [0, .5, -.82], color: '#d7d2c4' }, { box: [.47, .29, .025], at: [0, 1.03, -.68], color: black }, { box: [.44, .26, .006], at: [0, 1.03, -.664], color: '#4f94d8' }, { box: [.2, .06, .005], at: [-.08, 1.08, -.66], color: '#e9f1f8' }, { box: [.05, .14, .05], at: [0, .83, -.7], color: black }, { box: [.2, .015, .14], at: [0, .765, -.7], color: black }, { box: [.4, .02, .13], at: [-.03, .77, -.44], color: '#3b3d40' }, { box: [.06, .025, .1], at: [.24, .77, -.44], color: '#3b3d40' }, { box: [.17, .4, .4], at: [.2, .21, -.6], color: '#33363a' }]),
    stool: prop([{ cyl: [.17, .17, .035, 12], at: [0, .455, 0], color: wood }, ...[0, 1, 2, 3].map(i => ({ box: [.025, .45, .025] as P3, at: [.12 * Math.cos(i * 1.57 + .78), .225, .12 * Math.sin(i * 1.57 + .78)] as P3, color: red })), { cyl: [.14, .14, .015, 10], at: [0, .16, 0], color: red }]),
    // folding seat of the amphitheatres: the desk belongs to the row in front of it
    amphi: prop([{ box: [.42, .05, .36], at: [0, .445, 0], color: '#7d2b2c' }, { box: [.42, .42, .045], at: [0, .74, .2], rot: [.14, 0, 0], color: '#8f3334' }, { box: [.04, .44, .3], at: [.21, .22, .04], color: '#3a3c40' }]),
    teacher: prop([{ box: [1.5, .045, .7], at: [0, .76, 0], color: '#7a4a30' }, { box: [1.4, .62, .03], at: [0, .43, .26], color: '#7a4a30' }, ...[-.7, .7].map(x => ({ box: [.04, .74, .62] as P3, at: [x, .37, 0] as P3, color: '#5e3824' })), { box: [.42, .28, .5], at: [.45, .58, -.03], color: '#8a5638' }, { box: [.34, .02, .24], at: [-.3, .79, .02], color: black }, { box: [.34, .22, .015], at: [-.3, .9, .15], rot: [.25, 0, 0], color: black }]),
    teacherSmall: prop([{ box: [1, .045, .6], at: [0, .76, 0], color: '#7a4a30' }, { box: [.94, .6, .03], at: [0, .44, .22], color: '#7a4a30' }, ...[-.46, .46].map(x => ({ box: [.04, .74, .54] as P3, at: [x, .37, 0] as P3, color: '#5e3824' })), { box: [.3, .02, .22], at: [0, .79, .02], color: black }]),
    chair: prop(chair),
    rug: prop([{ box: [.56, .012, 1.05], at: [0, 0, 0], color: '#1e5a4b' }, { box: [.44, .016, .9], at: [0, 0, 0], color: '#c8925a' }, { box: [.36, .02, .76], at: [0, 0, 0], color: '#22604f' }, { box: [.14, .023, .3], at: [0, 0, -.18], color: '#d9b57a' }]),
    shelf: prop([{ box: [1, 2, .04], at: [0, 1, 0], color: '#23478a' }, ...[-.49, .49].map(x => ({ box: [.03, 2.05, .5] as P3, at: [x, 1.02, 0] as P3, color: '#2b56a0' })), ...[.08, .5, .92, 1.34, 1.76].flatMap((y, i) => [{ box: [1, .025, .5], at: [0, y, 0], color: '#2b56a0' }, ...[-1, 1].flatMap(s => [-.36, -.18, 0, .18, .36].map((x, j) => ({ box: [.165, .2 + ((i * 3 + j * 5 + s + 7) % 5) * .022, .17], at: [x, y + .13, s * .13], color: ['#c9553f', '#e3cf9d', '#4f8a5e', '#7c6aa8', '#d8d6cf', '#33588f', '#b98a3e'][(i * 2 + j * 3 + s + 7) % 7] })))] as Piece[])]),
    table: prop([{ box: [1.6, .045, .9], at: [0, .74, 0], color: wood }, ...[-.72, .72].flatMap(x => [-.36, .36].map(z => ({ box: [.05, .72, .05] as P3, at: [x, .36, z] as P3, color: black }))), { box: [.3, .03, .22], at: [-.35, .775, .1], rot: [0, .3, 0], color: '#c9553f' }, { box: [.26, .02, .2], at: [.4, .77, -.12], rot: [0, -.4, 0], color: '#f0ede4' }]),
    bench: prop([{ box: [1.7, .05, .42], at: [0, .44, .02], color: '#9a6b42' }, { box: [1.7, .34, .035], at: [0, .72, -.2], rot: [-.14, 0, 0], color: '#9a6b42' }, ...[-.72, .72].flatMap(x => [{ box: [.05, .42, .05], at: [x, .21, .18], color: black }, { box: [.05, .85, .05], at: [x, .43, -.2], color: black }, { box: [.05, .04, .42], at: [x, .4, 0], color: black }] as Piece[])]),
    plant: prop([{ cyl: [.24, .17, .34, 14], at: [0, .19, 0], color: '#c0371f' }, { cyl: [.27, .27, .06, 14], at: [0, .37, 0], color: '#d2452a' }, { cyl: [.2, .2, .04, 12], at: [0, .02, 0], color: '#a8301a' }, { cyl: [.22, .22, .02, 10], at: [0, .39, 0], color: '#4a3524' }, { cyl: [.015, .022, .7, 5], at: [0, .74, 0], color: '#5f6b3a' }]),
    // noticeboard with a blue frame and red extinguisher, both from the photograph of the corridor; the wall is behind them at +z
    notice: prop([{ box: [1.5, 1.05, .04], at: [0, 1.55, -.02], color: '#1f4a9a' }, { box: [1.38, .93, .02], at: [0, 1.55, -.045], color: '#a98d55' }, ...[[-.45, 1.72], [-.1, 1.62], [.3, 1.75], [-.35, 1.32], [.12, 1.27], [.48, 1.36]].map(([x, y], i) => ({ box: [.21, .29, .008] as P3, at: [x, y, -.058] as P3, color: ['#f7f5ef', '#f7f5ef', '#f3e9b8', '#f7f5ef', '#dbe8f4', '#f7f5ef'][i] }))]),
    fire: prop([{ cyl: [.08, .08, .5, 12], at: [0, 1.15, -.11], color: '#c8201c' }, { ball: [.08, 1], at: [0, 1.4, -.11], color: '#c8201c' }, { cyl: [.025, .025, .12, 8], at: [0, 1.5, -.11], color: black }, { box: [.13, .03, .04], at: [.03, 1.56, -.11], color: black }, { cyl: [.012, .012, .42, 5], at: [.1, 1.32, -.12], rot: [0, 0, .15], color: black }, { box: [.2, .2, .01], at: [0, 1.95, -.01], color: '#d8332c' }]),
    plate: prop([{ box: [.3, .2, .02], at: [0, 0, -.01], color: '#1c2f45' }, { box: [.2, .04, .006], at: [0, .03, -.022], color: white }, { box: [.13, .025, .006], at: [0, -.035, -.022], color: white }]),
    tube: prop([{ box: [1.25, .05, .16], at: [0, 0, 0], color: '#ffffff' }]),
    projector: prop([{ cyl: [.02, .02, .5, 6], at: [0, .3, 0], color: grey }, { box: [.34, .12, .28], at: [0, 0, 0], color: '#2a2c2f' }, { cyl: [.045, .045, .05, 10], at: [.08, 0, -.15], rot: [Math.PI / 2, 0, 0], color: '#7fa6c4' }]),
    scope: prop([{ box: [.34, .24, .3], at: [0, .12, 0], color: '#dfe2dd' }, { box: [.17, .13, .01], at: [-.06, .14, .152], color: '#1f5a4a' }, ...[0, 1, 2].map(i => ({ cyl: [.016, .016, .03, 7] as [number, number, number, number], at: [.1, .07 + i * .06, .155] as P3, rot: [Math.PI / 2, 0, 0] as P3, color: black }))]),
    flask: prop([{ cyl: [.025, .085, .15, 10], at: [0, .08, 0], color: '#a8d0dc' }, { cyl: [.022, .022, .08, 8], at: [0, .19, 0], color: '#c4e0e8' }, { cyl: [.05, .05, .13, 10], at: [.2, .065, .05], color: '#e7c65c' }, { cyl: [.03, .03, .2, 8], at: [-.2, .1, .03], color: '#7e2f25' }]),
    doorLeaf: prop([{ box: [.98, 2.15, .045], at: [.49, 1.08, 0], color: '#f0ede4' }, ...[[.26, 1.72], [.72, 1.72], [.26, 1.12], [.72, 1.12], [.26, .48], [.72, .48]].map(([x, y]) => ({ box: [.36, y === .48 ? .62 : .5, .06] as P3, at: [x, y, 0] as P3, color: '#ddd8cb' })), { box: [.05, .16, .09], at: [.9, 1.02, 0], color: grey }, { box: [.12, .025, .13], at: [.86, 1.05, 0], color: grey }]),
    basin: prop([{ box: [.5, .16, .42], at: [0, .84, .21], color: white }, { box: [.38, .02, .28], at: [0, .925, .22], color: '#cfd6d8' }, { cyl: [.05, .07, .76, 8], at: [0, .38, .14], color: white }, { box: [.03, .14, .03], at: [0, .98, .06], color: grey }, { box: [.03, .03, .13], at: [0, 1.05, .11], color: grey }, { box: [.46, .62, .015], at: [0, 1.6, .01], color: '#a9c3cc' }]),
    wc: prop([{ cyl: [.2, .15, .4, 12], at: [0, .2, .38], color: white }, { cyl: [.21, .21, .03, 12], at: [0, .41, .38], color: '#e4e2da' }, { box: [.38, .36, .17], at: [0, .6, .09], color: white }]),
    clerk: prop([{ box: [1.4, .045, .7], at: [0, .74, 0], color: wood }, { box: [1.3, .6, .03], at: [0, .43, -.28], color: '#a87c4c' }, { box: [.46, .29, .03], at: [.25, 1.03, -.12], color: black }, { box: [.05, .14, .05], at: [.25, .83, -.12], color: black }, { box: [.3, .06, .22], at: [-.4, .79, 0], color: '#f3f1ea' }, ...chair.map(q => ({ ...q, at: [q.at[0], q.at[1], q.at[2] + .62] as P3 }))]),
    rack: prop([{ box: [.66, 2, .9], at: [0, 1, .45], color: '#1d2024' }, ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ box: [.58, .16, .02] as P3, at: [0, .3 + i * .21, .91] as P3, color: i % 3 ? '#33383f' : '#454c55' })), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ box: [.05, .025, .01] as P3, at: [-.2 + (i * 3 % 5) * .03, .3 + i * .21, .925] as P3, color: i % 2 ? '#46e07a' : '#4aa8ff' }))]),
    fern: prop([{ ball: [.12, 1], at: [0, .08, 0], color: '#3d5b30' }, ...Array.from({ length: 16 }, (_, i) => ({ box: [.045, .62, .012] as P3, at: [.17 * Math.cos(i * 2.4), .34, .17 * Math.sin(i * 2.4)] as P3, rot: [.45 * Math.sin(i * 2.4), i, -.45 * Math.cos(i * 2.4)] as P3, color: ['#4f7f3d', '#3e6a34', '#6a9648', '#578544'][i % 4] }))]),
    cabinet: prop([{ box: [.9, 1.9, .42], at: [0, .95, .21], color: '#b9bdb8' }, { box: [.01, 1.8, .01], at: [0, .95, .425], color: '#6e726e' }, { box: [.02, .16, .03], at: [.05, 1, .43], color: black }, { box: [.02, .16, .03], at: [-.05, 1, .43], color: black }]),
  }
  return props
}

/** Box in the frame of a teaching wall: distance t from the wall, v along it. */
const fbox = (W: Mesher, m: THREE.Material, f: Front, t0: number, t1: number, v0: number, v1: number, y0: number, y1: number, top = m, under = false) => W.prism(m, [at(f, t0, v0), at(f, t1, v0), at(f, t1, v1), at(f, t0, v1)], y0, y1, top, under)
/** The part of an outline between two distances from the teaching wall. */
function slice(p: P2[], f: Front, t0: number, t1: number): P2[] {
  let q = p; for (const [t, s] of [[t0, 1], [t1, -1]]) { const out: P2[] = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length], da = (local(f, a)[0] - t) * s, db = (local(f, b)[0] - t) * s; if (da >= 0) out.push(a); if (da * db < 0) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]) } }); q = out } return q
}
/** Free depth between the back of a room and the outer wall of its block. */
function reach(c: Cell) { const p = c.block === 'bc' ? BC : DE, o = OUT[c.side], along = c.side === 'n' || c.side === 's'; const ray = (q: P2) => { for (let e = 0; e < 2.6; e += .05) if (!inside([q[0] - o[0] * e, q[1] - o[1] * e], p)) return e; return 9 }
  const x = c.side === 'e' ? c.x0 : c.x1, z = c.side === 's' ? c.z0 : c.z1, a = ray(along ? [c.x0 + .05, z] : [x, c.z0 + .05]), b = ray(along ? [c.x1 - .05, z] : [x, c.z1 - .05]); return Math.max(a, b) < 2.5 ? Math.min(a, b) : 0 }

/** Star of marble in the floor. */
const starFloor = (W: Mesher, m: Materials, x: number, z: number, r: number) => W.quad(m.mosaic, [x - r, .03, z + r], [x + r, .03, z + r], [x + r, .03, z - r], [x - r, .03, z - r], [0, 0, 1, 0, 1, 1, 0, 1])

export function buildRooms(l: Layout, m: Materials, M: Record<string, Mesher>, g: Record<string, THREE.Object3D>, furn: Record<Key, THREE.Object3D>) {
  const sets: Record<Key, Sets> = { low: {}, mid: {}, high: {} }, lights: Record<Key, Spot3[]> = { low: [], mid: [], high: [] }, r = dice(41), layer = (c: Cell): Key => c.floor < 0 ? 'low' : c.floor ? 'high' : 'mid'
  const add = (k: Key, n: string, s: Spot3) => (sets[k][n] ??= []).push(s), solid = (W: Mesher, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => { W.solid.push([x0, z0, x1, z0, y0, y1], [x1, z0, x1, z1, y0, y1], [x1, z1, x0, z1, y0, y1], [x0, z1, x0, z0, y0, y1]) }
  /** A wall from a to b with an opening for a door at d. */
  const doorWall = (W: Mesher, a: P2, b: P2, d: P2, half: number, y: number, top: number, bottom = y) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], p: P2 = [d[0] - u[0] * half, d[1] - u[1] * half], q: P2 = [d[0] + u[0] * half, d[1] + u[1] * half]
    const t = Math.min(top, LEVEL); if (top > t) W.wall(m.stucco, a, b, y + t, y + top, .14, m.cut)
    for (const [u0, u1] of [[a, p], [q, b]]) W.wall(m.partition, u0, u1, bottom, y + 2.2, .14, m.cut); W.wall(m.partition, a, b, y + 2.2, y + t, .14, m.cut)
    for (const s of [p, q]) W.box(m.frame, s[0] - .055 - Math.abs(u[1]) * .04, y, s[1] - .055 - Math.abs(u[0]) * .04, s[0] + .055 + Math.abs(u[1]) * .04, y + 2.24, s[1] + .055 + Math.abs(u[0]) * .04)
    return [p, q, u] as const
  }
  /** Leaf that stands open into the room, hinged at h; e points along the closed door, n into the room. */
  const leaf = (k: Key, h: P2, e: P2, n: P2, y: number, open = 1.42) => { const x = Math.cos(open) * e[0] + Math.sin(open) * n[0], z = Math.cos(open) * e[1] + Math.sin(open) * n[1]; add(k, 'doorLeaf', { at: [h[0] + n[0] * .06, y, h[1] + n[1] * .06], turn: Math.atan2(-z, x) }) }
  /** Something on a wall: p on the wall, n away from it. */
  const hang = (k: Key, name: string, p: P2, n: P2, y: number) => add(k, name, { at: [p[0] + n[0] * .075, y, p[1] + n[1] * .075], turn: Math.atan2(-n[0], -n[1]) })

  for (const [i, c] of l.cells.entries()) {
    const k = layer(c), W = M[k], y = levelY(c.floor), f = c.front, o = c.out, along = c.side === 'n' || c.side === 's', amphi = c.kind === 'amphi', w = along ? c.x1 - c.x0 : c.z1 - c.z0, xm = (c.x0 + c.x1) / 2, zm = (c.z0 + c.z1) / 2
    // ---- walls: the corridor side has the door; the back opens to the windows of the block
    const back = c.cut ? 0 : reach(c), x0 = c.x0 - (c.side === 'e' ? back : 0), x1 = c.x1 + (c.side === 'w' ? back : 0), z0 = c.z0 - (c.side === 's' ? back : 0), z1 = c.z1 + (c.side === 'n' ? back : 0), base = amphi ? c.rows!.stage - .1 : y, top = amphi ? 6.4 : CEILING
    const sides: Record<string, [P2, P2]> = { n: [[x0, z0], [x1, z0]], s: [[x1, z1], [x0, z1]], w: [[x0, z1], [x0, z0]], e: [[x1, z0], [x1, z1]] }, behind = { n: 's', s: 'n', e: 'w', w: 'e' }[c.side]
    if (c.cut) c.p.forEach((a, j) => {
      const b = c.p[(j + 1) % c.p.length]; if (segment(...c.door, a, b) > .08) { W.wall(amphi ? m.stucco : m.partition, a, b, base, y + top, .14, m.cut); return }
      const [p, q, u] = doorWall(W, a, b, c.door, amphi ? .9 : .5, y, top, amphi ? -.3 : y), n: P2 = [-o[0], -o[1]], P = (d: number): P2 => [c.door[0] + u[0] * d, c.door[1] + u[1] * d], L = Math.hypot(b[0] - a[0], b[1] - a[1]), half = L / 2
      leaf(k, p, [u[0], u[1]], n, y); if (amphi) { leaf(k, q, [-u[0], -u[1]], n, y); hang(k, 'plate', P(1.3), o, y + 1.72); if (half > 3) { hang(k, 'notice', P(-2.4), o, y); hang(k, 'fire', P(1.9), o, y) } } else hang(k, 'plate', P(.72), o, y + 1.72)
    })
    else for (const [s, [a, b]] of Object.entries(sides)) {
      if (s === c.side) {
        const [p, q, u] = doorWall(W, a, b, c.door, .5, y, top, y), n: P2 = [-o[0], -o[1]], first = (along ? p[0] : p[1]) < (along ? q[0] : q[1]) ? p : q, e: P2 = first === p ? [u[0], u[1]] : [-u[0], -u[1]]
        leaf(k, first, e, n, y)
        const P = (d: number): P2 => along ? [c.x0 + d, c.door[1]] : [c.door[0], c.z0 + d], md = along ? c.door[0] - c.x0 : c.door[1] - c.z0, end = md > w / 2 ? 1 : w - 1.25
        if (Math.abs(md - w) > 1.1) hang(k, 'plate', P(md + .82), o, y + 1.72); else hang(k, 'plate', P(md - .82), o, y + 1.72); if (w > 4.4 && Math.abs(end - md) > 1.4) hang(k, 'notice', P(end), o, y); if (i % 3 === 0 && w > 5 && w - md > 3) hang(k, 'fire', P(md + 1.55), o, y)
      } else if (!(s === behind && back)) W.wall(m.partition, a, b, base, y + top, .14, m.cut)
    }
    const area = (t: number, v: number, n: string, turn = f.turn) => { const p = at(f, t, v); add(k, n, { at: [p[0], y, p[1]], turn }) }
    // ---- amphitheatre: the stage below, across the outer corner or along the outer wall; rows up to the flat aisle at the doors and behind it
    if (amphi) {
      const R = c.rows!, S = R.stage, wide = f.v1 > 4, [, bw] = f.board, hw = wide ? 3.6 : 2.15
      const floor = (t0: number, t1: number, h: number, from: number) => { const p = slice(c.p, f, t0, t1); if (p.length < 3) return; W.slab(m.terrazzo, p, h); const v = p.map(q => local(f, q)).filter(q => Math.abs(q[0] - t0) < .01).map(q => q[1]); if (h > from + .01 && v.length > 1) { const a = at(f, t0, Math.min(...v)), b = at(f, t0, Math.max(...v)); W.quad(m.nosing, [b[0], from, b[1]], [a[0], from, a[1]], [a[0], h, a[1]], [b[0], h, b[1]]); W.quad(m.nosing, [a[0], from, a[1]], [b[0], from, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]) } }
      floor(-3, R.first, S, S); let was = S; for (const q of R.list) { const flat = q.t > R.flat[0]; floor(q.t, q.t + .85, q.y, flat && q.y < .15 ? 0 : was); was = q.y } floor(R.flat[0], Math.min(R.flat[1], f.depth + .1), 0, -.001); { const l = R.list[R.list.length - 1]; if (l.t > R.flat[0]) floor(l.t + .85, f.depth + .2, l.y, l.y) }
      // board wall, lit from above; the corner behind it stays closed
      if (!wide) W.wall(m.stucco, at(f, 0, -2.3), at(f, 0, 2.3), S, 6.4, .12, m.cut); fbox(W, m.stage, f, .07, 2.7, -hw, hw, S, S + .18)
      fbox(W, m.woodPanel, f, .06, .12, wide ? -8.6 : -2.1, wide ? 8.6 : 2.1, S, S + 1); fbox(W, m.aluminium, f, .07, .13, -bw / 2 - .07, bw / 2 + .07, S + 1.08, S + 2.56); for (const s of [-1, 1]) fbox(W, m.board, f, .12, .15, s < 0 ? -bw / 2 : .03, s < 0 ? -.03 : bw / 2, S + 1.15, S + 2.49); fbox(W, m.aluminium, f, .13, .24, -bw / 2, bw / 2, S + 1.06, S + 1.1)
      fbox(W, m.iron, f, .07, .2, -2.05, 2.05, S + 4.82, S + 4.96); fbox(W, m.screen, f, .1, .12, -1.95, 1.95, S + 2.8, S + 4.85); for (const s of [-1, 1]) fbox(W, m.iron, f, .3, .6, s * (hw + (wide ? 1 : .15)) - .16, s * (hw + (wide ? 1 : .15)) + .16, S + 3.1, S + 3.8)
      fbox(W, m.wood, f, 1.75, 2.4, -1.5, 1.1, S + .9, S + .95); fbox(W, m.woodPanel, f, 2.3, 2.35, -1.45, 1.05, S + .18, S + .9); for (const v of [-1.45, 1]) fbox(W, m.wood, f, 1.8, 2.3, v, v + .05, S + .18, S + .9)
      fbox(W, m.woodPanel, f, 1.8, 2.25, hw - .65, hw - .1, S + .18, S + 1.2); fbox(W, m.iron, f, 2, 2.02, hw - .39, hw - .37, S + 1.2, S + 1.55); { const q = [at(f, 1.75, -1.5), at(f, 2.4, -1.5), at(f, 2.4, 1.1), at(f, 1.75, 1.1)]; q.forEach((a, j) => W.solid.push([...a, ...q[(j + 1) % 4], S, S + 1])) }
      // wood along the walls, row by row
      c.p.forEach((a, j) => { const b = c.p[(j + 1) % c.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / .85), e: P2 = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], s = inside([(a[0] + b[0]) / 2 + e[0] * .3, (a[1] + b[1]) / 2 + e[1] * .3], c.p) ? 1 : -1, P = (t: number): P2 => [a[0] + (b[0] - a[0]) * t + e[0] * s * .1, a[1] + (b[1] - a[1]) * t + e[1] * s * .1]; for (let q = 0; q < n; q++) { const p = P(q / n), r = P((q + 1) / n), x = (p[0] + r[0]) / 2, z = (p[1] + r[1]) / 2; if (Math.hypot(x - c.door[0], z - c.door[1]) < 1.35 || local(f, [x, z])[0] < .3) continue; const h = Layout.step(c, x, z), keep = W.solid.length; W.wall(m.woodPanel, p, r, h, h + 1.05, .05); W.wall(m.wood, p, r, h + 1.05, h + 1.1, .08); W.solid.length = keep } })
      for (const { t, y: h, seats } of R.list) seats.forEach((l, i) => { const s = i ? 1 : -1; for (const [a, b] of l) { const v0 = Math.min(s * a, s * b), v1 = Math.max(s * a, s * b); fbox(W, m.wood, f, t + .02, t + .37, v0, v1, h + .72, h + .76, m.wood, true); fbox(W, m.woodPanel, f, t + .03, t + .06, v0, v1, h + .12, h + .72); for (const v of [v0, v1]) fbox(W, m.iron, f, t + .06, t + .32, v - .02, v + .02, h, h + .72); W.solid.push([...at(f, t + .2, v0), ...at(f, t + .2, v1), h, h + .8]) } })
      for (const s of c.seats.slice(0, c.chairs)) add(k, 'amphi', { at: s.at, turn: s.turn }); for (let t = 2.4; t < f.depth - 1; t += 3.6) for (const s of [-1, 1]) for (let v = 2; v < R.reach(t, s) - .6; v += 4.4) { const p = at(f, t, s * v); lights[k].push({ at: [p[0], 6.42, p[1]], turn: f.turn, size: 1.3 }) }
      { const p = at(f, 7.4, 0); add(k, 'projector', { at: [p[0], 5.6, p[1]], turn: f.turn }) }
      continue
    }
    for (let a = c.x0 + 1.6; a < c.x1 - .8; a += 3.1) for (let b = c.z0 + 1.5; b < c.z1 - .8; b += 3) lights[k].push({ at: [a, y + 3.62, b], turn: 0 })
    if (c.kind === 'prayer') {
      W.slab(m.carpet, [[c.x0 + .08, c.z0 + .08], [c.x1 - .08, c.z0 + .08], [c.x1 - .08, c.z1 - .08], [c.x0 + .08, c.z1 - .08]], y + .012); for (const s of c.seats) add(k, 'rug', { at: [s.at[0], y + .02, s.at[2]], turn: s.turn })
      const along0 = along ? c.door[0] + 1.6 : c.door[1] + 1.6; for (let j = 0; j < 3; j++) { const a = along0 + j * .95; add(k, 'shoe', along ? { at: [a, y, c.door[1] - o[1] * .22], turn: c.side === 'n' ? 0 : Math.PI } : { at: [c.door[0] - o[0] * .22, y, a], turn: c.side === 'w' ? Math.PI / 2 : -Math.PI / 2 }) }
      continue
    }
    if (c.kind === 'library') {
      const q = LIBRARY(c), d = q.desk; for (const [x, z] of q.tables) { add(k, 'table', { at: [x, y, z] }); for (const [a, b] of [[-.42, -1], [.42, 1], [.42, -1], [-.42, 1]]) add(k, 'chair', { at: [x + a, y, z + b * .66], turn: b > 0 ? 0 : Math.PI }) }
      W.box(m.woodPanel, d.x0, y, d.z0, d.x1, y + 1.02, d.z1); W.box(m.wood, d.x0 - .05, y + 1.02, d.z0 - .05, d.x1 + .05, y + 1.07, d.z1 + .05); W.box(m.iron, d.x0 + .3, y + 1.07, d.z0 + .15, d.x0 + .75, y + 1.38, d.z0 + .19); solid(W, d.x0, d.z0, d.x1, d.z1, y, y + 1.1)
      for (const [x, z, t] of q.shelves) { add(k, 'shelf', { at: [x, y, z], turn: t }); const a = t ? .26 : .5, b = t ? .5 : .26; solid(W, x - a, z - b, x + a, z + b, y, y + 2) } for (const [x, z] of q.screens) add(k, 'computer_lab', { at: [x, y, z], turn: Math.PI }); continue
    }
    // ---- rooms with a board
    const [bv, bw] = f.board, half = f.v1, [, dv] = (() => { const x = c.door[0] - f.o[0], z = c.door[1] - f.o[1]; return [0, x * f.r[0] + z * f.r[1]] })(), far = dv > 0 ? -1 : 1, small = half < 4
    fbox(W, m.aluminium, f, .07, .1, bv - bw / 2 - .05, bv + bw / 2 + .05, y + .92, y + 2.23); fbox(W, m.screen, f, .09, .115, bv - bw / 2, bv + bw / 2, y + .97, y + 2.18); fbox(W, m.aluminium, f, .1, .17, bv - bw * .3, bv + bw * .3, y + .9, y + .925)
    area(.95, far * (half - (small ? .85 : 1.15)), small ? 'teacherSmall' : 'teacher'); if (!small) area(.38, far * (half - 1.15), 'chair', f.turn + Math.PI)
    if (c.kind === 'science_lab') {
      const wide = f.v1 - f.v0, isles = wide > 9 ? 3 : wide > 4.9 ? 2 : 1, n = Math.floor((f.depth - 2.95) / ELBOW), t0 = 2.35, t1 = 2.45 + n * ELBOW
      for (let j = 0; j < isles; j++) { const v = f.v0 + wide * (j + .5) / isles
        fbox(W, m.lab, f, t0, t1, v - .56, v + .56, y + .74, y + .8, m.lab, true); for (const s of [-1, 1]) { fbox(W, m.redMetal, f, t0, t1, v + s * .565 - .01, v + s * .565 + .01, y + .745, y + .785); fbox(W, m.lab, f, t0 + .1, t1 - .1, v + s * .22 - .01, v + s * .22 + .01, y + .1, y + .74) } fbox(W, m.lab, f, t0 + .2, t1 - .2, v - .11, v + .11, y + .8, y + 1.12); fbox(W, m.redMetal, f, t0 + .2, t1 - .2, v - .12, v + .12, y + 1.12, y + 1.14)
        for (let t = t0 + .05; t < t1; t += (t1 - t0 - .15) / 4) for (const s of [-1, 1]) fbox(W, m.redMetal, f, t, t + .05, v + s * .48 - .025, v + s * .48 + .025, y, y + .74)
        { const p = at(f, t0, v - .5), q = at(f, t1, v + .5); solid(W, Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), y, y + .85) }
        for (let t = t0 + .5; t < t1 - .3; t += 1.16) for (const s of [-1, 1]) { const p = at(f, t + r() * .3, v + s * .33); add(k, /Ph/.test(c.label) || r() > .6 ? 'scope' : 'flask', { at: [p[0], y + .8, p[1]], turn: Math.atan2(s * f.r[0], s * f.r[1]) }) } }
      for (const s of c.seats.slice(0, c.chairs)) if (s.posture === 2) add(k, 'stool', { at: s.at, turn: s.turn })
    } else { for (const s of c.seats.slice(0, c.chairs)) add(k, c.kind, { at: s.at, turn: s.turn }); if (c.kind === 'computer_lab' || i % 4 === 0) { const p = at(f, 3.1, bv); add(k, 'projector', { at: [p[0], y + 3.05, p[1]], turn: f.turn }) } }
    void xm; void zm
  }

  // ---- services: toilets, doctor, offices, and the parts that nobody has described
  const W = M.mid, key = (n: number): Key => n < 0 ? 'low' : n ? 'high' : 'mid', put = (n: number, name: string, x: number, z: number, turn = 0, up = 0) => add(key(n), name, { at: [x, levelY(n) + up, z], turn })
  const shut = (k: Key, p: P2, q: P2, n: P2, y: number, double = false) => { const u: P2 = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...u); leaf(k, p, [u[0] / L, u[1] / L], [n[0] * .3, n[1] * .3], y, 0); if (double) leaf(k, q, [-u[0] / L, -u[1] / L], [n[0] * .3, n[1] * .3], y, 0) }
  const SEALED = ['unknown', 'library']
  for (const s of SERVICES) {
    const k = key(s.floor), y = levelY(s.floor), w = M[k]
    s.p.forEach((a, i) => { const b = s.p[(i + 1) % s.p.length], d = s.door; if (s.kind === 'library' && (Math.max(a[1], b[1]) < 14.2 && Math.min(a[0], b[0]) < 175.1 || a[1] > 34.3 && b[1] > 34.3)) return
      if (d && segment(...d, a, b) < .06) { const [p, q, u] = doorWall(w, a, b, d, .5, y, CEILING), n: P2 = [-s.out[0], -s.out[1]]; if (SEALED.includes(s.kind)) { shut(k, p, q, n, y); w.solid.push([p[0], p[1], q[0], q[1], y, y + 2.2]) } else leaf(k, p, [u[0], u[1]], n, y, s.kind === 'doctor' ? 1.2 : 1.35); hang(k, 'plate', [q[0] + u[0] * .3, q[1] + u[1] * .3], s.out, y + 1.72) } else w.wall(m.partition, a, b, y, y + CEILING, .14, m.cut) })
    if (SEALED.includes(s.kind) && s.kind !== 'library') w.slab(m.roof, s.p, y + CEILING - .01)
    else { const c = s.p.reduce((q, v) => [q[0] + v[0] / s.p.length, q[1] + v[1] / s.p.length] as P2, [0, 0] as P2); lights[k].push({ at: [c[0] - 1, y + 3.62, c[1]] }, { at: [c[0] + 1.2, y + 3.62, c[1]] }) }
    if (['women', 'men', 'wc'].includes(s.kind)) w.slab(m.tiles, s.p, y + .012)
  }
  /** A row of cabins between two walls; the doors look along `n`. */
  const cabins = (w: Mesher, floor: number, a: P2, u: P2, n: P2, count: number, pitch: number, depth: number, turn: number) => { const y = levelY(floor), P = (s: number, t: number): P2 => [a[0] + u[0] * s + n[0] * t, a[1] + u[1] * s + n[1] * t]
    for (let i = 0; i <= count; i++) { w.wall(m.white, P(i * pitch, 0), P(i * pitch, depth), y + .15, y + 2.05, .04); if (i < count) { put(floor, 'wc', ...P((i + .5) * pitch, .04), turn); w.wall(m.cabin, P(i * pitch + .06, depth), P((i + 1) * pitch - .2, depth), y + .15, y + 2, .035) } } }
  // women: cabins along the outer wall, basins beside the door; men: cabins along the outer wall, basins at the wall of the corridor
  cabins(W, 0, [57, 12.35], [1, 0], [0, 1], 12, 1.03, 1.5, 0); for (let x = 61; x < 69; x += .85) put(0, 'basin', x, 18.62, Math.PI)
  for (let z = 28.2, i = 0; i < 26; i++, z += 1.03) { const x = 35.15 - (z - 27.5) * .0596; W.wall(m.white, [x, z], [36.75, z], .15, 2.05, .04); if (i < 25) { put(0, 'wc', x + .06, z + .52, Math.PI / 2); W.wall(m.cabin, [36.75, z + .06], [36.75, z + .82], .15, 2, .035) } }
  for (let z = 29; z < 55.4; z += .9) if (Math.abs(z - 44) > 1.6) put(0, 'basin', 40.82, z, -Math.PI / 2)
  // three toilets and two basins beside the stairs of the lower floor
  cabins(M.low, -1, [196.5, 44.86], [1, 0], [0, -1], 3, .86, 1.45, Math.PI); for (const z of [39.6, 40.6]) put(-1, 'basin', 199.02, z, -Math.PI / 2)
  // doctor: a waiting corner and the consulting room behind a partition
  doorWall(W, [80.8, 15.7], [69.67, 15.7], [78, 15.7], .46, 0, CEILING); for (const x of [73.6, 74.2, 74.8, 75.4, 76]) put(0, 'chair', x, 16.05, Math.PI); put(0, 'clerk', 73, 13.6, Math.PI / 2); put(0, 'chair', 74.4, 13.4, Math.PI / 2); for (const x of [70.4, 71.4]) put(0, 'cabinet', x, 11.85)
  W.box(m.white, 77.7, .52, 11.6, 79.7, .62, 12.4); W.box(m.sheet, 77.75, .62, 11.63, 79.65, .7, 12.37, m.sheet); W.box(m.white, 77.75, .7, 11.65, 78.15, .8, 12.35); for (const x of [77.8, 79.55]) for (const z of [11.65, 12.3]) W.box(m.aluminium, x, 0, z, x + .05, .52, z + .05); W.wall(m.sheet, [77.1, 11.5], [77.1, 13.5], .25, 1.95, .03)
  W.box(m.greenCross, 73.25, 2.42, 18.77, 73.35, 2.82, 18.8); W.box(m.greenCross, 73.1, 2.57, 18.77, 73.5, 2.67, 18.8)
  // head of the computer science department: three offices in a row behind a small room where people wait on a bench
  W.wall(m.partition, [169, 18.3], [174.85, 18.3], 0, CEILING, .14, m.cut); for (const x of [170.6, 173]) W.wall(m.partition, [x, 14.1], [x, 18.3], 0, CEILING, .14, m.cut); for (const [x, e] of [[170.2, -1], [172.4, 1], [174.4, -1]] as const) { W.wall(m.frame, [x - .46, 18.38], [x + .46, 18.38], 0, 2.15, .03); void e }
  put(0, 'clerk', 171.75, 16, Math.PI); put(0, 'chair', 171.2, 17.3); put(0, 'chair', 172.2, 17.3); put(0, 'cabinet', 173.9, 14.2); put(0, 'cabinet', 169.7, 14.2); put(0, 'bench', 171.4, 22.4, Math.PI); put(0, 'bench', 174.5, 20.8, -Math.PI / 2); add('mid', 'plant', { at: [174.4, 0, 22.3], turn: 0 })
  // upper floor: servers, student clubs, labs manager
  for (let i = 0; i < 9; i++) for (const z of [35.3, 37.4]) put(1, 'rack', 150.6 + i * .72, z, z > 36 ? Math.PI : 0); for (const x of [161.4, 162.9]) put(1, 'table', x, 8.3); for (const [x, z, t] of [[161, 7.6, Math.PI], [162, 7.6, Math.PI], [161, 9, 0], [163, 9, 0]]) put(1, 'chair', x, z, t); for (const x of [161, 162, 163.6]) put(1, 'cabinet', x, 6.3)
  put(1, 'clerk', 150.3, 41.6, -Math.PI / 2); put(1, 'chair', 152, 41.2, Math.PI / 2); put(1, 'chair', 152, 42.1, Math.PI / 2); for (const x of [150.6, 151.6, 152.6]) put(1, 'cabinet', x, 38.98); put(1, 'table', 154.4, 40)
  // the closed door of the old library, under the landing of the stairs
  { M.low.wall(m.partition, [192.1, 34.5], [196.4, 34.5], -LEVEL, -LEVEL + CEILING, .14, m.cut); M.low.wall(m.dark, [194.45, 34.56], [196.25, 34.56], -LEVEL, -LEVEL + 2.1, .03); drawOpening(M.low, m, { at: [195.35, 34.62], half: .92, top: 2.15, leaves: 'closed' }, [1, 0], [0, 1], -LEVEL); hang('low', 'plate', [193.9, 34.57], [0, 1], -LEVEL + 1.72) }

  // ---- hall: columns, administration, kiosk
  for (const [x, z] of COLUMNS) { W.box(m.marble, x - .32, 0, z - .32, x + .32, 1.2, z + .32); W.box(m.cream, x - .28, 1.2, z - .28, x + .28, LEVEL - .3, z + .28); W.box(m.stucco, x - .4, LEVEL - .55, z - .4, x + .4, LEVEL - .3, z + .4, m.stucco, true); solid(W, x - .32, z - .32, x + .32, z + .32, 0, 3) }
  const K = KIOSK; W.box(m.woodPanel, K.x0, 0, K.z0, K.x0 + .55, 1, K.z1); W.box(m.lab, K.x0 - .06, 1, K.z0 - .04, K.x0 + .6, 1.06, K.z1 + .04); W.box(m.wood, K.x0, 0, K.z0, K.x1, 2.7, K.z0 + .08); W.box(m.wood, K.x0, 0, K.z1 - .08, K.x1, 2.7, K.z1); W.box(m.ochre, K.x0 - .35, 2.7, K.z0 - .1, K.x1, 3.05, K.z1 + .1, m.ochre, true); W.box(m.wood, K.x1 - .4, 0, K.z0, K.x1, 2.4, K.z1); solid(W, K.x0, K.z0, K.x1, K.z1, 0, 3)
  const goods: Piece[] = [], G = ['#d8432f', '#f2c230', '#3b7dc4', '#4b9b52', '#7a4a2b', '#e88a3a', '#f3efe4', '#9b3f8c'], long = K.z1 - K.z0; for (let q = 0; q < 4; q++) for (let j = 0; j < 20; j++) goods.push({ box: [.13, .16 + (j * 7 + q) % 4 * .035, .15], at: [-.36, .62 + q * .46, .25 + j * .24], color: G[(j * 3 + q * 5) % 8] }); for (let j = 0; j < 6; j++) goods.push({ box: [.3, .1, .32], at: [K.x0 - K.x1 + .27, 1.12, .7 + j * .6], color: ['#c98a4b', '#7a4a2b', '#e8d3a2'][j % 3] })
  g.mid.add(many(prop(goods), m.props, [{ at: [K.x1, 0, K.z0] }], false)); W.box(m.clear, K.x0 + .02, 1.06, K.z0 + .4, K.x0 + .45, 1.4, K.z0 + long - 1.1, m.clear); for (const z of [K.z0 + 1.2, K.z1 - 1.2]) lights.mid.push({ at: [K.x0 + 1.4, 3.62, z] }); for (const x of [172.6, 175.6, 178.6]) for (const z of [92.6, 96.6, 100.6, 104.6]) if (z > 95 || x < 176) lights.mid.push({ at: [x, 3.62, z] })
  // reception desk of the agents, dark, on the right behind the front door
  { const d = RECEPTION; W.box(m.iron, d.x0 + .05, 0, d.z0 + .05, d.x1 - .05, 1.02, d.z1 - .05); W.box(m.black, d.x0, 1.02, d.z0, d.x1, 1.09, d.z1); W.box(m.black, d.x0 - .02, 0, d.z0, d.x0 + .03, 1.02, d.z1); W.box(m.aluminium, d.x0 - .03, .12, d.z0 + .06, d.x0 - .015, .16, d.z1 - .06); W.box(m.iron, d.x0 + .22, 1.09, d.z0 + .5, d.x0 + .26, 1.42, d.z0 + 1); W.box(m.screen, d.x0 + .3, 1.09, d.z0 + 1.6, d.x0 + .55, 1.105, d.z0 + 1.95); solid(W, d.x0, d.z0, d.x1, d.z1, 0, 1.1) }
  // foot of the tall tower: cameras, a room for the agents only, a planter behind the glass with a red pot, stairs to the administration
  { const c = TOWER_ROOMS.cctv, a = TOWER_ROOMS.agents, room = (r: typeof c, door: P2, n: P2, closed: boolean) => { const q: P2[] = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]]; q.forEach((u, i) => { const v = q[(i + 1) % 4]; if (segment(...door, u, v) < .06) { const [p, s, e] = doorWall(W, u, v, door, .5, 0, CEILING); closed ? shut('mid', p, s, n, 0) : leaf('mid', p, [e[0], e[1]], n, 0); hang('mid', 'plate', [s[0] + e[0] * .3, s[1] + e[1] * .3], [-n[0], -n[1]], 1.72) } else W.wall(m.partition, u, v, 0, CEILING, .14, m.cut) }) }
    room(c, c.door, [0, 1], false); room(a, a.door, [1, 0], true); W.slab(m.roof, [[a.x0, a.z0], [a.x1, a.z0], [a.x1, a.z1], [a.x0, a.z1]], CEILING - .01)
    W.box(m.iron, c.x0 + .1, 1.05, c.z1 - .2, c.x1 - .15, 2.45, c.z1 - .12); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) W.box(m.glow, c.x0 + .2 + i * .9, 1.12 + j * .66, c.z1 - .23, c.x0 + 1.02 + i * .9, 1.7 + j * .66, c.z1 - .2); W.box(m.wood, c.x0 + .3, .72, c.z1 - .95, c.x1 - .3, .77, c.z1 - .3); for (const x of [c.x0 + .35, c.x1 - .4]) W.box(m.iron, x, 0, c.z1 - .9, x + .05, .72, c.z1 - .35); for (const x of [c.x0 + 1.2, c.x0 + 2.6]) put(0, 'chair', x, c.z1 - 1.3, Math.PI)
    const bed: P2[] = [[172.2, 125], [175, 123.3], [178.2, 120.9], [181.2, 119.4], [181.3, 120.2], [178.9, 121.5], [176.6, 123.2], [175.2, 125.6], [174.8, 126.9], [172.2, 126.9]]; W.slab(m.pebble, bed, .16); bed.forEach((p, i) => W.wall(m.sill, p, bed[(i + 1) % bed.length], 0, .22, .12)); W.solid.push([172.2, 125, 175, 123.3, 0, 1], [175, 123.3, 178.2, 120.9, 0, 1], [178.2, 120.9, 181.2, 119.4, 0, 1])
    for (const [x, z, q] of [[173.2, 126, 1.5], [174.4, 125.2, 1.15], [175.6, 123.9, 1.6], [177.2, 122.4, 1.25], [178.6, 121.3, 1.5], [180.2, 120.4, 1.2]]) add('mid', 'fern', { at: [x, .16, z], turn: x * 3, size: q }); add('mid', 'plant', { at: [176.4, .0, 121.6], turn: 1, size: 1.35 }); add('mid', 'plant', { at: [179.6, .0, 119.3], turn: 2, size: 1.05 })
    for (const [x, z] of [[169.4, 113.4], [173.4, 118], [177.6, 116], [177.6, 119]]) lights.mid.push({ at: [x, 3.55, z] }); starFloor(W, m, 171, 115.4, 1.5) }
  // administration, one floor up: a counter, offices along the walls and chairs to wait
  { const w = M.high, y = LEVEL; w.wall(m.partition, [167.4, 113.7], [181.5, 113.7], y, y + CEILING, .14, m.cut, m.partition); w.solid.pop(); for (const [a, b] of [[[167.4, 113.7], [168.3, 113.7]], [[170, 113.7], [181.5, 113.7]]] as [P2, P2][]) w.solid.push([...a, ...b, y, y + 3]); void 0
    w.box(m.woodPanel, 170.6, y, 116.4, 174.6, y + 1.02, 116.95); w.box(m.wood, 170.5, y + 1.02, 116.35, 174.7, y + 1.08, 117); solid(w, 170.6, 116.4, 174.6, 116.95, y, y + 1.1); w.wall(m.partition, [176.2, 113.7], [176.2, 120.2], y, y + CEILING, .14, m.cut); for (const [x, z, t] of [[171.6, 118.4, Math.PI], [173.6, 118.4, Math.PI], [178.8, 116, Math.PI / 2], [178.8, 118.6, Math.PI / 2]]) put(1, 'clerk', x, z, t); for (const x of [168, 169, 170, 171, 172]) put(1, 'cabinet', x, 126.7, Math.PI); for (const z of [115, 115.8, 116.6, 117.4]) put(1, 'chair', 167.9, z, -Math.PI / 2); for (const [x, z] of [[171.5, 115.6], [173.6, 119.6], [178.8, 116.8]]) lights.high.push({ at: [x, y + 3.62, z] }) }
  for (const [i, q] of MACHINES.entries()) { W.box(i ? m.redMetal : m.iron, q.x0, 0, q.z0, q.x1, 1.88, q.z1); W.box(m.pane, q.x0 - .01, .95, q.z0 + .1, q.x0, 1.7, q.z1 - .35); W.box(m.aluminium, q.x0 - .012, .5, q.z0 + .2, q.x0, .72, q.z1 - .2); solid(W, q.x0, q.z0, q.x1, q.z1, 0, 1.9) }

  // ---- corridors: benches, plants, patterns in the floor, boards on the walls, lamps
  for (const f of FIXTURES) { add('mid', f.kind, { at: [f.at[0], 0, f.at[1]], turn: f.turn, size: f.kind === 'plant' ? .85 + r() * .5 : 1 }) }
  for (const k of ['low', 'high'] as const) for (const b of ['bc', 'de']) for (const f of LANDINGS[b + (k === 'low' ? -1 : 1)]) add(k, f.kind, { at: [f.at[0], k === 'low' ? -LEVEL : LEVEL, f.at[1]], turn: f.turn, size: f.kind === 'plant' ? .85 + r() * .4 : 1 })
  // the same pattern in the floor of the long corridors of the two blocks
  for (const [k, y] of [['low', -LEVEL], ['mid', 0], ['high', LEVEL]] as [Key, number][]) for (const [a, b] of [y ? [[161.5, y < 0 ? 15 : 13], [161.5, 41]] : [[165.2, 8], [165.2, 40]], [[164.6, 50.5], [164.6, 57]], [[170.5, 46.8], [199.5, 46.8]], [[2.8, 80], [38, 80]], [[40.5, 84.5], [40.5, 119.5]], ...(y ? [[[45, 80], [52, 80]]] : [])] as [P2, P2][]) { if (!y && a[1] === 50.5) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, n = Math.max(1, Math.floor(L / 7.2)); for (let i = 0; i < n; i++) { const t = L * (i + .5) / n, x = a[0] + dx * t, z = a[1] + dz * t, P = (u: number, v: number): P3 => [x + dx * u - dz * v, y + .006, z + dz * u + dx * v]; M[k].quad(m.inlay, P(-2, 1.05), P(2, 1.05), P(2, -1.05), P(-2, -1.05), [0, 0, 1, 0, 1, 1, 0, 1]) } }
  for (const [p, n] of [[[79, 18.7], [0, 1]], [[75.6, 18.7], [0, 1]], [[64, 18.7], [0, 1]], [[40.9, 36], [1, 0]], [[40.9, 52], [1, 0]], [[41, 64.5], [1, 0]]] as [P2, P2][]) hang('mid', 'notice', p, n, 0); for (const [p, n] of [[[77.4, 18.7], [0, 1]], [[40.9, 46.2], [1, 0]]] as [P2, P2][]) hang('mid', 'fire', p, n, 0)
  for (const [id, w] of Object.entries(WAYS)) { if (id.startsWith('plaza')) continue; const [a, b] = id.split('-'), q = [NODES[a], ...w, NODES[b]]; let rest = 3.5; for (let i = 1; i < q.length; i++) { const L = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]), dx = (q[i][0] - q[i - 1][0]) / L, dz = (q[i][1] - q[i - 1][1]) / L; for (; rest < L; rest += 7.4) { const x = q[i - 1][0] + dx * rest, z = q[i - 1][1] + dz * rest, h = 1.15 + Math.min(q[i][2], q[i - 1][2]) * .35, s = 2.3; if (rest > 1 && L - rest > 1) { const P = (u: number, v: number): P3 => [x + dx * u - dz * v, .006, z + dz * u + dx * v]; W.quad(m.inlay, P(-s, h), P(s, h), P(s, -h), P(-s, -h), [0, 0, 1, 0, 1, 1, 0, 1]) } lights.mid.push({ at: [x, 3.62, z], turn: Math.atan2(-dz, dx) }) } rest -= L } }
  for (const y of [-LEVEL, LEVEL]) { const k = y < 0 ? 'low' : 'high'; for (let z = y < 0 ? 16 : 13.5; z < 45; z += 3.6) lights[k].push({ at: [161.5, y + 3.62, z], turn: Math.PI / 2 }); for (let x = 167; x < 200; x += 3.6) lights[k].push({ at: [x, y + 3.62, 46.8] }); for (let x = 4; x < 52; x += 3.6) lights[k].push({ at: [x, y + 3.62, 80] }); for (let z = 84; z < 119; z += 3.6) lights[k].push({ at: [40.5, y + 3.62, z], turn: Math.PI / 2 }) } for (let z = 9; z < 43; z += 3.6) lights.mid.push({ at: [165.2, 3.62, z], turn: Math.PI / 2 }); for (let x = 169; x < 200; x += 3.6) lights.mid.push({ at: [x, 3.62, 46.8] }); for (let z = 84; z < 119; z += 3.6) lights.mid.push({ at: [40.5, 3.62, z], turn: Math.PI / 2 }); for (let x = 4; x < 40; x += 3.6) lights.mid.push({ at: [x, 3.62, 80] })

  const props = furniture(); props.shoe = prop([{ box: [.9, 1, .3], at: [0, .5, 0], color: '#b9885a' }, ...[.18, .5, .82].flatMap(y => [-.3, -.1, .1, .3].map((x, i) => ({ box: [.12, .08, .06] as P3, at: [x, y, -.17] as P3, color: ['#26282b', '#6a4a35', '#d9d4c8', '#33415a'][i] })))])
  const leaves = crown([[0, .82, 0, .2, .26, '#4c7a3e'], [.07, 1.08, .04, .19, .24, '#5d8d47'], [-.05, 1.3, -.03, .13, .18, '#6d9c4f']], 20, .17, 12)
  for (const k of ['low', 'mid', 'high'] as const) for (const [n, s] of Object.entries(sets[k])) { furn[k].add(many(props[n], m.props, s, false)); if (n === 'plant') furn[k].add(many(leaves, m.leaf, s, false)) }
  // the lamps hang from the ceiling, so they belong to the part that is lifted off
  g.low2.add(many(props.tube, m.tube, lights.low, false)); g.midRoof.add(many(props.tube, m.tube, lights.mid, false)); g.highRoof.add(many(props.tube, m.tube, lights.high, false))
}
