import { Euler } from 'three/src/math/Euler.js';
import { Matrix4 } from 'three/src/math/Matrix4.js';
import { Quaternion } from 'three/src/math/Quaternion.js';
import { lerp, span, stage } from './boxMoves';

/** 飛んでいる途中で、見る人の側へ浮き上がる量。 */
const LIFT = 0.16;
const RADIANS = Math.PI / 180;

/** HOMEのCubeを見る距離(px)。 */
export const HOME_CUBE_PERSPECTIVE = 1200;
/** 登場し終えたHOMEのCubeの向き(度)。 */
export const HOME_CUBE_ORIENTATION = { x: -20, y: -25, z: -5 };

/** CSSの rotateZ → rotateX → rotateY と同じ順で回した向き。 */
export const getCubeRotation = ({ x, y, z = 0 }) =>
  new Quaternion().setFromEuler(new Euler(x * RADIANS, y * RADIANS, z * RADIANS, 'ZXY'));

export const toCubeTransform = (rotation) =>
  `matrix3d(${new Matrix4().makeRotationFromQuaternion(rotation).elements.join(',')})`;

/**
 * HOMEのCubeとWORKSのCubeの間を飛ぶ、1つのCubeの見え方。戻るときは逆再生になる。
 * homeとworksは { x, y, size, perspective, rotation } で、xとyは中心の位置。
 * skinはHOMEの面(0)からWORKSの面(1)への切り替わりで、文字が重ならないよう、labelは後から出す。
 */
export const getFlightPose = ({ home, works, from, to, progress, strength }) => {
  const travel = stage(to > from ? progress : 1 - progress, 0.06, 1);
  return {
    x: lerp(home.x, works.x, travel),
    y: lerp(home.y, works.y, travel),
    size:
      lerp(home.size, works.size, travel) * (1 + LIFT * strength * Math.sin(Math.PI * travel)),
    perspective: lerp(home.perspective / home.size, works.perspective / works.size, travel),
    rotation: home.rotation.clone().slerp(works.rotation, travel),
    skin: span(travel, 0.25, 0.6),
    label: span(travel, 0.6, 0.8),
  };
};
