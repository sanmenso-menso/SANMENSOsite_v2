import { describe, expect, it } from 'vitest';
import { getHoleLeap, getMoveLeap } from '../src/utils/petLeap.js';

const options = { isDeeper: true, facing: 1, viewportHeight: 800 };

describe('pet leap', () => {
  it('stays in the air for the whole move and lands at its end', () => {
    expect(getMoveLeap(0, 0, options).lift).toBeCloseTo(0);
    expect(getMoveLeap(1, 0, options).lift).toBeCloseTo(0);
    for (let progress = 0.15; progress < 0.87; progress += 0.05)
      expect(getMoveLeap(progress, 0, options).lift).toBeGreaterThan(20);
    expect(getMoveLeap(1, 0, options)).toMatchObject({
      scaleX: expect.closeTo(1),
      spin: expect.closeTo(0),
    });
  });

  it('looks farther when going deeper and nearer when coming back', () => {
    expect(getMoveLeap(0.5, 0, options).scaleX).toBeLessThan(1);
    expect(getMoveLeap(0.5, 0, { ...options, isDeeper: false }).scaleX).toBeGreaterThan(1);
  });

  it('jumps from the dock into the hole and disappears', () => {
    const places = { start: { x: 900, y: 700 }, target: { x: 640, y: 400 } };
    expect(getHoleLeap(0, 0, places)).toMatchObject({ x: 900, y: 700, size: 1 });
    const end = getHoleLeap(0.799, 0, places);
    expect(Math.hypot(end.x - 640, end.y - 400)).toBeLessThan(5);
    expect(end.size).toBeLessThan(0.1);
    expect(getHoleLeap(0.8, 0, places)).toBeNull();
  });

  it('comes back out of the hole and lands where it left', () => {
    const places = {
      start: { x: 900, y: 700 },
      target: { x: 640, y: 400 },
      isReturning: true,
    };
    expect(getHoleLeap(0.2, 0, places)).toBeNull();
    expect(getHoleLeap(0.4, 0, places).size).toBeLessThan(0.2);
    const landed = getHoleLeap(1, 0, places);
    expect(landed.x).toBeCloseTo(900);
    expect(landed.y).toBeCloseTo(700);
    expect(landed.size).toBeCloseTo(1);
  });
});
