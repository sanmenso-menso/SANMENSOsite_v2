// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MagicCube from '../src/components/MagicCube.jsx';

let container;
let root;
let onSelect;

const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve, 60); }); });
const getRotation = () => [...container.querySelectorAll('div')]
  .map((element) => element.style.getPropertyValue('--cube-rotation'))
  .find((rotation) => rotation.startsWith('matrix3d'));
const pointer = async (type, x, options = {}) => {
  const target = type === 'pointerdown' ? container.querySelector('[data-cube-ready]') : window;
  await act(async () => target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, clientX: x, clientY: 100, pointerId: 1, isPrimary: true, button: 0, buttons: 1, ...options,
  })));
  await settle();
};
const clickMusic = (detail) => act(async () => container
  .querySelector('[aria-label="Music作品を見る"]')
  .dispatchEvent(new MouseEvent('click', { bubbles: true, detail })));

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // 動きを減らす設定では登場の演出を待たずに操作できる。
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  onSelect = vi.fn();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<MagicCube onSelect={onSelect} entryKey="test" isOpening={false} />));
  await settle();
  expect(container.querySelector('[data-cube-ready]').dataset.cubeReady).toBe('true');
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it('操作が中断されたあとは、カーソルを動かしても回らない', async () => {
  const initial = getRotation();
  await pointer('pointerdown', 100);
  await pointer('pointermove', 160);
  const dragged = getRotation();
  expect(dragged).not.toBe(initial);

  await pointer('pointercancel', 160);
  await pointer('pointermove', 300);
  expect(getRotation()).toBe(dragged);
});

it('離した通知が届かなくても、押していない動きや別の指では回らない', async () => {
  await pointer('pointerdown', 100);
  await pointer('pointermove', 160);
  const dragged = getRotation();

  await pointer('pointermove', 300, { pointerId: 2 });
  expect(getRotation()).toBe(dragged);
  await pointer('pointermove', 300, { buttons: 0 });
  await pointer('pointermove', 400);
  expect(getRotation()).toBe(dragged);

  await pointer('pointerdown', 100);
  await pointer('pointermove', 160);
  expect(getRotation()).not.toBe(dragged);
});

it('右ボタンではドラッグを始めない', async () => {
  const initial = getRotation();
  await pointer('pointerdown', 100, { button: 2, buttons: 2 });
  await pointer('pointermove', 200, { buttons: 2 });
  expect(getRotation()).toBe(initial);
});

it('ドラッグ後もキーボードで面を選べ、ドラッグ直後のクリックは無視する', async () => {
  await pointer('pointerdown', 100);
  await pointer('pointermove', 160);
  await pointer('pointerup', 160, { buttons: 0 });

  await clickMusic(1);
  expect(onSelect).not.toHaveBeenCalled();
  await clickMusic(0);
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('music');
});

it('面を1つの立体にまとめず、それぞれ独立して変形する', () => {
  expect(container.innerHTML).not.toContain('preserve-3d');
  const faces = [...container.querySelectorAll('button')];
  expect(faces).toHaveLength(6);
  for (const face of faces) expect(face.style.transform).toMatch(/^perspective\(.+\) var\(--cube-rotation\) rotate/);
});
