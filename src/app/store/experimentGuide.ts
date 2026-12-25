import type { ReactionScenario, ReactionScenarioId, ReactionScenarioStep } from './reactionScenarios';

interface Guide {
  group: string;
  question: string;
  principle: string;
  check: string;
  caution: string;
}

export const guides: Record<ReactionScenarioId, Guide> = {
  'copper-dilute-hydrochloric': {
    group: '金属与氧化还原', question: '酸性越强，越容易溶解铜吗？',
    principle: '铜的活动性排在氢之后。常温下，稀盐酸里的氢离子不能把铜氧化成铜离子。',
    check: '铜仍在杯底，液面升高，没有持续气泡。换成具有氧化性的硝酸，观察结果会改变。',
    caution: '仅比较模拟条件。无明显现象也可以作为对照证据。',
  },
  'copper-concentrated-nitric': {
    group: '金属与氧化还原', question: '红棕色气体和蓝色溶液分别从哪里来？',
    principle: '铜失去电子成为 Cu²⁺，硝酸中的氮由 +5 价降为 +4 价。NO₂ 在杯口附近聚集并扩散。',
    check: '关注铜逐渐减少、溶液显蓝和气相呈红棕色三个证据。换成盐酸后比较铜的余量。',
    caution: 'NO₂ 有毒，浓硝酸强腐蚀。本项目仅供虚拟观察，未模拟通风和尾气处理。',
  },
  'copper-dilute-nitric': {
    group: '金属与氧化还原', question: '同样是硝酸，为什么气体颜色不同？',
    principle: '稀硝酸的主要还原产物是一氧化氮。NO 本身无色，在空气中可进一步氧化为棕色的 NO₂。',
    check: '观察刚逸出的无色气泡与蓝色液体。本模型只计算杯内反应，未模拟 NO 的空气氧化。',
    caution: '氮氧化物有毒，不能通过闻气味辨别。仅供虚拟对比。',
  },
  'iron-displacement': {
    group: '金属与氧化还原', question: '为什么金属变红，溶液却从蓝色变为浅绿？',
    principle: '铁比铜活泼，Fe 失去电子变为 Fe²⁺，Cu²⁺ 得到电子析出铜。二者的物质的量之比是 1 ∶ 1。',
    check: '比较反应前后的 Cu²⁺ 与 Fe²⁺，若改投铜粒，溶液中的铜离子不会因此被置换。',
    caution: '红色固体是单质铜。含铜废液不能直接排放。',
  },
  'carbon-dioxide-limewater': {
    group: '沉淀与溶解', question: '为什么持续通入同一种气体，浑浊反而消失？',
    principle: '先形成难溶的 CaCO₃。继续通气，CaCO₃ 与水、CO₂ 反应生成可溶的 Ca(HCO₃)₂。',
    check: '等第一批白色颗粒沉降后再通气。一次通入两份气体会缩短观察沉淀的时间。',
    caution: '本模型按进入溶液的 CO₂ 计量，未计算吸收损失。',
  },
  'blue-hydroxide': {
    group: '沉淀与溶解', question: '同样呈蓝色，怎样区分溶液和沉淀？',
    principle: '每个 Cu²⁺ 结合两个 OH⁻ 形成蓝色絮状物。加酸后，H⁺ 消耗 OH⁻，铜离子回到溶液中。',
    check: '观察是否有絮状物沉降。先加酸会消耗随后加入的碱，可能看不到沉淀。',
    caution: '酸、碱有腐蚀性，含铜混合物应单独收集。',
  },
  'rust-hydroxide': {
    group: '沉淀与溶解', question: '铁离子和铜离子生成的沉淀有什么区别？',
    principle: '每个 Fe³⁺ 结合三个 OH⁻，生成红褐色 Fe(OH)₃。加入足量酸后，沉淀转为溶液中的 Fe³⁺。',
    check: '比较上清液与底部絮状物。酸加入过早，OH⁻ 会先被消耗。',
    caution: '血红色溶液与红褐色沉淀是不同的现象。此处只模拟后者。',
  },
  'thermal-gas-cascade': {
    group: '制气与检验', question: '怎样证明制出的气体到达了接收瓶？',
    principle: '加热干燥的碳酸氢钠，生成碳酸钠、二氧化碳和水。冷端管壁出现水珠，二氧化碳进入石灰水后生成白色碳酸钙。',
    check: '先让导管末端浸入石灰水再缓慢加热。断开气路作对照时，发生管仍有变化，但接收瓶不应出现新沉淀。',
    caution: '玻璃导气管穿过单孔橡皮塞，塞体与试管口贴合，管路不得堵塞。试管口略低于受热端，让冷凝水流向管口，避免倒流到热处。铁夹夹在试管中上部，管口朝向无人处。先预热，再小范围加热固体。停止时先把导管末端移出石灰水，再移开酒精灯，防止倒吸。此处的 473 K 是教学简化条件，不代表普通酒精灯和玻璃器皿可安全达到或承受该条件。',
  },
  'peroxide-catalysis': {
    group: '制气与检验', question: '二氧化锰在反应中被消耗了吗？',
    principle: '二氧化锰降低分解反应的活化能。两份过氧化氢分解为两份水和一份氧气，催化剂不计入净消耗。',
    check: '比较加入惰性固体与催化剂后的气泡，并检查黑色固体余量。无明显气泡不代表分解完全停止。',
    caution: '氧气具有助燃性。这里比较的是短时间内的现象。',
  },
  'bicarbonate-gas': {
    group: '制气与检验', question: '两次加酸，哪次释放的气体更多？',
    principle: 'HCO₃⁻ 与 H⁺ 按 1 ∶ 1 反应，生成 CO₂ 和水。剩余的碳酸氢根决定下一次最多能生成多少气体。',
    check: '两次分别投放 1 和 3 mmol 的 HCl。对照每次产物量，酸过量时观察 pH。',
    caution: '产气量按化学计量估算，不等于实际可收集体积。',
  },
  'acid-base-indicator': {
    group: '中和与指示剂', question: '先中和再加酚酞，还能看到粉红色吗？',
    principle: '酚酞在 pH 8.2～10.0 范围变色。盐酸中和碱使 pH 下降，粉红色逐渐消失。',
    check: '若先加等量盐酸，碱已被消耗。之后加入酚酞仍无色，中和反应依然发生过。',
    caution: '酚酞无色也可能表示酸过量。请结合 pH 与剩余物质判断。',
  },
  'litmus-range': {
    group: '中和与指示剂', question: '石蕊的颜色能否精确表示 pH？',
    principle: '石蕊在酸性环境中呈红色，在近中性环境中呈紫色，在碱性环境中呈蓝色。',
    check: '比较三次读数。若先加碱再加石蕊，就可能错过酸性阶段的红色。',
    caution: '颜色只能指示大致区间，不能代替精确的 pH 测量。',
  },
};

export interface Comparison { step: ReactionScenarioStep; disconnect?: boolean }

// Contrasts change only inputs. Equations, residues and visual events always come from the same evaluator.
export function comparisonFor(scenario: ReactionScenario, index: number): Comparison | undefined {
  const step = scenario.steps[index];
  if (!step) return;
  const change = (label: string, detail: string, patch: Partial<ReactionScenarioStep['operation']>): Comparison => ({
    step: { ...step, label, detail, operation: { ...step.operation, ...patch } },
  });
  switch (scenario.id) {
    case 'thermal-gas-cascade':
      return { ...change('断开软管再加热', '保留单孔塞和玻璃导气管，断开外接软管。气体从玻璃管口逸出，接收瓶中的石灰水保持澄清。', {}), disconnect: true };
    case 'copper-dilute-hydrochloric':
      return change('改用稀硝酸', '更换了酸的种类。比较相同酸量下铜的变化。', { substanceId: 'nitric-acid' });
    case 'copper-concentrated-nitric':
    case 'copper-dilute-nitric':
      return change('误取稀盐酸', '盐酸与硝酸的氧化性不同。观察铜和气泡。', { substanceId: 'hydrochloric-acid', concentrationTier: 'dilute', amountMol: step.operation.volumeMl! / 1000 });
    case 'peroxide-catalysis':
      return change('误取碳酸钙', '白色粉末不能替代本实验的催化剂。观察气泡速率。', { substanceId: 'calcium-carbonate' });
    case 'iron-displacement':
      return change('误取铜粒', '金属与溶液中金属离子的种类相同。比较溶液颜色。', { substanceId: 'copper' });
    default: {
      if (step.operation.substanceId === 'phenolphthalein' || step.operation.substanceId === 'litmus') return;
      const factor = index === 0 ? 2 : 0.5;
      const volume = step.operation.volumeMl;
      return change(index === 0 ? '一次加入双倍量' : '只加一半用量', '用量与建议不同。检查还有哪一种反应物剩余。', {
        amountMol: step.operation.amountMol! * factor,
        ...(volume ? { volumeMl: volume * factor, solventAmountMol: volume * factor / 18 } : {}),
      });
    }
  }
}
