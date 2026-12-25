import { describe, expect, it } from 'vitest';
import { labData } from '../../src/data/compose';
import { labDataSchema } from '../../src/data/schema';
import { validateLabData } from '../../src/data/validate';

describe('chemistry data schema and validation', () => {
  it('accepts the extracted curriculum data and preserves its four counts', () => {
    const parsed = labDataSchema.parse(labData);
    const topics = parsed.modules.flatMap((module) => module.topics);
    expect(parsed.curriculumChapters).toHaveLength(21);
    expect(topics).toHaveLength(127);
    expect(parsed.equations).toHaveLength(96);
    expect(parsed.experiments).toHaveLength(46);
  });

  it('accepts optional topic experiments and textbook edition metadata', () => {
    const candidate = structuredClone(labData) as any;
    candidate.modules[0].topics[0].experiment = 'exp-redox';
    candidate.meta = { textbookEdition: '人教版 2025' };
    expect(labDataSchema.parse(candidate).meta?.textbookEdition).toBe('人教版 2025');
  });

  it('rejects references to missing particles, scenarios, equations, or experiments', () => {
    const candidate = structuredClone(labData) as any;
    candidate.rules[0].uses.missingParticle = 1;
    expect(() => validateLabData(candidate)).toThrow(/missingParticle/);

    candidate.rules[0].uses = { h: 1, oh: 1 };
    candidate.modules[0].topics[0].launch = 'missing-scenario';
    expect(() => validateLabData(candidate)).toThrow(/missing-scenario/);
  });

  it('rejects a rule whose atoms or charge are not conserved', () => {
    const candidate = structuredClone(labData) as any;
    candidate.rules[0].makes = { co2: 1 };
    expect(() => validateLabData(candidate)).toThrow(/conservation/);
  });

  it('rejects an experiment step with an unknown action', () => {
    const candidate = structuredClone(labData) as any;
    candidate.experiments[0].steps[0].action = 'unknown-action';
    expect(() => labDataSchema.parse(candidate)).toThrow();
  });

  it('reports a non-canonical step id with the experiment id', () => {
    const candidate = structuredClone(labData) as any;
    candidate.experiments[0].steps[0].id = 'setup';
    expect(() => validateLabData(candidate)).toThrow(/experiment exp-redox step id expected step-1/);
  });
});
