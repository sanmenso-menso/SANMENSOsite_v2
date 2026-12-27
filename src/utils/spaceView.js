import { THEME } from '../config/site';
import { lerp, span, stage } from './easing';
import { getRewindZoom } from './scatter';

/*
 * 宇宙の中で、見る人がどこにいるか。centerは奥行きが集まる画面上の点、travelは進んだ距離。
 */

/** 見え方の初期値。開発用の調整パネルで変えられる。 */
export const DEFAULT_SPACE_SETTINGS = { grain: 1, stars: 1, cloud: 1, circuit: 1, speed: 1 };

/** 壁の穴から裏ページまで進む距離と、裏ページから引いていく距離。 */
const ARRIVAL = 5;
const REWIND = 16;
/** 浮かぶものの近さ。大きいほど、離れたときに早く小さくなる。 */
const CLOSENESS = 3;

export const SPACE_COLORS = {
  base: '#050807',
  cloudA: THEME.brandGreen,
  cloudB: '#dc2626',
  hot: THEME.accentGold,
  cool: '#dc2626',
};

const getMiddle = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

/** LINKSの壁の穴から見る宇宙。pullは、穴へ近づこうとしたときの引き込みの強さ(0から1)。 */
export const getHoleSpaceView = (wall, pull = 0) => ({
  center: getMiddle(wall),
  warp: pull * 0.4,
  travel: 0,
});

/** 裏ページの定位置から、どれだけ手前に離れているか。 */
const getBehind = ({ move, progress }) => {
  if (move === 'through') return ARRIVAL * (1 - stage(progress, 0, 1));
  if (move === 'return') return REWIND * getRewindZoom(progress);
  return 0;
};

const getWarp = ({ move, progress }) => {
  if (move === 'through') return Math.sin(Math.PI * span(progress, 0.05, 1)) ** 2 * 1.2;
  if (move === 'return')
    return 1.6 * Math.sin(Math.PI * span(getRewindZoom(progress), 0, 0.8)) ** 2;
  return 0;
};

/** 裏ページで見る宇宙。穴を抜けると前へ進み、HOMEへ戻るときは後ろ向きに引いていく。 */
export const getPageSpaceView = ({ move, progress, viewport, hole, look = [0, 0] }) => {
  const middle = [viewport.width / 2 - look[0], viewport.height / 2 - look[1]];
  const start = move === 'through' && hole ? getMiddle(hole) : middle;
  const t = stage(progress, 0, 1);
  return {
    center: [lerp(start[0], middle[0], t), lerp(start[1], middle[1], t)],
    warp: getWarp({ move, progress }),
    travel: ARRIVAL - getBehind({ move, progress }),
  };
};

/** 裏ページに浮かぶものの、離れて見える大きさ。近くにあるものほど、早く小さくなる。 */
export const getRecede = ({ move, progress }, nearness) => {
  // 着くときは、壁の穴の奥にいきなり現れないように、点から始める。
  const appear = move === 'through' ? span(progress, 0, 0.2) : 1;
  return appear / (1 + getBehind({ move, progress }) * nearness * CLOSENESS);
};

/** 重さのない所に浮いているような、ゆっくりした揺れ(px)と傾き(度)。nowはミリ秒。 */
export const getDrift = (now, phase, nearness) => {
  const t = now * 0.0012;
  return {
    x: Math.sin(t * 0.6 + phase) * 12 * nearness,
    y: Math.cos(t * 0.45 + phase * 1.7) * 12 * nearness,
    turn: Math.sin(t * 0.32 + phase) * 7,
  };
};
