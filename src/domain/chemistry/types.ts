import type { LabData } from '../../data/schema';

export type Particle = LabData['particles'][string];
export type Reagent = LabData['reagents'][number];
export type Rule = LabData['rules'][number];
export type Scenario = LabData['scenarios'][number];
export type Mixture = Record<string, number>;

export interface Vessel {
  mixture: Mixture;
  liquid: number;
  indicator: boolean;
  paper: string | null;
  additions: string[];
}

export interface ReactionEvent {
  id: string;
  extent: number;
}

export interface AdditionOutcome {
  after: Vessel;
  events: ReactionEvent[];
  gas: number;
  unknown: boolean;
  comment: string;
}

export interface ChemistryStep {
  side: string;
  reagent?: string;
  kind?: string;
  quantity?: number;
  before: Vessel;
  events: ReactionEvent[];
}
