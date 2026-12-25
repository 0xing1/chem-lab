
    'use strict';

    const database = JSON.parse(document.getElementById('lab-data').textContent);
    const { particles, reagents, rules, scenarios, modules, curriculumChapters = [], equations = [], experiments = [] } = database;
    const topics = modules.flatMap(module => module.topics.map(topic => ({ ...topic, module: module.id })));
    const reagentFor = new Map(reagents.map(reagent => [reagent.id, reagent]));
    const ruleFor = new Map(rules.map(rule => [rule.id, rule]));
    const scenarioFor = new Map(scenarios.map(scenario => [scenario.id, scenario]));
    const topicFor = new Map(topics.map(topic => [topic.id, topic]));
    const equationForId = new Map(equations.map(equation => [equation.id, equation]));
    const experimentFor = new Map(experiments.map(experiment => [experiment.id, experiment]));

    const ABSENT = 1e-7;
    const MAX_DOSE = 5;
    const MAX_LIQUID = 38;
    const FORMAT = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });

    const {
      amountIn,
      hasParticle,
      elementAndChargeTotals,
      inspectDatabase,
      shiftAmount,
      resolveMixture,
      dropOpenVesselGas,
      emptyVessel,
      addParticles,
      prepareSample,
      notModelledTogether,
      paperReading,
      indicatorReading,
      solidsIn,
      describeVessel,
      supportedUnchanged,
      makeAddition,
      particleLabel,
      equationSide,
      equationFor,
      vesselSignature,
      challengeHasEvidence
    } = globalThis.chemistry;
    const {
      commitSessionHistory,
      formatSessionTime,
      popSessionHistory
    } = globalThis.session;
    const {
      PERSISTENCE_SCHEMA_VERSION,
      readSession,
      writeSession,
      clearSession
    } = globalThis.persistence;
    const {
      experimentActionFor,
      applyExperimentActionFlags,
      makeExperimentActionEvidence
    } = globalThis.experimentActions;
    const {
      APPARATUS_CATALOG,
      createApparatusState,
      apparatusName,
      isApparatusState,
      isApparatusLog
    } = globalThis.apparatus;

    inspectDatabase();

    const byId = id => document.getElementById(id);
    const sides = ['a', 'b'];
    const targets = Object.fromEntries([...document.querySelectorAll('.target')].map(target => [target.dataset.side, target]));
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const narrowScreen = window.matchMedia('(max-width: 767px)');
    const categories = [
      { id: 'all', name: '全部' }, { id: 'solution', name: '溶液' },
      { id: 'solid', name: '固体' }, { id: 'indicator', name: '指示剂' }
    ];
    const state = {
      scenario: null, vessels: null, selection: 'water', amount: 1, active: 'a', past: [],
      pending: null, report: 'observations', focused: null, choice: null,
      filter: 'all', module: 'all', book: 'all', chapter: 'all',
      experiment: experiments[0] ?? null, experimentStep: 0, experimentFocus: null,
      experimentHistory: [], experimentBenchEntries: [],
      experimentVessels: { a: emptyVessel(), b: emptyVessel() }, experimentSide: 'a',
      experimentReagent: experiments[0]?.reagentIds?.[0] ?? 'water', experimentAmount: 1,
      experimentLiveFeedback: '', experimentActionEvidence: null,
      experimentFlags: { prepared: false, heated: false, powered: false, separated: false, structure: false },
      apparatus: createApparatusState(), apparatusSelection: null, apparatusLog: [], draggingApparatus: null,
      actionSequence: 0, undoStack: [],
      experimentBook: 'all', experimentChapter: 'all', experimentSearch: '', equationSearch: '', view: 'lab'
    };
    const contentVersion = database.contentVersion;
    let persistenceReady = false;
    let persistenceStorage = null;

    function getPersistenceStorage() {
      if (persistenceStorage !== null) return persistenceStorage;
      try {
        persistenceStorage = window.localStorage;
      } catch {
        persistenceStorage = false;
      }
      return persistenceStorage || null;
    }

    function persistenceStatus(text) {
      const status = byId('session-status');
      if (status) status.textContent = text;
    }

    function isObject(value) {
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    }

    function isVesselState(value) {
      return isObject(value) && isObject(value.mixture) &&
        Object.values(value.mixture).every(amount => typeof amount === 'number' && Number.isFinite(amount)) &&
        typeof value.liquid === 'number' && Number.isFinite(value.liquid) && value.liquid >= 0 &&
        typeof value.indicator === 'boolean' && (value.paper === null || typeof value.paper === 'string') &&
        Array.isArray(value.additions) && value.additions.every(id => typeof id === 'string');
    }

    function isReactionEntry(value) {
      return isObject(value) && Number.isInteger(value.id) &&
        (value.kind === 'add' || value.kind === 'ph') && isSide(value.side) &&
        isVesselState(value.before) && isVesselState(value.after) &&
        Array.isArray(value.events) && value.events.every(event => isObject(event) && typeof event.id === 'string' &&
          typeof event.extent === 'number' && Number.isFinite(event.extent)) &&
        typeof value.gas === 'number' && Number.isFinite(value.gas) &&
        typeof value.unknown === 'boolean' && typeof value.comment === 'string';
    }

    function isSide(value) {
      return value === 'a' || value === 'b';
    }

    function isLabCoreState(value) {
      return isObject(value) && isObject(value.vessels) && isVesselState(value.vessels.a) && isVesselState(value.vessels.b) &&
        Array.isArray(value.past) && value.past.every(isReactionEntry) && isSide(value.active) &&
        Number.isInteger(value.amount) && value.amount >= 1 && typeof value.selection === 'string' &&
        (value.report === 'observations' || value.report === 'equations') &&
        (value.focused === null || Number.isInteger(value.focused)) &&
        (value.choice === null || Number.isInteger(value.choice)) && isApparatusState(value.apparatus) &&
        (value.apparatusSelection === null || typeof value.apparatusSelection === 'string') &&
        isApparatusLog(value.apparatusLog) && Number.isInteger(value.actionSequence) && value.actionSequence >= 0;
    }

    function isValidPersistedLab(value) {
      if (!isObject(value) || typeof value.scenarioId !== 'string' || !scenarioFor.has(value.scenarioId) ||
        !isLabCoreState(value) || !Array.isArray(value.undoStack) || typeof value.filter !== 'string' ||
        typeof value.module !== 'string' || typeof value.book !== 'string' || typeof value.chapter !== 'string' ||
        typeof value.equationSearch !== 'string') return false;
      return value.undoStack.every(item => isObject(item) && typeof item.label === 'string' &&
        isObject(item.stamp) && Number.isInteger(item.stamp.sequence) && typeof item.stamp.at === 'string' &&
        isLabCoreState(item.snapshot));
    }

    function isExperimentHistoryEntry(value) {
      return isObject(value) && Number.isInteger(value.index) && isObject(value.step) &&
        typeof value.observation === 'string' && isObject(value.vessels) &&
        isVesselState(value.vessels.a) && isVesselState(value.vessels.b) && isObject(value.flags);
    }

    function isExperimentActionEvidence(value) {
      return value === null || (isObject(value) && experimentActionFor(value.action) &&
        typeof value.kind === 'string' && typeof value.label === 'string' &&
        Number.isInteger(value.stepIndex) && value.stepIndex >= 0 && typeof value.text === 'string');
    }

    function isValidPersistedExperiment(value) {
      if (!isObject(value) || (value.experimentId !== null && !experimentFor.has(value.experimentId)) ||
        !Number.isInteger(value.step) || value.step < 0 || (value.focus !== null && !Number.isInteger(value.focus)) ||
        !Array.isArray(value.history) || !value.history.every(isExperimentHistoryEntry) ||
        !Array.isArray(value.benchEntries) || !isObject(value.vessels) || !isVesselState(value.vessels.a) ||
        !isVesselState(value.vessels.b) || !isSide(value.side) || typeof value.reagent !== 'string' ||
        !reagentFor.has(value.reagent) || !Number.isInteger(value.amount) || value.amount < 1 ||
        typeof value.liveFeedback !== 'string' || !isObject(value.flags) ||
        !Object.values(value.flags).every(flag => typeof flag === 'boolean') ||
        !isExperimentActionEvidence(value.actionEvidence ?? null) || typeof value.book !== 'string' ||
        typeof value.chapter !== 'string' || typeof value.search !== 'string') return false;
      const experiment = value.experimentId ? experimentFor.get(value.experimentId) : null;
      return (!experiment || value.step <= experiment.steps.length) &&
        value.benchEntries.every(entry => isObject(entry) && isSide(entry.side) &&
          isVesselState(entry.before) && isVesselState(entry.after) && typeof entry.comment === 'string');
    }

    function buildSessionSnapshot() {
      return {
        schemaVersion: PERSISTENCE_SCHEMA_VERSION,
        contentVersion,
        view: state.view,
        lab: {
          scenarioId: state.scenario.id,
          vessels: structuredClone(state.vessels),
          past: structuredClone(state.past),
          active: state.active,
          amount: state.amount,
          selection: state.selection,
          report: state.report,
          focused: state.focused,
          choice: state.choice,
          apparatus: structuredClone(state.apparatus),
          apparatusSelection: state.apparatusSelection,
          apparatusLog: structuredClone(state.apparatusLog),
          actionSequence: state.actionSequence,
          undoStack: structuredClone(state.undoStack),
          filter: state.filter,
          module: state.module,
          book: state.book,
          chapter: state.chapter,
          equationSearch: state.equationSearch
        },
        experiment: {
          experimentId: state.experiment?.id ?? null,
          step: state.experimentStep,
          focus: state.experimentFocus,
          history: structuredClone(state.experimentHistory),
          benchEntries: structuredClone(state.experimentBenchEntries),
          vessels: structuredClone(state.experimentVessels),
          side: state.experimentSide,
          reagent: state.experimentReagent,
          amount: state.experimentAmount,
          liveFeedback: state.experimentLiveFeedback,
          actionEvidence: structuredClone(state.experimentActionEvidence),
          flags: { ...state.experimentFlags },
          book: state.experimentBook,
          chapter: state.experimentChapter,
          search: state.experimentSearch
        }
      };
    }

    function persistSession() {
      if (!persistenceReady || state.pending || !state.scenario) return;
      const storage = getPersistenceStorage();
      if (!storage) {
        persistenceStatus('离线可用 · 浏览器未启用会话保存');
        return;
      }
      try {
        if (writeSession(storage, buildSessionSnapshot())) persistenceStatus('离线可用 · 会话已保存');
        else persistenceStatus('离线可用 · 本次未保存会话');
      } catch {
        persistenceStatus('离线可用 · 本次未保存会话');
      }
    }

    function restorePersistedSession() {
      const storage = getPersistenceStorage();
      if (!storage) {
        persistenceStatus('离线可用 · 浏览器未启用会话保存');
        return;
      }
      const result = readSession(storage, contentVersion);
      if (result.reason === 'missing') return;
      if (result.reason !== 'ok' || !isValidPersistedLab(result.snapshot.lab) || !isValidPersistedExperiment(result.snapshot.experiment)) {
        clearSession(storage);
        persistenceStatus('离线可用 · 已丢弃无效会话');
        return;
      }
      const snapshot = result.snapshot;
      const lab = snapshot.lab;
      const experimentState = snapshot.experiment;
      state.scenario = scenarioFor.get(lab.scenarioId);
      state.vessels = structuredClone(lab.vessels);
      state.past = structuredClone(lab.past);
      state.active = lab.active;
      state.amount = lab.amount;
      state.selection = lab.selection;
      state.report = lab.report;
      state.focused = lab.focused;
      state.choice = lab.choice;
      state.apparatus = structuredClone(lab.apparatus);
      state.apparatusSelection = lab.apparatusSelection;
      state.apparatusLog = structuredClone(lab.apparatusLog);
      state.actionSequence = lab.actionSequence;
      state.undoStack = structuredClone(lab.undoStack);
      state.filter = lab.filter;
      state.module = lab.module;
      state.book = lab.book;
      state.chapter = lab.chapter;
      state.equationSearch = lab.equationSearch;
      state.experiment = experimentState.experimentId ? experimentFor.get(experimentState.experimentId) : null;
      state.experimentStep = experimentState.step;
      state.experimentFocus = experimentState.focus;
      state.experimentHistory = structuredClone(experimentState.history);
      state.experimentBenchEntries = structuredClone(experimentState.benchEntries);
      state.experimentVessels = structuredClone(experimentState.vessels);
      state.experimentSide = experimentState.side;
      state.experimentReagent = experimentState.reagent;
      state.experimentAmount = experimentState.amount;
      state.experimentLiveFeedback = experimentState.liveFeedback;
      const restoredHistory = experimentState.history.at(-1);
      state.experimentActionEvidence = structuredClone(experimentState.actionEvidence ??
        (restoredHistory ? makeExperimentActionEvidence(restoredHistory.step.action, restoredHistory.index, restoredHistory.observation) : null));
      state.experimentFlags = { ...experimentState.flags };
      state.experimentBook = experimentState.book;
      state.experimentChapter = experimentState.chapter;
      state.experimentSearch = experimentState.search;
      state.view = snapshot.view;
      state.pending = null;
      state.draggingApparatus = null;
      byId('stage-title').textContent = state.scenario.title;
      byId('stage-description').textContent = state.scenario.description;
      byId('bench-mode').textContent = state.scenario.tag;
      byId('stage-message').textContent = '已恢复上次本地会话。';
      setPressed(byId('scenario-list'), 'scenario', state.scenario.id);
      byId('reagent-search').value = '';
      renderCabinet();
      updateLab();
      renderLibrary();
      renderExperiments();
      renderEquations();
      openView(state.view);
      persistenceStatus('离线可用 · 已恢复本地会话');
    }

    function clearPersistedSession() {
      const storage = getPersistenceStorage();
      if (storage) clearSession(storage);
      persistenceReady = false;
      state.view = 'lab';
      setScenario('carbonate');
      setExperiment(experiments[0]?.id);
      openView('lab');
      persistenceReady = true;
      persistSession();
      persistenceStatus('离线可用 · 已清除本地会话');
    }
    const legacyChapterById = {
      classify: 'b1c1', ions: 'b1c1', precipitate: 'b1c1', redox: 'b1c1', experiment: 'b1c1',
      moles: 'b1c2', sodium: 'b1c2', halogen: 'b1c2', 'iron-topic': 'b1c3', period: 'b1c4',
      'energy-intro': 'b2c6', 'cell-intro': 'b2c6', 'rate-intro': 'b2c6', 's-n': 'b2c5',
      silicon: 'b2c5', alloy: 'b1c3', 'organic-intro': 'b2c7', nutrition: 'b2c7',
      enthalpy: 's1c1', kinetics: 's1c2', equilibrium: 's1c2', shift: 's1c2',
      'acid-base': 's1c3', titration: 's1c3', hydrolysis: 's1c3', solubility: 's1c3',
      electrochem: 's1c4', corrosion: 's1c4', orbitals: 's2c1', 'periodic-deep': 's2c1',
      bonds: 's2c2', shapes: 's2c2', polarity: 's2c2', coordination: 's2c2',
      crystals: 's2c3', 'crystal-types': 's2c3', groups: 's3c1', isomer: 's3c1',
      'structure-methods': 's3c1', hydrocarbons: 's3c2', 'alcohol-phenol': 's3c3',
      carbonyl: 's3c3', ester: 's3c3', 'bio-molecules': 's3c4', polymers: 's3c5',
    };
    const curriculumById = new Map(curriculumChapters.map(chapter => [chapter.id, chapter]));
    for (const item of topics) {
      const chapterId = item.chapter ?? legacyChapterById[item.id];
      const chapter = curriculumById.get(chapterId);
      if (!chapter) continue;
      item.chapter = chapter.id;
      item.chapterName = chapter.name;
      item.book = chapter.book;
    }
    const courseBooks = [...new Set(curriculumChapters.map(chapter => chapter.book))];

    function makeElement(tag, className, content) {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (content) element.textContent = content;
      return element;
    }

    function makeButton(content, className, datasetKey, id) {
      const button = makeElement('button', className, content);
      button.type = 'button';
      if (datasetKey) button.dataset[datasetKey] = id;
      return button;
    }

    function focusElement(element) {
      if (!(element instanceof HTMLElement) || element.hidden || element.closest('[hidden]')) return false;
      element.focus({ preventScroll: true });
      return document.activeElement === element;
    }

    function focusDataButton(containerId, datasetKey, value) {
      const container = byId(containerId);
      if (!container) return false;
      const button = [...container.querySelectorAll('button')].find(item => item.dataset[datasetKey] === value);
      return focusElement(button);
    }

    function focusViewHeading(name) {
      const headingId = { lab: 'lab-title', library: 'library-title', experiments: 'experiments-title', equations: 'equations-title' }[name];
      if (headingId) focusElement(byId(headingId));
    }

    function focusExperimentSelection(id) {
      return focusDataButton('experiment-list', 'experiment', id);
    }

    function focusExperimentStep(index) {
      return focusDataButton('experiment-detail', 'experimentStep', String(index));
    }

    function focusExperimentControl(datasetKey, value) {
      const container = byId('experiment-detail')?.querySelector('.experiment-controls');
      if (!container) return false;
      const button = [...container.querySelectorAll('button')].find(item => item.dataset[datasetKey] === value);
      return focusElement(button);
    }

    function setPressed(container, key, selected) {
      for (const button of container.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset[key] === selected));
      }
    }

    function searchKey(value) {
      return value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    }

    function renderCabinet() {
      const query = searchKey(byId('reagent-search').value);
      const filtered = reagents.filter(reagent => (state.filter === 'all' || reagent.kind === state.filter) &&
        searchKey(reagent.name + reagent.formula).includes(query));
      const countLabel = filtered.length + ' 种';
      byId('reagent-count').textContent = countLabel;
      byId('reagent-count-drawer').textContent = countLabel;
      setPressed(byId('reagent-filters'), 'filter', state.filter);
      const list = byId('reagent-list');
      const tiles = filtered.map(reagent => {
        const button = makeButton('', 'reagent', 'reagent', reagent.id);
        button.draggable = true;
        const bottle = makeElement('span', 'mini-bottle');
        bottle.setAttribute('aria-hidden', 'true');
        bottle.style.setProperty('--bottle', reagent.color);
        const formula = makeElement('span', 'formula', reagent.formula);
        button.append(bottle, makeElement('strong', '', reagent.name), formula);
        return button;
      });
      list.replaceChildren(...(tiles.length ? tiles : [makeElement('p', 'quiet', '试剂柜暂未找到该名称或化学式。')]));
      setPressed(list, 'reagent', state.selection);
    }

    function visualModel(vessel) {
      const { liquid, mixture } = vessel;
      const solids = solidsIn(vessel);
      const representative = solids.find(([id]) => id === 'copper') ?? solids.slice().sort((first, second) => second[1] - first[1])[0];
      const amountOfSolids = solids.reduce((total, [, count]) => total + count, 0);
      let tone = '#8ac7da68';
      if (indicatorReading(vessel) === '酚酞显粉红色') tone = '#ea73bca6';
      else if (hasParticle(mixture, 'cu')) tone = '#3fafe1b0';
      else if (hasParticle(mixture, 'fe3')) tone = '#e2b968a3';
      else if (hasParticle(mixture, 'fe2')) tone = '#a1d3aa81';
      return {
        level: liquid ? Math.min(83, 14 + Math.sqrt(liquid) * 22) : 0,
        tone,
        sediment: representative ? particles[representative[0]].color : '#eaf2f3',
        deposit: amountOfSolids ? Math.min(32, 4 + Math.sqrt(amountOfSolids) * 11) : 0,
        cloud: liquid && solids.some(([id]) => particles[id].precipitate) ? .38 : 0
      };
    }

    function drawVessel(side, from, to, progress, entry) {
      const target = targets[side];
      const shape = target.querySelector('.vessel');
      const before = visualModel(from);
      const after = from === to ? before : visualModel(to);
      const blend = (left, right) => left + (right - left) * progress;
      const level = blend(before.level, after.level);
      const sediment = blend(before.deposit, after.deposit);
      shape.style.setProperty('--level', level + '%');
      shape.style.setProperty('--liquid-visible', level > 0 ? '1' : '0');
      shape.style.setProperty('--liquid', progress < .32 ? before.tone : after.tone);
      shape.style.setProperty('--solid', progress < .28 && before.deposit ? before.sediment : after.sediment);
      shape.style.setProperty('--solid-height', sediment + '%');
      shape.style.setProperty('--solid-visible', String(Math.min(1, sediment / 10)));
      shape.style.setProperty('--cloud-visible', String(blend(before.cloud, after.cloud)));
      target.dataset.gas = String(Boolean(entry && entry.gas > ABSENT && progress > .1 && progress < .99));
      target.dataset.drop = String(Boolean(entry && entry.kind === 'add' &&
        reagentFor.get(entry.reagent).kind !== 'solid' && progress < .36));
      const paperColors = { '酸性': '#db725a', '接近中性': '#7fa64c', '碱性': '#557dcc', '弱碱性': '#5198a9' };
      const reading = progress >= .5 ? to.paper : from.paper;
      target.dataset.paper = String(Boolean(reading) || Boolean(entry?.kind === 'ph' && progress >= .18));
      target.style.setProperty('--paper-tone', paperColors[reading] ?? '#e1c777');
    }

    function apparatusIdFromEvent(event) {
      if (!event.dataTransfer) return null;
      if (event.dataTransfer.types.includes('text/x-chem-apparatus') && state.apparatus[state.draggingApparatus]) return state.draggingApparatus;
      const custom = event.dataTransfer.getData('text/x-chem-apparatus');
      if (state.apparatus[custom]) return custom;
      const plain = event.dataTransfer.getData('text/plain') || '';
      const id = plain.startsWith('apparatus:') ? plain.slice('apparatus:'.length) : '';
      return state.apparatus[id] ? id : null;
    }

    function captureLabSnapshot() {
      return {
        vessels: structuredClone(state.vessels),
        past: structuredClone(state.past),
        apparatus: structuredClone(state.apparatus),
        apparatusLog: structuredClone(state.apparatusLog),
        active: state.active,
        amount: state.amount,
        selection: state.selection,
        focused: state.focused,
        choice: state.choice,
        report: state.report,
        apparatusSelection: state.apparatusSelection,
        actionSequence: state.actionSequence
      };
    }

    function commitLabAction(snapshot, label) {
      const committed = commitSessionHistory(state.undoStack, state.actionSequence, label, snapshot);
      state.undoStack = committed.history;
      state.actionSequence = committed.stamp.sequence;
      return committed.stamp;
    }

    function restoreLabSnapshot(snapshot) {
      state.vessels = structuredClone(snapshot.vessels);
      state.past = structuredClone(snapshot.past);
      state.apparatus = structuredClone(snapshot.apparatus);
      state.apparatusLog = structuredClone(snapshot.apparatusLog);
      state.active = snapshot.active;
      state.amount = snapshot.amount;
      state.selection = snapshot.selection;
      state.focused = snapshot.focused;
      state.choice = snapshot.choice;
      state.report = snapshot.report;
      state.apparatusSelection = snapshot.apparatusSelection;
      state.actionSequence = snapshot.actionSequence;
      renderCabinet();
    }

    function predictedSessionTime() {
      return formatSessionTime(state.actionSequence + 1);
    }

    function apparatusRecord(id, comment, side = null, action = '操作') {
      const sequence = state.actionSequence + 1;
      state.apparatusLog.push({ id, name: apparatusName(id), side, action, comment, sequence, at: predictedSessionTime() });
      byId('stage-message').textContent = comment;
      const status = byId('apparatus-status');
      if (status) status.textContent = comment;
    }

    function apparatusInstance(id, className, label, side = null) {
      const button = makeElement('button', 'apparatus-instance ' + className);
      button.type = 'button';
      button.draggable = true;
      button.dataset.apparatus = id;
      if (side) button.dataset.side = side;
      button.setAttribute('aria-label', label);
      return button;
    }

    function apparatusVisual(id, lit = false) {
      const art = makeElement('span', 'apparatus-art');
      const markup = {
        'test-tube': '<span class="test-tube-glass"><i></i></span>',
        burette: '<span class="burette-glass"><i></i></span>',
        lamp: '<span class="lamp-body"><i class="lamp-flame"></i></span>',
        tube: '<span class="tube-art"><i></i></span>',
        balance: '<span class="balance-art"><i></i></span>'
      }[id] || '';
      art.innerHTML = markup;
      art.classList.toggle('is-lit', id === 'lamp' && lit);
      return art;
    }

    function renderApparatus() {
      const placed = byId('apparatus-placed');
      const dock = byId('apparatus-dock');
      if (!placed || !dock) return;
      for (const button of dock.querySelectorAll('[data-apparatus]')) {
        const item = state.apparatus[button.dataset.apparatus];
        button.classList.toggle('is-placed', Boolean(item?.placed));
        button.classList.toggle('is-selected', state.apparatusSelection === button.dataset.apparatus);
        button.setAttribute('aria-pressed', String(state.apparatusSelection === button.dataset.apparatus));
      }
      placed.replaceChildren();
      const testTube = state.apparatus['test-tube'];
      if (testTube.placed) {
        const instance = apparatusInstance('test-tube', 'test-tube-instance', '试管，' + testTube.side.toUpperCase() + ' 杯样本' + (testTube.sampled ? '，已取样。点击器材架卡片再次观察' : '，点击器材架卡片取样'), testTube.side);
        instance.append(apparatusVisual('test-tube'), makeElement('span', 'apparatus-instance-label', testTube.sampled ? '已取样' : '取样'));
        instance.classList.toggle('is-sampled', testTube.sampled);
        placed.append(instance);
      }
      const burette = state.apparatus.burette;
      if (burette.placed) {
        const instance = apparatusInstance('burette', 'burette-instance', '滴定管，定位到 ' + burette.side.toUpperCase() + ' 杯，已滴加 ' + burette.drops + ' 次。点击器材架卡片继续滴加', burette.side);
        instance.append(apparatusVisual('burette'), makeElement('span', 'apparatus-instance-label', '滴加 ' + burette.drops + ' 次'));
        placed.append(instance);
      }
      const lamp = state.apparatus.lamp;
      if (lamp.placed) {
        const instance = apparatusInstance('lamp', 'lamp-instance', '酒精灯，位于 ' + lamp.side.toUpperCase() + ' 杯下方。点击器材架卡片' + (lamp.lit ? '熄灭' : '点燃'), lamp.side);
        instance.append(apparatusVisual('lamp', lamp.lit), makeElement('span', 'apparatus-instance-label', lamp.lit ? '加热中' : '点击点燃'));
        instance.classList.toggle('is-lit', lamp.lit);
        placed.append(instance);
      }
      const tube = state.apparatus.tube;
      if (tube.connected) {
        const bridge = apparatusInstance('tube', 'tube-bridge', tube.flowing ? '导管已连接，气体传输演示中，点击暂停' : '导管已连接 ' + tube.from.toUpperCase() + ' 杯与 ' + tube.to.toUpperCase() + ' 杯，点击开始传输');
        bridge.classList.toggle('is-flowing', tube.flowing);
        bridge.append(apparatusVisual('tube'), makeElement('span', 'apparatus-instance-label', tube.flowing ? '气体传输' : '已连接'));
        placed.append(bridge);
      } else if (tube.placed && tube.from) {
        const loose = apparatusInstance('tube', 'tube-loose-instance', '导管一端已定位到 ' + tube.from.toUpperCase() + ' 杯，拖到另一只杯完成连接', tube.from);
        loose.append(apparatusVisual('tube'), makeElement('span', 'apparatus-instance-label', '连接另一端'));
        placed.append(loose);
      }
      const balance = state.apparatus.balance;
      if (balance.placed) {
        const instance = apparatusInstance('balance', 'balance-instance', '天平，点击器材架卡片记录定性称量动作' + (balance.reading ? '，' + balance.reading : ''), balance.side);
        instance.append(apparatusVisual('balance'), makeElement('span', 'apparatus-instance-label', balance.reading || '点击称量'));
        instance.classList.toggle('is-measured', balance.measured);
        placed.append(instance);
      }
      const status = byId('apparatus-status');
      if (status && !state.apparatusLog.length) status.textContent = '拖动器材到 A / B 反应舱，或点击器材后点击目标';
    }

    function placeApparatus(id, side = state.active) {
      if (state.pending || !state.apparatus[id]) return;
      const undoSnapshot = captureLabSnapshot();
      const item = state.apparatus[id];
      const targetSide = side === 'b' ? 'b' : 'a';
      if (id === 'tube') {
        if (!item.placed) {
          item.placed = true; item.from = targetSide; item.to = null; item.connected = false; item.flowing = false;
          apparatusRecord(id, '导管一端已定位到 ' + targetSide.toUpperCase() + ' 杯。再拖到另一只杯完成连接。', targetSide, '定位');
        } else if (!item.connected && item.from !== targetSide) {
          item.to = targetSide; item.connected = true; item.flowing = false;
          apparatusRecord(id, '导管已连接 ' + item.from.toUpperCase() + ' 杯与 ' + item.to.toUpperCase() + ' 杯。点击导管可开始气体传输演示。', targetSide, '连接');
        } else if (item.connected) {
          item.from = targetSide; item.to = null; item.connected = false; item.flowing = false;
          apparatusRecord(id, '导管已重新定位到 ' + targetSide.toUpperCase() + ' 杯，等待连接另一端。', targetSide, '重定位');
        } else {
          byId('stage-message').textContent = '导管需要拖到另一只杯，才能形成气路。';
          return;
        }
      } else {
        const firstPlacement = !item.placed;
        item.placed = true; item.side = targetSide;
        if (firstPlacement && id === 'test-tube') item.sampled = false;
        if (firstPlacement && id === 'burette') item.drops = 0;
        if (firstPlacement && id === 'lamp') item.lit = false;
        if (firstPlacement && id === 'balance') { item.measured = false; item.reading = ''; }
        const copy = {
          'test-tube': '试管已放入 ' + targetSide.toUpperCase() + ' 杯位置。点击器材架中的试管卡片取样，或配合酒精灯观察加热。',
          burette: '滴定管已定位到 ' + targetSide.toUpperCase() + ' 杯。点击器材架中的滴定管卡片，可逐滴加入当前选中的溶液。',
          lamp: '酒精灯已放到 ' + targetSide.toUpperCase() + ' 杯下方。点击器材架中的酒精灯卡片点燃或熄灭。',
          balance: '天平已进入工作区。点击器材架中的天平卡片记录定性称量动作，当前不提供质量数值。'
        }[id];
        apparatusRecord(id, copy, targetSide, firstPlacement ? '放置' : '移动');
      }
      state.active = targetSide;
      state.apparatusSelection = null;
      commitLabAction(undoSnapshot, '放置' + apparatusName(id));
      renderStage();
      renderControls();
      renderApparatus();
      renderReport();
      persistSession();
    }

    function useApparatus(id, side) {
      const item = state.apparatus[id];
      if (!item?.placed || state.pending) return;
      const targetSide = side || item.side || item.from || state.active;
      const undoSnapshot = captureLabSnapshot();
      state.active = targetSide;
      if (id === 'test-tube') {
        if (!state.vessels[targetSide].liquid) {
          byId('stage-message').textContent = targetSide.toUpperCase() + ' 杯暂时没有液体样本，先加入溶液再取样。';
          return;
        }
        item.sampled = true;
        apparatusRecord(id, '试管已从 ' + targetSide.toUpperCase() + ' 杯取样。当前演示记录取样动作，不表示真实体积。', targetSide, '取样');
        commitLabAction(undoSnapshot, '使用试管');
        renderStage(); renderControls(); renderApparatus(); renderReport();
      } else if (id === 'burette') {
        const reagent = reagentFor.get(state.selection);
        const before = state.vessels[targetSide];
        if (!reagent || reagent.kind !== 'solution') {
          byId('stage-message').textContent = '滴定管只接收溶液试剂。请先在试剂柜选择酸、碱或其他溶液。';
          return;
        }
        if (before.liquid + 1 > MAX_LIQUID) {
          byId('stage-message').textContent = targetSide.toUpperCase() + ' 杯已接近演示容量，暂不继续滴加。';
          return;
        }
        const previousAmount = state.amount;
        state.amount = 1;
        runAddition(undoSnapshot);
        if (!state.pending) {
          state.amount = previousAmount;
          return;
        }
        state.amount = previousAmount;
        item.drops += 1;
        apparatusRecord(id, '滴定管向 ' + targetSide.toUpperCase() + ' 杯滴加 1 份 ' + reagent.name + '。累计滴加 ' + item.drops + ' 次。', targetSide, '滴加');
        renderControls(); renderApparatus(); renderReport();
      } else if (id === 'lamp') {
        item.lit = !item.lit;
        apparatusRecord(id, item.lit ? '酒精灯已点燃，' + targetSide.toUpperCase() + ' 杯进入加热演示状态。' : '酒精灯已熄灭，' + targetSide.toUpperCase() + ' 杯停止加热演示。', targetSide, item.lit ? '点燃' : '熄灭');
        commitLabAction(undoSnapshot, item.lit ? '点燃酒精灯' : '熄灭酒精灯');
        renderStage(); renderApparatus(); renderReport();
      } else if (id === 'tube') {
        if (!item.connected) {
          byId('stage-message').textContent = '导管还没有连接两只杯。先把另一端拖到另一个目标。';
          return;
        }
        item.flowing = !item.flowing;
        apparatusRecord(id, item.flowing ? '导管气体传输演示已开始。气体流动仅用于说明路径，不代表真实流量。' : '导管气体传输演示已暂停。', targetSide, item.flowing ? '传输' : '暂停');
        commitLabAction(undoSnapshot, item.flowing ? '开始导管传输' : '暂停导管传输');
        renderApparatus(); renderReport();
      } else if (id === 'balance') {
        item.measured = true; item.side = targetSide; item.reading = '已称量（定性）';
        apparatusRecord(id, '天平已放置并记录 ' + targetSide.toUpperCase() + ' 杯的称量动作。当前版本不提供质量数值，器材系统上线后接入真实称量模型。', targetSide, '称量');
        commitLabAction(undoSnapshot, '使用天平');
        renderApparatus(); renderReport();
      }
      persistSession();
    }



    function renderStage() {
      for (const side of sides) {
        const vessel = state.vessels[side];
        const target = targets[side];
        const group = state.scenario.groups[sides.indexOf(side)];
        const summary = describeVessel(vessel);
        target.setAttribute('aria-pressed', String(side === state.active));
        target.setAttribute('aria-label', '选择 ' + side.toUpperCase() + ' 杯，' + group + '，' + summary);
        target.querySelector('.sample-label').textContent = group;
        byId('visual-' + side).textContent = summary;
        const lamp = state.apparatus?.lamp;
        const tube = state.apparatus?.tube;
        target.dataset.heated = String(Boolean(lamp?.lit && lamp.side === side));
        target.dataset.tube = String(Boolean(tube?.connected && (tube.from === side || tube.to === side)));
        drawVessel(side, vessel, vessel, 1, null);
      }
      byId('reaction-progress').style.width = '0%';
    }

    function currentDose() {
      return reagentFor.get(state.selection).kind === 'indicator' ? 1 : state.amount;
    }

    function renderControls() {
      const reagent = reagentFor.get(state.selection);
      const dose = currentDose();
      const busy = Boolean(state.pending);
      const side = state.active.toUpperCase();
      byId('selected-reagent').textContent = reagent.name + '  ' + reagent.formula;
      byId('selected-hint').textContent = '当前投料到 ' + side + ' 杯';
      byId('amount').textContent = dose + ' 份';
      byId('less').disabled = busy || dose <= 1;
      byId('more').disabled = busy || reagent.kind === 'indicator' || dose >= MAX_DOSE;
      byId('add').textContent = '加入 ' + side + ' 杯';
      byId('ph').textContent = '用 pH 试纸测 ' + side + ' 杯';
      byId('add').disabled = busy;
      byId('ph').disabled = busy || !state.vessels[state.active].liquid;
      byId('undo').disabled = busy || !state.undoStack.length;
      byId('replay').disabled = busy || !state.past.length;
      byId('export').disabled = !state.past.length && !state.apparatusLog.length;
      byId('pause').hidden = !busy;
      byId('pause').textContent = state.pending?.paused ? '继续演示' : '暂停演示';
      for (const target of Object.values(targets)) target.setAttribute('aria-disabled', String(busy));
    }

    function entryTitle(entry) {
      const side = entry.side.toUpperCase() + ' 杯';
      if (entry.kind === 'ph') return side + '使用 pH 试纸';
      return side + '加入 ' + reagentFor.get(entry.reagent).name + ' · ' + entry.quantity + ' 份';
    }

    function appendParticles(list, vessel, title) {
      const content = Object.entries(vessel.mixture).filter(([id]) => particles[id].phase !== 'solvent');
      const section = makeElement('section', 'particles');
      section.append(makeElement('h3', 'detail-title', title));
      if (!content.length) section.append(makeElement('p', 'hint', vessel.liquid ? '当前样本以水为溶剂。' : '杯中暂无记录的粒子。'));
      else {
        const line = makeElement('div', 'particle-list');
        for (const [id, count] of content) line.append(makeElement('span', 'particle', particleLabel(id) + ' × ' + FORMAT.format(count)));
        section.append(line);
      }
      list.append(section);
    }

    function renderReport() {
      setPressed(document.querySelector('.record-tabs'), 'report', state.report);
      byId('observations').hidden = state.report !== 'observations';
      byId('equations').hidden = state.report !== 'equations';
      const entries = [...state.past].reverse();
      const records = byId('records');
      records.replaceChildren();
      for (const entry of entries) {
        const row = makeElement('li', 'record');
        if (entry.sequence) row.dataset.sequence = String(entry.sequence);
        if (entry.at) row.dataset.at = entry.at;
        row.append(makeButton(entryTitle(entry), '', 'entry', String(entry.id)),
          makeElement('p', entry.unknown ? 'unknown' : '', entry.comment));
        records.append(row);
      }
      for (const entry of [...state.apparatusLog].reverse()) {
        const row = makeElement('li', 'record apparatus-record');
        row.dataset.sequence = String(entry.sequence ?? '');
        row.dataset.at = entry.at ?? '';
        row.append(makeElement('strong', '', entry.name + ' · ' + (entry.side ? entry.side.toUpperCase() + ' 杯' : '工作区')),
          makeElement('p', '', entry.comment));
        records.append(row);
      }
      const opening = makeElement('li', 'record');
      opening.append(makeElement('p', '', state.scenario.ready));
      records.append(opening);

      const entry = entries.find(item => item.id === state.focused) ?? entries[0];
      const detail = byId('event-detail');
      detail.replaceChildren();
      const particleList = byId('particles');
      particleList.replaceChildren();
      if (!entry) {
        detail.append(makeElement('p', 'hint', '加入试剂后，结果会出现在这里。'));
        appendParticles(particleList, state.vessels[state.active], '当前 ' + state.active.toUpperCase() + ' 杯');
        return;
      }
      detail.append(makeElement('h3', 'detail-title', entryTitle(entry)));
      if (!entry.events.length) detail.append(makeElement('p', 'hint', entry.comment));
      for (const reaction of entry.events) {
        const rule = ruleFor.get(reaction.id);
        const block = makeElement('section', 'rule-detail');
        block.append(makeElement('h3', '', rule.name), makeElement('p', 'equation', equationFor(rule)),
          makeElement('p', '', rule.why), makeButton('查知识点', 'ghost topic-link', 'openTopic', rule.topic));
        block.lastChild.style.marginTop = '7px';
        detail.append(block);
      }
      if (entry.gas > ABSENT) detail.append(makeElement('p', 'hint', '气体按敞口容器处理，从杯中逸出。'));
      appendParticles(particleList, entry.before, '这一步之前');
      appendParticles(particleList, entry.after, '这一步之后');
    }

    function renderChallenge(message) {
      const challenge = byId('challenge');
      const scenario = state.scenario;
      challenge.hidden = !scenario.question;
      if (challenge.hidden) return;
      byId('challenge-title').textContent = scenario.question;
      byId('challenge-prompt').textContent = challengeHasEvidence(scenario, state.past) ? '观察记录已足够，选择由证据支持的结论。' : scenario.need;
      const choices = byId('choices');
      choices.replaceChildren(...scenario.choices.map((choice, index) => makeButton(choice, 'secondary', 'choice', String(index))));
      setPressed(choices, 'choice', state.choice === null ? null : String(state.choice));
      const feedback = byId('challenge-feedback');
      feedback.hidden = !message;
      feedback.textContent = message ?? '';
    }

    function showFeedback(text, index) {
      state.choice = index;
      const choices = byId('choices');
      setPressed(choices, 'choice', String(index));
      const feedback = byId('challenge-feedback');
      feedback.hidden = false;
      feedback.textContent = text;
      persistSession();
    }

    function updateLab() {
      renderStage();
      renderApparatus();
      renderControls();
      renderReport();
      renderChallenge();
    }

    function setScenario(id) {
      const scenario = scenarioFor.get(id);
      if (!scenario) {
        byId('stage-message').textContent = '未找到该实验场景';
        return;
      }
      if (state.pending) cancelAnimationFrame(state.pending.frame);
      state.pending = null;
      state.scenario = scenario;
      state.vessels = Object.fromEntries(sides.map(side => [side, prepareSample(scenario.initial[side])]));
      state.past = [];
      state.active = 'a';
      state.amount = scenario.size;
      state.selection = scenario.start;
      state.apparatus = createApparatusState();
      state.apparatusSelection = null;
      state.apparatusLog = [];
      state.actionSequence = 0;
      state.undoStack = [];
      state.focused = null;
      state.choice = null;
      state.report = 'observations';
      state.filter = 'all';
      byId('reagent-search').value = '';
      byId('bench').style.setProperty('--motion', 'running');
      byId('stage-title').textContent = scenario.title;
      byId('stage-description').textContent = scenario.description;
      byId('bench-mode').textContent = scenario.tag;
      byId('stage-message').textContent = scenario.ready;
      setPressed(byId('scenario-list'), 'scenario', id);
      renderCabinet();
      updateLab();
      persistSession();
    }

    function selectSide(side) {
      if (state.pending) return;
      state.active = side;
      renderStage();
      renderControls();
      if (!state.past.length) renderReport();
      persistSession();
    }

    function selectReagent(id, moveToControls) {
      if (!reagentFor.has(id) || state.pending) return;
      state.selection = id;
      setPressed(byId('reagent-list'), 'reagent', id);
      renderControls();
      if (moveToControls && narrowScreen.matches) {
        byId('mix-controls').scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
        byId('add').focus({ preventScroll: true });
      }
      persistSession();
    }

    function finishAnimation(job) {
      state.pending = null;
      const { entry, replay } = job;
      if (!replay) {
        const stamp = commitLabAction(job.undoSnapshot, entryTitle(entry));
        entry.sequence = stamp.sequence;
        entry.at = stamp.at;
        state.vessels[entry.side] = entry.after;
        state.past.push(entry);
        state.focused = null;
        state.choice = null;
      }
      byId('stage-message').textContent = (replay ? '已重播。' : '') + entry.side.toUpperCase() + ' 杯：' + entry.comment;
      if (replay) {
        renderStage();
        renderControls();
      } else {
        updateLab();
      }
      persistSession();
    }

    function animateStep(timestamp) {
      const job = state.pending;
      if (!job || job.paused) return;
      const delta = Math.min(50, Math.max(0, timestamp - job.previous));
      job.elapsed += delta;
      job.previous = timestamp;
      const progress = Math.min(job.elapsed / job.duration, 1);
      const { entry } = job;
      if (progress === 1) {
        finishAnimation(job);
        return;
      }
      drawVessel(entry.side, entry.before, entry.after, progress, entry);
      byId('reaction-progress').style.width = Math.round(progress * 100) + '%';
      job.frame = requestAnimationFrame(animateStep);
    }

    function beginAnimation(entry, replay = false, undoSnapshot = captureLabSnapshot()) {
      const duration = reduceMotion.matches ? 280 : (entry.gas > ABSENT ? 2450 : (entry.events.length ? 1750 : 750));
      state.pending = { entry, duration, replay, undoSnapshot, elapsed: 0, previous: performance.now(), paused: false, frame: 0 };
      byId('bench').style.setProperty('--motion', 'running');
      byId('stage-message').textContent = (replay ? '正在重播：' : '正在观察：') + entryTitle(entry) + '。';
      state.pending.frame = requestAnimationFrame(animateStep);
      renderControls();
    }

    function togglePause() {
      const job = state.pending;
      if (!job) return;
      job.paused = !job.paused;
      byId('bench').style.setProperty('--motion', job.paused ? 'paused' : 'running');
      if (job.paused) {
        cancelAnimationFrame(job.frame);
        byId('stage-message').textContent = '已暂停，可以继续查看这一步的变化。';
      } else {
        job.previous = performance.now();
        job.frame = requestAnimationFrame(animateStep);
        byId('stage-message').textContent = '继续观察：' + entryTitle(job.entry) + '。';
      }
      renderControls();
    }

    function runAddition(undoSnapshot = null) {
      if (state.pending) return;
      if (!undoSnapshot || !undoSnapshot.vessels) undoSnapshot = captureLabSnapshot();
      const before = state.vessels[state.active];
      const reagent = reagentFor.get(state.selection);
      const quantity = currentDose();
      const status = byId('stage-message');
      if (reagent.kind === 'indicator' && !before.liquid) {
        status.textContent = '杯中还没有溶液。先加入待测样本，再使用酚酞。';
        return;
      }
      if (reagent.kind === 'solution' && before.liquid + quantity > MAX_LIQUID) {
        status.textContent = '当前杯内液体已接近演示容量。可撤回投料，或改用另一只杯。';
        return;
      }
      const outcome = makeAddition(before, reagent, quantity);
      beginAnimation({ id: state.past.length + 1, kind: 'add', reagent: reagent.id, side: state.active, quantity, before, ...outcome }, false, undoSnapshot);
    }

    function runPaperTest() {
      const before = state.vessels[state.active];
      if (state.pending || !before.liquid) return;
      const reading = paperReading(before);
      const after = { ...before, paper: reading };
      beginAnimation({ id: state.past.length + 1, kind: 'ph', side: state.active, before, after, events: [], gas: 0,
        unknown: reading.includes('暂无法'), comment: 'pH 试纸定性结果为「' + reading + '」。' }, false, captureLabSnapshot());
    }

    function undo() {
      if (state.pending || !state.undoStack.length) return;
      const popped = popSessionHistory(state.undoStack);
      if (!popped.entry) return;
      state.undoStack = popped.history;
      restoreLabSnapshot(popped.entry.snapshot);
      updateLab();
      byId('stage-message').textContent = '已撤回' + popped.entry.label + '。';
      persistSession();
    }

    function exportNotes() {
      const lines = ['# ' + state.scenario.title, '', state.scenario.description, '', '份数使用教学相对量。', ''];
      for (const entry of state.past) {
        lines.push('## ' + entry.id + '. ' + entryTitle(entry), '', entry.comment, '');
        for (const event of entry.events) lines.push(equationFor(ruleFor.get(event.id)), '');
      }
      lines.push('A 杯最后记录：' + describeVessel(state.vessels.a), 'B 杯最后记录：' + describeVessel(state.vessels.b), '');
      if (state.apparatusLog.length) {
        lines.push('## 器材操作', '');
        for (const entry of state.apparatusLog) lines.push('- ' + entry.name + ' · ' + (entry.side ? entry.side.toUpperCase() + ' 杯' : '工作区') + ' · ' + entry.comment);
        lines.push('');
      }
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = makeElement('a');
      link.href = url;
      link.download = '实验记录-' + state.scenario.label + '.md';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function renderLibrary() {
      setPressed(byId('module-tabs'), 'module', state.module);
      const query = searchKey(byId('topic-search').value);
      const availableChapters = curriculumChapters.filter(chapter => state.module === 'all' || chapter.module === state.module);
      const availableBooks = courseBooks.filter(book => availableChapters.some(chapter => chapter.book === book));
      fillSelect(byId('book-filter'), availableBooks.map(book => ({ value: book, label: book })), state.book, '全部教材');
      const bookChapters = availableChapters.filter(chapter => state.book === 'all' || chapter.book === state.book);
      fillSelect(byId('chapter-filter'), bookChapters.map(chapter => ({ value: chapter.id, label: chapter.name })), state.chapter, '全部章节');
      const selectedBook = state.book === 'all' ? '普通高中化学' : state.book;
      byId('book-note').textContent = selectedBook + ' · ' + availableChapters.length + ' 章 · 按教材顺序列出学习条目。';
      const matches = topics.filter(topic => (state.module === 'all' || topic.module === state.module) &&
        (state.book === 'all' || topic.book === state.book) &&
        (state.chapter === 'all' || topic.chapter === state.chapter) &&
        searchKey(topic.name + topic.body + topic.point).includes(query));
      byId('library-meta').textContent = '当前显示 ' + matches.length + ' 项，共收录 ' + topics.length + ' 项知识。';
      const cards = [];
      for (const chapter of bookChapters) {
        const chapterTopics = matches.filter(topic => topic.chapter === chapter.id);
        if (!chapterTopics.length) continue;
        cards.push(makeElement('h2', 'chapter-heading', chapter.name));
        for (const topic of chapterTopics) {
          const card = makeElement('article', 'panel topic');
          card.id = 'topic-' + topic.id;
          card.append(makeElement('h3', '', topic.name), makeElement('p', '', topic.body), makeElement('p', 'point', topic.point));
          const chapterExperiment = experiments.find(experiment => experiment.book === chapter.book &&
            (experiment.chapter === chapter.name || chapter.name.endsWith(' · ' + experiment.chapter)));
          if (topic.launch && scenarioFor.has(topic.launch)) {
            card.append(makeButton('打开对应实验', 'secondary topic-link', 'launch', topic.launch));
          } else if (topic.experiment && experimentFor.has(topic.experiment) && topic.experiment !== chapterExperiment?.id) {
            card.append(makeButton('打开对应实验', 'secondary topic-link', 'openExperiment', topic.experiment));
          }
          if (chapterExperiment) card.append(makeButton('进入本章虚拟实验', 'ghost topic-link', 'openExperiment', chapterExperiment.id));
          cards.push(card);
        }
      }
      byId('topics').replaceChildren(...(cards.length ? cards : [makeElement('p', 'quiet', '本模块未找到匹配条目。可以改关键词，或查看全部教材。')]));
    }

    function fillSelect(select, choices, selectedValue, allLabel) {
      const options = [{ value: 'all', label: allLabel }, ...choices];
      select.replaceChildren(...options.map(choice => {
        const option = makeElement('option', '', choice.label);
        option.value = choice.value;
        option.selected = choice.value === selectedValue;
        return option;
      }));
    }

    function renderExperiments() {
      const query = searchKey(state.experimentSearch);
      const experimentBooks = [...new Set(experiments.map(experiment => experiment.book))];
      fillSelect(byId('experiment-book-filter'), experimentBooks.map(book => ({ value: book, label: book })), state.experimentBook, '全部教材');
      const experimentChapters = [...new Set(experiments.filter(experiment => state.experimentBook === 'all' || experiment.book === state.experimentBook).map(experiment => experiment.chapter))];
      fillSelect(byId('experiment-chapter-filter'), experimentChapters.map(chapter => ({ value: chapter, label: chapter })), state.experimentChapter, '全部章节');
      const matches = experiments.filter(experiment => (state.experimentBook === 'all' || experiment.book === state.experimentBook) &&
        (state.experimentChapter === 'all' || experiment.chapter === state.experimentChapter) &&
        searchKey([experiment.title, experiment.book, experiment.chapter, experiment.goal, experiment.materials].join(' ')).includes(query));
      byId('experiment-count').textContent = '共 ' + matches.length + ' 个实验';
      const list = byId('experiment-list');
      list.replaceChildren(...(matches.length ? matches.map(experiment => {
        const button = makeButton('', '', 'experiment', experiment.id);
        button.setAttribute('aria-pressed', String(state.experiment?.id === experiment.id));
        button.append(makeElement('strong', '', experiment.title), makeElement('small', '', experiment.book + ' · ' + experiment.chapter));
        return button;
      }) : [makeElement('p', 'quiet', '没有找到匹配实验。')]));
      renderExperimentDetail();
    }

    function renderExperimentDetail() {
      const panel = byId('experiment-detail');
      const experiment = state.experiment;
      if (!experiment) {
        panel.replaceChildren(makeElement('p', 'quiet', '选择一个实验开始。'));
        return;
      }
      const completed = state.experimentStep >= experiment.steps.length;
      const replayEntry = state.experimentFocus === null ? null : state.experimentHistory[state.experimentFocus];
      const displayVessels = replayEntry?.vessels ?? state.experimentVessels;
      const displayFlags = replayEntry?.flags ?? state.experimentFlags;
      const displayProgress = replayEntry ? replayEntry.index + 1 : state.experimentStep;
      const viewedStep = replayEntry ? replayEntry.index : state.experimentStep;
      const current = experiment.steps[viewedStep];
      const latestHistory = state.experimentHistory.at(-1);
      const sceneAction = replayEntry?.step?.action ?? latestHistory?.step?.action ?? state.experimentBenchEntries.at(-1)?.operation ?? current?.action ?? 'prepare';
      const sceneActionMeta = experimentActionFor(sceneAction);
      const displayedActionEvidence = replayEntry
        ? (replayEntry.actionEvidence ?? makeExperimentActionEvidence(replayEntry.step.action, replayEntry.index, replayEntry.observation))
        : (state.experimentActionEvidence ?? (latestHistory
          ? makeExperimentActionEvidence(latestHistory.step.action, latestHistory.index, latestHistory.observation)
          : null));
      const stage = makeElement('div', 'experiment-stage');
      const scene = makeElement('div', 'experiment-scene');
      scene.dataset.kind = experiment.kind;
      scene.dataset.progress = String(Math.min(4, displayProgress));
      scene.dataset.action = sceneAction;
      scene.dataset.actionKind = sceneActionMeta?.kind ?? 'setup';
      scene.dataset.prepared = String(displayFlags.prepared);
      scene.dataset.heated = String(displayFlags.heated);
      scene.dataset.powered = String(displayFlags.powered);
      scene.dataset.separated = String(displayFlags.separated);
      scene.dataset.structure = String(displayFlags.structure);
      scene.dataset.gas = String((replayEntry ? 0 : (state.experimentBenchEntries.at(-1)?.gas ?? 0)) > ABSENT);
      const vessels = makeElement('div', 'experiment-vessels');
      for (const side of ['A', 'B']) {
        const sideId = side.toLowerCase();
        const sample = displayVessels[sideId];
        const model = visualModel(sample);
        const vessel = makeButton('', 'experiment-vessel', 'experimentSide', sideId);
        vessel.setAttribute('aria-pressed', String(state.experimentSide === sideId));
        vessel.setAttribute('aria-label', side + ' 样本，' + describeVessel(sample) + '，选中以投料');
        vessel.style.setProperty('--fill', model.level + '%');
        vessel.style.setProperty('--solution-color', model.tone);
        vessel.style.setProperty('--solid-color', model.sediment);
        vessel.append(makeElement('span', 'experiment-liquid'), makeElement('span', 'experiment-solid'), makeElement('span', 'experiment-bubbles', '·  ·'));
        const observation = makeElement('span', 'experiment-vessel-observation', side + ' · ' + describeVessel(sample));
        const sampleWrap = makeElement('div', 'experiment-sample');
        sampleWrap.append(vessel, observation);
        vessels.append(sampleWrap);
      }
      const sceneCaption = replayEntry
        ? '回看第 ' + (replayEntry.index + 1) + ' 步：' + replayEntry.observation
        : (state.experimentLiveFeedback || (completed ? '实验步骤已完成 · 可回放操作和证据' : (current?.label ?? '准备操作')));
      scene.append(vessels, makeElement('div', 'scene-caption', sceneCaption));
      const facts = makeElement('div', 'experiment-facts');
      const statusText = replayEntry
        ? '回看第 ' + (replayEntry.index + 1) + ' / ' + experiment.steps.length + ' 步，实时进度为第 ' + Math.min(state.experimentStep + 1, experiment.steps.length) + ' 步'
        : (completed ? '所有步骤已完成' : '第 ' + (state.experimentStep + 1) + ' / ' + experiment.steps.length + ' 步');
      const evidenceText = displayedActionEvidence
        ? (replayEntry ? '回看证据 · ' : '本步证据 · ') + displayedActionEvidence.text
        : '尚未执行步骤，动作证据将在执行后记录。';
      const evidence = makeElement('p', 'experiment-action-evidence', evidenceText);
      evidence.dataset.experimentEvidence = displayedActionEvidence?.action ?? 'none';
      facts.append(makeElement('strong', '', '实验目标'), makeElement('p', '', experiment.goal), makeElement('strong', '', '器材与试剂'), makeElement('p', '', experiment.materials), makeElement('strong', '', '当前状态'), makeElement('p', '', statusText), makeElement('strong', '', '动作证据'), evidence);
      stage.append(scene, facts);
      const title = makeElement('h2', '', experiment.title);
      const meta = makeElement('p', 'experiment-meta', experiment.book + ' · ' + experiment.chapter);
      const goal = makeElement('p', 'experiment-goal', experiment.goal);
      const steps = makeElement('ol', 'experiment-steps');
      experiment.steps.forEach((step, index) => {
        const row = makeElement('li', 'experiment-step' + (index < state.experimentStep ? ' is-done' : (index === state.experimentStep ? ' is-current' : '')));
        row.append(makeElement('span', 'step-index', String(index + 1)));
        const copy = makeElement('div');
        copy.append(makeElement('strong', '', step.label), makeElement('p', '', step.detail));
        const action = makeButton(index < state.experimentStep ? '回看记录' : (index === state.experimentStep ? '执行这一步' : '待解锁'), index === state.experimentStep ? 'secondary' : 'ghost', 'experimentStep', String(index));
        action.disabled = index > state.experimentStep;
        row.append(copy, action);
        steps.append(row);
      });
      const feedbackText = state.experimentFocus !== null && state.experimentFocus < state.experimentHistory.length
        ? state.experimentHistory[state.experimentFocus].observation
        : (completed ? experiment.result : (current ? current.observation : ''));
      const feedback = makeElement('div', 'experiment-feedback', feedbackText);
      const benchTools = makeElement('div', 'experiment-controls');
      const reagentLabel = makeElement('label', 'experiment-control', '试剂');
      const reagentSelect = makeElement('select');
      reagentSelect.id = 'experiment-reagent';
      reagentSelect.setAttribute('aria-label', '虚拟实验台选择试剂');
      const recommendedIds = experiment.reagentIds ?? [];
      const recommended = reagents.filter(reagent => recommendedIds.includes(reagent.id));
      const remaining = reagents.filter(reagent => !recommendedIds.includes(reagent.id));
      for (const [label, choices] of [['本实验相关', recommended], ['其他已建模试剂', remaining]]) {
        if (!choices.length) continue;
        const group = makeElement('optgroup');
        group.label = label;
        for (const reagent of choices) {
          const option = makeElement('option', '', reagent.name + ' · ' + reagent.formula);
          option.value = reagent.id;
          option.selected = reagent.id === state.experimentReagent;
          group.append(option);
        }
        reagentSelect.append(group);
      }
      reagentLabel.append(reagentSelect);
      const amountGroup = makeElement('div', 'amount');
      amountGroup.setAttribute('role', 'group');
      amountGroup.setAttribute('aria-label', '实验投料量');
      amountGroup.append(makeButton('−', 'ghost', 'experimentAmount', 'less'));
      amountGroup.append(makeElement('output', '', state.experimentAmount + ' 份'));
      amountGroup.lastChild.id = 'experiment-amount';
      amountGroup.append(makeButton('+', 'ghost', 'experimentAmount', 'more'));
      const liveStatus = makeElement('p', 'experiment-live-status', state.experimentLiveFeedback || '选择 A 或 B 杯并投放试剂。已建模型会显示粒子反应，未建模的组合会提示暂未纳入。');
      liveStatus.setAttribute('role', 'status');
      liveStatus.setAttribute('aria-live', 'polite');
      benchTools.append(reagentLabel, makeElement('span', 'quiet', '加到'),
        ...['a', 'b'].map(side => {
          const button = makeButton(side.toUpperCase() + ' 杯', 'ghost', 'experimentSide', side);
          button.setAttribute('aria-pressed', String(state.experimentSide === side));
          return button;
        }), amountGroup,
        makeButton('加入试剂', 'primary', 'experimentAdd', 'add'),
        makeButton('pH 试纸', 'ghost', 'experimentAdd', 'ph'),
        makeButton('撤回投料', 'ghost', 'experimentAdd', 'undo'),
        makeButton('重置杯子', 'ghost', 'experimentAdd', 'reset'));
      benchTools.append(liveStatus);
      const logTitle = makeElement('h3', 'detail-title', '实验记录');
      const log = makeElement('ol', 'experiment-log');
      for (const entry of [...state.experimentBenchEntries].reverse()) {
        const row = makeElement('li');
        const reaction = entry.events.map(event => ruleFor.get(event.id)?.name).filter(Boolean).join('、');
        row.append(makeElement('strong', '', entry.operation === 'paper' ? entry.side.toUpperCase() + ' 杯 pH' : entry.side.toUpperCase() + ' 杯'),
          makeElement('span', '', entry.operation === 'paper' ? entry.comment : entry.reagentName + ' · ' + entry.comment + (reaction ? ' 反应：' + reaction : '')));
        log.append(row);
      }
      for (const entry of state.experimentHistory) {
        const row = makeElement('li');
        row.append(makeElement('strong', '', '第 ' + (entry.index + 1) + ' 步'), makeElement('span', '', entry.step.label + ' · ' + entry.observation));
        log.append(row);
      }
      if (!state.experimentHistory.length && !state.experimentBenchEntries.length) {
        const empty = makeElement('li');
        empty.append(makeElement('span', '', '还没有记录。执行第一步后，操作和现象会出现在这里。'));
        log.append(empty);
      }
      const equationSection = makeElement('section', 'experiment-equations');
      for (const id of experiment.equationIds) {
        const equation = equationForId.get(id);
        if (!equation) continue;
        const row = makeElement('div', 'experiment-equation');
        row.append(makeElement('code', '', equation.equation), makeButton('查看', 'ghost', 'openEquation', equation.id));
        equationSection.append(row);
      }
      if (!equationSection.children.length) equationSection.append(makeElement('p', 'quiet', '本实验主要观察分离、结构或条件变化，没有单一的配平反应方程式。'));
      const utility = makeElement('div', 'utility');
      if (experiment.scenarioId) utility.append(makeButton('在实验台自由复现', 'primary', 'launchScenario', experiment.scenarioId));
      utility.append(makeButton('导出记录', 'ghost', 'exportExperiment', experiment.id), makeButton('重新开始', 'ghost', 'resetExperiment', experiment.id));
      panel.replaceChildren(meta, title, goal, stage, feedback, benchTools, makeElement('h3', 'detail-title', '引导操作'), steps, logTitle, log, makeElement('h3', 'detail-title', '相关方程式'), equationSection, utility);
    }

    function setExperiment(id) {
      const experiment = experimentFor.get(id);
      if (!experiment) return;
      const visible = experiments.some(item => item.id === id &&
        (state.experimentBook === 'all' || item.book === state.experimentBook) &&
        (state.experimentChapter === 'all' || item.chapter === state.experimentChapter));
      if (!visible) {
        state.experimentBook = experiment.book;
        state.experimentChapter = experiment.chapter;
      }
      state.experimentSearch = '';
      byId('experiment-search').value = '';
      state.experiment = experiment;
      state.experimentStep = 0;
      state.experimentFocus = null;
      state.experimentHistory = [];
      state.experimentBenchEntries = [];
      const initialScenario = scenarioFor.get(experiment.scenarioId);
      state.experimentVessels = Object.fromEntries(['a', 'b'].map(side => [side, initialScenario
        ? prepareSample(initialScenario.initial[side])
        : emptyVessel()]));
      state.experimentSide = 'a';
      state.experimentReagent = experiment.reagentIds?.[0] ?? 'water';
      state.experimentAmount = 1;
      state.experimentLiveFeedback = '';
      state.experimentActionEvidence = null;
      state.experimentFlags = { prepared: false, heated: false, powered: false, separated: false, structure: false };
      renderExperiments();
      if (state.view === 'experiments') focusExperimentSelection(id);
      persistSession();
    }

    function executeExperimentStep(step, index) {
      const action = step.action;
      const actionMeta = experimentActionFor(action);
      if (!actionMeta) {
        state.experimentLiveFeedback = '未知步骤动作，无法执行。';
        return step.observation;
      }
      state.experimentFlags = applyExperimentActionFlags(state.experimentFlags, action);
      let observation = step.observation;
      if (action === 'add' || action === 'mix') {
        const result = addExperimentReagent('add', index);
        if (result) observation += ' ' + result;
      } else if (action === 'measure') {
        const pHExperiments = ['exp-ph', 'exp-buffer', 'exp-titration'];
        if (pHExperiments.includes(state.experiment.id)) {
          const result = addExperimentPaper(index);
          if (result) observation += ' ' + result;
        } else {
          state.experimentLiveFeedback = actionMeta.label + '：读数已记录，可在步骤记录中回看。';
        }
      } else {
        state.experimentLiveFeedback = actionMeta.label + '：' + actionMeta.cue + '。';
      }
      return observation;
    }

    function advanceExperiment(index) {
      if (!state.experiment || index !== state.experimentStep) return;
      state.experimentFocus = null;
      const step = state.experiment.steps[index];
      const observation = executeExperimentStep(step, index);
      state.experimentActionEvidence = makeExperimentActionEvidence(step.action, index, observation);
      state.experimentHistory.push({
        index,
        step,
        observation,
        actionEvidence: structuredClone(state.experimentActionEvidence),
        vessels: structuredClone(state.experimentVessels),
        flags: { ...state.experimentFlags }
      });
      state.experimentStep += 1;
      state.experimentFocus = null;
      renderExperimentDetail();
      focusExperimentStep(index);
      persistSession();
    }

    function addExperimentReagent(operation = 'add', stepIndex = null) {
      const side = state.experimentSide;
      const before = state.experimentVessels[side];
      const reagent = reagentFor.get(state.experimentReagent);
      const quantity = Math.min(MAX_DOSE, Math.max(1, state.experimentAmount));
      if (!reagent) return '';
      if (reagent.kind === 'indicator' && !before.liquid) {
        state.experimentLiveFeedback = '杯中还没有溶液。先加入待测样本，再使用酚酞。';
        return state.experimentLiveFeedback;
      }
      if (reagent.kind === 'solution' && before.liquid + quantity > MAX_LIQUID) {
        state.experimentLiveFeedback = '当前杯内液体已接近演示容量。可撤回投料，或改用另一只杯。';
        return state.experimentLiveFeedback;
      }
      const outcome = makeAddition(before, reagent, quantity);
      const entry = {
        operation,
        stepIndex,
        side,
        reagent: reagent.id,
        reagentName: reagent.name,
        quantity,
        before,
        after: outcome.after,
        events: outcome.events,
        gas: outcome.gas,
        comment: outcome.comment
      };
      state.experimentVessels[side] = outcome.after;
      state.experimentBenchEntries.push(entry);
      state.experimentFocus = null;
      state.experimentLiveFeedback = side.toUpperCase() + ' 杯加入 ' + reagent.name + ' · ' + outcome.comment;
      return entry.comment;
    }

    function addExperimentPaper(stepIndex = null) {
      const side = state.experimentSide;
      const before = state.experimentVessels[side];
      if (!before.liquid) {
        state.experimentLiveFeedback = '杯中还没有可检验的溶液。先投放一种溶液。';
        return state.experimentLiveFeedback;
      }
      const reading = paperReading(before);
      const after = { ...before, paper: reading };
      const comment = 'pH 试纸定性读数为“' + reading + '”。';
      state.experimentVessels[side] = after;
      state.experimentBenchEntries.push({ operation: 'paper', stepIndex, side, before, after, events: [], gas: 0, comment });
      state.experimentFocus = null;
      state.experimentLiveFeedback = side.toUpperCase() + ' 杯 · ' + comment;
      return comment;
    }

    function undoExperimentBench() {
      const entry = state.experimentBenchEntries.pop();
      if (!entry) {
        state.experimentLiveFeedback = '还没有可以撤回的投料或测量。';
        return;
      }
      state.experimentVessels[entry.side] = entry.before;
      state.experimentSide = entry.side;
      state.experimentLiveFeedback = '已撤回 ' + (entry.reagentName ?? 'pH 试纸') + ' 操作。';
    }

    function resetExperimentVessels() {
      state.experimentVessels = { a: emptyVessel(), b: emptyVessel() };
      state.experimentBenchEntries = [];
      state.experimentSide = 'a';
      state.experimentFocus = null;
      state.experimentLiveFeedback = 'A、B 杯已清空。';
    }

    function updateExperimentBenchControl(button) {
      const focusTarget = button.dataset.experimentSide
        ? ['experimentSide', button.dataset.experimentSide]
        : button.dataset.experimentAmount
          ? ['experimentAmount', button.dataset.experimentAmount]
          : button.dataset.experimentAdd
            ? ['experimentAdd', button.dataset.experimentAdd]
            : null;
      state.experimentFocus = null;
      if (button.dataset.experimentSide) {
        state.experimentSide = button.dataset.experimentSide;
        state.experimentLiveFeedback = '已选中 ' + state.experimentSide.toUpperCase() + ' 杯。';
      } else if (button.dataset.experimentAmount === 'less') {
        state.experimentAmount = Math.max(1, state.experimentAmount - 1);
      } else if (button.dataset.experimentAmount === 'more') {
        state.experimentAmount = Math.min(MAX_DOSE, state.experimentAmount + 1);
      } else if (button.dataset.experimentAdd === 'add') {
        addExperimentReagent();
      } else if (button.dataset.experimentAdd === 'ph') {
        addExperimentPaper();
      } else if (button.dataset.experimentAdd === 'undo') {
        undoExperimentBench();
      } else if (button.dataset.experimentAdd === 'reset') {
        resetExperimentVessels();
      }
      renderExperimentDetail();
      if (focusTarget) focusExperimentControl(focusTarget[0], focusTarget[1]);
      persistSession();
    }

    function openEquation(id) {
      const equation = equationForId.get(id);
      if (!equation) return;
      state.equationSearch = equation.equation;
      byId('equation-search').value = state.equationSearch;
      openView('equations');
      requestAnimationFrame(() => byId('equation-' + id)?.scrollIntoView({ block: 'center' }));
      persistSession();
    }

    function replayExperimentStep(index) {
      if (!state.experiment || index < 0 || index >= state.experimentHistory.length) return;
      const entry = state.experimentHistory[index];
      state.experimentFocus = index;
      state.experimentLiveFeedback = '回看第 ' + (index + 1) + ' 步：' + entry.step.label;
      renderExperimentDetail();
      focusExperimentStep(index);
      persistSession();
    }

    function exportExperimentReport() {
      const experiment = state.experiment;
      const lines = ['# ' + experiment.title, '', experiment.book + ' · ' + experiment.chapter, '', experiment.goal, '', '## 器材与试剂', '', experiment.materials, '', '## 操作记录', ''];
      for (const entry of state.experimentHistory) lines.push('### ' + (entry.index + 1) + '. ' + entry.step.label, '', entry.step.detail, '', entry.observation, '');
      if (state.experimentBenchEntries.length) {
        lines.push('## 器材台操作', '');
        for (const entry of state.experimentBenchEntries) {
          lines.push('- ' + entry.side.toUpperCase() + ' 杯 · ' + (entry.reagentName ?? 'pH 试纸') + ' · ' + entry.comment);
        }
        lines.push('');
      }
      for (const id of experiment.equationIds) {
        const equation = equationForId.get(id);
        if (equation) lines.push('## ' + equation.meaning, '', equation.equation, '');
      }
      const file = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(file);
      const anchor = makeElement('a');
      anchor.href = url;
      anchor.download = '虚拟实验记录-' + experiment.id + '.md';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function renderEquations() {
      const query = searchKey(state.equationSearch);
      const matches = equations.filter(item => searchKey(item.group + item.equation + item.meaning).includes(query));
      byId('equation-count').textContent = '显示 ' + matches.length + ' / ' + equations.length + ' 条';
      byId('equation-list').replaceChildren(...(matches.length ? matches.map(item => {
        const card = makeElement('article', 'panel equation-card');
        card.id = 'equation-' + item.id;
        card.append(makeElement('p', 'topic-meta', item.group), makeElement('h2', '', item.meaning), makeElement('code', '', item.equation));
        return card;
      }) : [makeElement('p', 'quiet', '没有找到匹配方程式。')]));
    }

    function openView(name) {
      state.view = name;
      byId('lab-view').hidden = name !== 'lab';
      byId('library-view').hidden = name !== 'library';
      byId('experiments-view').hidden = name !== 'experiments';
      byId('equations-view').hidden = name !== 'equations';
      for (const button of document.querySelectorAll('[data-view]')) {
        if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
      if (name === 'library') renderLibrary();
      if (name === 'experiments') renderExperiments();
      if (name === 'equations') renderEquations();
      window.scrollTo(0, 0);
      focusViewHeading(name);
      persistSession();
    }

    function makeSelectors() {
      byId('scenario-list').append(...scenarios.map(scene => makeButton(scene.label, '', 'scenario', scene.id)));
      byId('reagent-filters').append(...categories.map(category => makeButton(category.name, '', 'filter', category.id)));
      byId('module-tabs').append(makeButton('全部模块', '', 'module', 'all'),
        ...modules.map(module => makeButton(module.name, '', 'module', module.id)));
      for (const target of Object.values(targets)) {
        const bubbles = target.querySelector('.bubbles');
        const placements = [20, 61, 34, 49, 70, 14, 83, 43, 25, 75, 56];
        placements.forEach((x, index) => {
          const bubble = makeElement('span', 'bubble');
          bubble.style.setProperty('--x', x + '%');
          bubble.style.setProperty('--s', (3 + (index * 3) % 8) + 'px');
          bubble.style.setProperty('--speed', (970 + (index * 91) % 550) + 'ms');
          bubble.style.setProperty('--delay', -(index * 154 % 950) + 'ms');
          bubbles.append(bubble);
        });
      }
    }

    function bindControls() {
      document.querySelector('.top-nav').addEventListener('click', event => {
        const button = event.target.closest('[data-view]');
        if (button) openView(button.dataset.view);
      });
      byId('clear-session').addEventListener('click', clearPersistedSession);
      byId('help-button').addEventListener('click', () => {
        bootstrap.Modal.getOrCreateInstance(byId('help')).show();
      });
      byId('scenario-list').addEventListener('click', event => {
        const button = event.target.closest('[data-scenario]');
        if (button && button.dataset.scenario !== state.scenario.id) setScenario(button.dataset.scenario);
      });
      byId('reagent-filters').addEventListener('click', event => {
        const button = event.target.closest('[data-filter]');
        if (!button) return;
        state.filter = button.dataset.filter;
        renderCabinet();
      });
      byId('reagent-search').addEventListener('input', renderCabinet);
      byId('reagent-list').addEventListener('click', event => {
        const button = event.target.closest('[data-reagent]');
        if (button) {
          selectReagent(button.dataset.reagent, false);
          if (narrowScreen.matches) bootstrap.Offcanvas.getOrCreateInstance(byId('cabinet')).hide();
        }
      });
      byId('cabinet').addEventListener('hidden.bs.offcanvas', () => {
        if (narrowScreen.matches) setTimeout(() => byId('add').focus({ preventScroll: true }), 40);
      });
      byId('atmosphere-toggle').addEventListener('click', async () => {
        const videoElement = byId('ambience');
        const bench = byId('bench');
        try {
          if (videoElement.paused) {
            await videoElement.play();
            bench.dataset.ambience = 'playing';
            byId('atmosphere-toggle').setAttribute('aria-pressed', 'true');
            byId('atmosphere-toggle').textContent = '暂停实验室氛围片';
          } else {
            videoElement.pause();
            bench.dataset.ambience = 'paused';
            byId('atmosphere-toggle').setAttribute('aria-pressed', 'false');
            byId('atmosphere-toggle').textContent = '播放实验室氛围片';
          }
        } catch {
          byId('stage-message').textContent = '氛围片暂时无法播放。实验台的化学演示不受影响。';
        }
      });
      byId('reagent-list').addEventListener('dragstart', event => {
        const button = event.target.closest('[data-reagent]');
        if (button && !state.pending) {
          event.dataTransfer.effectAllowed = 'copy';
          event.dataTransfer.setData('text/plain', button.dataset.reagent);
        } else event.preventDefault();
      });
      for (const [side, target] of Object.entries(targets)) {
        target.addEventListener('click', () => {
          if (state.apparatusSelection && !state.pending) placeApparatus(state.apparatusSelection, side);
          else selectSide(side);
        });
        target.addEventListener('dragover', event => {
          if (state.pending) return;
          const apparatusId = apparatusIdFromEvent(event);
          if (apparatusId) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            target.classList.add('apparatus-ready');
            return;
          }
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          target.classList.add('drag-ready');
        });
        target.addEventListener('dragleave', event => {
          if (!target.contains(event.relatedTarget)) target.classList.remove('drag-ready', 'apparatus-ready');
        });
        target.addEventListener('drop', event => {
          event.preventDefault();
          target.classList.remove('drag-ready', 'apparatus-ready');
          if (state.pending) return;
          const apparatusId = apparatusIdFromEvent(event);
          if (apparatusId) {
            placeApparatus(apparatusId, side);
            state.draggingApparatus = null;
            return;
          }
          const id = event.dataTransfer.getData('text/plain');
          if (!reagentFor.has(id)) return;
          selectSide(side);
          selectReagent(id, false);
          runAddition();
        });
      }
      byId('bench').addEventListener('dragstart', event => {
        const item = event.target.closest?.('[data-apparatus]');
        if (!item || !state.apparatus[item.dataset.apparatus]) return;
        event.dataTransfer.effectAllowed = 'move';
        state.draggingApparatus = item.dataset.apparatus;
        event.dataTransfer.setData('text/x-chem-apparatus', item.dataset.apparatus);
        event.dataTransfer.setData('text/plain', 'apparatus:' + item.dataset.apparatus);
      });
      byId('bench').addEventListener('dragend', () => { state.draggingApparatus = null; });
      byId('apparatus-dock').addEventListener('click', event => {
        const button = event.target.closest('[data-apparatus]');
        if (!button) return;
        const id = button.dataset.apparatus;
        const item = state.apparatus[id];
        if (item?.placed && (id !== 'tube' || item.connected)) {
          useApparatus(id, item.side || item.from || state.active);
          return;
        }
        state.apparatusSelection = id;
        byId('stage-message').textContent = '已选中' + apparatusName(id) + '。点击 A / B 杯放置器材，或直接拖动器材卡。';
        renderApparatus();
      });
      byId('apparatus-placed').addEventListener('click', event => {
        const button = event.target.closest('[data-apparatus]');
        if (button) useApparatus(button.dataset.apparatus, button.dataset.side);
      });
      byId('less').addEventListener('click', () => { state.amount -= 1; renderControls(); });
      byId('more').addEventListener('click', () => { state.amount += 1; renderControls(); });
      byId('add').addEventListener('click', runAddition);
      byId('ph').addEventListener('click', runPaperTest);
      byId('pause').addEventListener('click', togglePause);
      byId('replay').addEventListener('click', () => {
        const latest = state.past.at(-1);
        if (latest && !state.pending) beginAnimation(latest, true);
      });
      byId('undo').addEventListener('click', undo);
      byId('reset').addEventListener('click', () => setScenario(state.scenario.id));
      byId('export').addEventListener('click', exportNotes);
      byId('choices').addEventListener('click', event => {
        const option = event.target.closest('[data-choice]');
        if (!option) return;
        const index = Number(option.dataset.choice);
        if (state.pending) return showFeedback('等这一步观察完成后，再选结论。', index);
        if (!challengeHasEvidence(state.scenario, state.past)) return showFeedback(state.scenario.need, index);
        showFeedback(index === state.scenario.answer ? state.scenario.correct : state.scenario.retry, index);
      });
      document.querySelector('.record-tabs').addEventListener('click', event => {
        const tab = event.target.closest('[data-report]');
        if (tab) { state.report = tab.dataset.report; renderReport(); }
      });
      byId('records').addEventListener('click', event => {
        const button = event.target.closest('[data-entry]');
        if (!button) return;
        state.focused = Number(button.dataset.entry);
        state.report = 'equations';
        renderReport();
        document.querySelector('[data-report="equations"]').focus();
      });
      byId('equations').addEventListener('click', event => {
        const button = event.target.closest('[data-open-topic]');
        if (!button) return;
        const topic = topicFor.get(button.dataset.openTopic);
        state.module = topic.module;
        byId('topic-search').value = '';
        openView('library');
        byId('topic-' + topic.id).scrollIntoView({ block: 'center' });
      });
      byId('module-tabs').addEventListener('click', event => {
        const button = event.target.closest('[data-module]');
        if (!button) return;
        state.module = button.dataset.module;
        state.book = 'all';
        state.chapter = 'all';
        renderLibrary();
      });
      byId('topic-search').addEventListener('input', renderLibrary);
      byId('topics').addEventListener('click', event => {
        const button = event.target.closest('[data-launch]');
        if (!button) return;
        const scenarioId = button.dataset.launch;
        if (!scenarioFor.has(scenarioId)) {
          byId('stage-message').textContent = '未找到该实验场景';
          return;
        }
        if (scenarioId !== state.scenario.id) setScenario(scenarioId);
        openView('lab');
      });
      byId('topics').addEventListener('click', event => {
        const button = event.target.closest('[data-open-experiment]');
        if (!button) return;
        setExperiment(button.dataset.openExperiment);
        openView('experiments');
      });
      byId('book-filter').addEventListener('change', event => {
        state.book = event.target.value;
        state.module = 'all';
        state.chapter = 'all';
        renderLibrary();
      });
      byId('chapter-filter').addEventListener('change', event => {
        state.chapter = event.target.value;
        renderLibrary();
      });
      byId('experiment-book-filter').addEventListener('change', event => {
        state.experimentBook = event.target.value;
        state.experimentChapter = 'all';
        renderExperiments();
      });
      byId('experiment-chapter-filter').addEventListener('change', event => {
        state.experimentChapter = event.target.value;
        renderExperiments();
      });
      byId('experiment-search').addEventListener('input', event => {
        state.experimentSearch = event.target.value;
        renderExperiments();
      });
      byId('experiment-list').addEventListener('click', event => {
        const button = event.target.closest('[data-experiment]');
        if (button) setExperiment(button.dataset.experiment);
      });
      byId('experiment-detail').addEventListener('change', event => {
        if (event.target.id !== 'experiment-reagent') return;
        state.experimentFocus = null;
        state.experimentReagent = event.target.value;
        state.experimentLiveFeedback = '已选择 ' + reagentFor.get(state.experimentReagent).name + '。';
        renderExperimentDetail();
      });
      byId('experiment-detail').addEventListener('click', event => {
        const button = event.target.closest('button[data-experiment-step], button[data-reset-experiment], button[data-launch-scenario], button[data-open-equation], button[data-export-experiment], button[data-experiment-side], button[data-experiment-amount], button[data-experiment-add]');
        if (!button) return;
        if (button.dataset.experimentStep !== undefined) {
          const index = Number(button.dataset.experimentStep);
          if (index < state.experimentStep) replayExperimentStep(index);
          else advanceExperiment(index);
        } else if (button.dataset.experimentSide || button.dataset.experimentAmount || button.dataset.experimentAdd) {
          updateExperimentBenchControl(button);
        } else if (button.dataset.resetExperiment) {
          setExperiment(button.dataset.resetExperiment);
        } else if (button.dataset.launchScenario) {
          setScenario(button.dataset.launchScenario);
          openView('lab');
        } else if (button.dataset.openEquation) {
          openEquation(button.dataset.openEquation);
        } else if (button.dataset.exportExperiment) {
          exportExperimentReport();
        }
      });
      byId('equation-search').addEventListener('input', event => {
        state.equationSearch = event.target.value;
        renderEquations();
      });
    }

    makeSelectors();
    bindControls();
    setScenario('carbonate');
    restorePersistedSession();
    persistenceReady = true;
