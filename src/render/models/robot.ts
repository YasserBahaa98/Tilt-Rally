// The wind-up robot driver: a capsule body, an oversized rounded head with a screen face, an
// antenna, ear bolts, arms on the wheel, and a big brass key on its back.
import * as THREE from 'three';
import { FACE_CELL, type Expression } from '../face.ts';
import { at, merge, paint, rbox, shade } from '../geo.ts';
import { TOON, outline } from '../style.ts';
import { TEX } from '../textures.ts';

export interface Robot {
  root: THREE.Group;
  head: THREE.Object3D;

  setFace(e: Expression): void;
}

const SHELL = 0xeef1f6, DARK = 0x2a2b36;

/** The robot's body and arms, in seat space. The kart merges it into its own shell (one draw call). */
export function robotBody(color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  return merge([
    paint(at(new THREE.CapsuleGeometry(0.27, 0.28, 4, 10), 0, 0.42, 0), SHELL),
    paint(at(rbox(0.32, 0.26, 0.08, 0.04), 0, 0.46, 0.25), c),                     // chest panel
    paint(at(new THREE.SphereGeometry(0.05, 6, 4), 0.07, 0.48, 0.3), 0xffd84d),    // chest lights
    paint(at(new THREE.SphereGeometry(0.05, 6, 4), -0.07, 0.48, 0.3), 0x5ff2ff),
    // Arms: shoulders out to the steering wheel.
    paint(at(new THREE.CapsuleGeometry(0.075, 0.42, 2, 6), 0.27, 0.52, 0.28, 0, 1.15, 0.35), SHELL),
    paint(at(new THREE.CapsuleGeometry(0.075, 0.42, 2, 6), -0.27, 0.52, 0.28, 0, 1.15, -0.35), SHELL),
    paint(at(new THREE.SphereGeometry(0.09, 6, 4), 0.17, 0.48, 0.52), c),          // mitts
    paint(at(new THREE.SphereGeometry(0.09, 6, 4), -0.17, 0.48, 0.52), c),
    paint(at(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 10), 0, 0.78, 0), DARK),  // neck
  ]);
}

/** The head (with its screen face): the part that moves on its own. */
export function buildRobot(color: string): Robot {
  const c = new THREE.Color(color);
  const root = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, 1.1, 0.02);
  const skull = new THREE.Mesh(merge([
    paint(rbox(0.78, 0.6, 0.62, 0.2, 3), SHELL),
    paint(at(rbox(0.64, 0.48, 0.06, 0.08), 0, 0, 0.29), DARK),                    // screen bezel
    paint(at(rbox(0.5, 0.34, 0.06, 0.08), 0, 0.02, -0.3), c),                     // back panel
    paint(at(rbox(0.3, 0.04, 0.03, 0.015), 0, 0.08, -0.34), DARK),               // speaker slots
    paint(at(rbox(0.3, 0.04, 0.03, 0.015), 0, -0.02, -0.34), DARK),
    paint(at(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), 0.42, 0, 0, 0, 0, Math.PI / 2), c), // ear bolts
    paint(at(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), -0.42, 0, 0, 0, 0, Math.PI / 2), c),
    paint(at(new THREE.CylinderGeometry(0.02, 0.025, 0.3, 6), 0.12, 0.43, -0.05), DARK), // antenna
    paint(at(new THREE.SphereGeometry(0.07, 10, 8), 0.12, 0.6, -0.05), shade(c, 0.08)),
  ]), TOON.solid);
  outline(skull, 0.03);
  head.add(skull);

  // The screen: its own little material whose texture window shows one cell of the face sheet.
  const tex = TEX.faces().clone();
  tex.userData = {}; // this window onto the shared sheet is per robot: freed with the race
  tex.repeat.set(1 / 4, 1 / 2);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = 0.325;
  head.add(screen);
  root.add(head);


  let shown: Expression | null = null;
  const setFace = (e: Expression) => {
    if (e === shown) return;
    shown = e;
    const [col, row] = FACE_CELL[e];
    tex.offset.set(col / 4, 1 - (row + 1) / 2); // canvas row 0 is the top of the image
  };
  setFace('happy');
  return { root, head, setFace };
}
