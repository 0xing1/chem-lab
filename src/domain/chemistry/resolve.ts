import { labData } from '../../data/compose';
import { addParticles, amountIn, dropOpenVesselGas, notModelledTogether } from './mixture';
import { resolveMixture, ruleFor } from './rules';
import { indicatorReading } from './indicator';
import { describeVessel, solidsIn } from './describe';
import type { AdditionOutcome, Reagent, Vessel } from './types';

const reagentFor = new Map(labData.reagents.map((reagent) => [reagent.id, reagent]));

export function supportedUnchanged(before: Vessel, reagent: Reagent): boolean {
  if (reagent.id === 'water') return true;
  if (!before.additions.some((id) => !['water', 'salt', 'phenol', reagent.id].includes(id))) return true;
  return before.additions.every((id) => ['water', 'iron', 'salt'].includes(id)) && ['iron', 'salt'].includes(reagent.id);
}

export function makeAddition(before: Vessel, reagent: Reagent, quantity: number): AdditionOutcome {
  const after = addParticles(before, reagent, quantity);
  const unsupported = notModelledTogether(after.mixture);
  const events = unsupported ? [] : resolveMixture(after.mixture);
  const gas = amountIn(after.mixture, 'co2');
  dropOpenVesselGas(after.mixture);

  if (unsupported) return { after, events, gas, unknown: true, comment: '这个混合体系暂未纳入模型，实际现象待验证。' };
  if (reagent.kind === 'indicator') {
    const reading = indicatorReading(after);
    return { after, events, gas, unknown: reading.includes('待确认'), comment: `${reading}。` };
  }
  if (events.length) {
    const observed = [...new Set(events.map((event) => ruleFor.get(event.id)?.observation ?? ''))];
    const indicator = before.indicator ? indicatorReading(after) : '';
    return { after, events, gas, unknown: false, comment: observed.join('') + (indicator ? `${indicator}。` : '') };
  }
  if (supportedUnchanged(before, reagent)) {
    const existingSolid = solidsIn(before).length;
    const comment = reagent.id === 'water' && existingSolid
      ? '液面升高，固体仍可见，未观察到气泡。'
      : `加入后可见${describeVessel(after)}。`;
    return { after, events, gas, unknown: false, comment };
  }
  return { after, events, gas, unknown: true, comment: '规则库未覆盖这个组合，当前现象不足以判断是否发生反应。' };
}

export { reagentFor };
export { notModelledTogether } from './mixture';
