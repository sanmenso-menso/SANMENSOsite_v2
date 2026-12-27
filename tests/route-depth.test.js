import { describe, expect, it } from 'vitest';
import {
  getHoleCoverScale,
  getHoleOutline,
  getRouteMove,
  getWallHoleShape,
  hasCubeFlight,
} from '../src/utils/routeDepth.js';
import { PAGE_TITLES } from '../src/utils/routes.js';

const viewport = { width: 1280, height: 800 };
const readPoints = (polygon) =>
  [...polygon.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(([, x, y]) => [Number(x), Number(y)]);
const contains = (points, [x, y]) =>
  points.reduce((inside, [ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
  }, false);

describe('移動の種類', () => {
  it('ページからページへは、どちら向きでも駆け寄る', () => {
    expect(getRouteMove('/works', '/links')).toEqual({ move: 'dash', from: 1, to: 4 });
    expect(getRouteMove('/links', 'contents')).toEqual({ move: 'dash', from: 4, to: 2 });
  });

  it('従来サイトのすべてのページが空間の中に場所を持つ', () => {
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

it('Cubeの飛行は、HOMEとWORKSの間だけに加わる', () => {
  for (const [from, to, isFlying] of [
    ['/', '/works', true],
    ['/works', '/', true],
    ['/', '/contents', false],
    ['/contents', '/works', false],
    ['/secret', '/', false],
    [null, '/', false],
    [null, '/works', false],
  ])
    expect(hasCubeFlight(getRouteMove(from, to)), `${from} ${to}`).toBe(isFlying);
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
