import type { ApparatusInstance } from './labStore';

export const TABLE_Y = 0.04;
export const GAUZE_HEIGHT = 0.81;
// Measured after normalizing the lamp with its snuffer included in the same GLB.
export const WICK_X = -0.114;
export const WICK_Y = 0.535;
export const SUPPORT_Y = TABLE_Y + GAUZE_HEIGHT;

// All dimensions are in normalized scene units. The bore descends 6° towards the outlet.
export const HOT_TUBE = {
  length: 1.62, radius: 0.105, tilt: Math.PI / 30, base: [-1.63, 0.929, 0.04] as [number, number, number],
  clamp: 1.08, sample: 0.246, stopperDepth: 0.088, nozzle: 0.152,
};
export function onTube(distance: number): [number, number, number] {
  const { base, tilt } = HOT_TUBE;
  return [base[0] + distance * Math.cos(tilt), base[1] - distance * Math.sin(tilt), base[2]];
}
// Axial offsets from the vessel lip in scene units, shared with the GLB exporter.
export const JOINT = {
  inlet: -HOT_TUBE.stopperDepth - 0.028, seat: -HOT_TUBE.stopperDepth,
  glassEnd: HOT_TUBE.nozzle, sleeveStart: HOT_TUBE.nozzle - 0.043,
  outlet: HOT_TUBE.nozzle + 0.052, bore: 0.016, glassRadius: 0.023, hoseRadius: 0.032,
};
const clamp = onTube(HOT_TUBE.clamp);
const sample = onTube(HOT_TUBE.sample);
export const gasRigLayout: Record<string, [number, number, number]> = {
  beakerA: HOT_TUBE.base, flaskB: [1.22, TABLE_Y, 0.04], tube: [0, 0.84, -0.68],
  stand: [clamp[0], TABLE_Y, clamp[2] - 0.29], lamp: [sample[0] - WICK_X, TABLE_Y, sample[2]],
};

type Equipment = Record<string, ApparatusInstance>;

export function arrangeHeat(items: Equipment, id: string): Equipment {
  if (!items[id] || !items.tripod || !items.lamp) return items;
  const next = { ...items };
  const previous = items.tripod.snappedTo;
  if (previous && previous !== id && items[previous]) {
    const [x, , z] = items[previous].position;
    next[previous] = { ...items[previous], position: [x, TABLE_Y, z], snappedTo: null };
  }
  const [x, , z] = items[id].position;
  next[id] = { ...items[id], position: [x, SUPPORT_Y, z], snappedTo: 'tripod' };
  next.tripod = { ...items.tripod, position: [x, TABLE_Y, z], snappedTo: id };
  next.lamp = { ...items.lamp, position: [x - WICK_X, TABLE_Y, z], snappedTo: 'lit' };
  return next;
}
