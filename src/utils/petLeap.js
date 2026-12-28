/**
 * ページの移動中の跳躍。移動の進み具合（0から1）だけで決まるので、移動の長さや見せ方が
 * 変わっても、いつも移動の始まりで踏み切り、終わりで着地する。
 */
const TAKE_OFF = 0.1;
const LANDING = 0.9;
const APEX_RATIO = 0.3;
const MAX_APEX = 260;
const HOLE_END = 0.8;
const RETURN_START = 0.35;

const mix = (from, to, amount) => from + (to - from) * amount;
const span = (value, from, to) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** メニューの上で跳ぶ姿勢。liftは画面のピクセル。奥へ進むときは小さく、手前へ戻るときは大きくなる。 */
export const getMoveLeap = (progress, seconds, { isDeeper, facing, viewportHeight }) => {
  const time = span(progress, TAKE_OFF, LANDING);
  const air = Math.sin(time * Math.PI);
  // 踏み切る前と着地のあとは、つぶれて勢いを見せる。
  const crouch =
    Math.sin(span(progress, 0, TAKE_OFF) * Math.PI) + Math.sin(span(progress, LANDING, 1) * Math.PI);
  const size = 1 + air * (isDeeper ? -0.22 : 0.18);
  return {
    scaleX: size * (1 - air * 0.06 + crouch * 0.12),
    scaleY: size * (1 + air * 0.12 - crouch * 0.2),
    // 上りは進む向きに反り、下りは前にかがむ。
    spin: facing * air * mix(-16, 16, time),
    lift: air * Math.min(MAX_APEX, viewportHeight * APEX_RATIO),
    wag: Math.sin(seconds * 26),
    isAsleep: false,
  };
};

/**
 * LINKSの壁の穴へ飛び込む跳躍。メニューの上のstartから穴の中心のtargetへ、小さくなりながら
 * 一回転して消える。isReturningなら、穴から飛び出してstartへ着地する。
 * xとyは体の中心の画面上の位置。穴の向こうにいる間はnullを返す。
 */
export const getHoleLeap = (progress, seconds, { start, target, isReturning = false }) => {
  const time = isReturning
    ? 1 - (progress - RETURN_START) / (1 - RETURN_START)
    : progress / HOLE_END;
  if (time >= 1) return null;
  const travel = time * time * (3 - 2 * time);
  const arc = Math.sin(time * Math.PI) * Math.max(80, Math.abs(start.y - target.y) * 0.4);
  return {
    x: mix(start.x, target.x, travel),
    y: mix(start.y, target.y, travel) - arc,
    size: mix(1, 0.06, travel),
    pose: {
      scaleX: 0.96,
      scaleY: 1.06,
      spin: travel * 360 * (target.x < start.x ? -1 : 1),
      lift: 0,
      wag: Math.sin(seconds * 26),
      isAsleep: false,
    },
  };
};
