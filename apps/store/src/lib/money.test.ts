import { describe, expect, it } from 'vitest';
import { percentOff, weightLabel, weightPrice } from './money';

describe('money', () => {
  it('prices a weight in integer micro-euros, to the cent', () => {
    expect(weightPrice(6_300_000, 1000)).toBe(6_300_000);
    expect(weightPrice(6_300_000, 500)).toBe(3_150_000);
    expect(weightPrice(3_200_000, 250)).toBe(800_000);
    expect(weightPrice(12_500_000, 250)).toBe(3_130_000);
    expect(Number.isInteger(weightPrice(3_350_000, 250))).toBe(true);
  });
  it('labels weights and rounds percents down', () => {
    expect(weightLabel(250)).toBe('250 g');
    expect(weightLabel(2000)).toBe('2 kg');
    expect(percentOff(1999)).toBe(19);
  });
});
