import type { ConcentrationTier, VesselState } from '../substances/types';

export type OperationKind = 'add' | 'scoop-solid' | 'pour' | 'drop' | 'heat' | 'ignite' | 'stir' | 'electrolyze' | 'connect';

export interface ApparatusTopologyNode { id: string; kind: string; vesselId?: string; }

export interface ApparatusTopologyConnection {
  from: { nodeId: string; port: string };
  to: { nodeId: string; port: string };
  kind: 'supports' | 'clamps' | 'heats' | 'gas-flow';
}

export interface ReactionContext {
  vessels: VesselState[];
  apparatus: ApparatusTopologyNode[];
  connections: ApparatusTopologyConnection[];
  operation: {
    kind: OperationKind;
    sourceVesselId?: string;
    targetVesselIds: string[];
    substanceId?: string;
    amountMol?: number;
    concentrationTier?: ConcentrationTier;
    volumeMl?: number;
    solventId?: string;
    solventAmountMol?: number;
  };
  conditions: { temperatureK: number; light: 'ambient' | 'dark' | 'illuminated'; powered: boolean; stirred: boolean; catalystIds: string[] };
}
