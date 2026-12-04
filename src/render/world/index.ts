// The world around the race: light, fog, sky, ground, props and item capsules. Everything hangs
// off one root, so a world can be swapped out (another course, or Low quality) and freed.
import * as THREE from 'three';
import type { Race } from '../../sim/race.ts';
import type { Track } from '../../sim/track.ts';
import { coastScenery } from '../../tracks/coast.ts';
import { disposeTree } from '../dispose.ts';
import { LOOK } from '../style.ts';
import { buildCapsules } from './capsules.ts';
import { buildGround } from './ground.ts';
import { buildProps } from './props.ts';
import { HORIZON, SUN_DIR, buildSky } from './sky.ts';

export type World = ReturnType<typeof buildWorld>;

export function buildWorld(track: Track, scene: THREE.Scene, quality: 'low' | 'high') {
  LOOK.propOutlines = quality === 'high';
  const root = new THREE.Group();
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.FogExp2(HORIZON, 0.0019);
  root.add(new THREE.HemisphereLight(0xcfe9ff, 0x7a9a5a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  root.add(sun);

  const box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
  const sky = buildSky(box.getCenter(new THREE.Vector3()), quality);
  const ground = buildGround(track, coastScenery.seaX);
  const props = buildProps(track, ground, coastScenery, quality);
  const capsules = buildCapsules(root);
  root.add(sky.group, ground.group, props.group);
  scene.add(root);

  return {
    quality,
    update(race: Race | null, time: number) {
      sky.update(time);
      ground.update(time);
      props.update(time);
      capsules.update(race, time);
    },
    dispose() {
      scene.remove(root);
      disposeTree(root);
    },
  };
}
