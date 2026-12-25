import { substanceById } from '../substances/catalog';
import { GAS_TRANSIT_MS } from './types';
import type { ReactionContext } from './context';
import { addMaterialToVessel, applyReactionDecision } from './apply';
import { consume, produce, createWorkingMixture, estimatePh, type WorkingMixture } from './mixture';
import { bicarbonateHeatingRule, acidBaseRule, hydroxideRule, calciumCarbonateAcidRule, copperHydrochloricRule, copperNitricRule, hydrogenPeroxideDecompositionRule, ironCopperSulfateRule, limewaterCarbonDioxideRule, sodiumBicarbonateAcidRule, thermalDecompositionRule } from './rules';
import type { ChemistryDecision, PhenomenonEvent, PhenomenonTimeline, TriggeredReaction } from './types';

function materializedContext(context: ReactionContext): ReactionContext {
  const operation = context.operation;
  if (operation.kind !== 'add' || !operation.substanceId || !operation.amountMol) return context;
  const definition = substanceById.get(operation.substanceId);
  const recipients = definition?.phase === 'gas'
    ? (operation.targetVesselIds.length ? operation.targetVesselIds : operation.sourceVesselId ? [operation.sourceVesselId] : targetIds(context))
    : operation.targetVesselIds;
  return recipients.reduce(
    (current, vesselId) => addMaterialToVessel(current, vesselId, operation.substanceId!, operation.amountMol!, operation.concentrationTier, operation.volumeMl, operation.solventId, operation.solventAmountMol),
    context,
  );
}

function targetIds(context: ReactionContext): string[] {
  const ids = new Set(context.operation.targetVesselIds);
  const source = context.operation.sourceVesselId ?? context.operation.targetVesselIds[0];
  if (source) {
    for (const connection of context.connections) {
      if (connection.kind !== 'gas-flow') continue;
      if (connection.from.port === source) ids.add(connection.to.port);

    }
  }
  return [...ids];
}

function colorOf(substanceId: string): string {
  return substanceById.get(substanceId)?.appearance.color ?? '#b8d9dc';
}

function buildTimeline(context: ReactionContext, reactions: TriggeredReaction[], updatedVessels: ReactionContext['vessels']): PhenomenonTimeline {
  const events: PhenomenonEvent[] = [];
  let hasGas = false;
  for (const reaction of reactions) {
    for (const product of reaction.products) {
      const definition = substanceById.get(product.substanceId);
      if (!definition) continue;
      if (definition.phase === 'gas') {
        hasGas = true;
        events.push({ kind: 'gas-bubbles', vesselId: reaction.vesselId, intensity: Math.min(1, Math.sqrt(product.amountMol / 0.006)), color: definition.appearance.color, startMs: 120, durationMs: 3000 });
      }
      if (product.phase === 'solid' && definition.category !== 'metal' && updatedVessels.some((vessel) => vessel.id === reaction.vesselId && vessel.solutionVolumeMl > 0)) {
        events.push({ kind: 'precipitate', vesselId: reaction.vesselId, color: definition.appearance.color, amount: product.amountMol, mode: 'form', startMs: 240, durationMs: 2800 });
      }
      if (['copper-nitrate', 'copper-sulfate', 'ferrous-sulfate', 'ferric-chloride'].includes(product.substanceId)) {
        events.push({ kind: 'liquid-color', vesselId: reaction.vesselId, color: colorOf(product.substanceId), origin: 'bottom', startMs: 180, durationMs: 2240 });
      }
    }
    if (reaction.reactionType === '复分解沉淀') {
      const salt = reaction.reactantsConsumed[0].substanceId;
      const residual = updatedVessels.find((vessel) => vessel.id === reaction.vesselId)?.contents.some((item) => item.substanceId === salt);
      if (!residual) events.push({ kind: 'liquid-color', vesselId: reaction.vesselId, color: '#e3edf0', origin: 'surface', startMs: 190, durationMs: 2300 });
    }
    if (reaction.id === 'excess-carbon-dioxide-dissolves-precipitate' || reaction.reactionType === '沉淀溶解') {
      const solid = reaction.reactantsConsumed.find((change) => change.phase === 'solid')!;
      const formation = events.find((event) => event.kind === 'precipitate' && event.mode === 'form' && event.vesselId === reaction.vesselId);
      const amount = solid.amountMol;
      const startMs = formation ? formation.startMs + formation.durationMs : 100;
      const remaining = updatedVessels.find((vessel) => vessel.id === reaction.vesselId)?.contents
        .find((item) => item.substanceId === solid.substanceId)?.amountMol ?? 0;
      events.push({ kind: 'precipitate', vesselId: reaction.vesselId, color: colorOf(solid.substanceId), amount,
        remainingFraction: remaining / (amount + remaining), mode: 'dissolve', startMs, durationMs: 2720 });
    }
    if (reaction.heatEffect === 'exothermic') {
      // Estimate only when a molar heat and the amount converted are known.
      const volume = updatedVessels.find((v) => v.id === reaction.vesselId)?.solutionVolumeMl ?? 0;
      const yieldMol = (id: string) => reaction.products.find((p) => p.substanceId === id)?.amountMol ?? 0;
      const joules = reaction.reactionType === '酸碱中和' ? 57300 * yieldMol('water')
        : reaction.id === 'hydrogen-peroxide-catalytic-decomposition' ? 98000 * yieldMol('water') : 0;
      if (volume && joules) events.push({ kind: 'heat', vesselId: reaction.vesselId, deltaK: joules / (4.18 * volume), startMs: 180, durationMs: 1800 });
    }
    const vessel = updatedVessels.find((item) => item.id === reaction.vesselId);
    const indicator = vessel?.contents
      .map((amount) => substanceById.get(amount.substanceId))
      .find((definition) => definition?.indicatorRange);
    if (vessel && indicator?.indicatorRange) {
      const ph = vessel.pH ?? estimatePh(createWorkingMixture(vessel, context), vessel.solutionVolumeMl) ?? 7;
      const range = indicator.indicatorRange;
      const color = ph < range.lowPh ? range.acidicColor : ph > range.highPh ? range.basicColor : range.transitionColor;
      events.push({ kind: 'liquid-color', vesselId: reaction.vesselId, color, origin: 'surface', startMs: 120, durationMs: 1850 });
    }
  }
  if (hasGas) {
    const gasVessels = new Set(reactions
      .filter((reaction) => reaction.products.some((product) => substanceById.get(product.substanceId)?.phase === 'gas'))
      .map((reaction) => reaction.vesselId));
    for (const connection of context.connections) {
      if (connection.kind !== 'gas-flow') continue;
      if (gasVessels.has(connection.from.port)) {
        events.push({ kind: 'gas-flow', fromVesselId: connection.from.port, toVesselId: connection.to.port, intensity: 0.8, startMs: 500, durationMs: 2300 });
      }
    }
  }
  // Show a receiving vessel's change after the first gas reaches it.
  for (const flow of events.filter((event) => event.kind === 'gas-flow')) {
    for (const event of events) {
      if ('vesselId' in event && event.vesselId === flow.toVesselId) {
        event.startMs += flow.startMs + GAS_TRANSIT_MS;
      }
    }
  }
  return { durationMs: Math.max(0, ...events.map((event) => event.startMs + event.durationMs)), events };
}

function runVesselRules(context: ReactionContext, vesselId: string): { reactions: TriggeredReaction[]; unknown?: { reason: string; missingConditions: string[] }; noReaction?: string } {
  const vessel = context.vessels.find((item) => item.id === vesselId);
  if (!vessel) return { reactions: [], unknown: { reason: '找不到操作目标容器。', missingConditions: ['targetVesselId'] } };
  const mixture: WorkingMixture = createWorkingMixture(vessel, context);
  const reactions: TriggeredReaction[] = [];
  const copperNitric = copperNitricRule(mixture, vesselId);
  if (copperNitric?.kind === 'unknown') return { reactions, unknown: copperNitric };
  if (copperNitric?.kind === 'reaction') reactions.push(copperNitric.reaction);
  const copperHcl = copperHydrochloricRule(mixture, vesselId);
  let noReaction = copperHcl?.kind === 'no-reaction' ? copperHcl.reason : undefined;

  for (let pass = 0; pass < 8; pass += 1) {
    const limewater = limewaterCarbonDioxideRule(mixture, vesselId);
    if (limewater?.kind === 'unknown') return { reactions, unknown: limewater, noReaction };
    if (limewater?.kind === 'reaction') {
      reactions.push(limewater.reaction);
      continue;
    }
    const neutralization = acidBaseRule(mixture, vesselId);
    if (neutralization?.kind === 'reaction') {
      reactions.push(neutralization.reaction);
      continue;
    }
    if (neutralization?.kind === 'unknown') return { reactions, unknown: neutralization, noReaction };
    const hydroxide = hydroxideRule(mixture, vesselId);
    if (hydroxide?.kind === 'reaction') {
      reactions.push(hydroxide.reaction);
      continue;
    }
    const carbonateAcid = calciumCarbonateAcidRule(mixture, vesselId) ?? sodiumBicarbonateAcidRule(mixture, vesselId);
    if (carbonateAcid?.kind === 'reaction') {
      reactions.push(carbonateAcid.reaction);
      continue;
    }
    const displacement = ironCopperSulfateRule(mixture, vesselId);
    if (displacement?.kind === 'reaction') {
      reactions.push(displacement.reaction);
      continue;
    }
    const catalyticGas = hydrogenPeroxideDecompositionRule(mixture, vesselId, context.conditions.catalystIds);
    if (catalyticGas?.kind === 'reaction') {
      reactions.push(catalyticGas.reaction);
      continue;
    }
    const heatedVessel = context.operation.kind === 'heat'
      && (context.operation.sourceVesselId ?? context.operation.targetVesselIds[0]) === vesselId;
    const bicarbonate = heatedVessel && vessel.solutionVolumeMl === 0 && context.conditions.temperatureK >= 423.15
      ? bicarbonateHeatingRule(mixture, vesselId) : null;
    const thermal = bicarbonate ?? thermalDecompositionRule(mixture, vesselId, heatedVessel && context.conditions.temperatureK >= 1073.15);
    if (thermal?.kind === 'reaction') {
      reactions.push(thermal.reaction);
      continue;
    }
    break;
  }
  // Find limiting reagents at each reaction boundary, before any subsequent step replenishes them.
  const inventory = createWorkingMixture(vessel, context);
  for (const reaction of reactions) {
    reaction.limitingReactants = reaction.reactantsConsumed.filter((entry) => {
      consume(inventory, entry.substanceId, entry.amountMol);
      return !inventory.has(entry.substanceId);
    }).map((entry) => entry.substanceId);
    for (const entry of reaction.products) produce(inventory, entry.substanceId, entry.amountMol, entry.phase);
  }
  return { reactions, noReaction };
}

function physicalDecision(context: ReactionContext, explanation: string): ChemistryDecision {
  return { status: 'physical-change', changes: ['容器、液面或装置状态发生变化。'], explanation, updatedVessels: context.vessels };
}

function orderedTargetIds(context: ReactionContext): string[] {
  const ids = targetIds(context);
  const source = context.operation.sourceVesselId;
  if (!source || !ids.includes(source)) return ids;
  return [source, ...ids.filter((id) => id !== source)];
}

function propagateGasProducts(context: ReactionContext, reactions: TriggeredReaction[]): ReactionContext {
  let next = context;
  for (const reaction of reactions) {
    for (const product of reaction.products) {
      if (substanceById.get(product.substanceId)?.phase !== 'gas') continue;
      for (const connection of context.connections) {
        if (connection.kind !== 'gas-flow') continue;
        const destination = connection.from.port === reaction.vesselId ? connection.to.port : null;
        if (!destination || !next.vessels.some((item) => item.id === destination)) continue;
        next = addMaterialToVessel(next, destination, product.substanceId, product.amountMol);
        next = { ...next, vessels: next.vessels.map((item) => item.id !== reaction.vesselId ? item : {
          ...item, contents: item.contents.map((entry) => entry.substanceId === product.substanceId
            ? { ...entry, amountMol: entry.amountMol - product.amountMol } : entry).filter((entry) => entry.amountMol > 1e-9),
        }) };
        break;
      }
    }
  }
  return next;
}

export function evaluateReaction(context: ReactionContext): ChemistryDecision {
  const workingContext = { ...materializedContext(context) };
  if (context.operation.kind === 'add' && context.operation.substanceId) {
    workingContext.vessels = workingContext.vessels.map((vessel) => {
      if (!context.operation.targetVesselIds.includes(vessel.id)) return vessel;
      const ionSource = vessel.contents.some((item) => substanceById.get(item.substanceId)?.acidBase);
      if (!ionSource && (vessel.pH !== null || context.operation.substanceId !== 'water')) return vessel;
      return { ...vessel, pH: estimatePh(createWorkingMixture(vessel, workingContext), vessel.solutionVolumeMl) };
    });
  }
  const ids = targetIds(workingContext);
  if (!ids.length) return { status: 'unknown', reason: '找不到操作目标容器。', missingConditions: ['targetVesselId'] };
  const sourceId = context.operation.sourceVesselId ?? ids[0];
  const heatedSource = context.vessels.find((item) => item.id === sourceId);
  if (context.operation.kind === 'heat' && heatedSource?.sealed && !context.connections.some((edge) =>
    edge.kind === 'gas-flow' && edge.from.port === sourceId && edge.to.port !== sourceId
    && context.vessels.some((item) => item.id === edge.to.port && !item.sealed))) {
    return { status: 'unknown', reason: '密封发生器没有通往敞口接收容器的出口，禁止加热。', missingConditions: ['通畅气路'] };
  }
  if (workingContext.operation.kind === 'heat' && workingContext.conditions.temperatureK < 373.15) {
    return { status: 'unknown', reason: '加热操作尚未达到可判定温度。', missingConditions: ['temperatureK'] };
  }
  if (workingContext.operation.kind === 'connect' && !workingContext.connections.some((connection) => connection.kind === 'gas-flow')) {
    return physicalDecision(workingContext, '导管已摆放，尚未形成两端气路连接。');
  }
  let reactionContext = workingContext;
  const reactions: TriggeredReaction[] = [];
  const noReactionReasons: string[] = [];
  for (const vesselId of orderedTargetIds(workingContext)) {
    const result = runVesselRules(reactionContext, vesselId);
    if (result.unknown) return { status: 'unknown', reason: result.unknown.reason, missingConditions: result.unknown.missingConditions };
    if (result.reactions.length) {
      const stepDecision: ChemistryDecision = {
        status: 'reaction', reactions: result.reactions, timeline: { durationMs: 0, events: [] },
        explanation: result.reactions.map((reaction) => reaction.explanation).join(' '), updatedVessels: reactionContext.vessels,
      };
      reactionContext = applyReactionDecision(reactionContext, stepDecision);
      reactionContext = propagateGasProducts(reactionContext, result.reactions);
      reactions.push(...result.reactions);
    }
    if (result.noReaction) noReactionReasons.push(result.noReaction);
  }
  if (reactions.length) {
    const draft: ChemistryDecision = {
      status: 'reaction', reactions, timeline: buildTimeline(reactionContext, reactions, reactionContext.vessels),
      explanation: reactions.map((reaction) => reaction.explanation).join(' '), updatedVessels: reactionContext.vessels,
    };
    return draft;
  }
  if (noReactionReasons.length) return { status: 'no-reaction', reason: noReactionReasons.join(' '), updatedVessels: workingContext.vessels };
  if (['pour', 'drop', 'heat', 'ignite', 'stir', 'connect'].includes(workingContext.operation.kind)) {
    return physicalDecision(workingContext, '操作已完成，当前变化先作为物理过程记录。');
  }
  if (workingContext.operation.kind === 'add' && workingContext.operation.substanceId) {
    if (workingContext.vessels.some((vessel) => vessel.contents.some((item) => substanceById.get(item.substanceId)?.indicatorRange))) {
      const events: PhenomenonEvent[] = [];
      for (const vessel of workingContext.vessels) {
        const indicator = vessel.contents.map((item) => substanceById.get(item.substanceId)?.indicatorRange).find(Boolean);
        if (!indicator || !ids.includes(vessel.id) || vessel.pH === null) continue;
        const color = vessel.pH < indicator.lowPh ? indicator.acidicColor
          : vessel.pH > indicator.highPh ? indicator.basicColor : indicator.transitionColor;
        events.push({ kind: 'liquid-color', vesselId: vessel.id, color, origin: 'surface', startMs: 0, durationMs: 1580 });
      }
      if (events.length) return {
        status: 'physical-change', changes: ['加入酸碱指示剂'],
        explanation: '指示剂颜色随溶液 pH 变化。此步骤没有发生酸碱中和。',
        updatedVessels: workingContext.vessels, timeline: { durationMs: 1580, events },
      };
    }
    if (workingContext.vessels.some((vessel) => ids.includes(vessel.id) && vessel.contents.some((item) => item.substanceId === 'hydrogen-peroxide'))) {
      return physicalDecision(workingContext, '未加入有效催化剂。在本次观察时间内，过氧化氢自然分解很慢，没有明显的连续气泡。');
    }
    return physicalDecision(workingContext, '当前组合表现为混合或溶解，规则库没有判定到化学变化。');
  }
  return { status: 'unknown', reason: '当前条件缺少适用的反应规则。', missingConditions: ['applicableReactionRule'] };
}

export { applyReactionDecision } from './apply';
