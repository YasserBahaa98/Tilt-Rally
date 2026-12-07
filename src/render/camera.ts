// Chase camera: sits behind and above the kart, swings round smoothly (so drifts show the kart
// sliding), and widens with speed and boost so you feel it. Look back flips it to face behind.
// Each player picks a placement with the Camera button (kept between races).
import * as THREE from 'three';
import type { KartState } from '../sim/kart.ts';

/** back: metres behind the kart (negative = in front, on the bumper); up: height; ahead: look-at point. */
export interface CamPreset { name: string; back: number; up: number; ahead: number; lookUp: number; fov: number }
export const CAM_PRESETS: readonly CamPreset[] = [
  { name: 'Standard', back: 7.2, up: 3.2, ahead: 7, lookUp: 1.1, fov: 64 },
  { name: 'Far', back: 10.5, up: 4.8, ahead: 9, lookUp: 1, fov: 60 },
  { name: 'Close', back: 4.8, up: 2, ahead: 4, lookUp: 1, fov: 66 },
  { name: 'Bumper', back: -1.5, up: 1.15, ahead: 14, lookUp: 0.9, fov: 74 },
];
const BOOST_FOV = 12, SPEED_FOV = 10, WIDE_HFOV = 76;
const REF_TOP = 37; // m/s: the speed-FOV and rumble scale (about every kart's top speed)

export class ChaseCam {
  camera = new THREE.PerspectiveCamera(CAM_PRESETS[0].fov, 1, 0.1, 1200);
  preset: CamPreset = CAM_PRESETS[0];
  private yaw: number | null = null;
  private fov = CAM_PRESETS[0].fov;
  private rumbleT = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private shakeAmt = 0;
  private wasBack = false;
  private shakeT = 0;

  /** Kick the camera: landing 0.25, hit 0.5, wall 0.2. Decays over about a quarter of a second. */
  shake(amount: number) { this.shakeAmt = Math.max(this.shakeAmt, amount); }
  /** Jump straight to the kart next frame instead of flying there (a respawn). */
  cut() { this.yaw = null; }
  /** Widen the view by `deg` for a moment; it eases back on its own (a hit landed). */
  pulse(deg: number) { this.fov += deg; }

  update(k: KartState, at: { x: number; y: number; z: number; heading: number }, back: boolean, dt: number) {
    const c = this.preset, bumper = c.back < 0;
    const follow = 1 - Math.exp(-dt * (bumper ? 30 : 6)); // on the bumper you look where the kart points
    const first = this.yaw === null;
    // Lag the camera's yaw behind the kart's, so the kart visibly swings out in a drift.
    this.yaw = this.yaw === null ? at.heading : this.yaw + Math.atan2(Math.sin(at.heading - this.yaw), Math.cos(at.heading - this.yaw)) * follow;
    const yaw = this.yaw + (back ? Math.PI : 0);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const target = this.pos.set(at.x - fx * c.back, at.y + c.up, at.z - fz * c.back);
    const flipped = back !== this.wasBack;
    this.wasBack = back;
    if (back || first || flipped || bumper) this.camera.position.copy(target); // no swoop on the first frame, or through the kart when flipping either way
    else this.camera.position.lerp(target, 1 - Math.exp(-dt * 12));
    this.camera.lookAt(this.look.set(at.x + fx * c.ahead, at.y + c.lookUp, at.z + fz * c.ahead));
    // A light rumble near top speed (and more on boost): the road is fast, not smooth.
    const fast = Math.max(0, Math.min(1.4, k.speed / REF_TOP) - 0.8) * (k.air ? 0 : 1) * (k.boost > 0 ? 1.6 : 1);
    if (fast > 0) {
      this.rumbleT += dt;
      const r = this.rumbleT;
      this.camera.position.y += (Math.sin(r * 71) * 0.6 + Math.sin(r * 113) * 0.4) * 0.035 * fast;
      this.camera.position.x += Math.sin(r * 89 + 1) * 0.02 * fast;
    }
    if (this.shakeAmt > 0.005) {
      this.shakeT += dt;
      const s = this.shakeAmt, t = this.shakeT * 40;
      this.camera.position.x += Math.sin(t * 1.3) * s * 0.35;
      this.camera.position.y += Math.sin(t * 1.7 + 1) * s * 0.3;
      this.camera.rotation.z += Math.sin(t * 2.1 + 2) * s * 0.04;
      this.shakeAmt *= Math.exp(-dt * 12);
    }

    const FOV = c.fov;
    let want = FOV + (k.boost > 0 ? BOOST_FOV : 0) + SPEED_FOV * Math.min(1.2, Math.max(0, k.speed) / REF_TOP) ** 1.5;
    // Very wide views (2 players stacked, ~3.6:1): a fixed vertical FOV would be ~140° across and
    // fish-eyed. Set the horizontal FOV instead (78° at rest, scaled by the same speed/boost kick).
    const a = this.camera.aspect;
    if (a > 16 / 9) want = (2 * Math.atan(Math.tan(((WIDE_HFOV * want) / FOV) * (Math.PI / 360)) / a) * 180) / Math.PI;
    this.fov += (want - this.fov) * (1 - Math.exp(-dt * (want > this.fov + 2 ? 14 : 4))); // a boost kicks the view out fast, then it eases back
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }

  setAspect(a: number) {
    if (Math.abs(this.camera.aspect - a) > 1e-4) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }
  }
}
