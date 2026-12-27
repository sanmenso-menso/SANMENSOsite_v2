import React, { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { animate, usePresence } from 'framer-motion';
import { RouteDepthContext } from '../RouteDepthContext';
import { getMoveSeconds, getSheetPose } from '../utils/pageMoves';
import { getViewport } from '../utils/viewport';

/** 1ページぶんの中身を、移動の進み具合に合わせて動かす。去るページにも、最新の移動の種類がcontextから届く。 */
const RouteSheet = ({ children, background }) => {
  const [isPresent, safeToRemove] = usePresence();
  const depth = useContext(RouteDepthContext);
  const { progress, moveId } = depth;
  const layerRef = useRef(null);
  const boardRef = useRef(null);
  const paperRef = useRef(null);
  const contentRef = useRef(null);
  const exitMoveIdRef = useRef(null);

  useLayoutEffect(() => {
    const bands = contentRef.current.querySelectorAll('[data-full-bleed]');
    const apply = (value) => {
      // 移動の途中でスクロールバーが出て、画面の幅が変わることがある。
      const viewport = getViewport();
      // ブラウザの「戻る」では、下へスクロールした所へ帰ることがある。いま見えている範囲を画面とみなす。
      const top = window.scrollY;
      const pose = getSheetPose(
        { ...depth, viewport, progress: value },
        isPresent ? 'enter' : 'exit',
      );
      const layer = layerRef.current.style;
      layer.zIndex = String(pose.zIndex);
      layer.visibility = pose.hidden ? 'hidden' : '';
      layer.top = isPresent ? '' : `${top}px`;

      const board = boardRef.current.style;
      board.transform = pose.transform ?? '';
      const middle = (isPresent ? top : 0) + viewport.height / 2;
      board.transformOrigin = pose.origin ?? (pose.transform ? `50% ${middle}px` : '');
      board.willChange = pose.transform ? 'transform' : '';
      // 見た目は変えない指定。ぼかした絵を1枚にまとめてから縮めさせる。まとめないと、先に縮んで細い線が消える。
      board.filter = pose.floating ? 'opacity(1)' : '';
      board.clipPath = pose.clip ?? '';

      const content = contentRef.current.style;
      content.opacity = pose.content === undefined ? '' : String(pose.content);
      content.filter = pose.softness > 0.05 ? `blur(${pose.softness.toFixed(2)}px)` : '';
      // 空間に浮かべるときは紙を敷かず、中身だけを見せる。
      paperRef.current.style.visibility = pose.floating ? 'hidden' : '';
      const edge = `rgb(0 0 0 / ${(1 - (pose.fade ?? 0)).toFixed(3)})`;
      for (const band of bands)
        band.style.maskImage = pose.fade
          ? `linear-gradient(to right, ${edge}, #000 16%, #000 84%, ${edge})`
          : '';
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [depth, isPresent, progress]);

  useLayoutEffect(() => {
    if (!isPresent) return undefined;
    progress.set(0);
    let controls;
    // 来るページを一度描き終えてから動かす。最初の描画の重さが、動きの途中の引っかかりにならない。
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        controls = animate(progress, 1, { duration: getMoveSeconds(depth), ease: 'linear' });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      controls?.stop();
    };
    // 調整パネルを触っただけでは動かさず、ページが変わったときだけ動かす。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent, moveId, progress]);

  useEffect(() => {
    if (isPresent) {
      exitMoveIdRef.current = null;
      return undefined;
    }
    exitMoveIdRef.current ??= moveId;
    if (exitMoveIdRef.current !== moveId) {
      safeToRemove();
      return undefined;
    }
    return progress.on('change', (value) => {
      if (value >= 1) safeToRemove();
    });
  }, [isPresent, moveId, progress, safeToRemove]);

  return (
    <div
      ref={layerRef}
      data-route-layer={isPresent ? 'current' : 'exiting'}
      data-route-move={depth.move}
      aria-hidden={isPresent ? undefined : true}
      className={[
        'col-start-1 row-start-1 min-h-screen w-full min-w-0',
        isPresent
          ? 'relative overflow-clip'
          : 'pointer-events-none absolute inset-x-0 top-0 h-screen overflow-hidden',
      ].join(' ')}
    >
      <div ref={boardRef} className="relative min-h-screen w-full">
        <div ref={paperRef} className="absolute inset-0" style={{ backgroundColor: background }} />
        <div ref={contentRef} className="relative min-h-screen w-full">
          <div
            className="relative"
            style={isPresent ? undefined : { top: -depth.exitScrollY }}
            data-route-content
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RouteSheet;
