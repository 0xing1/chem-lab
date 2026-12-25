import { beforeEach, describe, expect, it } from 'vitest';
import { useLabStore } from '../../src/app/store/labStore';
import { arrangeHeat, GAUZE_HEIGHT, TABLE_Y, WICK_X } from '../../src/app/store/heatingRig';
import { advanceTransfer, GAS_FEED_START, GAS_TRANSIT, GRAVITY, makeMotion, POUR_END, POUR_TRAVEL, stirringPose } from '../../src/scene/motion';
import { sedimentMotion } from '../../src/vfx/phenomena/phenomenonProgress';
import { motionTimeAfterFrame } from '../../src/scene/motion';

const lab = useLabStore.getState;

beforeEach(() => lab().resetLab());

function activeMotion() {
  const run = lab().activeOperation!;
  return makeMotion(run, lab().apparatus[run.targetVesselId], lab().vessels[run.targetVesselId].solutionVolumeMl);
}

describe('器材运动与物料交接', () => {
  it('慢帧不丢失已经过去的操作时间，最终投料量仍准确', () => {
    lab().startOperation('pour', 'beakerA');
    const motion = activeMotion();
    for (let frame = 0; frame < 10; frame++) {
      motion.time = motionTimeAfterFrame(motion, 0.42);
      advanceTransfer(motion);
    }
    expect(motion.time).toBeCloseTo(4.13);
    expect(motion.received).toBe(1);
    expect(motion.surface - motion.bottom).toBeCloseTo(0.27);
  });

  it('三次滴落实时抬升液面，工具归位前不写入最终读数', () => {
    lab().selectReactionScenario('copper-concentrated-nitric');
    const id = lab().runReactionScenarioStep()!;
    const m = activeMotion();
    expect(m.run.prediction?.status).toBe('reaction');
    for (const [index, drop] of m.drops.entries()) {
      m.time = drop.impact - 0.001;
      advanceTransfer(m);
      expect(m.surface).toBeCloseTo(drop.level);
      expect(m.tip - 0.045 - GRAVITY * drop.travel ** 2 / 2).toBeCloseTo(drop.level);
      m.time = drop.impact + 0.20;
      advanceTransfer(m);
      expect(m.received).toBeCloseTo((index + 1) / 3);
      expect(lab().vessels.beakerA.solutionVolumeMl).toBe(0);
      expect(lab().reactionDecision).toBeNull();
    }
    const played = Math.round((m.duration - m.contact) * 1000);
    lab().completeOperation(id, played);
    expect(lab().vessels.beakerA.solutionVolumeMl).toBe(2);
    expect(lab().reactionDecision).toBe(m.run.prediction);
    expect(Date.now() - lab().reactionStartedAt!).toBeGreaterThanOrEqual(played);
    lab().completeOperation(id);
    expect(lab().reactionRunLog).toHaveLength(1);
  });

  it('液流前端到达后液量单调增加，尾端到达时恰好完成', () => {
    lab().startOperation('pour', 'flaskB');
    const m = activeMotion();
    for (let t = 0; t <= m.duration; t += 0.013) {
      const previous = m.received;
      m.time = t;
      advanceTransfer(m);
      expect(m.received).toBeGreaterThanOrEqual(previous);
      if (t < m.contact) expect(m.received).toBe(0);
      if (t > POUR_END + POUR_TRAVEL) expect(m.received).toBe(1);
    }
    expect(m.surface - m.bottom).toBeCloseTo(0.27);
  });

  it.each(['beakerA', 'flaskB'])('玻璃棒下端在 %s 液内，上端通过器口且不横扫杯壁', (id) => {
    lab().startOperation('stir', id);
    const run = lab().activeOperation!;
    const m = makeMotion(run, lab().apparatus[id], 35);
    m.spin = 1;
    for (let i = 0; i < 90; i++) {
      m.stirAngle = i * 0.21;
      const pose = stirringPose(m);
      const r = Math.hypot(pose.x - m.x, pose.z - m.z);
      expect(r).toBeLessThan(m.profile.radius);
      expect(pose.y).toBeGreaterThan(m.bottom);
      expect(pose.y).toBeLessThan(m.surface);
      const atMouth = r - Math.tan(pose.lean) * (m.mouth - pose.y);
      expect(Math.abs(atMouth)).toBeLessThan(id === 'flaskB' ? 0.08 : 0.3);
    }
  });

  it('灯芯、网面和受热容器共轴，切换受热容器时旧容器回到台面', () => {
    const setup = arrangeHeat(lab().apparatus, 'beakerA');
    expect(setup.lamp.position[0] + WICK_X).toBeCloseTo(setup.beakerA.position[0]);
    expect(setup.lamp.position[2]).toBeCloseTo(setup.beakerA.position[2]);
    expect(setup.beakerA.position[1] - setup.tripod.position[1]).toBeCloseTo(GAUZE_HEIGHT);
    const second = arrangeHeat(setup, 'flaskB');
    expect(second.beakerA.position[1]).toBe(TABLE_Y);
    expect(second.tripod.snappedTo).toBe('flaskB');
  });

  it('切换实验取消旧投料，不遗留预测成分、时间轴和灯火', () => {
    lab().selectReactionScenario('copper-concentrated-nitric');
    const id = lab().runReactionScenarioStep()!;
    lab().resetLab();
    lab().completeOperation(id, 500);
    expect(lab().reactionDecision).toBeNull();
    expect(lab().vessels.beakerA.contents).toHaveLength(0);
    expect(lab().apparatus.lamp.snappedTo).toBeNull();
  });
});

describe('气体传输、沉降与消融', () => {
  it('自由气体投放与分步实验共用通气延迟', () => {
    lab().startFreeAddition({ substanceId: 'carbon-dioxide', amountMol: 1 });
    const free = activeMotion();
    expect(free.action).toBe('gas-feed');
    expect(free.contact).toBeCloseTo(GAS_FEED_START + GAS_TRANSIT);
    lab().selectReactionScenario('carbon-dioxide-limewater');
    lab().runReactionScenarioStep();
    expect(activeMotion().contact).toBe(free.contact);
  });

  it('先出气，输气到达后接收瓶才变浑浊，干式分解不显示液相沉淀', () => {
    lab().selectReactionScenario('thermal-gas-cascade');
    lab().runReactionScenarioStep();
    const decision = activeMotion().run.prediction;
    expect(decision?.status).toBe('reaction');
    if (decision?.status !== 'reaction') return;
    const { events } = decision.timeline;
    const gas = events.find((event) => event.kind === 'gas-flow')!;
    const deposits = events.filter((event) => event.kind === 'precipitate');
    expect(deposits).toHaveLength(1);
    expect(deposits[0].vesselId).toBe('flaskB');
    expect(deposits[0].startMs).toBeGreaterThanOrEqual(gas.startMs + GAS_TRANSIT * 1000);
  });

  it('沉淀从悬浮转入沉降，连续投气时保留旧沉积，部分溶解仍可见', () => {
    const form = { startMs: 80, durationMs: 2000 };
    const dissolve = { startMs: 200, durationMs: 1500 };
    expect(sedimentMotion(form, undefined, 20).amount).toBe(0);
    const mid = sedimentMotion(form, undefined, 730);
    const end = sedimentMotion(form, undefined, 2200);
    expect(mid.haze).toBeGreaterThan(end.haze);
    expect(end.settle).toBe(1);
    expect(sedimentMotion(undefined, dissolve, -400).amount).toBe(1);
    expect(sedimentMotion(undefined, dissolve, 1800).amount).toBe(0);
    expect(sedimentMotion(undefined, { ...dissolve, remainingFraction: 0.42 }, 1800).amount).toBeCloseTo(0.42);
  });
});
