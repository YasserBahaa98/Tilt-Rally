// Karts on track: the kart model and its wind-up robot, interpolated between sim ticks and
// animated from the kart state (wheels, steering, lean, landing squash, key, face).
import * as THREE from 'three';
import { DT, type KartState } from '../sim/kart.ts';
import type { Race } from '../sim/race.ts';
import { faceFor } from './face.ts';
import { buildKartModel, type KartModel } from './models/kart.ts';
import { buildRobot, robotBody, type Robot } from './models/robot.ts';
import { TEX } from './textures.ts';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const lerpAngle = (a: number, b: number, t: number) => a + angleDiff(a, b) * t;
const clamp = THREE.MathUtils.clamp;

interface View { m: KartModel; robot: Robot; shadow: THREE.Mesh; bubble: THREE.Mesh; hulls: THREE.Object3D[]; size: number; steer: number; squash: number; wasAir: boolean; key: number; wheel: number }

export function buildKarts(race: Race, scene: THREE.Object3D, colors: string[]) {
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1d1b2e, map: TEX.soft(), transparent: true, opacity: 0.55, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(2.6, 3.0).rotateX(-Math.PI / 2).translate(0, 0.05, 0);
  // Shield: a glassy bubble round the kart, fresnel-bright at the rim.
  const bubbleGeo = new THREE.SphereGeometry(1.7, 24, 16).scale(1, 0.85, 1.25).translate(0, 0.9, 0);
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float time; varying vec3 vN; varying vec3 vV; void main() { float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float band = 0.5 + 0.5 * sin(vN.y * 14.0 - time * 5.0); gl_FragColor = vec4(vec3(0.35, 0.85, 1.0) * (f * 1.4 + band * 0.08), 1.0); }',
  });

  const views: View[] = race.racers.map((r, i) => {
    const m = buildKartModel(r.vehicle, colors[i], [robotBody(colors[i])]);
    const robot = buildRobot(colors[i]);
    m.seat.add(robot.root);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.renderOrder = -1;
    m.root.add(shadow);
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.visible = false;
    m.root.add(bubble);
    scene.add(m.root);
    const hulls: THREE.Object3D[] = [];
    m.root.traverse((o) => { if (o.name === 'outline') hulls.push(o); });
    return { m, robot, shadow, bubble, hulls, size: 1, steer: 0, squash: 0, wasAir: false, key: 0, wheel: 0 };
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
        v.m.root.visible = i === own || d2 > 3.2 * 3.2;
      });
    },
    /** Draw each kart between its previous tick (prev) and the current one. dt is the frame time. */
    update(race: Race, prev: KartState[], alpha: number, dt: number) {
      bubbleMat.uniforms.time.value += dt;
      race.racers.forEach((r, i) => {
        const k = r.k, p = prev[i] ?? k, v = views[i], m = v.m;
        m.root.position.set(lerp(p.x, k.x, alpha), lerp(p.y, k.y, alpha), lerp(p.z, k.z, alpha));
        m.root.rotation.y = lerpAngle(p.heading, k.heading, alpha);
        // Power Surge: low-power mode makes the kart small for a while (eased in and out).
        v.size += ((k.shrink > 0 ? 0.68 : 1) - v.size) * (1 - Math.exp(-dt * 8));
        m.root.scale.setScalar(v.size);
        v.bubble.visible = k.shield > 0;
        if (k.shield > 0) v.bubble.scale.setScalar(1 + Math.sin(bubbleMat.uniforms.time.value * 6) * 0.03 * (k.shield < 1.5 ? 3 : 1));

        // Steering, from the heading change per tick (right lowers heading); spinning doesn't count.
        const turn = k.spin > 0 ? 0 : clamp(-angleDiff(p.heading, k.heading) / DT / 2, -1, 1);
        v.steer += (turn - v.steer) * (1 - Math.exp(-dt * 12));
        for (const f of m.frontPivots) f.rotation.y = -v.steer * 0.45;

        // Wheels roll with speed.
        v.wheel += (k.speed * dt) / 0.4;
        for (const w of m.wheels) w.rotation.x = v.wheel;

        // Body: leans out of turns and drifts, pitches in the air, squashes on landing.
        if (v.wasAir && !k.air) v.squash = 0.14;
        v.wasAir = k.air;
        v.squash = Math.max(0, v.squash - dt);
        const sq = v.squash > 0 ? Math.sin((v.squash / 0.14) * Math.PI) : 0;
        m.body.scale.set(1 + sq * 0.08, 1 - sq * 0.15, 1 + sq * 0.08);
        m.body.rotation.z = clamp(-v.steer * 0.06 - k.driftDir * 0.08, -0.2, 0.2);
        m.body.rotation.x = k.air ? clamp(-k.vy * 0.025, -0.3, 0.3) : 0;

        // Driver: leans into the turn, head bobs on landings and turns to look.
        const rb = v.robot;
        rb.head.position.y = 1.1 - sq * 0.1;
        rb.head.rotation.set(0, -v.steer * 0.25, v.steer * 0.1);
        // Key: ticks along when cruising, whirs on boost, unwinds backwards when hit.
        const rate = k.spin > 0 ? -14 : (1 + Math.max(0, k.speed) / 10) * (k.boost > 0 ? 4 : 1);
        v.key += rate * dt;
        rb.key.rotation.z = v.key;
        rb.setFace(faceFor(k, r.finish !== null, r.place));

        // Shadow stays on the road while airborne, shrinking with height.
        const drop = k.air ? Math.max(0, m.root.position.y - race.track.at(k.s).y) : 0;
        v.shadow.position.y = -drop;
        v.shadow.scale.setScalar(1 / (1 + drop * 0.15));
      });
    },
  };
}
