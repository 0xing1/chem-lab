import { describe, expect, it, vi } from 'vitest';
import { connectionIssue, FREE_RIG, reactionEndTime, storagePositions, useLabStore } from '../../src/app/store/labStore';
import { evaluateReaction } from '../../src/chemistry/engine/evaluate';
import { molarity, type VesselState } from '../../src/chemistry/substances/types';
import { reactionScenarioCatalog } from '../../src/app/store/reactionScenarios';
import { gasTubePath } from '../../src/scene/vesselVisuals';

describe('开放式 3D 实验台状态', () => {
  it.each([
    ['scoop-solid', ['beakerA'], ['spoon', 'jar']], ['pour', ['beakerA'], ['stock']],
    ['drop', ['beakerA', 'dropper'], ['jar']], ['heat', ['beakerA', 'lamp', 'tripod'], []],
    ['stir', ['beakerA', 'glassRod'], []],
  ] as const)('空台执行 %s 时先取用目标与对应器材', (kind, ids, supplies) => {
    const lab = useLabStore.getState;
    lab().resetLab();
    const run = lab().startOperation(kind)!;
    expect(Object.values(lab().apparatus).filter((item) => !item.stowed).map((item) => item.id)).toEqual(ids);
    expect(lab().takingOut.slice().sort()).toEqual([...ids, ...supplies].sort());
    expect(lab().apparatus.beakerA.position[2]).toBeGreaterThan(0);
    expect(lab().operationLog).toHaveLength(0);
    lab().resetLab();
    lab().completeOperation(run);
    expect(lab().takingOut).toEqual([]);
    expect(Object.values(lab().apparatus).every((item) => item.stowed)).toBe(true);
    expect(lab().operationLog).toHaveLength(0);
  });

  it('自由取料按物态配工具，保留已摆好的容器与双端气路', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    const drop = lab().startFreeAddition({ targetVesselId: 'flaskB', substanceId: 'phenolphthalein', amountMol: 0.001, volumeMl: 1 })!;
    expect(lab().takingOut.slice().sort()).toEqual(['dropper', 'flaskB', 'jar']);
    expect(lab().apparatus.beakerA.stowed).toBe(true);
    expect(lab().selectedVesselId).toBe('flaskB');
    lab().completeOperation(drop);
    expect(lab().apparatus.dropper).toMatchObject({ stowed: true, position: storagePositions.dropper });
    lab().snapApparatus('flaskB', [1.7, 0.04, 0.6]);
    lab().connectGasFlow();
    const { connections, apparatus } = lab();
    expect([apparatus.tube, apparatus.stand, apparatus.flaskB, apparatus.beakerA].every((item) => !item.stowed)).toBe(true);
    const id = lab().startFreeAddition({ substanceId: 'carbon-dioxide', amountMol: 0.001, targetVesselId: 'beakerA' })!;
    expect(id).not.toBeNull();
    expect(lab().apparatus.tube).toBe(apparatus.tube);
    expect(lab().apparatus.flaskB.position).toEqual([1.7, 0.04, 0.6]);
    lab().completeOperation(id);
    expect(lab().connections).toEqual(connections);
    lab().resetLab();
    lab().startFreeAddition({ substanceId: 'carbon-dioxide', amountMol: 0.001 });
    expect(lab().apparatus.tube).toMatchObject({ stowed: false, toVesselId: 'beakerA' });
    expect(lab().apparatus.flaskB.stowed).toBe(true);
    lab().resetLab();
  });

  it('切换到相同布局的另一实验也重新取用，撤回和清台不遗留取用状态', () => {
    const lab = useLabStore.getState;
    for (const scenario of reactionScenarioCatalog) {
      lab().selectReactionScenario(scenario.id);
      expect(lab().takingOut.slice().sort()).toEqual(Object.keys(scenario.setup.layout).filter(id => id !== 'dropper').sort());
      expect(lab().apparatus.dropper.stowed).toBe(true);
      const id = lab().runReactionScenarioStep()!;
      lab().completeOperation(id);
      lab().undoReactionStep();
      expect(lab().takingOut).toEqual([]);
      expect(lab().reactionStepIndex).toBe(0);
      expect(lab().connections).toEqual(scenario.connections);
    }
    lab().resetLab();
  });

  it('自由投料完成后调用条件引擎并保留浓度层级', () => {
    useLabStore.getState().resetLab();
    const runId = useLabStore.getState().startFreeAddition({ substanceId: 'copper', amountMol: 0.1, targetVesselId: 'beakerA' });
    expect(runId).not.toBeNull();
    expect(useLabStore.getState().vessels.beakerA.contents).toHaveLength(0);
    useLabStore.getState().completeOperation(runId!);
    expect(useLabStore.getState().vessels.beakerA.contents.some((item) => item.substanceId === 'copper')).toBe(true);
    expect(useLabStore.getState().reactionDecision?.status).toBe('physical-change');

    useLabStore.getState().resetLab();
    const acidRunId = useLabStore.getState().startFreeAddition({ substanceId: 'nitric-acid', amountMol: 0.2, concentrationTier: 'concentrated', volumeMl: 10, solventId: 'water', targetVesselId: 'beakerA' });
    useLabStore.getState().completeOperation(acidRunId!);
    expect(useLabStore.getState().reactionDecision?.status).toBe('physical-change');
  });

  it('在 GSAP 动画完成后提交固体投料和确定性记录', () => {
    useLabStore.getState().resetLab();
    const runId = useLabStore.getState().startOperation('scoop-solid', 'beakerA');
    expect(runId).not.toBeNull();
    expect(useLabStore.getState().vessels.beakerA.contents).toHaveLength(0);
    useLabStore.getState().completeOperation(runId!);
    const vessel = useLabStore.getState().vessels.beakerA;
    expect(vessel.contents[0]?.substanceId).toBe('calcium-carbonate');
    expect(useLabStore.getState().operationLog[0]?.at).toBe('T+0001');
  });

  it('滴管随操作取出，完成、撤回和打断后回到同一个架位', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    const stored = lab().apparatus.dropper;
    lab().completeOperation(lab().startOperation('drop')!);
    expect(lab().apparatus.dropper).toEqual(stored);
    lab().selectReactionScenario('acid-base-indicator');
    expect(lab().apparatus.dropper).toEqual(stored);
    for (const choice of [0, 1]) {
      const id = lab().runReactionScenarioStep(choice)!;
      expect(lab().takingOut.filter(item => item === 'dropper')).toHaveLength(1);
      expect(lab().apparatus.dropper.stowed).toBe(false);
      lab().completeOperation(id, 60000);
      expect(lab().apparatus.dropper).toEqual(stored);
    }
    lab().undoReactionStep();
    expect(lab().apparatus.dropper).toEqual(stored);
    const stale = lab().runReactionScenarioStep()!;
    lab().selectReactionScenario('copper-dilute-hydrochloric');
    const live = lab().runReactionScenarioStep()!;
    lab().completeOperation(stale);
    expect(lab().apparatus.dropper.stowed).toBe(false);
    lab().completeOperation(live);
    expect(lab().apparatus.dropper).toEqual(stored);
    lab().resetLab();
  });

  it('自由气路只从塞紧的锥形瓶通往敞口烧杯，拔塞后才能再次向瓶内操作', () => {
    useLabStore.getState().resetLab();
    useLabStore.getState().connectGasFlow();
    const state = useLabStore.getState();
    expect(state.connections).toHaveLength(1);
    expect(state.connections[0]?.kind).toBe('gas-flow');
    expect(state.apparatus.tube.fromVesselId).toBe('flaskB');
    expect(state.apparatus.tube.toVesselId).toBe('beakerA');
    expect(state.connections[0]).toMatchObject({ from: { port: 'flaskB' }, to: { port: 'beakerA' } });
    expect(state.vessels.flaskB.sealed).toBe(true);
    expect(state.vessels.beakerA.sealed).toBe(false);
    state.snapApparatus('tube', [0, 0.8, 0.24], 'beakerA');
    expect(useLabStore.getState().apparatus.tube).toBe(state.apparatus.tube);
    for (const action of ['drop', 'stir', 'heat', 'scoop-solid', 'pour'] as const) expect(state.startOperation(action, 'flaskB')).toBeNull();
    expect(state.startFreeAddition({ targetVesselId: 'flaskB', amountMol: 0.001, substanceId: 'copper' })).toBeNull();
    state.disconnectGasFlow();
    const open = useLabStore.getState();
    expect(open.vessels.flaskB.sealed).toBe(false);
    expect(open.connections).toEqual([]);
    expect(open.takingOut).not.toContain('tube');
    expect(open.takingOut).not.toContain('stand');
    expect(open.apparatus.stand.stowed).toBe(true);
    expect(open.apparatus.tube).toMatchObject({ stowed: true, fromVesselId: null, toVesselId: null });
    expect(open.startOperation('drop', 'flaskB')).not.toBeNull();
    open.resetLab();
  });

  it('自由气路带托架，拖动限制跨度，断开后才允许将容器移至台面两端', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    lab().connectGasFlow();
    expect(lab().takingOut).toContain('stand');
    expect(lab().apparatus.stand).toMatchObject({ stowed: false, snappedTo: 'hose-support' });
    lab().snapApparatus('beakerA', [-3.1, 0.04, 1.2]);
    lab().snapApparatus('flaskB', [3.1, 0.04, 0.3]);
    const { beakerA, flaskB, stand } = lab().apparatus;
    expect(Math.hypot(beakerA.position[0] - flaskB.position[0], beakerA.position[2] - flaskB.position[2])).toBeCloseTo(2.25);
    expect(stand.position[0]).toBeCloseTo((beakerA.position[0] + flaskB.position[0]) / 2);
    lab().disconnectGasFlow();
    expect(lab().apparatus.stand.stowed).toBe(true);
    lab().snapApparatus('beakerA', [-3.1, 0.04, 1.2]);
    lab().connectGasFlow();
    expect(lab().connections).toHaveLength(0);
    expect(lab().apparatus.stand.stowed).toBe(true);
    lab().resetLab();
  });

  it('托架底座不压住容器，也不会移入后方收纳区', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    lab().connectGasFlow();
    const [x, , z] = lab().apparatus.flaskB.position;
    for (let i = 0; i < 36; i++) {
      const angle = i * Math.PI / 18;
      lab().snapApparatus('beakerA', [x + 0.6 * Math.cos(angle), 0.04, z + 0.6 * Math.sin(angle)]);
      const { beakerA, flaskB, stand } = lab().apparatus;
      const c = Math.cos(stand.rotation[1]), s = Math.sin(stand.rotation[1]);
      for (const item of [beakerA, flaskB]) {
        const dx = item.position[0] - stand.position[0], dz = item.position[2] - stand.position[2];
        const u = Math.abs(dx * c - dz * s - 0.13) - 0.252;
        const v = Math.abs(dx * s + dz * c + FREE_RIG.arm - 0.07) - 0.228;
        expect(Math.hypot(Math.max(u, 0), Math.max(v, 0))).toBeGreaterThan(item === beakerA ? 0.36 : 0.31);
      }
    }
    lab().disconnectGasFlow();
    lab().snapApparatus('beakerA', [0, 0.04, -0.7]);
    lab().snapApparatus('flaskB', [1, 0.04, -0.7]);
    expect(connectionIssue(lab())).toContain('托架');
    lab().connectGasFlow();
    expect(lab().apparatus.stand.stowed).toBe(true);
    lab().resetLab();
  });

  it('铜粉烧杯不能直接接软管，单端进气不会把敞口烧杯设成气源', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    lab().completeOperation(lab().startFreeAddition({ amountMol: 0.006, substanceId: 'copper' })!);
    lab().connectGasFlow();
    expect(lab().connections).toHaveLength(0);
    expect(lab().apparatus.tube.stowed).toBe(true);
    expect(lab().vessels.beakerA.contents[0].amountMol).toBe(0.006);
    const id = lab().startFreeAddition({ substanceId: 'carbon-dioxide', amountMol: 0.001 })!;
    lab().completeOperation(id);
    expect(lab().apparatus.tube.stowed).toBe(true);
    lab().snapApparatus('tube', [0, 1, 0], 'beakerA');
    expect(lab().apparatus.tube.fromVesselId).toBeNull();
    lab().resetLab();
  });

  it('从加热切换到接收气体时熄灯撤架，保留原液和容器在台面的横向位置', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    lab().completeOperation(lab().startOperation('pour')!);
    lab().completeOperation(lab().startOperation('heat')!);
    const [x, , z] = lab().apparatus.beakerA.position;
    lab().connectGasFlow();
    expect(lab().apparatus.lamp).toMatchObject({ stowed: true, snappedTo: null });
    expect(lab().apparatus.tripod.stowed).toBe(true);
    expect(lab().apparatus.beakerA.position).toEqual([x, 0.04, z]);
    expect(lab().vessels.beakerA.solutionVolumeMl).toBe(30);
    expect(lab().startOperation('heat', 'beakerA')).toBeNull();
    lab().resetLab();
  });

  it('切换实验场景时将器材从收纳区分配并重置实验原料', () => {
    useLabStore.getState().selectReactionScenario('thermal-gas-cascade');
    const hotSetup = useLabStore.getState();
    expect(Object.keys(hotSetup.apparatus)).toEqual(expect.arrayContaining(['lamp', 'stand', 'tube', 'beakerA', 'flaskB']));
    expect(hotSetup.apparatus.beakerA.kind).toBe('test-tube');
    expect(hotSetup.apparatus.beakerA.label).toBe('试管 A');
    expect(hotSetup.apparatus.beakerA.rotation[2]).toBeCloseTo(-Math.PI / 2 - Math.PI / 30);
    const pathStart = gasTubePath(hotSetup.apparatus.tube, hotSetup.apparatus).getPoint(0);
    expect(pathStart.x).toBeGreaterThan(hotSetup.apparatus.beakerA.position[0]);
    expect(pathStart.y).toBeLessThan(hotSetup.apparatus.beakerA.position[1]);
    expect(hotSetup.apparatus.tripod.stowed).toBe(true);
    expect(hotSetup.vessels.beakerA.sealed).toBe(true);
    expect(hotSetup.connections[0]?.kind).toBe('gas-flow');
    expect(hotSetup.vessels.beakerA.contents.some((item) => item.substanceId === 'sodium-bicarbonate')).toBe(true);

    useLabStore.getState().selectReactionScenario('copper-dilute-hydrochloric');
    const acidSetup = useLabStore.getState();
    expect(acidSetup.apparatus.lamp.stowed).toBe(true);
    expect(acidSetup.apparatus.tube.stowed).toBe(true);
    expect(acidSetup.vessels.beakerA.contents.map((item) => item.substanceId)).toContain('copper');
    expect(Object.keys(acidSetup.vessels)).toEqual(['beakerA']);
    expect(acidSetup.connections).toHaveLength(0);
    useLabStore.getState().selectReactionScenario(null);
    expect(useLabStore.getState().apparatus.lamp).toBeDefined();
    expect(useLabStore.getState().vessels.beakerA.contents).toHaveLength(0);
  });

  it('加热完成后更新温度并保持酒精灯点燃状态', () => {
    useLabStore.getState().resetLab();
    const runId = useLabStore.getState().startOperation('heat', 'beakerA');
    useLabStore.getState().completeOperation(runId!);
    expect(useLabStore.getState().vessels.beakerA.temperatureK).toBe(328.15);
    expect(useLabStore.getState().apparatus.lamp.snappedTo).toBe('lit');
  });
});

describe('化学引擎第二步接口', () => {
  it('保留溶剂体积和浓度层级，可计算 mol/L', () => {
    const vessel: VesselState = {
      id: 'test', label: '测试容器', contents: [], solventVolumeMl: 500, solutionVolumeMl: 500,
      temperatureK: 298.15, pressurePa: 101325, sealed: false, pH: null, stirring: false, heating: false,
    };
    expect(molarity({ substanceId: 'hydrochloric-acid', amountMol: 1, phase: 'aqueous', concentrationTier: 'dilute' }, vessel)).toBe(2);
  });

  it('空容器加热先记录为物理过程', () => {
    const vessel: VesselState = {
      id: 'beakerA', label: '烧杯 A', contents: [], solventVolumeMl: 20, solutionVolumeMl: 20,
      temperatureK: 420, pressurePa: 101325, sealed: false, pH: null, stirring: false, heating: true,
    };
    const decision = evaluateReaction({
      vessels: [vessel], apparatus: [], connections: [],
      operation: { kind: 'heat', targetVesselIds: ['beakerA'] },
      conditions: { temperatureK: 420, light: 'ambient', powered: false, stirred: false, catalystIds: [] },
    });
    expect(decision.status).toBe('physical-change');
    if (decision.status === 'physical-change') {
      expect(decision.updatedVessels[0]?.id).toBe('beakerA');
      expect(decision.explanation).toContain('物理过程');
    }
  });
});

describe('第四步反应场景联调', () => {
  it('四个优先场景都能由 Zustand 推进到反应时间轴', () => {
    const scenarioChecks = [
      { id: 'copper-concentrated-nitric' as const, expected: 'copper-concentrated-nitric-acid', event: 'gas-bubbles' },
      { id: 'carbon-dioxide-limewater' as const, expected: 'carbon-dioxide-limewater-precipitate', event: 'precipitate' },
      { id: 'thermal-gas-cascade' as const, expected: 'sodium-bicarbonate-thermal-decomposition', event: 'gas-flow' },
      { id: 'acid-base-indicator' as const, expected: 'acid-base-hydrochloric-acid-sodium-hydroxide', event: 'liquid-color' },
    ] as const;
    vi.useFakeTimers();
    try {
      for (const check of scenarioChecks) {
        useLabStore.getState().selectReactionScenario(check.id);
        if (check.id === 'acid-base-indicator') {
          const indicator = startAndFinishStep();
          expect(indicator?.status).toBe('physical-change');
          expect(indicator?.status === 'physical-change' && indicator.timeline?.events[0]?.kind).toBe('liquid-color');
          expect(useLabStore.getState().runReactionScenarioStep()).toBeNull();
          vi.advanceTimersByTime(1600);
        }
        const decision = startAndFinishStep();
        expect(decision?.status, check.id).toBe('reaction');
        if (decision?.status !== 'reaction') continue;
        expect(decision.reactions.some((reaction) => reaction.id === check.expected), check.id).toBe(true);
        expect(decision.timeline.events.some((event) => event.kind === check.event), check.id).toBe(true);
        if (check.id === 'thermal-gas-cascade') {
          const flow = decision.timeline.events.find((event) => event.kind === 'gas-flow');
          const deposit = decision.timeline.events.find((event) => event.kind === 'precipitate' && event.vesselId === 'flaskB');
          expect(deposit!.startMs).toBeGreaterThan(flow!.startMs);
        }
      }
    } finally {
      vi.useRealTimers();
    }
    expect(reactionScenarioCatalog).toHaveLength(12);
  });

  it('石灰水场景第二步会消费第一步沉淀并生成溶解事件', () => {
    vi.useFakeTimers();
    try {
      useLabStore.getState().selectReactionScenario('carbon-dioxide-limewater');
      const first = startAndFinishStep();
      expect(first?.status).toBe('reaction');
      expect(useLabStore.getState().runReactionScenarioStep()).toBeNull();
      vi.advanceTimersByTime(reactionEndTime(first, useLabStore.getState().reactionStartedAt) - Date.now());
      const second = startAndFinishStep();
      expect(second?.status).toBe('reaction');
      if (second?.status !== 'reaction') return;
      expect(second.reactions.some((reaction) => reaction.id === 'excess-carbon-dioxide-dissolves-precipitate')).toBe(true);
      expect(second.timeline.events.some((event) => event.kind === 'precipitate' && event.mode === 'dissolve')).toBe(true);
      expect(useLabStore.getState().vessels.beakerA.contents.some((item) => item.substanceId === 'calcium-bicarbonate')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('器材动作未完成不提交结果，切换后忽略旧动作回调', () => {
    useLabStore.getState().selectReactionScenario('copper-dilute-hydrochloric');
    const id = useLabStore.getState().runReactionScenarioStep();
    expect(id).not.toBeNull();
    expect(useLabStore.getState().reactionDecision).toBeNull();
    expect(useLabStore.getState().reactionStepIndex).toBe(0);
    expect(useLabStore.getState().runReactionScenarioStep()).toBeNull();
    useLabStore.getState().selectReactionScenario('thermal-gas-cascade');
    const nextId = useLabStore.getState().runReactionScenarioStep();
    useLabStore.getState().completeOperation(id!);
    expect(useLabStore.getState().activeOperation?.id).toBe(nextId);
    expect(useLabStore.getState().reactionDecision).toBeNull();
    useLabStore.getState().resetLab();
  });
});

function startAndFinishStep() {
  const id = useLabStore.getState().runReactionScenarioStep();
  expect(id).not.toBeNull();
  useLabStore.getState().completeOperation(id!);
  return useLabStore.getState().reactionDecision;
}
