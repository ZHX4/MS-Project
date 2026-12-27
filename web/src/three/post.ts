import * as THREE from 'three'

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
/** Soft contact shadows: places where little of the sky can be seen become darker.  Computed from the depth of the picture, at half of its size. */
const SHADE = `
uniform sampler2D depth; uniform mat4 inv; uniform vec2 px; uniform float scale; varying vec2 vUv;
vec3 at(vec2 v){ vec2 u = (floor(v / px) + .5) * px; vec4 p = inv * vec4(vec3(u, texture2D(depth, u).r) * 2. - 1., 1.); return p.xyz / p.w; }
void main(){
  vec2 c = (floor(vUv / px) + .5) * px; vec3 p = at(c); float z = -p.z; if (z > 420.) { gl_FragColor = vec4(1., 1., 0., 1.); return; }
  vec3 r = at(c + vec2(px.x, 0.)) - p, l = p - at(c - vec2(px.x, 0.)), u = at(c + vec2(0., px.y)) - p, d = p - at(c - vec2(0., px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0., R = 1.5, reach = min(R * scale / z, .16), bias = .015 + z * .0012;
  for (int i = 0; i < 14; i++) { float k = (float(i) + .5) / 14., a = turn + float(i) * 2.39996; vec3 v = at(c + vec2(cos(a) * px.x / px.y, sin(a)) * reach * k) - p; float q = dot(v, v); sum += max(0., dot(v, n) - bias) / (q + .06) * max(0., 1. - q / (R * R * 1.6)); }
  float ao = max(0., 1. - sum * 2. * .55 / 14. * 1.5); gl_FragColor = vec4(mix(ao, 1., smoothstep(220., 420., z)), z / 420., 0., 1.);
}`
const JOIN = `
uniform sampler2D colour, shade; uniform vec2 px; varying vec2 vUv;
void main(){
  vec4 c = texture2D(colour, vUv); vec2 m = texture2D(shade, vUv).rg; float s = 0., w = 0.;
  for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 q = texture2D(shade, vUv + (vec2(i, j) + .5) * px).rg; float k = 1. / (.002 + abs(q.g - m.g) / (m.g + .004)); s += q.r * k; w += k; }
  float a = s / w; gl_FragColor = vec4(c.rgb * mix(vec3(a * a * .35 + a * .65), vec3(1.), .12 + .5 * smoothstep(.7, 2., max(c.r, max(c.g, c.b)))), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
export class Post {
  private full: THREE.WebGLRenderTarget; private half: THREE.WebGLRenderTarget; private quad: THREE.Mesh; private scene = new THREE.Scene(); private eye = new THREE.Camera(); private a: THREE.ShaderMaterial; private b: THREE.ShaderMaterial; private size = new THREE.Vector2()
  constructor() {
    this.full = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.half = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.a = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SHADE, uniforms: { depth: { value: this.full.depthTexture }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, scale: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false })
    this.b = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: JOIN, uniforms: { colour: { value: this.full.texture }, shade: { value: this.half.texture }, px: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.a); this.quad.frustumCulled = false; this.scene.add(this.quad)
  }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const { x, y } = r.getDrawingBufferSize(this.size); if (this.full.width !== x || this.full.height !== y) { this.full.setSize(x, y); this.half.setSize(Math.ceil(x / 2), Math.ceil(y / 2)) }
    r.setRenderTarget(this.full); r.render(scene, camera)
    this.a.uniforms.inv.value.copy(camera.projectionMatrixInverse); this.a.uniforms.px.value.set(1 / x, 1 / y); this.a.uniforms.scale.value = .5 / Math.tan(camera.fov * Math.PI / 360); this.b.uniforms.px.value.set(2 / x, 2 / y)
    this.quad.material = this.a; r.setRenderTarget(this.half); r.render(this.scene, this.eye); this.quad.material = this.b; r.setRenderTarget(null); r.render(this.scene, this.eye)
  }
  dispose() { this.full.depthTexture?.dispose(); this.full.dispose(); this.half.dispose(); this.a.dispose(); this.b.dispose() }
}
