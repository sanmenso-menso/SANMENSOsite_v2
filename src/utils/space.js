import { FRAGMENT_SHADER, VERTEX_SHADER } from './spaceShader';

/*
 * 宇宙を描くcanvasは、サイトで1枚だけ使い回す。
 * LINKSの壁の穴から見えていた宇宙が、そのまま裏ページの背景になる。
 */

/** 描くのが追いつかないときに、画素を粗くする段階。遅いコマがこの時間(ms)続くたびに、1つ進める。 */
const PIXEL_STEPS = [1, 1.5, 2, 3, 4];
const SLOW_FRAME = 40;
const SLOW_PATIENCE = 500;

const toRgb = (hex) => [1, 3, 5].map((start) => (parseInt(hex.slice(start, start + 2), 16) / 255) ** 2.2);

const buildProgram = (gl) => {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
};

const createRenderer = () => {
  const canvas = document.createElement('canvas');
  canvas.className = 'space-view__canvas';
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl?.createProgram) return null;

  // 準備は裏で進め、終わるまで描かない。待つと、壁が壊れる瞬間に画面が止まる。
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const program = buildProgram(gl);
  const uniforms = {};
  let isReady = false;
  const prepare = () => {
    if (isReady) return true;
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let index = 0; index < count; index++) {
      const { name } = gl.getActiveUniform(program, index);
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    isReady = true;
    return true;
  };

  /** 1コマ描く。準備ができていなければfalse。 */
  const draw = ({ width, height, origin, view, viewport, colors, settings, time, quality }) => {
    if (gl.isContextLost() || !prepare()) return false;
    const pixel = Math.max(settings.grain, quality);
    const columns = Math.max(1, Math.ceil(width / pixel));
    const rows = Math.max(1, Math.ceil(height / pixel));
    if (canvas.width !== columns || canvas.height !== rows) {
      canvas.width = columns;
      canvas.height = rows;
      gl.viewport(0, 0, columns, rows);
    }
    canvas.style.width = `${columns * pixel}px`;
    canvas.style.height = `${rows * pixel}px`;
    canvas.style.imageRendering = settings.grain > 1 ? 'pixelated' : '';
    const set = (name, ...values) => gl[`uniform${values.length}f`](uniforms[name], ...values);
    set('uSize', columns, rows);
    set('uPixel', pixel);
    set('uOrigin', ...origin);
    set('uCenter', ...view.center);
    set('uUnit', Math.min(viewport.width, viewport.height) / 2);
    set('uTime', time);
    set('uTravel', time * 0.12 + view.travel);
    set('uWarp', view.warp);
    set('uGrain', settings.grain);
    set('uStars', settings.stars);
    set('uCloud', settings.cloud);
    set('uCircuit', settings.circuit);
    set('uBase', ...toRgb(colors.base));
    set('uCloudA', ...toRgb(colors.cloudA));
    set('uCloudB', ...toRgb(colors.cloudB));
    set('uHot', ...toRgb(colors.hot));
    set('uCool', ...toRgb(colors.cool));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  return { canvas, draw, dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext() };
};

let renderer = null;
let owner = null;
let disposeTimer;
let clock = 0;
let pixelStep = 0;

/**
 * hostの中に宇宙を描き始め、止める関数を返す。あとから始めた場所が、canvasを引き取る。
 * getFrameは、そのコマのview・colors・settingsを返す。
 */
export const showSpace = (host, getFrame, { isStill = false } = {}) => {
  clearTimeout(disposeTimer);
  renderer ??= createRenderer();
  if (!renderer) return () => {};
  const { canvas, draw } = renderer;
  owner = host;
  host.append(canvas);

  let frameId;
  let lastTime;
  let lastKey;
  let slowTime = 0;
  const loop = (now) => {
    if (owner !== host) return;
    const elapsed = lastTime === undefined ? 0 : now - lastTime;
    lastTime = now;
    const { view, colors, settings } = getFrame();
    if (!isStill) clock += (Math.min(elapsed, 100) / 1000) * settings.speed;

    // 遅いコマが続くときだけ粗くする。一瞬の引っかかりや、別のタブから戻ったときは数えない。
    if (elapsed > 1000) slowTime = 0;
    else slowTime = Math.max(0, slowTime + (elapsed > SLOW_FRAME ? elapsed : -elapsed * 2));
    if (slowTime > SLOW_PATIENCE) {
      // とても遅いときは、1段飛ばして早く追いつかせる。
      pixelStep = Math.min(PIXEL_STEPS.length - 1, pixelStep + (elapsed > SLOW_FRAME * 2 ? 2 : 1));
      slowTime = 0;
    }

    frameId = requestAnimationFrame(loop);
    // 壁の向こうに隠れている間は、準備のために1度だけ描く。
    if (view.isCovered && host.dataset.ready !== undefined) return;
    const { left, top, width, height } = host.getBoundingClientRect();
    if (isStill) {
      // 動きを減らす設定では、見え方が変わったときだけ描き直す。
      const key = JSON.stringify([left, top, width, height, view, colors, settings]);
      if (key === lastKey) return;
      lastKey = key;
    }
    const isDrawn = draw({
      width,
      height,
      origin: [left, top],
      viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
      view,
      colors,
      settings,
      time: clock,
      quality: PIXEL_STEPS[pixelStep],
    });
    if (isDrawn) host.dataset.ready = '';
    else lastKey = undefined;
  };
  frameId = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frameId);
    if (owner !== host) return;
    owner = null;
    // 次の持ち主がすぐ現れなければ、描画用のメモリを返す。
    disposeTimer = setTimeout(() => {
      if (owner) return;
      renderer.canvas.remove();
      renderer.dispose();
      renderer = null;
    }, 500);
  };
};
