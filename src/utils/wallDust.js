import { createDebris, getDebrisPose } from './wallDebris';

/* 壁からこぼれる粒。手前に落ちるものと、穴の向こうへ吸い出されるものがある。 */

const GRAVITY = 1100;
const MAX_GRAINS = 420;
const MOSS = ['#1e5e3a', '#143d26', '#2e8b57'];
const CONCRETE = ['#71717a', '#52525b', '#3f3f46', '#a1a1aa'];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const spread = (amount) => (Math.random() - 0.5) * 2 * amount;

export const createDust = (canvas) => {
  const context = canvas.getContext('2d');
  let grains = [];
  let ratio = 1;
  let wait = 0;

  const add = (grain) => {
    if (grains.length < MAX_GRAINS) grains.push({ age: 0, ...grain });
  };
  const addFalling = (x, y, colors, power) =>
    add({
      x,
      y,
      vx: spread(70 * power),
      vy: spread(60 * power) - 40 * power,
      size: 1 + Math.random() ** 2 * 3 * power,
      life: 0.45 + Math.random() * 0.5,
      color: pick(colors),
    });
  const addPulled = (x, y, origin, { size, slow = 1 }) => {
    const debris = createDebris({
      center: [x, y],
      size,
      origin,
      index: Math.floor(Math.random() * 1e6),
    });
    add({
      debris: { ...debris, rate: debris.rate * slow * (0.6 + Math.random() * 0.8) },
      size,
      life: Infinity,
      color: pick(CONCRETE),
    });
  };

  return {
    resize(width, height, nextRatio) {
      ratio = nextRatio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    },
    clear: () => {
      grains = [];
    },
    /** 削った所から、苔が落ちる。 */
    shed: ({ x, y }) => addFalling(x + spread(8), y + spread(8), MOSS, 1),
    /** ひびが走った所から、コンクリートの粉が落ちる。 */
    crumble([x, y], reach, { width, height }) {
      for (let index = 0; index < 70; index++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.sqrt(Math.random()) * reach * 0.8;
        const px = x + Math.cos(angle) * distance;
        const py = y + Math.sin(angle) * distance;
        if (px > 0 && py > 0 && px < width && py < height) addFalling(px, py, CONCRETE, 0.7);
      }
    },
    /** 壊れた瞬間の粉。破片と一緒に吸い出される。 */
    burst(origin, { width, height }) {
      grains = [];
      for (let index = 0; index < 260; index++)
        addPulled(
          width * (0.5 + spread(0.4)),
          height * (0.5 + spread(0.4)),
          origin,
          { size: 1.5 + Math.random() ** 2 * 6 },
        );
    },
    /** 壊れたあとも、穴の縁から少しずつ吸われ続ける。 */
    drift(elapsed, { width, height }, pull) {
      wait -= elapsed * (1 + pull * 5);
      if (wait > 0) return;
      wait = 0.09;
      const angle = Math.random() * Math.PI * 2;
      const x = width * (0.5 + Math.cos(angle) * 0.42);
      const y = height * (0.5 + Math.sin(angle) * 0.4);
      addPulled(x, y, [x, y], { size: 1 + Math.random() * 2.4, slow: 0.35 + pull * 0.6 });
    },
    /** 1コマ進めて描く。粒が残っていればtrue。 */
    step(elapsed, { width, height }) {
      if (canvas.width) context.clearRect(0, 0, canvas.width, canvas.height);
      const target = [width / 2, height / 2];
      grains = grains.filter((grain) => {
        grain.age += elapsed;
        let { x, y, size } = grain;
        let opacity;
        if (grain.debris) {
          const pose = getDebrisPose(grain.debris, grain.age, target);
          if (pose.state === 'gone') return false;
          if (pose.state === 'held') return true;
          ({ x, y } = pose);
          size *= Math.max(0.25, pose.scale);
          opacity = Math.min(1, pose.scale * 4) * Math.min(1, (1 - pose.scale) * 12);
        } else {
          if (grain.age > grain.life || grain.y > height) return false;
          grain.vy += GRAVITY * elapsed;
          grain.x += grain.vx * elapsed;
          grain.y += grain.vy * elapsed;
          opacity = Math.min(1, (grain.life - grain.age) * 5);
        }
        context.globalAlpha = opacity;
        context.fillStyle = grain.color;
        context.fillRect((x - size / 2) * ratio, (y - size / 2) * ratio, size * ratio, size * ratio);
        return true;
      });
      context.globalAlpha = 1;
      return grains.length > 0;
    },
  };
};
