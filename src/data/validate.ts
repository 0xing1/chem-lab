import { labDataSchema, type LabData } from './schema';
import { isExperimentAction } from '../domain/experiment-actions';
import { auditCurriculum, type CurriculumAuditStats } from '../domain/curriculum-audit';

export interface DataValidationReport {
  chapters: number;
  chapterTopicLinks: number;
  topics: number;
  equations: number;
  experiments: number;
  rules: number;
  coveredChapters: number;
  equationCoverage: number;
  curriculumAudit: CurriculumAuditStats;
  errors: string[];
}

function addCount(target: Record<string, number>, key: string, value: number, factor: number): void {
  target[key] = (target[key] ?? 0) + value * factor;
}

function assertUnique(ids: string[], label: string, errors: string[]): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) errors.push(`${label} duplicate: ${id}`);
    seen.add(id);
  }
}

function validateConservation(data: LabData, errors: string[]): void {
  for (const rule of data.rules) {
    const atoms: Record<string, number> = {};
    let charge = 0;
    let hasUnknownParticle = false;
    for (const [particleId, amount] of Object.entries(rule.uses)) {
      const particle = data.particles[particleId];
      if (!particle) {
        hasUnknownParticle = true;
        errors.push(`rule ${rule.id} uses missing particle: ${particleId}`);
        continue;
      }
      for (const [element, count] of Object.entries(particle.atoms)) addCount(atoms, element, count, -amount);
      charge -= particle.charge * amount;
    }
    for (const [particleId, amount] of Object.entries(rule.makes)) {
      const particle = data.particles[particleId];
      if (!particle) {
        hasUnknownParticle = true;
        errors.push(`rule ${rule.id} makes missing particle: ${particleId}`);
        continue;
      }
      for (const [element, count] of Object.entries(particle.atoms)) addCount(atoms, element, count, amount);
      charge += particle.charge * amount;
    }
    if (!hasUnknownParticle) {
      const unbalancedAtoms = Object.entries(atoms).filter(([, count]) => count !== 0);
      if (unbalancedAtoms.length > 0 || charge !== 0) {
        const atomSummary = unbalancedAtoms.map(([element, count]) => `${element}=${count}`).join(', ');
        errors.push(`rule ${rule.id} conservation failed: atoms [${atomSummary}] charge=${charge}`);
      }
    }
  }
}

export function validateLabData(input: unknown): DataValidationReport {
  const data = labDataSchema.parse(input);
  const errors: string[] = [];
  const topics = data.modules.flatMap((module) => module.topics);
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]));
  const reagentsById = new Map(data.reagents.map((reagent) => [reagent.id, reagent]));
  const curriculumAudit = auditCurriculum(data);
  errors.push(...curriculumAudit.errors.map((item) => `${item.code}: ${item.message}`));

  assertUnique(Object.keys(data.particles), 'particle', errors);
  assertUnique(data.reagents.map((reagent) => reagent.id), 'reagent', errors);
  assertUnique(data.rules.map((rule) => rule.id), 'rule', errors);
  assertUnique(data.scenarios.map((scenario) => scenario.id), 'scenario', errors);
  assertUnique(data.curriculumChapters.map((chapter) => chapter.id), 'chapter', errors);
  assertUnique(topics.map((topic) => topic.id), 'topic', errors);
  assertUnique(data.equations.map((equation) => equation.id), 'equation', errors);
  assertUnique(data.experiments.map((experiment) => experiment.id), 'experiment', errors);

  const expectedCounts: Array<[string, number, number]> = [
    ['chapter', data.curriculumChapters.length, 21],
    ['topic', topics.length, 127],
    ['equation', data.equations.length, 96],
    ['experiment', data.experiments.length, 46],
    ['rule', data.rules.length, 11],
  ];
  for (const [label, actual, expected] of expectedCounts) {
    if (actual !== expected) errors.push(`${label} count expected ${expected}, got ${actual}`);
  }

  const membershipIds: string[] = [];
  for (const chapter of data.curriculumChapters) {
    for (const topicId of chapter.topicIds) {
      membershipIds.push(topicId);
      const topic = topicsById.get(topicId);
      if (!topic || topic.chapter !== chapter.id) {
        errors.push(`chapter topic mismatch: ${chapter.id} -> ${topicId}`);
      }
    }
  }
  if (membershipIds.length !== topics.length || new Set(membershipIds).size !== topics.length) {
    errors.push(`chapter topic memberships expected ${topics.length}, got ${membershipIds.length}`);
  }

  for (const reagent of data.reagents) {
    for (const particleId of Object.keys(reagent.parts)) {
      if (!data.particles[particleId]) errors.push(`reagent ${reagent.id} missing particle: ${particleId}`);
    }
  }
  for (const scenario of data.scenarios) {
    if (!reagentsById.has(scenario.start)) errors.push(`scenario ${scenario.id} missing start reagent: ${scenario.start}`);
    for (const side of ['a', 'b'] as const) {
      const sample = scenario.initial[side];
      for (const [reagentId] of sample) {
        if (!reagentsById.has(reagentId)) errors.push(`scenario ${scenario.id} ${side} missing reagent: ${reagentId}`);
      }
    }
  }

  validateConservation(data, errors);

  const coveredChapterIds = new Set<string>();
  const usedEquationIds = new Set<string>();
  for (const experiment of data.experiments) {
    const matchingChapters = data.curriculumChapters.filter(
      (chapter) => chapter.book === experiment.book && chapter.name.endsWith(` · ${experiment.chapter}`),
    );
    if (matchingChapters.length === 1) coveredChapterIds.add(matchingChapters[0].id);
    if (experiment.steps.length !== 4) errors.push(`experiment ${experiment.id} step count: ${experiment.steps.length}`);
    assertUnique(experiment.steps.map((step) => step.id), `experiment ${experiment.id} step`, errors);
    for (const [index, step] of experiment.steps.entries()) {
      const expectedId = `step-${index + 1}`;
      if (step.id !== expectedId) errors.push(`experiment ${experiment.id} step id expected ${expectedId}, got ${step.id}`);
      if (!isExperimentAction(step.action)) errors.push(`experiment ${experiment.id} step ${step.id} unknown action: ${step.action}`);
    }
    for (const equationId of experiment.equationIds) {
      usedEquationIds.add(equationId);
    }
  }

  if (errors.length > 0) throw new Error(`Data validation failed:\n${errors.join('\n')}`);
  return {
    chapters: data.curriculumChapters.length,
    chapterTopicLinks: membershipIds.length,
    topics: topics.length,
    equations: data.equations.length,
    experiments: data.experiments.length,
    rules: data.rules.length,
    coveredChapters: coveredChapterIds.size,
    equationCoverage: usedEquationIds.size,
    curriculumAudit: curriculumAudit.stats,
    errors,
  };
}
