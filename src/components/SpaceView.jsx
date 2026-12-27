import React, { useContext, useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { RouteDepthContext } from '../RouteDepthContext';
import { showSpace } from '../utils/space';
import { SPACE_COLORS } from '../utils/spaceView';
import './SpaceView.css';

/** 壁の穴の向こうの宇宙。getViewは毎コマ呼ばれ、見る人の位置を返す。 */
const SpaceView = ({ getView, colors = SPACE_COLORS }) => {
  const isStill = useReducedMotion();
  const { space } = useContext(RouteDepthContext);
  const hostRef = useRef(null);
  const frameRef = useRef(null);

  useEffect(() => {
    frameRef.current = () => ({ view: getView(), colors, settings: space });
  }, [getView, colors, space]);

  useEffect(
    () => showSpace(hostRef.current, () => frameRef.current(), { isStill }),
    [isStill],
  );

  return <div ref={hostRef} aria-hidden="true" className="space-view" />;
};

export default SpaceView;
