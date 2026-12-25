import { substanceById } from '../chemistry/substances/catalog';
import type { ReactionScenario, ReactionScenarioStep } from './store/reactionScenarios';
import { guides } from './store/experimentGuide';

export const formatAmount = (n: number) => n < 0.1 ? Number((n * 1000).toPrecision(4)) + ' mmol' : Number(n.toPrecision(4)) + ' mol';
export const reagentName = (id: string) => substanceById.get(id)?.name ?? id;

export function doseText(op: ReactionScenarioStep['operation']) {
  if (!op.substanceId || !op.amountMol) return '';
  const material = substanceById.get(op.substanceId);
  const values = [material?.formula ?? op.substanceId, formatAmount(op.amountMol)];
  if (op.volumeMl) {
    values.push(op.volumeMl + ' mL');
    if (material?.category !== 'indicator') values.push(Number((op.amountMol * 1000 / op.volumeMl).toPrecision(3)) + ' mol/L');
  }
  return values.join(' · ');
}

export function ExperimentDetails({ scenario }: { scenario: ReactionScenario }) {
  const guide = guides[scenario.id];
  return <details className="experiment-guide">
    <summary>实验说明与用量</summary>
    <h3>{guide.question}</h3>
    <p>{guide.principle}</p>
    <h3>初始条件</h3>
    {scenario.initialVessels().map((vessel) => <p key={vessel.id}>{vessel.label}　{vessel.contents.filter((item) => item.substanceId !== 'water')
      .map((item) => reagentName(item.substanceId) + ' ' + formatAmount(item.amountMol)).join('、')}
      {vessel.solutionVolumeMl > 0 && ' / ' + vessel.solutionVolumeMl + ' mL'}，{vessel.temperatureK.toFixed(1)} K</p>)}
    <h3>建议操作</h3>
    {scenario.steps.map((step, index) => <p key={step.label}>{index + 1}. {step.label}<br />
      {doseText(step.operation) || '模拟温度 ' + step.conditions.temperatureK.toFixed(1) + ' K'}</p>)}
    <h3>观察与判断</h3><p>{guide.check}</p>
    <p className="guide-note">{guide.caution}</p>
    <small>用量为模拟投料总量，动画中的滴数和时长仅示意过程。</small>
  </details>;
}
