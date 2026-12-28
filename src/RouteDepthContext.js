import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { motionValue } from 'framer-motion';
import { getArrival } from './utils/boxMoves';
import { DEFAULT_DEPTH_SETTINGS } from './utils/routeDepth';
import { DEFAULT_SPACE_SETTINGS } from './utils/spaceView';

/** progressは移動の進み具合。来るページが0から1へ進め、両方のページと箱がそれを見て動く。 */
export const RouteDepthContext = createContext({
  ...DEFAULT_DEPTH_SETTINGS,
  move: 'fade',
  from: 0,
  to: 0,
  moveId: 0,
  isMoving: false,
  exitScrollY: 0,
  hole: undefined,
  progress: motionValue(1),
  space: DEFAULT_SPACE_SETTINGS,
});

/** ページが変わってから、progressが1に届くまでの間か。 */
export const useIsMoving = (progress, moveId) => {
  const [finishedMoveId, setFinishedMoveId] = useState(moveId);
  useLayoutEffect(
    () =>
      progress.on('change', (value) => {
        if (value >= 1) setFinishedMoveId(moveId);
      }),
    [moveId, progress],
  );
  return finishedMoveId !== moveId;
};

/**
 * 紙をくぐり終えたか。登場の演出は、これがtrueになってから始める。
 * 一度着いたページは、次のページへ去る間もtrueのままにする。
 */
export const useHasArrived = () => {
  const { isMoving, move, progress } = useContext(RouteDepthContext);
  const [hasArrived, setHasArrived] = useState(!isMoving);
  if (!isMoving && !hasArrived) setHasArrived(true);
  useLayoutEffect(() => {
    if (hasArrived) return undefined;
    return progress.on('change', (value) => {
      if (value >= getArrival({ move })) setHasArrived(true);
    });
  }, [hasArrived, move, progress]);
  return hasArrived || !isMoving;
};
