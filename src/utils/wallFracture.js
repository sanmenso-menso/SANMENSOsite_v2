/*
 * 壁の割れ方。壁を大小の破片に分け、抜け落ちる破片の集まりを穴とする。
 * 穴の縁と破片の縁は同じ線なので、破片を元へ戻すと、すき間なく壁に収まる。
 * 乱数は固定で、壁の縦横比が同じなら、いつも同じ割れ方になる。
 */

const SEED = 20260712;
const TRIES = 2400;
/** 破片どうしの間隔。壁の高さを1とする。 */
const MIN_GAP = 0.055;
const GAP_RANGE = 0.24;
/** 1つの辺を、いくつに折ってざらつかせるか。 */
const ROUGH_STEPS = 4;
const ROUGHNESS = 0.07;
const EDGE = -1;

/** 壁の厚みのぶん、穴の向こう側は表の輪郭よりこれだけ小さく見える。 */
export const HOLE_OPENING = 0.967;

export const createRandom = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

/** 間隔にむらを付けて、破片の中心をまく。 */
const scatterSites = (aspect, random) => {
  const sites = [];
  for (let index = 0; index < TRIES; index++) {
    const site = {
      x: random() * aspect,
      y: random(),
      gap: MIN_GAP + GAP_RANGE * random() ** 1.7,
    };
    if (sites.every(({ x, y, gap }) => Math.hypot(x - site.x, y - site.y) > (gap + site.gap) / 2))
      sites.push(site);
  }
  return sites;
};

/** 中心どうしの真ん中で切り分けた、1つの破片の輪郭。辺ごとに隣の破片の番号を持つ。 */
const getCell = (sites, index, aspect) => {
  const site = sites[index];
  let corners = [
    { x: 0, y: 0, next: EDGE },
    { x: aspect, y: 0, next: EDGE },
    { x: aspect, y: 1, next: EDGE },
    { x: 0, y: 1, next: EDGE },
  ];
  sites.forEach((other, otherIndex) => {
    if (otherIndex === index) return;
    const dx = other.x - site.x;
    const dy = other.y - site.y;
    const limit = (other.x ** 2 + other.y ** 2 - site.x ** 2 - site.y ** 2) / 2;
    const side = ({ x, y }) => x * dx + y * dy - limit;
    if (corners.every((corner) => side(corner) <= 0)) return;
    const kept = [];
    corners.forEach((corner, cornerIndex) => {
      const following = corners[(cornerIndex + 1) % corners.length];
      const here = side(corner);
      const there = side(following);
      if (here <= 0) kept.push(corner);
      if (here <= 0 !== there <= 0) {
        const t = here / (here - there);
        kept.push({
          x: corner.x + (following.x - corner.x) * t,
          y: corner.y + (following.y - corner.y) * t,
          next: here <= 0 ? otherIndex : corner.next,
        });
      }
    });
    corners = kept;
  });
  return corners;
};

/** 辺をざらつかせる。隣り合う破片から見ても、同じ折れ線になる。 */
const roughen = (from, to, cell, next) => {
  if (next === EDGE) return [from];
  const isForward = cell < next;
  const [start, end] = isForward ? [from, to] : [to, from];
  const random = createRandom(Math.min(cell, next) * 4099 + Math.max(cell, next));
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const middle = Array.from({ length: ROUGH_STEPS - 1 }, (_, index) => {
    const t = (index + 1 + (random() - 0.5) * 0.5) / ROUGH_STEPS;
    const offset = (random() - 0.5) * 2 * ROUGHNESS;
    return { x: start.x + dx * t - dy * offset, y: start.y + dy * t + dx * offset };
  });
  return [from, ...(isForward ? middle : middle.reverse())];
};

/** startから、canPassを満たす隣へたどって行ける破片の番号。 */
const reach = (cells, starts, canPass) => {
  const found = new Set(starts);
  const pending = [...starts];
  while (pending.length)
    for (const { next } of cells[pending.pop()]) {
      if (next === EDGE || found.has(next) || !canPass(next)) continue;
      found.add(next);
      pending.push(next);
    }
  return found;
};

/** 抜け落ちる破片を選ぶ。必ず1つにつながり、宙に浮いて残る破片もない。 */
const chooseLoose = (sites, cells, aspect, random) => {
  const isNearHole = sites.map(({ x, y }) => {
    const reachX = Math.abs(x / aspect - 0.5) / 0.4;
    const reachY = Math.abs(y - 0.5) / 0.39;
    return reachX ** 2.6 + reachY ** 2.6 < 0.82 + random() * 0.36;
  });
  const touchesEdge = cells.map((corners) => corners.some(({ next }) => next === EDGE));
  const wanted = isNearHole.map((isNear, index) => isNear && !touchesEdge[index]);
  const middle = sites
    .map(({ x, y }, index) => ({ index, distance: Math.hypot(x - aspect / 2, y - 0.5) }))
    .sort((a, b) => a.distance - b.distance)[0].index;
  const connected = reach(cells, [middle], (index) => wanted[index]);
  const held = reach(
    cells,
    touchesEdge.flatMap((isEdge, index) => (isEdge ? [index] : [])),
    (index) => !connected.has(index),
  );
  return cells.map((_, index) => !held.has(index));
};

const toKey = ({ x, y }) => `${x.toFixed(5)},${y.toFixed(5)}`;

/** 抜ける破片と残る破片の境目を、1本の輪につなぐ。 */
const traceOutline = (pieces) => {
  const segments = new Map();
  pieces.forEach(({ sides, isLoose }) => {
    if (!isLoose) return;
    for (const { points, end, next } of sides)
      if (!pieces[next].isLoose) segments.set(toKey(points[0]), { points, end });
  });
  const [first] = segments.values();
  const outline = [];
  let segment = first;
  do {
    outline.push(...segment.points);
    segment = segments.get(toKey(segment.end));
  } while (segment && segment !== first);
  return outline;
};

const buildFracture = (aspect) => {
  const random = createRandom(SEED);
  const sites = scatterSites(aspect, random);
  const cells = sites.map((_, index) => getCell(sites, index, aspect));
  const loose = chooseLoose(sites, cells, aspect, random);
  const pieces = cells.map((corners, index) => ({
    isLoose: loose[index],
    sides: corners.map((corner, cornerIndex) => {
      const end = corners[(cornerIndex + 1) % corners.length];
      return { points: roughen(corner, end, index, corner.next), end, next: corner.next };
    }),
  }));

  // 縦も横も0から1の割合に直して返す。
  const toRatio = ({ x, y }) => [x / aspect, y];
  return {
    pieces: pieces.map(({ sides, isLoose }) => {
      const points = sides.flatMap((side) => side.points).map(toRatio);
      const sum = points.reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0]);
      return { isLoose, points, center: sum.map((value) => value / points.length) };
    }),
    cracks: pieces.flatMap(({ sides, isLoose }, index) =>
      sides
        .filter(({ next }) => next > index)
        .map(({ points, end, next }) => ({
          points: [...points, end].map(toRatio),
          isLoose: isLoose || pieces[next].isLoose,
        })),
    ),
    outline: traceOutline(pieces).map(toRatio),
  };
};

const cache = new Map();

/** 壁の大きさに合わせた割れ方。pointsやoutlineは、壁の幅と高さを1とした割合。 */
export const getFracture = ({ width, height }) => {
  const aspect = Math.min(4, Math.max(0.3, Number((width / height).toFixed(2)) || 1.6));
  if (!cache.has(aspect)) cache.set(aspect, buildFracture(aspect));
  return cache.get(aspect);
};
