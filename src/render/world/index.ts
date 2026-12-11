// The world around the race: light, fog, sky, ground, props and item capsules, themed per course.
// Everything hangs off one root, so a world can be swapped out (another course, or Low quality) and freed.
import * as THREE from 'three';
import type { Race } from '../../sim/race.ts';
import type { Track } from '../../sim/track.ts';
import { coastScenery } from '../../tracks/coast.ts';
import { disposeTree } from '../dispose.ts';
import { knob } from '../knobs.ts';
import { LOOK, WORLD_TIME, paintSky } from '../style.ts';
import { AO, bakeWorld } from './ao.ts';
import { buildCapsules } from './capsules.ts';
import { buildFinale } from './finale.ts';
import { buildGround } from './ground.ts';
import { buildHazards } from './hazards.ts';
import { buildCityProps } from './props-city.ts';
import { buildGearProps } from './props-gear.ts';
import { buildSnowProps } from './props-snow.ts';
import { buildProps } from './props.ts';
import { SUN_DIR, buildSky } from './sky.ts';
import { castsShadow, makeCaster, sunShadows } from './shadows.ts';
import { THEMES } from './theme.ts';

export type World = ReturnType<typeof buildWorld>;

/** The city's lit-window material as drawn (after the bake, which may swap materials), for the final-lap blackout. */
function litWindows(group: THREE.Object3D): THREE.MeshToonMaterial | null {
  let found: THREE.MeshToonMaterial | null = null;
  group.traverse((o) => { const m = (o as THREE.Mesh).material; if (!found && m instanceof THREE.MeshToonMaterial && m.emissiveMap) found = m; });
  return found;
}

export function buildWorld(track: Track, scene: THREE.Scene, quality: 'low' | 'high') {
  LOOK.propOutlines = quality === 'high';
  const theme = THEMES[track.def.id] ?? THEMES.coast;
  const root = new THREE.Group();
  scene.background = new THREE.Color(theme.sky.low);
  paintSky(theme.sky.top, theme.sky.low, theme.light.ground); // what the kart paint reflects
  scene.fog = new THREE.FogExp2(theme.fog, theme.fogDensity);
  knob('Look', 'fog density', scene.fog, 'density', 0, 0.006, 0.0001);
  const hemi = new THREE.HemisphereLight(theme.light.sky, theme.light.ground, theme.light.hemi);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(theme.light.sun, theme.light.sunI);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  root.add(sun);

  const box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
  const sky = buildSky(box.getCenter(new THREE.Vector3()), quality, theme.sky, theme.id === 'coast');
  const ground = buildGround(track, theme.ground, theme.kerb);
  const props = theme.id === 'battery' ? buildCityProps(track, ground, quality)
    : theme.id === 'snowglobe' ? buildSnowProps(track, ground, quality)
    : theme.id === 'gearworks' ? buildGearProps(track, ground, quality)
    : buildProps(track, ground, { ...coastScenery, seaX: theme.ground.liquidX }, quality);
  // Corner darkening, worked out once now (both qualities: nothing runs per frame).
  const t0 = performance.now();
  bakeWorld(props.group, ground.surface, (x, z, r) => ground.shadeUnder(x, z, r, AO.patch));
  const aoMs = performance.now() - t0;
  const capsules = buildCapsules(root);
  const hazards = buildHazards(track, root);
  const finale = buildFinale(track, root, scene, theme.id, quality, { hemi, sun }, (sky.group.children[0] as THREE.Mesh).material as THREE.ShaderMaterial,
    litWindows(props.group));
  root.add(sky.group, ground.group, props.group);
  scene.add(root);
  // High: the sun casts hard toon shadows from props and hazards (karts are set in main) onto the ground. Low: none.
  const shadows = quality === 'high' ? sunShadows(sun, root, theme.shadow) : null;
  if (shadows) {
    ground.group.traverse((o) => { o.receiveShadow = true; });
    for (const g of root.children) if (g !== sky.group && g !== ground.group) g.traverse((o) => { if (castsShadow(o)) makeCaster(o); });
  }

  return {
    quality,
    /** How long the corner-darkening bake took (ms), for the load-time check. */
    aoMs,
    /** The course's colour grade, for the post pass. */
    grade: theme.grade,
    update(race: Race | null, time: number) {
      WORLD_TIME.value = time;
      sky.update(time);
      ground.update(time);
      props.update(time);
      capsules.update(race, time);
      hazards.update(race, time);
      finale.update(race, time);
    },
    /** Once per frame, before the views: redraw sun shadows where these cameras look (High). */
    shadowFrame(cameras: THREE.Camera[]) { shadows?.frame(cameras); },
    /** Before drawing a race view: fade hazards that stand between its camera and its kart. */
    fadeHazards: hazards.fade,
    dispose() {
      scene.remove(root);
      disposeTree(root);
    },
  };
}
