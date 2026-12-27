// node simplify.mjs in.bin out.bin: fewer triangles for the distance, with the simplifier that comes with three.js
import { readFileSync, writeFileSync } from 'fs'
import { MeshoptSimplifier as S } from '../../web/node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js'
await S.ready
const b = readFileSync(process.argv[2]), jobs = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))), base = 4 + b.readUInt32LE(0), out = [], view = (T, o, n) => new T(b.buffer.slice(b.byteOffset + base + o, b.byteOffset + base + o + n * 4))
for (const j of jobs) { const p = view(Float32Array, j.p[0], j.p[1]), u = view(Float32Array, j.u[0], j.u[1]); let i = view(Uint32Array, j.i[0], j.i[1]); const l = []; for (const n of j.targets) { let r = n * 3 < i.length ? S.simplifyWithAttributes(i, p, 3, u, 2, [j.hold, j.hold], null, n * 3, .5, [])[0] : i; if (r.length > n * 3 * 2.5 && n > 40) r = S.simplifySloppy(r, p, 3, null, n * 3, .3)[0]; if (r.length) i = r; l.push(Array.from(i)) } out.push(l) }
writeFileSync(process.argv[3], JSON.stringify(out))
