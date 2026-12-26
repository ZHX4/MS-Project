import { Building, DOOR, prayerTimes } from './building'
import { stream } from './rng'
import { DOORWAY, SPOT, type Day, type Faculty, type Options, type Place, type Session } from './types'

export const START = 450, END = 1080, MINUTES = END - START + 1
const DRAWS = 64, DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'], TYPES = ['L', 'TD', 'TP'] as const
const { sqrt, log, cos, PI, min, max, floor } = Math
const mean = (x: number[]) => x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0

/** Python's round(): halves go to the even number. */
function round(t: number) { const r = Math.round(t); return Math.abs(t % 1) === .5 && r % 2 ? r - 1 : r }

type Step = Generator<number | Visit, void, boolean>
class Visit { constructor(public service: number, public patience: number) {} }

/** Event list: a binary heap ordered by time, then by order of insertion. */
class Clock {
  now = START - 60
  private heap: { t: number; n: number; f: () => void }[] = []; private n = 0
  at(t: number, f: () => void) {
    const h = this.heap; let i = h.push({ t: max(t, this.now), n: this.n++, f }) - 1
    while (i) { const p = (i - 1) >> 1; if (!this.before(i, p)) break; [h[i], h[p]] = [h[p], h[i]]; i = p }
  }
  private before(i: number, j: number) { const a = this.heap[i], b = this.heap[j]; return a.t < b.t || (a.t === b.t && a.n < b.n) }
  run() {
    const h = this.heap
    while (h.length) {
      const e = h[0], last = h.pop()!
      if (h.length) {
        h[0] = last
        for (let i = 0; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && this.before(c + 1, c)) c++; if (!this.before(c, i)) break; [h[i], h[c]] = [h[c], h[i]]; i = c }
      }
      this.now = e.t; e.f()
    }
  }
}

/** Counters with one first-come first-served queue; customers give up after `patience` minutes. */
class Counter {
  busy = 0; waits: number[] = []; served: [number, number][] = []; abandoned = 0; arrivals = 0; longest = 0
  private queue: { t: number; service: number; done: (ok: boolean) => void; open: boolean }[] = []; private waiting = 0
  constructor(private clock: Clock, private servers: number) {}
  visit(v: Visit, done: (ok: boolean) => void) {
    const c = { t: this.clock.now, service: v.service, done, open: true }; this.arrivals++; this.waiting++; this.longest = max(this.longest, this.waiting)
    this.queue.push(c); this.next()
    if (c.open) this.clock.at(this.clock.now + max(v.patience, 0), () => { if (c.open) { c.open = false; this.waiting--; this.abandoned++; done(false) } })
  }
  private next() {
    while (this.busy < this.servers && this.queue.length) {
      const c = this.queue.shift()!; if (!c.open) continue
      c.open = false; this.waiting--; this.busy++; this.waits.push(this.clock.now - c.t); this.served.push([c.t, this.clock.now])
      this.clock.at(this.clock.now + c.service, () => { this.busy--; this.next(); c.done(true) })
    }
  }
}

const slot = (t: number) => min(max(round(t) - START, 0), MINUTES - 1)
function perMinute(times: number[]) { const out = new Uint16Array(MINUTES); for (const t of times) out[slot(t)]++; return out }
/** Largest number of events in ten consecutive minutes. */
function busiest(m: Uint16Array, width = 10) { let s = 0, best = 0; for (let i = 0; i < m.length; i++) { s += m[i] - (i >= width ? m[i - width] : 0); best = max(best, s) } return best }

/** People in a place, minute by minute. */
class Tally {
  private ev = new Map<string, Int32Array>()
  add(where: string, t: number, k: number) { let e = this.ev.get(where); if (!e) this.ev.set(where, e = new Int32Array(MINUTES + 1)); e[min(max(Math.ceil(t) - START, 0), MINUTES)] += k }
  series(where: string) { const e = this.ev.get(where), out = new Uint16Array(MINUTES); if (e) for (let i = 0, s = 0; i < MINUTES; i++) out[i] = s += e[i]; return out }
}
const peak = (x: Uint16Array) => { let m = 0; for (const v of x) if (v > m) m = v; return m }

export type Group = { programme: number; code: string; name: string; size: number; plan: Session[] }

/** Groups and their timetable for replication `member`, as in timetable.build_groups. */
export function buildGroups(f: Faculty, member: number, scale = 1, closer = false): Group[] {
  const own = (closer ? f.closer : f.members)[member % f.members.length], names = new Map<string, string[]>()
  for (const k of Object.keys(f.plans)) { const [c, g] = k.split('|'); names.set(c, [...(names.get(c) ?? []), g]) }
  return f.programmes.flatMap(([code, students, n], p) => {
    const total = round(students * scale), base = floor(total / n), extra = total % n
    return names.get(code)!.map((name, i) => ({ programme: p, code, name, size: base + (i < extra ? 1 : 0), plan: own[`${code}|${name}`] ?? f.plans[`${code}|${name}`] }))
  })
}

/** One day of the real faculty.  A translation of model.simulate_day; web/test/parity.test.ts compares the two. */
export function simulateDay(f: Faculty, day: number, k: number, over: Partial<Options> = {}, record = true): Day {
  const o: Options = { ...f.options, ...over }, clock = new Clock(), tally = new Tally(), kiosk = new Counter(clock, o.sellers), B = new Building(f, o.agronomy)
  const groups = buildGroups(f, k, o.scale, o.keep_rooms), SV = f.building.services, prayers = prayerTimes(o.date, day)
  const door: number[] = [], moves: number[] = [], late: number[] = [], links: Record<string, number[]> = {}; let students = 0, visits = 0, full = 0, metres = 0, readers = 0
  const plans = groups.map(g => ({ g, plan: g.plan.filter(s => s[0] === day).sort((a, b) => a[1] - b[1]) })).filter(x => x.plan.length)
  const total = plans.reduce((s, x) => s + x.g.size, 0), name = (r: number) => f.rooms[r][0], unknown = f.rooms.findIndex(r => r[0] === '?')
  const early = new Map<string, number>()
  if (o.early) { const g2 = stream(f.seed + 1, k); g2.skip(10); for (const r of [...new Set(plans.flatMap(x => x.plan.map(s => s[3])))].sort((a, b) => name(a) < name(b) ? -1 : 1)) for (let s = 1; s < 7; s++) early.set(`${r}-${s}`, g2.random()) }
  const T0: number[][] = record ? Array.from({ length: total }, () => []) : [], who = { programme: new Uint16Array(total), woman: new Uint8Array(total), speed: new Float32Array(total), delay: new Uint8Array(total) }

  function* student(i: number, plan: Session[], delay: number, u: Float64Array): Step {
    const normal = (j: number, [m, sd]: [number, number]) => m + sd * sqrt(-2 * log(u[j])) * cos(2 * PI * u[j + 1])
    const att = plan.filter(s => u[s[1] - 1] < o.attendance[TYPES[s[2]]]), woman = u[10] < o.women, v = min(max(normal(8, o.speed), .7), 2) * 60
    who.woman[i] = +woman; who.speed[i] = v
    if (!att.length) return
    const log_ = T0[i], rec = (t0: number, t1: number, a: number, b = -1) => { if (record && t1 > t0) log_.push(t0, t1, a, b) }
    const spot = att.map(s => B.placeOf(name(s[3]), s[2])), prays = o.prayer > 0 && u[11] < o.prayer, prayed = new Set<number>()
    let pos: Place = ['street', 0], here = SPOT.street as number, inside = false
    const gaps = att.map((_, j) => j).filter(j => j && att[j][1] > att[j - 1][1] + 1), when = [0, ...gaps, att.length]
    const buy = o.kiosk && u[12] < o.kiosk ? when[floor(u[13] * (gaps.length + 2))] : -1, prayer = woman ? 'prayer_women' : 'prayer_men'
    const same = (a: Place, b: Place) => a[0] === b[0] && a[1] === b[1], need = (a: Place, b: Place) => B.route(a, b).metres / v
    function* at(place: string, dt: number): Step { if (dt > 0) { tally.add(place, clock.now, 1); rec(clock.now, clock.now + dt, here); yield dt; tally.add(place, clock.now, -1) } }
    function* go(to: Place, target: number, extra = 0): Step {
      const r = same(pos, to) ? { metres: extra, legs: [] } : B.route(pos, to); let d = r.metres
      if (d <= 0) { here = target; return }
      moves.push(clock.now); metres += d; let t = clock.now; rec(t, t + d / v, here, target)
      for (const l of r.legs) { (links[l.link] ??= []).push(t + l.metres / v / 2); t += l.metres / v }
      const n = r.legs.findIndex(l => l.link === DOOR), walk = function* (dt: number): Step { if (dt > 0) { const p = inside ? 'corridor' : 'road'; tally.add(p, clock.now, 1); yield dt; tally.add(p, clock.now, -1) } }
      if (n >= 0) {
        const before = r.legs.slice(0, n + (inside ? 0 : 1)).reduce((s, l) => s + l.metres, 0) / v
        yield* walk(before); inside = !inside; door.push(clock.now); tally.add('present', clock.now, inside ? 1 : -1); d -= before * v
      }
      yield* walk(d / v); pos = to; here = target
    }
    const garden = () => go(SV.garden, SPOT.garden)
    function* shop(until: number): Step { yield* go(SV.kiosk, SPOT.kiosk); const t = clock.now; tally.add('kiosk', t, 1); yield new Visit(-o.kiosk_service * log(u[14]), until - t); tally.add('kiosk', clock.now, -1); rec(t, clock.now, here) }
    function* spend(until: number, j: number, extras = true): Step {
      const sl = att[j][1], goal = spot[j]
      if (extras && until - clock.now > 20) {
        for (const p of [0, 1]) {
          const t0 = max(clock.now, prayers[p]), room = SV[prayer]
          if (prays && !prayed.has(p) && t0 + need(pos, room) + o.prayer_min + need(room, goal) <= until) {
            if (t0 > clock.now + 5) { yield* garden(); yield* at('garden', t0 - clock.now) }
            yield* go(room, SPOT[prayer]); yield* at('prayer', o.prayer_min); prayed.add(p)
          }
        }
        if (u[35 + sl] < o.library && until - clock.now > 20) {
          yield* go(SV.library, SPOT.library); visits++
          if (readers >= o.library_seats) full++
          else { readers++; yield* at('library', min(-o.library_stay * log(u[17]), until - clock.now - need(pos, goal))); readers-- }
        }
      }
      if (buy === j && until - clock.now > 2) {
        const wait = u[16] * max(until - clock.now - 10, 0)
        if (wait > 5) { yield* garden(); yield* at('garden', wait - need(pos, SV.kiosk)) }
        yield* shop(max(until - need(SV.kiosk, goal), clock.now))
      }
      const stop = until - need(SV.garden, goal)
      if (extras && stop - need(pos, SV.garden) - clock.now > 3) { yield* garden(); yield* at('garden', stop - clock.now) }
    }
    function* goOut(minutes: number, back: number): Step { yield* go(['street', 0], SPOT.street); const t = clock.now, dt = max(min(t + minutes, back) - t, 0); rec(t, t + dt, SPOT.away); yield dt }

    const far = (p: Place) => p[0] === 'agronomy', first = spot[0], start = f.slots[att[0][1] - 1][0] + delay
    const begin = start - normal(6, o.lead) - need(pos, far(first) ? first : ['hall', 0])
    yield max(begin, START - 60) - clock.now; students++
    let last = -1
    const sat = new Set<number>()
    for (let j = 0; j < att.length; j++) {
      const [, sl, , room] = att[j], a = f.slots[sl - 1][0] + delay, b = f.slots[sl - 1][1] + delay, goal = spot[j]
      if (j === 0) { if (buy === 0 && !far(goal)) yield* spend(a, 0, false) }
      else if (gaps.includes(j)) {
        const now = clock.now
        let meal: [number, number] | null = [max(now, f.lunch.start), 0]
        if (a - meal[0] < 60) meal = null
        else meal[1] = meal[0] < f.lunch.late || (now < f.lunch.late + 60 && sat.has(3) && sat.has(4)) ? o.lunch : o.lunch_late
        const street: Place = ['street', 0]
        if (a - now >= 180 && u[17 + sl] < o.leave_gap) yield* goOut(1e9, a - 10 - need(street, goal))
        else if (meal && u[23 + sl] < meal[1]) {
          if (meal[0] > now) yield* spend(meal[0], j)
          yield* at(inside ? 'corridor' : 'road', 10 * u[29 + sl]); tally.add('lunch', clock.now, 1)
          yield* goOut(max(normal(40 + 2 * sl, o.trip), 20), a - 5 - need(street, goal)); tally.add('lunch', clock.now, -1)
          if (!far(goal) && a - clock.now > 20) yield* spend(a, j)
        } else if (!far(pos) || !far(goal)) yield* spend(a, j)
      }
      const other = last >= 0 && (last !== room || last === unknown)
      yield* go(goal, DOORWAY + room, other ? f.building.same_floor_m : 0)
      if (j && !gaps.includes(j) && other) late.push(max(clock.now - a, 0))
      const kind = f.rooms[room][1], place = far(goal) ? 'agronomy' : kind === 'unknown' ? 'classroom' : kind
      yield* at(far(goal) ? 'agronomy' : 'corridor', a - clock.now)
      const next = att[j + 1], stays = next && !gaps.includes(j + 1) && next[3] === room && room !== unknown, cut = stays || !o.early ? 0 : o.early * early.get(`${room}-${sl}`)!
      here = room; yield* at(place, b - cut - clock.now); last = room; sat.add(sl)
    }
    if (last >= 0) here = DOORWAY + last
    if (buy === att.length && inside) yield* shop(clock.now + 60)
    if (o.lag && inside) yield* at('corridor', -o.lag * log(u[15]))
    yield* go(['street', 0], SPOT.street)
  }

  const run = (g: Step) => { const step = (x: boolean) => { const r = g.next(x); if (r.done) return; if (r.value instanceof Visit) kiosk.visit(r.value, step); else clock.at(clock.now + max(r.value as number, 0), () => step(true)) }; clock.at(clock.now, () => step(true)) }
  const uni = stream(f.seed, k), late0 = new Set(o.shifted); let n = 0
  for (const { g, plan } of plans) {
    const delay = late0.has(g.code) ? o.shift : 0
    for (let i = 0; i < g.size; i++, n++) { const u = new Float64Array(DRAWS); for (let j = 0; j < DRAWS; j++) u[j] = uni.random(); who.programme[n] = g.programme; who.delay[n] = delay; run(student(n, plan, delay, u)) }
  }
  clock.run()

  const series = Object.fromEntries(['present', 'amphi', 'classroom', 'computer_lab', 'science_lab', 'garden', 'kiosk', 'library', 'prayer', 'corridor', 'lunch', 'agronomy'].map(p => [p, tally.series(p)]))
  const flow = Object.fromEntries(Object.entries(links).map(([l, t]) => [l, perMinute(t)])), peaks = Object.fromEntries(Object.entries(flow).map(([l, m]) => [l, busiest(m)]))
  series.door = perMinute(door); series.moves = perMinute(moves)
  const inner = Object.entries(peaks).filter(([l]) => !['agronomy-street', 'street-plaza', DOOR].includes(l)).map(([, x]) => x), sorted = [...kiosk.waits].sort((a, b) => a - b)
  const q95 = sorted.length ? (() => { const i = .95 * (sorted.length - 1), a = floor(i); return sorted[a] + (i - a) * ((sorted[a + 1] ?? sorted[a]) - sorted[a]) })() : 0
  const kioskQueue = new Uint16Array(MINUTES); { const d = new Int32Array(MINUTES + 1), i = (t: number) => min(max(Math.ceil(t) - START, 0), MINUTES); for (const [a, b] of kiosk.served) { d[i(a)]++; d[i(b)]-- } for (let j = 0, s = 0; j < MINUTES; j++) kioskQueue[j] = s += d[j] }
  const kpi = {
    peak_present: peak(series.present), door10: busiest(series.door), moves10: busiest(series.moves), garden_peak: peak(series.garden), lunch_out: peak(series.lunch), corridor_peak: peak(series.corridor), link10: max(0, ...inner),
    late5: late.filter(t => t > 5).length, changes: late.length, late_mean: mean(late), agronomy_peak: peak(series.agronomy), prayer_peak: peak(series.prayer), library_visits: visits, library_full: full / max(visits, 1), walk_m: metres / max(students, 1),
    kiosk_wait: mean(kiosk.waits), kiosk_p95: q95, kiosk_max_queue: kiosk.longest, kiosk_abandon: kiosk.abandoned / max(kiosk.arrivals, 1), kiosk_customers: kiosk.arrivals, students,
  }
  const count = T0.reduce((s, x) => s + x.length / 4, 0), day_: Day = { kpi, prayers, students: total, start: new Uint32Array(total + 1), t0: new Float32Array(count), t1: new Float32Array(count), a: new Int16Array(count), b: new Int16Array(count), ...who, series, links: flow, peaks, kioskQueue }
  let p = 0
  T0.forEach((x, i) => { day_.start[i] = p; for (let j = 0; j < x.length; j += 4, p++) { day_.t0[p] = x[j]; day_.t1[p] = x[j + 1]; day_.a[p] = x[j + 2]; day_.b[p] = x[j + 3] } })
  day_.start[total] = p
  return day_
}
export { DAYS }
