import { labData } from '../../data/compose';
import { hasParticle } from './mixture';
import { indicatorReading } from './indicator';
import type { Mixture, Rule, Vessel } from './types';

export function solidsIn(vessel: Vessel): Array<[string, number]> {
  return Object.entries(vessel.mixture).filter(([id]) => labData.particles[id].phase === 'solid');
}

export function describeVessel(vessel: Vessel): string {
  const { mixture } = vessel;
  const solids = solidsIn(vessel);
  const notes: string[] = [];
  if (vessel.liquid) {
    if (indicatorReading(vessel) === '酚酞显粉红色') notes.push('粉红色溶液');
    else if (hasParticle(mixture, 'cu')) notes.push('蓝色溶液');
    else if (hasParticle(mixture, 'fe3')) notes.push('淡黄色溶液');
    else if (hasParticle(mixture, 'fe2')) notes.push('浅绿色溶液');
    else notes.push('透明液体');
  }
  if (solids.length) notes.push(solids.map(([id]) => labData.particles[id].name).join('、'));
  if (vessel.paper) notes.push(`试纸：${vessel.paper}`);
  return notes.join(' · ') || '空杯';
}

export function particleLabel(id: string, product = false): string {
  const particle = labData.particles[id];
  if (!particle) throw new Error(`未知粒子 ${id}`);
  if (particle.phase === 'gas' && product) return `${particle.formula}↑`;
  if (particle.phase === 'solid') return particle.formula + (product && particle.precipitate ? '↓' : '(s)');
  return particle.formula;
}

export function equationSide(terms: Mixture, product = false): string {
  return Object.entries(terms).map(([id, count]) => (count === 1 ? '' : count) + particleLabel(id, product)).join(' + ');
}

export function equationFor(rule: Rule): string {
  return `${equationSide(rule.uses)} → ${equationSide(rule.makes, true)}`;
}
