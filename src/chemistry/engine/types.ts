import type { SubstanceAmount } from '../substances/types';
import type { ReactionContext } from './context';

export const GAS_TRANSIT_MS = 800;

export interface ReactionMaterialChange { substanceId: string; amountMol: number; phase: SubstanceAmount['phase']; }

export interface TriggeredReaction {
  id: string;
  vesselId: string;
  molecularEquation: string;
  ionicEquation?: string;
  reactionType: string;
  limitingReactants: string[];
  reactantsConsumed: ReactionMaterialChange[];
  products: ReactionMaterialChange[];
  heatEffect: 'endothermic' | 'exothermic' | 'neutral' | 'unknown';
  explanation: string;
}

export type ChemistryDecision =
  | { status: 'reaction'; reactions: TriggeredReaction[]; timeline: PhenomenonTimeline; explanation: string; updatedVessels: import('../substances/types').VesselState[] }
  | { status: 'physical-change'; changes: string[]; explanation: string; timeline?: PhenomenonTimeline; updatedVessels: import('../substances/types').VesselState[] }
  | { status: 'no-reaction'; reason: string; updatedVessels: import('../substances/types').VesselState[] }
  | { status: 'unknown'; reason: string; missingConditions: string[] };

export interface PhenomenonTimeline { durationMs: number; events: PhenomenonEvent[]; }

export type PhenomenonEvent =
  | { kind: 'gas-bubbles'; vesselId: string; intensity: number; color: string; startMs: number; durationMs: number }
  | { kind: 'precipitate'; vesselId: string; color: string; amount: number; remainingFraction?: number; mode: 'form' | 'dissolve'; startMs: number; durationMs: number }
  | { kind: 'liquid-color'; vesselId: string; color: string; origin: 'surface' | 'bottom'; startMs: number; durationMs: number }
  | { kind: 'heat'; vesselId: string; deltaK: number; startMs: number; durationMs: number }
  | { kind: 'gas-flow'; fromVesselId: string; toVesselId: string; intensity: number; startMs: number; durationMs: number };

export type ReactionEvaluator = (context: ReactionContext) => ChemistryDecision;
