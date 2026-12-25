import { z } from 'zod';
import { EXPERIMENT_ACTION_VALUES } from '../domain/experiment-actions';

const countMapSchema = z.record(z.string(), z.number().int().nonnegative());
const positiveCountMapSchema = z.record(z.string(), z.number().int().positive());

export const particleSchema = z.object({
  formula: z.string().min(1),
  atoms: countMapSchema,
  charge: z.number().int(),
  phase: z.string().min(1),
  color: z.string().optional(),
  name: z.string().optional(),
  precipitate: z.boolean().optional(),
}).passthrough();

export const reagentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  formula: z.string().min(1),
  kind: z.string().min(1),
  color: z.string().min(1),
  parts: countMapSchema,
}).passthrough();

export const ruleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  uses: positiveCountMapSchema,
  makes: positiveCountMapSchema,
  visual: z.string().min(1),
  observation: z.string().min(1),
  why: z.string().min(1),
  topic: z.string().min(1),
}).passthrough();

const sampleSchema = z.array(z.tuple([z.string().min(1), z.number().int().positive()]));

export const scenarioSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  tag: z.string().min(1),
  groups: z.array(z.string().min(1)),
  initial: z.object({ a: sampleSchema, b: sampleSchema }).passthrough(),
  start: z.string().min(1),
  size: z.number().int().positive(),
  ready: z.string().min(1),
  question: z.string().optional(),
  choices: z.array(z.string().min(1)).optional(),
  answer: z.number().int().nonnegative().optional(),
  need: z.string().optional(),
  correct: z.string().optional(),
  retry: z.string().optional(),
}).passthrough();

export const topicSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  body: z.string().min(1),
  point: z.string().min(1),
  chapter: z.string().min(1),
  chapterName: z.string().min(1),
  book: z.string().min(1),
  launch: z.string().min(1).optional(),
  module: z.string().min(1).optional(),
  experiment: z.string().min(1).optional(),
}).passthrough();

export const moduleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  topics: z.array(topicSchema),
}).passthrough();

export const chapterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  book: z.string().min(1),
  module: z.string().min(1),
  topicIds: z.array(z.string().min(1)),
}).passthrough();

export const equationSchema = z.object({
  id: z.string().min(1),
  group: z.string().min(1),
  equation: z.string().min(1),
  meaning: z.string().min(1),
}).passthrough();

export const experimentStepSchema = z.object({
  id: z.string().min(1),
  action: z.enum(EXPERIMENT_ACTION_VALUES),
  label: z.string().min(1),
  detail: z.string().min(1),
  observation: z.string().min(1),
}).passthrough();

export const experimentSchema = z.object({
  id: z.string().min(1),
  book: z.string().min(1),
  chapter: z.string().min(1),
  title: z.string().min(1),
  goal: z.string().min(1),
  kind: z.string().min(1),
  materials: z.string().min(1),
  equationIds: z.array(z.string()),
  steps: z.array(experimentStepSchema),
  result: z.string().min(1),
  scenarioId: z.string().min(1).optional(),
  reagentIds: z.array(z.string()),
}).passthrough();

export const chaptersFileSchema = z.object({
  meta: z.object({
    contentVersion: z.string().min(1),
    textbookEdition: z.string().min(1).optional(),
  }).passthrough(),
  chapters: z.array(chapterSchema),
}).passthrough();

export const labDataSchema = z.object({
  particles: z.record(z.string(), particleSchema),
  reagents: z.array(reagentSchema),
  rules: z.array(ruleSchema),
  scenarios: z.array(scenarioSchema),
  modules: z.array(moduleSchema),
  curriculumChapters: z.array(chapterSchema),
  equations: z.array(equationSchema),
  experiments: z.array(experimentSchema),
  contentVersion: z.string().min(1),
  meta: z.object({
    textbookEdition: z.string().min(1).optional(),
  }).passthrough().optional(),
}).passthrough();

export type LabData = z.infer<typeof labDataSchema>;
