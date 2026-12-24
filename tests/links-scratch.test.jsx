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

const getCanvas = () => container.querySelector('canvas');
const getLayer = () => getCanvas().nextElementSibling;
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
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    scale() {}, fillRect() {}, beginPath() {}, fill() {},
    arc: (x, y, radius) => arcs.push({ x, y, radius }),
    drawImage: (...args) => copies.push(args),
  }));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<MemoryRouter><LinksPage /></MemoryRouter>));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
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
  await act(async () => sweep());
  expect(isBroken()).toBe(true);
});

it('画面サイズが変わっても削った跡を引き継ぎ、壁を戻すと最初から削り直せる', async () => {
  await act(async () => sweepHalf());
  expect(isBroken()).toBe(false);
  Object.assign(size, { width: 300, height: 300 });
  await act(async () => window.dispatchEvent(new Event('resize')));
  expect([getCanvas().width, getCanvas().height]).toEqual([600, 600]);
  expect(copies).toHaveLength(2);

  await act(async () => window.dispatchEvent(new Event('resize')));
  expect(copies).toHaveLength(2);

  await act(async () => sweep());
  expect(isBroken()).toBe(true);
  const restore = [...container.querySelectorAll('button')].find(({ textContent }) => /RESTORE/.test(textContent));
  await act(async () => restore.click());
  expect(isBroken()).toBe(false);
  await act(async () => move('mousemove', 100, 100));
  expect(isBroken()).toBe(false);

  function sweepHalf() {
    for (let y = 0; y <= size.height / 2; y += 8) { move('mousemove', 0, y); move('mousemove', size.width, y); }
  }
});
