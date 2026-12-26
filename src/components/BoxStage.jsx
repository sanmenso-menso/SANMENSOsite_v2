import React, { useContext, useLayoutEffect, useRef } from 'react';
import { THEME } from '../config/site';
import { RouteDepthContext } from '../RouteDepthContext';
import { getBackWallScale, getInterior, showsInterior } from '../utils/boxMoves';
import { getHoleCoverScale } from '../utils/routeDepth';
import { createWallPainter } from '../utils/wallPainter';

const LAYER = 'pointer-events-none absolute inset-x-0 top-0 h-screen w-full overflow-hidden';
const LINE = {
  fill: 'none',
  stroke: THEME.black,
  strokeWidth: 4,
  strokeLinejoin: 'round',
  vectorEffect: 'non-scaling-stroke',
};
/** 内側の壁は、Cubeの面と同じ色にする。 */
const WALLS = [
  ['-50,-50 50,-50 0,0', '#dc2626'],
  ['50,-50 50,50 0,0', THEME.accentGold],
  ['-50,50 50,50 0,0', THEME.black],
  ['-50,-50 -50,50 0,0', THEME.brandGreen],
];

/** 箱の内側。画面の中心へ向かう4つの壁と、通り過ぎる仕切りの枠。 */
const BoxInterior = ({ settings }) => {
  const { progress } = settings;
  const ref = useRef(null);
  const { frames: ribs } = getInterior({ ...settings, progress: 0 });

  useLayoutEffect(() => {
    const [end, ...frames] = ref.current.querySelectorAll('rect');
    const setSize = (rect, scale) => {
      const size = Math.min(scale, 4) * 100;
      for (const [name, value] of Object.entries({ x: -size / 2, y: -size / 2, width: size, height: size }))
        rect.setAttribute(name, String(value));
    };
    const apply = (value) => {
      const interior = getInterior({ ...settings, progress: value });
      setSize(end, interior.end);
      frames.forEach((frame, index) => setSize(frame, interior.frames[index]));
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [settings, progress]);

  return (
    <svg
      ref={ref}
      data-box-interior
      aria-hidden="true"
      className={LAYER}
      style={{ zIndex: 1 }}
      viewBox="-50 -50 100 100"
      preserveAspectRatio="none"
    >
      <defs>
        <radialGradient id="box-depth">
          <stop offset="0.3" stopColor="#000" stopOpacity="0.55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      {WALLS.map(([points, color]) => (
        <polygon key={color} points={points} fill={color} />
      ))}
      <path d="M-50-50 50 50M50-50-50 50" {...LINE} />
      <circle r="71" fill="url(#box-depth)" />
      <rect {...LINE} strokeWidth={8} />
      {ribs.map((_, index) => (
        <rect key={index} {...LINE} strokeWidth={10} />
      ))}
    </svg>
  );
};

/** 宇宙から戻るときに抜けてくる、箱のいちばん奥の壁。割れ方はLINKSの壁と同じ。 */
const BackWall = ({ settings }) => {
  const { progress } = settings;
  const ref = useRef(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const { clientWidth: width, clientHeight: height } = canvas;
    const painter = createWallPainter(canvas);
    painter.resize(width, height, 1);
    // 破片がすべて飛び去ったあとの姿だけを描く。
    painter.paintBroken(painter.breakApart([width / 2, height / 2], null) + 1);

    const cover = getHoleCoverScale({ x: 0, y: 0, width, height }, { width, height });
    const apply = (value) => {
      const scale = getBackWallScale({ ...settings, progress: value });
      canvas.style.visibility = scale < cover ? '' : 'hidden';
      canvas.style.transform = `scale(${Math.min(scale, cover)})`;
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [settings, progress]);

  // 拡大した絵がはみ出してスクロールバーを出さないように、画面の大きさの枠で切る。
  return (
    <div data-back-wall aria-hidden="true" className={LAYER} style={{ zIndex: 6 }}>
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
};

/** 移動している間だけ、ページの後ろに箱を描く。 */
const BoxStage = () => {
  const settings = useContext(RouteDepthContext);
  if (!settings.isMoving) return null;
  if (!showsInterior(settings)) return null;
  return (
    <>
      <BoxInterior settings={settings} />
      {settings.move === 'return' && <BackWall settings={settings} />}
    </>
  );
};

export default BoxStage;
