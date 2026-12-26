import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { NUMUNUMU_TEXT, useNumunumu } from '../NumunumuContext';
import { createDust } from '../utils/wallDust';
import { createDebris, getDebrisPose, getDebrisSeconds, toMatrix } from '../utils/wallDebris';
import { createWallPainter } from '../utils/wallPainter';
import { getWallHoleShape } from '../utils/routeDepth';
import { getHoleSpaceView } from '../utils/spaceView';
import SpaceView from './SpaceView';
import './ConcreteWall.css';

/** ひびが広がる範囲。壁の対角線を1とし、壊れる手前の段階ごとに決める。 */
const CRACK_REACH = [0, 0.34, 0.62, 1.1];
const MEND_SPEED = 2.4;
/** 壊れた直後は、削っていた指やマウスで、そのまま穴へ入ってしまわないようにする。 */
const ENTER_DELAY = 0.9;
/** 破片がすべて消えたあとの時刻。 */
const SETTLED = 1000;
const MAX_PIXEL_RATIO = 2;

const getMiddle = ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }) => [
  offsetLeft + offsetWidth / 2,
  offsetTop + offsetHeight / 2,
];

/**
 * 苔の下にあるコンクリートの壁。ひびが入り、壊れると、破片もリンクも穴の向こうの宇宙へ吸い出される。
 * 飛んでいったリンクは、裏ページの宇宙で浮かんでくる。
 * levelは壊れる手前の段階(0から3)、getOriginは最後に削った位置を返す。
 */
const ConcreteWall = React.forwardRef(
  ({ level, isBroken, isOpen, getOrigin, mossRef, linksRef, isStill, onEnter }, ref) => {
    const { isNumunumuMode } = useNumunumu();
    const wallRef = useRef(null);
    const canvasRef = useRef(null);
    const dustRef = useRef(null);
    const engineRef = useRef(null);
    const [showsSpace, setShowsSpace] = useState(false);
    const [holeShape, setHoleShape] = useState('');

    // 壁の絵と動き。Reactの描画とは切り離し、必要な間だけ1コマずつ進める。
    useLayoutEffect(() => {
      const box = wallRef.current;
      const painter = createWallPainter(canvasRef.current);
      const dust = createDust(dustRef.current);
      const wall = { state: 'whole', radius: 0, reach: 0, origin: [0, 0], seconds: 0, end: 0 };
      const size = { width: 0, height: 0 };
      const pull = { now: 0, target: 0 };
      let links = [];
      let frameId = null;
      let isDisposed = false;
      let last;

      const placeLinks = () => {
        const target = [size.width / 2, size.height / 2];
        for (const { element, debris, style } of links) {
          const pose = getDebrisPose(debris, wall.seconds, target);
          element.style.visibility = pose.state === 'gone' ? 'hidden' : '';
          element.style.transition = 'none';
          if (pose.state !== 'falling') {
            element.style.transform = style;
            continue;
          }
          const [x, y] = debris.center;
          const matrix = toMatrix({ ...pose, x: 0, y: 0 }, [0, 0]).join(',');
          element.style.transform = `translate(${pose.x - x}px, ${pose.y - y}px) matrix(${matrix}) ${style}`;
        }
      };
      const releaseLinks = () => {
        for (const { element, style } of links)
          Object.assign(element.style, { visibility: '', transition: '', transform: style });
        links = [];
      };

      const paint = () => {
        if (wall.state === 'whole') painter.paintWhole(wall.origin, wall.radius);
        else painter.paintBroken(wall.seconds);
      };
      const step = (now) => {
        const elapsed = last === undefined ? 0 : Math.min(0.05, (now - last) / 1000);
        last = now;
        let isBusy = false;
        if (wall.state === 'whole' && wall.radius !== wall.reach) {
          wall.radius += (wall.reach - wall.radius) * (1 - Math.exp(-elapsed * 9));
          if (wall.reach - wall.radius < 1) wall.radius = wall.reach;
          isBusy = true;
          paint();
        } else if (wall.state === 'broken') {
          if (wall.seconds < wall.end) {
            wall.seconds += elapsed;
            paint();
            placeLinks();
          }
          pull.now += (pull.target - pull.now) * (1 - Math.exp(-elapsed * 5));
          if (!isStill) dust.drift(elapsed, size, pull.now);
          isBusy = !isStill;
        } else if (wall.state === 'mending') {
          wall.seconds = Math.max(0, wall.seconds - elapsed * MEND_SPEED);
          isBusy = true;
          paint();
          placeLinks();
          if (wall.seconds === 0) {
            painter.mend();
            releaseLinks();
            Object.assign(wall, { state: 'whole', radius: 0, reach: 0 });
            paint();
            setShowsSpace(false);
          }
        }
        const hasDust = dust.step(elapsed, size);
        frameId = isBusy || hasDust ? requestAnimationFrame(step) : null;
        if (frameId === null) last = undefined;
      };
      const wake = () => {
        if (!isDisposed) frameId ??= requestAnimationFrame(step);
      };

      const resize = () => {
        const { clientWidth: width, clientHeight: height } = box;
        if (width === size.width && height === size.height) return;
        Object.assign(size, { width, height });
        const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        painter.resize(width, height, ratio);
        dust.resize(width, height, ratio);
        setHoleShape(getWallHoleShape(size));
        if (wall.state !== 'whole') {
          // 割れ方が変わるので、飛んでいる途中の破片は消えたことにする。戻している途中なら、そのまま続ける。
          wall.end = painter.breakApart(wall.origin, null);
          wall.seconds = wall.state === 'mending' ? Math.min(wall.seconds, wall.end) : SETTLED;
          for (const { element, debris } of links) debris.center = getMiddle(element);
          placeLinks();
        }
        paint();
      };

      engineRef.current = {
        resize,
        pull,
        isWhole: () => wall.state === 'whole',
        canEnter: () => wall.state === 'broken' && (isStill || wall.seconds > ENTER_DELAY),
        crack(origin, amount) {
          if (wall.state !== 'whole') return;
          if (!wall.reach) wall.origin = origin;
          wall.reach = amount * Math.hypot(size.width, size.height);
          if (isStill) wall.radius = wall.reach;
          else dust.crumble(origin, wall.reach, size);
          paint();
          wake();
        },
        open(origin, { isInstant, keepsLinks }) {
          wall.end = painter.breakApart(origin, mossRef.current);
          Object.assign(wall, { state: 'broken', origin, seconds: isInstant ? SETTLED : 0 });
          setShowsSpace(true);
          if (!keepsLinks) {
            links = [...linksRef.current.children].map((element, index) => {
              // 大きさを0として、いちばん軽い破片のように勢いよく飛ばす。
              const debris = createDebris({
                center: getMiddle(element),
                size: 0,
                origin,
                index: index + 500,
              });
              return { element, debris, style: element.style.transform };
            });
            wall.end = Math.max(wall.end, getDebrisSeconds(links.map(({ debris }) => debris)));
            placeLinks();
          }
          if (!isInstant) dust.burst(origin, size);
          paint();
          wake();
        },
        mend() {
          if (wall.state !== 'broken') return;
          pull.target = 0;
          dust.clear();
          wall.state = 'mending';
          wall.seconds = isStill ? 0 : Math.min(wall.seconds, wall.end);
          wake();
        },
        shed(point) {
          if (isStill) return;
          dust.shed(point);
          wake();
        },
      };
      resize();
      window.addEventListener('resize', resize);
      return () => {
        isDisposed = true;
        window.removeEventListener('resize', resize);
        cancelAnimationFrame(frameId);
        releaseLinks();
      };
    }, [isStill, linksRef, mossRef]);

    useImperativeHandle(ref, () => ({ shed: (point) => engineRef.current.shed(point) }), []);

    // 壊れる少し前から用意しておき、壊れた瞬間に宇宙が見えるようにする。
    useEffect(() => {
      if (level > 0) setShowsSpace(true);
    }, [level]);

    useLayoutEffect(() => {
      if (level > 0) engineRef.current.crack(getOrigin(), CRACK_REACH[level]);
    }, [level, getOrigin]);

    useLayoutEffect(() => {
      if (!isBroken && !isOpen) return undefined;
      engineRef.current.open(getOrigin(), { isInstant: isOpen || isStill, keepsLinks: isOpen });
      return () => engineRef.current.mend();
    }, [isBroken, isOpen, isStill, getOrigin]);

    const getView = useCallback(
      () => ({
        ...getHoleSpaceView(wallRef.current.getBoundingClientRect(), engineRef.current.pull.now),
        isCovered: engineRef.current.isWhole(),
      }),
      [],
    );
    const setPull = (value) => {
      engineRef.current.pull.target = value;
    };

    return (
      <>
        <div ref={wallRef} className="absolute inset-0 z-[5]">
          {showsSpace && <SpaceView getView={getView} />}
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>
        <canvas
          ref={dustRef}
          className="pointer-events-none absolute inset-0 z-[25] h-full w-full"
        />
        {(isBroken || isOpen) && (
          <a
            href="/secret"
            className={`wall-hole absolute inset-0 block cursor-pointer ${isOpen ? 'z-[6]' : 'z-40'}`}
            style={{ clipPath: holeShape }}
            onPointerEnter={() => setPull(1)}
            onPointerLeave={() => setPull(0)}
            onFocus={() => setPull(1)}
            onBlur={() => setPull(0)}
            onClick={(event) => {
              event.preventDefault();
              if (!engineRef.current.canEnter()) return;
              const { left, top, width, height } = wallRef.current.getBoundingClientRect();
              onEnter({ x: left, y: top, width, height });
            }}
          >
            <span className="wall-hole__button">
              {isNumunumuMode ? NUMUNUMU_TEXT : 'SECRET_DIR'} →
            </span>
            {!isNumunumuMode && <span className="sr-only">隠しページへ進む</span>}
          </a>
        )}
      </>
    );
  },
);
ConcreteWall.displayName = 'ConcreteWall';

export default ConcreteWall;
