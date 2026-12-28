import React, { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { animate, usePresence } from 'framer-motion';
import { RouteDepthContext } from '../RouteDepthContext';
import { getMoveSeconds, getSheetPose } from '../utils/boxMoves';

const getViewport = () => ({
  width: document.documentElement.clientWidth,
  height: window.innerHeight,
});

/** 1ページぶんの仕切り。去るページにも、最新の移動の種類がcontextから届く。 */
const RouteSheet = ({ children, background }) => {
  const [isPresent, safeToRemove] = usePresence();
  const depth = useContext(RouteDepthContext);
  const { progress, moveId } = depth;
  const layerRef = useRef(null);
  const boardRef = useRef(null);
  const paperRef = useRef(null);
  const contentRef = useRef(null);
  const shadeRef = useRef(null);
  const frameRef = useRef(null);
  const exitMoveIdRef = useRef(null);

  useLayoutEffect(() => {
    const viewport = getViewport();
    const isMoving = depth.move !== 'fade';
    const apply = (value) => {
      const pose = getSheetPose(
        { ...depth, viewport, progress: value },
        isPresent ? 'enter' : 'exit',
      );
      const atRest = isPresent && value >= 1;
      const layer = layerRef.current.style;
      layer.zIndex = String(pose.zIndex);
      layer.visibility = pose.hidden ? 'hidden' : '';

      const board = boardRef.current.style;
      board.transform = pose.transform ?? '';
      board.transformOrigin = pose.origin ?? (pose.transform ? `50% ${viewport.height / 2}px` : '');
      board.willChange = pose.transform ? 'transform' : '';
      board.clipPath = pose.clip ?? '';

      const content = contentRef.current.style;
      content.opacity = pose.content === undefined ? '' : String(pose.content);
      // 長いページも、動いている間は画面1つぶんの仕切りに見せる。
      content.clipPath =
        isMoving && !atRest && pose.frame ? `inset(0 0 calc(100% - ${viewport.height}px) 0)` : '';
      paperRef.current.style.height = pose.frame ? `${viewport.height}px` : '';
      shadeRef.current.style.opacity = String(pose.shade ?? 0);

      const frame = frameRef.current.style;
      frame.display = pose.frame ? 'block' : 'none';
      frame.height = `${viewport.height}px`;
      frame.borderWidth = `${pose.frame ?? 0}px`;
      // 線は1pxより細く描かれないので、そこからは薄くして消す。
      frame.opacity = String(Math.min(1, pose.frame ?? 0));
      frame.boxShadow = pose.edge ? `${pose.edge}px 0 0 #121212` : '';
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
        {/* 奥へ潜り込んだペットが歩く、紙と中身の間。スクロールしても画面に合わせておく。 */}
        <div
          data-pet-depth
          className="pointer-events-none fixed inset-0 overflow-hidden"
          aria-hidden="true"
        />
        <div ref={contentRef} className="relative min-h-screen w-full">
          <div
            className="relative"
            style={isPresent ? undefined : { top: -depth.exitScrollY }}
            data-route-content
          >
            {children}
          </div>
        </div>
        <div
          ref={shadeRef}
          className="pointer-events-none absolute inset-x-0 top-0 h-screen bg-black opacity-0"
        />
        <div
          ref={frameRef}
          className="pointer-events-none absolute inset-x-0 top-0 hidden border-solid border-[#121212]"
        />
      </div>
    </div>
  );
};

export default RouteSheet;
