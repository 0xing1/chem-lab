import { substanceById } from '../substances/catalog';
import type { ReactionMaterialChange, TriggeredReaction } from './types';
import { amountOf, consume, hasAmount, produce, type WorkingMixture } from './mixture';

type RuleOutcome =
  | { kind: 'reaction'; reaction: TriggeredReaction }
  | { kind: 'unknown'; reason: string; missingConditions: string[] }
  | { kind: 'no-reaction'; reason: string }
  | null;

const change = (substanceId: string, amountMol: number): ReactionMaterialChange => ({
  substanceId,
  amountMol,
  phase: substanceById.get(substanceId)?.phase ?? 'solution',
});

const formula = (substanceId: string): string => substanceById.get(substanceId)?.formula ?? substanceId;

const equationTerm = (coefficient: number, substanceId: string): string => (coefficient === 1 ? '' : String(coefficient)) + formula(substanceId);

function tierOf(mixture: WorkingMixture, substanceId: string) {
  return mixture.get(substanceId)?.concentrationTier;
}

export function copperNitricRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  if (!hasAmount(mixture, 'copper') || !hasAmount(mixture, 'nitric-acid')) return null;
  const tier = tierOf(mixture, 'nitric-acid');
  if (!tier) return { kind: 'unknown', reason: '铜与硝酸的氧化还原结果依赖浓度，当前没有浓度层级。', missingConditions: ['nitric-acid.concentrationTier'] };
  if (tier === 'concentrated') {
    const extent = Math.min(amountOf(mixture, 'copper'), amountOf(mixture, 'nitric-acid') / 4);
    if (extent <= 0) return null;
    consume(mixture, 'copper', extent);
    consume(mixture, 'nitric-acid', extent * 4);
    produce(mixture, 'copper-nitrate', extent);
    produce(mixture, 'nitrogen-dioxide', extent * 2);
    produce(mixture, 'water', extent * 2);
    return { kind: 'reaction', reaction: {
      id: 'copper-concentrated-nitric-acid', vesselId,
      molecularEquation: 'Cu + 4HNO₃(浓) → Cu(NO₃)₂ + 2NO₂↑ + 2H₂O',
      ionicEquation: 'Cu + 2NO₃⁻ + 4H⁺ → Cu²⁺ + 2NO₂↑ + 2H₂O',
      reactionType: '氧化还原', limitingReactants: ['copper', 'nitric-acid'],
      reactantsConsumed: [change('copper', extent), change('nitric-acid', extent * 4)],
      products: [change('copper-nitrate', extent), change('nitrogen-dioxide', extent * 2), change('water', extent * 2)],
      heatEffect: 'exothermic', explanation: '浓硝酸氧化铜，生成蓝色硝酸铜溶液和红棕色二氧化氮。',
    } };
  }
  const extent = Math.min(amountOf(mixture, 'copper') / 3, amountOf(mixture, 'nitric-acid') / 8);
  if (extent <= 0) return null;
  consume(mixture, 'copper', extent * 3);
  consume(mixture, 'nitric-acid', extent * 8);
  produce(mixture, 'copper-nitrate', extent * 3);
  produce(mixture, 'nitric-oxide', extent * 2);
  produce(mixture, 'water', extent * 4);
  return { kind: 'reaction', reaction: {
    id: 'copper-dilute-nitric-acid', vesselId,
    molecularEquation: '3Cu + 8HNO₃(稀) → 3Cu(NO₃)₂ + 2NO↑ + 4H₂O',
    ionicEquation: '3Cu + 2NO₃⁻ + 8H⁺ → 3Cu²⁺ + 2NO↑ + 4H₂O',
    reactionType: '氧化还原', limitingReactants: ['copper', 'nitric-acid'],
    reactantsConsumed: [change('copper', extent * 3), change('nitric-acid', extent * 8)],
    products: [change('copper-nitrate', extent * 3), change('nitric-oxide', extent * 2), change('water', extent * 4)],
    heatEffect: 'exothermic', explanation: '稀硝酸也能氧化铜，但主要生成一氧化氮。',
  } };
}

export function copperHydrochloricRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  if (!hasAmount(mixture, 'copper') || !hasAmount(mixture, 'hydrochloric-acid')) return null;
  return { kind: 'no-reaction', reason: '铜位于氢之后，当前盐酸条件下没有可观测的置换反应。' };
}

export function limewaterCarbonDioxideRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  if (hasAmount(mixture, 'carbon-dioxide') && hasAmount(mixture, 'calcium-hydroxide')) {
    const extent = Math.min(amountOf(mixture, 'carbon-dioxide'), amountOf(mixture, 'calcium-hydroxide'));
    consume(mixture, 'carbon-dioxide', extent);
    consume(mixture, 'calcium-hydroxide', extent);
    produce(mixture, 'calcium-carbonate', extent);
    produce(mixture, 'water', extent);
    return { kind: 'reaction', reaction: {
      id: 'carbon-dioxide-limewater-precipitate', vesselId,
      molecularEquation: 'CO₂ + Ca(OH)₂ → CaCO₃↓ + H₂O',
      ionicEquation: 'CO₂ + Ca²⁺ + 2OH⁻ → CaCO₃↓ + H₂O',
      reactionType: '沉淀与复分解', limitingReactants: ['carbon-dioxide', 'calcium-hydroxide'],
      reactantsConsumed: [change('carbon-dioxide', extent), change('calcium-hydroxide', extent)],
      products: [change('calcium-carbonate', extent), change('water', extent)],
      heatEffect: 'neutral', explanation: '二氧化碳先使澄清石灰水生成白色碳酸钙沉淀。',
    } };
  }
  if (hasAmount(mixture, 'carbon-dioxide') && hasAmount(mixture, 'calcium-carbonate')) {
    const water = amountOf(mixture, 'water');
    if (water <= 0) return { kind: 'unknown', reason: '碳酸钙继续溶解需要水参与，当前容器缺少溶剂记录。', missingConditions: ['water'] };
    const extent = Math.min(amountOf(mixture, 'carbon-dioxide'), amountOf(mixture, 'calcium-carbonate'), water);
    consume(mixture, 'carbon-dioxide', extent);
    consume(mixture, 'calcium-carbonate', extent);
    consume(mixture, 'water', extent);
    produce(mixture, 'calcium-bicarbonate', extent);
    return { kind: 'reaction', reaction: {
      id: 'excess-carbon-dioxide-dissolves-precipitate', vesselId,
      molecularEquation: 'CO₂ + CaCO₃ + H₂O → Ca(HCO₃)₂',
      ionicEquation: 'CO₂ + CaCO₃ + H₂O → Ca²⁺ + 2HCO₃⁻',
      reactionType: '过量气体与沉淀转化', limitingReactants: ['carbon-dioxide', 'calcium-carbonate', 'water'],
      reactantsConsumed: [change('carbon-dioxide', extent), change('calcium-carbonate', extent), change('water', extent)],
      products: [change('calcium-bicarbonate', extent)],
      heatEffect: 'neutral', explanation: '继续通入过量二氧化碳，碳酸钙转为可溶的碳酸氢钙，浑浊逐渐消失。',
    } };
  }
  return null;
}

const acidCarbonateProducts: Record<string, { acidCoefficient: number; salt: string; equationSalt: string }> = {
  'hydrochloric-acid': { acidCoefficient: 2, salt: 'calcium-chloride-solution', equationSalt: 'CaCl₂' },
  'nitric-acid': { acidCoefficient: 2, salt: 'calcium-nitrate-solution', equationSalt: 'Ca(NO₃)₂' },
};

export function calciumCarbonateAcidRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  if (!hasAmount(mixture, 'calcium-carbonate')) return null;
  const acid = Object.keys(acidCarbonateProducts).find((id) => hasAmount(mixture, id));
  if (!acid) return null;
  const acidCoefficient = acidCarbonateProducts[acid].acidCoefficient;
  const extent = Math.min(amountOf(mixture, 'calcium-carbonate'), amountOf(mixture, acid) / acidCoefficient);
  if (extent <= 0) return null;
  const product = acidCarbonateProducts[acid];
  consume(mixture, 'calcium-carbonate', extent);
  consume(mixture, acid, extent * acidCoefficient);
  produce(mixture, product.salt, extent);
  produce(mixture, 'carbon-dioxide', extent);
  produce(mixture, 'water', extent);
  return { kind: 'reaction', reaction: {
    id: 'carbonate-' + acid, vesselId,
    molecularEquation: 'CaCO₃ + ' + equationTerm(acidCoefficient, acid) + ' → ' + product.equationSalt + ' + CO₂↑ + H₂O',
    ionicEquation: 'CaCO₃ + 2H⁺ → Ca²⁺ + CO₂↑ + H₂O',
    reactionType: '酸与碳酸盐产气', limitingReactants: ['calcium-carbonate', acid],
    reactantsConsumed: [change('calcium-carbonate', extent), change(acid, extent * acidCoefficient)],
    products: [change(product.salt, extent), change('carbon-dioxide', extent), change('water', extent)],
    heatEffect: 'neutral', explanation: '酸与碳酸钙接触生成盐、水和二氧化碳气泡。',
  } };
}

const bicarbonateProducts: Record<string, { salt: string; equationSalt: string }> = {
  'hydrochloric-acid': { salt: 'sodium-chloride-solution', equationSalt: 'NaCl' },
  'nitric-acid': { salt: 'sodium-nitrate-solution', equationSalt: 'NaNO₃' },
};

export function sodiumBicarbonateAcidRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  if (!hasAmount(mixture, 'sodium-bicarbonate')) return null;
  const acid = Object.keys(bicarbonateProducts).find((id) => hasAmount(mixture, id));
  if (!acid) return null;
  const extent = Math.min(amountOf(mixture, 'sodium-bicarbonate'), amountOf(mixture, acid));
  if (extent <= 0) return null;
  const product = bicarbonateProducts[acid];
  consume(mixture, 'sodium-bicarbonate', extent);
  consume(mixture, acid, extent);
  produce(mixture, product.salt, extent);
  produce(mixture, 'carbon-dioxide', extent);
  produce(mixture, 'water', extent);
  return { kind: 'reaction', reaction: {
    id: 'bicarbonate-' + acid, vesselId,
    molecularEquation: 'NaHCO₃ + ' + formula(acid) + ' → ' + product.equationSalt + ' + CO₂↑ + H₂O',
    ionicEquation: 'HCO₃⁻ + H⁺ → CO₂↑ + H₂O',
    reactionType: '酸与碳酸氢盐产气', limitingReactants: ['sodium-bicarbonate', acid],
    reactantsConsumed: [change('sodium-bicarbonate', extent), change(acid, extent)],
    products: [change(product.salt, extent), change('carbon-dioxide', extent), change('water', extent)],
    heatEffect: 'neutral', explanation: '酸与碳酸氢钠反应持续放出二氧化碳气泡。',
  } };
}

export function ironCopperSulfateRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  if (!hasAmount(mixture, 'iron') || !hasAmount(mixture, 'copper-sulfate')) return null;
  const extent = Math.min(amountOf(mixture, 'iron'), amountOf(mixture, 'copper-sulfate'));
  if (extent <= 0) return null;
  consume(mixture, 'iron', extent);
  consume(mixture, 'copper-sulfate', extent);
  produce(mixture, 'ferrous-sulfate', extent);
  produce(mixture, 'copper', extent);
  return { kind: 'reaction', reaction: {
    id: 'iron-copper-sulfate-displacement', vesselId,
    molecularEquation: 'Fe + CuSO₄ → FeSO₄ + Cu↓',
    ionicEquation: 'Fe + Cu²⁺ → Fe²⁺ + Cu',
    reactionType: '金属置换', limitingReactants: ['iron', 'copper-sulfate'],
    reactantsConsumed: [change('iron', extent), change('copper-sulfate', extent)],
    products: [change('ferrous-sulfate', extent), change('copper', extent)],
    heatEffect: 'exothermic', explanation: '铁比铜活泼，铁粒表面析出紫红色铜，溶液由蓝色逐渐变为浅绿色。',
  } };
}

export function hydrogenPeroxideDecompositionRule(mixture: WorkingMixture, vesselId: string, catalystIds: string[]): RuleOutcome {
  if (!hasAmount(mixture, 'hydrogen-peroxide') || !(hasAmount(mixture, 'manganese-dioxide') || catalystIds.includes('manganese-dioxide'))) return null;
  const extent = amountOf(mixture, 'hydrogen-peroxide') / 2;
  if (extent <= 0) return null;
  const peroxideConsumed = extent * 2;
  consume(mixture, 'hydrogen-peroxide', peroxideConsumed);
  produce(mixture, 'water', peroxideConsumed);
  produce(mixture, 'oxygen', extent);
  return { kind: 'reaction', reaction: {
    id: 'hydrogen-peroxide-catalytic-decomposition', vesselId,
    molecularEquation: '2H₂O₂ ──MnO₂──→ 2H₂O + O₂↑',
    ionicEquation: undefined,
    reactionType: '催化分解', limitingReactants: ['hydrogen-peroxide'],
    reactantsConsumed: [change('hydrogen-peroxide', peroxideConsumed)],
    products: [change('water', peroxideConsumed), change('oxygen', extent)],
    heatEffect: 'exothermic', explanation: '二氧化锰催化过氧化氢分解，连续产生氧气气泡。',
  } };
}

// Heated dry NaHCO3 is separate from the aqueous acid/bicarbonate experiment.
// The water entry is the condensate on the cooler part of the tube after the run.
export function bicarbonateHeatingRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  const sample = mixture.get('sodium-bicarbonate');
  if (sample?.phase !== 'solid' || !hasAmount(mixture, 'sodium-bicarbonate')) return null;
  const extent = sample.amountMol / 2;
  consume(mixture, 'sodium-bicarbonate', sample.amountMol);
  produce(mixture, 'sodium-carbonate', extent, 'solid');
  produce(mixture, 'water', extent, 'liquid');
  produce(mixture, 'carbon-dioxide', extent);
  return { kind: 'reaction', reaction: {
    id: 'sodium-bicarbonate-thermal-decomposition', vesselId,
    molecularEquation: '2NaHCO₃ ──加热──→ Na₂CO₃ + CO₂↑ + H₂O',
    reactionType: '热分解', limitingReactants: ['sodium-bicarbonate'],
    reactantsConsumed: [{ ...change('sodium-bicarbonate', sample.amountMol), phase: 'solid' }],
    products: [{ ...change('sodium-carbonate', extent), phase: 'solid' }, change('carbon-dioxide', extent),
      { ...change('water', extent), phase: 'liquid' }],
    heatEffect: 'endothermic', explanation: '管底留下白色碳酸钠，水蒸气在较冷的管壁凝成水珠。只有气路通向石灰水时，CO₂ 才进入接收瓶。',
  } };
}

export function thermalDecompositionRule(mixture: WorkingMixture, vesselId: string, heated: boolean): RuleOutcome {
  if (!heated || !hasAmount(mixture, 'calcium-carbonate')) return null;
  const extent = amountOf(mixture, 'calcium-carbonate');
  consume(mixture, 'calcium-carbonate', extent);
  produce(mixture, 'calcium-oxide', extent);
  produce(mixture, 'carbon-dioxide', extent);
  return { kind: 'reaction', reaction: {
    id: 'calcium-carbonate-thermal-decomposition', vesselId,
    molecularEquation: 'CaCO₃ ──高温──→ CaO + CO₂↑',
    ionicEquation: undefined, reactionType: '热分解', limitingReactants: ['calcium-carbonate'],
    reactantsConsumed: [change('calcium-carbonate', extent)],
    products: [change('calcium-oxide', extent), change('carbon-dioxide', extent)],
    heatEffect: 'endothermic', explanation: '碳酸钙在高温下分解，生成氧化钙和二氧化碳。',
  } };
}

// Use the metal ion charge and the spectator anion to determine the hydroxide and soluble salt.
const hydroxides = [
  { ion: 'Cu²⁺', solid: 'copper-hydroxide', appearance: '蓝色絮状' },
  { ion: 'Fe³⁺', solid: 'ferric-hydroxide', appearance: '红褐色絮状' },
];

export function hydroxideRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  for (const { ion, solid, appearance } of hydroxides) {
    if (hasAmount(mixture, solid)) {
      const acid = solid === 'copper-hydroxide' ? 'sulfuric-acid' : 'hydrochloric-acid';
      if (!hasAmount(mixture, acid)) continue;
      const salt = solid === 'copper-hydroxide' ? 'copper-sulfate' : 'ferric-chloride';
      const n = solid === 'copper-hydroxide' ? 2 : 3;
      const a = n === 2 ? 1 : 3;
      const extent = Math.min(amountOf(mixture, solid), amountOf(mixture, acid) / a);
      consume(mixture, solid, extent);
      consume(mixture, acid, a * extent);
      produce(mixture, salt, extent);
      produce(mixture, 'water', n * extent);
      return { kind: 'reaction', reaction: {
        id: solid + '-dissolution', vesselId, reactionType: '沉淀溶解', limitingReactants: [],
        molecularEquation: formula(solid) + ' + ' + equationTerm(a, acid) + ' → ' + formula(salt) + ' + ' + n + 'H₂O',
        ionicEquation: formula(solid) + ' + ' + n + 'H⁺ → ' + ion + ' + ' + n + 'H₂O',
        reactantsConsumed: [change(solid, extent), change(acid, a * extent)],
        products: [change(salt, extent), change('water', n * extent)], heatEffect: 'exothermic',
        explanation: '酸消耗沉淀中的氢氧根，金属离子重新进入溶液。',
      } };
    }
    for (const [id, amount] of mixture) {
      const salt = substanceById.get(id);
      const cation = salt?.ions.find((part) => part.formula === ion);
      const anion = salt?.ions.find((part) => part.charge < 0);
      if (!cation || !anion || amount.phase !== 'aqueous' || salt?.category !== 'salt') continue;
      for (const base of ['sodium-hydroxide', 'potassium-hydroxide']) {
        if (!hasAmount(mixture, base)) continue;
        const partner = substanceById.get(base)!.ions[0];
        const byproduct = [...substanceById.values()].find((candidate) => candidate.category === 'salt' && candidate.phase === 'aqueous'
          && candidate.ions.some((i) => i.formula === partner.formula)
          && candidate.ions.some((i) => i.formula === anion.formula));
        if (!byproduct) continue;
        const n = cation.charge;
        const extent = Math.min(amount.amountMol, amountOf(mixture, base) / n);
        const k = anion.amountPerFormulaUnit;
        consume(mixture, id, extent);
        consume(mixture, base, n * extent);
        produce(mixture, solid, extent);
        produce(mixture, byproduct.id, k * extent);
        return { kind: 'reaction', reaction: {
          id: solid + '-precipitation', vesselId, reactionType: '复分解沉淀', limitingReactants: [],
          molecularEquation: formula(id) + ' + ' + equationTerm(n, base) + ' → ' + formula(solid) + '↓ + ' + equationTerm(k, byproduct.id),
          ionicEquation: ion + ' + ' + n + 'OH⁻ → ' + formula(solid) + '↓',
          reactantsConsumed: [change(id, extent), change(base, n * extent)],
          products: [change(solid, extent), change(byproduct.id, k * extent)], heatEffect: 'unknown',
          explanation: ion + ' 与 OH⁻ 结合，形成' + appearance + '沉淀。',
        } };
      }
    }
  }
  return null;
}

interface AcidBaseRule { acid: string; base: string; acidCoefficient: number; baseCoefficient: number; salt: string; waterCoefficient: number; }

const acidBaseRules: AcidBaseRule[] = [
  { acid: 'hydrochloric-acid', base: 'sodium-hydroxide', acidCoefficient: 1, baseCoefficient: 1, salt: 'sodium-chloride-solution', waterCoefficient: 1 },
  { acid: 'nitric-acid', base: 'sodium-hydroxide', acidCoefficient: 1, baseCoefficient: 1, salt: 'sodium-nitrate-solution', waterCoefficient: 1 },
  { acid: 'sulfuric-acid', base: 'sodium-hydroxide', acidCoefficient: 1, baseCoefficient: 2, salt: 'sodium-sulfate-solution', waterCoefficient: 2 },
  { acid: 'hydrochloric-acid', base: 'calcium-hydroxide', acidCoefficient: 2, baseCoefficient: 1, salt: 'calcium-chloride-solution', waterCoefficient: 2 },
  { acid: 'nitric-acid', base: 'calcium-hydroxide', acidCoefficient: 2, baseCoefficient: 1, salt: 'calcium-nitrate-solution', waterCoefficient: 2 },
  { acid: 'acetic-acid', base: 'sodium-hydroxide', acidCoefficient: 1, baseCoefficient: 1, salt: 'sodium-acetate-solution', waterCoefficient: 1 },
  { acid: 'hydrochloric-acid', base: 'ammonia-water', acidCoefficient: 1, baseCoefficient: 1, salt: 'ammonium-chloride', waterCoefficient: 1 },
  { acid: 'nitric-acid', base: 'ammonia-water', acidCoefficient: 1, baseCoefficient: 1, salt: 'ammonium-nitrate-solution', waterCoefficient: 1 },
  { acid: 'hydrochloric-acid', base: 'potassium-hydroxide', acidCoefficient: 1, baseCoefficient: 1, salt: 'potassium-chloride-solution', waterCoefficient: 1 },
];

export function acidBaseRule(mixture: WorkingMixture, vesselId: string): RuleOutcome {
  for (const rule of acidBaseRules) {
    if (!hasAmount(mixture, rule.acid) || !hasAmount(mixture, rule.base)) continue;
    const extent = Math.min(amountOf(mixture, rule.acid) / rule.acidCoefficient, amountOf(mixture, rule.base) / rule.baseCoefficient);
    if (extent <= 0) continue;
    const acidAmount = extent * rule.acidCoefficient;
    const baseAmount = extent * rule.baseCoefficient;
    const waterAmount = extent * rule.waterCoefficient;
    consume(mixture, rule.acid, acidAmount);
    consume(mixture, rule.base, baseAmount);
    produce(mixture, rule.salt, extent);
    produce(mixture, 'water', waterAmount);
    return { kind: 'reaction', reaction: {
      id: 'acid-base-' + rule.acid + '-' + rule.base, vesselId,
      molecularEquation: equationTerm(rule.acidCoefficient, rule.acid) + ' + ' + equationTerm(rule.baseCoefficient, rule.base) + ' → ' + equationTerm(1, rule.salt) + ' + ' + equationTerm(rule.waterCoefficient, 'water'),
      ionicEquation: 'H⁺ + OH⁻ → H₂O',
      reactionType: '酸碱中和', limitingReactants: [rule.acid, rule.base],
      reactantsConsumed: [change(rule.acid, acidAmount), change(rule.base, baseAmount)],
      products: [change(rule.salt, extent), change('water', waterAmount)],
      heatEffect: 'exothermic', explanation: '酸提供的 H⁺ 与碱提供的 OH⁻ 结合生成水，剩余离子形成溶液中的盐。',
    } };
  }
  return null;
}
