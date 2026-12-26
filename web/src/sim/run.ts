import SimWorker from '../worker?worker&inline'
import { simulateDay } from './engine'
import type { Day, Faculty, Options } from './types'

/** Runs simulated days outside the drawing thread, on two workers. */
export class Runner {
  private pool: Worker[] = []; private wait = new Map<number, { done: (d: Day) => void; again: () => Day }>(); private id = 0
  constructor(private f: Faculty) {
    try { for (let i = 0; i < Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); i++) { const w = new SimWorker(); w.onmessage = e => { this.wait.get(e.data.id)?.done(e.data.d); this.wait.delete(e.data.id) }; w.onerror = () => this.alone(); w.postMessage({ faculty: f }); this.pool.push(w) } } catch { this.pool = [] }
  }
  /** Without workers (some browsers refuse them for a local file) the page simulates by itself. */
  private alone() { this.pool = []; const l = [...this.wait.values()]; this.wait.clear(); l.forEach((x, i) => setTimeout(() => x.done(x.again()), i)) }
  day(day: number, k: number, over: Partial<Options> = {}, record = true): Promise<Day> {
    const id = this.id++, w = this.pool[id % this.pool.length]
    if (!w) return new Promise(r => setTimeout(() => r(simulateDay(this.f, day, k, over, record)), 0))
    return new Promise(r => { this.wait.set(id, { done: r, again: () => simulateDay(this.f, day, k, over, record) }); w.postMessage({ id, day, k, over, record }) })
  }
}
const T975 = [0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093]
/** Mean and half width of the 95 % confidence interval. */
export function interval(x: number[]) { const n = x.length, m = x.reduce((a, b) => a + b, 0) / n; return [m, n > 1 ? T975[Math.min(n - 1, 19)] * Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1) / n) : 0] as [number, number] }
