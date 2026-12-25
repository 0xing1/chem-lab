import type { SubstanceDefinition } from './types';

const aqueous = (id: string, name: string, formula: string, category: SubstanceDefinition['category'], ions: SubstanceDefinition['ions'], color = '#9bd8e8'): SubstanceDefinition => ({
  id, name, formula, phase: 'aqueous', category, ions,
  appearance: { color, morphology: '透明溶液' },
  concentrationOptions: ['dilute', 'concentrated'], defaultConcentrationTier: 'dilute',
  dataStatus: 'estimated',
});

const solid = (id: string, name: string, formula: string, category: SubstanceDefinition['category'], color: string, morphology: string, activityRank?: number): SubstanceDefinition => ({
  id, name, formula, phase: 'solid', category, ions: [],
  appearance: { color, morphology }, activityRank, dataStatus: 'estimated',
});

const gas = (id: string, name: string, formula: string, color: string, morphology: string): SubstanceDefinition => ({
  id, name, formula, phase: 'gas', category: 'gas', ions: [],
  appearance: { color, morphology }, dataStatus: 'estimated',
});

const liquid = (id: string, name: string, formula: string, category: SubstanceDefinition['category'], color: string, morphology: string): SubstanceDefinition => ({
  id, name, formula, phase: 'liquid', category, ions: [],
  appearance: { color, morphology }, dataStatus: 'estimated',
});

export const substanceCatalog: SubstanceDefinition[] = [
  aqueous('water', '水', 'H₂O', 'solvent', [], '#91cfe0'),
  { ...aqueous('hydrochloric-acid', '盐酸', 'HCl', 'acid', [{ formula: 'H⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 1 }]), concentrationOptions: ['dilute', 'concentrated'], defaultConcentrationTier: 'dilute', acidBase: { role: 'acid', equivalentsPerMol: 1, strength: 'strong' } },
  { ...aqueous('sulfuric-acid', '硫酸', 'H₂SO₄', 'acid', [{ formula: 'H⁺', charge: 1, amountPerFormulaUnit: 2 }, { formula: 'SO₄²⁻', charge: -2, amountPerFormulaUnit: 1 }]), concentrationOptions: ['dilute', 'concentrated'], defaultConcentrationTier: 'dilute', acidBase: { role: 'acid', equivalentsPerMol: 2, strength: 'strong' } },
  { ...aqueous('nitric-acid', '硝酸', 'HNO₃', 'acid', [{ formula: 'H⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'NO₃⁻', charge: -1, amountPerFormulaUnit: 1 }]), concentrationOptions: ['dilute', 'concentrated'], defaultConcentrationTier: 'dilute', acidBase: { role: 'acid', equivalentsPerMol: 1, strength: 'strong' } },
  { ...aqueous('acetic-acid', '醋酸', 'CH₃COOH', 'acid', [{ formula: 'H⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'CH₃COO⁻', charge: -1, amountPerFormulaUnit: 1 }], '#c8d7a3'), acidBase: { role: 'acid', equivalentsPerMol: 1, strength: 'weak' } },
  { ...aqueous('sodium-hydroxide', '氢氧化钠', 'NaOH', 'base', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'OH⁻', charge: -1, amountPerFormulaUnit: 1 }], '#a8dfca'), acidBase: { role: 'base', equivalentsPerMol: 1, strength: 'strong' } },
  { ...aqueous('calcium-hydroxide', '石灰水', 'Ca(OH)₂', 'base', [{ formula: 'Ca²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'OH⁻', charge: -1, amountPerFormulaUnit: 2 }], '#b8e5ee'), acidBase: { role: 'base', equivalentsPerMol: 2, strength: 'strong' } },
  { ...aqueous('ammonia-water', '氨水', 'NH₃·H₂O', 'base', [{ formula: 'NH₄⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'OH⁻', charge: -1, amountPerFormulaUnit: 1 }], '#d7edf1'), acidBase: { role: 'base', equivalentsPerMol: 1, strength: 'weak' } },
  aqueous('sodium-carbonate', '碳酸钠', 'Na₂CO₃', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 2 }, { formula: 'CO₃²⁻', charge: -2, amountPerFormulaUnit: 1 }]),
  aqueous('sodium-bicarbonate', '碳酸氢钠', 'NaHCO₃', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'HCO₃⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('copper-sulfate', '硫酸铜', 'CuSO₄', 'salt', [{ formula: 'Cu²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'SO₄²⁻', charge: -2, amountPerFormulaUnit: 1 }], '#55aeca'),
  aqueous('ferric-chloride', '氯化铁', 'FeCl₃', 'salt', [{ formula: 'Fe³⁺', charge: 3, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 3 }], '#c89a5a'),
  aqueous('silver-nitrate', '硝酸银', 'AgNO₃', 'salt', [{ formula: 'Ag⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'NO₃⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('barium-chloride', '氯化钡', 'BaCl₂', 'salt', [{ formula: 'Ba²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 2 }]),
  solid('calcium-carbonate', '碳酸钙', 'CaCO₃', 'salt', '#e7e6d8', '白色颗粒'),
  solid('copper-hydroxide', '氢氧化铜', 'Cu(OH)₂', 'base', '#3899eb', '蓝色絮状沉淀'),
  solid('ferric-hydroxide', '氢氧化铁', 'Fe(OH)₃', 'base', '#a04922', '红褐色絮状沉淀'),
  solid('iron', '铁', 'Fe', 'metal', '#71818b', '金属颗粒', 4),
  solid('copper', '铜', 'Cu', 'metal', '#c8754d', '红色金属片', 8),
  solid('zinc', '锌', 'Zn', 'metal', '#a4a7a1', '银灰色颗粒', 5),
  solid('magnesium', '镁', 'Mg', 'metal', '#d3d6cc', '银白色带状', 2),
  solid('aluminum', '铝', 'Al', 'metal', '#c8d0d0', '银白色薄片', 3),
  solid('copper-oxide', '氧化铜', 'CuO', 'oxide', '#1f2428', '黑色粉末'),
  solid('manganese-dioxide', '二氧化锰', 'MnO₂', 'oxide', '#42464c', '黑色粉末'),
  solid('iron-oxide', '氧化铁', 'Fe₂O₃', 'oxide', '#8d4e3d', '红棕色粉末'),
  solid('calcium-oxide', '氧化钙', 'CaO', 'oxide', '#f0eee4', '白色块状'),
  solid('sodium-chloride', '氯化钠', 'NaCl', 'salt', '#f1f3ef', '白色晶体'),
  gas('oxygen', '氧气', 'O₂', '#b9e8ff', '无色气体'),
  gas('hydrogen', '氢气', 'H₂', '#dcefff', '无色气体'),
  gas('carbon-dioxide', '二氧化碳', 'CO₂', '#e5f0ef', '无色气体'),
  gas('chlorine', '氯气', 'Cl₂', '#d1d65c', '黄绿色气体'),
  gas('ammonia', '氨气', 'NH₃', '#eff7f4', '无色气体'),
  gas('nitrogen-dioxide', '二氧化氮', 'NO₂', '#a9573e', '红棕色气体'),
  gas('nitric-oxide', '一氧化氮', 'NO', '#dbe8e8', '无色气体'),
  gas('sulfur-dioxide', '二氧化硫', 'SO₂', '#d7d7c7', '有刺激性气味的气体'),
  gas('methane', '甲烷', 'CH₄', '#d9eef2', '无色可燃气体'),
  { id: 'phenolphthalein', name: '酚酞', formula: 'C₂₀H₁₂O₄', phase: 'solution', category: 'indicator', ions: [], appearance: { color: '#d890ba', morphology: '指示剂溶液' }, indicatorRange: { lowPh: 8.2, highPh: 10.0, acidicColor: '#f0eef2', transitionColor: '#f5b5d7', basicColor: '#ef7db6' }, dataStatus: 'estimated' },
  { id: 'litmus', name: '石蕊', formula: 'litmus', phase: 'solution', category: 'indicator', ions: [], appearance: { color: '#8f6bd2', morphology: '指示剂溶液' }, indicatorRange: { lowPh: 5.0, highPh: 8.3, acidicColor: '#d87595', transitionColor: '#ad7dd3', basicColor: '#657ee1' }, dataStatus: 'estimated' },
  { id: 'methyl-orange', name: '甲基橙', formula: 'MO', phase: 'solution', category: 'indicator', ions: [], appearance: { color: '#e28b38', morphology: '指示剂溶液' }, indicatorRange: { lowPh: 3.1, highPh: 4.4, acidicColor: '#ec6549', transitionColor: '#e8b13e', basicColor: '#e1ce64' }, dataStatus: 'estimated' },
  { ...aqueous('potassium-hydroxide', '氢氧化钾', 'KOH', 'base', [{ formula: 'K⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'OH⁻', charge: -1, amountPerFormulaUnit: 1 }], '#a8dfca'), acidBase: { role: 'base', equivalentsPerMol: 1, strength: 'strong' } },
  aqueous('potassium-carbonate', '碳酸钾', 'K₂CO₃', 'salt', [{ formula: 'K⁺', charge: 1, amountPerFormulaUnit: 2 }, { formula: 'CO₃²⁻', charge: -2, amountPerFormulaUnit: 1 }]),
  aqueous('ammonium-chloride', '氯化铵', 'NH₄Cl', 'salt', [{ formula: 'NH₄⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('sodium-sulfite', '亚硫酸钠', 'Na₂SO₃', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 2 }, { formula: 'SO₃²⁻', charge: -2, amountPerFormulaUnit: 1 }]),
  aqueous('potassium-permanganate', '高锰酸钾', 'KMnO₄', 'salt', [{ formula: 'K⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'MnO₄⁻', charge: -1, amountPerFormulaUnit: 1 }], '#8d64c8'),
  aqueous('hydrogen-peroxide', '过氧化氢', 'H₂O₂', 'peroxide', [{ formula: 'H₂O₂', charge: 0, amountPerFormulaUnit: 1 }], '#d7f2f4'),
  aqueous('copper-nitrate', '硝酸铜', 'Cu(NO₃)₂', 'salt', [{ formula: 'Cu²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'NO₃⁻', charge: -1, amountPerFormulaUnit: 2 }], '#55aeca'),
  aqueous('ferrous-sulfate', '硫酸亚铁', 'FeSO₄', 'salt', [{ formula: 'Fe²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'SO₄²⁻', charge: -2, amountPerFormulaUnit: 1 }], '#a8d0ad'),
  aqueous('calcium-bicarbonate', '碳酸氢钙', 'Ca(HCO₃)₂', 'salt', [{ formula: 'Ca²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'HCO₃⁻', charge: -1, amountPerFormulaUnit: 2 }]),
  aqueous('sodium-chloride-solution', '氯化钠溶液', 'NaCl', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('sodium-nitrate-solution', '硝酸钠溶液', 'NaNO₃', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'NO₃⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('sodium-sulfate-solution', '硫酸钠溶液', 'Na₂SO₄', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 2 }, { formula: 'SO₄²⁻', charge: -2, amountPerFormulaUnit: 1 }]),
  aqueous('calcium-chloride-solution', '氯化钙溶液', 'CaCl₂', 'salt', [{ formula: 'Ca²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 2 }]),
  aqueous('calcium-nitrate-solution', '硝酸钙溶液', 'Ca(NO₃)₂', 'salt', [{ formula: 'Ca²⁺', charge: 2, amountPerFormulaUnit: 1 }, { formula: 'NO₃⁻', charge: -1, amountPerFormulaUnit: 2 }]),
  aqueous('sodium-acetate-solution', '乙酸钠溶液', 'CH₃COONa', 'salt', [{ formula: 'Na⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'CH₃COO⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('potassium-chloride-solution', '氯化钾溶液', 'KCl', 'salt', [{ formula: 'K⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'Cl⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  aqueous('ammonium-nitrate-solution', '硝酸铵溶液', 'NH₄NO₃', 'salt', [{ formula: 'NH₄⁺', charge: 1, amountPerFormulaUnit: 1 }, { formula: 'NO₃⁻', charge: -1, amountPerFormulaUnit: 1 }]),
  liquid('ethanol', '乙醇', 'C₂H₅OH', 'other', '#d8e8d5', '无色液体'),
  solid('glucose', '葡萄糖', 'C₆H₁₂O₆', 'other', '#f0e6c4', '白色晶体'),
  solid('iodine', '碘', 'I₂', 'nonmetal', '#5d416b', '紫黑色晶体'),
  solid('sulfur', '硫', 'S', 'nonmetal', '#e3c64f', '黄色粉末'),
  solid('carbon', '碳', 'C', 'nonmetal', '#252a2d', '黑色粉末'),
  solid('phosphorus', '红磷', 'P', 'nonmetal', '#9e4e39', '红棕色粉末'),
];

export const substanceById = new Map(substanceCatalog.map((substance) => [substance.id, substance]));
