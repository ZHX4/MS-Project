import './style.css'
import data from './data/faculty.json'
import type { Faculty } from './sim/types'
import { App, HOME } from './ui/app'
import { h, whole } from './ui/dom'
import { PAGES } from './ui/sheets'
import { tour } from './ui/tour'

const f = data as unknown as Faculty, ui = document.getElementById('ui')!, view = document.getElementById('view') as HTMLCanvasElement
async function main() {
  const start = h<HTMLButtonElement>('button.primary', { type: 'button', disabled: true }, 'Building the faculty'), guided = h<HTMLButtonElement>('button.quiet', { type: 'button', disabled: true }, 'Take the guided tour'), intro = h('section.intro', {}, h('h1', {}, 'Simulating the Faculty'), h('p', {}, `${whole(f.programmes.reduce((s, p) => s + p[1], 0))} students, their official timetable and the building they share. Watch one day at the Faculty of Sciences of Sétif, then change it.`), h('div.row', {}, start, guided), h('small', {}, 'Computed on this computer. No internet needed.')); document.body.append(intro); document.body.classList.add('intro-on')
  await Promise.all(['640 20px "Archivo Variable"', '700 20px "IBM Plex Sans Arabic"'].map((q, i) => document.fonts.load(q, i ? 'كلية' : 'Abc'))).catch(() => 0); await new Promise(r => setTimeout(r, 30))
  const app = new App(f, view, ui); await app.start(); app.labelsOn(false); (window as any).app = app
  const sheet = h('section.sheet', { hidden: true, tabindex: -1 }), tabs = [['view', 'Faculty'], ...PAGES.map(p => [p[0], p[1]])].map(([k, t]) => h<HTMLButtonElement>('button', { type: 'button', 'data-page': k, onclick: () => open(k) }, t)), nav = h('nav.panel', { 'aria-label': 'Pages' }, tabs); let was = false
  const open = (k: string) => { const p = PAGES.find(x => x[0] === k); tabs.forEach(b => b.dataset.page === k ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); if (p) { if (sheet.hidden) was = app.playing; app.play(false); sheet.hidden = true; void sheet.offsetWidth; sheet.replaceChildren(...p[2](app)); sheet.hidden = false; sheet.scrollTop = 0; sheet.focus({ preventScroll: true }) } else { if (!sheet.hidden && was) app.play(true); sheet.hidden = true } document.body.classList.toggle('sheeted', !!p) }
  ui.append(sheet, nav); open('view'); addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape' && !sheet.hidden) open('view') })
  const guide = tour(app, ui); app.tourButton.onclick = guide
  const enter = () => { app.labelsOn(true); document.body.classList.remove('intro-on'); intro.classList.add('off'); setTimeout(() => intro.remove(), 800); view.focus({ preventScroll: true }) }
  start.textContent = 'Start the day'; start.disabled = guided.disabled = false; start.onclick = () => { enter(); app.seek(470); app.play(true); app.world.fly(HOME, 4.5) }; guided.onclick = () => { enter(); guide() }; start.focus({ preventScroll: true })
}
main().catch(e => { console.error(e); document.querySelector('.intro')?.remove(); document.body.classList.add('intro-on'); document.body.append(h('section.intro', { style: 'background:#12283d' }, h('h1', {}, 'The 3D view cannot start'), h('p', {}, e?.message === 'webgl' ? 'This browser has no WebGL 2. Open the page in a recent Chrome, Edge or Firefox, and turn on hardware acceleration in its settings.' : `Reload the page. If it happens again, send this message to the team: ${e?.message ?? e}`))) })
