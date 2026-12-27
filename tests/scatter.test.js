import { Matrix4 } from 'three/src/math/Matrix4.js';
import { Vector4 } from 'three/src/math/Vector4.js';
import { describe, expect, it } from 'vitest';
import { getMoveSeconds, getSheetPose } from '../src/utils/pageMoves.js';
import { DEFAULT_DEPTH_SETTINGS } from '../src/utils/routeDepth.js';
import { getHolePose } from '../src/utils/scatter.js';

const SCREENS = [
  ['PC', { width: 1280, height: 800 }],
  ['スマホ', { width: 390, height: 844 }],
];
const PAGES = [0, 1, 2, 3, 4];
const PAIRS = PAGES.flatMap((from) =>
  PAGES.filter((to) => to !== from).map((to) => ({ move: 'dash', from, to })),
);
/** 1(移動が終わり、変形がなくなる)の手前まで。 */
const STEPS = Array.from({ length: 40 }, (_, index) => index / 40);
const settings = { ...DEFAULT_DEPTH_SETTINGS, viewport: SCREENS[0][1] };

/** ページの中の点(中心から測ったpx)が、画面の中心からどこに見えるか。 */
const project = ({ transform }, x, y) => {
  const [focal, ...elements] = transform.match(/-?[\d.]+(?=[,p)])/g).map(Number);
  const matrix = new Matrix4().fromArray(elements.slice(-16));
  const point = new Vector4(x, y, 0, 1).applyMatrix4(matrix);
  const depth = 1 - point.z / focal;
  return depth > 0.05 ? [point.x / depth, point.y / depth] : null;
};
/** ページが画面に映っている左右の範囲。映っていなければnull。 */
const getSeen = (pose, { width }) => {
  if (pose.hidden) return null;
  const points = Array.from({ length: 9 }, (_, index) =>
    project(pose, (index / 8 - 0.5) * width * 0.97, 0),
  ).filter(Boolean);
  const left = Math.max(-width / 2, Math.min(...points.map(([x]) => x)));
  const right = Math.min(width / 2, Math.max(...points.map(([x]) => x)));
  return right > left ? { left, right } : null;
};
const expectInPlace = (pose, { width, height }) => {
  for (const [x, y] of [
    [0, 0],
    [-width / 2, -height / 2],
    [width / 2, height / 2],
  ]) {
    const [px, py] = project(pose, x, y);
    expect(px).toBeCloseTo(x, 1);
    expect(py).toBeCloseTo(y, 1);
  }
};

describe.each(SCREENS)('ページからページへ駆け寄る動き(%s)', (_name, viewport) => {
  const pose = (pair, progress, role) =>
    getSheetPose({ ...settings, viewport, ...pair, progress }, role);

  it('去るページは元の場所から動き出し、来るページは元の場所にぴったり止まる', () => {
    for (const pair of PAIRS) {
      expectInPlace(pose(pair, 0, 'exit'), viewport);
      expectInPlace(pose(pair, 0.99999, 'enter'), viewport);
      expect(pose(pair, 1, 'enter')).toEqual({ zIndex: 10 });
    }
  });

  it('どの2ページの間でも、中身が重ならず、途中で急に現れたり消えたりしない', () => {
    for (const pair of PAIRS) {
      const name = `${pair.from}→${pair.to}`;
      expect(getSeen(pose(pair, 0, 'enter'), viewport), name).toBeNull();
      expect(getSeen(pose(pair, 0.99999, 'exit'), viewport), name).toBeNull();
      for (const progress of STEPS) {
        const left = getSeen(pose(pair, progress, 'exit'), viewport);
        const come = getSeen(pose(pair, progress, 'enter'), viewport);
        if (!left || !come) continue;
        const shared = Math.min(left.right, come.right) - Math.max(left.left, come.left);
        expect(shared, `${name} ${progress}`).toBeLessThan(viewport.width * 0.02);
      }
    }
  });

  it('何も映らない時間は、どの移動でも4分の1に届かない', () => {
    for (const pair of PAIRS) {
      const blank = STEPS.filter((progress) =>
        ['exit', 'enter'].every((role) => {
          const seen = getSeen(pose(pair, progress, role), viewport);
          return !seen || seen.right - seen.left < viewport.width * 0.1;
        }),
      );
      expect(blank.length / STEPS.length, `${pair.from}→${pair.to}`).toBeLessThan(0.25);
    }
  });

  it('来るページは、遠くに小さく見えてから大きくなる', () => {
    for (const pair of PAIRS) {
      const widths = STEPS.filter((progress) => progress > 0.5).map((progress) => {
        const page = pose(pair, progress, 'enter');
        const [left, right] = [-0.5, 0.5].map((side) => project(page, side * viewport.width, 0));
        return right[0] - left[0];
      });
      expect(widths[0]).toBeLessThan(viewport.width * 0.75);
      expect(widths).toEqual([...widths].sort((a, b) => a - b));
    }
  });
});

describe('縮めて見せるときのぼかし', () => {
  it('遠いほど強く、元の大きさのときはかけない', () => {
    const softness = (progress) =>
      getSheetPose({ ...settings, ...PAIRS[5], progress }, 'enter').softness;
    expect(softness(0.5)).toBeGreaterThan(0.5);
    expect(softness(0.8)).toBeLessThan(softness(0.5));
    expect(softness(0.99999)).toBeLessThan(0.05);
  });
});

describe.each(SCREENS)('宇宙から戻る動き(%s)', (_name, viewport) => {
  const back = { ...settings, viewport, move: 'return', from: 5, to: 0 };
  const getWidth = ({ outline }) => {
    const xs = outline.map(([x]) => x);
    return Math.max(...xs) - Math.min(...xs);
  };

  it('宇宙いっぱいの画面から始まり、一度見えた穴の縁は画面の外へ戻らない', () => {
    for (const to of PAGES) {
      const covers = STEPS.map((progress) => getHolePose({ ...back, to, progress }).covers);
      expect(covers[0]).toBe(true);
      expect(covers.lastIndexOf(true)).toBe(covers.indexOf(false) - 1);
      expect(covers.indexOf(false) / 40).toBeLessThan(0.3);
    }
  });

  it('穴は遠ざかり続け、点のように小さくなる', () => {
    const widths = STEPS.filter((progress) => progress <= 0.45).map((progress) =>
      getWidth(getHolePose({ ...back, progress })),
    );
    expect(widths).toEqual([...widths].sort((a, b) => b - a));
    expect(widths.at(-1)).toBeLessThan(viewport.width * 0.15);
  });

  it('宇宙は、穴の形に切り抜かれて、穴と一緒に動く', () => {
    for (const progress of STEPS) {
      const hole = getHolePose({ ...back, progress });
      const { transform, clip, hidden } = getSheetPose({ ...back, progress }, 'exit');
      if (hole.covers || hole.hidden) {
        expect([clip, Boolean(hidden)]).toEqual([undefined, hole.hidden]);
        continue;
      }
      const [x, y] = transform.match(/-?[\d.]+(?=px)/g).map(Number);
      const points = [...clip.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)];
      expect(points).toHaveLength(hole.outline.length);
      points.forEach(([, px, py], index) => {
        expect(Number(px) + x).toBeCloseTo(hole.outline[index][0], 1);
        expect(Number(py) + y).toBeCloseTo(hole.outline[index][1], 1);
      });
    }
  });

  it('HOMEは、引いている間は映らず、振り向くと現れて、元の場所に止まる', () => {
    const seen = (progress) =>
      getSeen(getSheetPose({ ...back, progress }, 'enter'), viewport) !== null;
    expect(STEPS.filter((progress) => progress < 0.4).some(seen)).toBe(false);
    expect(STEPS.filter((progress) => progress > 0.6).every(seen)).toBe(true);
    expectInPlace(getSheetPose({ ...back, progress: 0.99999 }, 'enter'), viewport);
  });
});

it('調整パネルの値を極端にしても、計算が壊れない', () => {
  const extremes = [
    { spread: 0, turn: 0, retreat: 0, rewind: 0, lens: 0.2 },
    { spread: 6, turn: 6, height: 6, retreat: 4, rewind: 12, lens: 5 },
  ];
  for (const extreme of extremes)
    for (const [, viewport] of SCREENS)
      for (const move of [...PAIRS, ...PAGES.map((to) => ({ move: 'return', from: 5, to }))])
        for (const progress of STEPS)
          for (const role of ['enter', 'exit'])
            expect(
              JSON.stringify(
                getSheetPose({ ...settings, ...extreme, viewport, ...move, progress }, role),
              ),
            ).not.toMatch(/NaN|Infinity|null/);
  expect(getMoveSeconds({ move: 'dash', seconds: 4 })).toBeGreaterThan(4);
});
