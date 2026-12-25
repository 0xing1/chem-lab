import { useState } from 'react';
import type { OperationKind } from './chemistry/engine/context';
import { substanceById, substanceCatalog } from './chemistry/substances/catalog';
import { doseText, formatAmount } from './app/ExperimentDetails';
import { guides } from './app/store/experimentGuide';
import { molarity } from './chemistry/substances/types';
import type { ConcentrationTier } from './chemistry/substances/types';
import { ExperimentPanel, ReactionDecisionView } from './app/ExperimentPanel';
import { LabCanvas } from './scene/LabCanvas';
import { connectionIssue, needsDisconnection, useLabStore } from './app/store/labStore';
import { reactionScenarioCatalog, reactionScenarioById } from './app/store/reactionScenarios';
import './styles/open-lab.css';

const groups = [...new Set(reactionScenarioCatalog.map((scenario) => guides[scenario.id].group))];
const phaseNames = { aqueous: '水溶液', solution: '溶液', liquid: '液体', solid: '固体', gas: '气体' };

const operationOptions: Array<{ kind: OperationKind; label: string; detail: string }> = [
  { kind: 'scoop-solid', label: '药匙取固体倒入', detail: '取少量白色固体，沿器壁缓慢加入' },
  { kind: 'pour', label: '倾倒液体', detail: '容器倾斜，液面随流入量变化' },
  { kind: 'drop', label: '胶头滴管滴加', detail: '逐滴加入指示剂，观察局部扩散' },
  { kind: 'heat', label: '点燃酒精灯加热', detail: '火焰粒子与温度记录同步变化' },
  { kind: 'stir', label: '玻璃棒搅拌', detail: '旋转玻璃棒，促进混合和溶解' },
];

function VesselReadout({ vesselId }: { vesselId: string }) {
  const hoseDetached = useLabStore((state) => state.reactionScenarioId === 'thermal-gas-cascade'
    && state.apparatus.tube?.fromVesselId == null);
  const vessel = useLabStore((state) => state.vessels[vesselId]);
  const apparatusLabel = useLabStore((state) => state.apparatus[vesselId]?.label);
  const run = useLabStore((state) => state.activeOperation);
  if (!vessel) return null;
  const inProgress = run?.targetVesselId === vesselId && (run.scenario?.step.operation.volumeMl ?? run.volumeMl ?? 0) > 0;
  return <div className="vessel-readout">
    <div className="readout-heading"><span>{apparatusLabel ?? vessel.label}</span><strong>{inProgress && <small>投料前 </small>}{Number(vessel.solutionVolumeMl.toFixed(2))} mL</strong></div>
    <div className="readout-grid">
      <span>估算溶剂水量</span><strong>{vessel.solventVolumeMl.toFixed(0)} mL</strong>
      <span>温度</span><strong>{vessel.temperatureK.toFixed(1)} K</strong>
      <span>状态</span><strong>{hoseDetached && vessel.id === 'beakerA' ? '断管 · 通大气' : vessel.sealed ? '塞紧 · 导气' : '敞口'}</strong>
      <span>pH</span><strong>{vessel.pH === null ? vessel.solutionVolumeMl ? '未估算' : '不适用' : vessel.pH.toFixed(1)}</strong>
    </div>
    <div className="contents-list">
      {vessel.contents.length === 0 ? <span className="muted">容器为空，可自由取料</span> : vessel.contents.map((amount) => {
        const definition = substanceById.get(amount.substanceId);
        const concentration = molarity(amount, vessel);
        return <div key={amount.substanceId + amount.phase} className="content-row">
          <span><i style={{ background: definition?.appearance.color }} />{definition?.name ?? amount.substanceId}</span>
          <strong>{formatAmount(amount.amountMol)}</strong>
          <small>{amount.phase === 'gas' ? '气体 · 累计量' : phaseNames[amount.phase]}{concentration !== null && amount.substanceId !== 'water' && ' · ' + Number(concentration.toPrecision(3)) + ' mol/L'}</small>
        </div>;
      })}
    </div>
  </div>;
}

function OperationPanel() {
  const selectedVesselId = useLabStore((state) => state.selectedVesselId);
  const selectedOperation = useLabStore((state) => state.selectedOperation);
  const activeOperation = useLabStore((state) => state.activeOperation);
  const setSelectedVessel = useLabStore((state) => state.setSelectedVessel);
  const setSelectedOperation = useLabStore((state) => state.setSelectedOperation);
  const startOperation = useLabStore((state) => state.startOperation);
  const resetLab = useLabStore((state) => state.resetLab);
  const connectGasFlow = useLabStore((state) => state.connectGasFlow);
  const disconnectGasFlow = useLabStore((state) => state.disconnectGasFlow);
  const connected = useLabStore((state) => state.connections.length > 0);
  const issue = useLabStore(connectionIssue);
  const heated = useLabStore((state) => !!state.apparatus.tripod.snappedTo);
  const blocked = useLabStore((state) => needsDisconnection(state, selectedVesselId, selectedOperation));
  const operation = operationOptions.find((item) => item.kind === selectedOperation) ?? operationOptions[0];
  return <section className="control-panel" aria-labelledby="operations-title">
    <div className="panel-kicker">操作台</div>
    <h2 id="operations-title">自由操作</h2>
    <p className="panel-copy">选择容器和动作，或在下方从物质库取料。</p>
    <div className="vessel-tabs" role="group" aria-label="选择操作容器">
      {['beakerA', 'flaskB'].map((id) => <button key={id} type="button" aria-pressed={selectedVesselId === id} className={selectedVesselId === id ? 'is-selected' : ''} onClick={() => setSelectedVessel(id)}>
        {id === 'beakerA' ? '烧杯 A' : '锥形瓶 B'}
      </button>)}
    </div>
    <div className="operation-list">
      {operationOptions.map((item) => <button key={item.kind} type="button" className={selectedOperation === item.kind ? 'operation-card is-selected' : 'operation-card'} disabled={Boolean(activeOperation)} onClick={() => setSelectedOperation(item.kind)}>
        <span className="operation-index">{String(operationOptions.indexOf(item) + 1).padStart(2, '0')}</span>
        <span><strong>{item.label}</strong><small>{item.detail}</small></span>
      </button>)}
    </div>
    <button type="button" className="run-operation" disabled={!!activeOperation || !!blocked} onClick={() => startOperation(operation.kind, selectedVesselId)}>
      {activeOperation ? '操作动画进行中…' : blocked ? '请先断开导管并拔塞' : '执行：' + operation.label}
    </button>
    <div className="connection-actions">
      <div><span className="panel-kicker">{connected ? '已连接 · 单孔塞导气 · 铁架台承托' : heated ? '连接前自动熄灯撤架' : '导气装置'}</span>
        <strong className="topology-status">{issue || '带塞锥形瓶 B → 烧杯 A'}</strong></div>
      <button type="button" className="wire-button" disabled={!!activeOperation || !!issue} onClick={connected ? disconnectGasFlow : connectGasFlow}>
        {connected ? '断开并拔塞' : '吸附并连接'}
      </button>
    </div>
    <button type="button" className="reset-button" onClick={resetLab}>重置实验台</button>
  </section>;
}

function FreeAdditionPanel() {
  const selectedVesselId = useLabStore((state) => state.selectedVesselId);
  const activeOperation = useLabStore((state) => state.activeOperation);
  const setSelectedVessel = useLabStore((state) => state.setSelectedVessel);
  const startFreeAddition = useLabStore((state) => state.startFreeAddition);
  const [substanceId, setSubstanceId] = useState('hydrochloric-acid');
  const blocked = useLabStore((state) => needsDisconnection(state, selectedVesselId, 'add', substanceId));
  const [amountMol, setAmountMol] = useState('0.1');
  const [volumeMl, setVolumeMl] = useState('10');
  const definition = substanceById.get(substanceId);
  const hasVolume = definition?.phase === 'aqueous' || definition?.phase === 'solution' || definition?.phase === 'liquid';
  const hasConcentration = Boolean(definition?.concentrationOptions?.length);
  const [concentrationTier, setConcentrationTier] = useState<ConcentrationTier>('dilute');
  const addMaterial = () => {
    if (!definition) return;
    startFreeAddition({
      substanceId,
      amountMol: Number(amountMol),
      volumeMl: hasVolume ? Number(volumeMl) : 0,
      solventId: definition.phase === 'aqueous' || definition.phase === 'solution' ? 'water' : undefined,
      solventAmountMol: definition.phase === 'aqueous' || definition.phase === 'solution' ? Number(volumeMl) / 18 : undefined,
      concentrationTier: hasConcentration ? concentrationTier : undefined,
      targetVesselId: selectedVesselId,
    });
  };
  return <section className="free-addition-panel" aria-labelledby="free-addition-title">
    <div className="panel-kicker">自由取料</div>
    <h2 id="free-addition-title">向容器投放物质</h2>
    <p className="panel-copy">从物质库选择试剂，投放完成后由条件引擎判断反应或物理变化。</p>
    <div className="free-addition-grid">
      <label><span>目标容器</span><select value={selectedVesselId} onChange={(event) => setSelectedVessel(event.target.value)}><option value="beakerA">烧杯 A</option><option value="flaskB">锥形瓶 B</option></select></label>
      <label className="free-addition-wide"><span>物质</span><select aria-label="自由投料物质" value={substanceId} onChange={(event) => { setSubstanceId(event.target.value); const next = substanceById.get(event.target.value); setConcentrationTier(next?.defaultConcentrationTier ?? 'dilute'); }}>
        {substanceCatalog.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.formula}</option>)}
      </select></label>
      <label><span>物质的量 mol</span><input aria-label="投放物质的量" type="number" min="0.001" step="0.01" value={amountMol} onChange={(event) => setAmountMol(event.target.value)} /></label>
      <label><span>溶液体积 mL</span><input aria-label="投放溶液体积" type="number" min="0" step="1" value={volumeMl} disabled={!hasVolume} onChange={(event) => setVolumeMl(event.target.value)} /></label>
      {hasConcentration ? <label><span>浓度</span><select value={concentrationTier} onChange={(event) => setConcentrationTier(event.target.value as ConcentrationTier)}><option value="dilute">稀</option><option value="concentrated">浓</option></select></label> : null}
    </div>
    <button type="button" className="run-free-addition" disabled={!!activeOperation || !!blocked} onClick={addMaterial}>{activeOperation ? '操作动画进行中…' : blocked ? '请先断开导管并拔塞' : '取料并投放'}</button>
  </section>;
}

function App() {
  const operationLog = useLabStore((state) => state.operationLog);
  const reactionLog = useLabStore((state) => state.reactionRunLog);
  const decision = useLabStore((state) => state.reactionDecision);
  const vessels = useLabStore((state) => state.vessels);
  const scenarioId = useLabStore((state) => state.reactionScenarioId);
  const selectScenario = useLabStore((state) => state.selectReactionScenario);
  const [lightTone, setLightTone] = useState<'cool' | 'warm'>('cool');
  const [dark, setDark] = useState(false);
  const theme = dark ? 'dark' : lightTone;
  const scenario = scenarioId ? reactionScenarioById.get(scenarioId) : undefined;
  return <main className={`open-lab-shell theme-${theme}`}>
    <header className="app-header">
      <div className="brand-lockup"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 28 30" fill="none"><path d="M9 3h10M11 3v9L4 23q-1.5 4 3 4h14q4.5 0 3-4l-7-11V3" stroke="currentColor" strokeWidth="2.15" strokeLinejoin="round" strokeLinecap="round"/><path d="M9.5 17Q14 15 19 18l4 7H5.5Z" fill="currentColor"/><circle cx="14" cy="12" r="1.25" fill="currentColor"/></svg></span><h1>反应场</h1></div>
      <label className="scenario-picker">
        <span>实验</span>
        <select aria-label="选择实验场景" value={scenarioId ?? ''} onChange={(event) => selectScenario(reactionScenarioById.get(event.target.value as NonNullable<typeof scenarioId>)?.id ?? null)}>
          <option value="">自由实验</option>
          {groups.map((group) => <optgroup key={group} label={group}>{reactionScenarioCatalog.filter((item) => guides[item.id].group === group)
            .map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}
        </select>
      </label>
      <div className="theme-switch" role="group" aria-label="实验室色调">
        {(['warm', 'cool'] as const).map((tone) => <button key={tone} type="button" aria-pressed={theme === tone}
          onClick={() => { setLightTone(tone); setDark(false); }} aria-label={tone === 'warm' ? '柔和暖灰白' : '冷调浅灰白'}>
          <i className={'swatch ' + tone} />{tone === 'warm' ? '暖灰' : '冷灰'}</button>)}
        <button type="button" className="theme-toggle" aria-pressed={dark} onClick={() => setDark(!dark)}
          aria-label={dark ? '切换浅色主题' : '切换深色主题'}><i className="swatch dark" />深色</button>
      </div>
    </header>
    <section className={scenario ? 'workspace is-guided' : 'workspace'} aria-label="实验工作区">
      <div className="scene-panel"><LabCanvas theme={theme} /></div>
      <aside className="side-panel" key={scenarioId ?? 'free'} aria-label="实验操作和读数">
        {scenario ? <ExperimentPanel scenario={scenario} /> : <>
          <OperationPanel />
          <FreeAdditionPanel />
          {decision && <section className="reaction-panel" aria-label="反应观察"><ReactionDecisionView decision={decision} /></section>}
        </>}
        <section className="monitor-panel" aria-labelledby="monitor-title"><h2 id="monitor-title">容器读数 <small>教学模拟</small></h2>{Object.keys(vessels).map((id) => <VesselReadout key={id} vesselId={id} />)}</section>
      </aside>
    </section>
    <section className="log-panel" aria-label="实验记录"><h2>实验记录</h2><div className="log-list">
      {!operationLog.length && !reactionLog.length && <span className="muted">尚无操作记录</span>}
      {operationLog.map((record) => <div className="log-item" key={record.id}><b>{record.at}</b><span>{record.message}</span><small>{vessels[record.vesselId]?.label}</small></div>)}
      {reactionLog.map((record) => <div className="log-item" key={record.id}><b>{record.at}</b><span>{record.label}　{doseText(record.operation)}<small className="record-result">{record.result}</small></span><small>{record.deviation ? '偏差操作' : '已完成'}</small></div>)}
    </div></section>
  </main>;
}

export default App;
