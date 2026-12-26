import { describe, expect, it } from 'vitest';
import {
  HOME_CUBE_ORIENTATION,
  getCubeRotation,
  getFlightPose,
  toCubeTransform,
} from '../src/utils/cubeFlight.js';
import { getWorkCubeOrientation } from '../src/utils/works.js';

const home = {
  x: 578,
  y: 380,
  size: 280,
  perspective: 1200,
  rotation: getCubeRotation(HOME_CUBE_ORIENTATION),
};
const works = {
  x: 1115,
  y: 250,
  size: 152,
  perspective: 900,
  rotation: getCubeRotation(getWorkCubeOrientation('music')),
};
const flight = { home, works, from: 0, to: 1, strength: 1 };

describe('HOMEとWORKSの間を飛ぶCube', () => {
  it('両端では、それぞれのページのCubeとぴったり重なる', () => {
    for (const [progress, page, skin] of [
      [0, home, 0],
      [1, works, 1],
    ]) {
      const pose = getFlightPose({ ...flight, progress });
      expect([pose.x, pose.y]).toEqual([page.x, page.y]);
      expect(pose.size).toBeCloseTo(page.size);
      expect(pose.perspective * pose.size).toBeCloseTo(page.perspective);
      expect(pose.rotation.angleTo(page.rotation)).toBeCloseTo(0);
      expect([pose.skin, pose.label]).toEqual([skin, skin]);
    }
  });

  it('戻るときは、行きの逆再生になる', () => {
    for (const progress of [0.2, 0.5, 0.8])
      expect(getFlightPose({ ...flight, from: 1, to: 0, progress })).toEqual(
        getFlightPose({ ...flight, progress: 1 - progress }),
      );
  });

  it('面の色が切り替わりきるまで、WORKSの文字を重ねない', () => {
    for (let progress = 0; progress <= 1; progress += 0.02) {
      const { skin, label } = getFlightPose({ ...flight, progress });
      if (skin < 1) expect(label).toBe(0);
    }
  });

  it('CSSの rotateZ rotateX rotateY と同じ向きを作る', () => {
    const matrix = toCubeTransform(getCubeRotation({ x: 0, y: -90 }))
      .match(/-?[\d.]+(e-?\d+)?/g)
      .slice(1)
      .map(Number);
    // rotateY(-90deg): 右の面(+x)が手前(+z)を向く。
    [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1].forEach((value, index) =>
      expect(matrix[index]).toBeCloseTo(value),
    );
  });

  it('強さを極端にしても、計算が壊れない', () => {
    for (const strength of [0, 5])
      for (let progress = 0; progress <= 1; progress += 0.1)
        expect(JSON.stringify(getFlightPose({ ...flight, strength, progress }))).not.toMatch(
          /NaN|Infinity|null/,
        );
  });
});
