/** 小さいものは全体を、大きいもの（作品カードなど）は中の文字だけを避ける。 */
const CONTROL_SELECTOR = 'a[href], button, input, textarea, select, [role="button"]';
const MAX_CONTROL_HEIGHT = 120;
/** まだ見えていなくても避ける。あとから出てくる案内の場所に、先に立たないため。 */
const ALWAYS_SELECTOR = '[data-shared-cube], [data-pet-avoid]';

const touches = (rect, area) =>
  rect.right > area.left &&
  rect.left < area.right &&
  rect.bottom > area.top &&
  rect.top < area.bottom;

const isVisible = (element) =>
  element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;

/** 文字が実際に見えている範囲。行数を制限して隠れた行は含めない。 */
const getTextRects = (node, box) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  return [...range.getClientRects()].map((rect) => ({
    left: Math.max(rect.left, box.left),
    right: Math.min(rect.right, box.right),
    top: Math.max(rect.top, box.top),
    bottom: Math.min(rect.bottom, box.bottom),
  }));
};

const COVERING_TAGS = ['IMG', 'CANVAS', 'VIDEO'];
const TRANSPARENT = /^(transparent|rgba\(.*, 0\))$/;

/** ページの裏側を通るものが、areaで文字にも箱にも隠れずに見えるか。 */
export const isPageOpen = (root, area) => {
  if (!root || findPetObstacles(root, area).length > 0) return false;
  const middle = (area.left + area.right) / 2;
  return [area.top, (area.top + area.bottom) / 2, area.bottom].every((y) =>
    [area.left, middle, area.right].every((x) =>
      document
        .elementsFromPoint(x, y)
        .every(
          (element) =>
            !root.contains(element) ||
            (!COVERING_TAGS.includes(element.tagName) &&
              TRANSPARENT.test(window.getComputedStyle(element).backgroundColor)),
        ),
    ),
  );
};

/**
 * area（画面上の範囲）に重なる文字と操作部品の矩形を集める。
 * areaの外にある要素は中を調べないので、作品が多いページでも調べる数は増えない。
 */
export const findPetObstacles = (root, area) => {
  const found = [];
  const visit = (element) => {
    const box = element.getBoundingClientRect();
    const hasSize = box.width > 0 && box.height > 0;
    if (hasSize && !touches(box, area)) return;

    if (hasSize && element.matches(ALWAYS_SELECTOR)) {
      found.push(box);
      return;
    }
    if (hasSize && element.matches(CONTROL_SELECTOR) && box.height <= MAX_CONTROL_HEIGHT) {
      if (isVisible(element)) found.push(box);
      return;
    }
    for (const child of element.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        visit(child);
      } else if (child.nodeType === Node.TEXT_NODE && child.data.trim() && hasSize) {
        const rects = getTextRects(child, box).filter((rect) => touches(rect, area));
        if (rects.length > 0 && isVisible(element)) found.push(...rects);
      }
    }
  };
  if (root) visit(root);
  return found;
};
