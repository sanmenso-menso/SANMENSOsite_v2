const NUMBER = /-?\d+(?:\.\d+)?/g;

/** 線の座標を少しずつずらし、描き直したような線を作る。同じseedなら同じ線になる。 */
export const redrawLine = (line, seed, amount = 5) => {
  let index = 0;
  return line.replace(NUMBER, (value) => {
    index += 1;
    const noise = Math.sin(index * 127.1 + seed * 311.7 + line.length) * 43758.5453;
    const offset = (noise - Math.floor(noise)) * 2 - 1;
    return String(Math.round((Number(value) + offset * amount) * 10) / 10);
  });
};
