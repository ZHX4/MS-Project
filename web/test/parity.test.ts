import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DAYS, simulateDay } from '../src/sim/engine'
import type { Faculty } from '../src/sim/types'

const read = (n: string) => JSON.parse(readFileSync(new URL(`../src/data/${n}.json`, import.meta.url), 'utf8'))
const faculty: Faculty = read('faculty')

describe('the browser simulator gives the numbers of the Python simulator', () => {
  for (const c of read('reference')) it(`${c.day}, day ${c.k}, ${Object.keys(c.over).join(' ') || 'base case'}`, () => {
    const r = simulateDay(faculty, DAYS.indexOf(c.day), c.k, c.over)
    for (const [q, v] of Object.entries(c.kpi as Record<string, number>)) expect(Math.abs(r.kpi[q] - v), `${q}: ${r.kpi[q]} and ${v}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(v)))
    expect([...r.series.present].filter((_, i) => i % 15 === 0)).toEqual(c.present)
    expect([...r.series.garden].filter((_, i) => i % 15 === 0)).toEqual(c.garden)
    for (const [l, n] of Object.entries(c.links)) expect(r.links[l].reduce((a: number, b: number) => a + b, 0), l).toBe(n)
  })
})

it('the stretches of a student follow each other without a gap', () => {
  const r = simulateDay(faculty, 0, 0)
  for (let i = 0; i < r.students; i++) for (let j = r.start[i] + 1; j < r.start[i + 1]; j++) expect(Math.abs(r.t0[j] - r.t1[j - 1])).toBeLessThan(.01)
})
