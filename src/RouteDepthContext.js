import { createContext, useLayoutEffect, useState } from 'react';
import { motionValue } from 'framer-motion';
import { DEFAULT_DEPTH_SETTINGS } from './utils/routeDepth';
import { DEFAULT_SPACE_SETTINGS } from './utils/spaceView';

/** progressは移動の進み具合。来るページが0から1へ進め、両方のページと、その後ろの空間がそれを見て動く。 */
export const RouteDepthContext = createContext({
  ...DEFAULT_DEPTH_SETTINGS,
  move: 'fade',
  from: 0,
  to: 0,
  moveId: 0,
  isMoving: false,
  exitScrollY: 0,
  hole: undefined,
  backgrounds: [],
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
