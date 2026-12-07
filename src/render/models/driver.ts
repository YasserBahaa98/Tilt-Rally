// The driver: a racer in a suit and gloves in the player's colour, under a full-face helmet with a
// tinted visor. No face: reactions show in the body (the helmet turns and tilts, a hand goes up).
import * as THREE from 'three';
import type { Expression } from '../face.ts';
import { merge, paint, shade } from '../geo.ts';
import { TOON, outline } from '../style.ts';

export interface Driver {
  root: THREE.Group;
  head: THREE.Object3D;
  /** Pick the pose for a mood (what the kart is doing). */
  setMood(e: Expression): void;
  /** Ease toward the pose: dt in s, steer -1..1, t a running clock (s). */
  animate(dt: number, steer: number, t: number): void;
}

const SUIT_TRIM = 0xf2f2ee, DARK = 0x22252d, VISOR = 0x111a24, VISOR_GLINT = 0x4d6a86;
const SHOULDER_Y = 0.7, WHEEL: [number, number, number] = [0.17, 0.5, 0.52], HEAD_Y = 0.98;

/** A capsule from a to b (seat space). */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, color: THREE.ColorRepresentation) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len), 3, 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  return paint(g.translate(mid.x, mid.y, mid.z), color);
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** An arm from the shoulder to the wheel: upper arm, forearm with a trim cuff, glove. side: +1 right, -1 left. */
function arm(side: number, suit: THREE.Color, glove: THREE.Color, origin = v3(0, 0, 0)) {
  const sh = v3(side * 0.21, SHOULDER_Y, 0.02).sub(origin), el = v3(side * 0.26, 0.5, 0.26).sub(origin);
  const hand = v3(side * WHEEL[0], WHEEL[1], WHEEL[2]).sub(origin);
  return [
    limb(sh, el, 0.062, suit),
    limb(el, hand, 0.055, suit),
    limb(el.clone().lerp(hand, 0.72), el.clone().lerp(hand, 0.8), 0.06, SUIT_TRIM), // cuff
    paint(new THREE.SphereGeometry(0.065, 10, 8).scale(1, 0.85, 1.25).translate(hand.x, hand.y, hand.z), glove),
  ];
}

/** Torso, left arm and legs: static, merged into the kart (one draw call). The right arm and head move. */
export function driverBody(color: string): THREE.BufferGeometry {
  const suit = new THREE.Color(color), glove = shade(color, -0.18);
  return merge([
    // Torso: a slightly flattened capsule, leaning back into the seat.
    paint(new THREE.CapsuleGeometry(0.18, 0.28, 4, 12).scale(1.2, 1, 0.8).rotateX(-0.18).translate(0, 0.47, -0.02), suit),
    limb(v3(0.215, 0.33, 0.1), v3(0.2, 0.68, -0.04), 0.022, SUIT_TRIM), // side stripes
    limb(v3(-0.215, 0.33, 0.1), v3(-0.2, 0.68, -0.04), 0.022, SUIT_TRIM),
    paint(new THREE.CylinderGeometry(0.11, 0.14, 0.1, 12).translate(0, 0.79, 0), DARK), // collar / neck support
    limb(v3(-0.21, SHOULDER_Y, 0.02), v3(0.21, SHOULDER_Y, 0.02), 0.07, suit), // shoulders
    ...arm(-1, suit, glove),
    // Legs, mostly hidden in the footwell: thighs out to the pedals.
    limb(v3(0.1, 0.22, 0.05), v3(0.12, 0.25, 0.6), 0.075, shade(color, -0.1)),
    limb(v3(-0.1, 0.22, 0.05), v3(-0.12, 0.25, 0.6), 0.075, shade(color, -0.1)),
  ]);
}

/** The helmet (with visor) and the right arm: the parts that move. */
export function buildDriver(color: string): Driver {
  const suit = new THREE.Color(color), glove = shade(color, -0.18);
  const root = new THREE.Group();

  const head = new THREE.Group();
  head.position.set(0, HEAD_Y, 0.02);
  const R = 0.2;
  // Visor and chin bar: slices of a slightly larger sphere over the front of the shell.
  const slice = (r: number, phi0: number, phiLen: number, th0: number, thLen: number, c: THREE.ColorRepresentation) =>
    paint(new THREE.SphereGeometry(r, 20, 10, phi0, phiLen, th0, thLen).scale(1, 1.04, 1.12), c);
  const front = Math.PI / 2 - 0.95; // phi measured from +x round towards -z; this centres the slice on +z
  const helmet = new THREE.Mesh(merge([
    paint(new THREE.SphereGeometry(R, 24, 16).scale(1, 1.04, 1.12), suit),
    // An even-width stripe over the crown, from the visor's top edge round to the back.
    paint(new THREE.TorusGeometry(R * 1.02, 0.022, 6, 28, Math.PI * 0.95).rotateY(Math.PI / 2).rotateX(-Math.PI * 0.08).scale(1, 1.04, 1.12), SUIT_TRIM),
    slice(R * 1.02, front, 1.9, Math.PI * 0.36, Math.PI * 0.2, VISOR), // tinted visor
    slice(R * 1.03, front + 0.25, 0.5, Math.PI * 0.38, Math.PI * 0.05, VISOR_GLINT), // a glint across it
    slice(R * 1.015, front + 0.1, 1.7, Math.PI * 0.58, Math.PI * 0.14, shade(color, -0.12)), // chin bar
    paint(new THREE.BoxGeometry(0.2, 0.025, 0.07).rotateX(0.25).translate(0, 0.17, -0.2), DARK), // rear spoiler
  ]), TOON.actor);
  outline(helmet, 0.018);
  head.add(helmet);
  root.add(head);

  // Right arm: pivots at the shoulder so it can come off the wheel and go up.
  const armPivot = new THREE.Group();
  const sh = v3(0.21, SHOULDER_Y, 0.02);
  armPivot.position.copy(sh);
  armPivot.add(new THREE.Mesh(merge(arm(1, suit, glove, sh)), TOON.actor));
  root.add(armPivot);

  let mood: Expression = 'happy';
  const cur = { yaw: 0, pitch: 0, roll: 0, raise: 0 };
  return {
    root, head,
    setMood(e) { mood = e; },
    animate(dt, steer, t) {
      // Targets: look into the turn; tuck down when flat out or boosting; slump when zapped;
      // shake the head after a spin; a fist in the air at the finish.
      let yaw = -steer * 0.35, pitch = 0, roll = steer * 0.12, raise = 0;
      if (mood === 'focus') pitch = 0.12;
      if (mood === 'boost') pitch = -0.1;
      if (mood === 'smirk') { yaw = -steer * 0.6; roll = steer * 0.18; }
      if (mood === 'hurt' || mood === 'static') { pitch = 0.4; yaw *= 0.3; }
      if (mood === 'dizzy') { yaw = Math.sin(t * 9) * 0.5; roll = Math.sin(t * 7) * 0.2; }
      if (mood === 'cheer') { raise = 1; pitch = -0.25; yaw = Math.sin(t * 2) * 0.3; }
      const e = 1 - Math.exp(-dt * 10), er = 1 - Math.exp(-dt * 6);
      cur.yaw += (yaw - cur.yaw) * e; cur.pitch += (pitch - cur.pitch) * e; cur.roll += (roll - cur.roll) * e; cur.raise += (raise - cur.raise) * er;
      head.rotation.set(cur.pitch, cur.yaw, cur.roll, 'YXZ');
      // Raised: the whole arm swings up and out from the shoulder, with a little wave.
      armPivot.rotation.set(-cur.raise * 2.3, 0, cur.raise * (0.35 + Math.sin(t * 6) * 0.08));
    },
  };
}
