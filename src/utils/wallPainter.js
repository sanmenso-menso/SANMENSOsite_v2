import { createDebris, getDebrisPose, getDebrisSeconds, toMatrix } from './wallDebris';
import { createRandom, getFracture, HOLE_OPENING } from './wallFracture';

/*
 * コンクリートの壁を、canvasに描く。ひび、抜けた穴の厚み、宇宙へ落ちていく破片まで受け持つ。
 * 座標はすべてcanvasの画素。
 */

const THICKNESS = 30;
const LIGHT = [-0.42, -0.68, -0.6];
const CONCRETE = [98, 98, 106];
const SPACE = [6, 9, 8];

const dot = ([ax, ay, az], [bx, by, bz]) => ax * bx + ay * by + az * bz;
const toColor = (light, depth = 0) => {
  const mix = CONCRETE.map((value, index) =>
    Math.round(value * light * (1 - depth) + SPACE[index] * depth),
  );
  return `rgb(${mix.join(' ')})`;
};
const tracePath = (context, points) => {
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.closePath();
};
const createLayer = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/** 打ちっぱなしのコンクリートの模様。むら、気泡、砂の粒を重ねる。 */
const paintConcrete = (context, width, height, ratio) => {
  const random = createRandom(42);
  context.fillStyle = toColor(0.88);
  context.fillRect(0, 0, width, height);
  for (let index = 0; index < 60; index++) {
    const radius = (0.08 + random() * 0.24) * height;
    const x = random() * width;
    const y = random() * height;
    const shade = random() < 0.5 ? '0 0 0' : '255 255 255';
    const blot = context.createRadialGradient(x, y, 0, x, y, radius);
    blot.addColorStop(0, `rgb(${shade} / 0.06)`);
    blot.addColorStop(1, `rgb(${shade} / 0)`);
    context.fillStyle = blot;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const area = (width * height) / ratio ** 2;
  for (let index = 0; index < area / 28; index++) {
    context.fillStyle = `rgb(${random() < 0.55 ? '0 0 0' : '255 255 255'} / ${0.05 + random() * 0.13})`;
    const size = (0.6 + random() * 1.2) * ratio;
    context.fillRect(random() * width, random() * height, size, size);
  }
  for (let index = 0; index < area / 2600; index++) {
    const x = random() * width;
    const y = random() * height;
    const radius = (0.8 + random() ** 3 * 3.4) * ratio;
    context.fillStyle = 'rgb(0 0 0 / 0.42)';
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgb(255 255 255 / 0.16)';
    context.lineWidth = 0.8 * ratio;
    context.beginPath();
    context.arc(x, y, radius, 0.1, Math.PI * 0.75);
    context.stroke();
  }
};

/** 壁の表の点に対する、裏側の点。遠いぶん、中心へ寄って見える。 */
const pushBack = ([x, y], [cx, cy]) => [
  cx + (x - cx) * HOLE_OPENING,
  cy + (y - cy) * HOLE_OPENING,
];

export const createWallPainter = (canvas) => {
  const context = canvas.getContext('2d');
  let wall = null;

  /** 大きさに合わせて、模様と割れ方を用意する。 */
  const resize = (width, height, ratio) => {
    const size = [Math.round(width * ratio), Math.round(height * ratio)];
    if (wall && wall.width === size[0] && wall.height === size[1]) return;
    [canvas.width, canvas.height] = size;
    const texture = createLayer(...size);
    paintConcrete(texture.getContext('2d'), ...size, ratio);
    const fracture = getFracture({ width, height });
    const scale = ([x, y]) => [x * size[0], y * size[1]];
    wall = {
      width: size[0],
      height: size[1],
      ratio,
      texture,
      center: [size[0] / 2, size[1] / 2],
      outline: fracture.outline.map(scale),
      pieces: fracture.pieces
        .filter(({ isLoose }) => isLoose)
        .map(({ points, center }) => ({ points: points.map(scale), center: scale(center) })),
      cracks: fracture.cracks.map((crack, index) => {
        const points = crack.points.map(scale);
        const random = createRandom(index + 5);
        // 残る壁のひびは半分ほどにとどめ、太さも変えて、タイルの目地に見えないようにする。
        return {
          points,
          early: crack.isLoose ? 0.55 + random() * 0.9 : random() < 0.5 ? Infinity : 1.6,
          weight: 0.35 + random() ** 2.5 * 1.9,
        };
      }),
      broken: null,
    };
  };

  /** ひびの線。暗い溝と、その下の縁に当たる光。 */
  const strokeCracks = (target, origin, radius) => {
    const { ratio } = wall;
    const lines = wall.cracks.flatMap(({ points, early, weight }) => {
      return points.slice(1).flatMap((to, index) => {
        const from = points[index];
        const x = (from[0] + to[0]) / 2 - origin[0];
        const y = (from[1] + to[1]) / 2 - origin[1];
        return Math.hypot(x, y) * early < radius ? [{ from, to, weight }] : [];
      });
    });
    target.lineCap = 'round';
    for (const [shift, width, color] of [
      [1.1, 1.4, 'rgb(255 255 255 / 0.2)'],
      [0, 1.7, 'rgb(10 10 14 / 0.9)'],
    ]) {
      target.strokeStyle = color;
      for (const { from, to, weight } of lines) {
        target.lineWidth = width * weight * ratio;
        target.beginPath();
        target.moveTo(from[0] + shift * ratio, from[1] + shift * ratio);
        target.lineTo(to[0] + shift * ratio, to[1] + shift * ratio);
        target.stroke();
      }
    }
  };

  /** 壊れる前の壁。radiusは、originからひびが届いている距離(CSSのpx)。 */
  const paintWhole = (origin, radius) => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(wall.texture, 0, 0);
    if (radius > 0) strokeCracks(context, origin.map((value) => value * wall.ratio), radius * wall.ratio);
  };

  /** 残る壁と、穴の内側に見える厚み。1度だけ描いて使い回す。 */
  const paintRemains = (surface) => {
    const layer = createLayer(wall.width, wall.height);
    const target = layer.getContext('2d');
    const { outline, center, ratio } = wall;
    
    target.drawImage(surface, 0, 0);
    target.globalCompositeOperation = 'destination-out';
    target.beginPath();
    tracePath(target, outline);
    target.fill();
    target.globalCompositeOperation = 'destination-over';
    outline.forEach((from, index) => {
      const to = outline[(index + 1) % outline.length];
      // 穴の内側を向く面なので、輪郭の外向きの逆が面の向きになる。
      const normal = [-(to[1] - from[1]), to[0] - from[0]];
      const length = Math.hypot(...normal) || 1;
      const light = Math.max(0, dot([normal[0] / length, normal[1] / length, 0], LIGHT));
      target.fillStyle = target.strokeStyle = toColor(0.26 + light * 0.75);
      target.lineWidth = ratio * 0.7;
      target.beginPath();
      tracePath(target, [from, to, pushBack(to, center), pushBack(from, center)]);
      target.fill();
      target.stroke();
    });
    target.globalCompositeOperation = 'source-over';
    target.strokeStyle = 'rgb(255 255 255 / 0.28)';
    target.lineWidth = 1.2 * ratio;
    target.beginPath();
    tracePath(target, outline);
    target.stroke();
    return layer;
  };

  /** 今の見た目(coverはその上に残っている苔)のまま、壁を割る。動きが終わるまでの秒数を返す。 */
  const breakApart = (originCss, cover) => {
    const origin = originCss.map((value) => value * wall.ratio);
    const surface = createLayer(wall.width, wall.height);
    const target = surface.getContext('2d');
    target.drawImage(wall.texture, 0, 0);
    if (cover?.width && cover.height) target.drawImage(cover, 0, 0, wall.width, wall.height);
    strokeCracks(target, origin, Math.hypot(wall.width, wall.height) * 1.6);
    const pieces = wall.pieces.map((piece, index) => {
      const spread = Math.max(
        ...piece.points.map(([x, y]) => Math.hypot(x - piece.center[0], y - piece.center[1])),
      );
      const unit = (value) => value / wall.ratio;
      const debris = createDebris({
        center: piece.center.map(unit),
        size: unit(spread * 2),
        origin: originCss,
        index,
      });
      return { ...piece, debris };
    });
    wall.broken = {
      remains: paintRemains(surface),
      pattern: context.createPattern(surface, 'no-repeat'),
      pieces,
    };
    return getDebrisSeconds(pieces.map(({ debris }) => debris));
  };

  const paintPiece = ({ points, center }, pose) => {
    const { scale, rotation } = pose;
    const { ratio } = wall;
    const matrix = toMatrix({ ...pose, x: pose.x * ratio, y: pose.y * ratio }, center);
    const [a, b, c, d, e, f] = matrix;
    const deep = [rotation[0][2], rotation[1][2]].map((value) => value * scale * THICKNESS * ratio);
    const front = points.map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
    const back = front.map(([x, y]) => [x + deep[0], y + deep[1]]);
    const depth = 0.75 * (1 - scale) ** 1.5;
    const isFrontVisible = rotation[2][2] > 0;

    if (scale * THICKNESS > 0.8)
      points.forEach((from, index) => {
        const following = (index + 1) % points.length;
        const to = points[following];
        const [nx, ny] = [to[1] - from[1], -(to[0] - from[0])];
        const length = Math.hypot(nx, ny) || 1;
        const normal = rotation.map((row) => (row[0] * nx + row[1] * ny) / length);
        if (normal[2] >= 0) return;
        context.fillStyle = context.strokeStyle = toColor(
          0.3 + 0.75 * Math.max(0, dot(normal, LIGHT)),
          depth,
        );
        context.lineWidth = 0.7 * ratio;
        context.beginPath();
        tracePath(context, [front[index], front[following], back[following], back[index]]);
        context.fill();
        context.stroke();
      });

    const facing = rotation.map((row) => (isFrontVisible ? -row[2] : row[2]));
    const light = 0.42 + 0.95 * Math.max(0, dot(facing, LIGHT));
    if (!isFrontVisible) {
      context.fillStyle = toColor(light * 0.9, depth);
      context.beginPath();
      tracePath(context, back);
      context.fill();
      return;
    }
    context.save();
    context.setTransform(...matrix);
    context.fillStyle = wall.broken.pattern;
    context.beginPath();
    tracePath(context, points);
    context.fill();
    context.restore();
    // 向きによる明るさと、遠さによる暗さを、上から重ねる。
    const shade = Math.min(1, light) * (1 - depth);
    context.fillStyle =
      light > 1 ? `rgb(255 255 255 / ${(light - 1) * 0.5})` : `rgb(6 9 8 / ${1 - shade})`;
    context.beginPath();
    tracePath(context, front);
    context.fill();
  };

  /** 壊れてからseconds秒後の壁。 */
  const paintBroken = (seconds) => {
    const { broken, center, ratio } = wall;
    const target = center.map((value) => value / ratio);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, wall.width, wall.height);
    context.drawImage(broken.remains, 0, 0);
    context.save();
    context.beginPath();
    tracePath(context, wall.outline);
    context.clip();
    broken.pieces
      .map((piece) => ({ piece, pose: getDebrisPose(piece.debris, seconds, target) }))
      .filter(({ pose }) => pose.state !== 'gone')
      .sort((one, other) => one.pose.scale - other.pose.scale)
      .forEach(({ piece, pose }) => {
        if (pose.state === 'falling') {
          paintPiece(piece, pose);
          return;
        }
        context.fillStyle = context.strokeStyle = broken.pattern;
        context.lineWidth = ratio;
        context.beginPath();
        tracePath(context, piece.points);
        context.fill();
        context.stroke();
      });
    context.restore();
  };

  return {
    resize,
    paintWhole,
    breakApart,
    paintBroken,
    isBroken: () => Boolean(wall?.broken),
    mend: () => {
      if (wall) wall.broken = null;
    },
  };
};
