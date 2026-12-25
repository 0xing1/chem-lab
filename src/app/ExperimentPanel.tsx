import { useEffect, useState } from 'react';
import type { ChemistryDecision } from '../chemistry/engine/types';
import { reactionEndTime, useLabStore } from './store/labStore';
import { comparisonFor, guides } from './store/experimentGuide';
import { doseText, ExperimentDetails, formatAmount, reagentName } from './ExperimentDetails';
import type { ReactionScenario } from './store/reactionScenarios';

export function ReactionDecisionView({ decision, playing }: { decision: ChemistryDecision; playing?: boolean }) {
  const apparatus = useLabStore((state) => state.apparatus);
  if (decision.status === 'reaction') return <div className="decision-view is-reaction">
    <div className="decision-status" role="status">{playing && <span className="status-pulse" />}{playing ? '反应现象播放中' : '反应结果'}</div>
    <div className="equation-list">{decision.reactions.map((reaction) => <article key={reaction.id + '-' + reaction.vesselId} className="equation-card">
      <div className="equation-meta"><span>{apparatus[reaction.vesselId]?.label ?? reaction.vesselId}</span><small>{reaction.reactionType}</small></div>
      <strong>{reaction.molecularEquation}</strong>
      {reaction.ionicEquation && <code>{reaction.ionicEquation}</code>}
      <small>{reaction.explanation}</small>
      <details className="yield-data"><summary>消耗与生成量</summary>
        <div>限量物质　{reaction.limitingReactants.map(reagentName).join('、')}</div>
        <div>消耗　{reaction.reactantsConsumed.map((item) => reagentName(item.substanceId) + ' ' + formatAmount(item.amountMol)).join('，')}</div>
        <div>生成　{reaction.products.map((item) => reagentName(item.substanceId) + ' ' + formatAmount(item.amountMol)).join('，')}</div>
        <div>热效应　{{ exothermic: '放热', endothermic: '吸热', neutral: '未模拟温升', unknown: '未估算' }[reaction.heatEffect]}</div>
      </details>
    </article>)}</div>
  </div>;
  if (decision.status === 'no-reaction') return <div className="decision-view is-neutral"><div className="decision-status" role="status">当前无化学反应</div><p>{decision.reason}</p></div>;
  if (decision.status === 'unknown') return <div className="decision-view is-unknown"><div className="decision-status" role="status">条件还不完整</div><p>{decision.reason}</p><small>缺少 {decision.missingConditions.join('、')}</small></div>;
  return <div className="decision-view is-physical"><div className="decision-status" role="status">{decision.timeline ? '观察指示剂颜色' : '物理过程'}</div><p>{decision.explanation}</p></div>;
}

export function ExperimentPanel({ scenario }: { scenario: ReactionScenario }) {
  const stepIndex = useLabStore((state) => state.reactionStepIndex);
  const decision = useLabStore((state) => state.reactionDecision);
  const startedAt = useLabStore((state) => state.reactionStartedAt);
  const activeOperation = useLabStore((state) => state.activeOperation);
  const apparatus = useLabStore((state) => state.apparatus);
  const connected = useLabStore((state) => state.connections.some((connection) => connection.kind === 'gas-flow'));
  const runStep = useLabStore((state) => state.runReactionScenarioStep);
  const selectScenario = useLabStore((state) => state.selectReactionScenario);
  const log = useLabStore((state) => state.reactionRunLog);
  const undo = useLabStore((state) => state.undoReactionStep);
  const [selection, setSelection] = useState('');
  const [finishedAt, setFinishedAt] = useState(0);
  const endTime = reactionEndTime(decision, startedAt);
  const playing = endTime > finishedAt && endTime > Date.now();

  useEffect(() => {
    if (endTime <= Date.now()) return;
    const timer = window.setTimeout(() => setFinishedAt(endTime), endTime - Date.now() + 32);
    return () => window.clearTimeout(timer);
  }, [endTime]);

  const pending = scenario.steps.filter((_, index) => !log.some((entry) => entry.stepIndex === index));
  const alternate = comparisonFor(scenario, stepIndex);
  const choice = selection === 'compare' ? 'compare' : selection ? Number(selection) : stepIndex;
  const nextStep = choice === 'compare' ? alternate?.step : scenario.steps[choice];
  const deviation = log.find((entry) => entry.deviation);
  const sourceLabel = scenario.id === 'thermal-gas-cascade' ? '试管 A' : '烧杯 A';
  const offPlan = choice !== stepIndex;
  const busy = !!activeOperation || playing;
  const guide = guides[scenario.id];
  const execute = () => { if (runStep(choice) !== null) setSelection(''); };
  return <section className="reaction-panel experiment-panel" aria-labelledby="reaction-title">
    <div className="experiment-meta"><span>实验步骤</span><span>{log.length} / {scenario.steps.length} {deviation ? '已操作' : '已完成'}</span></div>
    <div className="experiment-progress" aria-hidden="true"><span style={{ width: Math.min(100, 100 * log.length / Math.max(1, scenario.steps.length)) + '%' }} /></div>
    <h2 id="reaction-title">{scenario.label}</h2>
    <p className="panel-copy">{scenario.detail}</p>
    {scenario.id === 'thermal-gas-cascade' && <details className="procedure-callout" aria-label="操作与注意点">
      <summary>先查气密性，收尾先提管再熄灯</summary>
      <ul>
        <li>先检查气密性和导管通畅，确认导气管末端浸入澄清石灰水。</li>
        <li>铁夹夹在试管中上部，试管口略低于受热端，保持小角度倾斜并朝向无人处。</li>
        <li>先均匀预热，再集中加热碳酸氢钠所在的试管底部。</li>
        <li>收尾时先将导管末端提离石灰水，再熄灭酒精灯，防止倒吸。</li>
      </ul>
    </details>}
    <ExperimentDetails scenario={scenario} />
    <ol className="scenario-steps" aria-label="实验步骤">
      {scenario.steps.map((step, index) => {
        const record = log.find((entry) => entry.stepIndex === index);
        const current = index === (activeOperation?.scenario?.index ?? (choice === 'compare' ? stepIndex : choice));
        const actual = record ?? (current ? activeOperation?.scenario?.step ?? nextStep : undefined);
        return <li className={'scenario-step' + (record ? record.deviation ? ' is-deviation' : ' is-complete' : current ? ' is-current' : '')}
          key={step.label} aria-current={current && !record ? 'step' : undefined}>
          <span aria-hidden="true">{record ? record.deviation ? '!' : '✓' : index + 1}</span>
          <div><strong>{actual?.label ?? step.label}</strong><small>{actual && actual.label !== step.label ? '原计划为「' + step.label + '」' : step.detail}</small></div>
        </li>;
      })}
    </ol>
    {nextStep && <div className="step-choice">
      <label>本次操作<select aria-label="选择本次操作" disabled={busy} value={selection} onChange={(event) => setSelection(event.target.value)}>
        <option value="">建议 · {scenario.steps[stepIndex].label}</option>
        {pending.slice(1).map((step) => <option key={step.label} value={scenario.steps.indexOf(step)}>提前 · {step.label}</option>)}
        {alternate && <option value="compare">对照 · {alternate.step.label}</option>}
      </select></label>
      <small>{doseText(activeOperation?.scenario?.step.operation ?? nextStep.operation)}</small>
    </div>}
    {offPlan && !busy && <div className="deviation-note" role="status">
      {choice === 'compare' ? nextStep?.detail : '将跳过「' + scenario.steps[stepIndex].label + '」，结果按实际顺序计算。'}
      <button type="button" onClick={() => setSelection('')}>改回建议</button>
    </div>}
    <div className="experiment-actions">
      <button type="button" className="run-reaction" onClick={execute} disabled={!nextStep || busy}>
        {activeOperation ? '器材操作中…' : playing ? '观察实验现象…' : nextStep ? offPlan ? '按此操作观察' : (deviation ? '按现状继续 · ' : '执行 · ') + nextStep.label : deviation ? '对照观察结束' : '实验已完成'}
      </button>
      <button type="button" className="reset-button" onClick={() => { setSelection(''); selectScenario(scenario.id); }}>重做实验</button>
    </div>
    {deviation && <div className="deviation-note" role="status"><strong>偏离建议步骤</strong>
      <p>{deviation.deviation}</p><p>{guide.check}</p>
      <p>撤回至第 {log.indexOf(deviation) + 1} 次操作前，即可按建议重试。</p>
    </div>}
    {!!log.length && <button className="undo-step" type="button" disabled={!!activeOperation} onClick={() => { setSelection(''); undo(); }}>撤回上一步</button>}
    {decision && <ReactionDecisionView decision={decision} playing={playing} />}
    <div className="scenario-setup" aria-label="当前实验的器材与原料">
      <div><h3>实验器材</h3><ul>{Object.keys(scenario.setup.layout).map((id) => <li key={id}>{apparatus[id].label}</li>)}</ul></div>
      <div><h3>实验原料</h3><ul>{scenario.setup.materials.map((name) => <li key={name}>{name}</li>)}</ul></div>
    </div>
    {connected && <p className="experiment-connection">{scenario.id === 'thermal-gas-cascade' && stepIndex > 0 ? '导管已提离液面' : '导管已连通'} · {sourceLabel} → 锥形瓶 B</p>}
  </section>;
}
