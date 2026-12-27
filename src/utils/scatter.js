import { Matrix4 } from 'three/src/math/Matrix4.js';
import { Vector4 } from 'three/src/math/Vector4.js';
import { lerp, smooth, span } from './easing';
import { getHoleCoverScale, getOpening, toPolygon } from './routeDepth';

/*
 * ページの中身が、何もない空間のばらばらな場所に、ばらばらな向きで浮かんでいるとみなす。
 * 空間はページの背景と同じ色で、ページの端は見せない。見る人(目)が振り向いて、次のページへ駆け寄る。
 * 座標はCSSと同じで、xが右、yが下、zが手前。長さは画面の長いほうの辺を1とする。
 */

/**
 * ページの場所と向き(度)。並びは PAGE_NUMBERS の番号と同じで、順番に意味はない。
 * どの2ページの間でも、去るページが片側へ流れて消え、来るページが遠くに小さく現れる置き方を選んである。
 * 動かすときは、2ページの重なり、途中での突然の出現や消失、何も映らない時間に気をつける(tests/scatter.test.js)。
 */
const SPOTS = [
  { x: 0, y: 0, z: 0, yaw: 0 }, // HOME
  { x: 1.82, y: -0.5, z: 0.57, yaw: -38 }, // WORKS
  { x: -2.47, y: 0.6, z: 2.55, yaw: 75 }, // CONTENTS
  { x: -1.67, y: -0.4, z: 0.65, yaw: 40 }, // CONTACT
  { x: 2.53, y: 0.7, z: 2.74, yaw: -77 }, // LINKS
];

/** 振り向く(turn)、駆け寄る(run)、正面へ向き直る(face)区間。 */
const DASH = { turn: [0, 0.52], run: [0.24, 1], face: [0.35, 0.95] };
const RETURN = { turn: [0.36, 0.62], run: [0.46, 1], face: [0.58, 0.96] };

/*
 * 宇宙から戻るときは、後ろ向きのまま壁の穴を抜け、穴が点になるまで一気に引いてから、振り向いて駆け寄る。
 */

/** 引き終わる時点と、そこから穴までの距離。穴の縁は、引いた量がWALL_ATのときWALL_NEARまで離れて画面に入る。 */
const REWIND_END = 0.62;
const REWIND_LENGTH = 16;
const WALL_AT = 0.45;
const WALL_NEAR = 0.3;
/** 引き終わる場所。行き先のページの正面から、横へSIDEだけ回り込んだ、AWAYだけ離れた所。 */
const SIDE = (-40 * Math.PI) / 180;
const AWAY = 3.8;
/** そこで振り向く角度。小さいほど、穴と行き先が同時に見える。 */
const LOOK_BACK = (52 * Math.PI) / 180;

const UNDER_RIM = 1.015;

/** ページの正面へ、distanceだけ離れた点。 */
const ahead = ({ x, y, z, yaw }, distance) => ({
  x: x + Math.sin(yaw) * distance,
  y,
  z: z + Math.cos(yaw) * distance,
  yaw,
});

const getSpot = (index, { spread = 1, turn = 1, height = 0 }) => {
  const { x, y, z, yaw } = SPOTS[index];
  return { x: x * spread, y: y * height, z: z * spread, yaw: (yaw * turn * Math.PI) / 180 };
};

/** 近いほうへ回るように、角度を1周ぶんずつずらす。 */
const nearest = (angle, reference) =>
  angle + 2 * Math.PI * Math.round((reference - angle) / (2 * Math.PI));

/** 引いていく量(0から1)。すぐに動き出し、長く尾を引いて止まる。 */
export const getRewindZoom = (progress) => {
  const t = span(progress, 0, REWIND_END);
  const middle = 0.4;
  const height = 4 / 7;
  return t < middle
    ? height * (t / middle) ** 2
    : 1 - (1 - height) * ((1 - t) / (1 - middle)) ** 4;
};

/** 見る人から穴までの距離。1のとき、穴のあいた壁が画面いっぱいになる。一定の割合で遠ざかる。 */
const getHoleDistance = (zoom, { rewind = 1 }) => {
  const end = 1 + REWIND_LENGTH * rewind;
  return end * (WALL_NEAR / end) ** ((1 - zoom) / (1 - WALL_AT));
};

/** 宇宙の穴の場所。引き終わった所が、行き先のページの斜め前になるように決める。 */
const getHoleSpot = (settings, view) => {
  const page = getSpot(settings.to, settings);
  const stop = ahead({ ...page, yaw: page.yaw + SIDE }, AWAY * (settings.spread ?? 1));
  return ahead({ ...stop, yaw: stop.yaw - LOOK_BACK }, -getHoleDistance(1, settings) * view);
};

/** backは今いる所、backedは下がりきる所。そこから来るページへ振り向き、まっすぐ駆け寄る。 */
const approach = ({ back, backed, page, view }, { turn, run, face }, t) => {
  const end = ahead(page, view);
  const look = nearest(Math.atan2(backed.x - page.x, backed.z - page.z), back.yaw);
  // 少し振り向きすぎてから、狙いを定める。
  const [over, settled] = [0.69, 1.31].map((amount) => lerp(...turn, amount));
  const swing =
    smooth(span(t, ...turn)) + 0.04 * Math.sin(Math.PI * span(t, over, settled)) ** 2;
  const near = 1 - (1 - span(t, ...run) ** 1.7) ** 2.6;
  return {
    x: lerp(back.x, end.x, near),
    y: lerp(back.y, end.y, near),
    z: lerp(back.z, end.z, near),
    yaw: lerp(lerp(back.yaw, look, swing), nearest(page.yaw, look), smooth(span(t, ...face))),
  };
};

/** unitは長さ1のpx、focalは画面までの距離(px)、viewは止まっているときの目からページまでの距離。 */
const getLens = ({ viewport, lens = 1 }) => {
  const unit = Math.max(viewport.width, viewport.height);
  // 縦長の画面では左右が狭く、途中で何も映らなくなりやすいので、近くから広く見る。
  const focal = Math.max(viewport.width, viewport.height * 0.65) * lens;
  return { unit, focal, view: focal / unit };
};

/** 目の位置と向き。 */
const getEye = (settings, view) => {
  const { move, from, to, progress, retreat = 0.4 } = settings;
  const page = getSpot(to, settings);
  if (move === 'return') {
    const hole = getHoleSpot(settings, view);
    const goBack = (zoom) => ahead(hole, getHoleDistance(zoom, settings) * view);
    const back = goBack(getRewindZoom(progress));
    return approach({ back, backed: goBack(1), page, view }, RETURN, progress);
  }
  const left = getSpot(from, settings);
  const back = ahead(left, view + retreat * smooth(span(progress, 0, 0.5)));
  return approach({ back, backed: ahead(left, view + retreat), page, view }, DASH, progress);
};

/** 空間に置いた1枚(spot)が、いまの目の位置からどう見えるか。depthは、画面までの距離を1とした遠さ。 */
const look = (settings, getPlace) => {
  const { unit, focal, view } = getLens(settings);
  const eye = getEye(settings, view);
  const spot = getPlace(view);
  const front = (eye.x - spot.x) * Math.sin(spot.yaw) + (eye.z - spot.z) * Math.cos(spot.yaw);
  const matrix = new Matrix4()
    .makeTranslation(0, 0, focal)
    .multiply(new Matrix4().makeRotationY(-eye.yaw))
    .multiply(
      new Matrix4().makeTranslation(
        (spot.x - eye.x) * unit,
        (spot.y - eye.y) * unit,
        (spot.z - eye.z) * unit,
      ),
    )
    .multiply(new Matrix4().makeRotationY(spot.yaw));
  const elements = matrix.elements.map((value) => Number(value.toFixed(6)));
  return {
    matrix,
    focal,
    depth: 1 - matrix.elements[14] / focal,
    isBehind: front <= 0,
    transform: `perspective(${focal}px) matrix3d(${elements.join(',')})`,
  };
};

/**
 * 縮めて見せる絵を、先にぼかしておく量(px)。
 * ブラウザは元の大きさの絵を間引いて縮めるので、そのままでは細い線が途切れ、小さい文字が欠ける。
 */
const getSoftness = (depth) => Math.min(8, 0.5 * Math.sqrt(Math.max(0, depth ** 2 - 1)));

/** ページの見え方。 */
export const getScatterPose = (settings, role) => {
  const { from, to, progress } = settings;
  const { depth, isBehind, transform } = look(settings, () =>
    getSpot(role === 'exit' ? from : to, settings),
  );
  return {
    zIndex: role === 'exit' ? 10 : 11,
    floating: true,
    hidden: isBehind,
    // 画面の端まで続く帯は、動いている間だけ端を溶け込ませて、ページの切れ目を見せない。
    fade: smooth(Math.min(1, Math.min(progress, 1 - progress) / 0.3)),
    softness: getSoftness(depth),
    transform,
  };
};

/**
 * 宇宙から戻るときの、宇宙が見える穴。coversは、まだ穴の縁が画面の外にあるか。
 * outlineは穴の形(画面上のpx)、centerはその中心。
 */
export const getHolePose = (settings) => {
  const { viewport } = settings;
  const { width, height } = viewport;
  const { matrix, focal, depth, transform } = look(settings, (view) => getHoleSpot(settings, view));
  const project = (x, y) => {
    const point = new Vector4(x, y, 0, 1).applyMatrix4(matrix);
    const distance = 1 - point.z / focal;
    return { x: width / 2 + point.x / distance, y: height / 2 + point.y / distance, distance };
  };
  // 縁の厚みの下まで少し広げて、縁との間にすき間を見せない。
  const outline = getOpening(viewport).map(([x, y]) =>
    project(x * width * UNDER_RIM, y * height * UNDER_RIM),
  );
  const hidden = outline.some(({ distance }) => distance <= 0);
  return {
    covers: !hidden && depth * getHoleCoverScale({ x: 0, y: 0, width, height }, viewport) <= 1,
    hidden,
    outline: outline.map(({ x, y }) => [x, y]),
    center: project(0, 0),
    transform,
  };
};

/** 去る宇宙の見え方。穴の形に切り抜き、穴と一緒に画面の上を動かす。 */
export const getSpacePose = (settings) => {
  const { covers, hidden, outline, center } = getHolePose(settings);
  if (covers) return { zIndex: 5 };
  if (hidden) return { zIndex: 5, hidden };
  const x = center.x - settings.viewport.width / 2;
  const y = center.y - settings.viewport.height / 2;
  return {
    zIndex: 5,
    transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`,
    clip: toPolygon(
      outline.map((point) => [point[0] - x, point[1] - y]),
      'px',
    ),
  };
};
