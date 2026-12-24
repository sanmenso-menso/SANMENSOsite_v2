import { describe, expect, it } from 'vitest';
import {
  BREAK_COVERAGE,
  SCRATCH_SPACING,
  createScratchCoverage,
  createScratchDots,
  getScratchPath,
  getWallState,
} from '../src/utils/scratchWall.js';

const WIDTH = 888;
const HEIGHT = 552;

describe('スクラッチの軌跡', () => {
  it('速く動かしても、前回の位置から間を空けずに削る', () => {
    const from = { x: 20, y: 40 };
    const to = { x: 620, y: 240 };
    const path = [from, ...getScratchPath(from, to)];

    expect(path.at(-1)).toEqual(to);
    for (let index = 1; index < path.length; index++) {
      const gap = Math.hypot(path[index].x - path[index - 1].x, path[index].y - path[index - 1].y);
      expect(gap).toBeLessThanOrEqual(SCRATCH_SPACING + 1e-9);
    }
  });

  it('削り始めや、動きがわずかなときは1回だけ削る', () => {
    expect(getScratchPath(null, { x: 5, y: 5 })).toEqual([{ x: 5, y: 5 }]);
    expect(getScratchPath({ x: 5, y: 5 }, { x: 5, y: 5 })).toHaveLength(1);
  });
});

describe('削った面積', () => {
  it('実際に覆った面積とほぼ同じ割合になる', () => {
    const coverage = createScratchCoverage();
    coverage.clearDot({ x: 400, y: 250, radius: 100 }, WIDTH, HEIGHT);
    const expected = (Math.PI * 100 ** 2) / (WIDTH * HEIGHT);
    expect(coverage.getRatio()).toBeCloseTo(expected, 2);
  });

  it('同じ場所を削り続けても増え続けない', () => {
    const coverage = createScratchCoverage();
    for (let count = 0; count < 5000; count++)
      for (const dot of createScratchDots({ x: 400, y: 250 }))
        coverage.clearDot(dot, WIDTH, HEIGHT);
    expect(coverage.getRatio()).toBeLessThan(0.01);
    expect(getWallState(coverage.getRatio()).isBroken).toBe(false);
  });

  it('壁の外や大きさのない壁でも数え間違えない', () => {
    const coverage = createScratchCoverage();
    coverage.clearDot({ x: -50, y: -50, radius: 10 }, WIDTH, HEIGHT);
    coverage.clearDot({ x: 5000, y: 5000, radius: 10 }, WIDTH, HEIGHT);
    coverage.clearDot({ x: 0, y: 0, radius: 10 }, 0, 0);
    expect(coverage.getRatio()).toBe(0);
    coverage.clearDot({ x: WIDTH / 2, y: HEIGHT / 2, radius: 5000 }, WIDTH, HEIGHT);
    expect(coverage.getRatio()).toBe(1);
  });
});

it('壊れる直前ほど強く揺れ、決めた割合に達すると壊れる', () => {
  const at = (progress) => getWallState(BREAK_COVERAGE * progress);
  expect(at(0)).toEqual({ isBroken: false, shakeLevel: 0 });
  expect(at(0.79)).toEqual({ isBroken: false, shakeLevel: 0 });
  expect(at(0.85)).toEqual({ isBroken: false, shakeLevel: 1 });
  expect(at(0.93)).toEqual({ isBroken: false, shakeLevel: 2 });
  expect(at(0.97)).toEqual({ isBroken: false, shakeLevel: 3 });
  expect(at(1).isBroken).toBe(true);
});
