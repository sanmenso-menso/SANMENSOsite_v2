/*
 * 裏ページは、壁をわざわざ削りきろうとする人がたまたま見つけるくらいを狙う。
 * リンクを探すだけなら壊れず、塗りつぶすように削り続けると壊れる幅と割合にしている。
 */

/** 1回の削りで散らす点。座標と大きさはCSSピクセル。 */
export const SCRATCH_DOTS = 12;
export const SCRATCH_RADIUS = 10;
const DOT_MIN_RADIUS = 1.5;
const DOT_RADIUS_RANGE = 2;

/** 前回の位置から、この間隔ごとに削って跡の途切れを防ぐ。 */
export const SCRATCH_SPACING = 5;

/** 壁のうち、この割合を削ると壊れる。 */
export const BREAK_COVERAGE = 0.95;

const GRID_COLUMNS = 160;
const GRID_ROWS = 100;

/** 前回の位置(含まない)から今回の位置(含む)までの、削る点の並びを返す。 */
export const getScratchPath = (from, to, spacing = SCRATCH_SPACING) => {
  if (!from) return [to];
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / spacing));
  return Array.from({ length: steps }, (_, index) => {
    const progress = (index + 1) / steps;
    return {
      x: from.x + (to.x - from.x) * progress,
      y: from.y + (to.y - from.y) * progress,
    };
  });
};

export const createScratchDots = ({ x, y }, random = Math.random) =>
  Array.from({ length: SCRATCH_DOTS }, () => {
    const angle = random() * Math.PI * 2;
    const distance = random() * SCRATCH_RADIUS;
    return {
      x: x + Math.cos(angle) * distance,
      y: y + Math.sin(angle) * distance,
      radius: random() * DOT_RADIUS_RANGE + DOT_MIN_RADIUS,
    };
  });

/**
 * 壁を格子に分け、中心が削られたマスの割合を面積の目安にする。
 * 格子は壁に対する比率で持つため、画面サイズが変わっても削った量を保てる。
 */
export const createScratchCoverage = () => {
  const cells = new Uint8Array(GRID_COLUMNS * GRID_ROWS);
  let cleared = 0;

  return {
    clearDot({ x, y, radius }, width, height) {
      if (!(width > 0 && height > 0)) return;
      const cellWidth = width / GRID_COLUMNS;
      const cellHeight = height / GRID_ROWS;
      const firstColumn = Math.max(0, Math.ceil((x - radius) / cellWidth - 0.5));
      const lastColumn = Math.min(GRID_COLUMNS - 1, Math.floor((x + radius) / cellWidth - 0.5));
      const firstRow = Math.max(0, Math.ceil((y - radius) / cellHeight - 0.5));
      const lastRow = Math.min(GRID_ROWS - 1, Math.floor((y + radius) / cellHeight - 0.5));

      for (let row = firstRow; row <= lastRow; row++) {
        const dy = (row + 0.5) * cellHeight - y;
        for (let column = firstColumn; column <= lastColumn; column++) {
          const dx = (column + 0.5) * cellWidth - x;
          const index = row * GRID_COLUMNS + column;
          if (cells[index] || dx * dx + dy * dy > radius * radius) continue;
          cells[index] = 1;
          cleared += 1;
        }
      }
    },
    getRatio: () => cleared / cells.length,
  };
};

/** 壊れる直前ほど強く揺らす。揺れ始める残量の割合は従来と同じ。 */
export const getWallState = (coverage) => {
  const remaining = 1 - coverage / BREAK_COVERAGE;
  // 割り算の誤差で、ちょうど到達したときに壊れ損ねないようにする。
  if (remaining <= 1e-9) return { isBroken: true, shakeLevel: 3 };
  if (remaining < 0.05) return { isBroken: false, shakeLevel: 3 };
  if (remaining < 0.1) return { isBroken: false, shakeLevel: 2 };
  if (remaining < 0.2) return { isBroken: false, shakeLevel: 1 };
  return { isBroken: false, shakeLevel: 0 };
};
