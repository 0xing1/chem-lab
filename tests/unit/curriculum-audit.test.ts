import { describe, expect, it } from 'vitest';
import { auditCurriculum } from '../../src/domain/curriculum-audit';
import { labData } from '../../src/data/compose';

describe('curriculum audit', () => {
  it('reports the current curriculum without blocking errors', () => {
    const report = auditCurriculum(labData);

    expect(report.errors).toEqual([]);
    expect(report.stats).toMatchObject({
      topics: 127,
      topicsWithLaunch: 14,
      topicsWithExperiment: 23,
      topicsWithoutEntry: 90,
      experiments: 46,
      experimentsWithoutScenario: 42,
      equations: 96,
      unreferencedEquations: 54,
      crossChapterExperimentLinks: 9,
    });
    expect(report.warnings.length).toBeGreaterThan(0);
  });

  it('rejects a topic with both launch and experiment targets', () => {
    const candidate = structuredClone(labData) as typeof labData;
    const topic = candidate.modules.flatMap((module) => module.topics).find((item) => item.launch);
    expect(topic).toBeDefined();
    topic!.experiment = 'exp-redox';

    expect(auditCurriculum(candidate).errors.map((item) => item.code)).toContain('topic-entry-conflict');
  });

  it('rejects an invalid target and a broken chapter reference', () => {
    const candidate = structuredClone(labData) as typeof labData;
    candidate.modules[0].topics[0].launch = 'missing-scenario';
    candidate.modules[0].topics[0].chapter = 'missing-chapter';

    const report = auditCurriculum(candidate);
    expect(report.errors.map((item) => item.message).join('\n')).toContain('missing-scenario');
    expect(report.errors.map((item) => item.code)).toContain('topic-chapter-missing');
  });

  it('marks cross-chapter links for review instead of silently treating them as aligned', () => {
    const report = auditCurriculum(labData);

    expect(report.warnings.some((item) => item.code === 'topic-experiment-chapter-review' && item.path === 'topic:chemical-bond')).toBe(true);
  });

  it('keeps salt hydrolysis free of the generic pH experiment', () => {
    const topic = labData.modules.flatMap((module) => module.topics).find((item) => item.id === 'salt-hydrolysis');

    expect(topic).toBeDefined();
    expect(topic?.experiment).toBeUndefined();
    expect(auditCurriculum(labData).errors.some((item) => item.path === 'topic:salt-hydrolysis')).toBe(false);
  });
});
