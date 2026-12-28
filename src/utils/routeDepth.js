import { getFracture, HOLE_OPENING } from './wallFracture';

/*
 * サイト全体を1つの箱として扱う。HOMEが箱の正面で、ページは奥へ並ぶ仕切りになる。
 * いちばん奥がLINKSの壁で、その穴を抜けた先(/secret)は、箱が浮かぶ宇宙になる。
 */
const PAGE_DEPTHS = {
  '/': 0,
  '/works': 1,
  '/contents': 2,
  contents: 2, // /contents/:id
  '/blog': 3, // /blog/:slug も含む
  '/contact': 4,
  '/links': 5,
  '/secret': 6,
};

/** rewindは、宇宙からHOMEまで引いていく廊下の長さ。 */
export const DEFAULT_DEPTH_SETTINGS = { strength: 1, seconds: 0.6, rewind: 1 };

const STILL = { move: 'fade', from: 0, to: 0 };

/** 移動の種類と、箱の中での位置を返す。 */
export const getRouteMove = (fromPath, toPath) => {
  const from = PAGE_DEPTHS[fromPath];
  const to = PAGE_DEPTHS[toPath];
  if (from === undefined || to === undefined || from === to) return STILL;
  if (toPath === '/secret') return { move: 'through', from, to };
  if (fromPath === '/secret') return { move: 'return', from, to };
  return { move: to > from ? 'deeper' : 'shallower', from, to };
};

/** HOMEとWORKSの間は、同じCubeが箱の中を飛んで、次のページへ移る。 */
export const hasCubeFlight = ({ from, to }) => from + to === 1;

const toPolygon = (points, unit) =>
  `polygon(${points.map(([x, y]) => `${x.toFixed(2)}${unit} ${y.toFixed(2)}${unit}`).join(', ')})`;

/** 壁を1とした割合の点を、壁の中心からscale倍する。 */
const scaleOutline = (size, scale) =>
  getFracture(size).outline.map(([x, y]) => [0.5 + (x - 0.5) * scale, 0.5 + (y - 0.5) * scale]);

/** 壁の中での、穴の形。 */
export const getWallHoleShape = (size) =>
  toPolygon(
    scaleOutline(size, 1).map(([x, y]) => [x * 100, y * 100]),
    '%',
  );

/** 画面上の穴の向こう側が見える範囲を、その中心からscale倍した形。 */
export const getHoleOutline = ({ x, y, width, height }, scale) =>
  toPolygon(
    scaleOutline({ width, height }, scale * HOLE_OPENING).map(([px, py]) => [
      x + px * width,
      y + py * height,
    ]),
    'px',
  );

const distanceToSegment = ([ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
  return Math.hypot(ax + dx * t, ay + dy * t);
};

/** 穴が画面全体を覆うまでの倍率。 */
export const getHoleCoverScale = ({ x, y, width, height }, viewport) => {
  const corners = scaleOutline({ width, height }, HOLE_OPENING).map(([px, py]) => [
    (px - 0.5) * width,
    (py - 0.5) * height,
  ]);
  const inner = Math.min(
    ...corners.map((point, index) => distanceToSegment(point, corners[(index + 1) % corners.length])),
  );
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const reach = Math.hypot(
    Math.max(centerX, viewport.width - centerX),
    Math.max(centerY, viewport.height - centerY),
  );
  return Math.max(1, reach / inner);
};

export const getCenterHole = ({ width, height }) => ({
  x: width * 0.4,
  y: height * 0.4,
  width: width * 0.2,
  height: height * 0.2,
});
