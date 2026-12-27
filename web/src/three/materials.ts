import * as THREE from 'three'
import { dice } from './mesher'
import { greenery } from './nature'

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void) => { const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!, dice(7)); return e }
/** Texture whose image covers `metres` metres. */
function texture(e: HTMLCanvasElement, metres: number | [number, number], srgb = true) {
  const t = new THREE.CanvasTexture(e); t.wrapS = t.wrapT = THREE.RepeatWrapping; const [x, y] = Array.isArray(metres) ? metres : [metres, metres]; t.repeat.set(1 / x, 1 / y); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t
}
const speckle = (c: CanvasRenderingContext2D, r: () => number, n: number, colors: string[], s = 2) => { for (let i = 0; i < n; i++) { c.fillStyle = colors[Math.floor(r() * colors.length)]; c.fillRect(r() * c.canvas.width, r() * c.canvas.height, 1 + r() * s, 1 + r() * s) } }

const stucco = (base: string, stain: string) => texture(canvas(512, 512, (c, r) => {
  c.fillStyle = base; c.fillRect(0, 0, 512, 512); speckle(c, r, 9000, ['rgba(255,255,255,.10)', 'rgba(90,70,40,.05)'])
  for (let i = 0; i < 26; i++) { const x = r() * 512, g = c.createLinearGradient(0, 0, 0, 200 + r() * 300); g.addColorStop(0, stain); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x, 0, 3 + r() * 16, 512) }
}), 8)
const terrazzo = (a: string, line: string) => texture(canvas(512, 512, (c, r) => {
  c.fillStyle = a; c.fillRect(0, 0, 512, 512); speckle(c, r, 6000, ['rgba(120,105,80,.16)', 'rgba(255,255,255,.35)', 'rgba(150,90,70,.10)'], 3); c.strokeStyle = line; c.lineWidth = 2
  for (let i = 0; i <= 512; i += 128) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.moveTo(0, i); c.lineTo(512, i); c.stroke() }
}), 4.8)
/** The star of coloured marble on the floor of the hall and of the square. */
function star(c: CanvasRenderingContext2D, x: number, y: number, R: number) {
  const tones = ['#7a4a2b', '#c8925a', '#3b4a45', '#e9dcc0']
  c.fillStyle = '#3e4b47'; c.fillRect(x - R * 1.2, y - R * 1.2, R * 2.4, R * 2.4); c.fillStyle = '#ead9b8'; c.fillRect(x - R * 1.1, y - R * 1.1, R * 2.2, R * 2.2)
  c.strokeStyle = '#8a5a34'; c.lineWidth = R * .07; c.beginPath(); c.arc(x, y, R * .98, 0, 7); c.stroke()
  for (const [r0, r1, n, o] of [[.92, .42, 12, 0], [.62, .26, 12, .5]]) for (let i = 0; i < n; i++) for (const s of [0, 1]) {
    const a = (i + o) / n * 2 * Math.PI, b = a + (s ? 1 : -1) * Math.PI / n; c.fillStyle = tones[(s + (o ? 2 : 0)) % 4]
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * R * r1, y + Math.sin(b) * R * r1); c.lineTo(x + Math.cos(a) * R * r0, y + Math.sin(a) * R * r0); c.fill()
  }
}
/** Fine relief for walls, roofs and floors: `n` grains on a sheet of `metres`. */
const relief = (n: number, s: number, metres: number) => texture(canvas(512, 512, (c, r) => { c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < n; i++) { const v = Math.floor(r() * 255); c.fillStyle = `rgba(${v},${v},${v},.35)`; c.beginPath(); c.arc(r() * 512, r() * 512, .6 + r() * s, 0, 7); c.fill() } }), metres, false)
let noise: THREE.Texture | undefined
/** Adds a small repeated pattern to a large painted sheet, so that the ground is not blurred from close by. */
export function detailed(o: THREE.MeshStandardMaterial, times: number) {
  noise ??= texture(canvas(512, 512, (c, r) => { c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 512); for (const [n, s, a] of [[260, 46, .05], [2600, 9, .10], [15000, 1.6, .30]]) for (let i = 0; i < n; i++) { c.fillStyle = r() > .5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; const x = r() * 512, y = r() * 512, R = s * (.4 + r()); for (const [u, v] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { c.beginPath(); c.arc(x + u, y + v, R, 0, 7); c.fill() } } }), 1, false)
  o.onBeforeCompile = q => { q.uniforms.noise = { value: noise }; q.fragmentShader = q.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D noise;').replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb *= (.62 + .76 * texture2D(noise, vMapUv * ${times.toFixed(1)}).r) * (.86 + .28 * texture2D(noise, vMapUv * ${(times / 9.7).toFixed(2)}).r);`) }; o.customProgramCacheKey = () => `detail${times}`; return o
}
const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: .85, ...o })

export function materials() {
  const cream = stucco('#e4d3b4', 'rgba(120,85,40,.035)'), ochre = stucco('#bd8f52', 'rgba(110,60,20,.05)')
  const curtain = texture(canvas(256, 256, (c, r) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const g = c.createLinearGradient(0, j * 128, 0, j * 128 + 128), k = r() * 14; g.addColorStop(0, `rgb(${58 + k},${118 + k},${166 + k})`); g.addColorStop(1, `rgb(${44 + k},${94 + k},${140 + k})`); c.fillStyle = g; c.fillRect(i * 128, j * 128, 128, 128) }
    c.fillStyle = '#10233a'; for (const i of [0, 128]) { c.fillRect(i, 0, 7, 256); c.fillRect(0, i, 256, 7) }
  }), [2.4, 2.4])
  const dark = texture(canvas(256, 256, c => { c.fillStyle = '#33201b'; c.fillRect(0, 0, 256, 256); const g = c.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, 'rgba(120,160,180,.28)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(120,160,180,.16)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.fillStyle = '#0f0a0a'; for (const i of [0, 128]) c.fillRect(i, 0, 8, 256); c.fillRect(0, 0, 256, 8); c.fillRect(0, 84, 256, 6) }), [2.4, 3.6])
  const paving = texture(canvas(512, 512, (c, r) => {
    c.fillStyle = '#d8ccb2'; c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { c.fillStyle = (i * 7 + j) % 3 ? '#8d8f92' : '#a08f86'; const x = i * 128, y = j * 128; c.beginPath(); for (let k = 0; k < 4; k++) { c.lineTo(x + k * 32, y + k * 32); c.lineTo(x + (k + 1) * 32, y + k * 32) } c.lineTo(x + 128, y + 128); for (let k = 3; k >= 0; k--) { c.lineTo(x + k * 32, y + (k + 1) * 32) } c.fill(); c.fillRect(x + 32, y + 32, 64, 64) }
    c.strokeStyle = 'rgba(70,60,50,.18)'; c.lineWidth = 1; for (let i = 0; i <= 512; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.moveTo(0, i); c.lineTo(512, i); c.stroke() } speckle(c, r, 3000, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.08)'])
  }), 6)
  const redPaving = texture(canvas(256, 256, (c, r) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = r() > .55 ? '#b98f86' : '#d9cbb8'; c.fillRect(i * 64, j * 64, 64, 64) } speckle(c, r, 2500, ['rgba(0,0,0,.06)']) }), 4)
  const pale = texture(canvas(512, 512, (c, r) => { c.fillStyle = '#dccfb4'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { c.fillStyle = `rgba(${r() > .5 ? '255,250,235' : '150,130,100'},${.03 + r() * .09})`; c.fillRect(i * 32, j * 32, 32, 32) } speckle(c, r, 5000, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.12)', 'rgba(130,100,60,.08)'], 3); c.strokeStyle = 'rgba(110,95,70,.28)'; c.lineWidth = 1.4; for (let i = 0; i <= 512; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.moveTo(0, i); c.lineTo(512, i); c.stroke() } }), 6.4)
  const sill = texture(canvas(256, 256, (c, r) => { c.fillStyle = '#cfc4ad'; c.fillRect(0, 0, 256, 256); speckle(c, r, 4000, ['rgba(80,70,50,.10)', 'rgba(255,255,255,.16)'], 3) }), 3)
  const marble = texture(canvas(512, 512, (c, r) => { c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 40; i++) { c.strokeStyle = `rgba(125,122,112,${.04 + r() * .07})`; c.lineWidth = 1 + r() * 4; c.lineCap = 'round'; c.beginPath(); let x = r() * 512, y = r() * 512, t = r() * 6.3; c.moveTo(x, y); for (let k = 0; k < 40; k++) { t += r() * .5 - .25; c.lineTo(x += 5 * Math.cos(t), y += 5 * Math.sin(t)) } c.stroke() } c.strokeStyle = 'rgba(110,110,105,.35)'; c.lineWidth = 2; for (let i = 0; i <= 512; i += 128) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.moveTo(0, i); c.lineTo(512, i); c.stroke() } }), 5)
  const soil = texture(canvas(512, 512, (c, r) => { c.fillStyle = '#a98d65'; c.fillRect(0, 0, 512, 512); speckle(c, r, 14000, ['rgba(70,50,25,.13)', 'rgba(230,205,160,.14)', 'rgba(96,110,52,.16)'], 5) }), 12)
  const asphalt = texture(canvas(256, 256, (c, r) => { c.fillStyle = '#6d6f72'; c.fillRect(0, 0, 256, 256); speckle(c, r, 7000, ['rgba(255,255,255,.07)', 'rgba(0,0,0,.10)']) }), 6)
  const roof = texture(canvas(256, 256, (c, r) => { c.fillStyle = '#c9b89c'; c.fillRect(0, 0, 256, 256); speckle(c, r, 6000, ['rgba(60,45,30,.07)', 'rgba(255,255,255,.08)'], 4) }), 9)
  const water = texture(canvas(256, 256, (c, r) => { c.fillStyle = '#7fc3c4'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { c.fillStyle = `rgba(${40 + r() * 40},${130 + r() * 50},${150 + r() * 40},.55)`; c.fillRect(i * 16 + 1, j * 16 + 1, 14, 14) } }), 3)
  // the square: three flower medallions in a frame of dark green marble, from the 360 degree photograph
  const flowers = texture(canvas(1024, 368, c => {
    c.fillStyle = '#20332e'; c.fillRect(0, 0, 1024, 368); for (let i = 0; i < 3; i++) { const x = 180 + i * 332, y = 184; c.fillStyle = '#2f4c44'; c.fillRect(x - 160, y - 160, 320, 320); c.fillStyle = i === 1 ? '#b98070' : '#dcc3a4'; c.fillRect(x - 152, y - 152, 304, 304)
      const disc = (r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }; disc(142, '#26302d'); disc(134, '#efe6d6')
      for (const [n, r0, r1, w, a] of [[12, 62, 130, 25, 0], [12, 26, 92, 17, .5]] as number[][]) for (let k = 0; k < n; k++) { const t = (k + a) / n * 2 * Math.PI; c.fillStyle = [['#5d6b62', '#8f5a4c'], ['#c9a98c', '#39463f']][a ? 1 : 0][k % 2]; c.beginPath(); c.moveTo(x + r0 * Math.cos(t), y + r0 * Math.sin(t)); for (const s of [1, -1]) { const m = (r0 + r1) / 2, p = (r: number, v: number): [number, number] => [x + r * Math.cos(t) - v * Math.sin(t), y + r * Math.sin(t) + v * Math.cos(t)]; s > 0 ? c.quadraticCurveTo(...p(m, w * 1.5), ...p(r1, 0)) : c.quadraticCurveTo(...p(m, -w * 1.5), ...p(r0, 0)) } c.fill() } disc(24, '#8f5a4c'); disc(11, '#efe6d6') }
  }), 1)
  const mosaic = texture(canvas(512, 512, c => star(c, 256, 256, 210)), 1)
  // walls inside, the colours of the faculty: warm yellow above, orange below, a painted line between them and a brown skirting of tiles
  const paint = texture(canvas(1024, 1024, (c, r) => { const px = 256, h = (m: number) => 1024 - m * px; c.fillStyle = '#fbe09a'; c.fillRect(0, 0, 1024, 1024); c.fillStyle = '#dd8c3e'; c.fillRect(0, h(1.5), 1024, 1.5 * px)
    for (let i = 0; i < 90; i++) { const x = r() * 1024, y = r() * 1024, R = 60 + r() * 190, g = c.createRadialGradient(x, y, 0, x, y, R), a = r() > .5 ? '255,250,225' : '120,70,20'; g.addColorStop(0, `rgba(${a},.028)`); g.addColorStop(1, `rgba(${a},0)`); c.fillStyle = g; for (const o of [0, 1024, -1024]) { c.setTransform(1, 0, 0, 1, o, 0); c.fillRect(x - R, y - R, 2 * R, 2 * R) } c.setTransform(1, 0, 0, 1, 0, 0) } speckle(c, r, 16000, ['rgba(255,255,255,.05)', 'rgba(90,50,10,.045)'], 2)
    for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(90,50,25,${.04 + r() * .08})`; c.lineWidth = 1 + r(); const x = r() * 1000, y = h(.15 + r() * 1.1); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6 + r() * 34, y + r() * 4 - 2); c.stroke() }
    c.fillStyle = '#a8602b'; c.fillRect(0, h(1.5) - 5, 1024, 10); const g = c.createLinearGradient(0, h(.55), 0, h(.1)); g.addColorStop(0, 'rgba(80,45,15,0)'); g.addColorStop(1, 'rgba(80,45,15,.16)'); c.fillStyle = g; c.fillRect(0, h(.55), 1024, .45 * px)
    c.fillStyle = '#7d4b33'; c.fillRect(0, h(.1), 1024, .1 * px + 1); c.fillStyle = 'rgba(40,20,10,.5)'; for (let x = 0; x < 1024; x += 102.4) c.fillRect(x, h(.1), 2, .1 * px); c.fillStyle = 'rgba(255,235,205,.55)'; c.fillRect(0, h(.1) - 1, 1024, 2) }), [4, 4])
  // inlay of the corridors as on the photograph: a yellow frame and a diamond in red and yellow
  const inlay = texture(canvas(512, 256, c => { c.clearRect(0, 0, 512, 256); c.strokeStyle = '#d9c27c'; c.lineWidth = 15; c.strokeRect(14, 14, 484, 228); const d = (a: number, b: number, col: string, w: number) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(256 - a, 128); c.lineTo(256, 128 - b); c.lineTo(256 + a, 128); c.lineTo(256, 128 + b); c.closePath(); c.stroke() }; d(170, 84, '#b87f72', 15); d(100, 48, '#d9c27c', 11) }), 1)
  const tile = texture(canvas(512, 512, (c, r) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { const v = Math.floor(r() * 7); c.fillStyle = `rgb(${238 + v},${241 + v},${240 + v})`; c.fillRect(i * 128, j * 64, 128, 64); const g = c.createLinearGradient(0, j * 64, 0, j * 64 + 64); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(.3, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,140,150,.10)'); c.fillStyle = g; c.fillRect(i * 128, j * 64, 128, 64) } c.fillStyle = '#b9bfbf'; for (let i = 0; i < 4; i++) c.fillRect(i * 128, 0, 3, 512); for (let j = 0; j < 8; j++) c.fillRect(0, j * 64, 512, 3) }), [1.6, 1.6])
  const floorTile = texture(canvas(256, 256, (c, r) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = Math.floor(r() * 10); c.fillStyle = `rgb(${186 + v},${180 + v},${168 + v})`; c.fillRect(i * 64, j * 64, 64, 64) } speckle(c, r, 2600, ['rgba(70,60,50,.12)', 'rgba(255,255,255,.2)']); c.fillStyle = '#8f897c'; for (let i = 0; i < 4; i++) { c.fillRect(i * 64, 0, 2, 256); c.fillRect(0, i * 64, 256, 2) } }), 1.2)
  const grain = texture(canvas(256, 256, (c, r) => { c.fillStyle = '#7a4529'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 240; i++) { c.fillStyle = `rgba(${r() > .5 ? '40,18,8' : '190,120,80'},${.04 + r() * .09})`; c.fillRect(0, r() * 256, 256, 1 + r() * 3) } c.strokeStyle = 'rgba(30,14,8,.55)'; c.lineWidth = 3; c.strokeRect(0, 0, 256, 256) }), 1.2)
  const pebble = texture(canvas(256, 256, (c, r) => { c.fillStyle = '#b9b7b0'; c.fillRect(0, 0, 256, 256); speckle(c, r, 9000, ['#7f7e7a', '#e6e3db', '#9d9a93', '#6a6864'], 3); c.fillStyle = 'rgba(214,200,170,.9)'; c.fillRect(0, 0, 5, 256) }), 1.1)
  const pool = texture(canvas(256, 256, (c, r) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { c.fillStyle = ['#7fcdd6', '#a9dfe3', '#5fb6c6', '#c9ecec', '#8fd3d8'][Math.floor(r() * 5)]; c.fillRect(i * 16, j * 16, 15, 15) } }), .9)
  const plaster = relief(5200, 5, 2.2), gravel = relief(16000, 2.6, 2.4), joints = relief(5000, 3, 3)
  const glassEnv = { metalness: .5, roughness: .1, envMapIntensity: 3.2 }
  return {
    ...greenery(),
    clearWater: new THREE.MeshStandardMaterial({ color: '#5fb9c4', transparent: true, opacity: .62, roughness: .04, metalness: .15, depthWrite: false }),
    flowers: M({ map: flowers, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    daylight: new THREE.MeshStandardMaterial({ color: '#cfe3ef', emissive: '#a9cfe6', emissiveIntensity: .3, roughness: .15 }),
    inlay: M({ map: inlay, transparent: true, roughness: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), tiles: M({ map: tile, roughness: .25 }), woodPanel: M({ map: grain, roughness: .5 }), pebble: M({ map: pebble, roughness: .9 }), pool: M({ map: pool, roughness: .25 }), stage: M({ color: '#a8794d', roughness: .5 }), nosing: M({ color: '#6b6457' }), frame: M({ color: '#e7e2d5', roughness: .5 }),
    aluminium: M({ color: '#a7abad', roughness: .35, metalness: .7 }), board: M({ color: '#23493c', roughness: .75 }), screen: M({ color: '#fbfaf6', roughness: .35 }), lab: M({ color: '#f5f4ef', roughness: .35 }), redMetal: M({ color: '#8c2f33', roughness: .5 }), cabin: M({ color: '#7fa3b5', roughness: .45 }), sheet: M({ color: '#cfe0ea', roughness: .9 }), greenCross: M({ color: '#1f9a55', emissive: '#1f9a55', emissiveIntensity: .35 }), carpet: M({ color: '#1f5346', roughness: 1 }), stucco: M({ color: '#f3eee2', bumpMap: plaster, bumpScale: .6, roughness: .8 }),
    tube: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff8e8', emissiveIntensity: .9, roughness: .4 }), lampGlass: new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffe9b8', emissiveIntensity: .55, roughness: .4 }), mirror: new THREE.MeshStandardMaterial({ color: '#86a3b0', metalness: .92, roughness: .06, envMapIntensity: 2.6 }), foam: new THREE.MeshStandardMaterial({ color: '#e6f3f8', transparent: true, opacity: .42, roughness: .2, depthWrite: false, side: THREE.DoubleSide }),
    cream: M({ map: cream, bumpMap: plaster, bumpScale: 1.1 }), ochre: M({ map: ochre, bumpMap: plaster, bumpScale: 1.1 }), curtain: M({ map: curtain, ...glassEnv }), dark: M({ map: dark, metalness: .35, roughness: .15 }), paving: M({ map: paving }), redPaving: M({ map: redPaving }), marble: M({ map: marble, roughness: .48 }), mosaic: M({ map: mosaic, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    soil: M({ map: soil, bumpMap: gravel, bumpScale: 2.4, roughness: 1 }), ground: M({ map: soil, vertexColors: true, roughness: 1 }), asphalt: M({ map: asphalt, bumpMap: gravel, bumpScale: 1.2, roughness: .95 }), roof: M({ map: roof, bumpMap: gravel, bumpScale: 2.2, roughness: 1 }), water: M({ map: water, roughness: .08, metalness: .1 }), terrazzo: M({ map: terrazzo('#e6dcc4', 'rgba(120,95,70,.25)'), roughness: .3 }),
    partition: M({ map: paint, bumpMap: plaster, bumpScale: .35, roughness: .62 }), plain: M({ color: '#f5f2ea', roughness: .7 }), ceiling: M({ color: '#f3f1ec', emissive: '#fbf8f1', emissiveIntensity: .24, bumpMap: plaster, bumpScale: .3, roughness: .92 }), stoneFrame: M({ color: '#d9cbad', roughness: .75 }), paneOut: new THREE.MeshStandardMaterial({ color: '#1f3442', metalness: .6, roughness: .07, envMapIntensity: 1.6 }), paneIn: new THREE.MeshStandardMaterial({ color: '#dcebf2', metalness: .1, roughness: .05, transparent: true, opacity: .1, depthWrite: false }), floorTiles: M({ map: floorTile, roughness: .35 }), cabinDoor: M({ color: '#e9eef0', roughness: .4 }), cut: M({ color: '#33465a', roughness: 1 }), white: M({ color: '#f1efe8', roughness: .6 }), iron: M({ color: '#1d1f22', roughness: .5, metalness: .6 }), stone: M({ color: '#9b8468' }), greenMarble: M({ color: '#1e5a4b', roughness: .25 }), wood: M({ color: '#7a4a30', roughness: .55 }), curb: M({ color: '#d8d2c4' }),
    props: M({ vertexColors: true, roughness: .7 }), pane: new THREE.MeshStandardMaterial({ color: '#2b475a', metalness: .5, roughness: .12 }), clear: new THREE.MeshStandardMaterial({ color: '#8fb4c6', metalness: .3, roughness: .08, transparent: true, opacity: .2, depthWrite: false }),
    pinkPaving: M({ map: pale, color: '#e6b3a6', bumpMap: joints, bumpScale: .6, roughness: .85 }), greenRoof: M({ color: '#a9cdb8', roughness: .55, metalness: .1 }),
    wine: M({ color: '#74282f', roughness: .45, metalness: .25 }), wineSheet: M({ color: '#86343a', roughness: .5, metalness: .2 }), sill: M({ map: sill, bumpMap: joints, bumpScale: .6, roughness: .8 }), pale: M({ map: pale, bumpMap: joints, bumpScale: .6, roughness: .85 }), red2: M({ color: '#d23b28', roughness: .4 }),
    black: M({ color: '#17181b', roughness: .22, metalness: .2 }), glow: new THREE.MeshStandardMaterial({ color: '#23405a', emissive: '#4d86b8', emissiveIntensity: .55, roughness: .3 }),
    line: M({ color: '#f3f1ea' }), red: M({ color: '#b5493f' }), stoneGrey: M({ color: '#a9a69e', roughness: .7 }), globe: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .35, emissive: '#ffd9a0', emissiveIntensity: 0 }),
  }
}
export type Materials = ReturnType<typeof materials>

/** Letters on a transparent sheet; the browser shapes the Arabic. */
export function lettering(text: string, w: number, h: number, font: string, color = '#15171a') {
  const e = canvas(1024, Math.round(1024 * h / w), c => { c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; let s = c.canvas.height * .86; do c.font = `${font.replace('$', `${s}px`)}`; while (c.measureText(text).width > 1000 && (s *= .94)); c.fillText(text, 512, c.canvas.height / 2) })
  const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .35, roughness: .5, polygonOffset: true, polygonOffsetFactor: -4 })
}
