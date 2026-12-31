import type { Job } from './build';

/** Jobs that several activities share. "Right" and "left" are the two sides of the line. */

const fitAll = (type: string, points: string[]) => points.map((p) => `fit ${type} ${p}`).join('; ');

// ---- car
export const ALL_WHEELS = fitAll('wheel', ['wheel-fl', 'wheel-rl', 'wheel-fr', 'wheel-rr']);
export const wheelsRight: Job = {
  role: 'Right wheels',
  work: fitAll('wheel', ['wheel-fr', 'wheel-rr']),
};
export const wheelsLeft: Job = {
  role: 'Left wheels',
  work: fitAll('wheel', ['wheel-fl', 'wheel-rl']),
};
export const engine: Job = { role: 'Engine', work: 'fit engine engine' };
export const seats: Job = { role: 'Seats', work: 'fit seat seat-l; fit seat seat-r' };
export const doorRight: Job = { role: 'Right door', work: 'fit door door-r' };
export const doorLeft: Job = { role: 'Left door', work: 'fit door door-l' };
export const engineAndDoor: Job = {
  role: 'Engine and right door',
  work: `${engine.work}; ${doorRight.work}`,
};
export const seatsAndDoor: Job = {
  role: 'Seats and left door',
  work: `${seats.work}; ${doorLeft.work}`,
};
export const cabin: Job = {
  role: 'Cabin',
  tool: 'vacuum',
  work: 'fit cabin cabin; signal cabin-on',
};
export const cabinAndHood: Job = {
  role: 'Cabin and hood',
  tool: 'vacuum',
  work: 'fit cabin cabin; signal cabin-on; fit hood hood',
};
export const bumpers: Job = {
  role: 'Bumpers',
  work: 'fit bumper bumper-f; fit bumper bumper-r',
};
export const weldRight: Job = { role: 'Welds the right side', tool: 'welder', work: 'weld seam-r' };
export const weldLeft: Job = { role: 'Welds the left side', tool: 'welder', work: 'weld seam-l' };
export const weldScreen: Job = {
  role: 'Welds the windscreen frame',
  tool: 'welder',
  work: 'wait cabin-on; weld windscreen',
};
export const paint: Job = { role: 'Paints', tool: 'sprayer', work: 'paint *; signal painted' };
export const inspect: Job = { role: 'Inspects', tool: 'camera', work: 'inspect' };
export const inspectPaint: Job = {
  role: 'Inspects the coat',
  tool: 'camera',
  work: 'wait painted; inspect',
};

// ---- circuit board
export const CAPACITORS = fitAll('capacitor', ['capacitor-1', 'capacitor-2', 'capacitor-3']);
export const processor: Job = {
  role: 'Processor',
  tool: 'vacuum',
  work: 'fit processor processor',
};
export const memory: Job = { role: 'Memory', work: 'fit memory memory-1; fit memory memory-2' };

// ---- steel frame
export const postsRight: Job = { role: 'Right posts', work: 'fit post post-1; fit post post-2' };
export const postsLeft: Job = { role: 'Left posts', work: 'fit post post-3; fit post post-4' };
export const FEET = 'weld foot-1; weld foot-2; weld foot-3; weld foot-4';
export const JOINTS = 'weld joint-1; weld joint-2; weld joint-3; weld joint-4';
export const plate: Job = {
  role: 'Top plate',
  tool: 'vacuum',
  work: 'fit plate plate; signal closed',
};

// ---- engine
export const PISTONS = fitAll('piston', ['piston-1', 'piston-2', 'piston-3', 'piston-4']);
export const BOLTS = 'screw bolt-1; screw bolt-2; screw bolt-3; screw bolt-4';
export const pulleys: Job = { role: 'Pulleys', work: 'fit pulley pulley-1; fit pulley pulley-2' };

// ---- battery pack
export const modulesRight: Job = {
  role: 'Right modules',
  work: fitAll('module', ['module-1', 'module-2', 'module-3']),
};
export const modulesLeft: Job = {
  role: 'Left modules',
  work: fitAll('module', ['module-4', 'module-5', 'module-6']),
};
export const busbars: Job = {
  role: 'Busbars',
  work: 'fit busbar busbar-1; fit busbar busbar-2; signal busbars-on',
};
export const sealant: Job = {
  role: 'Sealant',
  tool: 'sprayer',
  work: 'glue glue-1; glue glue-2; signal sealed',
};
export const covers: Job = {
  role: 'Covers',
  tool: 'vacuum',
  work: 'fit cover cover-1; fit cover cover-2; signal covered',
};
export const SCREWS = 'screw screw-1; screw screw-2; screw screw-3; screw screw-4';
