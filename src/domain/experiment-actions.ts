export const EXPERIMENT_ACTION_VALUES = [
  'prepare',
  'add',
  'mix',
  'measure',
  'wait',
  'observe',
  'compare',
  'conclude',
  'separate',
  'heat',
  'calculate',
  'electro',
  'structure',
] as const;

export type ExperimentAction = typeof EXPERIMENT_ACTION_VALUES[number];
export type ExperimentActionFlag = 'prepared' | 'heated' | 'powered' | 'separated' | 'structure';
export type ExperimentActionKind =
  | 'setup'
  | 'reagent'
  | 'measurement'
  | 'observation'
  | 'comparison'
  | 'conclusion'
  | 'separation'
  | 'heat'
  | 'calculation'
  | 'electro'
  | 'structure';

export interface ExperimentActionDefinition {
  kind: ExperimentActionKind;
  flag: ExperimentActionFlag | null;
  label: string;
  cue: string;
}

export const EXPERIMENT_ACTIONS: Record<ExperimentAction, ExperimentActionDefinition> = {
  prepare: { kind: 'setup', flag: 'prepared', label: '准备', cue: '器材与样品就位状态已记录' },
  add: { kind: 'reagent', flag: null, label: '投料', cue: '投料动作已记录' },
  mix: { kind: 'reagent', flag: null, label: '混合', cue: '混合动作已记录' },
  measure: { kind: 'measurement', flag: null, label: '测量', cue: '测量动作已记录' },
  wait: { kind: 'observation', flag: null, label: '等待观察', cue: '观察等待已记录' },
  observe: { kind: 'observation', flag: null, label: '观察', cue: '观察动作已记录' },
  compare: { kind: 'comparison', flag: null, label: '比较', cue: '比较对象和差异已记录' },
  conclude: { kind: 'conclusion', flag: null, label: '结论', cue: '结论证据已记录' },
  separate: { kind: 'separation', flag: 'separated', label: '分离', cue: '分离动作已记录' },
  heat: { kind: 'heat', flag: 'heated', label: '加热', cue: '教学模拟加热状态已记录' },
  calculate: { kind: 'calculation', flag: null, label: '计算', cue: '计算步骤已记录，数值结果仍需按实验数据判断' },
  electro: { kind: 'electro', flag: 'powered', label: '通电', cue: '教学模拟通电状态已记录' },
  structure: { kind: 'structure', flag: 'structure', label: '结构', cue: '结构模型动作已记录' },
};

export interface ExperimentActionEvidence {
  action: ExperimentAction;
  kind: ExperimentActionKind;
  label: string;
  stepIndex: number;
  text: string;
}

export function isExperimentAction(value: unknown): value is ExperimentAction {
  return typeof value === 'string' && (EXPERIMENT_ACTION_VALUES as readonly string[]).includes(value);
}

export function experimentActionFor(value: unknown): ExperimentActionDefinition | null {
  return isExperimentAction(value) ? EXPERIMENT_ACTIONS[value] : null;
}

export function applyExperimentActionFlags(
  flags: Record<string, boolean>,
  action: unknown,
): Record<string, boolean> {
  const next = { ...flags };
  const definition = experimentActionFor(action);
  if (definition?.flag) next[definition.flag] = true;
  return next;
}

export function makeExperimentActionEvidence(
  action: unknown,
  stepIndex: number,
  observation: string,
): ExperimentActionEvidence | null {
  const definition = experimentActionFor(action);
  if (!definition || !Number.isInteger(stepIndex) || stepIndex < 0) return null;
  const text = observation.trim();
  return {
    action: action as ExperimentAction,
    kind: definition.kind,
    label: definition.label,
    stepIndex,
    text: `${definition.cue}。${text}`,
  };
}
