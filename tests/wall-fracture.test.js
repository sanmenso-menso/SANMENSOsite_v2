import { describe, expect, it } from 'vitest';
import {
  createDebris,
  getDebrisPose,
  getDebrisSeconds,
  toMatrix,
} from '../src/utils/wallDebris.js';
import { getFracture } from '../src/utils/wallFracture.js';

const getArea = (points) =>
  points.reduce((sum, [x, y], index) => {
    const [nx, ny] = points[(index + 1) % points.length];
    return sum + (x * ny - nx * y) / 2;
  }, 0);
const contains = (points, [x, y]) =>
  points.reduce((inside, [ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
  }, false);

describe('壁の割れ方', () => {
  const walls = [
    { width: 888, height: 552 },
    { width: 350, height: 498 },
    { width: 280, height: 380 },
    { width: 888, height: 240 },
    { width: 888, height: 1000 },
  ];

  it.each(walls)('破片が壁をすき間なく埋め、抜ける破片の合計が穴と一致する %o', (wall) => {
    const { pieces, outline } = getFracture(wall);
    const sum = (list) => list.reduce((total, { points }) => total + getArea(points), 0);
    expect(sum(pieces)).toBeCloseTo(1, 6);
    expect(sum(pieces.filter(({ isLoose }) => isLoose))).toBeCloseTo(getArea(outline), 6);
  });

  it.each(walls)('穴は壁の中央に1つだけ開き、壁の縁には届かない %o', (wall) => {
    const { outline } = getFracture(wall);
    expect(contains(outline, [0.5, 0.5])).toBe(true);
    expect(getArea(outline)).toBeGreaterThan(0.3);
    for (const value of outline.flat()) {
      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('同じ縦横比なら、いつも同じ割れ方になる', () => {
    expect(getFracture({ width: 444, height: 276 })).toBe(getFracture({ width: 888, height: 552 }));
  });

  it('大きさがまだ決まっていなくても、割れ方を返す', () => {
    expect(getFracture({ width: 0, height: 0 }).outline.length).toBeGreaterThan(2);
  });
});

describe('破片の動き', () => {
  const target = [444, 276];
  const list = getFracture({ width: 888, height: 552 }).pieces.map(({ center: [x, y] }, index) =>
    createDebris({ center: [x * 888, y * 552], size: 40 + index, origin: [200, 100], index }),
  );

  it('割れた点に近い破片から外れ、最初はどれも元の場所にある', () => {
    for (const debris of list) expect(getDebrisPose(debris, 0, target).state).toBe('held');
    const near = createDebris({ center: [200, 100], size: 60, origin: [200, 100], index: 3 });
    const far = createDebris({ center: [880, 500], size: 60, origin: [200, 100], index: 3 });
    expect(near.delay).toBeLessThan(far.delay);
  });

  it('動き始めは元の場所と向きから滑らかにつながる', () => {
    for (const debris of list) {
      const pose = getDebrisPose(debris, debris.delay + 0.001, target);
      const matrix = toMatrix(pose, debris.center);
      [1, 0, 0, 1, 0, 0].forEach((value, index) =>
        expect(Math.abs(matrix[index] - value)).toBeLessThan(0.05),
      );
    }
  });

  it('小さくなり続け、決めた秒数のあとには1つも残らない', () => {
    const end = getDebrisSeconds(list);
    expect(end).toBeLessThan(5);
    for (const debris of list) {
      const scales = [0.3, 0.6, 0.9, 1.2, 1.5].map((t) => getDebrisPose(debris, t, target).scale);
      expect(scales).toEqual([...scales].sort((a, b) => b - a));
      expect(getDebrisPose(debris, end + 0.01, target).state).toBe('gone');
    }
  });
});
