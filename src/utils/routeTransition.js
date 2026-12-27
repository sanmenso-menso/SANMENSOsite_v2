const MIN_LOCK_MS = 1100;
/** 動きは描画を待って始まるので、そのぶん長く止めておく。 */
const LOCK_MARGIN_MS = 100;

/** 移動を始めてから、次の移動を受け付けるまでの時間。 */
export const getRouteLockMs = (moveSeconds) =>
  Math.max(MIN_LOCK_MS, moveSeconds * 1000 + LOCK_MARGIN_MS);

export const isHomeEntryReady = ({ pathname, currentEntryKey, completedEntryKey }) =>
  pathname === '/' && Boolean(currentEntryKey) && completedEntryKey === currentEntryKey;

export const canCompleteReturningCubeIntro = ({
  isReturningFromWorks,
  isOpening,
  hasReturnAnimationCompleted,
}) => isReturningFromWorks && !isOpening && hasReturnAnimationCompleted;

export const canStartRouteTransition = ({
  currentPath,
  targetPath,
  isTransitioning,
  isCurrentHomeReady,
}) => {
  if (currentPath === targetPath || isTransitioning) return false;
  if (currentPath === '/' && !isCurrentHomeReady) return false;
  return true;
};
