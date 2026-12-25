import { substanceById } from '../substances/catalog';
import type { ConcentrationTier, SubstanceAmount } from '../substances/types';
import type { ReactionContext } from './context';
import type { ChemistryDecision, TriggeredReaction } from './types';
import { consume, createWorkingMixture, estimatePh, mixtureToContents, produce, type WorkingMixture } from './mixture';

function applyReactionToMixture(mixture: WorkingMixture, reaction: TriggeredReaction): void {
  for (const change of reaction.reactantsConsumed) consume(mixture, change.substanceId, change.amountMol);
  for (const change of reaction.products) produce(mixture, change.substanceId, change.amountMol, change.phase);
}

export function applyReactionDecision(context: ReactionContext, decision: ChemistryDecision): ReactionContext {
  if (decision.status !== 'reaction') return context;
  const reactionsByVessel = new Map<string, TriggeredReaction[]>();
  for (const reaction of decision.reactions) {
    const list = reactionsByVessel.get(reaction.vesselId) ?? [];
    list.push(reaction);
    reactionsByVessel.set(reaction.vesselId, list);
  }
  const vessels = context.vessels.map((vessel) => {
    const reactions = reactionsByVessel.get(vessel.id);
    if (!reactions?.length) return vessel;
    const mixture = createWorkingMixture(vessel, context);
    for (const reaction of reactions) applyReactionToMixture(mixture, reaction);
    return {
      ...vessel,
      contents: mixtureToContents(mixture),
      pH: estimatePh(mixture, vessel.solutionVolumeMl),
    };
  });
  return { ...context, vessels };
}

export function addMaterialToVessel(
  context: ReactionContext,
  vesselId: string,
  substanceId: string,
  amountMol: number,
  concentrationTier?: ConcentrationTier,
  volumeMl?: number,
  solventId?: string,
  solventAmountMol?: number,
): ReactionContext {
  const definition = substanceById.get(substanceId);
  if (!definition) throw new Error('未知物质：' + substanceId);
  const add = (contents: SubstanceAmount[]): SubstanceAmount[] => {
    const previous = contents.find((item) => item.substanceId === substanceId && item.phase === definition.phase);
    if (!previous) return [...contents, { substanceId, amountMol, phase: definition.phase, concentrationTier, solventId, solventAmountMol }];
    return contents.map((item) => item === previous ? {
      ...item, amountMol: item.amountMol + amountMol, solventId: solventId ?? item.solventId,
      solventAmountMol: solventAmountMol === undefined ? item.solventAmountMol : (item.solventAmountMol ?? 0) + solventAmountMol,
      concentrationTier: concentrationTier ?? item.concentrationTier,
    } : item);
  };
  return {
    ...context,
    vessels: context.vessels.map((vessel) => vessel.id === vesselId
      ? {
        ...vessel,
        contents: add(vessel.contents),
        solutionVolumeMl: vessel.solutionVolumeMl + (volumeMl ?? 0),
        solventVolumeMl: vessel.solventVolumeMl + (solventId === 'water' ? (solventAmountMol !== undefined ? solventAmountMol * 18 : volumeMl ?? 0) : substanceId === 'water' ? volumeMl ?? 0 : 0),
      }
      : vessel),
  };
}
