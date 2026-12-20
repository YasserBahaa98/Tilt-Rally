// The courses, in menu order. A course without a def shows as "Coming soon".
import type { TrackDef } from '../sim/track.ts';
import { battery } from './battery.ts';
import { coast } from './coast.ts';
import { dragstrip } from './dragstrip.ts';
import { gearworks } from './gearworks.ts';
import { snowglobe } from './snowglobe.ts';

export interface Course { id: string; name: string; blurb: string; def: TrackDef | null; jumps: number; trick: number } // trick: 1-5
export const COURSES: Course[] = [
  { id: 'coast', name: 'Clockwork Coast', blurb: 'Beach road or the wall-less cliff path, a tight hairpin, and a cliff-top kicker.', def: coast, jumps: 1, trick: 2 },
  { id: 'battery', name: 'Battery Boulevard', blurb: 'A neon city at night: the boulevard or the back alley, glowing pads, and a tram to dodge.', def: battery, jumps: 0, trick: 3 },
  { id: 'snowglobe', name: 'Snowglobe Summit', blurb: 'Cut across the frozen lake or round the shore, climb to the summit, slide down the icy corners.', def: snowglobe, jumps: 0, trick: 4 },
  { id: 'gearworks', name: 'Gearworks Volcano', blurb: 'The Gearbox hairpin, lava on the outside of the fast corners, the catwalk or the rim, two rolling gears and a jump over the pit.', def: gearworks, jumps: 1, trick: 5 },
  { id: 'dragstrip', name: 'Drag Strip', blurb: 'One long straight through the neon city at night. Floor it, grab items, first over the line wins.', def: dragstrip, jumps: 0, trick: 1 },
];
export const openCourses = () => COURSES.map((c) => c.def !== null);
/** The Grand Cup's courses (indices into COURSES), in order: every open lap course. A sprint isn't in it. */
export const CUP_COURSES = COURSES.flatMap((c, i) => (c.def && c.def.finish === undefined ? [i] : []));
