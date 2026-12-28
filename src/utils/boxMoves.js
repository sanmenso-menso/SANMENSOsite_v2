import { getCenterHole, getHoleCoverScale, getHoleOutline } from './routeDepth';

/*
 * 箱の中の移動を、進み具合(0から1)だけで決まる形として計算する。
 * 3D空間は作らず、遠いものほど小さくする割り算(1 / 距離)だけで奥行きを見せる。
 */

/** 仕切りと仕切りの間隔。見る人から目の前の仕切りまでの距離を1とする。 */
const GAP = 0.38;

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const span = (value, start, end) => clamp((value - start) / (end - start));
export const lerp = (from, to, amount) => from + (to - from) * amount;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
export const stage = (progress, start, end) => ease(span(progress, start, end));

const getGap = ({ strength }) => Math.max(0.02, GAP * strength);
const getSteps = ({ from, to }) => Math.abs(to - from);

/*
 * 宇宙から戻るときは、後ろ向きのまま一気に引いていく。壁の穴を抜け、長く伸びた箱の中を、手前のページまで遡る。
 */

/** 遡るときの、ページ1つぶんの距離。ふだんの仕切りの間隔より、ずっと長い。 */
const REWIND_GAP = 4;
/** ページの仕切りと仕切りの間に入る枠の数。流れる速さが分かるようにする。 */
const RIBS = 5;
/** 引いた量がここまで来ると、穴の縁が画面に入ってくる。そのときの、穴までの距離。 */
const WALL_AT = 0.45;
const WALL_NEAR = 0.3;
/** 最後に、手前のページの穴が閉じる区間。 */
const DOOR_AT = 0.76;

const getRewindSteps = ({ from, to }) => Math.max(0, from - 1 - to);

/** 引いていく量(0から1)。すぐに動き出し、長く尾を引いて止まる。 */
export const getRewindZoom = (progress) => {
  const middle = 0.4;
  const height = 4 / 7;
  return progress < middle
    ? height * (progress / middle) ** 2
    : 1 - (1 - height) * ((1 - progress) / (1 - middle)) ** 4;
};

/** 見る人から奥の壁までの距離(wall)と、箱の長さ(length)。壁は一定の割合で小さくなっていく。 */
const getRewind = ({ from, to, progress, rewind = 1 }) => {
  const length = REWIND_GAP * rewind * getRewindSteps({ from, to });
  const end = 1 + length;
  const left = (1 - getRewindZoom(progress)) / (1 - WALL_AT);
  return { length, wall: end * (WALL_NEAR / end) ** left };
};

/** 奥の壁の大きさ。1が画面いっぱい。 */
export const getBackWallScale = (settings) => 1 / getRewind(settings).wall;

/** 移動にかける秒数。 */
export const getMoveSeconds = ({ move, from, to, seconds }) => {
  if (move === 'fade') return 0.3;
  if (move === 'through') return seconds * 2.2;
  if (move === 'return') return seconds * (2.4 + 0.5 * getRewindSteps({ from, to }));
  return seconds * (1.4 + 0.2 * getSteps({ from, to }));
};

/** 手前の仕切りがどれだけ開き、見る人がどれだけ奥へ進んだか。戻るときは逆再生になる。 */
const getTravel = ({ from, to, progress }) => {
  const t = to > from ? progress : 1 - progress;
  return { opening: stage(t, 0, 0.62), camera: stage(t, 0.22, 1) };
};

/**
 * 手前側のページ。真ん中に四角い穴が開き、見る人がそこをくぐる。
 * doorwayは、ページに対する穴の大きさ。穴の縁が画面の外へ出たら、ページは見えない。
 */
const getDoorPose = (doorway, distance) => ({
  zIndex: 20,
  hidden: distance <= 0.1 || doorway >= distance,
  frame: 5 * span(doorway, 0, 0.02),
  doorway,
  transform: `scale(${1 / Math.max(0.1, distance)})`,
});

const getNearPose = (settings) => {
  const { opening, camera } = getTravel(settings);
  const travel = getGap(settings) * getSteps(settings);
  // 進み終えるまでに、穴の縁が必ず画面の外へ出る大きさまで開く。
  const widest = Math.max(0.78, 1.05 - travel);
  return getDoorPose(opening * widest, 1 - camera * travel);
};

/** 奥側のページ。箱の奥から近づいてくる。 */
const getFarPose = (settings) => {
  const { camera } = getTravel(settings);
  const distance = 1 + (1 - camera) * getGap(settings) * getSteps(settings);
  return {
    zIndex: 10,
    frame: 5 * distance * span(1 - camera, 0, 0.05),
    shade: 0.3 * (1 - camera),
    transform: `scale(${1 / distance})`,
  };
};

const getThroughPose = ({ progress, viewport, hole = getCenterHole(viewport) }, role) => {
  const cover = getHoleCoverScale(hole, viewport);
  const scale = lerp(1, cover, ease(progress) ** 1.6);
  return role === 'exit'
    ? {
        zIndex: 5,
        transform: `scale(${scale})`,
        origin: `${hole.x + hole.width / 2}px ${hole.y + hole.height / 2}px`,
      }
    : { zIndex: 10, clip: getHoleOutline(hole, scale) };
};

/** 去る宇宙は、遠ざかる壁の穴から見えるだけになる。来るページは、最後に穴が閉じて現れる。 */
const getRewindPose = (settings, role) => {
  const { progress, viewport } = settings;
  const { length, wall } = getRewind(settings);
  if (role === 'enter')
    return getDoorPose(1.05 * (1 - stage(progress, DOOR_AT, 1)), wall - length);
  // 壁の後ろに四角く敷く。穴の形は、手前に重なる壁の絵が切り抜く。
  const margin = Math.max(0, 1 - 1 / wall) / 2;
  const inset = `${viewport.height * margin}px ${viewport.width * margin}px`;
  return { zIndex: 5, clip: margin ? `inset(${inset})` : undefined };
};

const AT_REST = { zIndex: 10 };

/** 来るページ(enter)と去るページ(exit)の、いまの見え方。 */
export const getSheetPose = (settings, role) => {
  const { move, from, to, progress } = settings;
  if (role === 'enter' && progress >= 1) return AT_REST;
  if (move === 'fade')
    return role === 'enter' ? { zIndex: 10, content: ease(progress) } : { zIndex: 0 };
  if (move === 'through') return getThroughPose(settings, role);
  if (move === 'return') return getRewindPose(settings, role);
  return (role === 'exit') === to > from ? getNearPose(settings) : getFarPose(settings);
};

/**
 * 登場の演出を始めてよい進み具合。ページが止まりきるのは待たない。
 * 奥へ進むときは穴の縁が画面から消えたあと、戻るときは穴がほぼ閉じたとき。
 */
const ARRIVAL = { deeper: 0.7, shallower: 0.85, return: 0.95 };
export const getArrival = ({ move }) => ARRIVAL[move] ?? 1;

/** 箱の内側が見える移動か。 */
export const showsInterior = ({ move }) => move !== 'fade' && move !== 'through';

const toScale = (distance) => (distance > 0.2 ? 1 / distance : 0);

const getRewindInterior = (settings) => {
  const { length, wall } = getRewind(settings);
  const count = getRewindSteps(settings) * RIBS;
  return {
    // 手前から順に並べる。奥の壁までの距離から、それぞれの枠までの距離を逆算する。
    frames: Array.from({ length: count }, (_, index) => toScale(wall - length * (1 - index / count))),
    end: toScale(wall),
  };
};

/** 箱の内側で、通り過ぎる仕切りの枠(frames)と、奥の面(end)の大きさ。1が画面いっぱい。 */
export const getInterior = (settings) => {
  if (settings.move === 'return') return getRewindInterior(settings);
  const { camera } = getTravel(settings);
  const gap = getGap(settings);
  const steps = getSteps(settings);
  return {
    frames: Array.from({ length: steps }, (_, index) => toScale(1 + (index - camera * steps) * gap)),
    end: toScale(1 + (1 - camera) * steps * gap),
  };
};
