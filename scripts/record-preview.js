/* global window, document */
/*
 * サイトの動きをプレビュー用のMP4に書き出す。
 *   npm run preview:video -- --name slide --go WORKS,CONTENTS,LINKS,HOME
 *
 * ページの時計を1コマずつ進めながら撮るので、PCの速さに関係なく一定のコマ数になる。
 * 実際の滑らかさ(コマ落ち)は、この映像では分からない。
 * ffmpegと、EdgeかChromeが必要。場所はFFMPEG_PATHとBROWSER_PATHで指定できる。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';

const { values: options } = parseArgs({
  options: {
    name: { type: 'string', default: 'preview' },
    out: { type: 'string', default: 'previews' },
    path: { type: 'string', default: '/' },
    go: { type: 'string', default: 'WORKS,CONTENTS,CONTACT,LINKS,HOME' },
    size: { type: 'string', default: '1280x800' },
    fps: { type: 'string', default: '60' },
    hold: { type: 'string', default: '700' },
    scenario: { type: 'string' },
    url: { type: 'string' },
  },
});
const [width, height] = options.size.split('x').map(Number);
const fps = Number(options.fps);
const hold = Number(options.hold);

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** ページの時計を止め、__tick(ms)で進めたぶんだけ動くようにする。ページの中で実行する。 */
const installClock = () => {
  const realTimeout = window.setTimeout.bind(window);
  const startDate = Date.now();
  let now = 0;
  let lastId = 1000000;
  const timers = new Map();
  const frames = new Map();
  const animations = new Map();
  performance.now = () => now;
  Date.now = () => startDate + now;
  const addTimer = (callback, delay, args, repeat) => {
    timers.set(++lastId, { callback, args, at: now + Math.max(1, Number(delay) || 0), repeat });
    return lastId;
  };
  window.setTimeout = (callback, delay, ...args) => addTimer(callback, delay, args);
  window.setInterval = (callback, delay, ...args) =>
    addTimer(callback, delay, args, Math.max(4, Number(delay) || 0));
  window.clearTimeout = (id) => timers.delete(id);
  window.clearInterval = window.clearTimeout;
  window.requestAnimationFrame = (callback) => {
    frames.set(++lastId, callback);
    return lastId;
  };
  window.cancelAnimationFrame = (id) => frames.delete(id);

  const settle = async () => {
    for (let index = 0; index < 3; index++) await new Promise((resolve) => realTimeout(resolve, 0));
  };
  const syncAnimations = () => {
    for (const animation of document.getAnimations()) {
      if (animation.playState === 'finished') continue;
      if (!animations.has(animation)) {
        // 見つけるまでに実際の時計で進んだぶんは数えない。重い描画のあとに始まる動きが、早く出てしまう。
        animations.set(animation, now);
        animation.pause();
      }
      const time = now - animations.get(animation);
      const end = Number(animation.effect.getComputedTiming().endTime);
      if (time >= end) {
        animations.delete(animation);
        animation.finish();
      } else animation.currentTime = time;
    }
  };
  window.__tick = async (ms) => {
    now += ms;
    for (const [id, timer] of [...timers].sort(([, a], [, b]) => a.at - b.at)) {
      if (timer.at > now || !timers.has(id)) continue;
      if (timer.repeat) timer.at = now + timer.repeat;
      else timers.delete(id);
      timer.callback(...timer.args);
    }
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(now);
    await settle();
    syncAnimations();
  };
};

const launchBrowser = async () => {
  const executable = BROWSERS.find((file) => file && existsSync(file));
  if (!executable)
    throw new Error('EdgeかChromeが見つかりません。BROWSER_PATHで指定してください。');
  const profile = mkdtempSync(path.join(tmpdir(), 'preview-video-'));
  const child = spawn(
    executable,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      `--window-size=${width},${height}`,
      '--hide-scrollbars',
      '--no-first-run',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => reject(new Error('ブラウザが起動しません。')), 20000);
    child.stderr.on('data', (chunk) => {
      log += chunk;
      const found = log.match(/ws:\/\/([^/\s]+)\//);
      if (!found) return;
      clearTimeout(timer);
      resolve(found[1]);
    });
  });
  const pages = await fetch(`http://${endpoint}/json`).then((response) => response.json());
  const socket = new WebSocket(pages.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
  let lastId = 0;
  const waiting = new Map();
  const errors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown')
      errors.push(message.params.exceptionDetails.exception?.description ?? 'unknown error');
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  });
  const send = async (method, params = {}) => {
    const message = await new Promise((resolve) => {
      waiting.set(++lastId, resolve);
      socket.send(JSON.stringify({ id: lastId, method, params }));
    });
    if (message.error) throw new Error(`${method}: ${message.error.message}`);
    return message.result;
  };
  const close = async () => {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    await send('Browser.close').catch(() => child.kill());
    await Promise.race([exited, sleep(3000)]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { send, close, errors };
};

const startEncoder = (file) => {
  const args =
    `-y -loglevel error -f image2pipe -framerate ${fps} -c:v mjpeg -i - ` +
    '-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -movflags +faststart';
  const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [...args.split(' '), file], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  const finished = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) =>
      code ? reject(new Error(`ffmpegが失敗しました(${code})。`)) : resolve(),
    );
  });
  finished.catch(() => {});
  return {
    write: (image) =>
      new Promise((resolve, reject) =>
        child.stdin.write(image, (error) => (error ? reject(error) : resolve())),
      ),
    finish: () => {
      child.stdin.end();
      return finished;
    },
  };
};

const record = async (origin) => {
  const browser = await launchBrowser();
  const { send } = browser;
  const file = path.resolve(options.out, `${options.name}.mp4`);
  mkdirSync(path.dirname(file), { recursive: true });
  const encoder = startEncoder(file);
  let isRecording = false;
  let frameCount = 0;

  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
    return result.value;
  };
  /** 時計をmsぶん進める。撮影中なら、進めたコマをすべて映像に入れる。 */
  const wait = async (ms) => {
    for (let index = 0; index < Math.round((ms * fps) / 1000); index++) {
      await run(`await __tick(${1000 / fps})`);
      if (!isRecording) continue;
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
      await encoder.write(Buffer.from(data, 'base64'));
      frameCount++;
    }
  };
  /** 条件が成り立つまで、映像に入れずに待つ。 */
  const until = async (condition, label = condition) => {
    const wasRecording = isRecording;
    isRecording = false;
    for (let index = 0; index < 400 && !(await run(`return Boolean(${condition})`)); index++) {
      await wait(50);
      await sleep(10);
    }
    isRecording = wasRecording;
    if (!(await run(`return Boolean(${condition})`)))
      throw new Error(`待っても成り立ちません: ${label}`);
  };
  const mouse = (type, x, y, buttons = 0) =>
    send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  /** 押す場所に丸い印を出してから、要素を押す。 */
  const click = async (selector) => {
    const target = `document.querySelector(${JSON.stringify(selector)})`;
    await until(`${target} && !${target}.disabled`, selector);
    const [x, y] = await run(
      `const r = ${target}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`,
    );
    await run(`const mark = document.createElement('div'); mark.id = 'preview-mark';
      mark.style.cssText = 'position:fixed;z-index:99999;width:36px;height:36px;margin:-18px;border-radius:50%;' +
        'background:rgba(255,215,0,.55);border:3px solid #121212;pointer-events:none;left:${x}px;top:${y}px';
      document.body.append(mark)`);
    await wait(250);
    await run(`document.getElementById('preview-mark').remove(); ${target}.click()`);
  };
  /** 下のメニューから移動し、動きが終わって少し経つまで待つ。 */
  const go = async (label) => {
    await click(`nav button[aria-label="${label}"]`);
    await wait(100);
    for (let index = 0; index < 100; index++) {
      if (!(await run(`return document.querySelector('[data-route-layer="exiting"]') !== null`)))
        break;
      await wait(50);
    }
    await wait(hold);
  };
  const start = () => (isRecording = true);
  const stop = () => (isRecording = false);

  try {
    await send('Runtime.enable');
    await send('Page.enable');
    const isPhone = width < 768;
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: isPhone,
    });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${installClock})()` });
    await send('Page.navigate', { url: new URL(options.path, origin).href });
    await sleep(1500);
    await until(`document.querySelector('[data-route-layer="current"]')`, 'ページの表示');
    await run(`const css = document.createElement('style');
      css.textContent = '[data-depth-tuner]{display:none!important}'; document.head.append(css)`);
    await until(
      `(document.querySelector('[data-cube-ready]')?.dataset.cubeReady ?? 'true') === 'true'`,
      'Cubeの登場',
    );
    await until(`[...document.images].every((image) => image.complete)`, '画像の読み込み');

    const page = { run, wait, until, click, go, mouse, start, stop, width, height, hold };
    if (options.scenario) {
      const scenario = await import(pathToFileURL(path.resolve(options.scenario)).href);
      await scenario.default(page);
    } else {
      start();
      await wait(hold);
      for (const label of options.go.split(',')) await go(label.trim());
    }
    await encoder.finish();
    console.log(`${file} (${(frameCount / fps).toFixed(1)}秒 ${width}x${height})`);
    for (const error of browser.errors) console.log(`ページのエラー: ${error}`);
  } finally {
    await browser.close();
  }
};

const server = options.url
  ? null
  : await createServer({
      cacheDir: `node_modules/.vite-preview/${options.name}`,
      logLevel: 'error',
      server: { port: 5300 + (process.pid % 500), strictPort: false, hmr: false, watch: null },
    });
try {
  await server?.listen();
  await record(options.url ?? server.resolvedUrls.local[0]);
} finally {
  await server?.close();
}
