import { arrangeHeat, HOT_TUBE, TABLE_Y } from './heatingRig';
import { comparisonFor } from './experimentGuide';
import { create } from 'zustand';
import type { ApparatusTopologyConnection, OperationKind } from '../../chemistry/engine/context';
import { evaluateReaction } from '../../chemistry/engine/evaluate';
import type { ChemistryDecision } from '../../chemistry/engine/types';
import type { ConcentrationTier, SubstanceAmount, VesselState } from '../../chemistry/substances/types';
import { substanceById } from '../../chemistry/substances/catalog';
import { reactionScenarioById, type ReactionScenario, type ReactionScenarioId, type ReactionScenarioStep } from './reactionScenarios';

export type ApparatusKind =
  | 'beaker'
  | 'test-tube'
  | 'flask'
  | 'lamp'
  | 'stand'
  | 'tube'
  | 'tripod'
  | 'thermometer'
  | 'dropper'
  | 'reagent-rack'
  | 'glass-rod';

export interface ApparatusInstance {
  id: string;
  kind: ApparatusKind;
  label: string;
  position: [number, number, number];
  rotation: [number, number, number];
  snappedTo: string | null;
  fromVesselId?: string | null;
  toVesselId?: string | null;
  stowed?: boolean;
}

export interface OperationRun {
  id: number;
  kind: OperationKind;
  targetVesselId: string;
  startedAt: number;
  substanceId?: string;
  amountMol?: number;
  concentrationTier?: ConcentrationTier;
  volumeMl?: number;
  solventId?: string;
  solventAmountMol?: number;
  prediction?: ChemistryDecision;
  scenario?: { id: ReactionScenarioId; index: number; step: ReactionScenarioStep; deviation?: string };
}

export interface OperationRecord {
  id: number;
  kind: OperationKind;
  vesselId: string;
  message: string;
  at: string;
}

export interface ReactionRunRecord {
  id: number;
  scenarioId: ReactionScenarioId;
  stepIndex: number;
  label: string;
  status: ChemistryDecision['status'];
  deviation?: string;
  operation: ReactionScenarioStep['operation'];
  result: string;
  at: string;
}

type StepSnapshot = Pick<LabStore, 'vessels' | 'apparatus' | 'connections' | 'reactionDecision' | 'reactionStartedAt' | 'reactionStepIndex' | 'selectedVesselId'>;

export interface LabStore {
  history: StepSnapshot[];
  vessels: Record<string, VesselState>;
  apparatus: Record<string, ApparatusInstance>;
  connections: ApparatusTopologyConnection[];
  selectedVesselId: string;
  selectedOperation: OperationKind;
  activeOperation: OperationRun | null;
  takingOut: string[];
  operationLog: OperationRecord[];
  reactionScenarioId: ReactionScenarioId | null;
  reactionStepIndex: number;
  reactionDecision: ChemistryDecision | null;
  reactionStartedAt: number | null;
  reactionRunLog: ReactionRunRecord[];
  setSelectedVessel: (id: string) => void;
  setSelectedOperation: (kind: OperationKind) => void;
  moveApparatus: (id: string, position: [number, number, number]) => void;
  snapApparatus: (id: string, position: [number, number, number], targetVesselId?: string) => void;
  connectGasFlow: () => void;
  disconnectGasFlow: () => void;
  startOperation: (kind: OperationKind, targetVesselId?: string) => number | null;
  startFreeAddition: (input: { substanceId: string; amountMol: number; concentrationTier?: ConcentrationTier; volumeMl?: number; solventId?: string; solventAmountMol?: number; targetVesselId?: string }) => number | null;
  completeOperation: (runId: number, playedMs?: number) => void;
  selectReactionScenario: (id: ReactionScenarioId | null) => void;
  runReactionScenarioStep: (choice?: number | 'compare') => number | null;
  undoReactionStep: () => void;
  clearReactionTimeline: () => void;
  resetLab: () => void;
}

const initialVessels = (): Record<string, VesselState> => ({
  beakerA: {
    id: 'beakerA', label: '烧杯 A', contents: [], solventVolumeMl: 0, solutionVolumeMl: 0,
    temperatureK: 298.15, pressurePa: 101325, sealed: false, pH: null, stirring: false, heating: false,
  },
  flaskB: {
    id: 'flaskB', label: '锥形瓶 B', contents: [], solventVolumeMl: 0, solutionVolumeMl: 0,
    temperatureK: 298.15, pressurePa: 101325, sealed: false, pH: null, stirring: false, heating: false,
  },
});

type Point = ApparatusInstance['position'];

// World coordinates after centering the v4 rack and scaling it by 0.94.
export const storagePositions: Record<ApparatusKind | 'spoon' | 'jar' | 'stock', Point> = {
  'test-tube': [-2.40, 0.12, -1.58], beaker: [-0.62, 0.15, -1.58],
  'reagent-rack': [1.10, 0.16, -1.58], jar: [0.86, 0.50, -1.78],
  dropper: [3.029, 0.419, -1.571], 'glass-rod': [3.18, 0.25, -1.57], spoon: [2.80, 0.23, -1.35],
  stand: [-3.06, 0.86, -1.56], tripod: [-2.52, 0.86, -1.56], lamp: [-2.06, 0.86, -1.56],
  tube: [-1.59, 0.86, -1.56], flask: [-1.10, 0.86, -1.56], stock: [-0.62, 0.86, -1.56],
  thermometer: [-0.17, 0.86, -1.56],
};

const stored = (id: string, kind: ApparatusKind, label: string, tilt = 0): ApparatusInstance => ({
  id, kind, label, position: [...storagePositions[kind]], rotation: [0, 0, tilt], snappedTo: null, stowed: true,
});
const storedTube = () => ({ ...stored('tube', 'tube', '导管'), fromVesselId: null, toVesselId: null });
const storedDropper = () => stored('dropper', 'dropper', '胶头滴管');

const initialApparatus = (): Record<string, ApparatusInstance> => {
  return {
    beakerA: stored('beakerA', 'beaker', '烧杯 A'), testTubeA: stored('testTubeA', 'test-tube', '试管'),
    flaskB: stored('flaskB', 'flask', '锥形瓶 B'), lamp: stored('lamp', 'lamp', '酒精灯'),
    stand: stored('stand', 'stand', '铁架台'), tube: storedTube(),
    tripod: stored('tripod', 'tripod', '三脚架与耐热网'), thermometer: stored('thermometer', 'thermometer', '温度计'),
    dropper: storedDropper(), reagentRack: stored('reagentRack', 'reagent-rack', '试剂瓶架'),
    glassRod: stored('glassRod', 'glass-rod', '玻璃棒', -Math.PI / 2),
  };
};

export function operationAction(run: OperationRun) {
  if (run.scenario) return run.scenario.step.animation;
  if (run.kind !== 'add') return run.kind;
  const material = substanceById.get(run.substanceId ?? '');
  if (material?.phase === 'gas') return 'gas-feed';
  if (material?.phase === 'solid') return 'scoop-solid';
  return material?.category === 'indicator' || material?.phase === 'solution' || (run.volumeMl ?? 0) <= 4 ? 'drop' : 'pour';
}

const workPositions: Record<string, Point> = {
  beakerA: [-0.44, TABLE_Y, 0.28], flaskB: [0.87, TABLE_Y, 0.24],
  dropper: [1.54, TABLE_Y, 0.79], glassRod: [-0.53, 0.075, 1.24],
  tripod: [1.86, TABLE_Y, -0.47], lamp: [-1.68, TABLE_Y, 0.86], tube: [0, 0.78, -0.72], stand: [0, TABLE_Y, 0],
};

// Scene units, chosen for the clearance of the two bases and the reach of the supported hose.
export const FREE_RIG = { minSpan: 0.78, maxSpan: 2.25, saddleHeight: 1.53, dipZ: -0.19, arm: 0.80 };

export function connectionIssue(state: LabStore) {
  const vessel = state.vessels.beakerA;
  if (state.reactionScenarioId || state.connections.length) return '';
  if (vessel.solutionVolumeMl <= 0 && vessel.contents.some(item => item.phase === 'solid' && item.amountMol > 0)) {
    return '烧杯内只有固体，请先准备接收液';
  }
  const { beakerA, flaskB } = state.apparatus;
  const a = beakerA.stowed ? workPositions.beakerA : beakerA.position;
  const b = flaskB.stowed ? workPositions.flaskB : flaskB.position;
  const span = Math.hypot(a[0] - b[0], a[2] - b[2]);
  if (span > FREE_RIG.maxSpan) return '导管长度有限，请移近容器';
  if (span < FREE_RIG.minSpan) return '请将容器分开，为托架留出位置';
  return standPose(a, b) ? '' : '请将容器移向台面中央，为托架留出位置';
}

function standPose([ax, , az]: Point, [bx, , bz]: Point): Pick<ApparatusInstance, 'position' | 'rotation'> | null {
  const z = az + FREE_RIG.dipZ;
  const angle = Math.atan2(z - bz, bx - ax);
  const xMid = (ax + bx) / 2, zMid = (z + bz) / 2;
  // The scaled GLB foot is offset from the upright. Keep its rotated bounds off the shelf and on the worktop.
  const c = Math.cos(angle), s = Math.sin(angle);
  const xFoot = xMid + 0.13 * c - (FREE_RIG.arm - 0.07) * s;
  const zFoot = zMid - 0.13 * s - (FREE_RIG.arm - 0.07) * c;
  const halfX = 0.252 * Math.abs(c) + 0.228 * Math.abs(s);
  const halfZ = 0.252 * Math.abs(s) + 0.228 * Math.abs(c);
  if (Math.abs(xFoot) + halfX > 3.68 || zFoot - halfZ < -1.1 || zFoot + halfZ > 2.03) return null;
  return { position: [xMid, TABLE_Y, zMid], rotation: [0, angle, 0] };
}

export function needsDisconnection(state: LabStore, id: string, kind: OperationKind, material?: string) {
  if (!state.connections.length) return false;
  return state.vessels[id]?.sealed || kind === 'heat' || kind === 'ignite' || kind === 'stir' || kind === 'scoop-solid'
    || (!!material && substanceById.get(material)?.phase === 'solid');
}

function takeOut(state: LabStore, ids: string[], layout: Record<string, Point> = workPositions) {
  const apparatus = { ...state.apparatus };
  const takingOut = new Set(state.takingOut);
  for (const id of ids) {
    const item = apparatus[id];
    if (!item.stowed) continue;
    apparatus[id] = { ...item, position: [...(layout[id] ?? workPositions[id])], stowed: false };
    takingOut.add(id);
  }
  return { apparatus, takingOut: [...takingOut] };
}

function transferTools(run: OperationRun) {
  const action = operationAction(run);
  return action === 'scoop-solid' ? ['spoon', 'jar'] : action === 'pour' ? ['stock'] : action === 'drop' ? ['jar'] : [];
}

function startFreeRun(state: LabStore, run: OperationRun) {
  const action = operationAction(run);
  const target = run.targetVesselId;
  const tools = action === 'heat' ? ['tripod', 'lamp'] : action === 'ignite' ? ['lamp']
    : action === 'drop' ? ['dropper'] : action === 'stir' ? ['glassRod'] : action === 'gas-feed' ? ['tube'] : [];
  const { apparatus, takingOut } = takeOut(state, [target, ...tools]);
  if (action === 'gas-feed' && !apparatus.tube.fromVesselId) {
    const [x, y, z] = apparatus[target].position;
    apparatus.tube = { ...apparatus.tube, snappedTo: 'gas-inlet', toVesselId: target, position: [x - 0.91, y + 0.94, z - 0.32] };
  }
  return { apparatus, takingOut: [...takingOut, ...transferTools(run)], selectedVesselId: target,
    activeOperation: prepareRun({ ...state, apparatus }, run) };
}

const defaultConnections: ApparatusTopologyConnection[] = [];

const displayTime = (sequence: number) => 'T+' + String(sequence).padStart(4, '0');
let nextOperationId = 0;

function apparatusForScenario(scenario: ReactionScenario): Record<string, ApparatusInstance> {
  const apparatus = initialApparatus();
  for (const [id, position] of Object.entries(scenario.setup.layout)) {
    if (id === 'dropper') continue;
    apparatus[id] = { ...apparatus[id], position: [...position], stowed: false };
  }
  // The heated source in the thermal cascade is a stoppered test tube. Keep
  // the stable beakerA vessel id for chemistry state and swap only its visual
  // apparatus kind so the gas line starts at a narrow tube mouth.
  if (scenario.id === 'thermal-gas-cascade' && apparatus.beakerA) {
    // Keep a modest lab-clamp angle so the stand grips the upper third while
    // the mouth stays away from the flame. The stopper and outlet inherit it.
    // Local +Y runs from the rounded base to the mouth. Tilt it nearly horizontal and 6° downward so condensate drains toward the open end.
    apparatus.beakerA = { ...apparatus.beakerA, kind: 'test-tube', label: '试管 A', rotation: [0, 0, -Math.PI / 2 - HOT_TUBE.tilt] };
  }
  const gas = scenario.connections.find((connection) => connection.kind === 'gas-flow');
  if (gas) {
    apparatus.tube = {
      ...apparatus.tube,
      snappedTo: 'gas-flow', fromVesselId: gas.from.port, toVesselId: gas.to.port,
    };
  } else if (!apparatus.tube.stowed) {
    apparatus.tube = { ...apparatus.tube, snappedTo: 'gas-inlet', toVesselId: scenario.initialVessels()[0].id };
  }
  return apparatus;
}

export function reactionEndTime(decision: ChemistryDecision | null, startedAt: number | null): number {
  if (startedAt === null || !decision || !('timeline' in decision)) return 0;
  return startedAt + (decision.timeline?.durationMs ?? 0);
}

// Compute once from an immutable snapshot. Only the animation consumes the prediction
// until the tool returns. Cancellation never commits this preview to the vessels.
function prepareRun(state: LabStore, run: OperationRun): OperationRun {
  const step = run.scenario?.step;
  if (!step && run.kind !== 'add') return run;
  const target = state.vessels[run.targetVesselId];
  const vessels = Object.values(state.vessels).map((vessel) => (
    step?.operation.kind === 'heat' && vessel.id === run.targetVesselId
      ? { ...vessel, temperatureK: step.conditions.temperatureK }
      : vessel
  ));
  const prediction = evaluateReaction({
    vessels, apparatus: Object.values(state.apparatus).map((item) => ({ id: item.id, kind: item.kind, vesselId: item.id })),
    connections: state.connections,
    operation: step?.operation ?? {
      kind: 'add', targetVesselIds: [run.targetVesselId], substanceId: run.substanceId, amountMol: run.amountMol,
      concentrationTier: run.concentrationTier, volumeMl: run.volumeMl, solventId: run.solventId, solventAmountMol: run.solventAmountMol,
    },
    conditions: step?.conditions ?? {
      temperatureK: target.temperatureK, light: 'ambient', powered: false, stirred: target.stirring,
      catalystIds: target.contents.filter((item) => item.substanceId === 'manganese-dioxide').map((item) => item.substanceId),
    },
  });
  return { ...run, prediction };
}

function finishScenarioStep(state: LabStore, run: OperationRun, playedMs: number): Partial<LabStore> {
  const scenario = run.scenario!;
  if (state.reactionScenarioId !== scenario.id) return { activeOperation: null };
  const { step } = scenario;
  const decision = run.prediction!;
  const updatedVessels = 'updatedVessels' in decision ? decision.updatedVessels : Object.values(state.vessels);
  const steps = reactionScenarioById.get(scenario.id)!.steps;
  const visited = new Set([...state.reactionRunLog.map((row) => row.stepIndex), scenario.index]);
  const next = steps.findIndex((_, index) => !visited.has(index));
  const result = decision.status === 'reaction' ? decision.reactions.map((reaction) => reaction.molecularEquation).join('、')
    : decision.status === 'physical-change' ? decision.explanation : decision.reason;
  const observedVessels = updatedVessels.map((vessel) => {
    const heat = decision.status === 'reaction'
      ? decision.timeline.events.find((event) => event.kind === 'heat' && event.vesselId === vessel.id)
      : undefined;
    return heat?.kind === 'heat' ? { ...vessel, temperatureK: vessel.temperatureK + heat.deltaK } : vessel;
  });
  return {
    vessels: Object.fromEntries(observedVessels.map((vessel) => [vessel.id, vessel])),
    apparatus: operationAction(run) === 'drop' ? { ...state.apparatus, dropper: storedDropper() } : state.apparatus,
    activeOperation: null, takingOut: [],
    reactionStepIndex: next < 0 ? steps.length : next, reactionDecision: decision, reactionStartedAt: Date.now() - playedMs,
    reactionRunLog: [...state.reactionRunLog, {
      id: run.id, scenarioId: scenario.id, stepIndex: scenario.index, label: step.label,
      status: decision.status, operation: step.operation, deviation: scenario.deviation, result, at: displayTime(state.reactionRunLog.length + 1),
    }],
  };
}

function appendAmount(vessel: VesselState, amount: SubstanceAmount, volumeMl: number): VesselState {
  const existing = vessel.contents.find((item) => item.substanceId === amount.substanceId && item.phase === amount.phase);
  const contents = existing
    ? vessel.contents.map((item) => item === existing ? { ...item, amountMol: item.amountMol + amount.amountMol } : item)
    : [...vessel.contents, amount];
  return { ...vessel, contents, solventVolumeMl: vessel.solventVolumeMl + (amount.solventId === 'water' ? volumeMl : 0), solutionVolumeMl: vessel.solutionVolumeMl + volumeMl };
}

export const useLabStore = create<LabStore>((set, get) => ({
  vessels: initialVessels(),
  apparatus: initialApparatus(),
  connections: defaultConnections,
  selectedVesselId: 'beakerA',
  selectedOperation: 'scoop-solid',
  activeOperation: null, takingOut: [],
  operationLog: [],
  reactionScenarioId: null,
  reactionStepIndex: 0,
  reactionDecision: null,
  reactionStartedAt: null,
  reactionRunLog: [], history: [],
  setSelectedVessel: (id) => { if (get().vessels[id]) set({ selectedVesselId: id }); },
  setSelectedOperation: (kind) => set({ selectedOperation: kind }),
  moveApparatus: (id, position) => set((state) => ({ apparatus: { ...state.apparatus, [id]: { ...state.apparatus[id], position, snappedTo: null } } })),
  snapApparatus: (id, position, targetVesselId) => set((state) => {
    const item = state.apparatus[id];
    if (!item || item.stowed || state.activeOperation || state.reactionScenarioId) return state;
    if (item.snappedTo === 'hose-support') return state;
    if (state.connections.length && (id === 'flaskB' || id === 'beakerA')) {
      const [x, , z] = state.apparatus[id === 'flaskB' ? 'beakerA' : 'flaskB'].position;
      const dx = position[0] - x, dz = position[2] - z;
      const span = Math.hypot(dx, dz);
      const reach = Math.max(FREE_RIG.minSpan, Math.min(FREE_RIG.maxSpan, span));
      const next: Point = span > 0 ? [x + dx * reach / span, TABLE_Y, z + dz * reach / span] : [...item.position];
      const outside = Math.abs(next[0]) > 3.14 || next[2] < -0.74 || next[2] > 1.61;
      const apparatus = { ...state.apparatus, [id]: { ...item, position: next } };
      const pose = standPose(apparatus.beakerA.position, apparatus.flaskB.position);
      if (outside || !pose) apparatus[id].position = [...item.position];
      else apparatus.stand = { ...apparatus.stand, ...pose };
      return { apparatus };
    }
    const supportedId = state.apparatus.tripod?.snappedTo;
    if (supportedId && (id === supportedId || id === 'tripod' || id === 'lamp')) {
      const vessel = state.apparatus[supportedId];
      const [x, , z] = vessel.position;
      const moved = { ...state.apparatus, [supportedId]: { ...vessel, snappedTo: null, position: [x, TABLE_Y, z] as ApparatusInstance['position'] },
        tripod: { ...state.apparatus.tripod, snappedTo: null }, lamp: { ...state.apparatus.lamp, snappedTo: null } };
      if (id !== supportedId) {
        moved.tripod.position = [...workPositions.tripod];
        moved.lamp.position = [...workPositions.lamp];
      }
      moved[id] = { ...moved[id], position: [position[0], TABLE_Y, position[2]] };
      return { apparatus: moved };
    }
    if (item.kind !== 'tube') {
      return { apparatus: { ...state.apparatus, [id]: { ...item, position, snappedTo: targetVesselId ?? null } } };
    }
    // Snapping a loose end into an open mouth can only form an inlet, never a sealed source.
    if (item.fromVesselId) return state;
    const inlet = targetVesselId && state.vessels[targetVesselId] && !state.apparatus[targetVesselId].stowed ? targetVesselId : null;
    const tube = { ...item, position, snappedTo: inlet ? 'gas-inlet' : null, toVesselId: inlet };
    return { apparatus: { ...state.apparatus, [id]: tube } };
  }),
  connectGasFlow: () => set((state) => {
    const tube = state.apparatus.tube;
    if (state.activeOperation || state.reactionScenarioId || !tube || tube.fromVesselId || connectionIssue(state)) return state;
    const { apparatus, takingOut } = takeOut(state, ['beakerA', 'flaskB', 'stand', 'tube']);
    const supported = apparatus.tripod.snappedTo;
    if (supported) {
      const [x, , z] = apparatus[supported].position;
      apparatus[supported] = { ...apparatus[supported], position: [x, TABLE_Y, z], snappedTo: null };
      apparatus.tripod = stored('tripod', 'tripod', '三脚架与耐热网');
      apparatus.lamp = stored('lamp', 'lamp', '酒精灯');
    }
    apparatus.tube = { ...apparatus.tube, position: [...workPositions.tube], snappedTo: 'gas-flow', fromVesselId: 'flaskB', toVesselId: 'beakerA' };
    const pose = standPose(apparatus.beakerA.position, apparatus.flaskB.position);
    if (!pose) return state;
    apparatus.stand = { ...apparatus.stand, snappedTo: 'hose-support', ...pose };
    return {
      apparatus, takingOut,
      vessels: { ...state.vessels, flaskB: { ...state.vessels.flaskB, sealed: true } },
      connections: [{ from: { nodeId: 'tube', port: 'flaskB' }, to: { nodeId: 'tube', port: 'beakerA' }, kind: 'gas-flow' as const }],
    };
  }),
  disconnectGasFlow: () => set((state) => {
    if (state.activeOperation || state.reactionScenarioId || !state.connections.length) return state;
    return {
      apparatus: { ...state.apparatus, tube: storedTube(), stand: stored('stand', 'stand', '铁架台') },
      takingOut: state.takingOut.filter(id => id !== 'tube' && id !== 'stand'),
      vessels: { ...state.vessels, flaskB: { ...state.vessels.flaskB, sealed: false } }, connections: [],
    };
  }),
  startOperation: (kind, targetVesselId = get().selectedVesselId) => {
    const state = get();
    if (state.activeOperation || state.reactionScenarioId || !state.vessels[targetVesselId] || needsDisconnection(state, targetVesselId, kind)) return null;
    const id = ++nextOperationId;
    set(startFreeRun(state, { id, kind, targetVesselId, startedAt: Date.now() }));
    return id;
  },
  startFreeAddition: (input) => {
    const state = get();
    const targetVesselId = input.targetVesselId ?? state.selectedVesselId;
    if (state.activeOperation || state.reactionScenarioId || !state.vessels[targetVesselId] || needsDisconnection(state, targetVesselId, 'add', input.substanceId)
      || !substanceById.has(input.substanceId) || !Number.isFinite(input.amountMol) || input.amountMol <= 0) return null;
    const id = ++nextOperationId;
    set(startFreeRun(state, {
      id, kind: 'add', targetVesselId, startedAt: Date.now(),
      substanceId: input.substanceId, amountMol: input.amountMol, concentrationTier: input.concentrationTier,
      volumeMl: input.volumeMl, solventId: input.solventId, solventAmountMol: input.solventAmountMol,
    }));
    return id;
  },
  completeOperation: (runId, playedMs = 0) => set((state) => {
    const run = state.activeOperation;
    if (!run || run.id !== runId) return state;
    if (run.scenario) return finishScenarioStep(state, run, playedMs);
    let vessel = state.vessels[run.targetVesselId];
    if (!vessel) return { activeOperation: null };
    let message = '操作完成，装置状态已更新。';
    let nextVessels = state.vessels;
    let reactionDecision = state.reactionDecision;
    let reactionStartedAt = state.reactionStartedAt;
    if (run.kind === 'add' && run.substanceId && run.amountMol) {
      const definition = substanceById.get(run.substanceId);
      const decision = run.prediction!;
      reactionDecision = decision;
      reactionStartedAt = Date.now() - playedMs;
      if ('updatedVessels' in decision) nextVessels = Object.fromEntries(decision.updatedVessels.map((item) => [item.id, item]));
      const name = definition?.name ?? run.substanceId;
      message = decision.status === 'reaction' ? '自由投料：' + name + '，' + decision.explanation
        : decision.status === 'no-reaction' ? '自由投料：' + name + '。' + decision.reason
          : decision.status === 'physical-change' ? '自由投料：' + name + '。' + decision.explanation
            : '自由投料：' + name + '。' + decision.reason;
    }
    vessel = nextVessels[run.targetVesselId] ?? vessel;
    if (run.kind === 'scoop-solid') {
      vessel = appendAmount(vessel, { substanceId: 'calcium-carbonate', amountMol: 0.02, phase: 'solid' }, 0);
      message = '药匙将白色固体倒入容器底部。';
    } else if (run.kind === 'pour') {
      vessel = appendAmount(vessel, { substanceId: 'water', amountMol: 0.55, phase: 'aqueous', solventId: 'water', solventAmountMol: 0.55, concentrationTier: 'dilute' }, 30);
      message = '液体沿容器口流入，液面已平滑上升。';
    } else if (run.kind === 'drop') {
      vessel = appendAmount(vessel, { substanceId: 'phenolphthalein', amountMol: 0.0002, phase: 'solution', solventId: 'water', concentrationTier: 'dilute' }, 1);
      message = '胶头滴管完成滴加，液面出现局部扩散。';
    } else if (run.kind === 'heat') {
      vessel = { ...vessel, temperatureK: vessel.temperatureK + 30, heating: false };
      message = '酒精灯完成一轮加热，温度记录已更新。';
    } else if (run.kind === 'stir') {
      vessel = { ...vessel, stirring: false };
      message = '玻璃棒搅拌完成，混合状态已更新。';
    } else if (run.kind === 'ignite') {
      message = '酒精灯已点燃，火焰粒子正在燃烧。';
    }
    nextVessels = { ...nextVessels, [vessel.id]: vessel };
    const nextApparatus = run.kind === 'heat' ? arrangeHeat(state.apparatus, run.targetVesselId) : { ...state.apparatus };
    if (operationAction(run) === 'drop') nextApparatus.dropper = storedDropper();
    if (operationAction(run) === 'gas-feed' && !nextApparatus.tube.fromVesselId) nextApparatus.tube = storedTube();
    if (run.kind === 'ignite') {
      nextApparatus.lamp = { ...nextApparatus.lamp, snappedTo: 'lit' };
    }
    return {
      vessels: nextVessels,
      apparatus: nextApparatus,
      activeOperation: null, takingOut: [],
      reactionDecision,
      reactionStartedAt,
      operationLog: [...state.operationLog, { id: run.id, kind: run.kind, vesselId: run.targetVesselId, message, at: displayTime(state.operationLog.length + 1) }],
    };
  }),
  selectReactionScenario: (id) => {
    if (id === null) { get().resetLab(); return; }
    const scenario = reactionScenarioById.get(id);
    if (!scenario) return;
    const vessels = scenario.initialVessels();
    const apparatus = apparatusForScenario(scenario);
    set({
      vessels: Object.fromEntries(vessels.map((vessel) => [vessel.id, vessel])),
      apparatus, takingOut: Object.keys(scenario.setup.layout).filter(key => !apparatus[key].stowed), connections: scenario.connections, selectedVesselId: vessels[0]?.id ?? 'beakerA',
      reactionScenarioId: id, reactionStepIndex: 0, reactionDecision: null, reactionStartedAt: null, reactionRunLog: [], history: [],
      activeOperation: null, operationLog: [],
    });
  },
  undoReactionStep: () => set((state) => {
    const previous = state.history[state.history.length - 1];
    if (!previous || state.activeOperation) return state;
    return { ...previous, takingOut: [], history: state.history.slice(0, -1), reactionRunLog: state.reactionRunLog.slice(0, -1) };
  }),
  runReactionScenarioStep: (choice) => {
    const state = get();
    if (!state.reactionScenarioId || state.activeOperation || Date.now() < reactionEndTime(state.reactionDecision, state.reactionStartedAt)) return null;
    const scenario = reactionScenarioById.get(state.reactionScenarioId);
    if (!scenario || state.reactionStepIndex >= scenario.steps.length) return null;
    const index = typeof choice === 'number' ? choice : state.reactionStepIndex;
    if (state.reactionRunLog.some((record) => record.stepIndex === index)) return null;
    const contrast = choice === 'compare' ? comparisonFor(scenario, index) : undefined;
    if (choice === 'compare' && !contrast) return null;
    const step = contrast?.step ?? scenario.steps[index];
    const targetVesselId = step?.operation.targetVesselIds[0];
    if (!scenario || !step || !targetVesselId || !state.vessels[targetVesselId]) return null;
    const id = ++nextOperationId;
    const { apparatus, connections, vessels, reactionDecision, reactionStartedAt, reactionStepIndex, selectedVesselId } = state;
    const snapshot = { apparatus, connections, vessels, reactionDecision, reactionStartedAt, reactionStepIndex, selectedVesselId };
    const setup = contrast?.disconnect ? {
      connections: [], vessels: { ...vessels, beakerA: { ...vessels.beakerA, sealed: false } }, apparatus: { ...apparatus, tube: { ...apparatus.tube, snappedTo: null, fromVesselId: null,
        toVesselId: null, position: [0.15, TABLE_Y, 0.98] as ApparatusInstance['position'] } },
    } : {};
    const deviation = contrast?.step.detail ?? (index !== reactionStepIndex
      ? '跳过了「' + scenario.steps[reactionStepIndex].label + '」，先执行了第 ' + (index + 1) + ' 步。' : undefined);
    const activeOperation = prepareRun({ ...state, ...setup }, {
      id, kind: step.operation.kind, targetVesselId, startedAt: Date.now(), substanceId: step.operation.substanceId,
      scenario: { id: scenario.id, index, step, deviation },
    });
    const ready = step.animation === 'drop' ? takeOut(state, ['dropper'], scenario.setup.layout) : state;
    set({ apparatus: ready.apparatus, ...setup, selectedVesselId: targetVesselId, history: [...state.history, snapshot],
      activeOperation, takingOut: [...ready.takingOut, ...transferTools(activeOperation)] });
    return id;
  },
  clearReactionTimeline: () => set({ reactionDecision: null, reactionStartedAt: null }),
  resetLab: () => {
    set({
      vessels: initialVessels(), apparatus: initialApparatus(), takingOut: [], connections: defaultConnections,
      selectedVesselId: 'beakerA', selectedOperation: 'scoop-solid', activeOperation: null, operationLog: [], reactionScenarioId: null, reactionStepIndex: 0,
      reactionDecision: null, reactionStartedAt: null, reactionRunLog: [], history: [],
    });
  },
}));

export const getVesselLevel = (vessel: VesselState): number => Math.min(0.72, vessel.solutionVolumeMl / 100);
