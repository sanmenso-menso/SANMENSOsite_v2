/**
 * 画面の奥への寄り道。メニューの裏に潜ったあと、ページの裏側を小さくなりながら跳ねていき、
 * 横へ少し歩いてから戻ってくる。dive開始からの秒数と画面の大きさだけで決まる。
 * 箱の移動（boxMoves.js）と同じく、遠いものほど小さくする割り算だけで奥行きを出す。
 */
const HIDE_SECONDS = 0.3;
const AWAY_SECONDS = 3;
const ACROSS_SECONDS = 3;
const LOOK_SECONDS = 1.4;
const BACK_SECONDS = 3;
const RISE_SECONDS = 0.35;
const VANISHING_HEIGHT = 0.42;
export const DIVE_SECONDS =
  HIDE_SECONDS + AWAY_SECONDS + ACROSS_SECONDS + LOOK_SECONDS + BACK_SECONDS;

const smooth = (value) => value * value * (3 - 2 * value);
const mix = (from, to, amount) => from + (to - from) * amount;
const toScale = (depth, farScale) => 1 / (1 + (1 / farScale - 1) * depth);
const getFarX = ({ side, reach }, { width }) => width / 2 + side * reach * width;
const getFloorY = (scale, groundY, { height }) => mix(height * VANISHING_HEIGHT, groundY, scale);

/** 奥の行き先の候補。sideは歩く向き（1か-1）、reachは中央からの距離、farScaleは一番奥での大きさ。 */
const DIVE_ROUTES = [0.45, 0.55, 0.68].flatMap((farScale) =>
  [0.36, 0.28, 0.2].flatMap((reach) => [1, -1].map((side) => ({ side, reach, farScale }))),
);

/** 立ち止まる場所が見える行き先を選ぶ。どこもページに隠れるならnullを返し、寄り道しない。 */
export const chooseDiveRoute = (
  { groundY, petWidth, petHeight, viewport },
  isOpen,
  random = Math.random,
) => {
  const open = DIVE_ROUTES.filter((route) => {
    const x = getFarX(route, viewport);
    const bottom = getFloorY(route.farScale, groundY, viewport);
    const halfWidth = (petWidth * route.farScale) / 2;
    return (
      x - halfWidth > 0 &&
      x + halfWidth < viewport.width &&
      isOpen({
        left: x - halfWidth,
        right: x + halfWidth,
        top: bottom - petHeight * route.farScale,
        bottom,
      })
    );
  });
  return open[Math.floor(random() * open.length)] ?? null;
};

/**
 * startXとgroundYは、メニューの上にいるときの足元。routeはchooseDiveRouteで選んだ行き先。
 * xとyは足元の画面上の位置、riseは床から出ている割合。奥にいない間はnullを返す。
 */
export const getDivePlace = (seconds, { startX, groundY, route, viewport }) => {
  let time = seconds - HIDE_SECONDS;
  const end = DIVE_SECONDS - HIDE_SECONDS;
  if (time < 0 || time >= end) return null;
  const rise = Math.min(1, time / RISE_SECONDS, (end - time) / RISE_SECONDS);
  const centerX = viewport.width / 2;
  const { side, farScale } = route;
  const farX = getFarX(route, viewport);
  const place = (depth, x, rest) => {
    const scale = toScale(depth, farScale);
    return { x, y: getFloorY(scale, groundY, viewport), scale, rise, isHopping: true, isBack: false, ...rest };
  };

  if (time < AWAY_SECONDS) {
    const depth = smooth(time / AWAY_SECONDS);
    return place(depth, mix(startX, centerX, depth), { isBack: true, facing: side });
  }
  time -= AWAY_SECONDS;
  if (time < ACROSS_SECONDS)
    return place(1, mix(centerX, farX, time / ACROSS_SECONDS), { facing: side });
  time -= ACROSS_SECONDS;
  if (time < LOOK_SECONDS) return place(1, farX, { facing: -side, isHopping: false });
  const depth = 1 - smooth((time - LOOK_SECONDS) / BACK_SECONDS);
  return place(depth, mix(startX, farX, depth), { facing: startX < farX ? -1 : 1 });
};
