import { simulateDay } from './sim/engine'
import type { Day, Faculty, Options } from './sim/types'

let f: Faculty
export type Ask = { id: number; faculty?: Faculty; day: number; k: number; over: Partial<Options>; record: boolean }
self.onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data; if (q.faculty) { f = q.faculty; return }
  const d: Day = simulateDay(f, q.day, q.k, q.over, q.record)
  self.postMessage({ id: q.id, d }, { transfer: [d.start, d.t0, d.t1, d.a, d.b].map(x => x.buffer) as ArrayBuffer[] })
}
