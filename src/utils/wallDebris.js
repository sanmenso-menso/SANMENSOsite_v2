import { createRandom } from './wallFracture';

/*
 * 壁の破片が、穴の向こうの宇宙へ吸い出される動き。
 * 経過した秒数だけで形が決まるので、逆向きに進めれば、そのまま壁へ戻る。
 */

/** ひびが壁を走る速さ(px/秒)。割れた点から遠い破片ほど、あとから外れる。 */
const CRACK_SPEED = 1500;
/** 壊れてから、最初の破片が動き出すまでの溜め。 */
export const HIT_STOP = 0.12;
const LATE = 0.22;
/** 遠ざかる速さ。1秒ごとの縮み方の強さになる。 */
const PULL = 2.3;
const RAMP = 0.5;
const GONE_SCALE = 0.012;

/** 破片が外れてから、どれだけ吸い込まれたか。初めはゆっくりで、だんだん速くなる。 */
const getFall = (seconds, rate) => (rate * PULL * seconds * seconds) / (seconds + RAMP);

/** 破片1つの、動きの性質を決める。長さはpx。 */
export const createDebris = ({ center, size, origin, index }) => {
  const random = createRandom(index * 7919 + 17);
  const tilt = random() * Math.PI * 2;
  const heavy = Math.min(1, size / 130);
  return {
    center,
    delay:
      HIT_STOP +
      Math.hypot(center[0] - origin[0], center[1] - origin[1]) / CRACK_SPEED +
      LATE * random() * (0.4 + heavy),
    rate: 1.25 - heavy * 0.6 + random() ** 1.5 * 1.1,
    // 回転軸。壁の面から起き上がる向きを主にする。
    axis: [Math.cos(tilt) * 0.93, Math.sin(tilt) * 0.93, (random() - 0.5) * 0.74],
    spin: (random() < 0.5 ? -1 : 1) * (1.6 + random() * 2.6) * (1.4 - heavy * 0.7),
    swirl: 0.3 + random() * 0.7,
  };
};

const getRotation = ([x, y, z], angle) => {
  const length = Math.hypot(x, y, z) || 1;
  const [ux, uy, uz] = [x / length, y / length, z / length];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  return [
    [c + ux * ux * k, ux * uy * k - uz * s, ux * uz * k + uy * s],
    [uy * ux * k + uz * s, c + uy * uy * k, uy * uz * k - ux * s],
    [uz * ux * k - uy * s, uz * uy * k + ux * s, c + uz * uz * k],
  ];
};

/** 壊れてからseconds秒後の、破片の位置・大きさ・向き。targetは吸い込まれる先。 */
export const getDebrisPose = (debris, seconds, target) => {
  const elapsed = seconds - debris.delay;
  if (elapsed <= 0) return { state: 'held', scale: 1 };
  const fall = getFall(elapsed, debris.rate);
  const scale = Math.exp(-fall);
  if (scale < GONE_SCALE) return { state: 'gone', scale };
  const turn = debris.swirl * fall;
  const dx = (debris.center[0] - target[0]) * scale;
  const dy = (debris.center[1] - target[1]) * scale;
  return {
    state: 'falling',
    scale,
    x: target[0] + dx * Math.cos(turn) - dy * Math.sin(turn),
    y: target[1] + dx * Math.sin(turn) + dy * Math.cos(turn),
    rotation: getRotation(debris.axis, debris.spin * (elapsed * elapsed) / (elapsed + 0.25)),
  };
};

/** 向きと大きさを、CanvasやCSSのmatrixに渡す6つの数にする。中心を軸に動かす。 */
export const toMatrix = ({ x, y, scale, rotation: [r0, r1] }, [cx, cy]) => {
  const [a, b, c, d] = [r0[0] * scale, r1[0] * scale, r0[1] * scale, r1[1] * scale];
  return [a, b, c, d, x - a * cx - c * cy, y - b * cx - d * cy];
};

/** すべての破片が見えなくなるまでの秒数。 */
export const getDebrisSeconds = (list) => {
  const limit = -Math.log(GONE_SCALE);
  return Math.max(
    0,
    ...list.map(({ delay, rate }) => {
      const reach = limit / (rate * PULL);
      return delay + (reach + Math.sqrt(reach * reach + 4 * reach * RAMP)) / 2;
    }),
  );
};
