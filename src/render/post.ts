// Post-processing, once for the whole screen: every view renders into one off-screen image, then
// one pass adds bloom, a colour grade, a vignette per view, and per-view speed lines and blur.
import * as THREE from 'three';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import type { Rect } from './layout.ts';
import { knob } from './knobs.ts';
import { sharpness } from './quality.ts';
import type { Grade } from './world/theme.ts';

const MAX_VIEWS = 6;
export const SAT = 1, SAT_FINAL = 1.18; // multiplies the course's own saturation: normal, and on the final lap (stronger colours)
const quadVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// SMAA on High at every view count: owner, 2026-12-12, "blurry" with more players next to solo (the FXAA fallback).
// It costs ~3 ms a frame on the UHD 770 (6 players 21.5 -> 24.5 ms). The FXAA path stays for SMAA_VIEWS below MAX_VIEWS.
const SMAA_THRESHOLD = 0.05, SMAA_SEARCH = 4, SMAA_VIEWS = MAX_VIEWS;

// Bloom knee: with the float scene buffer only what is brighter than white glows (lamps, neon, lava, flames),
// not lit snow or white paint. The 8-bit fallback clips at 1, so its knee sits just under white.
const KNEE_HDR = [1.0, 1.6], KNEE_LDR = [0.88, 1.0];
const brightFrag = `
  uniform sampler2D src; uniform vec2 knee; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(src, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(c * smoothstep(knee.x, knee.y, l), 1.0);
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
  uniform sampler2D scene; uniform sampler2D bloom; uniform float time; uniform int count; uniform float blurOn; uniform float fxaa; uniform vec2 texel; uniform float sat; uniform float sharp;
  uniform vec3 tint; uniform float lift; uniform float gain; uniform float bloomK;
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
    // Sharpen (owner, 2026-12-11: "kinda blurry"): push each pixel away from its 4 neighbours' average, held inside
    // their range so edges get crisper without halos. Stronger when the image is drawn smaller and stretched up.
    {
      vec3 n = texture2D(scene, vUv + vec2(0.0, texel.y)).rgb, s2 = texture2D(scene, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(scene, vUv + vec2(texel.x, 0.0)).rgb, w = texture2D(scene, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 lo = min(min(n, s2), min(e, w)), hi = max(max(n, s2), max(e, w));
      col = clamp(col + sharp * (col - 0.25 * (n + s2 + e + w)), min(lo, col), max(hi, col));
    }
    // Radial speed blur: pulls the edges toward the centre of the view.
    if (sp > 0.01 && blurOn > 0.5) {
      float amt = sp * 0.018 * smoothstep(0.25, 1.0, edge); // boost only, so half v1's strength is plenty
      vec3 acc = col;
      for (int k = 1; k < 6; k++) {
        vec2 uv = vUv + toC * amt * float(k) / 5.0;
        uv = clamp(uv, rect.xy + 0.001, rect.xy + rect.zw - 0.001);
        acc += texture2D(scene, uv).rgb;
      }
      col = acc / 6.0;
    }
    col += texture2D(bloom, vUv).rgb * 0.85 * bloomK;
    // The course's grade: tint and gain, lifted blacks, then a soft shoulder instead of a hard clip
    // (identity up to 0.8, then easing into white), saturation and a little contrast.
    col = col * tint * gain + lift * (1.0 - col);
    col = max(col, 0.0);
    col = mix(col, 0.8 + 0.2 * (1.0 - exp(-(col - 0.8) / 0.2)), step(0.8, col));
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
  /** High only: SMAA writes the edge-smoothed image here, and the composite reads it. */
  private aa: THREE.WebGLRenderTarget;
  private smaa = new SMAAPass();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private bright = pass(brightFrag, { src: { value: null }, knee: { value: new THREE.Vector2() } });
  private blur = pass(blurFrag, { src: { value: null }, dir: { value: new THREE.Vector2() } });
  private comp = pass(compositeFrag, {
    scene: { value: null }, bloom: { value: null }, time: { value: 0 }, count: { value: 0 }, blurOn: { value: 1 }, sharp: { value: 0.3 }, texel: { value: new THREE.Vector2() }, fxaa: { value: 0 }, sat: { value: SAT },
    tint: { value: new THREE.Color(1, 1, 1) }, lift: { value: 0 }, gain: { value: 1 }, bloomK: { value: 1 },
    rects: { value: Array.from({ length: MAX_VIEWS }, () => new THREE.Vector4()) }, speeds: { value: new Array(MAX_VIEWS).fill(0) },
  });
  private w = 1; private h = 1; private scale = 1;
  private quality: 'low' | 'high';
  private courseSat = 1; private satMult = SAT;
  /** True when the scene buffer holds colours brighter than white (R11G11B10 float); false on the 8-bit fallback. */
  readonly hdr: boolean;

  constructor(private renderer: THREE.WebGLRenderer, quality: 'low' | 'high') {
    this.quality = quality;
    // 32 bits a pixel either way: 11/11/10-bit float (room above white for bloom to pick out real lights) where the GPU can
    // render to it, else 8-bit stored as sRGB (no banding in the dark skies). No MSAA: resolving it once per view tripled
    // the frame time on the UHD 770; High smooths edges with SMAA (up to SMAA_VIEWS views) or the composite's FXAA instead.
    this.hdr = renderer.extensions.has('EXT_color_buffer_float');
    const opts: THREE.RenderTargetOptions = this.hdr
      ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false }
      : { type: THREE.UnsignedByteType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(1, 1, { ...opts, depthBuffer: true });
    if (!this.hdr) this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.bright.m.uniforms.knee.value.fromArray(this.hdr ? KNEE_HDR : KNEE_LDR);
    this.aa = new THREE.WebGLRenderTarget(1, 1, opts);
    if (!this.hdr) this.aa.texture.colorSpace = THREE.SRGBColorSpace;
    // The image is linear light, so contrast in the shadows is small: a lower edge threshold than SMAA's 0.1 (made for sRGB).
    const smaa = this.smaa as unknown as { _materialEdges: THREE.ShaderMaterial; _materialWeights: THREE.ShaderMaterial; _edgesRT: THREE.WebGLRenderTarget; _weightsRT: THREE.WebGLRenderTarget };
    smaa._materialEdges.defines.SMAA_THRESHOLD = String(SMAA_THRESHOLD);
    // Cheaper on the UHD 770: 8-bit edge and weight images (three uses half floats) and a shorter edge search.
    smaa._materialWeights.defines.SMAA_MAX_SEARCH_STEPS = String(SMAA_SEARCH);
    smaa._edgesRT.texture.type = THREE.UnsignedByteType;
    smaa._weightsRT.texture.type = THREE.UnsignedByteType;
    this.a = new THREE.WebGLRenderTarget(1, 1, opts);
    this.b = new THREE.WebGLRenderTarget(1, 1, opts);
    const u = this.comp.m.uniforms;
    knob('Post', 'bloom', u.bloomK, 'value', 0, 3);
    knob('Post', 'saturation', u.sat, 'value', 0, 2);
    knob('Post', 'sharpen', u.sharp, 'value', 0, 1.5);
    knob('Post', 'gain', u.gain, 'value', 0.5, 1.5);
    knob('Post', 'lift', u.lift, 'value', 0, 0.2);
  }

  /** The course's colour grade (from its theme). */
  set grade(g: Grade) {
    const u = this.comp.m.uniforms;
    u.tint.value.setHex(g.tint, THREE.LinearSRGBColorSpace);
    u.lift.value = g.lift; u.gain.value = g.gain; u.bloomK.value = g.bloom;
    this.courseSat = g.sat;
    u.sat.value = this.courseSat * this.satMult;
  }

  /** Off-screen image = canvas size x scale (render scale). Bloom at half (High) or quarter (Low) of that. */
  setSize(w: number, h: number, scale: number) {
    if (w === this.w && h === this.h && scale === this.scale) return;
    this.w = w; this.h = h; this.scale = scale;
    const sw = Math.max(1, Math.round(w * scale)), sh = Math.max(1, Math.round(h * scale));
    this.rt.setSize(sw, sh);
    if (this.quality === 'high') { this.aa.setSize(sw, sh); this.smaa.setSize(sw, sh); }
    else { this.aa.setSize(1, 1); this.smaa.setSize(1, 1); } // stepped down to Low: free High's full-size SMAA images
    this.comp.m.uniforms.texel.value.set(1 / sw, 1 / sh);
    this.comp.m.uniforms.sharp.value = sharpness(scale);
    const d = this.quality === 'high' ? 2 : 4;
    this.a.setSize(Math.max(1, sw / d | 0), Math.max(1, sh / d | 0));
    this.b.setSize(Math.max(1, sw / d | 0), Math.max(1, sh / d | 0));
  }

  /** High: SMAA (or FXAA past SMAA_VIEWS views) edge smoothing and half-res bloom. Low: neither smoothing, quarter-res bloom. */
  setQuality(q: 'low' | 'high') {
    if (q === this.quality) return;
    this.quality = q;
    const w = this.w, h = this.h, s = this.scale;
    this.w = -1;
    this.setSize(w, h, s);
  }

  /** Turn the radial blur on or off (the first thing Low cuts if it's over budget). */
  set blurOn(on: boolean) { this.comp.m.uniforms.blurOn.value = on ? 1 : 0; }
  /** Extra saturation on top of the course's: SAT normally, SAT_FINAL on the final lap. */
  set saturation(s: number) { this.satMult = s; this.comp.m.uniforms.sat.value = this.courseSat * s; }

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
    // No clear first: each pass's quad overwrites every pixel of its target (SMAA, which discards, keeps its own clears).
    const draw = (p: { scene: THREE.Scene }, target: THREE.WebGLRenderTarget | null) => { r.setRenderTarget(target); r.autoClear = false; r.render(p.scene, this.cam); r.autoClear = true; };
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
    const smaa = this.quality === 'high' && views.length <= SMAA_VIEWS;
    if (smaa) this.smaa.render(r, this.aa, this.rt, 0, false);
    u.scene.value = smaa ? this.aa.texture : this.rt.texture;
    u.fxaa.value = this.quality === 'high' && !smaa ? 1 : 0;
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
