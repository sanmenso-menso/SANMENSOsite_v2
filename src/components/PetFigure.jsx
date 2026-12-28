import React, { forwardRef } from 'react';
import { PET_DRAWING } from '../data/petDrawing';

const { viewBox, outline, headLines, faceLines, eyes, closedEyes, tongue, tail, back } =
  PET_DRAWING;

const Lines = ({ lines }) =>
  lines.map((line) => <path key={line} className="pet__line" d={line} data-line={line} />);

/** ぬむぬむとんかつの絵。data-partの部分を utils/petFigure.js が動かす。 */
const PetFigure = forwardRef((_props, ref) => (
  <svg
    ref={ref}
    className="pet__figure"
    viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
    aria-hidden="true"
  >
    <g data-part="body">
      {tail && (
        <g data-part="tail">
          <Lines lines={tail.lines} />
        </g>
      )}
      <path className="pet__outline" d={outline} />
      <Lines lines={headLines} />
      <g data-part="front">
        <Lines lines={faceLines} />
        <g data-part="eyes">
          <Lines lines={eyes.lines} />
        </g>
        <g data-part="closed-eyes" style={{ display: 'none' }}>
          <Lines lines={closedEyes.lines} />
        </g>
        <g data-part="tongue">
          <Lines lines={tongue.lines} />
        </g>
      </g>
      <g data-part="back" style={{ display: 'none' }}>
        <Lines lines={back.lines} />
      </g>
    </g>
  </svg>
));
PetFigure.displayName = 'PetFigure';

export default PetFigure;
