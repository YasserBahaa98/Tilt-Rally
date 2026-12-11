// Karts on track: the kart model and its driver, interpolated between sim ticks and
// animated from the kart state (wheels, steering, lean, landing squash, the driver's reactions).
import * as THREE from 'three';
import { DT, TRICK_TIME, type KartState } from '../sim/kart.ts';
import type { Race } from '../sim/race.ts';
import { faceFor } from './face.ts';
import { buildKartModel, wheelContacts, type KartModel } from './models/kart.ts';
import type { VehicleId } from '../sim/vehicles.ts';
import { buildDriver, driverBody, type Driver } from './models/driver.ts';
import { TEX } from './textures.ts';
import { at, merge } from './geo.ts';
import { spring, type Spring } from './spring.ts';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const lerpAngle = (a: number, b: number, t: number) => a + angleDiff(a, b) * t;
const clamp = THREE.MathUtils.clamp;
// Body spring (B3): nose up under acceleration, down under braking; roll out of turns; squash on a landing, harder from higher.
const PITCH_PER_ACCEL = 0.005, PITCH_MAX = 0.12, ROLL_MAX = 0.2, LAND_SQUASH = 0.035, SQUASH_MAX = 0.3;
const SQUASH_STIFF = 420, SQUASH_DAMP = 20;
const HOP_TIME = 0.55, HOP_HEIGHT = 1.3; // a hazard knocks the kart up into the air (an orb just spins it flat)

interface View { m: KartModel; driver: Driver; shadow: THREE.Mesh; bubble: THREE.Mesh; comet: THREE.Mesh; hulls: THREE.Object3D[]; size: number; steer: number; wasAir: boolean; wheel: number; blink: boolean; drift: number; snap: number; yaw: number;
  pitch: Spring; roll: Spring; sq: Spring; hop: number; bodyY: number }

/** How far a drifting kart's body swings tail-out (rad; + turns the nose left): 17° at a neutral steer, 26° steering in,
 *  easing in over the drift's first 0.4 s like the drift's own turn. Visual only: the sim's heading is the path. */
export function driftYaw(driftDir: number, driftCharge: number, steer: number): number {
  if (driftDir === 0) return 0;
  const s = clamp(steer * driftDir, -1, 1); // +1 into the drift, -1 out: the angle follows the steer both ways
  // 8° level, 17° at half steer, 45° fully in, 3° fully out: gentle round the centre, steering sets the angle.
  return -driftDir * (s >= 0 ? 0.14 + 0.65 * s * s : 0.14 + 0.09 * s) * Math.min(1, driftCharge / 0.4);
}

/** The race number on a seat's kart: phones 1-6, keyboards K1/K2, dummies 7 and up. */
export const raceNumber = (seat: number) => (seat >= 201 ? String(seat - 194) : seat >= 101 ? `K${seat - 100}` : String(seat));

export function buildKarts(race: Race, scene: THREE.Object3D, colors: string[]) {
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1d1b2e, map: TEX.contact(), transparent: true, opacity: 0.8, depthWrite: false });
  /** The kart's contact shadow, one mesh: a body blob plus a small dark patch under each wheel (or Hover pad). */
  const shadowFor = (id: VehicleId) => {
    const contacts = wheelContacts(id), mid = contacts.reduce((s, [, z]) => s + z, 0) / contacts.length;
    const flat = (w: number, d: number, x: number, y: number, z: number) => at(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, y, z);
    return merge([flat(2.3, 2.8, 0, 0.05, mid), ...contacts.map(([x, z]) => flat(0.8, 1.0, x, 0.06, z))]);
  };
  // Shield: a glassy bubble round the kart, fresnel-bright at the rim.
  const bubbleGeo = new THREE.SphereGeometry(1.7, 24, 16).scale(1, 0.85, 1.25).translate(0, 0.9, 0);
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float time; varying vec3 vN; varying vec3 vV; void main() { float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float band = 0.5 + 0.5 * sin(vN.y * 14.0 - time * 5.0); gl_FragColor = vec4(vec3(0.35, 0.85, 1.0) * (f * 1.4 + band * 0.08), 1.0); }',
  });
  // Comet Ride: a fiery teardrop shell round the kart, its tail streaming back, flickering (same fresnel look, fire colours).
  const cometGeo = new THREE.SphereGeometry(1.8, 24, 16).scale(1.05, 0.95, 1).translate(0, 0, 0);
  { const pos = cometGeo.attributes.position; // stretch the back half into a tail
    for (let n = 0; n < pos.count; n++) { const z = pos.getZ(n); if (z < 0) pos.setZ(n, z * 3.2); }
    cometGeo.translate(0, 0.9, 0.2); cometGeo.computeVertexNormals(); }
  const cometMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: bubbleMat.uniforms.time },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vZ; void main() { vZ = position.z; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float time; varying vec3 vN; varying vec3 vV; varying float vZ; void main() { float f = pow(1.0 - abs(dot(vN, vV)), 1.8); float lick = 0.5 + 0.5 * sin(vZ * 3.0 + time * 18.0); float tail = clamp(1.0 + vZ / 6.0, 0.0, 1.0); gl_FragColor = vec4(mix(vec3(1.0, 0.7, 0.2), vec3(1.0, 0.25, 0.02), f) * (f * 1.5 + 0.1 + lick * 0.2) * tail, 1.0); }',
  });

  const views: View[] = race.racers.map((r, i) => {
    const m = buildKartModel(r.vehicle, colors[i], [driverBody(colors[i])], raceNumber(r.seat));
    const driver = buildDriver(colors[i]);
    m.seat.add(driver.root);
    const shadow = new THREE.Mesh(shadowFor(r.vehicle), shadowMat);
    shadow.renderOrder = -1;
    m.root.add(shadow);
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.visible = false;
    m.root.add(bubble);
    const comet = new THREE.Mesh(cometGeo, cometMat);
    comet.visible = false;
    m.root.add(comet);
    scene.add(m.root);
    const hulls: THREE.Object3D[] = [];
    m.root.traverse((o) => { if (o.name === 'outline') hulls.push(o); });
    return { m, driver, shadow, bubble, comet, hulls, size: 1, steer: 0, wasAir: false, wheel: 0, blink: false, drift: 0, snap: 0, yaw: 0,
      pitch: { x: 0, v: 0 }, roll: { x: 0, v: 0 }, sq: { x: 0, v: 0 }, hop: 0, bodyY: m.body.position.y };
  });

  return {
    /** Per view, before rendering it: far karts drop their outlines (a thin line nobody sees costs a full draw),
     *  and another kart right on top of this view's camera is hidden so it can't fill the whole view. */
    /** The 3-player overhead map: karts drawn big enough to see from 600 m up (and back). */
    mapMode(on: boolean) { for (const v of views) { v.m.root.scale.setScalar(on ? 7 : v.size); v.m.root.visible = true; } },
    lod(camera: THREE.Camera, own: number) {
      views.forEach((v, i) => {
        const d2 = v.m.root.position.distanceToSquared(camera.position);
        for (const h of v.hulls) h.visible = d2 < 45 * 45;
        v.m.root.visible = i === own || (!v.blink && d2 > 3.2 * 3.2); // never hide your own kart: it glows instead
      });
    },
    /** A hazard knocked kart i: it is thrown up as it spins (an orb or a mine only spins it). */
    hop(i: number) { const v = views[i]; if (v) v.hop = HOP_TIME; },
    /** Draw each kart between its previous tick (prev) and the current one. dt is the frame time. */
    update(race: Race, prev: KartState[], alpha: number, dt: number) {
      bubbleMat.uniforms.time.value += dt;
      const clock = bubbleMat.uniforms.time.value;
      race.racers.forEach((r, i) => {
        const k = r.k, p = prev[i] ?? k, v = views[i], m = v.m;
        m.root.position.set(lerp(p.x, k.x, alpha), lerp(p.y, k.y, alpha), lerp(p.z, k.z, alpha));
        // The body swings tail-out in a drift, and a wall's heading snap is eased out instead of popping.
        // snap: seconds left to ease the body round after a wall turned it hard (not while spinning: that is meant to whirl).
        const yaw = lerpAngle(p.heading, k.heading, alpha);
        v.snap = k.walled && k.spin === 0 && Math.abs(angleDiff(p.heading, k.heading)) > 0.2 ? 0.15 : Math.max(0, v.snap - dt);
        v.yaw = v.snap > 0 ? v.yaw + angleDiff(v.yaw, yaw) * (1 - Math.exp(-dt / 0.05)) : yaw;
        v.drift += (driftYaw(k.driftDir, k.driftCharge, v.steer) - v.drift) * (1 - Math.exp(-dt * 10));
        m.root.rotation.y = v.yaw + v.drift;
        // Power Surge: low-power mode makes the kart small for a while (eased in and out).
        v.size += ((k.shrink > 0 ? 0.68 : 1) - v.size) * (1 - Math.exp(-dt * 8));
        m.root.scale.setScalar(v.size);
        v.comet.visible = k.comet > 0;
        if (k.comet > 0) v.comet.scale.set(1, 1, 1 + Math.sin(clock * 20) * 0.06);
        v.bubble.visible = k.comet === 0 && (k.shield > 0 || k.guard > 0); // back from the lava: the same glow as a shield, it can't be hit either
        // Back from the lava, untouchable: it blinks in the other views (faster as the guard runs out); its own view keeps it steady.
        v.blink = k.guard > 0 && Math.floor(clock * (k.guard < 1 ? 16 : 8)) % 2 === 1; // applied per view in lod()
        if (k.shield > 0) v.bubble.scale.setScalar(1 + Math.sin(bubbleMat.uniforms.time.value * 6) * 0.03 * (k.shield < 1.5 ? 3 : 1));

        // Steering, from the heading change per tick (right lowers heading); spinning doesn't count.
        const turn = k.spin > 0 ? 0 : clamp(-angleDiff(p.heading, k.heading) / DT / 2, -1, 1);
        v.steer += (turn - v.steer) * (1 - Math.exp(-dt * 12));
        for (const f of m.frontPivots) f.rotation.y = -v.steer * 0.45;

        // Wheels roll with speed.
        v.wheel += (k.speed * dt) / 0.4;
        for (const w of m.wheels) w.rotation.x = v.wheel;

        // Body, on springs: leans out of turns and drifts, pitches with the throttle (and in the air), squashes on landing.
        if (v.wasAir && !k.air) v.sq.v -= Math.min(SQUASH_MAX / LAND_SQUASH, Math.abs(p.vy)) * LAND_SQUASH * 20;
        v.wasAir = k.air;
        const accel = k.air || k.spin > 0 ? 0 : (k.speed - p.speed) / DT;
        spring(v.pitch, k.air ? clamp(-k.vy * 0.025, -0.3, 0.3) : clamp(-accel * PITCH_PER_ACCEL, -PITCH_MAX, PITCH_MAX), dt);
        spring(v.roll, clamp(-v.steer * 0.06 - k.driftDir * 0.08, -ROLL_MAX, ROLL_MAX), dt);
        spring(v.sq, 0, dt, SQUASH_STIFF, SQUASH_DAMP);
        const sq = clamp(-v.sq.x, -SQUASH_MAX, SQUASH_MAX); // > 0: squashed
        m.body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
        m.body.rotation.z = v.roll.x + (k.trick > 0 ? (1 - k.trick / TRICK_TIME) ** 0.7 * Math.PI * 2 : 0); // jump trick: one barrel roll
        m.body.rotation.x = v.pitch.x;
        v.hop = Math.max(0, v.hop - dt);
        m.body.position.y = v.bodyY + (v.hop > 0 ? Math.sin((1 - v.hop / HOP_TIME) * Math.PI) * HOP_HEIGHT : 0);

        // Driver: leans into the turn, head bobs on landings and turns to look.
        const rb = v.driver;
        rb.head.position.y = 0.98 - Math.max(0, sq) * 0.2;
        rb.setMood(faceFor(k, r.finish !== null, r.place));
        rb.animate(dt, v.steer, clock);

        // Shadow stays on the road while airborne, shrinking with height.
        const drop = k.air ? Math.max(0, m.root.position.y - race.track.at(k.s).y) : 0;
        v.shadow.position.y = -drop;
        v.shadow.scale.setScalar(1 / (1 + drop * 0.15));
      });
    },
  };
}
