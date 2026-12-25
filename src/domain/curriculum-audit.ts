import type { LabData } from '../data/schema';

export type CurriculumAuditSeverity = 'error' | 'warning';

export interface CurriculumAuditFinding {
  severity: CurriculumAuditSeverity;
  code: string;
  path: string;
  message: string;
}

export interface CurriculumAuditStats {
  topics: number;
  topicsWithLaunch: number;
  topicsWithExperiment: number;
  topicsWithoutEntry: number;
  conflictingTopics: number;
  experiments: number;
  experimentsWithoutScenario: number;
  equations: number;
  unreferencedEquations: number;
  crossChapterExperimentLinks: number;
}

export interface CurriculumAuditReport {
  errors: CurriculumAuditFinding[];
  warnings: CurriculumAuditFinding[];
  stats: CurriculumAuditStats;
}

function addFinding(
  findings: CurriculumAuditFinding[],
  severity: CurriculumAuditSeverity,
  code: string,
  path: string,
  message: string,
): void {
  findings.push({ severity, code, path, message });
}

function experimentMatchesTopicChapter(data: LabData, experiment: LabData['experiments'][number], chapterId: string): boolean {
  const chapter = data.curriculumChapters.find((item) => item.id === chapterId);
  return Boolean(chapter && chapter.book === experiment.book && chapter.name.endsWith(` · ${experiment.chapter}`));
}

function experimentMatchesCurriculumChapter(data: LabData, experiment: LabData['experiments'][number]): boolean {
  return data.curriculumChapters.some((chapter) => chapter.book === experiment.book && chapter.name.endsWith(` · ${experiment.chapter}`));
}

export function auditCurriculum(data: LabData): CurriculumAuditReport {
  const errors: CurriculumAuditFinding[] = [];
  const warnings: CurriculumAuditFinding[] = [];
  const topics = data.modules.flatMap((module) => module.topics);
  const topicsByChapter = new Map(data.curriculumChapters.map((chapter) => [chapter.id, chapter]));
  const scenariosById = new Map(data.scenarios.map((scenario) => [scenario.id, scenario]));
  const experimentsById = new Map(data.experiments.map((experiment) => [experiment.id, experiment]));
  const reagentsById = new Map(data.reagents.map((reagent) => [reagent.id, reagent]));
  const equationsById = new Map(data.equations.map((equation) => [equation.id, equation]));
  const referencedEquations = new Set<string>();

  let topicsWithLaunch = 0;
  let topicsWithExperiment = 0;
  let topicsWithoutEntry = 0;
  let conflictingTopics = 0;
  let crossChapterExperimentLinks = 0;

  for (const topic of topics) {
    const hasLaunch = Boolean(topic.launch);
    const hasExperiment = Boolean(topic.experiment);
    if (hasLaunch) topicsWithLaunch += 1;
    if (hasExperiment) topicsWithExperiment += 1;
    if (!hasLaunch && !hasExperiment) {
      topicsWithoutEntry += 1;
      addFinding(warnings, 'warning', 'topic-unlinked', `topic:${topic.id}`, `topic ${topic.id} has no launch or experiment entry`);
    }
    if (hasLaunch && hasExperiment) {
      conflictingTopics += 1;
      addFinding(errors, 'error', 'topic-entry-conflict', `topic:${topic.id}`, `topic ${topic.id} declares both launch and experiment entries`);
    }

    const chapter = topicsByChapter.get(topic.chapter);
    if (!chapter) {
      addFinding(errors, 'error', 'topic-chapter-missing', `topic:${topic.id}`, `topic ${topic.id} missing chapter: ${topic.chapter}`);
    } else {
      if (topic.book !== chapter.book) {
        addFinding(errors, 'error', 'topic-chapter-book-mismatch', `topic:${topic.id}`, `topic ${topic.id} book mismatch: ${topic.book} / ${chapter.book}`);
      }
      if (topic.chapterName !== chapter.name) {
        addFinding(errors, 'error', 'topic-chapter-name-mismatch', `topic:${topic.id}`, `topic ${topic.id} chapter name mismatch: ${topic.chapterName} / ${chapter.name}`);
      }
      if (topic.module && topic.module !== chapter.module) {
        addFinding(errors, 'error', 'topic-chapter-module-mismatch', `topic:${topic.id}`, `topic ${topic.id} module mismatch: ${topic.module} / ${chapter.module}`);
      }
    }

    if (topic.launch && !scenariosById.has(topic.launch)) {
      addFinding(errors, 'error', 'topic-launch-missing', `topic:${topic.id}`, `topic ${topic.id} missing scenario: ${topic.launch}`);
    }
    if (topic.experiment) {
      const experiment = experimentsById.get(topic.experiment);
      if (!experiment) {
        addFinding(errors, 'error', 'topic-experiment-missing', `topic:${topic.id}`, `topic ${topic.id} missing experiment: ${topic.experiment}`);
      } else if (!experimentMatchesTopicChapter(data, experiment, topic.chapter)) {
        crossChapterExperimentLinks += 1;
        addFinding(
          warnings,
          'warning',
          'topic-experiment-chapter-review',
          `topic:${topic.id}`,
          `topic ${topic.id} links ${topic.experiment} across textbook or chapter boundaries and needs manual review`,
        );
      }
    }
  }

  let experimentsWithoutScenario = 0;
  for (const experiment of data.experiments) {
    if (!experimentMatchesCurriculumChapter(data, experiment)) {
      addFinding(errors, 'error', 'experiment-chapter-missing', `experiment:${experiment.id}`, `experiment ${experiment.id} chapter mismatch: ${experiment.book} / ${experiment.chapter}`);
    }
    if (!experiment.scenarioId) {
      experimentsWithoutScenario += 1;
      addFinding(warnings, 'warning', 'experiment-without-scenario', `experiment:${experiment.id}`, `experiment ${experiment.id} has no scenarioId`);
    } else if (!scenariosById.has(experiment.scenarioId)) {
      addFinding(errors, 'error', 'experiment-scenario-missing', `experiment:${experiment.id}`, `experiment ${experiment.id} missing scenario: ${experiment.scenarioId}`);
    }
    for (const reagentId of experiment.reagentIds) {
      if (!reagentsById.has(reagentId)) {
        addFinding(errors, 'error', 'experiment-reagent-missing', `experiment:${experiment.id}`, `experiment ${experiment.id} missing reagent: ${reagentId}`);
      }
    }
    for (const equationId of experiment.equationIds) {
      referencedEquations.add(equationId);
      if (!equationsById.has(equationId)) {
        addFinding(errors, 'error', 'experiment-equation-missing', `experiment:${experiment.id}`, `experiment ${experiment.id} missing equation: ${equationId}`);
      }
    }
  }

  for (const equation of data.equations) {
    if (!referencedEquations.has(equation.id)) {
      addFinding(warnings, 'warning', 'equation-unreferenced', `equation:${equation.id}`, `equation ${equation.id} is not referenced by an experiment`);
    }
  }

  return {
    errors,
    warnings,
    stats: {
      topics: topics.length,
      topicsWithLaunch,
      topicsWithExperiment,
      topicsWithoutEntry,
      conflictingTopics,
      experiments: data.experiments.length,
      experimentsWithoutScenario,
      equations: data.equations.length,
      unreferencedEquations: data.equations.length - referencedEquations.size,
      crossChapterExperimentLinks,
    },
  };
}
