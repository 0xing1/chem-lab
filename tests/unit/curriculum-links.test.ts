import { describe, expect, it } from 'vitest';
import { labData } from '../../src/data/compose';
import { validateLabData } from '../../src/data/validate';

describe('curriculum experiment links', () => {
  it('keeps every declared experiment link resolvable', () => {
    const experiments = new Set(labData.experiments.map(experiment => experiment.id));
    const topics = labData.modules.flatMap(module => module.topics);
    expect(topics.filter(topic => topic.experiment).every(topic => experiments.has(topic.experiment!))).toBe(true);
  });

  it('does not attach the generic pH experiment to salt hydrolysis', () => {
    const topic = labData.modules.flatMap(module => module.topics).find(item => item.id === 'salt-hydrolysis');
    expect(topic).toBeDefined();
    expect(topic?.experiment).toBeUndefined();
  });

  it('preserves the curriculum counts and schema checks', () => {
    const report = validateLabData(labData);
    expect(report).toMatchObject({ chapters: 21, topics: 127, equations: 96, experiments: 46 });
  });
});
