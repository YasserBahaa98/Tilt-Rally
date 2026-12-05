// Post-processing, once for the whole screen: every view renders into one off-screen image, then
// one pass adds bloom, a colour grade, a vignette per view, and per-view speed lines and blur.
import * as THREE from 'three';
import type { Rect } from './layout.ts';

const MAX_VIEWS = 6;
export const SAT = 1.12, SAT_FINAL = 1.32; // grade saturation: normal, and on the final lap (stronger colours)
const quadVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const brightFrag = `
  uniform sampler2D src; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(src, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(c * smoothstep(0.75, 1.05, l), 1.0);
  }`;

const blurFrag = `
  uniform sampler2D src; uniform vec2 dir; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(src, vUv).rgb * 0.227;
    c += (texture2D(src, vUv + dir * 1.385).rgb + texture2D(src, vUv - dir * 1.385).rgb) * 0.316;
    c += (texture2D(src, vUv + dir * 3.231).rgb + texture2D(src, vUv - dir * 3.231).rgb) * 0.070;
    gl_FragColor = vec4(c, 1.0);
  }`;

const compositeFrag = `
  uniform sampler2D scene; uniform sampler2D bloom; uniform float time; uniform int count; uniform float blurOn; uniform float fxaa; uniform vec2 texel; uniform float sat;
  uniform vec4 rects[${MAX_VIEWS}]; uniform float speeds[${MAX_VIEWS}];
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  // Edge smoothing (a small FXAA): blend across high-contrast edges along their direction.
  vec3 smoothEdges(vec2 uv) {
    vec3 m = texture2D(scene, uv).rgb;
    float lM = luma(m);
    float lN = luma(texture2D(scene, uv + vec2(0.0, texel.y)).rgb), lS = luma(texture2D(scene, uv - vec2(0.0, texel.y)).rgb);
    float lE = luma(texture2D(scene, uv + vec2(texel.x, 0.0)).rgb), lW = luma(texture2D(scene, uv - vec2(texel.x, 0.0)).rgb);
    float hi = max(lM, max(max(lN, lS), max(lE, lW))), lo = min(lM, min(min(lN, lS), min(lE, lW)));
    if (hi - lo < max(0.06, hi * 0.15)) return m;
    vec2 dir = vec2(-((lN + lS) - (lE + lW)) , (lN + lE) - (lS + lW));
    dir = normalize(dir + 1e-5) * texel * 1.25;
    vec3 a = 0.5 * (texture2D(scene, uv + dir * -0.33).rgb + texture2D(scene, uv + dir * 0.33).rgb);
    vec3 b = a * 0.5 + 0.25 * (texture2D(scene, uv + dir * -1.0).rgb + texture2D(scene, uv + dir * 1.0).rgb);
    float lB = luma(b);
    return (lB < lo || lB > hi) ? a : b;
  }
  void main() {
    vec4 rect = vec4(0.0, 0.0, 1.0, 1.0); float sp = 0.0;
    for (int i = 0; i < ${MAX_VIEWS}; i++) {
      if (i >= count) break;
      vec4 r = rects[i];
      if (vUv.x >= r.x && vUv.x < r.x + r.z && vUv.y >= r.y && vUv.y < r.y + r.w) { rect = r; sp = speeds[i]; }
    }
    vec2 local = (vUv - rect.xy) / rect.zw;            // 0..1 inside this view
    vec2 centre = rect.xy + rect.zw * vec2(0.5, 0.55);
    vec2 toC = centre - vUv;
    float edge = length((local - vec2(0.5, 0.55)) * vec2(rect.z / rect.w * 1.0, 1.0) * 2.0); // 0 centre, ~1 edges
    vec3 col = fxaa > 0.5 ? smoothEdges(vUv) : texture2D(scene, vUv).rgb;
    // Radial speed blur: pulls the edges toward the centre of the view.
    if (sp > 0.01 && blurOn > 0.5) {
      float amt = sp * 0.035 * smoothstep(0.25, 1.0, edge);
      vec3 acc = col;
      for (int k = 1; k < 6; k++) {
        vec2 uv = vUv + toC * amt * float(k) / 5.0;
        uv = clamp(uv, rect.xy + 0.001, rect.xy + rect.zw - 0.001);
        acc += texture2D(scene, uv).rgb;
      }
      col = acc / 6.0;
    }
    col += texture2D(bloom, vUv).rgb * 0.85;
    // Grade: a little more saturation and contrast.
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, sat);
    col = clamp(col, 0.0, 1.0);
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
    // Speed streaks: white lines in polar coordinates around the view's centre, racing outward.
    if (sp > 0.2) {
      vec2 d = (local - vec2(0.5, 0.55)) * vec2(rect.z / rect.w, 1.0);
      float a = atan(d.y, d.x), r = length(d);
      float lane = floor(a * 40.0);
      float h = hash(lane + floor(time * 6.0) * 7.13);
      float streak = step(0.82, h) * smoothstep(0.38, 0.75, r) * (1.0 - smoothstep(0.0, 0.5, abs(fract(a * 40.0) - 0.5) * 2.0 - 0.5));
      float run = fract(r * 1.5 - time * 3.0 + hash(lane) );
      streak *= smoothstep(0.0, 0.2, run) * (1.0 - smoothstep(0.5, 0.8, run));
      col = mix(col, vec3(1.0), streak * (sp - 0.2) * 1.1);
    }
    // Vignette, per view.
    vec2 v = local - 0.5;
    col *= 1.0 - dot(v, v) * 0.45;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

function pass(frag: string, uniforms: Record<string, THREE.IUniform>) {
  const m = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return { m, scene };
}

export class Post {
  private rt: THREE.WebGLRenderTarget;
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private bright = pass(brightFrag, { src: { value: null } });
  private blur = pass(blurFrag, { src: { value: null }, dir: { value: new THREE.Vector2() } });
  private comp = pass(compositeFrag, {
    scene: { value: null }, bloom: { value: null }, time: { value: 0 }, count: { value: 0 }, blurOn: { value: 1 }, fxaa: { value: 0 }, texel: { value: new THREE.Vector2() }, sat: { value: SAT },
    rects: { value: Array.from({ length: MAX_VIEWS }, () => new THREE.Vector4()) }, speeds: { value: new Array(MAX_VIEWS).fill(0) },
  });
  private w = 1; private h = 1; private scale = 1;
  private quality: 'low' | 'high';

  constructor(private renderer: THREE.WebGLRenderer, quality: 'low' | 'high') {
    this.quality = quality;
    // 8-bit buffers (half the memory traffic of half-float on integrated GPUs). No MSAA: resolving it
    // once per view tripled the frame time on the UHD 770; High smooths edges in the composite instead.
    const type = THREE.UnsignedByteType;
    const opts = { type, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type });
    this.comp.m.uniforms.fxaa.value = quality === 'high' ? 1 : 0;
    this.a = new THREE.WebGLRenderTarget(1, 1, opts);
    this.b = new THREE.WebGLRenderTarget(1, 1, opts);
  }

  /** Off-screen image = canvas size x scale (render scale). Bloom at half (High) or quarter (Low) of that. */
  setSize(w: number, h: number, scale: number) {
    if (w === this.w && h === this.h && scale === this.scale) return;
    this.w = w; this.h = h; this.scale = scale;
    const sw = Math.max(1, Math.round(w * scale)), sh = Math.max(1, Math.round(h * scale));
    this.rt.setSize(sw, sh);
    this.comp.m.uniforms.texel.value.set(1 / sw, 1 / sh);
    const d = this.quality === 'high' ? 2 : 4;
    this.a.setSize(Math.max(1, sw / d | 0), Math.max(1, sh / d | 0));
    this.b.setSize(Math.max(1, sw / d | 0), Math.max(1, sh / d | 0));
  }

  /** High: edge smoothing and half-res bloom. Low: neither smoothing, quarter-res bloom. */
  setQuality(q: 'low' | 'high') {
    if (q === this.quality) return;
    this.quality = q;
    this.comp.m.uniforms.fxaa.value = q === 'high' ? 1 : 0;
    const w = this.w, h = this.h, s = this.scale;
    this.w = -1;
    this.setSize(w, h, s);
  }

  /** Turn the radial blur on or off (the first thing Low cuts if it's over budget). */
  set blurOn(on: boolean) { this.comp.m.uniforms.blurOn.value = on ? 1 : 0; }
  /** Colour saturation of the grade: 1 is untouched; SAT normally, SAT_FINAL on the final lap. */
  set saturation(s: number) { this.comp.m.uniforms.sat.value = s; }

  /** Start a frame: clear the off-screen image. */
  begin() {
    const r = this.renderer;
    this.rt.scissorTest = false;
    this.rt.viewport.set(0, 0, this.rt.width, this.rt.height);
    r.setRenderTarget(this.rt);
    r.clear();
  }

  /** Point rendering at one view's rectangle (CSS pixels, top-left origin) inside the off-screen image. */
  view(x: number, y: number, w: number, h: number) {
    const s = this.scale, H = this.rt.height;
    const px = Math.round(x * s), pw = Math.round((x + w) * s) - px;
    const py = H - Math.round((y + h) * s), ph = H - Math.round(y * s) - py;
    this.rt.viewport.set(px, py, pw, ph);
    this.rt.scissor.set(px, py, pw, ph);
    this.rt.scissorTest = true;
    this.renderer.setRenderTarget(this.rt);
  }

  /** Bloom, then composite to the screen with each view's speed effects. */
  end(views: { rect: Rect; speed: number }[], time: number) {
    const r = this.renderer;
    const draw = (p: { scene: THREE.Scene }, target: THREE.WebGLRenderTarget | null) => { r.setRenderTarget(target); r.render(p.scene, this.cam); };
    this.bright.m.uniforms.src.value = this.rt.texture;
    draw(this.bright, this.a);
    for (let i = 0; i < 2; i++) {
      this.blur.m.uniforms.src.value = this.a.texture;
      this.blur.m.uniforms.dir.value.set(1 / this.a.width, 0);
      draw(this.blur, this.b);
      this.blur.m.uniforms.src.value = this.b.texture;
      this.blur.m.uniforms.dir.value.set(0, 1 / this.a.height);
      draw(this.blur, this.a);
    }
    const u = this.comp.m.uniforms;
    u.scene.value = this.rt.texture;
    u.bloom.value = this.a.texture;
    u.time.value = time;
    u.count.value = Math.min(MAX_VIEWS, views.length);
    views.slice(0, MAX_VIEWS).forEach((v, i) => {
      u.rects.value[i].set(v.rect.x / this.w, 1 - (v.rect.y + v.rect.h) / this.h, v.rect.w / this.w, v.rect.h / this.h);
      u.speeds.value[i] = v.speed;
    });
    r.setScissorTest(false);
    r.setViewport(0, 0, this.w, this.h);
    draw(this.comp, null);
    r.setScissorTest(true);
  }
}
