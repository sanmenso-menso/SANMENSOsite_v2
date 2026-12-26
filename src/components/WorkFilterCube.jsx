import React, { useContext } from 'react';
import { NUMUNUMU_TEXT, useNumunumu } from '../NumunumuContext';
import { RouteDepthContext } from '../RouteDepthContext';
import { hasCubeFlight } from '../utils/routeDepth';
import {
  WORK_CUBE_PERSPECTIVE,
  getWorkCategoryLabel,
  getWorkCubeOrientation,
} from '../utils/works';

/** 向きと遠近の強さは、親の --cube-rotation と --cube-perspective で決まる。 */
export const WorkCubeFaces = () => {
  const { isNumunumuMode } = useNumunumu();
  const faces = {
    front: (
      <>
        LIVE &amp;
        <br />
        CULTURE
      </>
    ),
    right: getWorkCategoryLabel('visual'),
    top: getWorkCategoryLabel('music'),
    back: 'ALL',
    left: 'SAN',
    bottom: 'WORKS',
  };

  return Object.entries(faces).map(([side, label]) => (
    <div key={side} className={`work-filter-cube__face work-filter-cube__face--${side}`}>
      <span className="work-filter-cube__label">{isNumunumuMode ? NUMUNUMU_TEXT : label}</span>
    </div>
  ));
};

const WorkFilterCube = ({ category }) => {
  const depth = useContext(RouteDepthContext);
  const { x, y } = getWorkCubeOrientation(category);

  return (
    <div className="work-filter-cube-stage" aria-hidden="true">
      <div
        className="work-filter-cube"
        data-shared-cube="works"
        data-category={category}
        style={{
          '--cube-perspective': `${WORK_CUBE_PERSPECTIVE}px`,
          '--cube-rotation': `rotateX(${x}deg) rotateY(${y}deg)`,
          // 飛んでいる間は、CubeFlightのCubeだけを見せる。
          visibility: depth.isMoving && hasCubeFlight(depth) ? 'hidden' : undefined,
        }}
      >
        <WorkCubeFaces />
      </div>
    </div>
  );
};

export default WorkFilterCube;
