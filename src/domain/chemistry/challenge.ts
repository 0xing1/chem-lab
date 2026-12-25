import { addParticles, prepareSample, vesselSignature } from './mixture';
import { reagentFor } from './resolve';
import type { ChemistryStep, Scenario } from './types';

export function challengeHasEvidence(scenario: Scenario, steps: ChemistryStep[]): boolean {
  if (scenario.id === 'carbonate') {
    const water = steps.find((step) => step.side === 'a' && step.reagent === 'water');
    const acid = steps.find((step) => step.side === 'b' && step.reagent === 'hcl' && step.events.some((event) => event.id === 'chalk-acid'));
    if (!water || !acid || water.quantity !== acid.quantity) return false;
    const initial = prepareSample(scenario.initial.a);
    return vesselSignature(water.before) === vesselSignature(initial) && vesselSignature(acid.before) === vesselSignature(initial);
  }
  if (scenario.id === 'indicator') {
    return ['a', 'b'].every((side) => steps.some((step) =>
      step.side === side && step.kind === 'ph' && step.before.indicator &&
      vesselSignature(step.before) === vesselSignature(addParticles(prepareSample(scenario.initial[side as 'a' | 'b']), reagentFor.get('phenol')!, 1))
    ));
  }
  return false;
}
