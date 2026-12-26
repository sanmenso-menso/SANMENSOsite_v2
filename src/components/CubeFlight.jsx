import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  HOME_CUBE_PERSPECTIVE,
  getCubeRotation,
  getFlightPose,
  toCubeTransform,
} from '../utils/cubeFlight';
import { WORK_CUBE_PERSPECTIVE, getWorkCubeOrientation } from '../utils/works';
import { WorkCubeFaces } from './WorkFilterCube';

const SKIN = { position: 'absolute', left: 0, top: 0 };

/** 仕切りの動きを除いた、ページの中でのCubeの中心と大きさ。ブラウザが描く位置に合わせて1px単位にする。 */
const measure = (cube) => {
  const layer = cube.closest('[data-route-layer]');
  const board = layer.firstElementChild;
  const { transform } = board.style;
  board.style.transform = 'none';
  const rect = cube.getBoundingClientRect();
  const origin = layer.getBoundingClientRect();
  board.style.transform = transform;
  return {
    x: Math.round(rect.left - origin.left) + rect.width / 2,
    y: Math.round(rect.top - origin.top) + rect.height / 2,
    size: rect.width,
  };
};

/**
 * HOMEとWORKSの間を移動している間だけ、ページから離れて飛ぶCube。
 * 2つのページのCubeは隠しておき、HOMEの面(children)からWORKSの面へ途中で切り替える。
 */
const CubeFlight = ({ depth, homeCubeRef, homeSize, getHomeRotation, children }) => {
  const homeSkinRef = useRef(null);
  const workSkinRef = useRef(null);
  const { from, to, strength, progress } = depth;

  useLayoutEffect(() => {
    const workCube = document.querySelector('[data-shared-cube="works"]');
    if (!workCube) return undefined;
    const home = {
      ...measure(homeCubeRef.current),
      perspective: HOME_CUBE_PERSPECTIVE,
      rotation: getHomeRotation(),
    };
    const works = {
      ...measure(workCube),
      perspective: WORK_CUBE_PERSPECTIVE,
      rotation: getCubeRotation(getWorkCubeOrientation(workCube.dataset.category)),
    };
    workSkinRef.current.style.setProperty('--work-cube-size', `${works.size}px`);

    const place = (skin, size, pose) => {
      skin.style.transform = `translate(${pose.x - size / 2}px, ${pose.y - size / 2}px) scale(${pose.size / size})`;
      skin.style.setProperty('--cube-perspective', `${pose.perspective * size}px`);
      skin.style.setProperty('--cube-rotation', toCubeTransform(pose.rotation));
    };
    const apply = (value) => {
      const pose = getFlightPose({ home, works, from, to, strength, progress: value });
      place(homeSkinRef.current, home.size, pose);
      place(workSkinRef.current, works.size, pose);
      homeSkinRef.current.style.visibility = pose.skin >= 1 ? 'hidden' : '';
      workSkinRef.current.style.visibility = pose.skin <= 0 ? 'hidden' : '';
      workSkinRef.current.style.opacity = String(pose.skin);
      workSkinRef.current.style.setProperty('--cube-label-opacity', String(pose.label));
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [from, to, strength, progress, homeCubeRef, getHomeRotation]);

  return createPortal(
    <div
      data-cube-flight
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-30 h-screen overflow-hidden"
    >
      <div ref={homeSkinRef} style={{ ...SKIN, width: homeSize, height: homeSize }}>
        {children}
      </div>
      <div ref={workSkinRef} className="work-filter-cube" style={SKIN}>
        <WorkCubeFaces />
      </div>
    </div>,
    document.body,
  );
};

export default CubeFlight;
