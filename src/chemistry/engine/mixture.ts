import { substanceById } from '../substances/catalog';
import type { ConcentrationTier, SubstanceAmount, SubstancePhase, VesselState } from '../substances/types';
import type { ReactionContext } from './context';

export const EPSILON = 1e-9;

export interface WorkingAmount {
  amountMol: number;
  phase: SubstancePhase;
  concentrationTier?: ConcentrationTier;
}

export type WorkingMixture = Map<string, WorkingAmount>;

export function createWorkingMixture(vessel: VesselState, context: ReactionContext): WorkingMixture {
  const mixture: WorkingMixture = new Map();
  for (const amount of vessel.contents) {
    const current = mixture.get(amount.substanceId);
    mixture.set(amount.substanceId, {
      amountMol: (current?.amountMol ?? 0) + amount.amountMol,
      phase: amount.phase,
      concentrationTier: amount.concentrationTier ?? current?.concentrationTier,
    });
  }
  void context;
  return mixture;
}

export function amountOf(mixture: WorkingMixture, substanceId: string): number {
  return mixture.get(substanceId)?.amountMol ?? 0;
}

export function hasAmount(mixture: WorkingMixture, substanceId: string, minimum = EPSILON): boolean {
  return amountOf(mixture, substanceId) > minimum;
}

export function consume(mixture: WorkingMixture, substanceId: string, amountMol: number): void {
  const current = mixture.get(substanceId);
  if (!current || current.amountMol + EPSILON < amountMol) throw new Error('反应消耗量超过可用量：' + substanceId);
  const remaining = current.amountMol - amountMol;
  if (remaining <= EPSILON) mixture.delete(substanceId);
  else mixture.set(substanceId, { ...current, amountMol: remaining });
}

export function produce(mixture: WorkingMixture, substanceId: string, amountMol: number, phase?: SubstancePhase): void {
  const definition = substanceById.get(substanceId);
  if (!definition) throw new Error('反应产物未登记：' + substanceId);
  const current = mixture.get(substanceId);
  mixture.set(substanceId, {
    amountMol: (current?.amountMol ?? 0) + amountMol,
    phase: phase ?? definition.phase,
    concentrationTier: current?.concentrationTier ?? definition.defaultConcentrationTier,
  });
}

export function mixtureToContents(mixture: WorkingMixture): SubstanceAmount[] {
  return [...mixture.entries()]
    .filter(([, amount]) => amount.amountMol > EPSILON)
    .map(([substanceId, amount]) => ({
      substanceId,
      amountMol: amount.amountMol,
      phase: amount.phase,
      concentrationTier: amount.concentrationTier,
    }));
}

export function ionEquivalent(mixture: WorkingMixture, formula: string): number {
  let total = 0;
  for (const [substanceId, amount] of mixture.entries()) {
    const definition = substanceById.get(substanceId);
    const ion = definition?.ions.find((candidate) => candidate.formula === formula);
    if (ion && (amount.phase === 'aqueous' || amount.phase === 'solution')) total += amount.amountMol * ion.amountPerFormulaUnit;
  }
  return total;
}

export function estimatePh(mixture: WorkingMixture, solutionVolumeMl: number): number | null {
  if (solutionVolumeMl <= 0) return null;
  const h = ionEquivalent(mixture, 'H⁺');
  const oh = ionEquivalent(mixture, 'OH⁻');
  const volumeL = solutionVolumeMl / 1000;
  if (h <= EPSILON && oh <= EPSILON) {
    if (hasAmount(mixture, 'sodium-bicarbonate')) return 8.3;
    // Hydrolysis and carbonate equilibria are outside the strong-electrolyte model.
    if (['ferric-chloride', 'copper-sulfate', 'ferrous-sulfate', 'copper-nitrate', 'calcium-bicarbonate',
      'sodium-carbonate', 'hydrogen-peroxide', 'calcium-carbonate', 'copper-hydroxide', 'ferric-hydroxide'].some((id) => hasAmount(mixture, id))) return null;
    return 7;
  }
  if (Math.abs(h - oh) <= EPSILON) return 7;
  const excess = Math.abs(h - oh) / volumeL;
  // At 25 °C water contributes H+ and OH- even close to equivalence.
  const majority = (excess + Math.sqrt(excess * excess + 4e-14)) / 2;
  const pH = h > oh ? -Math.log10(majority) : 14 + Math.log10(majority);
  return Math.max(0, Math.min(14, pH));
}
