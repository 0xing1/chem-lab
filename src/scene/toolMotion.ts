import { dropperPose } from './instrumentMotion';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { GAUZE_HEIGHT, SUPPORT_Y, TABLE_Y, WICK_X } from '../app/store/heatingRig';
import { storagePositions, type ApparatusInstance } from '../app/store/labStore';
import { smoothProgress as ease } from '../vfx/phenomena/phenomenonProgress';
import { stirringPose, type Motion, type Point } from './motion';
import { STORED_DROPPER_SCALE, useMotion } from './MotionProvider';

const mix = THREE.MathUtils.lerp;
export const powderJar: Point = [-2.79, TABLE_Y, 0.32];
export const guidedPowderJar: Point = [-1.37, TABLE_Y, 0.24];
export const stockFlask: Point = [-2.88, TABLE_Y, -0.51];
export const liquidJar = (guided: boolean): Point => guided ? [0.41, TABLE_Y, -0.21] : [-1.02, TABLE_Y, 0.53];

function positionDropper(group: THREE.Group, item: ApparatusInstance, m: Motion) {
  const t = m.time;
  const jar = liquidJar(!!m.run.scenario);
  const take = ease(t, 0.26, 0.73);
  const deliver = ease(t, 1.33, 1.94);
  const lower = ease(t, 0.69, 0.92) * (1 - ease(t, 1.12, 1.49));
  const travel = ease(t, 1.14, 1.59);
  const back = ease(t, 3.54, m.duration - 0.06);
  const home = storagePositions.dropper;
  const height = mix(item.position[1], jar[1] + 0.5, ease(t, 0.08, 0.43)) - 0.32 * lower;
  const tip = mix(height, m.tip + 0.20, travel) - 0.20 * ease(t, 1.62, 1.97) + 0.20 * ease(t, 3.28, 3.64);
  group.position.set(
    mix(mix(mix(item.position[0], jar[0], take), m.x + m.impactX, deliver), home[0], back),
    mix(tip, home[1], back) + 0.58 * Math.sin(Math.PI * back),
    mix(mix(mix(item.position[2], jar[2], take), m.z + m.impactZ, deliver), home[2], back),
  );
  group.scale.setScalar(mix(1, STORED_DROPPER_SCALE, back));
  group.rotation.z = item.rotation[2] * (1 - take) + 0.09 * Math.sin(deliver * Math.PI);
}

function positionRod(group: THREE.Group, item: ApparatusInstance, m: Motion) {
  const t = m.time;
  const lift = ease(t, 0.12, 0.69) * (1 - ease(t, 4.09, 4.61));
  const carry = ease(t, 0.42, 0.88) * (1 - ease(t, 3.96, 4.38));
  const immerse = ease(t, 0.84, 1.36) * (1 - ease(t, 3.53, 4.04));
  const pose = stirringPose(m);
  const height = mix(item.position[1], m.mouth + 0.084, lift);
  group.position.set(mix(item.position[0], pose.x, carry), mix(height, pose.y, immerse), mix(item.position[2], pose.z, carry));
  // The lower end follows the fluid. The shaft leans inward and crosses the neck near its axis.
  group.rotation.set(item.rotation[0] * (1 - lift) - Math.sin(pose.angle) * pose.lean * m.spin,
    item.rotation[1] * (1 - lift), item.rotation[2] * (1 - lift) + Math.cos(pose.angle) * pose.lean * m.spin);
}

function positionRig(group: THREE.Group, item: ApparatusInstance, m: Motion, previous?: string | null) {
  if (item.kind === 'lamp' && m.run.scenario?.id === 'thermal-gas-cascade') {
    const phase = ease(m.time, 0.53, m.contact);
    group.position.x = item.position[0] + 0.32 * Math.sin(Math.PI * phase) ** 2;
    return;
  }
  if (m.run.scenario || previous === m.run.targetVesselId) return;
  const [x, y, z] = item.position;
  if (item.id === m.run.targetVesselId) {
    group.position.y = mix(y, SUPPORT_Y, m.stand) + m.vesselLift * (GAUZE_HEIGHT + 0.14 - GAUZE_HEIGHT * m.stand);
  } else if (item.id === previous) {
    group.position.y = mix(y, TABLE_Y, ease(m.time, 1.26, 1.82)) + 0.12 * Math.sin(Math.PI * m.stand);
  } else if (item.kind === 'tripod') {
    group.position.set(mix(x, m.x, m.stand), TABLE_Y, mix(z, m.z, m.stand) - 0.42 * Math.sin(m.stand * Math.PI));
  } else if (item.kind === 'lamp') {
    const move = previous ? m.stand : m.lamp;
    group.position.set(mix(x, m.x - WICK_X, move), y, mix(z, m.z, move) + 0.16 * Math.sin(move * Math.PI));
  }
}

function moveCharge(parts: { bulb: THREE.Object3D; column: THREE.Object3D }, pressure: number, charge: number) {
  const pose = dropperPose(pressure, charge);
  parts.bulb.scale.set(pose.width, pose.length, pose.width);
  parts.bulb.position.y = pose.bulbY;
  parts.column.scale.y = pose.fill;
  parts.column.position.y = pose.columnY;
  parts.column.visible = charge > .005;
}

export function useToolMotion(ref: RefObject<THREE.Group | null>, item: ApparatusInstance, previous?: string | null) {
  const motion = useMotion();
  const parts = useRef<{ bulb: THREE.Object3D; column: THREE.Object3D } | null>(null);
  useLayoutEffect(() => {
    const obj = ref.current;
    if (!obj) return;
    obj.position.set(...item.position);
    obj.rotation.set(...item.rotation);
    obj.scale.setScalar(1);
    if (parts.current) moveCharge(parts.current, 0, 0);
  }, [ref, item, motion]);
  useFrame(() => {
    const obj = ref.current;
    if (!obj) return;
    if (item.kind === 'dropper' && !parts.current) {
      const bulb = obj.getObjectByName('SqueezeBulb');
      const column = obj.getObjectByName('PipetteCharge');
      if (bulb && column) {
        parts.current = { bulb, column };
        moveCharge(parts.current, 0, 0);
      }
    }
    if (!motion) return;
    if (motion.action === 'heat') positionRig(obj, item, motion, previous);
    if (motion.action === 'stir' && item.kind === 'glass-rod') positionRod(obj, item, motion);
    if (motion.action !== 'drop' || item.kind !== 'dropper') return;
    positionDropper(obj, item, motion);
    if (!parts.current) return;
    const t = motion.time;
    let squeeze = ease(t, 0.49, 0.74) * (1 - ease(t, 0.92, 1.18));
    let drawn = ease(t, 0.93, 1.21);
    for (const drop of motion.drops) {
      const since = t - drop.release;
      squeeze += ease(since, -0.17, 0) * (1 - ease(since, 0.015, 0.20));
      drawn -= ease(since, -0.16, 0.045) / motion.drops.length;
    }
    moveCharge(parts.current, squeeze, drawn);
  }, -2);
}
