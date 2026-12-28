import { describe, expect, it } from 'vitest';
import {
  getArrival,
  getBackWallScale,
  getInterior,
  getMoveSeconds,
  getSheetPose,
  showsInterior,
} from '../src/utils/boxMoves.js';
import {
  getHoleCoverScale,
  getHoleOutline,
  getRouteMove,
  getWallHoleShape,
  hasCubeFlight,
} from '../src/utils/routeDepth.js';
import { PAGE_TITLES } from '../src/utils/routes.js';

const viewport = { width: 1280, height: 800 };
const settings = { strength: 1, seconds: 0.6, viewport };
const deeper = { ...settings, move: 'deeper', from: 1, to: 4 };
const shallower = { ...settings, move: 'shallower', from: 4, to: 1 };
const readScale = ({ transform }) => Number(transform.match(/scale\(([\d.]+)\)/)[1]);
const readPoints = (polygon) =>
  [...polygon.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(([, x, y]) => [Number(x), Number(y)]);
const contains = (points, [x, y]) =>
  points.reduce((inside, [ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
  }, false);

describe('箱の中のページの並び', () => {
  it('奥へ進むか手前へ戻るかを、ページの並びから決める', () => {
    expect(getRouteMove('/works', '/links')).toEqual({ move: 'deeper', from: 1, to: 4 });
    expect(getRouteMove('/links', 'contents')).toEqual({ move: 'shallower', from: 4, to: 2 });
    expect(getRouteMove('/contact', '/').move).toBe('shallower');
  });

  it('従来サイトのすべてのページが箱の中に位置を持つ', () => {
    const pages = Object.keys(PAGE_TITLES).filter((path) => !/^\/(portfolio.*)?$/.test(path));
    expect(pages.length).toBeGreaterThan(4);
    for (const page of [...pages, 'contents'])
      expect(getRouteMove('/', page).move, page).not.toBe('fade');
    expect(getRouteMove('/contents', 'contents').move).toBe('fade');
  });

  it('壁の穴から宇宙へ出て、最初の表示や不明なページでは動かさない', () => {
    expect(getRouteMove('/links', '/secret').move).toBe('through');
    expect(getRouteMove('/secret', '/').move).toBe('return');
    expect(getRouteMove(null, '/links').move).toBe('fade');
    expect(getRouteMove('/links', '/unknown').move).toBe('fade');
  });
});

describe('箱の中の移動', () => {
  it('HOMEとWORKSの間も他のページと同じ動きで進み、Cubeの飛行が加わる', () => {
    for (const [from, to] of [
      ['/', '/works'],
      ['/works', '/'],
    ]) {
      const move = getRouteMove(from, to);
      expect(showsInterior(move) && hasCubeFlight(move)).toBe(true);
    }
    for (const [from, to] of [
      ['/', '/contents'],
      ['/contents', '/works'],
      ['/secret', '/'],
      [null, '/'],
      [null, '/works'],
    ])
      expect(hasCubeFlight(getRouteMove(from, to)), `${from} ${to}`).toBe(false);
  });

  it('奥のページは小さく見え、近づいて画面いっぱいになる', () => {
    const far = (progress) => readScale(getSheetPose({ ...deeper, progress }, 'enter'));
    expect(far(0)).toBeLessThan(0.6);
    expect(far(0.6)).toBeGreaterThan(far(0.3));
    expect(far(0.999)).toBeCloseTo(1, 2);
  });

  it('去るページは元の位置から、枠のない姿で動き始める', () => {
    const pose = getSheetPose({ ...deeper, progress: 0 }, 'exit');
    expect(readScale(pose)).toBe(1);
    expect([pose.frame, pose.doorway, pose.hidden]).toEqual([0, 0, false]);
  });

  it('手前のページの穴は開き続け、進み終える前に縁が画面の外へ出る', () => {
    for (const strength of [0, 0.5, 1.3, 5])
      for (const to of [2, 3, 4]) {
        const near = Array.from({ length: 41 }, (_, index) =>
          getSheetPose({ ...deeper, to, strength, progress: index / 40 }, 'exit'),
        );
        const sizes = near.map(({ doorway }) => doorway);
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
        const hiddenFrom = near.findIndex(({ hidden }) => hidden);
        expect(hiddenFrom, `${strength} ${to}`).toBeGreaterThan(10);
        expect(near.slice(hiddenFrom).every(({ hidden }) => hidden)).toBe(true);
      }
  });

  it('戻る動きは、進む動きの逆再生になる', () => {
    for (const progress of [0.2, 0.5, 0.8])
      expect(getSheetPose({ ...shallower, progress }, 'enter')).toEqual(
        getSheetPose({ ...deeper, progress: 1 - progress }, 'exit'),
      );
  });

  it('奥のページの大きさは、箱の奥の面とそろう', () => {
    for (const progress of [0, 0.4, 0.8]) {
      const { end, frames } = getInterior({ ...deeper, progress });
      expect(readScale(getSheetPose({ ...deeper, progress }, 'enter'))).toBeCloseTo(end);
      expect(frames).toHaveLength(3);
    }
  });

  it('移動が終わると変形を残さない', () => {
    expect(getSheetPose({ ...deeper, progress: 1 }, 'enter')).toEqual({ zIndex: 10 });
  });

  it('強さと時間を極端にしても、計算が壊れない', () => {
    for (const strength of [0, 5])
      for (const base of [deeper, shallower])
        for (let progress = 0; progress <= 1; progress += 0.05)
          for (const role of ['enter', 'exit'])
            expect(JSON.stringify(getSheetPose({ ...base, strength, progress }, role))).not.toMatch(
              /NaN|Infinity|null/,
            );
    expect(getMoveSeconds({ ...deeper, seconds: 4 })).toBeGreaterThan(4);
  });
});

describe('壁の穴', () => {
  it.each([
    { x: 200, y: 120, width: 880, height: 552 },
    { x: 24, y: 420, width: 327, height: 479 },
    { x: 200, y: -300, width: 880, height: 552 },
  ])('最後に画面の四隅まで覆う %o', (hole) => {
    const outline = readPoints(getHoleOutline(hole, getHoleCoverScale(hole, viewport)));
    for (const corner of [
      [0, 0],
      [1280, 0],
      [0, 800],
      [1280, 800],
      [640, 0],
      [0, 400],
    ])
      expect(contains(outline, corner), corner.join()).toBe(true);
    expect(contains(readPoints(getHoleOutline(hole, 1)), [1279, 799])).toBe(false);
  });

  it('壁の中の穴の形が、画面を覆っていく形とそろう', () => {
    const hole = { x: 0, y: 0, width: 880, height: 552 };
    const shape = [...getWallHoleShape(hole).matchAll(/([\d.]+)% ([\d.]+)%/g)];
    const outline = readPoints(getHoleOutline(hole, 1));
    expect(shape).toHaveLength(outline.length);
    // 壁の厚みのぶん、向こう側の輪郭が少しだけ内側に入る。
    outline.forEach(([x, y], index) => {
      expect(Math.abs(x - (Number(shape[index][1]) / 100) * 880)).toBeLessThan(880 * 0.02);
      expect(Math.abs(y - (Number(shape[index][2]) / 100) * 552)).toBeLessThan(552 * 0.02);
    });
  });
});

describe('宇宙から手前へ遡る動き', () => {
  const home = { ...settings, move: 'return', from: 5, to: 0 };
  const steps = Array.from({ length: 41 }, (_, index) => index / 40);
  const readInset = ({ clip }) => clip?.match(/[\d.]+/g).map(Number) ?? [0, 0];

  it('奥の壁は、画面の外から現れて遠ざかり続ける', () => {
    const scales = steps.map((progress) => getBackWallScale({ ...home, progress }));
    expect(scales).toEqual([...scales].sort((a, b) => b - a));
    const hole = { x: 0, y: 0, ...viewport };
    expect(scales[0]).toBeGreaterThan(getHoleCoverScale(hole, viewport));
    expect(scales.at(-1)).toBeLessThan(0.1);
  });

  it('宇宙は、奥の壁と同じ四角の中にだけ残る', () => {
    for (const progress of steps) {
      const [y, x] = readInset(getSheetPose({ ...home, progress }, 'exit'));
      const scale = Math.min(1, getBackWallScale({ ...home, progress }));
      expect(viewport.width - x * 2).toBeCloseTo(viewport.width * scale);
      expect(viewport.height - y * 2).toBeCloseTo(viewport.height * scale);
    }
  });

  it('枠は手前から奥へ順に並び、奥の壁より手前にある', () => {
    for (const progress of steps) {
      const { frames, end } = getInterior({ ...home, progress });
      const shown = frames.filter(Boolean);
      expect(shown).toEqual([...shown].sort((a, b) => b - a));
      if (shown.length && end) expect(shown.at(-1)).toBeGreaterThan(end);
    }
  });

  it('演出が始まるときには、手前のページの穴が開ききって見えないか、ほぼ閉じている', () => {
    for (const to of [2, 3, 4]) {
      const move = { ...deeper, strength: 1.3, to };
      const near = getSheetPose({ ...move, progress: getArrival(move) }, 'exit');
      expect(near.hidden, String(to)).toBe(true);
    }
    for (const move of [{ ...shallower, strength: 1.3 }, home])
      expect(getSheetPose({ ...move, progress: getArrival(move) }, 'enter').doorway).toBeLessThan(
        0.07,
      );
  });

  it('HOMEは最後に穴が閉じて現れ、変形を残さず止まる', () => {
    expect(getSheetPose({ ...home, progress: 0.7 }, 'enter').hidden).toBe(true);
    const last = getSheetPose({ ...home, progress: 0.9999 }, 'enter');
    expect(readScale(last)).toBeCloseTo(1, 2);
    expect(last.doorway).toBeCloseTo(0, 2);
    expect(getSheetPose({ ...home, progress: 1 }, 'enter')).toEqual({ zIndex: 10 });
  });

  it('廊下の長さを極端にしても、途中のページへ戻っても、計算が壊れない', () => {
    for (const rewind of [0, 1, 12])
      for (const to of [0, 2, 4])
        for (const progress of steps) {
          const move = { ...home, to, rewind, progress };
          const shapes = [
            getInterior(move),
            getBackWallScale(move),
            getSheetPose(move, 'enter'),
            getSheetPose(move, 'exit'),
          ];
          expect(JSON.stringify(shapes)).not.toMatch(/NaN|Infinity|null/);
        }
    expect(getMoveSeconds({ ...home, to: 4 })).toBeLessThan(getMoveSeconds(home));
  });
});
