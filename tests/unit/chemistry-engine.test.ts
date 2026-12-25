import { describe, expect, it } from 'vitest';
import { substanceCatalog } from '../../src/chemistry/substances/catalog';
import { evaluateReaction } from '../../src/chemistry/engine/evaluate';
import type { ReactionContext } from '../../src/chemistry/engine/context';
import type { VesselState } from '../../src/chemistry/substances/types';

function vessel(id: string, contents: VesselState['contents'], solutionVolumeMl = 100): VesselState {
  return {
    id, label: id, contents, solventVolumeMl: solutionVolumeMl, solutionVolumeMl,
    temperatureK: 298.15, pressurePa: 101325, sealed: false, pH: null, stirring: false, heating: false,
  };
}

function context(vessels: VesselState[], operation: ReactionContext['operation']): ReactionContext {
  return {
    vessels, apparatus: [], connections: [], operation,
    conditions: { temperatureK: 298.15, light: 'ambient', powered: false, stirred: false, catalystIds: [] },
  };
}

describe('实验物质库', () => {
  it('保留原物质和两种氢氧化物，所有物质标识唯一', () => {
    const ids = substanceCatalog.map((item) => item.id);
    expect(ids.length).toBeGreaterThanOrEqual(62);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['copper-hydroxide', 'ferric-hydroxide']));
    expect(substanceCatalog.every((item) => item.category && Array.isArray(item.ions))).toBe(true);
    expect(substanceCatalog.some((item) => item.id === 'nitrogen-dioxide')).toBe(true);
    expect(substanceCatalog.some((item) => item.id === 'calcium-bicarbonate')).toBe(true);
  });
});

describe('条件驱动反应引擎', () => {
  it('Cu + 稀盐酸判定为无反应', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', [{ substanceId: 'copper', amountMol: 1, phase: 'solid' }]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'hydrochloric-acid', amountMol: 1, concentrationTier: 'dilute' }));
    expect(result.status).toBe('no-reaction');
    if (result.status === 'no-reaction') expect(result.reason).toContain('氢之后');
  });

  it('Cu + 浓硝酸返回红棕色气体和蓝色溶液', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', [{ substanceId: 'copper', amountMol: 1, phase: 'solid' }]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'nitric-acid', amountMol: 4, concentrationTier: 'concentrated' }));
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    expect(result.reactions[0]?.molecularEquation).toContain('NO₂');
    expect(result.reactions[0]?.products.map((item) => item.substanceId)).toEqual(expect.arrayContaining(['copper-nitrate', 'nitrogen-dioxide']));
    expect(result.timeline.events.some((event) => event.kind === 'gas-bubbles' && event.color === '#a9573e')).toBe(true);
    expect(result.timeline.events.some((event) => event.kind === 'liquid-color')).toBe(true);
    expect(result.timeline.events.some((event) => event.kind === 'heat')).toBe(false);
    expect(result.updatedVessels[0]?.contents.some((item) => item.substanceId === 'copper')).toBe(false);
  });

  it('硝酸浓度缺失时不会猜测氧化产物', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', [{ substanceId: 'copper', amountMol: 1, phase: 'solid' }]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'nitric-acid', amountMol: 4 }));
    expect(result.status).toBe('unknown');
    if (result.status === 'unknown') expect(result.missingConditions).toContain('nitric-acid.concentrationTier');
  });

  it('CO₂ 通入石灰水先沉淀，再在过量时溶解沉淀', () => {
    const initial = context([
      vessel('beakerA', [
        { substanceId: 'water', amountMol: 10, phase: 'aqueous', solventId: 'water', solventAmountMol: 10, concentrationTier: 'dilute' },
        { substanceId: 'calcium-hydroxide', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' },
      ]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'carbon-dioxide', amountMol: 1 });
    const first = evaluateReaction(initial);
    expect(first.status).toBe('reaction');
    if (first.status !== 'reaction') return;
    expect(first.reactions[0]?.id).toBe('carbon-dioxide-limewater-precipitate');
    expect(first.updatedVessels[0]?.contents.some((item) => item.substanceId === 'calcium-carbonate')).toBe(true);

    const second = evaluateReaction({ ...initial, vessels: first.updatedVessels, operation: { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'carbon-dioxide', amountMol: 1 } });
    expect(second.status).toBe('reaction');
    if (second.status !== 'reaction') return;
    expect(second.reactions[0]?.id).toBe('excess-carbon-dioxide-dissolves-precipitate');
    expect(second.timeline.events.some((event) => event.kind === 'precipitate' && event.mode === 'dissolve')).toBe(true);
    expect(second.updatedVessels[0]?.contents.some((item) => item.substanceId === 'calcium-bicarbonate')).toBe(true);
    expect(second.updatedVessels[0]?.contents.some((item) => item.substanceId === 'calcium-carbonate')).toBe(false);
  });

  it('强酸强碱中和返回分子方程式、离子方程式、盐和 pH 变化', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', [{ substanceId: 'hydrochloric-acid', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' }]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'sodium-hydroxide', amountMol: 1, concentrationTier: 'dilute' }));
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    expect(result.reactions[0]?.molecularEquation).toContain('HCl');
    expect(result.reactions[0]?.ionicEquation).toBe('H⁺ + OH⁻ → H₂O');
    expect(result.reactions[0]?.products.map((item) => item.substanceId)).toEqual(expect.arrayContaining(['sodium-chloride-solution', 'water']));
    expect(result.updatedVessels[0]?.pH).toBe(7);
  });

  it('中和保留酚酞指示剂的褪色与温升事件', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', [
        { substanceId: 'hydrochloric-acid', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' },
        { substanceId: 'phenolphthalein', amountMol: 0.001, phase: 'solution', solventId: 'water' },
      ]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'sodium-hydroxide', amountMol: 1, concentrationTier: 'dilute' }));
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    expect(result.timeline.events.some((event) => event.kind === 'heat')).toBe(true);
    expect(result.timeline.events.some((event) => event.kind === 'liquid-color' && event.color === '#f0eef2')).toBe(true);
  });

  it('加料上下文记录溶液体积与水溶剂量', () => {
    const result = evaluateReaction(context([vessel('beakerA', [], 100)], {
      kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'hydrochloric-acid', amountMol: 0.2,
      concentrationTier: 'dilute', volumeMl: 25, solventId: 'water', solventAmountMol: 1.38,
    }));
    expect(result.status).toBe('physical-change');
    if (result.status !== 'physical-change') return;
    expect(result.updatedVessels[0]?.solutionVolumeMl).toBe(125);
    expect(result.updatedVessels[0]?.solventVolumeMl).toBeCloseTo(124.84, 2);
    expect(result.updatedVessels[0]?.contents[0]?.solventAmountMol).toBe(1.38);
  });

  it('同一操作可以对两个目标容器并发触发中和', () => {
    const result = evaluateReaction(context([
      vessel('a', [{ substanceId: 'hydrochloric-acid', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' }]),
      vessel('b', [{ substanceId: 'hydrochloric-acid', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' }]),
    ], { kind: 'add', targetVesselIds: ['a', 'b'], substanceId: 'sodium-hydroxide', amountMol: 1, concentrationTier: 'dilute' }));
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    expect(result.reactions).toHaveLength(2);
    expect(new Set(result.reactions.map((reaction) => reaction.vesselId))).toEqual(new Set(['a', 'b']));
  });

  it('没有匹配规则的加料只写入一次容器', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', []),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'sodium-chloride', amountMol: 0.2 }));
    expect(result.status).toBe('physical-change');
    if (result.status !== 'physical-change') return;
    expect(result.updatedVessels[0]?.contents.filter((item) => item.substanceId === 'sodium-chloride')).toHaveLength(1);
    expect(result.updatedVessels[0]?.contents[0]?.amountMol).toBe(0.2);
  });

  it('盐酸与碳酸钙生成二氧化碳并按配平消耗两份盐酸', () => {
    const result = evaluateReaction(context([
      vessel('beakerA', [{ substanceId: 'calcium-carbonate', amountMol: 1, phase: 'solid' }]),
    ], { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'hydrochloric-acid', amountMol: 2, concentrationTier: 'dilute' }));
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    expect(result.reactions[0]?.molecularEquation).toContain('CaCO₃ + 2HCl');
    expect(result.timeline.events.some((event) => event.kind === 'gas-bubbles')).toBe(true);
    expect(result.updatedVessels[0]?.contents.some((item) => item.substanceId === 'carbon-dioxide')).toBe(true);
  });

  it('过氧化氢只有在二氧化锰催化剂存在时才分解', () => {
    const withoutCatalyst = evaluateReaction({
      ...context([vessel('beakerA', [{ substanceId: 'hydrogen-peroxide', amountMol: 1, phase: 'aqueous' }])], { kind: 'add', targetVesselIds: ['beakerA'] }),
      operation: { kind: 'stir', targetVesselIds: ['beakerA'] },
    });
    expect(withoutCatalyst.status).toBe('physical-change');
    const withCatalyst = evaluateReaction({
      ...context([vessel('beakerA', [{ substanceId: 'hydrogen-peroxide', amountMol: 1, phase: 'aqueous' }])], { kind: 'heat', targetVesselIds: ['beakerA'] }),
      conditions: { temperatureK: 373.15, light: 'ambient', powered: false, stirred: false, catalystIds: ['manganese-dioxide'] },
    });
    expect(withCatalyst.status).toBe('reaction');
    if (withCatalyst.status !== 'reaction') return;
    expect(withCatalyst.reactions[0]?.id).toBe('hydrogen-peroxide-catalytic-decomposition');
  });

  it('气体产物沿 gas-flow 连接进入下游容器并触发下游规则', () => {
    const result = evaluateReaction({
      ...context([
        vessel('source', [{ substanceId: 'calcium-carbonate', amountMol: 1, phase: 'solid' }]),
        vessel('receiver', [{ substanceId: 'calcium-hydroxide', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' }]),
      ], { kind: 'add', targetVesselIds: ['source'], substanceId: 'hydrochloric-acid', amountMol: 2, concentrationTier: 'dilute', sourceVesselId: 'source' }),
      connections: [{ from: { nodeId: 'tube', port: 'source' }, to: { nodeId: 'tube', port: 'receiver' }, kind: 'gas-flow' }],
    });
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    expect(result.reactions.map((reaction) => reaction.id)).toEqual(expect.arrayContaining(['carbonate-hydrochloric-acid', 'carbon-dioxide-limewater-precipitate']));
    expect(result.reactions.some((reaction) => reaction.vesselId === 'receiver')).toBe(true);
    expect(result.timeline.events.some((event) => event.kind === 'gas-flow')).toBe(true);
  });
});
