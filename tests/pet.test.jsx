// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NumunumuContext } from '../src/NumunumuContext.js';
import Pet from '../src/components/Pet.jsx';
import { findPetObstacles } from '../src/utils/petObstacles.js';

let container;
let root;
const render = (isNumunumuMode = false) =>
  act(async () =>
    root.render(
      <NumunumuContext.Provider value={{ isNumunumuMode }}>
        <Pet />
      </NumunumuContext.Provider>,
    ),
  );
const click = (selector) => act(async () => container.querySelector(selector).click());
const label = () => container.querySelector('.pet__touch').getAttribute('aria-label');

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('speaks when poked and goes quiet again', async () => {
  await render();
  expect(container.querySelector('[role="status"]').textContent).toBe('');
  await click('.pet__touch');
  expect(container.querySelector('[role="status"]').textContent).toBe('ぬむぬむとんかつ');
  await act(async () => vi.advanceTimersByTime(5000));
  expect(container.querySelector('[role="status"]').textContent).toBe('');
});

it('mostly says its own name', async () => {
  await render();
  const voices = [];
  for (let count = 0; count < 5; count++) {
    await click('.pet__touch');
    voices.push(container.querySelector('[role="status"]').textContent);
  }
  expect(voices).toEqual([...Array(4).fill('ぬむぬむとんかつ'), 'ぬむ！']);
});

it('remembers that it was told to rest, until it is woken', async () => {
  await render();
  await click('.pet__touch');
  await click('.pet__rest');
  expect(label()).toBe('ぬむぬむとんかつを起こす');
  expect(container.querySelector('.pet__rest')).toBeNull();

  await act(async () => root.unmount());
  root = createRoot(container);
  await render();
  expect(label()).toBe('ぬむぬむとんかつを起こす');
  await click('.pet__touch');
  expect(label()).toBe('ぬむぬむとんかつにさわる');
  expect(window.localStorage.length).toBe(0);
});

it('still works when storage is blocked', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  await render();
  await click('.pet__touch');
  await click('.pet__rest');
  expect(label()).toBe('ぬむぬむとんかつを起こす');
});

it('calls its own name when numunumu mode starts', async () => {
  await render();
  await render(true);
  expect(container.querySelector('[role="status"]').textContent).toBe('ぬむぬむとんかつ');
});

it('avoids small controls and marked elements, but looks inside large cards', () => {
  const place = (element, top, height) => {
    element.getBoundingClientRect = () => new DOMRect(0, top, 100, height);
    return element;
  };
  const layer = place(document.createElement('div'), 0, 800);
  layer.innerHTML = '<button></button><button><i></i></button><p data-pet-avoid></p><a href="#"></a>';
  const [small, card, marked, far] = layer.children;
  place(small, 600, 40);
  place(card, 400, 300);
  place(card.firstChild, 420, 20);
  place(marked, 620, 30);
  place(far, 100, 40);
  document.body.append(layer);

  const found = findPetObstacles(layer, { left: 0, right: 300, top: 580, bottom: 700 });
  expect(found.map(({ top }) => top)).toEqual([600, 620]);
  expect(findPetObstacles(null, { left: 0, right: 1, top: 0, bottom: 1 })).toEqual([]);
});
