import type { Shot } from '../three/world'
import type { FloorView } from '../three/building'
import { type App, HOME } from './app'
import { clock, h, whole } from './dom'

type Stop = { title: string; text: (a: App) => string; at: number; shot: Shot & { floor: FloorView }; rate?: number; run?: (a: App) => void }
const peakAt = (y: ArrayLike<number>) => { let b = 0; for (let i = 0; i < y.length; i++) if (y[i] > y[b]) b = i; return b }
const STOPS: Stop[] = [
  { title: 'Eight in the morning', at: 468, rate: .5, shot: { eye: [138, 11, 172], at: [161, 1, 124], floor: 'outside' }, text: a => `The first session starts at 08:00. ${whole(a.day.series.door.slice(0, 40).reduce((x, y) => x + y, 0))} students come through the main entrance before 08:10. Each one follows a real group of the timetable.` },
  { title: 'One building, one ring', at: 575, rate: .4, shot: { eye: [102, 150, 182], at: [102, -6, 66], floor: 0 }, text: () => 'The hall, blocks B and C, amphitheatres 1 to 3, corridors J and K, blocks D and E, and amphitheatres 4 to 6 form a ring around the garden. Students take the shortest way along these corridors.' },
  { title: 'The change of rooms', at: 566, rate: .35, shot: { eye: [184, 26, 90], at: [161, -1, 58], floor: 0 }, text: a => `There is no break between two sessions. The busiest corridor joins the hall to blocks B and C. On this day it takes ${whole(a.day.kpi.link10)} people in ten minutes.` },
  { title: 'Computer labs', at: 610, rate: .3, shot: { eye: [172, 36, 78], at: [174, 3, 38], floor: 1 }, text: () => 'The upper floor of blocks B and C holds the computer labs and the prayer room for women. The same floor of blocks D and E holds the science labs.' },
  { title: 'Below the garden', at: 640, rate: .3, shot: { eye: [186, 24, 86], at: [184, -4, 50], floor: -1 }, text: a => `Tutorial rooms, the prayer room for men and a small library. The large library is closed, so the model gives readers these ${a.f.options.library_seats} seats only.` },
  { title: 'Lunch', at: 660, rate: 1.2, shot: { eye: [132, 24, 178], at: [158, -2, 126], floor: 'outside' }, text: a => `Nothing to eat inside except a small kiosk. At most ${whole(a.day.kpi.lunch_out)} students are out for lunch at the same time.` },
  { title: 'The garden', at: 735, rate: .5, shot: { eye: [58, 8, 30], at: [92, 0, 58], floor: 'outside' }, text: a => `Free time is spent here. At ${clock(450 + peakAt(a.day.series.garden))} the garden holds ${whole(a.day.kpi.garden_peak)} students, the most of the day.` },
  { title: 'Air in the rooms', at: 740, rate: .8, shot: { eye: [104, 118, 152], at: [104, -4, 66], floor: 0 }, run: a => a.setPaint('closed'), text: () => 'Colour shows CO₂ with closed windows. Green rooms are below 1000 ppm. A full classroom passes the limit before the session ends.' },
  { title: 'One change that works', at: 566, rate: .35, shot: { eye: [184, 26, 90], at: [161, -1, 58], floor: 0 }, run: a => { a.setPaint('none'); a.shift(15) }, text: a => a.base === a.day ? 'Simulating the same day with half of the students starting 15 minutes later.' : `Half of the students start 15 minutes later. The same corridor now takes ${whole(a.day.kpi.link10)} people in ten minutes instead of ${whole(a.base.kpi.link10)}. No new room is needed.` },
]
export function tour(app: App, root: HTMLElement) {
  let i = -1, left = 0, auto = true; const title = h('h2'), text = h('p'), next = h<HTMLButtonElement>('button.primary', { type: 'button', onclick: () => go(i + 1) }, 'Next'), back = h<HTMLButtonElement>('button.quiet', { type: 'button', onclick: () => go(i - 1) }, 'Back'), step = h('span'), box = h('section.guide.panel', { hidden: true, 'aria-live': 'polite' }, title, text, h('div.row', {}, h('div', {}, back, next), step, h('button.quiet', { type: 'button', onclick: () => end() }, 'End the tour'))); root.append(box)
  const go = (n: number) => { if (n >= STOPS.length) return end(); if (n < 0) return; const was = i; i = n; const q = STOPS[n]; if (was === 7 && n !== 7) app.setPaint('none'); if (was === 8 && n < 8) app.reset(); q.run?.(app); app.seek(q.at); app.setRate(q.rate ?? 1); app.play(true); app.go(q.shot, 2.4); title.textContent = q.title; step.textContent = `${n + 1} of ${STOPS.length}`; back.disabled = n === 0; next.textContent = n === STOPS.length - 1 ? 'Finish' : 'Next'; text.textContent = q.text(app); left = 14 }
  const end = () => { if (i < 0) return; const changed = i === 8; i = -1; box.hidden = true; document.body.classList.remove('touring'); app.setPaint('none'); if (changed) app.reset(); app.setRate(1); app.go({ ...HOME, floor: 'outside' }) }
  app.onFrame = dt => { if (i < 0) return; const s = STOPS[i].text(app); if (text.textContent !== s) text.textContent = s; if (auto && app.playing && (left -= dt) < 0 && i < STOPS.length - 1) go(i + 1) }
  addEventListener('keydown', (e: KeyboardEvent) => { if (i < 0) return; if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') { auto = false; go(i + 1) } else if (e.key === 'ArrowLeft') { auto = false; go(i - 1) } }); box.addEventListener('click', () => { auto = false })
  return () => { app.clear(); auto = true; document.body.classList.add('touring'); box.hidden = false; go(0) }
}
