// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EXCAVATION_LINKS } from '../src/data/links.js';
import SecretPage from '../src/pages/SecretPage.jsx';

let container;
let root;

const getBanners = () => EXCAVATION_LINKS.map(({ image }) => container.querySelector(`img[src="${image}"]`)?.parentElement);

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1280);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<MemoryRouter><SecretPage /></MemoryRouter>));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('LINKSのバナーがすべて、消えたり透けたりせずに、動いて入ってくる', async () => {
  const before = getBanners().map(({ style }) => style.transform);
  await act(async () => vi.advanceTimersByTime(6000));
  for (const [index, { style }] of getBanners().entries()) {
    expect(style.transform).not.toBe(before[index]);
    expect(style.transform).toContain('scale(1)');
    expect(style.opacity).toBe('');
  }
});

it('バナーは押せない飾りで、ウィンドウや文字の後ろにある', () => {
  const windowBar = container.querySelector('button[aria-label$="を閉じる"]');
  for (const [index, banner] of getBanners().entries()) {
    expect(container.querySelector(`a[href="${EXCAVATION_LINKS[index].url}"]`)).toBeNull();
    expect(banner.closest('a')).toBeNull();
    expect(banner.getAttribute('aria-hidden')).toBe('true');
    expect(banner.className).toContain('pointer-events-none');
    expect(banner.compareDocumentPosition(windowBar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
});

it('時間がたっても、止まらずに漂う', async () => {
  await act(async () => vi.advanceTimersByTime(13000));
  const before = getBanners().map(({ style }) => style.transform);
  await act(async () => vi.advanceTimersByTime(1000));
  expect(getBanners().every(({ style }, index) => style.transform !== before[index])).toBe(true);
});
