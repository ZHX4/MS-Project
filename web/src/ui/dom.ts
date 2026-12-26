type Kid = Node | string | number | null | undefined | false
/** Creates an element: h('button.primary', { onclick }, 'Play'). */
export function h<T extends HTMLElement = HTMLElement>(tag: string, props: Record<string, any> = {}, ...kids: (Kid | Kid[])[]): T {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name) as T; if (cls.length) e.className = cls.join(' ')
  for (const [k, v] of Object.entries(props)) if (k in e && k !== 'list' && k !== 'style') (e as any)[k] = v; else if (v !== undefined && v !== false) e.setAttribute(k, String(v))
  e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false).map(k => k instanceof Node ? k : String(k))); return e
}
export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`
export const whole = (x: number) => Math.round(x).toLocaleString('en-US')
/** Row of exclusive choices. */
export function choice<T>(label: string, items: [T, string][], value: T, pick: (v: T) => void, cls = '') {
  const e = h('div.choice' + (cls && '.' + cls), { role: 'radiogroup', 'aria-label': label }), b = items.map(([v, t]) => h<HTMLButtonElement>('button', { type: 'button', role: 'radio', onclick: () => { set(v); pick(v) } }, t))
  const set = (v: T) => b.forEach((x, i) => { const on = items[i][0] === v; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1 })
  e.append(...b); e.onkeydown = ev => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (!s) return; ev.preventDefault(); const i = (b.findIndex(x => x.tabIndex === 0) + s + b.length) % b.length; b[i].focus(); b[i].click() }; set(value); return Object.assign(e, { set })
}
export function slider(label: string, [min, max, step]: [number, number, number], value: number, show: (v: number) => string, change: (v: number) => void) {
  const out = h('output', {}, show(value)), i = h<HTMLInputElement>('input', { type: 'range', min, max, step, value, oninput: () => { out.textContent = show(+i.value); fill(); change(+i.value) } }), fill = () => i.style.setProperty('--p', `${(+i.value - min) / (max - min) * 100}%`); i.value = String(value); fill()
  const e = h('label.slider', {}, h('span', {}, label), out, i); return Object.assign(e, { set: (v: number) => { i.value = String(v); out.textContent = show(v); fill() } })
}
export const toggle = (label: string, value: boolean, change: (v: boolean) => void) => { const i = h<HTMLInputElement>('input', { type: 'checkbox', checked: value, onchange: () => change(i.checked) }); return Object.assign(h('label.toggle', {}, i, h('span', {}, label)), { set: (v: boolean) => { i.checked = v } }) }
export const select = (label: string, items: [string, string][], value: string, change: (v: string) => void) => { const s = h<HTMLSelectElement>('select', { onchange: () => change(s.value) }, items.map(([v, t]) => h('option', { value: v }, t))); s.value = value; return h('label.select', {}, h('span', {}, label), s) }
export function table(head: string[], rows: (string | number)[][], numeric: number[] = []) { const c = (i: number) => numeric.includes(i) ? 'td.num' : 'td'; return h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, head.map((x, i) => h(numeric.includes(i) ? 'th.num' : 'th', { scope: 'col' }, x)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map((x, i) => h(c(i), {}, x)))))) ) }
