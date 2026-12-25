import { amountIn, hasParticle, notModelledTogether } from './mixture';
import type { Vessel } from './types';

export function paperReading(vessel: Vessel): string {
  const { mixture, liquid } = vessel;
  if (liquid <= 1e-7) return '没有可检验的溶液';
  if (notModelledTogether(mixture)) return '本章模型暂无法判读';
  if (hasParticle(mixture, 'h')) return '酸性';
  if (hasParticle(mixture, 'oh') || hasParticle(mixture, 'co3')) return '碱性';
  if (hasParticle(mixture, 'hco3')) return '弱碱性';
  if (['caco3', 'cu', 'fe2', 'fe3', 'cuoh2', 'feoh3'].some((id) => hasParticle(mixture, id))) return '本章模型暂无法判读';
  return '接近中性';
}

export function indicatorReading(vessel: Vessel): string {
  const { mixture } = vessel;
  if (!vessel.indicator || !vessel.liquid) return '';
  if (['cu', 'fe2', 'fe3', 'cuoh2', 'feoh3'].some((id) => hasParticle(mixture, id))) return '试剂本色可能影响判读';
  const reading = paperReading(vessel);
  if (reading === '碱性') return '酚酞显粉红色';
  if (reading === '酸性' || reading === '接近中性') return '酚酞无明显显色';
  return '此体系的酚酞颜色待确认';
}
