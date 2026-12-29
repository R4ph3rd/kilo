import { describe, expect, it } from 'vitest';
import { createScanGate } from './scanGate';

describe('scan gate', () => {
  it('counts a code held in view once', () => {
    const gate = createScanGate();
    expect(gate.observe('A', 0)).toBe(true);
    for (let at = 200; at <= 10_000; at += 200) expect(gate.observe('A', at)).toBe(false);
  });

  it('ignores a blurred frame or two', () => {
    const gate = createScanGate();
    gate.observe('A', 0);
    gate.observe(null, 200);
    gate.observe(null, 400);
    expect(gate.observe('A', 600)).toBe(false);
  });

  it('counts again once the code has left the view', () => {
    const gate = createScanGate();
    gate.observe('A', 0);
    for (const at of [500, 1000, 1500]) gate.observe(null, at);
    expect(gate.observe('A', 1700)).toBe(true);
  });

  it('counts another code at once and keeps the first one held', () => {
    const gate = createScanGate();
    gate.observe('A', 0);
    expect(gate.observe('B', 150)).toBe(true);
    expect(gate.observe('A', 300)).toBe(false);
  });
});
