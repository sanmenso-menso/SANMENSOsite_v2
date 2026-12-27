import React, { useContext, useLayoutEffect, useRef } from 'react';
import { RouteDepthContext } from '../RouteDepthContext';
import { getWallHoleShape } from '../utils/routeDepth';
import { getHolePose } from '../utils/scatter';
import { getViewport } from '../utils/viewport';
import { createWallPainter } from '../utils/wallPainter';

/** 空間の色。去るページの背景の色から、来るページの背景の色へ、少しずつ変わる。 */
const World = ({ settings }) => {
  const { progress, backgrounds } = settings;
  const ref = useRef(null);

  useLayoutEffect(() => {
    const apply = (value) => {
      ref.current.style.opacity = String(value);
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [progress]);

  return (
    <div
      data-move-world
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{ zIndex: 1, backgroundColor: backgrounds[0] }}
    >
      <div ref={ref} className="absolute inset-0" style={{ backgroundColor: backgrounds[1] }} />
    </div>
  );
};

/** 宇宙から戻るときに抜けてくる、穴の縁の厚み。割れ方はLINKSの壁と同じ。壁は見せず、空間そのものに穴があいて見えるようにする。 */
const HoleRim = ({ settings }) => {
  const { progress } = settings;
  const ref = useRef(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const { width, height } = getViewport();
    const painter = createWallPainter(canvas);
    painter.resize(width, height, 1);
    // 破片がすべて飛び去ったあとの姿だけを描く。
    painter.paintBroken(painter.breakApart([width / 2, height / 2], null) + 1);

    canvas.style.clipPath = getWallHoleShape({ width, height });

    const apply = (value) => {
      const { covers, hidden, transform } = getHolePose({
        ...settings,
        viewport: getViewport(),
        progress: value,
      });
      canvas.style.visibility = covers || hidden ? 'hidden' : '';
      canvas.style.transform = transform;
      canvas.parentElement.style.top = `${window.scrollY}px`;
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [settings, progress]);

  // 拡大した絵がはみ出してスクロールバーを出さないように、画面の大きさの枠で切る。
  return (
    <div
      data-hole-rim
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-screen w-full overflow-hidden"
      style={{ zIndex: 6 }}
    >
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
};

/** 移動している間だけ、ページの後ろに空間を敷く。 */
const MoveStage = () => {
  const settings = useContext(RouteDepthContext);
  if (!settings.isMoving) return null;
  if (settings.move !== 'dash' && settings.move !== 'return') return null;
  return (
    <>
      <World settings={settings} />
      {settings.move === 'return' && <HoleRim settings={settings} />}
    </>
  );
};

export default MoveStage;
