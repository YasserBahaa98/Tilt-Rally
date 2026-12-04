// The world around the race: light, fog, sky, ground, props and item capsules.
import * as THREE from 'three';
import type { Race } from '../../sim/race.ts';
import type { Track } from '../../sim/track.ts';
import { coastScenery } from '../../tracks/coast.ts';
import { LOOK } from '../style.ts';
import { buildCapsules } from './capsules.ts';
import { buildGround } from './ground.ts';
import { buildProps } from './props.ts';
import { HORIZON, SUN_DIR, buildSky } from './sky.ts';

export function buildWorld(track: Track, scene: THREE.Scene, quality: 'low' | 'high') {
  LOOK.propOutlines = quality === 'high';
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.FogExp2(HORIZON, 0.0019);
  scene.add(new THREE.HemisphereLight(0xcfe9ff, 0x7a9a5a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  scene.add(sun);

  const box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
  const sky = buildSky(box.getCenter(new THREE.Vector3()), quality);
  const ground = buildGround(track, coastScenery.seaX);
  const props = buildProps(track, ground, coastScenery, quality);
  const capsules = buildCapsules(scene);
  scene.add(sky.group, ground.group, props.group);

  return {
    update(race: Race | null, time: number) {
      sky.update(time);
      ground.update(time);
      props.update(time);
      capsules.update(race, time);
    },
  };
}
