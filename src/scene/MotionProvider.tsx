import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import type { Group } from 'three';
import { HOT_TUBE } from '../app/store/heatingRig';
import { storagePositions, useLabStore, type ApparatusInstance } from '../app/store/labStore';
import { smoothProgress } from '../vfx/phenomena/phenomenonProgress';
import { advanceTransfer, makeMotion, motionTimeAfterFrame, type Motion } from './motion';

const MotionContext = createContext<Motion | null>(null);
// The v4 shelf embeds the studio pipette at 52% inside the 94% station.
export const STORED_DROPPER_SCALE = 0.52 * 0.94;
export const useMotion = () => useContext(MotionContext);

export function useReactionPlayback() {
  const motion = useMotion();
  const decision = useLabStore((state) => state.reactionDecision);
  const started = useLabStore((state) => state.reactionStartedAt);
  const preview = motion?.run.prediction;
  const current = preview ?? decision;
  const events = current && 'timeline' in current ? current.timeline?.events : undefined;
  return {
    events,
    elapsed: () => preview && motion ? (motion.time - motion.contact) * 1000 : started === null ? -1 : Date.now() - started,
  };
}

function choreograph(m: Motion) {
  const seq = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
  seq.to(m, { time: m.duration, duration: m.duration, ease: 'none' }, 0);
  if (m.action === 'heat' || m.action === 'ignite') {
    const assembled = !!m.run.scenario || m.action === 'ignite';
    if (!assembled) {
      seq.to(m, { vesselLift: 1, duration: 0.65 }, 0.12)
        .to(m, { stand: 1, duration: 0.94 }, 0.44)
        .to(m, { lamp: 1, duration: 0.68 }, 1.16)
        .to(m, { vesselLift: 0, duration: 0.42 }, 1.43);
    }
    seq.to(m, { fire: 1, duration: 0.4, ease: 'power2.out' }, assembled ? 0.45 : 1.84);
    if (m.run.scenario?.id === 'thermal-gas-cascade') {
      // Flow and the last bubbles finish before the outlet leaves the liquid.
      seq.to(m, { withdraw: 1, duration: 0.82 }, 5.1)
        .to(m, { fire: 0, duration: 0.32 }, 6.11);
    }
  } else if (m.action === 'stir') {
    seq.to(m, { spin: 1, duration: 0.58 }, 1.12)
      .to(m, { stirAngle: Math.PI * 5.6, duration: 2.46, ease: 'sine.inOut' }, 1.15)
      .to(m, { spin: 0, duration: 0.47 }, 3.12);
  } else if (m.action === 'pour') {
    seq.to(m, { tilt: 1.57, duration: 0.65 }, 0.94)
      .to(m, { tilt: 1.78, duration: 1.28, ease: 'power1.in' }, 1.59)
      .to(m, { tilt: 0, duration: 0.59 }, 2.9);
  } else if (m.action === 'scoop-solid') {
    seq.to(m, { tilt: 1.18, duration: 0.51 }, 1.72)
      .to(m, { tilt: 1.27, duration: 0.105, repeat: 3, yoyo: true }, 2.23)
      .to(m, { tilt: 0, duration: 0.38 }, 2.7);
  }
  return seq;
}

// The parent transform carries the whole assembly, including liquid and effects.
// Its identity at arrival leaves the tool's local animation and drag plane unchanged.
export function Pickup({ id, slot, target, children }: {
  id: string; slot: keyof typeof storagePositions; target: ApparatusInstance['position']; children: ReactNode;
}) {
  const moving = useLabStore((state) => state.takingOut.includes(id));
  // A restart can replace the destination while this same id is still in transit.
  const batch = useLabStore((state) => state.apparatus[id]?.position ?? state.activeOperation?.id);
  const group = useRef<Group>(null);
  const elapsed = useRef(0);
  useLayoutEffect(() => {
    elapsed.current = 0;
    if (group.current && !moving) {
      group.current.visible = true;
      group.current.position.set(0, 0, 0);
      group.current.rotation.set(0, 0, 0);
      group.current.scale.setScalar(1);
    }
  }, [moving, batch]);
  useFrame((_, dt) => {
    const node = group.current;
    if (!node || !moving) return;
    // Wait for every part, including the stopper on a heated tube. Procedural tubing has no pending GLB.
    if (node.getObjectByName('pending-model')) {
      node.visible = false;
      return;
    }
    node.visible = true;
    // Bound a cold shader frame without making slow devices wait for ten frames per tool.
    elapsed.current += Math.min(dt, 0.32);
    const delay = slot === 'tube' ? 0.32 : slot === 'spoon' || slot === 'dropper' || slot === 'jar' ? 0.14 : 0;
    const t = smoothProgress(elapsed.current, delay, delay + 0.92);
    const [x, y, z] = storagePositions[slot];
    const initialScale = slot === 'dropper' ? STORED_DROPPER_SCALE : 0.38;
    const scale = initialScale + (1 - initialScale) * t;
    // Slide glassware past the shelf edge before lifting it out.
    const lowerShelf = slot === 'beaker' || slot === 'test-tube';
    const lift = lowerShelf ? smoothProgress(t, 0.23, 1) : t;
    const arc = Math.sin(Math.PI * lift);
    node.scale.setScalar(scale);
    node.position.set((x - initialScale * target[0]) * (1 - t), (y - initialScale * target[1]) * (1 - t) + arc * (lowerShelf ? 0.50 : 0.74),
      (z - initialScale * target[2]) * (1 - t));
    if (slot === 'test-tube') {
      const angle = (1 - lift) * (Math.PI / 2 + HOT_TUBE.tilt);
      node.rotation.z = angle;
      node.position.x += scale * (target[0] * (1 - Math.cos(angle)) + target[1] * Math.sin(angle));
      node.position.y += scale * (target[1] * (1 - Math.cos(angle)) - target[0] * Math.sin(angle));
    }
    if (t < 1) return;
    node.position.set(0, 0, 0);
    useLabStore.setState((state) => (state.apparatus[id]?.position ?? state.activeOperation?.id) === batch
      ? { takingOut: state.takingOut.filter((key) => key !== id) } : state);
  }, -2);
  return <group ref={group}>{children}</group>;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const run = useLabStore((state) => state.takingOut.length ? null : state.activeOperation);
  const seq = useRef<gsap.core.Timeline | null>(null);
  const motion = useMemo(() => {
    if (!run) return null;
    const { apparatus, vessels } = useLabStore.getState();
    return makeMotion(run, apparatus[run.targetVesselId], vessels[run.targetVesselId].solutionVolumeMl);
  }, [run]);
  useLayoutEffect(() => {
    if (!motion) return;
    const timeline = choreograph(motion);
    seq.current = timeline;
    return () => { timeline.kill(); seq.current = null; };
  }, [motion]);
  // Keep operations and their contact events on elapsed time, including on slow renderers.
  useFrame((_, dt) => {
    if (!motion || !seq.current) return;
    const next = motionTimeAfterFrame(motion, dt);
    seq.current.time(next);
    advanceTransfer(motion);
    if (next >= motion.duration - 0.00001) {
      seq.current = null;
      useLabStore.getState().completeOperation(motion.run.id, Math.round((motion.duration - motion.contact) * 1000));
    }
  }, -3);
  return <MotionContext.Provider value={motion}>{children}</MotionContext.Provider>;
}
