import particles from './particles.json' with { type: 'json' };
import reagents from './reagents.json' with { type: 'json' };
import rules from './rules.json' with { type: 'json' };
import scenarios from './scenarios.json' with { type: 'json' };
import modules from './modules.json' with { type: 'json' };
import chapters from './chapters.json' with { type: 'json' };
import equations from './equations.json' with { type: 'json' };
import experiments from './experiments.json' with { type: 'json' };
import type { LabData } from './schema';

export const labData: LabData = {
  particles,
  reagents,
  rules,
  scenarios,
  modules,
  curriculumChapters: chapters.chapters,
  equations,
  experiments,
  contentVersion: chapters.meta.contentVersion,
} as unknown as LabData;

export function serializeLabData(): string {
  return JSON.stringify(labData);
}
