import { expect, it } from 'vitest';
import { copperAmount, coatingScale } from '../../src/scene/deposition';
const copper = { substanceId:'copper', phase:'solid', amountMol:.001 };
const iron = { substanceId:'iron', phase:'solid', amountMol:.004 };
const produced = { vesselId:'a', products:[copper] };

it('铜片作为原料或离子存在时不额外生成红铜层', () => {
  expect(copperAmount('a', [copper], [])).toEqual({retained:0,produced:0});
  expect(copperAmount('a', [iron], [{ vesselId:'a',products:[{...copper,phase:'aqueous'}] }]).produced).toBe(0);
});
it('只对产物所在容器显示沉积，余铁可以保留铜层', () => {
  expect(copperAmount('b', [iron], [produced]).produced).toBe(0);
  expect(copperAmount('a', [iron], [produced]).produced).toBeCloseTo(.001);
  expect(copperAmount('a', [iron,copper], []).retained).toBeCloseTo(.001);
});
it('接触前无铜层，接触后逐渐覆盖且受生成量限制', () => {
  expect(coatingScale(-1,.002,.11)).toBe(0);
  expect(coatingScale(.6,.002,.1)).toBeGreaterThan(coatingScale(.6,.002,.9));
  expect(coatingScale(2.5,.0005,.5)).toBeCloseTo(.5);
  expect(coatingScale(4,.002,1)).toBe(1);
  expect(coatingScale(4,0,.8)).toBe(0);
});
