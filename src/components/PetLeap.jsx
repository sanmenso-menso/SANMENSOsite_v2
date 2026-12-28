import React, { useEffect, useRef, useState } from 'react';
import { getCenterHole } from '../utils/routeDepth';
import { createPetFigure } from '../utils/petFigure';
import { getHoleLeap } from '../utils/petLeap';
import PetFigure from './PetFigure';
import './Pet.css';

/** /secretへ行き来する間だけ、メニューから離れて穴に出入りするぬむぬむとんかつ。 */
const PetLeap = ({ progress, hole, spotRef, isReturning = false }) => {
  const leapRef = useRef(null);
  const [spot] = useState(() => spotRef.current);

  useEffect(() => {
    const leap = leapRef.current;
    if (!leap) return undefined;
    const draw = createPetFigure(leap.querySelector('svg'));
    const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
    const { x, y, width, height } = hole ?? getCenterHole(viewport);
    const target = { x: x + width / 2, y: y + height / 2 };
    const start = { x: spot.x, y: spot.y - leap.offsetHeight / 2 };
    const apply = (value) => {
      const seconds = performance.now() / 1000;
      const place = getHoleLeap(value, seconds, { start, target, isReturning });
      leap.style.visibility = place ? 'visible' : 'hidden';
      if (!place) return;
      leap.style.transform =
        `translate(${(place.x - leap.offsetWidth / 2).toFixed(1)}px, ` +
        `${(place.y - leap.offsetHeight / 2).toFixed(1)}px) scale(${place.size.toFixed(3)})`;
      draw(place.pose, seconds, { look: Math.PI / 2, isBack: !isReturning });
    };
    apply(progress.get());
    return progress.on('change', apply);
  }, [hole, isReturning, progress, spot]);

  if (!spot) return null;
  return (
    <div ref={leapRef} className="pet-leap" aria-hidden="true">
      <PetFigure />
    </div>
  );
};

export default PetLeap;
