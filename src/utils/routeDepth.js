import { getFracture, HOLE_OPENING } from './wallFracture';

/** ページの番号。空間の中の置き場所(scatter.js の SPOTS)と対応する。LINKSの壁の穴を抜けた先が、宇宙(/secret)になる。 */
const PAGE_NUMBERS = {
  '/': 0,
  '/works': 1,
  '/contents': 2,
  contents: 2, // /contents/:id
  '/contact': 3,
  '/links': 4,
  '/secret': 5,
};

/**
 * 移動の初期値。開発用の調整パネルで変えられる。
 * spreadはページの離れ方、turnは向きの乱れ、heightは高さのばらつき、retreatは振り向く前に下がる量、
 * lensは遠近の弱さ、rewindは宇宙から引いていく長さ。
 */
export const DEFAULT_DEPTH_SETTINGS = {
  seconds: 0.6,
  spread: 1,
  turn: 1,
  height: 0,
  retreat: 0.4,
  lens: 1,
  rewind: 1,
};

const STILL = { move: 'fade', from: 0, to: 0 };

/** 移動の種類と、去るページと来るページの番号を返す。 */
export const getRouteMove = (fromPath, toPath) => {
  const from = PAGE_NUMBERS[fromPath];
  const to = PAGE_NUMBERS[toPath];
  if (from === undefined || to === undefined || from === to) return STILL;
  if (toPath === '/secret') return { move: 'through', from, to };
  if (fromPath === '/secret') return { move: 'return', from, to };
  return { move: 'dash', from, to };
};

/** HOMEとWORKSの間は、同じCubeが飛んで、次のページへ移る。 */
export const hasCubeFlight = ({ from, to }) => from + to === 1;

export const toPolygon = (points, unit) =>
  `polygon(${points.map(([x, y]) => `${x.toFixed(2)}${unit} ${y.toFixed(2)}${unit}`).join(', ')})`;

/** 壁を1とした割合の点を、壁の中心からscale倍する。 */
const scaleOutline = (size, scale) =>
  getFracture(size).outline.map(([x, y]) => [0.5 + (x - 0.5) * scale, 0.5 + (y - 0.5) * scale]);

/** 穴の向こう側が見える範囲。壁の中心を0、壁の大きさを1とした点。 */
export const getOpening = (size) =>
  scaleOutline(size, HOLE_OPENING).map(([x, y]) => [x - 0.5, y - 0.5]);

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
  const corners = getOpening({ width, height }).map(([px, py]) => [px * width, py * height]);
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
