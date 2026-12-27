import { ease, lerp } from './easing';
import { getCenterHole, getHoleCoverScale, getHoleOutline } from './routeDepth';
import { getScatterPose, getSpacePose } from './scatter';

/*
 * ページの移動を、進み具合(0から1)だけで決まる形として計算する。
 */

/** 移動にかける秒数(secondsを1としたときの倍率)。 */
const SECONDS = { dash: 2.3, through: 2.2, return: 4.4 };

/** 移動にかける秒数。 */
export const getMoveSeconds = ({ move, seconds }) =>
  move === 'fade' ? 0.3 : seconds * SECONDS[move];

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

const AT_REST = { zIndex: 10 };

/** 来るページ(enter)と去るページ(exit)の、いまの見え方。 */
export const getSheetPose = (settings, role) => {
  const { move, progress } = settings;
  if (role === 'enter' && progress >= 1) return AT_REST;
  if (move === 'fade')
    return role === 'enter' ? { zIndex: 10, content: ease(progress) } : { zIndex: 0 };
  if (move === 'through') return getThroughPose(settings, role);
  if (move === 'return' && role === 'exit') return getSpacePose(settings);
  return getScatterPose(settings, role);
};
