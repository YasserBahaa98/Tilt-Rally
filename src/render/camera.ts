// Chase camera: sits behind and above the kart, swings round smoothly (so drifts show the kart
// sliding), and widens with speed and boost so you feel it. Look back flips it to face behind.
import * as THREE from 'three';
import type { KartState } from '../sim/kart.ts';

const BACK = 6, UP = 2.5, AHEAD = 4, FOV = 70, BOOST_FOV = 12, SPEED_FOV = 6, WIDE_HFOV = 78;

export class ChaseCam {
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1200);
  private yaw: number | null = null;
  private fov = FOV;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();

  update(k: KartState, at: { x: number; y: number; z: number; heading: number }, back: boolean, dt: number) {
    const follow = 1 - Math.exp(-dt * 6);
    const first = this.yaw === null;
    // Lag the camera's yaw behind the kart's, so the kart visibly swings out in a drift.
    this.yaw = this.yaw === null ? at.heading : this.yaw + Math.atan2(Math.sin(at.heading - this.yaw), Math.cos(at.heading - this.yaw)) * follow;
    const yaw = this.yaw + (back ? Math.PI : 0);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const target = this.pos.set(at.x - fx * BACK, at.y + UP, at.z - fz * BACK);
    if (back || first) this.camera.position.copy(target); // no swoop on the first frame or when flipping to look back
    else this.camera.position.lerp(target, 1 - Math.exp(-dt * 12));
    this.camera.lookAt(this.look.set(at.x + fx * AHEAD, at.y + 1, at.z + fz * AHEAD));

    let want = FOV + (k.boost > 0 ? BOOST_FOV : 0) + SPEED_FOV * Math.min(1, Math.max(0, k.speed) / 30);
    // Very wide views (2 players stacked, ~3.6:1): a fixed vertical FOV would be ~140° across and
    // fish-eyed. Set the horizontal FOV instead (78° at rest, scaled by the same speed/boost kick).
    const a = this.camera.aspect;
    if (a > 16 / 9) want = (2 * Math.atan(Math.tan(((WIDE_HFOV * want) / FOV) * (Math.PI / 360)) / a) * 180) / Math.PI;
    this.fov += (want - this.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }

  setAspect(a: number) {
    if (Math.abs(this.camera.aspect - a) > 1e-4) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }
  }
}
