import { labData } from '../../data/compose';
import { type Reagent, type Mixture, type Vessel } from './types';
import { resolveMixture } from './rules';

export const ABSENT = 1e-7;

export function amountIn(mixture: Mixture, particle: string): number {
  return mixture[particle] ?? 0;
}

export function hasParticle(mixture: Mixture, particle: string): boolean {
  return amountIn(mixture, particle) > ABSENT;
}

export function shiftAmount(mixture: Mixture, particle: string, difference: number): void {
  const next = amountIn(mixture, particle) + difference;
  if (next < -ABSENT) throw new Error(`粒子余量小于零 ${particle}`);
  if (next > ABSENT) mixture[particle] = next;
  else delete mixture[particle];
}

export function dropOpenVesselGas(mixture: Mixture): void {
  for (const [id, particle] of Object.entries(labData.particles)) {
    if (particle.phase === 'gas') delete mixture[id];
  }
}

export function emptyVessel(): Vessel {
  return { mixture: {}, liquid: 0, indicator: false, paper: null, additions: [] };
}

export function addParticles(vessel: Vessel, reagent: Reagent, quantity: number): Vessel {
  const after: Vessel = {
    ...vessel,
    mixture: { ...vessel.mixture },
    paper: null,
    indicator: vessel.indicator || reagent.kind === 'indicator',
    liquid: vessel.liquid + (reagent.kind === 'solution' ? quantity : 0),
    additions: [...vessel.additions, reagent.id],
  };
  for (const [particle, count] of Object.entries(reagent.parts)) shiftAmount(after.mixture, particle, quantity * count);
  return after;
}

const reagentFor = new Map(labData.reagents.map((reagent) => [reagent.id, reagent]));

export function prepareSample(stock: Array<[string, number]>): Vessel {
  let vessel = emptyVessel();
  for (const [id, quantity] of stock) {
    const reagent = reagentFor.get(id);
    if (!reagent) throw new Error(`场景引用了未知试剂 ${id}`);
    vessel = addParticles(vessel, reagent, quantity);
    resolveMixture(vessel.mixture);
    dropOpenVesselGas(vessel.mixture);
  }
  return vessel;
}

export function vesselSignature(vessel: Vessel): string {
  const contents = Object.entries(vessel.mixture).sort(([left], [right]) => left.localeCompare(right));
  return JSON.stringify([vessel.liquid, contents, vessel.indicator]);
}

export function notModelledTogether(mixture: Mixture): boolean {
  const systems = [
    ['iron', 'h'], ['iron', 'fe3'], ['fe2', 'oh'],
    ['cu', 'co3'], ['fe2', 'co3'], ['fe3', 'co3'],
    ['cu', 'hco3'], ['fe3', 'hco3'], ['fe2', 'hco3'],
  ];
  return systems.some((pair) => pair.every((particle) => hasParticle(mixture, particle)));
}
