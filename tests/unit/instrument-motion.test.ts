import { expect, it } from 'vitest';
import { dropperPose, flocSeed, stockRadius } from '../../src/scene/instrumentMotion';

it('胶帽固定在滴管颈部，液柱从吸口开始伸缩', () => {
  for (let i = 0; i <= 20; i++) {
    const p = dropperPose(i / 20, 1 - i / 20);
    expect(.53 * p.length + p.bulbY).toBeCloseTo(.53, 9);
    expect(.012 * p.fill + p.columnY).toBeCloseTo(.012, 9);
    expect(p.width).toBeGreaterThan(.74);
    expect(p.fill).toBeGreaterThan(0);
  }
});

it('倾倒液体和瓶肩、瓶颈之间留有间隙', () => {
  for (let k = 0; k <= 102; k++) {
    const y = .09 + k * .01;
    const radius = stockRadius(y);
    expect(radius).toBeLessThanOrEqual(.296);
    expect(radius).toBeGreaterThan(0);
    if (y >= .7) expect(radius).toBeLessThan(.0975);
  }
});

it('絮团分组稳定且不接触杯壁', () => {
  const samples = Array.from({ length: 630 }, (_, i) => flocSeed(i));
  expect(samples[413]).toEqual(flocSeed(413));
  expect(Math.max(...samples.map(s => s.radius))).toBeLessThan(.912);
  expect(Math.min(...samples.map(s => s.speed))).toBeGreaterThanOrEqual(0);
  expect(Math.max(...samples.map(s => s.birth))).toBeLessThanOrEqual(1);
  const distances = samples.map((s,i) => {
    const anchor = samples[i - i % 7];
    return Math.hypot(s.radius * Math.sin(s.angle) - anchor.radius * Math.sin(anchor.angle),
      s.radius * Math.cos(s.angle) - anchor.radius * Math.cos(anchor.angle));
  });
  expect(Math.max(...distances)).toBeLessThan(.121);
});
