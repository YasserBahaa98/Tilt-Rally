// Karts on display outside a race: garage turntables, the results podium, the title diorama.
// A Stage is a little scene of its own with its own light, drawn over the world into a rectangle.
import * as THREE from 'three';
import type { VehicleId } from '../sim/vehicles.ts';
import type { Expression } from './face.ts';
import { disposeTree } from './dispose.ts';
import { at, merge, paint, rbox } from './geo.ts';
import { buildKartModel } from './models/kart.ts';
import { buildDriver, driverBody } from './models/driver.ts';
import { TOON, outline } from './style.ts';

export interface DisplayKart { root: THREE.Group; animate(t: number, face: Expression): void; dispose(): void }

/** A kart with its driver, standing still: mood set from outside (e.g. 'cheer' on the podium). */
export function displayKart(vehicle: VehicleId, color: string, label = ''): DisplayKart {
  const m = buildKartModel(vehicle, color, [driverBody(color)], label);
  const driver = buildDriver(color);
  m.seat.add(driver.root);
  let last = 0;
  return {
    root: m.root,
    animate(t, face) {
      driver.setMood(face);
      driver.animate(Math.min(0.1, Math.max(0, t - last)), Math.sin(t * 0.9) * 0.6, t); // glancing around while idling
      last = t;
      m.body.position.y = Math.abs(Math.sin(t * 2.2)) * 0.03; // idling engine shake
    },
    dispose() { m.root.removeFromParent(); disposeTree(m.root); },
  };
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xdff1ff, 0x6a7a90, 1.7));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(3, 6, 5);
    this.scene.add(sun);
  }
  /** Draw this stage over whatever is already in the rectangle (keeps the colour, clears depth). */
  draw(renderer: THREE.WebGLRenderer, view: () => void, aspect: number, backdrop?: THREE.ColorRepresentation) {
    if (Math.abs(this.camera.aspect - aspect) > 1e-3) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
    view();
    renderer.autoClear = false;
    if (backdrop !== undefined) { renderer.setClearColor(backdrop); renderer.clear(true, true); renderer.setClearColor(0x000000); }
    else renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }
}

/** The garage turntable: a dark disc the kart stands on, ringed in the seat's colour. Top face at y = 0. */
export function turntable(color: THREE.ColorRepresentation): THREE.Mesh {
  const m = new THREE.Mesh(merge([
    paint(at(new THREE.CylinderGeometry(1.75, 1.85, 0.18, 48), 0, -0.09, 0), 0x34324a),
    paint(at(new THREE.CylinderGeometry(1.95, 2.0, 0.1, 48), 0, -0.13, 0), color),
  ]), TOON.solid);
  outline(m, 0.03);
  return m;
}

/** The results podium: three rounded blocks (2nd, 1st, 3rd) with numbers painted on. */
export function podiumBlocks(): THREE.Mesh {
  const gold = 0xffc61a, silver = 0xdfe6ef, bronze = 0xe08a4a;
  const m = new THREE.Mesh(merge([
    paint(at(rbox(2.6, 1.6, 2.4, 0.25), 0, 0.8, 0), gold),
    paint(at(rbox(2.6, 1.1, 2.4, 0.25), -2.75, 0.55, 0.15), silver),
    paint(at(rbox(2.6, 0.75, 2.4, 0.25), 2.75, 0.375, 0.15), bronze),
    paint(at(rbox(9, 0.2, 4, 0.1), 0, -0.1, 0.2), 0x2a9df4),
  ]), TOON.solid);
  outline(m, 0.04);
  return m;
}
