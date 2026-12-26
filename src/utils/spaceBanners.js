import { getRecede } from './spaceView';
import { createRandom } from './wallFracture';

/*
 * LINKSの壁から飛んでいったバナーが、裏ページの画面を漂い続ける動き。
 * 画面の外側から漂ってきて、ゆっくり横切って外へ抜けると、また別の外側から漂ってくる。
 * 裏ページを開いてからの秒数だけで決まるので、途中の状態を覚えておく必要はない。
 */

/** ほかの浮かぶものより遠くにある。離れるときは、いちばん後から小さくなる。 */
const NEARNESS = 0.3;
/** 最初の1枚が動き出すまでと、次の1枚までの秒数。穴を抜け終わるころに見え始める。 */
const FIRST = 0.8;
const NEXT = 0.55;
/** 1回横切るのにかかる秒数。1枚ごとに変えて、出入りがそろわないようにする。 */
const CROSS_SECONDS = 30;
const CROSS_SPREAD = 24;
/** 最初だけは少し勢いよく入ってくる。進んでいる分(秒)と、勢いが収まるまでの秒数。 */
const PUSH = 5;
const PUSH_SECONDS = 4;
/** 画面の中心を囲む通り道の点から、横切る向きをどれだけそらすか(度)。小さいほど中心に集まる。 */
const VEER = 40;
const VEER_SPREAD = 35;
/** 通り道の曲がり(横切る距離に対する割合)と、傾き(度)。 */
const BEND = 0.05;
const TILT = 10;
/** 外で入れ替わるときの、縁からの余裕(px)。マウスで視点がずれても見えないようにする。 */
const OUTSIDE = 24;
/** 動きを減らす設定で止めて置くときに、画面の左右の端から空ける幅(px)。 */
const MARGIN = 12;

/** 漂う幅(px)。狭い画面では控えめにする。 */
const getSway = ({ width }) => Math.min(32, width * 0.03);

/** 速さの違う揺れを重ねて、同じ所を往復して見えないようにする。値は-1から1。 */
const wave = (t, phase) => Math.sin(t + phase) * 0.7 + Math.sin(t * 0.43 + phase * 2.3) * 0.3;

/** 隣どうしが続けて来ないように、1つおきに動き出させる。 */
const getOrder = (index, count) => (index % 2 ? Math.ceil(count / 2) + (index - 1) / 2 : index / 2);

/** 何回目の横断か(整数部分)と、その途中のどこか(小数部分)。 */
const getCrossing = (index, count, seconds) => {
  const time = Math.max(0, seconds - FIRST - getOrder(index, count) * NEXT);
  const pushed = time + PUSH * (1 - Math.exp(-time / PUSH_SECONDS));
  return pushed / (CROSS_SECONDS + createRandom(index * 31 + 7)() * CROSS_SPREAD);
};

/** 横切る道。中心を囲む点viaを通り、画面の外から外までをつなぐ。位置は画面の中心から測る。 */
const getRoute = (index, count, turn, width, viewport) => {
  const random = createRandom(index * 97 + turn * 1009 + 5);
  const slot = index + turn * 3.7 + (random() - 0.5) * 0.4;
  const angle = Math.PI / 6 + (slot / count) * Math.PI * 2;
  const reach = 0.3 + random() * 0.08;
  const sway = getSway(viewport);
  const limit = Math.max(0, (viewport.width - width) / 2 - MARGIN - sway);
  const x = Math.cos(angle) * reach * viewport.width;
  const via = [Math.max(-limit, Math.min(limit, x)), Math.sin(angle) * reach * viewport.height];

  const side = (index + turn) % 2 ? 1 : -1;
  const veer = ((VEER + random() * VEER_SPREAD) * Math.PI * side) / 180;
  const heading = Math.atan2(via[1], via[0]) + veer;
  const way = [Math.cos(heading), Math.sin(heading)];
  // 傾いていても端がのぞかない所まで、画面より広い枠を考えて、その縁から縁までを進む。
  const frame = [
    viewport.width / 2 + width * 0.52 + sway + OUTSIDE,
    viewport.height / 2 + width * 0.31 + sway + OUTSIDE,
  ];
  const getEdge = (sign) =>
    Math.min(...way.map((value, axis) => frame[axis] / Math.abs(value) - (sign * via[axis]) / value));
  return { via, way, side, enter: getEdge(1), leave: -getEdge(-1) };
};

/**
 * バナー1つの、中心の位置(px)・大きさ・傾き(度)。
 * secondsは裏ページを開いてからの秒数、lookは見る人の左右上下のずれ。
 * 動きを減らす設定ではsecondsをInfinityにして、中心を囲む点に止めておく。
 */
export const getBannerPose = ({
  index,
  count,
  width,
  viewport,
  now,
  seconds,
  moving,
  look = [0, 0],
}) => {
  const isStill = seconds === Infinity;
  const crossing = isStill ? 0 : getCrossing(index, count, seconds);
  const turn = Math.floor(crossing);
  const { via, way, side, enter, leave } = getRoute(index, count, turn, width, viewport);
  const along = isStill ? 0 : enter + (leave - enter) * (crossing - turn);
  const bend = isStill ? 0 : Math.sin(Math.PI * (crossing - turn)) * BEND * (enter - leave) * side;
  const phase = index * 2.4;
  const t = now * 0.0005;
  const sway = getSway(viewport);
  const x = via[0] + way[0] * along - way[1] * bend + wave(t, phase) * sway;
  const y = via[1] + way[1] * along + way[0] * bend + wave(t * 0.8, phase * 1.7 + 1) * sway;
  // 着くときは奥から近づけない。戻るときだけ、ほかのものと一緒に遠ざかる。
  const scale = moving.move === 'return' ? getRecede(moving, NEARNESS) : 1;
  return {
    x: viewport.width / 2 + (x - look[0] * NEARNESS) * scale,
    y: viewport.height / 2 + (y - look[1] * NEARNESS) * scale,
    scale,
    turn: wave(t * 0.7, phase + 2) * TILT,
  };
};
