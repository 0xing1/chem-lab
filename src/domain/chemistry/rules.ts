import { labData } from '../../data/compose';
import { amountIn, ABSENT, shiftAmount } from './mixture';
import { type Mixture, type ReactionEvent } from './types';

const ruleFor = new Map(labData.rules.map((rule) => [rule.id, rule]));
const reagentFor = new Map(labData.reagents.map((reagent) => [reagent.id, reagent]));
const topics = labData.modules.flatMap((module) => module.topics.map((topic) => ({ ...topic, module: module.id })));
const topicFor = new Map(topics.map((topic) => [topic.id, topic]));

export function elementAndChargeTotals(items: Mixture): Record<string, number> {
  const totals: Record<string, number> = { charge: 0 };
  for (const [particleId, count] of Object.entries(items)) {
    const particle = labData.particles[particleId];
    if (!particle || !(count > 0) || !Number.isFinite(count)) throw new Error(`试剂或反应含有无效粒子 ${particleId}`);
    for (const [element, subscript] of Object.entries(particle.atoms)) {
      totals[element] = (totals[element] ?? 0) + subscript * count;
    }
    totals.charge += particle.charge * count;
  }
  return totals;
}

export function inspectDatabase(): void {
  for (const reagent of labData.reagents) {
    if (elementAndChargeTotals(reagent.parts).charge !== 0) throw new Error(`试剂电荷不平衡 ${reagent.name}`);
  }
  for (const rule of labData.rules) {
    const reactants = elementAndChargeTotals(rule.uses);
    const products = elementAndChargeTotals(rule.makes);
    const elements = new Set([...Object.keys(reactants), ...Object.keys(products)]);
    if (elements.size < 2 || [...elements].some((element) => reactants[element] !== products[element])) {
      throw new Error(`反应的元素或电荷未守恒 ${rule.name}`);
    }
    if (!topicFor.has(rule.topic)) throw new Error(`反应缺少知识条目 ${rule.name}`);
  }
  for (const scenario of labData.scenarios) {
    const ingredients = [...scenario.initial.a, ...scenario.initial.b].map(([id]) => id);
    if (!reagentFor.has(scenario.start) || ingredients.some((id) => !reagentFor.has(id))) {
      throw new Error(`场景引用了未知试剂 ${scenario.title}`);
    }
  }
}

export function resolveMixture(mixture: Mixture): ReactionEvent[] {
  const events = new Map<string, number>();
  for (let pass = 0; pass <= labData.rules.length; pass += 1) {
    let advanced = false;
    for (const rule of labData.rules) {
      const extent = Math.min(...Object.entries(rule.uses).map(([particle, count]) => amountIn(mixture, particle) / count));
      if (extent <= ABSENT) continue;
      for (const [particle, count] of Object.entries(rule.uses)) shiftAmount(mixture, particle, -count * extent);
      for (const [particle, count] of Object.entries(rule.makes)) shiftAmount(mixture, particle, count * extent);
      events.set(rule.id, (events.get(rule.id) ?? 0) + extent);
      advanced = true;
    }
    if (!advanced) return [...events].map(([id, extent]) => ({ id, extent }));
  }
  throw new Error('反应规则未能在有限步骤内结束');
}

export { ruleFor };
