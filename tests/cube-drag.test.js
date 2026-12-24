import { describe, expect, it } from 'vitest';
import { getCubeReleaseSpeed, shouldIgnoreCubeClick } from '../src/utils/cubeDrag.js';

describe('Cubeを離したときの勢い', () => {
  const speed = { x: 0.06, y: -0.02 };

  it('動かしながら離すと、勢いをそのまま残す', () => {
    expect(getCubeReleaseSpeed(speed, 0)).toEqual(speed);
    expect(getCubeReleaseSpeed(speed, 50)).toEqual(speed);
  });

  it('動きを止めてからの時間に応じて弱まり、止めて離すと回らない', () => {
    expect(getCubeReleaseSpeed(speed, 75).x).toBeCloseTo(0.03);
    expect(getCubeReleaseSpeed(speed, 75).y).toBeCloseTo(-0.01);
    for (const elapsed of [100, 1500]) {
      const released = getCubeReleaseSpeed(speed, elapsed);
      expect(Math.abs(released.x)).toBe(0);
      expect(Math.abs(released.y)).toBe(0);
    }
  });
});

it('ドラッグ直後のクリックだけを無視し、キーボード操作は受け付ける', () => {
  expect(shouldIgnoreCubeClick({ detail: 1, hasDragged: true })).toBe(true);
  expect(shouldIgnoreCubeClick({ detail: 0, hasDragged: true })).toBe(false);
  expect(shouldIgnoreCubeClick({ detail: 1, hasDragged: false })).toBe(false);
});
