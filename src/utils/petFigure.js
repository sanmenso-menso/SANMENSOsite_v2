import { PET_DRAWING } from '../data/petDrawing';
import { redrawLine } from './petLines';

const LINE_VARIANTS = 3;
const LINE_FPS = 6;
const { ground, eyes, tongue, tail } = PET_DRAWING;

const swing = (degrees, { x, y }) => `rotate(${degrees.toFixed(1)} ${x} ${y})`;

/** PetFigureのsvgに姿勢を反映する関数を作る。ReactのrenderをせずにDOMだけを動かす。 */
export const createPetFigure = (svg) => {
  const part = (name) => svg.querySelector(`[data-part="${name}"]`);
  const body = part('body');
  const front = part('front');
  const back = part('back');
  const openEyes = part('eyes');
  const closedEyes = part('closed-eyes');
  const tonguePart = part('tongue');
  const tailPart = part('tail');
  const lines = [...svg.querySelectorAll('[data-line]')].map((element) => ({
    element,
    variants: Array.from({ length: LINE_VARIANTS }, (_, seed) =>
      redrawLine(element.dataset.line, seed),
    ),
  }));
  let lineVariant = 0;

  /** lookは見ている方向の角度。isFrozenなら、まばたきと線の揺れも止める。 */
  return (pose, seconds, { look, isFrozen = false, isBack = false }) => {
    body.setAttribute(
      'transform',
      `rotate(${pose.spin.toFixed(1)} 540 620) translate(${ground.x} ${ground.y}) ` +
        `scale(${pose.scaleX.toFixed(3)} ${pose.scaleY.toFixed(3)}) ` +
        `translate(${-ground.x} ${-ground.y})`,
    );
    front.style.display = isBack ? 'none' : '';
    back.style.display = isBack ? '' : 'none';
    if (tailPart) tailPart.style.display = isBack ? 'none' : '';
    openEyes.style.display = pose.isAsleep ? 'none' : '';
    closedEyes.style.display = pose.isAsleep ? '' : 'none';
    if (!isFrozen && !pose.isAsleep) {
      const isBlinking = seconds % 2.7 < 0.13;
      openEyes.setAttribute(
        'transform',
        `translate(${(Math.cos(look) * 34).toFixed(1)} ${(Math.sin(look) * 26 + eyes.center.y).toFixed(1)}) ` +
          `scale(1 ${isBlinking ? 0.12 : 1}) translate(0 ${-eyes.center.y})`,
      );
    }
    tonguePart.setAttribute('transform', swing(pose.wag * 7, tongue.pivot));
    tailPart?.setAttribute('transform', swing(pose.wag * 12, tail.pivot));

    const variant = isFrozen ? 0 : Math.floor(seconds * LINE_FPS) % LINE_VARIANTS;
    if (variant === lineVariant) return;
    lineVariant = variant;
    for (const { element, variants } of lines) element.setAttribute('d', variants[variant]);
  };
};
