import { beforeEach, describe, expect, it } from 'vitest';
import { useLabStore } from '../../src/app/store/labStore';
import { guides, comparisonFor } from '../../src/app/store/experimentGuide';
import { reactionScenarioCatalog } from '../../src/app/store/reactionScenarios';
import { substanceById } from '../../src/chemistry/substances/catalog';
import { estimatePh, type WorkingMixture } from '../../src/chemistry/engine/mixture';

const state = useLabStore.getState;
const amount = (name: string, vessel = 'beakerA') => state().vessels[vessel].contents.find((item) => item.substanceId === name)?.amountMol ?? 0;
function perform(choice?: number | 'compare') {
  const id = state().runReactionScenarioStep(choice);
  expect(id).not.toBeNull();
  state().completeOperation(id!, 20000);
  return state().reactionDecision!;
}

beforeEach(() => state().resetLab());

describe('项目实验数据与操作分支', () => {
  for (const experiment of reactionScenarioCatalog) {
    it(experiment.label + ' 的用量、说明、分步操作与回退', () => {
      state().selectReactionScenario(experiment.id);
      expect(guides[experiment.id].principle.length).toBeGreaterThan(20);
      const initial = state().vessels;
      const original = structuredClone(initial);
      for (const [index, step] of experiment.steps.entries()) {
        if (step.operation.substanceId) {
          expect(substanceById.has(step.operation.substanceId)).toBe(true);
          expect(step.operation.amountMol).toBeGreaterThan(0);
        }
        expect(state().reactionStepIndex).toBe(index);
        const result = perform();
        expect(result.status).not.toBe('unknown');
        if (result.status === 'reaction') {
          for (const row of result.reactions) {
            expect(row.limitingReactants.length).toBeGreaterThan(0);
            expect(row.products.every((product) => product.amountMol > 0 && substanceById.has(product.substanceId))).toBe(true);
          }
        }
        expect(state().reactionRunLog[index].deviation).toBeUndefined();
        expect(state().reactionRunLog[index].operation).toEqual(step.operation);
      }
      expect(state().runReactionScenarioStep()).toBeNull();
      expect(initial).toEqual(original);
      for (let n = 0; n < experiment.steps.length; n++) state().undoReactionStep();
      expect(state().vessels).toEqual(original);
      expect(state().reactionRunLog).toHaveLength(0);
      expect(state().reactionDecision).toBeNull();
      expect(state().reactionStepIndex).toBe(0);
      if (comparisonFor(experiment, 0)) {
        expect(perform('compare').status).not.toBe('unknown');
        expect(state().reactionRunLog[0].deviation).toBeTruthy();
      }
    });
  }

  it('先中和后加酚酞，未出现粉红色，逐步撤回后可以按建议重试', () => {
    state().selectReactionScenario('acid-base-indicator');
    expect(perform(1).status).toBe('reaction');
    expect(state().reactionStepIndex).toBe(0);
    expect(state().reactionRunLog[0].deviation).toContain('跳过');
    expect(state().runReactionScenarioStep(1)).toBeNull();
    const next = perform();
    expect(next.status === 'physical-change' && next.timeline?.events[0]).toMatchObject({ kind: 'liquid-color', color: '#f0eef2' });
    expect(state().vessels.beakerA.pH).toBeCloseTo(7);
    state().undoReactionStep();
    expect(amount('phenolphthalein')).toBe(0);
    state().undoReactionStep();
    const first = perform();
    expect(first.status === 'physical-change' && first.timeline?.events[0]).toMatchObject({ color: '#ef7db6' });
    perform('compare');
    expect(amount('sodium-hydroxide')).toBeCloseTo(0.000175, 7);
    expect(state().vessels.beakerA.pH).toBeGreaterThan(10);
  });

  it('断开气路只影响接收瓶，撤回后恢复装置且输送量不重复记账', () => {
    state().selectReactionScenario('thermal-gas-cascade');
    const receiver = state().vessels.flaskB;
    const attempt = perform('compare');
    expect(attempt.status === 'reaction' && attempt.reactions.length).toBe(1);
    expect(state().connections).toHaveLength(0);
    expect(state().vessels.flaskB).toEqual(receiver);
    expect(amount('carbon-dioxide')).toBeCloseTo(0.001, 6);
    state().undoReactionStep();
    expect(state().connections[0].kind).toBe('gas-flow');
    expect(state().apparatus.tube.toVesselId).toBe('flaskB');
    perform();
    expect(amount('carbon-dioxide')).toBe(0);
    expect(amount('calcium-carbonate', 'flaskB')).toBeCloseTo(0.001, 6);
  });

  it.each([['blue-hydroxide','copper-hydroxide',0.002], ['rust-hydroxide','ferric-hydroxide',0.001]] as const)(
    '%s 形成沉淀后半量酸只溶解一半，调换顺序则碱被酸消耗', (id, solid, moles) => {
      state().selectReactionScenario(id);
      const first = perform();
      expect(first.status === 'reaction' && first.timeline.events.find((event) => event.kind === 'precipitate')).toMatchObject({
        mode: 'form', color: substanceById.get(solid)!.appearance.color,
      });
      expect(amount(solid)).toBeCloseTo(moles, 6);
      const partial = perform('compare');
      expect(amount(solid)).toBeCloseTo(moles / 2, 6);
      expect(partial.status === 'reaction' && partial.timeline.events.find((event) => event.kind === 'precipitate')).toMatchObject({ mode: 'dissolve', remainingFraction: 0.5 });
      state().selectReactionScenario(id);
      perform(1);
      perform();
      expect(amount(solid)).toBe(0);
    });

  it('催化剂随投料即时生效，未被错误地当作反应物消耗', () => {
    state().selectReactionScenario('peroxide-catalysis');
    expect(perform('compare').status).toBe('physical-change');
    state().undoReactionStep();
    perform();
    expect(amount('oxygen')).toBeCloseTo(0.006, 6);
    expect(amount('manganese-dioxide')).toBeCloseTo(0.0005, 6);
  });

  it('一次双倍通气也经历沉淀和溶解，形成事件先于溶解', () => {
    state().selectReactionScenario('carbon-dioxide-limewater');
    const result = perform('compare');
    expect(result.status).toBe('reaction');
    if (result.status !== 'reaction') return;
    const events = result.timeline.events.filter((event) => event.kind === 'precipitate');
    expect(events.map((event) => event.mode)).toEqual(['form', 'dissolve']);
    expect(events[1].startMs).toBeGreaterThanOrEqual(events[0].startMs + events[0].durationMs);
    expect(amount('calcium-carbonate')).toBe(0);
  });

  it('石蕊随酸、等量中和、碱过量呈红紫蓝', () => {
    state().selectReactionScenario('litmus-range');
    const colors = [perform(), perform(), perform()].map((result) => 'timeline' in result && result.timeline?.events.find((e) => e.kind === 'liquid-color')?.color);
    expect(colors).toEqual(['#d87595', '#ad7dd3', '#657ee1']);
  });

  it('强酸与强碱的稀溶液 pH 分别位于中性两侧', () => {
    const solution = (id: string): WorkingMixture => new Map([[id, { amountMol: 0.001, phase: 'aqueous' }]]);
    expect(estimatePh(solution('hydrochloric-acid'), 100)).toBeCloseTo(2);
    expect(estimatePh(solution('sodium-hydroxide'), 100)).toBeCloseTo(12);
  });
});
