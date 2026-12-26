// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import LinksPage from '../src/pages/LinksPage.jsx';

const size = { width: 400, height: 240 };
let container;
let root;
let arcs;
let copies;

const getCanvas = () => container.querySelector('canvas[data-moss]');
const getLayer = () => container.querySelector('[data-wall-input]');
const getLinks = () => [...getCanvas().previousElementSibling.children];
const getButton = (name) => [...container.querySelectorAll('button')].find(({ textContent }) => textContent.includes(name));
/** 何を呼ばれても受け流す2Dの描画先。苔のcanvasで行われたことだけを記録する。 */
const createContext = (canvas) => {
  const isMoss = canvas.matches('[data-moss]');
  const known = {
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({ setTransform() {} }),
    arc: (x, y, radius) => isMoss && arcs.push({ x, y, radius }),
    drawImage: (...args) => isMoss && copies.push(args),
  };
  return new Proxy(known, { get: (target, key) => target[key] ?? (() => {}) });
};
const isBroken = () => getLayer().className.split(' ').includes('hidden');
const move = (type, x, y) => getLayer().dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
const touch = (type, x, y) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
  getLayer().dispatchEvent(event);
};
const largestGap = () => {
  const columns = arcs.map(({ x }) => x).sort((a, b) => a - b);
  return Math.max(...columns.slice(1).map((x, index) => x - columns[index]));
};
const sweep = () => {
  for (let pass = 0; pass < 3; pass++)
    for (let y = 0; y <= size.height; y += 8) { move('mousemove', 0, y); move('mousemove', size.width, y); }
};

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  arcs = [];
  copies = [];
  Object.assign(size, { width: 400, height: 240 });
  vi.stubGlobal('devicePixelRatio', 2);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (type) {
    return type === '2d' ? createContext(this) : null;
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<MemoryRouter><LinksPage /></MemoryRouter>));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('高解像度の画面に合わせて壁を描く', () => {
  expect([getCanvas().width, getCanvas().height]).toEqual([800, 480]);
});

it('マウスでも指でも、速く動かした跡が途切れない', async () => {
  await act(async () => { move('mousemove', 30, 100); move('mousemove', 370, 100); });
  expect(largestGap()).toBeLessThan(15);

  arcs = [];
  await act(async () => { touch('touchstart', 30, 100); touch('touchmove', 370, 100); touch('touchend'); });
  expect(largestGap()).toBeLessThan(15);
});

it('壁の外へ出て戻ったときは、間をつないで削らない', async () => {
  await act(async () => { move('mousemove', 30, 100); move('mouseleave', 0, 100); move('mousemove', 370, 100); });
  expect(largestGap()).toBeGreaterThan(200);
});

it('同じ場所で動かし続けても壊れず、壁を削り切ると壊れる', async () => {
  await act(async () => { for (let count = 0; count < 4000; count++) move('mousemove', 200, 120); });
  expect(isBroken()).toBe(false);
  expect(container.querySelector('a[href="/secret"]')).toBeNull();
  await act(async () => sweep());
  expect(isBroken()).toBe(true);
  expect(container.querySelector('a[href="/secret"]')).not.toBeNull();
});

it('画面サイズが変わっても削った跡を引き継ぎ、壁を戻すと最初から削り直せる', async () => {
  await act(async () => sweepHalf());
  expect(isBroken()).toBe(false);
  Object.assign(size, { width: 300, height: 300 });
  await act(async () => window.dispatchEvent(new Event('resize')));
  expect([getCanvas().width, getCanvas().height]).toEqual([600, 600]);
  expect(copies).toHaveLength(1);

  await act(async () => window.dispatchEvent(new Event('resize')));
  expect(copies).toHaveLength(1);

  await act(async () => sweep());
  expect(isBroken()).toBe(true);
  await act(async () => getButton('RESTORE').click());
  expect(isBroken()).toBe(false);
  await act(async () => move('mousemove', 100, 100));
  expect(isBroken()).toBe(false);

  function sweepHalf() {
    for (let y = 0; y <= size.height / 2; y += 8) { move('mousemove', 0, y); move('mousemove', size.width, y); }
  }
});

it('壊れるとリンクが穴へ飛んでいって消え、壁を戻すと元の場所へ帰る', async () => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  const before = getLinks().map(({ style }) => style.transform);
  expect(before.length).toBeGreaterThan(0);

  await act(async () => { sweep(); });
  await act(async () => vi.advanceTimersByTime(600));
  expect(getLinks().some(({ style }, index) => style.transform !== before[index])).toBe(true);
  await act(async () => vi.advanceTimersByTime(4000));
  expect(getLinks().every(({ style }) => style.visibility === 'hidden')).toBe(true);

  await act(async () => getButton('RESTORE').click());
  await act(async () => vi.advanceTimersByTime(4000));
  expect(getLinks().map(({ style }) => style.transform)).toEqual(before);
  expect(getLinks().every(({ style }) => style.visibility === '')).toBe(true);
});

it('破片が飛んでいる途中で画面サイズが変わっても、リンクが取り残されず、壁も戻せる', async () => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  const before = getLinks().map(({ style }) => style.transform);
  await act(async () => { sweep(); });
  await act(async () => vi.advanceTimersByTime(600));
  Object.assign(size, { width: 300, height: 300 });
  await act(async () => window.dispatchEvent(new Event('resize')));
  await act(async () => vi.advanceTimersByTime(100));
  expect(getLinks().every(({ style }) => style.visibility === 'hidden')).toBe(true);

  await act(async () => getButton('RESTORE').click());
  await act(async () => vi.advanceTimersByTime(300));
  Object.assign(size, { width: 400, height: 240 });
  await act(async () => window.dispatchEvent(new Event('resize')));
  await act(async () => vi.advanceTimersByTime(4000));
  expect(getLinks().map(({ style }) => style.transform)).toEqual(before);
  expect(getLinks().every(({ style }) => style.visibility === '')).toBe(true);
});

it('壁が壊れたときだけ、隠しページへ進むボタンが出る', async () => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  const getEntrance = () => container.querySelector('a[href="/secret"]');
  expect(getEntrance()).toBeNull();
  await act(async () => { sweep(); });
  expect(getEntrance().textContent).toContain('隠しページへ進む');
  await act(async () => vi.advanceTimersByTime(2000));
  await act(async () => getButton('RESTORE').click());
  expect(getEntrance()).toBeNull();
});
