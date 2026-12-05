// The courses, in menu order. A course without a def shows as "Coming soon".
import type { TrackDef } from '../sim/track.ts';
import { battery } from './battery.ts';
import { coast } from './coast.ts';
import { gearworks } from './gearworks.ts';
import { snowglobe } from './snowglobe.ts';

export interface Course { id: string; name: string; blurb: string; def: TrackDef | null; jumps: number; trick: number } // trick: 1-5
export const COURSES: Course[] = [
  { id: 'coast', name: 'Clockwork Coast', blurb: 'Sunny beach, a hairpin, and a cliff-top kicker.', def: coast, jumps: 1, trick: 1 },
  { id: 'battery', name: 'Battery Boulevard', blurb: 'A neon city at night. Hit the glowing pads for a boost.', def: battery, jumps: 0, trick: 2 },
  { id: 'snowglobe', name: 'Snowglobe Summit', blurb: 'Climb inside a giant snow globe, then slide down the icy corners.', def: snowglobe, jumps: 0, trick: 3 },
  { id: 'gearworks', name: 'Gearworks Volcano', blurb: 'Conveyor belts, giant gears, and a jump over the lava.', def: gearworks, jumps: 1, trick: 4 },
];
export const openCourses = () => COURSES.map((c) => c.def !== null);
