export type SubstanceCategory =
  | 'acid'
  | 'base'
  | 'salt'
  | 'metal'
  | 'nonmetal'
  | 'oxide'
  | 'peroxide'
  | 'gas'
  | 'indicator'
  | 'solvent'
  | 'other';

export type SubstancePhase = 'solid' | 'liquid' | 'gas' | 'aqueous' | 'solution';
export type ConcentrationTier = 'dilute' | 'concentrated';

export interface IonDefinition {
  formula: string;
  charge: number;
  amountPerFormulaUnit: number;
}

export interface IndicatorRange {
  lowPh: number;
  highPh: number;
  acidicColor: string;
  transitionColor: string;
  basicColor: string;
}

export interface SubstanceDefinition {
  id: string;
  name: string;
  formula: string;
  phase: SubstancePhase;
  category: SubstanceCategory;
  ions: IonDefinition[];
  appearance: { color: string; morphology: string };
  concentrationOptions?: ConcentrationTier[];
  defaultConcentrationTier?: ConcentrationTier;
  densityKgPerM3?: number;
  meltingPointK?: number;
  boilingPointK?: number;
  solubilityGPer100Ml?: number;
  activityRank?: number;
  redoxFeature?: string;
  indicatorRange?: IndicatorRange;
  acidBase?: {
    role: 'acid' | 'base';
    equivalentsPerMol: number;
    strength: 'strong' | 'weak';
  };
  dataStatus: 'verified' | 'estimated' | 'unknown';
}

export interface SubstanceAmount {
  substanceId: string;
  amountMol: number;
  phase: SubstancePhase;
  solventId?: string;
  solventAmountMol?: number;
  concentrationTier?: ConcentrationTier;
  concentrationMolPerL?: number;
}

export interface VesselState {
  id: string;
  label: string;
  contents: SubstanceAmount[];
  solventVolumeMl: number;
  solutionVolumeMl: number;
  temperatureK: number;
  pressurePa: number;
  sealed: boolean;
  pH: number | null;
  stirring: boolean;
  heating: boolean;
}

export function molarity(amount: SubstanceAmount, vessel: VesselState): number | null {
  if (amount.phase !== 'aqueous' && amount.phase !== 'solution') return null;
  if (vessel.solutionVolumeMl <= 0) return null;
  return amount.amountMol / (vessel.solutionVolumeMl / 1000);
}

export function withCalculatedConcentration(amount: SubstanceAmount, vessel: VesselState): SubstanceAmount {
  const value = molarity(amount, vessel);
  return value === null ? amount : { ...amount, concentrationMolPerL: value };
}
