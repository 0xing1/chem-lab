import { gasRigLayout, TABLE_Y } from './heatingRig';
import type { ApparatusTopologyConnection, ReactionContext } from '../../chemistry/engine/context';
import type { SubstanceAmount, VesselState } from '../../chemistry/substances/types';

export type ReactionScenarioId =
  | 'copper-dilute-hydrochloric'
  | 'copper-concentrated-nitric'
  | 'carbon-dioxide-limewater'
  | 'thermal-gas-cascade'
  | 'acid-base-indicator'
  | 'copper-dilute-nitric'
  | 'blue-hydroxide'
  | 'rust-hydroxide'
  | 'iron-displacement'
  | 'peroxide-catalysis'
  | 'bicarbonate-gas'
  | 'litmus-range';

export interface ReactionScenarioStep {
  label: string;
  detail: string;
  operation: ReactionContext['operation'];
  conditions: ReactionContext['conditions'];
  animation: 'drop' | 'gas-feed' | 'heat' | 'scoop-solid';
}

export interface ReactionScenario {
  id: ReactionScenarioId;
  label: string;
  shortLabel: string;
  detail: string;
  initialVessels: () => VesselState[];
  connections: ApparatusTopologyConnection[];
  setup: {
    layout: Record<string, [number, number, number]>;
    materials: string[];
  };
  steps: ReactionScenarioStep[];
}

const conditions = (temperatureK = 298.15, catalystIds: string[] = []): ReactionContext['conditions'] => ({
  temperatureK, light: 'ambient', powered: false, stirred: false, catalystIds,
});

const amount = (substanceId: string, amountMol: number, phase: SubstanceAmount['phase'], extras: Partial<SubstanceAmount> = {}): SubstanceAmount => ({
  substanceId, amountMol, phase, ...extras,
});

const vessel = (id: string, contents: SubstanceAmount[], solutionVolumeMl = 100, pH: number | null = null, labelOverride?: string, sealed = false): VesselState => ({
  id, label: labelOverride ?? (id === 'beakerA' ? '烧杯 A' : id === 'flaskB' ? '锥形瓶 B' : id), contents,
  solventVolumeMl: solutionVolumeMl, solutionVolumeMl, temperatureK: 298.15, pressurePa: 101325,
  sealed, pH, stirring: false, heating: false,
});

const solution = (substanceId: string, amountMol: number, volumeMl: number, concentrationTier: 'dilute' | 'concentrated' = 'dilute') => ({
  substanceId, amountMol, volumeMl, concentrationTier, solventId: 'water', // Approximate 15 M nitric acid as 1.41 g/mL less the dissolved acid mass.
  solventAmountMol: (substanceId === 'nitric-acid' && concentrationTier === 'concentrated'
    ? Math.max(0, volumeMl * 1.41 - amountMol * 63.01) : volumeMl) / 18,
});

const gasFlow: ApparatusTopologyConnection[] = [{
  from: { nodeId: 'tube', port: 'beakerA' },
  to: { nodeId: 'tube', port: 'flaskB' },
  kind: 'gas-flow',
}];

function dose(label: string, detail: string, substanceId: string, mol: number, ml = 0): ReactionScenarioStep {
  return {
    label, detail, conditions: conditions(), animation: ml ? 'drop' : 'scoop-solid',
    operation: { kind: 'add', targetVesselIds: ['beakerA'], ...(ml ? solution(substanceId, mol, ml) : { substanceId, amountMol: mol }) },
  };
}

function station(materials: string[], tool: 'dropper' | 'spoon' = 'dropper'): ReactionScenario['setup'] {
  const layout: ReactionScenario['setup']['layout'] = {
    beakerA: [-0.42, TABLE_Y, 0.22], reagentRack: [1.56, TABLE_Y, -0.46],
  };
  if (tool === 'dropper') layout.dropper = [0.53, TABLE_Y, 0.73];
  // The spatula and dosing jar are animated by OperationAnimator.
  return { layout, materials };
}

export const reactionScenarioCatalog: ReactionScenario[] = [
  {
    id: 'copper-dilute-hydrochloric', label: '铜 + 稀盐酸', shortLabel: '条件对照',
    detail: '常温下铜不置换稀盐酸中的氢，保持物理混合状态', connections: [],
    setup: {
      layout: { beakerA: [-0.45, 0.04, 0.3], dropper: [0.52, 0.04, 0.65], reagentRack: [1.65, 0.04, -0.62] },
      materials: ['铜', '稀盐酸'],
    },
    initialVessels: () => [vessel('beakerA', [amount('copper', 0.0006, 'solid')], 0)],
    steps: [{
      label: '向铜中滴加稀盐酸', detail: '先看清洁铜粒。滴管竖直悬在杯口上方，滴入后观察有无持续气泡。',
      operation: { kind: 'add', targetVesselIds: ['beakerA'], ...solution('hydrochloric-acid', 0.002, 2) },
      conditions: conditions(),
      animation: 'drop',
    }],
  },
  {
    id: 'copper-concentrated-nitric', label: '铜 + 浓硝酸', shortLabel: '条件敏感',
    detail: '铜与浓硝酸反应，观察红棕色 NO₂ 和蓝绿色溶液', connections: [],
    setup: {
      layout: { beakerA: [-0.45, 0.04, 0.3], dropper: [0.52, 0.04, 0.65], reagentRack: [1.65, 0.04, -0.62] },
      materials: ['铜', '浓硝酸'],
    },
    initialVessels: () => [vessel('beakerA', [amount('copper', 0.0006, 'solid')], 0)],
    steps: [{
      label: '滴加浓硝酸', detail: '仅作虚拟观察。比较铜粒的消耗、红棕色气体及溶液颜色。',
      operation: { kind: 'add', targetVesselIds: ['beakerA'], ...solution('nitric-acid', 0.03, 2, 'concentrated') },
      conditions: conditions(),
      animation: 'drop',
    }],
  },
  {
    id: 'carbon-dioxide-limewater', label: 'CO₂ + 石灰水', shortLabel: '过量分步',
    detail: '缓慢通入 CO₂，先生成白色沉淀，继续通气后沉淀溶解', connections: [],
    setup: {
      layout: { beakerA: [0.35, 0.04, 0.25], tube: [-0.7, 0.92, -0.42], stand: [-1.0, 0.04, -0.6] },
      materials: ['二氧化碳', '澄清石灰水'],
    },
    initialVessels: () => [
      vessel('beakerA', [
        amount('water', 100 / 18, 'aqueous', { solventId: 'water', solventAmountMol: 100 / 18, concentrationTier: 'dilute' }),
        amount('calcium-hydroxide', 0.001, 'aqueous', { concentrationTier: 'dilute' }),
      ], 100, 12.3),
    ],
    steps: [
      { label: '通入 CO₂', detail: '确认导管口浸入澄清液，缓慢通气至浑浊。', operation: { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'carbon-dioxide', amountMol: 0.001 }, conditions: conditions(), animation: 'gas-feed' },
      { label: '继续通入 CO₂', detail: '继续通气至白色沉淀消失，提起导管后结束。', operation: { kind: 'add', targetVesselIds: ['beakerA'], substanceId: 'carbon-dioxide', amountMol: 0.001 }, conditions: conditions(), animation: 'gas-feed' },
    ],
  },
  {
    id: 'thermal-gas-cascade', label: '热分解气体级联', shortLabel: '装置联动',
    detail: '加热碳酸氢钠，区分管壁水珠与接收瓶中的白色沉淀。', connections: gasFlow,
    setup: {
      layout: gasRigLayout,
      materials: ['碳酸氢钠固体', '澄清石灰水'],
    },
    initialVessels: () => [
      vessel('beakerA', [amount('sodium-bicarbonate', 0.002, 'solid')], 0, null, '试管 A', true),
      vessel('flaskB', [
        amount('water', 100 / 18, 'aqueous', { solventId: 'water', solventAmountMol: 100 / 18, concentrationTier: 'dilute' }),
        amount('calcium-hydroxide', 0.001, 'aqueous', { concentrationTier: 'dilute' }),
      ], 100, 12.3),
    ],
    steps: [{
      label: '预热、加热制气与收尾', detail: '观察导气和石灰水的变化。收尾时先提管出液，再盖灭酒精灯。',
      operation: { kind: 'heat', sourceVesselId: 'beakerA', targetVesselIds: ['beakerA'] },
      conditions: conditions(473.15),
      animation: 'heat',
    }],
  },
  {
    id: 'acid-base-indicator', label: '酸碱中和 + 酚酞', shortLabel: '指示剂',
    detail: '在碱液中加酚酞，再滴加酸液，观察颜色与 pH 的变化', connections: [],
    setup: {
      layout: { beakerA: [-0.5, 0.04, 0.25], dropper: [0.5, 0.04, 0.7], glassRod: [0.42, 0.07, 1.21], thermometer: [-1.2, 0.04, -0.35], reagentRack: [1.56, 0.04, -0.53] },
      materials: ['盐酸', '氢氧化钠', '酚酞'],
    },
    initialVessels: () => [
      vessel('beakerA', [amount('sodium-hydroxide', 0.00035, 'aqueous', { concentrationTier: 'dilute' })], 35, 12),
    ],
    steps: [
      { label: '滴加酚酞', detail: '观察酚酞在碱性溶液中显粉红色', operation: { kind: 'add', targetVesselIds: ['beakerA'], ...solution('phenolphthalein', 0.000001, 0.1) }, conditions: conditions(), animation: 'drop' },
      { label: '滴加盐酸中和', detail: '滴加时充分混匀。颜色刚褪去后核对剩余酸碱和 pH。', operation: { kind: 'add', targetVesselIds: ['beakerA'], ...solution('hydrochloric-acid', 0.00035, 1.75) }, conditions: conditions(), animation: 'drop' },
    ],
  },
  {
    id: 'copper-dilute-nitric', label: '铜 + 稀硝酸', shortLabel: '氧化还原',
    detail: '对比浓硝酸，观察铜表面的无色气泡与溶液中的蓝色。', connections: [],
    setup: station(['铜', '稀硝酸']), initialVessels: () => [vessel('beakerA', [amount('copper', 0.0006, 'solid')], 0)],
    steps: [dose('滴加稀硝酸', '在虚拟通风条件下，先观察无色 NO 气泡，再比较液相的蓝色。', 'nitric-acid', 0.002, 2)],
  },
  {
    id: 'blue-hydroxide', label: '氢氧化铜的生成与溶解', shortLabel: '沉淀转化',
    detail: '跟踪铜离子在溶液与蓝色沉淀之间的转化。', connections: [],
    setup: station(['硫酸铜', '氢氧化钠', '稀硫酸']),
    initialVessels: () => [vessel('beakerA', [amount('copper-sulfate', 0.002, 'aqueous')], 40)],
    steps: [dose('滴加氢氧化钠', '向硫酸铜溶液缓慢滴加碱，等蓝色絮状物沉降。', 'sodium-hydroxide', 0.004, 4),
      dose('滴加稀硫酸', '换用干净滴管加酸，分辨蓝色澄清液与蓝色沉淀。', 'sulfuric-acid', 0.002, 2)],
  },
  {
    id: 'rust-hydroxide', label: '铁离子的检验', shortLabel: '沉淀转化',
    detail: '比较氯化铁溶液的黄褐色和氢氧化铁的红褐色。', connections: [],
    setup: station(['氯化铁', '氢氧化钠', '稀盐酸']),
    initialVessels: () => [vessel('beakerA', [amount('ferric-chloride', 0.001, 'aqueous')], 40)],
    steps: [dose('滴加氢氧化钠', '向氯化铁溶液滴加碱，观察红褐色絮状物。', 'sodium-hydroxide', 0.003, 3),
      dose('滴加稀盐酸', '换用干净滴管滴入稀盐酸，观察絮状物消失。', 'hydrochloric-acid', 0.003, 3)],
  },
  {
    id: 'iron-displacement', label: '铁置换硫酸铜中的铜', shortLabel: '金属置换',
    detail: '比较金属表面的颜色和上层溶液的变化。', connections: [],
    setup: station(['铁', '硫酸铜'], 'spoon'),
    initialVessels: () => [vessel('beakerA', [amount('copper-sulfate', 0.004, 'aqueous')], 50)],
    steps: [dose('加入铁粒', '加入表面清洁的铁粒，静置观察红色铜层和溶液颜色。', 'iron', 0.005)],
  },
  {
    id: 'peroxide-catalysis', label: '过氧化氢催化分解', shortLabel: '催化作用',
    detail: '比较加入催化剂前后的气泡速率，检查反应后黑色粉末是否还在。', connections: [],
    setup: station(['过氧化氢', '二氧化锰'], 'spoon'),
    initialVessels: () => [vessel('beakerA', [amount('hydrogen-peroxide', 0.012, 'aqueous')], 60)],
    steps: [dose('加入二氧化锰', '先观察未加催化剂的溶液，再用干燥药匙加入少量黑色粉末，对比气泡速率。', 'manganese-dioxide', 0.0005)],
  },
  {
    id: 'bicarbonate-gas', label: '碳酸氢钠与稀盐酸', shortLabel: '酸与盐',
    detail: '分两次加酸，判断还有多少碳酸氢根能继续产生气体。', connections: [],
    setup: station(['碳酸氢钠', '稀盐酸']),
    initialVessels: () => [vessel('beakerA', [amount('sodium-bicarbonate', 0.004, 'aqueous')], 40, 8.3)],
    steps: [dose('第一次加酸', '先缓慢加入少量稀盐酸，等气泡减弱后再补加。', 'hydrochloric-acid', 0.001, 1),
      dose('补足剩余酸量', '观察气泡并核对二氧化碳总量', 'hydrochloric-acid', 0.003, 3)],
  },
  {
    id: 'litmus-range', label: '石蕊的三色变化', shortLabel: '指示剂',
    detail: '跟踪酸性、中性和碱性三种状态下的指示剂颜色。', connections: [],
    setup: station(['稀盐酸', '石蕊', '氢氧化钾']),
    initialVessels: () => [vessel('beakerA', [amount('hydrochloric-acid', 0.0004, 'aqueous')], 40, 2)],
    steps: [dose('加入石蕊', '先向稀盐酸加指示剂，观察红色。', 'litmus', 0.000001, 0.1),
      dose('滴加等物质的量的碱', '逐滴加入 KOH 溶液，混匀后观察紫色。', 'potassium-hydroxide', 0.0004, 2),
      dose('继续加碱', '再加少量碱，结合 pH 判断是否过量。', 'potassium-hydroxide', 0.0002, 1)],
  },
];

export const reactionScenarioById = new Map(reactionScenarioCatalog.map((scenario) => [scenario.id, scenario]));
