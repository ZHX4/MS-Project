import { clock, h, whole } from './dom'
const NS = 'http://www.w3.org/2000/svg'
export function s(tag: string, a: Record<string, any> = {}, ...kids: (Node | string)[]) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.append(...kids); return e as SVGElement }
export const BLUE = '#1f63b0', OCHRE = '#c07a1e', GREEN = '#1e8a6b', BRICK = '#a03a26', INK = '#12283d', SOFT = '#53677a', GRID = '#d5dcdf'
/** Draws again when the width changes. */
function live(draw: (w: number) => SVGElement, height: number) { const box = h('div.chart', { style: `min-height:${height}px` }), go = () => { const w = box.clientWidth; if (w > 40 && w !== last) { last = w; box.querySelector('svg')?.remove(); box.prepend(draw(w)) } }; let last = 0; new ResizeObserver(go).observe(box); return box }
export function nice(max: number, n = 4) { const r = max / n, p = 10 ** Math.floor(Math.log10(r || 1)), st = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= r)!; return Array.from({ length: Math.floor(max / st + 1e-6) + 1 }, (_, i) => i * st) }
export const path = (y: ArrayLike<number>, X: (i: number) => number, Y: (v: number) => number, step = 1) => { let d = ''; for (let i = 0; i < y.length; i += step) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)},${Y(y[i]).toFixed(1)}`; return d }

export type Series = { name: string; y: ArrayLike<number>; color: string }
/** Lines over the day with a crosshair. */
export function dayLines(series: Series[], every: number, height = 230, unit = 'people', start = 450, digits = 0) {
  const n = series[0].y.length, max = Math.max(...series.flatMap(q => Array.from(q.y))) * 1.06 || 1, tip = h('div.tip', { hidden: true })
  const box = live(w => {
    const L = 46, R = 12, T = 12, B = 26, X = (i: number) => L + i / (n - 1) * (w - L - R), Y = (v: number) => height - B - v / max * (height - T - B), g = s('svg', { width: w, height, role: 'img', 'aria-label': series.map(q => q.name).join(', ') + ' over the day' })
    for (const v of nice(max)) g.append(s('line', { x1: L, x2: w - R, y1: Y(v), y2: Y(v), stroke: GRID }), s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, digits ? v.toFixed(digits) : whole(v)))
    for (let m = 480; m <= 1080; m += w < 480 ? 120 : 60) g.append(s('text', { x: X((m - start) / every), y: height - 6, 'text-anchor': 'middle' }, String(m / 60)))
    for (const q of series) g.append(s('path', { d: path(q.y, X, Y), fill: 'none', stroke: q.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }))
    const line = s('line', { y1: T, y2: height - B, stroke: INK, 'stroke-width': 1, visibility: 'hidden' }); g.append(line)
    g.addEventListener('pointermove', e => { const i = Math.min(n - 1, Math.max(0, Math.round(((e as PointerEvent).offsetX - L) / (w - L - R) * (n - 1)))), x = X(i); line.setAttribute('x1', String(x)); line.setAttribute('x2', String(x)); line.setAttribute('visibility', 'visible'); tip.hidden = false; tip.style.left = `${Math.min(w - 170, x + 10)}px`; tip.replaceChildren(h('b', {}, clock(start + i * every)), ...series.map(q => h('div', {}, h('i', { style: `background:${q.color}` }), `${q.name}: ${digits ? q.y[i].toFixed(digits) : whole(q.y[i])}`))) })
    g.addEventListener('pointerleave', () => { tip.hidden = true; line.setAttribute('visibility', 'hidden') }); return g
  }, height)
  box.append(tip); return h('figure', {}, series.length > 1 && legend(series), box, h('figcaption', {}, `Hour of the day. Vertical axis: ${unit}.`))
}
export const legend = (l: { name: string; color: string }[]) => h('div.legend', {}, l.map(q => h('span', {}, h('i', { style: `background:${q.color}` }), q.name)))
/** Differences with their confidence interval. */
export function dots(rows: { name: string; d: number; e: number; text: string }[], label: string) {
  const H = 34 * rows.length + 34, lo = Math.min(0, ...rows.map(r => r.d - r.e)), hi = Math.max(0, ...rows.map(r => r.d + r.e)), pad = (hi - lo) * .06 || 1
  return h('figure', {}, live(w => { const L = Math.min(190, w * .4), R = 92, X = (v: number) => L + (v - lo + pad) / (hi - lo + 2 * pad) * (w - L - R), g = s('svg', { width: w, height: H, role: 'img', 'aria-label': label }); g.append(s('line', { x1: X(0), x2: X(0), y1: 4, y2: H - 26, stroke: INK })); g.append(s('text', { x: X(0), y: H - 8, 'text-anchor': 'middle' }, 'today'))
    rows.forEach((r, i) => { const y = 20 + i * 34; g.append(s('text', { x: 0, y: y + 4, class: 'name' }, r.name), s('line', { x1: X(r.d - r.e), x2: X(r.d + r.e), y1: y, y2: y, stroke: BLUE, 'stroke-width': 2 }), s('circle', { cx: X(r.d), cy: y, r: 5, fill: BLUE, stroke: '#f3f5f3', 'stroke-width': 2 }), s('text', { x: w, y: y + 4, 'text-anchor': 'end', class: 'name' }, r.text)) }); return g }, H), h('figcaption', {}, label))
}
/** Effect of -20 % and +20 % on each input. */
export function tornado(rows: { name: string; a: number; b: number }[], label: string, f: (x: number) => string) {
  const H = 26 * rows.length + 28, m = Math.max(...rows.flatMap(r => [Math.abs(r.a), Math.abs(r.b)])) || 1
  return h('figure', {}, legend([{ name: 'Input 20% lower', color: OCHRE }, { name: 'Input 20% higher', color: BLUE }]), live(w => { const L = Math.min(190, w * .42), X = (v: number) => L + 30 + (v / m + 1) / 2 * (w - L - 60), g = s('svg', { width: w, height: H, role: 'img', 'aria-label': label })
    rows.forEach((r, i) => { const y = 6 + i * 26; g.append(s('text', { x: 0, y: y + 13, class: 'name' }, r.name)); for (const [v, c, o] of [[r.a, OCHRE, 0], [r.b, BLUE, 9]] as [number, string, number][]) { const q = s('rect', { x: Math.min(X(0), X(v)), y: y + o, width: Math.max(1, Math.abs(X(v) - X(0))), height: 7, fill: c }); q.append(s('title', {}, `${r.name}: ${f(v)}`)); g.append(q) } })
    g.append(s('line', { x1: X(0), x2: X(0), y1: 0, y2: H - 22, stroke: INK })); for (const v of [-m, m]) g.append(s('text', { x: X(v), y: H - 6, 'text-anchor': v < 0 ? 'start' : 'end' }, f(v))); return g }, H), h('figcaption', {}, label))
}
export function stacked(rows: { name: string; a: number; b: number }[], names: [string, string], label: string, height = 220) {
  const max = Math.max(...rows.map(r => r.a + r.b)) * 1.08
  return h('figure', {}, legend([{ name: names[0], color: BLUE }, { name: names[1], color: OCHRE }]), live(w => { const L = 40, B = 24, W = (w - L) / rows.length, Y = (v: number) => height - B - v / max * (height - B - 16), g = s('svg', { width: w, height, role: 'img', 'aria-label': label }); for (const v of nice(max)) g.append(s('line', { x1: L, x2: w, y1: Y(v), y2: Y(v), stroke: GRID }), s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, whole(v)))
    rows.forEach((r, i) => { const x = L + W * i + W * .22, bw = W * .56; g.append(s('rect', { x, width: bw, y: Y(r.a), height: Y(0) - Y(r.a), fill: BLUE }), s('rect', { x, width: bw, y: Y(r.a + r.b), height: Math.max(0, Y(r.a) - Y(r.a + r.b) - 2), fill: OCHRE }), s('text', { x: x + bw / 2, y: Y(r.a + r.b) - 6, 'text-anchor': 'middle' }, whole(r.a + r.b)), s('text', { x: x + bw / 2, y: height - 6, 'text-anchor': 'middle' }, r.name)) }); return g }, height), h('figcaption', {}, label))
}
/** One curve with a limit. */
export function curve(y: number[], limit: number, height = 240) { const max = Math.max(limit * 1.25, ...y) * 1.05; return live(w => { const L = 50, R = 10, B = 26, X = (i: number) => L + i / (y.length - 1) * (w - L - R), Y = (v: number) => height - B - (v - 400) / (max - 400) * (height - B - 12), g = s('svg', { width: w, height, role: 'img', 'aria-label': 'CO2 during a class of 90 minutes' }); for (const v of nice(max).filter(v => v >= 400)) g.append(s('line', { x1: L, x2: w - R, y1: Y(v), y2: Y(v), stroke: GRID }), s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, whole(v))); for (const m of [0, 30, 60, 90]) g.append(s('text', { x: X(m), y: height - 6, 'text-anchor': m ? m === 90 ? 'end' : 'middle' : 'start' }, `${m} min`)); g.append(s('line', { x1: L, x2: w - R, y1: Y(limit), y2: Y(limit), stroke: '#a03a26', 'stroke-dasharray': '5 4' }), s('text', { x: w - R, y: Y(limit) - 6, 'text-anchor': 'end', class: 'name' }, `limit ${limit} ppm`), s('path', { d: path(y, X, Y), fill: 'none', stroke: BLUE, 'stroke-width': 2.5 })); return g }, height) }
