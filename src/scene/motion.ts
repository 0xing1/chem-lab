import { operationAction, type OperationRun, type ApparatusInstance } from '../app/store/labStore';
import { GAS_TRANSIT_MS } from '../chemistry/engine/types';
import { smoothProgress } from '../vfx/phenomena/phenomenonProgress';
import { vesselProfile } from './vesselVisuals';

export type Point = [number, number, number];
export const GAS_TRANSIT = GAS_TRANSIT_MS / 1000;
export const GAS_FEED_START = 0.34;
export const DROP_INTERVAL = 0.42;
export const DROP_RELEASE = 2.18;
export const POUR_START = 1.5;
export const POUR_END = 2.86;
export const POUR_TRAVEL = 0.39;
export const GRAIN_RELEASE = 1.96;
export const GRAIN_TRAVEL = 0.44;
export const GRAVITY = 13.8;
export const fluidHeight = (ml: number, limit: number) => Math.min(limit, Math.max(0, ml * 0.009));

// The falling and resting grains share one set of independent, stable samples.
export const powderSamples = Array.from({ length: 68 }, (_, index) => {
  const sample = (salt: number) => {
    const value = Math.sin((index + 1) * 21.941 + salt) * 41239.19;
    return value - Math.floor(value);
  };
  const angle = sample(3) * Math.PI * 2;
  const distance = Math.sqrt(sample(7));
  return { x: Math.sin(angle) * distance, z: Math.cos(angle) * distance, angle, distance,
    delay: 0.54 * sample(15), scale: 0.008 + 0.011 * sample(31) };
});

export function makeMotion(run: OperationRun, item: ApparatusInstance, volume: number) {
  const action = operationAction(run);
  const profile = vesselProfile(item.kind);
  const [x, y, z] = item.position;
  const dose = run.scenario?.step.operation.volumeMl ?? run.volumeMl ?? (action === 'pour' ? 30 : action === 'drop' ? 1 : 0);
  const fill = fluidHeight(volume, profile.maxFill);
  const bottom = y + profile.bottom;
  const mouth = y + profile.mouth;
  const tip = mouth + 0.135;
  const drops = [0, 1, 2].map((index) => {
    const release = DROP_RELEASE + index * DROP_INTERVAL;
    const level = bottom + fluidHeight(volume + dose * index / 3, profile.maxFill);
    const travel = Math.sqrt(2 * (tip - 0.045 - level) / GRAVITY);
    return { release, travel, level, impact: release + travel };
  });
  const contact = action === 'drop' ? drops[0].impact : action === 'pour' ? POUR_START + POUR_TRAVEL
    : action === 'scoop-solid' ? GRAIN_RELEASE + GRAIN_TRAVEL : action === 'gas-feed' ? GAS_FEED_START + GAS_TRANSIT
      : action === 'heat' ? 1.82 : 0;
  const duration = action === 'drop' ? 4.68 : action === 'pour' ? 4.13 : action === 'scoop-solid' ? 3.84
    : action === 'stir' ? 4.62 : action === 'gas-feed' ? 2.9 : action === 'heat' ? (run.scenario?.id === 'thermal-gas-cascade' ? 6.62 : 3.55) : 1.5;
  return {
    run, action, x, y, z, bottom, fill, mouth, tip, profile, contact, duration, drops, volume, dose,
    // The drop and shader use the same point, in units local to the vessel.
    impactX: item.kind === 'flask' ? 0 : -0.045, impactZ: item.kind === 'flask' ? 0 : 0.025,
    time: 0, received: 0, ripple: 0, spin: 0, surface: bottom + fill,
    withdraw: 0, stand: 0, vesselLift: 0, lamp: 0, fire: 0, tilt: 0, stirAngle: 0,
  };
}
export type Motion = ReturnType<typeof makeMotion>;

export function motionTimeAfterFrame(motion: Motion, delta: number) {
  return Math.min(motion.duration, motion.time + Math.max(0, delta));
}

export function advanceTransfer(m: Motion) {
  const t = m.time;
  m.received = 0;
  m.ripple = 0;
  if (m.action === 'drop') {
    for (const { impact } of m.drops) {
      const since = t - impact;
      m.received += smoothProgress(since, 0, 0.19) / m.drops.length;
      if (since >= 0) m.ripple = Math.max(m.ripple, Math.exp(-since * 4.8));
    }
  } else if (m.action === 'pour') {
    m.received = smoothProgress(t - POUR_TRAVEL, POUR_START, POUR_END);
    m.ripple = smoothProgress(t, m.contact, m.contact + 0.15) * (1 - smoothProgress(t, POUR_END + POUR_TRAVEL, m.duration));
  } else if (m.action === 'scoop-solid') {
    m.received = smoothProgress(t - GRAIN_TRAVEL, GRAIN_RELEASE, GRAIN_RELEASE + 0.54);
    m.ripple = Math.sin(Math.PI * m.received) * 0.5;
  }
  m.surface = m.bottom + fluidHeight(m.volume + m.received * m.dose, m.profile.maxFill);
}

export function stirringPose(m: Motion) {
  const neck = m.profile.taper > 0;
  const radius = (neck ? 0.055 : m.profile.radius * 0.49) * m.spin;
  const angle = m.stirAngle;
  const depth = Math.max(0.047, Math.min(m.fill * 0.29, 0.13));
  return {
    x: m.x + Math.cos(angle) * radius,
    y: m.bottom + depth + 0.009 * Math.sin(angle * 2) * m.spin,
    z: m.z + Math.sin(angle) * radius,
    angle, lean: neck ? 0.062 : 0.24,
  };
}
