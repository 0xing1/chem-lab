import { describe, expect, it } from 'vitest';
import { labData } from '../../src/data/compose';
import {
  addParticles,
  amountIn,
  dropOpenVesselGas,
  emptyVessel,
  hasParticle,
  prepareSample,
  shiftAmount,
  vesselSignature,
} from '../../src/domain/chemistry/mixture';
import { elementAndChargeTotals, inspectDatabase, resolveMixture } from '../../src/domain/chemistry/rules';
import { makeAddition, notModelledTogether, supportedUnchanged } from '../../src/domain/chemistry/resolve';
import { indicatorReading, paperReading } from '../../src/domain/chemistry/indicator';
import { describeVessel, equationFor, equationSide, particleLabel, solidsIn } from '../../src/domain/chemistry/describe';
import { challengeHasEvidence } from '../../src/domain/chemistry/challenge';

const reagentFor = new Map(labData.reagents.map((reagent) => [reagent.id, reagent]));
const scenarioFor = new Map(labData.scenarios.map((scenario) => [scenario.id, scenario]));
const ruleFor = new Map(labData.rules.map((rule) => [rule.id, rule]));

describe('legacy chemistry pure functions', () => {
  it('amountIn returns a particle amount and zero for an absent particle', () => {
    expect(amountIn({ h: 2 }, 'h')).toBe(2);
    expect(amountIn({}, 'oh')).toBe(0);
  });

  it('hasParticle uses the legacy absence threshold', () => {
    expect(hasParticle({ h: 1 }, 'h')).toBe(true);
    expect(hasParticle({ h: 1e-8 }, 'h')).toBe(false);
  });

  it('elementAndChargeTotals calculates elemental and charge totals', () => {
    expect(elementAndChargeTotals({ h: 1, oh: 1 })).toEqual({ charge: 0, H: 2, O: 1 });
  });

  it('inspectDatabase accepts the extracted data', () => {
    expect(() => inspectDatabase()).not.toThrow();
  });

  it('shiftAmount adds, removes, and rejects negative particle amounts', () => {
    const mixture = { h: 1 };
    shiftAmount(mixture, 'h', -1);
    expect(mixture).toEqual({});
    shiftAmount(mixture, 'oh', 2);
    expect(mixture).toEqual({ oh: 2 });
    expect(() => shiftAmount(mixture, 'oh', -3)).toThrow(/粒子余量小于零/);
  });

  it('resolveMixture applies the chalk acid rule to completion', () => {
    const mixture = { caco3: 1, h: 2 };
    const events = resolveMixture(mixture);
    expect(events).toEqual([{ id: 'chalk-acid', extent: 1 }]);
    expect(mixture).toEqual({ ca: 1, co2: 1, h2o: 1 });
  });

  it('dropOpenVesselGas removes gas particles from an open vessel', () => {
    const mixture = { co2: 1, h2o: 1 };
    dropOpenVesselGas(mixture);
    expect(mixture).toEqual({ h2o: 1 });
  });

  it('emptyVessel creates the initial vessel state', () => {
    expect(emptyVessel()).toEqual({ mixture: {}, liquid: 0, indicator: false, paper: null, additions: [] });
  });

  it('addParticles adds reagent particles without mutating the source vessel', () => {
    const vessel = emptyVessel();
    const after = addParticles(vessel, reagentFor.get('hcl')!, 2);
    expect(vessel).toEqual(emptyVessel());
    expect(after.liquid).toBe(2);
    expect(after.mixture).toEqual({ h: 2, cl: 2 });
    expect(after.additions).toEqual(['hcl']);
  });

  it('prepareSample builds an initial sample and resolves each addition', () => {
    const vessel = prepareSample(scenarioFor.get('carbonate')!.initial.a);
    expect(vessel.additions).toEqual(['water', 'chalk']);
    expect(vessel.mixture).toEqual({ caco3: 1 });
  });

  it('notModelledTogether identifies combinations outside the rule model', () => {
    expect(notModelledTogether({ iron: 1, h: 1 })).toBe(true);
    expect(notModelledTogether({ h: 1, oh: 1 })).toBe(false);
  });

  it('paperReading distinguishes empty, acidic, alkaline, weak alkaline, and neutral samples', () => {
    expect(paperReading(emptyVessel())).toBe('没有可检验的溶液');
    expect(paperReading({ ...emptyVessel(), liquid: 1, mixture: { h: 1 } })).toBe('酸性');
    expect(paperReading({ ...emptyVessel(), liquid: 1, mixture: { oh: 1 } })).toBe('碱性');
    expect(paperReading({ ...emptyVessel(), liquid: 1, mixture: { hco3: 1 } })).toBe('弱碱性');
    expect(paperReading({ ...emptyVessel(), liquid: 1, mixture: { h2o: 1 } })).toBe('接近中性');
  });

  it('indicatorReading reports phenolphthalein in an alkaline sample', () => {
    const vessel = { ...emptyVessel(), liquid: 1, indicator: true, mixture: { oh: 1 } };
    expect(indicatorReading(vessel)).toBe('酚酞显粉红色');
  });

  it('solidsIn returns solid particles', () => {
    const vessel = prepareSample([['calcium', 1], ['carbonate', 1]]);
    expect(solidsIn(vessel)).toEqual([['caco3', 1]]);
  });

  it('describeVessel summarizes solid particles', () => {
    const vessel = prepareSample([['calcium', 1], ['carbonate', 1]]);
    expect(describeVessel(vessel)).toContain('白色固体');
  });

  it('supportedUnchanged recognizes reference additions', () => {
    expect(supportedUnchanged(emptyVessel(), reagentFor.get('water')!)).toBe(true);
    expect(supportedUnchanged(emptyVessel(), reagentFor.get('hcl')!)).toBe(true);
  });

  it('makeAddition returns a modeled chalk acid event and observation', () => {
    const before = prepareSample(scenarioFor.get('carbonate')!.initial.a);
    const outcome = makeAddition(before, reagentFor.get('hcl')!, 2);
    expect(outcome.unknown).toBe(false);
    expect(outcome.events).toEqual([{ id: 'chalk-acid', extent: 1 }]);
    expect(outcome.comment).toContain('白色固体减少');
  });

  it('particleLabel formats gas products', () => {
    expect(particleLabel('co2', true)).toBe('CO₂↑');
  });

  it('equationSide formats particle terms', () => {
    expect(equationSide({ h: 2, oh: 1 })).toBe('2H⁺ + OH⁻');
  });

  it('equationFor formats a rule as a reaction equation', () => {
    expect(equationFor(ruleFor.get('chalk-acid')!)).toBe('CaCO₃(s) + 2H⁺ → Ca²⁺ + CO₂↑ + H₂O');
  });

  it('vesselSignature is stable for equivalent mixtures with different key order', () => {
    const left = { ...emptyVessel(), liquid: 2, mixture: { h: 1, cl: 1 }, indicator: true };
    const right = { ...emptyVessel(), liquid: 2, mixture: { cl: 1, h: 1 }, indicator: true };
    expect(vesselSignature(left)).toBe(vesselSignature(right));
  });

  it('challengeHasEvidence confirms the carbonate control sequence', () => {
    const scenario = scenarioFor.get('carbonate')!;
    const initial = prepareSample(scenario.initial.a);
    const steps = [
      { side: 'a', reagent: 'water', quantity: 1, before: initial, events: [] },
      { side: 'b', reagent: 'hcl', quantity: 1, before: initial, events: [{ id: 'chalk-acid', extent: 1 }] },
    ];
    expect(challengeHasEvidence(scenario, steps)).toBe(true);
  });
});
