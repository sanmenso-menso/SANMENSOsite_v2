const FULL_INERTIA_MS = 50;
const INERTIA_TIMEOUT_MS = 100;

/** 動かしながら離したときだけ勢いを残し、止めてから離したときは回さない。 */
export const getCubeReleaseSpeed = (speed, millisecondsSinceLastMove) => {
  const strength = Math.max(
    0,
    Math.min(
      1,
      (INERTIA_TIMEOUT_MS - millisecondsSinceLastMove) / (INERTIA_TIMEOUT_MS - FULL_INERTIA_MS),
    ),
  );
  return { x: speed.x * strength, y: speed.y * strength };
};

/**
 * ドラッグ直後のclickだけを無視する。
 * キーボードによるclickはdetailが0で、直前のドラッグとは関係がない。
 */
export const shouldIgnoreCubeClick = ({ detail, hasDragged }) => hasDragged && detail !== 0;
